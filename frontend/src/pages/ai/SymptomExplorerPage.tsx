import React, { useState, useEffect } from 'react';
import {
  Activity,
  Search,
  AlertTriangle,
  HeartPulse,
  PhoneCall,
  BookOpen,
  Info,
  RefreshCw,
  CheckCircle2,
  X,
  ArrowRight,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  SymptomSummaryItem,
  SymptomDetail,
  SymptomExplainResult,
} from '../../types';
import { normalizeAppLanguage, UI_COPY } from '../../utils/uiText';
import { SpeakButton } from '../../components/SpeakGuide';

const COMMON_SYMPTOM_CHIPS = [
  'Fever & Chills',
  'Cough & Sore Throat',
  'Stomach Pain',
  'Headache',
  'Skin Rash',
];

export const SymptomExplorerPage: React.FC = () => {
  const { selectedLanguage } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);
  const disclaimerText = UI_COPY[appLang].disclaimer;

  const [symptomInput, setSymptomInput] = useState('');
  const [explainResult, setExplainResult] = useState<SymptomExplainResult | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  // Reference symptom topics list
  const [symptoms, setSymptoms] = useState<SymptomSummaryItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedSymptomId, setSelectedSymptomId] = useState<number | null>(null);
  const [symptomDetail, setSymptomDetail] = useState<SymptomDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    fetchSymptomsList();
  }, [appLang]);

  const fetchSymptomsList = async () => {
    try {
      setLoadingList(true);
      const data = await api.listSymptoms({ language: appLang });
      setSymptoms(data || []);
    } catch (err) {
      console.error('Failed to load symptom topics:', err);
    } finally {
      setLoadingList(false);
    }
  };

  const handleAskSymptom = async (topicOverride?: string) => {
    const queryText = (topicOverride ?? symptomInput).trim();
    if (!queryText) {
      setExplainError('Please type how you are feeling or tap one of the common symptoms.');
      return;
    }

    if (topicOverride) {
      setSymptomInput(topicOverride);
    }

    try {
      setIsExplaining(true);
      setExplainError(null);
      const result = await api.explainSymptom({
        symptom_name: queryText,
        language: appLang,
      });
      setExplainResult(result);
    } catch (err: any) {
      setExplainError(err?.message || 'Could not load symptom guidance right now. Please try again.');
    } finally {
      setIsExplaining(false);
    }
  };

  const handleOpenDetail = async (id: number) => {
    setSelectedSymptomId(id);
    try {
      setLoadingDetail(true);
      const data = await api.getSymptomDetail(id);
      setSymptomDetail(data);
    } catch (err) {
      console.error('Failed to load symptom guide:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
          Ask About a Symptom
        </h1>
        <p className="text-base text-[#47524B]">
          Learn what a symptom may mean, safe self-care steps at home, and when to see a clinic doctor.
        </p>
      </header>

      {/* Main Symptom Prompt Card */}
      <section
        aria-labelledby="symptom-prompt-heading"
        className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-5"
      >
        <div className="space-y-2">
          <h2 id="symptom-prompt-heading" className="text-xl sm:text-2xl font-heading text-[#18201B]">
            What are you feeling today?
          </h2>
          <p className="text-base text-[#47524B]">
            Type your symptom below or tap a common topic.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAskSymptom();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#47524B] absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <label htmlFor="symptom-ask-input" className="sr-only">
              Describe what symptom you are feeling
            </label>
            <input
              id="symptom-ask-input"
              type="text"
              value={symptomInput}
              onChange={(e) => setSymptomInput(e.target.value)}
              placeholder="For example: Fever since yesterday, headache, or cough..."
              className="w-full min-h-12 pl-12 pr-4 py-3 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
            />
          </div>

          <button
            type="submit"
            disabled={isExplaining}
            className="min-h-12 inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isExplaining ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Checking...</span>
              </>
            ) : (
              <>
                <HeartPulse className="w-5 h-5" aria-hidden="true" />
                <span>Get Guidance</span>
              </>
            )}
          </button>
        </form>

        {/* Tappable Common Symptom Chips */}
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-[#47524B]">
            Common symptoms:
          </span>
          <div className="flex flex-wrap gap-2">
            {COMMON_SYMPTOM_CHIPS.map((chip) => {
              const active = symptomInput.toLowerCase() === chip.toLowerCase();
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAskSymptom(chip)}
                  className={`min-h-12 px-4 py-2 rounded-full text-base font-medium border cursor-pointer ${
                    active
                      ? 'bg-[#004526] text-white border-[#004526]'
                      : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {explainError && (
        <div
          role="alert"
          className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] rounded-2xl flex items-start gap-3 text-base text-[#18201B]"
        >
          <AlertTriangle className="w-5 h-5 text-[#BA1A1A] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{explainError}</span>
        </div>
      )}

      {/* Results: 3 Clear Cards + Urgent Warning Banner */}
      {explainResult && (
        <div className="space-y-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#D6CFC2] rounded-2xl p-4">
            <span className="text-base font-semibold text-[#004526]">
              Guidance prepared in {explainResult.language || appLang}
            </span>
            <SpeakButton
              text={`${explainResult.explanation}. ${explainResult.when_to_see_doctor}`}
              language={appLang}
              label={UI_COPY[appLang].common.listen}
              compact
            />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Card 1: What it may mean */}
            <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2.5 pb-2 border-b border-[#C0C9BF]">
                <BookOpen className="w-5 h-5 text-[#004526]" aria-hidden="true" />
                <h3 className="text-xl font-heading text-[#18201B]">What it may mean</h3>
              </div>
              <p className="text-lg text-[#18201B] leading-relaxed">
                {explainResult.explanation}
              </p>
              {explainResult.possible_associated_conditions.length > 0 && (
                <div className="pt-2 space-y-2">
                  <span className="block text-sm font-semibold text-[#47524B]">
                    Common related causes:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {explainResult.possible_associated_conditions.map((cond, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-full text-sm font-medium bg-[#F8FAF4] text-[#18201B] border border-[#C0C9BF]"
                      >
                        {cond}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Card 2: What you can do */}
            <section className="bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2.5 pb-2 border-b border-[#C0C9BF]">
                <CheckCircle2 className="w-5 h-5 text-[#09522F]" aria-hidden="true" />
                <h3 className="text-xl font-heading text-[#09522F]">What you can do</h3>
              </div>
              <ul className="space-y-2.5 text-base text-[#18201B] leading-relaxed">
                {explainResult.preventive_and_self_care_measures.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-bold text-[#09522F] mt-0.5">•</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Card 3: When to get medical help */}
            <section className="bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2.5 pb-2 border-b border-[#FDAB84]">
                <Activity className="w-5 h-5 text-[#703719]" aria-hidden="true" />
                <h3 className="text-xl font-heading text-[#542105]">When to get medical help</h3>
              </div>
              <p className="text-lg text-[#542105] leading-relaxed">
                {explainResult.when_to_see_doctor}
              </p>
            </section>
          </div>

          {/* Prominent Urgent-Care Warning Banner with Call 108 */}
          <section
            role="alert"
            aria-label="Urgent warning signs"
            className="bg-[#FFDAD6] border border-[#BA1A1A] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-[#BA1A1A]">
                <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
                <h3 className="text-xl font-heading text-[#BA1A1A]">
                  Seek Urgent Medical Care Immediately If You Notice:
                </h3>
              </div>
              <ul className="flex flex-wrap gap-2 pt-1">
                {explainResult.red_flag_warning_signs.map((flag, i) => (
                  <li
                    key={i}
                    className="px-3.5 py-1.5 rounded-full bg-white border border-[#BA1A1A]/40 text-base font-medium text-[#18201B]"
                  >
                    {flag}
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-h-12 inline-flex items-center justify-center gap-2 px-5 py-3 bg-white border border-[#BA1A1A] text-[#BA1A1A] text-base font-bold rounded-xl shrink-0">
              <PhoneCall className="w-5 h-5" aria-hidden="true" />
              <span>Visit PHC or Dial 108 on a Phone</span>
            </div>
          </section>

          {/* Calm Safety Note */}
          <div className="p-4 bg-white border border-[#C0C9BF] rounded-2xl flex items-start gap-3 text-base text-[#47524B]">
            <Info className="w-5 h-5 text-[#004526] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{disclaimerText}</span>
          </div>
        </div>
      )}

      {/* Browsable Reference Topics */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-heading text-[#18201B]">
            Browse Common Health Symptoms
          </h2>
          {!['English', 'Hindi', 'Telugu'].includes(appLang) && (
            <span className="text-sm text-[#542105] bg-[#FFEDE6] border border-[#FDAB84] px-3 py-1 rounded-full font-medium">
              Reference cards below are in English — type any symptom above for {appLang} guidance.
            </span>
          )}
        </div>

        {loadingList ? (
          <p className="text-base text-[#47524B]">Loading symptoms...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {symptoms.map((s) => {
              const displayName =
                appLang === 'Hindi' && s.symptom_name_hi
                  ? s.symptom_name_hi
                  : appLang === 'Telugu' && s.symptom_name_te
                  ? s.symptom_name_te
                  : s.symptom_name;
              const isUrgent = s.urgency_level.includes('Urgent');

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleOpenDetail(s.id)}
                  className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#C0C9BF] hover:border-[#004526] rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-3 py-0.5 rounded-full text-sm font-medium bg-[#F8FAF4] text-[#47524B] border border-[#C0C9BF]">
                        {s.category}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-sm font-semibold ${
                          isUrgent
                            ? 'bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/40'
                            : 'bg-[#FFEDE6] text-[#703719] border border-[#FDAB84]'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{s.urgency_level}</span>
                      </span>
                    </div>
                    <h3 className="text-lg font-heading text-[#18201B]">{displayName}</h3>
                    <p className="text-base text-[#47524B] line-clamp-2 leading-relaxed">
                      {s.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#C0C9BF]/70 flex items-center justify-between text-base font-semibold text-[#004526]">
                    <span>Read Guide</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Symptom Detail Dialog */}
      {selectedSymptomId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18201B]/50"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#C0C9BF] p-6 space-y-5">
            {loadingDetail || !symptomDetail ? (
              <div className="py-12 text-center text-base text-[#47524B]">
                Loading symptom information...
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#C0C9BF]">
                  <h2 className="text-2xl font-heading text-[#18201B]">
                    {appLang === 'Hindi' && symptomDetail.symptom_name_hi
                      ? symptomDetail.symptom_name_hi
                      : appLang === 'Telugu' && symptomDetail.symptom_name_te
                      ? symptomDetail.symptom_name_te
                      : symptomDetail.symptom_name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSymptomId(null);
                      setSymptomDetail(null);
                    }}
                    className="min-h-12 px-3 inline-flex items-center gap-1.5 text-base font-medium text-[#18201B] border border-[#C0C9BF] rounded-xl hover:bg-[#EAF3E9] cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                    <span>Close</span>
                  </button>
                </div>

                <div className="space-y-4">
                  <div className="p-4 bg-white border border-[#C0C9BF] rounded-2xl space-y-1.5">
                    <h3 className="text-lg font-heading text-[#18201B]">What it may mean</h3>
                    <p className="text-lg text-[#18201B] leading-relaxed">
                      {appLang === 'Hindi' && symptomDetail.possible_causes_hi
                        ? symptomDetail.possible_causes_hi
                        : appLang === 'Telugu' && symptomDetail.possible_causes_te
                        ? symptomDetail.possible_causes_te
                        : symptomDetail.possible_causes_en}
                    </p>
                  </div>

                  <div className="p-4 bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl space-y-1.5">
                    <h3 className="text-lg font-heading text-[#09522F]">What you can do</h3>
                    <p className="text-lg text-[#18201B] leading-relaxed">
                      {appLang === 'Hindi' && symptomDetail.self_care_advice_hi
                        ? symptomDetail.self_care_advice_hi
                        : appLang === 'Telugu' && symptomDetail.self_care_advice_te
                        ? symptomDetail.self_care_advice_te
                        : symptomDetail.self_care_advice_en}
                    </p>
                  </div>

                  <div className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] rounded-2xl space-y-3">
                    <h3 className="text-lg font-heading text-[#BA1A1A]">When to get medical help</h3>
                    <p className="text-lg text-[#18201B] leading-relaxed">
                      {appLang === 'Hindi' && symptomDetail.when_to_see_doctor_hi
                        ? symptomDetail.when_to_see_doctor_hi
                        : appLang === 'Telugu' && symptomDetail.when_to_see_doctor_te
                        ? symptomDetail.when_to_see_doctor_te
                        : symptomDetail.when_to_see_doctor_en}
                    </p>
                    <div className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#BA1A1A] text-[#BA1A1A] text-base font-bold rounded-xl">
                      <PhoneCall className="w-5 h-5" aria-hidden="true" />
                      <span>Visit Nearest PHC or Dial 108 on a Phone</span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
