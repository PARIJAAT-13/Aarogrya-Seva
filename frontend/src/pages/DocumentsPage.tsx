import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api, getToken, API_BASE } from '../services/api';
import { MedicalDocument } from '../types';
import {
  FileText,
  Search,
  Upload,
  Eye,
  Download,
  Trash2,
  Loader2,
  FolderOpen,
  Languages,
  BookmarkCheck,
  BookmarkPlus,
} from 'lucide-react';
import {
  getSavedDocuments,
  saveDocumentOffline,
  removeSavedDocument,
} from '../utils/offlineStore';
import { FamilyContextBanner } from '../components/SpeakGuide';

interface DocumentsPageProps {
  onOpenUpload: () => void;
  onViewDocument: (doc: MedicalDocument) => void;
  onTranslateDoc?: (doc: MedicalDocument) => void;
  onUnderstandDoc?: (doc: MedicalDocument) => void;
  onOpenSubTab?: (tab: string) => void;
}

export const DocumentsPage: React.FC<DocumentsPageProps> = ({
  onOpenUpload,
  onViewDocument,
  onTranslateDoc,
  onUnderstandDoc,
  onOpenSubTab,
}) => {
  const { user, activeFamilyMember, isOnline } = useAuth();
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [savedOfflineIds, setSavedOfflineIds] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [searchVal, setSearchVal] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  const loadOfflineMap = async () => {
    const saved = await getSavedDocuments();
    setSavedOfflineIds(new Set(saved.map((d) => d.id)));
  };

  const fetchDocuments = async () => {
    setIsLoading(true);
    try {
      await loadOfflineMap();
      if (!isOnline) {
        const offlineSaved = await getSavedDocuments();
        setDocuments(
          offlineSaved.map((d) => ({
            id: d.id,
            patient_id: 0,
            family_member_id: d.family_member_id,
            patient_name: d.patient_name,
            document_type: d.document_type as any,
            title: d.title,
            description: d.description || undefined,
            file_name: d.original_filename,
            original_filename: d.original_filename,
            file_size: 0,
            mime_type: 'offline/saved',
            status: 'Saved Offline',
            created_at: d.created_at,
            updated_at: d.saved_at,
          }))
        );
        return;
      }
      const data = await api.listDocuments({
        family_member_id: activeFamilyMember?.id,
        document_type: typeFilter || undefined,
        search: searchVal || undefined,
      });
      setDocuments(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [typeFilter, searchVal, activeFamilyMember?.id, isOnline]);

  const handleAuthenticatedDownload = async (doc: MedicalDocument) => {
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/medical-documents/${doc.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.original_filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err?.message || 'Could not download document.');
    }
  };

  const handleToggleOfflineSave = async (doc: MedicalDocument) => {
    if (savedOfflineIds.has(doc.id)) {
      await removeSavedDocument(doc.id);
    } else {
      await saveDocumentOffline({
        id: doc.id,
        title: doc.title,
        document_type: doc.document_type,
        patient_name: doc.patient_name,
        family_member_id: doc.family_member_id,
        original_filename: doc.original_filename,
        description: doc.description,
        created_at: doc.created_at,
      });
    }
    await loadOfflineMap();
  };

  const handleDelete = async (docId: number) => {
    if (!window.confirm('Remove this saved document?')) return;
    setActionLoading(docId);
    try {
      await api.deleteDocument(docId);
      await fetchDocuments();
    } catch (err: any) {
      alert(err.message || 'Could not remove document.');
    } finally {
      setActionLoading(null);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getTypeLabel = (type: string) => {
    const map: Record<string, string> = {
      prescription: 'Prescription',
      discharge_summary: 'Discharge Paper',
      medical_report: 'Lab Report',
      other: 'Health Document',
    };
    return map[type] || 'Health Document';
  };

  return (
    <div className="space-y-6">
      {onOpenSubTab && <FamilyContextBanner onManageFamily={() => onOpenSubTab('family_profiles')} />}
      {/* Header + Quick Sub-Tools inside My Documents */}
      <header className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
              My Documents
            </h1>
            <p className="text-base text-[#47524B]">
              Store medical papers, translate them into your language, or see reports in simple words.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="min-h-12 inline-flex items-center justify-center gap-2 px-5 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer shrink-0"
          >
            <Upload className="w-5 h-5" aria-hidden="true" />
            <span>Upload Document</span>
          </button>
        </div>

        {/* Document Tool Switcher */}
        {onOpenSubTab && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onOpenSubTab('ai_simplification')}
              className="min-h-12 p-4 bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-lg font-heading text-[#18201B]">Understand My Report</div>
                <div className="text-sm text-[#47524B]">Explain test results &amp; medicines</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSubTab('ai_translation')}
              className="min-h-12 p-4 bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-lg font-heading text-[#18201B]">Translate a Medical Document</div>
                <div className="text-sm text-[#47524B]">Read papers in English, हिन्दी, or తెలుగు</div>
              </div>
            </button>
          </div>
        )}
      </header>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-[#47524B] absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="doc-search-input" className="sr-only">
            Search saved documents
          </label>
          <input
            id="doc-search-input"
            type="text"
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
            placeholder="Search saved documents by name..."
            className="w-full min-h-12 pl-12 pr-4 py-2 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
          />
        </div>

        <select
          aria-label="Filter by document type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="min-h-12 px-4 py-2 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
        >
          <option value="">All Document Types</option>
          <option value="prescription">Prescriptions</option>
          <option value="discharge_summary">Discharge Papers</option>
          <option value="medical_report">Lab Reports</option>
          <option value="other">Other Files</option>
        </select>
      </div>

      {/* Document Cards List (Mobile-first single column) */}
      {isLoading ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-12 text-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-[#004526] mx-auto" aria-hidden="true" />
          <p className="text-base text-[#47524B]">Loading your saved documents...</p>
        </div>
      ) : documents.length === 0 ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-10 text-center space-y-3">
          <FolderOpen className="w-10 h-10 text-[#004526] mx-auto" aria-hidden="true" />
          <h2 className="text-xl font-heading text-[#18201B]">No Saved Documents Yet</h2>
          <p className="text-base text-[#47524B] max-w-md mx-auto">
            Tap &ldquo;Upload Document&rdquo; to save a prescription photo, lab report, or PDF file here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {documents.map((doc) => {
            const downloadUrl = api.getDocumentDownloadUrl(doc.id);
            const canDelete = user?.role === 'admin' || doc.uploaded_by_id === user?.id;

            return (
              <article
                key={doc.id}
                className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-0.5 rounded-full text-sm font-semibold bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
                      {getTypeLabel(doc.document_type)}
                    </span>
                    <span className="text-sm text-[#47524B]">
                      {new Date(doc.created_at).toLocaleDateString()} • {formatFileSize(doc.file_size)}
                    </span>
                  </div>
                  <h2 className="text-xl font-heading text-[#18201B] truncate">{doc.title}</h2>
                  <p className="text-base text-[#47524B] truncate">
                    {doc.patient_name ? `Patient: ${doc.patient_name} • ` : ''}
                    {doc.original_filename}
                  </p>
                </div>

                {/* Clear Icon + Text Action Buttons (min-h-12) */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onUnderstandDoc && (
                    <button
                      type="button"
                      onClick={() => onUnderstandDoc(doc)}
                      className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
                    >
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      <span>Understand</span>
                    </button>
                  )}

                  {onTranslateDoc && (
                    <button
                      type="button"
                      onClick={() => onTranslateDoc(doc)}
                      className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-[#004526] bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#C0C9BF] rounded-xl cursor-pointer"
                    >
                      <Languages className="w-4 h-4" aria-hidden="true" />
                      <span>Translate</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onViewDocument(doc)}
                    className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
                  >
                    <Eye className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                    <span>View</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAuthenticatedDownload(doc)}
                    disabled={!isOnline}
                    className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                    <span>Download</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleOfflineSave(doc)}
                    className={`min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium border rounded-xl cursor-pointer ${
                      savedOfflineIds.has(doc.id)
                        ? 'bg-[#EAF3E9] text-[#09522F] border-[#004526]'
                        : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                    }`}
                  >
                    {savedOfflineIds.has(doc.id) ? (
                      <>
                        <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Saved Offline</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                        <span>Save Offline</span>
                      </>
                    )}
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id)}
                      disabled={actionLoading === doc.id}
                      className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#BA1A1A] bg-white hover:bg-[#FFDAD6] border border-[#C0C9BF] rounded-xl cursor-pointer"
                    >
                      {actionLoading === doc.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
