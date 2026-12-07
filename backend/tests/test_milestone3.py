import os
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.openai_service import OpenAIService


def _login(client: TestClient, email: str, password: str) -> dict:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, f"Login failed for {email}: {resp.text}"
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_family_profiles_crud_and_cross_account_isolation():
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        other_headers = _login(client, "sunita.devi@asha.in", "Asha@12345")

        # Dependent profile without guardian consent must be rejected
        bad_resp = client.post(
            "/api/family/",
            headers=ramesh_headers,
            json={
                "full_name": "Aarav Kumar",
                "relationship_type": "Child",
                "gender": "Male",
                "is_dependent": True,
                "guardian_consent_given": False,
                "preferred_language": "Hindi",
            },
        )
        assert bad_resp.status_code == 400

        # Valid dependent profile with guardian consent
        create_resp = client.post(
            "/api/family/",
            headers=ramesh_headers,
            json={
                "full_name": "Aarav Kumar",
                "relationship_type": "Child",
                "gender": "Male",
                "village": "Rampur",
                "is_dependent": True,
                "guardian_consent_given": True,
                "preferred_language": "Hindi",
            },
        )
        assert create_resp.status_code == 201
        member = create_resp.json()
        member_id = member["id"]
        assert member["full_name"] == "Aarav Kumar"
        assert member["is_dependent"] is True

        # Cross-account isolation: another account cannot view, edit, or delete Ramesh's family member
        assert client.get(f"/api/family/{member_id}", headers=other_headers).status_code in (403, 404)
        assert (
            client.put(f"/api/family/{member_id}", headers=other_headers, json={"village": "Hacked"}).status_code
            == 403
        )
        assert client.delete(f"/api/family/{member_id}", headers=other_headers).status_code == 403

        # Owner updates & soft-removes
        upd_resp = client.put(f"/api/family/{member_id}", headers=ramesh_headers, json={"village": "Kishanpur"})
        assert upd_resp.status_code == 200
        assert upd_resp.json()["village"] == "Kishanpur"

        del_resp = client.delete(f"/api/family/{member_id}", headers=ramesh_headers)
        assert del_resp.status_code == 200

        active_ids = [item["id"] for item in client.get("/api/family/", headers=ramesh_headers).json()]
        assert member_id not in active_ids


def test_asha_scoped_access_consent_enforcement_and_follow_ups():
    with TestClient(app) as client:
        asha_headers = _login(client, "sunita.devi@asha.in", "Asha@12345")
        admin_headers = _login(client, "admin@ruralhealth.org", "Admin@12345")
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")

        assigned_list = client.get("/api/asha/patients", headers=asha_headers).json()
        assert len(assigned_list) >= 1
        assigned_patient_id = assigned_list[0]["id"]

        all_patients = client.get("/api/patients/", headers=admin_headers).json()["items"]
        assigned_ids = {p["id"] for p in assigned_list}
        unassigned = [p for p in all_patients if p["id"] not in assigned_ids]
        assert len(unassigned) >= 1, "Expected at least one unassigned patient to verify RBAC boundary"

        # Worker must get 403 when trying to view an unassigned patient
        unassigned_resp = client.get(f"/api/asha/patients/{unassigned[0]['id']}/summary", headers=asha_headers)
        assert unassigned_resp.status_code == 403

        # Worker can view assigned consented patient & create a follow-up visit note
        summary_resp = client.get(f"/api/asha/patients/{assigned_patient_id}/summary", headers=asha_headers)
        assert summary_resp.status_code == 200
        assert "medical_records" in summary_resp.json()

        note_resp = client.post(
            "/api/asha/follow-ups",
            headers=asha_headers,
            json={
                "patient_id": assigned_patient_id,
                "visit_date": "2026-12-04",
                "visit_type": "Home Visit",
                "vitals_summary": "BP 122/80, Temp 98.4F",
                "follow_up_notes": "Checked prescription schedule and hydration guidance.",
                "next_visit_date": "2026-12-11",
            },
        )
        assert note_resp.status_code == 201
        assert note_resp.json()["visit_type"] == "Home Visit"

        # Patient consent revocation immediately blocks ASHA access
        consents = client.get("/api/asha/consent", headers=ramesh_headers).json()
        sunita_row = next((c for c in consents if "Sunita" in c["worker_name"]), None)
        assert sunita_row is not None
        sunita_user_id = sunita_row["worker_user_id"]

        revoke_resp = client.post(
            "/api/asha/consent",
            headers=ramesh_headers,
            json={"worker_user_id": sunita_user_id, "consent_status": "revoked"},
        )
        assert revoke_resp.status_code == 200

        blocked_resp = client.get(f"/api/asha/patients/{assigned_patient_id}/summary", headers=asha_headers)
        assert blocked_resp.status_code == 403

        # Restore consent so seeded demo remains usable
        restore_resp = client.post(
            "/api/asha/consent",
            headers=ramesh_headers,
            json={"worker_user_id": sunita_user_id, "consent_status": "granted"},
        )
        assert restore_resp.status_code == 200


