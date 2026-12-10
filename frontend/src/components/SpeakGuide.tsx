import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Volume2, Square, WifiOff, RefreshCw, Users, CheckCircle2, AlertTriangle, Trash2, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../utils/notifications';
import { normalizeAppLanguage, UI_COPY } from '../utils/uiText';
import {
  getSyncQueue,
  updateSyncQueueItem,
  removeSyncQueueItem,
  clearAllOfflineData,
  SyncQueueItem,
} from '../utils/offlineStore';
import { api } from '../services/api';

interface SpeakButtonProps {
  text: string;
  language?: string;
  label?: string;
  compact?: boolean;
  voice?: string;
  speed?: number;
}

export const SpeakButton: React.FC<SpeakButtonProps> = ({
  text,
  language,
  label,
  compact = false,
  voice,
  speed = 1.0,
}) => {
  const { selectedLanguage, token, isOnline } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);
  const commonCopy = UI_COPY[appLang].common;
  const resolvedLabel = label || commonCopy.listen;
  const [speaking, setSpeaking] = useState(false);
  const [loadingNeural, setLoadingNeural] = useState(false);
  const [audioSource, setAudioSource] = useState<'server' | 'device' | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupAudio();
      stopSpeaking();
    };
  }, [cleanupAudio]);

  const browserSupported = isSpeechSynthesisSupported();
  if (!text.trim() || (!browserSupported && !(token && isOnline))) {
    return null;
  }

  const playBrowserFallback = () => {
    if (!browserSupported) {
      setSpeaking(false);
      setAudioSource(null);
      setErrMsg('Voice playback unavailable on this device.');
      return;
    }
    setAudioSource('device');
    setSpeaking(true);
    const ok = speakText(
      text,
      language || selectedLanguage,
      () => {
        setSpeaking(false);
        setAudioSource(null);
      },
      (msg) => {
        setSpeaking(false);
        setAudioSource(null);
        setErrMsg(msg);
      }
    );
    if (!ok) {
      setSpeaking(false);
      setAudioSource(null);
    }
  };

  const handleToggle = async () => {
    setErrMsg(null);
    if (speaking || loadingNeural) {
      cleanupAudio();
      stopSpeaking();
      setSpeaking(false);
      setLoadingNeural(false);
      setAudioSource(null);
      return;
    }

    // Try server TTS first when authenticated & online; cleanly fall back to device Web Speech API
    if (token && isOnline && text.trim().length <= 1500) {
      setLoadingNeural(true);
      try {
        const blob = await api.voiceTtsBlob({
          text: text.trim().slice(0, 1450),
          language: language || selectedLanguage,
          voice,
          speed,
        });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          setSpeaking(false);
          setAudioSource(null);
          cleanupAudio();
        };
        audio.onerror = () => {
          cleanupAudio();
          playBrowserFallback();
        };
        setLoadingNeural(false);
        setAudioSource('server');
        setSpeaking(true);
        await audio.play();
        return;
      } catch {
        setLoadingNeural(false);
        cleanupAudio();
        // Fall through honestly to device browser TTS
      }
    }

    playBrowserFallback();
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleToggle}
        className={`inline-flex items-center gap-2 rounded-xl border font-semibold cursor-pointer ${
          speaking
            ? 'bg-[#FFEDE6] border-[#FDAB84] text-[#542105]'
            : 'bg-[#FBF7F0] border-[#D6CFC2] text-[#004526] hover:bg-[#EAF3E9]'
        } ${compact ? 'min-h-12 px-3 py-2 text-sm' : 'min-h-12 px-4 py-2.5 text-base'}`}
        aria-label={speaking ? commonCopy.stopAudio : resolvedLabel}
      >
        {loadingNeural ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span>Preparing voice...</span>
          </>
        ) : speaking ? (
          <>
            <Square className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span>
              {commonCopy.stopAudio} ({audioSource === 'server' ? 'OpenAI Voice' : 'Device Fallback'})
            </span>
          </>
        ) : (
          <>
            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{resolvedLabel}</span>
          </>
        )}
      </button>
      {speaking && audioSource === 'device' && (
        <span className="text-[11px] text-[#703719]">Using device browser voice fallback</span>
      )}
      {errMsg && <span className="text-xs text-[#703719]">{errMsg}</span>}
    </div>
  );
};

interface OfflineAndSyncBannerProps {
  onSynced?: () => void;
}

