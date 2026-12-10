"""
Phase 5 Live Conversational Voice AI Provider Service & Server-Controlled Tool Engine.
Architecture:
- Primary Provider: OpenAI GA Realtime API (WebRTC via ephemeral client_secrets -> /v1/realtime/calls)
- Turn-based Neural Audio Fallback: gpt-4o-mini-tts (TTS) + gpt-4o-transcribe (STT)
- Permanent OPENAI_API_KEY stays strictly server-side and is never returned to clients.
- All healthcare data tools are allow-listed and enforce backend patient/family ownership + audit logging.
"""

import json
import logging
import os
import tempfile
import time
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai_engine import HealthcareKnowledgeBase
from app.models.document import MedicalDocument, Prescription
from app.models.medical_record import MedicalRecord
from app.models.milestone3 import AppointmentReminder, FamilyMember, MedicationReminder
from app.models.patient import PatientProfile
from app.models.patient_intelligence import HealthJournalEntry, StructuredLabReport
from app.models.user import User
from app.services.audit_service import record_audit_event
from app.services.openai_service import CLINICAL_SAFETY_INSTRUCTIONS, OpenAIService
from app.services.report_intelligence_service import compare_lab_reports

voice_logger = logging.getLogger("aarogya_voice")

SUPPORTED_REALTIME_MODELS = [
    "gpt-realtime-2.1",
    "gpt-realtime-2.1-mini",
    "gpt-realtime",
]

SUPPORTED_VOICES = [
    {"id": "coral", "label": "Coral (Warm & Calm)", "recommended": True},
    {"id": "sage", "label": "Sage (Gentle & Steady)", "recommended": True},
    {"id": "marin", "label": "Marin (Clear & Reassuring)", "recommended": False},
    {"id": "alloy", "label": "Alloy (Balanced & Neutral)", "recommended": False},
    {"id": "verse", "label": "Verse (Conversational)", "recommended": False},
    {"id": "cedar", "label": "Cedar (Calm Deep Tone)", "recommended": False},
    {"id": "shimmer", "label": "Shimmer (Soft & Friendly)", "recommended": False},
]

LANGUAGE_VOICE_PROFILES: Dict[str, Dict[str, Any]] = {
    "English": {"iso": "en", "bcp47": "en-IN", "browser_fallback": True, "realtime_note": "Supported directly by OpenAI Realtime & STT/TTS."},
    "Hindi": {"iso": "hi", "bcp47": "hi-IN", "browser_fallback": True, "realtime_note": "Supported by OpenAI Realtime & STT; verify regional pronunciation."},
    "Telugu": {"iso": "te", "bcp47": "te-IN", "browser_fallback": True, "realtime_note": "Multilingual prompting enabled; best-effort neural voice with text transcript fallback."},
    "Marathi": {"iso": "mr", "bcp47": "mr-IN", "browser_fallback": True, "realtime_note": "Multilingual prompting enabled; best-effort neural voice with text transcript fallback."},
    "Gujarati": {"iso": "gu", "bcp47": "gu-IN", "browser_fallback": True, "realtime_note": "Multilingual prompting enabled; best-effort neural voice with text transcript fallback."},
    "Bengali": {"iso": "bn", "bcp47": "bn-IN", "browser_fallback": True, "realtime_note": "Multilingual prompting enabled; best-effort neural voice with text transcript fallback."},
    "Tamil": {"iso": "ta", "bcp47": "ta-IN", "browser_fallback": True, "realtime_note": "Multilingual prompting enabled; best-effort neural voice with text transcript fallback."},
    "Kannada": {"iso": "kn", "bcp47": "kn-IN", "browser_fallback": True, "realtime_note": "Multilingual prompting enabled; best-effort neural voice with text transcript fallback."},
}

