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


class AiUsageEvent(Base):
    __tablename__ = "ai_usage_events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    feature_type = Column(String(60), nullable=False, index=True)  # translation | simplification | ner | sevak | symptom | voice
    provider = Column(String(40), nullable=False, default="openai", index=True)
    model = Column(String(80), nullable=False, index=True)
    prompt_tokens = Column(Integer, nullable=False, default=0)
    completion_tokens = Column(Integer, nullable=False, default=0)
    total_tokens = Column(Integer, nullable=False, default=0)
    estimated_cost_usd = Column(Float, nullable=False, default=0.0)
    latency_ms = Column(Float, nullable=False, default=0.0)
    status = Column(String(30), nullable=False, default="success", index=True)  # success | failed | fallback
    error_code = Column(String(80), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class ProfessionalVerificationReview(Base):
    __tablename__ = "professional_verification_reviews"

    id = Column(Integer, primary_key=True, index=True)
    worker_profile_id = Column(Integer, ForeignKey("healthcare_worker_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    reviewer_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    verification_status = Column(String(30), nullable=False, default="pending", index=True)  # pending | approved | rejected | suspended
    license_checked = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    worker_profile = relationship("HealthcareWorkerProfile", foreign_keys=[worker_profile_id])
    reviewer = relationship("User", foreign_keys=[reviewer_user_id])


class SystemNotification(Base):
    __tablename__ = "system_notifications"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(40), nullable=False, default="announcement")  # announcement | targeted | template | alert
    target_role = Column(String(60), nullable=True, index=True)  # null/all or specific role
    target_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    delivery_status = Column(String(30), nullable=False, default="sent", index=True)  # queued | scheduled | sent | failed
    scheduled_for = Column(DateTime(timezone=True), nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    created_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    submitted_by_email = Column(String(255), nullable=True)
    subject = Column(String(255), nullable=False, index=True)
    description = Column(Text, nullable=False)
    category = Column(String(60), nullable=False, default="general", index=True)  # general | account | bug | clinical_content | otp_sms
    priority = Column(String(30), nullable=False, default="medium", index=True)  # low | medium | high | urgent
    status = Column(String(30), nullable=False, default="open", index=True)  # open | in_progress | resolved | closed
    assigned_to_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    resolution_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class DatabaseBackupRecord(Base):
    __tablename__ = "database_backup_records"

    id = Column(Integer, primary_key=True, index=True)
    backup_type = Column(String(40), nullable=False, default="logical_verification")  # snapshot_manifest | logical_verification | scheduled
    status = Column(String(30), nullable=False, default="completed", index=True)  # completed | verified | failed
    verification_status = Column(String(30), nullable=False, default="verified")  # pending | verified | failed
    storage_location = Column(String(255), nullable=True)
    size_bytes = Column(Integer, nullable=False, default=0)
    checksum_sha256 = Column(String(64), nullable=True)
    retention_days = Column(Integer, nullable=False, default=30)
    triggered_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)
