import io
import json
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.core.rbac import seed_rbac_and_foundation
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.enterprise import SystemSetting
from app.models.user import User, UserRole
from app.models.voice import VoiceSession
from app.services.openai_service import OpenAIService
from app.services.voice_service import build_realtime_sevak_instructions


def _create_super_admin(email: str, password: str) -> None:
    db = SessionLocal()
    try:
        seed_rbac_and_foundation(db)
        u = User(
            email=email,
            hashed_password=hash_password(password),
            role=UserRole.SUPER_ADMIN.value,
            is_active=True,
            account_status="active",
        )
        db.add(u)
        db.commit()
    finally:
        db.close()


def _login(client: TestClient, email: str, password: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _register_patient(client: TestClient) -> dict:
    email = f"p5_pat_{uuid.uuid4().hex[:8]}@rural.in"
    r = client.post(
        "/api/auth/register/patient",
        json={
            "email": email,
            "password": "Patient@12345",
            "full_name": "Kavita Devi",
            "phone_number": "9822233344",
            "date_of_birth": "1990-08-20",
            "gender": "Female",
            "village": "Rampur",
            "district": "Varanasi",
            "state": "Uttar Pradesh",
            "preferred_language": "Hindi",
        },
    )
    assert r.status_code == 201, r.text
    return {"email": email, "token": r.json()["access_token"], "profile_id": r.json()["user"]["profile_id"]}


def test_phase5_voice_capabilities_and_preferences_validation():
    with TestClient(app) as client:
        pat = _register_patient(client)
        hdr = {"Authorization": f"Bearer {pat['token']}"}

        caps = client.get("/api/v1/voice/capabilities", headers=hdr)
        assert caps.status_code == 200, caps.text
        body = caps.json()
        assert body["provider"] in ("gemini_live", "openai")
        assert "gpt-realtime-2.1" in body["supported_realtime_models"]
        assert len(body["languages"]) == 8
        assert any(v["id"] in ("Aoede", "coral") for v in body["voices"])

        # Valid preference update
        upd = client.put(
            "/api/v1/voice/preferences",
            headers=hdr,
            json={
                "preferred_voice": "sage",
                "speaking_speed": 0.9,
                "preferred_mode": "voice",
                "save_conversation_history": False,
                "allow_personal_context": True,
            },
        )
        assert upd.status_code == 200, upd.text
        assert upd.json()["preferred_voice"] == "sage"
        assert upd.json()["save_conversation_history"] is False
        assert upd.json()["allow_personal_context"] is True

        # Invalid voice rejected
        bad = client.put("/api/v1/voice/preferences", headers=hdr, json={"preferred_voice": "fake_doctor_clone"})
        assert bad.status_code == 400


def test_phase5_realtime_ephemeral_token_security_and_isolation():
    with TestClient(app) as client:
        pat_a = _register_patient(client)
        pat_b = _register_patient(client)
        hdr_a = {"Authorization": f"Bearer {pat_a['token']}"}
        hdr_b = {"Authorization": f"Bearer {pat_b['token']}"}

        # Create structured lab report for patient A
        rep_a = client.post(
            "/api/v1/patient-hub/reports/analyze",
            headers=hdr_a,
            json={
                "report_title": "CBC Blood Test",
                "report_date": "2026-12-01",
                "raw_text": "Hemoglobin: 10.4 g/dL (Ref: 12.0 - 16.0)",
            },
        )
        assert rep_a.status_code == 201, rep_a.text
        rep_a_id = rep_a.json()["id"]

        # 1. Missing API key returns 503 cleanly without leaking secrets
        with patch.object(OpenAIService, "is_configured", return_value=False):
            unavail = client.post(
                "/api/v1/voice/realtime/session",
                headers=hdr_a,
                json={"language": "Hindi", "include_personal_context": False, "save_transcript": True},
            )
            assert unavail.status_code == 503

        # 2. Cross-patient report_id ownership blocked with 403 before minting OpenAI token
        cross = client.post(
            "/api/v1/voice/realtime/session",
            headers=hdr_b,
            json={"language": "English", "include_personal_context": True, "save_transcript": False, "report_id": rep_a_id},
        )
        assert cross.status_code == 403

        # 3. Mocked GA OpenAI /v1/realtime/client_secrets mints ephemeral ek_ token and NEVER returns permanent key
        fake_secret = "sk-proj-NEVER-EXPOSE-TO-BROWSER-99999"
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"value": "ek_ephemeral_test_12345", "expires_at": 1893456000}

        with (
            patch.object(OpenAIService, "is_configured", return_value=True),
            patch.object(OpenAIService, "get_api_key", return_value=fake_secret),
            patch("app.services.voice_service.httpx.post", return_value=mock_resp) as mock_post,
        ):
            res = client.post(
                "/api/v1/voice/realtime/session",
                headers=hdr_a,
                json={
                    "language": "Hindi",
                    "voice": "coral",
                    "include_personal_context": True,
                    "save_transcript": True,
                    "report_id": rep_a_id,
                },
            )
            assert res.status_code == 200, res.text
            data = res.json()
            assert data["client_secret"] == "ek_ephemeral_test_12345"
            assert fake_secret not in json.dumps(data)
            assert data["webrtc_calls_url"] == "https://api.openai.com/v1/realtime/calls"
            assert len(data["context_used_items"]) == 1

            # Verify GA endpoint + payload
            call_args = mock_post.call_args
            assert call_args[0][0] == "https://api.openai.com/v1/realtime/client_secrets"
            sent_json = call_args[1]["json"]
            assert sent_json["session"]["type"] == "realtime"
            assert sent_json["session"]["audio"]["output"]["voice"] == "coral"
            assert sent_json["session"]["audio"]["input"]["transcription"]["model"] == "gpt-live-transcribe"

            sess_uuid = data["session_uuid"]

        # 4. Transcript saving + cross-user transcript rejection
        turn_ok = client.post(
            f"/api/v1/voice/realtime/session/{sess_uuid}/transcript",
            headers=hdr_a,
            json={"sender": "user", "content": "मेरी रिपोर्ट समझाएं", "language": "Hindi"},
        )
        assert turn_ok.status_code == 200
        assert turn_ok.json()["saved"] is True

        turn_forbid = client.post(
            f"/api/v1/voice/realtime/session/{sess_uuid}/transcript",
            headers=hdr_b,
            json={"sender": "user", "content": "hijack", "language": "English"},
        )
        assert turn_forbid.status_code == 403

        # 5. End session records duration & estimated cost
        ended = client.post(
            f"/api/v1/voice/realtime/session/{sess_uuid}/end",
            headers=hdr_a,
            json={"duration_seconds": 45, "audio_input_seconds": 20, "audio_output_seconds": 25},
        )
        assert ended.status_code == 200
        assert ended.json()["status"] == "ended"
        assert ended.json()["duration_seconds"] == 45
        assert ended.json()["estimated_cost_usd"] > 0

        # 6. Upstream 429 handled gracefully
        rate_resp = MagicMock()
        rate_resp.status_code = 429
        with (
            patch.object(OpenAIService, "is_configured", return_value=True),
            patch.object(OpenAIService, "get_api_key", return_value=fake_secret),
            patch("app.services.voice_service.httpx.post", return_value=rate_resp),
        ):
            r429 = client.post(
                "/api/v1/voice/realtime/session",
                headers=hdr_a,
                json={"language": "English", "include_personal_context": False, "save_transcript": False},
            )
            assert r429.status_code == 429


