import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { analysisAPI } from '../lib/api';
import { Search, Download, Eye, FileText, AlertCircle } from 'lucide-react';

export default function ReportsPage() {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { loadReports(); }, []);

  const loadReports = async () => {
    setError('');
    try {
      const res = await analysisAPI.listReports();
      setReports(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  };

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (verdictFilter !== 'ALL' && r.verdict !== verdictFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const codeMatch = (r.batch_code || `BTH-${r.batch_id}`).toLowerCase().includes(q);
        const speciesMatch = (r.plant_species || '').toLowerCase().includes(q);
        if (!codeMatch && !speciesMatch) return false;
      }
      return true;
    });
  }, [reports, verdictFilter, searchQuery]);

  const handleDownload = async (batchId, batchCode) => {
    setError('');
    try {
      const blob = await analysisAPI.getCertificate(batchId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `biophyto_report_${batchCode || batchId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.detail || 'Error downloading PDF report.');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[#1F2419]">Analytical reports</h1>
          <p className="text-[14px] text-[#4A5244] mt-0.5">
            Download PDF phytotoxicity test reports and review calculated indices
          </p>
        </div>
        <span className="font-mono text-[13px] text-[#737E6D] tabular-nums">
          {filteredReports.length} available
        </span>
      </div>

      {error && (
        <div className="flex items-center justify-between p-4 bg-[#FDF0EE] border border-[#F5C4BE] rounded-xl text-[13px] text-[#B91C1C]">
          <span className="flex items-center gap-2"><AlertCircle size={16} strokeWidth={1.5} />{error}</span>
          <button type="button" onClick={loadReports} className="font-medium underline">Retry</button>
        </div>
      )}

      {loading && <div className="surface-card h-64 shimmer" />}

      {!loading && reports.length > 0 && (
        <div className="surface-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D6D9D2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-[16px] font-medium text-[#1F2419]">Generated reports</h2>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737E6D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search"
                  className="h-8 pl-8 pr-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] outline-none w-44"
                />
              </div>
              <select
                value={verdictFilter}
                onChange={(e) => setVerdictFilter(e.target.value)}
                className="h-8 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] text-[#1F2419] outline-none"
              >
                <option value="ALL">All classifications</option>
                <option value="SAFE">Safe</option>
                <option value="MARGINAL">Marginal</option>
                <option value="TOXIC">Toxic</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F5EF] border-b border-[#D6D9D2] text-[12px] font-medium text-[#737E6D]">
                  <th className="px-6 py-3">Batch</th>
                  <th className="px-6 py-3">Species</th>
                  <th className="px-6 py-3 text-right">GI %</th>
                  <th className="px-6 py-3 text-right">Inhibition %</th>
                  <th className="hidden md:table-cell px-6 py-3 text-right">R²</th>
                  <th className="px-6 py-3">Classification</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6D9D2] text-[14px]">
                {filteredReports.map((report) => {
                  const code = report.batch_code || `BTH-${report.batch_id}`;
                  const dotColor =
                    report.verdict === 'SAFE' ? 'bg-[#6A8A5B]' :
                    report.verdict === 'TOXIC' ? 'bg-[#E8412C]' : 'bg-[#B45309]';
                  return (
                    <tr key={report.id} className="hover:bg-[#F7F5EF] transition-colors">
                      <td className="px-6 py-3.5 font-medium text-[#1F2419]">{code}</td>
                      <td className="px-6 py-3.5 text-[#4A5244]">{report.plant_species || '—'}</td>
                      <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[#1F2419]">
                        {report.gi_index != null ? `${report.gi_index.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[#4A5244]">
                        {report.inhibition_pct != null ? `${report.inhibition_pct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="hidden md:table-cell px-6 py-3.5 text-right font-mono tabular-nums text-[#737E6D]">
                        {report.r_squared != null ? report.r_squared.toFixed(4) : 'N/A'}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className="inline-flex items-center gap-2 text-[13px] text-[#4A5244]">
                          <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                          {report.verdict || 'PENDING'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/batches/${report.batch_id}`)}
                            className="p-1.5 text-[#737E6D] hover:text-[#1F2419] rounded-md hover:bg-[#EDEEE9]"
                            title="View batch"
                          >
                            <Eye size={15} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(report.batch_id, code)}
                            className="p-1.5 text-[#737E6D] hover:text-[#E8412C] rounded-md hover:bg-[#FDF0EE]"
                            title="Download PDF"
                          >
                            <Download size={15} strokeWidth={1.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredReports.length === 0 && (
                  <tr>
                    <td colSpan="7" className="text-center py-10 text-[13px] text-[#737E6D]">
                      No reports match your filter
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && reports.length === 0 && !error && (
        <div className="surface-card p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#E8EDE3] flex items-center justify-center mx-auto text-[#737E6D]">
            <FileText size={22} strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-[16px] font-medium text-[#1F2419]">No reports generated</h3>
            <p className="text-[13px] text-[#737E6D] mt-1 max-w-md mx-auto">
              Create a batch, record trial observations, and run Calculate GI to generate a PDF report.
            </p>
          </div>
          <button type="button" onClick={() => navigate('/batches/create')} className="btn-primary h-9 px-4 text-[13px]">
            Create batch
          </button>
        </div>
      )}
    </div>
  );
}
