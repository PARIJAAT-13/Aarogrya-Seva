"""
Phase 5 Real-Time Voice AI, Ephemeral WebRTC Session Broker, Server-Side Tools & Neural Audio Router.
Prefix: /voice (mounted under /api/voice and /api/v1/voice).
"""

import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.rate_limit import enforce_ai_rate_limit
from app.database.session import get_db
from app.models.admin_ops import AiUsageEvent
from app.models.enterprise import FeatureFlag, SystemSetting
from app.models.milestone3 import FamilyMember, MedicationReminder, SevakConversation, SevakMessage
from app.models.patient import PatientProfile
from app.models.patient_intelligence import PatientAllergyRecord, StructuredLabReport
from app.models.user import User, UserRole
from app.models.voice import VoicePreference, VoiceSession
from app.services.audit_service import log_activity, record_audit_event
from app.services.openai_service import OpenAIService
from app.services.voice_service import (
    LANGUAGE_VOICE_PROFILES,
    SUPPORTED_REALTIME_MODELS,
    SUPPORTED_VOICES,
    build_realtime_sevak_instructions,
    execute_sevak_tool,
    get_voice_provider,
)

router = APIRouter(prefix="/voice", tags=["Live Voice AI"])


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _read_setting(db: Session, key: str, default: str) -> str:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    return row.value_json.strip().strip('"') if row and row.value_json else default


def _check_budget_and_voice_quotas(db: Session, user_id: int) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    day_start = now - timedelta(days=1)

    monthly_ai_spend = (
        db.query(func.coalesce(func.sum(AiUsageEvent.estimated_cost_usd), 0.0))
        .filter(AiUsageEvent.created_at >= month_start)
        .scalar()
        or 0.0
    )
    monthly_voice_spend = (
        db.query(func.coalesce(func.sum(VoiceSession.estimated_cost_usd), 0.0))
        .filter(VoiceSession.created_at >= month_start)
        .scalar()
        or 0.0
    )
    budget_limit = float(_read_setting(db, "ai.monthly_budget_usd", str(getattr(settings, "AI_MONTHLY_BUDGET_USD", 100.0))) or 100.0)
    if (monthly_ai_spend + monthly_voice_spend) >= budget_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Monthly AI voice budget ceiling reached on this deployment. Please use text search or contact an administrator.",
        )

    daily_sessions_cap = int(_read_setting(db, "voice.daily_sessions_per_user", str(getattr(settings, "VOICE_DAILY_SESSIONS_PER_USER", 20))) or 20)
    daily_audio_cap = int(_read_setting(db, "voice.daily_audio_seconds_per_user", str(getattr(settings, "VOICE_DAILY_AUDIO_SECONDS_PER_USER", 1800))) or 1800)

    sessions_24h = (
        db.query(func.count(VoiceSession.id))
        .filter(VoiceSession.user_id == user_id, VoiceSession.created_at >= day_start)
        .scalar()
        or 0
    )
    if sessions_24h >= daily_sessions_cap:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily voice session limit reached for your account. Text chat with Sevak remains available.",
        )

    audio_24h = (
        db.query(func.coalesce(func.sum(VoiceSession.duration_seconds), 0))
        .filter(VoiceSession.user_id == user_id, VoiceSession.created_at >= day_start)
        .scalar()
        or 0
    )
    if audio_24h >= daily_audio_cap:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily voice conversation duration limit reached for your account.",
        )

    return {
        "sessions_used_24h": int(sessions_24h),
        "daily_sessions_cap": daily_sessions_cap,
        "audio_seconds_used_24h": int(audio_24h),
        "daily_audio_cap_seconds": daily_audio_cap,
        "monthly_spend_usd": round(float(monthly_ai_spend + monthly_voice_spend), 4),
        "monthly_budget_usd": budget_limit,
    }