def test_phase5_allowlisted_tools_confirmation_and_privacy_isolation():
    with TestClient(app) as client:
        pat_a = _register_patient(client)
        pat_b = _register_patient(client)
        hdr_a = {"Authorization": f"Bearer {pat_a['token']}"}
        hdr_b = {"Authorization": f"Bearer {pat_b['token']}"}

        # Seed report + medication reminder for patient A
        client.post(
            "/api/v1/patient-hub/reports/analyze",
            headers=hdr_a,
            json={"report_title": "Lipid Panel", "report_date": "2026-11-15", "raw_text": "Cholesterol: 180 mg/dL (Ref: <200)"},
        )

        # Tool 1: get_latest_lab_report
        t_rep = client.post(
            "/api/v1/voice/tools/execute",
            headers=hdr_a,
            json={"tool_name": "get_latest_lab_report", "arguments": {}},
        )
        assert t_rep.status_code == 200, t_rep.text
        assert t_rep.json()["found"] is True
        assert t_rep.json()["report_title"] == "Lipid Panel"

        # Patient B must NOT see Patient A's report
        t_rep_b = client.post(
            "/api/v1/voice/tools/execute",
            headers=hdr_b,
            json={"tool_name": "get_latest_lab_report", "arguments": {}},
        )
        assert t_rep_b.status_code == 200
        assert t_rep_b.json()["found"] is False

        # Tool 2: Unknown tool rejected
        bad_tool = client.post(
            "/api/v1/voice/tools/execute",
            headers=hdr_a,
            json={"tool_name": "drop_all_tables", "arguments": {}},
        )
        assert bad_tool.status_code == 403

        # Tool 3: create_journal_entry requires explicit user_confirmed=True
        no_conf = client.post(
            "/api/v1/voice/tools/execute",
            headers=hdr_a,
            json={
                "tool_name": "create_journal_entry",
                "arguments": {"title": "Mild headache", "notes": "Started morning", "user_confirmed": False},
            },
        )
        assert no_conf.status_code == 200
        assert no_conf.json()["status"] == "confirmation_required"

        with_conf = client.post(
            "/api/v1/voice/tools/execute",
            headers=hdr_a,
            json={
                "tool_name": "create_journal_entry",
                "arguments": {"title": "Mild headache", "notes": "Started morning", "user_confirmed": True},
            },
        )
        assert with_conf.status_code == 200
        assert with_conf.json()["status"] == "created"


