"""
Database-Backed Enterprise OTP Security Service.
Enforces:
- Cryptographically secure 6-digit OTP generation
- Keyed HMAC-SHA256 storage (never plaintext OTPs in DB or logs)
- Configurable expiry (default 5 minutes), resend cooldown, and max attempts
- Automatic invalidation of prior unconsumed OTPs on replacement/resend
- Shared-DB per-phone and per-IP hourly rate limits + abuse audit logging
"""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rbac import mask_phone_number
from app.models.auth_security import OtpChallenge
from app.services.audit_service import record_audit_event
from app.services.email_service import send_otp_email
from app.services.sms_service import get_sms_provider, record_sms_delivery_log

VALID_OTP_PURPOSES = {"login", "register", "verify_phone", "link_phone", "recover", "change_phone"}
VALID_EMAIL_OTP_PURPOSES = {"verify_email", "login_email", "recover_email", "change_email"}


def _email_target_key(email: str) -> str:
    clean = email.lower().strip()
    return "em:" + hashlib.sha256(clean.encode("utf-8")).hexdigest()[:20]


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_otp_hmac(phone_e164: str, purpose: str, otp_code: str) -> str:
    msg = f"{phone_e164}:{purpose}:{otp_code}".encode("utf-8")
    key = settings.SECRET_KEY.encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def issue_otp_challenge(
    db: Session,
    phone_e164: str,
    purpose: str,
    requester_ip: Optional[str] = None,
    user_id: Optional[int] = None,
    is_resend: bool = False,
) -> OtpChallenge:
    if purpose not in VALID_OTP_PURPOSES:
        raise HTTPException(status_code=400, detail="Unsupported OTP verification purpose.")

    now = datetime.now(timezone.utc)
    hour_ago = now - timedelta(hours=1)

    # 1. Shared DB-backed per-phone hourly rate limit
    phone_limit = max(1, int(getattr(settings, "OTP_PHONE_HOURLY_LIMIT", 5)))
    phone_recent = (
        db.query(func.count(OtpChallenge.id))
        .filter(OtpChallenge.phone_e164 == phone_e164, OtpChallenge.created_at >= hour_ago)
        .scalar()
        or 0
    )
    if phone_recent >= phone_limit:
        record_audit_event(
            db,
            actor_user_id=user_id,
            action="OTP_ABUSE_PHONE_LIMIT",
            category="auth",
            resource_type="otp_challenge",
            resource_id=mask_phone_number(phone_e164),
            outcome="denied",
            details=f"Exceeded hourly OTP request limit for {purpose}",
            ip_address=requester_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many OTP requests for this phone number. Please wait before trying again.",
        )

    # 2. Shared DB-backed per-IP hourly rate limit
    if requester_ip:
        ip_limit = max(1, int(getattr(settings, "OTP_IP_HOURLY_LIMIT", 15)))
        ip_recent = (
            db.query(func.count(OtpChallenge.id))
            .filter(OtpChallenge.requester_ip == requester_ip, OtpChallenge.created_at >= hour_ago)
            .scalar()
            or 0
        )
        if ip_recent >= ip_limit:
            record_audit_event(
                db,
                actor_user_id=user_id,
                action="OTP_ABUSE_IP_LIMIT",
                category="auth",
                resource_type="otp_challenge",
                outcome="denied",
                details="Exceeded hourly IP OTP rate limit",
                ip_address=requester_ip,
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many OTP requests from this network address. Please try again later.",
            )

    # 3. Resend cooldown enforcement (always check latest unconsumed/non-invalidated challenge)
    cooldown_sec = max(0, int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60)))
    latest = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.phone_e164 == phone_e164,
            OtpChallenge.purpose == purpose,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .order_by(OtpChallenge.id.desc())
        .first()
    )
    if latest and cooldown_sec > 0:
        elapsed = (now - _as_utc(latest.created_at)).total_seconds()
        if elapsed < cooldown_sec:
            remaining = max(1, int(cooldown_sec - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {remaining} seconds before requesting another OTP.",
            )

    # 4. Validate SMS provider BEFORE storing & invalidating old challenges if provider is disabled
    provider = get_sms_provider()

    # Invalidate all prior active challenges for this (phone, purpose) so old OTPs cannot be replayed
    prior_active = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.phone_e164 == phone_e164,
            OtpChallenge.purpose == purpose,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .all()
    )
    resend_count = 0
    for old in prior_active:
        old.invalidated_at = now
        resend_count = max(resend_count, (old.resend_count or 0) + (1 if is_resend else 0))

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    expiry_sec = max(60, int(getattr(settings, "OTP_EXPIRY_SECONDS", 300)))
    max_attempts = max(1, int(getattr(settings, "OTP_MAX_ATTEMPTS", 5)))

    challenge = OtpChallenge(
        phone_e164=phone_e164,
        purpose=purpose,
        user_id=user_id,
        otp_hmac=compute_otp_hmac(phone_e164, purpose, otp_code),
        expires_at=now + timedelta(seconds=expiry_sec),
        attempts_used=0,
        max_attempts=max_attempts,
        resend_count=resend_count,
        requester_ip=requester_ip,
        sms_provider=provider.provider_name,
        delivery_status="pending",
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)

    # Dispatch SMS outside response (never return OTP code in response)
    try:
        delivery = provider.send_sms(phone_e164, otp_code, purpose)
    except HTTPException:
        challenge.delivery_status = "failed"
        challenge.invalidated_at = datetime.now(timezone.utc)
        db.commit()
        raise

    challenge.delivery_status = delivery.status
    challenge.provider_message_id = delivery.provider_message_id
    if delivery.status == "failed":
        challenge.invalidated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(challenge)

    record_sms_delivery_log(db, challenge.id, phone_e164, purpose, delivery)

    if delivery.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to deliver verification SMS right now. Please try again shortly.",
        )

    record_audit_event(
        db,
        actor_user_id=user_id,
        action="OTP_ISSUED",
        category="auth",
        resource_type="otp_challenge",
        resource_id=str(challenge.id),
        details=f"Issued {purpose} OTP via {delivery.provider} ({delivery.status}) for {mask_phone_number(phone_e164)}",
        ip_address=requester_ip,
    )
    return challenge


