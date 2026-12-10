import React from 'react';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import { Settings, Globe, Shield, Check, Database, Eye } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { user, selectedLanguage, setLanguage, simpleMode, toggleSimpleMode, demoLogin, capabilities } = useAuth();
  const showDemoSwitcher =
    import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_SHORTCUTS === 'true';

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white p-6 rounded-2xl border border-[#C0C9BF]">
        <h2 className="text-xl font-heading font-bold text-[#18201B] flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-[#EAF3E9] text-[#004526]">
            <Settings className="w-5 h-5" />
          </span>
          Platform Settings & Language
        </h2>
        <p className="text-sm text-[#47524B] mt-1.5">
          Manage your preferred language, Simple Mode readability settings, and account connectivity.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6ECE5]">
            <Globe className="w-4 h-4 text-[#004526]" />
            <h3 className="text-base font-bold text-[#18201B]">Regional Language Support</h3>
          </div>
          <p className="text-sm text-[#47524B]">
            Your selected language is saved to your profile and applied across AarogyaSeva.
          </p>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = selectedLanguage === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`min-h-12 p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                    isSelected
                      ? 'bg-[#EAF3E9] border-[#004526] text-[#004526] font-bold'
                      : 'bg-[#F8FAF4] border-[#C0C9BF] text-[#18201B] hover:bg-[#EAF3E9]/50'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{lang.native}</div>
                    <div className="text-xs text-[#47524B]">{lang.name}</div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#004526] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6ECE5]">
            <Eye className="w-4 h-4 text-[#004526]" />
            <h3 className="text-base font-bold text-[#18201B]">Accessibility & Readability</h3>
          </div>
          <p className="text-sm text-[#47524B]">
            Turn on Simple Mode for larger text, extra spacing, and simpler navigation cues.
          </p>
          <button
            type="button"
            onClick={toggleSimpleMode}
            className={`w-full min-h-12 px-4 py-3 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
              simpleMode
                ? 'bg-[#004526] border-[#004526] text-white'
                : 'bg-[#F8FAF4] border-[#C0C9BF] text-[#18201B]'
            }`}
          >
            <span>Simple Mode</span>
            <span>{simpleMode ? 'On' : 'Off'}</span>
          </button>

          {showDemoSwitcher && (
            <div className="pt-3 border-t border-[#E6ECE5] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#47524B]">
                <Shield className="w-3.5 h-3.5" />
                <span>Development Role Switcher</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => demoLogin('patient')}
                  className="min-h-10 px-2 py-1.5 rounded-lg border border-[#C0C9BF] text-xs font-semibold cursor-pointer hover:bg-[#EAF3E9]"
                >
                  Patient
                </button>
                <button
                  type="button"
                  onClick={() => demoLogin('healthcare_worker')}
                  className="min-h-10 px-2 py-1.5 rounded-lg border border-[#C0C9BF] text-xs font-semibold cursor-pointer hover:bg-[#EAF3E9]"
                >
                  ASHA / Staff
                </button>
                <button
                  type="button"
                  onClick={() => demoLogin('admin')}
                  className="min-h-10 px-2 py-1.5 rounded-lg border border-[#C0C9BF] text-xs font-semibold cursor-pointer hover:bg-[#EAF3E9]"
                >
                  Admin
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#C0C9BF] p-6 space-y-3">
        <h3 className="text-base font-bold text-[#18201B] flex items-center gap-2 pb-3 border-b border-[#E6ECE5]">
          <Database className="w-4 h-4 text-[#004526]" />
          <span>System Connection Summary</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-4 bg-[#F8FAF4] rounded-xl border border-[#C0C9BF]">
            <span className="text-[#47524B] block text-xs uppercase font-bold">Active Role</span>
            <span className="font-bold text-[#18201B]">{user?.role}</span>
          </div>
          <div className="p-4 bg-[#F8FAF4] rounded-xl border border-[#C0C9BF]">
            <span className="text-[#47524B] block text-xs uppercase font-bold">Document Storage</span>
            <span className="font-bold text-[#18201B]">
              {(capabilities?.storage_backend || 'local').toUpperCase()}
            </span>
          </div>
          <div className="p-4 bg-[#F8FAF4] rounded-xl border border-[#C0C9BF]">
            <span className="text-[#47524B] block text-xs uppercase font-bold">Application</span>
            <span className="font-bold text-[#18201B]">React + TypeScript + FastAPI</span>
          </div>
        </div>
      </div>
    </div>
  );
};
