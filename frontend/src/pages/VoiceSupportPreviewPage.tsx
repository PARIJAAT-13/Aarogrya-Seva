import React, { useState } from 'react';
import {
  Mic,
  Square,
  Volume2,
  Pause,
  Play,
  Eye,
  Info,
  MessageSquare,
} from 'lucide-react';

type VoiceState = 'idle' | 'listening' | 'processing' | 'ready';

export const VoiceSupportPreviewPage: React.FC = () => {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const sampleTranscript =
    'I have had a mild fever and body ache since yesterday evening. What should I do?';
  const sampleAnswer =
    'Rest comfortably at home and drink plenty of clean water, coconut water, or ORS. Check your temperature and eat light warm meals. If your fever stays high for more than 2 days or you feel short of breath, visit your nearest Primary Health Centre doctor.';

  const handleToggleMic = () => {
    if (voiceState === 'idle' || voiceState === 'ready') {
      setIsPlayingAudio(false);
      setVoiceState('listening');
    } else if (voiceState === 'listening') {
      setVoiceState('processing');
      setTimeout(() => {
        setVoiceState('ready');
      }, 900);
    }
  };

  const handleToggleAudio = () => {
    setIsPlayingAudio((prev) => !prev);
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header + Concept Preview Badge */}
      <header className="space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFEDE6] border border-[#FDAB84] text-sm font-semibold text-[#542105]">
          <Eye className="w-4 h-4 text-[#703719]" aria-hidden="true" />
          <span>Visual Concept Preview</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
          Voice Support
        </h1>
        <p className="text-base text-[#47524B]">
          Ask health questions out loud and listen to simple answers in your language.
        </p>
      </header>

      {/* Concept Preview Notice */}
      <div className="p-4 bg-white border border-[#C0C9BF] rounded-2xl flex items-start gap-3 text-base text-[#47524B]">
        <Info className="w-5 h-5 text-[#004526] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          This screen is an interactive <strong>Visual Concept Preview</strong> demonstrating upcoming voice question and audio playback support.
        </span>
      </div>

      {/* Main Microphone Control Card */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 sm:p-8 text-center space-y-5">
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-heading text-[#18201B]">
            {voiceState === 'listening'
              ? 'Listening to your question...'
              : voiceState === 'processing'
              ? 'Preparing simple guidance...'
              : 'Speak your health question'}
          </h2>
          <p className="text-base text-[#47524B]">
            {voiceState === 'listening'
              ? 'Speak slowly and clearly. Tap Stop when you finish speaking.'
              : 'Tap the button below to start speaking, then tap again to finish.'}
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={voiceState === 'processing'}
            className={`min-h-[60px] px-8 py-4 rounded-2xl text-lg font-semibold inline-flex items-center justify-center gap-3 cursor-pointer ${
              voiceState === 'listening'
                ? 'bg-[#BA1A1A] hover:bg-[#93000A] text-white'
                : 'bg-[#004526] hover:bg-[#1B5E3A] text-white'
            } disabled:opacity-60`}
          >
            {voiceState === 'listening' ? (
              <>
                <Square className="w-6 h-6" aria-hidden="true" />
                <span>Tap to Stop Speaking</span>
              </>
            ) : (
              <>
                <Mic className="w-6 h-6" aria-hidden="true" />
                <span>Tap to Start Speaking</span>
              </>
            )}
          </button>

          <div
            role="status"
            aria-live="polite"
            className={`px-4 py-1.5 rounded-full text-sm font-semibold border ${
              voiceState === 'listening'
                ? 'bg-[#FFEDE6] border-[#FDAB84] text-[#542105]'
                : voiceState === 'processing'
                ? 'bg-[#EAF3E9] border-[#C0C9BF] text-[#09522F]'
                : 'bg-[#F8FAF4] border-[#C0C9BF] text-[#47524B]'
            }`}
          >
            {voiceState === 'idle' && 'Ready when you are'}
            {voiceState === 'listening' && 'Microphone active — listening now'}
            {voiceState === 'processing' && 'Understanding your question...'}
            {voiceState === 'ready' && 'Answer ready below'}
          </div>
        </div>
      </section>

      {/* Transcript + Spoken Answer Cards */}
      {voiceState === 'ready' && (
        <div className="space-y-4">
          {/* Transcript Card */}
          <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#47524B]">
              <MessageSquare className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>What You Asked (Transcript)</span>
            </div>
            <p className="text-lg text-[#18201B] leading-relaxed">
              &ldquo;{sampleTranscript}&rdquo;
            </p>
          </section>

          {/* Spoken Answer Card with Play/Pause */}
          <section className="bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-[#004526]" aria-hidden="true" />
                <h3 className="text-xl font-heading text-[#09522F]">Spoken Guidance</h3>
              </div>

              <button
                type="button"
                onClick={handleToggleAudio}
                className="min-h-12 inline-flex items-center gap-2 px-5 py-2.5 bg-[#004526] hover:bg-[#1B5E3A] text-white text-base font-semibold rounded-xl cursor-pointer"
              >
                {isPlayingAudio ? (
                  <>
                    <Pause className="w-5 h-5" aria-hidden="true" />
                    <span>Pause Audio</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5" aria-hidden="true" />
                    <span>Play Audio</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-lg text-[#18201B] leading-relaxed">
              {sampleAnswer}
            </p>

            {isPlayingAudio && (
              <p className="text-sm font-semibold text-[#09522F]" role="status">
                Playing audio guidance aloud...
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
