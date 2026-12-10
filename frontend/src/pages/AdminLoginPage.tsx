import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartPulse,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { COUNTRY_CODES } from '../components/AuthMfaControls';

export const AdminLoginPage: React.FC = () => {
  const {
    user,
    canAccessAdminPortal,
    login,
    logout,
    completeAuthSession,
    pendingMfaChallenge,
    clearMfaChallenge,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'login' | 'recover'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  // Account recovery state
  const [recEmail, setRecEmail] = useState('');
  const [recCountryCode, setRecCountryCode] = useState('+91');
  const [recPhone, setRecPhone] = useState('');
  const [recOtp, setRecOtp] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');
  const [recStep, setRecStep] = useState<'request' | 'confirm'>('request');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('expired') === '1') {
      setInfoMsg('Your administrator session expired. Please sign in again.');
    }
  }, [location.search]);

  useEffect(() => {
    if (user && canAccessAdminPortal) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [user, canAccessAdminPortal, navigate]);

  const verifyAdminPortalOrReject = async () => {
    const caps = await api.getCapabilities();
    if (!caps?.portals?.admin) {
      await logout();
      setErrorMsg('Access denied: This account does not have Administrator Portal privileges.');
      return false;
    }
    navigate('/admin/dashboard', { replace: true });
    return true;
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      await login(email.trim(), password);
      if (localStorage.getItem('token')) {
        await verifyAdminPortalOrReject();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid administrator credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingMfaChallenge) return;
    setErrorMsg('');
    setIsLoading(true);
    try {
      const res = await api.verifyMfa({
        mfa_challenge_token: pendingMfaChallenge.token,
        code: mfaCode.trim(),
      });
      await completeAuthSession(res);
      await verifyAdminPortalOrReject();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid MFA verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoverRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      const res = await api.requestRecovery({
        identifier: recEmail.trim(),
        country_code: recCountryCode,
      });
      setRecStep('confirm');
      setInfoMsg(res?.message || 'Verification code sent if the account details matched.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to start account recovery.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoverConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      const res = await api.confirmRecovery({
        phone_number: recPhone.trim(),
        country_code: recCountryCode,
        otp_code: recOtp.trim(),
        new_password: recNewPassword,
      });
      setInfoMsg(res?.message || 'Password updated. Sign in with your new password.');
      setMode('login');
      setRecStep('request');
      setRecOtp('');
      setRecNewPassword('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not reset password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF4] flex flex-col justify-between">
      <header className="bg-white border-b border-[#C0C9BF]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#004526] text-white flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <p className="text-lg font-heading text-[#18201B] leading-none">AarogyaSeva</p>
              <p className="text-xs font-semibold text-[#004526] uppercase tracking-wider mt-0.5">
                Enterprise Admin Portal
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C0C9BF] text-sm font-medium text-[#18201B] hover:bg-[#EAF3E9]"
          >
            <ArrowLeft className="w-4 h-4" />
            Patient &amp; Care Portal
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-[#C0C9BF] rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-[#004526] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-heading text-[#18201B]">Administrator Sign In</h1>
              <p className="text-sm text-[#47524B]">
                Restricted to authorized AarogyaSeva platform administrators
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A]/30 text-[#BA1A1A] text-sm flex items-start gap-2" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3 rounded-xl bg-[#EAF3E9] border border-[#09522F]/30 text-[#09522F] text-sm flex items-start gap-2" role="status">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {pendingMfaChallenge ? (
            <form onSubmit={handleMfaVerify} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] text-sm text-[#18201B]">
                <p className="font-semibold flex items-center gap-2 text-[#004526]">
                  <KeyRound className="w-4 h-4" />
                  Multi-Factor Verification Required
                </p>
                <p className="text-xs text-[#47524B] mt-1">
                  Enter the 6-digit code from your authenticator app or a backup recovery code
                  {email ? (
                    <>
                      {' '}for <span className="font-medium text-[#18201B]">{email}</span>
                    </>
                  ) : null}
                  .
                </p>
              </div>
              <div>
                <label htmlFor="admin-mfa-code" className="block text-sm font-medium text-[#18201B] mb-1.5">
                  Authenticator or Recovery Code
                </label>
                <input
                  id="admin-mfa-code"
                  type="text"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  className="w-full min-h-12 px-3.5 rounded-xl border border-[#C0C9BF] bg-white text-[#18201B] font-mono tracking-widest focus:outline-none focus:border-[#004526]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-12 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
                Verify &amp; Open Admin Dashboard
              </button>
              <button
                type="button"
                onClick={() => {
                  clearMfaChallenge();
                  setMfaCode('');
                  setErrorMsg('');
                }}
                className="w-full min-h-11 rounded-xl border border-[#C0C9BF] text-sm font-medium text-[#47524B] hover:bg-[#F8FAF4]"
              >
                Use a different administrator account
              </button>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-[#18201B] mb-1.5">
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@aarogyaseva.org"
                    className="w-full min-h-12 pl-10 pr-3.5 rounded-xl border border-[#C0C9BF] bg-white text-[#18201B] focus:outline-none focus:border-[#004526]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="admin-password" className="block text-sm font-medium text-[#18201B]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('recover');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="text-xs font-semibold text-[#004526] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full min-h-12 pl-10 pr-11 rounded-xl border border-[#C0C9BF] bg-white text-[#18201B] focus:outline-none focus:border-[#004526]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#47524B] hover:text-[#18201B]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-12 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
                Sign In to Admin Portal
              </button>
            </form>
          ) : (
            <form onSubmit={recStep === 'request' ? handleRecoverRequest : handleRecoverConfirm} className="space-y-4">
              <p className="text-sm text-[#47524B]">
                Verify your registered administrator email and verified mobile number to reset your password.
              </p>
              <div>
                <label className="block text-sm font-medium text-[#18201B] mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={recEmail}
                  onChange={(e) => setRecEmail(e.target.value)}
                  className="w-full min-h-12 px-3.5 rounded-xl border border-[#C0C9BF] text-[#18201B]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#47524B] mb-1">Code</label>
                  <select
                    value={recCountryCode}
                    onChange={(e) => setRecCountryCode(e.target.value)}
                    className="w-full min-h-12 px-2 rounded-xl border border-[#C0C9BF] bg-white text-sm"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#47524B] mb-1">Verified Mobile</label>
                  <div className="relative">
                    <Smartphone className="w-4 h-4 text-[#47524B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={recPhone}
                      onChange={(e) => setRecPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full min-h-12 pl-9 pr-3 rounded-xl border border-[#C0C9BF] text-sm"
                    />
                  </div>
                </div>
              </div>
              {recStep === 'confirm' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-[#18201B] mb-1">OTP Code</label>
                    <input
                      type="text"
                      required
                      value={recOtp}
                      onChange={(e) => setRecOtp(e.target.value)}
                      className="w-full min-h-12 px-3.5 rounded-xl border border-[#C0C9BF]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#18201B] mb-1">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={recNewPassword}
                      onChange={(e) => setRecNewPassword(e.target.value)}
                      className="w-full min-h-12 px-3.5 rounded-xl border border-[#C0C9BF]"
                    />
                  </div>
                </>
              )}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-12 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {recStep === 'request' ? 'Send Recovery Code' : 'Confirm Password Reset'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setRecStep('request');
                  setErrorMsg('');
                }}
                className="w-full min-h-11 rounded-xl border border-[#C0C9BF] text-sm font-medium text-[#47524B] hover:bg-[#F8FAF4]"
              >
                Back to Administrator Sign In
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-[#E1E8DF] text-xs text-[#47524B] space-y-1">
            <p className="font-medium text-[#18201B]">Security Notice</p>
            <p>
              All administrator sign-in attempts, role changes, and verification decisions are recorded in the immutable audit log.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
