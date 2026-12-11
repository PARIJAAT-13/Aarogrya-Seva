import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  Flag,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { FeatureFlagItem, RbacPermissionItem, RbacRoleItem } from '../types';
import { MfaEnrollmentFlow } from '../components/AuthMfaControls';
import { AdminExecutiveModule } from './admin/AdminExecutiveModule';
import { AdminUsersModule } from './admin/AdminUsersModule';
import { AdminPatientsModule, AdminProfessionalsModule } from './admin/AdminDirectoryModules';
import {
  AdminAiControlModule,
  AdminOtpSecurityModule,
  AdminVoiceModule,
} from './admin/AdminAiVoiceSecurityModules';
import {
  AdminContentModule,
  AdminDatabaseBackupModule,
  AdminNotificationsModule,
  AdminTicketsModule,
} from './admin/AdminOpsGovernanceModules';
import { AdminSystemHealthModule } from './admin/AdminSystemHealthModule';
import { AdminStaffModule, AdminUserActivityModule } from './admin/AdminActivityAndStaffModules';

type AdminSection =
  | 'overview'
  | 'users'
  | 'rbac'
  | 'patients'
  | 'doctors'
  | 'clinic_staff'
  | 'asha_workers'
  | 'staff'
  | 'verification'
  | 'activity'
  | 'auth_monitoring'
  | 'ai'
  | 'voice'
  | 'system_health'
  | 'pwa'
  | 'otp_security'
  | 'database'
  | 'audit'
  | 'content'
  | 'notifications'
  | 'flags'
  | 'tickets'
  | 'mfa_self';

const SECTION_TO_PATH: Record<AdminSection, string> = {
  overview: '/admin/dashboard',
  users: '/admin/users',
  rbac: '/admin/roles',
  patients: '/admin/patients',
  doctors: '/admin/doctors',
  clinic_staff: '/admin/clinic-staff',
  asha_workers: '/admin/asha-workers',
  staff: '/admin/staff',
  verification: '/admin/verification',
  activity: '/admin/activity',
  auth_monitoring: '/admin/auth-monitoring',
  ai: '/admin/ai-services',
  voice: '/admin/voice',
  system_health: '/admin/system-health',
  pwa: '/admin/pwa',
  otp_security: '/admin/otp-security',
  database: '/admin/database',
  audit: '/admin/audit-logs',
  content: '/admin/content',
  notifications: '/admin/notifications',
  flags: '/admin/flags',
  tickets: '/admin/tickets',
  mfa_self: '/admin/mfa',
};

const PATH_TO_SECTION: Record<string, AdminSection> = {
  '/admin': 'overview',
  '/admin/': 'overview',
  '/admin/dashboard': 'overview',
  '/admin/users': 'users',
  '/admin/roles': 'rbac',
  '/admin/patients': 'patients',
  '/admin/doctors': 'doctors',
  '/admin/clinic-staff': 'clinic_staff',
  '/admin/asha-workers': 'asha_workers',
  '/admin/staff': 'staff',
  '/admin/verification': 'verification',
  '/admin/activity': 'activity',
  '/admin/auth-monitoring': 'auth_monitoring',
  '/admin/ai-services': 'ai',
  '/admin/voice': 'voice',
  '/admin/system-health': 'system_health',
  '/admin/pwa': 'pwa',
  '/admin/otp-security': 'otp_security',
  '/admin/database': 'database',
  '/admin/audit-logs': 'audit',
  '/admin/content': 'content',
  '/admin/notifications': 'notifications',
  '/admin/flags': 'flags',
  '/admin/tickets': 'tickets',
  '/admin/mfa': 'mfa_self',
};

