import React, { useState } from 'react';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import { api } from '../services/api';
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
} from 'lucide-react';
import { ClearOfflineCacheControl } from '../components/SpeakGuide';

interface ProfilePageProps {
  onNavigateTab?: (tab: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ onNavigateTab }) => {
  const { user, refreshUser, selectedLanguage, setLanguage, simpleMode, toggleSimpleMode, logout } = useAuth();
  const [workerConsents, setWorkerConsents] = React.useState<any[]>([]);
  const [consentMsg, setConsentMsg] = React.useState('');

  React.useEffect(() => {
    if (user?.role === 'patient') {
      api.listMyWorkerConsents().then((res) => setWorkerConsents(res || [])).catch(() => {});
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

  const isWorkerOrAdmin = user?.role === 'healthcare_worker' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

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
          <button
            type="button"
            onClick={toggleSimpleMode}
            aria-pressed={simpleMode}
            className={`min-h-12 px-5 py-2.5 rounded-xl border font-semibold inline-flex items-center gap-2 cursor-pointer ${
              simpleMode
                ? 'bg-[#004526] text-white border-[#004526]'
                : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
            }`}
          >
            <Type className="w-4 h-4" aria-hidden="true" />
            <span>{simpleMode ? 'Simple Mode: ON' : 'Turn On Simple Mode'}</span>
          </button>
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
    </div>
  );
};