def test_sevak_chat_persistence_safety_and_error_fallback(monkeypatch):
    # Direct unit test: verify graceful fallback when OpenAI client fails / times out
    def _raise_timeout(*args, **kwargs):
        raise TimeoutError("Simulated network failure")

    monkeypatch.setattr(OpenAIService, "is_configured", staticmethod(lambda: True))
    monkeypatch.setattr(OpenAIService, "_call_openai_responses_api", staticmethod(_raise_timeout))
    fallback = OpenAIService.sevak_assist("Mujhe bukhar aur khansi hai", language="Hindi")
    assert fallback["ai_generated"] is False
    assert "summary" in fallback and len(fallback["summary"]) > 10
    assert fallback["disclaimer"]

    # Red-flag urgent detection even when OpenAI is unreachable
    urgent_fallback = OpenAIService.sevak_assist("Severe chest pain and trouble breathing", language="English")
    assert urgent_fallback["urgent_flag"] is True
    assert "108" in urgent_fallback["urgent_guidance_note"] or "108" in " ".join(
        urgent_fallback["urgent_guidance_points"]
    )

    # Mocked endpoint test for conversation persistence + ownership enforcement
    monkeypatch.setattr(
        OpenAIService,
        "sevak_assist",
        staticmethod(
            lambda message, language="English", history=None: {
                "summary": f"Simple {language} answer for: {message[:40]}",
                "bullets": ["Take rest and drink clean water."],
                "general_info": "Consult a doctor if fever lasts over 2 days.",
                "urgent_flag": False,
                "urgent_guidance_title": "",
                "urgent_guidance_points": [],
                "urgent_guidance_note": "",
                "next_step_text": "Open Symptom Helper",
                "next_step_tab": "ai-assistant",
                "ai_engine": "Mocked Test Engine",
                "disclaimer": "Educational guidance only. Not a diagnosis.",
                "ai_generated": True,
            }
        ),
    )

    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        other_headers = _login(client, "sunita.devi@asha.in", "Asha@12345")

        chat_resp = client.post(
            "/api/sevak/chat",
            headers=ramesh_headers,
            json={"message": "What does fever tablet mean?", "language": "English"},
        )
        assert chat_resp.status_code == 200
        data = chat_resp.json()
        conv_id = data["conversation"]["id"]
        assert data["sevak_message"]["structured"]["disclaimer"]

        # Ownership check on conversation messages & deletion
        assert client.get(f"/api/sevak/conversations/{conv_id}/messages", headers=other_headers).status_code == 403
        msgs_resp = client.get(f"/api/sevak/conversations/{conv_id}/messages", headers=ramesh_headers)
        assert msgs_resp.status_code == 200
        assert len(msgs_resp.json()) == 2

        assert client.delete(f"/api/sevak/conversations/{conv_id}", headers=ramesh_headers).status_code == 200


