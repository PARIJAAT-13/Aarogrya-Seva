/**
 * Full-duplex OpenAI GA Realtime WebRTC Voice Client for Sevak.
 *
 * Security:
 * - Connects ONLY using a short-lived ephemeral `client_secret` minted by FastAPI (`/api/v1/voice/realtime/session`).
 * - Never embeds or receives the permanent OPENAI_API_KEY.
 * - Executes personal health tools strictly back through authenticated FastAPI `/api/v1/voice/tools/execute`.
 */
import { api } from '../services/api';

export type RealtimeVoiceStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'error'
  | 'ended';

export interface RealtimeTranscriptEvent {
  id: string;
  sender: 'user' | 'sevak';
  text: string;
  isFinal: boolean;
  toolName?: string;
}

export interface RealtimeSessionOptions {
  language: string;
  voice?: string;
  includePersonalContext: boolean;
  saveTranscript: boolean;
  familyMemberId?: number;
  reportId?: number;
  initialPrompt?: string;
  onStatusChange: (status: RealtimeVoiceStatus) => void;
  onTranscriptUpdate: (evt: RealtimeTranscriptEvent) => void;
  onToolActivity?: (toolName: string, state: 'running' | 'done' | 'error') => void;
  onError: (message: string) => void;
  onSessionMeta?: (meta: {
    sessionUuid: string;
    conversationId: number | null;
    model: string;
    voice: string;
    contextUsedItems: string[];
    maxDurationSeconds: number;
  }) => void;
}

export class SevakRealtimeVoiceClient {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private sessionUuid: string | null = null;
  private startedAtMs = 0;
  private timerHandle: number | null = null;
  private isMuted = false;
  private isClosed = false;
  private opts: RealtimeSessionOptions;
  private currentAssistantItemId = '';
  private currentAssistantBuffer = '';
  private saveTranscript = true;
  private language = 'English';
  private familyMemberId?: number;

  constructor(opts: RealtimeSessionOptions) {
    this.opts = opts;
    this.saveTranscript = opts.saveTranscript;
    this.language = opts.language;
    this.familyMemberId = opts.familyMemberId;
  }

  public async connect(): Promise<void> {
    if (this.isClosed) return;
    if (typeof window === 'undefined' || !window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('WebRTC live voice is not supported by this browser. You can use text or Push-to-Talk below.');
    }

    this.opts.onStatusChange('connecting');

    // 1. Acquire microphone first so browser permission denial aborts before minting OpenAI ephemeral token
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.opts.onStatusChange('error');
      throw new Error('Microphone permission is required for live voice conversation. You can still type below.');
    }

    // 2. Request short-lived ephemeral Realtime client secret from FastAPI backend
    let sessionData: any;
    try {
      sessionData = await api.createRealtimeVoiceSession({
        language: this.opts.language,
        voice: this.opts.voice,
        include_personal_context: this.opts.includePersonalContext,
        save_transcript: this.opts.saveTranscript,
        family_member_id: this.opts.familyMemberId,
        report_id: this.opts.reportId,
      });
    } catch (err: any) {
      this.cleanupMedia();
      this.opts.onStatusChange('error');
      throw new Error(err?.message || 'Unable to start a secure live voice session.');
    }

    this.sessionUuid = sessionData.session_uuid;
    this.startedAtMs = Date.now();
    this.opts.onSessionMeta?.({
      sessionUuid: sessionData.session_uuid,
      conversationId: sessionData.conversation_id ?? null,
      model: sessionData.model,
      voice: sessionData.voice,
      contextUsedItems: sessionData.context_used_items || [],
      maxDurationSeconds: sessionData.max_duration_seconds || 600,
    });

    // 3. Configure RTCPeerConnection + remote audio playback + oai-events DataChannel
    const pc = new RTCPeerConnection();
    this.pc = pc;

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    this.remoteAudio = audioEl;

