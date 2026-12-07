import React from 'react';
import { X, HelpCircle, CheckCircle2, PhoneCall } from 'lucide-react';

interface HelpSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpSupportModal: React.FC<HelpSupportModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18201B]/50"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 border border-[#C0C9BF] max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#C0C9BF]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] text-[#004526] flex items-center justify-center border border-[#C0C9BF]">
              <HelpCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 id="about-modal-title" className="text-xl font-heading text-[#18201B]">
                About AarogyaSeva
              </h2>
              <p className="text-sm text-[#47524B]">Simple health help for rural families</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="min-h-12 px-3 inline-flex items-center gap-1.5 text-base font-medium text-[#18201B] hover:bg-[#EAF3E9] rounded-xl border border-[#C0C9BF] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        <div className="space-y-4 text-base text-[#18201B] leading-relaxed">
          <div className="p-4 bg-[#EAF3E9] rounded-2xl border border-[#C0C9BF]">
            AarogyaSeva helps patients, families, and community health workers read prescriptions, understand lab reports, and explore symptoms in English, हिन्दी, and తెలుగు.
          </div>

          <div className="space-y-2.5">
            <h3 className="text-lg font-heading text-[#18201B] flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#09522F]" aria-hidden="true" />
              <span>What You Can Do Here</span>
            </h3>
            <ul className="space-y-2 text-base text-[#18201B] pl-1">
              <li className="p-3 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF]">
                <strong>My Documents:</strong> Upload photos or PDFs to translate prescriptions and understand lab reports in everyday language.
              </li>
              <li className="p-3 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF]">
                <strong>Health Help:</strong> Learn what common symptoms may mean and browse trusted health guides.
              </li>
              <li className="p-3 rounded-xl bg-[#F8FAF4] border border-[#C0C9BF]">
                <strong>Sevak (Visual Concept Preview):</strong> Preview how a friendly assistant guides users in simple words.
              </li>
            </ul>
          </div>

          <div className="p-4 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3 text-[#542105]">
            <PhoneCall className="w-5 h-5 text-[#703719] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong>Medical Emergency?</strong> Visit your nearest Primary Health Centre (PHC) or dial <strong>108</strong> directly from your phone. This app does not place emergency calls on your behalf.
            </div>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 px-6 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