def test_medication_reminders_duplicate_warning_actions_and_sync_dedupe():
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")

        # Invalid HH:MM schedule fails validation cleanly
        bad_time = client.post(
            "/api/reminders/medications",
            headers=ramesh_headers,
            json={
                "medicine_name": "Metformin 500mg",
                "dose_text": "1 tablet",
                "schedule_times": ["morning"],
                "start_date": "2026-12-04",
            },
        )
        assert bad_time.status_code == 422

        sync_id = f"sync-med-{uuid.uuid4().hex[:8]}"
        payload = {
            "medicine_name": "Metformin 500mg",
            "dose_text": "1 tablet after breakfast",
            "schedule_times": ["08:30"],
            "frequency_label": "Once daily",
            "start_date": "2026-12-04",
            "instruction_source": "PHC Prescription",
            "client_sync_id": sync_id,
        }
        first = client.post("/api/reminders/medications", headers=ramesh_headers, json=payload)
        assert first.status_code == 201
        med1_id = first.json()["id"]

        # Replay with same client_sync_id deduplicates
        replay = client.post("/api/reminders/medications", headers=ramesh_headers, json=payload)
        assert replay.status_code == 201
        assert replay.json()["id"] == med1_id

        # Adding another active Metformin reminder triggers cautious duplicate warning
        second = client.post(
            "/api/reminders/medications",
            headers=ramesh_headers,
            json={
                "medicine_name": "Metformin 500 mg",
                "dose_text": "1 tablet after dinner",
                "schedule_times": ["20:30"],
                "start_date": "2026-12-04",
            },
        )
        assert second.status_code == 201
        assert second.json()["duplicate_warning"] is not None
        med2_id = second.json()["id"]

        # Log taken action & verify deduplication
        action_sync = f"sync-act-{uuid.uuid4().hex[:8]}"
        act1 = client.post(
            f"/api/reminders/medications/{med1_id}/action",
            headers=ramesh_headers,
            json={
                "scheduled_date": "2026-12-04",
                "scheduled_time": "08:30",
                "action": "taken",
                "client_sync_id": action_sync,
            },
        )
        assert act1.status_code == 200
        act2 = client.post(
            f"/api/reminders/medications/{med1_id}/action",
            headers=ramesh_headers,
            json={
                "scheduled_date": "2026-12-04",
                "scheduled_time": "08:30",
                "action": "taken",
                "client_sync_id": action_sync,
            },
        )
        assert act2.status_code == 200
        assert act1.json()["id"] == act2.json()["id"]

        # Clean up test reminders
        assert client.delete(f"/api/reminders/medications/{med1_id}", headers=ramesh_headers).status_code == 200
        assert client.delete(f"/api/reminders/medications/{med2_id}", headers=ramesh_headers).status_code == 200


def test_appointment_reminders_crud_and_sync_dedupe():
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        sync_id = f"sync-appt-{uuid.uuid4().hex[:8]}"

        payload = {
            "appointment_type": "Lab Test",
            "title": "Fasting Blood Sugar Follow-up",
            "appointment_date": "2026-12-10",
            "appointment_time": "09:00",
            "location_or_facility": "District PHC Lab",
            "notes": "Bring old sugar report.",
            "client_sync_id": sync_id,
        }
        r1 = client.post("/api/reminders/appointments", headers=ramesh_headers, json=payload)
        assert r1.status_code == 201
        appt_id = r1.json()["id"]
        assert "does not reserve" in r1.json()["booking_notice"].lower()

        r2 = client.post("/api/reminders/appointments", headers=ramesh_headers, json=payload)
        assert r2.status_code == 201
        assert r2.json()["id"] == appt_id

        upd = client.put(
            f"/api/reminders/appointments/{appt_id}",
            headers=ramesh_headers,
            json={"status": "completed"},
        )
        assert upd.status_code == 200
        assert upd.json()["status"] == "completed"

        assert client.delete(f"/api/reminders/appointments/{appt_id}", headers=ramesh_headers).status_code == 200


def test_low_literacy_simple_mode_persistence():
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")

        upd = client.put(
            "/api/auth/profile",
            headers=ramesh_headers,
            json={"simple_mode": True, "preferred_language": "Hindi"},
        )
        assert upd.status_code == 200
        assert upd.json()["simple_mode"] is True
        assert upd.json()["preferred_language"] == "Hindi"

        me = client.get("/api/auth/me", headers=ramesh_headers)
        assert me.status_code == 200
        assert me.json()["simple_mode"] is True
        assert me.json()["preferred_language"] == "Hindi"

        # Restore defaults
        client.put(
            "/api/auth/profile",
            headers=ramesh_headers,
            json={"simple_mode": False, "preferred_language": "English"},
        )


