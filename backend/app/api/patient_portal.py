"""
Phase 4 Advanced Patient Application & Personal Health Intelligence Router.
Prefix: /patient-hub (mounted under /api/patient-hub and /api/v1/patient-hub).
All endpoints enforce strict patient ownership / family ownership / grant authorization on the backend.
"""

import json
import os
import tempfile
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.rate_limit import enforce_ai_rate_limit
from app.core.rbac import verify_staff_patient_access
from app.database.session import get_db
from app.models.admin_ops import SystemNotification
from app.models.document import MedicalDocument, Prescription
from app.models.medical_record import MedicalRecord, PatientHistory
from app.models.milestone3 import (
    AppointmentReminder,
    FamilyMember,
    MedicationReminder,
    MedicationReminderLog,
)
from app.models.patient import PatientProfile
from app.models.patient_intelligence import (
    EmergencyHealthCard,
    HealthJournalEntry,
    PatientAllergyRecord,
    PatientVaccinationRecord,
    PreventiveCareReminder,
    RecordShareAccessLog,
    RecordShareGrant,
    StructuredLabReport,
)
from app.models.user import ADMIN_PORTAL_ROLES, User, UserRole
from app.services.audit_service import log_activity, record_audit_event
from app.services.file_service import read_stored_file_bytes
from app.services.ocr_service import extract_text_from_file
from app.services.openai_service import OpenAIService
from app.services.report_intelligence_service import (
    compare_lab_reports,
    extract_structured_lab_observations,
)
from app.services.storage_service import get_storage_status

router = APIRouter(prefix="/patient-hub", tags=["Patient Health Intelligence"])


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _resolve_patient_scope(
    db: Session,
    current_user: User,
    patient_id: Optional[int] = None,
    request: Optional[Request] = None,
) -> PatientProfile:
    if current_user.role == UserRole.PATIENT.value:
        prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
        if not prof:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")
        if patient_id is not None and patient_id != prof.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: cannot access another patient's health records.",
            )
        return prof

    # Staff / Admin explicitly targeting a patient_id or own optional profile
    if patient_id is not None:
        if current_user.role not in ADMIN_PORTAL_ROLES:
            verify_staff_patient_access(db, current_user, patient_id, request)
        prof = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
        if not prof:
            raise HTTPException(status_code=404, detail="Target patient profile not found.")
        return prof

    own_prof = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
    if own_prof:
        return own_prof
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="patient_id query parameter is required.")


def _validate_family_ownership(
    db: Session,
    account_user_id: int,
    family_member_id: Optional[int],
) -> Optional[FamilyMember]:
    if family_member_id is None:
        return None
    fm = (
        db.query(FamilyMember)
        .filter(
            FamilyMember.id == family_member_id,
            FamilyMember.account_user_id == account_user_id,
            FamilyMember.is_active.is_(True),
        )
        .first()
    )
    if not fm:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Selected family profile does not belong to your account or requires active consent.",
        )
    if fm.is_dependent and not fm.guardian_consent_given:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Guardian consent has not been granted for this dependent family profile.",
        )
    return fm


# =========================================================================
# Request Schemas
# =========================================================================
class AllergyCreateRequest(BaseModel):
    allergen: str = Field(..., min_length=2, max_length=200)
    reaction: Optional[str] = Field(None, max_length=255)
    severity: str = Field("moderate", pattern="^(mild|moderate|severe)$")
    family_member_id: Optional[int] = None


class VaccinationCreateRequest(BaseModel):
    vaccine_name: str = Field(..., min_length=2, max_length=200)
    dose_label: Optional[str] = Field(None, max_length=100)
    administered_date: str = Field(..., min_length=8, max_length=30)
    next_due_date: Optional[str] = Field(None, max_length=30)
    facility_name: Optional[str] = Field(None, max_length=200)
    family_member_id: Optional[int] = None


class ReportAnalyzeRequest(BaseModel):
    document_id: Optional[int] = None
    raw_text: Optional[str] = None
    report_title: Optional[str] = None
    report_date: Optional[str] = None
    lab_name: Optional[str] = None
    language: str = "English"
    family_member_id: Optional[int] = None


class ReportCompareRequest(BaseModel):
    report_a_id: int
    report_b_id: int


class JournalCreateRequest(BaseModel):
    entry_date: str = Field(..., min_length=8, max_length=30)
    category: str = Field("observation", pattern="^(observation|symptom|question_for_doctor|wellness|measurement)$")
    title: str = Field(..., min_length=2, max_length=255)
    notes: str = Field(..., min_length=2, max_length=4000)
    vitals_json: Optional[str] = None
    family_member_id: Optional[int] = None


class JournalUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=255)
    notes: Optional[str] = Field(None, min_length=2, max_length=4000)
    category: Optional[str] = Field(None, pattern="^(observation|symptom|question_for_doctor|wellness|measurement)$")
    entry_date: Optional[str] = None


class PreventiveReminderCreateRequest(BaseModel):
    category: str = Field("checkup", pattern="^(vaccination|screening|checkup|preventive)$")
    title: str = Field(..., min_length=2, max_length=255)
    due_date: str = Field(..., min_length=8, max_length=30)
    notes: Optional[str] = None
    family_member_id: Optional[int] = None


class PreventiveReminderUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(upcoming|completed|dismissed)$")


class AppointmentLifecycleRequest(BaseModel):
    action: str = Field(..., pattern="^(request|reschedule|cancel)$")
    new_date: Optional[str] = None
    new_time: Optional[str] = None
    provider_name: Optional[str] = None
    notes: Optional[str] = None


class RecordShareCreateRequest(BaseModel):
    document_id: int
    recipient_email: str = Field(..., min_length=5, max_length=255)
    recipient_label: Optional[str] = Field(None, max_length=150)
    allow_download: bool = False
    expires_in_hours: int = Field(72, ge=1, le=720)
    consent_confirmed: bool = True


