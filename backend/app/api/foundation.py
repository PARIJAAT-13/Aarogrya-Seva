from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rbac import (
    RequirePermission,
    get_user_permissions,
)
from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.document import MedicalDocument
from app.models.enterprise import (
    ApiRequestMetric,
    AuditEvent,
    FeatureFlag,
    PermissionDefinition,
    RoleDefinition,
    RolePermission,
    UserSession,
)
from app.models.patient import PatientProfile
from app.models.user import ADMIN_PORTAL_ROLES, PROFESSIONAL_ROLES, User, UserRole, WORKER_ROLES
from app.services.audit_service import record_audit_event, verify_audit_chain
from app.services.storage_service import get_storage_status

router = APIRouter(prefix="/foundation", tags=["Enterprise Foundation"])


class RolePermissionsUpdateRequest(BaseModel):
    permission_codes: List[str]


class FeatureFlagUpdateRequest(BaseModel):
    enabled: bool


@router.get("/capabilities")
def get_my_capabilities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perms = sorted(get_user_permissions(db, current_user))
    flags = {f.key: f.enabled for f in db.query(FeatureFlag).all()}
    storage_name, storage_ok, _ = get_storage_status()
    persistent_uploads_enabled = not (
        (settings.ENVIRONMENT or "").strip().lower() == "production"
        and storage_name != "s3"
    )
    return {
        "user_id": current_user.id,
        "role": current_user.role,
        "permissions": perms,
        "portals": {
            "patient": True,
            "admin": current_user.role in ADMIN_PORTAL_ROLES or "admin:portal" in perms,
            "professional": current_user.role in (PROFESSIONAL_ROLES | ADMIN_PORTAL_ROLES),
            "worker": current_user.role in (WORKER_ROLES | ADMIN_PORTAL_ROLES),
        },
        "feature_flags": flags,
        "storage_backend": storage_name,
        "storage_configured": storage_ok,
        "persistent_uploads_enabled": persistent_uploads_enabled,
    }


@router.get("/rbac/roles")
def list_rbac_roles(
    current_user: User = Depends(RequirePermission("admin:portal")),
    db: Session = Depends(get_db),
):
    roles = db.query(RoleDefinition).order_by(RoleDefinition.id.asc()).all()
    perm_lookup = {p.id: p.code for p in db.query(PermissionDefinition).all()}
    output = []
    for r in roles:
        codes = sorted(
            perm_lookup[rp.permission_id]
            for rp in r.permissions
            if rp.permission_id in perm_lookup
        )
        output.append(
            {
                "id": r.id,
                "name": r.name,
                "display_name": r.display_name,
                "description": r.description,
                "is_system": r.is_system,
                "is_active": r.is_active,
                "permissions": codes,
            }
        )
    return output


@router.get("/rbac/permissions")
def list_rbac_permissions(
    current_user: User = Depends(RequirePermission("admin:portal")),
    db: Session = Depends(get_db),
):
    perms = db.query(PermissionDefinition).order_by(PermissionDefinition.module.asc(), PermissionDefinition.code.asc()).all()
    return [
        {"id": p.id, "code": p.code, "module": p.module, "description": p.description}
        for p in perms
    ]


@router.put("/rbac/roles/{role_name}/permissions")
def update_role_permissions(
    role_name: str,
    payload: RolePermissionsUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("roles:manage")),
    db: Session = Depends(get_db),
):
    role = db.query(RoleDefinition).filter(RoleDefinition.name == role_name).first()
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found.")

    if role_name in ("super_admin", "admin") and current_user.role not in ("super_admin", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin may modify Super Admin role permissions.",
        )

    if role_name == "super_admin" and "roles:manage" not in payload.permission_codes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="super_admin must retain 'roles:manage' permission.",
        )

    high_privilege_codes = {"roles:manage", "patients:read_sensitive", "database:backup"}
    if current_user.role not in ("super_admin", "admin") and (set(payload.permission_codes) & high_privilege_codes):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin may assign high-governance permissions (roles:manage, patients:read_sensitive, database:backup).",
        )

    all_perms = {p.code: p for p in db.query(PermissionDefinition).all()}
    unknown = [c for c in payload.permission_codes if c not in all_perms]
    if unknown:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown permission codes: {', '.join(unknown)}",
        )

    db.query(RolePermission).filter(RolePermission.role_id == role.id).delete()
    for code in sorted(set(payload.permission_codes)):
        db.add(RolePermission(role_id=role.id, permission_id=all_perms[code].id))
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="RBAC_ROLE_UPDATED",
        category="rbac",
        resource_type="role",
        resource_id=role_name,
        details=f"Updated {len(set(payload.permission_codes))} permissions for role '{role_name}'",
        ip_address=request.client.host if request and request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"role": role_name, "permissions": sorted(set(payload.permission_codes))}