def test_local_health_resources_search_and_admin_verification_workflow():
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        admin_headers = _login(client, "admin@ruralhealth.org", "Admin@12345")

        # Seeded verified national public health helplines exist without fabricated local numbers
        initial = client.get("/api/resources/", headers=ramesh_headers)
        assert initial.status_code == 200
        names = [r["name"] for r in initial.json()]
        assert any("108" in n for n in names)

        # Patient cannot create or verify listings
        forbidden_create = client.post(
            "/api/resources/",
            headers=ramesh_headers,
            json={
                "name": "Unauthorized Clinic",
                "resource_type": "phc",
                "village_or_area": "Rampur",
                "district": "Test",
                "state": "UP",
                "source_name": "Self",
            },
        )
        assert forbidden_create.status_code == 403

        # Admin creates unverified listing -> verifies -> deactivates
        created = client.post(
            "/api/resources/",
            headers=admin_headers,
            json={
                "name": "PHC Rampur Verification Test Center",
                "resource_type": "phc",
                "village_or_area": "Rampur",
                "district": "Lucknow",
                "state": "Uttar Pradesh",
                "source_name": "District Health Office Registry",
            },
        )
        assert created.status_code == 201
        res_id = created.json()["id"]
        assert created.json()["verification_status"] == "unverified"

        verified = client.patch(
            f"/api/resources/{res_id}/verify",
            headers=admin_headers,
            json={"verification_status": "verified"},
        )
        assert verified.status_code == 200
        assert verified.json()["verification_status"] == "verified"
        assert verified.json()["last_verified_date"] is not None

        # Non-admin verify attempt must fail 403
        assert (
            client.patch(
                f"/api/resources/{res_id}/verify",
                headers=ramesh_headers,
                json={"verification_status": "unverified"},
            ).status_code
            == 403
        )

        # Search finds the verified resource, then deactivate hides it
        search_res = client.get("/api/resources/?area=Rampur&verified_only=true", headers=ramesh_headers).json()
        assert any(r["id"] == res_id for r in search_res)

        client.put(f"/api/resources/{res_id}", headers=admin_headers, json={"is_active": False})
        after_deactivate = client.get("/api/resources/?area=Rampur", headers=ramesh_headers).json()
        assert not any(r["id"] == res_id for r in after_deactivate)


def test_eight_languages_detection_translation_fallback_and_sevak():
    from app.services.ocr_service import detect_language_robust
    from app.services.translation_service import MedicalTranslator

    # 1. Script detection across Marathi, Gujarati, Bengali, Tamil, Kannada, Telugu, Hindi, English
    samples = [
        ("मधुमेह आणि उच्च रक्तदाब तपासणी", ("Hindi", "Marathi")),
        ("દર્દીને તાવ અને ઉધરસ છે", ("Gujarati",)),
        ("রোগীর জ্বর এবং কাশি আছে", ("Bengali",)),
        ("நோயாளிக்கு காய்ச்சல் மற்றும் இருமல் உள்ளது", ("Tamil",)),
        ("ರೋಗಿಗೆ ಜ್ವರ ಮತ್ತು ಕೆಮ್ಮು ಇದೆ", ("Kannada",)),
        ("రోగికి జ్వరం మరియు దగ్గు ఉంది", ("Telugu",)),
        ("Take Paracetamol 500 mg twice daily", ("English",)),
    ]
    for sample_text, expected_set in samples:
        lang, _ = detect_language_robust(sample_text)
        assert lang in expected_set, f"Unexpected detection '{lang}' for '{sample_text}'"

    # 2. Unsupported language returns explicit error status rather than pretending success
    bad_lang = MedicalTranslator.translate_medical_text("Take 1 tablet daily", "Klingon", "English")
    assert bad_lang["status"] == "Unsupported Language"

    # 3. Fallback clinical lexicon preserves medicine dosages across all 7 non-English Indian languages
    for tgt_lang in ["Hindi", "Telugu", "Marathi", "Gujarati", "Bengali", "Tamil", "Kannada"]:
        tag = MedicalTranslator.normalize_lang_code(tgt_lang)
        res = MedicalTranslator._fallback_dictionary_translate(
            "Patient fever tablet once daily after meals Amlodipine 5 mg",
            tag,
        )
        assert "5 mg" in res
        assert "Amlodipine" in res
        assert res != "Patient fever tablet once daily after meals Amlodipine 5 mg"

    # 4. Sevak localized offline fallback & /api/ai/stats advertises all 8 supported languages
    for tgt_lang in ["Marathi", "Gujarati", "Bengali", "Tamil", "Kannada"]:
        sevak_fb = OpenAIService.sevak_assist("chest pain", language=tgt_lang)
        assert sevak_fb["urgent_flag"] is True
        assert sevak_fb["disclaimer"]

    with TestClient(app) as client:
        headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        stats = client.get("/api/ai/stats", headers=headers)
        assert stats.status_code == 200
        supported = stats.json()["supported_languages"]
        for expected in ["English", "Hindi", "Telugu", "Marathi", "Gujarati", "Bengali", "Tamil", "Kannada"]:
            assert expected in supported


