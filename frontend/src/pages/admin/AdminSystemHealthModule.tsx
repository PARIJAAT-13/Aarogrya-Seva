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

export const AdminSystemHealthModule: React.FC<{ initialFocus?: 'health' | 'pwa' }> = ({ initialFocus = 'health' }) => {
  const [data, setData] = useState<any | null>(null);
  const [smtpHealth, setSmtpHealth] = useState<any | null>(null);
  const [testRecipient, setTestRecipient] = useState('');
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpResult, setSmtpResult] = useState<any | null>(null);
  const [swActive, setSwActive] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [res, smtp] = await Promise.all([
        api.adminSystemHealth(),
        api.adminSmtpHealth().catch(() => null),
      ]);
      setData(res);
      setSmtpHealth(smtp);
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js').catch(() => undefined);
        setSwActive(Boolean(reg?.active));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load system health telemetry.');
    } finally {
      setLoading(false);
    }
  };

  const handleTestSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmtpTesting(true);
    setSmtpResult(null);
    try {
      const res = await api.adminTestSmtp(testRecipient.trim() || undefined);
      setSmtpResult(res);
    } catch (err: any) {
      setSmtpResult({ error: err?.message || 'SMTP test failed.' });
    } finally {
      setSmtpTesting(false);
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
          <h2 className="text-xl font-heading font-bold text-[#18201B]">
            {initialFocus === 'pwa' ? 'Website & PWA Overview' : 'System & Infrastructure Monitoring'}
          </h2>
          <p className="text-xs text-[#47524B]">
            Live service health across API, database, authentication, SMTP, Gemini AI, voice, storage, and PWA manifest/service worker.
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">SMTP Email Health &amp; Delivery Test</h3>
          <div className="text-xs text-[#47524B] space-y-1">
            <div>Provider: <strong>{smtpHealth?.provider || data.otp_email?.smtp_provider || 'disabled'}</strong> • Configured: <strong>{smtpHealth?.configured ? 'Yes' : 'No'}</strong></div>
            {smtpHealth?.error && <div className="text-[#BA1A1A]">Status: {smtpHealth.error}</div>}
          </div>
          <form onSubmit={handleTestSmtp} className="flex flex-wrap gap-2">
            <input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="Optional test recipient email"
              className="flex-1 min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs"
            />
            <button
              type="submit"
              disabled={smtpTesting}
              className="min-h-10 px-3.5 rounded-xl bg-[#004526] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {smtpTesting ? 'Testing...' : 'Test SMTP Delivery'}
            </button>
          </form>
          {smtpResult && (
            <div className="text-xs p-2.5 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5]">
              Connected: {String(Boolean(smtpResult.smtp_connected))} • Auth: {String(Boolean(smtpResult.authenticated))} • Sent: {String(Boolean(smtpResult.test_email_sent))}
              {smtpResult.error ? ` • Error: ${smtpResult.error}` : ''}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2.5">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Website &amp; PWA Status</h3>
          <div className="text-xs text-[#47524B] space-y-1">
            <div>Frontend Origin: <strong className="font-mono text-[#18201B]">{window.location.origin}</strong></div>
            <div>Service Worker (`/sw.js`): <strong className={swActive ? 'text-[#09522F]' : 'text-[#703719]'}>{swActive ? 'Active' : 'Registering / Inactive'}</strong></div>
            <div>Web Manifest: <strong className="text-[#09522F]">/manifest.webmanifest (Standalone)</strong></div>
            <div>Display Mode: <strong>{window.matchMedia('(display-mode: standalone)').matches ? 'Installed Standalone App' : 'Browser Tab'}</strong></div>
          </div>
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
