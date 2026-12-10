import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Bell, BookOpen, CheckCircle2, Database, LifeBuoy, Loader2, ShieldCheck } from 'lucide-react';

export const AdminDatabaseBackupModule: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.adminDatabaseOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleBackup = async () => {
    setBusy(true);
    setMsg('');
    try {
      const res = await api.adminTriggerBackup({
        backup_type: 'logical_verification',
        retention_days: 30,
        notes: 'Manual admin command-centre checksum snapshot',
      });
      setMsg(`Backup #${res.id} recorded and verified (${res.checksum_sha256.slice(0, 12)}...).`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="p-8 bg-white rounded-2xl border border-[#C0C9BF] text-sm">Loading database operations...</div>;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-[#004526]" />
          <div>
            <h2 className="text-xl font-heading font-bold text-[#18201B]">Database &amp; Backup Operations Centre</h2>
            <p className="text-xs text-[#47524B]">
              Engine: <strong className="uppercase">{data?.dialect}</strong> • Migration: <strong className="font-mono">{data?.alembic_revision}</strong> • Size:{' '}
              <strong>{data?.database_size_bytes ? `${(data.database_size_bytes / 1024).toFixed(1)} KB` : 'Managed'}</strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleBackup}
          className="min-h-11 px-4 py-2 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          <span>Run Snapshot Verification</span>
        </button>
      </div>

      {msg && <div className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F]">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Core Table Row Counts</h3>
          <div className="divide-y divide-[#E6ECE5] text-sm">
            {(data?.table_stats || []).map((t: any) => (
              <div key={t.table_name} className="py-2 flex justify-between">
                <span className="font-mono text-xs text-[#47524B]">{t.table_name}</span>
                <strong className="text-[#18201B]">{t.row_count}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Backup &amp; Verification History</h3>
          {(data?.backups || []).length === 0 ? (
            <p className="text-xs text-[#47524B]">No snapshot verifications recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {(data?.backups || []).map((b: any) => (
                <div key={b.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>#{b.id} • {b.backup_type}</span>
                    <span className="text-[#09522F] uppercase">{b.verification_status}</span>
                  </div>
                  <div className="font-mono text-[#47524B]">SHA-256: {b.checksum_sha256?.slice(0, 20)}... • Retention {b.retention_days}d</div>
                  <div className="text-[#47524B]">{b.notes}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const AdminContentModule: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.adminContentOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleApprove = async (entityType: 'content' | 'knowledge_base' | 'resource', id: number, approved: boolean) => {
    await api.adminApproveContent({ entity_type: entityType, entity_id: id, approved });
    setMsg(`Updated ${entityType} #${id} approval status.`);
    await load();
  };

  if (loading) return <div className="p-8 bg-white rounded-2xl border border-[#C0C9BF] text-sm">Loading content governance...</div>;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex items-center gap-2.5">
        <BookOpen className="w-5 h-5 text-[#004526]" />
        <div>
          <h2 className="text-xl font-heading font-bold text-[#18201B]">Clinical Content &amp; Resource Governance</h2>
          <p className="text-xs text-[#47524B]">Approve/unpublish educational articles, knowledge-base entries, and verified local health clinics.</p>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#EAF3E9] text-sm font-semibold text-[#09522F]">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Health Knowledge Base ({data?.knowledge_base?.length || 0})</h3>
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
            {(data?.knowledge_base || []).map((k: any) => (
              <div key={k.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#18201B]">{k.title_en}</div>
                  <div className="text-[#47524B]">{k.category} • HI:{k.has_hi ? 'Yes' : 'No'} • TE:{k.has_te ? 'Yes' : 'No'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleApprove('knowledge_base', k.id, !k.is_verified)}
                  className={`min-h-9 px-3 py-1 rounded-lg font-semibold cursor-pointer ${k.is_verified ? 'bg-[#EAF3E9] text-[#09522F]' : 'bg-[#FFEDE6] text-[#703719]'}`}
                >
                  {k.is_verified ? 'Verified' : 'Verify'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Verified Health Resources ({data?.resources?.length || 0})</h3>
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
            {(data?.resources || []).map((r: any) => (
              <div key={r.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#18201B]">{r.name}</div>
                  <div className="text-[#47524B]">{r.district}, {r.state} • {r.verification_status}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleApprove('resource', r.id, r.verification_status !== 'verified')}
                  className="min-h-9 px-3 py-1 rounded-lg bg-[#EAF3E9] text-[#09522F] font-semibold cursor-pointer"
                >
                  {r.verification_status === 'verified' ? 'Flag Review' : 'Mark Verified'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AdminNotificationsModule: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'announcement' | 'targeted' | 'template' | 'alert'>('announcement');
  const [targetRole, setTargetRole] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await api.adminListNotifications();
    setItems(res || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    await api.adminCreateNotification({
      title,
      message,
      notification_type: type,
      target_role: targetRole || null,
    });
    setTitle('');
    setMessage('');
    setMsg('Notification logged and dispatched.');
    await load();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSend} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#004526]" />
          <h2 className="text-xl font-heading font-bold text-[#18201B]">Announcements &amp; Notification Broadcasts</h2>
        </div>
        {msg && <div className="p-3 rounded-xl bg-[#EAF3E9] text-sm font-semibold text-[#09522F]">{msg}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notification Title" className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          <select value={type} onChange={(e) => setType(e.target.value as any)} className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
            <option value="announcement">System Announcement</option>
            <option value="targeted">Targeted Role Notice</option>
            <option value="template">Reminder Template</option>
            <option value="alert">Operational Alert</option>
          </select>
          <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="min-h-11 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
            <option value="">All Platform Users</option>
            <option value="patient">Patients</option>
            <option value="healthcare_worker">ASHA Workers</option>
            <option value="healthcare_professional">Doctors / Professionals</option>
          </select>
        </div>
        <textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message content..." className="w-full p-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm" />
        <button type="submit" className="min-h-11 px-5 py-2 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">
          Dispatch Notification
        </button>
      </form>

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2.5">
        <h3 className="text-base font-heading font-bold text-[#18201B]">Notification Delivery History ({items.length})</h3>
        {items.map((n) => (
          <div key={n.id} className="p-3 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] text-xs flex justify-between gap-3">
            <div>
              <strong className="text-[#18201B]">{n.title}</strong> ({n.notification_type} • {n.target_role || 'All'})
              <p className="text-[#47524B] mt-0.5">{n.message}</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full h-fit bg-[#EAF3E9] text-[#09522F] font-bold uppercase">{n.delivery_status}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AdminTicketsModule: React.FC = () => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, aRes] = await Promise.all([
        api.adminListTickets({ status_filter: statusFilter || undefined }),
        api.adminOperationalAlerts(),
      ]);
      setTickets(tRes || []);
      setAlerts(aRes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleResolve = async (id: number, status: 'in_progress' | 'resolved' | 'closed') => {
    const notes = window.prompt('Enter resolution / triage notes:');
    if (notes === null) return;
    await api.adminUpdateTicket(id, { status, resolution_notes: notes || `Updated to ${status}` });
    setMsg(`Ticket #${id} updated to ${status}.`);
    await load();
  };

  return (
    <div className="space-y-5">
      {alerts.length > 0 && (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2.5">
          <h3 className="text-base font-heading font-bold text-[#18201B]">Outstanding Operational Alerts ({alerts.length})</h3>
          {alerts.map((a, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-xl border text-xs font-semibold ${
                a.severity === 'critical'
                  ? 'bg-[#FFDAD6] border-[#BA1A1A] text-[#18201B]'
                  : 'bg-[#FFEDE6] border-[#FDAB84] text-[#542105]'
              }`}
            >
              [{a.severity.toUpperCase()}] {a.message}
            </div>
          ))}
        </div>
      )}

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <LifeBuoy className="w-5 h-5 text-[#004526]" />
          <h2 className="text-xl font-heading font-bold text-[#18201B]">Support Tickets Queue ({tickets.length})</h2>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm">
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#EAF3E9] text-sm font-semibold text-[#09522F] flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{msg}</div>}

      <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-3">
        {loading ? (
          <p className="text-sm text-[#47524B]">Loading tickets...</p>
        ) : tickets.length === 0 ? (
          <p className="text-sm text-[#47524B]">No support tickets match the selected filter.</p>
        ) : (
          tickets.map((t) => (
            <div key={t.id} className="p-4 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-[#18201B]">#{t.id} — {t.subject}</strong>
                <div className="flex gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#C0C9BF] font-bold uppercase">{t.priority}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3E9] text-[#09522F] font-bold uppercase">{t.status}</span>
                </div>
              </div>
              <p className="text-[#47524B]">{t.description}</p>
              {t.resolution_notes && <p className="text-[#09522F] font-semibold">Notes: {t.resolution_notes}</p>}
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => handleResolve(t.id, 'in_progress')} className="min-h-8 px-3 py-1 rounded-lg bg-white border border-[#C0C9BF] font-semibold cursor-pointer">Triage</button>
                <button type="button" onClick={() => handleResolve(t.id, 'resolved')} className="min-h-8 px-3 py-1 rounded-lg bg-[#004526] text-white font-semibold cursor-pointer">Resolve</button>
                <button type="button" onClick={() => handleResolve(t.id, 'closed')} className="min-h-8 px-3 py-1 rounded-lg bg-[#EAF3E9] text-[#09522F] font-semibold cursor-pointer">Close</button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
