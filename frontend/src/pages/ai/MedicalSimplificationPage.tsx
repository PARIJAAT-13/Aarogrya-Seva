import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  Pill,
  Info,
  History,
  BookOpen,
  UserCheck,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth, SUPPORTED_LANGUAGES } from '../../context/AuthContext';
import {
  SimplificationResult,
  MedicalEntityResult,
  MedicalTermItem,
  SimplificationRecord,
  MedicalDocument,
} from '../../types';
import { AppLanguage, normalizeAppLanguage, UI_COPY } from '../../utils/uiText';
import { SpeakButton } from '../../components/SpeakGuide';

interface ParsedLabReading {
  name: string;
  value: string;
  status: 'Normal' | 'Slightly Low' | 'Needs Review';
  meaning: string;
}

function extractLabReadingsFromText(text: string): ParsedLabReading[] {
  const readings: ParsedLabReading[] = [];

  const hbMatch = text.match(/hemoglobin(?:\s*\(hb\))?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(g\/dl)?/i);
  if (hbMatch) {
    const val = parseFloat(hbMatch[1]);
    readings.push({
      name: 'Hemoglobin (Blood Strength)',
      value: `${hbMatch[1]} ${hbMatch[2] || 'g/dL'}`,
      status: val < 12.0 ? 'Slightly Low' : 'Normal',
      meaning:
        val < 12.0
          ? 'Hemoglobin carries oxygen in your blood. A slightly low level can make you feel tired; iron-rich foods and doctor advice can help.'
          : 'Your blood hemoglobin level is within the healthy range.',
    });
  }

  const sugarMatch = text.match(/(?:fasting\s+blood\s+sugar|blood\s+sugar|glucose|fbs)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mg\/dl)?/i);
  if (sugarMatch) {
    const val = parseFloat(sugarMatch[1]);
    readings.push({
      name: 'Blood Sugar (Glucose)',
      value: `${sugarMatch[1]} ${sugarMatch[2] || 'mg/dL'}`,
      status: val > 125 ? 'Needs Review' : 'Normal',
      meaning:
        val > 125
          ? 'Your blood sugar reading is above the usual fasting range. Show this reading to your clinic doctor.'
          : 'Your blood sugar level looks normal.',
    });
  }

  const bpMatch = text.match(/(?:blood\s+pressure|bp)\s*[:\-]?\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*(mmhg)?/i);
  if (bpMatch) {
    const sys = parseInt(bpMatch[1], 10);
    const dia = parseInt(bpMatch[2], 10);
    const high = sys >= 140 || dia >= 90;
    readings.push({
      name: 'Blood Pressure',
      value: `${sys}/${dia} mmHg`,
      status: high ? 'Needs Review' : 'Normal',
      meaning: high
        ? 'Your blood pressure reading is higher than the usual target. Take your prescribed tablets regularly and limit salt.'
        : 'Your blood pressure reading is in a healthy range.',
    });
  }

  return readings;
}

const SAMPLE_REPORT_TEXT = `PRIMARY HEALTH CENTRE LAB & PRESCRIPTION SUMMARY
Patient: Anita Devi
Lab Readings:
- Hemoglobin: 10.8 g/dL
- Fasting Blood Sugar: 96 mg/dL
- Blood Pressure: 124/80 mmHg

Diagnosis: Mild Anemia and Hypertension maintenance.
Medicines:
1. Tab Amlodipine 5 mg PO once daily in the morning.
2. Tab Ferrous Sulfate (Iron) 100 mg PO once daily after lunch with water.
Instructions: Eat green leafy vegetables, jaggery, and pulses. Do not skip blood pressure tablets. Follow up with your ASHA worker or clinic doctor in 2 weeks.`;

