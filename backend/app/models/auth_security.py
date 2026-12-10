from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


class OtpChallenge(Base):
    __tablename__ = "otp_challenges"

    id = Column(Integer, primary_key=True, index=True)
    phone_e164 = Column(String(24), nullable=False, index=True)
    purpose = Column(String(30), nullable=False, index=True)  # login | register | verify_phone | link_phone | recover | change_phone
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    otp_hmac = Column(String(64), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    attempts_used = Column(Integer, default=0, nullable=False)
    max_attempts = Column(Integer, default=5, nullable=False)
    resend_count = Column(Integer, default=0, nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    invalidated_at = Column(DateTime(timezone=True), nullable=True)
    requester_ip = Column(String(50), nullable=True, index=True)
    sms_provider = Column(String(30), nullable=False, default="disabled")
    delivery_status = Column(String(30), nullable=False, default="pending")  # pending | sent | failed | mock_test
    provider_message_id = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class SmsDeliveryLog(Base):
    __tablename__ = "sms_delivery_logs"

    id = Column(Integer, primary_key=True, index=True)
    challenge_id = Column(Integer, ForeignKey("otp_challenges.id", ondelete="SET NULL"), nullable=True, index=True)
    provider = Column(String(30), nullable=False, index=True)
    phone_masked = Column(String(30), nullable=False)
    purpose = Column(String(30), nullable=False)
    status = Column(String(30), nullable=False, index=True)  # sent | failed | mock_test
    attempt_count = Column(Integer, default=1, nullable=False)
    provider_status_code = Column(Integer, nullable=True)
    provider_message_id = Column(String(120), nullable=True)
    error_summary = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class UserMfaConfig(Base):
    __tablename__ = "user_mfa_configs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    secret_encrypted = Column(Text, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    enrolled_at = Column(DateTime(timezone=True), nullable=True)
    last_verified_at = Column(DateTime(timezone=True), nullable=True)
    last_totp_timestep = Column(Integer, nullable=True)
    reset_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reset_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", foreign_keys=[user_id])


class MfaRecoveryCode(Base):
    __tablename__ = "mfa_recovery_codes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False, index=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
