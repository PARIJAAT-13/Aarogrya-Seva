from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    func,
)
from app.database.session import Base


class VoiceSession(Base):
    __tablename__ = "voice_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_uuid = Column(String(64), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id", ondelete="SET NULL"), nullable=True, index=True)
    family_member_id = Column(Integer, ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True)
    conversation_id = Column(Integer, ForeignKey("sevak_conversations.id", ondelete="SET NULL"), nullable=True)
    provider = Column(String(40), nullable=False, default="openai", index=True)
    model = Column(String(80), nullable=False)
    voice = Column(String(40), nullable=False, default="coral")
    language = Column(String(40), nullable=False, default="English")
    mode = Column(String(40), nullable=False, default="webrtc_realtime")  # webrtc_realtime | tts_stt | text_fallback
    status = Column(String(30), nullable=False, default="created", index=True)  # created | active | ended | expired | failed
    include_personal_context = Column(Boolean, nullable=False, default=False)
    save_transcript = Column(Boolean, nullable=False, default=True)
    duration_seconds = Column(Integer, nullable=False, default=0)
    max_duration_seconds = Column(Integer, nullable=False, default=600)
    audio_input_seconds = Column(Float, nullable=False, default=0.0)
    audio_output_seconds = Column(Float, nullable=False, default=0.0)
    prompt_tokens = Column(Integer, nullable=False, default=0)
    completion_tokens = Column(Integer, nullable=False, default=0)
    estimated_cost_usd = Column(Float, nullable=False, default=0.0)
    failure_category = Column(String(80), nullable=True)
    ephemeral_expires_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class VoicePreference(Base):
    __tablename__ = "voice_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    preferred_voice = Column(String(40), nullable=False, default="coral")
    speaking_speed = Column(Float, nullable=False, default=1.0)
    preferred_mode = Column(String(30), nullable=False, default="voice")  # voice | text
    save_conversation_history = Column(Boolean, nullable=False, default=True)
    allow_personal_context = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
