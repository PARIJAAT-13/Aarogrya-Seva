import React from 'react';
import { Home, FolderOpen, HeartPulse, HeartHandshake, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { normalizeAppLanguage, UI_COPY } from '../utils/uiText';

interface MobileBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export function getNavSectionGroup(tab: string): string {
  if (['documents', 'ai_simplification', 'ai_translation'].includes(tab)) return 'documents';
  if (['health_help', 'ai_symptoms', 'ai_knowledge', 'preview_reminders', 'appointments', 'resources', 'preview_voice'].includes(tab))
    return 'health_help';
  if (tab === 'preview_sevak') return 'preview_sevak';
  if (
    ['profile', 'family_profiles', 'asha_mode', 'settings', 'patients', 'workers', 'users', 'records', 'prescriptions', 'discharge', 'reports', 'content', 'ai_ner'].includes(
      tab
    )
  )
    return 'profile';
  return 'dashboard';
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ activeTab, setActiveTab }) => {
  const { selectedLanguage } = useAuth();
  const lang = normalizeAppLanguage(selectedLanguage);
  const copy = UI_COPY[lang].nav;
  const activeGroup = getNavSectionGroup(activeTab);

  const items = [
    { id: 'dashboard', label: copy.home, icon: Home },
    { id: 'documents', label: copy.documentsMobile, icon: FolderOpen },
    { id: 'health_help', label: copy.healthHelpMobile, icon: HeartPulse },
    { id: 'preview_sevak', label: copy.sevak, icon: HeartHandshake },
    { id: 'profile', label: copy.profile, icon: User },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#C0C9BF]"
    >
      <div className="grid grid-cols-5 max-w-xl mx-auto px-1 py-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeGroup === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-12 flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 cursor-pointer ${
                isActive
                  ? 'bg-[#EAF3E9] text-[#004526] font-bold'
                  : 'text-[#47524B] hover:bg-[#F8FAF4] hover:text-[#18201B] font-medium'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="text-[11px] leading-tight truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