ALLOWLISTED_SEVAK_REALTIME_TOOLS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "name": "get_latest_lab_report",
        "description": "Retrieve the patient's most recent structured laboratory report values and reference ranges when authorized.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "type": "function",
        "name": "compare_recent_reports",
        "description": "Compare the patient's two most recent structured laboratory reports side by side without making a diagnosis.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "type": "function",
        "name": "get_medication_reminders",
        "description": "Retrieve active medication reminder schedules and prescribed instructions.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "type": "function",
        "name": "get_upcoming_appointments",
        "description": "Retrieve upcoming clinic follow-up appointments and reminder statuses.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "type": "function",
        "name": "get_health_timeline",
        "description": "Retrieve a concise summary of recent documents, reports, and journal entries on the patient's health timeline.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "type": "function",
        "name": "search_health_knowledge",
        "description": "Search AarogyaSeva's verified healthcare knowledge base for a topic.",
        "parameters": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "Health topic to search for"}},
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "type": "function",
        "name": "create_journal_entry",
        "description": "Save a self-reported note to the patient's Health Journal ONLY after explicit verbal or UI confirmation.",
        "parameters": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "notes": {"type": "string"},
                "category": {"type": "string", "enum": ["observation", "symptom", "question_for_doctor", "wellness"]},
                "user_confirmed": {"type": "boolean"},
            },
            "required": ["title", "notes", "user_confirmed"],
            "additionalProperties": False,
        },
    },
]


def build_realtime_sevak_instructions(
    language: str,
    context_summary: Optional[str] = None,
) -> str:
    lang_clean = language if language in LANGUAGE_VOICE_PROFILES else "English"
    base = (
        f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
        f"VOICE PERSONA & IDENTITY:\n"
        f"- You are Sevak, an AI healthcare information companion on AarogyaSeva — never impersonate a human doctor and clearly acknowledge you are an AI assistant if asked.\n"
        f"- Speak warmly, calmly, respectfully, and clearly in {lang_clean} using short, easy-to-follow sentences suited for rural community members.\n"
        f"- NEVER diagnose, prescribe medications, recommend stopping treatment, or alter prescribed dosages.\n"
        f"- When sharing laboratory findings or comparing reports, always distinguish exact printed numbers/reference ranges from general educational explanation, state any uncertainty if reference ranges are absent, and encourage speaking with a clinic doctor or ASHA worker.\n"
        f"- If urgent warning signs arise (chest pain, difficulty breathing, heavy bleeding, unconsciousness, convulsions), calmly instruct the person to visit the nearest Primary Health Centre (PHC) or have someone dial 108 on a phone immediately.\n"
        f"- NEVER create a journal entry without asking for and receiving explicit user confirmation (`user_confirmed=true`).\n"
    )
    if context_summary:
        base += f"\nEXPLICITLY AUTHORIZED PATIENT SUMMARY (CURRENT USER ONLY):\n{context_summary}\n"
    else:
        base += "\nPERSONAL HEALTH CONTEXT: Disabled by user. Do not assume personal medical values; invite the user to enable context or call an authorized tool if they wish.\n"
    return base


class VoiceProvider(ABC):
    provider_name: str

    @abstractmethod
    def issue_ephemeral_client_secret(
        self,
        *,
        model: str,
        voice: str,
        language: str,
        instructions: str,
        expires_seconds: int,
    ) -> Dict[str, Any]:
        """Requests short-lived ephemeral WebRTC credential from upstream provider."""

    @abstractmethod
    def synthesize_speech(self, *, text: str, voice: str, language: str, speed: float) -> bytes:
        """Synthesizes calm MP3 audio bytes from text."""

    @abstractmethod
    def transcribe_audio(self, *, audio_bytes: bytes, filename: str, language: str) -> str:
        """Transcribes audio bytes into UTF-8 text."""


