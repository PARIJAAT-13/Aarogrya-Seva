"""
Enterprise TOTP MFA Service (RFC 6238) for Administrative Roles.
Provides:
- Cryptographically random base32 TOTP secret generation
- Fernet encryption at rest (`cryptography.fernet`)
- QR code generation (PNG base64 data URI)
- TOTP verification with +/- 1 step window and timestep replay prevention
- Hashed single-use recovery codes (HMAC-SHA256)
"""

import base64
import hashlib
import hmac
import io
import secrets
import struct
import time
import urllib.parse
from datetime import datetime, timezone
from typing import List, Optional, Tuple

import qrcode
from cryptography.fernet import Fernet
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.auth_security import MfaRecoveryCode, UserMfaConfig
from app.models.enterprise import SystemSetting
from app.models.user import User, UserRole

PRIVILEGED_MFA_ROLES = {
    UserRole.ADMIN.value,
    UserRole.SUPER_ADMIN.value,
    UserRole.PLATFORM_ADMIN.value,
    UserRole.OPERATIONS_ADMIN.value,
    UserRole.SECURITY_AUDITOR.value,
}


def _get_fernet() -> Fernet:
    raw = (getattr(settings, "MFA_ENCRYPTION_KEY", "") or "").strip()
    if raw:
        try:
            return Fernet(raw.encode("utf-8"))
        except Exception:
            pass
    derived = hashlib.sha256(f"aarogyaseva-mfa:{settings.SECRET_KEY}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(derived))


def encrypt_totp_secret(secret_b32: str) -> str:
    return _get_fernet().encrypt(secret_b32.encode("utf-8")).decode("utf-8")


def decrypt_totp_secret(token: str) -> str:
    return _get_fernet().decrypt(token.encode("utf-8")).decode("utf-8")


def generate_totp_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def _totp_at_counter(secret_b32: str, counter: int, digits: int = 6) -> str:
    padded = secret_b32.upper() + "=" * ((8 - len(secret_b32) % 8) % 8)
    key = base64.b32decode(padded, casefold=True)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return f"{code_int % (10 ** digits):0{digits}d}"


def verify_totp_code(
    secret_b32: str,
    code: str,
    last_used_timestep: Optional[int] = None,
    window: int = 1,
    period: int = 30,
) -> Optional[int]:
    """
    Verifies a 6-digit RFC 6238 TOTP code.
    Returns matched timestep integer on success (enforcing monotonic timestep to block replay),
    or None if invalid/replayed.
    """
    clean = (code or "").strip().replace(" ", "")
    if len(clean) != 6 or not clean.isdigit():
        return None
    current_step = int(time.time() // period)
    for delta in range(-window, window + 1):
        step = current_step + delta
        if last_used_timestep is not None and step <= last_used_timestep:
            continue
        expected = _totp_at_counter(secret_b32, step)
        if hmac.compare_digest(clean, expected):
            return step
    return None


def build_otpauth_uri(email: str, secret_b32: str, issuer: str = "AarogyaSeva") -> str:
    label = urllib.parse.quote(f"{issuer}:{email}")
    iss = urllib.parse.quote(issuer)
    return f"otpauth://totp/{label}?secret={secret_b32}&issuer={iss}&algorithm=SHA1&digits=6&period=30"


def generate_qr_data_url(otpauth_uri: str) -> str:
    qr = qrcode.QRCode(version=1, box_size=6, border=2)
    qr.add_data(otpauth_uri)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#004526", back_color="#FFFFFF")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _hash_recovery_code(user_id: int, code: str) -> str:
    normalized = code.strip().upper().replace("-", "").replace(" ", "")
    msg = f"{user_id}:{normalized}".encode("utf-8")
    return hmac.new(settings.SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def generate_recovery_codes(db: Session, user_id: int, count: int = 8) -> List[str]:
    db.query(MfaRecoveryCode).filter(MfaRecoveryCode.user_id == user_id).delete()
    raw_codes: List[str] = []
    for _ in range(count):
        part1 = secrets.token_hex(2).upper()
        part2 = secrets.token_hex(2).upper()
        formatted = f"{part1}-{part2}"
        raw_codes.append(formatted)
        db.add(
            MfaRecoveryCode(
                user_id=user_id,
                code_hash=_hash_recovery_code(user_id, formatted),
            )
        )
    db.commit()
    return raw_codes


def consume_recovery_code(db: Session, user_id: int, submitted_code: str) -> bool:
    candidate_hash = _hash_recovery_code(user_id, submitted_code)
    rows = (
        db.query(MfaRecoveryCode)
        .filter(MfaRecoveryCode.user_id == user_id, MfaRecoveryCode.used_at.is_(None))
        .all()
    )
    for row in rows:
        if hmac.compare_digest(candidate_hash, row.code_hash):
            row.used_at = datetime.now(timezone.utc)
            db.commit()
            return True
    return False


def is_admin_mfa_enforced(db: Session, user: User) -> bool:
    if user.role not in PRIVILEGED_MFA_ROLES:
        return False
    if bool(getattr(user, "mfa_enabled", False)):
        return True
    if bool(getattr(settings, "ENFORCE_ADMIN_MFA", False)):
        return True
    setting = db.query(SystemSetting).filter(SystemSetting.key == "security.require_admin_mfa").first()
    if setting and str(setting.value_json).strip().lower() == "true":
        return True
    return False


def begin_mfa_enrollment(db: Session, user: User) -> Tuple[str, str, str]:
    secret_b32 = generate_totp_secret()
    enc = encrypt_totp_secret(secret_b32)
    existing = db.query(UserMfaConfig).filter(UserMfaConfig.user_id == user.id).first()
    if existing:
        existing.secret_encrypted = enc
        existing.is_verified = False
        existing.last_totp_timestep = None
    else:
        db.add(
            UserMfaConfig(
                user_id=user.id,
                secret_encrypted=enc,
                is_verified=False,
            )
        )
    db.commit()
    uri = build_otpauth_uri(user.email, secret_b32)
    qr_data_url = generate_qr_data_url(uri)
    return secret_b32, uri, qr_data_url
