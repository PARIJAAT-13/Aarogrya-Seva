import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export const AdminUserActivityModule: React.FC<{ initialTab?: 'users' | 'auth' }> = ({ initialTab = 'users' }) => {
  const [tab, setTab] = useState<'users' | 'auth'>(initialTab);
  const [roleGroup, setRoleGroup] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('recent_login');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = async (targetPage = page) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminUserActivity({
        role_group: roleGroup,
        status_filter: statusFilter || undefined,
        sort,
        search: search || undefined,
        page: targetPage,
        page_size: 15,
      });
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load user activity telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(page);
  }, [roleGroup, statusFilter, sort, page]);

  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / 15));

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[#18201B]">
            {tab === 'auth' ? 'Authentication & Login Monitoring' : 'User Activity Monitoring'}
          </h2>
          <p className="text-xs text-[#47524B]">
            Privacy-conscious activity, session, MFA, and login telemetry across all platform roles (zero secrets or clinical PHI exposed).
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`min-h-9 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'users' ? 'bg-[#004526] text-white' : 'text-[#18201B]'
            }`}
          >
            User Activity
          </button>
          <button
            type="button"
            onClick={() => setTab('auth')}
            className={`min-h-9 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'auth' ? 'bg-[#004526] text-white' : 'text-[#18201B]'
            }`}
          >
            Auth Events
          </button>
        </div>
      </div>

      {data?.summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
            <span className="text-xs font-bold uppercase text-[#47524B]">Active Sessions</span>
            <div className="text-2xl font-heading font-bold text-[#09522F] mt-1">{data.summary.active_sessions_total}</div>
          </div>
          <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
            <span className="text-xs font-bold uppercase text-[#47524B]">Failed Logins (24h)</span>
            <div className="text-2xl font-heading font-bold text-[#703719] mt-1">{data.summary.failed_logins_24h}</div>
          </div>
          <div className="bg-white border border-[#C0C9BF] rounded-2xl p-4">
            <span className="text-xs font-bold uppercase text-[#47524B]">Account Lockouts (24h)</span>
            <div className="text-2xl font-heading font-bold text-[#BA1A1A] mt-1">{data.summary.lockouts_24h}</div>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B]">
          {error}
        </div>
      )}

      {tab === 'users' ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl overflow-hidden">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              load(1);
            }}
            className="p-4 border-b border-[#E6ECE5] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
          >
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-[#47524B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search email or role..."
                className="w-full min-h-10 pl-9 pr-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs"
              />
            </div>
            <select value={roleGroup} onChange={(e) => { setRoleGroup(e.target.value); setPage(1); }} className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs">
              <option value="all">All Roles</option>
              <option value="patients">Patients</option>
              <option value="doctors">Doctors</option>
              <option value="asha_workers">ASHA Workers</option>
              <option value="admins">Administrators</option>
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs">
              <option value="">All Statuses</option>
              <option value="active">Active Accounts</option>
              <option value="inactive">Inactive / Suspended</option>
            </select>
            <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs">
              <option value="recent_login">Recently Logged In</option>
              <option value="recent_registered">Recently Registered</option>
            </select>
          </form>

          {loading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-[#47524B]">
              <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
              <span>Loading activity...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] uppercase text-[#47524B]">
                  <tr>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Role / Status</th>
                    <th className="px-4 py-3">MFA / Sessions</th>
                    <th className="px-4 py-3">Last Login / Activity</th>
                    <th className="px-4 py-3">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECE5]">
                  {(data?.items || []).map((u: any) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#18201B]">#{u.id} • {u.full_name}</div>
                        <div className="text-[#47524B]">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-[#004526]">{u.role}</div>
                        <span className="text-[11px] text-[#47524B]">{u.account_status}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div>MFA: <strong>{u.mfa_enabled ? 'ON' : 'OFF'}</strong></div>
                        <div className="text-[#47524B]">{u.active_sessions_count} active session(s)</div>
                      </td>
                      <td className="px-4 py-3 text-[#47524B]">
                        <div>Login: {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}</div>
                        <div>Seen: {u.last_activity_at ? new Date(u.last_activity_at).toLocaleString() : '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-[#47524B]">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="p-3.5 border-t border-[#E6ECE5] bg-[#F8FAF4] flex items-center justify-between text-xs text-[#47524B]">
            <span>Page {page} of {totalPages} ({data?.total || 0} accounts)</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="min-h-9 px-3 py-1 rounded-lg bg-white border border-[#C0C9BF] disabled:opacity-40">Previous</button>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="min-h-9 px-3 py-1 rounded-lg bg-white border border-[#C0C9BF] disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] uppercase text-[#47524B]">
                <tr>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">IP / Details</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE5]">
                {(data?.recent_auth_events || []).map((ev: any) => (
                  <tr key={ev.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{ev.action}</td>
                    <td className="px-4 py-3">#{ev.actor_user_id || 'anon'} ({ev.actor_role || 'unknown'})</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full font-bold ${ev.outcome === 'denied' ? 'bg-[#FFDAD6] text-[#BA1A1A]' : 'bg-[#EAF3E9] text-[#09522F]'}`}>
                        {ev.outcome}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#47524B]">{ev.ip_address || '—'} • {ev.details || '—'}</td>
                    <td className="px-4 py-3 text-[#47524B]">{ev.created_at ? new Date(ev.created_at).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminStaffModule: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin' || user?.role === 'admin';
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('operations_admin');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [reason, setReason] = useState('');
  const [createdResult, setCreatedResult] = useState<any | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.adminListStaff();
      setStaff(res || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load administrative staff.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreatedResult(null);
    try {
      const res = await api.adminProvisionStaff({
        email: email.trim(),
        role,
        confirm_password: confirmPassword,
        reason: reason.trim(),
      });
      setCreatedResult(res);
      setEmail('');
      setConfirmPassword('');
      setReason('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Unable to provision administrative staff.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex items-center gap-3">
        <ShieldCheck className="w-6 h-6 text-[#004526]" />
        <div>
          <h2 className="text-xl font-heading font-bold text-[#18201B]">Administrative Staff &amp; Hierarchy</h2>
          <p className="text-xs text-[#47524B]">
            View privileged staff accounts, MFA enrollment, and session counts. Only Super Admin may provision new administrative staff (reauthentication required).
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#BA1A1A]" />
          <span>{error}</span>
        </div>
      )}

      {createdResult && (
        <div role="status" className="p-4 rounded-xl bg-[#EAF3E9] border border-[#09522F] text-sm text-[#09522F] space-y-1">
          <div className="font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Staff Account Provisioned: {createdResult.email} ({createdResult.role})
          </div>
          <div>
            One-time temporary password (shown once):{' '}
            <code className="px-2 py-0.5 rounded bg-white border border-[#C0C9BF] font-mono text-[#18201B]">
              {createdResult.temporary_password}
            </code>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <form onSubmit={handleProvision} className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <div className="font-heading font-bold text-base text-[#18201B] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#004526]" />
            Provision Administrative Staff (Super Admin Only)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@aarogyaseva.org" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <select value={role} onChange={(e) => setRole(e.target.value)} className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
              <option value="platform_admin">Platform Admin</option>
              <option value="operations_admin">Operations Admin</option>
              <option value="clinical_reviewer">Clinical Reviewer</option>
              <option value="user_support_admin">User Support Admin</option>
              <option value="content_manager">Content Manager</option>
              <option value="security_auditor">Security Auditor</option>
            </select>
            <input type="text" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Audit reason (min 5 chars)" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
            <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm your password" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          </div>
          <button type="submit" className="min-h-11 px-4 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold cursor-pointer">
            Provision Staff Account
          </button>
        </form>
      )}

      <div className="bg-white border border-[#C0C9BF] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-[#47524B]">
            <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
            <span>Loading staff...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] text-xs uppercase text-[#47524B]">
                <tr>
                  <th className="px-4 py-3">Administrator</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">MFA</th>
                  <th className="px-4 py-3">Sessions / Actions</th>
                  <th className="px-4 py-3">Last Login</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE5]">
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold text-[#18201B]">#{s.id} • {s.email}</td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#004526]">{s.role}</td>
                    <td className="px-4 py-3 text-xs">{s.account_status}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`px-2 py-0.5 rounded-full font-bold ${s.mfa_enabled ? 'bg-[#EAF3E9] text-[#09522F]' : 'bg-[#FFEDE6] text-[#703719]'}`}>
                        {s.mfa_enabled ? 'Enrolled' : 'Not Set'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#47524B]">
                      {s.active_sessions_count} active • {s.audit_actions_count} audit events
                    </td>
                    <td className="px-4 py-3 text-xs text-[#47524B]">
                      {s.last_login_at ? new Date(s.last_login_at).toLocaleString() : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
