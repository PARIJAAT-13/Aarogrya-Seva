"""
Phase 3 Enterprise Admin Command Centre — Part 1:
- Executive Dashboard Analytics (real DB calculations + time-series buckets)
- Global Cross-Entity Search
- User Lifecycle Management (search, filters, pagination, role changes with anti-escalation, status, sessions)
- Masked Patient Management & Audited Break-Glass Sensitive View
- Healthcare Professional Credential Verification Workflow
"""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rbac import RequirePermission, has_permission, mask_phone_number
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models.activity import ActivityLog
from app.models.admin_ops import AiUsageEvent, ProfessionalVerificationReview, SupportTicket
from app.models.ai_engine import SimplificationHistory, TranslationHistory
from app.models.auth_security import OtpChallenge, SmsDeliveryLog
from app.models.document import MedicalDocument
from app.models.enterprise import ApiRequestMetric, AuditEvent, FeatureFlag, RoleDefinition, UserSession
from app.models.medical_record import MedicalRecord
from app.models.patient_intelligence import (
    HealthJournalEntry,
    PatientAllergyRecord,
    PatientVaccinationRecord,
    PreventiveCareReminder,
    RecordShareAccessLog,
    RecordShareGrant,
    StructuredLabReport,
)
from app.models.milestone3 import (
    AppointmentReminder,
    FamilyMember,
    MedicationReminder,
    MedicationReminderLog,
    SevakMessage,
    WorkerPatientAssignment,
)
from app.models.patient import PatientProfile
from app.models.user import ADMIN_PORTAL_ROLES, User, UserRole
from app.models.worker import HealthcareWorkerProfile
from app.services.audit_service import record_audit_event
from app.services.email_service import send_templated_email
from app.services.openai_service import OpenAIService
from app.services.storage_service import get_storage_status

router = APIRouter(prefix="/admin", tags=["Enterprise Admin Portal"])

ROLE_AUTHORITY_RANK: Dict[str, int] = {
    UserRole.PATIENT.value: 10,
    UserRole.HEALTHCARE_WORKER.value: 20,
    UserRole.CLINIC_STAFF.value: 25,
    UserRole.HEALTHCARE_PROFESSIONAL.value: 30,
    UserRole.CONTENT_MANAGER.value: 40,
    UserRole.USER_SUPPORT_ADMIN.value: 45,
    UserRole.CLINICAL_REVIEWER.value: 50,
    UserRole.SECURITY_AUDITOR.value: 55,
    UserRole.OPERATIONS_ADMIN.value: 60,
    UserRole.PLATFORM_ADMIN.value: 80,
    UserRole.ADMIN.value: 100,
    UserRole.SUPER_ADMIN.value: 100,
}


def _mask_email(email: Optional[str]) -> Optional[str]:
    if not email or "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    prefix = local[:1] if local else "*"
    return f"{prefix}***@{domain}"


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


class UserStatusUpdateRequest(BaseModel):
    account_status: str = Field(..., pattern="^(active|suspended|deactivated)$")
    reason: str = Field(..., min_length=5, max_length=300)


class UserRoleUpdateRequest(BaseModel):
    role: str = Field(..., min_length=3, max_length=60)
    reason: str = Field(..., min_length=5, max_length=300)


class SensitivePatientAccessRequest(BaseModel):
    reason: str = Field(..., min_length=8, max_length=400)
    confirm_password: Optional[str] = None


class ProfessionalReviewRequest(BaseModel):
    decision: str = Field(..., pattern="^(approved|rejected|suspended|pending)$")
    license_checked: bool = False
    notes: str = Field(..., min_length=3, max_length=500)


class AdminStaffCreateRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    role: str = Field(..., min_length=3, max_length=60)
    confirm_password: str = Field(..., min_length=1, max_length=200)
    reason: str = Field(..., min_length=5, max_length=300)


