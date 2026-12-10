import time
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.core.rbac import seed_rbac_and_foundation
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.auth_security import MfaRecoveryCode, OtpChallenge, SmsDeliveryLog, UserMfaConfig
from app.models.enterprise import AuditEvent, UserSession
from app.models.user import User, UserRole
from app.services.mfa_service import _totp_at_counter, decrypt_totp_secret
from app.services.phone_service import normalize_e164
from app.services.sms_service import DevMockSmsProvider, Msg91SmsProvider, TwilioSmsProvider


def _rand_phone(prefix: str = "98") -> str:
    return f"{prefix}{int(uuid.uuid4().int % 100_000_000):08d}"


def _enable_dev_mock(monkeypatch, *, cooldown: int = 60, phone_limit: int = 10, ip_limit: int = 5000):
    DevMockSmsProvider.clear_test_inbox()
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "SMS_PROVIDER", "dev_mock")
    monkeypatch.setattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", cooldown)
    monkeypatch.setattr(settings, "OTP_PHONE_HOURLY_LIMIT", phone_limit)
    monkeypatch.setattr(settings, "OTP_IP_HOURLY_LIMIT", ip_limit)
    monkeypatch.setattr(settings, "OTP_MAX_ATTEMPTS", 5)


def test_phone_e164_normalization_and_validation():
    assert normalize_e164("9876543210", "+91") == "+919876543210"
    assert normalize_e164("09876543210", "+91") == "+919876543210"
    assert normalize_e164("+91 98765-43210") == "+919876543210"
    assert normalize_e164("+1 (415) 555-2671") == "+14155552671"
    assert normalize_e164("4155552671", "+1") == "+14155552671"

    try:
        normalize_e164("12345", "+91")
        assert False, "Short Indian number should fail E.164 normalization"
    except HTTPException as exc:
        assert exc.status_code == 400

    try:
        normalize_e164("not-a-phone", "+91")
        assert False, "Invalid characters should fail normalization"
    except HTTPException as exc:
        assert exc.status_code == 400


def test_sms_provider_safety_disabled_production_mock_and_retries(monkeypatch):
    # 1. Disabled SMS provider refuses with 503 cleanly (never fakes delivery)
    monkeypatch.setattr(settings, "SMS_PROVIDER", "disabled")
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/otp/request",
            json={"phone_number": "9876543210", "country_code": "+91", "purpose": "login"},
        )
        assert res.status_code == 503

    # 2. dev_mock is strictly blocked if ENVIRONMENT=production
    monkeypatch.setattr(settings, "SMS_PROVIDER", "dev_mock")
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/otp/request",
            json={"phone_number": "9876543211", "country_code": "+91", "purpose": "login"},
        )
        assert res.status_code == 503
        assert DevMockSmsProvider.get_last_test_otp("+919876543211") is None

    # 3. Twilio retry & failure behavior via mocked httpx.post
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "TWILIO_ACCOUNT_SID", "AC_test_123")
    monkeypatch.setattr(settings, "TWILIO_AUTH_TOKEN", "tok_test_456")
    monkeypatch.setattr(settings, "TWILIO_FROM_NUMBER", "+15005550006")
    monkeypatch.setattr(settings, "SMS_MAX_RETRIES", 1)

    class _MockResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    calls = {"count": 0}

    def _flaky_twilio_post(url, data=None, auth=None, timeout=None):
        calls["count"] += 1
        if calls["count"] == 1:
            return _MockResp(502, {"message": "Upstream error"})
        return _MockResp(201, {"sid": "SM_TEST_OK"})

    monkeypatch.setattr("app.services.sms_service.httpx.post", _flaky_twilio_post)
    result = TwilioSmsProvider().send_sms("+919876543212", "123456", "login")
    assert result.status == "sent"
    assert result.attempt_count == 2
    assert result.provider_message_id == "SM_TEST_OK"

    # 4. MSG91 failure after retries returns failed status (never raises success)
    monkeypatch.setattr(settings, "MSG91_AUTH_KEY", "msg91_key")
    monkeypatch.setattr(settings, "MSG91_TEMPLATE_ID", "tmpl_123")
    monkeypatch.setattr("app.services.sms_service.httpx.post", lambda *a, **kw: _MockResp(500, {"message": "fail"}))
    fail_res = Msg91SmsProvider().send_sms("+919876543213", "654321", "login")
    assert fail_res.status == "failed"
    assert fail_res.attempt_count == 2


