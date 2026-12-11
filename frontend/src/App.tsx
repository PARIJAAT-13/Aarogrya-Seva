import React, { useState, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Footer } from './components/Footer';
import { DashboardPage } from './pages/DashboardPage';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { ProfessionalPortalPage } from './pages/ProfessionalPortalPage';
import { WorkerPortalPage } from './pages/WorkerPortalPage';
import { HealthHelpHubPage } from './pages/HealthHelpHubPage';
import { PatientsPage } from './pages/PatientsPage';
import { WorkersPage } from './pages/WorkersPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { PrescriptionsPage } from './pages/PrescriptionsPage';
import { DischargePage } from './pages/DischargePage';
import { ReportsPage } from './pages/ReportsPage';
import { MedicalHistoryPage } from './pages/MedicalHistoryPage';
import { HealthcareContentPage } from './pages/HealthcareContentPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { UsersManagementPage } from './pages/UsersManagementPage';
import { LoginPage } from './pages/LoginPage';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { PwaControls } from './components/PwaControls';

// Core Health Assistant Pages
import { AIAssistantOverviewPage } from './pages/ai/AIAssistantOverviewPage';
import { MedicalTranslationPage } from './pages/ai/MedicalTranslationPage';
import { MedicalSimplificationPage } from './pages/ai/MedicalSimplificationPage';
import { MedicalNERPage } from './pages/ai/MedicalNERPage';
import { SymptomExplorerPage } from './pages/ai/SymptomExplorerPage';
import { HealthcareKnowledgeBasePage } from './pages/ai/HealthcareKnowledgeBasePage';

// Live M3 & Core Interactive Pages
import { MedicationRemindersPreviewPage } from './pages/MedicationRemindersPreviewPage';
import { VoiceSupportPreviewPage } from './pages/VoiceSupportPreviewPage';
import { SevakAssistantPreviewPage } from './pages/SevakAssistantPreviewPage';
import { FamilyProfilesPage } from './pages/FamilyProfilesPage';
import { AshaWorkerPage } from './pages/AshaWorkerPage';
import { LocalResourcesPage } from './pages/LocalResourcesPage';
import { PatientVaultPage } from './pages/patient/PatientVaultPage';
import { HealthTimelinePage } from './pages/patient/HealthTimelinePage';
import { ReportComparisonPage } from './pages/patient/ReportComparisonPage';
import { JournalAndCalendarPage } from './pages/patient/JournalAndCalendarPage';
import { OfflineAndSyncBanner } from './components/SpeakGuide';

// Modals
import { DocumentUploadModal } from './components/DocumentUploadModal';
import { DocumentViewerModal } from './components/DocumentViewerModal';
import { PatientModal } from './components/PatientModal';
import { PrescriptionModal } from './components/PrescriptionModal';
import { MedicalRecordModal } from './components/MedicalRecordModal';
import { DischargeModal } from './components/DischargeModal';
import { ReportModal } from './components/ReportModal';
import { ContentModal } from './components/ContentModal';
import { HelpSupportModal } from './components/HelpSupportModal';
import { PrivacySafetyModal } from './components/PrivacySafetyModal';

import { api } from './services/api';
import { Patient, MedicalDocument, HealthcareArticle } from './types';
import { Loader2, ArrowLeft, HeartHandshake } from 'lucide-react';

const SUB_PAGE_BACK_TARGET: Record<string, { target: string; label: string }> = {
  ai_translation: { target: 'documents', label: 'Back to My Documents' },
  ai_simplification: { target: 'documents', label: 'Back to My Documents' },
  ai_symptoms: { target: 'health_help', label: 'Back to Health Help' },
  ai_knowledge: { target: 'health_help', label: 'Back to Health Help' },
  preview_reminders: { target: 'health_help', label: 'Back to Health Help' },
  appointments: { target: 'health_help', label: 'Back to Health Help' },
  resources: { target: 'health_help', label: 'Back to Health Help' },
  preview_voice: { target: 'health_help', label: 'Back to Health Help' },
  family_profiles: { target: 'profile', label: 'Back to Profile' },
  vault: { target: 'dashboard', label: 'Back to Home' },
  timeline: { target: 'dashboard', label: 'Back to Home' },
  report_compare: { target: 'vault', label: 'Back to Health Vault' },
  journal_calendar: { target: 'dashboard', label: 'Back to Home' },
  asha_mode: { target: 'profile', label: 'Back to Profile' },
  patients: { target: 'profile', label: 'Back to Profile' },
  workers: { target: 'profile', label: 'Back to Profile' },
  users: { target: 'profile', label: 'Back to Profile' },
  ai_ner: { target: 'documents', label: 'Back to My Documents' },
};

