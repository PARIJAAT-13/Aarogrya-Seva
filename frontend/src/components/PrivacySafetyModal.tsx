import React from 'react';
import { X, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';

interface PrivacySafetyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacySafetyModal: React.FC<PrivacySafetyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18201B]/50"
    >
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 border border-[#C0C9BF] max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#C0C9BF]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#EAF3E9] text-[#004526] flex items-center justify-center border border-[#C0C9BF]">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 id="privacy-modal-title" className="text-xl font-heading text-[#18201B]">
                Privacy &amp; Safety
              </h2>
              <p className="text-sm text-[#47524B]">How we keep your health information safe</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and safety dialog"
            className="min-h-12 px-3 inline-flex items-center gap-1.5 text-base font-medium text-[#18201B] hover:bg-[#EAF3E9] rounded-xl border border-[#C0C9BF] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        <div className="space-y-4 text-base text-[#18201B] leading-relaxed">
          <div className="p-4 bg-[#EAF3E9] border border-[#C0C9BF] rounded-2xl flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#09522F] shrink-0 mt-1" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#09522F]">Your Records Stay Private</p>
              <p className="text-[#18201B] mt-1">
                Only you and authorized health workers at your clinic can view the medical papers and reports you upload.
              </p>
            </div>
          </div>

          <div className="p-4 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#703719] shrink-0 mt-1" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#542105]">Not a Medical Diagnosis</p>
              <p className="text-[#542105] mt-1">
                This explanation is for general understanding and does not replace a doctor or health worker. Always confirm medicine doses with your doctor or ASHA worker.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 px-6 py-3 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};
