import hashlib
import json
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.models.activity import ActivityLog
from app.models.enterprise import AuditEvent

GENESIS_HASH = "0" * 64


def _compute_audit_hash(
    prev_hash: str,
    actor_user_id: Optional[int],
    actor_role: Optional[str],
    action: str,
    category: str,
    resource_type: Optional[str],
    resource_id: Optional[str],
    outcome: str,
    reason: Optional[str],
    details: Optional[str],
) -> str:
    payload = json.dumps(
        {
            "prev_hash": prev_hash,
            "actor_user_id": actor_user_id,
            "actor_role": actor_role or "",
            "action": action,
            "category": category,
            "resource_type": resource_type or "",
            "resource_id": str(resource_id) if resource_id is not None else "",
            "outcome": outcome,
            "reason": reason or "",
            "details": details or "",
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def record_audit_event(
    db: Session,
    actor_user_id: Optional[int],
    action: str,
    category: str = "system",
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    outcome: str = "success",
    reason: Optional[str] = None,
    details: Optional[str] = None,
    ip_address: Optional[str] = None,
    actor_role: Optional[str] = None,
    request_id: Optional[str] = None,
) -> Optional[AuditEvent]:
    """Append a tamper-evident hash-chained AuditEvent entry."""
    try:
        latest = db.query(AuditEvent).order_by(AuditEvent.id.desc()).first()
        prev_hash = latest.entry_hash if latest else GENESIS_HASH
        entry_hash = _compute_audit_hash(
            prev_hash=prev_hash,
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action=action,
            category=category,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id is not None else None,
            outcome=outcome,
            reason=reason,
            details=details,
        )
        event = AuditEvent(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action=action,
            category=category,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id is not None else None,
            outcome=outcome,
            reason=reason,
            details=details,
            ip_address=ip_address,
            request_id=request_id,
            prev_hash=prev_hash,
            entry_hash=entry_hash,
        )
        db.add(event)
        db.commit()
        db.refresh(event)
        return event
    except Exception:
        db.rollback()
        return None


def verify_audit_chain(db: Session, limit: int = 1000) -> Dict[str, Any]:
    """Verify hash-chain integrity across sequential AuditEvent records."""
    events = db.query(AuditEvent).order_by(AuditEvent.id.asc()).limit(limit).all()
    expected_prev = GENESIS_HASH
    checked = 0
    for ev in events:
        if ev.prev_hash != expected_prev:
            return {"valid": False, "checked_count": checked, "broken_at_id": ev.id, "reason": "prev_hash mismatch"}
        recomputed = _compute_audit_hash(
            prev_hash=ev.prev_hash,
            actor_user_id=ev.actor_user_id,
            actor_role=ev.actor_role,
            action=ev.action,
            category=ev.category,
            resource_type=ev.resource_type,
            resource_id=ev.resource_id,
            outcome=ev.outcome,
            reason=ev.reason,
            details=ev.details,
        )
        if recomputed != ev.entry_hash:
            return {"valid": False, "checked_count": checked, "broken_at_id": ev.id, "reason": "entry_hash mismatch"}
        expected_prev = ev.entry_hash
        checked += 1
    return {"valid": True, "checked_count": checked, "broken_at_id": None, "reason": None}


def log_activity(
    db: Session,
    user_id: Optional[int],
    action: str,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    details: Optional[str] = None,
    ip_address: Optional[str] = None,
) -> Optional[ActivityLog]:
    """Record legacy ActivityLog entry and mirror it into the tamper-evident AuditEvent chain."""
    activity = None
    try:
        activity = ActivityLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id is not None else None,
            details=details,
            ip_address=ip_address,
        )
        db.add(activity)
        db.commit()
        db.refresh(activity)
    except Exception:
        db.rollback()
        activity = None

    category = resource_type or "system"
    if action.startswith(("LOGIN", "REGISTER", "CHANGE_PASSWORD", "LOGOUT", "OTP", "MFA")):
        category = "auth"
    elif "DENIED" in action:
        category = "rbac"

    record_audit_event(
        db=db,
        actor_user_id=user_id,
        action=action,
        category=category,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        outcome="denied" if "DENIED" in action else "success",
        details=details,
        ip_address=ip_address,
    )
    return activity
