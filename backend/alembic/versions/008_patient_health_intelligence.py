"""migration for Phase 4 Patient Health Intelligence: allergies, vaccinations, structured lab reports, health journal, preventive care, record sharing, emergency health card

Revision ID: 008_patient_health_intelligence
Revises: 007_admin_command_centre
Create Date: 2026-12-09 18:30:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "008_patient_health_intelligence"
down_revision: Union[str, None] = "007_admin_command_centre"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("appointment_reminders", sa.Column("provider_name", sa.String(180), nullable=True))
    op.add_column(
        "appointment_reminders",
        sa.Column("request_status", sa.String(40), nullable=False, server_default="reminder_only"),
    )

    op.create_table(
        "patient_allergies",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("allergen", sa.String(200), nullable=False),
        sa.Column("reaction", sa.String(255), nullable=True),
        sa.Column("severity", sa.String(30), nullable=False, server_default="moderate"),
        sa.Column("source_type", sa.String(40), nullable=False, server_default="patient_entered"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_patient_allergies_patient_id", "patient_allergies", ["patient_id"])

    op.create_table(
        "patient_vaccinations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("vaccine_name", sa.String(200), nullable=False),
        sa.Column("dose_label", sa.String(100), nullable=True),
        sa.Column("administered_date", sa.String(30), nullable=False),
        sa.Column("next_due_date", sa.String(30), nullable=True),
        sa.Column("facility_name", sa.String(200), nullable=True),
        sa.Column("source_type", sa.String(40), nullable=False, server_default="patient_entered"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_patient_vaccinations_patient_id", "patient_vaccinations", ["patient_id"])

    op.create_table(
        "structured_lab_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("medical_documents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("report_title", sa.String(255), nullable=False),
        sa.Column("report_date", sa.String(30), nullable=False),
        sa.Column("lab_name", sa.String(200), nullable=True),
        sa.Column("extraction_confidence", sa.Float(), nullable=False, server_default="0"),
        sa.Column("uncertainty_note", sa.Text(), nullable=True),
        sa.Column("observations_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("ai_summary", sa.Text(), nullable=True),
        sa.Column("source_type", sa.String(40), nullable=False, server_default="ai_extracted"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_structured_lab_reports_patient_id", "structured_lab_reports", ["patient_id"])

    op.create_table(
        "health_journal_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("entry_date", sa.String(30), nullable=False),
        sa.Column("category", sa.String(60), nullable=False, server_default="observation"),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("vitals_json", sa.Text(), nullable=True),
        sa.Column("source_type", sa.String(40), nullable=False, server_default="patient_self_reported"),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_health_journal_entries_patient_id", "health_journal_entries", ["patient_id"])

    op.create_table(
        "preventive_care_reminders",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("family_member_id", sa.Integer(), sa.ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("category", sa.String(60), nullable=False, server_default="checkup"),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("due_date", sa.String(30), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="upcoming"),
        sa.Column("advisory_note", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_preventive_care_reminders_patient_id", "preventive_care_reminders", ["patient_id"])

    op.create_table(
        "record_share_grants",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("owner_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("medical_documents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("recipient_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
        sa.Column("recipient_email", sa.String(255), nullable=False),
        sa.Column("recipient_label", sa.String(150), nullable=True),
        sa.Column("allow_download", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("consent_recorded", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("access_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_accessed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_record_share_grants_owner_user_id", "record_share_grants", ["owner_user_id"])
    op.create_index("ix_record_share_grants_recipient_email", "record_share_grants", ["recipient_email"])

    op.create_table(
        "record_share_access_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("grant_id", sa.Integer(), sa.ForeignKey("record_share_grants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("accessed_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action", sa.String(40), nullable=False),
        sa.Column("ip_address", sa.String(50), nullable=True),
        sa.Column("accessed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_record_share_access_logs_grant_id", "record_share_access_logs", ["grant_id"])

    op.create_table(
        "emergency_health_cards",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patient_profiles.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("emergency_contact_name", sa.String(150), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(40), nullable=True),
        sa.Column("blood_group", sa.String(16), nullable=True),
        sa.Column("visible_allergies_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("visible_medications_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("essential_conditions", sa.Text(), nullable=True),
        sa.Column("emergency_notes", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("emergency_health_cards")
    op.drop_table("record_share_access_logs")
    op.drop_table("record_share_grants")
    op.drop_table("preventive_care_reminders")
    op.drop_table("health_journal_entries")
    op.drop_table("structured_lab_reports")
    op.drop_table("patient_vaccinations")
    op.drop_table("patient_allergies")
    op.drop_column("appointment_reminders", "request_status")
    op.drop_column("appointment_reminders", "provider_name")
