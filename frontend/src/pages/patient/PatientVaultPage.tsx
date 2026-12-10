import React, { useEffect, useState } from 'react';
import { api, API_BASE, getToken } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { normalizeAppLanguage, PATIENT_HUB_COPY } from '../../utils/uiText';
import { FamilyContextBanner } from '../../components/SpeakGuide';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FolderLock,
  Loader2,
  Plus,
  Share2,
  ShieldCheck,
  Syringe,
  Trash2,
  Upload,
} from 'lucide-react';

interface PatientVaultPageProps {
  onOpenUpload?: () => void;
  onNavigateTab?: (tab: string) => void;
}

export const PatientVaultPage: React.FC<PatientVaultPageProps> = ({ onOpenUpload, onNavigateTab }) => {
  const { activeFamilyMember, selectedLanguage, capabilities } = useAuth();
  const hubCopy = PATIENT_HUB_COPY[normalizeAppLanguage(selectedLanguage)];
  const uploadsEnabled = capabilities?.persistent_uploads_enabled !== false;
  const [vault, setVault] = useState<any | null>(null);
  const [grants, setGrants] = useState<any[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  // Allergy form
  const [allergen, setAllergen] = useState('');
  const [reaction, setReaction] = useState('');
  const [severity, setSeverity] = useState<'mild' | 'moderate' | 'severe'>('moderate');

  // Vaccination form
  const [vaccineName, setVaccineName] = useState('');
  const [adminDate, setAdminDate] = useState('');
  const [nextDue, setNextDue] = useState('');

  // Share Modal state
  const [shareDocId, setShareDocId] = useState<number | null>(null);
  const [shareEmail, setShareEmail] = useState('');
  const [shareHours, setShareHours] = useState(72);
  const [allowDownload, setAllowDownload] = useState(false);
  const [shareConsent, setShareConsent] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    setErr('');
    try {
      const [vRes, gRes, sRes] = await Promise.all([
        api.getPersonalHealthVault({
          family_member_id: activeFamilyMember?.id,
          category: category !== 'all' ? category : undefined,
          search: search || undefined,
        }),
        api.listShareGrants().catch(() => []),
        api.listSharedWithMe().catch(() => []),
      ]);
      setVault(vRes);
      setGrants(gRes || []);
      setSharedWithMe(sRes || []);
    } catch (e: any) {
      setErr(e?.message || 'Unable to load your Health Vault.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeFamilyMember?.id, category]);

  const handleAddAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.addAllergyRecord({
        allergen,
        reaction: reaction || undefined,
        severity,
        family_member_id: activeFamilyMember?.id,
      });
      setAllergen('');
      setReaction('');
      setMsg('Allergy record added to your Health Vault.');
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Could not add allergy record.');
    }
  };

  const handleAddVaccination = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.addVaccinationRecord({
        vaccine_name: vaccineName,
        administered_date: adminDate,
        next_due_date: nextDue || undefined,
        family_member_id: activeFamilyMember?.id,
      });
      setVaccineName('');
      setAdminDate('');
      setNextDue('');
      setMsg('Vaccination record saved.');
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Could not save vaccination.');
    }
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareDocId) return;
    setErr('');
    setMsg('');
    try {
      await api.createShareGrant({
        document_id: shareDocId,
        recipient_email: shareEmail.trim(),
        allow_download: allowDownload,
        expires_in_hours: Number(shareHours),
        consent_confirmed: shareConsent,
      });
      setShareDocId(null);
      setShareEmail('');
      setMsg('Document access shared securely with expiration and consent logged.');
      await loadAll();
    } catch (e: any) {
      setErr(e?.message || 'Could not create share grant.');
    }
  };

  const handleRevokeGrant = async (grantId: number) => {
    await api.revokeShareGrant(grantId);
    setMsg('Sharing access revoked immediately.');
    await loadAll();
  };

  const handleDownloadOwn = async (docId: number, filename: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/medical-documents/${docId}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <FamilyContextBanner onManageFamily={() => onNavigateTab?.('family_profiles')} />

      <header className="bg-white border border-[#C0C9BF] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center text-[#004526]">
            <FolderLock className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-heading text-[#18201B]">{hubCopy.vaultTitle}</h1>
            <p className="text-sm sm:text-base text-[#47524B]">
              {hubCopy.vaultDesc}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              disabled={!uploadsEnabled}
              title={!uploadsEnabled ? 'Persistent cloud storage is not configured in this environment' : undefined}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload className="w-4 h-4" /> {uploadsEnabled ? hubCopy.uploadDocBtn : 'Uploads Unavailable'}
            </button>
          )}
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('report_compare')}
              className="min-h-12 px-4 py-2.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] font-semibold cursor-pointer"
            >
              {hubCopy.analyzeCompareBtn}
            </button>
          )}
        </div>
      </header>

      {!uploadsEnabled && (
        <div role="status" className="p-4 rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] text-sm text-[#542105]">
          <strong>Notice:</strong> Persistent cloud document storage is not configured on this server, so saving new medical documents is temporarily disabled. Text translation, report simplification, Sevak AI, timeline, and reminders remain available.
        </div>
      )}

      {err && (
        <div role="alert" className="p-4 rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#BA1A1A] shrink-0" />
          <span>{err}</span>
        </div>
      )}
      {msg && (
        <div role="status" className="p-4 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Documents Vault */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-heading text-[#18201B]">Medical Documents</h2>
            {vault?.storage && (
              <p className="text-xs text-[#47524B]">
                Storage Provider: <strong className="uppercase">{vault.storage.backend}</strong> ({vault.storage.summary})
              </p>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadAll();
            }}
            className="flex flex-wrap gap-2"
          >
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
            >
              <option value="all">All Categories</option>
              <option value="medical_report">Lab Reports</option>
              <option value="prescription">Prescriptions</option>
              <option value="discharge_summary">Consultation / Discharge</option>
              <option value="other">Other Records</option>
            </select>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vault documents..."
              className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
            />
            <button type="submit" className="min-h-11 px-4 rounded-xl bg-[#004526] text-white text-sm font-semibold cursor-pointer">
              Filter
            </button>
          </form>
        </div>

        {loading ? (
          <div className="p-8 flex items-center gap-2 text-[#47524B]">
            <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
            <span>Loading vault...</span>
          </div>
        ) : (vault?.documents || []).length === 0 ? (
          <p className="text-sm text-[#47524B] py-4">No medical documents stored yet for this profile.</p>
        ) : (
          <div className="space-y-2.5">
            {vault.documents.map((d: any) => (
              <div key={d.id} className="p-4 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[#18201B]">{d.title}</div>
                  <div className="text-xs text-[#47524B]">
                    {d.document_type.replace('_', ' ')} • {d.original_filename} • Uploaded {new Date(d.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadOwn(d.id, d.original_filename)}
                    className="min-h-10 px-3 py-1.5 rounded-xl bg-white border border-[#C0C9BF] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareDocId(d.id)}
                    className="min-h-10 px-3 py-1.5 rounded-xl bg-[#EAF3E9] text-[#004526] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {shareDocId && (
          <form onSubmit={handleCreateShare} className="p-4 rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] space-y-3">
            <h3 className="text-base font-bold text-[#542105]">Share Document #{shareDocId} Securely</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
              <input
                type="email"
                required
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="Authorized recipient email"
                className="min-h-11 px-3 bg-white border border-[#C0C9BF] rounded-xl"
              />
              <select value={shareHours} onChange={(e) => setShareHours(Number(e.target.value))} className="min-h-11 px-3 bg-white border border-[#C0C9BF] rounded-xl">
                <option value={24}>Expires in 24 hours</option>
                <option value={72}>Expires in 3 days</option>
                <option value={168}>Expires in 7 days</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs font-semibold px-2 cursor-pointer">
                <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} className="w-4 h-4" />
                <span>Allow file download</span>
              </label>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" required checked={shareConsent} onChange={(e) => setShareConsent(e.target.checked)} className="w-4 h-4" />
              <span>I explicitly consent to sharing this medical document until expiration or revocation.</span>
            </label>
            <div className="flex gap-2">
              <button type="submit" className="min-h-10 px-4 py-1.5 rounded-xl bg-[#004526] text-white text-sm font-semibold cursor-pointer">
                Grant Access
              </button>
              <button type="button" onClick={() => setShareDocId(null)} className="min-h-10 px-4 py-1.5 rounded-xl bg-white border border-[#C0C9BF] text-sm font-semibold cursor-pointer">
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Allergies & Vaccinations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
          <h2 className="text-xl font-heading text-[#18201B]">Allergy Records ({vault?.allergies?.length || 0})</h2>
          <form onSubmit={handleAddAllergy} className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
            <input required value={allergen} onChange={(e) => setAllergen(e.target.value)} placeholder="Allergen (e.g. Penicillin)" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <input value={reaction} onChange={(e) => setReaction(e.target.value)} placeholder="Reaction (optional)" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <select value={severity} onChange={(e) => setSeverity(e.target.value as any)} className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
              <option value="mild">Mild</option>
              <option value="moderate">Moderate</option>
              <option value="severe">Severe</option>
            </select>
            <button type="submit" className="sm:col-span-3 min-h-11 px-4 rounded-xl bg-[#004526] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" /> Add Allergy
            </button>
          </form>
          <div className="space-y-2 text-xs">
            {(vault?.allergies || []).map((a: any) => (
              <div key={a.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex justify-between items-center">
                <div>
                  <strong className="text-sm text-[#18201B]">{a.allergen}</strong> ({a.severity})
                  {a.reaction && <div className="text-[#47524B]">Reaction: {a.reaction}</div>}
                </div>
                <button type="button" onClick={() => api.deleteAllergyRecord(a.id).then(loadAll)} aria-label="Remove allergy" className="p-2 text-[#BA1A1A] cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
          <h2 className="text-xl font-heading text-[#18201B] flex items-center gap-2">
            <Syringe className="w-5 h-5 text-[#004526]" /> Vaccinations ({vault?.vaccinations?.length || 0})
          </h2>
          <form onSubmit={handleAddVaccination} className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
            <input required value={vaccineName} onChange={(e) => setVaccineName(e.target.value)} placeholder="Vaccine Name" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <input type="date" required value={adminDate} onChange={(e) => setAdminDate(e.target.value)} aria-label="Administered date" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <input type="date" value={nextDue} onChange={(e) => setNextDue(e.target.value)} aria-label="Next due date" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <button type="submit" className="sm:col-span-3 min-h-11 px-4 rounded-xl bg-[#004526] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" /> Add Vaccination Record
            </button>
          </form>
          <div className="space-y-2 text-xs">
            {(vault?.vaccinations || []).map((v: any) => (
              <div key={v.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex justify-between items-center">
                <div>
                  <strong className="text-sm text-[#18201B]">{v.vaccine_name}</strong>
                  <div className="text-[#47524B]">Date: {v.administered_date} {v.next_due_date ? `• Next due: ${v.next_due_date}` : ''}</div>
                </div>
                <button type="button" onClick={() => api.deleteVaccinationRecord(v.id).then(loadAll)} aria-label="Delete vaccination" className="p-2 text-[#BA1A1A] cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Controlled Sharing & Shared With Me */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#004526]" />
          <h2 className="text-xl font-heading text-[#18201B]">Controlled Sharing Grants &amp; Access History</h2>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="space-y-2">
            <h3 className="font-bold uppercase text-[#47524B]">Documents You Shared ({grants.length})</h3>
            {grants.map((g) => (
              <div key={g.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex items-center justify-between gap-2">
                <div>
                  <strong>Doc #{g.document_id}</strong> to {g.recipient_email}
                  <div className="text-[#47524B]">
                    {g.is_currently_valid ? 'Active' : 'Revoked/Expired'} • Views: {g.access_count} • Download: {g.allow_download ? 'Yes' : 'View-Only'}
                  </div>
                </div>
                {g.is_currently_valid && (
                  <button type="button" onClick={() => handleRevokeGrant(g.id)} className="min-h-9 px-3 py-1 rounded-lg bg-[#FFDAD6] text-[#BA1A1A] font-semibold cursor-pointer">
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-bold uppercase text-[#47524B]">Shared With You ({sharedWithMe.length})</h3>
            {sharedWithMe.map((s) => (
              <div key={s.grant_id} className="p-3 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-between gap-2">
                <div>
                  <strong>{s.title}</strong> ({s.document_type})
                  <div className="text-[#47524B]">Expires: {new Date(s.expires_at).toLocaleString()}</div>
                </div>
                <button
                  type="button"
                  onClick={() => api.viewSharedDocument(s.grant_id).then((d) => setMsg(`Opened shared record '${d.title}' (${d.original_filename}).`)).catch((e) => setErr(e.message))}
                  className="min-h-9 px-3 py-1 rounded-lg bg-[#004526] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> View
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