# =========================================================================
# 1. Executive Dashboard & Global Search
# =========================================================================
@router.get("/executive-overview")
def get_executive_overview(
    days: int = Query(30, ge=1, le=365),
    current_user: User = Depends(RequirePermission("analytics:read")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    range_start = now - timedelta(days=days)
    day_ago = now - timedelta(days=1)
    week_ago = now - timedelta(days=7)
    month_ago = now - timedelta(days=30)

    total_users = db.query(func.count(User.id)).scalar() or 0
    active_users = db.query(func.count(User.id)).filter(User.is_active.is_(True), User.account_status == "active").scalar() or 0
    suspended_users = db.query(func.count(User.id)).filter(or_(User.is_active.is_(False), User.account_status != "active")).scalar() or 0
    new_registrations = db.query(func.count(User.id)).filter(User.created_at >= range_start).scalar() or 0

    patient_accounts = db.query(func.count(User.id)).filter(User.role == UserRole.PATIENT.value).scalar() or 0
    professional_accounts = (
        db.query(func.count(User.id))
        .filter(User.role.in_([UserRole.HEALTHCARE_PROFESSIONAL.value, UserRole.CLINICAL_REVIEWER.value]))
        .scalar()
        or 0
    )
    healthcare_workers = db.query(func.count(User.id)).filter(User.role == UserRole.HEALTHCARE_WORKER.value).scalar() or 0
    clinic_staff_count = db.query(func.count(User.id)).filter(User.role == UserRole.CLINIC_STAFF.value).scalar() or 0
    administrators = db.query(func.count(User.id)).filter(User.role.in_(list(ADMIN_PORTAL_ROLES))).scalar() or 0
    pending_verifications = (
        db.query(func.count(HealthcareWorkerProfile.id))
        .outerjoin(
            ProfessionalVerificationReview,
            ProfessionalVerificationReview.worker_profile_id == HealthcareWorkerProfile.id,
        )
        .filter(
            or_(
                ProfessionalVerificationReview.id.is_(None),
                ProfessionalVerificationReview.verification_status == "pending",
            )
        )
        .scalar()
        or 0
    )
    recent_reg_rows = db.query(User).order_by(User.created_at.desc(), User.id.desc()).limit(8).all()
    recent_registrations = [
        {
            "id": u.id,
            "email_masked": _mask_email(u.email),
            "role": u.role,
            "account_status": u.account_status,
            "created_at": u.created_at,
        }
        for u in recent_reg_rows
    ]

    dau = (
        db.query(func.count(func.distinct(UserSession.user_id)))
        .filter(UserSession.last_seen_at >= day_ago)
        .scalar()
        or 0
    )
    wau = (
        db.query(func.count(func.distinct(UserSession.user_id)))
        .filter(UserSession.last_seen_at >= week_ago)
        .scalar()
        or 0
    )
    mau = (
        db.query(func.count(func.distinct(UserSession.user_id)))
        .filter(UserSession.last_seen_at >= month_ago)
        .scalar()
        or 0
    )

    ai_events_q = db.query(AiUsageEvent).filter(AiUsageEvent.created_at >= range_start)
    ai_event_total = ai_events_q.count()
    ai_event_failures = ai_events_q.filter(AiUsageEvent.status == "failed").count()
    ai_tokens_sum = db.query(func.coalesce(func.sum(AiUsageEvent.total_tokens), 0)).filter(AiUsageEvent.created_at >= range_start).scalar() or 0
    ai_cost_sum = db.query(func.coalesce(func.sum(AiUsageEvent.estimated_cost_usd), 0.0)).filter(AiUsageEvent.created_at >= range_start).scalar() or 0.0

    # Historical AI records across translations + simplifications + Sevak replies
    translations_count = db.query(func.count(TranslationHistory.id)).filter(TranslationHistory.created_at >= range_start).scalar() or 0
    simplifications_count = db.query(func.count(SimplificationHistory.id)).filter(SimplificationHistory.created_at >= range_start).scalar() or 0
    sevak_replies_count = (
        db.query(func.count(SevakMessage.id))
        .filter(SevakMessage.sender == "sevak", SevakMessage.created_at >= range_start)
        .scalar()
        or 0
    )
    total_ai_requests = int(max(ai_event_total, translations_count + simplifications_count + sevak_replies_count))

    otp_total = db.query(func.count(OtpChallenge.id)).filter(OtpChallenge.created_at >= range_start).scalar() or 0
    sms_sent = (
        db.query(func.count(SmsDeliveryLog.id))
        .filter(SmsDeliveryLog.created_at >= range_start, SmsDeliveryLog.status.in_(["sent", "mock_test"]))
        .scalar()
        or 0
    )
    sms_failed = (
        db.query(func.count(SmsDeliveryLog.id))
        .filter(SmsDeliveryLog.created_at >= range_start, SmsDeliveryLog.status == "failed")
        .scalar()
        or 0
    )

    docs_total = db.query(func.count(MedicalDocument.id)).filter(MedicalDocument.deleted_at.is_(None)).scalar() or 0
    docs_in_range = (
        db.query(func.count(MedicalDocument.id))
        .filter(MedicalDocument.deleted_at.is_(None), MedicalDocument.created_at >= range_start)
        .scalar()
        or 0
    )
    storage_bytes = (
        db.query(func.coalesce(func.sum(MedicalDocument.file_size), 0))
        .filter(MedicalDocument.deleted_at.is_(None))
        .scalar()
        or 0
    )

    api_total = db.query(func.count(ApiRequestMetric.id)).filter(ApiRequestMetric.created_at >= range_start).scalar() or 0
    api_failed = (
        db.query(func.count(ApiRequestMetric.id))
        .filter(ApiRequestMetric.created_at >= range_start, ApiRequestMetric.status_code >= 400)
        .scalar()
        or 0
    )
    avg_latency = (
        db.query(func.avg(ApiRequestMetric.latency_ms))
        .filter(ApiRequestMetric.created_at >= range_start)
        .scalar()
        or 0.0
    )

    # Real daily time-series trend over up to last 7 days in range
    bucket_days = min(days, 14)
    trend: List[Dict[str, Any]] = []
    metric_rows = (
        db.query(ApiRequestMetric.created_at, ApiRequestMetric.status_code)
        .filter(ApiRequestMetric.created_at >= now - timedelta(days=bucket_days))
        .all()
    )
    reg_rows = db.query(User.created_at).filter(User.created_at >= now - timedelta(days=bucket_days)).all()

    for offset in range(bucket_days - 1, -1, -1):
        d = (now - timedelta(days=offset)).date()
        d_str = d.isoformat()
        day_reqs = sum(1 for ts, _ in metric_rows if _as_utc(ts) and _as_utc(ts).date() == d)
        day_errs = sum(1 for ts, code in metric_rows if _as_utc(ts) and _as_utc(ts).date() == d and code >= 400)
        day_regs = sum(1 for (ts,) in reg_rows if _as_utc(ts) and _as_utc(ts).date() == d)
        trend.append({"date": d_str, "api_requests": day_reqs, "api_errors": day_errs, "registrations": day_regs})

    storage_name, storage_ok, storage_summary = get_storage_status()
    return {
        "range_days": days,
        "users": {
            "total": int(total_users),
            "active": int(active_users),
            "suspended_or_inactive": int(suspended_users),
            "new_registrations": int(new_registrations),
            "patients": int(patient_accounts),
            "professionals": int(professional_accounts),
            "healthcare_workers": int(healthcare_workers),
            "clinic_staff": int(clinic_staff_count),
            "administrators": int(administrators),
            "pending_verifications": int(pending_verifications),
            "dau": int(dau),
            "wau": int(wau),
            "mau": int(mau),
        },
        "recent_registrations": recent_registrations,
        "ai": {
            "total_requests": total_ai_requests,
            "telemetry_recorded_calls": int(ai_event_total),
            "failed_requests": int(ai_event_failures),
            "total_tokens": int(ai_tokens_sum),
            "estimated_cost_usd": round(float(ai_cost_sum), 4),
            "provider": "openai",
            "model": OpenAIService.get_active_model(),
            "configured": OpenAIService.is_configured(),
        },
        "otp": {
            "challenges_issued": int(otp_total),
            "sms_delivered_or_mock": int(sms_sent),
            "sms_failed": int(sms_failed),
        },
        "documents": {
            "total_active": int(docs_total),
            "uploaded_in_range": int(docs_in_range),
            "storage_bytes": int(storage_bytes),
            "storage_backend": storage_name,
            "storage_configured": storage_ok,
            "storage_summary": storage_summary,
        },
        "api": {
            "total_requests": int(api_total),
            "failed_requests": int(api_failed),
            "avg_latency_ms": round(float(avg_latency), 2),
        },
        "health": {
            "database": "connected",
            "backend_service": "healthy",
            "open_tickets": int(db.query(func.count(SupportTicket.id)).filter(SupportTicket.status.in_(["open", "in_progress"])).scalar() or 0),
        },
        "trend": trend,
        "metric_definitions": {
            "dau_wau_mau": "Distinct user_ids with session last_seen_at in last 1d / 7d / 30d.",
            "estimated_cost_usd": "Calculated from recorded OpenAI usage tokens in ai_usage_events ($0.15/1M in, $0.60/1M out).",
        },
    }


@router.get("/global-search")
def admin_global_search(
    q: str = Query(..., min_length=2, max_length=100),
    current_user: User = Depends(RequirePermission("admin:portal")),
    db: Session = Depends(get_db),
):
    term = f"%{q.strip()}%"
    results: Dict[str, List[Dict[str, Any]]] = {"users": [], "patients": [], "tickets": [], "audit_events": []}

    if has_permission(db, current_user, "users:read"):
        u_rows = (
            db.query(User)
            .filter(or_(User.email.ilike(term), User.role.ilike(term)))
            .order_by(User.id.desc())
            .limit(8)
            .all()
        )
        results["users"] = [
            {"id": u.id, "email": u.email, "role": u.role, "account_status": u.account_status}
            for u in u_rows
        ]

    if has_permission(db, current_user, "patients:read_masked"):
        p_rows = (
            db.query(PatientProfile)
            .filter(
                or_(
                    PatientProfile.full_name.ilike(term),
                    PatientProfile.village.ilike(term),
                    PatientProfile.district.ilike(term),
                )
            )
            .order_by(PatientProfile.id.desc())
            .limit(8)
            .all()
        )
        results["patients"] = [
            {
                "id": p.id,
                "full_name": p.full_name,
                "village_district": f"{p.village}, {p.district}",
                "phone_masked": mask_phone_number(p.phone_number),
            }
            for p in p_rows
        ]

    if has_permission(db, current_user, "tickets:manage"):
        t_rows = (
            db.query(SupportTicket)
            .filter(or_(SupportTicket.subject.ilike(term), SupportTicket.category.ilike(term)))
            .order_by(SupportTicket.id.desc())
            .limit(6)
            .all()
        )
        results["tickets"] = [
            {"id": t.id, "subject": t.subject, "status": t.status, "priority": t.priority}
            for t in t_rows
        ]

    if has_permission(db, current_user, "audit:read"):
        a_rows = (
            db.query(AuditEvent)
            .filter(or_(AuditEvent.action.ilike(term), AuditEvent.details.ilike(term)))
            .order_by(AuditEvent.id.desc())
            .limit(6)
            .all()
        )
        results["audit_events"] = [
            {"id": a.id, "action": a.action, "category": a.category, "outcome": a.outcome}
            for a in a_rows
        ]

    return results


# =========================================================================
# 2. Enterprise User Management (Search, Pagination, Role, Status, Sessions)
# =========================================================================
@router.get("/users")
def admin_list_users(
    search: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    account_status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(RequirePermission("users:read")),
    db: Session = Depends(get_db),
):
    q = db.query(User)
    if role:
        q = q.filter(User.role == role)
    if account_status:
        q = q.filter(User.account_status == account_status)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(or_(User.email.ilike(like), User.role.ilike(like)))

    total = q.count()
    users = q.order_by(User.created_at.desc(), User.id.desc()).offset((page - 1) * page_size).limit(page_size).all()

    items = []
    for u in users:
        full_name = None
        location = None
        if u.patient_profile:
            full_name = u.patient_profile.full_name
            location = f"{u.patient_profile.village}, {u.patient_profile.district}"
        elif u.worker_profile:
            full_name = u.worker_profile.full_name
            location = u.worker_profile.healthcare_facility
        elif u.role in ADMIN_PORTAL_ROLES:
            full_name = u.role.replace("_", " ").title()
            location = "AarogyaSeva Governance"

        active_sess_count = (
            db.query(func.count(UserSession.id))
            .filter(UserSession.user_id == u.id, UserSession.is_active.is_(True), UserSession.revoked_at.is_(None))
            .scalar()
            or 0
        )

        items.append(
            {
                "id": u.id,
                "email": u.email,
                "phone_masked": mask_phone_number(u.phone_number),
                "phone_verified": bool(u.phone_verified),
                "mfa_enabled": bool(u.mfa_enabled),
                "role": u.role,
                "is_active": u.is_active,
                "account_status": u.account_status,
                "full_name": full_name,
                "facility_or_village": location,
                "preferred_language": u.preferred_language,
                "active_sessions_count": int(active_sess_count),
                "last_login_at": u.last_login_at,
                "created_at": u.created_at,
            }
        )

    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/users/{user_id}")
def admin_get_user_detail(
    user_id: int,
    current_user: User = Depends(RequirePermission("users:read")),
    db: Session = Depends(get_db),
):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == u.id)
        .order_by(UserSession.created_at.desc())
        .limit(15)
        .all()
    )
    activity = (
        db.query(ActivityLog)
        .filter(ActivityLog.user_id == u.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(20)
        .all()
    )
    full_name = None
    facility_or_village = None
    if u.patient_profile:
        full_name = u.patient_profile.full_name
        facility_or_village = f"{u.patient_profile.village}, {u.patient_profile.district}"
    elif u.worker_profile:
        full_name = u.worker_profile.full_name
        facility_or_village = u.worker_profile.healthcare_facility

    return {
        "id": u.id,
        "email": u.email,
        "full_name": full_name,
        "facility_or_village": facility_or_village,
        "phone_masked": mask_phone_number(u.phone_number),
        "phone_verified": bool(u.phone_verified),
        "mfa_enabled": bool(u.mfa_enabled),
        "role": u.role,
        "is_active": u.is_active,
        "account_status": u.account_status,
        "preferred_language": u.preferred_language,
        "simple_mode": bool(u.simple_mode),
        "last_login_at": u.last_login_at,
        "created_at": u.created_at,
        "sessions": [
            {
                "id": s.id,
                "auth_method": s.auth_method,
                "device_info": s.device_info,
                "ip_address": s.ip_address,
                "is_active": bool(s.is_active and s.revoked_at is None),
                "last_seen_at": s.last_seen_at,
                "created_at": s.created_at,
            }
            for s in sessions
        ],
        "recent_activity": [
            {"id": a.id, "action": a.action, "resource_type": a.resource_type, "details": a.details, "created_at": a.created_at}
            for a in activity
        ],
    }


@router.patch("/users/{user_id}/status")
def admin_update_user_status(
    user_id: int,
    payload: UserStatusUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("users:manage")),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot change your own account status.")
    if target.role in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value) and current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Super Admin may modify Super Admin accounts.")
    if target.role == UserRole.SUPER_ADMIN.value and payload.account_status != "active":
        active_super_count = (
            db.query(func.count(User.id))
            .filter(User.role == UserRole.SUPER_ADMIN.value, User.is_active.is_(True), User.account_status == "active")
            .scalar()
            or 0
        )
        if active_super_count <= 1:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot suspend or deactivate the final active Super Admin account.")

    target.account_status = payload.account_status
    target.is_active = payload.account_status == "active"

    if not target.is_active:
        now = datetime.now(timezone.utc)
        target.token_version = (target.token_version or 1) + 1
        for sess in db.query(UserSession).filter(UserSession.user_id == target.id, UserSession.is_active.is_(True)).all():
            sess.is_active = False
            sess.revoked_at = now
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="USER_STATUS_UPDATED",
        category="admin",
        resource_type="user",
        resource_id=str(target.id),
        reason=payload.reason.strip(),
        details=f"Set user #{target.id} account_status={payload.account_status}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"id": target.id, "is_active": target.is_active, "account_status": target.account_status}


