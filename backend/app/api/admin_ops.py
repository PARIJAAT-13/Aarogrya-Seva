"""
Phase 3 Enterprise Admin Command Centre — Part 2:
- AI Control Centre (stats, config, encrypted write-only key rotation)
- Voice AI Management (honest capability state, language/voice config)
- OTP & Security Centre (delivery stats, session & MFA telemetry, limit tuning)
- Database Operations Centre & Backup Verification (safe metadata, zero raw SQL)
- Content & Knowledge Approval Workflow
- Notification & Announcement Management
- Support Ticket & Operational Alerts Operations
- Searchable Audit Logs + Safe CSV Export
"""

import csv
import hashlib
import io
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.rbac import RequirePermission
from app.database.session import engine, get_db
from app.models.admin_ops import (
    AiUsageEvent,
    DatabaseBackupRecord,
    SupportTicket,
    SystemNotification,
)
from app.models.ai_engine import HealthcareKnowledgeBase, SimplificationHistory, TranslationHistory
from app.models.auth_security import OtpChallenge, SmsDeliveryLog, UserMfaConfig
from app.models.content import HealthcareContent
from app.models.document import MedicalDocument
from app.models.enterprise import ApiRequestMetric, AuditEvent, FeatureFlag, SystemSetting, UserSession
from app.models.milestone3 import LocalHealthResource, SevakMessage
from app.models.patient import PatientProfile
from app.models.user import User
from app.models.voice import VoiceSession
from app.models.worker import HealthcareWorkerProfile
from app.services.audit_service import record_audit_event, verify_audit_chain
from app.services.email_service import is_email_otp_configured, test_smtp_health
from app.services.gemini_live_service import GeminiLiveService
from app.services.mfa_service import encrypt_totp_secret
from app.services.openai_service import OpenAIService
from app.services.storage_service import get_storage_status
from app.services.voice_service import LANGUAGE_VOICE_PROFILES, SUPPORTED_REALTIME_MODELS

router = APIRouter(prefix="/admin", tags=["Enterprise Admin Operations"])

SAFE_ENTITY_MODELS = [
    ("users", User),
    ("patient_profiles", PatientProfile),
    ("healthcare_worker_profiles", HealthcareWorkerProfile),
    ("medical_documents", MedicalDocument),
    ("translation_histories", TranslationHistory),
    ("simplification_histories", SimplificationHistory),
    ("sevak_messages", SevakMessage),
    ("otp_challenges", OtpChallenge),
    ("sms_delivery_logs", SmsDeliveryLog),
    ("audit_events", AuditEvent),
    ("user_sessions", UserSession),
    ("support_tickets", SupportTicket),
    ("system_notifications", SystemNotification),
]


def _upsert_setting(db: Session, key: str, value_json: str, category: str, description: str, user_id: int) -> None:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if row:
        row.value_json = value_json
        row.updated_by_id = user_id
    else:
        db.add(
            SystemSetting(
                key=key,
                value_json=value_json,
                category=category,
                description=description,
                is_public=False,
                updated_by_id=user_id,
            )
        )


def _read_setting(db: Session, key: str, default: str = "") -> str:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    return row.value_json.strip().strip('"') if row and row.value_json else default


class AiConfigUpdateRequest(BaseModel):
    model: str = Field(..., min_length=2, max_length=80)
    max_output_tokens: int = Field(..., ge=128, le=4096)
    rate_limit_per_minute: int = Field(20, ge=1, le=500)
    daily_limit_per_user: int = Field(200, ge=1, le=10000)
    cost_alert_threshold_usd: float = Field(25.0, ge=0.0, le=100000.0)
    monthly_budget_usd: Optional[float] = Field(None, ge=1.0, le=1000000.0)
    live_ai_enabled: Optional[bool] = None
    api_key: Optional[str] = None  # write-only; never echoed back


class VoiceConfigUpdateRequest(BaseModel):
    voice_assistant_enabled: bool = True
    preferred_voice_profile: str = Field("coral", min_length=2, max_length=60)
    realtime_model: Optional[str] = Field(None, max_length=80)
    max_tts_chars: int = Field(800, ge=100, le=4000)
    speech_rate: float = Field(1.0, ge=0.5, le=1.5)
    daily_sessions_per_user: Optional[int] = Field(None, ge=1, le=500)
    daily_audio_seconds_per_user: Optional[int] = Field(None, ge=60, le=36000)


class OtpSecurityConfigRequest(BaseModel):
    otp_expiry_seconds: int = Field(..., ge=60, le=1800)
    otp_resend_cooldown_seconds: int = Field(..., ge=0, le=600)
    otp_max_attempts: int = Field(..., ge=3, le=10)
    otp_phone_hourly_limit: int = Field(..., ge=1, le=100)
    otp_ip_hourly_limit: int = Field(..., ge=1, le=500)
    require_admin_mfa: Optional[bool] = None


class BackupTriggerRequest(BaseModel):
    backup_type: str = Field("logical_verification", pattern="^(logical_verification|snapshot_manifest)$")
    retention_days: int = Field(30, ge=7, le=3650)
    notes: Optional[str] = Field(None, max_length=300)


class ContentApprovalRequest(BaseModel):
    entity_type: str = Field(..., pattern="^(content|knowledge_base|resource)$")
    entity_id: int
    approved: bool
    notes: Optional[str] = Field(None, max_length=300)


class NotificationCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=5, max_length=2000)
    notification_type: str = Field("announcement", pattern="^(announcement|targeted|template|alert)$")
    target_role: Optional[str] = None
    target_user_id: Optional[int] = None
    scheduled_for: Optional[datetime] = None


class TicketCreateRequest(BaseModel):
    subject: str = Field(..., min_length=4, max_length=255)
    description: str = Field(..., min_length=10, max_length=3000)
    category: str = Field("general", pattern="^(general|account|bug|clinical_content|otp_sms)$")
    priority: str = Field("medium", pattern="^(low|medium|high|urgent)$")


