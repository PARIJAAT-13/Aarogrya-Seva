import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { AdminUser } from '../types';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react';

export const UsersManagementPage: React.FC = () => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toggleLoading, setToggleLoading] = useState<number | null>(null);
  const [mfaResetLoading, setMfaResetLoading] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [usersData, logsData] = await Promise.all([
        api.listUsers(),
        api.getActivityLogs(30),
      ]);
      setUsers(usersData || []);
      setLogs(logsData || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleToggleActive = async (userId: number) => {
    setToggleLoading(userId);
    setStatusMessage('');
    try {
      await api.toggleUserActive(userId);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to toggle user status.');
    } finally {
      setToggleLoading(null);
    }
  };

  const handleResetMfa = async (userId: number, email: string) => {
    const reason = window.prompt(`Enter mandatory audit reason to reset TOTP MFA for ${email}:`);
    if (!reason || reason.trim().length < 5) {
      return;
    }
    setMfaResetLoading(userId);
    setStatusMessage('');
    try {
      const res = await api.resetAdminMfa({ user_id: userId, reason: reason.trim() });
      setStatusMessage(res.message || `MFA reset for ${email}.`);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to reset user MFA.');
    } finally {
      setMfaResetLoading(null);
    }
  };

  const getRoleBadge = (role: string) => {
    if (role === 'admin' || role.includes('admin') || role === 'security_auditor') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#004526] text-white">
          {role}
        </span>
      );
    }
    if (role === 'healthcare_worker' || role === 'healthcare_professional' || role === 'clinical_reviewer') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
          {role}
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#FFEDE6] text-[#542105] border border-[#FDAB84]">
        {role}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-[#C0C9BF]">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="p-2 rounded-xl bg-[#EAF3E9] text-[#004526]">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <h2 className="text-xl font-heading font-bold text-[#18201B]">
            User Account Directory & Recent Activity
          </h2>
          <span className="text-xs font-bold text-[#09522F] bg-[#EAF3E9] px-2.5 py-0.5 rounded-full border border-[#C0C9BF]">
            {users.length} Enrolled Users
          </span>
        </div>
        <p className="text-sm text-[#47524B] mt-1.5">
          Administrative control over system accounts, active status, MFA reset, and recorded activity.
        </p>
        {statusMessage && (
          <div className="mt-3 p-3 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F]">
            {statusMessage}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-14 bg-white rounded-2xl border border-[#C0C9BF]">
          <Loader2 className="w-8 h-8 animate-spin text-[#004526] mb-2" />
          <span className="text-sm font-medium text-[#47524B]">Loading user accounts...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-[#C0C9BF] overflow-hidden">
            <div className="p-4 border-b border-[#E6ECE5] bg-[#F8FAF4]">
              <span className="text-xs font-bold text-[#47524B] uppercase tracking-wider">
                System Accounts ({users.length})
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-[#18201B]">
                <thead className="bg-[#F8FAF4] border-b border-[#E6ECE5] text-xs font-bold text-[#47524B] uppercase">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Location / Facility</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECE5]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F8FAF4]">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{u.full_name || '—'}</div>
                        <div className="text-xs text-[#47524B]">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">{getRoleBadge(u.role)}</td>
                      <td className="px-4 py-3 text-xs text-[#47524B]">{u.facility_or_village || '—'}</td>
                      <td className="px-4 py-3">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#09522F]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#BA1A1A]">
                            <XCircle className="w-3.5 h-3.5" /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          disabled={toggleLoading === u.id}
                          onClick={() => handleToggleActive(u.id)}
                          className="min-h-9 px-3 py-1 rounded-lg border border-[#C0C9BF] bg-white hover:bg-[#EAF3E9] text-xs font-semibold text-[#004526] cursor-pointer disabled:opacity-50"
                        >
                          {toggleLoading === u.id ? '...' : u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        {(u.role === 'admin' || u.role.includes('admin') || u.role === 'security_auditor') && (
                          <button
                            type="button"
                            disabled={mfaResetLoading === u.id}
                            onClick={() => handleResetMfa(u.id, u.email)}
                            className="min-h-9 px-3 py-1 rounded-lg border border-[#FDAB84] bg-[#FFEDE6] hover:bg-[#FFE0D4] text-xs font-semibold text-[#703719] cursor-pointer disabled:opacity-50"
                          >
                            {mfaResetLoading === u.id ? '...' : 'Reset MFA'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#C0C9BF] overflow-hidden">
            <div className="p-4 border-b border-[#E6ECE5] bg-[#F8FAF4]">
              <span className="text-xs font-bold text-[#47524B] uppercase tracking-wider">
                Recent Activity ({logs.length})
              </span>
            </div>
            <div className="divide-y divide-[#E6ECE5] max-h-[480px] overflow-y-auto p-3 space-y-2">
              {logs.map((l, idx) => (
                <div key={l.id || idx} className="pt-2 first:pt-0 text-xs">
                  <div className="font-semibold text-[#18201B]">{l.action}</div>
                  <div className="text-[#47524B]">{l.details}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
