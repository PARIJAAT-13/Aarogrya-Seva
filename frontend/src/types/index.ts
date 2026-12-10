export type UserRole =
  | 'patient'
  | 'healthcare_worker'
  | 'healthcare_professional'
  | 'clinical_reviewer'
  | 'super_admin'
  | 'platform_admin'
  | 'operations_admin'
  | 'user_support_admin'
  | 'content_manager'
  | 'security_auditor'
  | 'admin';

export interface PortalCapabilities {
  patient: boolean;
  admin: boolean;
  professional: boolean;
  worker: boolean;
}

export interface FoundationCapabilities {
  user_id: number;
  role: UserRole;
  permissions: string[];
  portals: PortalCapabilities;
  feature_flags: Record<string, boolean>;
  storage_backend: string;
  storage_configured: boolean;
  persistent_uploads_enabled?: boolean;
}

export interface RbacRoleItem {
  id: number;
  name: string;
  display_name: string;
  description?: string | null;
  is_system: boolean;
  is_active: boolean;
  permissions: string[];
}

export interface RbacPermissionItem {
  id: number;
  code: string;
  module: string;
  description?: string | null;
}

export interface FeatureFlagItem {
  key: string;
  name: string;
  description?: string | null;
  enabled: boolean;
  rollout_scope: string;
  updated_at?: string;
}

export interface AuditEventItem {
  id: number;
  actor_user_id?: number | null;
  actor_role?: string | null;
  action: string;
  category: string;
  resource_type?: string | null;
  resource_id?: string | null;
  outcome: string;
  reason?: string | null;
  details?: string | null;
  ip_address?: string | null;
  request_id?: string | null;
  entry_hash: string;
  created_at: string;
}

export interface FoundationMetricsSummary {
  api_requests_total: number;
  api_requests_failed: number;
  avg_latency_ms: number;
  active_sessions: number;
  total_users: number;
  total_patients: number;
  total_documents: number;
  storage_bytes: number;
  storage_backend: string;
  storage_configured: boolean;
  storage_summary: string;
}

export interface UserSummary {
  id: number;
  email: string;
  phone_number?: string | null;
  phone_verified?: boolean;
  mfa_enabled?: boolean;
  role: UserRole;
  is_active: boolean;
  full_name?: string;
  preferred_language?: string;
  simple_mode?: boolean;
  facility_or_village?: string;
  profile_id?: number;
}

export interface TokenResponse {
  access_token?: string | null;
  refresh_token?: string | null;
  token_type: string;
  mfa_required?: boolean;
  mfa_enrollment_required?: boolean;
  mfa_challenge_token?: string | null;
  user: UserSummary;
}

export interface OtpDispatchResponse {
  message: string;
  phone_masked?: string;
  expires_in_seconds: number;
  resend_cooldown_seconds?: number;
}

export interface SessionInfoItem {
  id: number;
  auth_method: string;
  device_info?: string | null;
  ip_address?: string | null;
  is_active: boolean;
  is_current: boolean;
  created_at: string;
  last_seen_at?: string | null;
  expires_at?: string | null;
}

export interface MfaStatusResponse {
  mfa_enabled: boolean;
  mfa_required_for_role: boolean;
  remaining_recovery_codes: number;
}

export interface MfaEnrollResponse {
  manual_entry_key: string;
  otpauth_uri: string;
  qr_code_data_url: string;
}

export interface MfaConfirmResponse {
  mfa_enabled: boolean;
  recovery_codes: string[];
  message: string;
  access_token?: string | null;
  refresh_token?: string | null;
  token_type?: string;
  user?: UserSummary;
}

export interface Patient {
  id: number;
  user_id: number;
  email?: string;
  full_name: string;
  phone_number: string;
  date_of_birth?: string;
  gender: string;
  address?: string;
  village: string;
  district: string;
  state: string;
  preferred_language: string;
  blood_group?: string;
  emergency_contact?: string;
  medical_documents_count?: number;
  prescriptions_count?: number;
  created_at: string;
  updated_at: string;
}