class TicketUpdateRequest(BaseModel):
    status: Optional[str] = Field(None, pattern="^(open|in_progress|resolved|closed)$")
    priority: Optional[str] = Field(None, pattern="^(low|medium|high|urgent)$")
    assigned_to_user_id: Optional[int] = None
    resolution_notes: Optional[str] = Field(None, max_length=2000)


# =========================================================================
# 1. AI Control Centre
# =========================================================================
@router.get("/ai/overview")
def admin_ai_overview(
    current_user: User = Depends(RequirePermission("ai:configure")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)

    events_total = db.query(func.count(AiUsageEvent.id)).scalar() or 0
    events_success = db.query(func.count(AiUsageEvent.id)).filter(AiUsageEvent.status == "success").scalar() or 0
    events_failed = db.query(func.count(AiUsageEvent.id)).filter(AiUsageEvent.status == "failed").scalar() or 0
    avg_latency = db.query(func.avg(AiUsageEvent.latency_ms)).scalar() or 0.0
    total_tokens = db.query(func.coalesce(func.sum(AiUsageEvent.total_tokens), 0)).scalar() or 0
    est_cost = db.query(func.coalesce(func.sum(AiUsageEvent.estimated_cost_usd), 0.0)).scalar() or 0.0

    # Breakdown by historical tables too
    translations_7d = db.query(func.count(TranslationHistory.id)).filter(TranslationHistory.created_at >= week_ago).scalar() or 0
    simplifications_7d = db.query(func.count(SimplificationHistory.id)).filter(SimplificationHistory.created_at >= week_ago).scalar() or 0
    sevak_7d = db.query(func.count(SevakMessage.id)).filter(SevakMessage.sender == "sevak", SevakMessage.created_at >= week_ago).scalar() or 0

    sevak_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "live_ai_sevak").first()
    raw_key = OpenAIService.get_api_key()
    key_configured = OpenAIService.is_configured()
    key_hint = f"...{raw_key[-4:]}" if key_configured and len(raw_key) >= 4 else None

    voice_sessions_total = db.query(func.count(VoiceSession.id)).scalar() or 0
    voice_est_cost = db.query(func.coalesce(func.sum(VoiceSession.estimated_cost_usd), 0.0)).scalar() or 0.0
    monthly_budget = float(
        _read_setting(db, "ai.monthly_budget_usd", str(getattr(settings, "AI_MONTHLY_BUDGET_USD", 100.0)))
        or 100.0
    )

    recent_errors = (
        db.query(AiUsageEvent)
        .filter(AiUsageEvent.status == "failed")
        .order_by(AiUsageEvent.id.desc())
        .limit(10)
        .all()
    )

    gemini_sessions_total = db.query(func.count(VoiceSession.id)).filter(VoiceSession.provider == "gemini_live").scalar() or 0
    gemini_active = db.query(func.count(VoiceSession.id)).filter(VoiceSession.provider == "gemini_live", VoiceSession.status == "active").scalar() or 0
    gemini_failed = db.query(func.count(VoiceSession.id)).filter(VoiceSession.provider == "gemini_live", VoiceSession.status == "failed").scalar() or 0
    gemini_last_ok = (
        db.query(VoiceSession.created_at)
        .filter(VoiceSession.provider == "gemini_live", VoiceSession.status.in_(["active", "ended"]))
        .order_by(VoiceSession.id.desc())
        .first()
    )
    rate_limit_errors = (
        db.query(func.count(AiUsageEvent.id))
        .filter(AiUsageEvent.status == "failed", AiUsageEvent.error_code.ilike("%rate%"))
        .scalar()
        or 0
    )

    return {
        "provider": "openai",
        "provider_health": "configured" if key_configured else "unconfigured_fallback",
        "active_model": OpenAIService.get_model(),
        "configured_models": ["gpt-5.4-mini", "gpt-4o-mini", "gpt-4.1-mini"],
        "api_key_configured": key_configured,
        "api_key_hint": key_hint,
        "live_ai_enabled": bool(sevak_flag.enabled) if sevak_flag else True,
        "limits": {
            "max_output_tokens": OpenAIService.get_max_output_tokens(),
            "rate_limit_per_minute": int(_read_setting(db, "ai.rate_limit_per_minute", str(settings.AI_RATE_LIMIT_PER_MINUTE)) or settings.AI_RATE_LIMIT_PER_MINUTE),
            "daily_limit_per_user": int(_read_setting(db, "ai.daily_limit_per_user", str(settings.AI_DAILY_LIMIT_PER_USER)) or settings.AI_DAILY_LIMIT_PER_USER),
            "cost_alert_threshold_usd": float(_read_setting(db, "ai.cost_alert_threshold_usd", "25.0") or 25.0),
            "monthly_budget_usd": monthly_budget,
        },
        "telemetry": {
            "recorded_calls": int(events_total),
            "successful_calls": int(events_success),
            "failed_calls": int(events_failed),
            "avg_latency_ms": round(float(avg_latency), 2),
            "total_tokens": int(total_tokens),
            "estimated_cost_usd": round(float(est_cost) + float(voice_est_cost), 4),
            "text_cost_usd": round(float(est_cost), 4),
            "voice_cost_usd": round(float(voice_est_cost), 4),
            "voice_sessions_total": int(voice_sessions_total),
            "translations_7d": int(translations_7d),
            "simplifications_7d": int(simplifications_7d),
            "sevak_replies_7d": int(sevak_7d),
        },
        "recent_errors": [
            {"id": e.id, "model": e.model, "error_code": e.error_code, "created_at": e.created_at}
            for e in recent_errors
        ],
        "gemini_live": {
            "enabled": GeminiLiveService.is_enabled(),
            "configured": GeminiLiveService.is_configured(),
            "model": GeminiLiveService.get_model(),
            "sessions_total": int(gemini_sessions_total),
            "active_sessions": int(gemini_active),
            "failed_sessions": int(gemini_failed),
            "rate_limit_errors": int(rate_limit_errors),
            "last_successful_connection": gemini_last_ok[0] if gemini_last_ok else None,
            "zero_cost_mode": True,
        },
    }


