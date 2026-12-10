import io
import uuid
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.patient_intelligence import RecordShareGrant


def _login(client: TestClient, email: str, password: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _register_patient(client: TestClient) -> dict:
    email = f"p4_pat_{uuid.uuid4().hex[:8]}@rural.in"
    r = client.post(
        "/api/auth/register/patient",
        json={
            "email": email,
            "password": "Patient@12345",
            "full_name": "Meena Kumari",
            "phone_number": "9811122233",
            "date_of_birth": "1992-05-12",
            "gender": "Female",
            "village": "Sunderpur",
            "district": "Varanasi",
            "state": "Uttar Pradesh",
            "preferred_language": "Hindi",
        },
    )
    assert r.status_code == 201, r.text
    return {"email": email, "token": r.json()["access_token"], "profile_id": r.json()["user"]["profile_id"]}


def test_phase4_vault_isolation_ownership_downloads_and_family_permissions():
    with TestClient(app) as client:
        tok_a = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        pat_b = _register_patient(client)
        pat_c = _register_patient(client)
        hdr_a = {"Authorization": f"Bearer {tok_a}"}
        hdr_b = {"Authorization": f"Bearer {pat_b['token']}"}

        # Patient B uploads a valid PDF document and records vault items
        pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
        up_res = client.post(
            "/api/medical-documents/upload",
            headers=hdr_b,
            data={"document_type": "medical_report", "title": "Patient B Blood Report"},
            files={"file": ("b_report.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        )
        assert up_res.status_code == 201, up_res.text
        doc_b_id = up_res.json()["id"]

        allergy_b = client.post(
            "/api/v1/patient-hub/allergies",
            headers=hdr_b,
            json={"allergen": "Sulfa Drugs PrivateB", "reaction": "Rash", "severity": "severe"},
        )
        assert allergy_b.status_code == 201
        allergy_b_id = allergy_b.json()["id"]

        vacc_b = client.post(
            "/api/v1/patient-hub/vaccinations",
            headers=hdr_b,
            json={"vaccine_name": "Tetanus Toxoid", "administered_date": "2026-01-10", "next_due_date": "2027-01-10"},
        )
        assert vacc_b.status_code == 201
        vacc_b_id = vacc_b.json()["id"]

        journal_b = client.post(
            "/api/v1/patient-hub/journal",
            headers=hdr_b,
            json={"entry_date": "2026-12-01", "category": "question_for_doctor", "title": "Ask doctor", "notes": "Private journal note B"},
        )
        assert journal_b.status_code == 201
        journal_b_id = journal_b.json()["id"]

        prev_b = client.post(
            "/api/v1/patient-hub/preventive-reminders",
            headers=hdr_b,
            json={"category": "screening", "title": "Annual BP Check", "due_date": "2027-02-01"},
        )
        assert prev_b.status_code == 201
        prev_b_id = prev_b.json()["id"]

        # Patient B creates dependent family profile requiring guardian consent
        fam_no_consent = client.post(
            "/api/family/",
            headers=hdr_b,
            json={"full_name": "Child B", "relationship_type": "Child", "gender": "Female", "is_dependent": True, "guardian_consent_given": False},
        )
        assert fam_no_consent.status_code == 400

        fam_ok = client.post(
            "/api/family/",
            headers=hdr_b,
            json={"full_name": "Child B", "relationship_type": "Child", "gender": "Female", "is_dependent": True, "guardian_consent_given": True},
        )
        assert fam_ok.status_code == 201
        fam_b_id = fam_ok.json()["id"]

        # Patient A MUST NOT access, download, share, or mutate ANY of Patient B's resource IDs
        assert client.get(f"/api/medical-documents/{doc_b_id}/download", headers=hdr_a).status_code == 403
        assert client.get(f"/api/v1/patient-hub/vault?patient_id={pat_b['profile_id']}", headers=hdr_a).status_code == 403
        assert client.delete(f"/api/v1/patient-hub/allergies/{allergy_b_id}", headers=hdr_a).status_code == 403
        assert client.delete(f"/api/v1/patient-hub/vaccinations/{vacc_b_id}", headers=hdr_a).status_code == 403
        assert client.put(f"/api/v1/patient-hub/journal/{journal_b_id}", headers=hdr_a, json={"title": "Tamper"}).status_code == 403
        assert client.delete(f"/api/v1/patient-hub/journal/{journal_b_id}", headers=hdr_a).status_code == 403
        assert client.patch(f"/api/v1/patient-hub/preventive-reminders/{prev_b_id}", headers=hdr_a, json={"status": "completed"}).status_code == 403
        assert client.get(f"/api/v1/patient-hub/emergency-card?patient_id={pat_b['profile_id']}", headers=hdr_a).status_code == 403
        assert client.get("/api/v1/patient-hub/emergency-card").status_code == 401  # No public unauthenticated link
        assert client.get(f"/api/v1/patient-hub/timeline?family_member_id={fam_b_id}", headers=hdr_a).status_code == 403

        # Patient C cannot share Patient B's document
        assert client.post(
            "/api/v1/patient-hub/sharing/grants",
            headers={"Authorization": f"Bearer {pat_c['token']}"},
            json={"document_id": doc_b_id, "recipient_email": "ramesh.kumar@rural.in", "allow_download": True, "expires_in_hours": 24, "consent_confirmed": True},
        ).status_code == 403


def test_phase4_controlled_sharing_download_restriction_revocation_and_expiry():
    with TestClient(app) as client:
        tok_a = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        pat_b = _register_patient(client)
        pat_c = _register_patient(client)
        hdr_a = {"Authorization": f"Bearer {tok_a}"}
        hdr_b = {"Authorization": f"Bearer {pat_b['token']}"}
        hdr_c = {"Authorization": f"Bearer {pat_c['token']}"}

        pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
        doc_id = client.post(
            "/api/medical-documents/upload",
            headers=hdr_b,
            data={"document_type": "prescription", "title": "Shareable Rx"},
            files={"file": ("rx.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        ).json()["id"]

        # 1. View-only grant to Patient A (allow_download=False)
        g1 = client.post(
            "/api/v1/patient-hub/sharing/grants",
            headers=hdr_b,
            json={"document_id": doc_id, "recipient_email": "ramesh.kumar@rural.in", "allow_download": False, "expires_in_hours": 24, "consent_confirmed": True},
        )
        assert g1.status_code == 201
        g1_id = g1.json()["id"]

        assert len([x for x in client.get("/api/v1/patient-hub/sharing/shared-with-me", headers=hdr_a).json() if x["grant_id"] == g1_id]) == 1
        assert client.get(f"/api/v1/patient-hub/sharing/shared-documents/{g1_id}/view", headers=hdr_a).status_code == 200
        # Download blocked for view-only share
        assert client.get(f"/api/v1/patient-hub/sharing/shared-documents/{g1_id}/download", headers=hdr_a).status_code == 403
        # Unrelated Patient C blocked even with grant ID
        assert client.get(f"/api/v1/patient-hub/sharing/shared-documents/{g1_id}/view", headers=hdr_c).status_code == 403

        # Revocation blocks Patient A immediately
        assert client.post(f"/api/v1/patient-hub/sharing/grants/{g1_id}/revoke", headers=hdr_b).status_code == 200
        assert client.get(f"/api/v1/patient-hub/sharing/shared-documents/{g1_id}/view", headers=hdr_a).status_code == 403

        # 2. Download-enabled grant + expiration enforcement
        g2 = client.post(
            "/api/v1/patient-hub/sharing/grants",
            headers=hdr_b,
            json={"document_id": doc_id, "recipient_email": "ramesh.kumar@rural.in", "allow_download": True, "expires_in_hours": 24, "consent_confirmed": True},
        ).json()
        g2_id = g2["id"]
        assert client.get(f"/api/v1/patient-hub/sharing/shared-documents/{g2_id}/download", headers=hdr_a).status_code == 200

        db = SessionLocal()
        try:
            row = db.query(RecordShareGrant).filter(RecordShareGrant.id == g2_id).first()
            row.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
            db.commit()
        finally:
            db.close()

        assert client.get(f"/api/v1/patient-hub/sharing/shared-documents/{g2_id}/view", headers=hdr_a).status_code == 403


def test_phase4_report_extraction_comparison_timeline_appointments_ai_isolation_and_admin_aggregates():
    with TestClient(app) as client:
        pat_a = _register_patient(client)
        pat_b = _register_patient(client)
        admin_tok = _login(client, "admin@ruralhealth.org", "Admin@12345")
        hdr_a = {"Authorization": f"Bearer {pat_a['token']}"}
        hdr_b = {"Authorization": f"Bearer {pat_b['token']}"}
        hdr_admin = {"Authorization": f"Bearer {admin_tok}"}

        # 1. Extract Report 1 & Report 2 for Patient A (verify zero fabricated ref ranges + unit mismatch guard)
        r1 = client.post(
            "/api/v1/patient-hub/reports/analyze",
            headers=hdr_a,
            json={
                "report_title": "Jan CBC Panel",
                "report_date": "2026-01-15",
                "raw_text": "Hemoglobin: 10.1 g/dL (Ref: 12.0 - 16.0 g/dL)\nFasting Blood Sugar: 110 mg/dL\n",
            },
        )
        assert r1.status_code == 201
        r1_data = r1.json()
        obs1 = {o["test_name"]: o for o in r1_data["observations"]}
        assert obs1["Hemoglobin"]["status"] == "low"
        assert obs1["Fasting Blood Sugar"]["status"] == "unknown"
        assert obs1["Fasting Blood Sugar"]["reference_text"] is None

        r2 = client.post(
            "/api/v1/patient-hub/reports/analyze",
            headers=hdr_a,
            json={
                "report_title": "Mar CBC Panel",
                "report_date": "2026-03-15",
                "raw_text": "Hb: 11.8 g/dL (Ref: 12.0 - 16.0 g/dL)\nFasting Glucose: 5.8 mmol/L\nPlatelet Count: 210000 /uL\n",
            },
        )
        assert r2.status_code == 201

        cmp_res = client.post(
            "/api/v1/patient-hub/reports/compare",
            headers=hdr_a,
            json={"report_a_id": r1_data["id"], "report_b_id": r2.json()["id"]},
        )
        assert cmp_res.status_code == 200
        cmp_map = {c["test_name"].lower(): c for c in cmp_res.json()["comparisons"]}
        hb_cmp = next(v for k, v in cmp_map.items() if "hb" in k or "hemoglobin" in k)
        assert hb_cmp["comparable"] is True
        assert hb_cmp["delta"] == 1.7
        fbs_cmp = next(v for k, v in cmp_map.items() if "glucose" in k or "sugar" in k)
        assert fbs_cmp["comparable"] is False
        assert fbs_cmp["direction"] == "unit_mismatch"

        # Patient B cannot compare against Patient A's report
        assert client.post(
            "/api/v1/patient-hub/reports/compare",
            headers=hdr_b,
            json={"report_a_id": r1_data["id"], "report_b_id": r2.json()["id"]},
        ).status_code == 403

        # 2. Appointment Request / Reschedule / Cancel lifecycle + Medication adherence + Timeline
        appt = client.post(
            "/api/reminders/appointments",
            headers=hdr_a,
            json={"title": "PHC Doctor Visit", "appointment_date": "2026-12-20", "appointment_time": "10:00", "location_or_facility": "PHC Sunderpur"},
        )
        assert appt.status_code == 201
        appt_id = appt.json()["id"]
        assert client.patch(
            f"/api/v1/patient-hub/appointments/{appt_id}/request-action",
            headers=hdr_a,
            json={"action": "reschedule", "new_date": "2026-12-22", "new_time": "11:30"},
        ).status_code == 200
        assert client.patch(
            f"/api/v1/patient-hub/appointments/{appt_id}/request-action",
            headers=hdr_b,
            json={"action": "cancel"},
        ).status_code == 403

        timeline = client.get("/api/v1/patient-hub/timeline", headers=hdr_a)
        assert timeline.status_code == 200
        provenances = {e["provenance"] for e in timeline.json()["events"]}
        assert "ai_extracted" in provenances

        assert client.get("/api/v1/patient-hub/medications/overview", headers=hdr_a).status_code == 200
        assert client.get("/api/v1/patient-hub/dashboard-summary", headers=hdr_a).status_code == 200

        # 3. Consent-based Sevak Personal Context isolation (Patient A's context NEVER leaks Patient B's private allergy)
        client.post(
            "/api/v1/patient-hub/allergies",
            headers=hdr_b,
            json={"allergen": "TopSecretPeanutAllergyB", "severity": "severe"},
        )
        sev_a = client.post(
            "/api/v1/patient-hub/sevak/personal-assist",
            headers=hdr_a,
            json={"question": "What should I ask my doctor about hemoglobin?", "include_personal_context": True, "prepare_doctor_questions": True},
        )
        assert sev_a.status_code == 200
        assert "TopSecretPeanutAllergyB" not in sev_a.text

        # 4. Admin Aggregate Patient Intelligence Overview enforces analytics:read & exposes zero PHI
        assert client.get("/api/v1/admin/patient-intelligence/overview", headers=hdr_a).status_code == 403
        admin_pi = client.get("/api/v1/admin/patient-intelligence/overview", headers=hdr_admin)
        assert admin_pi.status_code == 200
        assert "TopSecretPeanutAllergyB" not in admin_pi.text
        assert admin_pi.json()["health_vault"]["structured_lab_reports"] >= 2
