import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Languages,
  FileCode,
  Cpu,
  Activity,
  BookOpenCheck,
  FileText,
  Globe,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Layers,
  Play,
  Download,
  Copy,
  Check,
  ChevronRight,
  Shield,
  FileDown,
} from 'lucide-react';
import { api } from '../../services/api';
import { AIDashboardStats, SimplificationResult, MedicalEntityResult } from '../../types';

interface AIAssistantOverviewPageProps {
  onNavigateTab: (tab: string) => void;
}

export const AIAssistantOverviewPage: React.FC<AIAssistantOverviewPageProps> = ({ onNavigateTab }) => {
  const [stats, setStats] = useState<AIDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Integrated Pipeline States
  const [pipelineInput, setPipelineInput] = useState(
    'Patient Ramesh Kumar has severe hypertension and type 2 diabetes mellitus. Administer Tab Amlodipine 5 mg PO Once daily in the morning, and Tab Metformin 500 mg PO Twice daily after meals. Patient complains of dyspnea on exertion. Advice: Restrict dietary sodium, walk 30 minutes daily, and follow up in 2 weeks.'
  );
  const [pipelineTargetLang, setPipelineTargetLang] = useState<'Hindi' | 'Telugu' | 'English'>('Hindi');
  const [pipelineStep, setPipelineStep] = useState<number>(0); // 0=idle, 1=translating, 2=simplifying, 3=extracting, 4=done
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [pipelineTranslation, setPipelineTranslation] = useState<any | null>(null);
  const [pipelineSimplification, setPipelineSimplification] = useState<SimplificationResult | null>(null);
  const [pipelineNER, setPipelineNER] = useState<MedicalEntityResult | null>(null);
  const [pipelineResultTab, setPipelineResultTab] = useState<'summary' | 'translation' | 'simplification' | 'ner'>('summary');
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getAIDashboardStats();
      setStats(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load AI engine metrics');
    } finally {
      setLoading(false);
    }
  };

  const handleRunPipeline = async () => {
    if (!pipelineInput.trim()) {
      setPipelineError('Please enter clinical or prescription text to run the pipeline.');
      return;
    }
    setPipelineError(null);
    setPipelineStep(1); // 1: Translation
    try {
      // Step 1: Translation
      const transRes = await api.translateMedicalText({
        text: pipelineInput,
        target_language: pipelineTargetLang,
        source_language: 'auto',
      });
      setPipelineTranslation(transRes);

      // Step 2: Simplification
      setPipelineStep(2);
      const simpRes = await api.simplifyMedicalText({
        text: pipelineInput,
        target_language: pipelineTargetLang,
      });
      setPipelineSimplification(simpRes);

      // Step 3: Entity Extraction (NER)
      setPipelineStep(3);
      const nerRes = await api.extractEntities({
        text: pipelineInput,
        source_type: 'prescription',
      });
      setPipelineNER(nerRes);

      setPipelineStep(4); // Finished
      fetchStats();
    } catch (err: any) {
      setPipelineError(err?.message || 'Integrated clinical pipeline encountered an error.');
      setPipelineStep(0);
    }
  };

  const handleCopyPipelineText = (text: string, sectionKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionKey);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const handleDownloadPipelineReport = () => {
    if (!pipelineTranslation && !pipelineSimplification && !pipelineNER) return;
    const medList = pipelineNER?.medications.map(
      (m, idx) => `  ${idx + 1}. ${m.name} | Dosage: ${m.dosage} | Frequency: ${m.frequency} | Route: ${m.route}`
    ).join('\n') || '  None detected';

    const diseasesList = pipelineNER?.diseases.join(', ') || 'None detected';
    const instructionsList = pipelineNER?.treatment_instructions.map(
      (inst, idx) => `  ${idx + 1}. ${inst}`
    ).join('\n') || '  Standard clinical advice';

    const content = `================================================================================
AAROGYASEVA INTEGRATED CLINICAL AI DOSSIER
Generated: ${new Date().toLocaleString()}
Target Language: ${pipelineTargetLang}
================================================================================

1. SOURCE CLINICAL TEXT
--------------------------------------------------------------------------------
${pipelineInput}

2. CLINICAL TRANSLATION [Target: ${pipelineTargetLang.toUpperCase()}]
Engine: ${pipelineTranslation?.engine || 'AarogyaSeva Neural Engine'}
--------------------------------------------------------------------------------
${pipelineTranslation?.translated_text || 'N/A'}

3. PATIENT-FRIENDLY MEDICAL SIMPLIFICATION
Target Language: ${pipelineSimplification?.target_language || pipelineTargetLang}
--------------------------------------------------------------------------------
${pipelineSimplification?.simplified_text || 'N/A'}

Preserved Directives:
- Preserved Medicines: ${pipelineSimplification?.preserved_elements?.medications?.join(', ') || 'N/A'}
- Preserved Dosages: ${pipelineSimplification?.preserved_elements?.dosages?.join(', ') || 'N/A'}

4. EXTRACTED CLINICAL ENTITIES (NER)
--------------------------------------------------------------------------------
Identified Conditions / Diagnoses:
  ${diseasesList}

Prescribed Medications:
${medList}

Treatment Instructions:
${instructionsList}

================================================================================
CLINICAL SAFETY DISCLAIMER:
AarogyaSeva AI engine outputs are generated for rural patient literacy and
communication support. This dossier must be reviewed and validated by a
licensed physician before treatment alteration.
================================================================================
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AarogyaSeva_Clinical_Dossier_${Date.now()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const featureCards = [
    {
      id: 'ai_translation',
      title: 'Medical Language Translation',
      subtitle: 'Prescriptions, discharge summaries, and medical reports',
      desc: 'OCR-powered text extraction from PDF and images with high-accuracy translation into Hindi and Telugu while safeguarding drug names and dosage instructions.',
      icon: Languages,
      color: 'bg-orchid-500/10 text-orchid-600 border-orchid-200',
      badge: 'Bilingual NLP',
      action: 'Launch Translator',
    },
    {
      id: 'ai_simplification',
      title: 'Medical Terminology Simplification',
      subtitle: 'Patient-friendly medical explanations',
      desc: 'Converts complex clinical terms (e.g. Hypertension, Dyspnea, PO BID) into easily understandable plain explanations in English, Hindi, and Telugu.',
      icon: FileCode,
      color: 'bg-champagne-600/10 text-champagne-dark border-champagne-200',
      badge: 'Plain Language AI',
      action: 'Launch Simplifier',
    },
    {
      id: 'ai_ner',
      title: 'Medical Information Extraction (NER)',
      subtitle: 'Clinical entity recognition pipeline',
      desc: 'Extracts structured diseases, prescribed medicines, dosages, frequencies, routes, and treatment directives into organized clinical JSON.',
      icon: Cpu,
      color: 'bg-plum/10 text-plum border-lavender-300',
      badge: 'Clinical NER',
      action: 'Launch NER Engine',
    },
    {
      id: 'ai_symptoms',
      title: 'Symptom Explorer',
      subtitle: 'Verified disease awareness & warning signs',
      desc: 'Multilingual symptom guide with causes, self-care guidance, red-flag emergency symptoms, and related healthcare FAQs.',
      icon: Activity,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      badge: 'Clinical Guidance',
      action: 'Explore Symptoms',
    },
    {
      id: 'ai_knowledge',
      title: 'Healthcare Knowledge Base',
      subtitle: 'Verified multilingual encyclopedia',
      desc: 'Searchable clinical articles and preventive health protocols verified from MoHFW and WHO guidelines across English, Hindi, and Telugu.',
      icon: BookOpenCheck,
      color: 'bg-blue-50 text-blue-700 border-blue-200',
      badge: 'Verified MoHFW',
      action: 'Browse Knowledge',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-plum via-plum-surface to-obsidian rounded-2xl p-6 sm:p-8 text-white relative overflow-hidden shadow-sm">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-orchid/30 via-transparent to-transparent pointer-events-none" />
        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orchid/20 text-orchid-light border border-orchid/30 text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            AI Medical Assistant • Clinical Language Translation & Simplification Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-porcelain mb-2">
            AI Medical Intelligence Platform
          </h1>
          <p className="text-lavender-soft/80 text-sm sm:text-base leading-relaxed">
            Bridging rural healthcare communication barriers through OCR document extraction,
            neural translation across Indian languages, clinical terminology simplification, and verified symptom intelligence.
          </p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-lavender-200/60 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-grey">Total Documents Processed</p>
            <h3 className="text-2xl font-bold text-obsidian mt-1">
              {loading ? <Loader2 className="w-5 h-5 animate-spin text-orchid" /> : (stats?.total_documents_processed ?? 0)}
            </h3>
            <p className="text-xs text-muted-grey mt-0.5">PDF, Scanned & Images</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-orchid/10 text-orchid flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-lavender-200/60 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-grey">Clinical Translations</p>
            <h3 className="text-2xl font-bold text-obsidian mt-1">
              {loading ? <Loader2 className="w-5 h-5 animate-spin text-orchid" /> : (stats?.total_translations ?? 0)}
            </h3>
            <p className="text-xs text-muted-grey mt-0.5">Hindi, Telugu & English</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-champagne-600/10 text-champagne-dark flex items-center justify-center">
            <Languages className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-lavender-200/60 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-grey">Medical Entities Extracted</p>
            <h3 className="text-2xl font-bold text-obsidian mt-1">
              {loading ? <Loader2 className="w-5 h-5 animate-spin text-orchid" /> : (stats?.total_entities_extracted ?? 0)}
            </h3>
            <p className="text-xs text-muted-grey mt-0.5">Diseases, Drugs & Dosages</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-plum/10 text-plum flex items-center justify-center">
            <Cpu className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-lavender-200/60 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-grey">Supported Languages</p>
            <h3 className="text-2xl font-bold text-obsidian mt-1">3 Available</h3>
            <p className="text-xs text-muted-grey mt-0.5">English • Hindi • Telugu</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Globe className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 5 Core Feature Modules */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-obsidian">AI Assistant Engines</h2>
            <p className="text-xs text-muted-grey">Select a module to begin clinical processing or knowledge lookup</p>
          </div>
          <button
            onClick={fetchStats}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted-grey hover:text-obsidian bg-white border border-lavender-200 rounded-lg hover:bg-porcelain transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Data
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {featureCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                onClick={() => onNavigateTab(card.id)}
                className="bg-white border border-lavender-200/80 hover:border-orchid/60 rounded-xl p-5 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer group"
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div className={`w-11 h-11 rounded-lg flex items-center justify-center border ${card.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-lavender-soft text-plum border border-lavender-200">
                      {card.badge}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-obsidian group-hover:text-orchid-600 transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-xs font-medium text-plum/70 mb-2">{card.subtitle}</p>
                  <p className="text-xs text-muted-grey leading-relaxed line-clamp-3">
                    {card.desc}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-lavender-100 flex items-center justify-between text-xs font-semibold text-orchid-600 group-hover:text-orchid-700">
                  <span>{card.action}</span>
                  <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Integrated Clinical AI Pipeline Card */}
      <div className="bg-white rounded-2xl border border-orchid-200/80 p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-lavender-200">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-orchid/10 text-orchid">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-obsidian">Integrated Clinical AI Pipeline</h2>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orchid-100 text-orchid-700 border border-orchid-200">
                End-to-End Orchestrator
              </span>
            </div>
            <p className="text-xs text-muted-grey mt-1">
              Synchronously executes Document Text Analysis → Neural Translation → Plain-Language Simplification → Clinical Entity Extraction (NER).
            </p>
          </div>

          {/* Target Language & Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-grey">Target Language:</span>
            <div className="inline-flex rounded-lg border border-lavender-200 p-0.5 bg-porcelain">
              {(['Hindi', 'Telugu', 'English'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setPipelineTargetLang(lang)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    pipelineTargetLang === lang
                      ? 'bg-plum text-white shadow-sm'
                      : 'text-muted-grey hover:text-obsidian'
                  }`}
                >
                  {lang === 'Hindi' ? 'हिन्दी (Hindi)' : lang === 'Telugu' ? 'తెలుగు (Telugu)' : 'English'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {pipelineError && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{pipelineError}</span>
          </div>
        )}

        {/* Clinical Text Input Box */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-obsidian uppercase tracking-wide">
              Input Clinical Prescription or Medical Notes:
            </label>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  setPipelineInput(
                    'Patient Ramesh Kumar has severe hypertension and type 2 diabetes mellitus. Administer Tab Amlodipine 5 mg PO Once daily in the morning, and Tab Metformin 500 mg PO Twice daily after meals. Patient complains of dyspnea on exertion. Advice: Restrict dietary sodium, walk 30 minutes daily, and follow up in 2 weeks.'
                  )
                }
                className="text-orchid hover:underline cursor-pointer"
              >
                Load Sample Clinical Rx
              </button>
              <span className="text-lavender-300">•</span>
              <button
                type="button"
                onClick={() => setPipelineInput('')}
                className="text-muted-grey hover:text-obsidian cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            value={pipelineInput}
            onChange={(e) => setPipelineInput(e.target.value)}
            rows={4}
            placeholder="Enter clinical document notes, prescription lines, discharge advice..."
            className="w-full text-xs font-mono p-3 border border-lavender-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-orchid text-obsidian resize-none"
          />
        </div>

        {/* Pipeline Execution Button & Step Indicators */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          {/* Step Breadcrumbs */}
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                pipelineStep >= 1 ? 'bg-orchid-100 text-orchid-800 font-bold' : 'bg-porcelain text-muted-grey'
              }`}
            >
              1. Translation
              {pipelineStep > 1 && <Check className="w-3 h-3 text-emerald-600" />}
            </span>
            <span className="text-muted-grey">→</span>
            <span
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                pipelineStep >= 2 ? 'bg-orchid-100 text-orchid-800 font-bold' : 'bg-porcelain text-muted-grey'
              }`}
            >
              2. Simplification
              {pipelineStep > 2 && <Check className="w-3 h-3 text-emerald-600" />}
            </span>
            <span className="text-muted-grey">→</span>
            <span
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                pipelineStep >= 3 ? 'bg-orchid-100 text-orchid-800 font-bold' : 'bg-porcelain text-muted-grey'
              }`}
            >
              3. Entity Extraction (NER)
              {pipelineStep > 3 && <Check className="w-3 h-3 text-emerald-600" />}
            </span>
          </div>

          <button
            onClick={handleRunPipeline}
            disabled={pipelineStep > 0 && pipelineStep < 4}
            className="flex items-center justify-center gap-2 px-6 py-2.5 bg-gradient-to-r from-orchid to-plum text-white text-xs font-bold rounded-xl shadow-soft hover:shadow-md transition-all cursor-pointer disabled:opacity-50"
          >
            {pipelineStep > 0 && pipelineStep < 4 ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {pipelineStep === 1
                    ? 'Translating Text...'
                    : pipelineStep === 2
                    ? 'Simplifying Terminology...'
                    : 'Extracting Clinical Entities...'}
                </span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Run Complete Clinical AI Pipeline</span>
              </>
            )}
          </button>
        </div>

        {/* Synchronized Pipeline Results Card */}
        {pipelineStep === 4 && (
          <div className="pt-4 border-t border-lavender-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Tab Selector */}
              <div className="inline-flex rounded-lg border border-lavender-200 p-0.5 bg-porcelain">
                <button
                  type="button"
                  onClick={() => setPipelineResultTab('summary')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    pipelineResultTab === 'summary'
                      ? 'bg-plum text-white shadow-sm'
                      : 'text-muted-grey hover:text-obsidian'
                  }`}
                >
                  Dossier Summary
                </button>
                <button
                  type="button"
                  onClick={() => setPipelineResultTab('translation')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    pipelineResultTab === 'translation'
                      ? 'bg-plum text-white shadow-sm'
                      : 'text-muted-grey hover:text-obsidian'
                  }`}
                >
                  1. Translation ({pipelineTargetLang})
                </button>
                <button
                  type="button"
                  onClick={() => setPipelineResultTab('simplification')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    pipelineResultTab === 'simplification'
                      ? 'bg-plum text-white shadow-sm'
                      : 'text-muted-grey hover:text-obsidian'
                  }`}
                >
                  2. Simplification
                </button>
                <button
                  type="button"
                  onClick={() => setPipelineResultTab('ner')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    pipelineResultTab === 'ner'
                      ? 'bg-plum text-white shadow-sm'
                      : 'text-muted-grey hover:text-obsidian'
                  }`}
                >
                  3. Extracted Entities ({pipelineNER?.total_entities_count || 0})
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadPipelineReport}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-plum bg-lavender-100 hover:bg-lavender-200 rounded-lg transition-colors cursor-pointer"
                  title="Download complete clinical report"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Dossier</span>
                </button>
              </div>
            </div>

            {/* Tab: Dossier Summary (Side by side 3 panes) */}
            {pipelineResultTab === 'summary' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Translation Summary */}
                <div className="p-4 rounded-xl border border-lavender-200 bg-porcelain space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-2 border-b border-lavender-200">
                      <span className="text-xs font-bold text-plum flex items-center gap-1.5">
                        <Languages className="w-4 h-4 text-orchid" />
                        1. Translation ({pipelineTargetLang})
                      </span>
                      <button
                        onClick={() => handleCopyPipelineText(pipelineTranslation?.translated_text || '', 'trans')}
                        className="text-[11px] text-orchid hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSection === 'trans' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        Copy
                      </button>
                    </div>
                    <p className="text-xs text-obsidian leading-relaxed pt-2 line-clamp-6 font-sans">
                      {pipelineTranslation?.translated_text}
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigateTab('ai_translation')}
                    className="mt-3 text-xs font-semibold text-orchid hover:underline flex items-center gap-1"
                  >
                    Open in Translator <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 2. Simplification Summary */}
                <div className="p-4 rounded-xl border border-champagne-300/80 bg-champagne-50/30 space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-2 border-b border-champagne-200">
                      <span className="text-xs font-bold text-champagne-dark flex items-center gap-1.5">
                        <FileCode className="w-4 h-4 text-champagne-dark" />
                        2. Patient Simplification
                      </span>
                      <button
                        onClick={() => handleCopyPipelineText(pipelineSimplification?.simplified_text || '', 'simp')}
                        className="text-[11px] text-champagne-dark hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSection === 'simp' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        Copy
                      </button>
                    </div>
                    <p className="text-xs text-obsidian leading-relaxed pt-2 line-clamp-6 font-sans">
                      {pipelineSimplification?.simplified_text}
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigateTab('ai_simplification')}
                    className="mt-3 text-xs font-semibold text-champagne-dark hover:underline flex items-center gap-1"
                  >
                    Open in Simplifier <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 3. Extracted Entities Summary */}
                <div className="p-4 rounded-xl border border-lavender-200 bg-porcelain space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-2 border-b border-lavender-200">
                      <span className="text-xs font-bold text-plum flex items-center gap-1.5">
                        <Cpu className="w-4 h-4 text-plum" />
                        3. Extracted Entities
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-lavender-200 text-plum">
                        {pipelineNER?.total_entities_count} items
                      </span>
                    </div>

                    <div className="pt-2 space-y-2 text-xs">
                      {pipelineNER?.diseases && pipelineNER.diseases.length > 0 && (
                        <div>
                          <span className="text-[10px] font-bold text-muted-grey uppercase block mb-1">Conditions:</span>
                          <div className="flex flex-wrap gap-1">
                            {pipelineNER.diseases.map((d, idx) => (
                              <span key={idx} className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[11px] font-semibold">
                                {d}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {pipelineNER?.medications && pipelineNER.medications.length > 0 && (
                        <div>
                          <span className="text-[10px] font-bold text-muted-grey uppercase block mb-1">Medications:</span>
                          <div className="space-y-1">
                            {pipelineNER.medications.map((m, idx) => (
                              <div key={idx} className="px-2 py-1 rounded bg-white border border-lavender-200 text-[11px] flex items-center justify-between">
                                <strong className="text-obsidian">{m.name}</strong>
                                <span className="text-muted-grey font-mono text-[10px]">{m.dosage} • {m.frequency}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => onNavigateTab('ai_ner')}
                    className="mt-3 text-xs font-semibold text-plum hover:underline flex items-center gap-1"
                  >
                    Open in NER Engine <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Tab: Translation Only */}
            {pipelineResultTab === 'translation' && (
              <div className="p-4 rounded-xl border border-lavender-200 bg-porcelain space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-obsidian">
                    Engine: <strong className="text-orchid">{pipelineTranslation?.engine}</strong>
                  </span>
                  <button
                    onClick={() => handleCopyPipelineText(pipelineTranslation?.translated_text || '', 'trans-full')}
                    className="px-2.5 py-1 text-xs text-orchid bg-white border border-lavender-200 rounded hover:bg-lavender-50 cursor-pointer flex items-center gap-1"
                  >
                    {copiedSection === 'trans-full' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    Copy Translated Text
                  </button>
                </div>
                <div className="p-4 bg-white rounded-lg border border-lavender-200 font-sans leading-relaxed text-obsidian whitespace-pre-wrap">
                  {pipelineTranslation?.translated_text}
                </div>
              </div>
            )}

            {/* Tab: Simplification Only */}
            {pipelineResultTab === 'simplification' && (
              <div className="p-4 rounded-xl border border-champagne-300/80 bg-champagne-50/20 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-obsidian">
                    AI Engine: <strong className="text-champagne-dark">{pipelineSimplification?.ai_engine}</strong>
                  </span>
                  <button
                    onClick={() => handleCopyPipelineText(pipelineSimplification?.simplified_text || '', 'simp-full')}
                    className="px-2.5 py-1 text-xs text-champagne-dark bg-white border border-champagne-200 rounded hover:bg-champagne-50 cursor-pointer flex items-center gap-1"
                  >
                    {copiedSection === 'simp-full' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    Copy Simplified Text
                  </button>
                </div>
                <div className="p-4 bg-white rounded-lg border border-champagne-200 leading-relaxed text-obsidian whitespace-pre-wrap">
                  {pipelineSimplification?.simplified_text}
                </div>
                {pipelineSimplification?.identified_terms && pipelineSimplification.identified_terms.length > 0 && (
                  <div className="pt-2">
                    <span className="text-[11px] font-bold text-muted-grey uppercase block mb-1.5">
                      Identified Clinical Terms & Explanations:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {pipelineSimplification.identified_terms.map((t, idx) => (
                        <div key={idx} className="p-2.5 bg-white rounded border border-lavender-200 text-[11px]">
                          <strong className="text-plum block">{t.term}</strong>
                          <span className="text-obsidian">{t.simple_explanation_en || t.simple_explanation_hi || t.simple_explanation_te}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab: Clinical NER Only */}
            {pipelineResultTab === 'ner' && (
              <div className="p-4 rounded-xl border border-lavender-200 bg-porcelain space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-obsidian">
                    NER Confidence Score: <strong className="text-plum">{((pipelineNER?.confidence_score || 0.95) * 100).toFixed(0)}%</strong>
                  </span>
                </div>
                <div className="space-y-3">
                  {/* Prescribed Medications */}
                  <div>
                    <span className="text-[11px] font-bold text-muted-grey uppercase block mb-1.5">
                      Prescribed Medications ({pipelineNER?.medications.length || 0}):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {pipelineNER?.medications.map((m, idx) => (
                        <div key={idx} className="p-3 bg-white rounded-lg border border-lavender-200">
                          <div className="font-bold text-obsidian text-xs">💊 {m.name}</div>
                          <div className="text-[11px] text-muted-grey mt-1 space-y-0.5">
                            <div>Dosage: <strong className="text-obsidian">{m.dosage}</strong></div>
                            <div>Frequency: <strong className="text-obsidian">{m.frequency}</strong></div>
                            <div>Route: <strong className="text-obsidian">{m.route}</strong></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Treatment Instructions */}
                  {pipelineNER?.treatment_instructions && pipelineNER.treatment_instructions.length > 0 && (
                    <div>
                      <span className="text-[11px] font-bold text-muted-grey uppercase block mb-1.5">
                        Clinical Treatment Directives ({pipelineNER.treatment_instructions.length}):
                      </span>
                      <ul className="space-y-1 bg-white p-3 rounded-lg border border-lavender-200">
                        {pipelineNER.treatment_instructions.map((inst, idx) => (
                          <li key={idx} className="text-obsidian text-xs flex items-start gap-2">
                            <span className="text-plum font-bold">•</span>
                            <span>{inst}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Recent Activity Sections: 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Translations */}
        <div className="bg-white rounded-xl border border-lavender-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-orchid" />
              <h3 className="text-sm font-bold text-obsidian">Recent Translation Activity</h3>
            </div>
            <button
              onClick={() => onNavigateTab('ai_translation')}
              className="text-xs font-semibold text-orchid hover:underline"
            >
              View All
            </button>
          </div>

          {!stats?.recent_translations || stats.recent_translations.length === 0 ? (
            <p className="text-xs text-muted-grey text-center py-6">No recent translations recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {stats.recent_translations.slice(0, 3).map((item) => (
                <div key={item.id} className="p-3 bg-porcelain rounded-lg border border-lavender-200/50">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-obsidian">
                      {item.patient_name || item.document_title || `Translation #${item.id}`}
                    </span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-orchid-100 text-orchid-700">
                      {item.source_language} → {item.target_language}
                    </span>
                  </div>
                  <p className="text-xs text-muted-grey line-clamp-1 italic mb-1">
                    "{item.original_text}"
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-muted-grey">
                    <span className="text-emerald-600 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Confidence: {(item.confidence_score * 100).toFixed(0)}%
                    </span>
                    <span>{new Date(item.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Extractions */}
        <div className="bg-white rounded-xl border border-lavender-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-plum" />
              <h3 className="text-sm font-bold text-obsidian">Recent Clinical NER Extractions</h3>
            </div>
            <button
              onClick={() => onNavigateTab('ai_ner')}
              className="text-xs font-semibold text-orchid hover:underline"
            >
              View All
            </button>
          </div>

          {!stats?.recent_extractions || stats.recent_extractions.length === 0 ? (
            <p className="text-xs text-muted-grey text-center py-6">No clinical entities extracted yet.</p>
          ) : (
            <div className="space-y-3">
              {stats.recent_extractions.slice(0, 3).map((item, idx) => (
                <div key={item.id || idx} className="p-3 bg-porcelain rounded-lg border border-lavender-200/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-obsidian">
                      {item.diseases.length > 0 ? item.diseases.join(', ') : 'Clinical Record'}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-lavender-200 text-plum">
                      {item.total_entities_count} entities
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {item.medications.map((m, mIdx) => (
                      <span key={mIdx} className="text-[11px] px-2 py-0.5 bg-white border border-lavender-200 rounded text-obsidian font-medium">
                        💊 {m.name} ({m.dosage})
                      </span>
                    ))}
                  </div>
                  {item.treatment_instructions.length > 0 && (
                    <p className="text-[11px] text-muted-grey line-clamp-1">
                      📋 {item.treatment_instructions[0]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Safety & Medical Disclaimer */}
      <div className="p-4 bg-amber-500/10 border border-amber-300/60 rounded-xl flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 leading-relaxed">
          <strong className="font-semibold text-amber-950">Medical Disclaimer & Clinical Safety:</strong> AarogyaSeva AI assistance tools (translation, simplification, NER, and symptom explorer) are engineered to support patient education, health communication, and clinical documentation. They do not replace autonomous medical decision-making, clinical diagnosis, or consultation with licensed healthcare practitioners. Prescriptions and dosages must always be verified by certified medical personnel.
        </div>
      </div>
    </div>
  );
};
