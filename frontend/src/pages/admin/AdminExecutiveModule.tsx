import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
  Activity,
  Bot,
  CheckCircle2,
  Database,
  FileText,
  HardDrive,
  Loader2,
  ShieldAlert,
  Smartphone,
  Users,
} from 'lucide-react';

export const AdminExecutiveModule: React.FC = () => {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<any | null>(null);
  const [piStats, setPiStats] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (targetDays: number) => {
    setLoading(true);
    setError('');
    try {
      const [res, pi] = await Promise.all([
        api.getAdminExecutiveOverview(targetDays),
        api.adminPatientIntelligenceOverview().catch(() => null),
      ]);
      setData(res);
      setPiStats(pi);
    } catch (err: any) {
      setError(err?.message || 'Unable to load executive telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(days);
  }, [days]);

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-12 flex items-center justify-center gap-3 text-[#47524B]">
        <Loader2 className="w-6 h-6 animate-spin text-[#004526]" />
        <span>Calculating live platform metrics...</span>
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

  const trend = (data.trend || []) as Array<{ date: string; api_requests: number; api_errors: number; registrations: number }>;
  const maxReqs = Math.max(1, ...trend.map((t) => t.api_requests));

  return (
    <div className="space-y-6">
      {/* Header + Date Range Filter */}
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-heading font-bold text-[#18201B]">Executive Platform Telemetry</h2>
          <p className="text-sm text-[#47524B]">
            Real-time database-backed usage, expenditure, authentication, and service health metrics.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] p-1 gap-1">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`min-h-10 px-3.5 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                days === d ? 'bg-[#004526] text-white' : 'text-[#18201B] hover:bg-[#EAF3E9]'
              }`}
            >
              Last {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#47524B]">
            <span>Registered Accounts</span>
            <Users className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-3xl font-heading font-bold text-[#18201B]">{data.users.total}</div>
          <p className="text-xs text-[#47524B]">
            {data.users.active} active • {data.users.suspended_or_inactive} inactive • {data.users.new_registrations} new ({days}d)
          </p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#47524B]">
            <span>Active Engagement</span>
            <Activity className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-3xl font-heading font-bold text-[#18201B]">
            {data.users.dau} <span className="text-sm font-normal text-[#47524B]">DAU</span>
          </div>
          <p className="text-xs text-[#47524B]">
            WAU: {data.users.wau} • MAU: {data.users.mau} • Patients: {data.users.patients}
          </p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#47524B]">
            <span>AI Usage &amp; Spend</span>
            <Bot className="w-4 h-4 text-[#004526]" />
          </div>
          <div className="text-3xl font-heading font-bold text-[#18201B]">{data.ai.total_requests}</div>
          <p className="text-xs text-[#47524B]">
            {data.ai.total_tokens} tokens • Est. ${data.ai.estimated_cost_usd.toFixed(4)} • {data.ai.failed_requests} fails
          </p>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#47524B]">
            <span>API Performance</span>
            <CheckCircle2 className="w-4 h-4 text-[#09522F]" />
          </div>
          <div className="text-3xl font-heading font-bold text-[#18201B]">{data.api.total_requests}</div>
          <p className="text-xs text-[#47524B]">
            Avg {data.api.avg_latency_ms} ms • {data.api.failed_requests} errors
          </p>
        </div>
      </div>

      {/* Interactive Trend Chart + Secondary Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-heading font-bold text-[#18201B]">API Traffic &amp; Error Trend (Recent Days)</h3>
              <p className="text-xs text-[#47524B]">Recorded by observability middleware on every `/api` request.</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#004526]">
                <span className="w-3 h-3 rounded bg-[#004526]" /> Requests
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#BA1A1A]">
                <span className="w-3 h-3 rounded bg-[#BA1A1A]" /> 4xx/5xx Errors
              </span>
            </div>
          </div>

          <div className="h-44 flex items-end gap-2 pt-4 border-b border-[#E6ECE5]">
            {trend.map((pt) => {
              const reqPct = Math.round((pt.api_requests / maxReqs) * 100);
              const errPct = Math.round((pt.api_errors / maxReqs) * 100);
              return (
                <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 group" title={`${pt.date}: ${pt.api_requests} reqs, ${pt.api_errors} errors, ${pt.registrations} new users`}>
                  <div className="w-full h-32 flex items-end justify-center gap-0.5">
                    <div
                      style={{ height: `${Math.max(pt.api_requests > 0 ? 6 : 2, reqPct)}%` }}
                      className="w-3 sm:w-4 rounded-t bg-[#004526]"
                    />
                    {pt.api_errors > 0 && (
                      <div
                        style={{ height: `${Math.max(6, errPct)}%` }}
                        className="w-2 rounded-t bg-[#BA1A1A]"
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-[#47524B] rotate-0 truncate">{pt.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Service & Storage Summary */}
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Infrastructure &amp; Roles</h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between py-1.5 border-b border-[#E6ECE5]">
              <span className="text-[#47524B] inline-flex items-center gap-2"><Database className="w-4 h-4 text-[#004526]" /> Database</span>
              <span className="font-semibold text-[#09522F] uppercase text-xs">{data.health.database}</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#E6ECE5]">
              <span className="text-[#47524B] inline-flex items-center gap-2"><HardDrive className="w-4 h-4 text-[#004526]" /> Storage</span>
              <span className="font-mono text-xs font-semibold text-[#18201B]">
                {(data.documents.storage_bytes / 1024).toFixed(1)} KB ({data.documents.storage_backend})
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#E6ECE5]">
              <span className="text-[#47524B] inline-flex items-center gap-2"><FileText className="w-4 h-4 text-[#004526]" /> Documents</span>
              <span className="font-semibold">{data.documents.total_active} ({data.documents.uploaded_in_range} new)</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#E6ECE5]">
              <span className="text-[#47524B] inline-flex items-center gap-2"><Smartphone className="w-4 h-4 text-[#004526]" /> OTP Challenges</span>
              <span className="font-semibold">{data.otp.challenges_issued} ({data.otp.sms_failed} failed)</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[#47524B]">Patients / Doctors / ASHA / Admins</span>
              <span className="font-semibold">
                {data.users.patients} / {data.users.professionals} / {data.users.healthcare_workers} / {data.users.administrators ?? 0}
              </span>
            </div>
            {piStats && (
              <div className="pt-2 mt-1 border-t border-[#E6ECE5] text-xs text-[#47524B] space-y-1">
                <div className="font-bold text-[#18201B]">Health Vault &amp; Engagement (Aggregate Only)</div>
                <div>Vault: {piStats.health_vault.allergies_recorded} allergies • {piStats.health_vault.vaccinations_recorded} vaccines • {piStats.health_vault.structured_lab_reports} structured labs</div>
                <div>Sharing: {piStats.sharing.active_grants} active grants • Journal: {piStats.engagement.journal_entries} • Med logs: {piStats.engagement.medication_dose_logs}</div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Registrations */}
      {Array.isArray(data.recent_registrations) && (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Recent Registrations</h3>
          {data.recent_registrations.length === 0 ? (
            <p className="text-sm text-[#47524B]">No recent registrations recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] text-xs uppercase text-[#47524B]">
                  <tr>
                    <th className="px-3 py-2">User ID</th>
                    <th className="px-3 py-2">Account</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECE5]">
                  {data.recent_registrations.map((r: any) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono text-xs">#{r.id}</td>
                      <td className="px-3 py-2 font-mono text-xs text-[#18201B]">{r.email_masked}</td>
                      <td className="px-3 py-2 text-xs font-semibold">{r.role}</td>
                      <td className="px-3 py-2 text-xs">{r.account_status}</td>
                      <td className="px-3 py-2 text-xs text-[#47524B]">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