@router.patch("/users/{user_id}/role")
def admin_update_user_role(
    user_id: int,
    payload: UserRoleUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("users:manage")),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot modify your own role or elevate self privilege.")

    new_role = payload.role.strip().lower()
    role_row = db.query(RoleDefinition).filter(RoleDefinition.name == new_role, RoleDefinition.is_active.is_(True)).first()
    if not role_row:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target role does not exist.")

    actor_rank = ROLE_AUTHORITY_RANK.get(current_user.role, 0)
    target_current_rank = ROLE_AUTHORITY_RANK.get(target.role, 0)
    new_rank = ROLE_AUTHORITY_RANK.get(new_role, 0)

    if current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        if target_current_rank >= actor_rank or new_rank >= actor_rank or new_role in ("super_admin", "admin"):
            record_audit_event(
                db,
                actor_user_id=current_user.id,
                actor_role=current_user.role,
                action="PRIVILEGE_ESCALATION_BLOCKED",
                category="rbac",
                resource_type="user",
                resource_id=str(target.id),
                outcome="denied",
                reason=payload.reason.strip(),
                details=f"Blocked attempt by '{current_user.role}' to change user #{target.id} to '{new_role}'",
                ip_address=request.client.host if request.client else None,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Privilege escalation prevented: you cannot assign or modify a role equal to or higher than your own.",
            )

    old_role = target.role
    if old_role == UserRole.SUPER_ADMIN.value and new_role != UserRole.SUPER_ADMIN.value:
        active_super_count = (
            db.query(func.count(User.id))
            .filter(User.role == UserRole.SUPER_ADMIN.value, User.is_active.is_(True), User.account_status == "active")
            .scalar()
            or 0
        )
        if active_super_count <= 1:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot demote the final Super Admin account.")
    target.role = new_role
    target.token_version = (target.token_version or 1) + 1
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="USER_ROLE_CHANGED",
        category="rbac",
        resource_type="user",
        resource_id=str(target.id),
        reason=payload.reason.strip(),
        details=f"Changed user #{target.id} role from '{old_role}' to '{new_role}'",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"id": target.id, "role": target.role}


