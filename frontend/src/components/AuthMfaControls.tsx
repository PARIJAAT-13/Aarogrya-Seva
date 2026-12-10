import React, { useState } from 'react';
import { api } from '../services/api';
import { MfaEnrollResponse, TokenResponse } from '../types';
import { AlertCircle, CheckCircle2, Copy, KeyRound, Loader2, ShieldCheck } from 'lucide-react';

export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+880', label: 'Bangladesh (+880)' },
  { code: '+977', label: 'Nepal (+977)' },
];

interface MfaEnrollmentFlowProps {
  challengeToken?: string;
  onCompleted?: (confirmResponse: TokenResponse & { recovery_codes?: string[] }) => void;
  onCancel?: () => void;
}

export const MfaEnrollmentFlow: React.FC<MfaEnrollmentFlowProps> = ({
  challengeToken,
  onCompleted,
  onCancel,
}) => {
  const [enrollData, setEnrollData] = useState<MfaEnrollResponse | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [pendingAuthRes, setPendingAuthRes] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const handleStartEnroll = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.enrollMfa(challengeToken);
      setEnrollData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not start authenticator setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.confirmMfa({
        code: totpCode.trim(),
        ...(challengeToken ? { mfa_challenge_token: challengeToken } : {}),
      });
      setRecoveryCodes(res.recovery_codes || []);
      setPendingAuthRes(res);
      if (!res.recovery_codes?.length && onCompleted) {
        onCompleted(res);
      }
    } catch (err: any) {
      setError(err?.message || 'Invalid 6-digit authenticator code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecovery = async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked on insecure context
    }
  };

  if (recoveryCodes && recoveryCodes.length > 0) {
    return (
      <div className="space-y-4 rounded-2xl border border-[#C0C9BF] bg-[#F8FAF4] p-5">
        <div className="flex items-start gap-2.5 text-[#09522F]">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="text-lg font-heading font-bold text-[#18201B]">Two-Factor Authentication Enabled</h3>
            <p className="text-sm text-[#47524B]">
              Save these single-use backup recovery codes in a secure place. They cannot be viewed again.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {recoveryCodes.map((code) => (
            <div
              key={code}
              className="px-3 py-2 rounded-xl bg-white border border-[#C0C9BF] font-mono text-sm font-bold text-center text-[#18201B]"
            >
              {code}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2.5 justify-between items-center">
          <button
            type="button"
            onClick={handleCopyRecovery}
            className="min-h-12 px-4 py-2 rounded-xl bg-white border border-[#C0C9BF] hover:bg-[#EAF3E9] text-sm font-semibold text-[#004526] inline-flex items-center gap-2 cursor-pointer"
          >
            <Copy className="w-4 h-4" aria-hidden="true" />
            <span>{copied ? 'Copied!' : 'Copy Recovery Codes'}</span>
          </button>

          {onCompleted && pendingAuthRes && (
            <button
              type="button"
              onClick={() => onCompleted(pendingAuthRes)}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-base font-semibold cursor-pointer"
            >
              I Have Saved My Codes — Continue
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#BA1A1A] shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!enrollData ? (
        <div className="space-y-3">
          <p className="text-sm sm:text-base text-[#47524B]">
            Protect your administrative account with an authenticator app (Google Authenticator, Authy, or Microsoft Authenticator).
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleStartEnroll}
              disabled={loading}
              className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-base font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>Generate Authenticator QR Code</span>
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-12 px-4 py-2.5 rounded-xl bg-white border border-[#C0C9BF] text-base font-semibold text-[#18201B] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleConfirm} className="space-y-4 rounded-2xl border border-[#C0C9BF] bg-[#F8FAF4] p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <img
              src={enrollData.qr_code_data_url}
              alt="TOTP Authenticator QR Code"
              className="w-40 h-40 rounded-xl border border-[#C0C9BF] bg-white p-2 shrink-0"
            />
            <div className="space-y-2 text-sm text-[#18201B]">
              <p className="font-semibold">1. Scan this QR code in your authenticator app.</p>
              <p className="text-[#47524B]">Or enter the setup key manually:</p>
              <div className="px-3 py-2 rounded-xl bg-white border border-[#C0C9BF] font-mono text-xs break-all select-all">
                {enrollData.manual_entry_key}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="mfa-enroll-code" className="block text-sm font-semibold text-[#18201B] mb-1">
              2. Enter the 6-digit code shown in your app
            </label>
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <KeyRound className="w-4 h-4 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="mfa-enroll-code"
                  type="text"
                  inputMode="numeric"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full min-h-12 pl-10 pr-4 py-2 bg-white border border-[#C0C9BF] rounded-xl font-mono text-base tracking-widest"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white text-base font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Verify &amp; Enable MFA</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
