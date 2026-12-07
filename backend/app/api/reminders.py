import json
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.milestone3 import (
    AppointmentReminder,
    FamilyMember,
    MedicationReminder,
    MedicationReminderLog,
)
from app.models.user import User
from app.schemas.milestone3 import (
    AppointmentReminderCreate,
    AppointmentReminderResponse,
    AppointmentReminderUpdate,
    MedicationReminderActionRequest,
    MedicationReminderCreate,
    MedicationReminderLogResponse,
    MedicationReminderResponse,
    MedicationReminderUpdate,
)
from app.services.audit_service import log_activity

router = APIRouter(prefix="/reminders", tags=["Medication & Appointment Reminders"])


def _validate_family_member_ownership(
    db: Session, user_id: int, family_member_id: Optional[int]
) -> Optional[FamilyMember]:
    if family_member_id is None:
        return None
    member = (
        db.query(FamilyMember)
        .filter(
            FamilyMember.id == family_member_id,
            FamilyMember.account_user_id == user_id,
            FamilyMember.is_active.is_(True),
        )
        .first()
    )
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family profile not found for this account.",
        )
    return member


def _normalize_med_name(name: str) -> str:
    return "".join(ch for ch in name.lower().strip() if ch.isalnum())


def _compute_duplicate_warning(
    db: Session,
    reminder: MedicationReminder,
) -> Optional[str]:
    norm = _normalize_med_name(reminder.medicine_name)
    if not norm or not reminder.is_active:
        return None
    siblings = (
        db.query(MedicationReminder)
        .filter(
            MedicationReminder.user_id == reminder.user_id,
            MedicationReminder.family_member_id == reminder.family_member_id,
            MedicationReminder.is_active.is_(True),
            MedicationReminder.id != reminder.id,
        )
        .all()
    )
    for sib in siblings:
        sib_norm = _normalize_med_name(sib.medicine_name)
        if sib_norm and (sib_norm == norm or sib_norm in norm or norm in sib_norm):
            return (
                f"Another active reminder ('{sib.medicine_name}') already exists for this profile. "
                "Please confirm with your doctor or pharmacist so you do not take a duplicate dose."
            )
    return None


def _serialize_med_reminder(db: Session, reminder: MedicationReminder) -> MedicationReminderResponse:
    try:
        times = json.loads(reminder.schedule_times_json)
        if not isinstance(times, list):
            times = ["08:00"]
    except Exception:
        times = ["08:00"]

    today_str = datetime.now().strftime("%Y-%m-%d")
    logs = (
        db.query(MedicationReminderLog)
        .filter(
            MedicationReminderLog.reminder_id == reminder.id,
            MedicationReminderLog.scheduled_date == today_str,
        )
        .order_by(MedicationReminderLog.acted_at.desc())
        .all()
    )
    member = (
        db.query(FamilyMember).filter(FamilyMember.id == reminder.family_member_id).first()
        if reminder.family_member_id
        else None
    )

    return MedicationReminderResponse(
        id=reminder.id,
        user_id=reminder.user_id,
        patient_id=reminder.patient_id,
        family_member_id=reminder.family_member_id,
        family_member_name=member.full_name if member else None,
        medicine_name=reminder.medicine_name,
        dose_text=reminder.dose_text,
        schedule_times=times,
        frequency_label=reminder.frequency_label,
        start_date=reminder.start_date,
        end_date=reminder.end_date,
        instruction_source=reminder.instruction_source,
        notes=reminder.notes,
        is_active=reminder.is_active,
        duplicate_warning=_compute_duplicate_warning(db, reminder),
        today_logs=[
            MedicationReminderLogResponse(
                id=l.id,
                reminder_id=l.reminder_id,
                scheduled_date=l.scheduled_date,
                scheduled_time=l.scheduled_time,
                action=l.action,
                acted_at=l.acted_at,
            )
            for l in logs
        ],
        created_at=reminder.created_at,
    )


def _serialize_appointment(db: Session, appt: AppointmentReminder) -> AppointmentReminderResponse:
    member = (
        db.query(FamilyMember).filter(FamilyMember.id == appt.family_member_id).first()
        if appt.family_member_id
        else None
    )
    return AppointmentReminderResponse(
        id=appt.id,
        user_id=appt.user_id,
        patient_id=appt.patient_id,
        family_member_id=appt.family_member_id,
        family_member_name=member.full_name if member else None,
        appointment_type=appt.appointment_type,
        title=appt.title,
        appointment_date=appt.appointment_date,
        appointment_time=appt.appointment_time,
        timezone_name=appt.timezone_name,
        location_or_facility=appt.location_or_facility,
        notes=appt.notes,
        status=appt.status,
        created_at=appt.created_at,
    )