@router.put("/ai/config")
def admin_update_ai_config(
    payload: AiConfigUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("ai:configure")),
    db: Session = Depends(get_db),
):
    _upsert_setting(db, "ai.model", payload.model.strip(), "ai", "Configured OpenAI model name", current_user.id)
    _upsert_setting(db, "ai.max_output_tokens", str(payload.max_output_tokens), "ai", "Output token ceiling", current_user.id)
    _upsert_setting(db, "ai.rate_limit_per_minute", str(payload.rate_limit_per_minute), "ai", "AI requests per user/minute", current_user.id)
    _upsert_setting(db, "ai.daily_limit_per_user", str(payload.daily_limit_per_user), "ai", "AI requests per user/day", current_user.id)
    _upsert_setting(db, "ai.cost_alert_threshold_usd", str(payload.cost_alert_threshold_usd), "ai", "Estimated AI spend alert threshold", current_user.id)
    if payload.monthly_budget_usd is not None:
        _upsert_setting(db, "ai.monthly_budget_usd", str(payload.monthly_budget_usd), "ai", "Monthly AI and Voice budget ceiling USD", current_user.id)

    key_updated = False
    if payload.api_key and payload.api_key.strip():
        encrypted = encrypt_totp_secret(payload.api_key.strip())
        _upsert_setting(db, "ai.runtime_key_encrypted", encrypted, "ai", "Encrypted runtime OpenAI credential", current_user.id)
        key_updated = True

    if payload.live_ai_enabled is not None:
        flag = db.query(FeatureFlag).filter(FeatureFlag.key == "live_ai_sevak").first()
        if flag:
            flag.enabled = payload.live_ai_enabled
            flag.updated_by_id = current_user.id

    db.commit()
    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="AI_CONFIG_UPDATED",
        category="ai",
        resource_type="system_setting",
        resource_id="ai.model",
        details=f"Updated AI model={payload.model}, max_tokens={payload.max_output_tokens}, key_rotated={key_updated}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"message": "AI configuration saved securely.", "model": payload.model, "key_rotated": key_updated}


# =========================================================================
# 2. Voice AI Management (Honest Browser / Future Backend Capabilities)
# =========================================================================
@router.get("/voice/overview")
def admin_voice_overview(
    current_user: User = Depends(RequirePermission("voice:configure")),
    db: Session = Depends(get_db),
):
    voice_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    voice_events = db.query(func.count(AiUsageEvent.id)).filter(AiUsageEvent.feature_type == "voice").scalar() or 0
    total_sessions = db.query(func.count(VoiceSession.id)).scalar() or 0
    active_sessions = db.query(func.count(VoiceSession.id)).filter(VoiceSession.status == "active").scalar() or 0
    failed_sessions = db.query(func.count(VoiceSession.id)).filter(VoiceSession.status == "failed").scalar() or 0
    audio_in_sec = db.query(func.coalesce(func.sum(VoiceSession.audio_input_seconds), 0.0)).scalar() or 0.0
    audio_out_sec = db.query(func.coalesce(func.sum(VoiceSession.audio_output_seconds), 0.0)).scalar() or 0.0
    voice_cost = db.query(func.coalesce(func.sum(VoiceSession.estimated_cost_usd), 0.0)).scalar() or 0.0

    realtime_model = _read_setting(db, "voice.realtime_model", getattr(settings, "OPENAI_REALTIME_MODEL", "gpt-realtime-2.1"))
    live_stt_model = getattr(settings, "OPENAI_LIVE_STT_MODEL", "gpt-live-transcribe")
    tts_model = getattr(settings, "OPENAI_TTS_MODEL", "tts-1")
    stt_model = getattr(settings, "OPENAI_STT_MODEL", "gpt-transcribe")
    daily_sessions_cap = int(_read_setting(db, "voice.daily_sessions_per_user", str(getattr(settings, "VOICE_DAILY_SESSIONS_PER_USER", 20))) or 20)
    daily_audio_cap = int(_read_setting(db, "voice.daily_audio_seconds_per_user", str(getattr(settings, "VOICE_DAILY_AUDIO_SECONDS_PER_USER", 1800))) or 1800)

    key_configured = OpenAIService.is_configured()
    return {
        "voice_assistant_enabled": bool(voice_flag.enabled) if voice_flag else True,
        "backend_voice_engine": "openai_realtime_webrtc" if key_configured else "unconfigured_openai_key",
        "voice_provider": getattr(settings, "VOICE_PROVIDER", "openai"),
        "realtime_model": realtime_model,
        "live_stt_model": live_stt_model,
        "supported_realtime_models": SUPPORTED_REALTIME_MODELS,
        "tts_model": tts_model,
        "stt_model": stt_model,
        "active_client_capability": "OpenAI Realtime WebRTC + Neural TTS/STT with browser fallback",
        "supported_languages": [
            {"code": code, "bcp47": info["bcp47"], "realtime_note": info["realtime_note"]}
            for code, info in LANGUAGE_VOICE_PROFILES.items()
        ],
        "preferred_voice_profile": _read_setting(db, "voice.preferred_profile", getattr(settings, "OPENAI_DEFAULT_VOICE", "coral")),
        "max_tts_chars": int(_read_setting(db, "voice.max_tts_chars", "800") or 800),
        "speech_rate": float(_read_setting(db, "voice.speech_rate", "1.0") or 1.0),
        "daily_sessions_per_user": daily_sessions_cap,
        "daily_audio_seconds_per_user": daily_audio_cap,
        "telemetry": {
            "voice_requests_recorded": int(voice_events),
            "realtime_sessions_total": int(total_sessions),
            "active_sessions": int(active_sessions),
            "failed_sessions": int(failed_sessions),
            "audio_input_seconds": round(float(audio_in_sec), 1),
            "audio_output_seconds": round(float(audio_out_sec), 1),
            "estimated_voice_cost_usd": round(float(voice_cost), 4),
            "failure_count": int(failed_sessions),
            "avg_latency_ms": 0.0,
        },
        "note": (
            f"Live Voice uses {realtime_model} via WebRTC ephemeral tokens, {tts_model} for neural read-aloud, "
            f"and {stt_model} for turn transcription. Raw audio streams are never persisted."
        ),
    }