@router.post("/users/{user_id}/sessions/revoke")
def admin_revoke_user_sessions(
    user_id: int,
    request: Request,
    current_user: User = Depends(RequirePermission("sessions:manage")),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    now = datetime.now(timezone.utc)
    count = 0
    for s in db.query(UserSession).filter(UserSession.user_id == target.id, UserSession.is_active.is_(True)).all():
        s.is_active = False
        s.revoked_at = now
        count += 1
    target.token_version = (target.token_version or 1) + 1
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="ADMIN_REVOKED_USER_SESSIONS",
        category="security",
        resource_type="user",
        resource_id=str(target.id),
        details=f"Revoked {count} active session(s) for user #{target.id}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"user_id": target.id, "revoked_count": count}


@router.delete("/users/{user_id}")
def admin_delete_user(
    user_id: int,
    request: Request,
    reason: str = Query(..., min_length=5, max_length=300),
    current_user: User = Depends(RequirePermission("users:manage")),
    db: Session = Depends(get_db),
):
    if current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin may delete user accounts.",
        )
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot delete your own administrator account.")
    if target.role in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Protected Super Admin accounts cannot be deleted via API.",
        )

    target_role = target.role
    target_masked = _mask_email(target.email)
    db.delete(target)
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="USER_DELETED",
        category="admin",
        resource_type="user",
        resource_id=str(user_id),
        reason=reason.strip(),
        details=f"Deleted user #{user_id} ({target_masked}, role={target_role})",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"deleted": True, "user_id": user_id}


