import React, { useEffect, useState } from 'react';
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
import { COUNTRY_CODES, MfaEnrollmentFlow } from '../components/AuthMfaControls';

export const LoginPage: React.FC = () => {
  const {
    login,
    completeAuthSession,
    pendingMfaChallenge,
    clearMfaChallenge,
  } = useAuth();

  const [view, setView] = useState<'login' | 'forgot'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // MFA verification state
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');

  // Forgot password / recovery state (Email OTP)
  const [recEmail, setRecEmail] = useState('');
  const [recOtpCode, setRecOtpCode] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');
  const [recConfirmPassword, setRecConfirmPassword] = useState('');
  const [recCooldown, setRecCooldown] = useState(0);
  const [recStep, setRecStep] = useState<'request' | 'confirm'>('request');

  useEffect(() => {
    if (recCooldown <= 0) return;
    const t = window.setInterval(() => {
      setRecCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [recCooldown]);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      await login(identifier.trim(), password);
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Invalid credentials. Please check your email or mobile number and password.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleMfaVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingMfaChallenge) return;
    setErrorMsg('');
    setIsLoading(true);
    try {
      const res = await api.verifyMfa({
        mfa_challenge_token: pendingMfaChallenge.token,
        code: mfaVerifyCode.trim(),
      });
      await completeAuthSession(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoverRequest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      const res = await api.requestEmailOtp({
        email: recEmail.trim(),
        purpose: 'recover_email',
      });
      setInfoMsg(res?.message || 'If this email is registered, a 6-digit recovery code has been sent (valid for 5 minutes).');
      setRecCooldown(res?.resend_cooldown_seconds || 60);
      setRecStep('confirm');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to start password recovery.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoverConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    if (recNewPassword !== recConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await api.recoverAccountByEmail({
        email: recEmail.trim(),
        otp_code: recOtpCode.trim(),
        new_password: recNewPassword,
      });
      setInfoMsg(res?.message || 'Password updated. Please sign in.');
      setView('login');
      setRecStep('request');
      setRecOtpCode('');
      setRecNewPassword('');
      setRecConfirmPassword('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not reset password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF4] flex flex-col justify-center px-4 py-10 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        {/* 1. AarogyaSeva Logo & Branding */}
        <div className="text-center space-y-2 mb-7">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#004526] text-white mx-auto">
            <HeartPulse className="w-7 h-7" aria-hidden="true" />
          </div>
          <p className="text-lg font-heading font-semibold text-[#004526] tracking-wide">
            AarogyaSeva
          </p>
          {/* 2. Simple Welcome Heading */}
          <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
            Welcome back
          </h1>
          <p className="text-sm text-[#47524B]">
            Sign in to continue to your healthcare portal
          </p>
        </div>

        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#C0C9BF] space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A]/30 text-[#BA1A1A] text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-[#EAF3E9] border border-[#09522F]/30 text-[#09522F] text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          {pendingMfaChallenge ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center shrink-0 text-[#004526]">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-heading text-[#18201B]">
                    {pendingMfaChallenge.enrollmentRequired
                      ? 'Two-Factor Setup Required'
                      : 'Two-Factor Verification'}
                  </h2>
                  <p className="text-xs text-[#47524B]">
                    {pendingMfaChallenge.user.email}
                  </p>
                </div>
              </div>

              {pendingMfaChallenge.enrollmentRequired ? (
                <MfaEnrollmentFlow
                  challengeToken={pendingMfaChallenge.token}
                  onCompleted={completeAuthSession}
                />
              ) : (
                <form onSubmit={handleMfaVerifySubmit} className="space-y-4">
                  <div>
                    <label htmlFor="mfa-code" className="block text-sm font-semibold text-[#18201B] mb-1.5">
                      Authenticator or Recovery Code
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="mfa-code"
                        type="text"
                        required
                        value={mfaVerifyCode}
                        onChange={(e) => setMfaVerifyCode(e.target.value)}
                        placeholder="123456"
                        className="w-full min-h-12 pl-10 pr-4 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B] font-mono tracking-widest focus:outline-none focus:border-[#004526]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>Verify &amp; Sign In</span>
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  clearMfaChallenge();
                  setMfaVerifyCode('');
                  setErrorMsg('');
                }}
                className="w-full min-h-11 rounded-xl border border-[#C0C9BF] text-sm font-medium text-[#47524B] hover:bg-[#F8FAF4] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Sign In</span>
              </button>
            </div>
          ) : view === 'forgot' ? (
            <form
              onSubmit={recStep === 'request' ? handleRecoverRequest : handleRecoverConfirm}
              className="space-y-4"
            >
              <div>
                <h2 className="text-lg font-heading text-[#18201B]">Reset Password</h2>
                <p className="text-xs text-[#47524B] mt-0.5">
                  Enter your registered email address to receive a 6-digit recovery OTP.
                </p>
              </div>

              {recStep === 'request' ? (
                <div>
                  <label htmlFor="rec-email" className="block text-sm font-semibold text-[#18201B] mb-1">
                    Registered Email Address
                  </label>
                  <input
                    id="rec-email"
                    type="email"
                    required
                    value={recEmail}
                    onChange={(e) => setRecEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-12 px-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B] focus:outline-none focus:border-[#004526]"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="rec-otp" className="block text-sm font-semibold text-[#18201B]">
                        6-Digit Email OTP
                      </label>
                      <button
                        type="button"
                        disabled={recCooldown > 0 || isLoading}
                        onClick={() => handleRecoverRequest()}
                        className="text-xs font-semibold text-[#004526] hover:underline disabled:text-[#47524B] disabled:no-underline cursor-pointer"
                      >
                        {recCooldown > 0 ? `Resend in ${recCooldown}s` : 'Resend code'}
                      </button>
                    </div>
                    <input
                      id="rec-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={recOtpCode}
                      onChange={(e) => setRecOtpCode(e.target.value)}
                      placeholder="123456"
                      className="w-full min-h-12 px-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B] font-mono tracking-widest"
                    />
                    <p className="text-[11px] text-[#47524B] mt-1">Code expires in 5 minutes.</p>
                  </div>
                  <div>
                    <label htmlFor="rec-pass" className="block text-sm font-semibold text-[#18201B] mb-1">
                      New Password
                    </label>
                    <input
                      id="rec-pass"
                      type="password"
                      required
                      minLength={8}
                      value={recNewPassword}
                      onChange={(e) => setRecNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-12 px-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-confirm-pass" className="block text-sm font-semibold text-[#18201B] mb-1">
                      Confirm New Password
                    </label>
                    <input
                      id="rec-confirm-pass"
                      type="password"
                      required
                      minLength={8}
                      value={recConfirmPassword}
                      onChange={(e) => setRecConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full min-h-12 px-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{recStep === 'request' ? 'Send Recovery Code' : 'Update Password'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setRecStep('request');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="w-full min-h-11 rounded-xl border border-[#C0C9BF] text-sm font-medium text-[#47524B] hover:bg-[#F8FAF4] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Sign In</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {/* 3. Email address or registered mobile number input */}
              <div>
                <label htmlFor="login-identifier" className="block text-sm font-semibold text-[#18201B] mb-1.5">
                  Email address or registered mobile number
                </label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@example.com or +919876543210"
                    className="w-full min-h-12 pl-11 pr-4 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B] focus:outline-none focus:border-[#004526]"
                  />
                </div>
              </div>

              {/* 4. Password input + 5. Show/hide password button + 6. Forgot password link */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-sm font-semibold text-[#18201B]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setView('forgot');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="text-sm font-semibold text-[#004526] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-5 h-5 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-12 pl-11 pr-12 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B] focus:outline-none focus:border-[#004526]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#47524B] hover:text-[#18201B] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {/* 7. One Login button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                <span>Log In</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