class EmergencyCardUpdateRequest(BaseModel):
    is_enabled: bool = True
    emergency_contact_name: Optional[str] = Field(None, max_length=150)
    emergency_contact_phone: Optional[str] = Field(None, max_length=40)
    blood_group: Optional[str] = Field(None, max_length=16)
    visible_allergies: List[str] = []
    visible_medications: List[str] = []
    essential_conditions: Optional[str] = Field(None, max_length=1000)
    emergency_notes: Optional[str] = Field(None, max_length=1000)


class PersonalAiCompanionRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1500)
    language: str = "English"
    include_personal_context: bool = True
    prepare_doctor_questions: bool = False
    family_member_id: Optional[int] = None


# =========================================================================
# 1. Dashboard Summary (Real Patient Data Only)
# =========================================================================
@router.get("/dashboard-summary")
def get_patient_dashboard_summary(
    family_member_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)

    doc_q = db.query(MedicalDocument).filter(
        MedicalDocument.patient_id == prof.id,
        MedicalDocument.deleted_at.is_(None),
    )
    if family_member_id is not None:
        doc_q = doc_q.filter(MedicalDocument.family_member_id == family_member_id)
    recent_docs = doc_q.order_by(MedicalDocument.created_at.desc()).limit(5).all()
    total_docs = doc_q.count()

    med_q = db.query(MedicationReminder).filter(
        MedicationReminder.user_id == prof.user_id,
        MedicationReminder.is_active.is_(True),
    )
    if family_member_id is not None:
        med_q = med_q.filter(MedicationReminder.family_member_id == family_member_id)
    active_meds = med_q.order_by(MedicationReminder.id.desc()).limit(6).all()

    today_str = datetime.now().strftime("%Y-%m-%d")
    taken_today = (
        db.query(func.count(MedicationReminderLog.id))
        .filter(
            MedicationReminderLog.user_id == prof.user_id,
            MedicationReminderLog.scheduled_date == today_str,
            MedicationReminderLog.action == "taken",
        )
        .scalar()
        or 0
    )

    appt_q = db.query(AppointmentReminder).filter(
        AppointmentReminder.user_id == prof.user_id,
        AppointmentReminder.status == "upcoming",
    )
    if family_member_id is not None:
        appt_q = appt_q.filter(AppointmentReminder.family_member_id == family_member_id)
    upcoming_appts = appt_q.order_by(AppointmentReminder.appointment_date.asc()).limit(4).all()

    prev_q = db.query(PreventiveCareReminder).filter(
        PreventiveCareReminder.patient_id == prof.id,
        PreventiveCareReminder.status == "upcoming",
    )
    if family_member_id is not None:
        prev_q = prev_q.filter(PreventiveCareReminder.family_member_id == family_member_id)
    upcoming_preventive = prev_q.order_by(PreventiveCareReminder.due_date.asc()).limit(4).all()

    family_profiles = (
        db.query(FamilyMember)
        .filter(FamilyMember.account_user_id == prof.user_id, FamilyMember.is_active.is_(True))
        .all()
    )

    notifications = (
        db.query(SystemNotification)
        .filter(
            SystemNotification.delivery_status == "sent",
            or_(
                SystemNotification.target_role.is_(None),
                SystemNotification.target_role == current_user.role,
                SystemNotification.target_user_id == current_user.id,
            ),
        )
        .order_by(SystemNotification.created_at.desc())
        .limit(5)
        .all()
    )

    allergies_count = db.query(func.count(PatientAllergyRecord.id)).filter(
        PatientAllergyRecord.patient_id == prof.id, PatientAllergyRecord.is_active.is_(True)
    ).scalar() or 0
    reports_count = db.query(func.count(StructuredLabReport.id)).filter(StructuredLabReport.patient_id == prof.id).scalar() or 0
    journal_count = db.query(func.count(HealthJournalEntry.id)).filter(
        HealthJournalEntry.patient_id == prof.id, HealthJournalEntry.is_deleted.is_(False)
    ).scalar() or 0

    return {
        "patient_id": prof.id,
        "full_name": prof.full_name,
        "counts": {
            "documents": int(total_docs),
            "active_medications": len(active_meds),
            "taken_today": int(taken_today),
            "upcoming_appointments": len(upcoming_appts),
            "allergies": int(allergies_count),
            "structured_reports": int(reports_count),
            "journal_entries": int(journal_count),
            "family_members": len(family_profiles),
        },
        "recent_documents": [
            {
                "id": d.id,
                "title": d.title,
                "document_type": d.document_type,
                "created_at": d.created_at,
            }
            for d in recent_docs
        ],
        "active_medications": [
            {
                "id": m.id,
                "medicine_name": m.medicine_name,
                "dose_text": m.dose_text,
                "frequency_label": m.frequency_label,
                "schedule_times": json.loads(m.schedule_times_json or '["08:00"]'),
            }
            for m in active_meds
        ],
        "upcoming_appointments": [
            {
                "id": a.id,
                "title": a.title,
                "appointment_date": a.appointment_date,
                "appointment_time": a.appointment_time,
                "location_or_facility": a.location_or_facility,
                "request_status": getattr(a, "request_status", "reminder_only"),
            }
            for a in upcoming_appts
        ],
        "upcoming_preventive": [
            {"id": p.id, "title": p.title, "category": p.category, "due_date": p.due_date}
            for p in upcoming_preventive
        ],
        "notifications": [
            {"id": n.id, "title": n.title, "message": n.message, "created_at": n.created_at}
            for n in notifications
        ],
    }


