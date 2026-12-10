import React, { useEffect, useState } from 'react';
import {
  FileText,
  Languages,
  HeartPulse,
  BookOpen,
  Mic,
  ArrowRight,
  HeartHandshake,
  Send,
  Info,
  Bell,
  Users,
  MapPin,
  Stethoscope,
  Type,
  PhoneCall,
  FolderLock,
  Clock,
  FileSpreadsheet,
  NotebookPen,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { normalizeAppLanguage, PATIENT_HUB_COPY, UI_COPY } from '../utils/uiText';
import { FamilyContextBanner } from '../components/SpeakGuide';

interface DashboardPageProps {
  onOpenUpload?: () => void;
  onOpenPatientModal?: () => void;
  onOpenPrescriptionModal?: () => void;
  onOpenRecordModal?: () => void;
  setActiveTab: (tab: string) => void;
  onOpenSevakChat?: (initialQuestion?: string) => void;
}

const HOME_SUGGESTIONS: Record<string, string[]> = {
  English: [
    'Help me understand my report',
    'I have a question about a symptom',
    'Find health information',
    'How do medicine reminders work?',
  ],
  Hindi: [
    'मेरी जांच रिपोर्ट समझने में मदद करें',
    'मुझे एक लक्षण के बारे में पूछना है',
    'स्वास्थ्य जानकारी दिखाएं',
    'दवा अनुस्मारक कैसे काम करता है?',
  ],
  Telugu: [
    'నా రిపోర్ట్ అర్థం చేసుకోవడంలో సహాయం చేయండి',
    'లక్షణం గురించి ఒక ప్రశ్న ఉంది',
    'ఆరోగ్య సమాచారం చూపండి',
    'మందుల రిమైండర్లు ఎలా ఉపయోగించాలి?',
  ],
  Marathi: [
    'माझा अहवाल समजून घेण्यास मदत करा',
    'मला एका लक्षणाबद्दल प्रश्न विचारायचा आहे',
    'आरोग्य माहिती शोधा',
    'औषध आठवण कशी वापरावी?',
  ],
  Gujarati: [
    'મારો રિપોર્ટ સમજવામાં મદદ કરો',
    'મને એક લક્ષણ વિશે પ્રશ્ન છે',
    'આરોગ્ય માહિતી શોધો',
    'દવા રિમાઇન્ડર કેવી રીતે વાપરવું?',
  ],
  Bengali: [
    'আমার রিপোর্ট বুঝতে সাহায্য করুন',
    'উপসর্গ সম্পর্কে একটি প্রশ্ন আছে',
    'স্বাস্থ্য তথ্য খুঁজুন',
    'ওষুধের রিমাইন্ডার কীভাবে কাজ করে?',
  ],
  Tamil: [
    'என் அறிக்கையைப் புரிந்துகொள்ள உதவுங்கள்',
    'அறிகுறி பற்றி ஒரு கேள்வி உள்ளது',
    'சுகாதார தகவலைத் தேடு',
    'மருந்து நினைவூட்டிகள் எப்படி செயல்படுகின்றன?',
  ],
  Kannada: [
    'ನನ್ನ ವರದಿಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಸಹಾಯ ಮಾಡಿ',
    'ರೋಗಲಕ್ಷಣದ ಬಗ್ಗೆ ಒಂದು ಪ್ರಶ್ನೆ ಇದೆ',
    'ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ಹುಡುಕಿ',
    'ಔಷಧಿ ಜ್ಞಾಪನೆಗಳು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತವೆ?',
  ],
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  setActiveTab,
  onOpenSevakChat,
}) => {
  const { user, selectedLanguage, simpleMode, toggleSimpleMode, activeFamilyMember } = useAuth();
  const lang = normalizeAppLanguage(selectedLanguage);
  const copy = UI_COPY[lang].home;
  const commonCopy = UI_COPY[lang].common;

  const [homeQuestion, setHomeQuestion] = React.useState('');
  const [hubSummary, setHubSummary] = useState<any | null>(null);
  const firstName = user?.full_name?.split(' ')[0] || '';

  useEffect(() => {
    if (user?.role === 'patient') {
      api.getPatientDashboardSummary(activeFamilyMember?.id).then(setHubSummary).catch(() => {});
    }
  }, [user?.id, user?.role, activeFamilyMember?.id]);

  const openSevakWith = (question?: string) => {
    if (onOpenSevakChat) {
      onOpenSevakChat(question);
    } else {
      setActiveTab('preview_sevak');
    }
  };

  const quickQuestions = HOME_SUGGESTIONS[lang] || HOME_SUGGESTIONS.English;

  const serviceCards = [
    {
      id: 'ai_simplification',
      title: copy.cards.understandReportTitle,
      description: copy.cards.understandReportDesc,
      cta: copy.cards.understandReportCta,
      icon: FileText,
      accent: 'bg-[#EAF3E9] text-[#004526] border-[#C0C9BF]',
    },
    {
      id: 'ai_translation',
      title: copy.cards.translateDocTitle,
      description: copy.cards.translateDocDesc,
      cta: copy.cards.translateDocCta,
      icon: Languages,
      accent: 'bg-[#FFEDE6] text-[#C85A32] border-[#FDAB84]',
    },
    {
      id: 'ai_symptoms',
      title: copy.cards.symptomsTitle,
      description: copy.cards.symptomsDesc,
      cta: copy.cards.symptomsCta,
      icon: HeartPulse,
      accent: 'bg-[#EAF3E9] text-[#004526] border-[#C0C9BF]',
    },
    {
      id: 'ai_knowledge',
      title: copy.cards.healthInfoTitle,
      description: copy.cards.healthInfoDesc,
      cta: copy.cards.healthInfoCta,
      icon: BookOpen,
      accent: 'bg-[#F5EFE4] text-[#542105] border-[#D6CFC2]',
    },
    {
      id: 'preview_sevak',
      title: copy.cards.voiceHelpTitle,
      description: copy.cards.voiceHelpDesc,
      cta: copy.cards.voiceHelpCta,
      icon: Mic,
      accent: 'bg-[#FFEDE6] text-[#C85A32] border-[#FDAB84]',
    },
  ];

  return (
    <div className="space-y-6">
      <FamilyContextBanner onManageFamily={() => setActiveTab('family_profiles')} />

      {/* Warm Deep Forest-Green Welcome Hero */}
      <section
        aria-labelledby="home-welcome-heading"
        className="bg-[#004526] text-white border border-[#00331C] rounded-2xl p-6 sm:p-8 shadow-sm"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1B5E3A] border border-[#2C724B] text-sm font-semibold text-[#EAF3E9]">
              <HeartPulse className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>AarogyaSeva Community Healthcare</span>
            </div>

            <h1
              id="home-welcome-heading"
              className="text-2xl sm:text-4xl font-heading text-white leading-snug"
            >
              {copy.greeting}
              {firstName ? `, ${firstName}` : ''} — AarogyaSeva
            </h1>

            <p className="text-lg text-[#EAF3E9] leading-relaxed">
              {copy.subtitle}
            </p>

            <div className="pt-1 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('health_help')}
                className="min-h-12 inline-flex items-center justify-center gap-2.5 px-6 py-3 text-base font-semibold text-white bg-[#C85A32] hover:bg-[#B04A24] rounded-xl shadow-sm cursor-pointer"
              >
                <HeartPulse className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{copy.getHelpBtn}</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={toggleSimpleMode}
                aria-pressed={simpleMode}
                className={`min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-sm sm:text-base font-semibold rounded-xl border cursor-pointer ${
                  simpleMode
                    ? 'bg-[#FFEDE6] text-[#542105] border-[#FDAB84]'
                    : 'bg-[#1B5E3A] text-white border-[#2C724B] hover:bg-[#246C45]'
                }`}
              >
                <Type className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{simpleMode ? commonCopy.simpleModeOn : commonCopy.simpleModeOff}</span>
              </button>
            </div>
          </div>

          <div className="hidden lg:flex flex-col justify-center bg-[#F5EFE4] text-[#18201B] border border-[#D6CFC2] rounded-2xl p-5 max-w-xs shrink-0 space-y-2">
            <div className="flex items-center gap-2 font-heading text-lg text-[#004526]">
              <HeartHandshake className="w-5 h-5 text-[#C85A32]" aria-hidden="true" />
              <span>Sevak</span>
            </div>
            <p className="text-sm text-[#47524B]">
              {copy.sevakIntro}
            </p>
            <button
              type="button"
              onClick={() => openSevakWith()}
              className="min-h-12 px-4 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold cursor-pointer"
            >
              {copy.sevakFullBtn}
            </button>
          </div>
        </div>
      </section>

      {/* Main 5 Service Cards */}
      <section aria-label={copy.servicesHeading} className="space-y-3">
        <h2 className="text-xl sm:text-2xl font-heading text-[#18201B]">
          {copy.servicesHeading}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {serviceCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setActiveTab(card.id)}
                className="text-left bg-white hover:bg-[#EAF3E9]/40 border border-[#D6CFC2] hover:border-[#004526] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4 cursor-pointer min-h-[164px]"
              >
                <div className="flex items-start gap-4">
                  <div className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${card.accent}`}>
                    <Icon className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg sm:text-xl font-heading text-[#18201B] leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-sm sm:text-base text-[#47524B] leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6ECE5] flex items-center justify-between text-base font-semibold text-[#004526]">
                  <span>{card.cta}</span>
                  <ArrowRight className="w-5 h-5 shrink-0 text-[#C85A32]" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Visible Sevak Assistant Section */}
      <section
        aria-labelledby="home-sevak-heading"
        className="bg-[#F5EFE4] border border-[#D6CFC2] rounded-2xl p-5 sm:p-7 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#004526] text-white flex items-center justify-center shrink-0">
              <HeartHandshake className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 id="home-sevak-heading" className="text-xl sm:text-2xl font-heading text-[#18201B]">
                {copy.sevakIntro}
              </h2>
              <p className="text-sm sm:text-base text-[#47524B]">
                {UI_COPY[lang].disclaimer}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSevakWith()}
            className="min-h-12 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer shrink-0"
          >
            <HeartHandshake className="w-5 h-5" aria-hidden="true" />
            <span>{copy.sevakFullBtn}</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            openSevakWith(homeQuestion.trim() || undefined);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <label htmlFor="home-sevak-input" className="sr-only">
            {copy.sevakPlaceholder}
          </label>
          <input
            id="home-sevak-input"
            type="text"
            value={homeQuestion}
            onChange={(e) => setHomeQuestion(e.target.value)}
            placeholder={copy.sevakPlaceholder}
            className="flex-1 min-h-12 px-4 py-3 text-base bg-white border border-[#D6CFC2] rounded-xl text-[#18201B]"
          />
          <button
            type="submit"
            className="min-h-12 inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-semibold text-white bg-[#C85A32] hover:bg-[#B04A24] rounded-xl cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{copy.sevakSend}</span>
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {quickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => openSevakWith(q)}
              className="min-h-12 px-4 py-3 text-left text-base font-medium text-[#18201B] bg-white hover:bg-[#EAF3E9] border border-[#D6CFC2] rounded-xl flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>{q}</span>
              <ArrowRight className="w-4 h-4 text-[#C85A32] shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>

        <p className="text-sm text-[#47524B] flex items-center gap-2">
          <Info className="w-4 h-4 text-[#004526] shrink-0" aria-hidden="true" />
          <span>{UI_COPY[lang].disclaimer}</span>
        </p>
      </section>

      {/* Daily Care, Family & Verified Local Health Shortcuts */}
      <section aria-label={copy.dailyCareHeading} className="space-y-3">
        <h2 className="text-xl font-heading text-[#18201B]">
          {copy.dailyCareHeading}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {(() => {
            const hc = PATIENT_HUB_COPY[normalizeAppLanguage(selectedLanguage)].cards;
            return (
              <>
          <button
            type="button"
            onClick={() => setActiveTab('vault')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <FolderLock className="w-6 h-6 text-[#004526]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.vaultTitle}</h3>
            <p className="text-sm text-[#47524B]">
              {hubSummary
                ? `${hubSummary.counts.documents} docs • ${hubSummary.counts.allergies} allergies`
                : hc.vaultDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <Clock className="w-6 h-6 text-[#004526]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.timelineTitle}</h3>
            <p className="text-sm text-[#47524B]">{hc.timelineDesc}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('report_compare')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-6 h-6 text-[#C85A32]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.reportCompareTitle}</h3>
            <p className="text-sm text-[#47524B]">
              {hubSummary
                ? `${hubSummary.counts.structured_reports} structured lab reports analyzed`
                : hc.reportCompareDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('journal_calendar')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <NotebookPen className="w-6 h-6 text-[#004526]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.journalCardTitle}</h3>
            <p className="text-sm text-[#47524B]">{hc.journalCardDesc}</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview_reminders')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <Bell className="w-6 h-6 text-[#C85A32]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.medsTitle}</h3>
            <p className="text-sm text-[#47524B]">
              {hubSummary
                ? `${hubSummary.counts.active_medications} active meds • ${hubSummary.counts.taken_today} taken today`
                : hc.medsDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('family_profiles')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <Users className="w-6 h-6 text-[#004526]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.familyTitle}</h3>
            <p className="text-sm text-[#47524B]">
              {hubSummary
                ? `${hubSummary.counts.family_members} family profiles managed safely`
                : hc.familyDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('resources')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
          >
            <MapPin className="w-6 h-6 text-[#004526]" aria-hidden="true" />
            <h3 className="font-heading text-lg text-[#18201B]">{hc.resourcesTitle}</h3>
            <p className="text-sm text-[#47524B]">{hc.resourcesDesc}</p>
          </button>

          {user?.role !== 'patient' ? (
            <button
              type="button"
              onClick={() => setActiveTab('asha_mode')}
              className="text-left bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#004526] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
            >
              <Stethoscope className="w-6 h-6 text-[#004526]" aria-hidden="true" />
              <h3 className="font-heading text-lg text-[#004526]">ASHA / Worker Mode</h3>
              <p className="text-sm text-[#18201B]">View assigned consented patients &amp; follow-ups.</p>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#D6CFC2] rounded-2xl p-4 shadow-sm space-y-2 cursor-pointer"
            >
              <FileText className="w-6 h-6 text-[#004526]" aria-hidden="true" />
              <h3 className="font-heading text-lg text-[#18201B]">{hc.myDocsTitle}</h3>
              <p className="text-sm text-[#47524B]">{hc.myDocsDesc}</p>
            </button>
          )}
              </>
            );
          })()}
        </div>
      </section>

      {/* Calm, Clearly Visible Emergency Guidance Area */}
      <section
        aria-label="Urgent medical guidance"
        className="bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-white border border-[#FDAB84] text-[#C85A32] flex items-center justify-center shrink-0">
            <PhoneCall className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-heading text-[#542105]">
              {copy.urgentTitle}
            </h2>
            <p className="text-base text-[#542105] leading-relaxed">
              {copy.urgentBody}
            </p>
          </div>
        </div>

        <div className="min-h-12 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-[#FDAB84] text-[#542105] text-base font-semibold rounded-xl shrink-0">
          <PhoneCall className="w-4 h-4 text-[#C85A32]" aria-hidden="true" />
          <span>{copy.urgentBadge}</span>
        </div>
      </section>
    </div>
  );
};
