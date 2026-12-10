import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { normalizeAppLanguage, PATIENT_HUB_COPY } from '../../utils/uiText';
import { FamilyContextBanner } from '../../components/SpeakGuide';
import { Bot, Calendar, CheckCircle2, Clock, Loader2, User } from 'lucide-react';

export const HealthTimelinePage: React.FC<{ onNavigateTab?: (tab: string) => void }> = ({ onNavigateTab }) => {
  const { activeFamilyMember, selectedLanguage } = useAuth();
  const hubCopy = PATIENT_HUB_COPY[normalizeAppLanguage(selectedLanguage)];
  const [events, setEvents] = useState<any[]>([]);
  const [category, setCategory] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const loadTimeline = async () => {
    setLoading(true);
    try {
      const res = await api.getSmartHealthTimeline({
        family_member_id: activeFamilyMember?.id,
        category,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setEvents(res.events || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimeline();
  }, [activeFamilyMember?.id, category]);

  const provenanceBadge = (prov: string) => {
    if (prov === 'clinician_verified') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EAF3E9] text-[#09522F] inline-flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" /> Clinician Verified
        </span>
      );
    }
    if (prov === 'ai_extracted') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FFEDE6] text-[#703719] inline-flex items-center gap-1">
          <Bot className="w-3.5 h-3.5" /> AI Extracted
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F8FAF4] border border-[#C0C9BF] text-[#18201B] inline-flex items-center gap-1">
        <User className="w-3.5 h-3.5" /> Patient Entered
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <FamilyContextBanner onManageFamily={() => onNavigateTab?.('family_profiles')} />

      <header className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center text-[#004526]">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-heading text-[#18201B]">{hubCopy.timelineTitle}</h1>
            <p className="text-sm sm:text-base text-[#47524B]">
              {hubCopy.timelineDesc}
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadTimeline();
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-sm"
        >
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
            <option value="all">All Categories</option>
            <option value="document">Documents</option>
            <option value="lab_report">Lab Reports</option>
            <option value="prescription">Prescriptions</option>
            <option value="measurement">Measurements / Vitals</option>
            <option value="journal">Health Journal</option>
            <option value="medication">Medication Logs</option>
            <option value="appointment">Appointments</option>
          </select>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-label="Start date" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="End date" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          <button type="submit" className="min-h-12 px-4 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">
            {hubCopy.applyFiltersBtn}
          </button>
        </form>
      </header>

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        {loading ? (
          <div className="p-8 flex items-center gap-2 text-[#47524B]">
            <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
            <span>Building timeline...</span>
          </div>
        ) : events.length === 0 ? (
          <p className="text-base text-[#47524B]">No timeline events match these filters yet.</p>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => (
              <div key={ev.id} className="p-4 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#004526] inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> {ev.date} • {ev.category.replace('_', ' ').toUpperCase()}
                  </span>
                  {provenanceBadge(ev.provenance)}
                </div>
                <h3 className="text-base font-semibold text-[#18201B]">{ev.title}</h3>
                <p className="text-sm text-[#47524B]">{ev.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
