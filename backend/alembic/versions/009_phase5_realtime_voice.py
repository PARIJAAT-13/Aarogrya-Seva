"""migration for Phase 5 Real-Time Voice AI: voice_sessions and voice_preferences

Revision ID: 009_phase5_realtime_voice
Revises: 008_patient_health_intelligence
Create Date: 2026-12-09 19:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "009_phase5_realtime_voice"
down_revision: Union[str, None] = "008_patient_health_intelligence"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "voice_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("session_uuid", sa.String(64), nullable=False, unique=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("conversation_id", sa.Integer(), sa.ForeignKey("sevak_conversations.id", ondelete="SET NULL"), nullable=True),
        sa.Column("provider", sa.String(40), nullable=False, server_default="openai"),
        sa.Column("model", sa.String(80), nullable=False),
        sa.Column("voice", sa.String(40), nullable=False, server_default="coral"),
        sa.Column("language", sa.String(40), nullable=False, server_default="English"),
        sa.Column("mode", sa.String(40), nullable=False, server_default="webrtc_realtime"),
        sa.Column("status", sa.String(30), nullable=False, server_default="created"),
        sa.Column("include_personal_context", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("save_transcript", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("duration_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_duration_seconds", sa.Integer(), nullable=False, server_default="600"),
        sa.Column("audio_input_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("audio_output_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("prompt_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completion_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("estimated_cost_usd", sa.Float(), nullable=False, server_default="0"),
        sa.Column("failure_category", sa.String(80), nullable=True),
        sa.Column("ephemeral_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_voice_sessions_session_uuid", "voice_sessions", ["session_uuid"])
    op.create_index("ix_voice_sessions_user_id", "voice_sessions", ["user_id"])
    op.create_index("ix_voice_sessions_status", "voice_sessions", ["status"])
    op.create_index("ix_voice_sessions_created_at", "voice_sessions", ["created_at"])

    op.create_table(
        "voice_preferences",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("preferred_voice", sa.String(40), nullable=False, server_default="coral"),
        sa.Column("speaking_speed", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("preferred_mode", sa.String(30), nullable=False, server_default="voice"),
        sa.Column("save_conversation_history", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("allow_personal_context", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("voice_preferences")
    op.drop_table("voice_sessions")