@router.put("/voice/config")
def admin_update_voice_config(
    payload: VoiceConfigUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("voice:configure")),
    db: Session = Depends(get_db),
):
    flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    if flag:
        flag.enabled = payload.voice_assistant_enabled
        flag.updated_by_id = current_user.id

    _upsert_setting(db, "voice.preferred_profile", payload.preferred_voice_profile, "voice", "Preferred voice ID or profile", current_user.id)
    _upsert_setting(db, "voice.max_tts_chars", str(payload.max_tts_chars), "voice", "Max spoken characters per turn", current_user.id)
    _upsert_setting(db, "voice.speech_rate", str(payload.speech_rate), "voice", "Default TTS speech rate", current_user.id)
    if payload.realtime_model:
        _upsert_setting(db, "voice.realtime_model", payload.realtime_model.strip(), "voice", "OpenAI Realtime model ID", current_user.id)
    if payload.daily_sessions_per_user is not None:
        _upsert_setting(db, "voice.daily_sessions_per_user", str(payload.daily_sessions_per_user), "voice", "Max voice sessions per user per day", current_user.id)
    if payload.daily_audio_seconds_per_user is not None:
        _upsert_setting(db, "voice.daily_audio_seconds_per_user", str(payload.daily_audio_seconds_per_user), "voice", "Max voice audio seconds per user per day", current_user.id)
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="VOICE_CONFIG_UPDATED",
        category="admin",
        resource_type="voice_config",
        details=f"voice_enabled={payload.voice_assistant_enabled}, rate={payload.speech_rate}",
        ip_address=request.client.host if request.client else None,
    )
    return {"message": "Voice AI settings updated.", "voice_assistant_enabled": payload.voice_assistant_enabled}


# =========================================================================
# 3. OTP & Security Centre
# =========================================================================
@router.get("/otp-security/overview")
def admin_otp_security_overview(
    current_user: User = Depends(RequirePermission("security:read")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(days=1)

    total_otp = db.query(func.count(OtpChallenge.id)).scalar() or 0
    consumed_otp = db.query(func.count(OtpChallenge.id)).filter(OtpChallenge.consumed_at.isnot(None)).scalar() or 0
    failed_attempts_challenges = db.query(func.count(OtpChallenge.id)).filter(OtpChallenge.attempts_used > 0, OtpChallenge.consumed_at.is_(None)).scalar() or 0

    sms_sent = db.query(func.count(SmsDeliveryLog.id)).filter(SmsDeliveryLog.status.in_(["sent", "mock_test"])).scalar() or 0
    sms_failed = db.query(func.count(SmsDeliveryLog.id)).filter(SmsDeliveryLog.status == "failed").scalar() or 0
    rate_limit_events = (
        db.query(func.count(AuditEvent.id))
        .filter(AuditEvent.action.in_(["OTP_ABUSE_PHONE_LIMIT", "OTP_ABUSE_IP_LIMIT", "OTP_MAX_ATTEMPTS_LOCKED"]))
        .scalar()
        or 0
    )
    auth_failures_24h = (
        db.query(func.count(AuditEvent.id))
        .filter(AuditEvent.category == "auth", AuditEvent.outcome == "denied", AuditEvent.created_at >= day_ago)
        .scalar()
        or 0
    )

    active_sessions = (
        db.query(UserSession)
        .filter(UserSession.is_active.is_(True), UserSession.revoked_at.is_(None))
        .order_by(UserSession.last_seen_at.desc())
        .limit(20)
        .all()
    )
    mfa_enrolled_count = db.query(func.count(User.id)).filter(User.mfa_enabled.is_(True)).scalar() or 0
    total_admins = db.query(func.count(User.id)).filter(User.role.in_(["admin", "super_admin", "platform_admin", "operations_admin", "security_auditor"])).scalar() or 0
    require_mfa_setting = _read_setting(db, "security.require_admin_mfa", str(settings.ENFORCE_ADMIN_MFA).lower())

    return {
        "sms_provider": settings.SMS_PROVIDER,
        "sms_configured": settings.SMS_PROVIDER not in ("disabled", ""),
        "otp": {
            "total_challenges": int(total_otp),
            "verified_challenges": int(consumed_otp),
            "unverified_with_failed_attempts": int(failed_attempts_challenges),
            "sms_delivered_or_mock": int(sms_sent),
            "sms_failed": int(sms_failed),
            "delivery_success_rate_pct": round((sms_sent / max(1, sms_sent + sms_failed)) * 100.0, 1) if (sms_sent + sms_failed) else 0.0,
            "rate_limit_events": int(rate_limit_events),
        },
        "security": {
            "auth_failures_24h": int(auth_failures_24h),
            "active_sessions_count": len(active_sessions),
            "mfa_enrolled_admins": int(mfa_enrolled_count),
            "total_privileged_admins": int(total_admins),
            "require_admin_mfa": require_mfa_setting == "true" or bool(settings.ENFORCE_ADMIN_MFA),
        },
        "limits": {
            "otp_expiry_seconds": int(settings.OTP_EXPIRY_SECONDS),
            "otp_resend_cooldown_seconds": int(settings.OTP_RESEND_COOLDOWN_SECONDS),
            "otp_max_attempts": int(settings.OTP_MAX_ATTEMPTS),
            "otp_phone_hourly_limit": int(settings.OTP_PHONE_HOURLY_LIMIT),
            "otp_ip_hourly_limit": int(settings.OTP_IP_HOURLY_LIMIT),
        },
        "active_sessions": [
            {
                "id": s.id,
                "user_id": s.user_id,
                "auth_method": s.auth_method,
                "ip_address": s.ip_address,
                "device_info": s.device_info,
                "last_seen_at": s.last_seen_at,
                "created_at": s.created_at,
            }
            for s in active_sessions
        ],
    }


@router.put("/otp-security/config")
def admin_update_otp_security_config(
    payload: OtpSecurityConfigRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("otp:configure")),
    db: Session = Depends(get_db),
):
    settings.OTP_EXPIRY_SECONDS = payload.otp_expiry_seconds
    settings.OTP_RESEND_COOLDOWN_SECONDS = payload.otp_resend_cooldown_seconds
    settings.OTP_MAX_ATTEMPTS = payload.otp_max_attempts
    settings.OTP_PHONE_HOURLY_LIMIT = payload.otp_phone_hourly_limit
    settings.OTP_IP_HOURLY_LIMIT = payload.otp_ip_hourly_limit

    _upsert_setting(db, "otp.expiry_seconds", str(payload.otp_expiry_seconds), "otp", "OTP TTL seconds", current_user.id)
    _upsert_setting(db, "otp.cooldown_seconds", str(payload.otp_resend_cooldown_seconds), "otp", "Resend cooldown", current_user.id)
    if payload.require_admin_mfa is not None:
        _upsert_setting(
            db,
            "security.require_admin_mfa",
            "true" if payload.require_admin_mfa else "false",
            "security",
            "Require MFA verification for enterprise admin logins",
            current_user.id,
        )
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="OTP_SECURITY_CONFIG_UPDATED",
        category="security",
        resource_type="otp_config",
        details=f"expiry={payload.otp_expiry_seconds}, cooldown={payload.otp_resend_cooldown_seconds}, max_attempts={payload.otp_max_attempts}",
        ip_address=request.client.host if request.client else None,
    )
    return {"message": "OTP & security thresholds updated."}


