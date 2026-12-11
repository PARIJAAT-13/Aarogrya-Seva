export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export const getToken = (): string | null => {
  return localStorage.getItem('aarogya_token');
};

export const setToken = (token: string): void => {
  localStorage.setItem('aarogya_token', token);
};

export const getRefreshToken = (): string | null => {
  return localStorage.getItem('aarogya_refresh_token');
};

export const setRefreshToken = (token: string): void => {
  localStorage.setItem('aarogya_refresh_token', token);
};

export const removeToken = (): void => {
  localStorage.removeItem('aarogya_token');
  localStorage.removeItem('aarogya_refresh_token');
  localStorage.removeItem('aarogya_user');
};

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // If body is not FormData, default Content-Type to application/json
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const isAuthAttempt =
    endpoint.includes('/auth/login') ||
    endpoint.includes('/auth/register') ||
    endpoint.includes('/auth/otp/') ||
    endpoint.includes('/auth/recover/') ||
    endpoint.includes('/auth/mfa/verify');

  if (response.status === 401 && !isAuthAttempt) {
    removeToken();
    window.dispatchEvent(new Event('auth:unauthorized'));
    throw new Error('Session expired or unauthorized. Please log in again.');
  }

  if (!response.ok) {
    let errorDetail = 'An unexpected error occurred';
    try {
      const errorJson = await response.json();
      errorDetail = errorJson.detail || errorJson.message || JSON.stringify(errorJson);
    } catch {
      errorDetail = await response.text() || response.statusText;
    }
    throw new Error(errorDetail);
  }

  return response.json();
}

