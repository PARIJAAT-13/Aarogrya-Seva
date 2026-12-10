import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import { api } from '../services/api';
import { COUNTRY_CODES, MfaEnrollmentFlow } from '../components/AuthMfaControls';
import {
  HeartPulse,
  Lock,
  Mail,
  User,
  AlertCircle,
  Loader2,
  Shield,
  ShieldCheck,
  Stethoscope,
  Smartphone,
  KeyRound,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { normalizeAppLanguage, UI_COPY } from '../utils/uiText';

export const LoginPage: React.FC = () => {
  const {
    login,
    demoLogin,
    registerPatient,
    registerWorker,
    completeAuthSession,
    pendingMfaChallenge,
    clearMfaChallenge,
    selectedLanguage,
    setLanguage,
  } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);

  const [activeTab, setActiveTab] = useState<'login' | 'register_patient' | 'register_worker'>('login');
  const [loginMethod, setLoginMethod] = useState<'email' | 'email_otp' | 'mobile_otp' | 'recover'>('email');
  const [patientRegMethod, setPatientRegMethod] = useState<'email' | 'mobile_otp'>('email');
  const [authMethods, setAuthMethods] = useState<{
    email_password: boolean;
    email_otp_enabled: boolean;
    sms_otp_enabled: boolean;
    mfa_supported: boolean;
    demo_shortcuts_enabled: boolean;
  } | null>(null);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Mobile OTP Login state
  const [otpCountryCode, setOtpCountryCode] = useState('+91');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMsg, setInfoMsg] = useState('');

  // Account Recovery state
  const [recIdentifier, setRecIdentifier] = useState('');
  const [recCountryCode, setRecCountryCode] = useState('+91');
  const [recPhoneConfirm, setRecPhoneConfirm] = useState('');
  const [recOtpCode, setRecOtpCode] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');
  const [recStep, setRecStep] = useState<'request' | 'confirm'>('request');

  // Admin MFA challenge verification state
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');

  // Patient Register state
  const [pCountryCode, setPCountryCode] = useState('+91');
  const [pRegOtpSent, setPRegOtpSent] = useState(false);
  const [pRegOtpCode, setPRegOtpCode] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pPassword, setPPassword] = useState('');
  const [pFullName, setPFullName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pDob, setPDob] = useState('1990-01-01');
  const [pGender, setPGender] = useState('Male');
  const [pVillage, setPVillage] = useState('Rampur');
  const [pDistrict, setPDistrict] = useState('Sitapur');
  const [pState, setPState] = useState('Uttar Pradesh');
  const [pLanguage, setPLanguage] = useState('Hindi');

  // Worker Register state
  const [wEmail, setWEmail] = useState('');
  const [wPassword, setWPassword] = useState('');
  const [wFullName, setWFullName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wQual, setWQual] = useState('MBBS');
  const [wFacility, setWFacility] = useState('Primary Health Centre (PHC) Rampur');
  const [wDesignation, setWDesignation] = useState('Medical Officer');
  const [wLanguage, setWLanguage] = useState('Hindi');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    api.getAuthMethods().then(setAuthMethods).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (phone: string, cc: string, purpose: 'login' | 'register', isResend = false) => {
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      const fn = isResend ? api.resendOtp : api.requestOtp;
      const res = await fn({ phone_number: phone.trim(), country_code: cc, purpose });
      setResendCooldown(res.resend_cooldown_seconds || 60);
      setInfoMsg(res.message || 'Verification code sent to your mobile number.');
      if (purpose === 'login') setOtpSent(true);
      if (purpose === 'register') setPRegOtpSent(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not send OTP verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);
    try {
      const res = await api.otpLogin({
        phone_number: otpPhone.trim(),
        country_code: otpCountryCode,
        otp_code: otpCode.trim(),
      });
      await completeAuthSession(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Invalid or expired verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoveryRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    try {
      const res = await api.requestRecovery({
        identifier: recIdentifier.trim(),
        country_code: recCountryCode,
      });
      setInfoMsg(res.message);
      if (!recIdentifier.includes('@')) {
        setRecPhoneConfirm(recIdentifier.trim());
      }
      setRecStep('confirm');
      setResendCooldown(60);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not start account recovery.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoveryConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);
    try {
      const res = await api.confirmRecovery({
        phone_number: recPhoneConfirm.trim(),
        country_code: recCountryCode,
        otp_code: recOtpCode.trim(),
        new_password: recNewPassword,
      });
      await completeAuthSession(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Account recovery verification failed.');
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
      setErrorMsg(err.message || 'Invalid authenticator or recovery code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async (role: 'admin' | 'healthcare_worker' | 'asha_worker' | 'patient') => {
    setErrorMsg('');
    setIsLoading(true);
    try {
      await demoLogin(role);
    } catch (err: any) {
      setErrorMsg(err.message || 'Sign in failed. Check backend connection.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);
    try {
      await login(loginEmail.trim().toLowerCase(), loginPassword);
    } catch (err: any) {
      setErrorMsg(err.message || 'Please check your email and password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePatientRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);
    try {
      if (patientRegMethod === 'mobile_otp') {
        const res = await api.registerMobile({
          phone_number: pPhone.trim(),
          country_code: pCountryCode,
          otp_code: pRegOtpCode.trim(),
          full_name: pFullName.trim(),
          date_of_birth: pDob,
          gender: pGender,
          village: pVillage.trim(),
          district: pDistrict.trim(),
          state: pState.trim(),
          preferred_language: pLanguage,
          email: pEmail.trim() || undefined,
          password: pPassword || undefined,
        });
        await completeAuthSession(res);
      } else {
        await registerPatient({
          email: pEmail.trim(),
          password: pPassword,
          full_name: pFullName.trim(),
          phone_number: pPhone.trim(),
          date_of_birth: pDob,
          gender: pGender,
          village: pVillage.trim(),
          district: pDistrict.trim(),
          state: pState.trim(),
          preferred_language: pLanguage,
        });
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleWorkerRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);
    try {
      await registerWorker({
        email: wEmail.trim(),
        password: wPassword,
        full_name: wFullName.trim(),
        phone_number: wPhone.trim(),
        qualification: wQual.trim(),
        healthcare_facility: wFacility.trim(),
        designation: wDesignation.trim(),
        preferred_language: wLanguage,
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF7F0] flex flex-col justify-center px-4 py-8 sm:px-6">
      {/* Top 8-Language Pill Selector (Wraps cleanly on narrow phones) */}
      <div className="max-w-xl w-full mx-auto mb-6 flex justify-center">
        <div
          role="group"
          aria-label="Choose language"
          className="flex flex-wrap justify-center gap-1.5 rounded-2xl bg-white border border-[#D6CFC2] p-2 shadow-sm"
        >
          {SUPPORTED_LANGUAGES.map((l) => {
            const active = appLang === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => setLanguage(l.code)}
                aria-pressed={active}
                className={`min-h-12 px-3.5 py-2 rounded-xl text-sm sm:text-base font-semibold cursor-pointer ${
                  active ? 'bg-[#004526] text-white' : 'text-[#18201B] hover:bg-[#EAF3E9]'
                }`}
              >
                {l.native}
              </button>
            );
          })}
        </div>
      </div>

      {/* Brand Header */}
      <div className="max-w-md w-full mx-auto text-center space-y-2 mb-6">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#004526] text-white mx-auto shadow-sm">
          <HeartPulse className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-heading text-[#18201B]">AarogyaSeva</h1>
        <p className="text-base text-[#47524B]">
          {UI_COPY[appLang].home.subtitle}
        </p>
      </div>

      <div className="max-w-xl w-full mx-auto bg-white p-6 sm:p-8 rounded-2xl border border-[#C0C9BF] space-y-6">
        {pendingMfaChallenge ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center shrink-0 text-[#004526]">
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-heading text-[#18201B]">
                  {pendingMfaChallenge.enrollmentRequired
                    ? 'Administrator Two-Factor Setup Required'
                    : 'Administrator Two-Factor Verification'}
                </h2>
                <p className="text-sm text-[#47524B]">
                  Account: <strong>{pendingMfaChallenge.user.email}</strong> ({pendingMfaChallenge.user.role})
                </p>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] text-base text-[#18201B] flex items-center gap-2.5"
              >
                <AlertCircle className="w-5 h-5 shrink-0 text-[#BA1A1A]" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {pendingMfaChallenge.enrollmentRequired ? (
              <MfaEnrollmentFlow
                challengeToken={pendingMfaChallenge.token}
                onCompleted={async (res) => {
                  if (res.access_token && res.user) {
                    await completeAuthSession({
                      access_token: res.access_token,
                      refresh_token: res.refresh_token,
                      token_type: res.token_type || 'bearer',
                      user: res.user,
                    });
                  }
                }}
                onCancel={() => {
                  clearMfaChallenge();
                  setErrorMsg('');
                }}
              />
            ) : (
              <form onSubmit={handleMfaVerifySubmit} className="space-y-4">
                <div>
                  <label htmlFor="mfa-code-input" className="block font-semibold text-[#18201B] mb-1.5">
                    6-Digit Authenticator Code or Backup Recovery Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-5 h-5 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      id="mfa-code-input"
                      type="text"
                      required
                      value={mfaVerifyCode}
                      onChange={(e) => setMfaVerifyCode(e.target.value)}
                      placeholder="123456 or A1B2-C3D4"
                      className="w-full min-h-12 pl-11 pr-4 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono text-base tracking-wider text-[#18201B]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="flex-1 min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                    <span>Verify &amp; Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearMfaChallenge();
                      setMfaVerifyCode('');
                      setErrorMsg('');
                    }}
                    className="min-h-12 px-4 py-2.5 bg-white border border-[#C0C9BF] hover:bg-[#F8FAF4] text-[#18201B] font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <>
        {/* Quick Access Buttons (development/testing only — hidden in production) */}
        {authMethods?.demo_shortcuts_enabled && (
        <div className="p-4 bg-[#F8FAF4] rounded-2xl border border-[#C0C9BF] space-y-3">
          <div className="text-sm font-semibold text-[#18201B]">
            Quick Sign-In for Testing
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => handleDemoLogin('patient')}
              disabled={isLoading}
              className="min-h-12 px-3 py-2.5 bg-[#EAF3E9] hover:bg-[#DCEAD9] border border-[#C0C9BF] rounded-xl text-base font-semibold text-[#004526] flex items-center justify-center gap-2 cursor-pointer"
            >
              <User className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Patient</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('asha_worker')}
              disabled={isLoading}
              className="min-h-12 px-3 py-2.5 bg-[#FFEDE6] hover:bg-[#FFE0D4] border border-[#FDAB84] rounded-xl text-base font-semibold text-[#542105] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Stethoscope className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ASHA Worker</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('healthcare_worker')}
              disabled={isLoading}
              className="min-h-12 px-3 py-2.5 bg-[#FFEDE6] hover:bg-[#FFE0D4] border border-[#FDAB84] rounded-xl text-base font-semibold text-[#542105] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Stethoscope className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Doctor</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('admin')}
              disabled={isLoading}
              className="min-h-12 px-3 py-2.5 bg-[#004526] hover:bg-[#1B5E3A] rounded-xl text-base font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Admin</span>
            </button>
          </div>
        </div>
        )}

        {/* Form Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-[#F8FAF4] p-1 rounded-xl border border-[#C0C9BF]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setErrorMsg('');
            }}
            className={`min-h-12 px-2 py-2 text-base font-semibold rounded-xl cursor-pointer ${
              activeTab === 'login' ? 'bg-[#004526] text-white' : 'text-[#18201B] hover:bg-[#EAF3E9]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register_patient');
              setErrorMsg('');
            }}
            className={`min-h-12 px-2 py-2 text-base font-semibold rounded-xl cursor-pointer ${
              activeTab === 'register_patient'
                ? 'bg-[#004526] text-white'
                : 'text-[#18201B] hover:bg-[#EAF3E9]'
            }`}
          >
            New Patient
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register_worker');
              setErrorMsg('');
            }}
            className={`min-h-12 px-2 py-2 text-base font-semibold rounded-xl cursor-pointer ${
              activeTab === 'register_worker'
                ? 'bg-[#004526] text-white'
                : 'text-[#18201B] hover:bg-[#EAF3E9]'
            }`}
          >
            Clinic Staff
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] text-base text-[#18201B] flex items-center gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-[#BA1A1A]" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div
            role="status"
            className="p-4 rounded-2xl bg-[#EAF3E9] border border-[#C0C9BF] text-base text-[#09522F] flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{infoMsg}</span>
          </div>
        )}

        {/* TAB 1: LOGIN FORM (Email + Mobile OTP + Recovery) */}
        {activeTab === 'login' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#F8FAF4] p-1 rounded-xl border border-[#C0C9BF] text-sm">
              <button
                type="button"
                onClick={() => {
                  setLoginMethod('email');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`min-h-11 px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  loginMethod === 'email' ? 'bg-white border border-[#C0C9BF] text-[#004526]' : 'text-[#47524B]'
                }`}
              >
                Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMethod('email_otp');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`min-h-11 px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  loginMethod === 'email_otp' ? 'bg-white border border-[#C0C9BF] text-[#004526]' : 'text-[#47524B]'
                }`}
              >
                Email OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMethod('mobile_otp');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`min-h-11 px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  loginMethod === 'mobile_otp' ? 'bg-white border border-[#C0C9BF] text-[#004526]' : 'text-[#47524B]'
                }`}
              >
                Mobile OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMethod('recover');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`min-h-11 px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  loginMethod === 'recover' ? 'bg-white border border-[#C0C9BF] text-[#004526]' : 'text-[#47524B]'
                }`}
              >
                Recover Access
              </button>
            </div>

            {loginMethod === 'email' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4 text-base">
                <div>
                  <label htmlFor="login-email" className="block font-semibold text-[#18201B] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-5 h-5 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full min-h-12 pl-11 pr-4 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block font-semibold text-[#18201B] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-12 pl-11 pr-4 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                  <span>Sign In to AarogyaSeva</span>
                </button>
              </form>
            )}

            {loginMethod === 'email_otp' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg('');
                  setInfoMsg('');
                  setIsLoading(true);
                  try {
                    if (!emailOtpSent) {
                      const res = await api.requestEmailOtp({ email: loginEmail.trim(), purpose: 'login_email' });
                      setEmailOtpSent(true);
                      setResendCooldown(res.resend_cooldown_seconds || 60);
                      setInfoMsg(res.message);
                    } else {
                      const res = await api.verifyEmailOtp({
                        email: loginEmail.trim(),
                        purpose: 'login_email',
                        otp_code: emailOtpCode.trim(),
                      });
                      await completeAuthSession(res);
                    }
                  } catch (err: any) {
                    setErrorMsg(err?.message || 'Email OTP sign-in failed.');
                  } finally {
                    setIsLoading(false);
                  }
                }}
                className="space-y-4 text-base"
              >
                {authMethods && !authMethods.email_otp_enabled && (
                  <div className="p-3.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-sm text-[#542105]">
                    Email OTP requires free SMTP configuration (`SMTP_PROVIDER=smtp`) on the backend. Password sign-in and Authenticator MFA are active.
                  </div>
                )}
                <div>
                  <label htmlFor="email-otp-addr" className="block font-semibold text-[#18201B] mb-1.5">
                    Registered Email Address
                  </label>
                  <input
                    id="email-otp-addr"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-12 px-4 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                  />
                </div>
                {emailOtpSent && (
                  <div>
                    <label htmlFor="email-otp-code" className="block font-semibold text-[#18201B] mb-1.5">
                      6-Digit Email Code
                    </label>
                    <input
                      id="email-otp-code"
                      type="text"
                      required
                      maxLength={6}
                      value={emailOtpCode}
                      onChange={(e) => setEmailOtpCode(e.target.value)}
                      placeholder="123456"
                      className="w-full min-h-12 px-4 py-2.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono text-lg tracking-widest"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={isLoading || (authMethods ? !authMethods.email_otp_enabled : false)}
                  className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {emailOtpSent ? 'Verify Code & Sign In' : 'Send 6-Digit Email Code'}
                </button>
              </form>
            )}

            {loginMethod === 'mobile_otp' && (
              <form onSubmit={handleOtpLoginSubmit} className="space-y-4 text-base">
                {authMethods && !authMethods.sms_otp_enabled && (
                  <div className="p-3.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-sm text-[#542105]">
                    <strong>SMS OTP Unavailable ($0 Mode):</strong> No paid SMS gateway is configured on this deployment. Please sign in with <strong>Email &amp; Password</strong>, <strong>Email OTP</strong>, or <strong>Authenticator MFA</strong>.
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="otp-country" className="block font-semibold text-[#18201B] mb-1">
                      Country
                    </label>
                    <select
                      id="otp-country"
                      value={otpCountryCode}
                      onChange={(e) => setOtpCountryCode(e.target.value)}
                      className="w-full min-h-12 px-3 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="otp-phone" className="block font-semibold text-[#18201B] mb-1">
                      Mobile Number
                    </label>
                    <div className="relative">
                      <Smartphone className="w-5 h-5 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="otp-phone"
                        type="tel"
                        required
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full min-h-12 pl-11 pr-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
                      />
                    </div>
                  </div>
                </div>

                {!otpSent ? (
                  <button
                    type="button"
                    disabled={isLoading || !otpPhone.trim()}
                    onClick={() => handleRequestOtp(otpPhone, otpCountryCode, 'login', false)}
                    className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                    <span>Send 6-Digit OTP</span>
                  </button>
                ) : (
                  <>
                    <div>
                      <label htmlFor="otp-code" className="block font-semibold text-[#18201B] mb-1">
                        Enter 6-Digit Verification Code
                      </label>
                      <input
                        id="otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="000000"
                        className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono text-lg tracking-widest text-[#18201B]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="submit"
                        disabled={isLoading}
                        className="flex-1 min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                        <span>Verify &amp; Sign In</span>
                      </button>
                      <button
                        type="button"
                        disabled={isLoading || resendCooldown > 0}
                        onClick={() => handleRequestOtp(otpPhone, otpCountryCode, 'login', true)}
                        className="min-h-12 px-4 py-2 bg-white border border-[#C0C9BF] hover:bg-[#EAF3E9] text-[#004526] font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend OTP'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            {loginMethod === 'recover' && (
              recStep === 'request' ? (
                <form onSubmit={handleRecoveryRequest} className="space-y-4 text-base">
                  <p className="text-sm text-[#47524B]">
                    Enter your registered email or verified mobile number to receive a recovery OTP and reset your password.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="rec-cc" className="block font-semibold text-[#18201B] mb-1">Country</label>
                      <select
                        id="rec-cc"
                        value={recCountryCode}
                        onChange={(e) => setRecCountryCode(e.target.value)}
                        className="w-full min-h-12 px-3 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="rec-ident" className="block font-semibold text-[#18201B] mb-1">
                        Email or Verified Mobile Number
                      </label>
                      <input
                        id="rec-ident"
                        type="text"
                        required
                        value={recIdentifier}
                        onChange={(e) => setRecIdentifier(e.target.value)}
                        placeholder="9876543210 or name@example.com"
                        className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
                    <span>Send Recovery Code</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRecoveryConfirm} className="space-y-4 text-base">
                  <div>
                    <label htmlFor="rec-phone-confirm" className="block font-semibold text-[#18201B] mb-1">
                      Verified Mobile Number
                    </label>
                    <input
                      id="rec-phone-confirm"
                      type="tel"
                      required
                      value={recPhoneConfirm}
                      onChange={(e) => setRecPhoneConfirm(e.target.value)}
                      placeholder="Enter your verified mobile number"
                      className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rec-otp" className="block font-semibold text-[#18201B] mb-1">
                        6-Digit Recovery OTP
                      </label>
                      <input
                        id="rec-otp"
                        type="text"
                        inputMode="numeric"
                        required
                        value={recOtpCode}
                        onChange={(e) => setRecOtpCode(e.target.value)}
                        placeholder="000000"
                        className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl font-mono tracking-widest"
                      />
                    </div>
                    <div>
                      <label htmlFor="rec-new-pass" className="block font-semibold text-[#18201B] mb-1">
                        New Password (min 8 chars)
                      </label>
                      <input
                        id="rec-new-pass"
                        type="password"
                        required
                        minLength={8}
                        value={recNewPassword}
                        onChange={(e) => setRecNewPassword(e.target.value)}
                        className="w-full min-h-12 px-4 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="flex-1 min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
                      <span>Reset Password &amp; Sign In</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecStep('request')}
                      className="min-h-12 px-4 py-2 bg-white border border-[#C0C9BF] rounded-xl font-semibold text-[#18201B] cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </form>
              )
            )}
          </div>
        )}

        {/* TAB 2: PATIENT REGISTER (Email OR Mobile OTP) */}
        {activeTab === 'register_patient' && (
          <form onSubmit={handlePatientRegisterSubmit} className="space-y-4 text-base">
            <div className="grid grid-cols-2 gap-1.5 bg-[#F8FAF4] p-1 rounded-xl border border-[#C0C9BF] text-sm">
              <button
                type="button"
                onClick={() => {
                  setPatientRegMethod('email');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`min-h-11 px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  patientRegMethod === 'email' ? 'bg-white border border-[#C0C9BF] text-[#004526]' : 'text-[#47524B]'
                }`}
              >
                Register with Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setPatientRegMethod('mobile_otp');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`min-h-11 px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  patientRegMethod === 'mobile_otp' ? 'bg-white border border-[#C0C9BF] text-[#004526]' : 'text-[#47524B]'
                }`}
              >
                Register with Mobile OTP
              </button>
            </div>

            {patientRegMethod === 'mobile_otp' && (
              <div className="p-4 rounded-2xl bg-[#F8FAF4] border border-[#C0C9BF] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-sm font-semibold text-[#18201B] mb-1">Country</label>
                    <select
                      value={pCountryCode}
                      onChange={(e) => setPCountryCode(e.target.value)}
                      className="w-full min-h-12 px-3 py-2 bg-white border border-[#C0C9BF] rounded-xl"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-semibold text-[#18201B] mb-1">Mobile Number *</label>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        required
                        value={pPhone}
                        onChange={(e) => setPPhone(e.target.value)}
                        placeholder="9876543210"
                        className="flex-1 min-h-12 px-3.5 py-2 bg-white border border-[#C0C9BF] rounded-xl"
                      />
                      <button
                        type="button"
                        disabled={isLoading || !pPhone.trim() || (pRegOtpSent && resendCooldown > 0)}
                        onClick={() => handleRequestOtp(pPhone, pCountryCode, 'register', pRegOtpSent)}
                        className="min-h-12 px-3.5 py-2 bg-[#004526] text-white text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {pRegOtpSent ? (resendCooldown > 0 ? `${resendCooldown}s` : 'Resend') : 'Send OTP'}
                      </button>
                    </div>
                  </div>
                </div>
                {pRegOtpSent && (
                  <div>
                    <label className="block text-sm font-semibold text-[#18201B] mb-1">6-Digit OTP Code *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={pRegOtpCode}
                      onChange={(e) => setPRegOtpCode(e.target.value)}
                      placeholder="Enter OTP received on SMS"
                      className="w-full min-h-12 px-3.5 py-2 bg-white border border-[#C0C9BF] rounded-xl font-mono tracking-widest"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={pFullName}
                  onChange={(e) => setPFullName(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              {patientRegMethod === 'email' && (
                <div>
                  <label className="block font-semibold text-[#18201B] mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">
                  Email {patientRegMethod === 'email' ? '*' : '(Optional)'}
                </label>
                <input
                  type="email"
                  required={patientRegMethod === 'email'}
                  value={pEmail}
                  onChange={(e) => setPEmail(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">
                  Password {patientRegMethod === 'email' ? '*' : '(Optional)'}
                </label>
                <input
                  type="password"
                  required={patientRegMethod === 'email'}
                  minLength={6}
                  value={pPassword}
                  onChange={(e) => setPPassword(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={pDob}
                  onChange={(e) => setPDob(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Gender</label>
                <select
                  value={pGender}
                  onChange={(e) => setPGender(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Village</label>
                <input
                  type="text"
                  value={pVillage}
                  onChange={(e) => setPVillage(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">District</label>
                <input
                  type="text"
                  value={pDistrict}
                  onChange={(e) => setPDistrict(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">State</label>
                <input
                  type="text"
                  value={pState}
                  onChange={(e) => setPState(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Preferred Language</label>
                <select
                  value={pLanguage}
                  onChange={(e) => setPLanguage(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.native} ({l.name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              <span>Create Patient Account</span>
            </button>
          </form>
        )}

        {/* TAB 3: WORKER REGISTER */}
        {activeTab === 'register_worker' && (
          <form onSubmit={handleWorkerRegisterSubmit} className="space-y-4 text-base">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={wFullName}
                  onChange={(e) => setWFullName(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Phone Number *</label>
                <input
                  type="text"
                  required
                  value={wPhone}
                  onChange={(e) => setWPhone(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={wEmail}
                  onChange={(e) => setWEmail(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={wPassword}
                  onChange={(e) => setWPassword(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Qualification</label>
                <input
                  type="text"
                  value={wQual}
                  onChange={(e) => setWQual(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Health Centre</label>
                <input
                  type="text"
                  value={wFacility}
                  onChange={(e) => setWFacility(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Role / Designation</label>
                <input
                  type="text"
                  value={wDesignation}
                  onChange={(e) => setWDesignation(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Preferred Language</label>
                <select
                  value={wLanguage}
                  onChange={(e) => setWLanguage(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.native} ({l.name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoading && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              <span>Register Health Worker</span>
            </button>
          </form>
        )}
          </>
        )}
      </div>

      {/* Clearly visible Admin Portal entry without exposing privileged actions */}
      <div className="max-w-md w-full mx-auto mt-5 text-center">
        <Link
          to="/admin/login"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#C0C9BF] text-sm font-semibold text-[#004526] hover:bg-[#EAF3E9]"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Admin Portal Sign In</span>
        </Link>
      </div>
    </div>
  );
};
