import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, HeartPulse, Loader2, Lock } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const AcceptInvitationPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { completeAuthSession } = useAuth();
  const token = params.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('Invitation token is missing from the link.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.acceptInvitation({ token, new_password: password });
      await completeAuthSession(res);
      navigate('/', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Unable to accept invitation. The link may have expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF4] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto">
        <div className="text-center space-y-2 mb-7">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#004526] text-white mx-auto">
            <HeartPulse className="w-7 h-7" />
          </div>
          <p className="text-lg font-heading font-semibold text-[#004526]">AarogyaSeva</p>
          <h1 className="text-2xl font-heading text-[#18201B]">Complete Your Account Setup</h1>
          <p className="text-sm text-[#47524B]">Set a secure password to activate your account.</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-2xl border border-[#C0C9BF] space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-[#FFDAD6] border border-[#BA1A1A]/30 text-[#BA1A1A] text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-[#18201B] mb-1.5">New Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#47524B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full min-h-12 pl-10 pr-11 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#47524B]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#18201B] mb-1.5">Confirm Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full min-h-12 px-3.5 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 py-3 px-5 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
            <span>Activate Account &amp; Sign In</span>
          </button>
        </form>
      </div>
    </div>
  );
};
