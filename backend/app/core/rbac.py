"""
Enterprise Configurable Role-Based Access Control (RBAC) & Foundation Seeding.
Supports 10 distinct healthcare & administrative roles (plus legacy 'admin' alias)
backed by database tables (`roles`, `permissions`, `role_permissions`) and
idempotent system/feature-flag initialization.
"""

import json
from typing import Dict, List, Optional, Set
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.session import engine, get_db
from app.models.enterprise import (
    FeatureFlag,
    PermissionDefinition,
    RoleDefinition,
    RolePermission,
    SystemSetting,
)
from app.models.milestone3 import WorkerPatientAssignment
from app.models.user import ADMIN_PORTAL_ROLES, User, UserRole
from app.services.audit_service import record_audit_event

ROLE_CATALOG: List[Dict[str, str]] = [
    {"name": "super_admin", "display_name": "Super Admin", "description": "Full platform governance, security, RBAC, and emergency access authority."},
    {"name": "admin", "display_name": "System Administrator", "description": "Legacy administrative role mapped to full platform governance for compatibility."},
    {"name": "platform_admin", "display_name": "Platform Admin", "description": "Platform configuration, feature flags, AI/Voice/OTP controls, and operations."},
    {"name": "operations_admin", "display_name": "Operations Admin", "description": "Service monitoring, facility directories, notifications, and support operations."},
    {"name": "clinical_reviewer", "display_name": "Clinical Reviewer", "description": "Reviews clinical knowledge content, AI safety prompts, and assigned patient reviews."},
    {"name": "healthcare_professional", "display_name": "Healthcare Professional", "description": "Doctors/clinicians managing consented patients, appointments, and consultations."},
    {"name": "clinic_staff", "display_name": "Clinic Staff", "description": "Clinic coordinators and reception/nursing staff assisting authorized clinic workflows."},
    {"name": "healthcare_worker", "display_name": "Healthcare Worker (ASHA)", "description": "Community health workers assisting consented patients, field visits, and offline sync."},
    {"name": "user_support_admin", "display_name": "User Support Admin", "description": "Handles support tickets, masked account troubleshooting, and user notifications."},
    {"name": "content_manager", "display_name": "Content Manager", "description": "Manages healthcare knowledge articles, translations, and local resource verification."},
    {"name": "security_auditor", "display_name": "Security Auditor", "description": "Read-only access to security telemetry, sessions, and tamper-evident audit chains."},
    {"name": "patient", "display_name": "Patient", "description": "Manages personal/family health vault, reports, medications, appointments, and Sevak."},
]

PERMISSION_CATALOG: List[Dict[str, str]] = [
    {"code": "admin:portal", "module": "admin", "description": "Access enterprise admin command portal"},
    {"code": "analytics:read", "module": "analytics", "description": "View executive KPIs and system metrics"},
    {"code": "users:read", "module": "users", "description": "List and inspect user account summaries"},
    {"code": "users:manage", "module": "users", "description": "Activate, suspend, deactivate users and change roles"},
    {"code": "roles:manage", "module": "rbac", "description": "Configure enterprise roles and permissions matrix"},
    {"code": "patients:read_masked", "module": "patients", "description": "View masked patient metadata for operational support"},
    {"code": "patients:read_assigned", "module": "patients", "description": "View full clinical data for explicitly consented patients"},
    {"code": "patients:read_sensitive", "module": "patients", "description": "Audited break-glass emergency patient record access"},
    {"code": "professionals:verify", "module": "professionals", "description": "Verify healthcare professional credentials and approvals"},
    {"code": "clinical:write", "module": "clinical", "description": "Record clinical consultations, notes, and prescriptions"},
    {"code": "documents:read_assigned", "module": "documents", "description": "View/download medical documents for consented patients"},
    {"code": "documents:write", "module": "documents", "description": "Upload medical documents to authorized patient vaults"},
    {"code": "database:read", "module": "database", "description": "Inspect database health, migration status, and retention stats"},
    {"code": "database:backup", "module": "database", "description": "Trigger and verify database backup/recovery workflows"},
    {"code": "ai:configure", "module": "ai", "description": "Configure AI providers, models, token limits, and prompts"},
    {"code": "voice:configure", "module": "voice", "description": "Configure voice TTS/STT providers, voices, and limits"},
    {"code": "otp:configure", "module": "otp", "description": "Monitor OTP delivery stats and configure SMS rate limits"},
    {"code": "content:manage", "module": "content", "description": "Create/edit health articles and verified local resources"},
    {"code": "content:approve", "module": "content", "description": "Approve and publish medical education content"},
    {"code": "notifications:send", "module": "notifications", "description": "Manage announcements and notification templates"},
    {"code": "security:read", "module": "security", "description": "Monitor authentication anomalies, failed logins, and sessions"},
    {"code": "sessions:manage", "module": "security", "description": "Revoke active user sessions"},
    {"code": "audit:read", "module": "audit", "description": "Inspect immutable audit logs and verify hash chain integrity"},
    {"code": "tickets:manage", "module": "support", "description": "Manage user support tickets and bug reports"},
    {"code": "system:configure", "module": "system", "description": "Manage feature flags, maintenance mode, and platform settings"},
    {"code": "patient:self", "module": "patient", "description": "Manage own health vault, family profiles, Sevak, and reminders"},
]

