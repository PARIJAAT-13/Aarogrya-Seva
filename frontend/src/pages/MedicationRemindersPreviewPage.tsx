import React, { useState, useEffect, useCallback } from 'react';
import {
  Pill,
  CalendarClock,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Bell,
  ShieldAlert,
  Trash2,
  Edit3,
  Check,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { AppointmentReminder, MedicationReminder } from '../types';
import {
  enqueueOfflineAction,
  generateClientSyncId,
} from '../utils/offlineStore';
import {
  getNotificationPermission,
  isNotificationSupported,
  requestNotificationPermission,
  triggerLocalNotification,
} from '../utils/notifications';
import { FamilyContextBanner, SpeakButton } from '../components/SpeakGuide';

interface MedicationRemindersPreviewPageProps {
  initialSection?: 'medications' | 'appointments';
  onManageFamily?: () => void;
}

export const MedicationRemindersPreviewPage: React.FC<MedicationRemindersPreviewPageProps> = ({
  initialSection = 'medications',
  onManageFamily,
}) => {
  const { activeFamilyMember, isOnline, selectedLanguage } = useAuth();
  const [section, setSection] = useState<'medications' | 'appointments'>(initialSection);
  const [medReminders, setMedReminders] = useState<MedicationReminder[]>([]);
  const [appointments, setAppointments] = useState<AppointmentReminder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());

  // Add/Edit Medication Form
  const [showMedForm, setShowMedForm] = useState(false);
  const [editingMedId, setEditingMedId] = useState<number | null>(null);
  const [medName, setMedName] = useState('');
  const [doseText, setDoseText] = useState('');
  const [timesText, setTimesText] = useState('08:00, 20:00');
  const [frequencyLabel, setFrequencyLabel] = useState('Twice daily (after food)');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [instructionSource, setInstructionSource] = useState('Doctor prescription');
  const [medNotes, setMedNotes] = useState('');

  // Add/Edit Appointment Form
  const [showApptForm, setShowApptForm] = useState(false);
  const [apptType, setApptType] = useState('Doctor Follow-up');
  const [apptTitle, setApptTitle] = useState('');
  const [apptDate, setApptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [apptTime, setApptTime] = useState('10:00');
  const [facility, setFacility] = useState('');
  const [apptNotes, setApptNotes] = useState('');
  const [apptFilter, setApptFilter] = useState<'upcoming' | 'all'>('upcoming');

  const todayStr = new Date().toISOString().slice(0, 10);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [meds, appts] = await Promise.all([
        api.listMedicationReminders({ family_member_id: activeFamilyMember?.id }),
        api.listAppointmentReminders({ family_member_id: activeFamilyMember?.id }),
      ]);
      setMedReminders(meds || []);
      setAppointments(appts || []);
    } catch (err: any) {
      if (isOnline) {
        setErrorMsg(err?.message || 'Could not load reminders right now.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [activeFamilyMember?.id, isOnline]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Trigger subtle browser/local due check when permission granted
  useEffect(() => {
    if (notifPermission !== 'granted' || medReminders.length === 0) return;
    const now = new Date();
    const hhmmNow = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    medReminders.forEach((m) => {
      if (m.schedule_times.includes(hhmmNow)) {
        triggerLocalNotification(`Medicine Reminder: ${m.medicine_name}`, `${m.dose_text} (${m.instruction_source})`);
      }
    });
  }, [medReminders, notifPermission]);

  const handleRequestNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPermission(res);
  };

  const resetMedForm = () => {
    setEditingMedId(null);
    setMedName('');
    setDoseText('');
    setTimesText('08:00, 20:00');
    setFrequencyLabel('Twice daily (after food)');
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setInstructionSource('Doctor prescription');
    setMedNotes('');
    setShowMedForm(false);
  };

  const handleSaveMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusNote(null);

    const parsedTimes = timesText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));

    if (parsedTimes.length === 0) {
      setErrorMsg('Please enter at least one time in 24-hour HH:MM format, such as 08:00 or 20:00.');
      return;
    }

    const clientSyncId = generateClientSyncId();
    const payload = {
      medicine_name: medName.trim(),
      dose_text: doseText.trim(),
      schedule_times: parsedTimes,
      frequency_label: frequencyLabel.trim(),
      start_date: startDate,
      end_date: endDate || null,
      instruction_source: instructionSource.trim(),
      notes: medNotes.trim() || null,
      family_member_id: activeFamilyMember?.id ?? null,
      client_sync_id: clientSyncId,
    };

    if (!isOnline && !editingMedId) {
      await enqueueOfflineAction('medication_reminder_create', `Add reminder: ${payload.medicine_name}`, payload);
      window.dispatchEvent(new Event('aarogya:sync-queue-updated'));
      resetMedForm();
      setStatusNote('Saved offline! It will sync automatically once internet returns.');
      return;
    }

    try {
      if (editingMedId) {
        await api.updateMedicationReminder(editingMedId, payload);
        setStatusNote('Medication reminder updated.');
      } else {
        await api.createMedicationReminder(payload);
        setStatusNote('Medication reminder saved.');
      }
      resetMedForm();
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save medication reminder.');
    }
  };

  const handleMedAction = async (
    reminder: MedicationReminder,
    time: string,
    action: 'taken' | 'skipped' | 'dismissed'
  ) => {
    const syncId = generateClientSyncId();
    const body = {
      reminder_id: reminder.id,
      scheduled_date: todayStr,
      scheduled_time: time,
      action,
      client_sync_id: syncId,
    };

    if (!isOnline) {
      await enqueueOfflineAction('medication_action', `${reminder.medicine_name} marked ${action}`, body);
      window.dispatchEvent(new Event('aarogya:sync-queue-updated'));
      setStatusNote(`Saved "${action}" offline — will sync when connected.`);
      return;
    }

    try {
      await api.logMedicationAction(reminder.id, body);
      setStatusNote(`Marked ${reminder.medicine_name} (${time}) as ${action}.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update medication status.');
    }
  };

  const handleStopMed = async (id: number) => {
    try {
      await api.stopMedicationReminder(id);
      setStatusNote('Medication reminder stopped.');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not stop reminder.');
    }
  };

  const handleSaveAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusNote(null);

    const payload = {
      appointment_type: apptType,
      title: apptTitle.trim(),
      appointment_date: apptDate,
      appointment_time: apptTime,
      timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      location_or_facility: facility.trim() || null,
      notes: apptNotes.trim() || null,
      family_member_id: activeFamilyMember?.id ?? null,
      client_sync_id: generateClientSyncId(),
    };

    if (!isOnline) {
      await enqueueOfflineAction('appointment_create', `Add appointment: ${payload.title}`, payload);
      window.dispatchEvent(new Event('aarogya:sync-queue-updated'));
      setShowApptForm(false);
      setApptTitle('');
      setFacility('');
      setApptNotes('');
      setStatusNote('Appointment reminder queued offline — will sync automatically.');
      return;
    }

    try {
      await api.createAppointmentReminder(payload);
      setShowApptForm(false);
      setApptTitle('');
      setFacility('');
      setApptNotes('');
      setStatusNote('Appointment reminder saved.');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save appointment reminder.');
    }
  };

  const handleUpdateApptStatus = async (
    id: number,
    status: 'completed' | 'missed' | 'cancelled'
  ) => {
    try {
      await api.updateAppointmentReminder(id, { status });
      setStatusNote(`Appointment marked as ${status}.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update appointment.');
    }
  };

  const visibleAppointments =
    apptFilter === 'upcoming'
      ? appointments.filter((a) => a.status === 'upcoming')
      : appointments;

  return (
    <div className="space-y-6">
      {onManageFamily && <FamilyContextBanner onManageFamily={onManageFamily} />}

      {/* Header */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl text-[#18201B]">
              Medicine Safety & Follow-Up Reminders
            </h1>
            <p className="text-base text-[#47524B] mt-1">
              Keep track of prescribed medicine times and clinic follow-ups for yourself or your family.
            </p>
          </div>

          {isNotificationSupported() && notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="min-h-12 px-4 py-2.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] hover:bg-[#DDECE0] text-[#004526] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>Enable Browser Alerts</span>
            </button>
          )}
        </div>

        {/* Section Switch Tabs */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSection('medications')}
            className={`min-h-12 px-5 py-2.5 rounded-xl border text-base font-semibold inline-flex items-center gap-2 cursor-pointer ${
              section === 'medications'
                ? 'bg-[#004526] text-white border-[#004526]'
                : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
            }`}
          >
            <Pill className="w-5 h-5" aria-hidden="true" />
            <span>Medicines ({medReminders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('appointments')}
            className={`min-h-12 px-5 py-2.5 rounded-xl border text-base font-semibold inline-flex items-center gap-2 cursor-pointer ${
              section === 'appointments'
                ? 'bg-[#004526] text-white border-[#004526]'
                : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
            }`}
          >
            <CalendarClock className="w-5 h-5" aria-hidden="true" />
            <span>Follow-Up Visits ({appointments.filter((a) => a.status === 'upcoming').length})</span>
          </button>
        </div>
      </section>

      {statusNote && (
        <div role="status" className="rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] p-4 text-[#09522F] flex items-center gap-2 text-base font-semibold">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{statusNote}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] p-4 text-[#410002] text-base">
          {errorMsg}
        </div>
      )}

      {/* MEDICATION REMINDERS */}
      {section === 'medications' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] p-4 text-[#542105] flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm sm:text-base">
              <strong>Medicine Safety Notice:</strong> Reminders do not replace advice from a doctor or pharmacist. Never double or take an extra dose after a missed reminder without asking a doctor.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-xl text-[#18201B]">Active Medicine Schedules</h2>
            <button
              type="button"
              onClick={() => {
                resetMedForm();
                setShowMedForm(true);
              }}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Add Medicine Reminder</span>
            </button>
          </div>

          {showMedForm && (
            <form
              onSubmit={handleSaveMedication}
              className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4"
            >
              <h3 className="font-heading text-lg text-[#18201B]">
                {editingMedId ? 'Edit Medicine Reminder' : 'New Medicine Reminder'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Medicine Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="e.g., Amlodipine 5mg"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Dose Amount *
                  </label>
                  <input
                    required
                    type="text"
                    value={doseText}
                    onChange={(e) => setDoseText(e.target.value)}
                    placeholder="e.g., 1 tablet after breakfast"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Reminder Times (HH:MM, comma-separated) *
                  </label>
                  <input
                    required
                    type="text"
                    value={timesText}
                    onChange={(e) => setTimesText(e.target.value)}
                    placeholder="08:00, 20:00"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Frequency / Meal Guidance
                  </label>
                  <input
                    type="text"
                    value={frequencyLabel}
                    onChange={(e) => setFrequencyLabel(e.target.value)}
                    placeholder="Once daily after food"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Start Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    End Date (optional)
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Instruction Source
                  </label>
                  <input
                    type="text"
                    value={instructionSource}
                    onChange={(e) => setInstructionSource(e.target.value)}
                    placeholder="PHC Doctor prescription"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={medNotes}
                    onChange={(e) => setMedNotes(e.target.value)}
                    placeholder="Drink a full glass of water"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold cursor-pointer"
                >
                  {isOnline ? 'Save Reminder' : 'Save Offline'}
                </button>
                <button
                  type="button"
                  onClick={resetMedForm}
                  className="min-h-12 px-5 py-2.5 rounded-xl bg-white border border-[#C0C9BF] text-[#18201B] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {isLoading ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center text-[#47524B]">
              Loading medicine reminders...
            </div>
          ) : medReminders.length === 0 ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center space-y-2">
              <Pill className="w-8 h-8 text-[#004526] mx-auto" aria-hidden="true" />
              <p className="text-lg font-semibold text-[#18201B]">No active medicine reminders yet</p>
              <p className="text-base text-[#47524B]">
                Tap “Add Medicine Reminder” to set clear daily alerts from your prescription.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {medReminders.map((med) => (
                <article
                  key={med.id}
                  className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3"
                >
                  {med.duplicate_warning && (
                    <div className="rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] p-3 text-[#410002] flex items-start gap-2.5 text-sm font-semibold">
                      <AlertTriangle className="w-5 h-5 text-[#BA1A1A] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{med.duplicate_warning}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading text-xl text-[#18201B]">{med.medicine_name}</h3>
                        {med.family_member_name && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3E9] text-[#004526] text-xs font-bold">
                            For: {med.family_member_name}
                          </span>
                        )}
                      </div>
                      <p className="text-base font-medium text-[#18201B] mt-1 font-mono">{med.dose_text}</p>
                      <p className="text-sm text-[#47524B] mt-0.5">
                        {med.frequency_label} • Source: {med.instruction_source}
                      </p>
                      {med.notes && <p className="text-sm text-[#47524B] mt-1">Note: {med.notes}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <SpeakButton
                        text={`${med.medicine_name}. ${med.dose_text}. Times: ${med.schedule_times.join(' and ')}. ${med.notes || ''}`}
                        language={selectedLanguage}
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMedId(med.id);
                          setMedName(med.medicine_name);
                          setDoseText(med.dose_text);
                          setTimesText(med.schedule_times.join(', '));
                          setFrequencyLabel(med.frequency_label);
                          setStartDate(med.start_date);
                          setEndDate(med.end_date || '');
                          setInstructionSource(med.instruction_source);
                          setMedNotes(med.notes || '');
                          setShowMedForm(true);
                        }}
                        className="min-h-12 px-3 py-2 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] hover:bg-[#EAF3E9] text-sm font-semibold text-[#18201B] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStopMed(med.id)}
                        className="min-h-12 px-3 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#FFDAD6] hover:text-[#BA1A1A] text-sm font-semibold text-[#47524B] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>Stop</span>
                      </button>
                    </div>
                  </div>

                  {/* Schedule time rows with Taken / Skip / Dismiss */}
                  <div className="pt-3 border-t border-[#E6ECE5] space-y-2">
                    {med.schedule_times.map((time) => {
                      const todayLog = med.today_logs.find((l) => l.scheduled_time === time);
                      return (
                        <div
                          key={time}
                          className="rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                            <span className="font-mono font-bold text-base text-[#18201B]">{time}</span>
                            {todayLog && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                                  todayLog.action === 'taken'
                                    ? 'bg-[#EAF3E9] text-[#09522F]'
                                    : todayLog.action === 'skipped'
                                    ? 'bg-[#FFEDE6] text-[#703719]'
                                    : 'bg-white border border-[#C0C9BF] text-[#47524B]'
                                }`}
                              >
                                Today: {todayLog.action}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleMedAction(med, time, 'taken')}
                              className="min-h-12 px-3.5 py-1.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-4 h-4" aria-hidden="true" />
                              <span>Mark Taken</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMedAction(med, time, 'skipped')}
                              className="min-h-12 px-3.5 py-1.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-sm font-semibold cursor-pointer"
                            >
                              Skip
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMedAction(med, time, 'dismissed')}
                              className="min-h-12 px-3.5 py-1.5 rounded-xl bg-white border border-[#C0C9BF] text-[#47524B] text-sm font-semibold cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* APPOINTMENT & FOLLOW-UP REMINDERS */}
      {section === 'appointments' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] p-4 text-[#542105] flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm sm:text-base">
              <strong>Personal Reminder Only:</strong> Saving a follow-up visit here helps you remember your date; it does not reserve or book a slot at any hospital or PHC.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setApptFilter('upcoming')}
                className={`min-h-12 px-4 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
                  apptFilter === 'upcoming'
                    ? 'bg-[#EAF3E9] border-[#004526] text-[#004526]'
                    : 'bg-white border-[#C0C9BF] text-[#47524B]'
                }`}
              >
                Upcoming
              </button>
              <button
                type="button"
                onClick={() => setApptFilter('all')}
                className={`min-h-12 px-4 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
                  apptFilter === 'all'
                    ? 'bg-[#EAF3E9] border-[#004526] text-[#004526]'
                    : 'bg-white border-[#C0C9BF] text-[#47524B]'
                }`}
              >
                All Visits ({appointments.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowApptForm(true)}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Add Follow-Up Visit</span>
            </button>
          </div>

          {showApptForm && (
            <form
              onSubmit={handleSaveAppointment}
              className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4"
            >
              <h3 className="font-heading text-lg text-[#18201B]">New Appointment / Follow-Up Reminder</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">Visit Type *</label>
                  <select
                    value={apptType}
                    onChange={(e) => setApptType(e.target.value)}
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  >
                    <option value="Doctor Follow-up">Doctor Follow-up</option>
                    <option value="Lab Test">Lab Test</option>
                    <option value="Vaccination">Vaccination</option>
                    <option value="Maternal / ANC Checkup">Maternal / ANC Checkup</option>
                    <option value="ASHA Home Visit">ASHA Home Visit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">Title *</label>
                  <input
                    required
                    type="text"
                    value={apptTitle}
                    onChange={(e) => setApptTitle(e.target.value)}
                    placeholder="e.g., Blood Pressure Checkup at PHC"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">Date *</label>
                  <input
                    required
                    type="date"
                    value={apptDate}
                    onChange={(e) => setApptDate(e.target.value)}
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">Time *</label>
                  <input
                    required
                    type="time"
                    value={apptTime}
                    onChange={(e) => setApptTime(e.target.value)}
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Clinic / PHC Name (optional)
                  </label>
                  <input
                    type="text"
                    value={facility}
                    onChange={(e) => setFacility(e.target.value)}
                    placeholder="e.g., Block Primary Health Centre"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#18201B] mb-1">
                    Notes / Papers to Bring
                  </label>
                  <input
                    type="text"
                    value={apptNotes}
                    onChange={(e) => setApptNotes(e.target.value)}
                    placeholder="Carry previous prescription & fasting blood test"
                    className="w-full min-h-12 px-3 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold cursor-pointer"
                >
                  {isOnline ? 'Save Visit Reminder' : 'Save Offline'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowApptForm(false)}
                  className="min-h-12 px-5 py-2.5 rounded-xl bg-white border border-[#C0C9BF] text-[#18201B] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {visibleAppointments.length === 0 ? (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center space-y-2">
              {!isOnline && <WifiOff className="w-7 h-7 text-[#703719] mx-auto" aria-hidden="true" />}
              <CalendarClock className="w-8 h-8 text-[#004526] mx-auto" aria-hidden="true" />
              <p className="text-lg font-semibold text-[#18201B]">No {apptFilter === 'upcoming' ? 'upcoming ' : ''}follow-up reminders</p>
              <p className="text-base text-[#47524B]">
                Add your next clinic, lab test, or vaccination date so you do not miss it.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleAppointments.map((a) => (
                <article
                  key={a.id}
                  className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3E9] text-[#004526] text-xs font-bold">
                        {a.appointment_type}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                          a.status === 'completed'
                            ? 'bg-[#EAF3E9] text-[#09522F]'
                            : a.status === 'missed' || a.status === 'cancelled'
                            ? 'bg-[#FFDAD6] text-[#BA1A1A]'
                            : 'bg-[#FFEDE6] text-[#542105]'
                        }`}
                      >
                        {a.status}
                      </span>
                      {a.family_member_name && (
                        <span className="text-xs font-semibold text-[#004526]">
                          For: {a.family_member_name}
                        </span>
                      )}
                    </div>
                    <h3 className="font-heading text-xl text-[#18201B]">{a.title}</h3>
                    <p className="font-mono text-base text-[#18201B]">
                      {a.appointment_date} at {a.appointment_time} ({a.timezone_name})
                    </p>
                    {a.location_or_facility && (
                      <p className="text-sm text-[#47524B]">Facility: {a.location_or_facility}</p>
                    )}
                    {a.notes && <p className="text-sm text-[#47524B]">Notes: {a.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SpeakButton
                      text={`${a.title} on ${a.appointment_date} at ${a.appointment_time}. ${a.location_or_facility || ''}`}
                      language={selectedLanguage}
                      compact
                    />
                    {a.status === 'upcoming' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleUpdateApptStatus(a.id, 'completed')}
                          className="min-h-12 px-3.5 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Completed</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateApptStatus(a.id, 'missed')}
                          className="min-h-12 px-3.5 py-2 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-sm font-semibold cursor-pointer"
                        >
                          Missed
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateApptStatus(a.id, 'cancelled')}
                          className="min-h-12 px-3.5 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#FFDAD6] hover:text-[#BA1A1A] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