interface NavGroup {
  group: string;
  items: { id: AdminSection; label: string; icon: any; perm?: string }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Command & Analytics',
    items: [
      { id: 'overview', label: 'Executive Dashboard', icon: LayoutDashboard, perm: 'analytics:read' },
      { id: 'tickets', label: 'Support & Alerts', icon: LifeBuoy, perm: 'tickets:manage' },
      { id: 'notifications', label: 'Notifications', icon: Bell, perm: 'notifications:send' },
    ],
  },
  {
    group: 'Access & Directories',
    items: [
      { id: 'users', label: 'User Management', icon: Users, perm: 'users:read' },
      { id: 'patients', label: 'Patient Directory', icon: UserCheck, perm: 'patients:read_masked' },
      { id: 'doctors', label: 'Doctor Directory', icon: Stethoscope, perm: 'professionals:verify' },
      { id: 'clinic_staff', label: 'Clinic Staff', icon: Users, perm: 'professionals:verify' },
      { id: 'asha_workers', label: 'ASHA Worker Directory', icon: UserCheck, perm: 'professionals:verify' },
      { id: 'staff', label: 'Administrative Staff', icon: ShieldCheck, perm: 'users:read' },
      { id: 'rbac', label: 'Roles & Permissions', icon: KeyRound, perm: 'roles:manage' },
      { id: 'verification', label: 'Account Verification', icon: CheckCircle2, perm: 'professionals:verify' },
      { id: 'activity', label: 'User Activity', icon: Activity, perm: 'users:read' },
      { id: 'auth_monitoring', label: 'Auth Monitoring', icon: Lock, perm: 'security:read' },
    ],
  },
  {
    group: 'AI, Voice & Security',
    items: [
      { id: 'ai', label: 'AI Services', icon: Bot, perm: 'ai:configure' },
      { id: 'voice', label: 'Gemini Live Monitoring', icon: Mic, perm: 'voice:configure' },
      { id: 'system_health', label: 'System Health', icon: Activity, perm: 'analytics:read' },
      { id: 'pwa', label: 'Website & PWA', icon: Smartphone, perm: 'analytics:read' },
      { id: 'otp_security', label: 'Security Center', icon: Smartphone, perm: 'security:read' },
      { id: 'mfa_self', label: 'My Account', icon: Lock },
    ],
  },
  {
    group: 'Data & Governance',
    items: [
      { id: 'database', label: 'Database & Backups', icon: Database, perm: 'database:read' },
      { id: 'audit', label: 'Audit & Compliance', icon: ShieldCheck, perm: 'audit:read' },
      { id: 'content', label: 'Content Approval', icon: BookOpen, perm: 'content:manage' },
      { id: 'flags', label: 'Feature Flags', icon: Flag, perm: 'admin:portal' },
    ],
  },
];

