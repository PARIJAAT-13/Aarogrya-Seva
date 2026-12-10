/**
 * Real-Time Bidirectional Audio Client for Google Gemini Live API via FastAPI WebSocket Proxy.
 *
 * Audio format:
 * - Capture: Microphone -> 16 kHz mono 16-bit PCM -> binary WebSocket frames
 * - Playback: Binary 24 kHz mono 16-bit PCM frames from Gemini Live -> Web Audio API queue
 * - Barge-in: Immediately stops queued playback on `interrupted` or user interrupt action
 * - Security: GEMINI_API_KEY stays strictly on FastAPI; browser authenticates via JWT.
 */
import { API_BASE, getToken } from '../services/api';

export type GeminiLiveStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'error'
  | 'ended';

export interface GeminiTranscriptEvent {
  id: string;
  sender: 'user' | 'sevak';
  text: string;
  isFinal: boolean;
}

export interface GeminiLiveOptions {
  language: string;
  voice?: string;
  initialPrompt?: string;
  onStatusChange: (status: GeminiLiveStatus) => void;
  onTranscriptUpdate: (evt: GeminiTranscriptEvent) => void;
  onError: (message: string) => void;
  onSessionMeta?: (meta: {
    sessionUuid: string;
    model: string;
    voice: string;
    maxDurationSeconds: number;
  }) => void;
}

function downsampleTo16kPcm(input: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    const avg = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function buildWsUrl(token: string, language: string, voice: string): string {
  let base = API_BASE;
  if (base.startsWith('/')) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${proto}//${window.location.host}${base}`;
  } else {
    base = base.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
  }
  const q = new URLSearchParams({
    token,
    language,
    voice,
  });
  return `${base}/v1/voice/live/ws?${q.toString()}`;
}

export class SevakGeminiLiveClient {
  private ws: WebSocket | null = null;
  private localStream: MediaStream | null = null;
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private activePlaybackNodes: AudioBufferSourceNode[] = [];
  private nextPlayTime = 0;
  private isMuted = false;
  private isClosed = false;
  private reconnectAttempts = 0;
  private opts: GeminiLiveOptions;
  private userTranscriptBuf = '';
  private sevakTranscriptBuf = '';
  private turnCounter = 0;

  constructor(opts: GeminiLiveOptions) {
    this.opts = opts;
  }

  public async connect(): Promise<void> {
    if (this.isClosed) return;
    const token = getToken();
    if (!token) {
      throw new Error('Please sign in to start a live voice conversation.');
    }
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || !window.WebSocket) {
      throw new Error('Live microphone audio is not supported on this browser.');
    }

