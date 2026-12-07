from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin, require_worker_or_admin
from app.database.session import get_db
from app.models.document import MedicalDocument
from app.models.medical_record import MedicalRecord
from app.models.milestone3 import WorkerFollowUpNote, WorkerPatientAssignment
from app.models.patient import PatientProfile
from app.models.user import User, UserRole
from app.schemas.milestone3 import (
    AssignedPatientOverview,
    PatientConsentUpdate,
    WorkerAssignmentCreate,
    WorkerFollowUpCreate,
    WorkerFollowUpResponse,
)
from app.services.audit_service import log_activity

router = APIRouter(prefix="/asha", tags=["ASHA & Healthcare Worker Mode"])

STAFF_ROLES = {UserRole.HEALTHCARE_WORKER.value, "asha_worker", "health_worker", "doctor", "nurse"}


def _user_display_name(user: Optional[User], fallback: str = "Healthcare Worker") -> str:
    if not user:
        return fallback
    if user.worker_profile and user.worker_profile.full_name:
        return user.worker_profile.full_name
    if user.patient_profile and user.patient_profile.full_name:
        return user.patient_profile.full_name
    return user.email or fallback


def _verify_worker_patient_access(
    db: Session,
    current_user: User,
    patient_id: int,
    request: Optional[Request] = None,
) -> Optional[WorkerPatientAssignment]:
    """Enforce explicit patient assignment and granted consent for healthcare workers."""
    if current_user.role == UserRole.ADMIN.value:
        return None

    assignment = (
        db.query(WorkerPatientAssignment)
        .filter(
            WorkerPatientAssignment.worker_user_id == current_user.id,
            WorkerPatientAssignment.patient_id == patient_id,
            WorkerPatientAssignment.is_active.is_(True),
        )
        .first()
    )

    if not assignment or assignment.consent_status != "granted":
        reason = "no active assignment" if not assignment else f"consent status is '{assignment.consent_status}'"
        log_activity(
            db,
            user_id=current_user.id,
            action="ASHA_ACCESS_DENIED",
            resource_type="patient_profile",
            resource_id=patient_id,
            details=f"Blocked worker access to patient {patient_id}: {reason}",
            ip_address=request.client.host if request and request.client else None,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Access restricted: this patient has not been assigned to you with active consent. "
                "Ask the patient to grant consent in their profile or contact an administrator."
            ),
        )
    return assignment


@router.get("/patients", response_model=List[AssignedPatientOverview])
def list_assigned_patients(
    request: Request,
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_worker_or_admin),
):
    """Return ONLY patients assigned to the worker with granted consent (or all for admin)."""
    if current_user.role == UserRole.ADMIN.value:
        patients = db.query(PatientProfile).all()
        assignment_map: Dict[int, str] = {}
        for item in db.query(WorkerPatientAssignment).filter(WorkerPatientAssignment.is_active.is_(True)).all():
            if item.patient_id not in assignment_map or item.consent_status == "granted":
                assignment_map[item.patient_id] = item.consent_status
    else:
        assignments = (
            db.query(WorkerPatientAssignment)
            .filter(
                WorkerPatientAssignment.worker_user_id == current_user.id,
                WorkerPatientAssignment.is_active.is_(True),
                WorkerPatientAssignment.consent_status == "granted",
            )
            .all()
        )
        patient_ids = [a.patient_id for a in assignments]
        if not patient_ids:
            return []
        patients = db.query(PatientProfile).filter(PatientProfile.id.in_(patient_ids)).all()
        assignment_map = {a.patient_id: a.consent_status for a in assignments}

    results: List[AssignedPatientOverview] = []
    search_q = search.strip().lower() if search else ""

    for p in patients:
        full_name = p.full_name or f"Patient #{p.id}"
        if search_q:
            haystack = f"{full_name} {p.village} {p.district} {p.phone_number}".lower()
            if search_q not in haystack:
                continue

        docs_count = db.query(MedicalDocument).filter(MedicalDocument.patient_id == p.id).count()
        records_count = db.query(MedicalRecord).filter(MedicalRecord.patient_id == p.id).count()
        last_note = (
            db.query(WorkerFollowUpNote)
            .filter(WorkerFollowUpNote.patient_id == p.id)
            .order_by(WorkerFollowUpNote.visit_date.desc(), WorkerFollowUpNote.id.desc())
            .first()
        )
        results.append(
            AssignedPatientOverview(
                id=p.id,
                user_id=p.user_id,
                full_name=full_name,
                phone_number=p.phone_number,
                gender=p.gender,
                village=p.village,
                district=p.district,
                state=p.state,
                preferred_language=p.preferred_language,
                consent_status=assignment_map.get(p.id, "admin_access"),
                documents_count=docs_count,
                records_count=records_count,
                last_follow_up_date=last_note.visit_date if last_note else None,
            )
        )

    log_activity(
        db,
        user_id=current_user.id,
        action="ASHA_LIST_PATIENTS",
        resource_type="patient_profile",
        details=f"Listed {len(results)} assigned consented patients",
        ip_address=request.client.host if request.client else None,
    )
    return results


