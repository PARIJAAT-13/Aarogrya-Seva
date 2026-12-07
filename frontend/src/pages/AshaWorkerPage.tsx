import React, { useState, useEffect, useCallback } from 'react';
import {
  Stethoscope,
  Search,
  ShieldCheck,
  ShieldAlert,
  FileText,
  ClipboardPlus,
  HeartHandshake,
  Languages,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { AssignedPatientOverview, WorkerFollowUpNote } from '../types';
import { SpeakButton } from '../components/SpeakGuide';

interface AshaWorkerPageProps {
  onNavigateTab: (tab: string) => void;
  onOpenSevak?: (question?: string) => void;
}

export const AshaWorkerPage: React.FC<AshaWorkerPageProps> = ({
  onNavigateTab,
  onOpenSevak,
}) => {
  const { user, selectedLanguage } = useAuth();
  const [patients, setPatients] = useState<AssignedPatientOverview[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [summaryData, setSummaryData] = useState<{
    patient: any;
    medical_records: any[];
    documents: any[];
    follow_up_notes: WorkerFollowUpNote[];
  } | null>(null);

  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Follow-up form state
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [visitType, setVisitType] = useState('Home Visit');
  const [vitalsSummary, setVitalsSummary] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [nextVisitDate, setNextVisitDate] = useState('');

  // Admin assignments view
  const [assignments, setAssignments] = useState<any[]>([]);
  const [workersList, setWorkersList] = useState<any[]>([]);
  const [assignWorkerId, setAssignWorkerId] = useState('');
  const [assignPatientId, setAssignPatientId] = useState('');
  const [assignConsent, setAssignConsent] = useState('granted');

  const loadAssignedPatients = useCallback(async () => {
    setIsLoadingList(true);
    setAccessError(null);
    try {
      const list = await api.listAssignedPatients(searchQuery.trim() || undefined);
      setPatients(list || []);
      if (user?.role === 'admin') {
        const [aList, wList] = await Promise.all([
          api.listWorkerAssignments(),
          api.listWorkers(),
        ]);
        setAssignments(aList || []);
        setWorkersList(wList?.items || wList || []);
      }
    } catch (err: any) {
      setAccessError(err?.message || 'Could not load assigned patients.');
    } finally {
      setIsLoadingList(false);
    }
  }, [searchQuery, user?.role]);

  useEffect(() => {
    loadAssignedPatients();
  }, [loadAssignedPatients]);

  const loadPatientSummary = async (patientId: number) => {
    setSelectedPatientId(patientId);
    setIsLoadingSummary(true);
    setAccessError(null);
    setStatusMsg(null);
    try {
      const data = await api.getAssignedPatientSummary(patientId);
      setSummaryData(data);
    } catch (err: any) {
      setSummaryData(null);
      setAccessError(
        err?.message || 'Access restricted: consent or active assignment is required to view this patient.'
      );
    } finally {
      setIsLoadingSummary(false);
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    setAccessError(null);
    setStatusMsg(null);
    try {
      await api.createFollowUpNote({
        patient_id: selectedPatientId,
        visit_date: visitDate,
        visit_type: visitType,
        vitals_summary: vitalsSummary.trim() || null,
        follow_up_notes: followUpNotes.trim(),
        next_visit_date: nextVisitDate || null,
      });
      setVitalsSummary('');
      setFollowUpNotes('');
      setNextVisitDate('');
      setStatusMsg('Follow-up visit note saved and logged.');
      await loadPatientSummary(selectedPatientId);
      await loadAssignedPatients();
    } catch (err: any) {
      setAccessError(err?.message || 'Failed to save follow-up visit note.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignWorkerId || !assignPatientId) return;
    try {
      await api.assignWorkerToPatient({
        worker_user_id: Number(assignWorkerId),
        patient_id: Number(assignPatientId),
        consent_status: assignConsent,
      });
      setStatusMsg('Worker assignment updated.');
      await loadAssignedPatients();
    } catch (err: any) {
      setAccessError(err?.message || 'Failed to assign worker.');
    }
  };

  if (user?.role === 'patient') {
    return (
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-[#703719] mx-auto" aria-hidden="true" />
        <h2 className="font-heading text-xl text-[#18201B]">Healthcare Worker Access Only</h2>
        <p className="text-base text-[#47524B]">
          This workspace is reserved for ASHA workers, community health staff, doctors, and administrators. You can manage worker access consent in your Profile.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#004526] text-white flex items-center justify-center shrink-0">
              <Stethoscope className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-2xl sm:text-3xl text-[#18201B]">
                ASHA & Healthcare Worker Mode
              </h1>
              <p className="text-base text-[#47524B] mt-1">
                Scoped community workflow showing only patients assigned to you with active patient consent. Every access is recorded in the audit trail.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F]">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Consent-Verified Scope</span>
          </div>
        </div>

        {/* Search Assigned Patients */}
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#47524B] absolute left-3.5 top-3.5" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assigned patients by name, village, district, or phone..."
              className="w-full min-h-12 pl-11 pr-4 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] text-base"
            />
          </div>
        </div>
      </section>

      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] p-4 text-[#09522F] flex items-center gap-2 font-semibold">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {accessError && (
        <div role="alert" className="rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] p-4 text-[#410002] flex items-start gap-2.5 font-semibold">
          <ShieldAlert className="w-5 h-5 text-[#BA1A1A] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{accessError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Assigned Patients Column */}
        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-heading text-xl text-[#18201B]">
            Assigned Patients ({patients.length})
          </h2>

          {isLoadingList ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 text-center text-[#47524B]">
              Loading assigned patients...
            </div>
          ) : patients.length === 0 ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 text-center space-y-2">
              <UserCheck className="w-7 h-7 text-[#004526] mx-auto" aria-hidden="true" />
              <p className="font-semibold text-[#18201B]">No assigned consented patients match</p>
              <p className="text-sm text-[#47524B]">
                Patients appear here once they grant access consent in their profile or are assigned by a facility administrator.
              </p>
            </div>
          ) : (
            patients.map((p) => {
              const selected = selectedPatientId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => loadPatientSummary(p.id)}
                  className={`w-full text-left rounded-2xl p-4 border cursor-pointer space-y-1.5 ${
                    selected
                      ? 'bg-[#EAF3E9] border-[#004526] ring-1 ring-[#004526]'
                      : 'bg-white border-[#C0C9BF] hover:bg-[#F8FAF4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-lg text-[#18201B]">{p.full_name}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3E9] border border-[#C0C9BF] text-xs font-bold text-[#09522F]">
                      {p.consent_status}
                    </span>
                  </div>
                  <p className="text-sm text-[#47524B]">
                    {p.village}, {p.district} • Prefers {p.preferred_language}
                  </p>
                  <p className="text-xs text-[#47524B]">
                    {p.documents_count} documents • {p.records_count} medical records
                    {p.last_follow_up_date ? ` • Last visit: ${p.last_follow_up_date}` : ''}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Patient Summary & Follow-Up Form */}
        <div className="lg:col-span-7 space-y-5">
          {isLoadingSummary ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center text-[#47524B]">
              Loading patient clinical summary...
            </div>
          ) : !summaryData ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center space-y-2">
              <Stethoscope className="w-8 h-8 text-[#004526] mx-auto" aria-hidden="true" />
              <p className="text-lg font-semibold text-[#18201B]">Select an assigned patient</p>
              <p className="text-base text-[#47524B]">
                Choose a patient on the left to review their shared records, help explain documents, or record a follow-up home visit.
              </p>
            </div>
          ) : (
            <>
              {/* Patient Banner + Assist Shortcuts */}
              <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-2xl text-[#18201B]">{summaryData.patient.full_name}</h2>
                    <p className="text-sm sm:text-base text-[#47524B]">
                      {summaryData.patient.gender} • {summaryData.patient.village}, {summaryData.patient.district}, {summaryData.patient.state}
                    </p>
                    <p className="text-sm text-[#004526] font-semibold mt-1">
                      Preferred language: {summaryData.patient.preferred_language}
                      {summaryData.patient.blood_group ? ` • Blood: ${summaryData.patient.blood_group}` : ''}
                    </p>
                  </div>
                  <SpeakButton
                    text={`Patient ${summaryData.patient.full_name} from ${summaryData.patient.village}. Preferred language ${summaryData.patient.preferred_language}.`}
                    language={selectedLanguage}
                    compact
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('ai_simplification')}
                    className="min-h-12 px-4 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>Explain Report for Patient</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('ai_translation')}
                    className="min-h-12 px-4 py-2 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Languages className="w-4 h-4" aria-hidden="true" />
                    <span>Translate Prescription</span>
                  </button>
                  {onOpenSevak && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSevak(
                          `Help me explain routine follow-up care in simple ${summaryData.patient.preferred_language}.`
                        )
                      }
                      className="min-h-12 px-4 py-2 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <HeartHandshake className="w-4 h-4" aria-hidden="true" />
                      <span>Open Sevak Assistant</span>
                    </button>
                  )}
                </div>
              </section>

              {/* Record Follow-up Visit Note */}
              <form
                onSubmit={handleCreateFollowUp}
                className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <ClipboardPlus className="w-5 h-5 text-[#004526]" aria-hidden="true" />
                  <h3 className="font-heading text-xl text-[#18201B]">Record Follow-Up Visit Note</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-[#18201B] mb-1">Visit Date *</label>
                    <input
                      required
                      type="date"
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#18201B] mb-1">Visit Type *</label>
                    <select
                      value={visitType}
                      onChange={(e) => setVisitType(e.target.value)}
                      className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                    >
                      <option value="Home Visit">Home Visit</option>
                      <option value="PHC Follow-up">PHC Follow-up</option>
                      <option value="Report Help">Report Explanation Session</option>
                      <option value="Maternal / Child Visit">Maternal / Child Visit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#18201B] mb-1">Next Follow-Up Date</label>
                    <input
                      type="date"
                      value={nextVisitDate}
                      onChange={(e) => setNextVisitDate(e.target.value)}
                      className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Observed Vitals / Measurements (optional)
                  </label>
                  <input
                    type="text"
                    value={vitalsSummary}
                    onChange={(e) => setVitalsSummary(e.target.value)}
                    placeholder="e.g., BP 126/82 mmHg, Temp 98.4 F"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Follow-Up Notes & Patient Questions *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="Document compliance check, guidance explained, or clinic referral advised..."
                    className="w-full px-3 py-2.5 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] text-base"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold cursor-pointer"
                >
                  Save Visit Note
                </button>
              </form>

              {/* Visit Notes History + Records */}
              <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
                <h3 className="font-heading text-xl text-[#18201B]">
                  Previous Follow-Up Notes ({summaryData.follow_up_notes.length})
                </h3>
                {summaryData.follow_up_notes.length === 0 ? (
                  <p className="text-sm text-[#47524B]">No ASHA follow-up visit notes recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {summaryData.follow_up_notes.map((n) => (
                      <div key={n.id} className="rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] p-3.5 space-y-1">
                        <div className="flex flex-wrap justify-between text-sm font-semibold text-[#004526]">
                          <span>{n.visit_type}</span>
                          <span className="font-mono">{n.visit_date}</span>
                        </div>
                        {n.vitals_summary && (
                          <p className="text-sm font-mono text-[#18201B]">Vitals: {n.vitals_summary}</p>
                        )}
                        <p className="text-base text-[#18201B]">{n.follow_up_notes}</p>
                        <p className="text-xs text-[#47524B]">
                          Recorded by {n.worker_name}
                          {n.next_visit_date ? ` • Next visit: ${n.next_visit_date}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <h3 className="font-heading text-xl text-[#18201B] pt-2">
                  Shared Medical Records ({summaryData.medical_records.length}) & Documents ({summaryData.documents.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {summaryData.medical_records.map((r) => (
                    <div key={r.id} className="rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] p-3 text-sm space-y-1">
                      <p className="font-bold text-[#18201B]">{r.diagnosis_summary}</p>
                      <p className="text-xs font-mono text-[#47524B]">{r.record_date} • {r.record_type}</p>
                      {r.treatment_plan && <p className="text-xs text-[#18201B]">Plan: {r.treatment_plan}</p>}
                    </div>
                  ))}
                  {summaryData.documents.map((d) => (
                    <div key={d.id} className="rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] p-3 text-sm space-y-1">
                      <p className="font-bold text-[#18201B]">{d.title}</p>
                      <p className="text-xs text-[#47524B] uppercase">{d.document_type}</p>
                      <p className="text-xs text-[#47524B] truncate">{d.original_filename}</p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Admin Worker-Patient Assignment Controls */}
      {user?.role === 'admin' && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
          <h2 className="font-heading text-xl text-[#18201B]">Admin: Assign Worker to Patient</h2>
          <form onSubmit={handleAssignSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-sm font-semibold mb-1">Healthcare Worker</label>
              <select
                required
                value={assignWorkerId}
                onChange={(e) => setAssignWorkerId(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                <option value="">Select worker...</option>
                {workersList.map((w: any) => (
                  <option key={w.user_id} value={w.user_id}>
                    {w.full_name} ({w.designation || 'Staff'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Patient</label>
              <select
                required
                value={assignPatientId}
                onChange={(e) => setAssignPatientId(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.village})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Consent Status</label>
              <select
                value={assignConsent}
                onChange={(e) => setAssignConsent(e.target.value)}
                className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
              >
                <option value="granted">Granted</option>
                <option value="pending">Pending</option>
                <option value="revoked">Revoked</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer"
            >
              Save Assignment
            </button>
          </form>

          {assignments.length > 0 && (
            <div className="text-sm space-y-1.5 pt-2 border-t border-[#E6ECE5]">
              {assignments.map((a) => (
                <div key={a.id} className="flex flex-wrap justify-between gap-2 py-1 border-b border-[#F1F5F0]">
                  <span>
                    <strong>{a.worker_name}</strong> → {a.patient_name}
                  </span>
                  <span className="font-semibold text-[#004526] uppercase">{a.consent_status}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