    pc.ontrack = (e) => {
      if (e.streams && e.streams[0]) {
        audioEl.srcObject = e.streams[0];
        audioEl.play().catch(() => {
          // Autoplay should succeed because connect() is triggered inside a user click gesture
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        if (!this.isClosed) {
          this.opts.onError('Live voice connection interrupted. Please reconnect or use text chat.');
          this.disconnect();
        }
      }
    };

    this.localStream.getTracks().forEach((track) => {
      pc.addTrack(track, this.localStream!);
    });

    const dc = pc.createDataChannel('oai-events');
    this.dc = dc;

    dc.onopen = () => {
      if (this.isClosed) return;
      this.opts.onStatusChange(this.isMuted ? 'muted' : 'listening');
      if (this.opts.initialPrompt && this.opts.initialPrompt.trim()) {
        this.sendTextTurn(this.opts.initialPrompt.trim());
      }
    };

    dc.onmessage = (msgEvent) => {
      this.handleRealtimeEvent(msgEvent.data);
    };

    dc.onerror = () => {
      if (!this.isClosed) {
        this.opts.onError('Voice data channel encountered an error.');
      }
    };

    // 4. WebRTC SDP exchange with OpenAI GA /v1/realtime/calls using ephemeral token
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    const callsUrl = sessionData.webrtc_calls_url || 'https://api.openai.com/v1/realtime/calls';
    const sdpResp = await fetch(callsUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sessionData.client_secret}`,
        'Content-Type': 'application/sdp',
      },
      body: offer.sdp,
    });

    if (!sdpResp.ok) {
      const errBody = await sdpResp.text().catch(() => '');
      this.cleanupMedia();
      await this.safeEndBackendSession();
      this.opts.onStatusChange('error');
      throw new Error(
        `Could not connect WebRTC voice stream (${sdpResp.status}). ${errBody ? 'Please try again or use text chat.' : ''}`.trim(),
      );
    }

    const answerSdp = await sdpResp.text();
    await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

    // Auto-disconnect cleanly before server session max duration expires
    const maxMs = Math.max(30, (sessionData.max_duration_seconds || 600) - 5) * 1000;
    this.timerHandle = window.setTimeout(() => {
      this.opts.onError('Live voice session reached its maximum safe duration. Start a new session anytime.');
      this.disconnect();
    }, maxMs);
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    if (!this.isClosed) {
      this.opts.onStatusChange(muted ? 'muted' : 'listening');
    }
  }

  public interruptResponse(): void {
    this.sendDcEvent({ type: 'response.cancel' });
    this.sendDcEvent({ type: 'output_audio_buffer.clear' });
    if (!this.isClosed) {
      this.opts.onStatusChange(this.isMuted ? 'muted' : 'listening');
    }
  }

  public sendTextTurn(text: string): void {
    const clean = text.trim();
    if (!clean || !this.dc || this.dc.readyState !== 'open') return;
    this.opts.onTranscriptUpdate({
      id: `u-txt-${Date.now()}`,
      sender: 'user',
      text: clean,
      isFinal: true,
    });
    if (this.saveTranscript && this.sessionUuid) {
      api.saveRealtimeTranscriptTurn(this.sessionUuid, {
        sender: 'user',
        content: clean,
        language: this.language,
      }).catch(() => undefined);
    }
    this.sendDcEvent({
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: clean }],
      },
    });
    this.sendDcEvent({ type: 'response.create' });
    this.opts.onStatusChange('thinking');
  }

  public async disconnect(): Promise<void> {
    if (this.isClosed) return;
    this.isClosed = true;
    if (this.timerHandle) {
      clearTimeout(this.timerHandle);
      this.timerHandle = null;
    }
    this.cleanupMedia();
    await this.safeEndBackendSession();
    this.opts.onStatusChange('ended');
  }

  private cleanupMedia(): void {
    try {
      this.dc?.close();
    } catch {
      // ignore
    }
    try {
      this.pc?.close();
    } catch {
      // ignore
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.srcObject = null;
      this.remoteAudio = null;
    }
    this.dc = null;
    this.pc = null;
  }

  private async safeEndBackendSession(): Promise<void> {
    if (!this.sessionUuid) return;
    const sid = this.sessionUuid;
    this.sessionUuid = null;
    const elapsedSec = Math.max(0, Math.round((Date.now() - this.startedAtMs) / 1000));
    try {
      await api.endRealtimeVoiceSession(sid, { duration_seconds: elapsedSec });
    } catch {
      // non-fatal cleanup error
    }
  }

  private sendDcEvent(payload: Record<string, any>): void {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(JSON.stringify(payload));
    }
  }

  private handleRealtimeEvent(raw: string): void {
    let evt: any;
    try {
      evt = JSON.parse(raw);
    } catch {
      return;
    }

    const type = evt?.type;
    switch (type) {
      case 'input_audio_buffer.speech_started':
        this.opts.onStatusChange('listening');
        break;

      case 'input_audio_buffer.speech_stopped':
        this.opts.onStatusChange('thinking');
        break;

      case 'conversation.item.input_audio_transcription.completed': {
        const transcript = (evt.transcript || '').trim();
        if (transcript) {
          this.opts.onTranscriptUpdate({
            id: evt.item_id || `u-${Date.now()}`,
            sender: 'user',
            text: transcript,
            isFinal: true,
          });
          if (this.saveTranscript && this.sessionUuid) {
            api.saveRealtimeTranscriptTurn(this.sessionUuid, {
              sender: 'user',
              content: transcript,
              language: this.language,
            }).catch(() => undefined);
          }
        }
        break;
      }

      case 'response.output_audio_transcript.delta':
      case 'response.audio_transcript.delta': {
        const itemId = evt.item_id || evt.response_id || 'sevak-live';
        if (this.currentAssistantItemId !== itemId) {
          this.currentAssistantItemId = itemId;
          this.currentAssistantBuffer = '';
        }
        this.currentAssistantBuffer += evt.delta || '';
        this.opts.onStatusChange('speaking');
        this.opts.onTranscriptUpdate({
          id: itemId,
          sender: 'sevak',
          text: this.currentAssistantBuffer,
          isFinal: false,
        });
        break;
      }

      case 'response.output_audio_transcript.done':
      case 'response.audio_transcript.done': {
        const itemId = evt.item_id || this.currentAssistantItemId || `s-${Date.now()}`;
        const finalText = (evt.transcript || this.currentAssistantBuffer || '').trim();
        this.currentAssistantItemId = '';
        this.currentAssistantBuffer = '';
        if (finalText) {
          this.opts.onTranscriptUpdate({
            id: itemId,
            sender: 'sevak',
            text: finalText,
            isFinal: true,
          });
          if (this.saveTranscript && this.sessionUuid) {
            api.saveRealtimeTranscriptTurn(this.sessionUuid, {
              sender: 'sevak',
              content: finalText,
              language: this.language,
              urgent_flag: /108|emergency|chest pain|shortness of breath/i.test(finalText),
            }).catch(() => undefined);
          }
        }
        break;
      }

      case 'output_audio_buffer.started':
        this.opts.onStatusChange('speaking');
        break;

      case 'output_audio_buffer.stopped':
      case 'response.done':
        if (!this.isClosed) {
          this.opts.onStatusChange(this.isMuted ? 'muted' : 'listening');
        }
        break;

      case 'response.function_call_arguments.done':
        void this.handleToolCall(evt);
        break;

      case 'error': {
        const msg = evt?.error?.message || 'Realtime voice error occurred.';
        this.opts.onError(msg);
        break;
      }
    }
  }

  private async handleToolCall(evt: any): Promise<void> {
    const toolName = evt?.name;
    const callId = evt?.call_id;
    if (!toolName || !callId) return;

    this.opts.onToolActivity?.(toolName, 'running');
    let parsedArgs: Record<string, any> = {};
    try {
      parsedArgs = evt?.arguments ? JSON.parse(evt.arguments) : {};
    } catch {
      parsedArgs = {};
    }

    let toolResult: any;
    try {
      toolResult = await api.executeVoiceTool({
        session_uuid: this.sessionUuid || undefined,
        tool_name: toolName,
        arguments: parsedArgs,
        family_member_id: this.familyMemberId,
      });
      this.opts.onToolActivity?.(toolName, 'done');
    } catch (err: any) {
      this.opts.onToolActivity?.(toolName, 'error');
      toolResult = { error: err?.message || 'Unable to access requested record.' };
    }

    this.sendDcEvent({
      type: 'conversation.item.create',
      item: {
        type: 'function_call_output',
        call_id: callId,
        output: JSON.stringify(toolResult),
      },
    });
    this.sendDcEvent({ type: 'response.create' });
  }
}
