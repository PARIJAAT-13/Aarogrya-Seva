import React from 'react';
import { ShieldCheck, Info, PhoneCall } from 'lucide-react';

interface FooterProps {
  onOpenAbout: () => void;
  onOpenPrivacy: () => void;
  onNavigateTab: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenAbout,
  onOpenPrivacy,
  onNavigateTab,
}) => {
  return (
    <footer className="bg-white border-t border-[#C0C9BF] mt-10 mb-16 lg:mb-0">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-center sm:text-left">
          <p className="font-heading text-base text-[#18201B]">AarogyaSeva</p>
          <p className="text-sm text-[#47524B]">
            Simple health support in English, हिन्दी, and తెలుగు.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenAbout}
            className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
          >
            <Info className="w-4 h-4 text-[#004526]" aria-hidden="true" />
            <span>About AarogyaSeva</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrivacy}
            className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#004526]" aria-hidden="true" />
            <span>Privacy &amp; Safety</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('health_help')}
            className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-medium text-[#542105] bg-[#FFEDE6] hover:bg-[#FFE0D4] border border-[#FDAB84] rounded-xl cursor-pointer"
          >
            <PhoneCall className="w-4 h-4 text-[#703719]" aria-hidden="true" />
            <span>Helpline Info: 108</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
