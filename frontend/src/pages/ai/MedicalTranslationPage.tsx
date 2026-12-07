import React, { useState, useEffect, useRef } from 'react';
import {
  Languages,
  Upload,
  FileText,
  Copy,
  Download,
  Check,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth, SUPPORTED_LANGUAGES } from '../../context/AuthContext';
import {
  Patient,
  MedicalDocument,
  TranslationRecord,
  TranslationComparisonResult,
} from '../../types';
import { AppLanguage, normalizeAppLanguage, UI_COPY } from '../../utils/uiText';
import { SpeakButton } from '../../components/SpeakGuide';

interface MedicalTranslationPageProps {
  initialDocument?: MedicalDocument | null;
  initialText?: string;
  patients: Patient[];
  documents: MedicalDocument[];
}

const LANGUAGE_PILLS: Array<{ code: AppLanguage; label: string }> = SUPPORTED_LANGUAGES.map((l) => ({
  code: l.code as AppLanguage,
  label: l.native,
}));

export const MedicalTranslationPage: React.FC<MedicalTranslationPageProps> = ({
  initialDocument = null,
  initialText = '',
  patients = [],
  documents = [],
}) => {
  const { user, selectedLanguage } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);
  const disclaimerText = UI_COPY[appLang].disclaimer;

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sourceText, setSourceText] = useState(initialText || '');
  const [sourceLanguage, setSourceLanguage] = useState<'Auto' | AppLanguage>('Auto');
  const [targetLanguage, setTargetLanguage] = useState<AppLanguage>(
    appLang === 'English' ? 'Hindi' : appLang
  );
  const [detectedLanguage, setDetectedLanguage] = useState<string>('English');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [confidenceScore, setConfidenceScore] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [selectedPatientId, setSelectedPatientId] = useState<number | ''>('');
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | ''>(
    initialDocument ? initialDocument.id : ''
  );

  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<TranslationComparisonResult | null>(null);
  const [isComparisonModalOpen, setIsComparisonModalOpen] = useState(false);

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const [history, setHistory] = useState<TranslationRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const isWorkerOrAdmin = user?.role === 'healthcare_worker' || user?.role === 'admin';

  useEffect(() => {
    if (appLang !== 'English') {
      setTargetLanguage(appLang);
    }
  }, [appLang]);

  useEffect(() => {
    if (initialDocument) {
      setSelectedDocumentId(initialDocument.id);
      setSelectedPatientId(initialDocument.patient_id);
      handleExtractFromExistingDoc(initialDocument.id);
    }
  }, [initialDocument]);

  useEffect(() => {
    fetchHistory();
  }, [selectedPatientId]);

  const fetchHistory = async () => {
    try {
      setLoadingHistory(true);
      const params: Record<string, any> = { limit: 15 };
      if (selectedPatientId) params.patient_id = Number(selectedPatientId);
      const data = await api.listTranslations(params);
      setHistory(data || []);
    } catch (err) {
      console.error('Failed to load translation history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFileName(file.name);
    setError(null);
    setWarning(null);
    setStatusMessage(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      setIsExtracting(true);
      const result = await api.extractDocumentText(formData);
      setSourceText(result.extracted_text || '');
      const det = result.detected_language || 'English';
      setDetectedLanguage(det);
      if (result.warning) {
        setWarning(result.warning);
      } else {
        setStatusMessage(`Document "${file.name}" was read successfully. Choose your target language and tap Translate Document.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not read words from this file. Please try a clearer photo or PDF.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleExtractFromExistingDoc = async (docId: number) => {
    setError(null);
    setWarning(null);
    setStatusMessage(null);
    const formData = new FormData();
    formData.append('document_id', docId.toString());

    try {
      setIsExtracting(true);
      const result = await api.extractDocumentText(formData);
      setSourceText(result.extracted_text || '');
      setDetectedLanguage(result.detected_language || 'English');
      if (result.warning) {
        setWarning(result.warning);
      } else {
        setStatusMessage('Saved document loaded. Tap Translate Document when ready.');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not read the selected document.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleTranslate = async () => {
    if (!sourceText.trim()) {
      setError('Please upload a document or type medical text before translating.');
      return;
    }

    try {
      setIsTranslating(true);
      setError(null);
      setWarning(null);
      setStatusMessage(null);

      const res = await api.translateMedicalText({
        text: sourceText,
        target_language: targetLanguage,
        source_language: sourceLanguage === 'Auto' ? 'auto' : sourceLanguage,
        patient_id: selectedPatientId ? Number(selectedPatientId) : undefined,
        document_id: selectedDocumentId ? Number(selectedDocumentId) : undefined,
        document_type: 'medical_document',
      });

      setTranslatedText(res.translated_text);
      setDetectedLanguage(res.source_language);
      setConfidenceScore(res.confidence_score);
      if (res.status === 'Unsupported Language' || res.status === 'Translation Unavailable') {
        setError(
          `Translation into ${targetLanguage} could not be completed (${res.status}). Original text is kept intact to avoid inaccurate advice.`
        );
      } else if (res.status && res.status.toLowerCase().includes('fallback')) {
        setWarning(
          `Used offline clinical dictionary fallback for ${targetLanguage}. Some words may remain in English — please review with a doctor or ASHA worker.`
        );
      } else {
        setStatusMessage(`Translation to ${LANGUAGE_PILLS.find((l) => l.code === targetLanguage)?.label || targetLanguage} is ready.`);
      }
      fetchHistory();
    } catch (err: any) {
      setError(err?.message || 'Translation could not be completed. Please try again.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCompare = async () => {
    if (!sourceText.trim()) {
      setError('Please enter or upload medical text first.');
      return;
    }
    try {
      setIsComparing(true);
      setError(null);
      const result = await api.compareTranslations({
        text: sourceText,
        target_language: targetLanguage,
        source_language: sourceLanguage === 'Auto' ? detectedLanguage : sourceLanguage,
      });
      setComparisonResult(result);
      setIsComparisonModalOpen(true);
    } catch (err: any) {
      setError(err?.message || 'Could not compare translation options.');
    } finally {
      setIsComparing(false);
    }
  };

  const handleCopy = () => {
    if (!translatedText) return;
    navigator.clipboard.writeText(translatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!translatedText) return;
    const element = document.createElement('a');
    const fileContent = `AAROGYASEVA - TRANSLATED MEDICAL DOCUMENT
Date: ${new Date().toLocaleString()}
Original Language: ${detectedLanguage}
Translated To: ${targetLanguage}

--- ORIGINAL TEXT ---
${sourceText}

--- TRANSLATED TEXT (${targetLanguage}) ---
${translatedText}

Note: ${disclaimerText}
`;
    const file = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = `AarogyaSeva_Translation_${targetLanguage}_${Date.now()}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <header className="space-y-3">
        <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
          Translate a Medical Document
        </h1>
        <p className="text-base text-[#47524B]">
          Upload a prescription, discharge paper, or lab report to read it in English, हिन्दी, తెలుగు, मराठी, ગુજરાતી, বাংলা, தமிழ், or ಕನ್ನಡ.
        </p>
        {/* Step-by-Step Progress Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs sm:text-sm font-semibold">
          <div className={`px-3 py-2 rounded-xl border ${sourceText ? 'bg-[#EAF3E9] border-[#004526] text-[#004526]' : 'bg-white border-[#D6CFC2] text-[#18201B]'}`}>
            1. Select / Upload Paper
          </div>
          <div className={`px-3 py-2 rounded-xl border ${sourceText ? 'bg-[#EAF3E9] border-[#004526] text-[#004526]' : 'bg-white border-[#D6CFC2] text-[#47524B]'}`}>
            2. Choose Target Language
          </div>
          <div className={`px-3 py-2 rounded-xl border ${isTranslating || translatedText ? 'bg-[#EAF3E9] border-[#004526] text-[#004526]' : 'bg-white border-[#D6CFC2] text-[#47524B]'}`}>
            3. Translate Safely
          </div>
          <div className={`px-3 py-2 rounded-xl border ${translatedText ? 'bg-[#004526] border-[#004526] text-white' : 'bg-white border-[#D6CFC2] text-[#47524B]'}`}>
            4. Read or Download
          </div>
        </div>
      </header>

      {/* Large Dashed Upload Area */}
      <section
        aria-label="Upload medical document"
        className="bg-white border-2 border-dashed border-[#C0C9BF] rounded-2xl p-6 sm:p-8 text-center space-y-4"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center mx-auto">
          <Upload className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-heading text-[#18201B]">
            Upload your prescription or medical paper
          </h2>
          <p className="text-base text-[#47524B]">
            Phone photos (JPG, PNG) or PDF files
          </p>
          {uploadFileName && (
            <p className="text-base font-semibold text-[#09522F] pt-1">
              Selected file: {uploadFileName}
            </p>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={handleFileSelect}
          className="sr-only"
          aria-label="Choose a photo or PDF file to upload"
        />

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isExtracting}
            className="min-h-12 inline-flex items-center justify-center gap-2.5 px-6 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer disabled:opacity-50"
          >
            {isExtracting ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Reading Document...</span>
              </>
            ) : (
              <>
                <Upload className="w-5 h-5" aria-hidden="true" />
                <span>Upload Document</span>
              </>
            )}
          </button>

          {documents.length > 0 && (
            <div className="w-full sm:w-auto min-w-[240px]">
              <label htmlFor="saved-doc-select" className="sr-only">
                Or pick a saved document
              </label>
              <select
                id="saved-doc-select"
                value={selectedDocumentId}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : '';
                  setSelectedDocumentId(val);
                  if (val) handleExtractFromExistingDoc(Number(val));
                }}
                className="w-full min-h-12 px-4 py-2 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              >
                <option value="">Or choose a saved document...</option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {isWorkerOrAdmin && patients.length > 0 && (
          <div className="max-w-md mx-auto pt-2 text-left">
            <label htmlFor="patient-link-select" className="block text-sm font-semibold text-[#18201B] mb-1">
              Link to Patient Record (Optional)
            </label>
            <select
              id="patient-link-select"
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value ? Number(e.target.value) : '')}
              className="w-full min-h-12 px-4 py-2 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
            >
              <option value="">No specific patient</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.village})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Progress / Status / Error Feedback Banners */}
      {(isExtracting || isTranslating) && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl flex items-center gap-3 text-base text-[#09522F] font-medium"
        >
          <RefreshCw className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
          <span>
            {isExtracting
              ? 'Reading the words from your document. Please wait...'
              : `Translating your document into ${LANGUAGE_PILLS.find((l) => l.code === targetLanguage)?.label || targetLanguage}...`}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] rounded-2xl flex items-start gap-3 text-base text-[#18201B]"
        >
          <AlertCircle className="w-5 h-5 text-[#BA1A1A] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong className="font-bold text-[#BA1A1A]">Unable to complete: </strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      {warning && (
        <div
          role="alert"
          className="p-4 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3 text-base text-[#542105]"
        >
          <AlertCircle className="w-5 h-5 text-[#703719] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{warning}</span>
        </div>
      )}

      {statusMessage && !error && !isExtracting && !isTranslating && (
        <div
          role="status"
          className="p-4 bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl flex items-center gap-3 text-base text-[#09522F] font-medium"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Language Selection & Translate Action Card */}
      <section
        aria-label="Language options"
        className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Source Language Selector */}
          <div className="space-y-2">
            <span className="block text-base font-semibold text-[#18201B]">
              Document Language (Original)
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Source language">
              {(['Auto', ...LANGUAGE_PILLS.map((l) => l.code)] as const).map((src) => {
                const active = sourceLanguage === src;
                const display =
                  src === 'Auto'
                    ? 'Auto Detect'
                    : LANGUAGE_PILLS.find((l) => l.code === src)?.label || src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceLanguage(src)}
                    aria-pressed={active}
                    className={`min-h-12 px-3.5 py-2 rounded-full text-sm sm:text-base font-semibold border cursor-pointer ${
                      active
                        ? 'bg-[#004526] text-white border-[#004526]'
                        : 'bg-[#FBF7F0] text-[#18201B] border-[#D6CFC2] hover:bg-[#EAF3E9]'
                    }`}
                  >
                    {display}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Language Selector */}
          <div className="space-y-2">
            <span className="block text-base font-semibold text-[#18201B]">
              Translate Into
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Target language">
              {LANGUAGE_PILLS.map((langOption) => {
                const active = targetLanguage === langOption.code;
                return (
                  <button
                    key={langOption.code}
                    type="button"
                    onClick={() => setTargetLanguage(langOption.code)}
                    aria-pressed={active}
                    className={`min-h-12 px-5 py-2 rounded-full text-base font-semibold border cursor-pointer ${
                      active
                        ? 'bg-[#004526] text-white border-[#004526]'
                        : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                    }`}
                  >
                    {langOption.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#C0C9BF] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCompare}
            disabled={isComparing || isTranslating || isExtracting || !sourceText.trim()}
            className="min-h-12 inline-flex items-center gap-2 px-5 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer disabled:opacity-50"
          >
            {isComparing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Comparing...</span>
              </>
            ) : (
              <>
                <Languages className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                <span>Compare Translation Options</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleTranslate}
            disabled={isTranslating || isExtracting || !sourceText.trim()}
            className="min-h-12 inline-flex items-center justify-center gap-2.5 px-6 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer disabled:opacity-50"
          >
            {isTranslating ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Translating...</span>
              </>
            ) : (
              <>
                <Languages className="w-5 h-5" aria-hidden="true" />
                <span>Translate Document</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Side-by-Side (Desktop) / Stacked (Mobile) Original & Translated Text Panels */}
      <section aria-label="Original and translated document text" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Original Text Panel */}
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-col min-h-[380px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#C0C9BF]">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#004526]" aria-hidden="true" />
              <h2 className="text-lg font-heading text-[#18201B]">
                Original Text ({detectedLanguage})
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setSourceText(
                  'Patient Name: Ramesh Kumar\nDiagnosis: High Blood Pressure and Diabetes.\nMedicines:\n1. Tab Amlodipine 5 mg — Take 1 tablet once daily in the morning.\n2. Tab Metformin 500 mg — Take 1 tablet twice daily after meals.\n3. Tab Paracetamol 650 mg — Only if fever or headache.\nAdvice: Eat less salt. Walk 30 minutes daily. Return in 2 weeks.'
                );
                setDetectedLanguage('English');
                setError(null);
              }}
              className="min-h-12 px-3.5 py-2 text-base font-semibold text-[#004526] bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              Load Sample Paper
            </button>
          </div>

          <label htmlFor="original-medical-text" className="sr-only">
            Original medical text
          </label>
          <textarea
            id="original-medical-text"
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Your uploaded document text will appear here. You can also type or paste prescription words here..."
            className="flex-1 w-full min-h-[260px] text-lg leading-relaxed text-[#18201B] p-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl resize-y"
          />
        </div>

        {/* Translated Text Panel */}
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-col min-h-[380px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#C0C9BF]">
            <div className="flex items-center gap-2">
              <Languages className="w-5 h-5 text-[#004526]" aria-hidden="true" />
              <h2 className="text-lg font-heading text-[#18201B]">
                Translated Text ({LANGUAGE_PILLS.find((l) => l.code === targetLanguage)?.label || targetLanguage})
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {translatedText && <SpeakButton text={translatedText} language={targetLanguage} compact />}
              {(translatedText || uploadFileName) && (
                <button
                  type="button"
                  onClick={() => {
                    setSourceText('');
                    setTranslatedText('');
                    setUploadFileName('');
                    setSelectedDocumentId('');
                    setStatusMessage(null);
                    setError(null);
                    setWarning(null);
                  }}
                  className="min-h-12 px-3 py-1.5 rounded-xl bg-[#FBF7F0] border border-[#D6CFC2] text-sm font-semibold text-[#18201B] cursor-pointer"
                >
                  Upload Another
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!translatedText}
                className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer disabled:opacity-40"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-[#09522F]" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                disabled={!translatedText}
                className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer disabled:opacity-40"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div
            aria-live="polite"
            className="flex-1 min-h-[260px] overflow-y-auto p-4 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-lg leading-relaxed text-[#18201B] whitespace-pre-wrap"
          >
            {isTranslating ? (
              <div className="h-full flex flex-col items-center justify-center text-[#47524B] gap-3 py-10">
                <RefreshCw className="w-6 h-6 animate-spin text-[#004526]" aria-hidden="true" />
                <span>Translating text carefully...</span>
              </div>
            ) : translatedText ? (
              translatedText
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-[#47524B] text-center p-4">
                <Languages className="w-8 h-8 text-[#004526] mb-2" aria-hidden="true" />
                <p>Tap &ldquo;Translate Document&rdquo; to read the translated words here.</p>
              </div>
            )}
          </div>

          {confidenceScore !== null && (
            <div className="pt-3 mt-3 border-t border-[#C0C9BF] flex items-center justify-between text-sm text-[#47524B]">
              <span>Medicine names &amp; dosages checked</span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF3E9] text-[#09522F] font-semibold">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Ready to read</span>
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Brief Calm Safety Note */}
      <div className="p-4 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3 text-base text-[#542105]">
        <Info className="w-5 h-5 text-[#703719] shrink-0 mt-0.5" aria-hidden="true" />
        <span>{disclaimerText}</span>
      </div>

      {/* Saved Translation History */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-[#004526]" aria-hidden="true" />
            <h2 className="text-xl font-heading text-[#18201B]">Recent Translations</h2>
          </div>
          <span className="text-sm font-medium text-[#47524B]">{history.length} saved</span>
        </div>

        {loadingHistory ? (
          <p className="text-base text-[#47524B] py-4">Loading recent translations...</p>
        ) : history.length === 0 ? (
          <p className="text-base text-[#47524B] py-4">No saved translations yet.</p>
        ) : (
          <div className="space-y-3">
            {history.slice(0, 6).map((record) => (
              <div
                key={record.id}
                className="p-4 bg-[#F8FAF4] border border-[#C0C9BF] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-0.5 rounded-full text-sm font-semibold bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
                      {record.source_language} → {record.target_language}
                    </span>
                    <span className="text-sm text-[#47524B]">
                      {new Date(record.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-base text-[#18201B] truncate">{record.translated_text}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSourceText(record.original_text);
                    setTranslatedText(record.translated_text);
                    setTargetLanguage((record.target_language as any) || 'Hindi');
                    setDetectedLanguage(record.source_language);
                    setConfidenceScore(record.confidence_score);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-12 px-4 py-2 text-base font-semibold text-[#004526] bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl shrink-0 cursor-pointer"
                >
                  Open Again
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Translation Comparison Dialog */}
      {isComparisonModalOpen && comparisonResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18201B]/50"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-[#C0C9BF] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#C0C9BF]">
              <h2 id="compare-modal-title" className="text-xl font-heading text-[#18201B]">
                Compare Translation Versions ({comparisonResult.target_language})
              </h2>
              <button
                type="button"
                onClick={() => setIsComparisonModalOpen(false)}
                className="min-h-12 px-3 inline-flex items-center gap-1.5 text-base font-medium text-[#18201B] border border-[#C0C9BF] rounded-xl hover:bg-[#EAF3E9] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-[#C0C9BF] bg-[#F8FAF4] flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="text-base font-heading text-[#18201B] pb-2 border-b border-[#C0C9BF]">
                      Standard Translation
                    </h3>
                    <p className="text-base text-[#18201B] leading-relaxed whitespace-pre-wrap pt-3">
                      {comparisonResult.existing_service_translation}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTranslatedText(comparisonResult.existing_service_translation);
                      setIsComparisonModalOpen(false);
                    }}
                    className="min-h-12 w-full py-2.5 bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] text-[#18201B] text-base font-semibold rounded-xl cursor-pointer"
                  >
                    Use This Version
                  </button>
                </div>

                <div className="p-4 rounded-2xl border border-[#004526] bg-[#EAF3E9]/50 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="text-base font-heading text-[#004526] pb-2 border-b border-[#C0C9BF]">
                      Recommended Clear Translation
                    </h3>
                    <p className="text-base text-[#18201B] leading-relaxed whitespace-pre-wrap pt-3">
                      {comparisonResult.openai_translation}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTranslatedText(comparisonResult.openai_translation);
                      setIsComparisonModalOpen(false);
                    }}
                    className="min-h-12 w-full py-2.5 bg-[#004526] hover:bg-[#1B5E3A] text-white text-base font-semibold rounded-xl cursor-pointer"
                  >
                    Use Recommended Version
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