def verify_otp_challenge(
    db: Session,
    phone_e164: str,
    purpose: str,
    otp_code: str,
    requester_ip: Optional[str] = None,
) -> OtpChallenge:
    clean_code = (otp_code or "").strip()
    if len(clean_code) != 6 or not clean_code.isdigit():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification code.",
        )

    now = datetime.now(timezone.utc)
    challenge = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.phone_e164 == phone_e164,
            OtpChallenge.purpose == purpose,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .order_by(OtpChallenge.id.desc())
        .first()
    )

    if not challenge:
        record_audit_event(
            db,
            actor_user_id=None,
            action="OTP_VERIFY_FAILED",
            category="auth",
            resource_type="otp_challenge",
            resource_id=mask_phone_number(phone_e164),
            outcome="denied",
            details=f"No active challenge for {purpose}",
            ip_address=requester_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired verification code.",
        )

    if now > _as_utc(challenge.expires_at):
        challenge.invalidated_at = now
        db.commit()
        record_audit_event(
            db,
            actor_user_id=challenge.user_id,
            action="OTP_EXPIRED",
            category="auth",
            resource_type="otp_challenge",
            resource_id=str(challenge.id),
            outcome="denied",
            details=f"Expired {purpose} OTP attempt",
            ip_address=requester_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verification code has expired. Please request a new code.",
        )

    if challenge.attempts_used >= challenge.max_attempts:
        challenge.invalidated_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum verification attempts exceeded. Please request a new code.",
        )

    expected_hmac = compute_otp_hmac(phone_e164, purpose, clean_code)
    if not hmac.compare_digest(expected_hmac, challenge.otp_hmac):
        challenge.attempts_used += 1
        if challenge.attempts_used >= challenge.max_attempts:
            challenge.invalidated_at = now
        db.commit()
        record_audit_event(
            db,
            actor_user_id=challenge.user_id,
            action="OTP_VERIFY_FAILED",
            category="auth",
            resource_type="otp_challenge",
            resource_id=str(challenge.id),
            outcome="denied",
            details=f"Incorrect OTP attempt {challenge.attempts_used}/{challenge.max_attempts}",
            ip_address=requester_ip,
        )
        if challenge.attempts_used >= challenge.max_attempts:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Maximum verification attempts exceeded. Please request a new code.",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid verification code.",
        )

    # Atomic single-use consumption to prevent concurrent OTP replay
    updated_rows = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.id == challenge.id,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .update({"consumed_at": now}, synchronize_session=False)
    )
    db.commit()
    if updated_rows != 1:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired verification code.",
        )
    db.refresh(challenge)
    record_audit_event(
        db,
        actor_user_id=challenge.user_id,
        action="OTP_VERIFIED",
        category="auth",
        resource_type="otp_challenge",
        resource_id=str(challenge.id),
        details=f"Verified {purpose} OTP for {mask_phone_number(phone_e164)}",
        ip_address=requester_ip,
    )
    return challenge


