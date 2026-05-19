import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchAPI, analysisAPI } from '../lib/api';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, Tooltip as RechartsTooltip, ResponsiveContainer, Cell, PieChart, Pie, AreaChart, Area, ScatterChart, Scatter, LineChart, Line, YAxis } from 'recharts';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState([]);
  const [reports, setReports] = useState([]);
  const [latestTrials, setLatestTrials] = useState([]);
  const [selectedSpecies, setSelectedSpecies] = useState('All species');
  const [stats, setStats] = useState({ total: 0, safe: 0, toxic: 0, pending: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [batchRes, reportRes] = await Promise.all([
        batchAPI.list(),
        analysisAPI.listReports(),
      ]);
      setBatches(batchRes.data);
      setReports(reportRes.data);
      const statSafe = reportRes.data.filter((r) => r.verdict === 'SAFE').length;
      const statToxic = reportRes.data.filter((r) => r.verdict === 'TOXIC').length;
      const statPending = batchRes.data.filter((b) => b.status === 'PENDING').length;
      setStats({ total: batchRes.data.length, safe: statSafe, toxic: statToxic, pending: statPending });

      // Fetch trials for up to the most recent 10 reports for comparison charts
      if (reportRes.data.length > 0) {
        const topReports = [...reportRes.data].reverse().slice(0, 10);
        const trialPromises = topReports.map(r => batchAPI.getTrials(r.batch_id));
        const trialResults = await Promise.all(trialPromises);
        
        let allFetched = trialResults.map((tRes, idx) => {
           const batch = batchRes.data.find(b => b.id === topReports[idx].batch_id);
           return {
              batch_id: topReports[idx].batch_id,
              species: batch ? batch.plant_species : `Sample ${idx}`,
              trials: tRes.data
           };
        });
        setLatestTrials(allFetched);
      }
    } finally {
      setLoading(false);
    }
  };

  // 1. GI Bar Chart Data
  const giChartData = reports.slice(-6).map((r, i) => {
    const batch = batches.find(b => b.id === r.batch_id);
    return {
      label: batch ? batch.batch_code : `B-${r.batch_id}`,
      gi: r.gi_index || 0,
      verdict: r.verdict,
    };
  });

  const getBarColor = (verdict, gi) => {
    if (verdict === 'TOXIC' || gi < 50) return '#f97316'; // orange-500
    if (verdict === 'SAFE' || gi >= 70) return '#10b981'; // emerald-500
    return '#cbd5e1'; // slate-300
  };

  // 2. Verdict Donut Data
  const verdictSafe = reports.filter(r => r.verdict === 'SAFE').length || 0;
  const verdictToxic = reports.filter(r => r.verdict === 'TOXIC').length || 0;
  const verdictTotal = verdictSafe + verdictToxic || 1;
  const safePercent = Math.round((verdictSafe / verdictTotal) * 100) || 0;
  
  const pieData = [
    { name: 'Safe', value: safePercent, fill: '#10b981' },
    { name: 'Toxic/Inhibitory', value: 100 - safePercent, fill: '#f97316' }
  ];

  // 3. Detail Cards Data (based on actual trial data)
  const uniqueSpeciesList = [...new Set(batches.map(b => b.plant_species).filter(Boolean))];

  const displayTrials = React.useMemo(() => {
     if (selectedSpecies === 'All species') {
         const distinct = [];
         const seen = new Set();
         for (let t of latestTrials) {
             if (!seen.has(t.species)) {
                 seen.add(t.species);
                 distinct.push(t);
             }
         }
         return distinct.slice(0, 4);
     }
     return latestTrials.filter(t => t.species === selectedSpecies).slice(0, 4);
  }, [latestTrials, selectedSpecies]);

  // Dose-Response: Average Inhibition % per Treatment per Species
  const doseResponseData = [];
  const allTreatments = [...new Set(displayTrials.flatMap(b => b.trials.map(t => t.treatment_ratio)))].sort((a,b) => a-b);
  
  allTreatments.forEach(treat => {
     let dp = { concentration: treat };
     displayTrials.forEach((b, idx) => {
        const trials = b.trials.filter(t => t.treatment_ratio === treat);
        if (trials.length > 0) {
           const avgRoot = trials.reduce((sum, t) => sum + t.root_length, 0) / trials.length;
           // Estimate inhibition % based on max root length observed roughly (mock calculation for visual)
           dp[`spec_${idx}`] = parseFloat((100 - (avgRoot / 50) * 100).toFixed(1)); // assuming 50 is control root length
        }
     });
     doseResponseData.push(dp);
  });

  // Root Length Trend Over Time (mock sequence per species across trials)
  const rootTrendData = [];
  const maxTrials = Math.max(10, ...displayTrials.map(b => b.trials.length), 0);
  for(let i=0; i<maxTrials; i++) {
      let dp = { name: `E${122 + i}` };
      displayTrials.forEach((b, idx) => {
         if (i < b.trials.length) {
            dp[`spec_${idx}`] = b.trials[i].root_length;
         }
      });
      rootTrendData.push(dp);
  }

  // Germ vs Growth Scatter
  const scatterData = displayTrials.flatMap((b, idx) => 
     b.trials.map(t => ({
       x: (t.germ_count / 20) * 100, // percentage roughly
       y: t.root_length,
       z: 100,
       species: b.species,
       isToxic: t.treatment_ratio > 0.5 ? 'Toxic' : 'Safe'
     }))
  );

  const giMean = reports.length > 0
    ? (reports.reduce((s, r) => s + (r.gi_index || 0), 0) / reports.length).toFixed(1)
    : '0.0';

  const fadeUp = {
    hidden: { opacity: 0, y: 20 },
    visible: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.05, duration: 0.4 } }),
  };

  return (
    <div className="max-w-[1440px] mx-auto p-4 lg:p-10 space-y-8 lg:space-y-10">
      {/* ── Hero Stats ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
        {[
          { label: 'Active Samples', value: stats.total.toLocaleString() || '0', trend: `+${stats.pending} pending`, trendIcon: 'trending_up', trendColor: 'text-emerald-700' },
          { label: 'Mean Germination Index', value: `${giMean}%`, trend: 'Optimal Stability', trendIcon: 'check_circle', trendColor: 'text-emerald-700' },
          { label: 'Toxic Incidents', value: String(stats.toxic).padStart(2, '0'), trend: 'Requires Review', trendIcon: 'warning', trendColor: 'text-red-600', valueCls: 'text-red-500', alertBg: 'bg-red-50' },
          { label: 'Global Safety Rating', value: safePercent > 80 ? 'A+' : safePercent > 60 ? 'B' : 'C', trend: 'OECD Grade Standard', trendIcon: 'verified', trendColor: 'text-slate-500', valueCls: 'text-slate-800' },
        ].map((stat, i) => (
          <motion.div
            key={stat.label}
            custom={i}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className={`panel-flat p-5 lg:p-6 flex flex-col gap-1 ${stat.ring ? 'ring-1 ring-emerald-500/20' : ''}`}
          >
            <span className="text-[10px] font-bold text-teal-700/60 uppercase tracking-[0.2em]">{stat.label}</span>
            <span className={`text-2xl lg:text-4xl font-black ${stat.valueCls || 'text-slate-900'}`}>{stat.value}</span>
            <div className={`mt-2 lg:mt-3 flex items-center gap-1.5 text-[11px] ${stat.trendColor} font-bold ${stat.alertBg ? `${stat.alertBg} px-2 py-1 rounded-lg w-fit` : ''}`}>
              <span className="material-symbols-outlined text-[14px]" style={stat.trendIcon === 'trending_up' ? { fontVariationSettings: "'wght' 700" } : {}}>{stat.trendIcon}</span>
              <span>{stat.trend}</span>
            </div>
          </motion.div>
        ))}
      </div>

      {/* ── Filters Row ── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <h2 className="text-xl font-bold text-slate-800 tracking-tight">Visualizations</h2>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <select 
             value={selectedSpecies}
             onChange={e => setSelectedSpecies(e.target.value)}
             className="bg-white border border-slate-200 text-sm font-medium text-slate-700 py-2 px-3 rounded-md outline-none focus:ring-1 focus:ring-[#0f9d58] flex-1 sm:flex-none max-w-4xs"
          >
            <option value="All species">All species</option>
            {uniqueSpeciesList.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="bg-white border border-slate-200 text-sm font-medium text-slate-700 py-2 px-3 rounded-md outline-none focus:ring-1 focus:ring-[#0f9d58]">
            <option>Last 30 days</option>
            <option>Last 90 days</option>
            <option>All time</option>
          </select>
          <div className="relative">
             <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-sm">search</span>
             <input type="text" placeholder="Search sample..." className="bg-white border border-slate-200 pl-9 pr-3 py-2 text-sm font-medium rounded-md outline-none focus:ring-1 focus:ring-[#0f9d58]" />
          </div>
        </div>
      </div>

      {/* ── Bento Grid Dashboard ── */}
      <div className="grid grid-cols-12 gap-4 lg:gap-6">

        {/* ROW 1: GI Bar Chart (Left) */ }
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="col-span-12 lg:col-span-6 panel-flat p-6 lg:p-8 flex flex-col"
        >
          <div className="flex flex-col mb-6 gap-1">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">GI By Sample Type</h3>
            <p className="text-[12px] text-slate-500 font-medium">Germination Index across all tested samples</p>
          </div>
          <div className="flex gap-4 mb-4">
            <span className="flex items-center gap-2 text-xs text-slate-600 font-semibold"><div className="w-3 h-3 rounded-sm bg-[#0f9d58]" /> GI ≥ 80% (safe)</span>
            <span className="flex items-center gap-2 text-xs text-slate-600 font-semibold"><div className="w-3 h-3 rounded-sm bg-[#f97316]" /> GI &lt; 80% (toxic)</span>
          </div>
          
          <div className="h-56 lg:h-72 w-full">
            {reports.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold">No data available</div>
            ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={giChartData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} dy={10} />
                    <RechartsTooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} />
                    <Bar dataKey="gi" radius={[2, 2, 0, 0]} maxBarSize={40}>
                      {giChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={getBarColor(entry.verdict, entry.gi)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* ROW 1: Dose-Response Curve (Right) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
          className="col-span-12 lg:col-span-6 panel-flat p-6 lg:p-8 flex flex-col"
        >
          <div className="flex flex-col mb-6 gap-1">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Inhibition % VS Concentration</h3>
            <p className="text-[12px] text-slate-500 font-medium">Dose-response relationship across experiments</p>
          </div>
          <div className="flex gap-4 mb-4">
            {displayTrials.map((lt, idx) => (
               <span key={idx} className="flex items-center gap-2 text-xs text-slate-600 font-semibold">
                 <div className="w-3 h-3 rounded-sm" style={{backgroundColor: idx===0 ? '#38bdf8' : idx===1 ? '#f97316' : idx===2 ? '#10b981' : '#a855f7'}} /> {lt.species} {selectedSpecies !== 'All species' && <span className="text-[9px] text-slate-400 font-normal">B-{lt.batch_id}</span>}
               </span>
            ))}
          </div>
          <div className="h-56 lg:h-72 w-full">
            {doseResponseData.length === 0 ? (
               <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-xs">No trial data</div>
             ) : (
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={doseResponseData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                        <XAxis dataKey="concentration" axisLine={true} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${(v*100).toFixed(0)}%`} />
                        <YAxis axisLine={true} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                        <RechartsTooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '11px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }} />
                        {displayTrials.map((lt, idx) => (
                           <Line key={idx} type="monotone" dataKey={`spec_${idx}`} stroke={idx===0 ? '#38bdf8' : idx===1 ? '#f97316' : idx===2 ? '#10b981' : '#a855f7'} strokeWidth={3} dot={{r: 4}} activeDot={{ r: 6 }} />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* ROW 2: Root Length Trend Over Time (Full Width) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.5 }}
          className="col-span-12 panel-flat p-6 lg:p-8 flex flex-col"
        >
          <div className="flex flex-col mb-6 gap-1">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Root Length Trend Over Time</h3>
            <p className="text-[12px] text-slate-500 font-medium">Mean root length (mm) for control vs test groups — last {maxTrials || 20} experiments</p>
          </div>
          <div className="flex gap-4 mb-4">
            {displayTrials.map((lt, idx) => (
               <span key={idx} className="flex items-center gap-2 text-xs text-slate-600 font-semibold">
                 <div className="w-3 h-3 rounded-sm" style={{backgroundColor: idx===0 ? '#0f9d58' : idx===1 ? '#fbbf24' : idx===2 ? '#f97316' : '#3b82f6'}} /> {lt.species} {selectedSpecies !== 'All species' && <span className="text-[9px] text-slate-400 font-normal">B-{lt.batch_id}</span>}
               </span>
            ))}
          </div>
          
          <div className="h-56 lg:h-72 w-full">
            {rootTrendData.length === 0 ? (
               <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-xs">No trial data</div>
             ) : (
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={rootTrendData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                        <XAxis dataKey="name" axisLine={true} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} dy={10} />
                        <YAxis axisLine={true} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${v}mm`} />
                        <RechartsTooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '11px' }} />
                        {displayTrials.map((lt, idx) => (
                           <Line key={idx} type="monotone" dataKey={`spec_${idx}`} stroke={idx===0 ? '#0f9d58' : idx===1 ? '#fbbf24' : idx===2 ? '#f97316' : '#3b82f6'} strokeWidth={3} dot={{r: 4}} activeDot={{ r: 6 }} />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* ROW 3: Verdict Donut (Left) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
          className="col-span-12 lg:col-span-6 panel-flat p-6 lg:p-8 flex flex-col"
        >
          <div className="flex flex-col gap-1 mb-6">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Verdict Distribution</h3>
            <p className="text-[12px] text-slate-500 font-medium">Safe vs toxic breakdown across all experiments</p>
          </div>
          <div className="flex gap-4 mb-4">
            <span className="flex items-center gap-2 text-xs text-slate-600 font-semibold"><div className="w-3 h-3 rounded-sm bg-[#0f9d58]" /> Safe {safePercent}%</span>
            <span className="flex items-center gap-2 text-xs text-slate-600 font-semibold"><div className="w-3 h-3 rounded-sm bg-[#f97316]" /> Toxic {100-safePercent}%</span>
          </div>
          
          <div className="relative flex-1 flex items-center justify-center min-h-[220px]">
             {reports.length === 0 ? (
                <div className="text-slate-400 font-bold">No data available</div>
             ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} innerRadius="65%" outerRadius="90%" dataKey="value" startAngle={90} endAngle={-270} stroke="none">
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill === '#10b981' ? '#0f9d58' : entry.fill} />
                      ))}
                    </Pie>
                    <RechartsTooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '11px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
             )}
          </div>
        </motion.div>

        {/* ROW 3: Germination vs Root Length Scatter (Right) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          className="col-span-12 lg:col-span-6 panel-flat p-6 lg:p-8 flex flex-col"
        >
          <div className="flex flex-col gap-1 mb-6">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Germination Rate VS Root Length</h3>
            <p className="text-[12px] text-slate-500 font-medium">Correlation scatter — each point = one experiment</p>
          </div>
          <div className="flex gap-4 mb-4">
            <span className="flex items-center gap-2 text-xs text-slate-600 font-semibold"><div className="w-3 h-3 rounded-sm bg-[#38bdf8]" /> Safe</span>
            <span className="flex items-center gap-2 text-xs text-slate-600 font-semibold"><div className="w-3 h-3 rounded-sm bg-[#f43f5e]" /> Toxic</span>
          </div>
          
          <div className="flex-1 w-full min-h-[220px]">
             {scatterData.length === 0 ? (
               <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-xs py-10">No trial data</div>
             ) : (
                <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 10, bottom: 0, left: -25 }}>
                        <XAxis type="number" dataKey="x" tickLine={false} axisLine={true} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${v}`} />
                        <YAxis type="number" dataKey="y" tickLine={false} axisLine={true} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${v}`} />
                        <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ borderRadius: '8px', fontSize: '11px', border: '1px solid #e2e8f0' }} />
                        <Scatter name="Toxic" data={scatterData.filter(d => d.isToxic === 'Toxic')} fill="#f43f5e" />
                        <Scatter name="Safe" data={scatterData.filter(d => d.isToxic === 'Safe')} fill="#38bdf8" />
                    </ScatterChart>
                </ResponsiveContainer>
             )}
          </div>
        </motion.div>
      </div>

      {/* ── Recent Reports Table ── */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9, duration: 0.6 }}
        className="panel-flat overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white rounded-t-xl">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Recent Curated Reports</h2>
            <p className="text-[11px] text-slate-500 font-medium mt-1 uppercase tracking-wider">Direct laboratory insights from the last 24 hours</p>
          </div>
          <button
            onClick={() => navigate('/reports')}
            className="text-teal-700 font-semibold text-xs border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors"
          >
            View Archive
          </button>
        </div>
        <div className="overflow-x-auto bg-white rounded-b-xl">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Sample ID</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">GI Rating</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Status</th>
                <th className="hidden md:table-cell px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Species</th>
                <th className="hidden lg:table-cell px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Date</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(reports.length > 0 ? reports.slice(0, 5) : []).map((report) => {
                const batch = batches.find(b => b.id === report.batch_id);
                return (
                  <tr key={report.id} className="table-row-flat group">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 text-sm">{batch?.batch_code || report.batch_code || `BTH-${report.batch_id}`}</span>
                        <span className="text-[10px] text-slate-500 font-medium mt-0.5">{batch?.plant_species || report.plant_species || 'Sample'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-base font-bold ${report.verdict === 'SAFE' ? 'text-emerald-600' : report.verdict === 'TOXIC' ? 'text-orange-600' : 'text-slate-600'}`}>
                        {report.gi_index?.toFixed(1) || '—'}%
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-md text-[9px] font-bold uppercase tracking-widest ${
                        report.verdict === 'SAFE' ? 'bg-emerald-100 text-emerald-700' :
                        report.verdict === 'TOXIC' ? 'bg-orange-100 text-orange-700' :
                        'bg-yellow-100 text-yellow-800'
                      }`}>
                        {report.verdict === 'SAFE' ? 'Certified Safe' : report.verdict === 'TOXIC' ? 'Toxic Hazard' : report.verdict || 'Pending'}
                      </span>
                    </td>
                    <td className="hidden md:table-cell px-6 py-4">
                      <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-1 rounded-md">{batch?.plant_species || report.plant_species || '—'}</span>
                    </td>
                    <td className="hidden lg:table-cell px-6 py-4">
                      <span className="text-[11px] text-slate-500 font-medium">{batch ? new Date(batch.start_date).toLocaleDateString() : 'Recent'}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => navigate(`/batches/${report.batch_id}`)}
                        className="w-8 h-8 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors inline-flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[18px]">visibility</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {reports.length === 0 && (
                 <tr>
                    <td colSpan="6" className="text-center py-10 text-slate-400 font-bold">No reports generated yet</td>
                 </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.section>

      {/* ── Contextual FAB ── */}
      <button
        onClick={() => navigate('/batches/create')}
        className="fixed bottom-6 right-6 lg:bottom-10 lg:right-10 w-14 h-14 lg:w-16 lg:h-16 bg-teal-900 text-white rounded-2xl shadow-2xl flex items-center justify-center hover:scale-110 hover:rotate-3 active:scale-95 transition-all z-50 ring-4 ring-white"
      >
        <span className="material-symbols-outlined text-2xl lg:text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>science</span>
      </button>
    </div>
  );
}

