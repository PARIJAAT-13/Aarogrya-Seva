"""migration for milestone 2: SimplificationHistory schema

Revision ID: 003_simplification_history
Revises: 002_milestone2_ai_schema
Create Date: 2026-11-24 12:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '003_simplification_history'
down_revision: Union[str, None] = '002_milestone2_ai_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.create_table(
        'simplification_histories',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('patient_id', sa.Integer(), sa.ForeignKey('patient_profiles.id', ondelete='CASCADE'), nullable=True),
        sa.Column('document_id', sa.Integer(), sa.ForeignKey('medical_documents.id', ondelete='SET NULL'), nullable=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('target_language', sa.String(50), nullable=False, server_default='English'),
        sa.Column('original_text', sa.Text(), nullable=False),
        sa.Column('simplified_text', sa.Text(), nullable=False),
        sa.Column('identified_terms_json', sa.Text(), nullable=False, server_default='[]'),
        sa.Column('preserved_elements_json', sa.Text(), nullable=False, server_default='{}'),
        sa.Column('uncertain_flags_json', sa.Text(), nullable=True, server_default='[]'),
        sa.Column('ai_engine', sa.String(100), nullable=False, server_default='AarogyaSeva Medical AI'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_simplification_histories_id', 'simplification_histories', ['id'])
    op.create_index('ix_simplification_histories_patient_id', 'simplification_histories', ['patient_id'])
    op.create_index('ix_simplification_histories_document_id', 'simplification_histories', ['document_id'])
    op.create_index('ix_simplification_histories_user_id', 'simplification_histories', ['user_id'])

def downgrade() -> None:
    op.drop_table('simplification_histories')
