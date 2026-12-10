import React, { useState, useEffect, useRef } from 'react';
import {
  HeartHandshake,
  Send,
  Mic,
  MicOff,
  RotateCcw,
  Trash2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Info,
  Loader2,
  MessageSquare,
  WifiOff,
  PhoneCall,
  PhoneOff,
  SlidersHorizontal,
  ShieldCheck,
  FileText,
  Square,
  Volume2,
} from 'lucide-react';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import { api } from '../services/api';
import { SevakConversation, SevakMessage } from '../types';
import {
  getBcp47Language,
  isSpeechRecognitionSupported,
} from '../utils/notifications';
import { SpeakButton } from '../components/SpeakGuide';
import { SevakRealtimeVoiceClient, RealtimeVoiceStatus } from '../utils/realtimeVoice';
import { SevakGeminiLiveClient } from '../utils/geminiLiveVoice';

interface SevakAssistantPreviewPageProps {
  onNavigateTab: (tab: string) => void;
  onBack?: () => void;
  initialQuestion?: string;
}

  const SUGGESTIONS: Record<string, string[]> = {
  English: [
    'Explain my prescription medicine timing simply',
    'What does hemoglobin 9.5 g/dL mean?',
    'What should I do for mild fever at home?',
    'When should someone go urgently to a clinic?',
  ],
  Hindi: [
    'मेरी दवा खाने का समय आसान भाषा में समझाएं',
    'हीमोग्लोबिन कम होने का क्या मतलब है?',
    'हल्का बुखार होने पर घर पर क्या ध्यान रखें?',
    'किस लक्षण में तुरंत अस्पताल जाना चाहिए?',
  ],
  Telugu: [
    'నా మందుల సమయం సులభంగా చెప్పండి',
    'హీమోగ్లోబిన్ తక్కువగా ఉంటే ఏమిటి అర్థం?',
    'తేలికపాటి జ్వరం ఉంటే ఇంట్లో ఏమి జాగ్రత్తలు తీసుకోవాలి?',
    'ఎప్పుడు వెంటనే క్లినిక్‌కు వెళ్లాలి?',
  ],
  Marathi: [
    'माझ्या औषधाची वेळ सोप्या भाषेत समजावून सांगा',
    'हिमोग्लोबिन कमी असण्याचा अर्थ काय आहे?',
    'सौम्य तापासाठी घरी काय काळजी घ्यावी?',
    'कोणत्या लक्षणांवर तातडीने दवाखान्यात जावे?',
  ],
  Gujarati: [
    'મારી દવા લેવાનો સમય સરળ ભાષામાં સમજાવો',
    'હિમોગ્લોબિન ઓછું હોવાનો શું અર્થ થાય?',
    'હળવા તાવ માટે ઘરે શું કાળજી લેવી?',
    'કયા લક્ષણોમાં તાત્કાલિક દવાખાને જવું જોઈએ?',
  ],
  Bengali: [
    'আমার ওষুধ খাওয়ার নিয়ম সহজ ভাষায় বুঝিয়ে দিন',
    'হিমোগ্লোবিন কম হওয়ার অর্থ কী?',
    'হালকা জ্বর হলে বাড়িতে কী যত্ন নেবেন?',
    'কোন উপসর্গে দ্রুত ক্লিনিকে যাওয়া উচিত?',
  ],
  Tamil: [
    'என் மருந்து சாப்பிடும் நேரத்தை எளிமையாக விளக்கவும்',
    'ஹீமோகுளோபின் குறைவாக இருப்பதன் அர்த்தம் என்ன?',
    'லேசான காய்ச்சலுக்கு வீட்டில் என்ன செய்யலாம்?',
    'எப்போது உடனடியாக மருத்துவமனைக்குச் செல்ல வேண்டும்?',
  ],
  Kannada: [
    'ನನ್ನ ಔಷಧಿ ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯವನ್ನು ಸರಳವಾಗಿ ವಿವರಿಸಿ',
    'ಹಿಮೋಗ್ಲೋಬಿನ್ ಕಡಿಮೆ ಇರುವುದರ ಅರ್ಥವೇನು?',
    'ಸೌಮ್ಯ ಜ್ವರಕ್ಕೆ ಮನೆಯಲ್ಲಿ ಏನು ಕಾಳಜಿ ವಹಿಸಬೇಕು?',
    'ಯಾವ ಲಕ್ಷಣಗಳಿದ್ದಾಗ ತಕ್ಷಣ ಕ್ಲಿನಿಕ್‌ಗೆ ಹೋಗಬೇಕು?',
  ],
};