export const OfflineAndSyncBanner: React.FC<OfflineAndSyncBannerProps> = ({ onSynced }) => {
  const { isOnline, simpleMode, selectedLanguage } = useAuth();
  const commonCopy = UI_COPY[normalizeAppLanguage(selectedLanguage)].common;
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    const items = await getSyncQueue();
    setQueue(items);
  }, []);

  useEffect(() => {
    loadQueue();
    const onQueueChange = () => loadQueue();
    window.addEventListener('aarogya:sync-queue-updated', onQueueChange);
    return () => window.removeEventListener('aarogya:sync-queue-updated', onQueueChange);
  }, [loadQueue]);

  const replayQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    const pendingItems = (await getSyncQueue()).filter((i) => i.status === 'Pending' || i.status === 'Failed');
    if (pendingItems.length === 0) return;

    setIsSyncing(true);
    let syncedCount = 0;
    for (const item of pendingItems) {
      try {
        if (item.action_type === 'medication_reminder_create') {
          await api.createMedicationReminder(item.payload);
        } else if (item.action_type === 'medication_action') {
          await api.logMedicationAction(item.payload.reminder_id, item.payload as any);
        } else if (item.action_type === 'appointment_create') {
          await api.createAppointmentReminder(item.payload);
        } else if (item.action_type === 'appointment_update') {
          await api.updateAppointmentReminder(item.payload.id, item.payload.updates);
        }
        await updateSyncQueueItem({ ...item, status: 'Synced', error_message: undefined });
        syncedCount += 1;
      } catch (err: any) {
        await updateSyncQueueItem({
          ...item,
          status: 'Failed',
          error_message: err?.message || 'Sync could not complete.',
        });
      }
    }
    setIsSyncing(false);
    await loadQueue();
    if (syncedCount > 0) {
      setSyncMessage(`Synced ${syncedCount} saved offline update${syncedCount > 1 ? 's' : ''}.`);
      onSynced?.();
      setTimeout(() => setSyncMessage(null), 5000);
    }
  }, [loadQueue, onSynced]);

  useEffect(() => {
    if (isOnline) {
      replayQueue();
    }
  }, [isOnline, replayQueue]);

  const pendingOrFailed = queue.filter((q) => q.status !== 'Synced');
  if (isOnline && pendingOrFailed.length === 0 && !syncMessage) {
    return null;
  }

  return (
    <div className="space-y-2 mb-4">
      {!isOnline && (
        <div
          role="status"
          className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] px-4 py-3 text-[#542105] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <WifiOff className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold text-base">{commonCopy.offlineTitle}</p>
              <p className="text-sm">
                {simpleMode
                  ? commonCopy.offlineDesc
                  : commonCopy.offlineDesc}
              </p>
            </div>
          </div>
        </div>
      )}

      {pendingOrFailed.length > 0 && (
        <div className="rounded-2xl bg-white border border-[#C0C9BF] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#703719] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-base text-[#18201B]">
                Offline Sync Queue ({pendingOrFailed.length} waiting)
              </p>
              <div className="text-sm text-[#47524B] space-y-1 mt-1">
                {pendingOrFailed.slice(0, 3).map((item) => (
                  <div key={item.client_sync_id} className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        item.status === 'Failed'
                          ? 'bg-[#FFDAD6] text-[#BA1A1A]'
                          : 'bg-[#FFEDE6] text-[#542105]'
                      }`}
                    >
                      {item.status}
                    </span>
                    <span>{item.label}</span>
                    {item.status === 'Failed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await removeSyncQueueItem(item.client_sync_id);
                          loadQueue();
                        }}
                        className="text-xs underline text-[#BA1A1A] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOnline && (
              <button
                type="button"
                onClick={replayQueue}
                disabled={isSyncing}
                className="min-h-12 px-4 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {syncMessage && (
        <div className="rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] px-4 py-3 text-[#09522F] flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{syncMessage}</span>
        </div>
      )}
    </div>
  );
};

interface FamilyContextBannerProps {
  onManageFamily: () => void;
}

export const FamilyContextBanner: React.FC<FamilyContextBannerProps> = ({ onManageFamily }) => {
  const { activeFamilyMember, setActiveFamilyMember, familyMembers } = useAuth();
  if (familyMembers.length === 0) return null;

  return (
    <div className="rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] px-4 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-sm sm:text-base text-[#18201B]">
        <Users className="w-4 h-4 text-[#004526] shrink-0" aria-hidden="true" />
        <span>
          Viewing profile:{' '}
          <strong className="text-[#004526]">
            {activeFamilyMember
              ? `${activeFamilyMember.full_name} (${activeFamilyMember.relationship_type})`
              : 'Self (Primary Account)'}
          </strong>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Switch active family profile"
          value={activeFamilyMember ? String(activeFamilyMember.id) : 'self'}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'self') {
              setActiveFamilyMember(null);
            } else {
              const found = familyMembers.find((m) => String(m.id) === val) || null;
              setActiveFamilyMember(found);
            }
          }}
          className="min-h-12 px-3 py-2 rounded-xl bg-white border border-[#C0C9BF] text-sm font-medium text-[#18201B]"
        >
          <option value="self">Self (Primary Account)</option>
          {familyMembers.map((m) => (
            <option key={m.id} value={String(m.id)}>
              {m.full_name} ({m.relationship_type})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onManageFamily}
          className="min-h-12 px-3 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#F8FAF4] text-sm font-semibold text-[#004526] cursor-pointer"
        >
          Family Profiles
        </button>
      </div>
    </div>
  );
};

export const ClearOfflineCacheControl: React.FC = () => {
  const [cleared, setCleared] = useState(false);

  const handleClear = async () => {
    await clearAllOfflineData();
    window.dispatchEvent(new Event('aarogya:sync-queue-updated'));
    setCleared(true);
    setTimeout(() => setCleared(false), 4000);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={handleClear}
        className="min-h-12 px-4 py-2.5 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#FFDAD6] hover:text-[#BA1A1A] text-sm font-semibold text-[#18201B] inline-flex items-center gap-2 cursor-pointer"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
        <span>Clear Saved Offline Data</span>
      </button>
      {cleared && <span className="text-sm font-semibold text-[#09522F]">Saved device cache cleared.</span>}
    </div>
  );
};