DEFAULT_ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "super_admin": [p["code"] for p in PERMISSION_CATALOG],
    "admin": [p["code"] for p in PERMISSION_CATALOG],
    "platform_admin": [
        "admin:portal", "analytics:read", "users:read", "users:manage",
        "patients:read_masked", "professionals:verify", "database:read",
        "ai:configure", "voice:configure", "otp:configure",
        "content:manage", "content:approve", "notifications:send",
        "security:read", "sessions:manage", "audit:read", "tickets:manage", "system:configure",
    ],
    "operations_admin": [
        "admin:portal", "analytics:read", "users:read", "patients:read_masked",
        "professionals:verify", "database:read", "notifications:send", "tickets:manage",
    ],
    "clinical_reviewer": [
        "admin:portal", "patients:read_assigned", "documents:read_assigned",
        "clinical:write", "content:approve", "ai:configure",
    ],
    "healthcare_professional": [
        "patients:read_assigned", "documents:read_assigned", "documents:write", "clinical:write",
    ],
    "clinic_staff": [
        "patients:read_assigned", "documents:read_assigned", "documents:write",
    ],
    "healthcare_worker": [
        "patients:read_assigned", "documents:read_assigned", "documents:write", "clinical:write",
    ],
    "user_support_admin": [
        "admin:portal", "users:read", "patients:read_masked", "tickets:manage", "notifications:send",
    ],
    "content_manager": [
        "admin:portal", "content:manage", "content:approve", "notifications:send",
    ],
    "security_auditor": [
        "admin:portal", "analytics:read", "users:read", "security:read", "audit:read", "database:read",
    ],
    "patient": [
        "patient:self",
    ],
}

DEFAULT_FEATURE_FLAGS = [
    ("live_ai_sevak", "Live AI Sevak Assistant", "Enables OpenAI-backed Sevak chat responses when configured.", True, "global"),
    ("voice_assistant", "Natural Voice AI Support", "Enables speech-to-text and spoken voice guidance features.", True, "global"),
    ("mobile_otp_auth", "Mobile OTP Authentication", "Enables phone number OTP login and linking workflows.", True, "global"),
    ("object_storage", "Persistent Object Storage", "Routes uploaded medical files to configured S3/R2 object storage.", False, "global"),
    ("maintenance_mode", "Platform Maintenance Mode", "Restricts non-admin traffic during scheduled maintenance.", False, "global"),
]

DEFAULT_SYSTEM_SETTINGS = [
    ("platform.maintenance_mode", "false", "system", "Put non-admin endpoints into read-only maintenance state", True),
    ("storage.default_retention_days", "2555", "storage", "Default clinical document retention policy in days (~7 years)", False),
    ("ai.max_output_tokens", "1000", "ai", "Maximum output tokens per AI response for cost control", False),
    ("security.require_admin_mfa", "false", "security", "Require MFA verification for enterprise admin logins", False),
]