@router.get("/feature-flags")
def list_feature_flags(
    current_user: User = Depends(RequirePermission("admin:portal")),
    db: Session = Depends(get_db),
):
    flags = db.query(FeatureFlag).order_by(FeatureFlag.key.asc()).all()
    user_ids = {f.updated_by_id for f in flags if f.updated_by_id}
    emails = {
        u.id: u.email
        for u in db.query(User.id, User.email).filter(User.id.in_(user_ids)).all()
    } if user_ids else {}
    return [
        {
            "key": f.key,
            "name": f.name,
            "description": f.description,
            "enabled": f.enabled,
            "rollout_scope": f.rollout_scope,
            "updated_by_id": f.updated_by_id,
            "updated_by_email": emails.get(f.updated_by_id) if f.updated_by_id else None,
            "updated_at": f.updated_at,
        }
        for f in flags
    ]


@router.patch("/feature-flags/{flag_key}")
def update_feature_flag(
    flag_key: str,
    payload: FeatureFlagUpdateRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("system:configure")),
    db: Session = Depends(get_db),
):
    flag = db.query(FeatureFlag).filter(FeatureFlag.key == flag_key).first()
    if not flag:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feature flag not found.")

    flag.enabled = payload.enabled
    flag.updated_by_id = current_user.id
    db.commit()
    db.refresh(flag)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="FEATURE_FLAG_UPDATED",
        category="admin",
        resource_type="feature_flag",
        resource_id=flag_key,
        details=f"Set feature flag '{flag_key}' to {payload.enabled}",
        ip_address=request.client.host if request and request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"key": flag.key, "name": flag.name, "enabled": flag.enabled}


@router.get("/audit-events")
def list_audit_events(
    category: Optional[str] = Query(None),
    outcome: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(RequirePermission("audit:read")),
    db: Session = Depends(get_db),
):
    query = db.query(AuditEvent)
    if category:
        query = query.filter(AuditEvent.category == category)
    if outcome:
        query = query.filter(AuditEvent.outcome == outcome)
    rows = query.order_by(AuditEvent.id.desc()).limit(limit).all()
    return [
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
    ]


@router.get("/audit-events/verify")
def verify_audit_log_integrity(
    current_user: User = Depends(RequirePermission("audit:read")),
    db: Session = Depends(get_db),
):
    return verify_audit_chain(db)


@router.get("/metrics/summary")
def get_foundation_metrics_summary(
    current_user: User = Depends(RequirePermission("analytics:read")),
    db: Session = Depends(get_db),
):
    total_requests = db.query(func.count(ApiRequestMetric.id)).scalar() or 0
    failed_requests = (
        db.query(func.count(ApiRequestMetric.id))
        .filter(ApiRequestMetric.status_code >= 400)
        .scalar()
        or 0
    )
    avg_latency = db.query(func.avg(ApiRequestMetric.latency_ms)).scalar() or 0.0
    active_sessions = (
        db.query(func.count(UserSession.id))
        .filter(UserSession.is_active.is_(True), UserSession.revoked_at.is_(None))
        .scalar()
        or 0
    )
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_patients = db.query(func.count(PatientProfile.id)).scalar() or 0
    total_documents = (
        db.query(func.count(MedicalDocument.id))
        .filter(MedicalDocument.deleted_at.is_(None))
        .scalar()
        or 0
    )
    storage_bytes = (
        db.query(func.coalesce(func.sum(MedicalDocument.file_size), 0))
        .filter(MedicalDocument.deleted_at.is_(None))
        .scalar()
        or 0
    )
    storage_name, storage_ok, storage_summary = get_storage_status()
    return {
        "api_requests_total": int(total_requests),
        "api_requests_failed": int(failed_requests),
        "avg_latency_ms": round(float(avg_latency), 2),
        "active_sessions": int(active_sessions),
        "total_users": int(total_users),
        "total_patients": int(total_patients),
        "total_documents": int(total_documents),
        "storage_bytes": int(storage_bytes),
        "storage_backend": storage_name,
        "storage_configured": storage_ok,
        "storage_summary": storage_summary,
    }