class OpenAIVoiceProvider(VoiceProvider):
    provider_name = "openai"

    def _require_key(self) -> str:
        if not OpenAIService.is_configured():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Live OpenAI voice service is unavailable because OPENAI_API_KEY is not configured on the backend.",
            )
        return OpenAIService.get_api_key()

    def _classify_openai_error(exc: Exception) -> str:
        status_code = getattr(exc, "status_code", None)
        body = getattr(exc, "body", None)
        code = body.get("code") if isinstance(body, dict) else None
        if status_code == 403 or type(exc).__name__ == "PermissionDeniedError":
            return f"permission_denied:{code or 'model_access_restricted'}"
        if status_code == 429:
            return "rate_limit_exceeded"
        return type(exc).__name__

    def issue_ephemeral_client_secret(
        self,
        *,
        model: str,
        voice: str,
        language: str,
        instructions: str,
        expires_seconds: int,
    ) -> Dict[str, Any]:
        api_key = self._require_key()
        live_stt_model = getattr(settings, "OPENAI_LIVE_STT_MODEL", "gpt-live-transcribe") or "gpt-live-transcribe"
        lang_iso = LANGUAGE_VOICE_PROFILES.get(language, LANGUAGE_VOICE_PROFILES["English"])["iso"]

        payload = {
            "expires_after": {"anchor": "created_at", "seconds": max(60, min(expires_seconds, 600))},
            "session": {
                "type": "realtime",
                "model": model,
                "instructions": instructions,
                "audio": {
                    "input": {
                        "transcription": {"model": live_stt_model, "language": lang_iso},
                        "turn_detection": {"type": "server_vad"},
                    },
                    "output": {"voice": voice},
                },
                "tools": ALLOWLISTED_SEVAK_REALTIME_TOOLS,
            },
        }

        try:
            resp = httpx.post(
                "https://api.openai.com/v1/realtime/client_secrets",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=15.0,
            )
        except httpx.TimeoutException as exc:
            raise HTTPException(status_code=504, detail="Timed out connecting to OpenAI Realtime service.") from exc
        except httpx.RequestError as exc:
            raise HTTPException(status_code=503, detail=f"Unable to reach OpenAI Realtime service ({type(exc).__name__}).") from exc

        if resp.status_code == 401:
            raise HTTPException(status_code=503, detail="OpenAI Realtime rejected the backend credential (HTTP 401).")
        if resp.status_code == 429:
            raise HTTPException(status_code=429, detail="OpenAI Realtime rate limit reached. Please try text chat or retry shortly.")
        if resp.status_code >= 400:
            err_detail = f"OpenAI Realtime error (HTTP {resp.status_code})."
            try:
                err_msg = resp.json().get("error", {}).get("message")
                if err_msg:
                    err_detail = f"OpenAI Realtime error ({resp.status_code}): {str(err_msg)[:160]}"
            except Exception:
                pass
            raise HTTPException(status_code=503, detail=err_detail)

        data = resp.json()
        secret_val = data.get("value") or (data.get("client_secret") or {}).get("value")
        expires_at = data.get("expires_at") or (data.get("client_secret") or {}).get("expires_at")
        if not secret_val:
            raise HTTPException(status_code=503, detail="OpenAI Realtime response did not include an ephemeral client secret.")

        return {
            "client_secret": secret_val,
            "expires_at": expires_at,
            "webrtc_calls_url": "https://api.openai.com/v1/realtime/calls",
            "model": model,
            "voice": voice,
        }

    def synthesize_speech(self, *, text: str, voice: str, language: str, speed: float) -> bytes:
        self._require_key()
        tts_model = getattr(settings, "OPENAI_TTS_MODEL", "tts-1") or "tts-1"
        client = OpenAIService.get_client()
        started = time.perf_counter()
        try:
            kwargs: Dict[str, Any] = {
                "model": tts_model,
                "voice": voice,
                "input": text[:1500],
                "speed": max(0.7, min(speed, 1.3)),
            }
            if tts_model.startswith("gpt-4o-mini-tts"):
                kwargs["instructions"] = (
                    f"Speak calmly, warmly, and clearly in {language} like a patient community healthcare helper."
                )
            resp = client.audio.speech.create(**kwargs)
            audio_bytes = resp.read()
            OpenAIService._record_usage_event(
                feature_type="voice",
                model=tts_model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="success",
            )
            return audio_bytes
        except Exception as exc:
            err_cat = self._classify_openai_error(exc)
            voice_logger.warning("Server TTS fallback triggered (model=%s, category=%s)", tts_model, err_cat)
            OpenAIService._record_usage_event(
                feature_type="voice",
                model=tts_model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="failed",
                error_code=err_cat,
            )
            raise HTTPException(
                status_code=503,
                detail=f"Server speech synthesis unavailable ({err_cat}). Use device browser voice fallback.",
            ) from exc

    def transcribe_audio(self, *, audio_bytes: bytes, filename: str, language: str) -> str:
        self._require_key()
        stt_model = getattr(settings, "OPENAI_STT_MODEL", "gpt-transcribe") or "gpt-transcribe"
        lang_iso = LANGUAGE_VOICE_PROFILES.get(language, LANGUAGE_VOICE_PROFILES["English"])["iso"]
        client = OpenAIService.get_client()
        started = time.perf_counter()
        suffix = os.path.splitext(filename or "audio.webm")[1] or ".webm"
        fd, tmp = tempfile.mkstemp(suffix=suffix)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(audio_bytes)
            with open(tmp, "rb") as audio_file:
                res = client.audio.transcriptions.create(
                    model=stt_model,
                    file=audio_file,
                    language=lang_iso,
                )
            OpenAIService._record_usage_event(
                feature_type="voice",
                model=stt_model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="success",
            )
            return getattr(res, "text", "") or ""
        except Exception as exc:
            err_cat = self._classify_openai_error(exc)
            voice_logger.warning("Server STT fallback triggered (model=%s, category=%s)", stt_model, err_cat)
            OpenAIService._record_usage_event(
                feature_type="voice",
                model=stt_model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="failed",
                error_code=err_cat,
            )
            raise HTTPException(status_code=503, detail=f"Speech transcription unavailable ({err_cat}).") from exc
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)