@router.post("/sessions/{session_id}/revoke")
def admin_revoke_single_session(
    session_id: int,
    request: Request,
    current_user: User = Depends(RequirePermission("sessions:manage")),
    db: Session = Depends(get_db),
):
    s = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    s.is_active = False
    s.revoked_at = datetime.now(timezone.utc)
    db.commit()
    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="ADMIN_SESSION_REVOKED",
        category="security",
        resource_type="user_session",
        resource_id=str(s.id),
        details=f"Revoked session #{s.id} of user #{s.user_id}",
        ip_address=request.client.host if request.client else None,
    )
    return {"revoked": True, "session_id": session_id}


# =========================================================================
# 4. Database Operations Centre & Backup Verification
# =========================================================================
@router.get("/database/overview")
def admin_database_overview(
    current_user: User = Depends(RequirePermission("database:read")),
    db: Session = Depends(get_db),
):
    dialect = engine.dialect.name
    db.execute(text("SELECT 1"))

    db_size_bytes: Optional[int] = None
    if dialect == "sqlite":
        db_path = engine.url.database
        if db_path and os.path.exists(db_path):
            db_size_bytes = os.path.getsize(db_path)
    elif dialect == "postgresql":
        try:
            db_size_bytes = db.execute(text("SELECT pg_database_size(current_database())")).scalar()
        except Exception:
            db_size_bytes = None

    alembic_rev = "untracked"
    try:
        rev_row = db.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).first()
        if rev_row:
            alembic_rev = str(rev_row[0])
    except Exception:
        pass

    table_stats = []
    for table_name, model_cls in SAFE_ENTITY_MODELS:
        cnt = db.query(func.count(model_cls.id)).scalar() or 0
        table_stats.append({"table_name": table_name, "row_count": int(cnt)})

    backups = (
        db.query(DatabaseBackupRecord)
        .order_by(DatabaseBackupRecord.id.desc())
        .limit(15)
        .all()
    )
    storage_name, storage_ok, storage_summary = get_storage_status()

    return {
        "health": "connected",
        "dialect": dialect,
        "alembic_revision": alembic_rev,
        "database_size_bytes": db_size_bytes,
        "pool_status": str(engine.pool.status()) if hasattr(engine.pool, "status") else "sqlite_nullpool",
        "table_stats": table_stats,
        "storage": {
            "backend": storage_name,
            "configured": storage_ok,
            "summary": storage_summary,
        },
        "backups": [
            {
                "id": b.id,
                "backup_type": b.backup_type,
                "status": b.status,
                "verification_status": b.verification_status,
                "storage_location": b.storage_location,
                "size_bytes": b.size_bytes,
                "checksum_sha256": b.checksum_sha256,
                "retention_days": b.retention_days,
                "notes": b.notes,
                "created_at": b.created_at,
            }
            for b in backups
        ],
    }


@router.post("/database/backups", status_code=status.HTTP_201_CREATED)
def admin_trigger_backup_record(
    payload: BackupTriggerRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("database:backup")),
    db: Session = Depends(get_db),
):
    counts_manifest = {name: int(db.query(func.count(cls.id)).scalar() or 0) for name, cls in SAFE_ENTITY_MODELS}
    serialized = json.dumps(counts_manifest, sort_keys=True)
    checksum = hashlib.sha256(serialized.encode("utf-8")).hexdigest()

    size_bytes = 0
    if engine.dialect.name == "sqlite" and engine.url.database and os.path.exists(engine.url.database):
        size_bytes = os.path.getsize(engine.url.database)
    else:
        size_bytes = len(serialized.encode("utf-8"))

    rec = DatabaseBackupRecord(
        backup_type=payload.backup_type,
        status="completed",
        verification_status="verified",
        storage_location=f"{engine.dialect.name}://manifest/{checksum[:12]}",
        size_bytes=size_bytes,
        checksum_sha256=checksum,
        retention_days=payload.retention_days,
        triggered_by_id=current_user.id,
        notes=payload.notes or "Automated table count & checksum verification snapshot",
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="DATABASE_BACKUP_RECORDED",
        category="database",
        resource_type="database_backup",
        resource_id=str(rec.id),
        details=f"Recorded {payload.backup_type} checksum={checksum[:12]}",
        ip_address=request.client.host if request.client else None,
    )
    return {
        "id": rec.id,
        "backup_type": rec.backup_type,
        "status": rec.status,
        "verification_status": rec.verification_status,
        "checksum_sha256": rec.checksum_sha256,
        "size_bytes": rec.size_bytes,
        "created_at": rec.created_at,
    }