def test_audit_security_cross_patient_document_ai_isolation():
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")
        admin_headers = _login(client, "admin@ruralhealth.org", "Admin@12345")

        all_patients = client.get("/api/patients/", headers=admin_headers).json()["items"]
        ramesh_me = client.get("/api/auth/me", headers=ramesh_headers).json()
        other_patients = [p for p in all_patients if p["id"] != ramesh_me["profile_id"]]
        assert len(other_patients) >= 1
        other_pid = other_patients[0]["id"]

        # Patient must receive 403 when requesting another patient's profile
        assert client.get(f"/api/patients/{other_pid}", headers=ramesh_headers).status_code == 403

        # Patient must receive 403 when trying to attach another patient's ID to AI endpoints
        assert (
            client.post(
                "/api/ai/translate",
                headers=ramesh_headers,
                json={"text": "Fever 101 F", "target_language": "Hindi", "patient_id": other_pid},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/ai/simplify",
                headers=ramesh_headers,
                json={"text": "Tab Paracetamol 500 mg", "target_language": "English", "patient_id": other_pid},
            ).status_code
            == 403
        )

        # If another patient has a document, patient cannot pass that document_id into AI translate
        other_docs = client.get(f"/api/medical-documents/?patient_id={other_pid}", headers=admin_headers).json()
        if other_docs:
            assert (
                client.post(
                    "/api/ai/translate",
                    headers=ramesh_headers,
                    json={"text": "Fever", "target_language": "Hindi", "document_id": other_docs[0]["id"]},
                ).status_code
                == 403
            )


def test_ai_cost_controls_input_limits_and_rate_limiter(monkeypatch):
    from types import SimpleNamespace
    from app.core.config import settings
    from app.core.rate_limit import ai_rate_limiter
    from app.services.openai_service import OpenAIService

    ai_rate_limiter.reset()
    with TestClient(app) as client:
        ramesh_headers = _login(client, "ramesh.kumar@rural.in", "Patient@12345")

        # Input length caps reject oversized payloads with 422 before hitting AI
        assert (
            client.post(
                "/api/ai/translate",
                headers=ramesh_headers,
                json={"text": "a" * 5001, "target_language": "Hindi"},
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/sevak/chat",
                headers=ramesh_headers,
                json={"message": "a" * 2001, "language": "English"},
            ).status_code
            == 422
        )

        # OpenAI Responses API calls include bounded max_output_tokens
        captured_kwargs = {}

        class _FakeResponses:
            def create(self, **kwargs):
                captured_kwargs.update(kwargs)
                return SimpleNamespace(output_text='{"summary":"Ok"}')

        monkeypatch.setattr(
            OpenAIService,
            "get_client",
            classmethod(lambda cls, custom_key=None: SimpleNamespace(responses=_FakeResponses())),
        )
        out = OpenAIService._call_openai_responses_api("instr", "hello")
        assert "Ok" in out
        assert captured_kwargs.get("max_output_tokens") == settings.OPENAI_MAX_OUTPUT_TOKENS

        # Per-user rate limit returns 429 cleanly when exceeded
        monkeypatch.setattr(settings, "AI_RATE_LIMIT_PER_MINUTE", 2)
        ai_rate_limiter.reset()
        try:
            r1 = client.post(
                "/api/ai/guidance",
                headers=ramesh_headers,
                json={"clinical_context": "Mild headache", "language": "English"},
            )
            r2 = client.post(
                "/api/ai/guidance",
                headers=ramesh_headers,
                json={"clinical_context": "Mild fever", "language": "English"},
            )
            r3 = client.post(
                "/api/ai/guidance",
                headers=ramesh_headers,
                json={"clinical_context": "Cough", "language": "English"},
            )
            assert r1.status_code == 200
            assert r2.status_code == 200
            assert r3.status_code == 429
        finally:
            ai_rate_limiter.reset()



