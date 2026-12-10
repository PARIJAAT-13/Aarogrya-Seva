import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  LogOut,
  Stethoscope,
  Users,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { MedicalDocument, MedicalRecord, Patient } from '../types';

export const ProfessionalPortalPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [pRes, dRes, rRes] = await Promise.all([
          api.listPatients().catch(() => ({ items: [] })),
          api.listDocuments().catch(() => []),
          api.listMedicalRecords().catch(() => []),
        ]);
        if (!active) return;
        setPatients(pRes?.items || []);
        setDocuments(dRes || []);
        setRecords(rRes || []);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAF4] text-[#18201B] flex flex-col">
      <header className="bg-[#004526] text-white border-b border-[#00331C] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#C85A32] flex items-center justify-center">
            <Stethoscope className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-heading text-lg font-bold">Healthcare Professional Portal</div>
            <div className="text-xs text-[#DCEAD9]">
              {user?.full_name || user?.email} · {user?.facility_or_village || 'Clinical Care'}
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
            <span>Main App</span>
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="p-4 rounded-2xl bg-[#FFEDE6] border border-[#FDAB84] text-sm text-[#542105]">
          Only patients with active granted consent assignments appear in your clinical workspace. AarogyaSeva supports clinical review and does not replace professional clinical judgement.
        </div>

        {loading ? (
          <div className="bg-white border border-[#C0C9BF] rounded-2xl p-10 flex items-center justify-center gap-2 text-[#47524B]">
            <Loader2 className="w-5 h-5 animate-spin text-[#004526]" />
            <span>Loading consented clinical records...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#004526]">
                <Users className="w-4 h-4" />
                <span>Consented Patients ({patients.length})</span>
              </div>
              <div className="divide-y divide-[#E6ECE5] text-sm">
                {patients.slice(0, 6).map((p) => (
                  <div key={p.id} className="py-2">
                    <div className="font-semibold">{p.full_name}</div>
                    <div className="text-xs text-[#47524B]">{p.village}, {p.district}</div>
                  </div>
                ))}
                {patients.length === 0 && <div className="text-xs text-[#47524B] py-2">No assigned patients yet.</div>}
              </div>
            </div>

            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#004526]">
                <FileText className="w-4 h-4" />
                <span>Uploaded Documents ({documents.length})</span>
              </div>
              <div className="divide-y divide-[#E6ECE5] text-sm">
                {documents.slice(0, 6).map((d) => (
                  <div key={d.id} className="py-2">
                    <div className="font-semibold truncate">{d.title}</div>
                    <div className="text-xs text-[#47524B]">{d.patient_name} · {d.document_type}</div>
                  </div>
                ))}
                {documents.length === 0 && <div className="text-xs text-[#47524B] py-2">No consented documents yet.</div>}
              </div>
            </div>

            <div className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#004526]">
                <ClipboardList className="w-4 h-4" />
                <span>Consultation Records ({records.length})</span>
              </div>
              <div className="divide-y divide-[#E6ECE5] text-sm">
                {records.slice(0, 6).map((r) => (
                  <div key={r.id} className="py-2">
                    <div className="font-semibold truncate">{r.diagnosis_summary}</div>
                    <div className="text-xs text-[#47524B]">{r.patient_name} · {r.record_date}</div>
                  </div>
                ))}
                {records.length === 0 && <div className="text-xs text-[#47524B] py-2">No clinical records yet.</div>}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