export const MedicalSimplificationPage: React.FC = () => {
  const { selectedLanguage } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);
  const disclaimerText = UI_COPY[appLang].disclaimer;

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [inputText, setInputText] = useState(SAMPLE_REPORT_TEXT);
  const [targetLanguage, setTargetLanguage] = useState<AppLanguage>(appLang);
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | ''>('');

  const [simplificationResult, setSimplificationResult] = useState<SimplificationResult | null>(null);
  const [entityResult, setEntityResult] = useState<MedicalEntityResult | null>(null);
  const [labReadings, setLabReadings] = useState<ParsedLabReading[]>([]);

  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'explain' | 'history' | 'dictionary'>('explain');
  const [dictionaryTerms, setDictionaryTerms] = useState<MedicalTermItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingDict, setLoadingDict] = useState(false);

  const [history, setHistory] = useState<SimplificationRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    setTargetLanguage(appLang);
  }, [appLang]);

  useEffect(() => {
    api
      .listDocuments()
      .then((docs) => setDocuments(docs || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === 'dictionary') fetchDictionary();
    if (activeTab === 'history') fetchHistory();
  }, [activeTab, searchQuery]);

  const fetchDictionary = async () => {
    try {
      setLoadingDict(true);
      const params: Record<string, any> = {};
      if (searchQuery) params.query = searchQuery;
      const terms = await api.listTerminology(params);
      setDictionaryTerms(terms || []);
    } catch (err) {
      console.error('Failed to load simple health terms:', err);
    } finally {
      setLoadingDict(false);
    }
  };

  const fetchHistory = async () => {
    try {
      setLoadingHistory(true);
      const data = await api.listSimplifications({ limit: 20 });
      setHistory(data || []);
    } catch (err) {
      console.error('Failed to load saved explanations:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.append('file', file);
    try {
      setIsReadingFile(true);
      const res = await api.extractDocumentText(formData);
      setInputText(res.extracted_text || '');
      if (res.warning) setError(res.warning);
    } catch (err: any) {
      setError(err?.message || 'Could not read words from this file.');
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleSelectSavedDoc = async (docId: number) => {
    setError(null);
    const formData = new FormData();
    formData.append('document_id', docId.toString());
    try {
      setIsReadingFile(true);
      const res = await api.extractDocumentText(formData);
      setInputText(res.extracted_text || '');
    } catch (err: any) {
      setError(err?.message || 'Could not read the selected report.');
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleExplainReport = async () => {
    if (!inputText.trim()) {
      setError('Please upload a report, pick a saved document, or type report text first.');
      return;
    }

    try {
      setIsProcessing(true);
      setError(null);
      setLabReadings(extractLabReadingsFromText(inputText));

      const [simpRes, nerRes] = await Promise.allSettled([
        api.simplifyMedicalText({
          text: inputText,
          target_language: targetLanguage,
          document_id: selectedDocId ? Number(selectedDocId) : undefined,
        }),
        api.extractEntities({
          text: inputText,
          source_type: 'medical_report',
          document_id: selectedDocId ? Number(selectedDocId) : undefined,
        }),
      ]);

      if (simpRes.status === 'fulfilled') {
        setSimplificationResult(simpRes.value);
      } else {
        throw simpRes.reason;
      }

      if (nerRes.status === 'fulfilled') {
        setEntityResult(nerRes.value);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not explain this report right now. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopy = () => {
    if (!simplificationResult?.simplified_text) return;
    navigator.clipboard.writeText(simplificationResult.simplified_text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
            Understand My Report
          </h1>
          <p className="text-base text-[#47524B]">
            Upload your lab report or prescription to see test results and medicine instructions in simple words.
          </p>
        </div>

        {/* Clean Section Switch */}
        <div className="inline-flex flex-wrap gap-1.5 bg-white border border-[#C0C9BF] rounded-2xl p-1">
          <button
            type="button"
            onClick={() => setActiveTab('explain')}
            className={`min-h-12 px-4 py-2 text-base font-semibold rounded-xl cursor-pointer ${
              activeTab === 'explain'
                ? 'bg-[#004526] text-white'
                : 'text-[#18201B] hover:bg-[#EAF3E9]'
            }`}
          >
            Report Helper
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-12 inline-flex items-center gap-1.5 px-4 py-2 text-base font-semibold rounded-xl cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#004526] text-white'
                : 'text-[#18201B] hover:bg-[#EAF3E9]'
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>Saved</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dictionary')}
            className={`min-h-12 inline-flex items-center gap-1.5 px-4 py-2 text-base font-semibold rounded-xl cursor-pointer ${
              activeTab === 'dictionary'
                ? 'bg-[#004526] text-white'
                : 'text-[#18201B] hover:bg-[#EAF3E9]'
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Word Guide</span>
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] rounded-2xl flex items-start gap-3 text-base text-[#18201B]"
        >
          <AlertCircle className="w-5 h-5 text-[#BA1A1A] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === 'explain' && (
        <>
          {/* Upload / Select / Paste Card */}
          <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-heading text-[#18201B]">
                1. Add Your Medical Report or Prescription
              </h2>
              <button
                type="button"
                onClick={() => setInputText(SAMPLE_REPORT_TEXT)}
                className="min-h-12 px-4 py-2 text-base font-semibold text-[#004526] bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#C0C9BF] rounded-xl cursor-pointer"
              >
                Load Sample Report
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={handleUploadFile}
                className="sr-only"
                aria-label="Upload report photo or PDF"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isReadingFile}
                className="min-h-12 inline-flex items-center justify-center gap-2.5 px-5 py-3 text-base font-semibold text-[#004526] bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#C0C9BF] rounded-xl cursor-pointer"
              >
                {isReadingFile ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Reading File...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-5 h-5" aria-hidden="true" />
                    <span>Upload Photo or PDF</span>
                  </>
                )}
              </button>

              <select
                aria-label="Select a saved report"
                value={selectedDocId}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : '';
                  setSelectedDocId(val);
                  if (val) handleSelectSavedDoc(Number(val));
                }}
                className="w-full min-h-12 px-4 py-2 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              >
                <option value="">Or pick a saved document...</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-text-input" className="block text-base font-semibold text-[#18201B] mb-2">
                Report Words
              </label>
              <textarea
                id="report-text-input"
                rows={5}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Your report words will show here. You can also type or paste them..."
                className="w-full text-base leading-relaxed p-4 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              />
            </div>

            {/* Language + Submit */}
            <div className="pt-2 border-t border-[#C0C9BF] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-[#18201B] mr-1">Explain in:</span>
                {SUPPORTED_LANGUAGES.map((langOpt) => (
                  <button
                    key={langOpt.code}
                    type="button"
                    onClick={() => setTargetLanguage(langOpt.code as AppLanguage)}
                    aria-pressed={targetLanguage === langOpt.code}
                    className={`min-h-12 px-3.5 py-2 rounded-full text-sm sm:text-base font-semibold border cursor-pointer ${
                      targetLanguage === langOpt.code
                        ? 'bg-[#004526] text-white border-[#004526]'
                        : 'bg-[#FBF7F0] text-[#18201B] border-[#D6CFC2] hover:bg-[#EAF3E9]'
                    }`}
                  >
                    {langOpt.native}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExplainReport}
                disabled={isProcessing || !inputText.trim()}
                className="min-h-12 inline-flex items-center justify-center gap-2.5 px-6 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Explaining Your Report...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5" aria-hidden="true" />
                    <span>Explain My Report</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Plain-Language Results */}
          {simplificationResult && (
            <div className="space-y-6">
              {/* 1. Simple Summary Card */}
              <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C0C9BF]">
                  <h2 className="text-xl font-heading text-[#18201B]">
                    What Your Report Says ({SUPPORTED_LANGUAGES.find((l) => l.code === targetLanguage)?.native || targetLanguage})
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <SpeakButton
                      text={simplificationResult.simplified_text}
                      language={targetLanguage}
                      compact
                    />
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-[#09522F]" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy Text'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-lg leading-relaxed text-[#18201B] whitespace-pre-wrap">
                  {simplificationResult.simplified_text}
                </p>
              </section>

              {/* 2. Lab Test Results Cards with Status Badges (Normal / Slightly Low) */}
              {(labReadings.length > 0 || simplificationResult.identified_terms.length > 0) && (
                <section className="space-y-3">
                  <h2 className="text-xl font-heading text-[#18201B]">
                    Lab Readings &amp; Health Terms Explained
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {labReadings.map((reading, idx) => {
                      const isNormal = reading.status === 'Normal';
                      return (
                        <div
                          key={`lab-${idx}`}
                          className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-lg font-heading text-[#18201B]">{reading.name}</h3>
                            <span
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-sm font-semibold ${
                                isNormal
                                  ? 'bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]'
                                  : 'bg-[#FFEDE6] text-[#703719] border border-[#FDAB84]'
                              }`}
                            >
                              {isNormal ? (
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <AlertCircle className="w-4 h-4" aria-hidden="true" />
                              )}
                              <span>{reading.status}</span>
                            </span>
                          </div>

                          <div className="font-mono text-lg font-semibold text-[#18201B] bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl px-3.5 py-2 inline-block">
                            {reading.value}
                          </div>

                          <p className="text-base text-[#47524B] leading-relaxed">
                            {reading.meaning}
                          </p>
                        </div>
                      );
                    })}

                    {simplificationResult.identified_terms.map((item, idx) => (
                      <div
                        key={`term-${idx}`}
                        className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-lg font-heading text-[#18201B]">{item.term}</h3>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
                            <Info className="w-4 h-4" aria-hidden="true" />
                            <span>Plain Meaning</span>
                          </span>
                        </div>
                        <p className="text-base text-[#18201B] leading-relaxed">
                          {targetLanguage === 'Hindi'
                            ? item.simple_explanation_hi || item.simple_explanation_en
                            : targetLanguage === 'Telugu'
                            ? item.simple_explanation_te || item.simple_explanation_en
                            : item.simple_explanation_en}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 3. Distinct, Easy-to-Read Medicine Cards */}
              {entityResult && entityResult.medications.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-xl font-heading text-[#18201B]">
                    Your Medicines &amp; How to Take Them
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {entityResult.medications.map((med, idx) => (
                      <div
                        key={idx}
                        className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
                            <Pill className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <div>
                            <h3 className="text-lg font-heading text-[#18201B]">{med.name}</h3>
                            <p className="text-sm text-[#47524B]">Taken by {med.route || 'Mouth'}</p>
                          </div>
                        </div>

                        <div className="p-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono text-base font-medium text-[#18201B] flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span>Dose: {med.dosage}</span>
                          <span>Timing: {med.frequency}</span>
                        </div>

                        {med.duration && (
                          <p className="text-base text-[#47524B]">Duration: {med.duration}</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {entityResult.treatment_instructions.length > 0 && (
                    <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
                      <h3 className="text-lg font-heading text-[#18201B]">Daily Care Instructions</h3>
                      <ul className="space-y-2 text-base text-[#18201B] list-disc list-inside">
                        {entityResult.treatment_instructions.map((inst, i) => (
                          <li key={i}>{inst}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {/* 4. Brief Disclaimer + Clear Next Step */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3 text-base text-[#542105]">
                  <Info className="w-5 h-5 text-[#703719] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <strong className="block font-semibold">For Your Understanding</strong>
                    <span>{disclaimerText}</span>
                  </div>
                </div>

                <div className="p-5 bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl flex items-start gap-3 text-base text-[#09522F]">
                  <UserCheck className="w-5 h-5 text-[#004526] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <strong className="block font-semibold">Recommended Next Step</strong>
                    <span className="text-[#18201B]">
                      Show this report and your medicine cards to your ASHA worker, nurse, or Primary Health Centre doctor before changing any medicine.
                    </span>
                  </div>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {/* Saved Explanations History Tab */}
      {activeTab === 'history' && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="text-xl font-heading text-[#18201B]">Saved Report Explanations</h2>
          {loadingHistory ? (
            <p className="text-base text-[#47524B]">Loading saved reports...</p>
          ) : history.length === 0 ? (
            <p className="text-base text-[#47524B]">No saved report explanations yet.</p>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="p-4 bg-[#F8FAF4] border border-[#C0C9BF] rounded-2xl space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-0.5 rounded-full text-sm font-semibold bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
                      {item.target_language}
                    </span>
                    <span className="text-sm text-[#47524B]">
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-base text-[#18201B] line-clamp-3">{item.simplified_text}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setInputText(item.original_text);
                      setSimplificationResult({
                        id: item.id,
                        original_text: item.original_text,
                        simplified_text: item.simplified_text,
                        target_language: item.target_language,
                        identified_terms: item.identified_terms,
                        preserved_elements: item.preserved_elements,
                        medical_disclaimer: disclaimerText,
                      });
                      setLabReadings(extractLabReadingsFromText(item.original_text));
                      setActiveTab('explain');
                    }}
                    className="min-h-12 px-4 py-2 text-base font-semibold text-[#004526] bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
                  >
                    Open Explanation
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Simple Word Guide Tab */}
      {activeTab === 'dictionary' && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-2">
            <h2 className="text-xl font-heading text-[#18201B]">Common Medical Words Explained</h2>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search a medical word (for example: Hypertension, BID, Fever)..."
              className="w-full min-h-12 px-4 py-2 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
            />
          </div>

          {loadingDict ? (
            <p className="text-base text-[#47524B]">Loading medical words...</p>
          ) : dictionaryTerms.length === 0 ? (
            <p className="text-base text-[#47524B]">No matching words found.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {dictionaryTerms.map((term) => (
                <div
                  key={term.id}
                  className="p-4 bg-[#F8FAF4] border border-[#C0C9BF] rounded-2xl space-y-2"
                >
                  <h3 className="text-lg font-heading text-[#004526]">{term.term}</h3>
                  <p className="text-base text-[#18201B]">{term.simple_explanation_en}</p>
                  {term.simple_explanation_hi && (
                    <p className="text-base text-[#47524B]">हिन्दी: {term.simple_explanation_hi}</p>
                  )}
                  {term.simple_explanation_te && (
                    <p className="text-base text-[#47524B]">తెలుగు: {term.simple_explanation_te}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
