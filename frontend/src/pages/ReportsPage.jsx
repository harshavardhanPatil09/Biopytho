import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { analysisAPI } from '../lib/api';
import { motion } from 'framer-motion';

export default function ReportsPage() {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadReports(); }, []);

  const loadReports = async () => {
    try {
      const res = await analysisAPI.listReports();
      setReports(res.data);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (batchId, batchCode) => {
    try {
      const blob = await analysisAPI.getCertificate(batchId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `certificate_${batchCode}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error('Download error:', err);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto p-4 lg:p-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Export Center</h1>
          <p className="text-slate-500 mt-1 text-sm">View and download curated batch analysis reports</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-4 py-2 bg-emerald-50 border border-emerald-100 text-emerald-700 text-[10px] font-black rounded-full uppercase tracking-widest flex items-center gap-2">
            <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
            {reports.length} Reports Available
          </span>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="panel-flat rounded-2xl p-8 h-64 shimmer" />
      )}

      {/* Reports Table */}
      {!loading && reports.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="panel-flat rounded-2xl overflow-hidden"
        >
          <div className="px-6 lg:px-10 py-6 lg:py-8 border-b border-white/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">Curated Analysis Reports</h2>
              <p className="text-xs text-slate-500 font-medium mt-1">Complete phytotoxicity assessment results</p>
            </div>
            <div className="flex gap-2">
              <button className="px-4 py-2 bg-white text-teal-900 text-[10px] font-black rounded-full uppercase tracking-widest border border-slate-200 hover:shadow-sm transition-all">
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm">filter_list</span>
                  Filter
                </span>
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/50">
                  <th className="px-6 lg:px-10 py-4 lg:py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Sample ID</th>
                  <th className="px-6 lg:px-10 py-4 lg:py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">GI Index</th>
                  <th className="px-6 lg:px-10 py-4 lg:py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Inhibition %</th>
                  <th className="hidden md:table-cell px-6 lg:px-10 py-4 lg:py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">R² Score</th>
                  <th className="px-6 lg:px-10 py-4 lg:py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Verdict</th>
                  <th className="px-6 lg:px-10 py-4 lg:py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((report) => (
                  <tr key={report.id} className="table-row-lift group">
                    <td className="px-6 lg:px-10 py-5 lg:py-7">
                      <span className="font-bold text-slate-900">BTH-{report.batch_id}</span>
                    </td>
                    <td className="px-6 lg:px-10 py-5 lg:py-7">
                      <span className={`text-lg lg:text-xl font-black ${
                        (report.gi_index || 0) >= 70 ? 'text-emerald-600' :
                        (report.gi_index || 0) < 50 ? 'text-orange-500' :
                        'text-slate-600'
                      }`}>
                        {report.gi_index?.toFixed(1) || '—'}%
                      </span>
                    </td>
                    <td className="px-6 lg:px-10 py-5 lg:py-7">
                      <span className="text-sm font-bold text-slate-700">{report.inhibition_pct?.toFixed(1) || '—'}%</span>
                    </td>
                    <td className="hidden md:table-cell px-6 lg:px-10 py-5 lg:py-7">
                      <span className="text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-100 px-2 py-0.5 rounded-md">
                        {report.r_squared?.toFixed(4) || '—'}
                      </span>
                    </td>
                    <td className="px-6 lg:px-10 py-5 lg:py-7">
                      <span className={`px-3 lg:px-4 py-1.5 rounded-md text-[9px] font-bold uppercase tracking-widest ${
                        report.verdict === 'SAFE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        report.verdict === 'TOXIC' ? 'bg-red-50 text-red-700 border border-red-200' :
                        report.verdict === 'MARGINAL' ? 'bg-yellow-50 text-yellow-800 border border-yellow-200' :
                        'bg-slate-50 text-slate-600 border border-slate-200'
                      }`}>
                        {report.verdict === 'SAFE' ? 'Certified Safe' :
                         report.verdict === 'TOXIC' ? 'Toxic Hazard' :
                         report.verdict || 'Pending'}
                      </span>
                    </td>
                    <td className="px-6 lg:px-10 py-5 lg:py-7 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/batches/${report.batch_id}`)}
                          className="w-10 h-10 rounded-xl hover:bg-teal-50 text-slate-400 hover:text-teal-600 transition-colors flex items-center justify-center"
                          title="View"
                        >
                          <span className="material-symbols-outlined">visibility</span>
                        </button>
                        <button
                          onClick={() => handleDownload(report.batch_id, `BTH-${report.batch_id}`)}
                          className="w-10 h-10 rounded-xl hover:bg-sky-50 text-slate-400 hover:text-sky-600 transition-colors flex items-center justify-center"
                          title="Download PDF"
                        >
                          <span className="material-symbols-outlined">download</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.section>
      )}

      {/* Empty State */}
      {!loading && reports.length === 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="panel-flat p-12 lg:p-20 text-center"
        >
          <div className="w-20 h-20 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-center mx-auto mb-8">
            <span className="material-symbols-outlined text-slate-400 text-4xl">lab_profile</span>
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-3 tracking-tight">No Reports Generated</h3>
          <p className="text-slate-500 mb-8 max-w-md mx-auto text-sm">
            Create and analyze batches to generate phytotoxicity reports with GI Index, Inhibition %, and R² score calculations.
          </p>
          <button
            onClick={() => navigate('/batches/create')}
            className="btn-flat bg-[#065f46] hover:bg-[#064e3b] text-white px-8 py-3.5 rounded-xl font-bold uppercase tracking-wider text-sm inline-flex items-center gap-3 transition-colors"
          >
            <span className="material-symbols-outlined">science</span>
            Start Analysis
          </button>
        </motion.div>
      )}
    </div>
  );
}
