import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Database,
  HardDrive,
  Loader2,
  Mic,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { api } from '../../services/api';

export const AdminSystemHealthModule: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminSystemHealth();
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load system health telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-12 flex items-center justify-center gap-3 text-[#47524B]">
        <Loader2 className="w-6 h-6 animate-spin text-[#004526]" />
        <span>Checking backend, database, Gemini AI, and storage health...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="p-4 rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] text-[#18201B] flex items-center gap-2">
        <ShieldAlert className="w-5 h-5 text-[#BA1A1A]" />
        <span>{error}</span>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[#18201B]">System &amp; Infrastructure Monitoring</h2>
          <p className="text-xs text-[#47524B]">
            Live service health across API, database, authentication, Gemini AI, voice, storage, and OTP/email (zero secrets exposed).
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="min-h-10 px-3.5 py-2 rounded-xl border border-[#C0C9BF] text-sm font-semibold text-[#18201B] hover:bg-[#EAF3E9] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#47524B]">Backend API</span>
            <Activity className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-lg font-heading font-bold text-[#09522F] uppercase">{data.backend_api.status}</div>
          <p className="text-xs text-[#47524B]">
            24h Requests: {data.backend_api.requests_24h} • Errors: {data.backend_api.errors_24h} • Avg {data.backend_api.avg_latency_ms} ms
          </p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#47524B]">Database Connectivity</span>
            <Database className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-lg font-heading font-bold text-[#09522F] uppercase">{data.database.status}</div>
          <p className="text-xs text-[#47524B]">Dialect: {data.database.dialect}</p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#47524B]">Authentication Service</span>
            <ShieldCheck className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-lg font-heading font-bold text-[#09522F] uppercase">{data.authentication.status}</div>
          <p className="text-xs text-[#47524B]">
            Active sessions: {data.authentication.active_sessions} • MFA accounts: {data.authentication.mfa_enabled_accounts} • 24h denied: {data.authentication.failed_logins_24h}
          </p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#47524B]">Gemini AI Integration</span>
            <Bot className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-lg font-heading font-bold text-[#18201B]">
            {data.gemini_ai.configured ? 'CONFIGURED (FREE TIER)' : 'AWAITING GEMINI_API_KEY'}
          </div>
          <p className="text-xs text-[#47524B]">Model: {data.gemini_ai.model}</p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#47524B]">Voice Assistant</span>
            <Mic className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-lg font-heading font-bold text-[#18201B]">
            {data.voice_assistant.enabled ? 'ENABLED' : 'DISABLED'} ({data.voice_assistant.provider})
          </div>
          <p className="text-xs text-[#47524B]">
            Active sessions: {data.voice_assistant.active_sessions} • Failed: {data.voice_assistant.failed_sessions}
          </p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#47524B]">Storage &amp; OTP / Email</span>
            <HardDrive className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-sm font-bold text-[#18201B]">
            Storage: {data.storage.backend} ({data.storage.configured ? 'Ready' : 'Guarded'})
          </div>
          <p className="text-xs text-[#47524B]">
            <Smartphone className="w-3.5 h-3.5 inline mr-1" />
            SMS: {data.otp_email.sms_provider} • Email: {data.otp_email.email_configured ? 'Configured' : 'Fallback'} • 24h SMS fails: {data.otp_email.sms_failures_24h}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-heading font-bold text-[#18201B]">Recent AI / Service Error Summaries</h3>
        {(!data.error_summaries || data.error_summaries.length === 0) ? (
          <div className="text-sm text-[#09522F] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>No recent service failures recorded.</span>
          </div>
        ) : (
          <ul className="divide-y divide-[#E6ECE5] text-xs">
            {data.error_summaries.map((e: any) => (
              <li key={e.id} className="py-2 flex items-center justify-between">
                <span className="font-semibold text-[#18201B]">{e.feature} • {e.model}</span>
                <span className="font-mono text-[#BA1A1A]">{e.error_code || 'error'}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