# =========================================================================
# 3. Masked Patient Management & Audited Break-Glass Sensitive View
# =========================================================================
@router.get("/patients")
def admin_list_patients_masked(
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(RequirePermission("patients:read_masked")),
    db: Session = Depends(get_db),
):
    q = db.query(PatientProfile)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                PatientProfile.full_name.ilike(like),
                PatientProfile.village.ilike(like),
                PatientProfile.district.ilike(like),
                PatientProfile.state.ilike(like),
            )
        )
    total = q.count()
    rows = q.order_by(PatientProfile.id.desc()).offset((page - 1) * page_size).limit(page_size).all()

    items = []
    for p in rows:
        user_obj = p.user
        consents_count = (
            db.query(func.count(WorkerPatientAssignment.id))
            .filter(WorkerPatientAssignment.patient_id == p.id, WorkerPatientAssignment.consent_status == "granted", WorkerPatientAssignment.is_active.is_(True))
            .scalar()
            or 0
        )
        family_count = (
            db.query(func.count(FamilyMember.id))
            .filter(FamilyMember.account_user_id == p.user_id, FamilyMember.is_active.is_(True))
            .scalar()
            or 0
        )
        doc_count = (
            db.query(func.count(MedicalDocument.id))
            .filter(MedicalDocument.patient_id == p.id, MedicalDocument.deleted_at.is_(None))
            .scalar()
            or 0
        )
        items.append(
            {
                "id": p.id,
                "user_id": p.user_id,
                "full_name": p.full_name,
                "email_masked": _mask_email(user_obj.email if user_obj else None),
                "phone_masked": mask_phone_number(p.phone_number),
                "account_status": user_obj.account_status if user_obj else "active",
                "village": p.village,
                "district": p.district,
                "state": p.state,
                "preferred_language": p.preferred_language,
                "active_consents_count": int(consents_count),
                "family_members_count": int(family_count),
                "documents_count": int(doc_count),
                "masked": True,
                "created_at": p.created_at,
            }
        )
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/patients/{patient_id}")
def admin_get_patient_masked_overview(
    patient_id: int,
    current_user: User = Depends(RequirePermission("patients:read_masked")),
    db: Session = Depends(get_db),
):
    p = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    consents = (
        db.query(WorkerPatientAssignment)
        .filter(WorkerPatientAssignment.patient_id == p.id, WorkerPatientAssignment.is_active.is_(True))
        .all()
    )
    family_rows = db.query(FamilyMember).filter(FamilyMember.account_user_id == p.user_id, FamilyMember.is_active.is_(True)).all()
    docs = db.query(MedicalDocument).filter(MedicalDocument.patient_id == p.id, MedicalDocument.deleted_at.is_(None)).all()

    return {
        "id": p.id,
        "user_id": p.user_id,
        "full_name": p.full_name,
        "email_masked": _mask_email(p.user.email if p.user else None),
        "phone_masked": mask_phone_number(p.phone_number),
        "gender": p.gender,
        "village": p.village,
        "district": p.district,
        "state": p.state,
        "preferred_language": p.preferred_language,
        "account_status": p.user.account_status if p.user else "active",
        "masked": True,
        "consents": [
            {"worker_user_id": c.worker_user_id, "consent_status": c.consent_status, "granted_at": c.consent_granted_at}
            for c in consents
        ],
        "family_relationships": [
            {"id": f.id, "relationship_type": f.relationship_type, "preferred_language": f.preferred_language, "is_dependent": f.is_dependent}
            for f in family_rows
        ],
        "document_metadata": [
            {"id": d.id, "document_type": d.document_type, "mime_type": d.mime_type, "file_size": d.file_size, "created_at": d.created_at}
            for d in docs
        ],
    }