const MainLayout: React.FC = () => {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams<{ tab?: string }>();
  const urlTab = params.tab || 'dashboard';
  const [activeTab, setActiveTab] = useState(urlTab);
  const [previousTab, setPreviousTab] = useState('dashboard');
  const [sevakInitialQuestion, setSevakInitialQuestion] = useState<string | undefined>(
    (location.state as { question?: string } | null)?.question
  );

  useEffect(() => {
    if (urlTab && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const [patients, setPatients] = useState<Patient[]>([]);
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);

  // Modal States
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadPreselectedPatientId, setUploadPreselectedPatientId] = useState<number | undefined>();
  const [viewingDocument, setViewingDocument] = useState<MedicalDocument | null>(null);
  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [isDischargeModalOpen, setIsDischargeModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isContentModalOpen, setIsContentModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<HealthcareArticle | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  const [aiPreselectedDoc, setAiPreselectedDoc] = useState<MedicalDocument | null>(null);

  const navigateTo = (nextTab: string) => {
    if (nextTab !== activeTab) {
      setPreviousTab(activeTab);
      setActiveTab(nextTab);
    }
    navigate(`/patient/${nextTab}`);
  };

  const handleOpenSevak = (question?: string) => {
    setSevakInitialQuestion(question);
    navigateTo('preview_sevak');
  };

  const handleTranslateDocument = (doc: MedicalDocument) => {
    setAiPreselectedDoc(doc);
    navigateTo('ai_translation');
  };

  const handleUnderstandDocument = () => {
    navigateTo('ai_simplification');
  };

  const handleExtractDocEntities = (doc: MedicalDocument) => {
    setAiPreselectedDoc(doc);
    navigateTo('ai_ner');
  };

  const loadSupportingData = async () => {
    if (!user) return;
    try {
      if (user.role !== 'patient') {
        const pRes = await api.listPatients();
        setPatients(pRes.items || []);
      }
      const dRes = await api.listDocuments();
      setDocuments(dRes || []);
    } catch {
      // Background load
    }
  };

  useEffect(() => {
    loadSupportingData();
  }, [user, activeTab]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  useEffect(() => {
    if (!user) return;
    const role = user.role;
    const commonTabs = [
      'dashboard',
      'health_help',
      'records',
      'documents',
      'prescriptions',
      'discharge',
      'reports',
      'content',
      'profile',
      'settings',
      'ai_overview',
      'ai_translation',
      'ai_simplification',
      'ai_symptoms',
      'ai_knowledge',
      'preview_reminders',
      'appointments',
      'resources',
      'family_profiles',
      'preview_voice',
      'preview_sevak',
      'vault',
      'timeline',
      'report_compare',
      'journal_calendar',
    ];
    const workerTabs = [...commonTabs, 'asha_mode', 'patients', 'workers', 'ai_ner'];
    const isAdminRole = [
      'admin',
      'super_admin',
      'platform_admin',
      'operations_admin',
      'clinical_reviewer',
      'user_support_admin',
      'content_manager',
      'security_auditor',
    ].includes(role);

    if (role === 'patient' && !commonTabs.includes(activeTab)) {
      setActiveTab('dashboard');
    } else if (!isAdminRole && role !== 'patient' && !workerTabs.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [user?.role, user?.id, activeTab]);

  const handleViewDocById = async (docId: number) => {
    try {
      const doc = await api.getDocument(docId);
      setViewingDocument(doc);
    } catch {
      alert('Could not open document.');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAF4] p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center mb-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#004526]" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-heading text-[#18201B]">AarogyaSeva</h2>
        <p className="text-base text-[#47524B] mt-1">Opening your health space...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const backConfig = SUB_PAGE_BACK_TARGET[activeTab];
  const showFloatingSevak = activeTab !== 'dashboard' && activeTab !== 'preview_sevak';

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF7F0] font-sans text-[#18201B]">
      {/* Sticky Top Header */}
      <Navbar activeTab={activeTab} setActiveTab={navigateTo} />

      {/* Main Content Area with generous bottom clearance so mobile bottom nav & Ask Sevak never overlap content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-36 lg:pb-20">
        <OfflineAndSyncBanner onSynced={loadSupportingData} />
        {backConfig && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => navigateTo(backConfig.target)}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-[#004526] bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{backConfig.label}</span>
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardPage
            onOpenUpload={() => {
              setUploadPreselectedPatientId(undefined);
              setIsUploadOpen(true);
            }}
            onOpenPatientModal={() => {
              setEditingPatient(null);
              setIsPatientModalOpen(true);
            }}
            onOpenPrescriptionModal={() => setIsPrescriptionModalOpen(true)}
            onOpenRecordModal={() => setIsRecordModalOpen(true)}
            setActiveTab={navigateTo}
            onOpenSevakChat={handleOpenSevak}
          />
        )}

        {activeTab === 'health_help' && (
          <HealthHelpHubPage onNavigateTab={navigateTo} />
        )}

        {activeTab === 'patients' && (
          <PatientsPage
            onOpenCreatePatient={() => {
              setEditingPatient(null);
              setIsPatientModalOpen(true);
            }}
            onEditPatient={(patient) => {
              setEditingPatient(patient);
              setIsPatientModalOpen(true);
            }}
            onUploadForPatient={(pId) => {
              setUploadPreselectedPatientId(pId);
              setIsUploadOpen(true);
            }}
          />
        )}

        {activeTab === 'workers' && <WorkersPage />}

        {activeTab === 'records' && (
          <MedicalHistoryPage
            onOpenNewRecord={() => setIsRecordModalOpen(true)}
            patients={patients}
          />
        )}

        {activeTab === 'documents' && (
          <DocumentsPage
            onOpenUpload={() => {
              setUploadPreselectedPatientId(undefined);
              setIsUploadOpen(true);
            }}
            onViewDocument={(doc) => setViewingDocument(doc)}
            onTranslateDoc={handleTranslateDocument}
            onUnderstandDoc={handleUnderstandDocument}
            onOpenSubTab={navigateTo}
          />
        )}

        {activeTab === 'prescriptions' && (
          <PrescriptionsPage
            onOpenNewPrescription={() => setIsPrescriptionModalOpen(true)}
            onViewDocumentById={handleViewDocById}
          />
        )}

        {activeTab === 'discharge' && (
          <DischargePage
            onOpenNewDischarge={() => setIsDischargeModalOpen(true)}
            onViewDocumentById={handleViewDocById}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsPage
            onOpenNewReport={() => setIsReportModalOpen(true)}
            onViewDocumentById={handleViewDocById}
          />
        )}

        {activeTab === 'content' && (
          <HealthcareContentPage
            onOpenNewArticle={() => {
              setEditingArticle(null);
              setIsContentModalOpen(true);
            }}
            onEditArticle={(art) => {
              setEditingArticle(art);
              setIsContentModalOpen(true);
            }}
          />
        )}

        {activeTab === 'users' && <UsersManagementPage />}
        {activeTab === 'profile' && <ProfilePage onNavigateTab={navigateTo} />}
        {activeTab === 'settings' && <SettingsPage />}

        {/* Core Health & Language Tools */}
        {activeTab === 'ai_overview' && (
          <AIAssistantOverviewPage onNavigateTab={navigateTo} />
        )}
        {activeTab === 'ai_translation' && (
          <MedicalTranslationPage
            initialDocument={aiPreselectedDoc}
            patients={patients}
            documents={documents}
          />
        )}
        {activeTab === 'ai_simplification' && <MedicalSimplificationPage />}
        {activeTab === 'ai_ner' && (
          <MedicalNERPage patients={patients} documents={documents} />
        )}
        {activeTab === 'ai_symptoms' && <SymptomExplorerPage />}
        {activeTab === 'ai_knowledge' && <HealthcareKnowledgeBasePage />}

        {/* Live Interactive Features & Reminders */}
        {activeTab === 'preview_sevak' && (
          <SevakAssistantPreviewPage
            onNavigateTab={navigateTo}
            onBack={() => navigateTo(previousTab !== 'preview_sevak' ? previousTab : 'dashboard')}
            initialQuestion={sevakInitialQuestion}
          />
        )}
        {activeTab === 'preview_reminders' && (
          <MedicationRemindersPreviewPage
            key="medications"
            initialSection="medications"
            onManageFamily={() => navigateTo('family_profiles')}
          />
        )}
        {activeTab === 'appointments' && (
          <MedicationRemindersPreviewPage
            key="appointments"
            initialSection="appointments"
            onManageFamily={() => navigateTo('family_profiles')}
          />
        )}
        {activeTab === 'family_profiles' && (
          <FamilyProfilesPage onNavigateTab={navigateTo} />
        )}
        {activeTab === 'asha_mode' && (
          <AshaWorkerPage
            onNavigateTab={navigateTo}
            onOpenSevak={handleOpenSevak}
          />
        )}
        {activeTab === 'resources' && <LocalResourcesPage />}
        {activeTab === 'preview_voice' && <VoiceSupportPreviewPage />}
        {activeTab === 'vault' && (
          <PatientVaultPage
            onOpenUpload={() => {
              setUploadPreselectedPatientId(undefined);
              setIsUploadOpen(true);
            }}
            onNavigateTab={navigateTo}
          />
        )}
        {activeTab === 'timeline' && <HealthTimelinePage onNavigateTab={navigateTo} />}
        {activeTab === 'report_compare' && <ReportComparisonPage />}
        {activeTab === 'journal_calendar' && <JournalAndCalendarPage />}
      </main>

      {/* Small Persistent Sevak Button on Other Pages (Positioned above bottom nav on mobile) */}
      {showFloatingSevak && (
        <div className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-30">
          <button
            type="button"
            onClick={() => handleOpenSevak()}
            aria-label="Open Sevak health assistant"
            className="min-h-12 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#C85A32] hover:bg-[#B04A24] text-white text-base font-semibold border border-white shadow-md cursor-pointer"
          >
            <HeartHandshake className="w-5 h-5" aria-hidden="true" />
            <span>Ask Sevak</span>
          </button>
        </div>
      )}

      {/* Minimal Footer */}
      <Footer
        onOpenAbout={() => setIsHelpOpen(true)}
        onOpenPrivacy={() => setIsPrivacyOpen(true)}
        onNavigateTab={navigateTo}
      />

      {/* Mobile Fixed 5-Item Bottom Navigation Bar */}
      <MobileBottomNav activeTab={activeTab} setActiveTab={navigateTo} />

      {/* Reusable Modals */}
      <DocumentUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={loadSupportingData}
        patients={patients}
        preselectedPatientId={uploadPreselectedPatientId}
      />

      <DocumentViewerModal
        document={viewingDocument}
        onClose={() => setViewingDocument(null)}
        onTranslateDoc={handleTranslateDocument}
        onExtractDoc={handleExtractDocEntities}
      />

      <PatientModal
        isOpen={isPatientModalOpen}
        onClose={() => setIsPatientModalOpen(false)}
        onSuccess={loadSupportingData}
        patientToEdit={editingPatient}
      />

      <PrescriptionModal
        isOpen={isPrescriptionModalOpen}
        onClose={() => setIsPrescriptionModalOpen(false)}
        onSuccess={loadSupportingData}
        patients={patients}
        documents={documents}
      />

      <MedicalRecordModal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        onSuccess={loadSupportingData}
        patients={patients}
      />

      <DischargeModal
        isOpen={isDischargeModalOpen}
        onClose={() => setIsDischargeModalOpen(false)}
        onSuccess={loadSupportingData}
        patients={patients}
        documents={documents}
      />

      <ReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        onSuccess={loadSupportingData}
        patients={patients}
        documents={documents}
      />

      <ContentModal
        isOpen={isContentModalOpen}
        onClose={() => setIsContentModalOpen(false)}
        onSuccess={loadSupportingData}
        articleToEdit={editingArticle}
      />

      <HelpSupportModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <PrivacySafetyModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />
    </div>
  );
};

const PortalRouter: React.FC = () => {
  const { user, isLoading, canAccessAdminPortal, canAccessProfessionalPortal, canAccessWorkerPortal } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAF4] p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center mb-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#004526]" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-heading text-[#18201B]">AarogyaSeva</h2>
        <p className="text-base text-[#47524B] mt-1">Opening your health space...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/admin/login" element={<Navigate to="/login" replace />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const defaultPortalHome = canAccessAdminPortal
    ? '/admin/dashboard'
    : canAccessProfessionalPortal
      ? '/doctor'
      : canAccessWorkerPortal
        ? '/asha'
        : '/patient/dashboard';

  return (
    <Routes>
      <Route path="/admin/login" element={<Navigate to={defaultPortalHome} replace />} />
      <Route
        path="/admin/*"
        element={canAccessAdminPortal ? <AdminPortalPage /> : <AccessDeniedPage />}
      />
      <Route path="/access-denied" element={<AccessDeniedPage />} />
      <Route
        path="/doctor/*"
        element={canAccessProfessionalPortal ? <ProfessionalPortalPage /> : <AccessDeniedPage />}
      />
      <Route
        path="/professional/*"
        element={canAccessProfessionalPortal ? <ProfessionalPortalPage /> : <AccessDeniedPage />}
      />
      <Route
        path="/asha/*"
        element={canAccessWorkerPortal ? <WorkerPortalPage /> : <AccessDeniedPage />}
      />
      <Route
        path="/worker/*"
        element={canAccessWorkerPortal ? <WorkerPortalPage /> : <AccessDeniedPage />}
      />
      <Route path="/login" element={<Navigate to={defaultPortalHome} replace />} />
      <Route path="/patient/:tab" element={<MainLayout />} />
      <Route path="/patient" element={<Navigate to="/patient/dashboard" replace />} />
      <Route path="/" element={<Navigate to={defaultPortalHome} replace />} />
      <Route path="*" element={<Navigate to={defaultPortalHome} replace />} />
    </Routes>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PortalRouter />
        <PwaControls />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
