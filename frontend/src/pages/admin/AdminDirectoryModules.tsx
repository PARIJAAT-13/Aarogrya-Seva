import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lock,
  Loader2,
  Search,
  ShieldAlert,
  Stethoscope,
  Users,
} from 'lucide-react';

export const AdminPatientsModule: React.FC = () => {
  const [patients, setPatients] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedMasked, setSelectedMasked] = useState<any | null>(null);
  const [sensitiveData, setSensitiveData] = useState<any | null>(null);
  const [breakGlassReason, setBreakGlassReason] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPatients = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminListPatients({ search: search || undefined, page: 1, page_size: 30 });
      setPatients(res.items || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Unable to load masked patient directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  const handleViewMasked = async (patientId: number) => {
    setError('');
    setSensitiveData(null);
    setBusy(true);
    try {
      const res = await api.adminGetPatientOverview(patientId);
      setSelectedMasked(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to inspect patient metadata.');
    } finally {
      setBusy(false);
    }
  };

  const handleSensitiveReveal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMasked) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.adminSensitivePatientView(selectedMasked.id, {
        reason: breakGlassReason.trim(),
        confirm_password: confirmPassword || undefined,
      });
      setSensitiveData(res);
      setBreakGlassReason('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err?.message || 'Break-glass sensitive record access denied.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#004526]" />
            <div>
              <h2 className="text-xl font-heading font-bold text-[#18201B]">Controlled Patient Directory ({total})</h2>
              <p className="text-xs text-[#47524B]">
                Sensitive medical details and full identifiers are masked by default. Privileged unmasked views require reason + re-authentication and are immutably audited.
              </p>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadPatients();
            }}
            className="flex gap-2"
          >
            <div className="relative">
              <Search className="w-4 h-4 text-[#47524B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, village, district..."
                className="min-h-10 pl-9 pr-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
              />
            </div>
            <button type="submit" className="min-h-10 px-4 rounded-xl bg-[#004526] text-white text-sm font-semibold cursor-pointer">
              Search
            </button>
          </form>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#BA1A1A] shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className={`${selectedMasked ? 'xl:col-span-6' : 'xl:col-span-12'} bg-white border border-[#C0C9BF] rounded-2xl overflow-hidden`}>
          {loading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-[#47524B]">
              <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
              <span>Loading masked directory...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] text-xs uppercase text-[#47524B]">
                  <tr>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Masked Contact</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Consents / Docs</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECE5]">
                  {patients.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8FAF4]">
                      <td className="px-4 py-3 font-semibold text-[#18201B]">
                        {p.full_name}
                        <span className="block text-[11px] font-normal text-[#47524B]">
                          #{p.id} • {p.preferred_language}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#47524B]">
                        {p.phone_masked}
                        <span className="block">{p.email_masked}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#47524B]">
                        {p.village}, {p.district}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {p.active_consents_count} consents • {p.documents_count} docs • {p.family_members_count} family
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleViewMasked(p.id)}
                          className="min-h-9 px-3 py-1 rounded-lg bg-[#EAF3E9] text-[#004526] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Masked
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedMasked && (
          <div className="xl:col-span-6 bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E6ECE5]">
              <div>
                <h3 className="text-lg font-heading font-bold text-[#18201B]">
                  Patient #{selectedMasked.id} — {selectedMasked.full_name}
                </h3>
                <p className="text-xs text-[#47524B]">
                  {selectedMasked.email_masked} • {selectedMasked.phone_masked} • Status: {selectedMasked.account_status}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#FFEDE6] text-[#703719] text-xs font-bold inline-flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> PHI Masked
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
                <span className="text-[#47524B]">Consents</span>
                <strong className="block text-base">{selectedMasked.consents?.length || 0}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
                <span className="text-[#47524B]">Family Members</span>
                <strong className="block text-base">{selectedMasked.family_relationships?.length || 0}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
                <span className="text-[#47524B]">Document Files</span>
                <strong className="block text-base">{selectedMasked.document_metadata?.length || 0}</strong>
              </div>
            </div>

            {/* Break-glass Form */}
            <form onSubmit={handleSensitiveReveal} className="p-4 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#542105]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Audited Emergency / Support Record Reveal (Super Admin)</span>
              </div>
              <input
                type="text"
                required
                minLength={8}
                value={breakGlassReason}
                onChange={(e) => setBreakGlassReason(e.target.value)}
                placeholder="Mandatory clinical/support audit reason (min 8 chars)"
                className="w-full min-h-10 px-3 py-1.5 bg-white border border-[#C0C9BF] rounded-lg text-xs"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your admin password for re-authentication"
                className="w-full min-h-10 px-3 py-1.5 bg-white border border-[#C0C9BF] rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-10 px-4 py-1.5 rounded-lg bg-[#703719] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Authorizing...' : 'Log Audit Event & Reveal Clinical Metadata'}
              </button>
            </form>

            {sensitiveData && (
              <div className="p-4 rounded-xl bg-[#EAF3E9] border border-[#09522F] space-y-2 text-xs">
                <div className="font-bold text-[#09522F]">Audited Sensitive View Granted</div>
                <div>
                  Full Email: <strong>{sensitiveData.patient.email}</strong> • Phone:{' '}
                  <strong>{sensitiveData.patient.phone_number}</strong> • DOB:{' '}
                  <strong>{sensitiveData.patient.date_of_birth || '—'}</strong>
                </div>
                <div>Medical Records ({sensitiveData.medical_records.length}):</div>
                <ul className="list-disc pl-4 space-y-1">
                  {sensitiveData.medical_records.map((r: any) => (
                    <li key={r.id}>
                      {r.record_date}: <strong>{r.title}</strong> ({r.record_type})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminProfessionalsModule: React.FC<{
  roleFilter?: 'healthcare_professional' | 'clinic_staff' | 'healthcare_worker';
  heading?: string;
  subtitle?: string;
}> = ({
  roleFilter,
  heading = 'Healthcare Professional Credential Verification',
  subtitle = 'Review registrations, verify license details, and approve or suspend clinicians and ASHA staff.',
}) => {
  const [rows, setRows] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminListProfessionals({
        status_filter: statusFilter || undefined,
        role: roleFilter,
      });
      setRows(res || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load healthcare professionals.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter, roleFilter]);

  const handleReview = async (workerProfileId: number, decision: 'approved' | 'rejected' | 'suspended') => {
    const notes = window.prompt(`Enter credential verification notes for decision '${decision}':`);
    if (!notes || notes.trim().length < 3) return;
    setError('');
    setFeedback('');
    try {
      await api.adminReviewProfessional(workerProfileId, {
        decision,
        license_checked: decision === 'approved',
        notes: notes.trim(),
      });
      setFeedback(`Updated verification status to '${decision}' for profile #${workerProfileId}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Verification action failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Stethoscope className="w-5 h-5 text-[#004526]" />
          <div>
            <h2 className="text-xl font-heading font-bold text-[#18201B]">{heading}</h2>
            <p className="text-xs text-[#47524B]">{subtitle}</p>
          </div>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
        >
          <option value="">All Verification States</option>
          <option value="pending">Pending Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B]">
          {error}
        </div>
      )}
      {feedback && (
        <div role="status" className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="bg-white border border-[#C0C9BF] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-[#47524B]">
            <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
            <span>Loading directory...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] text-xs uppercase text-[#47524B]">
                <tr>
                  <th className="px-4 py-3">Clinician / Staff</th>
                  <th className="px-4 py-3">Qualification &amp; License</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Consented Patients</th>
                  <th className="px-4 py-3 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE5]">
                {rows.map((r) => (
                  <tr key={r.worker_profile_id} className="hover:bg-[#F8FAF4]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#18201B]">{r.full_name}</div>
                      <div className="text-xs text-[#47524B]">{r.designation} • {r.healthcare_facility}</div>
                      <div className="text-[11px] text-[#47524B]">{r.email} ({r.role})</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold">{r.qualification}</div>
                      <div className="font-mono text-[#47524B]">{r.license_number || 'License not submitted'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                          r.verification_status === 'approved'
                            ? 'bg-[#EAF3E9] text-[#09522F]'
                            : r.verification_status === 'pending'
                            ? 'bg-[#FFEDE6] text-[#703719]'
                            : 'bg-[#FFDAD6] text-[#BA1A1A]'
                        }`}
                      >
                        {r.verification_status}
                      </span>
                      {r.last_review_notes && <div className="text-[11px] text-[#47524B] mt-1">{r.last_review_notes}</div>}
                    </td>
                    <td className="px-4 py-3 font-semibold">{r.consented_patients_count}</td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleReview(r.worker_profile_id, 'approved')}
                        className="min-h-9 px-2.5 py-1 rounded-lg bg-[#EAF3E9] text-[#09522F] text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview(r.worker_profile_id, 'rejected')}
                        className="min-h-9 px-2.5 py-1 rounded-lg bg-[#FFEDE6] text-[#703719] text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview(r.worker_profile_id, 'suspended')}
                        className="min-h-9 px-2.5 py-1 rounded-lg bg-[#FFDAD6] text-[#BA1A1A] text-xs font-semibold cursor-pointer"
                      >
                        Suspend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
