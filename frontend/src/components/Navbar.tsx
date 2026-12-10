import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, SUPPORTED_LANGUAGES } from '../context/AuthContext';
import {
  HeartPulse,
  Home,
  FolderOpen,
  HeartHandshake,
  User as UserIcon,
  Globe,
  Check,
  ChevronDown,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { normalizeAppLanguage, UI_COPY } from '../utils/uiText';
import { getNavSectionGroup } from './MobileBottomNav';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab }) => {
  const navigate = useNavigate();
  const {
    selectedLanguage,
    setLanguage,
    canAccessAdminPortal,
    canAccessProfessionalPortal,
    canAccessWorkerPortal,
  } = useAuth();
  const lang = normalizeAppLanguage(selectedLanguage);
  const navCopy = UI_COPY[lang].nav;
  const activeGroup = getNavSectionGroup(activeTab);

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentLangOption =
    SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0];

  const navLinks = [
    { id: 'dashboard', label: navCopy.home, icon: Home },
    { id: 'documents', label: navCopy.documentsDesktop, icon: FolderOpen },
    { id: 'health_help', label: navCopy.healthHelpDesktop, icon: HeartPulse },
    { id: 'preview_sevak', label: navCopy.sevak, icon: HeartHandshake },
    { id: 'profile', label: navCopy.profile, icon: UserIcon },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#004526] text-white border-b border-[#00331C] shadow-sm">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 min-h-[68px] py-2 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Brand Logo + Name */}
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className="min-h-12 flex items-center gap-2.5 px-1.5 rounded-xl hover:bg-[#1B5E3A] cursor-pointer shrink-0"
          aria-label="AarogyaSeva Home"
        >
          <div className="w-10 h-10 rounded-xl bg-[#C85A32] text-white flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="text-left leading-tight">
            <span className="font-heading text-lg sm:text-xl text-white tracking-tight block">
              AarogyaSeva
            </span>
            <span className="hidden sm:block text-[11px] text-[#DCEAD9] font-medium">
              Community Health Companion
            </span>
          </div>
        </button>

        {/* Center: 5 Clean Main Destinations (Desktop) */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = activeGroup === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-12 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-base whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#C85A32] text-white font-bold shadow-sm'
                    : 'text-[#F8FAF4] hover:bg-[#1B5E3A] font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Optional Portal Switcher (Authorized Roles Only) + 8-Language Selector */}
        <div className="flex items-center gap-2 shrink-0">
          {canAccessAdminPortal && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="hidden md:inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1B5E3A] hover:bg-[#237449] text-white text-xs font-bold border border-[#3F8E62] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin Portal</span>
            </button>
          )}
          {!canAccessAdminPortal && canAccessProfessionalPortal && (
            <button
              type="button"
              onClick={() => navigate('/professional')}
              className="hidden md:inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1B5E3A] hover:bg-[#237449] text-white text-xs font-bold border border-[#3F8E62] cursor-pointer"
            >
              <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Doctor Portal</span>
            </button>
          )}
          {!canAccessAdminPortal && !canAccessProfessionalPortal && canAccessWorkerPortal && (
            <button
              type="button"
              onClick={() => navigate('/worker')}
              className="hidden md:inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1B5E3A] hover:bg-[#237449] text-white text-xs font-bold border border-[#3F8E62] cursor-pointer"
            >
              <HeartHandshake className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ASHA Portal</span>
            </button>
          )}

          <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setLangMenuOpen((v) => !v)}
            aria-expanded={langMenuOpen}
            aria-haspopup="listbox"
            aria-label={`Choose language (Current: ${currentLangOption.name})`}
            className="min-h-12 inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full bg-[#FBF7F0] hover:bg-[#EAF3E9] text-[#004526] font-bold text-sm sm:text-base border border-[#C0C9BF] cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#C85A32] shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[96px] sm:max-w-none">{currentLangOption.native}</span>
            <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          {langMenuOpen && (
            <div
              role="listbox"
              aria-label="Supported languages"
              className="absolute right-0 mt-2 w-72 sm:w-80 bg-white border border-[#C0C9BF] rounded-2xl shadow-lg p-3 z-50 text-[#18201B]"
            >
              <div className="px-2 pb-2 mb-2 border-b border-[#E6ECE5] text-xs font-bold uppercase tracking-wide text-[#47524B]">
                Select Language (8 Languages)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SUPPORTED_LANGUAGES.map((l) => {
                  const active = lang === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setLanguage(l.code);
                        setLangMenuOpen(false);
                      }}
                      className={`min-h-12 px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-[#EAF3E9] border-[#004526] text-[#004526] font-bold'
                          : 'bg-[#FBF7F0] border-[#D6CFC2] text-[#18201B] hover:bg-[#EAF3E9]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-base leading-snug truncate">{l.native}</span>
                        <span className="block text-xs text-[#47524B]">{l.name}</span>
                      </div>
                      {active && <Check className="w-4 h-4 text-[#004526] shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </header>
  );
};