# =========================================================================
# 2. Personal Health Vault (Docs, Allergies, Vaccinations, Prescriptions)
# =========================================================================
@router.get("/vault")
def get_personal_health_vault(
    family_member_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    patient_id: Optional[int] = Query(None),
    request: Request = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user, patient_id=patient_id, request=request)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)

    doc_q = db.query(MedicalDocument).filter(
        MedicalDocument.patient_id == prof.id,
        MedicalDocument.deleted_at.is_(None),
    )
    if family_member_id is not None:
        doc_q = doc_q.filter(MedicalDocument.family_member_id == family_member_id)
    if category and category != "all":
        doc_q = doc_q.filter(MedicalDocument.document_type == category)
    if search and search.strip():
        like = f"%{search.strip()}%"
        doc_q = doc_q.filter(or_(MedicalDocument.title.ilike(like), MedicalDocument.original_filename.ilike(like)))
    docs = doc_q.order_by(MedicalDocument.created_at.desc()).all()

    allergy_q = db.query(PatientAllergyRecord).filter(
        PatientAllergyRecord.patient_id == prof.id, PatientAllergyRecord.is_active.is_(True)
    )
    vacc_q = db.query(PatientVaccinationRecord).filter(PatientVaccinationRecord.patient_id == prof.id)
    if family_member_id is not None:
        allergy_q = allergy_q.filter(PatientAllergyRecord.family_member_id == family_member_id)
        vacc_q = vacc_q.filter(PatientVaccinationRecord.family_member_id == family_member_id)

    allergies = allergy_q.order_by(PatientAllergyRecord.created_at.desc()).all()
    vaccinations = vacc_q.order_by(PatientVaccinationRecord.administered_date.desc()).all()
    prescriptions = db.query(Prescription).filter(Prescription.patient_id == prof.id).order_by(Prescription.created_at.desc()).limit(25).all()
    records = db.query(MedicalRecord).filter(MedicalRecord.patient_id == prof.id).order_by(MedicalRecord.created_at.desc()).limit(25).all()
    storage_name, storage_ok, storage_summary = get_storage_status()

    return {
        "patient_id": prof.id,
        "storage": {"backend": storage_name, "persistent_configured": storage_ok, "summary": storage_summary},
        "documents": [
            {
                "id": d.id,
                "document_type": d.document_type,
                "title": d.title,
                "original_filename": d.original_filename,
                "file_size": d.file_size,
                "mime_type": d.mime_type,
                "storage_backend": d.storage_backend,
                "retention_until": d.retention_until,
                "family_member_id": d.family_member_id,
                "created_at": d.created_at,
            }
            for d in docs
        ],
        "allergies": [
            {
                "id": a.id,
                "allergen": a.allergen,
                "reaction": a.reaction,
                "severity": a.severity,
                "source_type": a.source_type,
                "created_at": a.created_at,
            }
            for a in allergies
        ],
        "vaccinations": [
            {
                "id": v.id,
                "vaccine_name": v.vaccine_name,
                "dose_label": v.dose_label,
                "administered_date": v.administered_date,
                "next_due_date": v.next_due_date,
                "facility_name": v.facility_name,
                "source_type": v.source_type,
            }
            for v in vaccinations
        ],
        "prescriptions": [
            {
                "id": p.id,
                "doctor_name": p.doctor_name,
                "facility_name": p.facility_name,
                "prescription_date": p.prescription_date,
                "diagnosis": p.diagnosis,
                "medications_text": p.medications_text,
                "dosage_instructions": p.dosage_instructions,
            }
            for p in prescriptions
        ],
        "medical_history": [
            {
                "id": r.id,
                "record_type": r.record_type,
                "diagnosis_summary": r.diagnosis_summary,
                "vital_signs": r.vital_signs,
                "record_date": r.record_date,
            }
            for r in records
        ],
    }