def ensure_foundation_columns(target_engine=None) -> None:
    """Idempotently adds Phase 1 enterprise columns if upgrading an existing DB without wiping data."""
    eng = target_engine or engine
    inspector = inspect(eng)
    tables = set(inspector.get_table_names())
    with eng.begin() as conn:
        if "users" in tables:
            cols = {c["name"] for c in inspector.get_columns("users")}
            if "account_status" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN account_status VARCHAR(30) NOT NULL DEFAULT 'active'"))
            if "phone_number" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone_number VARCHAR(20)"))
            if "phone_verified" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone_verified BOOLEAN NOT NULL DEFAULT FALSE"))
            if "mfa_enabled" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE"))
            if "token_version" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1"))
            if "last_login_at" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN last_login_at TIMESTAMP"))

        if "medical_documents" in tables:
            dcols = {c["name"] for c in inspector.get_columns("medical_documents")}
            if "storage_backend" not in dcols:
                conn.execute(text("ALTER TABLE medical_documents ADD COLUMN storage_backend VARCHAR(30) NOT NULL DEFAULT 'local'"))
            if "storage_key" not in dcols:
                conn.execute(text("ALTER TABLE medical_documents ADD COLUMN storage_key VARCHAR(500)"))
            if "checksum_sha256" not in dcols:
                conn.execute(text("ALTER TABLE medical_documents ADD COLUMN checksum_sha256 VARCHAR(64)"))
            if "retention_until" not in dcols:
                conn.execute(text("ALTER TABLE medical_documents ADD COLUMN retention_until TIMESTAMP"))
            if "deleted_at" not in dcols:
                conn.execute(text("ALTER TABLE medical_documents ADD COLUMN deleted_at TIMESTAMP"))

        if "user_sessions" in tables:
            scols = {c["name"] for c in inspector.get_columns("user_sessions")}
            if "refresh_token_hash" not in scols:
                conn.execute(text("ALTER TABLE user_sessions ADD COLUMN refresh_token_hash VARCHAR(64)"))
            if "refresh_expires_at" not in scols:
                conn.execute(text("ALTER TABLE user_sessions ADD COLUMN refresh_expires_at TIMESTAMP"))

        if "appointment_reminders" in tables:
            acols = {c["name"] for c in inspector.get_columns("appointment_reminders")}
            if "provider_name" not in acols:
                conn.execute(text("ALTER TABLE appointment_reminders ADD COLUMN provider_name VARCHAR(180)"))
            if "request_status" not in acols:
                conn.execute(text("ALTER TABLE appointment_reminders ADD COLUMN request_status VARCHAR(40) NOT NULL DEFAULT 'reminder_only'"))


def seed_rbac_and_foundation(db: Session) -> None:
    """Idempotently seed enterprise roles, permissions, default matrix, flags, and settings."""
    ensure_foundation_columns(db.get_bind())

    role_map: Dict[str, RoleDefinition] = {r.name: r for r in db.query(RoleDefinition).all()}
    for item in ROLE_CATALOG:
        if item["name"] not in role_map:
            role = RoleDefinition(
                name=item["name"],
                display_name=item["display_name"],
                description=item["description"],
                is_system=True,
                is_active=True,
            )
            db.add(role)
            db.flush()
            role_map[item["name"]] = role

    perm_map: Dict[str, PermissionDefinition] = {p.code: p for p in db.query(PermissionDefinition).all()}
    for item in PERMISSION_CATALOG:
        if item["code"] not in perm_map:
            perm = PermissionDefinition(
                code=item["code"],
                module=item["module"],
                description=item["description"],
            )
            db.add(perm)
            db.flush()
            perm_map[item["code"]] = perm

    existing_links = {(rp.role_id, rp.permission_id) for rp in db.query(RolePermission).all()}
    for role_name, codes in DEFAULT_ROLE_PERMISSIONS.items():
        role = role_map.get(role_name)
        if not role:
            continue
        for code in codes:
            perm = perm_map.get(code)
            if perm and (role.id, perm.id) not in existing_links:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))
                existing_links.add((role.id, perm.id))

    existing_flags = {f.key for f in db.query(FeatureFlag).all()}
    for key, name, desc, enabled, scope in DEFAULT_FEATURE_FLAGS:
        if key not in existing_flags:
            db.add(
                FeatureFlag(
                    key=key,
                    name=name,
                    description=desc,
                    enabled=enabled,
                    rollout_scope=scope,
                )
            )

    existing_settings = {s.key for s in db.query(SystemSetting).all()}
    for key, val_json, cat, desc, is_pub in DEFAULT_SYSTEM_SETTINGS:
        if key not in existing_settings:
            db.add(
                SystemSetting(
                    key=key,
                    value_json=val_json,
                    category=cat,
                    description=desc,
                    is_public=is_pub,
                )
            )

    db.commit()


