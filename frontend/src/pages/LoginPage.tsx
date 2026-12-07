import React, { useState } from 'react';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import {
  HeartPulse,
  Lock,
  Mail,
  User,
  AlertCircle,
  Loader2,
  Shield,
  Stethoscope,
} from 'lucide-react';
import { normalizeAppLanguage, UI_COPY } from '../utils/uiText';

export const LoginPage: React.FC = () => {
  const { login, demoLogin, registerPatient, registerWorker, selectedLanguage, setLanguage } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);

  const [activeTab, setActiveTab] = useState<'login' | 'register_patient' | 'register_worker'>('login');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Patient Register state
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
        {/* Quick Access Buttons */}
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

        {/* TAB 1: LOGIN FORM */}
        {activeTab === 'login' && (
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

        {/* TAB 2: PATIENT REGISTER */}
        {activeTab === 'register_patient' && (
          <form onSubmit={handlePatientRegisterSubmit} className="space-y-4 text-base">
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
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={pEmail}
                  onChange={(e) => setPEmail(e.target.value)}
                  className="w-full min-h-12 px-3.5 py-2 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Password *</label>
                <input
                  type="password"
                  required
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
      </div>
    </div>
  );
};