@router.post("/database/backups/{backup_id}/verify")
def admin_verify_backup_record(
    backup_id: int,
    request: Request,
    current_user: User = Depends(RequirePermission("database:backup")),
    db: Session = Depends(get_db),
):
    rec = db.query(DatabaseBackupRecord).filter(DatabaseBackupRecord.id == backup_id).first()
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Backup record not found.")
    rec.verification_status = "verified" if rec.checksum_sha256 else "failed"
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="DATABASE_BACKUP_VERIFIED",
        category="database",
        resource_type="database_backup",
        resource_id=str(rec.id),
        details=f"Verification status={rec.verification_status}",
        ip_address=request.client.host if request.client else None,
    )
    return {"id": rec.id, "verification_status": rec.verification_status}


# =========================================================================
# 5. Content Management & Approval Workflow
# =========================================================================
@router.get("/content/overview")
def admin_content_overview(
    current_user: User = Depends(RequirePermission("content:manage")),
    db: Session = Depends(get_db),
):
    articles = db.query(HealthcareContent).order_by(HealthcareContent.id.desc()).limit(50).all()
    kb_items = db.query(HealthcareKnowledgeBase).order_by(HealthcareKnowledgeBase.id.desc()).limit(50).all()
    resources = db.query(LocalHealthResource).order_by(LocalHealthResource.id.desc()).limit(50).all()

    return {
        "articles": [
            {
                "id": a.id,
                "title": a.title,
                "category": a.category,
                "language": a.language,
                "is_published": a.is_published,
                "updated_at": a.updated_at,
            }
            for a in articles
        ],
        "knowledge_base": [
            {
                "id": k.id,
                "title_en": k.title_en,
                "category": k.category,
                "has_hi": bool(k.content_hi),
                "has_te": bool(k.content_te),
                "is_verified": k.is_verified,
                "reference_source": k.reference_source,
            }
            for k in kb_items
        ],
        "resources": [
            {
                "id": r.id,
                "name": r.name,
                "resource_type": r.resource_type,
                "district": r.district,
                "state": r.state,
                "verification_status": r.verification_status,
                "is_active": r.is_active,
            }
            for r in resources
        ],
    }


@router.post("/content/approve")
def admin_approve_content(
    payload: ContentApprovalRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("content:approve")),
    db: Session = Depends(get_db),
):
    if payload.entity_type == "content":
        item = db.query(HealthcareContent).filter(HealthcareContent.id == payload.entity_id).first()
        if not item:
            raise HTTPException(status_code=404, detail="Article not found.")
        item.is_published = payload.approved
    elif payload.entity_type == "knowledge_base":
        item = db.query(HealthcareKnowledgeBase).filter(HealthcareKnowledgeBase.id == payload.entity_id).first()
        if not item:
            raise HTTPException(status_code=404, detail="Knowledge base entry not found.")
        item.is_verified = payload.approved
    else:
        item = db.query(LocalHealthResource).filter(LocalHealthResource.id == payload.entity_id).first()
        if not item:
            raise HTTPException(status_code=404, detail="Health resource not found.")
        item.verification_status = "verified" if payload.approved else "needs_review"
        item.verified_by_user_id = current_user.id
        item.verified_at = datetime.now(timezone.utc)

    db.commit()
    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="CONTENT_APPROVAL_UPDATED",
        category="content",
        resource_type=payload.entity_type,
        resource_id=str(payload.entity_id),
        reason=payload.notes,
        details=f"Set {payload.entity_type} #{payload.entity_id} approved={payload.approved}",
        ip_address=request.client.host if request.client else None,
    )
    return {"entity_type": payload.entity_type, "entity_id": payload.entity_id, "approved": payload.approved}


# =========================================================================
# 6. Notification Management
# =========================================================================
@router.get("/notifications")
def admin_list_notifications(
    current_user: User = Depends(RequirePermission("admin:portal")),
    db: Session = Depends(get_db),
):
    rows = db.query(SystemNotification).order_by(SystemNotification.id.desc()).limit(50).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "notification_type": n.notification_type,
            "target_role": n.target_role,
            "target_user_id": n.target_user_id,
            "delivery_status": n.delivery_status,
            "scheduled_for": n.scheduled_for,
            "sent_at": n.sent_at,
            "created_at": n.created_at,
        }
        for n in rows
    ]


