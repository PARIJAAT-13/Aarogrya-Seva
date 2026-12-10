from app.database.session import Base
from app.models.user import User, UserRole
from app.models.patient import PatientProfile
from app.models.worker import HealthcareWorkerProfile
from app.models.document import MedicalDocument, Prescription, DischargeSummary, MedicalReport
from app.models.medical_record import MedicalRecord, PatientHistory
from app.models.content import HealthcareContent
from app.models.activity import ActivityLog
from app.models.ai_engine import (
    TranslationHistory,
    SimplificationHistory,
    ExtractedMedicalEntity,
    SymptomInformation,
    HealthcareKnowledgeBase,
    MedicalTerminology,
)
from app.models.milestone3 import (
    FamilyMember,
    WorkerPatientAssignment,
    WorkerFollowUpNote,
    SevakConversation,
    SevakMessage,
    MedicationReminder,
    MedicationReminderLog,
    AppointmentReminder,
    LocalHealthResource,
)
from app.models.enterprise import (
    RoleDefinition,
    PermissionDefinition,
    RolePermission,
    UserSession,
    AuditEvent,
    SystemSetting,
    FeatureFlag,
    ApiRequestMetric,
)
from app.models.auth_security import (
    OtpChallenge,
    SmsDeliveryLog,
    UserMfaConfig,
    MfaRecoveryCode,
)
from app.models.admin_ops import (
    AiUsageEvent,
    ProfessionalVerificationReview,
    SystemNotification,
    SupportTicket,
    DatabaseBackupRecord,
)
from app.models.patient_intelligence import (
    PatientAllergyRecord,
    PatientVaccinationRecord,
    StructuredLabReport,
    HealthJournalEntry,
    PreventiveCareReminder,
    RecordShareGrant,
    RecordShareAccessLog,
    EmergencyHealthCard,
)
from app.models.voice import VoiceSession, VoicePreference

__all__ = [
    "Base",
    "User",
    "UserRole",
    "PatientProfile",
    "HealthcareWorkerProfile",
    "MedicalDocument",
    "Prescription",
    "DischargeSummary",
    "MedicalReport",
    "MedicalRecord",
    "PatientHistory",
    "HealthcareContent",
    "ActivityLog",
    "TranslationHistory",
    "SimplificationHistory",
    "ExtractedMedicalEntity",
    "SymptomInformation",
    "HealthcareKnowledgeBase",
    "MedicalTerminology",
    "FamilyMember",
    "WorkerPatientAssignment",
    "WorkerFollowUpNote",
    "SevakConversation",
    "SevakMessage",
    "MedicationReminder",
    "MedicationReminderLog",
    "AppointmentReminder",
    "LocalHealthResource",
    "RoleDefinition",
    "PermissionDefinition",
    "RolePermission",
    "UserSession",
    "AuditEvent",
    "SystemSetting",
    "FeatureFlag",
    "ApiRequestMetric",
    "OtpChallenge",
    "SmsDeliveryLog",
    "UserMfaConfig",
    "MfaRecoveryCode",
    "AiUsageEvent",
    "ProfessionalVerificationReview",
    "SystemNotification",
    "SupportTicket",
    "DatabaseBackupRecord",
    "PatientAllergyRecord",
    "PatientVaccinationRecord",
    "StructuredLabReport",
    "HealthJournalEntry",
    "PreventiveCareReminder",
    "RecordShareGrant",
    "RecordShareAccessLog",
    "EmergencyHealthCard",
    "VoiceSession",
    "VoicePreference",
]
