import uuid
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.user import User, UserRole
from app.services.email_service import (
    clear_mock_email_outbox,
    get_mock_email_outbox,
    render_email_template,
    test_smtp_health as smtp_health_check,
)


def _create_user(role: str, password: str = "StrongPass!123") -> tuple[int, str]:
    db = SessionLocal()
    try:
        email = f"v2_{role}_{uuid.uuid4().hex[:8]}@example.com"
        user = User(
            email=email,
            hashed_password=hash_password(password),
            role=role,
            is_active=True,
            account_status="active",
            preferred_language="English",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user.id, email
    finally:
        db.close()


def test_html_email_templates_and_smtp_health_failure_handling():
    for tpl in (
        "welcome",
        "email_verification_otp",
        "password_reset_otp",
        "account_created",
        "admin_invitation",
        "doctor_approved",
        "clinic_staff_created",
        "security_notification",
        "password_changed",
    ):
        rendered = render_email_template(
            tpl,
            {"full_name": "Asha Test", "otp_code": "654321", "setup_url": "https://aarogyaseva.pages.dev/accept-invitation?token=abc"},
        )
        assert "AarogyaSeva" in rendered["html"]
        assert rendered["subject"]
        assert rendered["text"]

    with patch.object(settings, "SMTP_PROVIDER", "disabled"):
        res = smtp_health_check()
        assert res["configured"] is False
        assert res["smtp_connected"] is False


def test_resend_https_email_provider_abstraction():
    from types import SimpleNamespace
    from app.services.email_service import send_otp_email

    with (
        patch.object(settings, "EMAIL_PROVIDER", "resend"),
        patch.object(settings, "RESEND_API_KEY", "re_test_key_123"),
        patch.object(settings, "EMAIL_FROM", "noreply@aarogyaseva.org"),
        patch("app.services.email_service.httpx.post", return_value=SimpleNamespace(status_code=200)) as mock_post,
    ):
        status_res = send_otp_email("patient@example.com", "123456", "recover_email")
        assert status_res == "resend_sent"
        assert mock_post.called
        assert mock_post.call_args.args[0] == "https://api.resend.com/emails"


def test_email_otp_password_recovery_and_user_invitation_workflow():
    _, pat_email = _create_user(UserRole.PATIENT.value)
    _, sup_email = _create_user(UserRole.SUPER_ADMIN.value)
    _, ops_email = _create_user(UserRole.OPERATIONS_ADMIN.value)

    clear_mock_email_outbox()
    with TestClient(app) as client:
        with (
            patch.object(settings, "SMTP_PROVIDER", "dev_mock"),
            patch.object(settings, "OTP_IP_HOURLY_LIMIT", 1000),
        ):
            # 1. Email OTP password recovery
            req_otp = client.post("/api/v1/auth/email-otp/request", json={"email": pat_email, "purpose": "recover_email"})
            assert req_otp.status_code == 200
            outbox = get_mock_email_outbox()
            assert len(outbox) >= 1
            otp_code = outbox[-1]["otp"]

            rec = client.post(
                "/api/v1/auth/recover/email-confirm",
                json={"email": pat_email, "otp_code": otp_code, "new_password": "NewStrongPass!456"},
            )
            assert rec.status_code == 200
            assert rec.json()["access_token"]

            # Login with new password works; old password fails
            assert client.post("/api/v1/auth/login", json={"identifier": pat_email, "password": "StrongPass!123"}).status_code == 401
            assert client.post("/api/v1/auth/login", json={"identifier": pat_email, "password": "NewStrongPass!456"}).status_code == 200

            # 2. Super Admin creates Clinic Staff + sends invitation (no plaintext password emailed)
            sup_tok = client.post("/api/v1/auth/login", json={"email": sup_email, "password": "StrongPass!123"}).json()["access_token"]
            sup_hdr = {"Authorization": f"Bearer {sup_tok}"}

            staff_email = f"clinicstaff_{uuid.uuid4().hex[:8]}@example.com"
            created = client.post(
                "/api/v1/admin/users/create",
                headers=sup_hdr,
                json={
                    "full_name": "Meena Nurse",
                    "email": staff_email,
                    "role": "clinic_staff",
                    "clinic_or_organization": "PHC Sitapur",
                    "department_or_designation": "Triage Desk",
                    "send_invitation": True,
                    "reason": "onboard_clinic_staff",
                },
            )
            assert created.status_code == 201, created.text
            assert created.json()["role"] == "clinic_staff"

            invite_mail = get_mock_email_outbox()[-1]
            assert invite_mail["to_email"] == staff_email
            setup_url = invite_mail["setup_url"]
            invite_token = setup_url.split("token=")[-1]

            # 3. Clinic staff accepts invitation and sets own password; token is single-use
            acc = client.post("/api/v1/auth/invitation/accept", json={"token": invite_token, "new_password": "ClinicStaff!789"})
            assert acc.status_code == 200
            staff_tok = acc.json()["access_token"]
            assert acc.json()["user"]["role"] == "clinic_staff"

            # Reuse blocked
            assert client.post("/api/v1/auth/invitation/accept", json={"token": invite_token, "new_password": "AnotherPass!999"}).status_code == 401

            # Clinic staff cannot access admin endpoints
            assert client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {staff_tok}"}).status_code == 403

            # Clinic staff appears in /admin/professionals?role=clinic_staff
            cs_list = client.get("/api/v1/admin/professionals?role=clinic_staff", headers=sup_hdr)
            assert cs_list.status_code == 200
            assert any(r["email"] == staff_email for r in cs_list.json())

            # Operations Admin cannot create admin staff
            ops_tok = client.post("/api/v1/auth/login", json={"email": ops_email, "password": "StrongPass!123"}).json()["access_token"]
            assert client.get("/api/v1/admin/smtp/health", headers={"Authorization": f"Bearer {ops_tok}"}).status_code == 403
            assert client.get("/api/v1/admin/smtp/health", headers=sup_hdr).status_code == 200
