import uuid
from fastapi.testclient import TestClient

from app.cli.provision_super_admin import provision_super_admin
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.user import User, UserRole
from app.models.worker import HealthcareWorkerProfile


def _create_user_with_role(role: str, password: str = "StrongPass!123") -> tuple[int, str]:
    db = SessionLocal()
    try:
        email = f"admintest_{role}_{uuid.uuid4().hex[:8]}@example.com"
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
        if role in (UserRole.HEALTHCARE_PROFESSIONAL.value, UserRole.HEALTHCARE_WORKER.value):
            wp = HealthcareWorkerProfile(
                user_id=user.id,
                full_name=f"Test {role}",
                phone_number="+919999900001",
                qualification="MBBS" if role == UserRole.HEALTHCARE_PROFESSIONAL.value else "ANM",
                healthcare_facility="PHC Rampur",
                designation="Doctor" if role == UserRole.HEALTHCARE_PROFESSIONAL.value else "ASHA Worker",
                license_number=f"LIC-{uuid.uuid4().hex[:6]}",
            )
            db.add(wp)
            db.commit()
        return user.id, email
    finally:
        db.close()


def _login(client: TestClient, email: str, password: str = "StrongPass!123"):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def test_admin_portal_access_control_and_role_isolation():
    _, pat_email = _create_user_with_role(UserRole.PATIENT.value)
    _, doc_email = _create_user_with_role(UserRole.HEALTHCARE_PROFESSIONAL.value)
    _, asha_email = _create_user_with_role(UserRole.HEALTHCARE_WORKER.value)
    _, admin_email = _create_user_with_role(UserRole.OPERATIONS_ADMIN.value)
    _, super_email = _create_user_with_role(UserRole.SUPER_ADMIN.value)

    with TestClient(app) as client:
        # 1. Unauthenticated returns 401
        assert client.get("/api/v1/admin/executive-overview").status_code == 401
        assert client.get("/api/v1/admin/system-health").status_code == 401

        # 2. Invalid credentials rejected with 401
        bad_login = _login(client, super_email, "WrongPassword999!")
        assert bad_login.status_code == 401

        # 3-5. Patient, Doctor, ASHA worker get 403 on admin endpoints
        for email in (pat_email, doc_email, asha_email):
            res = _login(client, email)
            assert res.status_code == 200
            tok = res.json()["access_token"]
            hdr = {"Authorization": f"Bearer {tok}"}
            assert client.get("/api/v1/admin/executive-overview", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/users", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/system-health", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/audit-logs", headers=hdr).status_code == 403

        # 6. Operations Admin can access executive overview + system health, but NOT Super Admin delete
        ops_tok = _login(client, admin_email).json()["access_token"]
        ops_hdr = {"Authorization": f"Bearer {ops_tok}"}
        ov = client.get("/api/v1/admin/executive-overview", headers=ops_hdr)
        assert ov.status_code == 200
        ov_data = ov.json()
        assert "administrators" in ov_data["users"]
        assert isinstance(ov_data["recent_registrations"], list)

        sh = client.get("/api/v1/admin/system-health", headers=ops_hdr)
        assert sh.status_code == 200
        sh_data = sh.json()
        assert sh_data["database"]["status"] == "connected"
        assert "gemini_ai" in sh_data and "api_key" not in str(sh_data["gemini_ai"]).lower()

        # Non-super-admin cannot delete user
        victim_id, _ = _create_user_with_role(UserRole.PATIENT.value)
        assert client.delete(f"/api/v1/admin/users/{victim_id}?reason=cleanup_test", headers=ops_hdr).status_code == 403

        # 7. Super Admin can delete non-admin user, cannot delete self or another super_admin
        sup_res = _login(client, super_email)
        assert sup_res.status_code == 200
        sup_tok = sup_res.json()["access_token"]
        sup_id = sup_res.json()["user"]["id"]
        sup_hdr = {"Authorization": f"Bearer {sup_tok}"}

        assert client.delete(f"/api/v1/admin/users/{sup_id}?reason=self_delete", headers=sup_hdr).status_code == 400
        del_res = client.delete(f"/api/v1/admin/users/{victim_id}?reason=valid_cleanup_reason", headers=sup_hdr)
        assert del_res.status_code == 200 and del_res.json()["deleted"] is True

        # 8. Doctor & ASHA filtering
        docs = client.get("/api/v1/admin/professionals?role=healthcare_professional", headers=sup_hdr)
        assert docs.status_code == 200
        assert all(r["role"] == "healthcare_professional" for r in docs.json())

        ashas = client.get("/api/v1/admin/professionals?role=healthcare_worker", headers=sup_hdr)
        assert ashas.status_code == 200
        assert all(r["role"] == "healthcare_worker" for r in ashas.json())

        # 9. Audit logs recorded & immutable (no DELETE/PUT/PATCH)
        audits = client.get("/api/v1/admin/audit-logs", headers=sup_hdr)
        assert audits.status_code == 200
        assert any(ev["action"] == "USER_DELETED" for ev in audits.json()["items"])
        assert client.delete("/api/v1/admin/audit-logs", headers=sup_hdr).status_code in (404, 405)

        # 10. Logout invalidates session
        lo = client.post("/api/v1/auth/logout", headers=sup_hdr)
        assert lo.status_code == 200
        assert client.get("/api/v1/admin/executive-overview", headers=sup_hdr).status_code == 401


def test_super_admin_cli_refuses_patient_promotion():
    _, pat_email = _create_user_with_role(UserRole.PATIENT.value)
    rc = provision_super_admin(email=pat_email, create_additional=True)
    assert rc == 2


def test_unified_login_hierarchy_user_activity_and_staff_provisioning():
    _, pat_email = _create_user_with_role(UserRole.PATIENT.value)
    _, aud_email = _create_user_with_role(UserRole.SECURITY_AUDITOR.value)
    _, ops_email = _create_user_with_role(UserRole.OPERATIONS_ADMIN.value)
    sup_id, sup_email = _create_user_with_role(UserRole.SUPER_ADMIN.value)

    with TestClient(app) as client:
        # Unified login using identifier + remember_me
        pat_res = client.post("/api/v1/auth/login", json={"identifier": pat_email, "password": "StrongPass!123", "remember_me": True})
        assert pat_res.status_code == 200
        assert pat_res.json()["user"]["role"] == "patient"

        # Security Auditor can read audit logs & user activity, cannot modify roles or provision staff
        aud_tok = _login(client, aud_email).json()["access_token"]
        aud_hdr = {"Authorization": f"Bearer {aud_tok}"}
        assert client.get("/api/v1/admin/audit-logs", headers=aud_hdr).status_code == 200
        assert client.patch(f"/api/v1/admin/users/{sup_id}/role", headers=aud_hdr, json={"role": "patient", "reason": "attempt"}).status_code == 403
        assert client.post("/api/v1/admin/staff", headers=aud_hdr, json={
            "email": f"newstaff_{uuid.uuid4().hex[:6]}@example.com",
            "role": "operations_admin",
            "confirm_password": "StrongPass!123",
            "reason": "unauthorized_test",
        }).status_code == 403

        # Operations Admin cannot provision staff
        ops_tok = _login(client, ops_email).json()["access_token"]
        ops_hdr = {"Authorization": f"Bearer {ops_tok}"}
        assert client.post("/api/v1/admin/staff", headers=ops_hdr, json={
            "email": f"newstaff_{uuid.uuid4().hex[:6]}@example.com",
            "role": "content_manager",
            "confirm_password": "StrongPass!123",
            "reason": "unauthorized_test",
        }).status_code == 403

        # Super Admin can view user activity (including patient login) & staff, and provision staff with reauth
        sup_tok = _login(client, sup_email).json()["access_token"]
        sup_hdr = {"Authorization": f"Bearer {sup_tok}"}
        act = client.get("/api/v1/admin/user-activity?role_group=patients", headers=sup_hdr)
        assert act.status_code == 200
        act_data = act.json()
        assert any(it["email"] == pat_email for it in act_data["items"])
        assert len(act_data["recent_auth_events"]) >= 1

        staff_list = client.get("/api/v1/admin/staff", headers=sup_hdr)
        assert staff_list.status_code == 200
        assert any(s["email"] == sup_email for s in staff_list.json())

        # Wrong confirm_password rejected
        bad_prov = client.post("/api/v1/admin/staff", headers=sup_hdr, json={
            "email": f"newstaff_{uuid.uuid4().hex[:6]}@example.com",
            "role": "content_manager",
            "confirm_password": "WrongPassword",
            "reason": "valid_audit_reason",
        })
        assert bad_prov.status_code == 403

        # Valid Super Admin staff provisioning succeeds
        ok_prov = client.post("/api/v1/admin/staff", headers=sup_hdr, json={
            "email": f"newstaff_{uuid.uuid4().hex[:6]}@example.com",
            "role": "content_manager",
            "confirm_password": "StrongPass!123",
            "reason": "onboarding_content_mgr",
        })
        assert ok_prov.status_code == 201
        assert ok_prov.json()["role"] == "content_manager"
        assert ok_prov.json()["temporary_password"]

