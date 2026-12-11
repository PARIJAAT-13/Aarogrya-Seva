import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { AlertCircle, CheckCircle2, Loader2, Search, ShieldOff, UserCheck, UserPlus, Users, X } from 'lucide-react';

const ALL_ROLES = [
  'patient',
  'healthcare_worker',
  'clinic_staff',
  'healthcare_professional',
  'clinical_reviewer',
  'content_manager',
  'user_support_admin',
  'security_auditor',
  'operations_admin',
  'platform_admin',
  'super_admin',
];

export const AdminUsersModule: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create user & invite state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState('patient');
  const [newOrg, setNewOrg] = useState('');
  const [newDept, setNewDept] = useState('');
  const [newQual, setNewQual] = useState('');
  const [newReason, setNewReason] = useState('');
  const [creating, setCreating] = useState(false);
  const [inviteUrlFallback, setInviteUrlFallback] = useState<string | null>(null);

  const loadUsers = async (p = page) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminListUsers({
        search: search || undefined,
        role: roleFilter || undefined,
        account_status: statusFilter || undefined,
        page: p,
        page_size: 15,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers(page);
  }, [page, roleFilter, statusFilter]);

  const handleOpenDetail = async (userId: number) => {
    setDetailLoading(true);
    try {
      const d = await api.adminGetUserDetail(userId);
      setSelectedUser(d);
    } catch (err: any) {
      setError(err?.message || 'Could not load user detail.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStatusChange = async (userId: number, accountStatus: 'active' | 'suspended' | 'deactivated') => {
    const reason = window.prompt(`Enter mandatory audit reason to set account status to '${accountStatus}':`);
    if (!reason || reason.trim().length < 5) return;
    setError('');
    setFeedback('');
    try {
      await api.adminUpdateUserStatus(userId, { account_status: accountStatus, reason: reason.trim() });
      setFeedback(`Updated user #${userId} status to ${accountStatus}.`);
      await loadUsers(page);
      if (selectedUser?.id === userId) await handleOpenDetail(userId);
    } catch (err: any) {
      setError(err?.message || 'Status update failed.');
    }
  };

  const handleRoleChange = async (userId: number, nextRole: string) => {
    const reason = window.prompt(`Enter mandatory audit reason to change user #${userId} role to '${nextRole}':`);
    if (!reason || reason.trim().length < 5) return;
    setError('');
    setFeedback('');
    try {
      await api.adminUpdateUserRole(userId, { role: nextRole, reason: reason.trim() });
      setFeedback(`Updated user #${userId} role to ${nextRole}.`);
      await loadUsers(page);
      if (selectedUser?.id === userId) await handleOpenDetail(userId);
    } catch (err: any) {
      setError(err?.message || 'Role update blocked or failed.');
    }
  };

  const handleRevokeSessions = async (userId: number) => {
    setError('');
    setFeedback('');
    try {
      const res = await api.adminRevokeUserSessions(userId);
      setFeedback(`Revoked ${res.revoked_count} active session(s) for user #${userId}.`);
      await loadUsers(page);
      if (selectedUser?.id === userId) await handleOpenDetail(userId);
    } catch (err: any) {
      setError(err?.message || 'Failed to revoke sessions.');
    }
  };

  const handleResetMfa = async (userId: number) => {
    const reason = window.prompt(`Enter mandatory audit reason to reset TOTP MFA for user #${userId}:`);
    if (!reason || reason.trim().length < 5) return;
    setError('');
    setFeedback('');
    try {
      await api.resetAdminMfa({ user_id: userId, reason: reason.trim() });
      setFeedback(`MFA reset and active sessions revoked for user #${userId}.`);
      await loadUsers(page);
      if (selectedUser?.id === userId) await handleOpenDetail(userId);
    } catch (err: any) {
      setError(err?.message || 'MFA reset failed.');
    }
  };

  const handleDeleteUser = async (userId: number, email: string) => {
    const reason = window.prompt(`Enter reason to permanently delete user ${email} (min 5 chars):`);
    if (!reason || reason.trim().length < 5) return;
    if (!window.confirm(`Permanently delete ${email}? This cannot be undone.`)) return;
    setError('');
    setFeedback('');
    try {
      await api.adminDeleteUser(userId, reason.trim());
      setFeedback(`Deleted user #${userId}.`);
      if (selectedUser?.id === userId) setSelectedUser(null);
      await loadUsers(page);
    } catch (err: any) {
      setError(err?.message || 'Unable to delete user.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setInviteUrlFallback(null);
    setCreating(true);
    try {
      const res = await api.adminCreateUser({
        full_name: newFullName.trim(),
        email: newEmail.trim(),
        phone_number: newPhone.trim() || undefined,
        role: newRole,
        clinic_or_organization: newOrg.trim() || undefined,
        department_or_designation: newDept.trim() || undefined,
        qualification: newQual.trim() || undefined,
        send_invitation: true,
        reason: newReason.trim(),
      });
      setFeedback(`Created ${res.email} (${res.role}). Email status: ${res.email_status}.`);
      if (res.setup_url) setInviteUrlFallback(res.setup_url);
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewOrg('');
      setNewDept('');
      setNewQual('');
      setNewReason('');
      setShowCreateForm(false);
      await loadUsers(1);
    } catch (err: any) {
      setError(err?.message || 'Unable to create user.');
    } finally {
      setCreating(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#004526]" />
            <div>
              <h2 className="text-xl font-heading font-bold text-[#18201B]">Enterprise User Directory ({total})</h2>
              <p className="text-xs text-[#47524B]">Search, inspect profiles, assign roles with escalation protection, suspend accounts, or revoke sessions.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-10 px-3.5 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {showCreateForm ? 'Close Form' : 'Create User & Invite'}
          </button>
        </div>

        {showCreateForm && (
          <form onSubmit={handleCreateUser} className="p-4 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] space-y-3">
            <div className="font-semibold text-sm text-[#18201B]">Create Account &amp; Send Secure Setup Invitation (No Plaintext Passwords)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <input type="text" required value={newFullName} onChange={(e) => setNewFullName(e.target.value)} placeholder="Full Name" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
              <input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email Address" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
              <input type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="Mobile (optional)" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
              <select value={newRole} onChange={(e) => setNewRole(e.target.value)} className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl">
                <option value="patient">Patient</option>
                <option value="healthcare_professional">Doctor</option>
                <option value="clinic_staff">Clinic Staff</option>
                <option value="healthcare_worker">ASHA Worker</option>
                <option value="platform_admin">Platform Admin</option>
                <option value="operations_admin">Operations Admin</option>
                <option value="clinical_reviewer">Clinical Reviewer</option>
                <option value="user_support_admin">User Support Admin</option>
                <option value="content_manager">Content Manager</option>
                <option value="security_auditor">Security Auditor</option>
              </select>
              <input type="text" value={newOrg} onChange={(e) => setNewOrg(e.target.value)} placeholder="Clinic / Organization (optional)" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
              <input type="text" value={newDept} onChange={(e) => setNewDept(e.target.value)} placeholder="Department / Designation" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
              <input type="text" value={newQual} onChange={(e) => setNewQual(e.target.value)} placeholder="Qualification (if clinical)" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
              <input type="text" required minLength={5} value={newReason} onChange={(e) => setNewReason(e.target.value)} placeholder="Audit reason (min 5 chars)" className="min-h-10 px-3 bg-white border border-[#C0C9BF] rounded-xl" />
            </div>
            <button type="submit" disabled={creating} className="min-h-10 px-4 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Account &amp; Generate Setup Link
            </button>
          </form>
        )}

        {inviteUrlFallback && (
          <div className="p-3 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-xs text-[#542105] space-y-1">
            <div className="font-bold">SMTP is disabled — share this single-use setup link securely with the user:</div>
            <code className="block break-all p-2 rounded bg-white border border-[#C0C9BF] text-[#18201B]">{inviteUrlFallback}</code>
          </div>
        )}

        {/* Filter bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadUsers(1);
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
        >
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by email or role..."
              className="w-full min-h-11 pl-10 pr-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
          >
            <option value="">All Roles</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </form>

        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#BA1A1A] shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div role="status" className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Data Table + Optional User Detail Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className={`${selectedUser ? 'xl:col-span-7' : 'xl:col-span-12'} bg-white border border-[#C0C9BF] rounded-2xl overflow-hidden`}>
          {loading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-[#47524B]">
              <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
              <span>Loading users...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] text-xs uppercase text-[#47524B]">
                  <tr>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Sessions / MFA</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECE5]">
                  {items.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F8FAF4]">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(u.id)}
                          className="font-semibold text-[#004526] hover:underline text-left cursor-pointer"
                        >
                          {u.full_name || u.email}
                        </button>
                        <div className="text-xs text-[#47524B]">{u.email}</div>
                        <div className="text-[11px] text-[#47524B]">
                          Phone: {u.phone_masked || '—'} • Last login: {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : 'Never'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Change role for ${u.email}`}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="min-h-9 px-2 py-1 bg-white border border-[#C0C9BF] rounded-lg text-xs font-semibold"
                        >
                          {[...ALL_ROLES, ...(ALL_ROLES.includes(u.role) ? [] : [u.role])].map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                            u.account_status === 'active' && u.is_active
                              ? 'bg-[#EAF3E9] text-[#09522F]'
                              : 'bg-[#FFDAD6] text-[#BA1A1A]'
                          }`}
                        >
                          {u.account_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#47524B]">
                        {u.active_sessions_count} active • MFA {u.mfa_enabled ? 'ON' : 'OFF'}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {u.account_status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(u.id, 'suspended')}
                            className="min-h-9 px-2.5 py-1 rounded-lg bg-[#FFDAD6] text-[#BA1A1A] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldOff className="w-3.5 h-3.5" /> Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(u.id, 'active')}
                            className="min-h-9 px-2.5 py-1 rounded-lg bg-[#EAF3E9] text-[#09522F] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" /> Activate
                          </button>
                        )}
                        {u.role !== 'super_admin' && u.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id, u.email)}
                            className="min-h-9 px-2.5 py-1 rounded-lg border border-[#BA1A1A]/40 text-[#BA1A1A] hover:bg-[#FFDAD6] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="p-3.5 border-t border-[#E6ECE5] bg-[#F8FAF4] flex items-center justify-between text-xs text-[#47524B]">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="min-h-9 px-3 py-1 rounded-lg bg-white border border-[#C0C9BF] font-semibold disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-9 px-3 py-1 rounded-lg bg-white border border-[#C0C9BF] font-semibold disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* User Detail Drawer */}
        {selectedUser && (
          <div className="xl:col-span-5 bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E6ECE5]">
              <div>
                <h3 className="text-lg font-heading font-bold text-[#18201B]">{selectedUser.full_name || selectedUser.email}</h3>
                <p className="text-xs text-[#47524B]">
                  #{selectedUser.id} • {selectedUser.role} • {selectedUser.facility_or_village || 'Platform'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedUser(null)} className="p-1.5 rounded-lg hover:bg-[#F8FAF4] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs bg-[#F8FAF4] p-3 rounded-xl border border-[#E6ECE5]">
                  <div><span className="text-[#47524B]">Email:</span> <strong className="block">{selectedUser.email}</strong></div>
                  <div><span className="text-[#47524B]">Masked Phone:</span> <strong className="block">{selectedUser.phone_masked || '—'}</strong></div>
                  <div><span className="text-[#47524B]">Registered:</span> <strong className="block">{new Date(selectedUser.created_at).toLocaleDateString()}</strong></div>
                  <div><span className="text-[#47524B]">MFA Status:</span> <strong className="block">{selectedUser.mfa_enabled ? 'Enabled' : 'Not enrolled'}</strong></div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleRevokeSessions(selectedUser.id)}
                    className="min-h-10 px-3 py-1.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-xs font-semibold text-[#703719] cursor-pointer"
                  >
                    Revoke All Sessions
                  </button>
                  {selectedUser.mfa_enabled && (
                    <button
                      type="button"
                      onClick={() => handleResetMfa(selectedUser.id)}
                      className="min-h-10 px-3 py-1.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-xs font-semibold text-[#BA1A1A] cursor-pointer"
                    >
                      Reset TOTP MFA
                    </button>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-[#47524B] mb-2">Recent Sessions ({selectedUser.sessions?.length || 0})</h4>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                    {(selectedUser.sessions || []).map((s: any) => (
                      <div key={s.id} className="p-2 rounded-lg bg-[#F8FAF4] border border-[#E6ECE5] flex justify-between">
                        <span>{s.auth_method} • {s.ip_address || 'local'}</span>
                        <span className={s.is_active ? 'text-[#09522F] font-bold' : 'text-[#47524B]'}>
                          {s.is_active ? 'Active' : 'Revoked'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-[#47524B] mb-2">Account Activity</h4>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                    {(selectedUser.recent_activity || []).map((a: any) => (
                      <div key={a.id} className="p-2 rounded-lg bg-[#F8FAF4] border border-[#E6ECE5]">
                        <span className="font-mono font-bold text-[#004526]">{a.action}</span> — {a.details}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
