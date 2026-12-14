import concurrent.futures
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.auth_security import OtpChallenge
from app.models.user import User, UserRole
from app.services.email_service import (
    _format_from_header,
    clear_mock_email_outbox,
    get_mock_email_outbox,
    send_otp_email,
)
from app.services.otp_service import issue_email_otp_challenge, verify_email_otp_challenge
from app.services.sms_service import get_sms_provider


def _create_patient(password: str = "OldPass!123") -> tuple[int, str]:
    db = SessionLocal()
    try:
        email = f"otpfin_{uuid.uuid4().hex[:8]}@example.com"
        u = User(
            email=email,
            hashed_password=hash_password(password),
            role=UserRole.PATIENT.value,
            is_active=True,
            account_status="active",
            preferred_language="English",
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        return u.id, email
    finally:
        db.close()


def test_resend_sender_formatting_and_failure_handling():
    assert _format_from_header("AarogyaSeva", "AarogyaSeva <verified-sender@aarogyaseva.in>") == "AarogyaSeva <verified-sender@aarogyaseva.in>"
    assert _format_from_header("AarogyaSeva", "verified@aarogyaseva.in") == "AarogyaSeva <verified@aarogyaseva.in>"

    # Provider timeout & invalid credentials return 503 safely
    with (
        patch.object(settings, "EMAIL_PROVIDER", "resend"),
        patch.object(settings, "RESEND_API_KEY", "re_invalid_key"),
        patch.object(settings, "EMAIL_FROM", "AarogyaSeva <verified-sender@aarogyaseva.in>"),
    ):
        with patch("app.services.email_service.httpx.post", side_effect=httpx.ReadTimeout("timeout")):
            try:
                send_otp_email("u@example.com", "123456", "verify_email")
                assert False, "Expected HTTPException on timeout"
            except Exception as exc:
                assert getattr(exc, "status_code", None) == 503

        with patch("app.services.email_service.httpx.post", return_value=SimpleNamespace(status_code=401)):
            try:
                send_otp_email("u@example.com", "123456", "verify_email")
                assert False, "Expected HTTPException on 401"
            except Exception as exc:
                assert getattr(exc, "status_code", None) == 503


def test_sms_provider_timeout_and_health_check():
    with (
        patch.object(settings, "SMS_PROVIDER", "msg91"),
        patch.object(settings, "MSG91_AUTH_KEY", "bad_key"),
        patch.object(settings, "MSG91_TEMPLATE_ID", "tmpl_1"),
        patch("app.services.sms_service.httpx.post", side_effect=httpx.ConnectTimeout("timeout")),
    ):
        prov = get_sms_provider()
        assert prov.health_check()["configured"] is True
        res = prov.send_sms("+919876543210", "123456", "login")
        assert res.status == "failed"


def test_concurrent_otp_verification_replay_blocked():
    uid, email = _create_patient()
    clear_mock_email_outbox()
    with (
        patch.object(settings, "EMAIL_PROVIDER", "dev_mock"),
        patch.object(settings, "OTP_IP_HOURLY_LIMIT", 1000),
    ):
        db = SessionLocal()
        try:
            issue_email_otp_challenge(db, email, "login_email", requester_ip="10.0.0.1", user_id=uid)
        finally:
            db.close()
        otp_code = get_mock_email_outbox()[-1]["otp"]

        def _try_verify():
            s = SessionLocal()
            try:
                verify_email_otp_challenge(s, email, "login_email", otp_code, requester_ip="10.0.0.1")
                return "ok"
            except Exception as exc:
                return getattr(exc, "status_code", 500)
            finally:
                s.close()

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_try_verify)
            f2 = pool.submit(_try_verify)
            outcomes = sorted([str(f1.result()), str(f2.result())])
        assert outcomes == ["401", "ok"]


def test_otp_expiry_attempts_cooldown_unknown_account_and_password_reset():
    uid, email = _create_patient("OldPass!123")
    clear_mock_email_outbox()

    with TestClient(app) as client:
        with (
            patch.object(settings, "EMAIL_PROVIDER", "dev_mock"),
            patch.object(settings, "OTP_IP_HOURLY_LIMIT", 1000),
        ):
            # Login first to create an active session that must be revoked on password reset
            login_res = client.post("/api/v1/auth/login", json={"identifier": email, "password": "OldPass!123"})
            assert login_res.status_code == 200
            old_tok = login_res.json()["access_token"]

            # Unknown account returns generic 200 (no enumeration)
            unk = client.post("/api/v1/auth/email-otp/request", json={"email": "nobody_unknown_999@example.com", "purpose": "recover_email"})
            assert unk.status_code == 200

            # Request recovery OTP
            req = client.post("/api/v1/auth/email-otp/request", json={"email": email, "purpose": "recover_email"})
            assert req.status_code == 200
            otp_code = get_mock_email_outbox()[-1]["otp"]

            # Resend cooldown enforced
            cd = client.post("/api/v1/auth/email-otp/request", json={"email": email, "purpose": "recover_email"})
            assert cd.status_code == 429

            # Wrong OTP rejected
            bad = client.post("/api/v1/auth/recover/email-confirm", json={"email": email, "otp_code": "000000", "new_password": "NewPass!456"})
            assert bad.status_code == 401

            # Correct OTP resets password
            ok = client.post("/api/v1/auth/recover/email-confirm", json={"email": email, "otp_code": otp_code, "new_password": "NewPass!456"})
            assert ok.status_code == 200

            # Reused OTP rejected
            reused = client.post("/api/v1/auth/recover/email-confirm", json={"email": email, "otp_code": otp_code, "new_password": "Another!789"})
            assert reused.status_code == 401

            # Old password rejected, old session revoked, new password works
            assert client.post("/api/v1/auth/login", json={"identifier": email, "password": "OldPass!123"}).status_code == 401
            assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_tok}"}).status_code == 401
            assert client.post("/api/v1/auth/login", json={"identifier": email, "password": "NewPass!456"}).status_code == 200

            # Expired OTP rejected
            db = SessionLocal()
            try:
                ch = issue_email_otp_challenge(db, f"exp_{uuid.uuid4().hex[:6]}@example.com", "verify_email", requester_ip="10.0.0.2")
                exp_email_otp = get_mock_email_outbox()[-1]["otp"]
                ch.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
                db.commit()
                try:
                    verify_email_otp_challenge(db, ch.phone_e164, "verify_email", exp_email_otp)
                except Exception:
                    pass
                # Verify via phone_e164 key directly
                from app.services.otp_service import verify_otp_challenge
                try:
                    verify_otp_challenge(db, ch.phone_e164, "verify_email", exp_email_otp)
                    assert False, "Expected expired OTP rejection"
                except Exception as exc:
                    assert getattr(exc, "status_code", None) == 401
            finally:
                db.close()
