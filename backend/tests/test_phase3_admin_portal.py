import time
import uuid
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.core.rbac import seed_rbac_and_foundation
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.enterprise import AuditEvent, FeatureFlag, SystemSetting
from app.models.user import User, UserRole
from app.models.worker import HealthcareWorkerProfile
from app.services.audit_service import verify_audit_chain
from app.services.mfa_service import _totp_at_counter


def _login(client: TestClient, email: str, password: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _create_user_with_role(email: str, password: str, role: str) -> int:
    db = SessionLocal()
    try:
        seed_rbac_and_foundation(db)
        u = User(
            email=email,
            hashed_password=hash_password(password),
            role=role,
            is_active=True,
            account_status="active",
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        return u.id
    finally:
        db.close()


def test_phase3_rbac_boundaries_and_privilege_escalation_blocked():
    with TestClient(app) as client:
        super_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        patient_tok = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        asha_tok = _login(client, "sunita.devi@asha.in", "Asha@12345")

        plat_email = f"p3_plat_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        support_email = f"p3_supp_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        auditor_email = f"p3_aud_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        target_email = f"p3_pat_{uuid.uuid4().hex[:6]}@aarogyaseva.in"

        plat_id = _create_user_with_role(plat_email, "Plat@12345", UserRole.PLATFORM_ADMIN.value)
        _create_user_with_role(support_email, "Supp@12345", UserRole.USER_SUPPORT_ADMIN.value)
        _create_user_with_role(auditor_email, "Aud@12345", UserRole.SECURITY_AUDITOR.value)
        target_id = _create_user_with_role(target_email, "Pat@12345", UserRole.PATIENT.value)

        plat_tok = _login(client, plat_email, "Plat@12345")
        supp_tok = _login(client, support_email, "Supp@12345")
        aud_tok = _login(client, auditor_email, "Aud@12345")

        # 1. Patients & ASHA workers denied across all admin endpoints (403)
        for tok in (patient_tok, asha_tok):
            hdr = {"Authorization": f"Bearer {tok}"}
            assert client.get("/api/v1/admin/executive-overview", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/users", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/patients", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/database/overview", headers=hdr).status_code == 403
            assert client.get("/api/v1/admin/ai/overview", headers=hdr).status_code == 403

        # 2. Security Auditor has read-only audit/db/security/analytics access, blocked from mutations (403)
        aud_hdr = {"Authorization": f"Bearer {aud_tok}"}
        assert client.get("/api/v1/admin/executive-overview", headers=aud_hdr).status_code == 200
        assert client.get("/api/v1/admin/audit-logs", headers=aud_hdr).status_code == 200
        assert client.get("/api/v1/admin/database/overview", headers=aud_hdr).status_code == 200
        assert client.get("/api/v1/admin/otp-security/overview", headers=aud_hdr).status_code == 200
        assert client.patch(
            f"/api/v1/admin/users/{target_id}/role",
            headers=aud_hdr,
            json={"role": "operations_admin", "reason": "Unauthorized auditor change"},
        ).status_code == 403
        assert client.post(
            "/api/v1/admin/database/backups",
            headers=aud_hdr,
            json={"backup_type": "logical_verification", "retention_days": 30},
        ).status_code == 403

        # 3. Privilege escalation blocked: Platform Admin cannot elevate anyone to super_admin or self-elevate
        plat_hdr = {"Authorization": f"Bearer {plat_tok}"}
        esc1 = client.patch(
            f"/api/v1/admin/users/{target_id}/role",
            headers=plat_hdr,
            json={"role": "super_admin", "reason": "Attempt privilege escalation"},
        )
        assert esc1.status_code == 403

        esc2 = client.patch(
            f"/api/v1/admin/users/{plat_id}/role",
            headers=plat_hdr,
            json={"role": "super_admin", "reason": "Attempt self escalation"},
        )
        assert esc2.status_code == 403

        # Platform Admin also cannot modify super_admin permissions or grant roles:manage
        assert client.put(
            "/api/v1/foundation/rbac/roles/super_admin/permissions",
            headers=plat_hdr,
            json={"permission_codes": ["admin:portal"]},
        ).status_code == 403
        assert client.put(
            "/api/v1/foundation/rbac/roles/operations_admin/permissions",
            headers=plat_hdr,
            json={"permission_codes": ["admin:portal", "roles:manage"]},
        ).status_code == 403

        # 4. Super Admin can manage roles safely and suspend/activate accounts (suspending revokes sessions)
        super_hdr = {"Authorization": f"Bearer {super_tok}"}
        role_ok = client.patch(
            f"/api/v1/admin/users/{target_id}/role",
            headers=super_hdr,
            json={"role": "operations_admin", "reason": "Promoted for regional district operations"},
        )
        assert role_ok.status_code == 200 and role_ok.json()["role"] == "operations_admin"

        target_tok = _login(client, target_email, "Pat@12345")
        susp = client.patch(
            f"/api/v1/admin/users/{target_id}/status",
            headers=super_hdr,
            json={"account_status": "suspended", "reason": "Compliance suspension test"},
        )
        assert susp.status_code == 200 and susp.json()["is_active"] is False
        # Suspended user's token immediately rejected
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {target_tok}"}).status_code == 403

        # User Support Admin can view masked patient & tickets, blocked from sensitive view (403)
        supp_hdr = {"Authorization": f"Bearer {supp_tok}"}
        assert client.get("/api/v1/admin/patients", headers=supp_hdr).status_code == 200
        assert client.get("/api/v1/admin/tickets", headers=supp_hdr).status_code == 200


def test_phase3_patient_masking_break_glass_and_professional_verification():
    with TestClient(app) as client:
        super_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        supp_email = f"p3_supp2_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        _create_user_with_role(supp_email, "Supp@12345", UserRole.USER_SUPPORT_ADMIN.value)
        supp_tok = _login(client, supp_email, "Supp@12345")

        super_hdr = {"Authorization": f"Bearer {super_tok}"}
        supp_hdr = {"Authorization": f"Bearer {supp_tok}"}

        # 1. Masked patient list hides email/phone/clinical records
        p_list = client.get("/api/v1/admin/patients", headers=supp_hdr)
        assert p_list.status_code == 200
        items = p_list.json()["items"]
        assert len(items) >= 1
        p0 = items[0]
        assert p0["masked"] is True
        assert "***@" in p0["email_masked"]
        assert "******" in p0["phone_masked"] or p0["phone_masked"] == "****"
        assert "medical_records" not in p0

        pid = p0["id"]
        assert client.get(f"/api/v1/admin/patients/{pid}", headers=supp_hdr).json()["masked"] is True

        # Support Admin denied break-glass sensitive view (403)
        assert client.post(
            f"/api/v1/admin/patients/{pid}/sensitive-view",
            headers=supp_hdr,
            json={"reason": "Support wants clinical data"},
        ).status_code == 403

        # Wrong password re-authentication rejected on break-glass (401)
        assert client.post(
            f"/api/v1/admin/patients/{pid}/sensitive-view",
            headers=super_hdr,
            json={"reason": "Emergency clinical verification", "confirm_password": "WrongPassword!"},
        ).status_code == 401

        # Valid break-glass sensitive view returns audited records
        bg_ok = client.post(
            f"/api/v1/admin/patients/{pid}/sensitive-view",
            headers=super_hdr,
            json={"reason": "Emergency compliance review by medical board", "confirm_password": "Admin@12345"},
        )
        assert bg_ok.status_code == 200
        assert bg_ok.json()["audited"] is True
        assert "patient" in bg_ok.json()

        # Verify audit log recorded PATIENT_SENSITIVE_ACCESS
        db = SessionLocal()
        try:
            ev = db.query(AuditEvent).filter(AuditEvent.action == "PATIENT_SENSITIVE_ACCESS").order_by(AuditEvent.id.desc()).first()
            assert ev is not None and ev.reason == "Emergency compliance review by medical board"
        finally:
            db.close()

        # 2. Professional credential verification workflow
        profs = client.get("/api/v1/admin/professionals", headers=super_hdr)
        assert profs.status_code == 200 and len(profs.json()) >= 1
        wp_id = profs.json()[0]["worker_profile_id"]
        rev = client.post(
            f"/api/v1/admin/professionals/{wp_id}/review",
            headers=super_hdr,
            json={"decision": "approved", "license_checked": True, "notes": "Verified NMC/state registry ID"},
        )
        assert rev.status_code == 200 and rev.json()["verification_status"] == "approved"


def test_phase3_ai_voice_otp_db_backups_content_notifications_tickets_and_audit():
    with TestClient(app) as client:
        super_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        pat_tok = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        hdr = {"Authorization": f"Bearer {super_tok}"}
        pat_hdr = {"Authorization": f"Bearer {pat_tok}"}

        # 1. Executive Dashboard with real DB figures & trend
        exec_res = client.get("/api/v1/admin/executive-overview?days=30", headers=hdr)
        assert exec_res.status_code == 200
        ex = exec_res.json()
        assert ex["users"]["total"] >= 3
        assert len(ex["trend"]) == 14
        assert ex["health"]["database"] == "connected"

        # Global search
        gs = client.get("/api/v1/admin/global-search?q=ramesh", headers=hdr)
        assert gs.status_code == 200
        assert len(gs.json()["patients"]) >= 1

        # 2. AI Control Centre: update key write-only, never returned raw, enforce live_ai_sevak feature flag
        ai_put = client.put(
            "/api/v1/admin/ai/config",
            headers=hdr,
            json={
                "model": "gpt-4o-mini",
                "max_output_tokens": 900,
                "rate_limit_per_minute": 25,
                "daily_limit_per_user": 250,
                "cost_alert_threshold_usd": 50.0,
                "live_ai_enabled": False,
                "api_key": "sk-test-super-secret-value-9999",
            },
        )
        assert ai_put.status_code == 200
        ai_get = client.get("/api/v1/admin/ai/overview", headers=hdr)
        assert ai_get.status_code == 200
        ai_body = ai_get.json()
        assert "sk-test-super-secret" not in str(ai_body)
        assert ai_body["api_key_hint"] == "...9999"
        assert ai_body["active_model"] == "gpt-4o-mini"

        # Sevak enforces live_ai_sevak=False!
        sev_res = client.post(
            "/api/sevak/chat",
            headers=pat_hdr,
            json={"message": "I have mild fever", "language": "English"},
        )
        assert sev_res.status_code == 200
        assert sev_res.json()["sevak_message"]["ai_engine"] == "Feature Flag Disabled"

        # Restore live_ai_sevak=True and clear test runtime key cleanly
        client.put(
            "/api/v1/admin/ai/config",
            headers=hdr,
            json={
                "model": "gpt-5.4-mini",
                "max_output_tokens": 1000,
                "rate_limit_per_minute": 20,
                "daily_limit_per_user": 200,
                "cost_alert_threshold_usd": 25.0,
                "live_ai_enabled": True,
            },
        )
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "ai.runtime_key_encrypted").first()
            if row:
                db.delete(row)
                db.commit()
        finally:
            db.close()

        # 3. Voice AI config & OTP Security Overview (zero secrets/OTPs exposed)
        assert client.get("/api/v1/admin/voice/overview", headers=hdr).status_code == 200
        otp_sec = client.get("/api/v1/admin/otp-security/overview", headers=hdr)
        assert otp_sec.status_code == 200
        assert "otp_hmac" not in otp_sec.text and "secret_encrypted" not in otp_sec.text

        # 4. Database Operations & Snapshot Backup Verification
        db_over = client.get("/api/v1/admin/database/overview", headers=hdr)
        assert db_over.status_code == 200
        assert db_over.json()["health"] == "connected"
        assert len(db_over.json()["table_stats"]) >= 10

        bk = client.post(
            "/api/v1/admin/database/backups",
            headers=hdr,
            json={"backup_type": "logical_verification", "retention_days": 30, "notes": "Automated Phase 3 test"},
        )
        assert bk.status_code == 201
        bk_id = bk.json()["id"]
        assert client.post(f"/api/v1/admin/database/backups/{bk_id}/verify", headers=hdr).status_code == 200

        # 5. Content Approval + Notifications + Support Tickets + Searchable Audit Logs & CSV
        c_over = client.get("/api/v1/admin/content/overview", headers=hdr)
        assert c_over.status_code == 200

        notif = client.post(
            "/api/v1/admin/notifications",
            headers=hdr,
            json={"title": "Vaccination Camp Update", "message": "PHC checkup camp this Sunday.", "notification_type": "announcement"},
        )
        assert notif.status_code == 201

        t_create = client.post(
            "/api/v1/admin/tickets",
            headers=pat_hdr,
            json={"subject": "Report upload question", "description": "Testing support queue workflow for patients.", "category": "general", "priority": "high"},
        )
        assert t_create.status_code == 201
        tid = t_create.json()["id"]
        t_upd = client.patch(
            f"/api/v1/admin/tickets/{tid}",
            headers=hdr,
            json={"status": "resolved", "resolution_notes": "Guided patient to Documents tab"},
        )
        assert t_upd.status_code == 200 and t_upd.json()["status"] == "resolved"

        audit_res = client.get("/api/v1/admin/audit-logs?page=1&page_size=20", headers=hdr)
        assert audit_res.status_code == 200
        assert audit_res.json()["chain_status"]["valid"] is True

        csv_res = client.get("/api/v1/admin/audit-logs/export", headers=hdr)
        assert csv_res.status_code == 200
        assert "entry_hash_prefix" in csv_res.text

        # Integrity check across all generated events
        db = SessionLocal()
        try:
            assert verify_audit_chain(db)["valid"] is True
        finally:
            db.close()


def test_phase3_admin_mfa_enforcement_and_portal_compatibility(monkeypatch):
    with TestClient(app) as client:
        # 1. Admin with ENFORCE_ADMIN_MFA=True cannot access /api/v1/admin/* with mfa_setup/mfa_verify challenge token
        ops_email = f"p3_ops_mfa_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        _create_user_with_role(ops_email, "OpsMfa@12345", UserRole.OPERATIONS_ADMIN.value)
        monkeypatch.setattr(settings, "ENFORCE_ADMIN_MFA", True)

        login_resp = client.post("/api/auth/login", json={"email": ops_email, "password": "OpsMfa@12345"}).json()
        assert login_resp["mfa_required"] is True
        assert login_resp["mfa_enrollment_required"] is True
        setup_tok = login_resp["mfa_challenge_token"]
        assert client.get("/api/v1/admin/executive-overview", headers={"Authorization": f"Bearer {setup_tok}"}).status_code == 401

        enroll = client.post("/api/auth/mfa/enroll", json={"mfa_challenge_token": setup_tok}).json()
        code = _totp_at_counter(enroll["manual_entry_key"], int(time.time() // 30))
        confirm = client.post("/api/auth/mfa/confirm", json={"mfa_challenge_token": setup_tok, "code": code}).json()
        live_tok = confirm["access_token"]
        assert client.get("/api/v1/admin/executive-overview", headers={"Authorization": f"Bearer {live_tok}"}).status_code == 200

        # 2. Verify existing Patient, Professional, and ASHA Worker portals/APIs remain fully operational
        pat_tok = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        doc_tok = _login(client, "dr.rajesh@phc.in", "Doctor@12345")
        asha_tok = _login(client, "sunita.devi@asha.in", "Asha@12345")
        prof_email = f"p3_prof_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        _create_user_with_role(prof_email, "Prof@12345", UserRole.HEALTHCARE_PROFESSIONAL.value)
        prof_tok = _login(client, prof_email, "Prof@12345")

        assert client.get("/api/v1/foundation/capabilities", headers={"Authorization": f"Bearer {pat_tok}"}).json()["portals"]["patient"] is True
        assert client.get("/api/v1/foundation/capabilities", headers={"Authorization": f"Bearer {prof_tok}"}).json()["portals"]["professional"] is True
        assert client.get("/api/v1/foundation/capabilities", headers={"Authorization": f"Bearer {doc_tok}"}).json()["portals"]["worker"] is True
        assert client.get("/api/v1/foundation/capabilities", headers={"Authorization": f"Bearer {asha_tok}"}).json()["portals"]["worker"] is True
        assert client.get("/api/healthcare-content/", headers={"Authorization": f"Bearer {pat_tok}"}).status_code == 200
