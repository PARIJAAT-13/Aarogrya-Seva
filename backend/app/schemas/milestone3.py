from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, field_validator
import re


# =========================================================================
# 1. Family Profiles
# =========================================================================
class FamilyMemberCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=200)
    relationship_type: str = Field(default="Other")  # Self, Child, Spouse, Parent, Other
    date_of_birth: Optional[str] = None
    gender: str = Field(default="Female")
    blood_group: Optional[str] = None
    village: Optional[str] = None
    preferred_language: str = Field(default="English")
    is_dependent: bool = Field(default=False)
    guardian_consent_given: bool = Field(default=True)
    notes: Optional[str] = None


class FamilyMemberUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=200)
    relationship_type: Optional[str] = None
    date_of_birth: Optional[str] = None
    gender: Optional[str] = None
    blood_group: Optional[str] = None
    village: Optional[str] = None
    preferred_language: Optional[str] = None
    is_dependent: Optional[bool] = None
    guardian_consent_given: Optional[bool] = None
    notes: Optional[str] = None


class FamilyMemberResponse(BaseModel):
    id: int
    account_user_id: int
    full_name: str
    relationship_type: str
    date_of_birth: Optional[str] = None
    gender: str
    blood_group: Optional[str] = None
    village: Optional[str] = None
    preferred_language: str
    is_dependent: bool
    guardian_consent_given: bool
    notes: Optional[str] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# =========================================================================
# 2. ASHA & Healthcare Worker Mode
# =========================================================================
class WorkerAssignmentCreate(BaseModel):
    worker_user_id: int
    patient_id: int
    consent_status: str = Field(default="granted")  # granted, pending, revoked
    notes: Optional[str] = None


class PatientConsentUpdate(BaseModel):
    worker_user_id: int
    consent_status: str = Field(..., pattern="^(granted|revoked)$")
    notes: Optional[str] = None


class WorkerFollowUpCreate(BaseModel):
    patient_id: int
    visit_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    visit_type: str = Field(default="Home Visit")
    vitals_summary: Optional[str] = None
    follow_up_notes: str = Field(..., min_length=3)
    next_visit_date: Optional[str] = None


class WorkerFollowUpResponse(BaseModel):
    id: int
    worker_user_id: Optional[int] = None
    worker_name: Optional[str] = None
    patient_id: int
    patient_name: Optional[str] = None
    visit_date: str
    visit_type: str
    vitals_summary: Optional[str] = None
    follow_up_notes: str
    next_visit_date: Optional[str] = None
    created_at: datetime


class AssignedPatientOverview(BaseModel):
    id: int
    user_id: int
    full_name: str
    phone_number: str
    gender: str
    village: str
    district: str
    state: str
    preferred_language: str
    consent_status: str
    documents_count: int
    records_count: int
    last_follow_up_date: Optional[str] = None


# =========================================================================
# 3. Sevak Multilingual Voice Assistant
# =========================================================================
class SevakChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="English")
    conversation_id: Optional[int] = None
    family_member_id: Optional[int] = None


class SevakStructuredReply(BaseModel):
    summary: str
    bullets: List[str] = []
    general_info: str = ""
    urgent_flag: bool = False
    urgent_guidance_title: str = ""
    urgent_guidance_points: List[str] = []
    urgent_guidance_note: str = ""
    next_step_text: str = ""
    next_step_tab: Optional[str] = None
    ai_engine: str
    disclaimer: str
    ai_generated: bool = True


class SevakMessageResponse(BaseModel):
    id: int
    conversation_id: int
    sender: str
    content: str
    structured: Optional[SevakStructuredReply] = None
    urgent_flag: bool = False
    ai_engine: str
    created_at: datetime


class SevakConversationResponse(BaseModel):
    id: int
    user_id: int
    family_member_id: Optional[int] = None
    language: str
    title: str
    created_at: datetime
    updated_at: datetime


# =========================================================================
# 4. Medication Safety Alerts & Reminders
# =========================================================================
class MedicationReminderCreate(BaseModel):
    medicine_name: str = Field(..., min_length=2, max_length=200)
    dose_text: str = Field(..., min_length=1, max_length=200)
    schedule_times: List[str] = Field(..., min_length=1)
    frequency_label: str = Field(default="Once daily")
    start_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    end_date: Optional[str] = None
    instruction_source: str = Field(default="Doctor prescription")
    notes: Optional[str] = None
    patient_id: Optional[int] = None
    family_member_id: Optional[int] = None
    client_sync_id: Optional[str] = None

    @field_validator("schedule_times")
    @classmethod
    def validate_times(cls, v: List[str]) -> List[str]:
        for item in v:
            if not re.match(r"^\d{2}:\d{2}$", item.strip()):
                raise ValueError("Schedule times must be in HH:MM 24-hour format (e.g., 08:00, 20:00).")
        return [item.strip() for item in v]


