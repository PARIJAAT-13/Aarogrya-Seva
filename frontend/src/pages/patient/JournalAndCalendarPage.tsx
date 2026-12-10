import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { normalizeAppLanguage, PATIENT_HUB_COPY } from '../../utils/uiText';
import { Calendar, CheckCircle2, HeartPulse, NotebookPen, Plus, ShieldAlert, Trash2 } from 'lucide-react';

export const JournalAndCalendarPage: React.FC = () => {
  const { activeFamilyMember, selectedLanguage } = useAuth();
  const hubCopy = PATIENT_HUB_COPY[normalizeAppLanguage(selectedLanguage)];
  const [tab, setTab] = useState<'journal' | 'calendar' | 'emergency'>('journal');

  // Journal state
  const [entries, setEntries] = useState<any[]>([]);
  const [jTitle, setJTitle] = useState('');
  const [jCategory, setJCategory] = useState('observation');
  const [jDate, setJDate] = useState(new Date().toISOString().slice(0, 10));
  const [jNotes, setJNotes] = useState('');
  const [jSearch, setJSearch] = useState('');

  // Calendar state
  const [calendar, setCalendar] = useState<any | null>(null);
  const [pCategory, setPCategory] = useState('checkup');
  const [pTitle, setPTitle] = useState('');
  const [pDue, setPDue] = useState('');

  // Emergency Card state
  const [card, setCard] = useState<any | null>(null);
  const [eName, setEName] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eBlood, setEBlood] = useState('');
  const [eConditions, setEConditions] = useState('');
  const [eNotes, setENotes] = useState('');

  const [msg, setMsg] = useState('');

  const loadAll = async () => {
    const [jRes, cRes, eRes] = await Promise.all([
      api.listJournalEntries({ family_member_id: activeFamilyMember?.id, search: jSearch || undefined }),
      api.getPreventiveCalendar(activeFamilyMember?.id),
      api.getEmergencyCard(),
    ]);
    setEntries(jRes || []);
    setCalendar(cRes);
    setCard(eRes);
    setEName(eRes?.emergency_contact_name || '');
    setEPhone(eRes?.emergency_contact_phone || '');
    setEBlood(eRes?.blood_group || '');
    setEConditions(eRes?.essential_conditions || '');
    setENotes(eRes?.emergency_notes || '');
  };

  useEffect(() => {
    loadAll();
  }, [activeFamilyMember?.id]);

  const handleAddJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    await api.createJournalEntry({
      entry_date: jDate,
      category: jCategory,
      title: jTitle,
      notes: jNotes,
      family_member_id: activeFamilyMember?.id,
    });
    setJTitle('');
    setJNotes('');
    setMsg('Self-reported journal note saved.');
    await loadAll();
  };

  const handleAddPreventive = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    await api.createPreventiveReminder({
      category: pCategory,
      title: pTitle,
      due_date: pDue,
      family_member_id: activeFamilyMember?.id,
    });
    setPTitle('');
    setPDue('');
    setMsg('Preventive reminder added to your calendar.');
    await loadAll();
  };

  const handleSaveEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    await api.updateEmergencyCard({
      is_enabled: true,
      emergency_contact_name: eName,
      emergency_contact_phone: ePhone,
      blood_group: eBlood,
      essential_conditions: eConditions,
      emergency_notes: eNotes,
      visible_allergies: card?.visible_allergies || [],
      visible_medications: card?.visible_medications || [],
    });
    setMsg('Privacy-preserving Emergency Health Card updated.');
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2 bg-white p-1.5 rounded-2xl border border-[#C0C9BF]">
        <button
          type="button"
          onClick={() => setTab('journal')}
          className={`min-h-12 px-3 py-2 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer ${tab === 'journal' ? 'bg-[#004526] text-white' : 'text-[#18201B]'}`}
        >
          <NotebookPen className="w-4 h-4" /> {hubCopy.journalTab}
        </button>
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`min-h-12 px-3 py-2 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer ${tab === 'calendar' ? 'bg-[#004526] text-white' : 'text-[#18201B]'}`}
        >
          <Calendar className="w-4 h-4" /> {hubCopy.calendarTab}
        </button>
        <button
          type="button"
          onClick={() => setTab('emergency')}
          className={`min-h-12 px-3 py-2 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer ${tab === 'emergency' ? 'bg-[#004526] text-white' : 'text-[#18201B]'}`}
        >
          <HeartPulse className="w-4 h-4" /> {hubCopy.emergencyTab}
        </button>
      </div>

      {msg && (
        <div role="status" className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{msg}</span>
        </div>
      )}

      {tab === 'journal' && (
        <div className="space-y-5">
          <form onSubmit={handleAddJournal} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="text-xl font-heading text-[#18201B]">Personal Health Journal (Self-Reported)</h2>
              <p className="text-sm text-[#47524B]">Record daily observations, symptoms, wellness notes, or questions to ask your doctor.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <input required value={jTitle} onChange={(e) => setJTitle(e.target.value)} placeholder="Entry title" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
              <select value={jCategory} onChange={(e) => setJCategory(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
                <option value="observation">General Observation</option>
                <option value="symptom">Symptom Note</option>
                <option value="question_for_doctor">Question for Doctor</option>
                <option value="wellness">Wellness / Diet</option>
                <option value="measurement">Self Measurement</option>
              </select>
              <input type="date" required value={jDate} onChange={(e) => setJDate(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            </div>
            <textarea required rows={3} value={jNotes} onChange={(e) => setJNotes(e.target.value)} placeholder="Write your health notes..." className="w-full p-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm" />
            <button type="submit" className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] text-white font-semibold inline-flex items-center gap-2 cursor-pointer">
              <Plus className="w-4 h-4" /> Save Journal Entry
            </button>
          </form>

          <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="text-lg font-heading text-[#18201B]">Journal Entries ({entries.length})</h3>
              <div className="flex gap-2">
                <input value={jSearch} onChange={(e) => setJSearch(e.target.value)} placeholder="Search journal..." className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm" />
                <button type="button" onClick={loadAll} className="min-h-10 px-4 rounded-xl bg-[#EAF3E9] text-[#004526] text-sm font-semibold cursor-pointer">Search</button>
              </div>
            </div>
            {entries.map((e) => (
              <div key={e.id} className="p-4 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#004526]">{e.entry_date} • SELF-REPORTED ({e.category})</div>
                  <div className="font-semibold text-[#18201B]">{e.title}</div>
                  <p className="text-sm text-[#47524B] mt-1">{e.notes}</p>
                </div>
                <button type="button" onClick={() => api.deleteJournalEntry(e.id).then(loadAll)} aria-label="Delete entry" className="p-2 text-[#BA1A1A] h-fit cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="space-y-5">
          <form onSubmit={handleAddPreventive} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
            <h2 className="text-xl font-heading text-[#18201B]">Preventive Care &amp; Screening Calendar</h2>
            <p className="text-xs text-[#542105] bg-[#FFEDE6] border border-[#FDAB84] p-3 rounded-xl">
              {calendar?.clinical_disclaimer}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <select value={pCategory} onChange={(e) => setPCategory(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
                <option value="checkup">Annual Checkup</option>
                <option value="vaccination">Vaccination</option>
                <option value="screening">Health Screening</option>
                <option value="preventive">Preventive Reminder</option>
              </select>
              <input required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Reminder title" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
              <input type="date" required value={pDue} onChange={(e) => setPDue(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            </div>
            <button type="submit" className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">
              Add Preventive Reminder
            </button>
          </form>

          <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
            <h3 className="text-lg font-heading text-[#18201B]">Upcoming Preventive &amp; Appointment Schedule</h3>
            {(calendar?.preventive_reminders || []).map((p: any) => (
              <div key={p.id} className="p-3.5 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex flex-wrap justify-between items-center gap-2 text-sm">
                <div>
                  <strong>{p.title}</strong> ({p.category}) — Due: <span className="font-mono">{p.due_date}</span>
                </div>
                {p.status === 'upcoming' ? (
                  <button
                    type="button"
                    onClick={() => api.updatePreventiveReminderStatus(p.id, 'completed').then(loadAll)}
                    className="min-h-9 px-3 py-1 rounded-lg bg-[#EAF3E9] text-[#09522F] text-xs font-semibold cursor-pointer"
                  >
                    Mark Completed
                  </button>
                ) : (
                  <span className="text-xs font-bold uppercase text-[#09522F]">{p.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'emergency' && (
        <form onSubmit={handleSaveEmergency} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#BA1A1A] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-xl font-heading text-[#18201B]">Emergency Health Card</h2>
              <p className="text-xs text-[#47524B]">{card?.privacy_notice}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <input value={eName} onChange={(e) => setEName(e.target.value)} placeholder="Emergency Contact Name" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <input value={ePhone} onChange={(e) => setEPhone(e.target.value)} placeholder="Emergency Contact Phone" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <input value={eBlood} onChange={(e) => setEBlood(e.target.value)} placeholder="Blood Group (e.g. B+)" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <input value={eConditions} onChange={(e) => setEConditions(e.target.value)} placeholder="Important conditions (e.g. Diabetes, Hypertension)" className="w-full min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm" />
          <textarea rows={2} value={eNotes} onChange={(e) => setENotes(e.target.value)} placeholder="Emergency instructions or doctor contact note" className="w-full p-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm" />
          <button type="submit" className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">
            Save Emergency Card
          </button>
        </form>
      )}
    </div>
  );
};