export const AdminPortalPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, capabilities, logout, refreshUser } = useAuth();
  const resolvedSection = PATH_TO_SECTION[location.pathname] || 'overview';
  const [section, setSection] = useState<AdminSection>(resolvedSection);

  useEffect(() => {
    const next = PATH_TO_SECTION[location.pathname];
    if (next && next !== section) {
      setSection(next);
    }
  }, [location.pathname]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Global search & operational alerts
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any | null>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [showAlerts, setShowAlerts] = useState(false);

  // Shared RBAC / Flags / Searchable Audit state
  const [roles, setRoles] = useState<RbacRoleItem[]>([]);
  const [permissions, setPermissions] = useState<RbacPermissionItem[]>([]);
  const [selectedRoleName, setSelectedRoleName] = useState<string>('platform_admin');
  const [flags, setFlags] = useState<FeatureFlagItem[]>([]);
  const [auditData, setAuditData] = useState<any | null>(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCat, setAuditCat] = useState('');
  const [auditOutcome, setAuditOutcome] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const can = (perm?: string) => {
    if (!perm) return true;
    return Boolean(
      capabilities?.permissions?.includes(perm) ||
        user?.role === 'admin' ||
        user?.role === 'super_admin'
    );
  };

  const loadGovernance = async () => {
    setErrorMsg(null);
    try {
      const [rolesRes, permsRes, flagsRes, alertsRes] = await Promise.all([
        api.listRbacRoles().catch(() => []),
        api.listRbacPermissions().catch(() => []),
        api.listFeatureFlags().catch(() => []),
        api.adminOperationalAlerts().catch(() => []),
      ]);
      setRoles(rolesRes || []);
      setPermissions(permsRes || []);
      setFlags(flagsRes || []);
      setAlerts(alertsRes || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not refresh governance controls.');
    }
  };

  const loadAudit = async (p = auditPage) => {
    if (!can('audit:read')) return;
    try {
      const res = await api.adminSearchAuditLogs({
        search: auditSearch || undefined,
        category: auditCat || undefined,
        outcome: auditOutcome || undefined,
        page: p,
        page_size: 25,
      });
      setAuditData(res);
    } catch {
      // Leave null if unauthorized
    }
  };

  useEffect(() => {
    loadGovernance();
  }, []);

  useEffect(() => {
    if (section === 'audit') {
      loadAudit(auditPage);
    }
  }, [section, auditPage, auditCat, auditOutcome]);

  const handleGlobalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (globalQuery.trim().length < 2) return;
    const res = await api.adminGlobalSearch(globalQuery.trim()).catch(() => null);
    setSearchResults(res);
  };

  const handleToggleFlag = async (flag: FeatureFlagItem) => {
    setBusyKey(`flag:${flag.key}`);
    setErrorMsg(null);
    try {
      const updated = await api.updateFeatureFlag(flag.key, !flag.enabled);
      setFlags((prev) => prev.map((f) => (f.key === flag.key ? { ...f, enabled: updated.enabled } : f)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update feature flag.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleRolePermission = async (role: RbacRoleItem, permCode: string) => {
    setBusyKey(`perm:${role.name}:${permCode}`);
    setErrorMsg(null);
    const has = role.permissions.includes(permCode);
    const next = has ? role.permissions.filter((p) => p !== permCode) : [...role.permissions, permCode];
    try {
      const res = await api.updateRolePermissions(role.name, next);
      setRoles((prev) => prev.map((r) => (r.name === role.name ? { ...r, permissions: res.permissions } : r)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Permission update failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportAuditCsv = async () => {
    try {
      const csvText = await api.adminDownloadAuditCsv();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aarogyaseva_audit_logs.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'CSV export failed.');
    }
  };

  const activeNavMeta =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === section) || NAV_GROUPS[0].items[0];
  const activeRole = roles.find((r) => r.name === selectedRoleName) || roles[0];

  const selectSection = (id: AdminSection) => {
    setSection(id);
    navigate(SECTION_TO_PATH[id] || '/admin/dashboard');
    setMobileMenuOpen(false);
    setSearchResults(null);
  };

  return (
    <div className="min-h-screen bg-[#F2F5F1] text-[#18201B] flex flex-col">
      {/* Enterprise Command Top Header */}
      <header className="sticky top-0 z-30 bg-[#0F1F18] text-white border-b border-[#1E3A2D] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle admin menu"
            className="lg:hidden min-h-10 min-w-10 rounded-xl bg-[#183327] border border-[#2B5440] flex items-center justify-center cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label="Collapse sidebar"
            className="hidden lg:inline-flex min-h-10 min-w-10 rounded-xl bg-[#183327] hover:bg-[#224736] border border-[#2B5440] items-center justify-center cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <div className="w-9 h-9 rounded-xl bg-[#09522F] border border-[#2D7A51] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#A7E3BC]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading text-base sm:text-lg font-bold tracking-tight">
                AarogyaSeva Command Centre
              </span>
              <span className="hidden sm:inline-block px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#1B5E3A] text-[#DCEAD9] border border-[#2D7A51]">
                {user?.role}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#A7C4B4]">
              <span>/admin</span>
              <ChevronRight className="w-3 h-3" />
              <span className="text-white font-semibold">{activeNavMeta.label}</span>
            </div>
          </div>
        </div>

        {/* Global Search */}
        <form onSubmit={handleGlobalSearch} className="relative flex-1 max-w-sm hidden md:block">
          <Search className="w-4 h-4 text-[#A7C4B4] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Global search users, patients, tickets..."
            className="w-full min-h-10 pl-9 pr-3 rounded-xl bg-[#183327] border border-[#2B5440] text-sm text-white placeholder:text-[#A7C4B4]"
          />
          {searchResults && (
            <div className="absolute left-0 right-0 top-12 bg-white text-[#18201B] border border-[#C0C9BF] rounded-2xl shadow-lg p-3 space-y-2 z-50 text-xs max-h-80 overflow-y-auto">
              <div className="flex justify-between items-center font-bold text-[#47524B]">
                <span>Search Matches</span>
                <button type="button" onClick={() => setSearchResults(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
              </div>
              {searchResults.users?.map((u: any) => (
                <button key={`u-${u.id}`} type="button" onClick={() => selectSection('users')} className="w-full text-left p-2 rounded-lg hover:bg-[#EAF3E9] cursor-pointer">
                  User: <strong>{u.email}</strong> ({u.role})
                </button>
              ))}
              {searchResults.patients?.map((p: any) => (
                <button key={`p-${p.id}`} type="button" onClick={() => selectSection('patients')} className="w-full text-left p-2 rounded-lg hover:bg-[#EAF3E9] cursor-pointer">
                  Patient: <strong>{p.full_name}</strong> ({p.village_district})
                </button>
              ))}
              {searchResults.tickets?.map((t: any) => (
                <button key={`t-${t.id}`} type="button" onClick={() => selectSection('tickets')} className="w-full text-left p-2 rounded-lg hover:bg-[#EAF3E9] cursor-pointer">
                  Ticket #{t.id}: <strong>{t.subject}</strong> [{t.status}]
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Actions + Alerts */}
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setShowAlerts((v) => !v)}
            aria-label="Operational alerts"
            className="min-h-10 px-3 py-2 rounded-xl bg-[#183327] hover:bg-[#224736] text-xs font-semibold text-[#E4EFE8] inline-flex items-center gap-1.5 border border-[#2B5440] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>{alerts.length}</span>
          </button>

          {showAlerts && (
            <div className="absolute right-0 top-12 w-80 bg-white text-[#18201B] border border-[#C0C9BF] rounded-2xl shadow-lg p-3 space-y-2 z-50 text-xs">
              <div className="flex justify-between items-center font-bold">
                <span>Operational Alerts</span>
                <button type="button" onClick={() => setShowAlerts(false)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
              </div>
              {alerts.length === 0 ? (
                <p className="text-[#47524B]">All services operating nominally.</p>
              ) : (
                alerts.map((a, idx) => (
                  <div key={idx} className="p-2 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-[#542105]">
                    <strong>{a.code}:</strong> {a.message}
                  </div>
                ))
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate('/patient/dashboard')}
            className="min-h-10 px-3 py-2 rounded-xl bg-[#183327] hover:bg-[#224736] text-xs sm:text-sm font-medium text-[#E4EFE8] inline-flex items-center gap-1.5 border border-[#2B5440] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Patient App</span>
          </button>
          <button
            type="button"
            onClick={loadGovernance}
            aria-label="Refresh admin telemetry"
            className="min-h-10 px-3 py-2 rounded-xl bg-[#183327] hover:bg-[#224736] text-sm font-medium text-[#E4EFE8] inline-flex items-center gap-1.5 border border-[#2B5440] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="min-h-10 px-3.5 py-2 rounded-xl bg-[#7A1E1E] hover:bg-[#932626] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Grouped Collapsible Enterprise Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block shrink-0 transition-all ${sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'}`}
        >
          <nav aria-label="Enterprise admin modules" className="bg-white border border-[#C0C9BF] rounded-2xl p-2.5 space-y-4">
            {NAV_GROUPS.map((grp) => {
              const visibleItems = grp.items.filter((it) => can(it.perm));
              if (visibleItems.length === 0) return null;
              return (
                <div key={grp.group} className="space-y-1">
                  {!sidebarCollapsed && (
                    <div className="px-3 pt-1 text-[11px] font-bold uppercase tracking-wider text-[#47524B]">
                      {grp.group}
                    </div>
                  )}
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => selectSection(item.id)}
                        className={`w-full min-h-11 px-3 py-2 rounded-xl flex items-center gap-2.5 text-left text-sm font-semibold cursor-pointer ${
                          active ? 'bg-[#004526] text-white' : 'text-[#18201B] hover:bg-[#EAF3E9]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Command Workspace */}
        <main className="flex-1 min-w-0 space-y-6">
          {errorMsg && (
            <div role="alert" className="p-4 rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-[#BA1A1A] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {section === 'overview' && <AdminExecutiveModule />}
          {section === 'users' && <AdminUsersModule />}
          {section === 'patients' && <AdminPatientsModule />}
          {section === 'doctors' && (
            <AdminProfessionalsModule
              roleFilter="healthcare_professional"
              heading="Doctor Verification & Management"
              subtitle="Review registered doctors, verify medical licenses, and approve or suspend accounts."
            />
          )}
          {section === 'clinic_staff' && (
            <AdminProfessionalsModule
              roleFilter="clinic_staff"
              heading="Clinic Staff Management"
              subtitle="Manage clinic staff associations, departments, designations, and verification status."
            />
          )}
          {section === 'asha_workers' && (
            <AdminProfessionalsModule
              roleFilter="healthcare_worker"
              heading="ASHA Worker Verification & Monitoring"
              subtitle="Review community ASHA worker profiles, verify credentials, and monitor account status."
            />
          )}
          {section === 'staff' && <AdminStaffModule />}
          {section === 'verification' && (
            <AdminProfessionalsModule
              heading="Account & Credential Verification"
              subtitle="Approve or reject pending Doctor and ASHA Worker verification requests."
            />
          )}
          {section === 'activity' && <AdminUserActivityModule initialTab="users" />}
          {section === 'auth_monitoring' && <AdminUserActivityModule initialTab="auth" />}
          {section === 'ai' && <AdminAiControlModule />}
          {section === 'voice' && <AdminVoiceModule />}
          {section === 'system_health' && <AdminSystemHealthModule initialFocus="health" />}
          {section === 'pwa' && <AdminSystemHealthModule initialFocus="pwa" />}
          {section === 'otp_security' && <AdminOtpSecurityModule />}
          {section === 'database' && <AdminDatabaseBackupModule />}
          {section === 'content' && <AdminContentModule />}
          {section === 'notifications' && <AdminNotificationsModule />}
          {section === 'tickets' && <AdminTicketsModule />}

          {section === 'rbac' && (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-xl font-heading font-bold text-[#18201B]">Role &amp; Permission Governance Matrix</h2>
                <p className="text-sm text-[#47524B]">
                  All permissions are enforced server-side. Super Admin permissions and self-privilege escalation are protected.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => setSelectedRoleName(r.name)}
                    className={`min-h-10 px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      selectedRoleName === r.name
                        ? 'bg-[#004526] text-white border-[#004526]'
                        : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                    }`}
                  >
                    {r.display_name} ({r.permissions.length})
                  </button>
                ))}
              </div>
              {activeRole && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF]">
                    <div className="font-semibold text-[#18201B]">
                      {activeRole.display_name} <span className="font-mono text-xs text-[#47524B]">({activeRole.name})</span>
                    </div>
                    <p className="text-xs text-[#47524B] mt-1">{activeRole.description}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {permissions.map((perm) => {
                      const assigned = activeRole.permissions.includes(perm.code);
                      const isBusy = busyKey === `perm:${activeRole.name}:${perm.code}`;
                      return (
                        <button
                          key={perm.code}
                          type="button"
                          disabled={isBusy || !can('roles:manage')}
                          onClick={() => handleToggleRolePermission(activeRole, perm.code)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer disabled:opacity-60 ${
                            assigned ? 'bg-[#EAF3E9] border-[#09522F]' : 'bg-white border-[#C0C9BF] hover:bg-[#F8FAF4]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#18201B]">{perm.code}</span>
                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${assigned ? 'bg-[#09522F] text-white' : 'bg-[#E6ECE5] text-[#47524B]'}`}>
                              {isBusy ? '...' : assigned ? 'Active' : 'Off'}
                            </span>
                          </div>
                          <p className="text-xs text-[#47524B] mt-1">{perm.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'flags' && (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-xl font-heading font-bold text-[#18201B]">Platform Feature Flags</h2>
                <p className="text-sm text-[#47524B]">Control live runtime capabilities without redeploying frontend assets.</p>
              </div>
              <div className="divide-y divide-[#E6ECE5]">
                {flags.map((flag: any) => {
                  const isBusy = busyKey === `flag:${flag.key}`;
                  return (
                    <div key={flag.key} className="py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="font-semibold text-[#18201B] flex items-center gap-2">
                          <span>{flag.name}</span>
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F8FAF4] border border-[#C0C9BF] text-[#47524B]">{flag.key}</span>
                        </div>
                        <p className="text-xs text-[#47524B] mt-1">{flag.description}</p>
                        <p className="text-[11px] text-[#47524B] mt-0.5">
                          Modified by: {flag.updated_by_email || 'System Seed'} • {flag.updated_at ? new Date(flag.updated_at).toLocaleString() : '—'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || !can('system:configure')}
                        onClick={() => handleToggleFlag(flag)}
                        className={`min-h-11 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                          flag.enabled ? 'bg-[#09522F] text-white' : 'bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]'
                        }`}
                      >
                        {isBusy ? 'Saving...' : flag.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'audit' && (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-heading font-bold text-[#18201B]">Audit &amp; Compliance Centre</h2>
                  <p className="text-xs text-[#47524B]">Searchable SHA-256 hash-chained log without patient PHI or secrets.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {auditData?.chain_status && (
                    <span
                      className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                        auditData.chain_status.valid
                          ? 'bg-[#EAF3E9] text-[#09522F] border border-[#09522F]'
                          : 'bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {auditData.chain_status.valid
                        ? `Chain Verified (${auditData.chain_status.checked_count})`
                        : `Broken at #${auditData.chain_status.broken_at_id}`}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleExportAuditCsv}
                    className="min-h-10 px-3.5 py-1.5 rounded-xl bg-[#004526] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAuditPage(1);
                  loadAudit(1);
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search action or details..."
                  className="sm:col-span-2 min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs"
                />
                <select value={auditCat} onChange={(e) => setAuditCat(e.target.value)} className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs">
                  <option value="">All Categories</option>
                  <option value="auth">Auth</option>
                  <option value="rbac">RBAC</option>
                  <option value="admin">Admin</option>
                  <option value="patient_phi">Patient PHI</option>
                  <option value="ai">AI</option>
                  <option value="database">Database</option>
                </select>
                <select value={auditOutcome} onChange={(e) => setAuditOutcome(e.target.value)} className="min-h-10 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-xs">
                  <option value="">All Outcomes</option>
                  <option value="success">Success</option>
                  <option value="denied">Denied</option>
                  <option value="error">Error</option>
                </select>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAF4] border-b border-[#C0C9BF] uppercase text-[#47524B]">
                    <tr>
                      <th className="px-3 py-2.5">Action</th>
                      <th className="px-3 py-2.5">Actor / Role</th>
                      <th className="px-3 py-2.5">Outcome</th>
                      <th className="px-3 py-2.5">Details / Reason</th>
                      <th className="px-3 py-2.5">Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECE5]">
                    {(auditData?.items || []).map((ev: any) => (
                      <tr key={ev.id}>
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#18201B]">{ev.action}</td>
                        <td className="px-3 py-2.5 text-[#47524B]">#{ev.actor_user_id || 'sys'} ({ev.actor_role || 'system'})</td>
                        <td className="px-3 py-2.5">
                          <span className={`px-2 py-0.5 rounded-full font-bold ${ev.outcome === 'denied' ? 'bg-[#FFDAD6] text-[#BA1A1A]' : 'bg-[#EAF3E9] text-[#09522F]'}`}>
                            {ev.outcome}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[#47524B] max-w-xs truncate">
                          {ev.reason ? `[${ev.reason}] ` : ''}{ev.details || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#004526]">{ev.entry_hash}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'mfa_self' && (
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-xl font-heading font-bold text-[#18201B]">My Administrator Authenticator (TOTP MFA)</h2>
                <p className="text-sm text-[#47524B]">
                  Current MFA status: <strong>{user?.mfa_enabled ? 'Enabled' : 'Not enrolled'}</strong>.
                </p>
              </div>
              <MfaEnrollmentFlow
                onCompleted={async () => {
                  await refreshUser();
                  await loadGovernance();
                }}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
