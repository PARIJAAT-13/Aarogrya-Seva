import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.rbac import seed_rbac_and_foundation
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.auth_security import OtpChallenge
from app.models.enterprise import AuditEvent
from app.models.user import User, UserRole
from app.services.email_service import clear_mock_email_outbox, get_mock_email_outbox


def _register_patient(client: TestClient) -> dict:
    email = f"p6_pat_{uuid.uuid4().hex[:8]}@rural.in"
    r = client.post(
        "/api/auth/register/patient",
        json={
            "email": email,
            "password": "Patient@12345",
            "full_name": "Sita Devi",
            "phone_number": "9812345670",
            "date_of_birth": "1991-03-15",
            "gender": "Female",
            "village": "Rampur",
            "district": "Varanasi",
            "state": "Uttar Pradesh",
            "preferred_language": "Hindi",
        },
    )
    assert r.status_code == 201, r.text
    return {"email": email, "token": r.json()["access_token"], "user_id": r.json()["user"]["id"]}


def test_security_headers_and_auth_methods_endpoint():
    with TestClient(app) as client:
        h = client.get("/api/v1/health")
        assert h.status_code == 200
        assert h.headers.get("x-content-type-options") == "nosniff"
        assert h.headers.get("x-frame-options") == "DENY"
        assert h.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
        assert "microphone=(self)" in (h.headers.get("permissions-policy") or "")
        assert h.headers.get("x-request-id")

        with patch.object(settings, "ENVIRONMENT", "production"), patch.object(settings, "ENABLE_DEMO_SHORTCUTS", True):
            m = client.get("/api/auth/methods")
            assert m.status_code == 200
            assert m.json()["demo_shortcuts_enabled"] is False
            assert m.json()["email_password"] is True
            assert m.json()["mfa_supported"] is True


def test_login_account_lockout_after_five_failures():
    with TestClient(app) as client:
        pat = _register_patient(client)
        for _ in range(5):
            r = client.post("/api/auth/login", json={"email": pat["email"], "password": "WrongPassword!"})
            assert r.status_code == 401

        locked = client.post("/api/auth/login", json={"email": pat["email"], "password": "Patient@12345"})
        assert locked.status_code == 429
        assert "too many failed login attempts" in locked.json()["detail"].lower()


def test_email_otp_login_replay_expiry_change_email_and_recovery():
    clear_mock_email_outbox()
    with TestClient(app) as client:
        pat = _register_patient(client)
        hdr = {"Authorization": f"Bearer {pat['token']}"}

        # Disabled SMTP returns 503 cleanly
        with patch.object(settings, "SMTP_PROVIDER", "disabled"):
            dis = client.post("/api/auth/email-otp/request", json={"email": pat["email"], "purpose": "login_email"})
            assert dis.status_code == 503

        # Dev mock SMTP in non-production issues 6-digit OTP without returning it in API response
        with (
            patch.object(settings, "ENVIRONMENT", "development"),
            patch.object(settings, "SMTP_PROVIDER", "dev_mock"),
            patch.object(settings, "OTP_RESEND_COOLDOWN_SECONDS", 0),
            patch.object(settings, "OTP_IP_HOURLY_LIMIT", 200),
        ):
            req = client.post("/api/auth/email-otp/request", json={"email": pat["email"], "purpose": "login_email"})
            assert req.status_code == 200
            assert "verification code" in req.json()["message"].lower()

            outbox = get_mock_email_outbox()
            assert len(outbox) == 1
            otp = outbox[-1]["otp"]
            assert len(otp) == 6 and otp.isdigit()

            # Wrong OTP rejected
            bad = client.post(
                "/api/auth/email-otp/verify",
                json={"email": pat["email"], "purpose": "login_email", "otp_code": "000000" if otp != "000000" else "111111"},
            )
            assert bad.status_code == 401

            # Correct OTP succeeds
            ok = client.post(
                "/api/auth/email-otp/verify",
                json={"email": pat["email"], "purpose": "login_email", "otp_code": otp},
            )
            assert ok.status_code == 200
            assert ok.json()["access_token"]

            # Replay rejected
            replay = client.post(
                "/api/auth/email-otp/verify",
                json={"email": pat["email"], "purpose": "login_email", "otp_code": otp},
            )
            assert replay.status_code == 401

            # Change email via verified OTP
            new_email = f"p6_new_{uuid.uuid4().hex[:8]}@rural.in"
            req_chg = client.post("/api/auth/email-otp/request", json={"email": new_email, "purpose": "change_email"})
            assert req_chg.status_code == 200
            chg_otp = get_mock_email_outbox()[-1]["otp"]
            chg = client.post("/api/auth/email/change", headers=hdr, json={"new_email": new_email, "otp_code": chg_otp})
            assert chg.status_code == 200
            assert chg.json()["email"] == new_email

            # Password recovery via verified email OTP
            req_rec = client.post("/api/auth/email-otp/request", json={"email": new_email, "purpose": "recover_email"})
            assert req_rec.status_code == 200
            rec_otp = get_mock_email_outbox()[-1]["otp"]
            rec = client.post(
                "/api/auth/recover/email-confirm",
                json={"email": new_email, "otp_code": rec_otp, "new_password": "NewPatient@12345"},
            )
            assert rec.status_code == 200
            assert rec.json()["access_token"]

            # Expiry check
            req_exp = client.post("/api/auth/email-otp/request", json={"email": new_email, "purpose": "login_email"})
            assert req_exp.status_code == 200
            exp_otp = get_mock_email_outbox()[-1]["otp"]
            db = SessionLocal()
            try:
                latest = db.query(OtpChallenge).order_by(OtpChallenge.id.desc()).first()
                latest.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
                db.commit()
            finally:
                db.close()
            exp_res = client.post(
                "/api/auth/email-otp/verify",
                json={"email": new_email, "purpose": "login_email", "otp_code": exp_otp},
            )
            assert exp_res.status_code == 401


def test_professional_registration_pending_approval_and_admin_approval():
    with TestClient(app) as client:
        doc_email = f"p6_doc_{uuid.uuid4().hex[:8]}@clinic.in"
        reg = client.post(
            "/api/auth/register/professional",
            json={
                "email": doc_email,
                "password": "Doctor@12345",
                "full_name": "Dr. Ananya Rao",
                "phone_number": "9899887766",
                "role_type": "doctor",
                "qualification": "MBBS, MD",
                "healthcare_facility": "District Hospital Sitapur",
                "designation": "Medical Officer",
                "license_number": "MCI-998877",
            },
        )
        assert reg.status_code == 201, reg.text
        assert reg.json()["account_status"] == "pending_approval"

        # Cannot log in while pending approval
        denied = client.post("/api/auth/login", json={"email": doc_email, "password": "Doctor@12345"})
        assert denied.status_code == 403