@router.post("/patients/{patient_id}/sensitive-view")
def admin_break_glass_sensitive_patient_view(
    patient_id: int,
    payload: SensitivePatientAccessRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("patients:read_sensitive")),
    db: Session = Depends(get_db),
):
    if payload.confirm_password is not None and not verify_password(payload.confirm_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Password re-authentication failed.")

    p = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    records = db.query(MedicalRecord).filter(MedicalRecord.patient_id == p.id).order_by(MedicalRecord.created_at.desc()).limit(25).all()
    docs = db.query(MedicalDocument).filter(MedicalDocument.patient_id == p.id, MedicalDocument.deleted_at.is_(None)).order_by(MedicalDocument.created_at.desc()).limit(25).all()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="PATIENT_SENSITIVE_ACCESS",
        category="patient_phi",
        resource_type="patient_profile",
        resource_id=str(p.id),
        reason=payload.reason.strip(),
        details=f"Privileged unmasked view of patient #{p.id}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )

    return {
        "patient": {
            "id": p.id,
            "full_name": p.full_name,
            "email": p.user.email if p.user else None,
            "phone_number": p.phone_number,
            "date_of_birth": p.date_of_birth,
            "gender": p.gender,
            "blood_group": p.blood_group,
            "emergency_contact": p.emergency_contact,
            "address": p.address,
        },
        "medical_records": [
            {"id": r.id, "title": r.title, "record_type": r.record_type, "record_date": r.record_date, "diagnosis": r.diagnosis}
            for r in records
        ],
        "documents": [
            {"id": d.id, "title": d.title, "document_type": d.document_type, "file_size": d.file_size, "created_at": d.created_at}
            for d in docs
        ],
        "audited": True,
    }


# =========================================================================
# 4. Professional Credential Verification Workflow
# =========================================================================
@router.get("/professionals")
def admin_list_professionals(
    status_filter: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(RequirePermission("professionals:verify")),
    db: Session = Depends(get_db),
):
    q = db.query(HealthcareWorkerProfile)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                HealthcareWorkerProfile.full_name.ilike(like),
                HealthcareWorkerProfile.healthcare_facility.ilike(like),
                HealthcareWorkerProfile.designation.ilike(like),
                HealthcareWorkerProfile.license_number.ilike(like),
            )
        )
    profiles = q.order_by(HealthcareWorkerProfile.id.desc()).all()

    results = []
    for wp in profiles:
        u = wp.user
        effective_role = u.role if u else UserRole.HEALTHCARE_WORKER.value
        if role and effective_role != role:
            continue
        latest_review = (
            db.query(ProfessionalVerificationReview)
            .filter(ProfessionalVerificationReview.worker_profile_id == wp.id)
            .order_by(ProfessionalVerificationReview.id.desc())
            .first()
        )
        ver_status = latest_review.verification_status if latest_review else "pending"
        if status_filter and ver_status != status_filter:
            continue

        consented_patients = (
            db.query(func.count(WorkerPatientAssignment.id))
            .filter(WorkerPatientAssignment.worker_user_id == wp.user_id, WorkerPatientAssignment.consent_status == "granted")
            .scalar()
            or 0
        )
        results.append(
            {
                "worker_profile_id": wp.id,
                "user_id": wp.user_id,
                "email": u.email if u else None,
                "role": u.role if u else UserRole.HEALTHCARE_WORKER.value,
                "account_status": u.account_status if u else "active",
                "full_name": wp.full_name,
                "qualification": wp.qualification,
                "healthcare_facility": wp.healthcare_facility,
                "designation": wp.designation,
                "license_number": wp.license_number,
                "verification_status": ver_status,
                "license_checked": bool(latest_review.license_checked) if latest_review else False,
                "last_review_notes": latest_review.notes if latest_review else None,
                "reviewed_at": latest_review.reviewed_at if latest_review else None,
                "consented_patients_count": int(consented_patients),
            }
        )
    return results


@router.post("/professionals/{worker_profile_id}/review")
def admin_review_professional(
    worker_profile_id: int,
    payload: ProfessionalReviewRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("professionals:verify")),
    db: Session = Depends(get_db),
):
    wp = db.query(HealthcareWorkerProfile).filter(HealthcareWorkerProfile.id == worker_profile_id).first()
    if not wp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Healthcare professional profile not found.")

    u = db.query(User).filter(User.id == wp.user_id).first()
    now = datetime.now(timezone.utc)
    review = ProfessionalVerificationReview(
        worker_profile_id=wp.id,
        user_id=wp.user_id,
        reviewer_user_id=current_user.id,
        verification_status=payload.decision,
        license_checked=payload.license_checked,
        notes=payload.notes.strip(),
        reviewed_at=now,
    )
    db.add(review)

    if u:
        if payload.decision == "suspended":
            u.account_status = "suspended"
            u.is_active = False
            u.token_version = (u.token_version or 1) + 1
        elif payload.decision == "approved":
            u.account_status = "active"
            u.is_active = True

    db.commit()
    db.refresh(review)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="PROFESSIONAL_VERIFICATION_REVIEWED",
        category="admin",
        resource_type="healthcare_worker_profile",
        resource_id=str(wp.id),
        reason=payload.notes.strip(),
        details=f"Set verification_status={payload.decision} (license_checked={payload.license_checked})",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )

    if u and payload.decision == "approved" and u.role == UserRole.HEALTHCARE_PROFESSIONAL.value:
        send_templated_email(
            to_email=u.email,
            template_name="doctor_approved",
            context={"full_name": wp.full_name, "facility": wp.healthcare_facility},
            raise_on_disabled=False,
        )

    return {
        "review_id": review.id,
        "worker_profile_id": wp.id,
        "verification_status": review.verification_status,
        "reviewed_at": review.reviewed_at,
    }


class AdminUserCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    phone_number: Optional[str] = Field(None, max_length=20)
    role: str = Field(..., min_length=3, max_length=60)
    clinic_or_organization: Optional[str] = Field(None, max_length=160)
    department_or_designation: Optional[str] = Field(None, max_length=120)
    qualification: Optional[str] = Field(None, max_length=120)
    license_number: Optional[str] = Field(None, max_length=80)
    send_invitation: bool = True
    reason: str = Field(..., min_length=5, max_length=300)