def test_otp_lifecycle_hashing_expiry_lockout_cooldown_limits_and_concurrency(monkeypatch):
    _enable_dev_mock(monkeypatch, cooldown=60, phone_limit=5, ip_limit=5000)
    phone_local = _rand_phone("97")
    phone_e164 = f"+91{phone_local}"

    with TestClient(app) as client:
        # Unknown phone still returns generic anti-enumeration 200 on request (and does not reveal existence)
        req1 = client.post(
            "/api/auth/otp/request",
            json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"},
        )
        assert req1.status_code == 200
        body1 = req1.json()
        assert "otp" not in str(body1).lower()
        assert body1["expires_in_seconds"] == settings.OTP_EXPIRY_SECONDS

        otp1 = DevMockSmsProvider.get_last_test_otp(phone_e164)
        assert otp1 and len(otp1) == 6 and otp1.isdigit()

        # Verify DB stores keyed HMAC, never plaintext OTP
        db = SessionLocal()
        try:
            row = db.query(OtpChallenge).filter(OtpChallenge.phone_e164 == phone_e164).order_by(OtpChallenge.id.desc()).first()
            assert row is not None
            assert row.otp_hmac != otp1
            assert len(row.otp_hmac) == 64
        finally:
            db.close()

        # Resend within 60s cooldown is blocked with 429
        resend_fast = client.post(
            "/api/auth/otp/resend",
            json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"},
        )
        assert resend_fast.status_code == 429

        # Incorrect OTP 5 times triggers max-attempts lockout (429) & invalidation
        for i in range(4):
            bad_reg = client.post(
                "/api/auth/register/mobile",
                json={
                    "phone_number": phone_local,
                    "country_code": "+91",
                    "otp_code": "000000" if otp1 != "000000" else "999999",
                    "full_name": "Test Mobile",
                    "village": "Khed",
                    "district": "Pune",
                    "state": "Maharashtra",
                    "gender": "Female",
                },
            )
            assert bad_reg.status_code == 401

        fifth_reg = client.post(
            "/api/auth/register/mobile",
            json={
                "phone_number": phone_local,
                "country_code": "+91",
                "otp_code": "000000" if otp1 != "000000" else "999999",
                "full_name": "Test Mobile",
                "village": "Khed",
                "district": "Pune",
                "state": "Maharashtra",
                "gender": "Female",
            },
        )
        assert fifth_reg.status_code == 429

        # Concurrent/replacement OTP with cooldown=0 must invalidate old OTP
        monkeypatch.setattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 0)
        req2 = client.post(
            "/api/auth/otp/request",
            json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"},
        )
        assert req2.status_code == 200
        old_otp = DevMockSmsProvider.get_last_test_otp(phone_e164)

        req3 = client.post(
            "/api/auth/otp/resend",
            json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"},
        )
        assert req3.status_code == 200
        new_otp = DevMockSmsProvider.get_last_test_otp(phone_e164)
        assert new_otp is not None

        if old_otp != new_otp:
            use_old = client.post(
                "/api/auth/register/mobile",
                json={
                    "phone_number": phone_local,
                    "country_code": "+91",
                    "otp_code": old_otp,
                    "full_name": "Test Mobile",
                    "village": "Khed",
                    "district": "Pune",
                    "state": "Maharashtra",
                    "gender": "Female",
                },
            )
            assert use_old.status_code == 401

        # Expired OTP must fail 401
        db = SessionLocal()
        try:
            latest = db.query(OtpChallenge).filter(OtpChallenge.phone_e164 == phone_e164).order_by(OtpChallenge.id.desc()).first()
            latest.expires_at = datetime.now(timezone.utc) - timedelta(minutes=2)
            db.commit()
        finally:
            db.close()

        expired_try = client.post(
            "/api/auth/register/mobile",
            json={
                "phone_number": phone_local,
                "country_code": "+91",
                "otp_code": new_otp,
                "full_name": "Test Mobile",
                "village": "Khed",
                "district": "Pune",
                "state": "Maharashtra",
                "gender": "Female",
            },
        )
        assert expired_try.status_code == 401

        # Per-phone hourly rate limit enforcement + audit logging (3 issued above, 4th & 5th succeed, 6th blocked 429)
        req4 = client.post("/api/auth/otp/request", json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"})
        req5 = client.post("/api/auth/otp/request", json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"})
        assert req4.status_code == 200 and req5.status_code == 200
        req6 = client.post("/api/auth/otp/request", json={"phone_number": phone_local, "country_code": "+91", "purpose": "register"})
        assert req6.status_code == 429

        db = SessionLocal()
        try:
            abuse = db.query(AuditEvent).filter(AuditEvent.action == "OTP_ABUSE_PHONE_LIMIT").order_by(AuditEvent.id.desc()).first()
            assert abuse is not None
            sms_log = db.query(SmsDeliveryLog).order_by(SmsDeliveryLog.id.desc()).first()
            assert sms_log is not None and sms_log.provider == "dev_mock"
        finally:
            db.close()


def test_mobile_registration_linking_change_phone_and_recovery_revokes_sessions(monkeypatch):
    _enable_dev_mock(monkeypatch, cooldown=0, phone_limit=20, ip_limit=5000)
    phone_a = _rand_phone("96")
    phone_b = _rand_phone("95")

    with TestClient(app) as client:
        # 1. Register via mobile OTP
        assert client.post("/api/auth/otp/request", json={"phone_number": phone_a, "country_code": "+91", "purpose": "register"}).status_code == 200
        otp_reg = DevMockSmsProvider.get_last_test_otp(f"+91{phone_a}")

        reg_res = client.post(
            "/api/auth/register/mobile",
            json={
                "phone_number": phone_a,
                "country_code": "+91",
                "otp_code": otp_reg,
                "full_name": "Kavita Devi",
                "village": "Rampur",
                "district": "Varanasi",
                "state": "Uttar Pradesh",
                "gender": "Female",
                "preferred_language": "Hindi",
            },
        )
        assert reg_res.status_code == 201, reg_res.text
        tok1 = reg_res.json()["access_token"]
        user_id = reg_res.json()["user"]["id"]
        assert reg_res.json()["user"]["phone_verified"] is True

        # 2. Mobile OTP login on verified account
        assert client.post("/api/auth/otp/request", json={"phone_number": phone_a, "country_code": "+91", "purpose": "login"}).status_code == 200
        otp_login = DevMockSmsProvider.get_last_test_otp(f"+91{phone_a}")
        login_res = client.post("/api/auth/otp/login", json={"phone_number": phone_a, "country_code": "+91", "otp_code": otp_login})
        assert login_res.status_code == 200
        tok2 = login_res.json()["access_token"]

        # 3. Link email identity (cannot hijack existing admin email -> 409)
        hijack = client.post(
            "/api/auth/link-identity/email",
            headers={"Authorization": f"Bearer {tok2}"},
            json={"email": "admin@ruralhealth.org", "password": "NewPassword@123"},
        )
        assert hijack.status_code == 409

        linked_email = f"kavita_{uuid.uuid4().hex[:6]}@rural.in"
        link_ok = client.post(
            "/api/auth/link-identity/email",
            headers={"Authorization": f"Bearer {tok2}"},
            json={"email": linked_email, "password": "Kavita@Password123"},
        )
        assert link_ok.status_code == 200
        assert link_ok.json()["email"] == linked_email

        # 4. Cannot link phone_a to another account via /phone/verify -> 409 (no unverified auto-merge)
        patient_login = client.post("/api/auth/login", json={"email": "ramesh.kumar@rural.in", "password": "Patient@12345"})
        assert patient_login.status_code == 200
        ramesh_tok = patient_login.json()["access_token"]

        assert client.post("/api/auth/otp/request", json={"phone_number": phone_a, "country_code": "+91", "purpose": "link_phone"}).status_code == 200
        conflict_verify = client.post(
            "/api/auth/phone/verify",
            headers={"Authorization": f"Bearer {ramesh_tok}"},
            json={"phone_number": phone_a, "country_code": "+91", "otp_code": DevMockSmsProvider.get_last_test_otp(f"+91{phone_a}")},
        )
        assert conflict_verify.status_code == 409

        # 5. Change verified phone number to phone_b
        assert client.post("/api/auth/otp/request", json={"phone_number": phone_b, "country_code": "+91", "purpose": "change_phone"}).status_code == 200
        change_res = client.post(
            "/api/auth/phone/change",
            headers={"Authorization": f"Bearer {tok2}"},
            json={
                "new_phone_number": phone_b,
                "country_code": "+91",
                "otp_code": DevMockSmsProvider.get_last_test_otp(f"+91{phone_b}"),
                "current_password": "Kavita@Password123",
            },
        )
        assert change_res.status_code == 200
        assert change_res.json()["phone_number"] == f"+91{phone_b}"

        # 6. Account recovery via OTP revokes ALL prior tokens & resets password
        rec_req = client.post("/api/auth/recover/request", json={"identifier": linked_email, "country_code": "+91"})
        assert rec_req.status_code == 200
        rec_otp = DevMockSmsProvider.get_last_test_otp(f"+91{phone_b}")
        assert rec_otp is not None

        rec_confirm = client.post(
            "/api/auth/recover/confirm",
            json={"phone_number": phone_b, "country_code": "+91", "otp_code": rec_otp, "new_password": "Recovered@Password1"},
        )
        assert rec_confirm.status_code == 200
        tok3 = rec_confirm.json()["access_token"]

        # Prior tokens (tok1, tok2) must now be rejected (401)
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok1}"}).status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok2}"}).status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok3}"}).status_code == 200

        # New password works for email login
        new_pw_login = client.post("/api/auth/login", json={"email": linked_email, "password": "Recovered@Password1"})
        assert new_pw_login.status_code == 200


