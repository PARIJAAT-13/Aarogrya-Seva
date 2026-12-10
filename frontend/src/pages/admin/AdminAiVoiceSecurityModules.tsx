import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Bot, CheckCircle2, KeyRound, Loader2, Mic, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';

export const AdminAiControlModule: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [model, setModel] = useState('gpt-5.4-mini');
  const [maxTokens, setMaxTokens] = useState(1000);
  const [rateLimit, setRateLimit] = useState(20);
  const [dailyLimit, setDailyLimit] = useState(200);
  const [costThreshold, setCostThreshold] = useState(25);
  const [monthlyBudget, setMonthlyBudget] = useState(100);
  const [liveAiEnabled, setLiveAiEnabled] = useState(true);
  const [newApiKey, setNewApiKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.adminAiOverview();
      setData(res);
      setModel(res.active_model || 'gpt-5.4-mini');
      setMaxTokens(res.limits?.max_output_tokens || 1000);
      setRateLimit(res.limits?.rate_limit_per_minute || 20);
      setDailyLimit(res.limits?.daily_limit_per_user || 200);
      setCostThreshold(res.limits?.cost_alert_threshold_usd || 25);
      setMonthlyBudget(res.limits?.monthly_budget_usd || 100);
      setLiveAiEnabled(Boolean(res.live_ai_enabled));
    } catch (e: any) {
      setErr(e?.message || 'Unable to load AI configuration.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await api.adminUpdateAiConfig({
        model,
        max_output_tokens: Number(maxTokens),
        rate_limit_per_minute: Number(rateLimit),
        daily_limit_per_user: Number(dailyLimit),
        cost_alert_threshold_usd: Number(costThreshold),
        monthly_budget_usd: Number(monthlyBudget),
        live_ai_enabled: liveAiEnabled,
        api_key: newApiKey.trim() || undefined,
      });
      setNewApiKey('');
      setMsg('AI Control Centre settings updated securely (credentials are never echoed back).');
      await load();
    } catch (e: any) {
      setErr(e?.message || 'Failed to update AI settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-10 flex items-center justify-center gap-2 text-[#47524B]">
        <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
        <span>Loading AI telemetry...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Provider Status</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {data?.api_key_configured ? 'Connected (OpenAI)' : 'Safe Fallback Mode'}
          </div>
          <div className="text-xs text-[#47524B] mt-1">
            Key hint: <span className="font-mono">{data?.api_key_hint || 'Not configured'}</span>
          </div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Recorded Calls / Fails</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {data?.telemetry?.recorded_calls ?? 0} / {data?.telemetry?.failed_calls ?? 0}
          </div>
          <div className="text-xs text-[#47524B] mt-1">Avg Latency: {data?.telemetry?.avg_latency_ms ?? 0} ms</div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Tokens &amp; Est. Cost</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {data?.telemetry?.total_tokens ?? 0}
          </div>
          <div className="text-xs text-[#47524B] mt-1">
            Est. ${(data?.telemetry?.estimated_cost_usd ?? 0).toFixed(4)} / ${(data?.limits?.monthly_budget_usd ?? 100).toFixed(0)} budget
          </div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">7-Day Clinical AI Tasks</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {(data?.telemetry?.translations_7d ?? 0) + (data?.telemetry?.simplifications_7d ?? 0) + (data?.telemetry?.sevak_replies_7d ?? 0)}
          </div>
          <div className="text-xs text-[#47524B] mt-1">
            Trans: {data?.telemetry?.translations_7d ?? 0} • Simpl: {data?.telemetry?.simplifications_7d ?? 0} • Sevak: {data?.telemetry?.sevak_replies_7d ?? 0}
          </div>
        </div>
      </div>

      {/* Gemini Live API & Zero-Cost Voice Service Status */}
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-heading font-bold text-[#18201B]">
              Gemini Live API &amp; Voice Service Status
            </h3>
            <p className="text-xs text-[#47524B]">
              Free-tier bidirectional speech-to-speech configuration. Billing and paid upgrades are strictly disabled ($0 mode).
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              data?.gemini_live?.configured
                ? 'bg-[#EAF3E9] text-[#09522F]'
                : 'bg-[#FFEDE6] text-[#703719]'
            }`}
          >
            {data?.gemini_live?.configured ? 'Gemini Live Connected' : 'Awaiting GEMINI_API_KEY'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
            <span className="text-[#47524B]">Live Model</span>
            <strong className="block text-[#18201B] mt-0.5 truncate">{data?.gemini_live?.model || 'gemini-2.5-flash-native-audio-preview-12-2025'}</strong>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
            <span className="text-[#47524B]">Voice Sessions (Total / Failed)</span>
            <strong className="block text-[#18201B] mt-0.5">
              {data?.gemini_live?.sessions_total ?? 0} / {data?.gemini_live?.failed_sessions ?? 0}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
            <span className="text-[#47524B]">Rate-Limit Errors</span>
            <strong className="block text-[#18201B] mt-0.5">{data?.gemini_live?.rate_limit_errors ?? 0}</strong>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
            <span className="text-[#47524B]">Last Successful Connection</span>
            <strong className="block text-[#18201B] mt-0.5">
              {data?.gemini_live?.last_successful_connection
                ? new Date(data.gemini_live.last_successful_connection).toLocaleString()
                : 'None recorded'}
            </strong>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E6ECE5]">
          <Bot className="w-5 h-5 text-[#004526]" />
          <h3 className="text-lg font-heading font-bold text-[#18201B]">Model, Cost Control &amp; Credential Rotation</h3>
        </div>

        {err && <div role="alert" className="p-3 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm">{err}</div>}
        {msg && <div role="status" className="p-3 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F] flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <label className="block font-semibold mb-1">Active OpenAI Model</label>
            <select value={model} onChange={(e) => setModel(e.target.value)} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
              {(data?.configured_models || ['gpt-5.4-mini', 'gpt-4o-mini', 'gpt-4.1-mini']).map((m: string) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Max Output Tokens / Call</label>
            <input type="number" min={128} max={4096} value={maxTokens} onChange={(e) => setMaxTokens(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">User Rate Limit (/min)</label>
            <input type="number" min={1} max={500} value={rateLimit} onChange={(e) => setRateLimit(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Daily Limit / User</label>
            <input type="number" min={1} max={10000} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Spend Alert Threshold (USD)</label>
            <input type="number" step="0.5" min={0} value={costThreshold} onChange={(e) => setCostThreshold(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Monthly Budget Ceiling (USD)</label>
            <input type="number" step="5" min={1} value={monthlyBudget} onChange={(e) => setMonthlyBudget(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Write-Only API Key Update</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#47524B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
                placeholder="Leave blank to keep existing key"
                className="w-full min-h-11 pl-9 pr-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
            <input type="checkbox" checked={liveAiEnabled} onChange={(e) => setLiveAiEnabled(e.target.checked)} className="w-4 h-4 accent-[#004526]" />
            <span>Enable Live AI Sevak Assistant (`live_ai_sevak` flag)</span>
          </label>
          <button type="submit" disabled={saving} className="min-h-11 px-5 py-2 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer disabled:opacity-50">
            {saving ? 'Saving...' : 'Save AI Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const AdminVoiceModule: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [voiceProfile, setVoiceProfile] = useState('coral');
  const [realtimeModel, setRealtimeModel] = useState('gpt-realtime-2.1');
  const [maxChars, setMaxChars] = useState(800);
  const [rate, setRate] = useState(1.0);
  const [dailySessionsCap, setDailySessionsCap] = useState(20);
  const [dailyAudioCap, setDailyAudioCap] = useState(1800);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.adminVoiceOverview();
      setData(res);
      setEnabled(Boolean(res.voice_assistant_enabled));
      setVoiceProfile(res.preferred_voice_profile || 'coral');
      setRealtimeModel(res.realtime_model || 'gpt-realtime-2.1');
      setMaxChars(res.max_tts_chars || 800);
      setRate(res.speech_rate || 1.0);
      setDailySessionsCap(res.daily_sessions_per_user || 20);
      setDailyAudioCap(res.daily_audio_seconds_per_user || 1800);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    await api.adminUpdateVoiceConfig({
      voice_assistant_enabled: enabled,
      preferred_voice_profile: voiceProfile,
      realtime_model: realtimeModel,
      max_tts_chars: Number(maxChars),
      speech_rate: Number(rate),
      daily_sessions_per_user: Number(dailySessionsCap),
      daily_audio_seconds_per_user: Number(dailyAudioCap),
    });
    setMsg('Voice assistant preferences and realtime quotas updated.');
    await load();
  };

  if (loading) return <div className="p-8 bg-white rounded-2xl border border-[#C0C9BF] text-sm">Loading Voice AI capabilities...</div>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Realtime Model</div>
          <div className="text-lg font-heading font-bold text-[#18201B] mt-1 font-mono">{data?.realtime_model}</div>
          <div className="text-xs text-[#47524B] mt-1">TTS: {data?.tts_model} • STT: {data?.stt_model}</div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Voice Sessions</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {data?.telemetry?.realtime_sessions_total ?? 0} total ({data?.telemetry?.active_sessions ?? 0} active)
          </div>
          <div className="text-xs text-[#47524B] mt-1">Failed: {data?.telemetry?.failed_sessions ?? 0}</div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Audio Usage</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {Math.round((data?.telemetry?.audio_input_seconds ?? 0) + (data?.telemetry?.audio_output_seconds ?? 0))}s
          </div>
          <div className="text-xs text-[#47524B] mt-1">
            In: {data?.telemetry?.audio_input_seconds ?? 0}s • Out: {data?.telemetry?.audio_output_seconds ?? 0}s
          </div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">Voice Est. Cost</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            ${(data?.telemetry?.estimated_voice_cost_usd ?? 0).toFixed(4)}
          </div>
          <div className="text-xs text-[#47524B] mt-1">Provider: {data?.voice_provider || 'openai'}</div>
        </div>
      </div>

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <Mic className="w-5 h-5 text-[#004526]" />
            <div>
              <h2 className="text-xl font-heading font-bold text-[#18201B]">Voice AI Management</h2>
              <p className="text-xs text-[#47524B]">{data?.active_client_capability}</p>
            </div>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${data?.backend_voice_engine === 'openai_realtime_webrtc' ? 'bg-[#EAF3E9] text-[#09522F]' : 'bg-[#FFEDE6] text-[#703719]'}`}>
            Backend Engine: {data?.backend_voice_engine}
          </span>
        </div>

        <p className="text-xs text-[#47524B] bg-[#F8FAF4] p-3 rounded-xl border border-[#E6ECE5]">{data?.note}</p>
        {msg && <div className="p-3 rounded-xl bg-[#EAF3E9] text-sm font-semibold text-[#09522F]">{msg}</div>}

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <label className="block font-semibold mb-1">Realtime Model</label>
            <select value={realtimeModel} onChange={(e) => setRealtimeModel(e.target.value)} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono text-xs">
              {(data?.supported_realtime_models || ['gpt-realtime-2.1', 'gpt-realtime-2.1-mini', 'gpt-realtime']).map((m: string) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Default AI Voice</label>
            <select value={voiceProfile} onChange={(e) => setVoiceProfile(e.target.value)} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
              <option value="coral">Coral (Warm &amp; Empathetic)</option>
              <option value="sage">Sage (Calm &amp; Clear)</option>
              <option value="marin">Marin (Gentle &amp; Conversational)</option>
              <option value="alloy">Alloy (Balanced Neutral)</option>
              <option value="verse">Verse (Expressive)</option>
              <option value="cedar">Cedar (Steady &amp; Reassuring)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Default Speech Rate</label>
            <input type="number" step="0.05" min={0.7} max={1.3} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Max Spoken Characters</label>
            <input type="number" min={100} max={4000} value={maxChars} onChange={(e) => setMaxChars(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Daily Voice Sessions / User</label>
            <input type="number" min={1} max={500} value={dailySessionsCap} onChange={(e) => setDailySessionsCap(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Daily Audio Seconds / User</label>
            <input type="number" min={60} max={36000} value={dailyAudioCap} onChange={(e) => setDailyAudioCap(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div className="sm:col-span-3 flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-[#004526]" />
              <span>Enable Voice Assistant Controls (`voice_assistant` flag)</span>
            </label>
            <button type="submit" className="min-h-11 px-5 py-2 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">
              Save Voice Config
            </button>
          </div>
        </form>

        <div className="pt-3 border-t border-[#E6ECE5]">
          <h3 className="text-xs font-bold uppercase text-[#47524B] mb-2">Configured 8-Language Speech Support</h3>
          <div className="flex flex-wrap gap-2">
            {(data?.supported_languages || []).map((l: any) => (
              <span key={l.code} title={l.realtime_note} className="px-3 py-1 rounded-full bg-[#EAF3E9] text-[#09522F] text-xs font-semibold">
                {l.code} ({l.bcp47})
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AdminOtpSecurityModule: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [expiry, setExpiry] = useState(300);
  const [cooldown, setCooldown] = useState(60);
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [phoneLimit, setPhoneLimit] = useState(5);
  const [ipLimit, setIpLimit] = useState(15);
  const [requireMfa, setRequireMfa] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.adminOtpSecurityOverview();
      setData(res);
      setExpiry(res.limits.otp_expiry_seconds);
      setCooldown(res.limits.otp_resend_cooldown_seconds);
      setMaxAttempts(res.limits.otp_max_attempts);
      setPhoneLimit(res.limits.otp_phone_hourly_limit);
      setIpLimit(res.limits.otp_ip_hourly_limit);
      setRequireMfa(Boolean(res.security.require_admin_mfa));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    await api.adminUpdateOtpSecurityConfig({
      otp_expiry_seconds: Number(expiry),
      otp_resend_cooldown_seconds: Number(cooldown),
      otp_max_attempts: Number(maxAttempts),
      otp_phone_hourly_limit: Number(phoneLimit),
      otp_ip_hourly_limit: Number(ipLimit),
      require_admin_mfa: requireMfa,
    });
    setMsg('OTP rate limits and security enforcement settings saved.');
    await load();
  };

  const handleRevokeSession = async (sessionId: number) => {
    await api.adminRevokeSession(sessionId);
    setMsg(`Session #${sessionId} revoked immediately.`);
    await load();
  };

  if (loading) return <div className="p-8 bg-white rounded-2xl border border-[#C0C9BF] text-sm">Loading OTP &amp; Security telemetry...</div>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B] flex items-center gap-1.5"><Smartphone className="w-4 h-4 text-[#004526]" /> SMS Gateway</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1 uppercase">{data?.sms_provider}</div>
          <div className="text-xs text-[#47524B]">Delivery Success: {data?.otp?.delivery_success_rate_pct}% ({data?.otp?.sms_delivered_or_mock} sent)</div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B]">OTP Challenges &amp; Rate Abuse</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">{data?.otp?.total_challenges} total</div>
          <div className="text-xs text-[#47524B]">{data?.otp?.verified_challenges} verified • {data?.otp?.rate_limit_events} abuse blocks</div>
        </div>
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-[#47524B] flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#004526]" /> MFA &amp; Active Sessions</div>
          <div className="text-xl font-heading font-bold text-[#18201B] mt-1">
            {data?.security?.mfa_enrolled_admins}/{data?.security?.total_privileged_admins} MFA
          </div>
          <div className="text-xs text-[#47524B]">{data?.security?.active_sessions_count} active sessions • {data?.security?.auth_failures_24h} failures (24h)</div>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F]">{msg}</div>}

      <form onSubmit={handleSave} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <h3 className="text-lg font-heading font-bold text-[#18201B]">OTP Rate Limits &amp; Admin MFA Enforcement</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-sm">
          <div>
            <label className="block font-semibold mb-1">OTP Expiry (sec)</label>
            <input type="number" min={60} max={1800} value={expiry} onChange={(e) => setExpiry(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Cooldown (sec)</label>
            <input type="number" min={0} max={600} value={cooldown} onChange={(e) => setCooldown(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Max Attempts</label>
            <input type="number" min={3} max={10} value={maxAttempts} onChange={(e) => setMaxAttempts(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Phone / hr</label>
            <input type="number" min={1} max={100} value={phoneLimit} onChange={(e) => setPhoneLimit(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <div>
            <label className="block font-semibold mb-1">IP / hr</label>
            <input type="number" min={1} max={500} value={ipLimit} onChange={(e) => setIpLimit(Number(e.target.value))} className="w-full min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
            <input type="checkbox" checked={requireMfa} onChange={(e) => setRequireMfa(e.target.checked)} className="w-4 h-4 accent-[#004526]" />
            <span>Require TOTP MFA Enforcement for Privileged Admins (`security.require_admin_mfa`)</span>
          </label>
          <button type="submit" className="min-h-11 px-5 py-2 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">Save Security Policy</button>
        </div>
      </form>

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-heading font-bold text-[#18201B]">Recent Active Sessions (Zero Secrets Exposed)</h3>
        <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
          {(data?.active_sessions || []).map((s: any) => (
            <div key={s.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>Session #{s.id}</strong> • User #{s.user_id} • Method: <span className="uppercase">{s.auth_method}</span> • IP: {s.ip_address || '—'}
              </div>
              <button
                type="button"
                onClick={() => handleRevokeSession(s.id)}
                className="min-h-9 px-3 py-1 rounded-lg bg-[#FFDAD6] text-[#BA1A1A] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Revoke
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