# =========================================================================
# Medication Safety Alerts & Reminders
# =========================================================================
@router.get("/medications", response_model=List[MedicationReminderResponse])
def list_medication_reminders(
    family_member_id: Optional[int] = Query(None),
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(MedicationReminder).filter(MedicationReminder.user_id == current_user.id)
    if family_member_id is not None:
        query = query.filter(MedicationReminder.family_member_id == family_member_id)
    if not include_inactive:
        query = query.filter(MedicationReminder.is_active.is_(True))
    items = query.order_by(MedicationReminder.created_at.desc()).all()
    return [_serialize_med_reminder(db, item) for item in items]


@router.post("/medications", response_model=MedicationReminderResponse, status_code=status.HTTP_201_CREATED)
def create_medication_reminder(
    payload: MedicationReminderCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _validate_family_member_ownership(db, current_user.id, payload.family_member_id)

    if payload.client_sync_id:
        existing = (
            db.query(MedicationReminder)
            .filter(
                MedicationReminder.client_sync_id == payload.client_sync_id,
                MedicationReminder.user_id == current_user.id,
            )
            .first()
        )
        if existing:
            return _serialize_med_reminder(db, existing)

    reminder = MedicationReminder(
        user_id=current_user.id,
        patient_id=payload.patient_id or (current_user.patient_profile.id if current_user.patient_profile else None),
        family_member_id=payload.family_member_id,
        medicine_name=payload.medicine_name.strip(),
        dose_text=payload.dose_text.strip(),
        schedule_times_json=json.dumps(payload.schedule_times),
        frequency_label=payload.frequency_label.strip(),
        start_date=payload.start_date,
        end_date=payload.end_date,
        instruction_source=payload.instruction_source.strip(),
        notes=payload.notes.strip() if payload.notes else None,
        is_active=True,
        client_sync_id=payload.client_sync_id,
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)

    log_activity(
        db,
        user_id=current_user.id,
        action="MEDICATION_REMINDER_CREATED",
        resource_type="medication_reminder",
        resource_id=reminder.id,
        details=f"Created medication reminder for {reminder.medicine_name}",
        ip_address=request.client.host if request.client else None,
    )
    return _serialize_med_reminder(db, reminder)


@router.put("/medications/{reminder_id}", response_model=MedicationReminderResponse)
def update_medication_reminder(
    reminder_id: int,
    payload: MedicationReminderUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = db.query(MedicationReminder).filter(MedicationReminder.id == reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medication reminder not found.")
    if reminder.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to update this reminder.")

    updates = payload.model_dump(exclude_unset=True)
    if "schedule_times" in updates and updates["schedule_times"] is not None:
        reminder.schedule_times_json = json.dumps(updates.pop("schedule_times"))
    for key, val in updates.items():
        if isinstance(val, str):
            val = val.strip()
        setattr(reminder, key, val)

    db.commit()
    db.refresh(reminder)

    log_activity(
        db,
        user_id=current_user.id,
        action="MEDICATION_REMINDER_UPDATED",
        resource_type="medication_reminder",
        resource_id=reminder.id,
        details=f"Updated reminder {reminder.medicine_name}",
        ip_address=request.client.host if request.client else None,
    )
    return _serialize_med_reminder(db, reminder)


@router.delete("/medications/{reminder_id}", status_code=status.HTTP_200_OK)
def stop_medication_reminder(
    reminder_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = db.query(MedicationReminder).filter(MedicationReminder.id == reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medication reminder not found.")
    if reminder.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to stop this reminder.")

    reminder.is_active = False
    db.commit()

    log_activity(
        db,
        user_id=current_user.id,
        action="MEDICATION_REMINDER_STOPPED",
        resource_type="medication_reminder",
        resource_id=reminder.id,
        details=f"Stopped medication reminder {reminder.medicine_name}",
        ip_address=request.client.host if request.client else None,
    )
    return {"message": "Medication reminder stopped.", "id": reminder.id}


@router.post("/medications/{reminder_id}/action", response_model=MedicationReminderLogResponse)
def log_medication_action(
    reminder_id: int,
    payload: MedicationReminderActionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = db.query(MedicationReminder).filter(MedicationReminder.id == reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medication reminder not found.")
    if reminder.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this reminder.")

    if payload.client_sync_id:
        existing = (
            db.query(MedicationReminderLog)
            .filter(
                MedicationReminderLog.client_sync_id == payload.client_sync_id,
                MedicationReminderLog.user_id == current_user.id,
            )
            .first()
        )
        if existing:
            return MedicationReminderLogResponse(
                id=existing.id,
                reminder_id=existing.reminder_id,
                scheduled_date=existing.scheduled_date,
                scheduled_time=existing.scheduled_time,
                action=existing.action,
                acted_at=existing.acted_at,
            )

    log_row = MedicationReminderLog(
        reminder_id=reminder.id,
        user_id=current_user.id,
        scheduled_date=payload.scheduled_date,
        scheduled_time=payload.scheduled_time,
        action=payload.action,
        client_sync_id=payload.client_sync_id,
    )
    db.add(log_row)
    db.commit()
    db.refresh(log_row)

    log_activity(
        db,
        user_id=current_user.id,
        action="MEDICATION_REMINDER_ACTION",
        resource_type="medication_reminder_log",
        resource_id=log_row.id,
        details=f"Marked {reminder.medicine_name} as {payload.action} ({payload.scheduled_date} {payload.scheduled_time})",
        ip_address=request.client.host if request.client else None,
    )
    return MedicationReminderLogResponse(
        id=log_row.id,
        reminder_id=log_row.reminder_id,
        scheduled_date=log_row.scheduled_date,
        scheduled_time=log_row.scheduled_time,
        action=log_row.action,
        acted_at=log_row.acted_at,
    )


# =========================================================================
# Appointment & Follow-up Reminders
# =========================================================================
@router.get("/appointments", response_model=List[AppointmentReminderResponse])
def list_appointment_reminders(
    family_member_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(AppointmentReminder).filter(AppointmentReminder.user_id == current_user.id)
    if family_member_id is not None:
        query = query.filter(AppointmentReminder.family_member_id == family_member_id)
    if status_filter:
        query = query.filter(AppointmentReminder.status == status_filter)
    items = query.order_by(AppointmentReminder.appointment_date.asc(), AppointmentReminder.appointment_time.asc()).all()
    return [_serialize_appointment(db, item) for item in items]


@router.post("/appointments", response_model=AppointmentReminderResponse, status_code=status.HTTP_201_CREATED)
def create_appointment_reminder(
    payload: AppointmentReminderCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _validate_family_member_ownership(db, current_user.id, payload.family_member_id)

    if payload.client_sync_id:
        existing = (
            db.query(AppointmentReminder)
            .filter(
                AppointmentReminder.client_sync_id == payload.client_sync_id,
                AppointmentReminder.user_id == current_user.id,
            )
            .first()
        )
        if existing:
            return _serialize_appointment(db, existing)

    appt = AppointmentReminder(
        user_id=current_user.id,
        patient_id=payload.patient_id or (current_user.patient_profile.id if current_user.patient_profile else None),
        family_member_id=payload.family_member_id,
        appointment_type=payload.appointment_type.strip(),
        title=payload.title.strip(),
        appointment_date=payload.appointment_date,
        appointment_time=payload.appointment_time,
        timezone_name=payload.timezone_name.strip(),
        location_or_facility=payload.location_or_facility.strip() if payload.location_or_facility else None,
        notes=payload.notes.strip() if payload.notes else None,
        status="upcoming",
        client_sync_id=payload.client_sync_id,
    )
    db.add(appt)
    db.commit()
    db.refresh(appt)

    log_activity(
        db,
        user_id=current_user.id,
        action="APPOINTMENT_REMINDER_CREATED",
        resource_type="appointment_reminder",
        resource_id=appt.id,
        details=f"Scheduled {appt.appointment_type} reminder on {appt.appointment_date}",
        ip_address=request.client.host if request.client else None,
    )
    return _serialize_appointment(db, appt)


@router.put("/appointments/{appointment_id}", response_model=AppointmentReminderResponse)
def update_appointment_reminder(
    appointment_id: int,
    payload: AppointmentReminderUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appt = db.query(AppointmentReminder).filter(AppointmentReminder.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment reminder not found.")
    if appt.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to update this appointment.")

    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if isinstance(val, str):
            val = val.strip()
        setattr(appt, key, val)

    db.commit()
    db.refresh(appt)

    log_activity(
        db,
        user_id=current_user.id,
        action="APPOINTMENT_REMINDER_UPDATED",
        resource_type="appointment_reminder",
        resource_id=appt.id,
        details=f"Updated appointment reminder status/fields ({appt.status})",
        ip_address=request.client.host if request.client else None,
    )
    return _serialize_appointment(db, appt)


@router.delete("/appointments/{appointment_id}", status_code=status.HTTP_200_OK)
def cancel_appointment_reminder(
    appointment_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appt = db.query(AppointmentReminder).filter(AppointmentReminder.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment reminder not found.")
    if appt.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to cancel this appointment.")

    appt.status = "cancelled"
    db.commit()

    log_activity(
        db,
        user_id=current_user.id,
        action="APPOINTMENT_REMINDER_CANCELLED",
        resource_type="appointment_reminder",
        resource_id=appt.id,
        details="Cancelled appointment reminder",
        ip_address=request.client.host if request.client else None,
    )
    return {"message": "Appointment reminder cancelled.", "id": appt.id}