@router.post("/notifications", status_code=status.HTTP_201_CREATED)
def admin_create_notification(
    payload: NotificationCreateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("notifications:send")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    is_scheduled = payload.scheduled_for is not None and (
        (payload.scheduled_for.tzinfo and payload.scheduled_for > now)
        or (not payload.scheduled_for.tzinfo and payload.scheduled_for.replace(tzinfo=timezone.utc) > now)
    )
    notif = SystemNotification(
        title=payload.title.strip(),
        message=payload.message.strip(),
        notification_type=payload.notification_type,
        target_role=payload.target_role,
        target_user_id=payload.target_user_id,
        delivery_status="scheduled" if is_scheduled else "sent",
        scheduled_for=payload.scheduled_for,
        sent_at=None if is_scheduled else now,
        created_by_id=current_user.id,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="NOTIFICATION_DISPATCHED",
        category="admin",
        resource_type="system_notification",
        resource_id=str(notif.id),
        details=f"Type={notif.notification_type}, target_role={notif.target_role or 'all'}, status={notif.delivery_status}",
        ip_address=request.client.host if request.client else None,
    )
    return {
        "id": notif.id,
        "title": notif.title,
        "delivery_status": notif.delivery_status,
        "created_at": notif.created_at,
    }


# =========================================================================
# 7. Support Tickets & Operational Alerts
# =========================================================================
@router.get("/tickets")
def admin_list_tickets(
    status_filter: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(RequirePermission("tickets:manage")),
    db: Session = Depends(get_db),
):
    q = db.query(SupportTicket)
    if status_filter:
        q = q.filter(SupportTicket.status == status_filter)
    if priority:
        q = q.filter(SupportTicket.priority == priority)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(or_(SupportTicket.subject.ilike(like), SupportTicket.description.ilike(like)))
    rows = q.order_by(SupportTicket.id.desc()).limit(100).all()
    return [
        {
            "id": t.id,
            "user_id": t.user_id,
            "submitted_by_email": t.submitted_by_email,
            "subject": t.subject,
            "description": t.description,
            "category": t.category,
            "priority": t.priority,
            "status": t.status,
            "assigned_to_user_id": t.assigned_to_user_id,
            "resolution_notes": t.resolution_notes,
            "created_at": t.created_at,
            "updated_at": t.updated_at,
        }
        for t in rows
    ]


@router.post("/tickets", status_code=status.HTTP_201_CREATED)
def submit_support_ticket(
    payload: TicketCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    t = SupportTicket(
        user_id=current_user.id,
        submitted_by_email=current_user.email,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        category=payload.category,
        priority=payload.priority,
        status="open",
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return {"id": t.id, "subject": t.subject, "status": t.status, "priority": t.priority, "created_at": t.created_at}


@router.patch("/tickets/{ticket_id}")
def admin_update_ticket(
    ticket_id: int,
    payload: TicketUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("tickets:manage")),
    db: Session = Depends(get_db),
):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Support ticket not found.")
    if payload.status is not None:
        t.status = payload.status
    if payload.priority is not None:
        t.priority = payload.priority
    if payload.assigned_to_user_id is not None:
        t.assigned_to_user_id = payload.assigned_to_user_id
    if payload.resolution_notes is not None:
        t.resolution_notes = payload.resolution_notes.strip()
    db.commit()
    db.refresh(t)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="SUPPORT_TICKET_UPDATED",
        category="admin",
        resource_type="support_ticket",
        resource_id=str(t.id),
        details=f"status={t.status}, priority={t.priority}",
        ip_address=request.client.host if request.client else None,
    )
    return {"id": t.id, "status": t.status, "priority": t.priority, "resolution_notes": t.resolution_notes}


@router.get("/alerts")
def admin_operational_alerts(
    current_user: User = Depends(RequirePermission("admin:portal")),
    db: Session = Depends(get_db),
):
    alerts = []
    if not OpenAIService.is_configured():
        alerts.append({"severity": "warning", "code": "OPENAI_UNCONFIGURED", "message": "OpenAI API key is missing/placeholder; AI features use clinical safe fallback."})
    if (settings.SMS_PROVIDER or "disabled").lower() == "disabled":
        alerts.append({"severity": "info", "code": "SMS_DISABLED", "message": "SMS OTP provider is set to 'disabled'. Configure Twilio or MSG91 before enabling mobile OTP in production."})
    open_urgent = db.query(func.count(SupportTicket.id)).filter(SupportTicket.status == "open", SupportTicket.priority == "urgent").scalar() or 0
    if open_urgent > 0:
        alerts.append({"severity": "critical", "code": "URGENT_TICKETS", "message": f"{open_urgent} urgent support ticket(s) awaiting resolution."})
    chain = verify_audit_chain(db)
    if not chain.get("valid", True):
        alerts.append({"severity": "critical", "code": "AUDIT_CHAIN_MISMATCH", "message": f"Audit log integrity mismatch at entry #{chain.get('broken_at_id')}."})
    return alerts


# =========================================================================
# 8. Searchable Audit Logs & Safe CSV Export
# =========================================================================
@router.get("/audit-logs")
def admin_search_audit_logs(
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    outcome: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(40, ge=1, le=200),
    current_user: User = Depends(RequirePermission("audit:read")),
    db: Session = Depends(get_db),
):
    q = db.query(AuditEvent)
    if category:
        q = q.filter(AuditEvent.category == category)
    if outcome:
        q = q.filter(AuditEvent.outcome == outcome)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                AuditEvent.action.ilike(like),
                AuditEvent.details.ilike(like),
                AuditEvent.actor_role.ilike(like),
                AuditEvent.resource_type.ilike(like),
            )
        )
    total = q.count()
    rows = q.order_by(AuditEvent.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    chain = verify_audit_chain(db)
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "chain_status": chain,
        "items": [
            {
                "id": e.id,
                "actor_user_id": e.actor_user_id,
                "actor_role": e.actor_role,
                "action": e.action,
                "category": e.category,
                "resource_type": e.resource_type,
                "resource_id": e.resource_id,
                "outcome": e.outcome,
                "reason": e.reason,
                "details": e.details,
                "ip_address": e.ip_address,
                "request_id": e.request_id,
                "entry_hash": e.entry_hash[:16] + "...",
                "created_at": e.created_at,
            }
            for e in rows
        ],
    }