export interface HealthcareWorker {
  id: number;
  user_id: number;
  email?: string;
  full_name: string;
  phone_number: string;
  qualification: string;
  healthcare_facility: string;
  designation: string;
  license_number?: string;
  address?: string;
  preferred_language: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MedicalDocument {
  id: number;
  patient_id: number;
  family_member_id?: number | null;
  patient_name?: string;
  uploaded_by_id?: number;
  uploaded_by_name?: string;
  document_type: 'prescription' | 'discharge_summary' | 'medical_report' | 'other';
  title: string;
  description?: string;
  file_name: string;
  original_filename: string;
  file_size: number;
  mime_type: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface Prescription {
  id: number;
  patient_id: number;
  patient_name?: string;
  document_id?: number;
  document_title?: string;
  original_filename?: string;
  doctor_name: string;
  facility_name: string;
  prescription_date: string;
  diagnosis: string;
  medications_text: string;
  dosage_instructions?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface DischargeSummary {
  id: number;
  patient_id: number;
  patient_name?: string;
  document_id?: number;
  document_title?: string;
  original_filename?: string;
  hospital_name: string;
  doctor_name: string;
  admission_date: string;
  discharge_date: string;
  admission_reason?: string;
  final_diagnosis: string;
  treatment_summary: string;
  discharge_advice: string;
  created_at: string;
  updated_at: string;
}

export interface MedicalReport {
  id: number;
  patient_id: number;
  patient_name?: string;
  document_id?: number;
  document_title?: string;
  original_filename?: string;
  lab_name: string;
  report_type: string;
  test_date: string;
  key_findings: string;
  results_summary?: string;
  is_normal: boolean;
  created_at: string;
  updated_at: string;
}

export interface MedicalRecord {
  id: number;
  patient_id: number;
  patient_name?: string;
  recorded_by_id?: number;
  recorded_by_name?: string;
  record_type: string;
  diagnosis_summary: string;
  symptoms: string;
  vital_signs?: string;
  clinical_notes?: string;
  treatment_plan?: string;
  record_date: string;
  created_at: string;
  updated_at: string;
}

export interface PatientHistoryItem {
  id: number;
  patient_id: number;
  event_type: string;
  title: string;
  description: string;
  event_date: string;
  recorded_by_id?: number;
  recorded_by_name?: string;
  metadata_json?: string;
  created_at: string;
}

export interface HealthcareArticle {
  id: number;
  author_id?: number;
  author_name?: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  language: string;
  read_time_minutes: number;
  is_published: boolean;
  tags?: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  total_patients: number;
  total_healthcare_workers: number;
  total_medical_documents: number;
  total_prescriptions: number;
  total_discharge_summaries: number;
  total_medical_reports: number;
  total_articles: number;
  registration_trend: Array<{ month: string; patients: number; workers: number }>;
  document_distribution: Array<{ name: string; value: number; color?: string }>;
  recent_activities: Array<{
    id: number;
    action: string;
    resource_type?: string;
    details?: string;
    user_name?: string;
    user_role?: string;
    timestamp: string;
  }>;
  recent_documents: Array<{
    id: number;
    title: string;
    document_type: string;
    patient_name: string;
    original_filename: string;
    upload_date: string;
    file_size: number;
  }>;
}

export interface AdminUser {
  id: number;
  email: string;
  role: string;
  is_active: boolean;
  full_name?: string;
  facility_or_village?: string;
  created_at: string;
  updated_at: string;
}

// =========================================================================
// AI MEDICAL ASSISTANT TYPES
// =========================================================================

export interface TextExtractionResult {
  document_id?: number;
  filename?: string;
  extracted_text: string;
  detected_language: string;
  confidence: number;
  page_count: number;
  method: string;
  warning?: string | null;
}

export interface TranslationRecord {
  id: number;
  patient_id?: number | null;
  patient_name?: string | null;
  document_id?: number | null;
  document_title?: string | null;
  document_type?: string | null;
  source_language: string;
  target_language: string;
  original_text: string;
  translated_text: string;
  confidence_score: number;
  status: string;
  engine?: string;
  created_at: string;
}

export interface SimplifiedTermItem {
  term: string;
  category: string;
  simple_explanation_en: string;
  simple_explanation_hi: string;
  simple_explanation_te: string;
  clinical_context?: string | null;
}

export interface SimplificationResult {
  id?: number;
  patient_id?: number | null;
  document_id?: number | null;
  original_text: string;
  simplified_text: string;
  target_language: string;
  identified_terms: SimplifiedTermItem[];
  preserved_elements: {
    medications?: string[];
    dosages?: string[];
    [key: string]: string[] | undefined;
  };
  medical_disclaimer: string;
  ai_engine?: string;
  uncertain_flags?: string[];
  created_at?: string;
}

export interface SimplificationRecord {
  id: number;
  patient_id?: number | null;
  patient_name?: string | null;
  document_id?: number | null;
  document_title?: string | null;
  target_language: string;
  original_text: string;
  simplified_text: string;
  identified_terms: SimplifiedTermItem[];
  preserved_elements: {
    medications?: string[];
    dosages?: string[];
    [key: string]: string[] | undefined;
  };
  uncertain_flags: string[];
  ai_engine: string;
  created_at: string;
}

export interface TranslationComparisonResult {
  original_text: string;
  target_language: string;
  existing_service_translation: string;
  openai_translation: string;
  metrics: {
    original_dosages_found?: string[];
    existing_service_dosage_preservation?: string;
    openai_dosage_preservation?: string;
    length_comparison?: {
      existing_length: number;
      openai_length: number;
    };
    [key: string]: any;
  };
  recommendation: string;
}

export interface MedicationEntity {
  name: string;
  dosage: string;
  frequency: string;
  route: string;
  duration?: string | null;
}

export interface MedicalEntityResult {
  id?: number;
  patient_id?: number | null;
  document_id?: number | null;
  diseases: string[];
  medications: MedicationEntity[];
  treatment_instructions: string[];
  symptoms?: string[];
  medical_terms?: string[];
  total_entities_count: number;
  confidence_score: number;
  created_at?: string;
}

export interface SymptomSummaryItem {
  id: number;
  symptom_name: string;
  symptom_name_hi?: string | null;
  symptom_name_te?: string | null;
  category: string;
  urgency_level: 'Low' | 'Moderate' | 'High / Urgent';
  description: string;
}

export interface SymptomDetail {
  id: number;
  symptom_name: string;
  symptom_name_hi?: string | null;
  symptom_name_te?: string | null;
  category: string;
  urgency_level: 'Low' | 'Moderate' | 'High / Urgent';
  description_en: string;
  description_hi?: string | null;
  description_te?: string | null;
  possible_causes_en: string;
  possible_causes_hi?: string | null;
  possible_causes_te?: string | null;
  self_care_advice_en?: string | null;
  self_care_advice_hi?: string | null;
  self_care_advice_te?: string | null;
  when_to_see_doctor_en: string;
  when_to_see_doctor_hi?: string | null;
  when_to_see_doctor_te?: string | null;
  related_faqs: Array<{ q: string; a: string }>;
  reference_source: string;
  medical_disclaimer: string;
}

export interface KnowledgeBaseArticle {
  id: number;
  title_en: string;
  title_hi?: string | null;
  title_te?: string | null;
  category: string;
  tags?: string | null;
  summary_en?: string | null;
  summary_hi?: string | null;
  summary_te?: string | null;
  content_en: string;
  content_hi?: string | null;
  content_te?: string | null;
  reference_source: string;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface MedicalTermItem {
  id: number;
  term: string;
  category: string;
  simple_explanation_en: string;
  simple_explanation_hi: string;
  simple_explanation_te: string;
  clinical_context?: string | null;
  example_usage?: string | null;
}

export interface AIDashboardStats {
  total_documents_processed: number;
  total_translations: number;
  total_entities_extracted: number;
  supported_languages: string[];
  recent_translations: TranslationRecord[];
  recent_extractions: MedicalEntityResult[];
  knowledge_base_article_count: number;
  symptom_topics_count: number;
}

export interface SymptomExplainResult {
  symptom_name: string;
  language: string;
  explanation: string;
  possible_associated_conditions: string[];
  preventive_and_self_care_measures: string[];
  red_flag_warning_signs: string[];
  when_to_see_doctor: string;
  medical_disclaimer: string;
  ai_engine?: string;
  ai_generated?: boolean;
}

export interface FamilyMember {
  id: number;
  account_user_id: number;
  full_name: string;
  relationship_type: string;
  date_of_birth?: string | null;
  gender: string;
  blood_group?: string | null;
  village?: string | null;
  preferred_language: string;
  is_dependent: boolean;
  guardian_consent_given: boolean;
  notes?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AssignedPatientOverview {
  id: number;
  user_id: number;
  full_name: string;
  phone_number: string;
  gender: string;
  village: string;
  district: string;
  state: string;
  preferred_language: string;
  consent_status: string;
  documents_count: number;
  records_count: number;
  last_follow_up_date?: string | null;
}

export interface WorkerFollowUpNote {
  id: number;
  worker_user_id?: number | null;
  worker_name?: string | null;
  patient_id: number;
  patient_name?: string | null;
  visit_date: string;
  visit_type: string;
  vitals_summary?: string | null;
  follow_up_notes: string;
  next_visit_date?: string | null;
  created_at: string;
}

export interface SevakStructuredReply {
  summary: string;
  bullets: string[];
  general_info: string;
  urgent_flag: boolean;
  urgent_guidance_title: string;
  urgent_guidance_points: string[];
  urgent_guidance_note: string;
  next_step_text: string;
  next_step_tab?: string | null;
  ai_engine: string;
  disclaimer: string;
  ai_generated: boolean;
}

export interface SevakMessage {
  id: number;
  conversation_id: number;
  sender: 'user' | 'sevak';
  content: string;
  structured?: SevakStructuredReply | null;
  urgent_flag: boolean;
  ai_engine: string;
  created_at: string;
}

export interface SevakConversation {
  id: number;
  user_id: number;
  family_member_id?: number | null;
  language: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface MedicationReminderLog {
  id: number;
  reminder_id: number;
  scheduled_date: string;
  scheduled_time: string;
  action: 'taken' | 'skipped' | 'dismissed';
  acted_at: string;
}

export interface MedicationReminder {
  id: number;
  user_id: number;
  patient_id?: number | null;
  family_member_id?: number | null;
  family_member_name?: string | null;
  medicine_name: string;
  dose_text: string;
  schedule_times: string[];
  frequency_label: string;
  start_date: string;
  end_date?: string | null;
  instruction_source: string;
  notes?: string | null;
  is_active: boolean;
  duplicate_warning?: string | null;
  safety_note: string;
  today_logs: MedicationReminderLog[];
  created_at: string;
}

export interface AppointmentReminder {
  id: number;
  user_id: number;
  patient_id?: number | null;
  family_member_id?: number | null;
  family_member_name?: string | null;
  appointment_type: string;
  title: string;
  appointment_date: string;
  appointment_time: string;
  timezone_name: string;
  location_or_facility?: string | null;
  notes?: string | null;
  status: 'upcoming' | 'completed' | 'missed' | 'cancelled';
  booking_notice: string;
  created_at: string;
}

export interface LocalHealthResource {
  id: number;
  name: string;
  resource_type:
    | 'government_hospital'
    | 'phc'
    | 'clinic'
    | 'pharmacy'
    | 'emergency_contact'
    | 'public_health_service';
  address?: string | null;
  village_or_area: string;
  district: string;
  state: string;
  pincode?: string | null;
  phone_number?: string | null;
  opening_hours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  source_name: string;
  verification_status: 'unverified' | 'verified' | 'needs_review';
  verified_at?: string | null;
  last_verified_date?: string | null;
  is_active: boolean;
  disclaimer_note: string;
  created_at: string;
  updated_at: string;
}



