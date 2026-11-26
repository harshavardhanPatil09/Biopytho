import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchAPI, analysisAPI } from '../lib/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer,
  Cell, LineChart, Line, CartesianGrid, ReferenceLine
} from 'recharts';
import { Search, ArrowUpRight, AlertCircle } from 'lucide-react';

function isControlLabel(val) {
  if (val === null || val === undefined) return false;
  const s = String(val).trim().toLowerCase();
  return s === 'control' || s === 'ctrl' || s === 'c' || s === '0' || s === '0.0' || s === '0%';
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState([]);
  const [reports, setReports] = useState([]);
  const [latestTrials, setLatestTrials] = useState([]);
  const [selectedSpecies, setSelectedSpecies] = useState('All species');
  const [dateRange, setDateRange] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    setError('');
    try {
      const [batchRes, reportRes] = await Promise.all([
        batchAPI.list(),
        analysisAPI.listReports(),
      ]);
      setBatches(batchRes.data);
      setReports(reportRes.data);

      if (reportRes.data.length > 0) {
        const topReports = reportRes.data.slice(0, 8);
        const trialResults = await Promise.all(
          topReports.map((r) => batchAPI.getTrials(r.batch_id).catch(() => ({ data: [] })))
        );
        const fetched = trialResults.map((tRes, idx) => {
          const batch = batchRes.data.find((b) => b.id === topReports[idx].batch_id);
          return {
            batch_id: topReports[idx].batch_id,
            batch_code: batch ? batch.batch_code : topReports[idx].batch_code || `B-${topReports[idx].batch_id}`,
            species: batch ? batch.plant_species : topReports[idx].plant_species || `Sample ${idx + 1}`,
            verdict: topReports[idx].verdict,
            trials: tRes.data,
          };
        });
        setLatestTrials(fetched);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  const filteredBatches = useMemo(() => {
    const now = new Date();
    return batches.filter((b) => {
      if (selectedSpecies !== 'All species' && b.plant_species !== selectedSpecies) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchCode = (b.batch_code || '').toLowerCase().includes(q);
        const matchSpecies = (b.plant_species || '').toLowerCase().includes(q);
        if (!matchCode && !matchSpecies) return false;
      }
      if (dateRange !== 'all' && b.start_date) {
        const days = dateRange === '30' ? 30 : 90;
        const cutoff = new Date(now.getTime() - days * 86400000);
        if (new Date(b.start_date) < cutoff) return false;
      }
      return true;
    });
  }, [batches, selectedSpecies, searchQuery, dateRange]);

  const filteredBatchIds = useMemo(() => new Set(filteredBatches.map((b) => b.id)), [filteredBatches]);

  const filteredReports = useMemo(
    () => reports.filter((r) => filteredBatchIds.has(r.batch_id)),
    [reports, filteredBatchIds]
  );

  const stats = useMemo(() => {
    const safe = filteredReports.filter((r) => r.verdict === 'SAFE').length;
    const marginal = filteredReports.filter((r) => r.verdict === 'MARGINAL').length;
    const toxic = filteredReports.filter((r) => r.verdict === 'TOXIC').length;
    const pending = filteredBatches.filter((b) => b.status === 'PENDING').length;
    return { total: filteredBatches.length, safe, marginal, toxic, pending };
  }, [filteredBatches, filteredReports]);

  const giMean = filteredReports.length > 0
    ? (filteredReports.reduce((s, r) => s + (r.gi_index || 0), 0) / filteredReports.length).toFixed(1)
    : '0.0';

  const verdictTotal = stats.safe + stats.marginal + stats.toxic;
  const safePercent = verdictTotal > 0 ? Math.round((stats.safe / verdictTotal) * 100) : 0;
  const marginalPercent = verdictTotal > 0 ? Math.round((stats.marginal / verdictTotal) * 100) : 0;
  const toxicPercent = verdictTotal > 0 ? Math.max(0, 100 - safePercent - marginalPercent) : 0;

  const giChartData = filteredReports.slice(0, 10).reverse().map((r) => {
    const batch = batches.find((b) => b.id === r.batch_id);
    return {
      label: batch ? batch.batch_code : r.batch_code || `B-${r.batch_id}`,
      gi: Number((r.gi_index ?? 0).toFixed(1)),
      verdict: r.verdict,
    };
  });

  const getBarColor = (verdict, gi) => {
    if (verdict === 'TOXIC' || gi < 50) return '#E8412C';
    if (verdict === 'MARGINAL' || (gi >= 50 && gi < 80)) return '#B45309';
    if (verdict === 'SAFE' || gi >= 80) return '#6A8A5B';
    return '#9CA3AF';
  };

  const uniqueSpeciesList = [...new Set(batches.map((b) => b.plant_species).filter(Boolean))];

  const displayTrials = useMemo(() => {
    const matching = latestTrials.filter((t) => filteredBatchIds.has(t.batch_id));
    if (selectedSpecies === 'All species') {
      const distinct = [];
      const seen = new Set();
      for (const t of matching) {
        if (!seen.has(t.species)) {
          seen.add(t.species);
          distinct.push(t);
        }
      }
      return distinct.slice(0, 3);
    }
    return matching.filter((t) => t.species === selectedSpecies).slice(0, 3);
  }, [latestTrials, filteredBatchIds, selectedSpecies]);

  const doseResponseData = useMemo(() => {
    const treatments = [...new Set(displayTrials.flatMap((b) => b.trials.map((t) => t.treatment_ratio)))];
    return treatments.map((treat) => {
      const dp = { concentration: String(treat) };
      displayTrials.forEach((b, idx) => {
        const ctrlTrials = b.trials.filter((t) => isControlLabel(t.treatment_ratio));
        const trtTrials = b.trials.filter((t) => t.treatment_ratio === treat);
        if (ctrlTrials.length > 0 && trtTrials.length > 0) {
          const ctrlMean = ctrlTrials.reduce((s, t) => s + t.root_length, 0) / ctrlTrials.length;
          const trtMean = trtTrials.reduce((s, t) => s + t.root_length, 0) / trtTrials.length;
          if (ctrlMean > 0) {
            dp[`spec_${idx}`] = parseFloat(Math.max(0, 100 - (trtMean / ctrlMean) * 100).toFixed(1));
          }
        }
      });
      return dp;
    });
  }, [displayTrials]);

  const rootTrendData = useMemo(() => {
    const days = [...new Set(displayTrials.flatMap((b) => b.trials.map((t) => t.day_number)))].sort((a, b) => a - b);
    return days.map((day) => {
      const dp = { name: `D${day}` };
      displayTrials.forEach((b, idx) => {
        const dayRows = b.trials.filter((t) => t.day_number === day);
        if (dayRows.length > 0) {
          const avg = dayRows.reduce((s, t) => s + t.root_length, 0) / dayRows.length;
          dp[`spec_${idx}`] = parseFloat(avg.toFixed(2));
        }
      });
      return dp;
    });
  }, [displayTrials]);

  const seriesColors = ['#9CAF88', '#737E6D', '#E8412C'];

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="surface-card h-28 shimmer" />
          ))}
        </div>
        <div className="surface-card h-80 shimmer" />
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* Page Title & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[#1F2419]">Overview</h1>
          <p className="text-[14px] text-[#4A5244] mt-0.5">
            Germination Index summary across recorded bioassays
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSpecies}
            onChange={(e) => setSelectedSpecies(e.target.value)}
            className="h-9 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] text-[#1F2419] outline-none"
          >
            <option value="All species">All species</option>
            {uniqueSpeciesList.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>

          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="h-9 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] text-[#1F2419] outline-none"
          >
            <option value="all">All time</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>

          <div className="relative">
            <Search size={15} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737E6D]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="h-9 pl-8 pr-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] text-[#1F2419] placeholder:text-[#737E6D] outline-none w-44"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between p-4 bg-[#FDF0EE] border border-[#F5C4BE] rounded-xl text-[13px] text-[#B91C1C]">
          <span className="flex items-center gap-2"><AlertCircle size={16} strokeWidth={1.5} />{error}</span>
          <button type="button" onClick={loadData} className="font-medium underline">Retry</button>
        </div>
      )}

      {/* ── Stat Row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-5 flex flex-col justify-between">
          <span className="text-[13px] text-[#737E6D]">Active batches</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[30px] font-medium tabular-nums text-[#1F2419] leading-none">{stats.total}</span>
            <span className="text-[12px] font-mono text-[#737E6D] tabular-nums">{stats.pending} pending</span>
          </div>
        </div>

        <div className="surface-card p-5 flex flex-col justify-between">
          <span className="text-[13px] text-[#737E6D]">Mean Germination Index</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[30px] font-medium tabular-nums text-[#E8412C] leading-none">{giMean}%</span>
            <span className="text-[12px] font-mono text-[#737E6D] tabular-nums">{filteredReports.length} analyzed</span>
          </div>
        </div>

        <div className="surface-card p-5 flex flex-col justify-between">
          <span className="text-[13px] text-[#737E6D]">Safe rate</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[30px] font-medium tabular-nums text-[#1F2419] leading-none">
              {verdictTotal > 0 ? `${safePercent}%` : '—'}
            </span>
            <span className="text-[12px] font-mono text-[#737E6D] tabular-nums">
              {stats.safe} of {verdictTotal}
            </span>
          </div>
        </div>

        <div className="surface-card p-5 flex flex-col justify-between">
          <span className="text-[13px] text-[#737E6D]">Toxic incidents</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className={`text-[30px] font-medium tabular-nums leading-none ${stats.toxic > 0 ? 'text-[#E8412C]' : 'text-[#1F2419]'}`}>
              {stats.toxic}
            </span>
            <span className="text-[12px] font-mono text-[#737E6D]">GI &lt; 50%</span>
          </div>
        </div>
      </div>

      {/* ── Primary Visual Row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 surface-card p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-[16px] font-medium text-[#1F2419]">Germination Index by batch</h2>
              <p className="text-[13px] text-[#737E6D]">Thresholds at 50% (Toxic) and 80% (Safe)</p>
            </div>
            <div className="flex items-center gap-4 text-[12px] text-[#4A5244]">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#6A8A5B]" />Safe</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#B45309]" />Marginal</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#E8412C]" />Toxic</span>
            </div>
          </div>

          <div className="h-[300px] w-full">
            {giChartData.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-[13px] text-[#737E6D]">
                No analyzed batches match the current filters
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={giChartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D6D9D2" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                  <YAxis domain={[0, 110]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} tickFormatter={(v) => `${v}%`} />
                  <ReferenceLine y={80} stroke="#6A8A5B" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <ReferenceLine y={50} stroke="#E8412C" strokeDasharray="4 4" strokeOpacity={0.4} />
                  <RechartsTooltip
                    cursor={{ fill: '#EDEEE9' }}
                    contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #D6D9D2', borderRadius: '8px', fontSize: '12px' }}
                    formatter={(v) => [`${v}%`, 'GI']}
                  />
                  <Bar dataKey="gi" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {giChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getBarColor(entry.verdict, entry.gi)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Classification Breakdown */}
        <div className="lg:col-span-4 surface-card p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-[16px] font-medium text-[#1F2419]">Classification share</h2>
            <p className="text-[13px] text-[#737E6D] mt-0.5">{verdictTotal} classified reports</p>

            <div className="mt-6 space-y-5">
              {[
                { label: 'Safe (GI ≥ 80%)', count: stats.safe, pct: safePercent, color: '#6A8A5B' },
                { label: 'Marginal (50–79%)', count: stats.marginal, pct: marginalPercent, color: '#B45309' },
                { label: 'Toxic (GI < 50%)', count: stats.toxic, pct: toxicPercent, color: '#E8412C' },
              ].map((item) => (
                <div key={item.label} className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#1F2419] font-medium">{item.label}</span>
                    <span className="font-mono text-[#4A5244] tabular-nums">{item.count} ({item.pct}%)</span>
                  </div>
                  <div className="h-2 w-full bg-[#EDEEE9] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-5 mt-6 border-t border-[#D6D9D2] flex items-center justify-between text-[13px]">
            <span className="text-[#737E6D]">Pending analysis</span>
            <span className="font-mono font-medium text-[#1F2419] tabular-nums">{stats.pending} batches</span>
          </div>
        </div>
      </div>

      {/* ── Secondary Analytical Row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-6">
          <div className="mb-4">
            <h2 className="text-[16px] font-medium text-[#1F2419]">Root inhibition vs treatment</h2>
            <p className="text-[13px] text-[#737E6D]">Relative root growth inhibition compared to batch control</p>
          </div>
          <div className="h-60 w-full">
            {doseResponseData.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-[13px] text-[#737E6D]">No trial data</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={doseResponseData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D6D9D2" />
                  <XAxis dataKey="concentration" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} tickFormatter={(v) => `${v}%`} />
                  <RechartsTooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #D6D9D2', borderRadius: '8px', fontSize: '12px' }} formatter={(v) => [`${v}%`, 'Inhibition']} />
                  {displayTrials.map((lt, idx) => (
                    <Line key={lt.batch_id} type="monotone" dataKey={`spec_${idx}`} name={lt.batch_code} stroke={seriesColors[idx % seriesColors.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface-card p-6">
          <div className="mb-4">
            <h2 className="text-[16px] font-medium text-[#1F2419]">Mean root length by day</h2>
            <p className="text-[13px] text-[#737E6D]">Measured root elongation (cm) across observation days</p>
          </div>
          <div className="h-60 w-full">
            {rootTrendData.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-[13px] text-[#737E6D]">No trial data</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rootTrendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D6D9D2" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} tickFormatter={(v) => `${v} cm`} />
                  <RechartsTooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #D6D9D2', borderRadius: '8px', fontSize: '12px' }} formatter={(v) => [`${v} cm`, 'Mean root']} />
                  {displayTrials.map((lt, idx) => (
                    <Line key={lt.batch_id} type="monotone" dataKey={`spec_${idx}`} name={lt.batch_code} stroke={seriesColors[idx % seriesColors.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* ── Recent Analytical Reports Table ── */}
      <div className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D6D9D2] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-medium text-[#1F2419]">Recent reports</h2>
            <p className="text-[13px] text-[#737E6D]">Latest calculated Germination Index results</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="btn-secondary h-8 px-3 text-[13px] inline-flex items-center gap-1"
          >
            <span>All reports</span>
            <ArrowUpRight size={14} strokeWidth={1.5} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F5EF] border-b border-[#D6D9D2] text-[12px] font-medium text-[#737E6D]">
                <th className="px-6 py-3">Batch</th>
                <th className="px-6 py-3">Species</th>
                <th className="px-6 py-3 text-right">GI %</th>
                <th className="px-6 py-3">Classification</th>
                <th className="hidden md:table-cell px-6 py-3 text-right">Start date</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D6D9D2] text-[14px]">
              {filteredReports.slice(0, 5).map((report) => {
                const batch = batches.find((b) => b.id === report.batch_id);
                const dotColor =
                  report.verdict === 'SAFE' ? 'bg-[#6A8A5B]' :
                  report.verdict === 'TOXIC' ? 'bg-[#E8412C]' : 'bg-[#B45309]';
                return (
                  <tr key={report.id} className="hover:bg-[#F7F5EF] transition-colors">
                    <td className="px-6 py-3.5 font-medium text-[#1F2419]">
                      {batch?.batch_code || report.batch_code || `BTH-${report.batch_id}`}
                    </td>
                    <td className="px-6 py-3.5 text-[#4A5244]">
                      {batch?.plant_species || report.plant_species || '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[#1F2419]">
                      {report.gi_index != null ? `${report.gi_index.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="inline-flex items-center gap-2 text-[13px] text-[#4A5244]">
                        <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                        {report.verdict || 'PENDING'}
                      </span>
                    </td>
                    <td className="hidden md:table-cell px-6 py-3.5 text-right font-mono text-[13px] text-[#737E6D] tabular-nums">
                      {batch?.start_date ? new Date(batch.start_date).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/batches/${report.batch_id}`)}
                        className="text-[13px] font-medium text-[#E8412C] hover:underline"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredReports.length === 0 && (
                <tr>
                  <td colSpan="6" className="text-center py-10 text-[13px] text-[#737E6D]">
                    No reports match the current filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
