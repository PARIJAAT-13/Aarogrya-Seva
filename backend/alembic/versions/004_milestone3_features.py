"""migration for milestone 3 features: Family, ASHA mode, Sevak, Medication/Appointment Reminders, Local Resources, User preferences

Revision ID: 004_milestone3_features
Revises: 003_simplification_history
Create Date: 2026-12-04 18:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "004_milestone3_features"
down_revision: Union[str, None] = "003_simplification_history"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("preferred_language", sa.String(50), nullable=False, server_default="English"))
    op.add_column("users", sa.Column("simple_mode", sa.Boolean(), nullable=False, server_default=sa.false()))

    op.create_table(
        "family_members",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("account_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("full_name", sa.String(200), nullable=False),
        sa.Column("relationship_type", sa.String(50), nullable=False, server_default="Self"),
        sa.Column("date_of_birth", sa.String(50), nullable=True),
        sa.Column("gender", sa.String(20), nullable=False, server_default="Female"),
        sa.Column("blood_group", sa.String(10), nullable=True),
        sa.Column("village", sa.String(100), nullable=True),
        sa.Column("preferred_language", sa.String(50), nullable=False, server_default="English"),
        sa.Column("is_dependent", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("guardian_consent_given", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_family_members_account_user_id", "family_members", ["account_user_id"])

    op.add_column("medical_documents", sa.Column("family_member_id", sa.Integer(), nullable=True))
    op.add_column("medical_records", sa.Column("family_member_id", sa.Integer(), nullable=True))
    op.add_column("patient_histories", sa.Column("family_member_id", sa.Integer(), nullable=True))

    op.create_table(
        "worker_patient_assignments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("worker_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assigned_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("consent_status", sa.String(30), nullable=False, server_default="granted"),
        sa.Column("consent_granted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("worker_user_id", "patient_id", name="uq_worker_patient_assignment"),
    )

    op.create_table(
        "worker_follow_up_notes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("worker_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("visit_date", sa.String(30), nullable=False),
        sa.Column("visit_type", sa.String(80), nullable=False, server_default="Home Visit"),
        sa.Column("vitals_summary", sa.String(255), nullable=True),
        sa.Column("follow_up_notes", sa.Text(), nullable=False),
        sa.Column("next_visit_date", sa.String(30), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "sevak_conversations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("language", sa.String(50), nullable=False, server_default="English"),
        sa.Column("title", sa.String(255), nullable=False, server_default="Sevak Health Chat"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "sevak_messages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("conversation_id", sa.Integer(), sa.ForeignKey("sevak_conversations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sender", sa.String(20), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("structured_json", sa.Text(), nullable=True),
        sa.Column("urgent_flag", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("ai_engine", sa.String(120), nullable=False, server_default="AarogyaSeva Sevak Engine"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "medication_reminders",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("medicine_name", sa.String(200), nullable=False),
        sa.Column("dose_text", sa.String(200), nullable=False),
        sa.Column("schedule_times_json", sa.Text(), nullable=False, server_default='["08:00"]'),
        sa.Column("frequency_label", sa.String(120), nullable=False, server_default="Once daily"),
        sa.Column("start_date", sa.String(30), nullable=False),
        sa.Column("end_date", sa.String(30), nullable=True),
        sa.Column("instruction_source", sa.String(200), nullable=False, server_default="Doctor prescription"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("client_sync_id", sa.String(100), nullable=True, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "medication_reminder_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("reminder_id", sa.Integer(), sa.ForeignKey("medication_reminders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scheduled_date", sa.String(30), nullable=False),
        sa.Column("scheduled_time", sa.String(20), nullable=False),
        sa.Column("action", sa.String(30), nullable=False),
        sa.Column("client_sync_id", sa.String(100), nullable=True, unique=True),
        sa.Column("acted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "appointment_reminders",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("appointment_type", sa.String(80), nullable=False, server_default="Doctor Follow-up"),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("appointment_date", sa.String(30), nullable=False),
        sa.Column("appointment_time", sa.String(20), nullable=False),
        sa.Column("timezone_name", sa.String(80), nullable=False, server_default="Asia/Kolkata"),
        sa.Column("location_or_facility", sa.String(255), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="upcoming"),
        sa.Column("client_sync_id", sa.String(100), nullable=True, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "local_health_resources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("resource_type", sa.String(60), nullable=False),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("village_or_area", sa.String(120), nullable=False),
        sa.Column("district", sa.String(120), nullable=False),
        sa.Column("state", sa.String(120), nullable=False),
        sa.Column("pincode", sa.String(20), nullable=True),
        sa.Column("phone_number", sa.String(50), nullable=True),
        sa.Column("opening_hours", sa.String(200), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("source_name", sa.String(255), nullable=False),
        sa.Column("verification_status", sa.String(30), nullable=False, server_default="unverified"),
        sa.Column("verified_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_verified_date", sa.String(30), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("local_health_resources")
    op.drop_table("appointment_reminders")
    op.drop_table("medication_reminder_logs")
    op.drop_table("medication_reminders")
    op.drop_table("sevak_messages")
    op.drop_table("sevak_conversations")
    op.drop_table("worker_follow_up_notes")
    op.drop_table("worker_patient_assignments")
    op.drop_column("patient_histories", "family_member_id")
    op.drop_column("medical_records", "family_member_id")
    op.drop_column("medical_documents", "family_member_id")
    op.drop_table("family_members")
    op.drop_column("users", "simple_mode")
    op.drop_column("users", "preferred_language")