def issue_email_otp_challenge(
    db: Session,
    email: str,
    purpose: str,
    requester_ip: Optional[str] = None,
    user_id: Optional[int] = None,
    is_resend: bool = False,
) -> OtpChallenge:
    if purpose not in VALID_EMAIL_OTP_PURPOSES:
        raise HTTPException(status_code=400, detail="Unsupported email OTP purpose.")

    clean_email = email.lower().strip()
    target_key = _email_target_key(clean_email)
    now = datetime.now(timezone.utc)
    hour_ago = now - timedelta(hours=1)

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    # Check provider readiness cleanly before rate-limit accounting if disabled
    from app.services.email_service import is_email_otp_configured
    if not is_email_otp_configured():
        send_otp_email(clean_email, otp_code, purpose)

    email_limit = max(1, int(getattr(settings, "OTP_PHONE_HOURLY_LIMIT", 5)))
    recent_email = (
        db.query(func.count(OtpChallenge.id))
        .filter(OtpChallenge.phone_e164 == target_key, OtpChallenge.created_at >= hour_ago)
        .scalar()
        or 0
    )
    if recent_email >= email_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many email verification requests. Please wait before trying again.",
        )

    if requester_ip:
        ip_limit = max(1, int(getattr(settings, "OTP_IP_HOURLY_LIMIT", 15)))
        ip_recent = (
            db.query(func.count(OtpChallenge.id))
            .filter(OtpChallenge.requester_ip == requester_ip, OtpChallenge.created_at >= hour_ago)
            .scalar()
            or 0
        )
        if ip_recent >= ip_limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many verification requests from this network address.",
            )

    cooldown_sec = max(0, int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60)))
    latest = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.phone_e164 == target_key,
            OtpChallenge.purpose == purpose,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .order_by(OtpChallenge.id.desc())
        .first()
    )
    if latest and cooldown_sec > 0:
        elapsed = (now - _as_utc(latest.created_at)).total_seconds()
        if elapsed < cooldown_sec:
            remaining = max(1, int(cooldown_sec - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {remaining} seconds before requesting another email code.",
            )

    delivery_status = send_otp_email(clean_email, otp_code, purpose)

    prior_active = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.phone_e164 == target_key,
            OtpChallenge.purpose == purpose,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .all()
    )
    resend_count = 0
    for old in prior_active:
        old.invalidated_at = now
        resend_count = max(resend_count, (old.resend_count or 0) + (1 if is_resend else 0))

    expiry_sec = max(60, int(getattr(settings, "OTP_EXPIRY_SECONDS", 300)))
    max_attempts = max(1, int(getattr(settings, "OTP_MAX_ATTEMPTS", 5)))
    challenge = OtpChallenge(
        phone_e164=target_key,
        purpose=purpose,
        user_id=user_id,
        otp_hmac=compute_otp_hmac(target_key, purpose, otp_code),
        expires_at=now + timedelta(seconds=expiry_sec),
        attempts_used=0,
        max_attempts=max_attempts,
        resend_count=resend_count,
        requester_ip=requester_ip,
        sms_provider="email_smtp",
        delivery_status=delivery_status,
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)
    record_audit_event(
        db,
        actor_user_id=user_id,
        action="EMAIL_OTP_ISSUED",
        category="auth",
        resource_type="otp_challenge",
        resource_id=str(challenge.id),
        details=f"Issued {purpose} email OTP ({delivery_status})",
        ip_address=requester_ip,
    )
    return challenge


def verify_email_otp_challenge(
    db: Session,
    email: str,
    purpose: str,
    otp_code: str,
    requester_ip: Optional[str] = None,
) -> OtpChallenge:
    target_key = _email_target_key(email)
    return verify_otp_challenge(
        db=db,
        phone_e164=target_key,
        purpose=purpose,
        otp_code=otp_code,
        requester_ip=requester_ip,
    )