def _get_or_create_prefs(db: Session, user_id: int) -> VoicePreference:
    pref = db.query(VoicePreference).filter(VoicePreference.user_id == user_id).first()
    if not pref:
        pref = VoicePreference(
            user_id=user_id,
            preferred_voice=getattr(settings, "OPENAI_DEFAULT_VOICE", "coral") or "coral",
            speaking_speed=1.0,
            preferred_mode="voice",
            save_conversation_history=True,
            allow_personal_context=False,
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


class VoicePreferencesUpdateRequest(BaseModel):
    preferred_voice: Optional[str] = Field(None, min_length=2, max_length=40)
    speaking_speed: Optional[float] = Field(None, ge=0.7, le=1.3)
    preferred_mode: Optional[str] = Field(None, pattern="^(voice|text)$")
    save_conversation_history: Optional[bool] = None
    allow_personal_context: Optional[bool] = None


class RealtimeSessionCreateRequest(BaseModel):
    language: str = "English"
    voice: Optional[str] = None
    include_personal_context: bool = False
    save_transcript: bool = True
    family_member_id: Optional[int] = None
    report_id: Optional[int] = None


class RealtimeSessionEndRequest(BaseModel):
    duration_seconds: int = Field(0, ge=0, le=3600)
    audio_input_seconds: float = Field(0.0, ge=0.0, le=3600.0)
    audio_output_seconds: float = Field(0.0, ge=0.0, le=3600.0)
    prompt_tokens: int = Field(0, ge=0)
    completion_tokens: int = Field(0, ge=0)


class TranscriptTurnRequest(BaseModel):
    sender: str = Field(..., pattern="^(user|sevak)$")
    content: str = Field(..., min_length=1, max_length=4000)
    language: str = "English"
    urgent_flag: bool = False


class ToolExecuteRequest(BaseModel):
    session_uuid: Optional[str] = None
    tool_name: str = Field(..., min_length=2, max_length=80)
    arguments: Dict[str, Any] = {}
    family_member_id: Optional[int] = None


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    language: str = "English"
    voice: Optional[str] = None
    speed: float = Field(1.0, ge=0.7, le=1.3)


# =========================================================================
# 1. Capabilities & User Voice Preferences
# =========================================================================
@router.get("/capabilities")
def get_voice_capabilities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    voice_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    flag_enabled = bool(voice_flag.enabled) if voice_flag else True
    pref = _get_or_create_prefs(db, current_user.id)

    realtime_model = _read_setting(db, "voice.realtime_model", getattr(settings, "OPENAI_REALTIME_MODEL", "gpt-realtime-2.1"))
    live_stt_model = getattr(settings, "OPENAI_LIVE_STT_MODEL", "gpt-live-transcribe")
    tts_model = getattr(settings, "OPENAI_TTS_MODEL", "tts-1")
    stt_model = getattr(settings, "OPENAI_STT_MODEL", "gpt-transcribe")
    max_duration = int(_read_setting(db, "voice.max_session_seconds", str(getattr(settings, "VOICE_SESSION_MAX_SECONDS", 600))) or 600)

    now = datetime.now(timezone.utc)
    day_start = now - timedelta(days=1)
    sessions_used = db.query(func.count(VoiceSession.id)).filter(VoiceSession.user_id == current_user.id, VoiceSession.created_at >= day_start).scalar() or 0
    sessions_cap = int(_read_setting(db, "voice.daily_sessions_per_user", str(getattr(settings, "VOICE_DAILY_SESSIONS_PER_USER", 20))) or 20)

    return {
        "feature_enabled": flag_enabled,
        "provider": "openai",
        "openai_configured": OpenAIService.is_configured(),
        "realtime_model": realtime_model,
        "live_stt_model": live_stt_model,
        "supported_realtime_models": SUPPORTED_REALTIME_MODELS,
        "tts_model": tts_model,
        "stt_model": stt_model,
        "max_session_seconds": max_duration,
        "daily_sessions_used": int(sessions_used),
        "daily_sessions_cap": sessions_cap,
        "voices": SUPPORTED_VOICES,
        "languages": LANGUAGE_VOICE_PROFILES,
        "preferences": {
            "preferred_voice": pref.preferred_voice,
            "speaking_speed": pref.speaking_speed,
            "preferred_mode": pref.preferred_mode,
            "save_conversation_history": pref.save_conversation_history,
            "allow_personal_context": pref.allow_personal_context,
        },
        "safety_notice": "Sevak is an AI health information companion, not a doctor. Audio streams are not retained after sessions end.",
    }


@router.put("/preferences")
def update_voice_preferences(
    payload: VoicePreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = _get_or_create_prefs(db, current_user.id)
    valid_voice_ids = {v["id"] for v in SUPPORTED_VOICES}
    if payload.preferred_voice is not None:
        if payload.preferred_voice not in valid_voice_ids:
            raise HTTPException(status_code=400, detail="Unsupported voice selection.")
        pref.preferred_voice = payload.preferred_voice
    if payload.speaking_speed is not None:
        pref.speaking_speed = payload.speaking_speed
    if payload.preferred_mode is not None:
        pref.preferred_mode = payload.preferred_mode
    if payload.save_conversation_history is not None:
        pref.save_conversation_history = payload.save_conversation_history
    if payload.allow_personal_context is not None:
        pref.allow_personal_context = payload.allow_personal_context
    db.commit()
    db.refresh(pref)
    return {
        "preferred_voice": pref.preferred_voice,
        "speaking_speed": pref.speaking_speed,
        "preferred_mode": pref.preferred_mode,
        "save_conversation_history": pref.save_conversation_history,
        "allow_personal_context": pref.allow_personal_context,
    }


# =========================================================================
# 2. Ephemeral WebRTC Realtime Session Broker
# =========================================================================
@router.post("/realtime/session")
def create_realtime_voice_session(
    payload: RealtimeSessionCreateRequest,
    request: Request,
    current_user: User = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
):
    voice_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    if voice_flag and not voice_flag.enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Voice AI is temporarily disabled by platform administrators. Text chat remains available.",
        )

    _check_budget_and_voice_quotas(db, current_user.id)

    prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
    if payload.family_member_id is not None:
        fm = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == payload.family_member_id,
                FamilyMember.account_user_id == current_user.id,
                FamilyMember.is_active.is_(True),
            )
            .first()
        )
        if not fm:
            raise HTTPException(status_code=403, detail="Unauthorized family profile selected.")
        if fm.is_dependent and not fm.guardian_consent_given:
            raise HTTPException(status_code=403, detail="Guardian consent required for dependent family profile.")

    # Minimum necessary consented personal context
    context_items: List[str] = []
    if payload.include_personal_context and prof:
        if payload.report_id is not None:
            rep = db.query(StructuredLabReport).filter(StructuredLabReport.id == payload.report_id).first()
            if not rep or rep.patient_id != prof.id:
                raise HTTPException(status_code=403, detail="Unauthorized medical report selection.")
            obs = json.loads(rep.observations_json or "[]")[:8]
            context_items.append(
                f"Focused Lab Report '{rep.report_title}' ({rep.report_date}): "
                + ", ".join(f"{o.get('test_name')}: {o.get('value_raw')} {o.get('unit', '')} [{o.get('status')}]" for o in obs)
            )
        else:
            allergies = db.query(PatientAllergyRecord).filter(PatientAllergyRecord.patient_id == prof.id, PatientAllergyRecord.is_active.is_(True)).limit(4).all()
            if allergies:
                context_items.append("Allergies: " + ", ".join(a.allergen for a in allergies))
            meds = db.query(MedicationReminder).filter(MedicationReminder.user_id == current_user.id, MedicationReminder.is_active.is_(True)).limit(5).all()
            if meds:
                context_items.append("Active Medications: " + ", ".join(f"{m.medicine_name} {m.dose_text}" for m in meds))

    context_summary = "; ".join(context_items) if context_items else None
    pref = _get_or_create_prefs(db, current_user.id)
    chosen_voice = payload.voice or pref.preferred_voice or getattr(settings, "OPENAI_DEFAULT_VOICE", "coral")
    if chosen_voice not in {v["id"] for v in SUPPORTED_VOICES}:
        chosen_voice = "coral"

    realtime_model = _read_setting(db, "voice.realtime_model", getattr(settings, "OPENAI_REALTIME_MODEL", "gpt-realtime-2.1"))
    max_duration = int(_read_setting(db, "voice.max_session_seconds", str(getattr(settings, "VOICE_SESSION_MAX_SECONDS", 600))) or 600)

    conv_id: Optional[int] = None
    if payload.save_transcript:
        conv = SevakConversation(
            user_id=current_user.id,
            family_member_id=payload.family_member_id,
            language=payload.language,
            title=f"Voice Session ({payload.language})",
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)
        conv_id = conv.id

    sess_uuid = uuid.uuid4().hex
    voice_sess = VoiceSession(
        session_uuid=sess_uuid,
        user_id=current_user.id,
        patient_id=prof.id if prof else None,
        family_member_id=payload.family_member_id,
        conversation_id=conv_id,
        provider="openai",
        model=realtime_model,
        voice=chosen_voice,
        language=payload.language,
        mode="webrtc_realtime",
        status="created",
        include_personal_context=payload.include_personal_context,
        save_transcript=payload.save_transcript,
        max_duration_seconds=max_duration,
    )
    db.add(voice_sess)
    db.commit()

    instructions = build_realtime_sevak_instructions(payload.language, context_summary)
    provider = get_voice_provider()
    try:
        ephem = provider.issue_ephemeral_client_secret(
            model=realtime_model,
            voice=chosen_voice,
            language=payload.language,
            instructions=instructions,
            expires_seconds=max_duration,
        )
    except HTTPException as exc:
        voice_sess.status = "failed"
        voice_sess.failure_category = f"HTTP_{exc.status_code}"
        voice_sess.ended_at = datetime.now(timezone.utc)
        db.commit()
        record_audit_event(
            db,
            actor_user_id=current_user.id,
            actor_role=current_user.role,
            action="VOICE_SESSION_FAILED",
            category="ai",
            resource_type="voice_session",
            resource_id=sess_uuid,
            outcome="error",
            details=f"Provider error {exc.status_code}",
            ip_address=request.client.host if request.client else None,
        )
        raise

    voice_sess.status = "active"
    voice_sess.ephemeral_expires_at = datetime.now(timezone.utc) + timedelta(seconds=max_duration)
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="VOICE_SESSION_STARTED",
        category="ai",
        resource_type="voice_session",
        resource_id=sess_uuid,
        details=f"Issued ephemeral WebRTC session (model={realtime_model}, voice={chosen_voice}, personal_ctx={payload.include_personal_context})",
        ip_address=request.client.host if request.client else None,
    )

    return {
        "session_uuid": sess_uuid,
        "conversation_id": conv_id,
        "client_secret": ephem["client_secret"],
        "expires_at": ephem.get("expires_at"),
        "webrtc_calls_url": ephem["webrtc_calls_url"],
        "model": realtime_model,
        "voice": chosen_voice,
        "language": payload.language,
        "max_duration_seconds": max_duration,
        "context_used_items": context_items,
    }


