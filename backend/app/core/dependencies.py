from datetime import datetime, timezone
from typing import List, Optional
from fastapi import Depends, HTTPException, status, Query
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.core.security import decode_access_token
from app.models.enterprise import UserSession
from app.models.user import (
    ADMIN_PORTAL_ROLES,
    PROFESSIONAL_ROLES,
    WORKER_ROLES,
    User,
    UserRole,
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def get_current_user(
    header_token: Optional[str] = Depends(oauth2_scheme),
    query_token: Optional[str] = Query(None, alias="token"),
    db: Session = Depends(get_db),
) -> User:
    token = header_token or query_token
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.get("purpose", "access") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Multi-factor verification required before accessing this resource.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject identifier",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account no longer exists",
        )

    account_status = getattr(user, "account_status", "active") or "active"
    if not user.is_active or account_status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended or deactivated. Please contact an administrator.",
        )

    token_tv = payload.get("tv")
    user_tv = getattr(user, "token_version", 1) or 1
    if token_tv is not None and int(token_tv) != int(user_tv):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired after a security update. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    jti = payload.get("jti")
    if jti:
        session_row = db.query(UserSession).filter(UserSession.session_jti == jti).first()
        if session_row:
            if not session_row.is_active or session_row.revoked_at is not None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Session has been signed out or revoked.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            session_row.last_seen_at = datetime.now(timezone.utc)
            db.commit()

    return user


class RoleChecker:
    def __init__(self, allowed_roles: List[str]):
        self.allowed_roles = allowed_roles

    def __call__(self, current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in self.allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Requires one of roles: {', '.join(self.allowed_roles)}",
            )
        return current_user


require_admin = RoleChecker(list(ADMIN_PORTAL_ROLES))
require_worker_or_admin = RoleChecker(list(ADMIN_PORTAL_ROLES | PROFESSIONAL_ROLES | WORKER_ROLES))
require_professional_or_admin = RoleChecker(list(ADMIN_PORTAL_ROLES | PROFESSIONAL_ROLES))
require_patient = RoleChecker([UserRole.PATIENT.value])
require_any_role = RoleChecker(list(ADMIN_PORTAL_ROLES | PROFESSIONAL_ROLES | WORKER_ROLES | {UserRole.PATIENT.value}))

get_current_active_user = get_current_user
get_admin_user = require_admin