def test_phase5_tts_stt_budget_caps_and_admin_governance():
    with TestClient(app) as client:
        pat = _register_patient(client)
        hdr = {"Authorization": f"Bearer {pat['token']}"}
        admin_email = f"p5_admin_{uuid.uuid4().hex[:6]}@aarogyaseva.in"
        _create_super_admin(admin_email, "Admin@12345")
        admin_tok = _login(client, admin_email, "Admin@12345")
        hdr_admin = {"Authorization": f"Bearer {admin_tok}"}

        # Mocked OpenAI neural TTS & STT
        fake_tts_resp = MagicMock()
        fake_tts_resp.read.return_value = b"ID3MOCKMP3BYTES"
        fake_tts_resp.content = b"ID3MOCKMP3BYTES"
        fake_client = MagicMock()
        fake_client.audio.speech.create.return_value = fake_tts_resp
        fake_client.audio.transcriptions.create.return_value = MagicMock(text="बुखार के लिए क्या करें?")

        with (
            patch.object(OpenAIService, "is_configured", return_value=True),
            patch.object(OpenAIService, "get_api_key", return_value="sk-test-1234"),
            patch("openai.OpenAI", return_value=fake_client),
        ):
            tts = client.post("/api/v1/voice/tts", headers=hdr, json={"text": "Drink clean water.", "language": "English", "voice": "coral"})
            assert tts.status_code == 200
            assert tts.content == b"ID3MOCKMP3BYTES"

            stt = client.post(
                "/api/v1/voice/stt",
                headers=hdr,
                data={"language": "Hindi"},
                files={"audio": ("clip.webm", io.BytesIO(b"RIFFMOCKAUDIO"), "audio/webm")},
            )
            assert stt.status_code == 200
            assert "बुखार" in stt.json()["text"]

        # Admin AI & Voice overview + config update
        ai_ov = client.get("/api/v1/admin/ai/overview", headers=hdr_admin)
        assert ai_ov.status_code == 200
        assert "monthly_budget_usd" in ai_ov.json()["limits"]

        v_ov = client.get("/api/v1/admin/voice/overview", headers=hdr_admin)
        assert v_ov.status_code == 200
        assert "realtime_model" in v_ov.json()
        assert "realtime_sessions_total" in v_ov.json()["telemetry"]

        v_upd = client.put(
            "/api/v1/admin/voice/config",
            headers=hdr_admin,
            json={
                "voice_assistant_enabled": True,
                "preferred_voice_profile": "coral",
                "realtime_model": "gpt-realtime-2.1-mini",
                "max_tts_chars": 900,
                "speech_rate": 1.0,
                "daily_sessions_per_user": 15,
                "daily_audio_seconds_per_user": 1200,
            },
        )
        assert v_upd.status_code == 200

        # Safety instructions verification
        instr = build_realtime_sevak_instructions("Telugu", None)
        assert "108" in instr
        assert "NEVER diagnose" in instr
        assert "Telugu" in instr


def test_production_ephemeral_storage_upload_blocked():
    from app.core.config import settings
    with TestClient(app) as client:
        pat = _register_patient(client)
        hdr = {"Authorization": f"Bearer {pat['token']}"}
        with (
            patch.object(settings, "ENVIRONMENT", "production"),
            patch.object(settings, "STORAGE_PROVIDER", "local"),
        ):
            r = client.post(
                "/api/medical-documents/upload",
                headers=hdr,
                data={"document_type": "medical_report", "title": "Should Block"},
                files={"file": ("test.pdf", io.BytesIO(b"%PDF-1.4\ntest"), "application/pdf")},
            )
            assert r.status_code == 503
            assert "persistent cloud storage" in r.json()["detail"].lower()