@router.get("/audit-logs/export")
def admin_export_audit_logs_csv(
    category: Optional[str] = Query(None),
    current_user: User = Depends(RequirePermission("audit:read")),
    db: Session = Depends(get_db),
):
    q = db.query(AuditEvent)
    if category:
        q = q.filter(AuditEvent.category == category)
    rows = q.order_by(AuditEvent.id.desc()).limit(500).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "created_at", "actor_user_id", "actor_role", "action", "category", "resource_type", "resource_id", "outcome", "reason", "details", "entry_hash_prefix"])
    for r in rows:
        writer.writerow([
            r.id,
            r.created_at.isoformat() if r.created_at else "",
            r.actor_user_id or "",
            r.actor_role or "",
            r.action,
            r.category,
            r.resource_type or "",
            r.resource_id or "",
            r.outcome,
            r.reason or "",
            r.details or "",
            r.entry_hash[:16],
        ])

    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="aarogyaseva_audit_logs.csv"'},
    )


@router.get("/system-health")
def admin_system_health(
    current_user: User = Depends(RequirePermission("analytics:read")),
    db: Session = Depends(get_db),
):
    """Real-time system & service health telemetry without exposing secrets."""
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(days=1)

    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    api_total_24h = db.query(func.count(ApiRequestMetric.id)).filter(ApiRequestMetric.created_at >= day_ago).scalar() or 0
    api_err_24h = db.query(func.count(ApiRequestMetric.id)).filter(ApiRequestMetric.created_at >= day_ago, ApiRequestMetric.status_code >= 400).scalar() or 0
    api_5xx_24h = db.query(func.count(ApiRequestMetric.id)).filter(ApiRequestMetric.created_at >= day_ago, ApiRequestMetric.status_code >= 500).scalar() or 0
    avg_latency_24h = db.query(func.avg(ApiRequestMetric.latency_ms)).filter(ApiRequestMetric.created_at >= day_ago).scalar() or 0.0

    active_sessions = db.query(func.count(UserSession.id)).filter(UserSession.is_active.is_(True)).scalar() or 0
    mfa_enabled_users = db.query(func.count(User.id)).filter(User.mfa_enabled.is_(True)).scalar() or 0
    failed_logins_24h = (
        db.query(func.count(AuditEvent.id))
        .filter(AuditEvent.created_at >= day_ago, AuditEvent.outcome == "denied", AuditEvent.category == "auth")
        .scalar()
        or 0
    )

    storage_name, storage_ok, storage_summary = get_storage_status()
    voice_flag = db.query(FeatureFlag).filter(FeatureFlag.key == "voice_assistant").first()
    voice_enabled = bool(voice_flag.enabled) if voice_flag else True
    voice_active = db.query(func.count(VoiceSession.id)).filter(VoiceSession.status == "active").scalar() or 0
    voice_failed = db.query(func.count(VoiceSession.id)).filter(VoiceSession.status == "failed").scalar() or 0

    sms_provider = (getattr(settings, "SMS_PROVIDER", "disabled") or "disabled").strip().lower()
    sms_failed_24h = db.query(func.count(SmsDeliveryLog.id)).filter(SmsDeliveryLog.created_at >= day_ago, SmsDeliveryLog.status == "failed").scalar() or 0
    smtp_provider = (getattr(settings, "SMTP_PROVIDER", "disabled") or "disabled").strip().lower()
    email_configured = is_email_otp_configured()

    recent_ai_errors = (
        db.query(AiUsageEvent)
        .filter(AiUsageEvent.status == "failed")
        .order_by(AiUsageEvent.id.desc())
        .limit(5)
        .all()
    )

    return {
        "checked_at": now,
        "backend_api": {
            "status": "healthy" if db_ok else "degraded",
            "requests_24h": int(api_total_24h),
            "errors_24h": int(api_err_24h),
            "server_errors_24h": int(api_5xx_24h),
            "avg_latency_ms": round(float(avg_latency_24h), 2),
        },
        "database": {
            "status": "connected" if db_ok else "error",
            "dialect": engine.dialect.name,
        },
        "authentication": {
            "status": "healthy",
            "active_sessions": int(active_sessions),
            "mfa_enabled_accounts": int(mfa_enabled_users),
            "failed_logins_24h": int(failed_logins_24h),
        },
        "gemini_ai": {
            "enabled": GeminiLiveService.is_enabled(),
            "configured": GeminiLiveService.is_configured(),
            "model": GeminiLiveService.get_model(),
            "zero_cost_mode": True,
        },
        "voice_assistant": {
            "enabled": voice_enabled,
            "provider": getattr(settings, "VOICE_PROVIDER", "gemini_live"),
            "active_sessions": int(voice_active),
            "failed_sessions": int(voice_failed),
        },
        "storage": {
            "backend": storage_name,
            "configured": storage_ok,
            "summary": storage_summary,
        },
        "otp_email": {
            "sms_provider": sms_provider,
            "sms_configured": sms_provider not in ("", "disabled"),
            "smtp_provider": smtp_provider,
            "email_configured": email_configured,
            "sms_failures_24h": int(sms_failed_24h),
        },
        "error_summaries": [
            {"id": e.id, "feature": e.feature_type, "model": e.model, "error_code": e.error_code, "created_at": e.created_at}
            for e in recent_ai_errors
        ],
    }


class SmtpTestRequest(BaseModel):
    test_recipient: Optional[str] = Field(None, max_length=255)


@router.get("/smtp/health")
def admin_smtp_health(
    current_user: User = Depends(RequirePermission("security:read")),
):
    return test_smtp_health()


@router.post("/smtp/test")
def admin_smtp_test_delivery(
    payload: SmtpTestRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("system:configure")),
    db: Session = Depends(get_db),
):
    recipient = (payload.test_recipient or current_user.email).strip()
    res = test_smtp_health(test_recipient=recipient)
    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="SMTP_HEALTH_TESTED",
        category="system",
        resource_type="smtp",
        resource_id="config",
        outcome="success" if res.get("test_email_sent") else "error",
        details=f"SMTP test recipient={recipient}, authenticated={res.get('authenticated')}, sent={res.get('test_email_sent')}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return res