def get_voice_provider() -> VoiceProvider:
    # Extensible multi-provider hook (default: OpenAI GA Realtime + Audio)
    return OpenAIVoiceProvider()


def execute_sevak_tool(
    *,
    db: Session,
    current_user: User,
    patient_profile: PatientProfile,
    family_member_id: Optional[int],
    tool_name: str,
    arguments: Dict[str, Any],
    client_ip: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Executes ONLY allow-listed healthcare tools strictly scoped to the authenticated patient
    (+ optionally verified owned family_member_id) and records audit events cleanly.
    """
    allowed_names = {t["name"] for t in ALLOWLISTED_SEVAK_REALTIME_TOOLS}
    if tool_name not in allowed_names:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Tool '{tool_name}' is not permitted.")

    if family_member_id is not None:
        fm = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == family_member_id,
                FamilyMember.account_user_id == current_user.id,
                FamilyMember.is_active.is_(True),
            )
            .first()
        )
        if not fm:
            raise HTTPException(status_code=403, detail="Unauthorized family profile scope for tool execution.")

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action=f"SEVAK_TOOL_{tool_name.upper()}",
        category="ai",
        resource_type="patient_profile",
        resource_id=str(patient_profile.id),
        details=f"Executed allow-listed AI voice tool '{tool_name}'",
        ip_address=client_ip,
    )

    if tool_name == "get_latest_lab_report":
        q = db.query(StructuredLabReport).filter(StructuredLabReport.patient_id == patient_profile.id)
        if family_member_id is not None:
            q = q.filter(StructuredLabReport.family_member_id == family_member_id)
        rep = q.order_by(StructuredLabReport.report_date.desc(), StructuredLabReport.id.desc()).first()
        if not rep:
            return {"found": False, "message": "No structured lab reports found yet for this profile."}
        return {
            "found": True,
            "report_id": rep.id,
            "report_title": rep.report_title,
            "report_date": rep.report_date,
            "source_type": rep.source_type,
            "uncertainty_note": rep.uncertainty_note,
            "observations": json.loads(rep.observations_json or "[]")[:12],
        }

    if tool_name == "compare_recent_reports":
        q = db.query(StructuredLabReport).filter(StructuredLabReport.patient_id == patient_profile.id)
        if family_member_id is not None:
            q = q.filter(StructuredLabReport.family_member_id == family_member_id)
        reps = q.order_by(StructuredLabReport.report_date.desc(), StructuredLabReport.id.desc()).limit(2).all()
        if len(reps) < 2:
            return {"comparable": False, "message": "At least two structured reports are needed for side-by-side comparison."}
        curr_rep, prev_rep = reps[0], reps[1]
        return compare_lab_reports(
            json.loads(prev_rep.observations_json or "[]"),
            json.loads(curr_rep.observations_json or "[]"),
            f"{prev_rep.report_title} ({prev_rep.report_date})",
            f"{curr_rep.report_title} ({curr_rep.report_date})",
        )

    if tool_name == "get_medication_reminders":
        q = db.query(MedicationReminder).filter(
            MedicationReminder.user_id == current_user.id,
            MedicationReminder.is_active.is_(True),
        )
        if family_member_id is not None:
            q = q.filter(MedicationReminder.family_member_id == family_member_id)
        rows = q.limit(10).all()
        return {
            "medications": [
                {
                    "medicine_name": m.medicine_name,
                    "dose_text": m.dose_text,
                    "frequency_label": m.frequency_label,
                    "schedule_times": json.loads(m.schedule_times_json or '["08:00"]'),
                    "instruction_source": m.instruction_source,
                }
                for m in rows
            ],
            "safety_note": "Instructions reflect entered/prescribed details only; do not alter doses independently.",
        }

    if tool_name == "get_upcoming_appointments":
        rows = (
            db.query(AppointmentReminder)
            .filter(AppointmentReminder.user_id == current_user.id, AppointmentReminder.status == "upcoming")
            .order_by(AppointmentReminder.appointment_date.asc())
            .limit(6)
            .all()
        )
        return {
            "appointments": [
                {
                    "title": a.title,
                    "appointment_date": a.appointment_date,
                    "appointment_time": a.appointment_time,
                    "location_or_facility": a.location_or_facility,
                    "request_status": getattr(a, "request_status", "reminder_only"),
                }
                for a in rows
            ]
        }

    if tool_name == "get_health_timeline":
        docs = db.query(MedicalDocument).filter(MedicalDocument.patient_id == patient_profile.id, MedicalDocument.deleted_at.is_(None)).order_by(MedicalDocument.created_at.desc()).limit(4).all()
        journals = db.query(HealthJournalEntry).filter(HealthJournalEntry.patient_id == patient_profile.id, HealthJournalEntry.is_deleted.is_(False)).order_by(HealthJournalEntry.entry_date.desc()).limit(4).all()
        return {
            "recent_documents": [{"title": d.title, "type": d.document_type, "date": d.created_at.strftime("%Y-%m-%d") if d.created_at else ""} for d in docs],
            "recent_journal_notes": [{"title": j.title, "category": j.category, "date": j.entry_date} for j in journals],
        }

    if tool_name == "search_health_knowledge":
        q_text = str(arguments.get("query") or "").strip()
        if not q_text:
            return {"articles": []}
        like = f"%{q_text}%"
        rows = (
            db.query(HealthcareKnowledgeBase)
            .filter(or_(HealthcareKnowledgeBase.title_en.ilike(like), HealthcareKnowledgeBase.content_en.ilike(like)))
            .limit(3)
            .all()
        )
        return {
            "articles": [
                {"title": k.title_en, "category": k.category, "summary": k.summary_en or k.content_en[:240], "source": k.reference_source}
                for k in rows
            ]
        }

    if tool_name == "create_journal_entry":
        if not bool(arguments.get("user_confirmed")):
            return {
                "status": "confirmation_required",
                "message": "Explicit user confirmation is required before saving a Health Journal entry.",
            }
        title = str(arguments.get("title") or "").strip()[:200]
        notes = str(arguments.get("notes") or "").strip()[:2000]
        category = str(arguments.get("category") or "observation").strip()
        if category not in ("observation", "symptom", "question_for_doctor", "wellness"):
            category = "observation"
        if not title or not notes:
            raise HTTPException(status_code=400, detail="Journal title and notes are required.")
        entry = HealthJournalEntry(
            user_id=current_user.id,
            patient_id=patient_profile.id,
            family_member_id=family_member_id,
            entry_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            category=category,
            title=title,
            notes=notes,
            source_type="patient_self_reported",
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return {"status": "created", "journal_id": entry.id, "title": entry.title}

    raise HTTPException(status_code=400, detail="Unsupported tool invocation.")
