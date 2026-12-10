from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


class PatientAllergyRecord(Base):
    __tablename__ = "patient_allergies"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    allergen = Column(String(200), nullable=False, index=True)
    reaction = Column(String(255), nullable=True)
    severity = Column(String(30), nullable=False, default="moderate")  # mild | moderate | severe
    source_type = Column(String(40), nullable=False, default="patient_entered")  # patient_entered | clinician_verified
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PatientVaccinationRecord(Base):
    __tablename__ = "patient_vaccinations"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    vaccine_name = Column(String(200), nullable=False, index=True)
    dose_label = Column(String(100), nullable=True)
    administered_date = Column(String(30), nullable=False)
    next_due_date = Column(String(30), nullable=True)
    facility_name = Column(String(200), nullable=True)
    source_type = Column(String(40), nullable=False, default="patient_entered")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class StructuredLabReport(Base):
    __tablename__ = "structured_lab_reports"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    document_id = Column(Integer, ForeignKey("medical_documents.id", ondelete="SET NULL"), nullable=True, index=True)
    report_title = Column(String(255), nullable=False)
    report_date = Column(String(30), nullable=False, index=True)
    lab_name = Column(String(200), nullable=True)
    extraction_confidence = Column(Float, nullable=False, default=0.0)
    uncertainty_note = Column(Text, nullable=True)
    observations_json = Column(Text, nullable=False, default="[]")
    ai_summary = Column(Text, nullable=True)
    source_type = Column(String(40), nullable=False, default="ai_extracted")  # ai_extracted | patient_entered | clinician_verified
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class HealthJournalEntry(Base):
    __tablename__ = "health_journal_entries"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    entry_date = Column(String(30), nullable=False, index=True)
    category = Column(String(60), nullable=False, default="observation", index=True)  # observation | symptom | question_for_doctor | wellness | measurement
    title = Column(String(255), nullable=False)
    notes = Column(Text, nullable=False)
    vitals_json = Column(Text, nullable=True)
    source_type = Column(String(40), nullable=False, default="patient_self_reported")
    is_deleted = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class PreventiveCareReminder(Base):
    __tablename__ = "preventive_care_reminders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True, index=True)
    category = Column(String(60), nullable=False, default="checkup", index=True)  # vaccination | screening | checkup | preventive
    title = Column(String(255), nullable=False)
    due_date = Column(String(30), nullable=False, index=True)
    notes = Column(Text, nullable=True)
    status = Column(String(30), nullable=False, default="upcoming")  # upcoming | completed | dismissed
    advisory_note = Column(Text, nullable=False, default="Discuss preventive checkup or vaccine timing with a qualified doctor or health worker.")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class RecordShareGrant(Base):
    __tablename__ = "record_share_grants"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("medical_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    recipient_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    recipient_email = Column(String(255), nullable=False, index=True)
    recipient_label = Column(String(150), nullable=True)
    allow_download = Column(Boolean, nullable=False, default=False)
    consent_recorded = Column(Boolean, nullable=False, default=True)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True, index=True)
    access_count = Column(Integer, nullable=False, default=0)
    last_accessed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    access_logs = relationship("RecordShareAccessLog", back_populates="grant", cascade="all, delete-orphan")


class RecordShareAccessLog(Base):
    __tablename__ = "record_share_access_logs"

    id = Column(Integer, primary_key=True, index=True)
    grant_id = Column(Integer, ForeignKey("record_share_grants.id", ondelete="CASCADE"), nullable=False, index=True)
    accessed_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(40), nullable=False)  # view | download | denied
    ip_address = Column(String(50), nullable=True)
    accessed_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    grant = relationship("RecordShareGrant", back_populates="access_logs")


class EmergencyHealthCard(Base):
    __tablename__ = "emergency_health_cards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    is_enabled = Column(Boolean, nullable=False, default=True)
    emergency_contact_name = Column(String(150), nullable=True)
    emergency_contact_phone = Column(String(40), nullable=True)
    blood_group = Column(String(16), nullable=True)
    visible_allergies_json = Column(Text, nullable=False, default="[]")
    visible_medications_json = Column(Text, nullable=False, default="[]")
    essential_conditions = Column(Text, nullable=True)
    emergency_notes = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