@router.post("/realtime/session/{session_uuid}/transcript")
def save_realtime_transcript_turn(
    session_uuid: str,
    payload: TranscriptTurnRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.query(VoiceSession).filter(VoiceSession.session_uuid == session_uuid).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Voice session not found.")
    if sess.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized access to voice session.")
    if not sess.save_transcript or not sess.conversation_id:
        return {"saved": False, "reason": "Transcript history disabled for this session."}

    msg = SevakMessage(
        conversation_id=sess.conversation_id,
        sender=payload.sender,
        content=payload.content.strip(),
        urgent_flag=payload.urgent_flag,
        ai_engine=f"OpenAI Realtime ({sess.model})" if payload.sender == "sevak" else "Voice Transcript",
    )
    db.add(msg)
    db.commit()
    return {"saved": True, "message_id": msg.id, "conversation_id": sess.conversation_id}


@router.post("/realtime/session/{session_uuid}/end")
def end_realtime_voice_session(
    session_uuid: str,
    payload: RealtimeSessionEndRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.query(VoiceSession).filter(VoiceSession.session_uuid == session_uuid).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Voice session not found.")
    if sess.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized access.")

    sess.status = "ended"
    sess.ended_at = datetime.now(timezone.utc)
    sess.duration_seconds = min(payload.duration_seconds, sess.max_duration_seconds)
    sess.audio_input_seconds = payload.audio_input_seconds
    sess.audio_output_seconds = payload.audio_output_seconds
    sess.prompt_tokens = payload.prompt_tokens
    sess.completion_tokens = payload.completion_tokens
    # Approximate realtime audio + token cost estimate
    est = (payload.audio_input_seconds / 60.0) * 0.06 + (payload.audio_output_seconds / 60.0) * 0.24
    est += (payload.prompt_tokens * 0.000005) + (payload.completion_tokens * 0.00002)
    sess.estimated_cost_usd = round(est, 4)
    db.commit()

    return {
        "session_uuid": sess.session_uuid,
        "status": sess.status,
        "duration_seconds": sess.duration_seconds,
        "estimated_cost_usd": sess.estimated_cost_usd,
    }


# =========================================================================
# 3. Server-Controlled Allow-Listed AI Tool Execution
# =========================================================================
@router.post("/tools/execute")
def execute_voice_tool(
    payload: ToolExecuteRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
    if not prof:
        raise HTTPException(status_code=403, detail="Patient profile required to access personal healthcare tools.")

    if payload.session_uuid:
        sess = db.query(VoiceSession).filter(VoiceSession.session_uuid == payload.session_uuid).first()
        if not sess or sess.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Unauthorized voice session reference.")
        if sess.status in ("ended", "expired", "failed"):
            raise HTTPException(status_code=401, detail="Voice session has ended or expired.")
        if sess.ephemeral_expires_at and datetime.now(timezone.utc) > _as_utc(sess.ephemeral_expires_at):
            sess.status = "expired"
            db.commit()
            raise HTTPException(status_code=401, detail="Voice session credential expired.")

    return execute_sevak_tool(
        db=db,
        current_user=current_user,
        patient_profile=prof,
        family_member_id=payload.family_member_id,
        tool_name=payload.tool_name,
        arguments=payload.arguments,
        client_ip=request.client.host if request.client else None,
    )


# =========================================================================
# 4. Turn-Based Neural TTS & STT Endpoints (Network/Browser Fallback)
# =========================================================================
@router.post("/tts")
def synthesize_neural_tts(
    payload: TtsRequest,
    current_user: User = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
):
    voice_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    if voice_flag and not voice_flag.enabled:
        raise HTTPException(status_code=503, detail="Voice assistant is disabled.")
    _check_budget_and_voice_quotas(db, current_user.id)

    pref = _get_or_create_prefs(db, current_user.id)
    voice = payload.voice or pref.preferred_voice or "coral"
    if voice not in {v["id"] for v in SUPPORTED_VOICES}:
        voice = "coral"

    audio_bytes = get_voice_provider().synthesize_speech(
        text=payload.text,
        voice=voice,
        language=payload.language,
        speed=payload.speed,
    )
    return Response(content=audio_bytes, media_type="audio/mpeg")


@router.post("/stt")
async def transcribe_neural_stt(
    language: str = Form("English"),
    audio: UploadFile = File(...),
    current_user: User = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
):
    voice_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    if voice_flag and not voice_flag.enabled:
        raise HTTPException(status_code=503, detail="Voice assistant is disabled.")
    _check_budget_and_voice_quotas(db, current_user.id)

    raw_bytes = await audio.read()
    if not raw_bytes or len(raw_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio clip must be between 1 byte and 5 MB.")

    transcript = get_voice_provider().transcribe_audio(
        audio_bytes=raw_bytes,
        filename=audio.filename or "speech.webm",
        language=language,
    )
    log_activity(db, current_user.id, "VOICE_STT", "voice", None, f"Transcribed audio clip in {language}")
    return {"text": transcript, "language": language}