def get_user_permissions(db: Session, user: User) -> Set[str]:
    """Resolve effective permission codes from DB role_permissions, falling back to catalog defaults."""
    role = db.query(RoleDefinition).filter(RoleDefinition.name == user.role, RoleDefinition.is_active.is_(True)).first()
    if role:
        perms = (
            db.query(PermissionDefinition.code)
            .join(RolePermission, RolePermission.permission_id == PermissionDefinition.id)
            .filter(RolePermission.role_id == role.id)
            .all()
        )
        if perms:
            return {p[0] for p in perms}
    return set(DEFAULT_ROLE_PERMISSIONS.get(user.role, []))


def has_permission(db: Session, user: User, permission_code: str) -> bool:
    return permission_code in get_user_permissions(db, user)


class RequirePermission:
    """FastAPI dependency enforcing server-side RBAC permission checks with security audit logging."""

    def __init__(self, permission_code: str):
        self.permission_code = permission_code

    def __call__(
        self,
        request: Request,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> User:
        if not has_permission(db, current_user, self.permission_code):
            record_audit_event(
                db,
                actor_user_id=current_user.id,
                actor_role=current_user.role,
                action="RBAC_PERMISSION_DENIED",
                category="rbac",
                resource_type="endpoint",
                resource_id=request.url.path if request else None,
                outcome="denied",
                details=f"Missing required permission: {self.permission_code}",
                ip_address=request.client.host if request and request.client else None,
                request_id=getattr(request.state, "request_id", None) if request else None,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Missing required permission '{self.permission_code}'.",
            )
        return current_user


def verify_staff_patient_access(
    db: Session,
    current_user: User,
    patient_id: int,
    request: Optional[Request] = None,
) -> None:
    """
    Enforces strict least-privilege patient access across legacy and new endpoints:
    - Admins with governance/clinical review permission or explicit assignment can access.
    - Healthcare Workers / Healthcare Professionals MUST have an active WorkerPatientAssignment
      with consent_status == 'granted'.
    """
    if current_user.role in ADMIN_PORTAL_ROLES:
        return

    assignment = (
        db.query(WorkerPatientAssignment)
        .filter(
            WorkerPatientAssignment.worker_user_id == current_user.id,
            WorkerPatientAssignment.patient_id == patient_id,
            WorkerPatientAssignment.is_active.is_(True),
            WorkerPatientAssignment.consent_status == "granted",
        )
        .first()
    )
    if not assignment:
        record_audit_event(
            db,
            actor_user_id=current_user.id,
            actor_role=current_user.role,
            action="PATIENT_ACCESS_DENIED",
            category="patient_phi",
            resource_type="patient_profile",
            resource_id=str(patient_id),
            outcome="denied",
            details="Staff user attempted patient record access without granted patient consent assignment.",
            ip_address=request.client.host if request and request.client else None,
            request_id=getattr(request.state, "request_id", None) if request else None,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: this patient has not granted active consent assignment to your account.",
        )


def mask_phone_number(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) <= 4:
        return "****"
    return f"******{digits[-4:]}"
