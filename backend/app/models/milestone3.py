from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
    Float,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


class FamilyMember(Base):
    __tablename__ = "family_members"

    id = Column(Integer, primary_key=True, index=True)
    account_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    full_name = Column(String(200), nullable=False, index=True)
    relationship_type = Column(String(50), default="Self", nullable=False)  # Self, Child, Spouse, Parent, Other
    date_of_birth = Column(String(50), nullable=True)
    gender = Column(String(20), nullable=False, default="Female")
    blood_group = Column(String(10), nullable=True)
    village = Column(String(100), nullable=True)
    preferred_language = Column(String(50), default="English", nullable=False)
    is_dependent = Column(Boolean, default=False, nullable=False)
    guardian_consent_given = Column(Boolean, default=True, nullable=False)
    notes = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    account_user = relationship("User", foreign_keys=[account_user_id])


class WorkerPatientAssignment(Base):
    __tablename__ = "worker_patient_assignments"
    __table_args__ = (
        UniqueConstraint("worker_user_id", "patient_id", name="uq_worker_patient_assignment"),
    )

    id = Column(Integer, primary_key=True, index=True)
    worker_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    consent_status = Column(String(30), default="granted", nullable=False)  # granted, pending, revoked
    consent_granted_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    worker_user = relationship("User", foreign_keys=[worker_user_id])
    patient = relationship("PatientProfile", foreign_keys=[patient_id])


class WorkerFollowUpNote(Base):
    __tablename__ = "worker_follow_up_notes"

    id = Column(Integer, primary_key=True, index=True)
    worker_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    visit_date = Column(String(30), nullable=False)
    visit_type = Column(String(80), default="Home Visit", nullable=False)  # Home Visit, PHC Follow-up, Report Help
    vitals_summary = Column(String(255), nullable=True)
    follow_up_notes = Column(Text, nullable=False)
    next_visit_date = Column(String(30), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    worker_user = relationship("User", foreign_keys=[worker_user_id])
    patient = relationship("PatientProfile", foreign_keys=[patient_id])


class SevakConversation(Base):
    __tablename__ = "sevak_conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    language = Column(String(50), default="English", nullable=False)
    title = Column(String(255), default="Sevak Health Chat", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    messages = relationship("SevakMessage", back_populates="conversation", cascade="all, delete-orphan")


class SevakMessage(Base):
    __tablename__ = "sevak_messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("sevak_conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    sender = Column(String(20), nullable=False)  # user, sevak
    content = Column(Text, nullable=False)
    structured_json = Column(Text, nullable=True)
    urgent_flag = Column(Boolean, default=False, nullable=False)
    ai_engine = Column(String(120), default="AarogyaSeva Sevak Engine", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    conversation = relationship("SevakConversation", back_populates="messages")


class MedicationReminder(Base):
    __tablename__ = "medication_reminders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="SET NULL"), nullable=True, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    medicine_name = Column(String(200), nullable=False, index=True)
    dose_text = Column(String(200), nullable=False)
    schedule_times_json = Column(Text, nullable=False, default='["08:00"]')
    frequency_label = Column(String(120), default="Once daily", nullable=False)
    start_date = Column(String(30), nullable=False)
    end_date = Column(String(30), nullable=True)
    instruction_source = Column(String(200), default="Doctor prescription", nullable=False)
    notes = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    client_sync_id = Column(String(100), nullable=True, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    family_member = relationship("FamilyMember", foreign_keys=[family_member_id])
    logs = relationship("MedicationReminderLog", back_populates="reminder", cascade="all, delete-orphan")


class MedicationReminderLog(Base):
    __tablename__ = "medication_reminder_logs"

    id = Column(Integer, primary_key=True, index=True)
    reminder_id = Column(Integer, ForeignKey("medication_reminders.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    scheduled_date = Column(String(30), nullable=False)
    scheduled_time = Column(String(20), nullable=False)
    action = Column(String(30), nullable=False)  # taken, skipped, dismissed
    client_sync_id = Column(String(100), nullable=True, unique=True, index=True)
    acted_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    reminder = relationship("MedicationReminder", back_populates="logs")


class AppointmentReminder(Base):
    __tablename__ = "appointment_reminders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="SET NULL"), nullable=True, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    appointment_type = Column(String(80), default="Doctor Follow-up", nullable=False)
    title = Column(String(200), nullable=False)
    appointment_date = Column(String(30), nullable=False, index=True)
    appointment_time = Column(String(20), nullable=False)
    timezone_name = Column(String(80), default="Asia/Kolkata", nullable=False)
    location_or_facility = Column(String(255), nullable=True)
    provider_name = Column(String(180), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(30), default="upcoming", nullable=False)  # upcoming, completed, missed, cancelled
    request_status = Column(String(40), default="reminder_only", nullable=False)  # reminder_only, requested, reschedule_requested, cancel_requested
    client_sync_id = Column(String(100), nullable=True, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    family_member = relationship("FamilyMember", foreign_keys=[family_member_id])


class LocalHealthResource(Base):
    __tablename__ = "local_health_resources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, index=True)
    resource_type = Column(String(60), nullable=False, index=True)  # government_hospital, phc, clinic, pharmacy, emergency_contact, public_health_service
    address = Column(Text, nullable=True)
    village_or_area = Column(String(120), nullable=False, index=True)
    district = Column(String(120), nullable=False, index=True)
    state = Column(String(120), nullable=False, index=True)
    pincode = Column(String(20), nullable=True)
    phone_number = Column(String(50), nullable=True)
    opening_hours = Column(String(200), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    source_name = Column(String(255), nullable=False)
    verification_status = Column(String(30), default="unverified", nullable=False, index=True)  # unverified, verified, needs_review
    verified_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    last_verified_date = Column(String(30), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    verified_by = relationship("User", foreign_keys=[verified_by_user_id])
