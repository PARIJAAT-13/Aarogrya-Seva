import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, HeartHandshake, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AshaWorkerPage } from './AshaWorkerPage';

export const WorkerPortalPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-[#FBF7F0] text-[#18201B] flex flex-col">
      <header className="bg-[#004526] text-white border-b border-[#00331C] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#C85A32] flex items-center justify-center">
            <HeartHandshake className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-heading text-lg font-bold">ASHA & Field Worker Workspace</div>
            <div className="text-xs text-[#DCEAD9]">
              {user?.full_name || user?.email} · {user?.facility_or_village || 'Community Outreach'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/patient/dashboard')}
            className="min-h-10 px-3.5 py-2 rounded-xl bg-[#1B5E3A] hover:bg-[#237449] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Patient App</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="min-h-10 px-3.5 py-2 rounded-xl bg-[#7A1E1E] hover:bg-[#932626] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        <AshaWorkerPage
          onNavigateTab={(tab) => navigate(`/patient/${tab}`)}
          onOpenSevak={(q) => navigate('/patient/preview_sevak', { state: { question: q } })}
        />
      </main>
    </div>
  );
};