const PLACEHOLDERS: Record<string, string> = {
  English: 'Type your question here…',
  Hindi: 'यहाँ अपना सवाल लिखें…',
  Telugu: 'మీ ప్రశ్నను ఇక్కడ టైప్ చేయండి…',
  Marathi: 'येथे तुमचा प्रश्न लिहा…',
  Gujarati: 'અહીં તમારો પ્રશ્ન લખો…',
  Bengali: 'এখানে আপনার প্রশ্ন লিখুন…',
  Tamil: 'உங்கள் கேள்வியை இங்கே தட்டச்சு செய்யவும்…',
  Kannada: 'ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ…',
};

export const SevakAssistantPreviewPage: React.FC<SevakAssistantPreviewPageProps> = ({
  onNavigateTab,
  onBack,
  initialQuestion,
}) => {
  const { token, selectedLanguage, setLanguage, activeFamilyMember, isOnline, simpleMode } = useAuth();

  const [conversations, setConversations] = useState<SevakConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | undefined>(undefined);
  const [messages, setMessages] = useState<SevakMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Phase 5 Real-Time Voice & Neural Speech State
  const [interactionMode, setInteractionMode] = useState<'voice' | 'text'>('text');
  const [voiceCaps, setVoiceCaps] = useState<any | null>(null);
  const [preferredVoice, setPreferredVoice] = useState('Aoede');
  const [speakingSpeed, setSpeakingSpeed] = useState(1.0);
  const [allowPersonalContext, setAllowPersonalContext] = useState(false);
  const [saveTranscript, setSaveTranscript] = useState(true);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeVoiceStatus>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [liveCaptions, setLiveCaptions] = useState<Record<string, { sender: 'user' | 'sevak'; text: string; isFinal: boolean }>>({});
  const [contextUsedItems, setContextUsedItems] = useState<string[]>([]);
  const [activeToolBanner, setActiveToolBanner] = useState<string | null>(null);
  const [sessionModelInfo, setSessionModelInfo] = useState<string | null>(null);
  const realtimeClientRef = useRef<SevakRealtimeVoiceClient | SevakGeminiLiveClient | null>(null);

  const [speechSupported] = useState(() => isSpeechRecognitionSupported());
  const [isListening, setIsListening] = useState(false);
  const [isRecordingNeuralClip, setIsRecordingNeuralClip] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const initialSentRef = useRef<string | undefined>(undefined);

  const loadConversations = async () => {
    try {
      const list = await api.listSevakConversations(activeFamilyMember?.id);
      setConversations(list || []);
    } catch {
      // Offline or unauthenticated
    }
  };

  useEffect(() => {
    loadConversations();
    if (token && isOnline) {
      api.getVoiceCapabilities()
        .then((caps) => {
          setVoiceCaps(caps);
          if (caps?.preferences) {
            const defaultVoice = caps?.active_live_provider === 'gemini_live' ? 'Aoede' : 'coral';
            setPreferredVoice(caps.preferences.preferred_voice || defaultVoice);
            setSpeakingSpeed(caps.preferences.speaking_speed || 1.0);
            setAllowPersonalContext(Boolean(caps.preferences.allow_personal_context));
            setSaveTranscript(caps.preferences.save_conversation_history !== false);
          }
        })
        .catch(() => undefined);
    }
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (realtimeClientRef.current) {
        void realtimeClientRef.current.disconnect();
        realtimeClientRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [activeFamilyMember?.id, token]);

  const handleSaveVoicePref = async (patch: {
    preferred_voice?: string;
    speaking_speed?: number;
    allow_personal_context?: boolean;
    save_conversation_history?: boolean;
  }) => {
    if (!token) return;
    try {
      await api.updateVoicePreferences(patch);
    } catch {
      // non-fatal preference sync
    }
  };

  const handleStartRealtimeVoice = async (initialPrompt?: string) => {
    if (!token) {
      setVoiceError('Please sign in to start a Live Real-Time Voice conversation with Sevak.');
      return;
    }
    if (!isOnline) {
      setVoiceError('Internet connection is required for live voice conversation.');
      return;
    }
    if (realtimeClientRef.current) {
      await realtimeClientRef.current.disconnect();
      realtimeClientRef.current = null;
    }
    setVoiceError(null);
    setErrorMsg(null);
    setLiveCaptions({});
    setContextUsedItems([]);
    setIsMuted(false);
    setInteractionMode('voice');

    const useGemini = (voiceCaps?.active_live_provider || 'gemini_live') === 'gemini_live';
    const client = useGemini
      ? new SevakGeminiLiveClient({
          language: selectedLanguage,
          voice: preferredVoice,
          initialPrompt,
          onStatusChange: (s) => {
            setRealtimeStatus(s);
          },
          onSessionMeta: (meta) => {
            setSessionModelInfo(`Gemini Live (${meta.model} • ${meta.voice})`);
          },
          onTranscriptUpdate: (evt) => {
            setLiveCaptions((prev) => ({
              ...prev,
              [evt.id]: { sender: evt.sender, text: evt.text, isFinal: evt.isFinal },
            }));
          },
          onError: (msg) => {
            setVoiceError(msg);
          },
        })
      : new SevakRealtimeVoiceClient({
          language: selectedLanguage,
          voice: preferredVoice,
          includePersonalContext: allowPersonalContext,
          saveTranscript,
          familyMemberId: activeFamilyMember?.id,
          initialPrompt,
          onStatusChange: (s) => {
            setRealtimeStatus(s);
            if (s === 'ended') {
              void loadConversations();
            }
          },
          onSessionMeta: (meta) => {
            setContextUsedItems(meta.contextUsedItems || []);
            setSessionModelInfo(`${meta.model} • ${meta.voice}`);
            if (meta.conversationId) {
              setActiveConversationId(meta.conversationId);
            }
          },
          onToolActivity: (toolName, state) => {
            if (state === 'running') {
              setActiveToolBanner(`Accessing authorized health tool: ${toolName.replace(/_/g, ' ')}...`);
            } else {
              setActiveToolBanner(null);
            }
          },
          onTranscriptUpdate: (evt) => {
            setLiveCaptions((prev) => ({
              ...prev,
              [evt.id]: { sender: evt.sender, text: evt.text, isFinal: evt.isFinal },
            }));
          },
          onError: (msg) => {
            setVoiceError(msg);
          },
        });

    realtimeClientRef.current = client;
    try {
      await client.connect();
    } catch (err: any) {
      setVoiceError(err?.message || 'Could not start live voice session. Falling back to text chat.');
      setRealtimeStatus('error');
      realtimeClientRef.current = null;
    }
  };

  const handleEndRealtimeVoice = async () => {
    if (realtimeClientRef.current) {
      await realtimeClientRef.current.disconnect();
      realtimeClientRef.current = null;
    }
    setRealtimeStatus('idle');
    setActiveToolBanner(null);
  };

  const handleToggleNeuralClip = async () => {
    if (!token || !isOnline || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      handleToggleVoice();
      return;
    }
    if (isRecordingNeuralClip && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecordingNeuralClip(false);
      return;
    }
    try {
      setVoiceError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsRecordingNeuralClip(false);
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        try {
          const res = await api.voiceSttTranscribe(blob, selectedLanguage);
          if (res?.text) {
            setInputText((prev) => (prev ? `${prev} ${res.text}` : res.text));
          }
        } catch (err: any) {
          setVoiceError(err?.message || 'Speech transcription failed. Please type your question.');
        }
      };
      setIsRecordingNeuralClip(true);
      mr.start();
    } catch {
      setIsRecordingNeuralClip(false);
      handleToggleVoice();
    }
  };

  const loadConversationMessages = async (convId: number) => {
    setIsLoadingHistory(true);
    setErrorMsg(null);
    try {
      const rows = await api.listSevakMessages(convId);
      setMessages(rows || []);
      setActiveConversationId(convId);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load chat history.');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const query = (overrideText ?? inputText).trim();
    if (!query || isSending) return;

    if (!isOnline) {
      setErrorMsg(
        'You appear to be offline. Live Sevak answers require an internet connection. Saved guides are still available in Health Guides.'
      );
      return;
    }

    setErrorMsg(null);
    if (!overrideText) setInputText('');
    setIsSending(true);

    // Optimistic preview bubble
    const tempId = -Date.now();
    const optimisticUser: SevakMessage = {
      id: tempId,
      conversation_id: activeConversationId || 0,
      sender: 'user',
      content: query,
      urgent_flag: false,
      ai_engine: 'User Input',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await api.sevakChat({
        message: query,
        language: selectedLanguage,
        conversation_id: activeConversationId,
        family_member_id: activeFamilyMember?.id ?? null,
      });

      setActiveConversationId(res.conversation.id);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.user_message,
        res.sevak_message,
      ]);
      await loadConversations();
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setErrorMsg(
        err?.message || 'Sevak could not respond right now. Please try again in a moment.'
      );
    } finally {
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion !== initialSentRef.current) {
      initialSentRef.current = initialQuestion;
      handleSend(initialQuestion);
    }
  }, [initialQuestion]);

  const handleStartNewChat = () => {
    setActiveConversationId(undefined);
    setMessages([]);
    setErrorMsg(null);
  };

  const handleClearCurrentChat = async () => {
    if (!activeConversationId) {
      handleStartNewChat();
      return;
    }
    try {
      await api.deleteSevakConversation(activeConversationId);
      setActiveConversationId(undefined);
      setMessages([]);
      await loadConversations();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not clear this conversation.');
    }
  };

  const handleToggleVoice = () => {
    setVoiceError(null);
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as any;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Voice input is not supported on this browser. Please type your question.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = getBcp47Language(selectedLanguage);
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setIsListening(false);
      };
      rec.onerror = (event: any) => {
        setIsListening(false);
        if (event?.error === 'not-allowed') {
          setVoiceError('Microphone permission was denied. You can still type your question below.');
        } else if (event?.error === 'no-speech') {
          setVoiceError('No speech heard. Please try again close to the microphone or type below.');
        } else {
          setVoiceError('Voice capture could not start on this device. Please type your question.');
        }
      };
      rec.onend = () => setIsListening(false);

      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceError('Voice recognition could not initialize. Please type your question.');
    }
  };

  const chips = SUGGESTIONS[selectedLanguage] || SUGGESTIONS.English;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {onBack && (
        <div>
          <button
            type="button"
            onClick={onBack}
            className="min-h-12 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#EAF3E9] text-[#004526] text-base font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>
      )}

      {/* Header */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#004526] text-white flex items-center justify-center shrink-0">
              <HeartHandshake className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-2xl sm:text-3xl text-[#18201B]">
                Sevak — Your Health Assistant
              </h1>
              <p className="text-base text-[#47524B] mt-1">
                Namaste! I’m Sevak. I can help you understand prescriptions, reports, and health topics in simple language.
              </p>
              {activeFamilyMember && (
                <p className="text-sm font-semibold text-[#004526] mt-1">
                  Active profile: {activeFamilyMember.full_name} ({activeFamilyMember.relationship_type})
                </p>
              )}
            </div>
          </div>

          {/* Language Pills + Chat Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#F8FAF4] border border-[#C0C9BF] p-1">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  className={`min-h-12 px-3 py-1.5 rounded-full text-sm font-semibold cursor-pointer ${
                    selectedLanguage === l.code
                      ? 'bg-[#004526] text-white'
                      : 'text-[#18201B] hover:bg-[#EAF3E9]'
                  }`}
                >
                  {l.native}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleStartNewChat}
              className="min-h-12 px-4 py-2 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] hover:bg-[#DDECE0] text-[#004526] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>New Chat</span>
            </button>
            {activeConversationId && (
              <button
                type="button"
                onClick={handleClearCurrentChat}
                className="min-h-12 px-4 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#FFDAD6] hover:text-[#BA1A1A] text-[#18201B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Mode Switcher + Voice & Privacy Preferences Bar */}
        <div className="mt-4 pt-4 border-t border-[#E6ECE5] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] p-1">
            <button
              type="button"
              onClick={() => setInteractionMode('voice')}
              className={`min-h-11 px-4 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
                interactionMode === 'voice'
                  ? 'bg-[#004526] text-white'
                  : 'text-[#18201B] hover:bg-[#EAF3E9]'
              }`}
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              <span>Live Voice Mode</span>
            </button>
            <button
              type="button"
              onClick={() => setInteractionMode('text')}
              className={`min-h-11 px-4 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
                interactionMode === 'text'
                  ? 'bg-[#004526] text-white'
                  : 'text-[#18201B] hover:bg-[#EAF3E9]'
              }`}
            >
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Text &amp; Read-Aloud</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {token && voiceCaps?.active_live_provider !== 'gemini_live' && (
              <button
                type="button"
                onClick={() =>
                  handleStartRealtimeVoice(
                    'Please check my latest lab report and explain the key results and missing information in simple words.',
                  )
                }
                disabled={!isOnline || !voiceCaps?.openai_configured}
                className="min-h-11 px-3.5 py-1.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] hover:bg-[#DDECE0] text-[#004526] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Explain Latest Report</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowVoiceSettings((v) => !v)}
              className="min-h-11 px-3.5 py-1.5 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#F8FAF4] text-[#18201B] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Voice &amp; Privacy</span>
            </button>
          </div>
        </div>

        {showVoiceSettings && (
          <div className="mt-4 p-4 rounded-2xl bg-[#F8FAF4] border border-[#C0C9BF] space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Sevak AI Voice</label>
                <select
                  value={preferredVoice}
                  onChange={(e) => {
                    setPreferredVoice(e.target.value);
                    void handleSaveVoicePref({ preferred_voice: e.target.value });
                  }}
                  className="w-full min-h-11 px-3 rounded-xl bg-white border border-[#C0C9BF]"
                >
                  {(voiceCaps?.voices || [
                    { id: 'Aoede', label: 'Aoede (Warm & Calm)' },
                    { id: 'Kore', label: 'Kore (Gentle & Clear)' },
                    { id: 'Puck', label: 'Puck (Friendly & Conversational)' },
                    { id: 'Charon', label: 'Charon (Steady & Reassuring)' },
                  ]).map((v: any) => (
                    <option key={v.id} value={v.id}>{v.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Speaking Speed</label>
                <select
                  value={speakingSpeed}
                  onChange={(e) => {
                    const sp = Number(e.target.value);
                    setSpeakingSpeed(sp);
                    void handleSaveVoicePref({ speaking_speed: sp });
                  }}
                  className="w-full min-h-11 px-3 rounded-xl bg-white border border-[#C0C9BF]"
                >
                  <option value={0.85}>0.85x (Slow &amp; Easy to Follow)</option>
                  <option value={1.0}>1.0x (Natural Pace)</option>
                  <option value={1.15}>1.15x (Slightly Brisk)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold text-[#18201B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPersonalContext}
                  onChange={(e) => {
                    setAllowPersonalContext(e.target.checked);
                    void handleSaveVoicePref({ allow_personal_context: e.target.checked });
                  }}
                  className="w-4 h-4 accent-[#004526]"
                />
                <span>Allow Sevak to use my authorized reports, allergies &amp; medications</span>
              </label>

              <label className="inline-flex items-center gap-2 font-semibold text-[#18201B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveTranscript}
                  onChange={(e) => {
                    setSaveTranscript(e.target.checked);
                    void handleSaveVoicePref({ save_conversation_history: e.target.checked });
                  }}
                  className="w-4 h-4 accent-[#004526]"
                />
                <span>Save text transcript to my history (audio is never saved)</span>
              </label>
            </div>
          </div>
        )}

        {/* Previous conversations selector */}
        {!simpleMode && conversations.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#E6ECE5] flex flex-wrap items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#47524B]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#47524B]">Recent chats:</span>
            {conversations.slice(0, 4).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => loadConversationMessages(c.id)}
                className={`min-h-12 px-3 py-1.5 rounded-xl border text-sm font-medium cursor-pointer truncate max-w-[220px] ${
                  activeConversationId === c.id
                    ? 'bg-[#004526] text-white border-[#004526]'
                    : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Live Real-Time Voice Panel */}
      {interactionMode === 'voice' && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl text-[#18201B] flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-[#004526]" aria-hidden="true" />
                <span>Sevak Live Conversational Voice</span>
              </h2>
              <p className="text-sm text-[#47524B] mt-0.5">
                {sessionModelInfo
                  ? `Connected via ${sessionModelInfo} — speak naturally in ${selectedLanguage}.`
                  : 'Speak naturally in English, Hindi, Telugu, Tamil, Kannada, Bengali, Marathi, or Gujarati with instant interruption.'}
              </p>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                realtimeStatus === 'listening'
                  ? 'bg-[#EAF3E9] text-[#09522F]'
                  : realtimeStatus === 'speaking'
                  ? 'bg-[#FFEDE6] text-[#542105]'
                  : realtimeStatus === 'connecting' || realtimeStatus === 'thinking'
                  ? 'bg-[#F8FAF4] text-[#004526] border border-[#C0C9BF]'
                  : realtimeStatus === 'error'
                  ? 'bg-[#FFDAD6] text-[#BA1A1A]'
                  : 'bg-[#F8FAF4] text-[#47524B] border border-[#C0C9BF]'
              }`}
            >
              {realtimeStatus === 'idle' && 'Ready to Connect'}
              {realtimeStatus === 'connecting' && 'Connecting Secure Audio...'}
              {realtimeStatus === 'listening' && 'Listening to You...'}
              {realtimeStatus === 'thinking' && 'Sevak Thinking...'}
              {realtimeStatus === 'speaking' && 'Sevak Speaking (Tap Interrupt Anytime)'}
              {realtimeStatus === 'muted' && 'Microphone Muted'}
              {realtimeStatus === 'error' && 'Voice Unavailable — Use Text'}
              {realtimeStatus === 'ended' && 'Voice Session Ended'}
            </span>
          </div>

          {!token ? (
            <div className="p-4 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-sm">
              Sign in with your account to connect to live full-duplex voice, or switch to <strong>Text &amp; Read-Aloud</strong> mode anytime.
            </div>
          ) : voiceCaps && voiceCaps.active_live_provider === 'gemini_live' && !voiceCaps.gemini_configured ? (
            <div className="p-4 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-sm">
              Gemini Live Voice is not configured on this server yet (`GEMINI_API_KEY` missing). Text Chat and device browser audio remain available below.
            </div>
          ) : voiceCaps && voiceCaps.active_live_provider !== 'gemini_live' && !voiceCaps.openai_configured ? (
            <div className="p-4 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] text-sm">
              Live server Realtime Voice is not configured on this server yet (`OPENAI_API_KEY` missing). You can continue using Text Chat &amp; browser audio below.
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {realtimeStatus === 'idle' || realtimeStatus === 'ended' || realtimeStatus === 'error' ? (
                <button
                  type="button"
                  onClick={() => void handleStartRealtimeVoice()}
                  disabled={!isOnline}
                  className="min-h-12 px-6 py-3 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <PhoneCall className="w-5 h-5" aria-hidden="true" />
                  <span>Start Live Voice Call</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isMuted;
                      setIsMuted(next);
                      realtimeClientRef.current?.setMuted(next);
                    }}
                    className={`min-h-12 px-4 py-2.5 rounded-xl border font-semibold inline-flex items-center gap-2 cursor-pointer ${
                      isMuted
                        ? 'bg-[#FFEDE6] border-[#FDAB84] text-[#542105]'
                        : 'bg-[#F8FAF4] border-[#C0C9BF] text-[#004526]'
                    }`}
                  >
                    {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    <span>{isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                  </button>

                  {realtimeStatus === 'speaking' && (
                    <button
                      type="button"
                      onClick={() => realtimeClientRef.current?.interruptResponse()}
                      className="min-h-12 px-4 py-2.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>Interrupt Sevak</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleEndRealtimeVoice()}
                    className="min-h-12 px-5 py-2.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-[#BA1A1A] font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <PhoneOff className="w-5 h-5" aria-hidden="true" />
                    <span>End Call</span>
                  </button>
                </>
              )}
            </div>
          )}

          {contextUsedItems.length > 0 && (
            <div className="p-3 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-xs text-[#09522F] flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-bold">Consented personal context shared with Sevak:</span>
              <span>{contextUsedItems.length} item(s) authorized for this session</span>
            </div>
          )}

          {activeToolBanner && (
            <div className="p-3 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] text-sm text-[#004526] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              <span>{activeToolBanner}</span>
            </div>
          )}

          {Object.keys(liveCaptions).length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#E6ECE5]">
              <p className="text-xs font-bold uppercase tracking-wide text-[#47524B]">Live Voice Captions</p>
              {Object.entries(liveCaptions).map(([id, cap]) => (
                <div
                  key={id}
                  className={`p-3 rounded-xl border text-base ${
                    cap.sender === 'user'
                      ? 'bg-[#004526] text-white border-[#004526] ml-6'
                      : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] mr-6'
                  }`}
                >
                  <div className="text-[11px] font-bold uppercase opacity-75 mb-0.5">
                    {cap.sender === 'user' ? 'You (Spoken)' : 'Sevak (AI Spoken Reply)'}
                  </div>
                  <p className="leading-relaxed">{cap.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Safety Notice */}
      <div className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] px-4 py-3 text-[#542105] flex items-start gap-3">
        <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-sm sm:text-base">
          <strong>Safety Note:</strong> Sevak explains medical words in simple language, not a medical diagnosis. Never change or stop prescribed medicines without asking your doctor or ASHA worker. For emergencies, visit the nearest clinic or dial <strong>108</strong> from a phone.
        </p>
      </div>

      {/* Chat Thread */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-4 sm:p-6 space-y-4 min-h-[280px]">
        {isLoadingHistory ? (
          <div className="py-12 flex flex-col items-center gap-2 text-[#47524B]">
            <Loader2 className="w-6 h-6 animate-spin text-[#004526]" aria-hidden="true" />
            <span>Loading chat messages...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="space-y-4 py-4">
            <p className="text-base font-semibold text-[#18201B]">
              Try tapping a question below, or type / speak your own:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {chips.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="min-h-12 text-left p-4 rounded-xl bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] text-base font-medium text-[#18201B] cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              const s = msg.structured;
              const readOutText = s
                ? `${s.summary}. ${s.bullets.join('. ')}. ${s.general_info}`
                : msg.content;

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-2xl p-4 border ${
                      isUser
                        ? 'bg-[#004526] text-white border-[#004526]'
                        : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF]'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-[#004526]">
                          Sevak Health Guide
                        </span>
                        <SpeakButton text={readOutText} language={selectedLanguage} label="Listen" voice={preferredVoice} speed={speakingSpeed} compact />
                      </div>
                    )}

                    <p className={`text-base sm:text-lg leading-relaxed whitespace-pre-line ${isUser ? 'text-white' : 'text-[#18201B]'}`}>
                      {s?.summary || msg.content}
                    </p>

                    {!isUser && s && (
                      <div className="mt-3 space-y-3">
                        {s.bullets && s.bullets.length > 0 && (
                          <ul className="list-disc pl-5 space-y-1.5 text-base text-[#18201B]">
                            {s.bullets.map((b, idx) => (
                              <li key={idx}>{b}</li>
                            ))}
                          </ul>
                        )}

                        {s.general_info && (
                          <div className="rounded-xl bg-white border border-[#C0C9BF] p-3 text-base text-[#18201B]">
                            {s.general_info}
                          </div>
                        )}

                        {s.urgent_flag && (
                          <div className="rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] p-3.5 text-[#410002] space-y-1.5">
                            <div className="flex items-center gap-2 font-bold text-base">
                              <AlertTriangle className="w-5 h-5 text-[#BA1A1A] shrink-0" aria-hidden="true" />
                              <span>{s.urgent_guidance_title || 'Urgent Guidance — Visit a Clinic Today'}</span>
                            </div>
                            {s.urgent_guidance_points.length > 0 && (
                              <ul className="list-disc pl-5 text-sm space-y-1">
                                {s.urgent_guidance_points.map((pt, i) => (
                                  <li key={i}>{pt}</li>
                                ))}
                              </ul>
                            )}
                            <p className="text-sm font-semibold">
                              {s.urgent_guidance_note || 'Please visit the nearest Primary Health Centre (PHC) or ask someone to dial 108 on a phone.'}
                            </p>
                          </div>
                        )}

                        {s.next_step_tab && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(s.next_step_tab!)}
                            className="min-h-12 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold cursor-pointer"
                          >
                            <span>{s.next_step_text || 'Open suggested tool'}</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}

                        <p className="text-xs text-[#47524B] pt-1 border-t border-[#E6ECE5]">
                          {s.disclaimer} {s.ai_engine ? `(${s.ai_engine})` : ''}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex justify-start">
                <div className="rounded-2xl p-4 bg-[#F8FAF4] border border-[#C0C9BF] flex items-center gap-2.5 text-[#004526] font-semibold">
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Sevak is preparing a simple answer...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </section>

      {/* Errors / Voice Note / Offline Warning */}
      {!isOnline && (
        <div className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] p-4 text-[#542105] flex items-center gap-2.5">
          <WifiOff className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="text-sm sm:text-base">
            Internet is off. Reconnect to chat with Sevak, or open saved Health Guides offline.
          </span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] p-4 text-[#410002] text-base">
          {errorMsg}
        </div>
      )}

      {voiceError && (
        <div className="rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] p-3 text-[#542105] text-sm">
          {voiceError}
        </div>
      )}

      {/* Message Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            interactionMode === 'voice' &&
            realtimeClientRef.current &&
            (realtimeStatus === 'listening' || realtimeStatus === 'muted' || realtimeStatus === 'speaking')
          ) {
            realtimeClientRef.current.sendTextTurn(inputText);
            setInputText('');
          } else {
            handleSend();
          }
        }}
        className="bg-white border border-[#C0C9BF] rounded-2xl p-3 sm:p-4 space-y-2"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={PLACEHOLDERS[selectedLanguage] || PLACEHOLDERS.English}
            aria-label="Ask Sevak a health question"
            className="flex-1 min-h-12 px-4 py-3 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] text-base text-[#18201B]"
          />

          <div className="flex items-center gap-2">
            {(speechSupported || (token && isOnline && typeof MediaRecorder !== 'undefined')) && (
              <button
                type="button"
                onClick={speechSupported ? handleToggleVoice : handleToggleNeuralClip}
                aria-label={isListening || isRecordingNeuralClip ? 'Stop voice listening' : 'Speak your question'}
                className={`min-h-12 px-4 py-2.5 rounded-xl border font-semibold inline-flex items-center gap-2 cursor-pointer ${
                  isListening || isRecordingNeuralClip
                    ? 'bg-[#FFDAD6] border-[#BA1A1A] text-[#BA1A1A]'
                    : 'bg-[#F8FAF4] border-[#C0C9BF] text-[#004526] hover:bg-[#EAF3E9]'
                }`}
              >
                {isListening || isRecordingNeuralClip ? (
                  <>
                    <MicOff className="w-5 h-5" aria-hidden="true" />
                    <span>Listening...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" aria-hidden="true" />
                    <span>Speak</span>
                  </>
                )}
              </button>
            )}

            <button
              type="submit"
              disabled={!inputText.trim() || isSending || !isOnline}
              className="min-h-12 px-6 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </div>
        </div>

        {!speechSupported && (
          <p className="text-xs text-[#47524B]">
            Voice input is not supported on this browser — please type your question above.
          </p>
        )}
      </form>
    </div>
  );
};