export const api = {
  // Auth
  login: (data: any) => request<any>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  registerPatient: (data: any) => request<any>('/auth/register/patient', { method: 'POST', body: JSON.stringify(data) }),
  registerWorker: (data: any) => request<any>('/auth/register/healthcare-worker', { method: 'POST', body: JSON.stringify(data) }),
  requestOtp: (data: { phone_number: string; country_code: string; purpose: string }) =>
    request<any>('/auth/otp/request', { method: 'POST', body: JSON.stringify(data) }),
  resendOtp: (data: { phone_number: string; country_code: string; purpose: string }) =>
    request<any>('/auth/otp/resend', { method: 'POST', body: JSON.stringify(data) }),
  otpLogin: (data: { phone_number: string; country_code: string; otp_code: string }) =>
    request<any>('/auth/otp/login', { method: 'POST', body: JSON.stringify(data) }),
  registerMobile: (data: any) =>
    request<any>('/auth/register/mobile', { method: 'POST', body: JSON.stringify(data) }),
  verifyPhone: (data: { phone_number: string; country_code: string; otp_code: string }) =>
    request<any>('/auth/phone/verify', { method: 'POST', body: JSON.stringify(data) }),
  changePhone: (data: { new_phone_number: string; country_code: string; otp_code: string; current_password?: string }) =>
    request<any>('/auth/phone/change', { method: 'POST', body: JSON.stringify(data) }),
  linkEmailIdentity: (data: { email: string; password: string }) =>
    request<any>('/auth/link-identity/email', { method: 'POST', body: JSON.stringify(data) }),
  requestRecovery: (data: { identifier: string; country_code: string }) =>
    request<any>('/auth/recover/request', { method: 'POST', body: JSON.stringify(data) }),
  confirmRecovery: (data: { phone_number: string; country_code: string; otp_code: string; new_password: string }) =>
    request<any>('/auth/recover/confirm', { method: 'POST', body: JSON.stringify(data) }),
  getMfaStatus: () => request<any>('/auth/mfa/status'),
  enrollMfa: (mfaChallengeToken?: string) =>
    request<any>('/auth/mfa/enroll', {
      method: 'POST',
      body: JSON.stringify(mfaChallengeToken ? { mfa_challenge_token: mfaChallengeToken } : {}),
    }),
  confirmMfa: (data: { code: string; mfa_challenge_token?: string }) =>
    request<any>('/auth/mfa/confirm', { method: 'POST', body: JSON.stringify(data) }),
  verifyMfa: (data: { mfa_challenge_token: string; code: string }) =>
    request<any>('/auth/mfa/verify', { method: 'POST', body: JSON.stringify(data) }),
  resetAdminMfa: (data: { user_id: number; reason: string }) =>
    request<any>('/auth/mfa/reset', { method: 'POST', body: JSON.stringify(data) }),
  refreshSession: (refreshToken: string) =>
    request<any>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: refreshToken }) }),
  listSessions: () => request<any>('/auth/sessions'),
  logoutSession: () => request<any>('/auth/logout', { method: 'POST' }),
  revokeSession: (sessionId: number) => request<any>(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
  revokeAllSessions: (keepCurrent = true) =>
    request<any>('/auth/sessions/revoke-all', { method: 'POST', body: JSON.stringify({ keep_current: keepCurrent }) }),
  getMe: () => request<any>('/auth/me'),
  getAuthMethods: () => request<any>('/auth/methods'),
  registerProfessional: (data: any) =>
    request<any>('/auth/register/professional', { method: 'POST', body: JSON.stringify(data) }),
  requestEmailOtp: (data: { email: string; purpose: 'verify_email' | 'login_email' | 'recover_email' | 'change_email'; is_resend?: boolean }) =>
    request<any>('/auth/email-otp/request', { method: 'POST', body: JSON.stringify(data) }),
  verifyEmailOtp: (data: { email: string; purpose: 'verify_email' | 'login_email'; otp_code: string }) =>
    request<any>('/auth/email-otp/verify', { method: 'POST', body: JSON.stringify(data) }),
  changeEmailVerified: (data: { new_email: string; otp_code: string }) =>
    request<any>('/auth/email/change', { method: 'POST', body: JSON.stringify(data) }),
  recoverAccountByEmail: (data: { email: string; otp_code: string; new_password: string }) =>
    request<any>('/auth/recover/email-confirm', { method: 'POST', body: JSON.stringify(data) }),
  updateProfile: (data: any) => request<any>('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),
  changePassword: (data: any) => request<any>('/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),

  // Dashboard
  getDashboardStats: () => request<any>('/dashboard/stats'),

  // Patients
  listPatients: (params: { search?: string; language?: string; gender?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.append('search', params.search);
    if (params.language) q.append('language', params.language);
    if (params.gender) q.append('gender', params.gender);
    return request<any>(`/patients/?${q.toString()}`);
  },
  getPatient: (id: number) => request<any>(`/patients/${id}`),
  createPatient: (data: any) => request<any>('/patients/', { method: 'POST', body: JSON.stringify(data) }),
  updatePatient: (id: number, data: any) => request<any>(`/patients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  getPatientHistory: (id: number) => request<any>(`/patients/${id}/history`),
  addPatientHistory: (id: number, data: any) => request<any>(`/patients/${id}/history`, { method: 'POST', body: JSON.stringify(data) }),

  // Healthcare Workers
  listWorkers: (params: { search?: string; facility?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.append('search', params.search);
    if (params.facility) q.append('facility', params.facility);
    return request<any>(`/healthcare-workers/?${q.toString()}`);
  },
  getWorker: (id: number) => request<any>(`/healthcare-workers/${id}`),
  createWorker: (data: any) => request<any>('/healthcare-workers/', { method: 'POST', body: JSON.stringify(data) }),
  updateWorker: (id: number, data: any) => request<any>(`/healthcare-workers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  toggleWorkerStatus: (id: number) => request<any>(`/healthcare-workers/${id}/toggle-status`, { method: 'PATCH' }),

  // Medical Documents
  listDocuments: (params: { patient_id?: number; family_member_id?: number; document_type?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.patient_id) q.append('patient_id', params.patient_id.toString());
    if (params.family_member_id) q.append('family_member_id', params.family_member_id.toString());
    if (params.document_type) q.append('document_type', params.document_type);
    if (params.search) q.append('search', params.search);
    return request<any>(`/medical-documents/?${q.toString()}`);
  },
  uploadDocument: (formData: FormData) => request<any>('/medical-documents/upload', { method: 'POST', body: formData }),
  getDocument: (id: number) => request<any>(`/medical-documents/${id}`),
  deleteDocument: (id: number) => request<any>(`/medical-documents/${id}`, { method: 'DELETE' }),
  getDocumentDownloadUrl: (id: number) => `${API_BASE}/medical-documents/${id}/download`,
  getDocumentViewUrl: (id: number) => `${API_BASE}/medical-documents/${id}/view`,

  // Prescriptions
  listPrescriptions: (patientId?: number) => {
    const q = patientId ? `?patient_id=${patientId}` : '';
    return request<any>(`/prescriptions/${q}`);
  },
  createPrescription: (data: any) => request<any>('/prescriptions/', { method: 'POST', body: JSON.stringify(data) }),
  getPrescription: (id: number) => request<any>(`/prescriptions/${id}`),

  // Discharge Summaries
  listDischargeSummaries: (patientId?: number) => {
    const q = patientId ? `?patient_id=${patientId}` : '';
    return request<any>(`/discharge-summaries/${q}`);
  },
  createDischargeSummary: (data: any) => request<any>('/discharge-summaries/', { method: 'POST', body: JSON.stringify(data) }),
  getDischargeSummary: (id: number) => request<any>(`/discharge-summaries/${id}`),

  // Medical Reports
  listMedicalReports: (patientId?: number, reportType?: string) => {
    const q = new URLSearchParams();
    if (patientId) q.append('patient_id', patientId.toString());
    if (reportType) q.append('report_type', reportType);
    return request<any>(`/medical-reports/?${q.toString()}`);
  },
  createMedicalReport: (data: any) => request<any>('/medical-reports/', { method: 'POST', body: JSON.stringify(data) }),
  getMedicalReport: (id: number) => request<any>(`/medical-reports/${id}`),

  // Medical Records
  listMedicalRecords: (patientId?: number, recordType?: string, familyMemberId?: number) => {
    const q = new URLSearchParams();
    if (patientId) q.append('patient_id', patientId.toString());
    if (recordType) q.append('record_type', recordType);
    if (familyMemberId) q.append('family_member_id', familyMemberId.toString());
    return request<any>(`/medical-records/?${q.toString()}`);
  },
  createMedicalRecord: (data: any) => request<any>('/medical-records/', { method: 'POST', body: JSON.stringify(data) }),
  getMedicalRecord: (id: number) => request<any>(`/medical-records/${id}`),

  // Healthcare Content
  listArticles: (params: { category?: string; language?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.category) q.append('category', params.category);
    if (params.language) q.append('language', params.language);
    if (params.search) q.append('search', params.search);
    return request<any>(`/healthcare-content/?${q.toString()}`);
  },
  getArticle: (id: number) => request<any>(`/healthcare-content/${id}`),
  createArticle: (data: any) => request<any>('/healthcare-content/', { method: 'POST', body: JSON.stringify(data) }),
  updateArticle: (id: number, data: any) => request<any>(`/healthcare-content/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteArticle: (id: number) => request<any>(`/healthcare-content/${id}`, { method: 'DELETE' }),
  togglePublishArticle: (id: number) => request<any>(`/healthcare-content/${id}/publish`, { method: 'PATCH' }),

  // Users Management (Admin)
  listUsers: (role?: string) => {
    const q = role ? `?role=${role}` : '';
    return request<any>(`/users/${q}`);
  },
  toggleUserActive: (id: number) => request<any>(`/users/${id}/toggle-active`, { method: 'PATCH' }),
  getActivityLogs: (limit = 50) => request<any>(`/users/activity-logs?limit=${limit}`),

  // =========================================================================
  // AI MEDICAL ASSISTANT ENDPOINTS
  // =========================================================================
  extractDocumentText: (formData: FormData) =>
    request<any>('/ai/extract-text', { method: 'POST', body: formData }),

  translateMedicalText: (data: {
    text: string;
    target_language: string;
    source_language?: string;
    patient_id?: number;
    document_id?: number;
    document_type?: string;
  }) => request<any>('/ai/translate', { method: 'POST', body: JSON.stringify(data) }),

  listTranslations: (params: { patient_id?: number; document_id?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.patient_id) q.append('patient_id', params.patient_id.toString());
    if (params.document_id) q.append('document_id', params.document_id.toString());
    if (params.limit) q.append('limit', params.limit.toString());
    return request<any>(`/ai/translations?${q.toString()}`);
  },

  getTranslation: (id: number) => request<any>(`/ai/translations/${id}`),

  compareTranslations: (data: {
    text: string;
    target_language: string;
    source_language?: string;
  }) => request<any>('/ai/translate/compare', { method: 'POST', body: JSON.stringify(data) }),

  simplifyMedicalText: (data: {
    text: string;
    target_language?: string;
    patient_id?: number;
    document_id?: number;
  }) => request<any>('/ai/simplify', { method: 'POST', body: JSON.stringify(data) }),

  listSimplifications: (params: { patient_id?: number; document_id?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.patient_id) q.append('patient_id', params.patient_id.toString());
    if (params.document_id) q.append('document_id', params.document_id.toString());
    if (params.limit) q.append('limit', params.limit.toString());
    return request<any>(`/ai/simplifications?${q.toString()}`);
  },

  getSimplification: (id: number) => request<any>(`/ai/simplifications/${id}`),

  extractEntities: (data: {
    text: string;
    patient_id?: number;
    document_id?: number;
    source_type?: string;
  }) => request<any>('/ai/extract-entities', { method: 'POST', body: JSON.stringify(data) }),

  listExtractedEntities: (params: { patient_id?: number; document_id?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.patient_id) q.append('patient_id', params.patient_id.toString());
    if (params.document_id) q.append('document_id', params.document_id.toString());
    if (params.limit) q.append('limit', params.limit.toString());
    return request<any>(`/ai/extracted-entities?${q.toString()}`);
  },

  listSymptoms: (params: { query?: string; category?: string; language?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.query) q.append('query', params.query);
    if (params.category) q.append('category', params.category);
    if (params.language) q.append('language', params.language);
    return request<any>(`/ai/symptoms?${q.toString()}`);
  },

  getSymptomDetail: (id: number) => request<any>(`/ai/symptoms/${id}`),

  explainSymptom: (data: { symptom_name: string; language?: string }) =>
    request<any>('/ai/symptoms/explain', { method: 'POST', body: JSON.stringify(data) }),

  getGuidance: (data: { clinical_context: string; language?: string }) =>
    request<any>('/ai/guidance', { method: 'POST', body: JSON.stringify(data) }),

  listKnowledgeBase: (params: { query?: string; category?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.query) q.append('query', params.query);
    if (params.category) q.append('category', params.category);
    return request<any>(`/ai/knowledge-base?${q.toString()}`);
  },

  getKnowledgeBaseArticle: (id: number) => request<any>(`/ai/knowledge-base/${id}`),

  createKnowledgeBaseArticle: (data: any) =>
    request<any>('/ai/knowledge-base', { method: 'POST', body: JSON.stringify(data) }),

  updateKnowledgeBaseArticle: (id: number, data: any) =>
    request<any>(`/ai/knowledge-base/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  deleteKnowledgeBaseArticle: (id: number) =>
    request<any>(`/ai/knowledge-base/${id}`, { method: 'DELETE' }),

  listTerminology: (params: { query?: string; category?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.query) q.append('query', params.query);
    if (params.category) q.append('category', params.category);
    return request<any>(`/ai/terminology?${q.toString()}`);
  },

  getAIDashboardStats: () => request<any>('/ai/stats'),

  // =========================================================================
  // FAMILY PROFILES
  // =========================================================================
  listFamilyMembers: (includeInactive = false) =>
    request<any>(`/family/?include_inactive=${includeInactive}`),
  createFamilyMember: (data: any) =>
    request<any>('/family/', { method: 'POST', body: JSON.stringify(data) }),
  updateFamilyMember: (id: number, data: any) =>
    request<any>(`/family/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deactivateFamilyMember: (id: number) =>
    request<any>(`/family/${id}`, { method: 'DELETE' }),

  // =========================================================================
  // ASHA & HEALTHCARE WORKER MODE
  // =========================================================================
  listAssignedPatients: (search?: string) => {
    const q = new URLSearchParams();
    if (search) q.append('search', search);
    return request<any>(`/asha/patients?${q.toString()}`);
  },
  getAssignedPatientSummary: (patientId: number) =>
    request<any>(`/asha/patients/${patientId}/summary`),
  listFollowUpNotes: (patientId?: number) => {
    const q = patientId ? `?patient_id=${patientId}` : '';
    return request<any>(`/asha/follow-ups${q}`);
  },
  createFollowUpNote: (data: any) =>
    request<any>('/asha/follow-ups', { method: 'POST', body: JSON.stringify(data) }),
  listWorkerAssignments: () => request<any>('/asha/assignments'),
  assignWorkerToPatient: (data: any) =>
    request<any>('/asha/assignments', { method: 'POST', body: JSON.stringify(data) }),
  listMyWorkerConsents: () => request<any>('/asha/consent'),
  updateMyWorkerConsent: (data: { worker_user_id: number; consent_status: 'granted' | 'revoked'; notes?: string }) =>
    request<any>('/asha/consent', { method: 'POST', body: JSON.stringify(data) }),

  // =========================================================================
  // SEVAK MULTILINGUAL ASSISTANT
  // =========================================================================
  sevakChat: (data: { message: string; language: string; conversation_id?: number; family_member_id?: number | null }) =>
    request<any>('/sevak/chat', { method: 'POST', body: JSON.stringify(data) }),
  listSevakConversations: (familyMemberId?: number) => {
    const q = familyMemberId ? `?family_member_id=${familyMemberId}` : '';
    return request<any>(`/sevak/conversations${q}`);
  },
  listSevakMessages: (conversationId: number) =>
    request<any>(`/sevak/conversations/${conversationId}/messages`),
  deleteSevakConversation: (conversationId: number) =>
    request<any>(`/sevak/conversations/${conversationId}`, { method: 'DELETE' }),

  // =========================================================================
  // MEDICATION & APPOINTMENT REMINDERS
  // =========================================================================
  listMedicationReminders: (params: { family_member_id?: number; include_inactive?: boolean } = {}) => {
    const q = new URLSearchParams();
    if (params.family_member_id) q.append('family_member_id', params.family_member_id.toString());
    if (params.include_inactive) q.append('include_inactive', 'true');
    return request<any>(`/reminders/medications?${q.toString()}`);
  },
  createMedicationReminder: (data: any) =>
    request<any>('/reminders/medications', { method: 'POST', body: JSON.stringify(data) }),
  updateMedicationReminder: (id: number, data: any) =>
    request<any>(`/reminders/medications/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  stopMedicationReminder: (id: number) =>
    request<any>(`/reminders/medications/${id}`, { method: 'DELETE' }),
  logMedicationAction: (id: number, data: { scheduled_date: string; scheduled_time: string; action: 'taken' | 'skipped' | 'dismissed'; client_sync_id?: string }) =>
    request<any>(`/reminders/medications/${id}/action`, { method: 'POST', body: JSON.stringify(data) }),

  listAppointmentReminders: (params: { family_member_id?: number; status_filter?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.family_member_id) q.append('family_member_id', params.family_member_id.toString());
    if (params.status_filter) q.append('status_filter', params.status_filter);
    return request<any>(`/reminders/appointments?${q.toString()}`);
  },
  createAppointmentReminder: (data: any) =>
    request<any>('/reminders/appointments', { method: 'POST', body: JSON.stringify(data) }),
  updateAppointmentReminder: (id: number, data: any) =>
    request<any>(`/reminders/appointments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  cancelAppointmentReminder: (id: number) =>
    request<any>(`/reminders/appointments/${id}`, { method: 'DELETE' }),

  // =========================================================================
  // VERIFIED LOCAL HEALTH RESOURCES
  // =========================================================================
  searchHealthResources: (params: {
    query?: string;
    area?: string;
    district?: string;
    state?: string;
    resource_type?: string;
    verified_only?: boolean;
    include_inactive?: boolean;
    latitude?: number;
    longitude?: number;
  } = {}) => {
    const q = new URLSearchParams();
    if (params.query) q.append('query', params.query);
    if (params.area) q.append('area', params.area);
    if (params.district) q.append('district', params.district);
    if (params.state) q.append('state', params.state);
    if (params.resource_type) q.append('resource_type', params.resource_type);
    if (params.verified_only) q.append('verified_only', 'true');
    if (params.include_inactive) q.append('include_inactive', 'true');
    if (params.latitude !== undefined) q.append('latitude', params.latitude.toString());
    if (params.longitude !== undefined) q.append('longitude', params.longitude.toString());
    return request<any>(`/resources/?${q.toString()}`);
  },
  createHealthResource: (data: any) =>
    request<any>('/resources/', { method: 'POST', body: JSON.stringify(data) }),
  updateHealthResource: (id: number, data: any) =>
    request<any>(`/resources/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  verifyHealthResource: (id: number, data: { verification_status: 'verified' | 'unverified' | 'needs_review'; last_verified_date?: string }) =>
    request<any>(`/resources/${id}/verify`, { method: 'PATCH', body: JSON.stringify(data) }),

  // =========================================================================
  // ENTERPRISE FOUNDATION (PHASE 1)
  // =========================================================================
  getCapabilities: () => request<any>('/v1/foundation/capabilities'),
  listRbacRoles: () => request<any>('/v1/foundation/rbac/roles'),
  listRbacPermissions: () => request<any>('/v1/foundation/rbac/permissions'),
  updateRolePermissions: (roleName: string, permissionCodes: string[]) =>
    request<any>(`/v1/foundation/rbac/roles/${encodeURIComponent(roleName)}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permission_codes: permissionCodes }),
    }),
  listFeatureFlags: () => request<any>('/v1/foundation/feature-flags'),
  updateFeatureFlag: (flagKey: string, enabled: boolean) =>
    request<any>(`/v1/foundation/feature-flags/${encodeURIComponent(flagKey)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  listAuditEvents: (params: { category?: string; outcome?: string; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.category) q.append('category', params.category);
    if (params.outcome) q.append('outcome', params.outcome);
    if (params.limit) q.append('limit', params.limit.toString());
    return request<any>(`/v1/foundation/audit-events?${q.toString()}`);
  },
  verifyAuditChain: () => request<any>('/v1/foundation/audit-events/verify'),
  getFoundationMetricsSummary: () => request<any>('/v1/foundation/metrics/summary'),

  // =========================================================================
  // ENTERPRISE ADMIN COMMAND CENTRE (PHASE 3)
  // =========================================================================
  getAdminExecutiveOverview: (days = 30) => request<any>(`/v1/admin/executive-overview?days=${days}`),
  adminGlobalSearch: (q: string) => request<any>(`/v1/admin/global-search?q=${encodeURIComponent(q)}`),

  adminListUsers: (params: { search?: string; role?: string; account_status?: string; page?: number; page_size?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.append('search', params.search);
    if (params.role) q.append('role', params.role);
    if (params.account_status) q.append('account_status', params.account_status);
    if (params.page) q.append('page', String(params.page));
    if (params.page_size) q.append('page_size', String(params.page_size));
    return request<any>(`/v1/admin/users?${q.toString()}`);
  },
  adminGetUserDetail: (userId: number) => request<any>(`/v1/admin/users/${userId}`),
  adminUpdateUserStatus: (userId: number, data: { account_status: string; reason: string }) =>
    request<any>(`/v1/admin/users/${userId}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  adminUpdateUserRole: (userId: number, data: { role: string; reason: string }) =>
    request<any>(`/v1/admin/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify(data) }),
  adminRevokeUserSessions: (userId: number) =>
    request<any>(`/v1/admin/users/${userId}/sessions/revoke`, { method: 'POST' }),
  adminCreateUser: (data: {
    full_name: string;
    email: string;
    phone_number?: string;
    role: string;
    clinic_or_organization?: string;
    department_or_designation?: string;
    qualification?: string;
    license_number?: string;
    send_invitation?: boolean;
    reason: string;
  }) => request<any>('/v1/admin/users/create', { method: 'POST', body: JSON.stringify(data) }),
  adminSmtpHealth: () => request<any>('/v1/admin/smtp/health'),
  adminTestSmtp: (testRecipient?: string) =>
    request<any>('/v1/admin/smtp/test', {
      method: 'POST',
      body: JSON.stringify({ test_recipient: testRecipient || null }),
    }),
  acceptInvitation: (data: { token: string; new_password: string }) =>
    request<any>('/auth/invitation/accept', { method: 'POST', body: JSON.stringify(data) }),
  adminDeleteUser: (userId: number, reason: string) =>
    request<any>(`/v1/admin/users/${userId}?reason=${encodeURIComponent(reason)}`, { method: 'DELETE' }),
  adminUserActivity: (params: {
    role_group?: string;
    status_filter?: string;
    sort?: string;
    search?: string;
    page?: number;
    page_size?: number;
  } = {}) => {
    const q = new URLSearchParams();
    if (params.role_group) q.append('role_group', params.role_group);
    if (params.status_filter) q.append('status_filter', params.status_filter);
    if (params.sort) q.append('sort', params.sort);
    if (params.search) q.append('search', params.search);
    if (params.page) q.append('page', String(params.page));
    if (params.page_size) q.append('page_size', String(params.page_size));
    return request<any>(`/v1/admin/user-activity?${q.toString()}`);
  },
  adminListStaff: () => request<any[]>('/v1/admin/staff'),
  adminProvisionStaff: (data: { email: string; role: string; confirm_password: string; reason: string }) =>
    request<any>('/v1/admin/staff', { method: 'POST', body: JSON.stringify(data) }),

  adminListPatients: (params: { search?: string; page?: number; page_size?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.append('search', params.search);
    if (params.page) q.append('page', String(params.page));
    if (params.page_size) q.append('page_size', String(params.page_size));
    return request<any>(`/v1/admin/patients?${q.toString()}`);
  },
  adminGetPatientOverview: (patientId: number) => request<any>(`/v1/admin/patients/${patientId}`),
  adminSensitivePatientView: (patientId: number, data: { reason: string; confirm_password?: string }) =>
    request<any>(`/v1/admin/patients/${patientId}/sensitive-view`, { method: 'POST', body: JSON.stringify(data) }),

  adminListProfessionals: (params: { status_filter?: string; role?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.status_filter) q.append('status_filter', params.status_filter);
    if (params.role) q.append('role', params.role);
    if (params.search) q.append('search', params.search);
    return request<any>(`/v1/admin/professionals?${q.toString()}`);
  },
  adminReviewProfessional: (workerProfileId: number, data: { decision: string; license_checked: boolean; notes: string }) =>
    request<any>(`/v1/admin/professionals/${workerProfileId}/review`, { method: 'POST', body: JSON.stringify(data) }),

  adminAiOverview: () => request<any>('/v1/admin/ai/overview'),
  adminSystemHealth: () => request<any>('/v1/admin/system-health'),
  adminUpdateAiConfig: (data: any) =>
    request<any>('/v1/admin/ai/config', { method: 'PUT', body: JSON.stringify(data) }),

  adminVoiceOverview: () => request<any>('/v1/admin/voice/overview'),
  adminUpdateVoiceConfig: (data: any) =>
    request<any>('/v1/admin/voice/config', { method: 'PUT', body: JSON.stringify(data) }),

  adminOtpSecurityOverview: () => request<any>('/v1/admin/otp-security/overview'),
  adminUpdateOtpSecurityConfig: (data: any) =>
    request<any>('/v1/admin/otp-security/config', { method: 'PUT', body: JSON.stringify(data) }),
  adminRevokeSession: (sessionId: number) =>
    request<any>(`/v1/admin/sessions/${sessionId}/revoke`, { method: 'POST' }),

  adminDatabaseOverview: () => request<any>('/v1/admin/database/overview'),
  adminTriggerBackup: (data: { backup_type: string; retention_days: number; notes?: string }) =>
    request<any>('/v1/admin/database/backups', { method: 'POST', body: JSON.stringify(data) }),
  adminVerifyBackup: (backupId: number) =>
    request<any>(`/v1/admin/database/backups/${backupId}/verify`, { method: 'POST' }),

  adminContentOverview: () => request<any>('/v1/admin/content/overview'),
  adminApproveContent: (data: { entity_type: 'content' | 'knowledge_base' | 'resource'; entity_id: number; approved: boolean; notes?: string }) =>
    request<any>('/v1/admin/content/approve', { method: 'POST', body: JSON.stringify(data) }),

  adminListNotifications: () => request<any>('/v1/admin/notifications'),
  adminCreateNotification: (data: any) =>
    request<any>('/v1/admin/notifications', { method: 'POST', body: JSON.stringify(data) }),

  adminListTickets: (params: { status_filter?: string; priority?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.status_filter) q.append('status_filter', params.status_filter);
    if (params.priority) q.append('priority', params.priority);
    if (params.search) q.append('search', params.search);
    return request<any>(`/v1/admin/tickets?${q.toString()}`);
  },
  submitSupportTicket: (data: { subject: string; description: string; category: string; priority: string }) =>
    request<any>('/v1/admin/tickets', { method: 'POST', body: JSON.stringify(data) }),
  adminUpdateTicket: (ticketId: number, data: any) =>
    request<any>(`/v1/admin/tickets/${ticketId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  adminOperationalAlerts: () => request<any>('/v1/admin/alerts'),

  adminSearchAuditLogs: (params: { search?: string; category?: string; outcome?: string; page?: number; page_size?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.append('search', params.search);
    if (params.category) q.append('category', params.category);
    if (params.outcome) q.append('outcome', params.outcome);
    if (params.page) q.append('page', String(params.page));
    if (params.page_size) q.append('page_size', String(params.page_size));
    return request<any>(`/v1/admin/audit-logs?${q.toString()}`);
  },
  adminDownloadAuditCsv: async () => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/v1/admin/audit-logs/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Could not export audit CSV.');
    return res.text();
  },
  adminPatientIntelligenceOverview: () => request<any>('/v1/admin/patient-intelligence/overview'),

  // =========================================================================
  // ADVANCED PATIENT HEALTH INTELLIGENCE (PHASE 4)
  // =========================================================================
  getPatientDashboardSummary: (familyMemberId?: number) => {
    const q = new URLSearchParams();
    if (familyMemberId) q.append('family_member_id', String(familyMemberId));
    return request<any>(`/v1/patient-hub/dashboard-summary?${q.toString()}`);
  },
  getPersonalHealthVault: (params: { family_member_id?: number; category?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.family_member_id) q.append('family_member_id', String(params.family_member_id));
    if (params.category) q.append('category', params.category);
    if (params.search) q.append('search', params.search);
    return request<any>(`/v1/patient-hub/vault?${q.toString()}`);
  },
  addAllergyRecord: (data: { allergen: string; reaction?: string; severity: string; family_member_id?: number }) =>
    request<any>('/v1/patient-hub/allergies', { method: 'POST', body: JSON.stringify(data) }),
  deleteAllergyRecord: (id: number) =>
    request<any>(`/v1/patient-hub/allergies/${id}`, { method: 'DELETE' }),
  addVaccinationRecord: (data: { vaccine_name: string; dose_label?: string; administered_date: string; next_due_date?: string; facility_name?: string; family_member_id?: number }) =>
    request<any>('/v1/patient-hub/vaccinations', { method: 'POST', body: JSON.stringify(data) }),
  deleteVaccinationRecord: (id: number) =>
    request<any>(`/v1/patient-hub/vaccinations/${id}`, { method: 'DELETE' }),

  getSmartHealthTimeline: (params: { family_member_id?: number; category?: string; start_date?: string; end_date?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.family_member_id) q.append('family_member_id', String(params.family_member_id));
    if (params.category) q.append('category', params.category);
    if (params.start_date) q.append('start_date', params.start_date);
    if (params.end_date) q.append('end_date', params.end_date);
    return request<any>(`/v1/patient-hub/timeline?${q.toString()}`);
  },

  listStructuredReports: (familyMemberId?: number) => {
    const q = new URLSearchParams();
    if (familyMemberId) q.append('family_member_id', String(familyMemberId));
    return request<any>(`/v1/patient-hub/reports?${q.toString()}`);
  },
  analyzeLabReport: (data: { document_id?: number; raw_text?: string; report_title?: string; report_date?: string; lab_name?: string; language?: string; family_member_id?: number }) =>
    request<any>('/v1/patient-hub/reports/analyze', { method: 'POST', body: JSON.stringify(data) }),
  compareLabReports: (reportAId: number, reportBId: number) =>
    request<any>('/v1/patient-hub/reports/compare', { method: 'POST', body: JSON.stringify({ report_a_id: reportAId, report_b_id: reportBId }) }),

  getMedicationAdherenceOverview: (familyMemberId?: number) => {
    const q = new URLSearchParams();
    if (familyMemberId) q.append('family_member_id', String(familyMemberId));
    return request<any>(`/v1/patient-hub/medications/overview?${q.toString()}`);
  },

  listShareGrants: () => request<any>('/v1/patient-hub/sharing/grants'),
  createShareGrant: (data: { document_id: number; recipient_email: string; recipient_label?: string; allow_download: boolean; expires_in_hours: number; consent_confirmed: boolean }) =>
    request<any>('/v1/patient-hub/sharing/grants', { method: 'POST', body: JSON.stringify(data) }),
  revokeShareGrant: (grantId: number) =>
    request<any>(`/v1/patient-hub/sharing/grants/${grantId}/revoke`, { method: 'POST' }),
  listSharedWithMe: () => request<any>('/v1/patient-hub/sharing/shared-with-me'),
  viewSharedDocument: (grantId: number) => request<any>(`/v1/patient-hub/sharing/shared-documents/${grantId}/view`),

  listJournalEntries: (params: { category?: string; search?: string; family_member_id?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.category) q.append('category', params.category);
    if (params.search) q.append('search', params.search);
    if (params.family_member_id) q.append('family_member_id', String(params.family_member_id));
    return request<any>(`/v1/patient-hub/journal?${q.toString()}`);
  },
  createJournalEntry: (data: { entry_date: string; category: string; title: string; notes: string; family_member_id?: number }) =>
    request<any>('/v1/patient-hub/journal', { method: 'POST', body: JSON.stringify(data) }),
  updateJournalEntry: (id: number, data: any) =>
    request<any>(`/v1/patient-hub/journal/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteJournalEntry: (id: number) =>
    request<any>(`/v1/patient-hub/journal/${id}`, { method: 'DELETE' }),

  getPreventiveCalendar: (familyMemberId?: number) => {
    const q = new URLSearchParams();
    if (familyMemberId) q.append('family_member_id', String(familyMemberId));
    return request<any>(`/v1/patient-hub/calendar?${q.toString()}`);
  },
  createPreventiveReminder: (data: { category: string; title: string; due_date: string; notes?: string; family_member_id?: number }) =>
    request<any>('/v1/patient-hub/preventive-reminders', { method: 'POST', body: JSON.stringify(data) }),
  updatePreventiveReminderStatus: (id: number, status: 'upcoming' | 'completed' | 'dismissed') =>
    request<any>(`/v1/patient-hub/preventive-reminders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  requestAppointmentAction: (id: number, data: { action: 'request' | 'reschedule' | 'cancel'; new_date?: string; new_time?: string; provider_name?: string; notes?: string }) =>
    request<any>(`/v1/patient-hub/appointments/${id}/request-action`, { method: 'PATCH', body: JSON.stringify(data) }),

  getEmergencyCard: () => request<any>('/v1/patient-hub/emergency-card'),
  updateEmergencyCard: (data: any) => request<any>('/v1/patient-hub/emergency-card', { method: 'PUT', body: JSON.stringify(data) }),

  personalSevakAssist: (data: { question: string; language: string; include_personal_context: boolean; prepare_doctor_questions: boolean; family_member_id?: number }) =>
    request<any>('/v1/patient-hub/sevak/personal-assist', { method: 'POST', body: JSON.stringify(data) }),

  // Phase 5 — Live Real-Time Voice AI, Ephemeral WebRTC Sessions & Neural Speech
  getVoiceCapabilities: () => request<any>('/v1/voice/capabilities'),
  updateVoicePreferences: (data: {
    preferred_voice?: string;
    speaking_speed?: number;
    preferred_mode?: 'voice' | 'text';
    save_conversation_history?: boolean;
    allow_personal_context?: boolean;
  }) => request<any>('/v1/voice/preferences', { method: 'PUT', body: JSON.stringify(data) }),
  createRealtimeVoiceSession: (data: {
    language: string;
    voice?: string;
    include_personal_context: boolean;
    save_transcript: boolean;
    family_member_id?: number;
    report_id?: number;
  }) => request<any>('/v1/voice/realtime/session', { method: 'POST', body: JSON.stringify(data) }),
  saveRealtimeTranscriptTurn: (
    sessionUuid: string,
    data: { sender: 'user' | 'sevak'; content: string; language: string; urgent_flag?: boolean },
  ) => request<any>(`/v1/voice/realtime/session/${encodeURIComponent(sessionUuid)}/transcript`, { method: 'POST', body: JSON.stringify(data) }),
  endRealtimeVoiceSession: (
    sessionUuid: string,
    data: {
      duration_seconds: number;
      audio_input_seconds?: number;
      audio_output_seconds?: number;
      prompt_tokens?: number;
      completion_tokens?: number;
    },
  ) => request<any>(`/v1/voice/realtime/session/${encodeURIComponent(sessionUuid)}/end`, { method: 'POST', body: JSON.stringify(data) }),
  executeVoiceTool: (data: {
    session_uuid?: string;
    tool_name: string;
    arguments: Record<string, any>;
    family_member_id?: number;
  }) => request<any>('/v1/voice/tools/execute', { method: 'POST', body: JSON.stringify(data) }),
  voiceTtsBlob: async (data: { text: string; language: string; voice?: string; speed?: number }): Promise<Blob> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/v1/voice/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.detail || 'Neural speech synthesis unavailable.');
    }
    return res.blob();
  },
  voiceSttTranscribe: async (audioFile: Blob, language: string): Promise<{ text: string; language: string }> => {
    const token = getToken();
    const fd = new FormData();
    fd.append('language', language);
    fd.append('audio', audioFile, 'speech.webm');
    const res = await fetch(`${API_BASE}/v1/voice/stt`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: fd,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.detail || 'Audio transcription unavailable.');
    }
    return res.json();
  },
};

