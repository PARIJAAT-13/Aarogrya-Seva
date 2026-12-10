import React, { useEffect, useState } from 'react';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import { api } from '../services/api';
import { COUNTRY_CODES, MfaEnrollmentFlow } from '../components/AuthMfaControls';
import { MfaStatusResponse, SessionInfoItem } from '../types';
import {
  UserCircle,
  Save,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogOut,
  Users,
  Stethoscope,
  ShieldCheck,
  Bell,
  HeartHandshake,
  Type,
  MapPin,
  CalendarClock,
  Smartphone,
  Monitor,
  Trash2,
} from 'lucide-react';
import { ClearOfflineCacheControl } from '../components/SpeakGuide';

interface ProfilePageProps {
  onNavigateTab?: (tab: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ onNavigateTab }) => {
  const { user, refreshUser, selectedLanguage, setLanguage, simpleMode, toggleSimpleMode, highContrast, toggleHighContrast, logout } = useAuth();
  const [workerConsents, setWorkerConsents] = React.useState<any[]>([]);
  const [consentMsg, setConsentMsg] = React.useState('');

  React.useEffect(() => {
    if (user?.role === 'patient') {
      api.listMyWorkerConsents().then((res) => setWorkerConsents(res || [])).catch(() => { });
    }
  }, [user?.role]);

  const handleConsentChange = async (workerUserId: number, status: 'granted' | 'revoked') => {
    setConsentMsg('');
    try {
      await api.updateMyWorkerConsent({ worker_user_id: workerUserId, consent_status: status });
      const updated = await api.listMyWorkerConsents();
      setWorkerConsents(updated || []);
      setConsentMsg(`Updated access permission (${status}).`);
    } catch (err: any) {
      setConsentMsg(err?.message || 'Could not update consent right now.');
    }
  };

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [preferredLang, setPreferredLang] = useState(selectedLanguage);

  React.useEffect(() => {
    setPreferredLang(selectedLanguage);
  }, [selectedLanguage]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [isPassSaving, setIsPassSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState('');
  const [passSuccess, setPassSuccess] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passError, setPassError] = useState('');

  // Phase 2: Verified Phone / Email Linking
  const [verifyCountryCode, setVerifyCountryCode] = useState('+91');
  const [verifyPhoneInput, setVerifyPhoneInput] = useState(user?.phone_number || '');
  const [verifyOtpSent, setVerifyOtpSent] = useState(false);
  const [verifyOtpCode, setVerifyOtpCode] = useState('');
  const [verifyPassword, setVerifyPassword] = useState('');
  const [phoneActionBusy, setPhoneActionBusy] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState('');
  const [phoneErr, setPhoneErr] = useState('');

  const [linkEmailInput, setLinkEmailInput] = useState('');
  const [linkEmailPass, setLinkEmailPass] = useState('');
  const [linkEmailBusy, setLinkEmailBusy] = useState(false);

  // Phase 2: Active Sessions & MFA Status
  const [sessions, setSessions] = useState<SessionInfoItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsMsg, setSessionsMsg] = useState('');
  const [mfaStatus, setMfaStatus] = useState<MfaStatusResponse | null>(null);

  const isWorkerOrAdmin =
    user?.role === 'healthcare_worker' ||
    user?.role === 'healthcare_professional' ||
    user?.role === 'admin' ||
    user?.role === 'super_admin';
  const isAdmin = Boolean(
    user?.role &&
    [
      'admin',
      'super_admin',
      'platform_admin',
      'operations_admin',
      'clinical_reviewer',
      'user_support_admin',
      'content_manager',
      'security_auditor',
    ].includes(user.role)
  );

  const loadSecurityPanels = async () => {
    setSessionsLoading(true);
    try {
      const [sessList, mfaRes] = await Promise.all([
        api.listSessions().catch(() => []),
        api.getMfaStatus().catch(() => null),
      ]);
      setSessions(sessList || []);
      setMfaStatus(mfaRes);
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    loadSecurityPanels();
  }, []);

  const handleSendPhoneOtp = async () => {
    setPhoneErr('');
    setPhoneMsg('');
    setPhoneActionBusy(true);
    try {
      const purpose = user?.phone_verified ? 'change_phone' : 'verify_phone';
      const res = await api.requestOtp({
        phone_number: verifyPhoneInput.trim(),
        country_code: verifyCountryCode,
        purpose,
      });
      setVerifyOtpSent(true);
      setPhoneMsg(res.message || 'Verification OTP sent.');
    } catch (err: any) {
      setPhoneErr(err.message || 'Could not send OTP.');
    } finally {
      setPhoneActionBusy(false);
    }
  };

  const handleConfirmPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneErr('');
    setPhoneMsg('');
    setPhoneActionBusy(true);
    try {
      if (user?.phone_verified) {
        await api.changePhone({
          new_phone_number: verifyPhoneInput.trim(),
          country_code: verifyCountryCode,
          otp_code: verifyOtpCode.trim(),
          current_password: verifyPassword || undefined,
        });
        setPhoneMsg('Mobile number updated and verified.');
      } else {
        await api.verifyPhone({
          phone_number: verifyPhoneInput.trim(),
          country_code: verifyCountryCode,
          otp_code: verifyOtpCode.trim(),
        });
        setPhoneMsg('Mobile number verified and linked to your account.');
      }
      setVerifyOtpSent(false);
      setVerifyOtpCode('');
      setVerifyPassword('');
      await refreshUser();
    } catch (err: any) {
      setPhoneErr(err.message || 'OTP verification failed.');
    } finally {
      setPhoneActionBusy(false);
    }
  };

  const handleLinkEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneErr('');
    setPhoneMsg('');
    setLinkEmailBusy(true);
    try {
      await api.linkEmailIdentity({ email: linkEmailInput.trim(), password: linkEmailPass });
      setLinkEmailInput('');
      setLinkEmailPass('');
      setPhoneMsg('Email & password login linked to your verified account.');
      await refreshUser();
    } catch (err: any) {
      setPhoneErr(err.message || 'Could not link email identity.');
    } finally {
      setLinkEmailBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    setSessionsMsg('');
    try {
      await api.revokeSession(sessionId);
      setSessionsMsg('Selected device session revoked.');
      await loadSecurityPanels();
    } catch (err: any) {
      setSessionsMsg(err.message || 'Could not revoke session.');
    }
  };

  const handleRevokeAllOther = async () => {
    setSessionsMsg('');
    try {
      const res = await api.revokeAllSessions(true);
      setSessionsMsg(`Signed out ${res.revoked_count ?? 0} other active session(s).`);
      await loadSecurityPanels();
    } catch (err: any) {
      setSessionsMsg(err.message || 'Could not revoke other sessions.');
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    setIsProfileSaving(true);

    try {
      await api.updateProfile({
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim() || undefined,
        preferred_language: preferredLang,
      });
      await setLanguage(preferredLang);
      await refreshUser();
      setProfileSuccess('Your profile and language preference have been saved.');
    } catch (err: any) {
      setProfileError(err.message || 'Could not save profile changes.');
    } finally {
      setIsProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    if (newPassword !== confirmPassword) {
      setPassError('The new passwords do not match.');
      return;
    }

    setIsPassSaving(true);
    try {
      await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPassSuccess('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPassError(err.message || 'Could not update password.');
    } finally {
      setIsPassSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="bg-white border border-[#C0C9BF] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
            <UserCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-heading text-[#18201B]">My Profile</h1>
            <p className="text-base text-[#47524B]">
              Manage your name, language, and account settings
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="min-h-12 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-base font-semibold text-[#BA1A1A] bg-white hover:bg-[#FFDAD6] border border-[#C0C9BF] rounded-xl cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Clinic Tools (Only for Healthcare Workers / Admins) */}
      {isWorkerOrAdmin && onNavigateTab && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
          <h2 className="text-xl font-heading text-[#18201B]">Clinic &amp; Community Worker Tools</h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('asha_mode')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
            >
              <Stethoscope className="w-4 h-4" aria-hidden="true" />
              <span>ASHA &amp; Worker Mode</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('patients')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Patient Records</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('workers')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <Stethoscope className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Clinic Staff</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigateTab('users')}
                className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                <span>User Directory</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Accessibility, Simple Mode & Offline Privacy */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-heading text-[#18201B]">Simple Mode &amp; Offline Device Controls</h2>
            <p className="text-sm sm:text-base text-[#47524B]">
              Turn on larger readable text and clearer spacing, or manage data saved offline on this phone.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleSimpleMode}
              aria-pressed={simpleMode}
              className={`min-h-12 px-5 py-2.5 rounded-xl border font-semibold inline-flex items-center gap-2 cursor-pointer ${simpleMode
                ? 'bg-[#004526] text-white border-[#004526]'
                : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                }`}
            >
              <Type className="w-4 h-4" aria-hidden="true" />
              <span>{simpleMode ? 'Simple Mode: ON' : 'Simple Mode: OFF'}</span>
            </button>
            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={highContrast}
              className={`min-h-12 px-5 py-2.5 rounded-xl border font-semibold inline-flex items-center gap-2 cursor-pointer ${highContrast
                ? 'bg-[#000000] text-white border-[#000000]'
                : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                }`}
            >
              <span>{highContrast ? 'High Contrast: ON' : 'High Contrast: OFF'}</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-[#E6ECE5]">
          <ClearOfflineCacheControl />
        </div>
      </section>

      {/* Family, Reminders & Health Directory */}
      {onNavigateTab && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
          <h2 className="text-xl font-heading text-[#18201B]">Family &amp; Care Tools</h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('family_profiles')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Family Profiles</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('preview_sevak')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Sevak Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('preview_reminders')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Medicine Reminders</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('appointments')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <CalendarClock className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Follow-Up Visits</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('resources')}
              className="min-h-12 inline-flex items-center gap-2 px-4 py-2.5 text-base font-semibold text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#004526]" aria-hidden="true" />
              <span>Verified Clinics</span>
            </button>
          </div>
        </section>
      )}

      {/* Patient ASHA/Worker Consent Controls */}
      {user?.role === 'patient' && workerConsents.length > 0 && (
        <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-3">
          <h2 className="text-xl font-heading text-[#18201B]">ASHA &amp; Healthcare Worker Sharing Consent</h2>
          <p className="text-sm sm:text-base text-[#47524B]">
            Choose which assigned community health worker or clinic staff member may view your health summary and add visit follow-ups.
          </p>
          {consentMsg && <p className="text-sm font-semibold text-[#09522F]">{consentMsg}</p>}
          <div className="space-y-2.5">
            {workerConsents.map((w) => (
              <div
                key={w.worker_user_id}
                className="rounded-xl bg-[#F8FAF4] border border-[#C0C9BF] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-[#18201B]">{w.worker_name}</p>
                  <p className="text-xs text-[#47524B]">
                    {w.worker_role} • Status: <strong className="uppercase">{w.consent_status}</strong>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleConsentChange(w.worker_user_id, 'granted')}
                    disabled={w.consent_status === 'granted'}
                    className="min-h-12 px-4 py-2 rounded-xl bg-[#004526] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Grant Access
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConsentChange(w.worker_user_id, 'revoked')}
                    disabled={w.consent_status === 'revoked' || w.consent_status === 'not_granted'}
                    className="min-h-12 px-4 py-2 rounded-xl bg-white border border-[#C0C9BF] text-[#BA1A1A] text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Details Card */}
        <section className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
          <h2 className="text-xl font-heading text-[#18201B] pb-3 border-b border-[#C0C9BF]">
            Personal Details
          </h2>

          {profileError && (
            <div role="alert" className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] text-base text-[#18201B] rounded-2xl flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 text-[#BA1A1A]" aria-hidden="true" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div role="status" className="p-4 bg-[#EAF3E9] border border-[#C0C9BF] text-[#09522F] text-base font-semibold rounded-2xl flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-4 text-base">
            <div>
              <label className="block font-semibold text-[#18201B] mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#47524B] cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#18201B] mb-1">Account Role</label>
              <input
                type="text"
                disabled
                value={user?.role?.replace('_', ' ').toUpperCase() || ''}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#004526] font-semibold cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="profile-fullname" className="block font-semibold text-[#18201B] mb-1">
                Full Name
              </label>
              <input
                id="profile-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              />
            </div>

            <div>
              <label htmlFor="profile-lang" className="block font-semibold text-[#18201B] mb-1">
                Preferred Language
              </label>
              <select
                id="profile-lang"
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value)}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native} ({l.name})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isProfileSaving}
                className="min-h-12 inline-flex items-center gap-2 px-5 py-2.5 font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isProfileSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Save Profile</span>
              </button>
            </div>
          </form>
        </section>

        {/* Password Card */}
        <section className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
          <h2 className="text-xl font-heading text-[#18201B] pb-3 border-b border-[#C0C9BF]">
            Change Password
          </h2>

          {passError && (
            <div role="alert" className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] text-base text-[#18201B] rounded-2xl flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 text-[#BA1A1A]" aria-hidden="true" />
              <span>{passError}</span>
            </div>
          )}

          {passSuccess && (
            <div role="status" className="p-4 bg-[#EAF3E9] border border-[#C0C9BF] text-[#09522F] text-base font-semibold rounded-2xl flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{passSuccess}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4 text-base">
            <div>
              <label htmlFor="cur-pass" className="block font-semibold text-[#18201B] mb-1">
                Current Password
              </label>
              <input
                id="cur-pass"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              />
            </div>

            <div>
              <label htmlFor="new-pass" className="block font-semibold text-[#18201B] mb-1">
                New Password
              </label>
              <input
                id="new-pass"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              />
            </div>

            <div>
              <label htmlFor="conf-pass" className="block font-semibold text-[#18201B] mb-1">
                Confirm New Password
              </label>
              <input
                id="conf-pass"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isPassSaving}
                className="min-h-12 inline-flex items-center gap-2 px-5 py-2.5 font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isPassSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Mobile Verification, Phone Change & Email Linking */}
      <section className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C0C9BF]">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#004526]" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-heading text-[#18201B]">Verified Mobile &amp; Identity Linking</h2>
              <p className="text-sm text-[#47524B]">
                Current Mobile: <strong>{user?.phone_number || 'Not linked'}</strong>{' '}
                {user?.phone_verified ? (
                  <span className="ml-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EAF3E9] text-[#09522F]">
                    Verified
                  </span>
                ) : (
                  <span className="ml-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FFEDE6] text-[#703719]">
                    Unverified
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        {phoneErr && (
          <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#BA1A1A] shrink-0" />
            <span>{phoneErr}</span>
          </div>
        )}
        {phoneMsg && (
          <div role="status" className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm font-semibold text-[#09522F] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{phoneMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleConfirmPhoneOtp} className="space-y-3">
            <h3 className="text-base font-semibold text-[#18201B]">
              {user?.phone_verified ? 'Change Verified Mobile Number' : 'Verify or Link Mobile Number'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={verifyCountryCode}
                onChange={(e) => setVerifyCountryCode(e.target.value)}
                className="min-h-12 px-3 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
              <input
                type="tel"
                required
                value={verifyPhoneInput}
                onChange={(e) => setVerifyPhoneInput(e.target.value)}
                placeholder="9876543210"
                className="sm:col-span-2 min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
              />
            </div>

            {verifyOtpSent && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={verifyOtpCode}
                  onChange={(e) => setVerifyOtpCode(e.target.value)}
                  placeholder="6-digit OTP"
                  className="min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono tracking-widest"
                />
                {user?.phone_verified && (
                  <input
                    type="password"
                    value={verifyPassword}
                    onChange={(e) => setVerifyPassword(e.target.value)}
                    placeholder="Current password (if set)"
                    className="min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={phoneActionBusy || !verifyPhoneInput.trim()}
                onClick={handleSendPhoneOtp}
                className="min-h-12 px-4 py-2 bg-white border border-[#C0C9BF] hover:bg-[#EAF3E9] text-[#004526] font-semibold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {verifyOtpSent ? 'Resend OTP' : 'Send Verification OTP'}
              </button>
              {verifyOtpSent && (
                <button
                  type="submit"
                  disabled={phoneActionBusy}
                  className="min-h-12 px-5 py-2 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Confirm &amp; Verify Mobile
                </button>
              )}
            </div>
          </form>

          <form onSubmit={handleLinkEmail} className="space-y-3">
            <h3 className="text-base font-semibold text-[#18201B]">Link Email &amp; Password Login</h3>
            <p className="text-sm text-[#47524B]">
              Requires a verified mobile number first. Duplicate email accounts are never auto-merged.
            </p>
            <input
              type="email"
              required
              value={linkEmailInput}
              onChange={(e) => setLinkEmailInput(e.target.value)}
              placeholder="new-email@example.com"
              className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
            />
            <input
              type="password"
              required
              minLength={8}
              value={linkEmailPass}
              onChange={(e) => setLinkEmailPass(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
            />
            <button
              type="submit"
              disabled={linkEmailBusy || !user?.phone_verified}
              className="min-h-12 px-5 py-2 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50"
            >
              {linkEmailBusy ? 'Linking...' : 'Link Email Credentials'}
            </button>
          </form>
        </div>
      </section>

      {/* Admin Two-Factor Authentication */}
      {isAdmin && (
        <section className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C0C9BF]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#004526]" aria-hidden="true" />
              <h2 className="text-xl font-heading text-[#18201B]">Administrator Authenticator MFA</h2>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${mfaStatus?.mfa_enabled
                ? 'bg-[#EAF3E9] text-[#09522F]'
                : 'bg-[#FFEDE6] text-[#703719]'
                }`}
            >
              {mfaStatus?.mfa_enabled
                ? `Enabled (${mfaStatus.remaining_recovery_codes} recovery codes left)`
                : 'Not Enrolled'}
            </span>
          </div>

          <MfaEnrollmentFlow
            onCompleted={async () => {
              await loadSecurityPanels();
              await refreshUser();
            }}
          />
        </section>
      )}

      {/* Active Sessions */}
      <section className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C0C9BF]">
          <div className="flex items-center gap-2.5">
            <Monitor className="w-5 h-5 text-[#004526]" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-heading text-[#18201B]">Active Devices &amp; Sessions</h2>
              <p className="text-sm text-[#47524B]">Review signed-in sessions and revoke access immediately.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRevokeAllOther}
            className="min-h-12 px-4 py-2 rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] hover:bg-[#FFDAD6] text-sm font-semibold text-[#BA1A1A] cursor-pointer"
          >
            Sign Out Other Sessions
          </button>
        </div>

        {sessionsMsg && <p className="text-sm font-semibold text-[#09522F]">{sessionsMsg}</p>}

        {sessionsLoading ? (
          <div className="flex items-center gap-2 text-sm text-[#47524B]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading active sessions...</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {sessions.filter((s) => s.is_active).map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-[#C0C9BF] bg-[#F8FAF4] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="text-sm">
                  <div className="font-semibold text-[#18201B] flex items-center gap-2">
                    <span className="uppercase">{s.auth_method}</span>
                    {s.is_current && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#EAF3E9] text-[#09522F]">
                        Current Device
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#47524B]">
                    IP: {s.ip_address || 'Unknown'} • {s.device_info ? s.device_info.slice(0, 60) : 'Web Browser'}
                  </div>
                </div>
                {!s.is_current && (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.id)}
                    className="min-h-10 px-3.5 py-1.5 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#FFDAD6] text-xs font-semibold text-[#BA1A1A] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Revoke</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