def test_admin_totp_mfa_enrollment_replay_protection_recovery_codes_enforcement_and_reset(monkeypatch):
    with TestClient(app) as client:
        # Create a dedicated platform_admin user for MFA tests so shared admin@ruralhealth.org stays unaffected
        mfa_admin_email = f"plat_admin_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        unenrolled_admin_email = f"ops_admin_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        db = SessionLocal()
        try:
            seed_rbac_and_foundation(db)
            plat_admin = User(
                email=mfa_admin_email,
                hashed_password=hash_password("PlatAdmin@123"),
                role=UserRole.PLATFORM_ADMIN.value,
                is_active=True,
                account_status="active",
            )
            ops_admin = User(
                email=unenrolled_admin_email,
                hashed_password=hash_password("OpsAdmin@123"),
                role=UserRole.OPERATIONS_ADMIN.value,
                is_active=True,
                account_status="active",
            )
            db.add(plat_admin)
            db.add(ops_admin)
            db.commit()
            db.refresh(plat_admin)
            plat_admin_id = plat_admin.id
        finally:
            db.close()

        # Patient cannot enroll in admin TOTP MFA (403)
        pat_tok = client.post("/api/auth/login", json={"email": "ramesh.kumar@rural.in", "password": "Patient@12345"}).json()["access_token"]
        assert client.post("/api/auth/mfa/enroll", headers={"Authorization": f"Bearer {pat_tok}"}).status_code == 403

        # Platform Admin logs in and starts TOTP MFA enrollment
        login_res = client.post("/api/auth/login", json={"email": mfa_admin_email, "password": "PlatAdmin@123"}).json()
        admin_tok = login_res["access_token"]
        enroll_res = client.post("/api/auth/mfa/enroll", headers={"Authorization": f"Bearer {admin_tok}"})
        assert enroll_res.status_code == 200
        enroll_data = enroll_res.json()
        secret = enroll_data["manual_entry_key"]
        assert enroll_data["qr_code_data_url"].startswith("data:image/png;base64,")
        assert "otpauth://totp/" in enroll_data["otpauth_uri"]

        # Verify secret stored encrypted at rest
        db = SessionLocal()
        try:
            cfg = db.query(UserMfaConfig).filter(UserMfaConfig.user_id == plat_admin_id).first()
            assert cfg is not None
            assert cfg.secret_encrypted != secret
            assert decrypt_totp_secret(cfg.secret_encrypted) == secret
        finally:
            db.close()

        # Confirm enrollment with valid TOTP from timestep current - 1 so next login can use current step
        step_prev = int(time.time() // 30) - 1
        code_prev = _totp_at_counter(secret, step_prev)
        confirm_res = client.post(
            "/api/auth/mfa/confirm",
            headers={"Authorization": f"Bearer {admin_tok}"},
            json={"code": code_prev},
        )
        assert confirm_res.status_code == 200, confirm_res.text
        recovery_codes = confirm_res.json()["recovery_codes"]
        assert len(recovery_codes) == 8

        # Recovery codes stored hashed in DB
        db = SessionLocal()
        try:
            rc_rows = db.query(MfaRecoveryCode).filter(MfaRecoveryCode.user_id == plat_admin_id).all()
            assert len(rc_rows) == 8
            assert all(r.code_hash != rc for r, rc in zip(rc_rows, recovery_codes))
        finally:
            db.close()

        # Next login now requires MFA challenge!
        mfa_login = client.post("/api/auth/login", json={"email": mfa_admin_email, "password": "PlatAdmin@123"}).json()
        assert mfa_login["mfa_required"] is True
        assert mfa_login["access_token"] is None
        challenge_tok = mfa_login["mfa_challenge_token"]
        assert challenge_tok

        # Challenge token MUST NOT be accepted on regular authenticated endpoints (401)
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {challenge_tok}"}).status_code == 401
        assert client.get("/api/v1/foundation/capabilities", headers={"Authorization": f"Bearer {challenge_tok}"}).status_code == 401

        # Verify MFA with current timestep TOTP -> succeeds
        step_now = int(time.time() // 30)
        code_now = _totp_at_counter(secret, step_now)
        ver_ok = client.post("/api/auth/mfa/verify", json={"mfa_challenge_token": challenge_tok, "code": code_now})
        assert ver_ok.status_code == 200, ver_ok.text
        mfa_access_tok = ver_ok.json()["access_token"]
        assert mfa_access_tok

        # Replaying the SAME TOTP timestep on a new login MUST fail (401)
        mfa_login2 = client.post("/api/auth/login", json={"email": mfa_admin_email, "password": "PlatAdmin@123"}).json()
        challenge_tok2 = mfa_login2["mfa_challenge_token"]
        replay = client.post("/api/auth/mfa/verify", json={"mfa_challenge_token": challenge_tok2, "code": code_now})
        assert replay.status_code == 401

        # Recovery code succeeds once, then reuse is rejected (401)
        rec_code = recovery_codes[0]
        rec_ok = client.post("/api/auth/mfa/verify", json={"mfa_challenge_token": challenge_tok2, "code": rec_code})
        assert rec_ok.status_code == 200

        mfa_login3 = client.post("/api/auth/login", json={"email": mfa_admin_email, "password": "PlatAdmin@123"}).json()
        rec_reuse = client.post("/api/auth/mfa/verify", json={"mfa_challenge_token": mfa_login3["mfa_challenge_token"], "code": rec_code})
        assert rec_reuse.status_code == 401

        # Role-specific enforcement: ENFORCE_ADMIN_MFA=True forces unenrolled ops_admin through mfa_setup
        # while Patient logs in normally
        monkeypatch.setattr(settings, "ENFORCE_ADMIN_MFA", True)
        pat_normal = client.post("/api/auth/login", json={"email": "ramesh.kumar@rural.in", "password": "Patient@12345"})
        assert pat_normal.status_code == 200 and pat_normal.json()["access_token"]

        enforced = client.post("/api/auth/login", json={"email": unenrolled_admin_email, "password": "OpsAdmin@123"}).json()
        assert enforced["mfa_required"] is True
        assert enforced["mfa_enrollment_required"] is True
        setup_tok = enforced["mfa_challenge_token"]
        # mfa_setup token cannot bypass auth to hit protected routes
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {setup_tok}"}).status_code == 401

        # Complete forced setup -> returns live access_token
        ops_enroll = client.post("/api/auth/mfa/enroll", json={"mfa_challenge_token": setup_tok}).json()
        ops_code = _totp_at_counter(ops_enroll["manual_entry_key"], int(time.time() // 30))
        ops_confirm = client.post(
            "/api/auth/mfa/confirm",
            json={"mfa_challenge_token": setup_tok, "code": ops_code},
        )
        assert ops_confirm.status_code == 200
        assert ops_confirm.json()["access_token"]

        # Super Admin MFA reset workflow (non-super-admin cannot reset, super admin can reset with audit reason)
        monkeypatch.setattr(settings, "ENFORCE_ADMIN_MFA", False)
        super_tok = client.post("/api/auth/login", json={"email": "admin@ruralhealth.org", "password": "Admin@12345"}).json()["access_token"]
        assert client.post(
            "/api/auth/mfa/reset",
            headers={"Authorization": f"Bearer {pat_tok}"},
            json={"user_id": plat_admin_id, "reason": "Unauthorized test"},
        ).status_code == 403

        reset_res = client.post(
            "/api/auth/mfa/reset",
            headers={"Authorization": f"Bearer {super_tok}"},
            json={"user_id": plat_admin_id, "reason": "Authenticator device lost during travel"},
        )
        assert reset_res.status_code == 200
        # Prior verified MFA access token is revoked after MFA reset
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {mfa_access_tok}"}).status_code == 401


def test_session_management_refresh_rotation_and_logout_revocation():
    with TestClient(app) as client:
        s1 = client.post("/api/auth/login", json={"email": "ramesh.kumar@rural.in", "password": "Patient@12345"}).json()
        s2 = client.post("/api/auth/login", json={"email": "ramesh.kumar@rural.in", "password": "Patient@12345"}).json()
        tok1, ref1 = s1["access_token"], s1["refresh_token"]
        tok2, ref2 = s2["access_token"], s2["refresh_token"]

        # Refresh token rotation: ref1 yields new tokens and immediately invalidates old ref1
        rot = client.post("/api/auth/refresh", json={"refresh_token": ref1})
        assert rot.status_code == 200
        new_tok1 = rot.json()["access_token"]
        new_ref1 = rot.json()["refresh_token"]
        assert new_ref1 != ref1
        assert client.post("/api/auth/refresh", json={"refresh_token": ref1}).status_code == 401

        # Old access token tok1 has rotated jti so backend rejects it
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok1}"}).status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_tok1}"}).status_code == 200

        # List sessions via tok2 and confirm is_current flag + at least 2 active sessions
        sessions = client.get("/api/auth/sessions", headers={"Authorization": f"Bearer {tok2}"}).json()
        active = [s for s in sessions if s["is_active"]]
        assert len(active) >= 2
        assert any(s["is_current"] for s in active)

        # Revoke all OTHER sessions keeping tok2 active
        rev_all = client.post(
            "/api/auth/sessions/revoke-all",
            headers={"Authorization": f"Bearer {tok2}"},
            json={"keep_current": True},
        )
        assert rev_all.status_code == 200
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_tok1}"}).status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok2}"}).status_code == 200

        # Logout revokes tok2 immediately
        lo = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {tok2}"})
        assert lo.status_code == 200
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok2}"}).status_code == 401
        assert client.post("/api/auth/refresh", json={"refresh_token": ref2}).status_code == 401