    this.opts.onStatusChange('connecting');

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.opts.onStatusChange('error');
      throw new Error('Microphone permission was denied. Please allow microphone access or use text chat.');
    }

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.captureCtx = new AudioCtx();
    this.playbackCtx = new AudioCtx({ sampleRate: 24000 });
    if (this.playbackCtx.state === 'suspended') {
      await this.playbackCtx.resume().catch(() => undefined);
    }

    await this.openSocket(token);
  }

  private async openSocket(token: string): Promise<void> {
    const wsUrl = buildWsUrl(token, this.opts.language, this.opts.voice || 'Aoede');
    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      ws.onopen = () => {
        this.startMicCapture();
      };

      ws.onmessage = (evt) => {
        if (evt.data instanceof ArrayBuffer) {
          this.enqueuePcm24kAudio(evt.data);
          return;
        }
        let msg: any;
        try {
          msg = JSON.parse(String(evt.data));
        } catch {
          return;
        }
        if (msg.type === 'session_started') {
          this.opts.onSessionMeta?.({
            sessionUuid: msg.session_uuid,
            model: msg.model,
            voice: msg.voice,
            maxDurationSeconds: msg.max_duration_seconds || 600,
          });
          if (!settled) {
            settled = true;
            resolve();
          }
        } else if (msg.type === 'status') {
          this.opts.onStatusChange(this.isMuted ? 'muted' : (msg.status || 'listening'));
          if (this.opts.initialPrompt?.trim()) {
            this.sendTextTurn(this.opts.initialPrompt.trim());
            this.opts.initialPrompt = undefined;
          }
        } else if (msg.type === 'transcript') {
          const sender = msg.sender === 'user' ? 'user' : 'sevak';
          if (sender === 'user') {
            this.userTranscriptBuf += msg.text || '';
            this.opts.onTranscriptUpdate({
              id: `g-u-${this.turnCounter}`,
              sender: 'user',
              text: this.userTranscriptBuf.trim(),
              isFinal: false,
            });
          } else {
            this.sevakTranscriptBuf += msg.text || '';
            this.opts.onStatusChange('speaking');
            this.opts.onTranscriptUpdate({
              id: `g-s-${this.turnCounter}`,
              sender: 'sevak',
              text: this.sevakTranscriptBuf.trim(),
              isFinal: false,
            });
          }
        } else if (msg.type === 'interrupted') {
          this.clearPlaybackQueue();
          this.sevakTranscriptBuf = '';
          this.opts.onStatusChange(this.isMuted ? 'muted' : 'listening');
        } else if (msg.type === 'turn_complete') {
          if (this.userTranscriptBuf.trim()) {
            this.opts.onTranscriptUpdate({
              id: `g-u-${this.turnCounter}`,
              sender: 'user',
              text: this.userTranscriptBuf.trim(),
              isFinal: true,
            });
          }
          if (this.sevakTranscriptBuf.trim()) {
            this.opts.onTranscriptUpdate({
              id: `g-s-${this.turnCounter}`,
              sender: 'sevak',
              text: this.sevakTranscriptBuf.trim(),
              isFinal: true,
            });
          }
          this.userTranscriptBuf = '';
          this.sevakTranscriptBuf = '';
          this.turnCounter += 1;
          this.opts.onStatusChange(this.isMuted ? 'muted' : 'listening');
        } else if (msg.type === 'error') {
          const errText = msg.message || 'Gemini Live voice error.';
          this.opts.onError(errText);
          this.opts.onStatusChange('error');
          if (!settled) {
            settled = true;
            reject(new Error(errText));
          }
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Could not establish WebSocket connection to Sevak Live Voice.'));
        }
      };

      ws.onclose = (closeEvt) => {
        if (!settled) {
          settled = true;
          reject(new Error('Voice session closed before connecting.'));
          return;
        }
        // Single bounded reconnect only on unexpected non-auth drop
        if (!this.isClosed && closeEvt.code !== 1000 && closeEvt.code !== 4401 && this.reconnectAttempts < 1) {
          this.reconnectAttempts += 1;
          this.opts.onStatusChange('connecting');
          const tk = getToken();
          if (tk) {
            void this.openSocket(tk).catch(() => {
              this.opts.onError('Voice connection lost. Please tap Start Live Voice Call to reconnect.');
              void this.disconnect();
            });
            return;
          }
        }
        if (!this.isClosed) {
          void this.disconnect();
        }
      };
    });
  }

  private startMicCapture(): void {
    if (!this.captureCtx || !this.localStream || this.processorNode) return;
    const source = this.captureCtx.createMediaStreamSource(this.localStream);
    const processor = this.captureCtx.createScriptProcessor(4096, 1, 1);
    const sampleRate = this.captureCtx.sampleRate;

    processor.onaudioprocess = (e) => {
      if (this.isClosed || this.isMuted || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const inputData = e.inputBuffer.getChannelData(0);
      const pcm16 = downsampleTo16kPcm(inputData, sampleRate);
      this.ws.send(pcm16.buffer.slice(0) as ArrayBuffer);
    };

    source.connect(processor);
    processor.connect(this.captureCtx.destination);
    this.sourceNode = source;
    this.processorNode = processor;
  }

  private enqueuePcm24kAudio(buf: ArrayBuffer): void {
    if (!this.playbackCtx || this.isClosed) return;
    const int16 = new Int16Array(buf);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768.0;
    }

    const audioBuffer = this.playbackCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const src = this.playbackCtx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(this.playbackCtx.destination);

    const now = this.playbackCtx.currentTime;
    const startAt = Math.max(now, this.nextPlayTime);
    src.start(startAt);
    this.nextPlayTime = startAt + audioBuffer.duration;
    this.activePlaybackNodes.push(src);
    src.onended = () => {
      this.activePlaybackNodes = this.activePlaybackNodes.filter((n) => n !== src);
    };
    this.opts.onStatusChange('speaking');
  }

  private clearPlaybackQueue(): void {
    for (const node of this.activePlaybackNodes) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    this.activePlaybackNodes = [];
    this.nextPlayTime = 0;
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
    this.clearPlaybackQueue();
    this.sevakTranscriptBuf = '';
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'audio_end' }));
    }
    if (!this.isClosed) {
      this.opts.onStatusChange(this.isMuted ? 'muted' : 'listening');
    }
  }

  public sendTextTurn(text: string): void {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.opts.onTranscriptUpdate({
      id: `g-u-txt-${Date.now()}`,
      sender: 'user',
      text: clean,
      isFinal: true,
    });
    this.ws.send(JSON.stringify({ type: 'text', text: clean }));
    this.opts.onStatusChange('thinking');
  }

  public async disconnect(): Promise<void> {
    if (this.isClosed) return;
    this.isClosed = true;
    this.clearPlaybackQueue();
    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'end' }));
        this.ws.close(1000);
      }
    } catch {
      // ignore
    }
    try {
      this.processorNode?.disconnect();
      this.sourceNode?.disconnect();
      await this.captureCtx?.close();
      await this.playbackCtx?.close();
    } catch {
      // ignore
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.ws = null;
    this.processorNode = null;
    this.sourceNode = null;
    this.captureCtx = null;
    this.playbackCtx = null;
    this.opts.onStatusChange('ended');
  }
}
