import uuid
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.database.session import SessionLocal
from app.main import app
from app.models.voice import VoiceSession
from app.services.gemini_live_service import (
    SUPPORTED_GEMINI_LANGUAGES,
    GeminiLiveService,
    build_gemini_live_safety_instructions,
)


def _register_patient(client: TestClient) -> dict:
    email = f"gl_pat_{uuid.uuid4().hex[:8]}@rural.in"
    r = client.post(
        "/api/auth/register/patient",
        json={
            "email": email,
            "password": "Patient@12345",
            "full_name": "Meera Bai",
            "phone_number": "9811223344",
            "date_of_birth": "1993-04-10",
            "gender": "Female",
            "village": "Rampur",
            "district": "Varanasi",
            "state": "Uttar Pradesh",
            "preferred_language": "Hindi",
        },
    )
    assert r.status_code == 201, r.text
    return {"email": email, "token": r.json()["access_token"], "user_id": r.json()["user"]["id"]}


def test_gemini_live_capabilities_and_safety_instructions():
    with TestClient(app) as client:
        pat = _register_patient(client)
        caps = client.get("/api/v1/voice/capabilities", headers={"Authorization": f"Bearer {pat['token']}"})
        assert caps.status_code == 200
        data = caps.json()
        assert data["active_live_provider"] == "gemini_live"
        assert data["gemini_model"] == "gemini-2.5-flash-native-audio-preview-12-2025"
        assert any(v["id"] == "Aoede" for v in data["gemini_voices"])
        assert "never sent" in data["privacy_notice"].lower()

    for lang in SUPPORTED_GEMINI_LANGUAGES:
        instr = build_gemini_live_safety_instructions(lang)
        assert "108" in instr
        assert "NEVER diagnose" in instr
        assert lang in instr


def test_gemini_live_ws_auth_and_missing_key_rejected():
    with TestClient(app) as client:
        # 1. Missing / invalid JWT rejected with 4401
        with pytest.raises(WebSocketDisconnect) as exc_info:
            with client.websocket_connect("/api/v1/voice/live/ws?token=invalid_jwt"):
                pass
        assert exc_info.value.code == 4401

        # 2. Missing GEMINI_API_KEY returns error message cleanly without exposing secrets
        pat = _register_patient(client)
        with patch.object(settings, "GEMINI_API_KEY", ""):
            with client.websocket_connect(f"/api/v1/voice/live/ws?token={pat['token']}&language=Hindi") as ws:
                err = ws.receive_json()
                assert err["type"] == "error"
                assert "GEMINI_API_KEY" in err["message"]


def test_gemini_live_ws_bidirectional_audio_interruption_and_cleanup():
    import asyncio

    class _FakeLiveSession:
        def __init__(self):
            self.sent_audio = []
            self.sent_texts = []
            self.input_seen = asyncio.Event()

        async def send_realtime_input(self, **kwargs):
            if kwargs.get("audio") is not None:
                self.sent_audio.append(kwargs["audio"])
            if kwargs.get("text") is not None:
                self.sent_texts.append(kwargs["text"])
                self.input_seen.set()

        async def receive(self):
            await self.input_seen.wait()
            # Yield user transcript, interrupted event, sevak audio bytes, output transcript, and turn_complete
            yield SimpleNamespace(
                server_content=SimpleNamespace(
                    interrupted=False,
                    input_transcription=SimpleNamespace(text="बुखार के बारे में बताएं"),
                    output_transcription=None,
                    model_turn=None,
                    turn_complete=False,
                )
            )
            yield SimpleNamespace(
                server_content=SimpleNamespace(
                    interrupted=True,
                    input_transcription=None,
                    output_transcription=None,
                    model_turn=None,
                    turn_complete=False,
                )
            )
            yield SimpleNamespace(
                server_content=SimpleNamespace(
                    interrupted=False,
                    input_transcription=None,
                    output_transcription=SimpleNamespace(text="हल्के बुखार में आराम करें और साफ पानी पिएं।"),
                    model_turn=SimpleNamespace(
                        parts=[SimpleNamespace(inline_data=SimpleNamespace(data=b"\x01\x02\x03\x04"))]
                    ),
                    turn_complete=True,
                )
            )
            await asyncio.sleep(30)

    fake_session = _FakeLiveSession()

    class _FakeConnectCtx:
        async def __aenter__(self):
            return fake_session

        async def __aexit__(self, exc_type, exc, tb):
            return False

    fake_client = SimpleNamespace(aio=SimpleNamespace(live=SimpleNamespace(connect=lambda **kw: _FakeConnectCtx())))

    with TestClient(app) as client:
        pat = _register_patient(client)
        with (
            patch.object(settings, "GEMINI_API_KEY", "AIzaSyFakeTestKeyForUnitVerification123"),
            patch.object(GeminiLiveService, "create_client", return_value=fake_client),
        ):
            with client.websocket_connect(
                f"/api/v1/voice/live/ws?token={pat['token']}&language=Hindi&voice=Aoede"
            ) as ws:
                started = ws.receive_json()
                assert started["type"] == "session_started"
                assert started["provider"] == "gemini_live"
                sess_uuid = started["session_uuid"]

                status_msg = ws.receive_json()
                assert status_msg["type"] == "status"

                # Send mic PCM bytes + text turn
                ws.send_bytes(b"\x00\x01" * 320)
                ws.send_json({"type": "text", "text": "Namaste"})

                tr_user = ws.receive_json()
                assert tr_user["type"] == "transcript" and tr_user["sender"] == "user"

                intr = ws.receive_json()
                assert intr["type"] == "interrupted"

                tr_sevak = ws.receive_json()
                assert tr_sevak["type"] == "transcript" and tr_sevak["sender"] == "sevak"

                audio_bytes = ws.receive_bytes()
                assert audio_bytes == b"\x01\x02\x03\x04"

                tc = ws.receive_json()
                assert tc["type"] == "turn_complete"

                ws.send_json({"type": "end"})

        db = SessionLocal()
        try:
            row = db.query(VoiceSession).filter(VoiceSession.session_uuid == sess_uuid).first()
            assert row is not None
            assert row.provider == "gemini_live"
            assert row.include_personal_context is False
            assert row.status == "ended"
        finally:
            db.close()
