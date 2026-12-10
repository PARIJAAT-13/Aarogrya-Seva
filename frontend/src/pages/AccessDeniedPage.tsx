import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AccessDeniedPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, canAccessAdminPortal, canAccessProfessionalPortal, canAccessWorkerPortal } = useAuth();

  const homePath = canAccessAdminPortal
    ? '/admin/dashboard'
    : canAccessProfessionalPortal
      ? '/professional'
      : canAccessWorkerPortal
        ? '/worker'
        : '/patient/dashboard';

  return (
    <div className="min-h-screen bg-[#F8FAF4] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#C0C9BF] rounded-2xl p-6 sm:p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FFDAD6] text-[#BA1A1A] flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-heading text-[#18201B]">Access Denied</h1>
        <p className="text-sm text-[#47524B] mt-2">
          You do not have permission to open the AarogyaSeva Administrator Portal.
        </p>
        {user && (
          <p className="mt-3 inline-block px-3 py-1 rounded-full bg-[#EAF3E9] text-[#004526] text-xs font-semibold">
            Signed in role: {user.role.replace(/_/g, ' ')}
          </p>
        )}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => navigate(homePath, { replace: true })}
            className="w-full min-h-12 rounded-xl bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to My Portal
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/login')}
            className="w-full min-h-11 rounded-xl border border-[#C0C9BF] text-sm font-medium text-[#18201B] hover:bg-[#F8FAF4] flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-[#004526]" />
            Administrator Sign In
          </button>
        </div>
      </div>
    </div>
  );
};