@router.post("/users/create", status_code=status.HTTP_201_CREATED)
def admin_create_user_and_invite(
    payload: AdminUserCreateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("users:manage")),
    db: Session = Depends(get_db),
):
    target_role = payload.role.strip().lower()
    if target_role in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Admin accounts must be provisioned via backend CLI.",
        )

    role_row = db.query(RoleDefinition).filter(RoleDefinition.name == target_role, RoleDefinition.is_active.is_(True)).first()
    if not role_row:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or inactive role selected.")

    actor_rank = ROLE_AUTHORITY_RANK.get(current_user.role, 0)
    target_rank = ROLE_AUTHORITY_RANK.get(target_role, 0)
    if current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        if target_rank >= actor_rank or target_role in ADMIN_PORTAL_ROLES:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Super Admin may create administrative staff or equal/higher roles.",
            )

    clean_email = payload.email.strip().lower()
    if "@" not in clean_email or db.query(User).filter(func.lower(User.email) == clean_email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email is invalid or already registered.")

    # Never email plaintext passwords: assign random unshared secret until user completes invitation setup
    unshared_secret = secrets.token_urlsafe(32)
    new_user = User(
        email=clean_email,
        hashed_password=hash_password(unshared_secret),
        role=target_role,
        is_active=True,
        account_status="active",
        phone_number=payload.phone_number.strip() if payload.phone_number else None,
        preferred_language="English",
    )
    db.add(new_user)
    db.flush()

    if target_role == UserRole.PATIENT.value:
        db.add(
            PatientProfile(
                user_id=new_user.id,
                full_name=payload.full_name.strip(),
                phone_number=(payload.phone_number or "").strip(),
                preferred_language="English",
                village="",
                district="",
                state="",
            )
        )
    elif target_role in (
        UserRole.HEALTHCARE_PROFESSIONAL.value,
        UserRole.CLINIC_STAFF.value,
        UserRole.HEALTHCARE_WORKER.value,
    ):
        db.add(
            HealthcareWorkerProfile(
                user_id=new_user.id,
                full_name=payload.full_name.strip(),
                phone_number=(payload.phone_number or "").strip(),
                qualification=(payload.qualification or "Verified Staff").strip(),
                healthcare_facility=(payload.clinic_or_organization or "AarogyaSeva Clinic").strip(),
                designation=(payload.department_or_designation or target_role.replace("_", " ").title()).strip(),
                license_number=payload.license_number.strip() if payload.license_number else None,
                preferred_language="English",
            )
        )

    db.commit()
    db.refresh(new_user)

    invite_token = create_access_token(
        subject=new_user.id,
        role=new_user.role,
        expires_delta=timedelta(hours=48),
        token_version=new_user.token_version or 1,
        purpose="account_invite",
    )
    frontend_base = getattr(settings, "FRONTEND_BASE_URL", "https://aarogyaseva.pages.dev").rstrip("/")
    setup_url = f"{frontend_base}/accept-invitation?token={invite_token}"

    email_status = "skipped"
    if payload.send_invitation:
        tpl = "clinic_staff_created" if target_role == UserRole.CLINIC_STAFF.value else (
            "admin_invitation" if target_role in ADMIN_PORTAL_ROLES else "account_created"
        )
        email_status = send_templated_email(
            to_email=new_user.email,
            template_name=tpl,
            context={
                "full_name": payload.full_name.strip(),
                "role": target_role,
                "facility": payload.clinic_or_organization or "AarogyaSeva",
                "setup_url": setup_url,
            },
            raise_on_disabled=False,
        )

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="ADMIN_CREATED_USER",
        category="admin",
        resource_type="user",
        resource_id=str(new_user.id),
        reason=payload.reason.strip(),
        details=f"Created user #{new_user.id} role={target_role}, invitation_email={email_status}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )

    return {
        "id": new_user.id,
        "email": new_user.email,
        "role": new_user.role,
        "account_status": new_user.account_status,
        "email_status": email_status,
        "setup_url": setup_url if email_status != "smtp_sent" else None,
    }


@router.get("/patient-intelligence/overview")
def admin_patient_intelligence_aggregates(
    current_user: User = Depends(RequirePermission("analytics:read")),
    db: Session = Depends(get_db),
):
    """Aggregate privacy-preserving metrics for Phase 4 Patient Health Intelligence (zero PHI exposed)."""
    return {
        "health_vault": {
            "active_documents": int(db.query(func.count(MedicalDocument.id)).filter(MedicalDocument.deleted_at.is_(None)).scalar() or 0),
            "storage_bytes": int(db.query(func.coalesce(func.sum(MedicalDocument.file_size), 0)).filter(MedicalDocument.deleted_at.is_(None)).scalar() or 0),
            "allergies_recorded": int(db.query(func.count(PatientAllergyRecord.id)).filter(PatientAllergyRecord.is_active.is_(True)).scalar() or 0),
            "vaccinations_recorded": int(db.query(func.count(PatientVaccinationRecord.id)).scalar() or 0),
            "structured_lab_reports": int(db.query(func.count(StructuredLabReport.id)).scalar() or 0),
        },
        "sharing": {
            "total_grants": int(db.query(func.count(RecordShareGrant.id)).scalar() or 0),
            "active_grants": int(db.query(func.count(RecordShareGrant.id)).filter(RecordShareGrant.revoked_at.is_(None)).scalar() or 0),
            "access_events": int(db.query(func.count(RecordShareAccessLog.id)).scalar() or 0),
        },
        "engagement": {
            "journal_entries": int(db.query(func.count(HealthJournalEntry.id)).filter(HealthJournalEntry.is_deleted.is_(False)).scalar() or 0),
            "preventive_reminders": int(db.query(func.count(PreventiveCareReminder.id)).scalar() or 0),
            "active_medication_reminders": int(db.query(func.count(MedicationReminder.id)).filter(MedicationReminder.is_active.is_(True)).scalar() or 0),
            "medication_dose_logs": int(db.query(func.count(MedicationReminderLog.id)).scalar() or 0),
            "appointments": int(db.query(func.count(AppointmentReminder.id)).scalar() or 0),
        },
        "privacy_notice": "Aggregate counts only; zero individual medical records or diagnoses are returned.",
    }


# =========================================================================
# 5. User Activity & Authentication Monitoring + Administrative Staff
# =========================================================================
@router.get("/user-activity")
def admin_user_activity_monitoring(
    role_group: str = Query("all"),
    status_filter: Optional[str] = Query(None),
    sort: str = Query("recent_login"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(RequirePermission("users:read")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(days=1)

    q = db.query(User)
    if role_group == "patients":
        q = q.filter(User.role == UserRole.PATIENT.value)
    elif role_group == "doctors":
        q = q.filter(User.role == UserRole.HEALTHCARE_PROFESSIONAL.value)
    elif role_group == "asha_workers":
        q = q.filter(User.role == UserRole.HEALTHCARE_WORKER.value)
    elif role_group == "admins":
        q = q.filter(User.role.in_(list(ADMIN_PORTAL_ROLES)))

    if status_filter == "active":
        q = q.filter(User.is_active.is_(True), User.account_status == "active")
    elif status_filter == "inactive":
        q = q.filter(or_(User.is_active.is_(False), User.account_status != "active"))

    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(or_(User.email.ilike(like), User.role.ilike(like)))

    total = q.count()
    if sort == "recent_registered":
        q = q.order_by(User.created_at.desc(), User.id.desc())
    else:
        q = q.order_by(User.last_login_at.desc().nullslast(), User.id.desc())

    users = q.offset((page - 1) * page_size).limit(page_size).all()
    items = []
    for u in users:
        full_name = None
        if u.patient_profile:
            full_name = u.patient_profile.full_name
        elif u.worker_profile:
            full_name = u.worker_profile.full_name
        elif u.role in ADMIN_PORTAL_ROLES:
            full_name = u.role.replace("_", " ").title()

        active_sess = db.query(UserSession).filter(UserSession.user_id == u.id, UserSession.is_active.is_(True)).all()
        latest_seen = max((s.last_seen_at for s in active_sess if s.last_seen_at), default=u.last_login_at)
        recent_auth = (
            db.query(AuditEvent)
            .filter(
                AuditEvent.category == "auth",
                or_(AuditEvent.actor_user_id == u.id, AuditEvent.resource_id == str(u.id)),
            )
            .order_by(AuditEvent.id.desc())
            .limit(3)
            .all()
        )
        items.append({
            "id": u.id,
            "full_name": full_name or u.email,
            "email": u.email,
            "role": u.role,
            "account_status": u.account_status,
            "is_active": u.is_active,
            "mfa_enabled": bool(u.mfa_enabled),
            "created_at": u.created_at,
            "last_login_at": u.last_login_at,
            "last_activity_at": latest_seen,
            "active_sessions_count": len(active_sess),
            "recent_login_events": [
                {
                    "action": ev.action,
                    "outcome": ev.outcome,
                    "ip_address": ev.ip_address,
                    "created_at": ev.created_at,
                }
                for ev in recent_auth
            ],
        })

    recent_auth_events = (
        db.query(AuditEvent)
        .filter(AuditEvent.category == "auth")
        .order_by(AuditEvent.id.desc())
        .limit(25)
        .all()
    )
    failed_24h = (
        db.query(func.count(AuditEvent.id))
        .filter(AuditEvent.category == "auth", AuditEvent.action == "LOGIN_FAILED", AuditEvent.created_at >= day_ago)
        .scalar()
        or 0
    )
    lockouts_24h = (
        db.query(func.count(AuditEvent.id))
        .filter(AuditEvent.category == "auth", AuditEvent.action == "LOGIN_LOCKOUT", AuditEvent.created_at >= day_ago)
        .scalar()
        or 0
    )
    active_sessions_total = db.query(func.count(UserSession.id)).filter(UserSession.is_active.is_(True)).scalar() or 0

    return {
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "summary": {
            "failed_logins_24h": int(failed_24h),
            "lockouts_24h": int(lockouts_24h),
            "active_sessions_total": int(active_sessions_total),
        },
        "items": items,
        "recent_auth_events": [
            {
                "id": ev.id,
                "action": ev.action,
                "actor_user_id": ev.actor_user_id,
                "actor_role": ev.actor_role,
                "outcome": ev.outcome,
                "ip_address": ev.ip_address,
                "details": ev.details,
                "created_at": ev.created_at,
            }
            for ev in recent_auth_events
        ],
    }


@router.get("/staff")
def admin_list_staff(
    current_user: User = Depends(RequirePermission("users:read")),
    db: Session = Depends(get_db),
):
    staff = (
        db.query(User)
        .filter(User.role.in_(list(ADMIN_PORTAL_ROLES)))
        .order_by(User.id.asc())
        .all()
    )
    output = []
    for u in staff:
        active_sessions = (
            db.query(func.count(UserSession.id))
            .filter(UserSession.user_id == u.id, UserSession.is_active.is_(True))
            .scalar()
            or 0
        )
        actions_count = (
            db.query(func.count(AuditEvent.id))
            .filter(AuditEvent.actor_user_id == u.id)
            .scalar()
            or 0
        )
        output.append({
            "id": u.id,
            "email": u.email,
            "role": u.role,
            "account_status": u.account_status,
            "is_active": u.is_active,
            "mfa_enabled": bool(u.mfa_enabled),
            "active_sessions_count": int(active_sessions),
            "audit_actions_count": int(actions_count),
            "last_login_at": u.last_login_at,
            "created_at": u.created_at,
        })
    return output


@router.post("/staff", status_code=status.HTTP_201_CREATED)
def admin_provision_staff(
    payload: AdminStaffCreateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("users:manage")),
    db: Session = Depends(get_db),
):
    if current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin may provision administrative staff accounts.",
        )
    if not verify_password(payload.confirm_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reauthentication failed. Please enter your current password.",
        )

    target_role = payload.role.strip().lower()
    allowed_staff_roles = ADMIN_PORTAL_ROLES - {UserRole.SUPER_ADMIN.value, UserRole.ADMIN.value}
    if target_role not in allowed_staff_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Role must be one of: {', '.join(sorted(allowed_staff_roles))}. Super Admin accounts must be provisioned via backend CLI.",
        )

    clean_email = payload.email.strip().lower()
    if "@" not in clean_email or db.query(User).filter(func.lower(User.email) == clean_email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email is invalid or already registered.")

    temp_password = secrets.token_urlsafe(16)
    staff_user = User(
        email=clean_email,
        hashed_password=hash_password(temp_password),
        role=target_role,
        is_active=True,
        account_status="active",
        preferred_language="English",
    )
    db.add(staff_user)
    db.commit()
    db.refresh(staff_user)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="ADMIN_STAFF_PROVISIONED",
        category="security",
        resource_type="user",
        resource_id=str(staff_user.id),
        reason=payload.reason.strip(),
        details=f"Provisioned administrative staff #{staff_user.id} with role={target_role}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )

    return {
        "id": staff_user.id,
        "email": staff_user.email,
        "role": staff_user.role,
        "temporary_password": temp_password,
        "note": "Share this one-time temporary password securely. User should change it and enroll MFA after login.",
    }
