import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { normalizeAppLanguage, PATIENT_HUB_COPY } from '../../utils/uiText';
import { AlertCircle, ArrowLeftRight, CheckCircle2, FileSpreadsheet, Loader2 } from 'lucide-react';

export const ReportComparisonPage: React.FC = () => {
  const { activeFamilyMember, selectedLanguage } = useAuth();
  const hubCopy = PATIENT_HUB_COPY[normalizeAppLanguage(selectedLanguage)];
  const [reports, setReports] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [rawText, setRawText] = useState('');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [reportAId, setReportAId] = useState<string>('');
  const [reportBId, setReportBId] = useState<string>('');
  const [comparison, setComparison] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [err, setErr] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [rRes, dRes] = await Promise.all([
        api.listStructuredReports(activeFamilyMember?.id),
        api.listDocuments({ family_member_id: activeFamilyMember?.id }),
      ]);
      setReports(rRes || []);
      setDocuments(dRes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeFamilyMember?.id]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setAnalyzing(true);
    try {
      await api.analyzeLabReport({
        document_id: selectedDocId ? Number(selectedDocId) : undefined,
        raw_text: rawText.trim() || undefined,
        report_title: reportTitle.trim() || undefined,
        report_date: reportDate,
        language: selectedLanguage,
        family_member_id: activeFamilyMember?.id,
      });
      setRawText('');
      setReportTitle('');
      await loadData();
    } catch (e: any) {
      setErr(e?.message || 'Report extraction failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!reportAId || !reportBId || reportAId === reportBId) {
      setErr('Select two different structured reports to compare.');
      return;
    }
    try {
      const res = await api.compareLabReports(Number(reportAId), Number(reportBId));
      setComparison(res);
    } catch (e: any) {
      setErr(e?.message || 'Comparison failed.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="bg-white border border-[#C0C9BF] rounded-2xl p-6 flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-[#EAF3E9] border border-[#C0C9BF] flex items-center justify-center text-[#004526]">
          <FileSpreadsheet className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-heading text-[#18201B]">{hubCopy.reportCompareTitle}</h1>
          <p className="text-sm sm:text-base text-[#47524B]">
            {hubCopy.reportCompareDesc}
          </p>
        </div>
      </header>

      {err && (
        <div role="alert" className="p-4 rounded-2xl bg-[#FFDAD6] border border-[#BA1A1A] text-sm text-[#18201B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#BA1A1A]" />
          <span>{err}</span>
        </div>
      )}

      {/* Extract Structured Report */}
      <form onSubmit={handleAnalyze} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <h2 className="text-xl font-heading text-[#18201B]">{hubCopy.extractLabHeading}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <select value={selectedDocId} onChange={(e) => setSelectedDocId(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
            <option value="">Optional: Select uploaded PDF/image</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>{d.title} ({d.original_filename})</option>
            ))}
          </select>
          <input value={reportTitle} onChange={(e) => setReportTitle(e.target.value)} placeholder="Report Title (e.g. CBC Blood Test)" className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
          <input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl" />
        </div>
        <textarea
          rows={3}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Or paste printed lab text lines here (e.g. Hemoglobin: 10.2 g/dL (Ref: 12.0 - 16.0))"
          className="w-full p-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-sm"
        />
        <button type="submit" disabled={analyzing} className="min-h-12 px-5 py-2.5 rounded-xl bg-[#004526] text-white font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50">
          {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Extract Values Safely</span>
        </button>
      </form>

      {/* Side-by-Side Comparison */}
      {reports.length >= 2 && (
        <form onSubmit={handleCompare} className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-[#004526]" />
            <h2 className="text-xl font-heading text-[#18201B]">2. Side-by-Side Historical Comparison</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <select value={reportAId} onChange={(e) => setReportAId(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
              <option value="">Select Earlier Report</option>
              {reports.map((r) => (
                <option key={r.id} value={r.id}>{r.report_title} ({r.report_date})</option>
              ))}
            </select>
            <select value={reportBId} onChange={(e) => setReportBId(e.target.value)} className="min-h-12 px-3 bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl">
              <option value="">Select Newer Report</option>
              {reports.map((r) => (
                <option key={r.id} value={r.id}>{r.report_title} ({r.report_date})</option>
              ))}
            </select>
            <button type="submit" className="min-h-12 px-5 rounded-xl bg-[#004526] text-white font-semibold cursor-pointer">
              Compare Reports
            </button>
          </div>

          {comparison && (
            <div className="space-y-3 pt-2">
              <p className="text-xs font-semibold text-[#542105] bg-[#FFEDE6] border border-[#FDAB84] p-3 rounded-xl">
                {comparison.safety_note}
              </p>
              <div className="space-y-2">
                {comparison.comparisons.map((c: any, idx: number) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-[#F8FAF4] border border-[#E6ECE5] text-xs sm:text-sm space-y-1">
                    <div className="flex flex-wrap justify-between gap-2 font-semibold">
                      <span>{c.test_name}</span>
                      <span className={c.comparable ? 'text-[#09522F]' : 'text-[#703719]'}>
                        {c.comparable ? `${c.direction.toUpperCase()} (${c.delta > 0 ? '+' : ''}${c.delta})` : c.reason}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-[#47524B]">
                      Earlier: {c.previous ? `${c.previous.value_raw} ${c.previous.unit}` : '—'} | Newer:{' '}
                      {c.current ? `${c.current.value_raw} ${c.current.unit}` : '—'}
                    </div>
                    <p className="text-xs text-[#47524B]">{c.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Structured Reports List */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-6 space-y-4">
        <h2 className="text-xl font-heading text-[#18201B]">Analyzed Reports ({reports.length})</h2>
        {loading ? (
          <p className="text-sm text-[#47524B]">Loading reports...</p>
        ) : (
          <div className="space-y-4">
            {reports.map((r) => (
              <div key={r.id} className="p-4 rounded-2xl bg-[#F8FAF4] border border-[#C0C9BF] space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#18201B]">{r.report_title} ({r.report_date})</h3>
                    <p className="text-xs text-[#47524B]">Confidence: {Math.round((r.extraction_confidence || 0) * 100)}% • AI-extracted structure</p>
                  </div>
                </div>
                {r.uncertainty_note && (
                  <div className="p-2.5 rounded-xl bg-[#FFEDE6] border border-[#FDAB84] text-xs text-[#542105]">
                    {r.uncertainty_note}
                  </div>
                )}
                <p className="text-sm text-[#18201B]">{r.ai_summary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {(r.observations || []).map((o: any, idx: number) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-white border border-[#E6ECE5] space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{o.test_name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                            o.status === 'normal'
                              ? 'bg-[#EAF3E9] text-[#09522F]'
                              : o.status === 'unknown'
                              ? 'bg-[#F8FAF4] text-[#47524B]'
                              : 'bg-[#FFDAD6] text-[#BA1A1A]'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" /> {o.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-sm">{o.value_raw} {o.unit}</div>
                      <div className="text-[#47524B]">Ref: {o.reference_text || 'Not printed in report'}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