@router.get("/patients/{patient_id}/summary")
def get_assigned_patient_summary(
    patient_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_worker_or_admin),
) -> Dict[str, Any]:
    """Return scoped medical summary, documents, and follow-up notes for an assigned patient."""
    patient = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    assignment = _verify_worker_patient_access(db, current_user, patient_id, request=request)

    records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id == patient_id)
        .order_by(MedicalRecord.record_date.desc())
        .all()
    )
    documents = (
        db.query(MedicalDocument)
        .filter(MedicalDocument.patient_id == patient_id)
        .order_by(MedicalDocument.created_at.desc())
        .all()
    )
    notes = (
        db.query(WorkerFollowUpNote)
        .filter(WorkerFollowUpNote.patient_id == patient_id)
        .order_by(WorkerFollowUpNote.visit_date.desc(), WorkerFollowUpNote.id.desc())
        .all()
    )

    note_items: List[Dict[str, Any]] = []
    for n in notes:
        worker = db.query(User).filter(User.id == n.worker_user_id).first() if n.worker_user_id else None
        note_items.append(
            {
                "id": n.id,
                "worker_user_id": n.worker_user_id,
                "worker_name": _user_display_name(worker),
                "patient_id": n.patient_id,
                "visit_date": n.visit_date,
                "visit_type": n.visit_type,
                "vitals_summary": n.vitals_summary,
                "follow_up_notes": n.follow_up_notes,
                "next_visit_date": n.next_visit_date,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
        )

    log_activity(
        db,
        user_id=current_user.id,
        action="ASHA_VIEW_PATIENT_SUMMARY",
        resource_type="patient_profile",
        resource_id=patient_id,
        details=f"Viewed scoped summary for patient {patient_id}",
        ip_address=request.client.host if request.client else None,
    )

    return {
        "patient": {
            "id": patient.id,
            "user_id": patient.user_id,
            "full_name": patient.full_name,
            "phone_number": patient.phone_number,
            "gender": patient.gender,
            "blood_group": patient.blood_group,
            "village": patient.village,
            "district": patient.district,
            "state": patient.state,
            "preferred_language": patient.preferred_language,
            "consent_status": assignment.consent_status if assignment else "admin_access",
        },
        "medical_records": [
            {
                "id": r.id,
                "record_date": r.record_date,
                "record_type": r.record_type,
                "diagnosis_summary": r.diagnosis_summary,
                "symptoms": r.symptoms,
                "vital_signs": r.vital_signs,
                "clinical_notes": r.clinical_notes,
                "treatment_plan": r.treatment_plan,
            }
            for r in records
        ],
        "documents": [
            {
                "id": d.id,
                "title": d.title,
                "document_type": d.document_type,
                "description": d.description,
                "original_filename": d.original_filename,
                "mime_type": d.mime_type,
                "status": d.status,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in documents
        ],
        "follow_up_notes": note_items,
    }


@router.get("/follow-ups", response_model=List[WorkerFollowUpResponse])
def list_follow_up_notes(
    request: Request,
    patient_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_worker_or_admin),
):
    if patient_id is not None:
        _verify_worker_patient_access(db, current_user, patient_id, request=request)
        notes = (
            db.query(WorkerFollowUpNote)
            .filter(WorkerFollowUpNote.patient_id == patient_id)
            .order_by(WorkerFollowUpNote.visit_date.desc(), WorkerFollowUpNote.id.desc())
            .all()
        )
    elif current_user.role == UserRole.ADMIN.value:
        notes = (
            db.query(WorkerFollowUpNote)
            .order_by(WorkerFollowUpNote.visit_date.desc(), WorkerFollowUpNote.id.desc())
            .all()
        )
    else:
        allowed_ids = [
            a.patient_id
            for a in db.query(WorkerPatientAssignment)
            .filter(
                WorkerPatientAssignment.worker_user_id == current_user.id,
                WorkerPatientAssignment.is_active.is_(True),
                WorkerPatientAssignment.consent_status == "granted",
            )
            .all()
        ]
        if not allowed_ids:
            return []
        notes = (
            db.query(WorkerFollowUpNote)
            .filter(WorkerFollowUpNote.patient_id.in_(allowed_ids))
            .order_by(WorkerFollowUpNote.visit_date.desc(), WorkerFollowUpNote.id.desc())
            .all()
        )

    output: List[WorkerFollowUpResponse] = []
    for n in notes:
        worker = db.query(User).filter(User.id == n.worker_user_id).first() if n.worker_user_id else None
        patient = db.query(PatientProfile).filter(PatientProfile.id == n.patient_id).first()
        output.append(
            WorkerFollowUpResponse(
                id=n.id,
                worker_user_id=n.worker_user_id,
                worker_name=_user_display_name(worker),
                patient_id=n.patient_id,
                patient_name=patient.full_name if patient else f"Patient #{n.patient_id}",
                visit_date=n.visit_date,
                visit_type=n.visit_type,
                vitals_summary=n.vitals_summary,
                follow_up_notes=n.follow_up_notes,
                next_visit_date=n.next_visit_date,
                created_at=n.created_at,
            )
        )
    return output


@router.post("/follow-ups", response_model=WorkerFollowUpResponse, status_code=status.HTTP_201_CREATED)
def create_follow_up_note(
    payload: WorkerFollowUpCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_worker_or_admin),
):
    patient = db.query(PatientProfile).filter(PatientProfile.id == payload.patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    _verify_worker_patient_access(db, current_user, payload.patient_id, request=request)

    note = WorkerFollowUpNote(
        worker_user_id=current_user.id,
        patient_id=payload.patient_id,
        visit_date=payload.visit_date,
        visit_type=payload.visit_type.strip(),
        vitals_summary=payload.vitals_summary.strip() if payload.vitals_summary else None,
        follow_up_notes=payload.follow_up_notes.strip(),
        next_visit_date=payload.next_visit_date,
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    log_activity(
        db,
        user_id=current_user.id,
        action="ASHA_FOLLOW_UP_CREATED",
        resource_type="worker_follow_up_note",
        resource_id=note.id,
        details=f"Recorded {note.visit_type} follow-up note for patient {payload.patient_id}",
        ip_address=request.client.host if request.client else None,
    )

    return WorkerFollowUpResponse(
        id=note.id,
        worker_user_id=note.worker_user_id,
        worker_name=_user_display_name(current_user),
        patient_id=note.patient_id,
        patient_name=patient.full_name,
        visit_date=note.visit_date,
        visit_type=note.visit_type,
        vitals_summary=note.vitals_summary,
        follow_up_notes=note.follow_up_notes,
        next_visit_date=note.next_visit_date,
        created_at=note.created_at,
    )


@router.get("/assignments")
def list_worker_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> List[Dict[str, Any]]:
    """Admin overview of all ASHA/healthcare worker assignments and consent statuses."""
    assignments = db.query(WorkerPatientAssignment).all()
    items: List[Dict[str, Any]] = []
    for a in assignments:
        worker = db.query(User).filter(User.id == a.worker_user_id).first()
        patient = db.query(PatientProfile).filter(PatientProfile.id == a.patient_id).first()
        items.append(
            {
                "id": a.id,
                "worker_user_id": a.worker_user_id,
                "worker_name": _user_display_name(worker),
                "worker_role": worker.worker_profile.designation if worker and worker.worker_profile else (worker.role if worker else None),
                "patient_id": a.patient_id,
                "patient_name": patient.full_name if patient else None,
                "consent_status": a.consent_status,
                "is_active": a.is_active,
                "notes": a.notes,
            }
        )
    return items


@router.post("/assignments", status_code=status.HTTP_201_CREATED)
def assign_worker_to_patient(
    payload: WorkerAssignmentCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Admin creates or updates an explicit worker-patient assignment."""
    worker = db.query(User).filter(User.id == payload.worker_user_id).first()
    if not worker or worker.role not in STAFF_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target user is not a registered healthcare worker or doctor.",
        )

    patient = db.query(PatientProfile).filter(PatientProfile.id == payload.patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    if payload.consent_status not in {"granted", "pending", "revoked"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid consent status.")

    existing = (
        db.query(WorkerPatientAssignment)
        .filter(
            WorkerPatientAssignment.worker_user_id == payload.worker_user_id,
            WorkerPatientAssignment.patient_id == payload.patient_id,
        )
        .first()
    )
    if existing:
        existing.consent_status = payload.consent_status
        existing.notes = payload.notes
        existing.is_active = True
        existing.assigned_by_user_id = current_user.id
        if payload.consent_status == "granted":
            existing.consent_granted_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(existing)
        assignment = existing
    else:
        assignment = WorkerPatientAssignment(
            worker_user_id=payload.worker_user_id,
            patient_id=payload.patient_id,
            assigned_by_user_id=current_user.id,
            consent_status=payload.consent_status,
            consent_granted_at=datetime.now(timezone.utc) if payload.consent_status == "granted" else None,
            notes=payload.notes,
            is_active=True,
        )
        db.add(assignment)
        db.commit()
        db.refresh(assignment)

    log_activity(
        db,
        user_id=current_user.id,
        action="ADMIN_WORKER_ASSIGNED",
        resource_type="worker_patient_assignment",
        resource_id=assignment.id,
        details=f"Assigned worker {worker.email} to patient {patient.id} ({assignment.consent_status})",
        ip_address=request.client.host if request.client else None,
    )

    return {
        "id": assignment.id,
        "worker_user_id": assignment.worker_user_id,
        "patient_id": assignment.patient_id,
        "consent_status": assignment.consent_status,
        "is_active": assignment.is_active,
    }


@router.get("/consent")
def list_my_worker_consents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Dict[str, Any]]:
    """Patient lists registered ASHA/healthcare workers and current consent status."""
    patient = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
    if not patient:
        return []

    workers = db.query(User).filter(User.role.in_(list(STAFF_ROLES)), User.is_active.is_(True)).all()
    existing = {
        a.worker_user_id: a
        for a in db.query(WorkerPatientAssignment)
        .filter(WorkerPatientAssignment.patient_id == patient.id)
        .all()
    }

    return [
        {
            "worker_user_id": w.id,
            "worker_name": _user_display_name(w),
            "worker_role": w.worker_profile.designation if w.worker_profile else w.role,
            "consent_status": existing[w.id].consent_status if w.id in existing else "not_granted",
            "notes": existing[w.id].notes if w.id in existing else None,
        }
        for w in workers
    ]


@router.post("/consent")
def update_my_worker_consent(
    payload: PatientConsentUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Patient grants or revokes consent for an ASHA/healthcare worker to view their summary."""
    patient = db.query(PatientProfile).filter(PatientProfile.user_id == current_user.id).first()
    if not patient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found for this account.",
        )

    worker = db.query(User).filter(User.id == payload.worker_user_id).first()
    if not worker or worker.role not in STAFF_ROLES:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Healthcare worker not found.",
        )

    assignment = (
        db.query(WorkerPatientAssignment)
        .filter(
            WorkerPatientAssignment.worker_user_id == payload.worker_user_id,
            WorkerPatientAssignment.patient_id == patient.id,
        )
        .first()
    )
    if assignment:
        assignment.consent_status = payload.consent_status
        assignment.notes = payload.notes
        assignment.is_active = True
        if payload.consent_status == "granted":
            assignment.consent_granted_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(assignment)
    else:
        assignment = WorkerPatientAssignment(
            worker_user_id=payload.worker_user_id,
            patient_id=patient.id,
            assigned_by_user_id=current_user.id,
            consent_status=payload.consent_status,
            consent_granted_at=datetime.now(timezone.utc) if payload.consent_status == "granted" else None,
            notes=payload.notes,
            is_active=True,
        )
        db.add(assignment)
        db.commit()
        db.refresh(assignment)

    log_activity(
        db,
        user_id=current_user.id,
        action="PATIENT_CONSENT_UPDATED",
        resource_type="worker_patient_assignment",
        resource_id=assignment.id,
        details=f"Patient set worker {worker.email} consent to {payload.consent_status}",
        ip_address=request.client.host if request.client else None,
    )

    return {
        "worker_user_id": worker.id,
        "worker_name": _user_display_name(worker),
        "consent_status": assignment.consent_status,
    }
