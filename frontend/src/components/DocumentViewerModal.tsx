import React, { useEffect, useState } from 'react';
import { MedicalDocument } from '../types';
import { api, getToken, API_BASE } from '../services/api';
import { X, Download, FileText, Calendar, User, HardDrive, Languages, Cpu, Loader2, AlertCircle } from 'lucide-react';

interface DocumentViewerModalProps {
  document: MedicalDocument | null;
  onClose: () => void;
  onTranslateDoc?: (doc: MedicalDocument) => void;
  onExtractDoc?: (doc: MedicalDocument) => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  document: docRecord,
  onClose,
  onTranslateDoc,
  onExtractDoc,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!docRecord) {
      setBlobUrl(null);
      setFileError(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    const isPreviewable =
      docRecord.mime_type.startsWith('image/') || docRecord.mime_type === 'application/pdf';

    if (!isPreviewable) {
      setBlobUrl(null);
      return;
    }

    const loadPreview = async () => {
      setIsLoadingFile(true);
      setFileError(null);
      try {
        const token = getToken();
        const response = await fetch(api.getDocumentViewUrl(docRecord.id), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!response.ok) {
          throw new Error('Could not open this document. Please check your permissions or internet connection.');
        }
        const blob = await response.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) {
          setBlobUrl(createdUrl);
        } else {
          URL.revokeObjectURL(createdUrl);
        }
      } catch (err: any) {
        if (active) {
          setFileError(err?.message || 'Document preview could not be loaded.');
        }
      } finally {
        if (active) setIsLoadingFile(false);
      }
    };

    loadPreview();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [docRecord?.id]);

  if (!docRecord) return null;

  const isImage = docRecord.mime_type.startsWith('image/');
  const isPdf = docRecord.mime_type === 'application/pdf';

  const handleAuthenticatedDownload = async () => {
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE}/medical-documents/${docRecord.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error('Download failed.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = docRecord.original_filename;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setFileError(err?.message || 'Could not download this file.');
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`View ${docRecord.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18201B]/60"
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col border border-[#D6CFC2] shadow-lg overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#D6CFC2] bg-[#FBF7F0]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-[#EAF3E9] text-[#004526] shrink-0">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-heading text-[#18201B] leading-tight truncate">
                {docRecord.title}
              </h3>
              <p className="text-xs text-[#47524B] font-mono mt-0.5 truncate">
                {docRecord.original_filename}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onTranslateDoc && (
              <button
                type="button"
                onClick={() => {
                  onTranslateDoc(docRecord);
                  onClose();
                }}
                className="min-h-12 flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#004526] bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#C0C9BF] rounded-xl cursor-pointer"
              >
                <Languages className="w-4 h-4" aria-hidden="true" />
                <span>Translate</span>
              </button>
            )}

            {onExtractDoc && (
              <button
                type="button"
                onClick={() => {
                  onExtractDoc(docRecord);
                  onClose();
                }}
                className="min-h-12 flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#18201B] bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
              >
                <Cpu className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                <span>Extract Terms</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleAuthenticatedDownload}
              className="min-h-12 flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document viewer"
              className="min-h-12 min-w-12 flex items-center justify-center text-[#47524B] hover:text-[#18201B] rounded-xl hover:bg-[#EAF3E9] cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Metadata Banner */}
        <div className="flex flex-wrap items-center gap-4 px-5 py-3 bg-[#F5EFE4] border-b border-[#D6CFC2] text-sm text-[#47524B]">
          <div className="flex items-center gap-1.5">
            <User className="w-4 h-4 text-[#004526]" aria-hidden="true" />
            <span>
              Patient: <strong className="text-[#18201B]">{docRecord.patient_name || `#${docRecord.patient_id}`}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#004526]" aria-hidden="true" />
            <span>
              Uploaded: <strong className="text-[#18201B]">{new Date(docRecord.created_at).toLocaleDateString()}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-[#004526]" aria-hidden="true" />
            <span>
              Size: <strong className="text-[#18201B] font-mono">{formatFileSize(docRecord.file_size)}</strong>
            </span>
          </div>
          <div className="ml-auto">
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
              {docRecord.document_type.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* Content Preview Canvas */}
        <div className="flex-1 bg-[#FBF7F0] overflow-auto p-4 flex items-center justify-center">
          {isLoadingFile ? (
            <div className="flex flex-col items-center gap-2 text-[#47524B]">
              <Loader2 className="w-7 h-7 animate-spin text-[#004526]" aria-hidden="true" />
              <span>Loading document safely...</span>
            </div>
          ) : fileError ? (
            <div role="alert" className="max-w-md rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] p-5 text-[#410002] space-y-2 text-center">
              <AlertCircle className="w-7 h-7 mx-auto text-[#BA1A1A]" aria-hidden="true" />
              <p className="font-semibold">{fileError}</p>
            </div>
          ) : isImage && blobUrl ? (
            <img
              src={blobUrl}
              alt={docRecord.title}
              className="max-h-full max-w-full object-contain rounded-2xl bg-white border border-[#D6CFC2]"
            />
          ) : isPdf && blobUrl ? (
            <iframe
              src={blobUrl}
              title={docRecord.title}
              className="w-full h-full rounded-2xl border border-[#D6CFC2] bg-white"
            />
          ) : (
            <div className="text-center p-8 bg-white rounded-2xl border border-[#D6CFC2] max-w-md space-y-3">
              <FileText className="w-12 h-12 text-[#004526] mx-auto" aria-hidden="true" />
              <h4 className="text-base font-heading text-[#18201B]">Preview not available for this format</h4>
              <p className="text-sm text-[#47524B]">Download the file to open it on your device.</p>
              <button
                type="button"
                onClick={handleAuthenticatedDownload}
                className="min-h-12 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download File</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
