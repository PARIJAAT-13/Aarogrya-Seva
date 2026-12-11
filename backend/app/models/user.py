import enum
from sqlalchemy import Column, Integer, String, Boolean, DateTime, func
from sqlalchemy.orm import relationship
from app.database.session import Base


class UserRole(str, enum.Enum):
    SUPER_ADMIN = "super_admin"
    PLATFORM_ADMIN = "platform_admin"
    OPERATIONS_ADMIN = "operations_admin"
    CLINICAL_REVIEWER = "clinical_reviewer"
    HEALTHCARE_PROFESSIONAL = "healthcare_professional"
    CLINIC_STAFF = "clinic_staff"
    HEALTHCARE_WORKER = "healthcare_worker"
    USER_SUPPORT_ADMIN = "user_support_admin"
    CONTENT_MANAGER = "content_manager"
    SECURITY_AUDITOR = "security_auditor"
    PATIENT = "patient"
    # Legacy alias preserved for existing accounts/tests; resolves to platform admin capabilities
    ADMIN = "admin"


ADMIN_PORTAL_ROLES = {
    UserRole.ADMIN.value,
    UserRole.SUPER_ADMIN.value,
    UserRole.PLATFORM_ADMIN.value,
    UserRole.OPERATIONS_ADMIN.value,
    UserRole.CLINICAL_REVIEWER.value,
    UserRole.USER_SUPPORT_ADMIN.value,
    UserRole.CONTENT_MANAGER.value,
    UserRole.SECURITY_AUDITOR.value,
}

PROFESSIONAL_ROLES = {
    UserRole.HEALTHCARE_PROFESSIONAL.value,
    UserRole.CLINIC_STAFF.value,
    UserRole.CLINICAL_REVIEWER.value,
}

WORKER_ROLES = {
    UserRole.HEALTHCARE_WORKER.value,
}


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), default=UserRole.PATIENT.value, nullable=False, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    account_status = Column(String(30), default="active", nullable=False, index=True)
    phone_number = Column(String(20), nullable=True, index=True)
    phone_verified = Column(Boolean, default=False, nullable=False)
    mfa_enabled = Column(Boolean, default=False, nullable=False)
    token_version = Column(Integer, default=1, nullable=False)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    preferred_language = Column(String(50), default="English", nullable=False)
    simple_mode = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    patient_profile = relationship("PatientProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    worker_profile = relationship("HealthcareWorkerProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    activity_logs = relationship("ActivityLog", back_populates="user", cascade="all, delete-orphan")
    sessions = relationship("UserSession", back_populates="user", cascade="all, delete-orphan")
