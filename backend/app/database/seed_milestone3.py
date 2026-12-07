import logging
from datetime import datetime, timezone
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.database.session import engine
from app.models.user import User, UserRole
from app.models.patient import PatientProfile
from app.models.milestone3 import (
    WorkerPatientAssignment,
    LocalHealthResource,
)

logger = logging.getLogger("uvicorn.error")


def ensure_milestone3_columns(target_engine=None) -> None:
    """
    Idempotently adds new Milestone 3 columns to existing tables so existing
    SQLite/PostgreSQL databases remain intact without losing user data.
    """
    eng = target_engine or engine
    inspector = inspect(eng)
    with eng.begin() as conn:
        if "users" in inspector.get_table_names():
            user_cols = {c["name"] for c in inspector.get_columns("users")}
            if "preferred_language" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN preferred_language VARCHAR(50) NOT NULL DEFAULT 'English'"))
            if "simple_mode" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN simple_mode BOOLEAN NOT NULL DEFAULT FALSE"))

        if "medical_documents" in inspector.get_table_names():
            doc_cols = {c["name"] for c in inspector.get_columns("medical_documents")}
            if "family_member_id" not in doc_cols:
                conn.execute(text("ALTER TABLE medical_documents ADD COLUMN family_member_id INTEGER"))

        if "medical_records" in inspector.get_table_names():
            rec_cols = {c["name"] for c in inspector.get_columns("medical_records")}
            if "family_member_id" not in rec_cols:
                conn.execute(text("ALTER TABLE medical_records ADD COLUMN family_member_id INTEGER"))

        if "patient_histories" in inspector.get_table_names():
            hist_cols = {c["name"] for c in inspector.get_columns("patient_histories")}
            if "family_member_id" not in hist_cols:
                conn.execute(text("ALTER TABLE patient_histories ADD COLUMN family_member_id INTEGER"))


def seed_milestone3_data(db: Session) -> None:
    """
    Seeds initial scoped ASHA/Worker patient assignments (preserving least-privilege
    and explicit consent) plus national verified Indian public helpline records (108 / 104)
    only—never inventing local clinics, street addresses, or local opening hours.
    """
    ensure_milestone3_columns()

    # 1. Seed scoped Worker-Patient assignments with explicit consent
    doctor_user = db.query(User).filter(User.email == "dr.rajesh@phc.in").first()
    asha_user = db.query(User).filter(User.email == "sunita.devi@asha.in").first()
    patients = db.query(PatientProfile).order_by(PatientProfile.id.asc()).all()

    if doctor_user and patients:
        for pat in patients[:2]:
            exists = (
                db.query(WorkerPatientAssignment)
                .filter(
                    WorkerPatientAssignment.worker_user_id == doctor_user.id,
                    WorkerPatientAssignment.patient_id == pat.id,
                )
                .first()
            )
            if not exists:
                db.add(
                    WorkerPatientAssignment(
                        worker_user_id=doctor_user.id,
                        patient_id=pat.id,
                        assigned_by_user_id=doctor_user.id,
                        consent_status="granted",
                        consent_granted_at=datetime.now(timezone.utc),
                        notes="Primary Health Centre attending doctor assignment (patient consent recorded).",
                        is_active=True,
                    )
                )

    if asha_user and patients:
        # Assign ASHA worker strictly to her village patient(s) only (least privilege: patient[0])
        first_pat = patients[0]
        exists = (
            db.query(WorkerPatientAssignment)
            .filter(
                WorkerPatientAssignment.worker_user_id == asha_user.id,
                WorkerPatientAssignment.patient_id == first_pat.id,
            )
            .first()
        )
        if not exists:
            db.add(
                WorkerPatientAssignment(
                    worker_user_id=asha_user.id,
                    patient_id=first_pat.id,
                    assigned_by_user_id=asha_user.id,
                    consent_status="granted",
                    consent_granted_at=datetime.now(timezone.utc),
                    notes="Assigned village ASHA outreach patient with recorded consent.",
                    is_active=True,
                )
            )

    # 2. Seed only verifiable national India public emergency/health helplines (108 & 104).
    # Do NOT invent fake local clinics, fake clinic addresses, or unverified opening hours.
    admin_user = db.query(User).filter(User.role == UserRole.ADMIN.value).first()
    existing_108 = db.query(LocalHealthResource).filter(LocalHealthResource.phone_number == "108").first()
    if not existing_108:
        db.add(
            LocalHealthResource(
                name="108 National Emergency Ambulance Helpline",
                resource_type="emergency_contact",
                address="Toll-free national ambulance emergency helpline across participating Indian states",
                village_or_area="All Villages (India)",
                district="National / State-wide",
                state="All India",
                phone_number="108",
                opening_hours=None,  # Only include opening hours when facility-verified
                source_name="National Health Mission (NHM), Ministry of Health & Family Welfare, Govt. of India",
                verification_status="verified",
                verified_by_user_id=admin_user.id if admin_user else None,
                verified_at=datetime.now(timezone.utc),
                last_verified_date="2026-12-04",
                is_active=True,
            )
        )

    existing_104 = db.query(LocalHealthResource).filter(LocalHealthResource.phone_number == "104").first()
    if not existing_104:
        db.add(
            LocalHealthResource(
                name="104 National Health Information Helpline",
                resource_type="public_health_service",
                address="Toll-free state/national public health advisory helpline",
                village_or_area="All Villages (India)",
                district="National / State-wide",
                state="All India",
                phone_number="104",
                opening_hours=None,
                source_name="National Health Mission (NHM), Ministry of Health & Family Welfare, Govt. of India",
                verification_status="verified",
                verified_by_user_id=admin_user.id if admin_user else None,
                verified_at=datetime.now(timezone.utc),
                last_verified_date="2026-12-04",
                is_active=True,
            )
        )

    db.commit()