@router.post("/allergies", status_code=status.HTTP_201_CREATED)
def add_allergy(
    payload: AllergyCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    _validate_family_ownership(db, prof.user_id, payload.family_member_id)
    row = PatientAllergyRecord(
        patient_id=prof.id,
        family_member_id=payload.family_member_id,
        allergen=payload.allergen.strip(),
        reaction=payload.reaction.strip() if payload.reaction else None,
        severity=payload.severity,
        source_type="patient_entered",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "allergen": row.allergen, "severity": row.severity, "source_type": row.source_type}


@router.delete("/allergies/{allergy_id}")
def delete_allergy(
    allergy_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    row = db.query(PatientAllergyRecord).filter(PatientAllergyRecord.id == allergy_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Allergy record not found.")
    if row.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Unauthorized access.")
    row.is_active = False
    db.commit()
    return {"deleted": True, "id": allergy_id}


@router.post("/vaccinations", status_code=status.HTTP_201_CREATED)
def add_vaccination(
    payload: VaccinationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    _validate_family_ownership(db, prof.user_id, payload.family_member_id)
    row = PatientVaccinationRecord(
        patient_id=prof.id,
        family_member_id=payload.family_member_id,
        vaccine_name=payload.vaccine_name.strip(),
        dose_label=payload.dose_label.strip() if payload.dose_label else None,
        administered_date=payload.administered_date.strip(),
        next_due_date=payload.next_due_date.strip() if payload.next_due_date else None,
        facility_name=payload.facility_name.strip() if payload.facility_name else None,
        source_type="patient_entered",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "vaccine_name": row.vaccine_name, "administered_date": row.administered_date}


@router.delete("/vaccinations/{vacc_id}")
def delete_vaccination(
    vacc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    row = db.query(PatientVaccinationRecord).filter(PatientVaccinationRecord.id == vacc_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Vaccination record not found.")
    if row.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Unauthorized access.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": vacc_id}


# =========================================================================
# 3. Smart Health Timeline (Chronological + Provenance Tags)
# =========================================================================
@router.get("/timeline")
def get_smart_health_timeline(
    family_member_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    patient_id: Optional[int] = Query(None),
    request: Request = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user, patient_id=patient_id, request=request)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)

    events: List[Dict[str, Any]] = []

    doc_q = db.query(MedicalDocument).filter(MedicalDocument.patient_id == prof.id, MedicalDocument.deleted_at.is_(None))
    if family_member_id is not None:
        doc_q = doc_q.filter(MedicalDocument.family_member_id == family_member_id)
    for d in doc_q.all():
        date_str = d.created_at.strftime("%Y-%m-%d") if d.created_at else datetime.now().strftime("%Y-%m-%d")
        events.append({
            "id": f"doc-{d.id}",
            "date": date_str,
            "category": "document",
            "title": d.title,
            "summary": f"{d.document_type.replace('_', ' ').title()} ({d.original_filename})",
            "provenance": "patient_entered" if d.uploaded_by_id == prof.user_id else "clinician_verified",
        })

    rep_q = db.query(StructuredLabReport).filter(StructuredLabReport.patient_id == prof.id)
    if family_member_id is not None:
        rep_q = rep_q.filter(StructuredLabReport.family_member_id == family_member_id)
    for r in rep_q.all():
        events.append({
            "id": f"lab-{r.id}",
            "date": r.report_date,
            "category": "lab_report",
            "title": r.report_title,
            "summary": r.ai_summary or "Structured lab extraction",
            "provenance": r.source_type,
        })

    for p in db.query(Prescription).filter(Prescription.patient_id == prof.id).all():
        events.append({
            "id": f"rx-{p.id}",
            "date": p.prescription_date,
            "category": "prescription",
            "title": f"Prescription — {p.diagnosis}",
            "summary": f"{p.medications_text} (Dr. {p.doctor_name})",
            "provenance": "clinician_verified",
        })

    rec_q = db.query(MedicalRecord).filter(MedicalRecord.patient_id == prof.id)
    if family_member_id is not None:
        rec_q = rec_q.filter(MedicalRecord.family_member_id == family_member_id)
    for m in rec_q.all():
        events.append({
            "id": f"rec-{m.id}",
            "date": m.record_date,
            "category": "measurement" if m.vital_signs else "clinical_record",
            "title": m.diagnosis_summary,
            "summary": m.vital_signs or m.symptoms,
            "provenance": "clinician_verified",
        })

    j_q = db.query(HealthJournalEntry).filter(HealthJournalEntry.patient_id == prof.id, HealthJournalEntry.is_deleted.is_(False))
    if family_member_id is not None:
        j_q = j_q.filter(HealthJournalEntry.family_member_id == family_member_id)
    for j in j_q.all():
        events.append({
            "id": f"journal-{j.id}",
            "date": j.entry_date,
            "category": "journal",
            "title": j.title,
            "summary": j.notes[:180],
            "provenance": "patient_entered",
        })

    appt_q = db.query(AppointmentReminder).filter(AppointmentReminder.user_id == prof.user_id)
    if family_member_id is not None:
        appt_q = appt_q.filter(AppointmentReminder.family_member_id == family_member_id)
    for a in appt_q.all():
        events.append({
            "id": f"appt-{a.id}",
            "date": a.appointment_date,
            "category": "appointment",
            "title": a.title,
            "summary": f"{a.appointment_type} at {a.appointment_time} ({a.status})",
            "provenance": "patient_entered",
        })

    # Medication adherence logs
    med_logs = (
        db.query(MedicationReminderLog, MedicationReminder.medicine_name)
        .join(MedicationReminder, MedicationReminder.id == MedicationReminderLog.reminder_id)
        .filter(MedicationReminderLog.user_id == prof.user_id)
        .order_by(MedicationReminderLog.acted_at.desc())
        .limit(20)
        .all()
    )
    for log_row, med_name in med_logs:
        events.append({
            "id": f"medlog-{log_row.id}",
            "date": log_row.scheduled_date,
            "category": "medication",
            "title": f"{med_name} ({log_row.action})",
            "summary": f"Dose logged at {log_row.scheduled_time}",
            "provenance": "patient_entered",
        })

    filtered = []
    for ev in events:
        if category and category != "all" and ev["category"] != category:
            continue
        if start_date and ev["date"] < start_date:
            continue
        if end_date and ev["date"] > end_date:
            continue
        filtered.append(ev)

    filtered.sort(key=lambda x: x["date"], reverse=True)
    return {"patient_id": prof.id, "total": len(filtered), "events": filtered}


# =========================================================================
# 4. Advanced Lab Report Intelligence & Side-by-Side Comparison
# =========================================================================
@router.get("/reports")
def list_structured_reports(
    family_member_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)
    q = db.query(StructuredLabReport).filter(StructuredLabReport.patient_id == prof.id)
    if family_member_id is not None:
        q = q.filter(StructuredLabReport.family_member_id == family_member_id)
    rows = q.order_by(StructuredLabReport.report_date.desc(), StructuredLabReport.id.desc()).all()
    return [
        {
            "id": r.id,
            "document_id": r.document_id,
            "report_title": r.report_title,
            "report_date": r.report_date,
            "lab_name": r.lab_name,
            "extraction_confidence": r.extraction_confidence,
            "uncertainty_note": r.uncertainty_note,
            "observations": json.loads(r.observations_json or "[]"),
            "ai_summary": r.ai_summary,
            "source_type": r.source_type,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/reports/analyze", status_code=status.HTTP_201_CREATED)
def analyze_medical_report(
    payload: ReportAnalyzeRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    _validate_family_ownership(db, prof.user_id, payload.family_member_id)

    raw_text = (payload.raw_text or "").strip()
    ocr_conf = 0.92
    doc_title = payload.report_title

    if payload.document_id is not None:
        doc = db.query(MedicalDocument).filter(
            MedicalDocument.id == payload.document_id,
            MedicalDocument.deleted_at.is_(None),
        ).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Medical document not found.")
        if doc.patient_id != prof.id:
            raise HTTPException(status_code=403, detail="Unauthorized access to medical document.")
        doc_title = doc_title or doc.title
        if not raw_text:
            file_bytes = read_stored_file_bytes(
                doc.file_path,
                storage_backend=getattr(doc, "storage_backend", "local") or "local",
                storage_key=getattr(doc, "storage_key", None),
            )
            suffix = os.path.splitext(doc.original_filename or ".pdf")[1] or ".pdf"
            fd, tmp = tempfile.mkstemp(suffix=suffix)
            try:
                with os.fdopen(fd, "wb") as f:
                    f.write(file_bytes)
                extracted, _, conf = extract_text_from_file(tmp, doc.mime_type)
                raw_text = extracted or ""
                ocr_conf = conf or 0.7
            finally:
                if os.path.exists(tmp):
                    os.remove(tmp)

    parsed = extract_structured_lab_observations(
        raw_text,
        ocr_confidence=ocr_conf,
        language=payload.language,
    )
    report = StructuredLabReport(
        patient_id=prof.id,
        family_member_id=payload.family_member_id,
        document_id=payload.document_id,
        report_title=(doc_title or "Lab Report Analysis").strip(),
        report_date=(payload.report_date or datetime.now().strftime("%Y-%m-%d")),
        lab_name=payload.lab_name,
        extraction_confidence=parsed["extraction_confidence"],
        uncertainty_note=parsed["uncertainty_note"],
        observations_json=json.dumps(parsed["observations"], ensure_ascii=False),
        ai_summary=parsed["ai_summary"],
        source_type="ai_extracted",
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    log_activity(db, current_user.id, "LAB_REPORT_ANALYZED", "structured_lab_report", str(report.id), f"Extracted {len(parsed['observations'])} values")
    return {
        "id": report.id,
        "document_id": report.document_id,
        "report_title": report.report_title,
        "report_date": report.report_date,
        "extraction_confidence": report.extraction_confidence,
        "uncertainty_note": report.uncertainty_note,
        "observations": parsed["observations"],
        "ai_summary": report.ai_summary,
        "source_type": report.source_type,
    }


@router.post("/reports/compare")
def compare_two_reports(
    payload: ReportCompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    rep_a = db.query(StructuredLabReport).filter(StructuredLabReport.id == payload.report_a_id).first()
    rep_b = db.query(StructuredLabReport).filter(StructuredLabReport.id == payload.report_b_id).first()
    if not rep_a or not rep_b:
        raise HTTPException(status_code=404, detail="One or both reports were not found.")
    if rep_a.patient_id != prof.id or rep_b.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Unauthorized: cannot compare another patient's medical reports.")

    obs_a = json.loads(rep_a.observations_json or "[]")
    obs_b = json.loads(rep_b.observations_json or "[]")
    return compare_lab_reports(
        obs_a,
        obs_b,
        f"{rep_a.report_title} ({rep_a.report_date})",
        f"{rep_b.report_title} ({rep_b.report_date})",
    )


# =========================================================================
# 5. Medication Adherence Overview (Never Alters Prescribed Doses)
# =========================================================================
@router.get("/medications/overview")
def get_medication_adherence_overview(
    family_member_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    q = db.query(MedicationReminder).filter(MedicationReminder.user_id == prof.user_id)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)
        q = q.filter(MedicationReminder.family_member_id == family_member_id)
    reminders = q.order_by(MedicationReminder.is_active.desc(), MedicationReminder.id.desc()).all()

    logs = db.query(MedicationReminderLog).filter(MedicationReminderLog.user_id == prof.user_id).all()
    taken = sum(1 for l in logs if l.action == "taken")
    skipped = sum(1 for l in logs if l.action == "skipped")
    dismissed = sum(1 for l in logs if l.action == "dismissed")
    total_actions = taken + skipped + dismissed
    adherence_pct = round((taken / total_actions) * 100.0, 1) if total_actions else None

    today_str = datetime.now().strftime("%Y-%m-%d")
    ending_soon = [
        {
            "id": r.id,
            "medicine_name": r.medicine_name,
            "end_date": r.end_date,
        }
        for r in reminders
        if r.is_active and r.end_date and r.end_date >= today_str
    ][:5]

    return {
        "active_count": sum(1 for r in reminders if r.is_active),
        "history_count": sum(1 for r in reminders if not r.is_active),
        "taken_count": taken,
        "skipped_count": skipped,
        "dismissed_count": dismissed,
        "adherence_rate_pct": adherence_pct,
        "refill_check_list": ending_soon,
        "safety_note": "Medication schedules strictly reflect entered or prescribed instructions and never adjust doses.",
    }


# =========================================================================
# 6. Secure Controlled Record Sharing & Access Logs
# =========================================================================
@router.get("/sharing/grants")
def list_my_share_grants(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    grants = (
        db.query(RecordShareGrant)
        .filter(RecordShareGrant.owner_user_id == prof.user_id)
        .order_by(RecordShareGrant.created_at.desc())
        .all()
    )
    now = datetime.now(timezone.utc)
    return [
        {
            "id": g.id,
            "document_id": g.document_id,
            "recipient_email": g.recipient_email,
            "recipient_label": g.recipient_label,
            "allow_download": g.allow_download,
            "expires_at": g.expires_at,
            "revoked_at": g.revoked_at,
            "is_currently_valid": bool(g.revoked_at is None and (_as_utc(g.expires_at) > now)),
            "access_count": g.access_count,
            "last_accessed_at": g.last_accessed_at,
            "access_logs": [
                {"action": l.action, "accessed_at": l.accessed_at, "accessed_by_user_id": l.accessed_by_user_id}
                for l in g.access_logs[-10:]
            ],
        }
        for g in grants
    ]


@router.post("/sharing/grants", status_code=status.HTTP_201_CREATED)
def create_share_grant(
    payload: RecordShareCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.consent_confirmed:
        raise HTTPException(status_code=400, detail="Explicit patient consent confirmation is required to share a document.")
    prof = _resolve_patient_scope(db, current_user)
    doc = db.query(MedicalDocument).filter(
        MedicalDocument.id == payload.document_id,
        MedicalDocument.deleted_at.is_(None),
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Medical document not found.")
    if doc.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Cannot share a document you do not own.")

    clean_email = payload.recipient_email.strip().lower()
    if clean_email == current_user.email.lower():
        raise HTTPException(status_code=400, detail="Specify another authorized recipient email.")

    recipient_user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=payload.expires_in_hours)

    grant = RecordShareGrant(
        owner_user_id=prof.user_id,
        patient_id=prof.id,
        document_id=doc.id,
        recipient_user_id=recipient_user.id if recipient_user else None,
        recipient_email=clean_email,
        recipient_label=payload.recipient_label.strip() if payload.recipient_label else None,
        allow_download=payload.allow_download,
        consent_recorded=True,
        expires_at=expires_at,
    )
    db.add(grant)
    db.commit()
    db.refresh(grant)

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="RECORD_SHARE_GRANTED",
        category="patient_phi",
        resource_type="record_share_grant",
        resource_id=str(grant.id),
        details=f"Shared doc #{doc.id} with {clean_email} until {expires_at.isoformat()}",
        ip_address=request.client.host if request.client else None,
    )
    return {
        "id": grant.id,
        "document_id": grant.document_id,
        "recipient_email": grant.recipient_email,
        "allow_download": grant.allow_download,
        "expires_at": grant.expires_at,
    }


@router.post("/sharing/grants/{grant_id}/revoke")
def revoke_share_grant(
    grant_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    grant = db.query(RecordShareGrant).filter(RecordShareGrant.id == grant_id).first()
    if not grant:
        raise HTTPException(status_code=404, detail="Share grant not found.")
    if grant.owner_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the record owner may revoke sharing permission.")
    grant.revoked_at = datetime.now(timezone.utc)
    db.commit()

    record_audit_event(
        db,
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        action="RECORD_SHARE_REVOKED",
        category="patient_phi",
        resource_type="record_share_grant",
        resource_id=str(grant.id),
        details=f"Revoked share grant #{grant.id}",
        ip_address=request.client.host if request.client else None,
    )
    return {"revoked": True, "grant_id": grant_id}


@router.get("/sharing/shared-with-me")
def list_documents_shared_with_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    grants = (
        db.query(RecordShareGrant)
        .filter(
            RecordShareGrant.revoked_at.is_(None),
            or_(
                RecordShareGrant.recipient_user_id == current_user.id,
                func.lower(RecordShareGrant.recipient_email) == current_user.email.lower(),
            ),
        )
        .order_by(RecordShareGrant.created_at.desc())
        .all()
    )
    items = []
    for g in grants:
        if _as_utc(g.expires_at) <= now:
            continue
        doc = db.query(MedicalDocument).filter(MedicalDocument.id == g.document_id, MedicalDocument.deleted_at.is_(None)).first()
        if not doc:
            continue
        items.append({
            "grant_id": g.id,
            "document_id": doc.id,
            "title": doc.title,
            "document_type": doc.document_type,
            "allow_download": g.allow_download,
            "expires_at": g.expires_at,
        })
    return items


def _authorize_shared_grant(db: Session, grant_id: int, current_user: User, is_download: bool, request: Optional[Request]):
    grant = db.query(RecordShareGrant).filter(RecordShareGrant.id == grant_id).first()
    if not grant:
        raise HTTPException(status_code=404, detail="Shared record access grant not found.")

    is_recipient = (grant.recipient_user_id == current_user.id) or (grant.recipient_email.lower() == current_user.email.lower())
    if not is_recipient:
        raise HTTPException(status_code=403, detail="Unauthorized: you are not the designated recipient for this shared record.")

    now = datetime.now(timezone.utc)
    if grant.revoked_at is not None or _as_utc(grant.expires_at) <= now:
        raise HTTPException(status_code=403, detail="This shared access grant has expired or been revoked.")

    if is_download and not grant.allow_download:
        db.add(RecordShareAccessLog(grant_id=grant.id, accessed_by_user_id=current_user.id, action="denied", ip_address=request.client.host if request and request.client else None))
        db.commit()
        raise HTTPException(status_code=403, detail="Downloads are disabled for this view-only shared record.")

    doc = db.query(MedicalDocument).filter(MedicalDocument.id == grant.document_id, MedicalDocument.deleted_at.is_(None)).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document no longer exists.")

    grant.access_count = (grant.access_count or 0) + 1
    grant.last_accessed_at = now
    db.add(
        RecordShareAccessLog(
            grant_id=grant.id,
            accessed_by_user_id=current_user.id,
            action="download" if is_download else "view",
            ip_address=request.client.host if request and request.client else None,
        )
    )
    db.commit()
    return doc


@router.get("/sharing/shared-documents/{grant_id}/view")
def view_shared_document(
    grant_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _authorize_shared_grant(db, grant_id, current_user, is_download=False, request=request)
    return {
        "grant_id": grant_id,
        "document_id": doc.id,
        "title": doc.title,
        "document_type": doc.document_type,
        "original_filename": doc.original_filename,
        "mime_type": doc.mime_type,
        "view_only": True,
    }


@router.get("/sharing/shared-documents/{grant_id}/download")
def download_shared_document(
    grant_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = _authorize_shared_grant(db, grant_id, current_user, is_download=True, request=request)
    content = read_stored_file_bytes(
        doc.file_path,
        storage_backend=getattr(doc, "storage_backend", "local") or "local",
        storage_key=getattr(doc, "storage_key", None),
    )
    return Response(
        content=content,
        media_type=doc.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{doc.original_filename}"'},
    )


# =========================================================================
# 7. Health Journal
# =========================================================================
@router.get("/journal")
def list_journal_entries(
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    family_member_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)
    q = db.query(HealthJournalEntry).filter(
        HealthJournalEntry.patient_id == prof.id,
        HealthJournalEntry.is_deleted.is_(False),
    )
    if family_member_id is not None:
        q = q.filter(HealthJournalEntry.family_member_id == family_member_id)
    if category and category != "all":
        q = q.filter(HealthJournalEntry.category == category)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(or_(HealthJournalEntry.title.ilike(like), HealthJournalEntry.notes.ilike(like)))
    rows = q.order_by(HealthJournalEntry.entry_date.desc(), HealthJournalEntry.id.desc()).all()
    return [
        {
            "id": j.id,
            "entry_date": j.entry_date,
            "category": j.category,
            "title": j.title,
            "notes": j.notes,
            "vitals_json": j.vitals_json,
            "source_type": j.source_type,
            "created_at": j.created_at,
        }
        for j in rows
    ]


@router.post("/journal", status_code=status.HTTP_201_CREATED)
def create_journal_entry(
    payload: JournalCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    _validate_family_ownership(db, prof.user_id, payload.family_member_id)
    row = HealthJournalEntry(
        user_id=prof.user_id,
        patient_id=prof.id,
        family_member_id=payload.family_member_id,
        entry_date=payload.entry_date.strip(),
        category=payload.category,
        title=payload.title.strip(),
        notes=payload.notes.strip(),
        vitals_json=payload.vitals_json,
        source_type="patient_self_reported",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "title": row.title, "entry_date": row.entry_date, "source_type": row.source_type}


@router.put("/journal/{entry_id}")
def update_journal_entry(
    entry_id: int,
    payload: JournalUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    row = db.query(HealthJournalEntry).filter(HealthJournalEntry.id == entry_id, HealthJournalEntry.is_deleted.is_(False)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Journal entry not found.")
    if row.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Unauthorized access.")
    if payload.title is not None:
        row.title = payload.title.strip()
    if payload.notes is not None:
        row.notes = payload.notes.strip()
    if payload.category is not None:
        row.category = payload.category
    if payload.entry_date is not None:
        row.entry_date = payload.entry_date
    db.commit()
    return {"id": row.id, "title": row.title, "entry_date": row.entry_date}


@router.delete("/journal/{entry_id}")
def delete_journal_entry(
    entry_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    row = db.query(HealthJournalEntry).filter(HealthJournalEntry.id == entry_id, HealthJournalEntry.is_deleted.is_(False)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Journal entry not found.")
    if row.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Unauthorized access.")
    row.is_deleted = True
    db.commit()
    return {"deleted": True, "id": entry_id}


# =========================================================================
# 8. Preventive Care Calendar & Appointment Request/Reschedule/Cancel
# =========================================================================
@router.get("/calendar")
def get_preventive_care_calendar(
    family_member_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    if family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, family_member_id)

    prev_q = db.query(PreventiveCareReminder).filter(PreventiveCareReminder.patient_id == prof.id)
    if family_member_id is not None:
        prev_q = prev_q.filter(PreventiveCareReminder.family_member_id == family_member_id)
    preventive = prev_q.order_by(PreventiveCareReminder.due_date.asc()).all()

    vacc_due = (
        db.query(PatientVaccinationRecord)
        .filter(PatientVaccinationRecord.patient_id == prof.id, PatientVaccinationRecord.next_due_date.isnot(None))
        .all()
    )
    appts = db.query(AppointmentReminder).filter(AppointmentReminder.user_id == prof.user_id).order_by(AppointmentReminder.appointment_date.asc()).all()

    return {
        "preventive_reminders": [
            {
                "id": p.id,
                "category": p.category,
                "title": p.title,
                "due_date": p.due_date,
                "notes": p.notes,
                "status": p.status,
                "advisory_note": p.advisory_note,
            }
            for p in preventive
        ],
        "vaccination_due": [
            {"id": v.id, "vaccine_name": v.vaccine_name, "next_due_date": v.next_due_date, "dose_label": v.dose_label}
            for v in vacc_due
        ],
        "appointments": [
            {
                "id": a.id,
                "title": a.title,
                "appointment_type": a.appointment_type,
                "appointment_date": a.appointment_date,
                "appointment_time": a.appointment_time,
                "location_or_facility": a.location_or_facility,
                "provider_name": getattr(a, "provider_name", None),
                "status": a.status,
                "request_status": getattr(a, "request_status", "reminder_only"),
            }
            for a in appts
        ],
        "clinical_disclaimer": "Preventive and vaccination reminders are organizational aids; confirm individual vaccine/screening appropriateness with a doctor or ANM/ASHA.",
    }


@router.post("/preventive-reminders", status_code=status.HTTP_201_CREATED)
def create_preventive_reminder(
    payload: PreventiveReminderCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    _validate_family_ownership(db, prof.user_id, payload.family_member_id)
    row = PreventiveCareReminder(
        user_id=prof.user_id,
        patient_id=prof.id,
        family_member_id=payload.family_member_id,
        category=payload.category,
        title=payload.title.strip(),
        due_date=payload.due_date.strip(),
        notes=payload.notes.strip() if payload.notes else None,
        status="upcoming",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "title": row.title, "due_date": row.due_date, "status": row.status}


@router.patch("/preventive-reminders/{reminder_id}")
def update_preventive_reminder_status(
    reminder_id: int,
    payload: PreventiveReminderUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    row = db.query(PreventiveCareReminder).filter(PreventiveCareReminder.id == reminder_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Preventive reminder not found.")
    if row.patient_id != prof.id:
        raise HTTPException(status_code=403, detail="Unauthorized access.")
    row.status = payload.status
    db.commit()
    return {"id": row.id, "status": row.status}


@router.patch("/appointments/{appointment_id}/request-action")
def manage_appointment_request(
    appointment_id: int,
    payload: AppointmentLifecycleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = db.query(AppointmentReminder).filter(AppointmentReminder.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment reminder not found.")
    if appt.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized access to appointment.")

    if payload.action == "request":
        appt.request_status = "requested"
        if payload.provider_name:
            appt.provider_name = payload.provider_name.strip()
    elif payload.action == "reschedule":
        appt.request_status = "reschedule_requested"
        if payload.new_date:
            appt.appointment_date = payload.new_date
        if payload.new_time:
            appt.appointment_time = payload.new_time
    elif payload.action == "cancel":
        appt.request_status = "cancel_requested"
        appt.status = "cancelled"

    if payload.notes:
        appt.notes = payload.notes.strip()
    db.commit()
    db.refresh(appt)
    return {
        "id": appt.id,
        "status": appt.status,
        "request_status": appt.request_status,
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "notice": "Request recorded locally. Confirm actual clinic slot directly with your PHC or healthcare provider.",
    }


# =========================================================================
# 9. Privacy-Preserving Emergency Health Card
# =========================================================================
@router.get("/emergency-card")
def get_emergency_health_card(
    patient_id: Optional[int] = Query(None),
    request: Request = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user, patient_id=patient_id, request=request)
    card = db.query(EmergencyHealthCard).filter(EmergencyHealthCard.patient_id == prof.id).first()
    if not card:
        return {
            "configured": False,
            "is_enabled": True,
            "emergency_contact_name": "",
            "emergency_contact_phone": prof.emergency_contact or "",
            "blood_group": prof.blood_group or "",
            "visible_allergies": [],
            "visible_medications": [],
            "essential_conditions": "",
            "emergency_notes": "",
            "privacy_notice": "Accessible only when signed in or via explicit healthcare worker consent. No public URL is exposed.",
        }
    return {
        "configured": True,
        "is_enabled": card.is_enabled,
        "emergency_contact_name": card.emergency_contact_name,
        "emergency_contact_phone": card.emergency_contact_phone,
        "blood_group": card.blood_group,
        "visible_allergies": json.loads(card.visible_allergies_json or "[]"),
        "visible_medications": json.loads(card.visible_medications_json or "[]"),
        "essential_conditions": card.essential_conditions,
        "emergency_notes": card.emergency_notes,
        "privacy_notice": "Accessible only when signed in or via explicit healthcare worker consent. No public URL is exposed.",
    }


@router.put("/emergency-card")
def update_emergency_health_card(
    payload: EmergencyCardUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    card = db.query(EmergencyHealthCard).filter(EmergencyHealthCard.patient_id == prof.id).first()
    if not card:
        card = EmergencyHealthCard(user_id=prof.user_id, patient_id=prof.id)
        db.add(card)

    card.is_enabled = payload.is_enabled
    card.emergency_contact_name = payload.emergency_contact_name
    card.emergency_contact_phone = payload.emergency_contact_phone
    card.blood_group = payload.blood_group
    card.visible_allergies_json = json.dumps(payload.visible_allergies)
    card.visible_medications_json = json.dumps(payload.visible_medications)
    card.essential_conditions = payload.essential_conditions
    card.emergency_notes = payload.emergency_notes
    db.commit()
    return {"saved": True, "is_enabled": card.is_enabled}


# =========================================================================
# 10. Consent-Based Personal AI Health Companion (Strictly Scoped Context)
# =========================================================================
@router.post("/sevak/personal-assist")
def personal_sevak_assist(
    payload: PersonalAiCompanionRequest,
    current_user: User = Depends(enforce_ai_rate_limit),
    db: Session = Depends(get_db),
):
    prof = _resolve_patient_scope(db, current_user)
    if payload.family_member_id is not None:
        _validate_family_ownership(db, prof.user_id, payload.family_member_id)

    verified_context_summary: List[str] = []
    if payload.include_personal_context:
        allergies = db.query(PatientAllergyRecord).filter(
            PatientAllergyRecord.patient_id == prof.id, PatientAllergyRecord.is_active.is_(True)
        ).all()
        if allergies:
            verified_context_summary.append("Patient Allergies: " + ", ".join(a.allergen for a in allergies[:5]))

        meds = db.query(MedicationReminder).filter(
            MedicationReminder.user_id == prof.user_id, MedicationReminder.is_active.is_(True)
        ).all()
        if meds:
            verified_context_summary.append("Active Medications: " + ", ".join(f"{m.medicine_name} ({m.dose_text})" for m in meds[:5]))

        latest_rep = db.query(StructuredLabReport).filter(
            StructuredLabReport.patient_id == prof.id
        ).order_by(StructuredLabReport.id.desc()).first()
        if latest_rep:
            verified_context_summary.append(f"Latest Lab Report ({latest_rep.report_date}): {latest_rep.report_title}")

    prompt_msg = payload.question.strip()
    if payload.prepare_doctor_questions:
        prompt_msg = f"Help prepare simple questions for my upcoming doctor visit regarding: {prompt_msg}"
    if verified_context_summary:
        prompt_msg = f"{prompt_msg}\n[Authorized Patient Context Only: {'; '.join(verified_context_summary)}]"

    ai_reply = OpenAIService.sevak_assist(message=prompt_msg, language=payload.language, history=[])
    return {
        "context_used": payload.include_personal_context,
        "verified_facts_referenced": verified_context_summary,
        "ai_generated_guidance": ai_reply,
        "attribution_notice": "Verified profile facts are listed separately from AI-generated informational guidance. Not a diagnosis or prescription.",
    }
