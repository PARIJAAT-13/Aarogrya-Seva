import io
import uuid
from fastapi.testclient import TestClient

from app.main import app
from app.core.rbac import seed_rbac_and_foundation
from app.services.audit_service import verify_audit_chain
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.enterprise import FeatureFlag, UserSession
from app.models.user import User, UserRole
from app.services.storage_service import LocalStorageProvider, S3CompatibleStorageProvider, get_storage_provider


def _login(client: TestClient, email: str, password: str):
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_versioned_health_and_request_id_observability():
    with TestClient(app) as client:
        r1 = client.get("/api/health")
        r2 = client.get("/api/v1/health")
        assert r1.status_code == 200
        assert r2.status_code == 200
        assert r1.json()["database"] == "connected"
        assert "storage_backend" in r1.json()
        assert "X-Request-ID" in r1.headers
        assert "X-Request-ID" in r2.headers


def test_rbac_roles_permissions_and_non_admin_isolation():
    with TestClient(app) as client:
        admin_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        patient_tok = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        asha_tok = _login(client, "sunita.devi@asha.in", "Asha@12345")

        admin_hdr = {"Authorization": f"Bearer {admin_tok}"}
        pat_hdr = {"Authorization": f"Bearer {patient_tok}"}
        asha_hdr = {"Authorization": f"Bearer {asha_tok}"}

        # Patient & worker cannot access enterprise foundation RBAC/audit/metrics endpoints
        assert client.get("/api/v1/foundation/rbac/roles", headers=pat_hdr).status_code == 403
        assert client.get("/api/v1/foundation/rbac/roles", headers=asha_hdr).status_code == 403
        assert client.get("/api/v1/foundation/audit-events", headers=asha_hdr).status_code == 403
        assert client.get("/api/v1/foundation/metrics/summary", headers=pat_hdr).status_code == 403

        # Admin gets all 10 enterprise roles + alias and permissions matrix
        roles_res = client.get("/api/v1/foundation/rbac/roles", headers=admin_hdr)
        assert roles_res.status_code == 200
        role_names = {r["name"] for r in roles_res.json()}
        for expected in [
            "super_admin",
            "platform_admin",
            "operations_admin",
            "clinical_reviewer",
            "healthcare_professional",
            "healthcare_worker",
            "user_support_admin",
            "content_manager",
            "security_auditor",
            "patient",
        ]:
            assert expected in role_names

        # Capabilities endpoint works cleanly for all roles
        caps_pat = client.get("/api/v1/foundation/capabilities", headers=pat_hdr).json()
        assert caps_pat["portals"]["patient"] is True
        assert caps_pat["portals"]["admin"] is False

        caps_admin = client.get("/api/v1/foundation/capabilities", headers=admin_hdr).json()
        assert caps_admin["portals"]["admin"] is True

        # Security auditor role has audit:read but NOT roles:manage
        auditor_email = f"auditor_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        db = SessionLocal()
        try:
            seed_rbac_and_foundation(db)
            auditor = User(
                email=auditor_email,
                hashed_password=hash_password("Auditor@12345"),
                role=UserRole.SECURITY_AUDITOR.value,
                is_active=True,
                account_status="active",
            )
            db.add(auditor)
            db.commit()
        finally:
            db.close()

        auditor_tok = _login(client, auditor_email, "Auditor@12345")
        auditor_hdr = {"Authorization": f"Bearer {auditor_tok}"}
        assert client.get("/api/v1/foundation/audit-events", headers=auditor_hdr).status_code == 200
        assert client.get("/api/v1/foundation/audit-events/verify", headers=auditor_hdr).status_code == 200
        assert (
            client.put(
                "/api/v1/foundation/rbac/roles/patient/permissions",
                headers=auditor_hdr,
                json={"permission_codes": ["patient:self"]},
            ).status_code
            == 403
        )


def test_feature_flags_and_tamper_evident_audit_chain():
    with TestClient(app) as client:
        admin_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        admin_hdr = {"Authorization": f"Bearer {admin_tok}"}

        flags_res = client.get("/api/v1/foundation/feature-flags", headers=admin_hdr)
        assert flags_res.status_code == 200
        keys = {f["key"] for f in flags_res.json()}
        assert "live_ai_sevak" in keys

        # Toggle maintenance_mode on then back off cleanly
        t1 = client.patch(
            "/api/v1/foundation/feature-flags/maintenance_mode",
            headers=admin_hdr,
            json={"enabled": True},
        )
        assert t1.status_code == 200
        assert t1.json()["enabled"] is True

        t2 = client.patch(
            "/api/v1/foundation/feature-flags/maintenance_mode",
            headers=admin_hdr,
            json={"enabled": False},
        )
        assert t2.status_code == 200
        assert t2.json()["enabled"] is False

        verify_res = client.get("/api/v1/foundation/audit-events/verify", headers=admin_hdr)
        assert verify_res.status_code == 200
        assert verify_res.json()["valid"] is True
        assert verify_res.json()["checked_count"] >= 1


