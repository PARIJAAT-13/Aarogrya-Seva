import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.rbac import RequirePermission, mask_phone_number
from app.core.security import (
    create_access_token,
    decode_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.database.session import get_db
from app.models.auth_security import MfaRecoveryCode, UserMfaConfig
from app.models.enterprise import AuditEvent, UserSession
from app.models.medical_record import PatientHistory
from app.models.patient import PatientProfile
from app.models.user import ADMIN_PORTAL_ROLES, User, UserRole
from app.models.worker import HealthcareWorkerProfile
from app.schemas.auth import (
    ChangePasswordRequest,
    ChangePhoneRequest,
    EmailChangeRequest,
    EmailOtpRequest,
    EmailOtpVerifyRequest,
    EmailRecoveryConfirmRequest,
    LinkEmailRequest,
    LoginRequest,
    MfaConfirmRequest,
    MfaEnrollRequest,
    MfaResetRequest,
    MfaVerifyRequest,
    MobileRegisterRequest,
    OtpLoginRequest,
    OtpSendRequest,
    PatientRegisterRequest,
    ProfessionalRegisterRequest,
    RecoveryConfirmRequest,
    RecoveryRequest,
    RefreshTokenRequest,
    RevokeAllSessionsRequest,
    SessionInfoResponse,
    TokenResponse,
    UpdateProfileRequest,
    UserSummary,
    VerifyPhoneRequest,
    WorkerRegisterRequest,
)
from app.services.audit_service import log_activity, record_audit_event
from app.services.mfa_service import (
    PRIVILEGED_MFA_ROLES,
    begin_mfa_enrollment,
    consume_recovery_code,
    decrypt_totp_secret,
    generate_recovery_codes,
    is_admin_mfa_enforced,
    verify_totp_code,
)
from app.services.email_service import is_email_otp_configured
from app.services.otp_service import (
    issue_email_otp_challenge,
    issue_otp_challenge,
    verify_email_otp_challenge,
    verify_otp_challenge,
)
from app.services.phone_service import normalize_e164
from app.services.sms_service import ensure_sms_provider_ready

router = APIRouter(prefix="/auth", tags=["Authentication"])
_bearer_optional = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def get_user_summary(user: User, db: Session) -> UserSummary:
    full_name = None
    facility_or_village = None
    pref_lang = getattr(user, "preferred_language", "English") or "English"
    profile_id = None

    if user.role == UserRole.PATIENT.value and user.patient_profile:
        full_name = user.patient_profile.full_name
        facility_or_village = f"{user.patient_profile.village}, {user.patient_profile.district}"
        pref_lang = user.patient_profile.preferred_language or pref_lang
        profile_id = user.patient_profile.id
    elif user.role in (UserRole.HEALTHCARE_WORKER.value, UserRole.HEALTHCARE_PROFESSIONAL.value) and user.worker_profile:
        full_name = user.worker_profile.full_name
        facility_or_village = user.worker_profile.healthcare_facility
        pref_lang = user.worker_profile.preferred_language or pref_lang
        profile_id = user.worker_profile.id
    elif user.role in ADMIN_PORTAL_ROLES:
        full_name = "Administrator"
        facility_or_village = "Central Health Directorate"

    return UserSummary(
        id=user.id,
        email=user.email,
        role=user.role,
        is_active=user.is_active,
        account_status=getattr(user, "account_status", "active") or "active",
        full_name=full_name,
        phone_number=getattr(user, "phone_number", None),
        phone_verified=bool(getattr(user, "phone_verified", False)),
        mfa_enabled=bool(getattr(user, "mfa_enabled", False)),
        preferred_language=pref_lang,
        simple_mode=bool(getattr(user, "simple_mode", False)),
        facility_or_village=facility_or_village,
        profile_id=profile_id,
    )


def _issue_session_tokens(
    db: Session,
    user: User,
    request: Optional[Request],
    auth_method: str = "password",
) -> Tuple[str, str]:
    now = datetime.now(timezone.utc)
    jti = uuid.uuid4().hex
    raw_refresh = generate_refresh_token()
    expires_at = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    refresh_expires_at = now + timedelta(days=int(getattr(settings, "REFRESH_TOKEN_EXPIRE_DAYS", 14)))
    ua = request.headers.get("User-Agent", "")[:250] if request else None
    ip = request.client.host if request and request.client else None

    db.add(
        UserSession(
            user_id=user.id,
            session_jti=jti,
            auth_method=auth_method,
            device_info=ua,
            ip_address=ip,
            is_active=True,
            expires_at=expires_at,
            refresh_token_hash=hash_refresh_token(raw_refresh),
            refresh_expires_at=refresh_expires_at,
        )
    )
    user.last_login_at = now
    db.commit()

    access_tok = create_access_token(
        subject=user.id,
        role=user.role,
        jti=jti,
        token_version=getattr(user, "token_version", 1) or 1,
        purpose="access",
    )
    return access_tok, raw_refresh


def _complete_login_or_mfa_challenge(
    db: Session,
    user: User,
    request: Optional[Request],
    auth_method: str,
) -> TokenResponse:
    summary = get_user_summary(user, db)
    if is_admin_mfa_enforced(db, user):
        if getattr(user, "mfa_enabled", False):
            challenge_tok = create_access_token(
                subject=user.id,
                role=user.role,
                expires_delta=timedelta(minutes=5),
                token_version=getattr(user, "token_version", 1) or 1,
                purpose="mfa_verify",
            )
            return TokenResponse(
                access_token=None,
                refresh_token=None,
                mfa_required=True,
                mfa_enrollment_required=False,
                mfa_challenge_token=challenge_tok,
                user=summary,
            )
        setup_tok = create_access_token(
            subject=user.id,
            role=user.role,
            expires_delta=timedelta(minutes=10),
            token_version=getattr(user, "token_version", 1) or 1,
            purpose="mfa_setup",
        )
        return TokenResponse(
            access_token=None,
            refresh_token=None,
            mfa_required=True,
            mfa_enrollment_required=True,
            mfa_challenge_token=setup_tok,
            user=summary,
        )

    access_tok, refresh_tok = _issue_session_tokens(db, user, request, auth_method=auth_method)
    return TokenResponse(
        access_token=access_tok,
        refresh_token=refresh_tok,
        token_type="bearer",
        mfa_required=False,
        mfa_enrollment_required=False,
        user=summary,
    )


def _resolve_mfa_actor(
    db: Session,
    bearer_token: Optional[str],
    challenge_token: Optional[str],
    allowed_purposes: Tuple[str, ...],
) -> Tuple[User, str]:
    raw_tok = challenge_token or bearer_token
    if not raw_tok:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication or MFA challenge token required.")

    payload = decode_access_token(raw_tok)
    if not payload or payload.get("purpose", "access") not in allowed_purposes:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired MFA challenge token.")

    user = db.query(User).filter(User.id == int(payload["sub"])).first()
    if not user or not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account unavailable.")

    if int(payload.get("tv", 1)) != int(getattr(user, "token_version", 1) or 1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Challenge token invalidated.")

    return user, payload.get("purpose", "access")


# =========================================================================
# 1. Email/Password Registration & Login (Preserved + Session/MFA Aware)
# =========================================================================
@router.post("/register/patient", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_patient(payload: PatientRegisterRequest, request: Request, db: Session = Depends(get_db)):
    clean_email = payload.email.lower().strip()
    existing = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    normalized_phone = None
    if payload.phone_number:
        try:
            normalized_phone = normalize_e164(payload.phone_number)
        except HTTPException:
            normalized_phone = payload.phone_number.strip()

    user = User(
        email=clean_email,
        hashed_password=hash_password(payload.password),
        role=UserRole.PATIENT.value,
        is_active=True,
        account_status="active",
        phone_number=normalized_phone,
        phone_verified=False,
        preferred_language=payload.preferred_language or "English",
        simple_mode=bool(payload.simple_mode) if payload.simple_mode is not None else False,
    )
    db.add(user)
    db.flush()

    profile = PatientProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        phone_number=normalized_phone or payload.phone_number.strip(),
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        address=payload.address,
        village=payload.village.strip(),
        district=payload.district.strip(),
        state=payload.state.strip(),
        preferred_language=payload.preferred_language or "English",
        emergency_contact=payload.emergency_contact,
        blood_group=payload.blood_group,
    )
    db.add(profile)
    db.flush()

    db.add(
        PatientHistory(
            patient_id=profile.id,
            recorded_by_id=user.id,
            event_type="Registration",
            title="Patient Account Registered",
            description=f"Patient registered in system from village {payload.village}, {payload.district}.",
            event_date=datetime.now().strftime("%Y-%m-%d"),
        )
    )
    db.commit()
    db.refresh(user)

    client_ip = request.client.host if request.client else None
    log_activity(db, user.id, "REGISTER_PATIENT", "user", str(user.id), f"Patient registered: {payload.full_name}", client_ip)
    access_tok, refresh_tok = _issue_session_tokens(db, user, request, auth_method="password")
    return TokenResponse(access_token=access_tok, refresh_token=refresh_tok, user=get_user_summary(user, db))


@router.post("/register/healthcare-worker", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_healthcare_worker(payload: WorkerRegisterRequest, request: Request, db: Session = Depends(get_db)):
    clean_email = payload.email.lower().strip()
    existing = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    user = User(
        email=clean_email,
        hashed_password=hash_password(payload.password),
        role=UserRole.HEALTHCARE_WORKER.value,
        is_active=True,
        account_status="active",
        phone_number=payload.phone_number.strip(),
        phone_verified=False,
        preferred_language=payload.preferred_language or "English",
    )
    db.add(user)
    db.flush()

    db.add(
        HealthcareWorkerProfile(
            user_id=user.id,
            full_name=payload.full_name.strip(),
            phone_number=payload.phone_number.strip(),
            qualification=payload.qualification.strip(),
            healthcare_facility=payload.healthcare_facility.strip(),
            designation=payload.designation.strip(),
            license_number=payload.license_number,
            address=payload.address,
            preferred_language=payload.preferred_language or "English",
        )
    )
    db.commit()
    db.refresh(user)

    client_ip = request.client.host if request.client else None
    log_activity(db, user.id, "REGISTER_WORKER", "user", str(user.id), f"Worker registered: {payload.full_name} ({payload.designation})", client_ip)
    access_tok, refresh_tok = _issue_session_tokens(db, user, request, auth_method="password")
    return TokenResponse(access_token=access_tok, refresh_token=refresh_tok, user=get_user_summary(user, db))


@router.get("/methods")
def get_auth_methods():
    sms_provider = (getattr(settings, "SMS_PROVIDER", "disabled") or "disabled").strip().lower()
    sms_configured = (
        (sms_provider == "twilio" and bool(getattr(settings, "TWILIO_ACCOUNT_SID", "") and getattr(settings, "TWILIO_AUTH_TOKEN", "") and getattr(settings, "TWILIO_FROM_NUMBER", "")))
        or (sms_provider == "msg91" and bool(getattr(settings, "MSG91_AUTH_KEY", "") and getattr(settings, "MSG91_TEMPLATE_ID", "")))
        or (sms_provider == "dev_mock" and (settings.ENVIRONMENT or "").strip().lower() != "production")
    )
    return {
        "email_password": True,
        "email_otp_enabled": is_email_otp_configured(),
        "sms_otp_enabled": sms_configured,
        "sms_provider": sms_provider if sms_configured else "disabled",
        "mfa_supported": True,
        "demo_shortcuts_enabled": bool(getattr(settings, "ENABLE_DEMO_SHORTCUTS", False))
        and (settings.ENVIRONMENT or "").strip().lower() != "production",
    }


@router.post("/register/professional", status_code=status.HTTP_201_CREATED)
def register_professional_pending_approval(
    payload: ProfessionalRegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    clean_email = payload.email.lower().strip()
    if db.query(User).filter(func.lower(User.email) == clean_email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="An account with this email address already exists.")

    assigned_role = (
        UserRole.HEALTHCARE_PROFESSIONAL.value
        if payload.role_type == "doctor"
        else UserRole.HEALTHCARE_WORKER.value
    )
    user = User(
        email=clean_email,
        hashed_password=hash_password(payload.password),
        role=assigned_role,
        is_active=True,
        account_status="pending_approval",
        phone_number=payload.phone_number.strip(),
        phone_verified=False,
        preferred_language=payload.preferred_language or "English",
    )
    db.add(user)
    db.flush()
    db.add(
        HealthcareWorkerProfile(
            user_id=user.id,
            full_name=payload.full_name.strip(),
            phone_number=payload.phone_number.strip(),
            qualification=payload.qualification.strip(),
            healthcare_facility=payload.healthcare_facility.strip(),
            designation=payload.designation.strip(),
            license_number=payload.license_number,
            address=payload.address,
            preferred_language=payload.preferred_language or "English",
        )
    )
    db.commit()
    client_ip = request.client.host if request.client else None
    log_activity(db, user.id, "REGISTER_PROFESSIONAL_PENDING", "user", str(user.id), f"Pending approval: {assigned_role}", client_ip)
    return {
        "message": "Registration submitted. An administrator must review and approve your credentials before you can sign in.",
        "account_status": "pending_approval",
        "role": assigned_role,
    }


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    raw_identifier = (payload.identifier or payload.email or "").strip()
    if not raw_identifier:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials. Please check your email/mobile number and password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    clean_email = raw_identifier.lower()
    user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if not user and "@" not in raw_identifier:
        try:
            phone_e164 = normalize_e164(raw_identifier, "+91")
            user = db.query(User).filter(User.phone_number == phone_e164).first()
        except HTTPException:
            user = None
    client_ip = request.client.host if request.client else None

    if user:
        window_start = datetime.now(timezone.utc) - timedelta(minutes=15)
        last_ok = (
            db.query(AuditEvent)
            .filter(AuditEvent.actor_user_id == user.id, AuditEvent.action == "LOGIN", AuditEvent.created_at >= window_start)
            .order_by(AuditEvent.id.desc())
            .first()
        )
        since_dt = last_ok.created_at if last_ok else window_start
        failed_recent = (
            db.query(func.count(AuditEvent.id))
            .filter(
                AuditEvent.action == "LOGIN_FAILED",
                AuditEvent.resource_id == str(user.id),
                AuditEvent.created_at >= since_dt,
            )
            .scalar()
            or 0
        )
        if failed_recent >= 5:
            record_audit_event(
                db,
                actor_user_id=user.id,
                action="LOGIN_LOCKOUT",
                category="auth",
                resource_type="user",
                resource_id=str(user.id),
                outcome="denied",
                details="Account temporarily locked after 5 failed password attempts in 15 minutes",
                ip_address=client_ip,
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Please wait 15 minutes or recover your account.",
            )

    if not user or not verify_password(payload.password, user.hashed_password):
        record_audit_event(
            db,
            actor_user_id=user.id if user else None,
            action="LOGIN_FAILED",
            category="auth",
            resource_type="user",
            resource_id=str(user.id) if user else None,
            outcome="denied",
            details="Invalid email or password attempt",
            ip_address=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended or deactivated. Please contact an administrator.",
        )

    log_activity(db, user.id, "LOGIN", "auth", str(user.id), f"Password verified for {user.role}", client_ip)
    record_audit_event(
        db,
        actor_user_id=user.id,
        actor_role=user.role,
        action="LOGIN",
        category="auth",
        resource_type="user",
        resource_id=str(user.id),
        details=f"Authenticated via password (remember_me={bool(payload.remember_me)})",
        ip_address=client_ip,
    )
    return _complete_login_or_mfa_challenge(db, user, request, auth_method="password")


# =========================================================================
# 2. Mobile Number & OTP Authentication
# =========================================================================
@router.post("/otp/request")
def request_otp(
    payload: OtpSendRequest,
    request: Request,
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    phone_e164 = normalize_e164(payload.phone_number, payload.country_code)
    purpose = (payload.purpose or "login").strip().lower()
    client_ip = request.client.host if request.client else None

    # Validate SMS provider readiness upfront so production never pretends an OTP was sent
    ensure_sms_provider_ready()

    target_user_id: Optional[int] = None
    if bearer_token:
        decoded = decode_access_token(bearer_token)
        if decoded and decoded.get("purpose", "access") == "access" and decoded.get("sub"):
            target_user_id = int(decoded["sub"])

    if purpose in ("login", "recover"):
        # Only verified accounts can log in or recover via OTP; generic response protects enumeration
        matched_user = (
            db.query(User)
            .filter(User.phone_number == phone_e164, User.phone_verified.is_(True), User.is_active.is_(True))
            .first()
        )
        if matched_user:
            issue_otp_challenge(
                db=db,
                phone_e164=phone_e164,
                purpose=purpose,
                requester_ip=client_ip,
                user_id=matched_user.id,
            )
        return {
            "message": "If an account is eligible for this mobile number, a 6-digit verification code has been dispatched.",
            "phone_masked": mask_phone_number(phone_e164),
            "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
            "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
        }

    issue_otp_challenge(
        db=db,
        phone_e164=phone_e164,
        purpose=purpose,
        requester_ip=client_ip,
        user_id=target_user_id,
    )
    return {
        "message": "Verification code dispatched to your mobile number.",
        "phone_masked": mask_phone_number(phone_e164),
        "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
        "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
    }


@router.post("/otp/resend")
def resend_otp(
    payload: OtpSendRequest,
    request: Request,
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    phone_e164 = normalize_e164(payload.phone_number, payload.country_code)
    purpose = (payload.purpose or "login").strip().lower()
    client_ip = request.client.host if request.client else None
    ensure_sms_provider_ready()

    target_user_id: Optional[int] = None
    if bearer_token:
        decoded = decode_access_token(bearer_token)
        if decoded and decoded.get("purpose", "access") == "access" and decoded.get("sub"):
            target_user_id = int(decoded["sub"])

    if purpose in ("login", "recover"):
        matched_user = (
            db.query(User)
            .filter(User.phone_number == phone_e164, User.phone_verified.is_(True), User.is_active.is_(True))
            .first()
        )
        if matched_user:
            issue_otp_challenge(
                db=db,
                phone_e164=phone_e164,
                purpose=purpose,
                requester_ip=client_ip,
                user_id=matched_user.id,
                is_resend=True,
            )
        return {
            "message": "If an account is eligible for this mobile number, a new verification code has been dispatched.",
            "phone_masked": mask_phone_number(phone_e164),
            "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
            "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
        }

    issue_otp_challenge(
        db=db,
        phone_e164=phone_e164,
        purpose=purpose,
        requester_ip=client_ip,
        user_id=target_user_id,
        is_resend=True,
    )
    return {
        "message": "A new verification code has been dispatched.",
        "phone_masked": mask_phone_number(phone_e164),
        "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
        "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
    }


@router.post("/otp/login", response_model=TokenResponse)
def login_with_otp(payload: OtpLoginRequest, request: Request, db: Session = Depends(get_db)):
    phone_e164 = normalize_e164(payload.phone_number, payload.country_code)
    client_ip = request.client.host if request.client else None

    verify_otp_challenge(db, phone_e164, "login", payload.otp_code, requester_ip=client_ip)

    user = (
        db.query(User)
        .filter(User.phone_number == phone_e164, User.phone_verified.is_(True))
        .first()
    )
    if not user or not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No active verified account is linked to this mobile number.",
        )

    log_activity(db, user.id, "LOGIN_OTP", "auth", str(user.id), f"Verified OTP login ({mask_phone_number(phone_e164)})", client_ip)
    return _complete_login_or_mfa_challenge(db, user, request, auth_method="otp")


@router.post("/register/mobile", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_with_mobile(payload: MobileRegisterRequest, request: Request, db: Session = Depends(get_db)):
    phone_e164 = normalize_e164(payload.phone_number, payload.country_code)
    client_ip = request.client.host if request.client else None

    existing_verified = (
        db.query(User)
        .filter(User.phone_number == phone_e164, User.phone_verified.is_(True))
        .first()
    )
    if existing_verified:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this verified mobile number already exists. Please sign in with OTP.",
        )

    verify_otp_challenge(db, phone_e164, "register", payload.otp_code, requester_ip=client_ip)

    if payload.email:
        clean_email = payload.email.lower().strip()
        if db.query(User).filter(func.lower(User.email) == clean_email).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
    else:
        digits_only = phone_e164.lstrip("+")
        clean_email = f"mobile_{digits_only}@aarogyaseva.local"
        if db.query(User).filter(func.lower(User.email) == clean_email).first():
            clean_email = f"mobile_{digits_only}_{uuid.uuid4().hex[:6]}@aarogyaseva.local"

    raw_pwd = payload.password or hash_password(uuid.uuid4().hex)[:24]
    user = User(
        email=clean_email,
        hashed_password=hash_password(raw_pwd),
        role=UserRole.PATIENT.value,
        is_active=True,
        account_status="active",
        phone_number=phone_e164,
        phone_verified=True,
        preferred_language=payload.preferred_language or "English",
    )
    db.add(user)
    db.flush()

    profile = PatientProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        phone_number=phone_e164,
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        village=payload.village.strip(),
        district=payload.district.strip(),
        state=payload.state.strip(),
        preferred_language=payload.preferred_language or "English",
    )
    db.add(profile)
    db.flush()

    db.add(
        PatientHistory(
            patient_id=profile.id,
            recorded_by_id=user.id,
            event_type="Registration",
            title="Patient Registered via Mobile OTP",
            description=f"Verified mobile registration from {payload.village}, {payload.district}.",
            event_date=datetime.now().strftime("%Y-%m-%d"),
        )
    )
    db.commit()
    db.refresh(user)

    log_activity(db, user.id, "REGISTER_MOBILE_OTP", "auth", str(user.id), f"Mobile patient registered ({mask_phone_number(phone_e164)})", client_ip)
    access_tok, refresh_tok = _issue_session_tokens(db, user, request, auth_method="otp")
    return TokenResponse(access_token=access_tok, refresh_token=refresh_tok, user=get_user_summary(user, db))


# =========================================================================
# 3. Identity Verification, Phone Change, Linking & Recovery
# =========================================================================
@router.post("/phone/verify", response_model=UserSummary)
def verify_and_link_phone(
    payload: VerifyPhoneRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    phone_e164 = normalize_e164(payload.phone_number, payload.country_code)
    client_ip = request.client.host if request.client else None

    other = (
        db.query(User)
        .filter(User.phone_number == phone_e164, User.phone_verified.is_(True), User.id != current_user.id)
        .first()
    )
    if other:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This mobile number is already verified on another account.",
        )

    purpose = "verify_phone" if current_user.phone_number == phone_e164 else "link_phone"
    verify_otp_challenge(db, phone_e164, purpose, payload.otp_code, requester_ip=client_ip)

    current_user.phone_number = phone_e164
    current_user.phone_verified = True
    if current_user.patient_profile:
        current_user.patient_profile.phone_number = phone_e164
    if current_user.worker_profile:
        current_user.worker_profile.phone_number = phone_e164
    db.commit()
    db.refresh(current_user)

    log_activity(db, current_user.id, "PHONE_VERIFIED_LINKED", "auth", str(current_user.id), f"Verified phone {mask_phone_number(phone_e164)}", client_ip)
    return get_user_summary(current_user, db)


@router.post("/phone/change", response_model=UserSummary)
def change_verified_phone(
    payload: ChangePhoneRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    new_e164 = normalize_e164(payload.new_phone_number, payload.country_code)
    client_ip = request.client.host if request.client else None

    if payload.current_password and not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")

    conflict = (
        db.query(User)
        .filter(User.phone_number == new_e164, User.phone_verified.is_(True), User.id != current_user.id)
        .first()
    )
    if conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This mobile number is already linked to another account.")

    verify_otp_challenge(db, new_e164, "change_phone", payload.otp_code, requester_ip=client_ip)

    current_user.phone_number = new_e164
    current_user.phone_verified = True
    if current_user.patient_profile:
        current_user.patient_profile.phone_number = new_e164
    if current_user.worker_profile:
        current_user.worker_profile.phone_number = new_e164
    db.commit()
    db.refresh(current_user)

    log_activity(db, current_user.id, "PHONE_CHANGED", "auth", str(current_user.id), f"Changed verified phone to {mask_phone_number(new_e164)}", client_ip)
    return get_user_summary(current_user, db)


@router.post("/link-identity/email", response_model=UserSummary)
def link_email_identity(
    payload: LinkEmailRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.phone_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verify your mobile number before linking or changing your email identity.",
        )
    clean_email = payload.email.lower().strip()
    existing = db.query(User).filter(func.lower(User.email) == clean_email, User.id != current_user.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is already registered to another account. Accounts cannot be merged automatically.",
        )

    current_user.email = clean_email
    current_user.hashed_password = hash_password(payload.password)
    db.commit()
    db.refresh(current_user)
    log_activity(db, current_user.id, "LINK_EMAIL_IDENTITY", "auth", str(current_user.id), "Linked email & password credentials", request.client.host if request.client else None)
    return get_user_summary(current_user, db)


@router.post("/recover/request")
def request_account_recovery(payload: RecoveryRequest, request: Request, db: Session = Depends(get_db)):
    ensure_sms_provider_ready()
    client_ip = request.client.host if request.client else None
    ident = payload.identifier.strip()
    user: Optional[User] = None
    target_phone: Optional[str] = None

    if "@" in ident:
        user = db.query(User).filter(func.lower(User.email) == ident.lower(), User.is_active.is_(True)).first()
        if user and user.phone_verified and user.phone_number:
            target_phone = user.phone_number
    else:
        target_phone = normalize_e164(ident, payload.country_code)
        user = db.query(User).filter(User.phone_number == target_phone, User.phone_verified.is_(True), User.is_active.is_(True)).first()

    if user and target_phone:
        issue_otp_challenge(
            db=db,
            phone_e164=target_phone,
            purpose="recover",
            requester_ip=client_ip,
            user_id=user.id,
        )

    return {
        "message": "If an account with a verified recovery mobile number exists, a recovery verification code has been dispatched.",
        "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
    }


@router.post("/recover/confirm", response_model=TokenResponse)
def confirm_account_recovery(payload: RecoveryConfirmRequest, request: Request, db: Session = Depends(get_db)):
    phone_e164 = normalize_e164(payload.phone_number, payload.country_code)
    client_ip = request.client.host if request.client else None

    verify_otp_challenge(db, phone_e164, "recover", payload.otp_code, requester_ip=client_ip)

    user = db.query(User).filter(User.phone_number == phone_e164, User.phone_verified.is_(True)).first()
    if not user or not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account recovery unavailable for this number.")

    user.hashed_password = hash_password(payload.new_password)
    user.token_version = (getattr(user, "token_version", 1) or 1) + 1
    now = datetime.now(timezone.utc)
    for sess in db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.is_active.is_(True)).all():
        sess.is_active = False
        sess.revoked_at = now
    db.commit()

    log_activity(db, user.id, "ACCOUNT_RECOVERED", "auth", str(user.id), "Recovered account password via verified OTP and revoked prior sessions", client_ip)
    return _complete_login_or_mfa_challenge(db, user, request, auth_method="otp_recovery")


# =========================================================================
# 4. Administrator TOTP MFA (Enroll, Confirm, Verify, Recovery Codes, Reset)
# =========================================================================
@router.get("/mfa/status")
def get_mfa_status(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    remaining_codes = (
        db.query(func.count(MfaRecoveryCode.id))
        .filter(MfaRecoveryCode.user_id == current_user.id, MfaRecoveryCode.used_at.is_(None))
        .scalar()
        or 0
    )
    return {
        "mfa_enabled": bool(getattr(current_user, "mfa_enabled", False)),
        "mfa_required_for_role": is_admin_mfa_enforced(db, current_user) or (current_user.role in PRIVILEGED_MFA_ROLES),
        "remaining_recovery_codes": int(remaining_codes),
    }


@router.post("/mfa/enroll")
def enroll_mfa(
    payload: Optional[MfaEnrollRequest] = None,
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    challenge_tok = payload.mfa_challenge_token if payload else None
    user, _ = _resolve_mfa_actor(db, bearer_token, challenge_tok, allowed_purposes=("access", "mfa_setup"))

    if user.role not in ADMIN_PORTAL_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="TOTP MFA enrollment is enabled for administrative roles.",
        )

    secret_b32, otpauth_uri, qr_data_url = begin_mfa_enrollment(db, user)
    record_audit_event(
        db,
        actor_user_id=user.id,
        actor_role=user.role,
        action="MFA_ENROLL_STARTED",
        category="auth",
        resource_type="user_mfa",
        resource_id=str(user.id),
        details="Generated encrypted TOTP enrollment secret",
    )
    return {
        "manual_entry_key": secret_b32,
        "otpauth_uri": otpauth_uri,
        "qr_code_data_url": qr_data_url,
    }


@router.post("/mfa/confirm")
def confirm_mfa_enrollment(
    payload: MfaConfirmRequest,
    request: Request,
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    user, purpose = _resolve_mfa_actor(db, bearer_token, payload.mfa_challenge_token, allowed_purposes=("access", "mfa_setup"))
    cfg = db.query(UserMfaConfig).filter(UserMfaConfig.user_id == user.id).first()
    if not cfg:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Start MFA enrollment before confirming.")

    secret_b32 = decrypt_totp_secret(cfg.secret_encrypted)
    matched_step = verify_totp_code(secret_b32, payload.code, last_used_timestep=cfg.last_totp_timestep)
    if matched_step is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid authenticator verification code.")

    now = datetime.now(timezone.utc)
    cfg.is_verified = True
    cfg.enrolled_at = now
    cfg.last_verified_at = now
    cfg.last_totp_timestep = matched_step
    user.mfa_enabled = True
    db.commit()

    recovery_codes = generate_recovery_codes(db, user.id, count=8)
    record_audit_event(
        db,
        actor_user_id=user.id,
        actor_role=user.role,
        action="MFA_ENROLLED",
        category="auth",
        resource_type="user_mfa",
        resource_id=str(user.id),
        details="Completed TOTP MFA enrollment and issued hashed recovery codes",
        ip_address=request.client.host if request.client else None,
    )

    response = {
        "mfa_enabled": True,
        "recovery_codes": recovery_codes,
        "message": "Save these recovery codes in a secure place. They will not be shown again.",
    }
    if purpose == "mfa_setup":
        access_tok, refresh_tok = _issue_session_tokens(db, user, request, auth_method="mfa")
        response["access_token"] = access_tok
        response["refresh_token"] = refresh_tok
        response["token_type"] = "bearer"
        response["user"] = get_user_summary(user, db).model_dump()
    return response


@router.post("/mfa/verify", response_model=TokenResponse)
def verify_mfa_challenge(
    payload: MfaVerifyRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    user, _ = _resolve_mfa_actor(db, None, payload.mfa_challenge_token, allowed_purposes=("mfa_verify",))
    cfg = db.query(UserMfaConfig).filter(UserMfaConfig.user_id == user.id, UserMfaConfig.is_verified.is_(True)).first()
    if not cfg:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="MFA is not configured on this account.")

    secret_b32 = decrypt_totp_secret(cfg.secret_encrypted)
    matched_step = verify_totp_code(secret_b32, payload.code, last_used_timestep=cfg.last_totp_timestep)
    used_recovery = False
    if matched_step is None:
        used_recovery = consume_recovery_code(db, user.id, payload.code)

    client_ip = request.client.host if request.client else None
    if matched_step is None and not used_recovery:
        record_audit_event(
            db,
            actor_user_id=user.id,
            actor_role=user.role,
            action="MFA_VERIFY_FAILED",
            category="auth",
            resource_type="user_mfa",
            resource_id=str(user.id),
            outcome="denied",
            details="Invalid TOTP or recovery code",
            ip_address=client_ip,
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authenticator or recovery code.")

    now = datetime.now(timezone.utc)
    cfg.last_verified_at = now
    if matched_step is not None:
        cfg.last_totp_timestep = matched_step
    db.commit()

    record_audit_event(
        db,
        actor_user_id=user.id,
        actor_role=user.role,
        action="MFA_VERIFIED",
        category="auth",
        resource_type="user_mfa",
        resource_id=str(user.id),
        details="MFA verified via recovery code" if used_recovery else "MFA verified via TOTP",
        ip_address=client_ip,
    )
    access_tok, refresh_tok = _issue_session_tokens(db, user, request, auth_method="mfa")
    return TokenResponse(
        access_token=access_tok,
        refresh_token=refresh_tok,
        token_type="bearer",
        user=get_user_summary(user, db),
    )


@router.post("/mfa/reset")
def reset_admin_mfa(
    payload: MfaResetRequest,
    request: Request,
    current_user: User = Depends(RequirePermission("users:manage")),
    db: Session = Depends(get_db),
):
    if current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.PLATFORM_ADMIN.value, UserRole.ADMIN.value):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Super/Platform Admins can reset MFA.")
    target = db.query(User).filter(User.id == payload.user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found.")

    db.query(MfaRecoveryCode).filter(MfaRecoveryCode.user_id == target.id).delete()
    cfg = db.query(UserMfaConfig).filter(UserMfaConfig.user_id == target.id).first()
    if cfg:
        db.delete(cfg)

    target.mfa_enabled = False
    target.token_version = (getattr(target, "token_version", 1) or 1) + 1
    now = datetime.now(timezone.utc)
    for sess in db.query(UserSession).filter(UserSession.user_id == target.id, UserSession.is_active.is_(True)).all():
        sess.is_active = False
        sess.revoked_at = now
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="ADMIN_MFA_RESET",
        category="admin",
        resource_type="user_mfa",
        resource_id=str(target.id),
        reason=payload.reason.strip(),
        details=f"Reset MFA and revoked sessions for user #{target.id}",
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    return {"message": "MFA configuration reset and all active sessions revoked.", "user_id": target.id}


# =========================================================================
# 5. Session Management, Refresh Rotation & Logout
# =========================================================================
@router.post("/refresh", response_model=TokenResponse)
def refresh_session(payload: RefreshTokenRequest, request: Request, db: Session = Depends(get_db)):
    rt_hash = hash_refresh_token(payload.refresh_token)
    sess = db.query(UserSession).filter(UserSession.refresh_token_hash == rt_hash).first()
    if not sess:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")

    now = datetime.now(timezone.utc)
    exp = sess.refresh_expires_at
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)

    if not sess.is_active or sess.revoked_at is not None or (exp and now > exp):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh session expired or revoked.")

    user = db.query(User).filter(User.id == sess.user_id).first()
    if not user or not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account unavailable.")

    # Rotate jti + refresh token cleanly by retiring old session row & creating successor session row
    new_jti = uuid.uuid4().hex
    new_refresh = generate_refresh_token()
    access_exp = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    refresh_exp = now + timedelta(days=int(getattr(settings, "REFRESH_TOKEN_EXPIRE_DAYS", 14)))

    sess.is_active = False
    sess.revoked_at = now
    rotated_session = UserSession(
        user_id=user.id,
        session_jti=new_jti,
        auth_method=sess.auth_method,
        device_info=sess.device_info,
        ip_address=(request.client.host if request.client else sess.ip_address),
        is_active=True,
        expires_at=access_exp,
        refresh_token_hash=hash_refresh_token(new_refresh),
        refresh_expires_at=refresh_exp,
        last_seen_at=now,
    )
    db.add(rotated_session)
    db.commit()

    new_access = create_access_token(
        subject=user.id,
        role=user.role,
        jti=new_jti,
        token_version=getattr(user, "token_version", 1) or 1,
        purpose="access",
    )
    return TokenResponse(
        access_token=new_access,
        refresh_token=new_refresh,
        token_type="bearer",
        user=get_user_summary(user, db),
    )


@router.get("/sessions", response_model=List[SessionInfoResponse])
def list_my_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    current_jti = None
    if bearer_token:
        decoded = decode_access_token(bearer_token)
        current_jti = decoded.get("jti") if decoded else None

    rows = (
        db.query(UserSession)
        .filter(UserSession.user_id == current_user.id)
        .order_by(UserSession.created_at.desc())
        .limit(25)
        .all()
    )
    return [
        SessionInfoResponse(
            id=s.id,
            auth_method=s.auth_method,
            device_info=s.device_info,
            ip_address=s.ip_address,
            is_active=bool(s.is_active and s.revoked_at is None),
            is_current=bool(current_jti and s.session_jti == current_jti),
            created_at=s.created_at,
            last_seen_at=s.last_seen_at,
            expires_at=s.expires_at,
        )
        for s in rows
    ]


@router.post("/logout")
def logout_current_session(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    if bearer_token:
        decoded = decode_access_token(bearer_token)
        jti = decoded.get("jti") if decoded else None
        if jti:
            sess = db.query(UserSession).filter(UserSession.session_jti == jti, UserSession.user_id == current_user.id).first()
            if sess and sess.is_active:
                sess.is_active = False
                sess.revoked_at = datetime.now(timezone.utc)
                db.commit()
    log_activity(db, current_user.id, "LOGOUT", "auth", str(current_user.id), "Signed out current session", request.client.host if request.client else None)
    return {"message": "Signed out cleanly."}


@router.delete("/sessions/{session_id}")
def revoke_single_session(
    session_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.query(UserSession).filter(UserSession.id == session_id, UserSession.user_id == current_user.id).first()
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    sess.is_active = False
    sess.revoked_at = datetime.now(timezone.utc)
    db.commit()
    log_activity(db, current_user.id, "REVOKE_SESSION", "auth", str(session_id), f"Revoked session #{session_id}", request.client.host if request.client else None)
    return {"message": "Session revoked.", "session_id": session_id}


@router.post("/sessions/revoke-all")
def revoke_all_sessions(
    payload: RevokeAllSessionsRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    bearer_token: Optional[str] = Depends(_bearer_optional),
):
    current_jti = None
    if bearer_token:
        decoded = decode_access_token(bearer_token)
        current_jti = decoded.get("jti") if decoded else None

    now = datetime.now(timezone.utc)
    revoked_count = 0
    for sess in db.query(UserSession).filter(UserSession.user_id == current_user.id, UserSession.is_active.is_(True)).all():
        if payload.keep_current and current_jti and sess.session_jti == current_jti:
            continue
        sess.is_active = False
        sess.revoked_at = now
        revoked_count += 1

    if not payload.keep_current:
        current_user.token_version = (getattr(current_user, "token_version", 1) or 1) + 1

    db.commit()
    log_activity(db, current_user.id, "REVOKE_ALL_SESSIONS", "auth", str(current_user.id), f"Revoked {revoked_count} active sessions", request.client.host if request.client else None)
    return {"message": f"Revoked {revoked_count} session(s).", "revoked_count": revoked_count}


# =========================================================================
# 6. Profile & Password Management
# =========================================================================
@router.get("/me", response_model=UserSummary)
def get_current_user_info(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_user_summary(current_user, db)


@router.put("/profile", response_model=UserSummary)
def update_profile(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == UserRole.PATIENT.value and current_user.patient_profile:
        p = current_user.patient_profile
        if payload.full_name is not None: p.full_name = payload.full_name
        if payload.phone_number is not None: p.phone_number = payload.phone_number
        if payload.preferred_language is not None: p.preferred_language = payload.preferred_language
        if payload.address is not None: p.address = payload.address
        if payload.village is not None: p.village = payload.village
        if payload.district is not None: p.district = payload.district
        if payload.state is not None: p.state = payload.state
        if payload.emergency_contact is not None: p.emergency_contact = payload.emergency_contact
        if payload.blood_group is not None: p.blood_group = payload.blood_group
    elif current_user.role in (UserRole.HEALTHCARE_WORKER.value, UserRole.HEALTHCARE_PROFESSIONAL.value) and current_user.worker_profile:
        w = current_user.worker_profile
        if payload.full_name is not None: w.full_name = payload.full_name
        if payload.phone_number is not None: w.phone_number = payload.phone_number
        if payload.preferred_language is not None: w.preferred_language = payload.preferred_language
        if payload.address is not None: w.address = payload.address
        if payload.healthcare_facility is not None: w.healthcare_facility = payload.healthcare_facility
        if payload.designation is not None: w.designation = payload.designation
        if payload.qualification is not None: w.qualification = payload.qualification

    if payload.preferred_language is not None:
        current_user.preferred_language = payload.preferred_language
    if payload.simple_mode is not None:
        current_user.simple_mode = payload.simple_mode

    db.commit()
    db.refresh(current_user)
    log_activity(db, current_user.id, "UPDATE_PROFILE", "user", str(current_user.id), "User updated profile details")
    return get_user_summary(current_user, db)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    current_user.hashed_password = hash_password(payload.new_password)
    current_user.token_version = (getattr(current_user, "token_version", 1) or 1) + 1
    db.commit()
    log_activity(db, current_user.id, "CHANGE_PASSWORD", "auth", str(current_user.id), "Password changed cleanly")
    return {"message": "Password updated successfully."}


# =========================================================================
# 7. Zero-Cost Email OTP Authentication & Recovery
# =========================================================================
@router.post("/email-otp/request")
def request_email_otp(
    payload: EmailOtpRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    clean_email = payload.email.lower().strip()
    existing_user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    client_ip = request.client.host if request.client else None

    # Enforce SMTP availability & rate limits; issue challenge cleanly
    issue_email_otp_challenge(
        db=db,
        email=clean_email,
        purpose=payload.purpose,
        requester_ip=client_ip,
        user_id=existing_user.id if existing_user else None,
        is_resend=payload.is_resend,
    )
    return {
        "message": "If this email is eligible, a 6-digit verification code has been sent.",
        "expires_in_seconds": int(getattr(settings, "OTP_EXPIRY_SECONDS", 300)),
        "resend_cooldown_seconds": int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60)),
    }


@router.post("/email-otp/verify")
def verify_email_otp(
    payload: EmailOtpVerifyRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    clean_email = payload.email.lower().strip()
    client_ip = request.client.host if request.client else None
    verify_email_otp_challenge(db, clean_email, payload.purpose, payload.otp_code, requester_ip=client_ip)

    if payload.purpose == "verify_email":
        return {"verified": True, "email": clean_email, "message": "Email address verified."}

    user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired verification code.")
    if not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account is pending approval or suspended.")

    log_activity(db, user.id, "EMAIL_OTP_LOGIN", "auth", str(user.id), "Signed in via Email OTP", client_ip)
    return _complete_login_or_mfa_challenge(db, user, request, auth_method="email_otp")


@router.post("/email/change", response_model=UserSummary)
def change_email_verified(
    payload: EmailChangeRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    new_email = payload.new_email.lower().strip()
    client_ip = request.client.host if request.client else None
    verify_email_otp_challenge(db, new_email, "change_email", payload.otp_code, requester_ip=client_ip)

    conflict = db.query(User).filter(func.lower(User.email) == new_email, User.id != current_user.id).first()
    if conflict:
        raise HTTPException(status_code=400, detail="This email address is already linked to another account.")

    current_user.email = new_email
    db.commit()
    db.refresh(current_user)
    log_activity(db, current_user.id, "CHANGE_EMAIL", "auth", str(current_user.id), "Updated verified email address", client_ip)
    return get_user_summary(current_user, db)


@router.post("/recover/email-confirm", response_model=TokenResponse)
def recover_account_by_email(
    payload: EmailRecoveryConfirmRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    clean_email = payload.email.lower().strip()
    client_ip = request.client.host if request.client else None
    verify_email_otp_challenge(db, clean_email, "recover_email", payload.otp_code, requester_ip=client_ip)

    user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    if not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account is pending approval or suspended.")

    user.hashed_password = hash_password(payload.new_password)
    user.token_version = (getattr(user, "token_version", 1) or 1) + 1
    db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.is_active.is_(True)).update(
        {"is_active": False, "revoked_at": datetime.now(timezone.utc)},
        synchronize_session=False,
    )
    db.commit()
    log_activity(db, user.id, "ACCOUNT_RECOVERED_EMAIL", "auth", str(user.id), "Password reset via verified email OTP", client_ip)
    return _complete_login_or_mfa_challenge(db, user, request, auth_method="email_recovery")


class InvitationAcceptRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


@router.post("/invitation/accept", response_model=TokenResponse)
def accept_account_invitation(
    payload: InvitationAcceptRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    decoded = decode_access_token(payload.token.strip())
    if not decoded or decoded.get("purpose") != "account_invite" or not decoded.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired invitation link.")

    user = db.query(User).filter(User.id == int(decoded["sub"])).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    if int(decoded.get("tv", 1)) != int(getattr(user, "token_version", 1) or 1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="This invitation link has already been used.")
    if not user.is_active or (getattr(user, "account_status", "active") or "active") != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended or deactivated.")

    user.hashed_password = hash_password(payload.new_password)
    user.token_version = (getattr(user, "token_version", 1) or 1) + 1
    db.commit()

    client_ip = request.client.host if request.client else None
    log_activity(db, user.id, "INVITATION_ACCEPTED", "auth", str(user.id), "User verified email and set password", client_ip)
    record_audit_event(
        db,
        actor_user_id=user.id,
        actor_role=user.role,
        action="INVITATION_ACCEPTED",
        category="auth",
        resource_type="user",
        resource_id=str(user.id),
        details="Account invitation accepted and password configured",
        ip_address=client_ip,
    )
    return _complete_login_or_mfa_challenge(db, user, request, auth_method="invitation")