class MedicationReminderUpdate(BaseModel):
    medicine_name: Optional[str] = None
    dose_text: Optional[str] = None
    schedule_times: Optional[List[str]] = None
    frequency_label: Optional[str] = None
    end_date: Optional[str] = None
    instruction_source: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


class MedicationReminderActionRequest(BaseModel):
    scheduled_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    scheduled_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    action: str = Field(..., pattern="^(taken|skipped|dismissed)$")
    client_sync_id: Optional[str] = None


class MedicationReminderLogResponse(BaseModel):
    id: int
    reminder_id: int
    scheduled_date: str
    scheduled_time: str
    action: str
    acted_at: datetime


class MedicationReminderResponse(BaseModel):
    id: int
    user_id: int
    patient_id: Optional[int] = None
    family_member_id: Optional[int] = None
    family_member_name: Optional[str] = None
    medicine_name: str
    dose_text: str
    schedule_times: List[str]
    frequency_label: str
    start_date: str
    end_date: Optional[str] = None
    instruction_source: str
    notes: Optional[str] = None
    is_active: bool
    duplicate_warning: Optional[str] = None
    safety_note: str = (
        "Reminders do not replace advice from a doctor or pharmacist. "
        "Never take an extra dose after a missed reminder without doctor guidance."
    )
    today_logs: List[MedicationReminderLogResponse] = []
    created_at: datetime


# =========================================================================
# 5. Appointment & Follow-up Reminders
# =========================================================================
class AppointmentReminderCreate(BaseModel):
    appointment_type: str = Field(default="Doctor Follow-up")
    title: str = Field(..., min_length=2, max_length=200)
    appointment_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    appointment_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    timezone_name: str = Field(default="Asia/Kolkata")
    location_or_facility: Optional[str] = None
    notes: Optional[str] = None
    patient_id: Optional[int] = None
    family_member_id: Optional[int] = None
    client_sync_id: Optional[str] = None


class AppointmentReminderUpdate(BaseModel):
    appointment_type: Optional[str] = None
    title: Optional[str] = None
    appointment_date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    appointment_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    timezone_name: Optional[str] = None
    location_or_facility: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = Field(None, pattern="^(upcoming|completed|missed|cancelled)$")


class AppointmentReminderResponse(BaseModel):
    id: int
    user_id: int
    patient_id: Optional[int] = None
    family_member_id: Optional[int] = None
    family_member_name: Optional[str] = None
    appointment_type: str
    title: str
    appointment_date: str
    appointment_time: str
    timezone_name: str
    location_or_facility: Optional[str] = None
    notes: Optional[str] = None
    status: str
    booking_notice: str = (
        "This is a personal follow-up reminder saved in AarogyaSeva; "
        "it does not reserve or book a slot with a hospital."
    )
    created_at: datetime


# =========================================================================
# 8. Verified Local Health Resources
# =========================================================================
class LocalHealthResourceCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    resource_type: str = Field(
        ...,
        pattern="^(government_hospital|phc|clinic|pharmacy|emergency_contact|public_health_service)$",
    )
    address: Optional[str] = None
    village_or_area: str = Field(..., min_length=2, max_length=120)
    district: str = Field(..., min_length=2, max_length=120)
    state: str = Field(..., min_length=2, max_length=120)
    pincode: Optional[str] = None
    phone_number: Optional[str] = None
    opening_hours: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    source_name: str = Field(..., min_length=2, max_length=255)


class LocalHealthResourceUpdate(BaseModel):
    name: Optional[str] = None
    resource_type: Optional[str] = None
    address: Optional[str] = None
    village_or_area: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    pincode: Optional[str] = None
    phone_number: Optional[str] = None
    opening_hours: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    source_name: Optional[str] = None
    is_active: Optional[bool] = None


class LocalHealthResourceVerifyRequest(BaseModel):
    verification_status: str = Field(..., pattern="^(verified|unverified|needs_review)$")
    last_verified_date: Optional[str] = None


class LocalHealthResourceResponse(BaseModel):
    id: int
    name: str
    resource_type: str
    address: Optional[str] = None
    village_or_area: str
    district: str
    state: str
    pincode: Optional[str] = None
    phone_number: Optional[str] = None
    opening_hours: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    source_name: str
    verification_status: str
    verified_at: Optional[datetime] = None
    last_verified_date: Optional[str] = None
    is_active: bool
    disclaimer_note: str = "Information may change. Confirm hours or phone details before travelling."
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
