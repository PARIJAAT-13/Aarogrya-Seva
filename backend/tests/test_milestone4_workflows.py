import os
import uuid
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.user import User, UserRole
from app.services.email_service import _get_smtp_config, clear_mock_email_outbox, get_mock_email_outbox


def _create_user(role: str, password: str = "StrongPass!123") -> tuple[int, str]:
    db = SessionLocal()
    try:
        email = f"m4_{role}_{uuid.uuid4().hex[:8]}@example.com"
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


def test_smtp_railway_lowercase_and_from_aliases():
    with (
        patch.object(settings, "SMTP_PROVIDER", "smtp"),
        patch.object(settings, "SMTP_HOST", "smtp.gmail.com"),
        patch.object(settings, "SMTP_FROM_EMAIL", ""),
        patch.object(settings, "SMTP_USERNAME", ""),
        patch.object(settings, "SMTP_USER", ""),
        patch.object(settings, "SMTP_PASSWORD", ""),
        patch.dict(os.environ, {"SMTP_FROM": "owner@gmail.com", "SMTP_password": "app-secret-password"}),
    ):
        cfg = _get_smtp_config()
        assert cfg["from_email"] == "owner@gmail.com"
        assert cfg["username"] == "owner@gmail.com"
        assert cfg["password"] == "app-secret-password"


def test_milestone4_patient_doctor_clinic_staff_and_asha_workflows():
    _, sup_email = _create_user(UserRole.SUPER_ADMIN.value)
    clear_mock_email_outbox()

    with TestClient(app) as client:
        with (
            patch.object(settings, "SMTP_PROVIDER", "dev_mock"),
            patch.object(settings, "OTP_IP_HOURLY_LIMIT", 1000),
        ):
            # 1. Patient Registration, Login, Knowledge Base, Symptoms, Simplification, Translation, Logout
            pat_email = f"m4_pat_{uuid.uuid4().hex[:8]}@example.com"
            reg = client.post(
                "/api/auth/register/patient",
                json={
                    "email": pat_email,
                    "password": "PatientPass!123",
                    "full_name": "Ramesh Synthetic",
                    "phone_number": "+919876500001",
                    "date_of_birth": "1990-01-01",
                    "gender": "Male",
                    "village": "Rampur",
                    "district": "Sitapur",
                    "state": "Uttar Pradesh",
                    "preferred_language": "Hindi",
                },
            )
            assert reg.status_code == 201, reg.text
            pat_tok = reg.json()["access_token"]
            pat_hdr = {"Authorization": f"Bearer {pat_tok}"}

            assert client.get("/api/ai/knowledge-base", headers=pat_hdr).status_code == 200
            assert client.get("/api/ai/symptoms", headers=pat_hdr).status_code == 200
            simp = client.post("/api/ai/simplify", headers=pat_hdr, json={"text": "Hypertension stage 1, take Tab Amlodipine 5mg OD", "target_language": "Hindi"})
            assert simp.status_code == 200
            trans = client.post("/api/ai/translate", headers=pat_hdr, json={"text": "Take 1 tablet after food", "target_language": "Hindi"})
            assert trans.status_code == 200
            caps = client.get("/api/v1/voice/capabilities", headers=pat_hdr)
            assert caps.status_code == 200
            assert caps.json()["active_live_provider"] == "gemini_live"

            # Patient blocked from admin portal
            assert client.get("/api/v1/admin/executive-overview", headers=pat_hdr).status_code == 403

            # 2. Super Admin creates Doctor, Clinic Staff, and ASHA Worker via /admin/users/create
            sup_tok = client.post("/api/v1/auth/login", json={"identifier": sup_email, "password": "StrongPass!123"}).json()["access_token"]
            sup_hdr = {"Authorization": f"Bearer {sup_tok}"}

            for role_name, full_name in (
                ("healthcare_professional", "Dr. Kavita"),
                ("clinic_staff", "Sunil Coordinator"),
                ("healthcare_worker", "Geeta ASHA"),
            ):
                u_email = f"m4_{role_name}_{uuid.uuid4().hex[:6]}@example.com"
                cr = client.post(
                    "/api/v1/admin/users/create",
                    headers=sup_hdr,
                    json={
                        "full_name": full_name,
                        "email": u_email,
                        "role": role_name,
                        "clinic_or_organization": "PHC Rampur",
                        "department_or_designation": role_name,
                        "send_invitation": True,
                        "reason": "m4_workflow_validation",
                    },
                )
                assert cr.status_code == 201, cr.text
                inv_url = get_mock_email_outbox()[-1]["setup_url"]
                inv_tok = inv_url.split("token=")[-1]
                acc = client.post("/api/v1/auth/invitation/accept", json={"token": inv_tok, "new_password": "RoleUser!123"})
                assert acc.status_code == 200
                role_tok = acc.json()["access_token"]
                role_hdr = {"Authorization": f"Bearer {role_tok}"}
                assert acc.json()["user"]["role"] == role_name

                # Non-admin roles cannot access admin APIs
                assert client.get("/api/v1/admin/users", headers=role_hdr).status_code == 403

                # Logout revokes session
                assert client.post("/api/v1/auth/logout", headers=role_hdr).status_code == 200
                assert client.get("/api/auth/me", headers=role_hdr).status_code == 401
