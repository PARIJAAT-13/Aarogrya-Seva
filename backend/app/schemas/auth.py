from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field


class PatientRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, description="Password at least 6 characters")
    full_name: str = Field(..., min_length=2)
    phone_number: str = Field(..., min_length=7)
    date_of_birth: Optional[str] = None
    gender: str = Field(default="Male")
    address: Optional[str] = None
    village: str = Field(..., min_length=2)
    district: str = Field(..., min_length=2)
    state: str = Field(..., min_length=2)
    preferred_language: str = Field(default="English")
    emergency_contact: Optional[str] = None
    blood_group: Optional[str] = None
    simple_mode: Optional[bool] = None


class WorkerRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=2)
    phone_number: str = Field(..., min_length=7)
    qualification: str = Field(..., min_length=2)
    healthcare_facility: str = Field(..., min_length=2)
    designation: str = Field(..., min_length=2)
    license_number: Optional[str] = None
    address: Optional[str] = None
    preferred_language: str = Field(default="English")


class LoginRequest(BaseModel):
    email: Optional[str] = None
    identifier: Optional[str] = None
    password: str
    remember_me: bool = False


class UserSummary(BaseModel):
    id: int
    email: str
    role: str
    is_active: bool
    account_status: str = "active"
    full_name: Optional[str] = None
    phone_number: Optional[str] = None
    phone_verified: bool = False
    mfa_enabled: bool = False
    preferred_language: Optional[str] = "English"
    simple_mode: bool = False
    facility_or_village: Optional[str] = None
    profile_id: Optional[int] = None


class TokenResponse(BaseModel):
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    mfa_required: bool = False
    mfa_enrollment_required: bool = False
    mfa_challenge_token: Optional[str] = None
    user: UserSummary


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = None
    phone_number: Optional[str] = None
    preferred_language: Optional[str] = None
    address: Optional[str] = None
    village: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    healthcare_facility: Optional[str] = None
    designation: Optional[str] = None
    qualification: Optional[str] = None
    emergency_contact: Optional[str] = None
    blood_group: Optional[str] = None
    simple_mode: Optional[bool] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6)


# --- Phase 2: Mobile OTP, Recovery, Linking, MFA & Sessions ---
class OtpSendRequest(BaseModel):
    phone_number: str = Field(..., min_length=7, max_length=24)
    country_code: str = Field(default="+91", max_length=6)
    purpose: str = Field(default="login")  # login | register | verify_phone | link_phone | recover | change_phone


class OtpLoginRequest(BaseModel):
    phone_number: str = Field(..., min_length=7, max_length=24)
    country_code: str = Field(default="+91", max_length=6)
    otp_code: str = Field(..., min_length=6, max_length=6)


class MobileRegisterRequest(BaseModel):
    phone_number: str = Field(..., min_length=7, max_length=24)
    country_code: str = Field(default="+91", max_length=6)
    otp_code: str = Field(..., min_length=6, max_length=6)
    full_name: str = Field(..., min_length=2, max_length=200)
    village: str = Field(..., min_length=2, max_length=100)
    district: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    gender: str = Field(default="Male")
    date_of_birth: Optional[str] = None
    preferred_language: str = Field(default="English")
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=6)


class VerifyPhoneRequest(BaseModel):
    phone_number: str = Field(..., min_length=7, max_length=24)
    country_code: str = Field(default="+91", max_length=6)
    otp_code: str = Field(..., min_length=6, max_length=6)


class ChangePhoneRequest(BaseModel):
    new_phone_number: str = Field(..., min_length=7, max_length=24)
    country_code: str = Field(default="+91", max_length=6)
    otp_code: str = Field(..., min_length=6, max_length=6)
    current_password: Optional[str] = None


class LinkEmailRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)


class RecoveryRequest(BaseModel):
    identifier: str = Field(..., min_length=4, max_length=255)  # E.164/local phone or email
    country_code: str = Field(default="+91", max_length=6)


class RecoveryConfirmRequest(BaseModel):
    phone_number: str = Field(..., min_length=7, max_length=24)
    country_code: str = Field(default="+91", max_length=6)
    otp_code: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=6)


class MfaEnrollRequest(BaseModel):
    mfa_challenge_token: Optional[str] = None


class MfaConfirmRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=16)
    mfa_challenge_token: Optional[str] = None


class MfaVerifyRequest(BaseModel):
    mfa_challenge_token: str = Field(..., min_length=10)
    code: str = Field(..., min_length=6, max_length=16)


class MfaResetRequest(BaseModel):
    user_id: int
    reason: str = Field(..., min_length=8, max_length=500)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=20)


class RevokeAllSessionsRequest(BaseModel):
    keep_current: bool = True


class SessionInfoResponse(BaseModel):
    id: int
    auth_method: str
    device_info: Optional[str] = None
    ip_address: Optional[str] = None
    is_active: bool
    is_current: bool = False
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime


class EmailOtpRequest(BaseModel):
    email: EmailStr
    purpose: str = Field(default="login_email", pattern="^(verify_email|login_email|recover_email|change_email)$")
    is_resend: bool = False


class EmailOtpVerifyRequest(BaseModel):
    email: EmailStr
    purpose: str = Field(default="login_email", pattern="^(verify_email|login_email)$")
    otp_code: str = Field(..., min_length=6, max_length=6)


class EmailChangeRequest(BaseModel):
    new_email: EmailStr
    otp_code: str = Field(..., min_length=6, max_length=6)


class EmailRecoveryConfirmRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=6)


class ProfessionalRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=2, max_length=150)
    phone_number: str = Field(..., min_length=7, max_length=20)
    role_type: str = Field(default="doctor", pattern="^(doctor|healthcare_worker)$")
    qualification: str = Field(..., min_length=2, max_length=150)
    healthcare_facility: str = Field(..., min_length=2, max_length=200)
    designation: str = Field(..., min_length=2, max_length=100)
    license_number: Optional[str] = None
    address: Optional[str] = None
    preferred_language: Optional[str] = "English"
