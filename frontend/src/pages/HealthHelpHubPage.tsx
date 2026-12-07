import React from 'react';
import {
  HeartPulse,
  BookOpen,
  Bell,
  ArrowRight,
  PhoneCall,
  MapPin,
  CalendarClock,
  HeartHandshake,
} from 'lucide-react';

interface HealthHelpHubPageProps {
  onNavigateTab: (tab: string) => void;
}

export const HealthHelpHubPage: React.FC<HealthHelpHubPageProps> = ({ onNavigateTab }) => {
  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
          Health Help
        </h1>
        <p className="text-base text-[#47524B]">
          Check common symptoms, read trusted health guides offline, manage reminders, or find verified clinics.
        </p>
      </header>

      {/* Active Health Help Tools */}
      <section aria-label="Available health help tools" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('ai_symptoms')}
          className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#C0C9BF] hover:border-[#004526] rounded-2xl p-6 flex flex-col justify-between gap-4 cursor-pointer min-h-[164px]"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
              <HeartPulse className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-heading text-[#18201B]">Ask About a Symptom</h2>
              <p className="text-base text-[#47524B] leading-relaxed">
                Tell us what you are feeling to learn possible causes, safe home care, and warning signs.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#C0C9BF]/70 flex items-center justify-between text-base font-semibold text-[#004526]">
            <span>Open Symptom Help</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('ai_knowledge')}
          className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#C0C9BF] hover:border-[#004526] rounded-2xl p-6 flex flex-col justify-between gap-4 cursor-pointer min-h-[164px]"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
              <BookOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-heading text-[#18201B]">Health Information</h2>
              <p className="text-base text-[#47524B] leading-relaxed">
                Browse easy-to-read health guides and save them to read offline anytime.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#C0C9BF]/70 flex items-center justify-between text-base font-semibold text-[#004526]">
            <span>Browse &amp; Save Guides</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>
      </section>

      {/* Reminders, Local Facilities & Voice Support */}
      <section aria-label="Daily reminders and local health resources" className="space-y-3 pt-2">
        <h2 className="text-xl font-heading text-[#18201B]">
          Daily Care &amp; Verified Local Support
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('preview_reminders')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#C0C9BF] rounded-2xl p-6 flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-heading text-[#18201B]">Medicine Reminders</h3>
                <p className="text-base text-[#47524B]">
                  Track daily tablet schedules, taken/skipped status, and duplicate safety alerts.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#C0C9BF]/70 flex items-center justify-between text-base font-semibold text-[#004526]">
              <span>Open Medicine Alerts</span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('appointments')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#C0C9BF] rounded-2xl p-6 flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-heading text-[#18201B]">Follow-Up Visits</h3>
                <p className="text-base text-[#47524B]">
                  Save clinic, lab, maternal care, and ASHA visit dates on your calendar.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#C0C9BF]/70 flex items-center justify-between text-base font-semibold text-[#004526]">
              <span>Open Visit Reminders</span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('resources')}
            className="text-left bg-white hover:bg-[#EAF3E9]/50 border border-[#C0C9BF] rounded-2xl p-6 flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-heading text-[#18201B]">Verified Facilities</h3>
                <p className="text-base text-[#47524B]">
                  Search verified local PHCs, clinics, and national health helplines.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#C0C9BF]/70 flex items-center justify-between text-base font-semibold text-[#004526]">
              <span>Search Resources</span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Sevak Voice Shortcut */}
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <HeartHandshake className="w-6 h-6 text-[#004526] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-heading text-lg text-[#18201B]">Need Voice or Spoken Help?</h3>
            <p className="text-sm sm:text-base text-[#47524B]">
              Speak or type to Sevak in English, Hindi, or Telugu and listen to simple answers aloud.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('preview_sevak')}
          className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold cursor-pointer"
        >
          Open Sevak Assistant
        </button>
      </div>

      {/* Calm Emergency Info Box */}
      <div className="p-5 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3 text-base text-[#542105]">
        <PhoneCall className="w-5 h-5 text-[#703719] shrink-0 mt-1" aria-hidden="true" />
        <div>
          <strong>Urgent Medical Help:</strong> For serious symptoms such as chest pain, trouble breathing, or severe bleeding, visit your nearest Primary Health Centre (PHC) or ask someone nearby to dial <strong>108</strong> on a phone.
        </div>
      </div>
    </div>
  );
};