def test_session_revocation_and_legacy_worker_consent_isolation():
    with TestClient(app) as client:
        asha_tok = _login(client, "sunita.devi@asha.in", "Asha@12345")
        asha_hdr = {"Authorization": f"Bearer {asha_tok}"}
        admin_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        admin_hdr = {"Authorization": f"Bearer {admin_tok}"}

        # Sunita Devi is assigned only to patient 1, NOT patient 2 or 3
        all_patients = client.get("/api/patients/", headers=admin_hdr).json()["items"]
        asha_patients = client.get("/api/patients/", headers=asha_hdr).json()["items"]
        assert len(all_patients) >= 2
        asha_ids = {p["id"] for p in asha_patients}
        unassigned = [p for p in all_patients if p["id"] not in asha_ids]
        assert len(unassigned) >= 1
        unassigned_pid = unassigned[0]["id"]

        # Legacy routes must now enforce consent scoping for workers
        assert client.get(f"/api/patients/{unassigned_pid}", headers=asha_hdr).status_code == 403
        assert client.get(f"/api/medical-documents/?patient_id={unassigned_pid}", headers=asha_hdr).status_code == 403
        assert client.get(f"/api/medical-records/?patient_id={unassigned_pid}", headers=asha_hdr).status_code == 403

        # Revoking session in DB immediately invalidates the bearer token
        db = SessionLocal()
        try:
            sess = (
                db.query(UserSession)
                .filter(UserSession.is_active.is_(True))
                .order_by(UserSession.id.desc())
                .first()
            )
            assert sess is not None
            # Revoke Sunita's latest active session
            from datetime import datetime, timezone
            asha_user = db.query(User).filter(User.email == "sunita.devi@asha.in").first()
            for s in db.query(UserSession).filter(UserSession.user_id == asha_user.id, UserSession.is_active.is_(True)).all():
                s.is_active = False
                s.revoked_at = datetime.now(timezone.utc)
            db.commit()
        finally:
            db.close()

        assert client.get("/api/auth/me", headers=asha_hdr).status_code == 401


def test_storage_magic_bytes_validation_and_provider_abstraction(monkeypatch):
    with TestClient(app) as client:
        pat_tok = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        pat_hdr = {"Authorization": f"Bearer {pat_tok}"}

        # Spoofed HTML file disguised as .pdf must be rejected by magic-byte inspection
        bad_files = {"file": ("fake.pdf", io.BytesIO(b"<html>bad</html>"), "application/pdf")}
        bad_res = client.post(
            "/api/medical-documents/upload",
            headers=pat_hdr,
            data={"document_type": "other", "title": "Spoofed File"},
            files=bad_files,
        )
        assert bad_res.status_code == 400

        # Valid PDF stores checksum and backend metadata cleanly
        good_pdf = b"%PDF-1.4 sample patient vault lab report"
        good_res = client.post(
            "/api/medical-documents/upload",
            headers=pat_hdr,
            data={"document_type": "medical_report", "title": "Phase 1 Vault Check"},
            files={"file": ("report.pdf", io.BytesIO(good_pdf), "application/pdf")},
        )
        assert good_res.status_code == 201
        doc_json = good_res.json()
        assert doc_json["storage_backend"] == "local"
        assert len(doc_json["checksum_sha256"]) == 64

        # S3 provider instantiation works cleanly with fake boto3 client
        assert isinstance(get_storage_provider("local"), LocalStorageProvider)
        from app.core.config import settings
        monkeypatch.setattr(settings, "S3_BUCKET_NAME", "test-bucket")
        monkeypatch.setattr(settings, "S3_ACCESS_KEY_ID", "test-key")
        monkeypatch.setattr(settings, "S3_SECRET_ACCESS_KEY", "test-secret")
        monkeypatch.setitem(
            __import__("sys").modules,
            "boto3",
            type("FakeBoto3", (), {"client": staticmethod(lambda *a, **kw: object())})(),
        )
        assert isinstance(get_storage_provider("s3"), S3CompatibleStorageProvider)
