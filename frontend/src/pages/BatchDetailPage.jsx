import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { batchAPI, analysisAPI } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { motion } from 'framer-motion';
import { LineChart, Line, ComposedChart, Area, AreaChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';

export default function BatchDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [batch, setBatch] = useState(null);
  const [trials, setTrials] = useState([]);
  const [chemical, setChemical] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('trials');
  const [showTrialForm, setShowTrialForm] = useState(false);
  const [showChemicalForm, setShowChemicalForm] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [editingTrial, setEditingTrial] = useState(null);
  const [predictions, setPredictions] = useState(null);
  const [optimalTreatment, setOptimalTreatment] = useState(null);
  const [showPredictionForm, setShowPredictionForm] = useState(false);
  const [growthForecast, setGrowthForecast] = useState(null);
  const [toxicityForecast, setToxicityForecast] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => { loadData(); }, [id]);

  const loadData = async () => {
    try {
      const [batchRes, trialsRes] = await Promise.all([batchAPI.get(id), batchAPI.getTrials(id)]);
      setBatch(batchRes.data);
      setTrials(trialsRes.data);
      try { const chemRes = await batchAPI.getChemical(id); setChemical(chemRes.data); } catch (err) {}
      try {
        const reportsRes = await analysisAPI.listReports();
        const batchReport = reportsRes.data.find(r => r.batch_id === parseInt(id));
        if (batchReport) setReport(batchReport);
      } catch (err) {}
    } finally { setLoading(false); }
  };

  const handleCalculateGI = async () => {
    try { const res = await analysisAPI.calculateGI(id); setReport(res.data); } catch (err) { alert('Error: ' + err.response?.data?.detail); }
  };

  const handleDownloadCertificate = async () => {
    try {
      const blob = await analysisAPI.getCertificate(id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `certificate_${batch.batch_code}.pdf`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    } catch (err) { alert('Error downloading certificate'); }
  };

  const handlePredictFuture = async (futureDays = null) => {
    try {
      const res = await analysisAPI.predictFuture(id, futureDays);
      setPredictions(res.data);
    } catch (err) {
      const errMsg = err.response?.data?.detail || err.message || 'Unknown error';
      const displayMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      alert('Error generating predictions: ' + displayMsg);
    }
  };

  const handlePredictOptimalTreatment = async (targetGI = 80) => {
    try {
      const res = await analysisAPI.predictOptimalTreatment(id, targetGI);
      setOptimalTreatment(res.data);
    } catch (err) {
      const errMsg = err.response?.data?.detail || err.message || 'Unknown error';
      const displayMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      alert('Error predicting optimal treatment: ' + displayMsg);
    }
  };

  const handleForecastGrowth = async () => {
    setForecastLoading(true);
    try {
      const res = await analysisAPI.forecastGrowth(id, 14);
      setGrowthForecast(res.data);
    } catch (err) {
      const errMsg = err.response?.data?.detail || err.message || 'Unknown error';
      const displayMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      alert('Error forecasting growth: ' + displayMsg);
    } finally {
      setForecastLoading(false);
    }
  };

  const handleForecastToxicity = async () => {
    setForecastLoading(true);
    try {
      const res = await analysisAPI.forecastToxicity(id, 14);
      setToxicityForecast(res.data);
    } catch (err) {
      const errMsg = err.response?.data?.detail || err.message || 'Unknown error';
      const displayMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      alert('Error forecasting toxicity: ' + displayMsg);
    } finally {
      setForecastLoading(false);
    }
  };

  const handleDeleteTrial = async (trialId) => {
    if (!window.confirm('Delete this trial record? This cannot be undone.')) return;
    try { await batchAPI.deleteTrial(trialId); loadData(); } catch (err) { alert('Error: ' + err.response?.data?.detail); }
  };

  const handleDeleteBatch = async () => {
    if (!window.confirm(`Delete batch "${batch.batch_code}"? All data will be permanently removed.`)) return;
    try { await batchAPI.delete(id); navigate('/batches'); } catch (err) { alert('Error: ' + err.response?.data?.detail); }
  };

  if (loading) return (
    <div className="max-w-[1440px] mx-auto p-10">
      <div className="glass-panel rounded-[2rem] p-16 shimmer h-96" />
    </div>
  );

  const tabs = [
    { key: 'trials', label: 'Trial Data', icon: 'science' },
    ...(isAdmin ? [{ key: 'chemical', label: 'Chemical', icon: 'labs' }] : []),
    { key: 'analysis', label: 'Analysis', icon: 'analytics' },
    { key: 'predictions', label: 'Predictions', icon: 'trending_up' },
  ];

  return (
    <div className="max-w-[1440px] mx-auto p-4 lg:p-10 space-y-6 lg:space-y-8">
      {/* ── Header ── */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/batches')} className="p-3 hover:bg-teal-50 rounded-2xl transition-colors">
            <span className="material-symbols-outlined text-teal-900">arrow_back</span>
          </button>
          <div>
            <h1 className="text-2xl lg:text-4xl font-black text-teal-950 tracking-tight">{batch.batch_code}</h1>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-sm text-slate-500 font-medium">{batch.plant_species}</span>
              <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${
                batch.status === 'COMPLETED' ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-amber-900'
              }`}>{batch.status}</span>
            </div>
          </div>
        </div>
        <button onClick={handleDeleteBatch} className="flex items-center gap-2 px-5 py-3 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs rounded-2xl uppercase tracking-widest transition-all border border-red-100">
          <span className="material-symbols-outlined text-lg">delete</span>
          Delete Batch
        </button>
      </motion.div>

      {/* ── Quick Actions ── */}
      <div className="glass-panel p-4 lg:p-6 rounded-[2rem] flex flex-wrap gap-3">
        {trials.length >= 2 && (
          <button onClick={handleCalculateGI} className="flex items-center gap-2 bg-teal-900 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-teal-900/20">
            <span className="material-symbols-outlined text-lg">bolt</span>
            Calculate GI
          </button>
        )}
        {report && (
          <button onClick={handleDownloadCertificate} className="flex items-center gap-2 bg-emerald-400 text-teal-950 px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-emerald-400/20">
            <span className="material-symbols-outlined text-lg">download</span>
            Download Certificate
          </button>
        )}
        <button onClick={() => setShowBulkUpload(!showBulkUpload)} className="flex items-center gap-2 bg-white text-teal-900 px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:shadow-md transition-all border border-slate-200">
          <span className="material-symbols-outlined text-lg">cloud_upload</span>
          Bulk Upload
        </button>
        <button onClick={() => { setShowTrialForm(!showTrialForm); setEditingTrial(null); }} className="flex items-center gap-2 bg-white text-teal-900 px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:shadow-md transition-all border border-slate-200">
          <span className="material-symbols-outlined text-lg">add</span>
          Add Trial
        </button>
      </div>

      {/* ── Tabs ── */}
      <div className="flex items-center gap-1 p-1.5 bg-slate-100/50 rounded-2xl w-fit">
        {tabs.map(({ key, label, icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 py-3 px-5 text-sm font-bold rounded-xl transition-all ${
              activeTab === key
                ? 'bg-white text-teal-900 shadow-sm border border-slate-200/50'
                : 'text-slate-500 hover:text-teal-900'
            }`}
          >
            <span className="material-symbols-outlined text-lg">{icon}</span>
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {/* ── Tab Content ── */}
      {/* Trials Tab */}
      {activeTab === 'trials' && (
        <div className="space-y-6">
          {showBulkUpload && <BulkUploadForm batchId={id} onSuccess={() => { loadData(); setShowBulkUpload(false); }} />}
          {showTrialForm && <TrialForm batchId={id} onSuccess={() => { loadData(); setShowTrialForm(false); setEditingTrial(null); }} editingTrial={editingTrial} />}

          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-panel rounded-[2rem] overflow-hidden">
            <div className="px-6 lg:px-10 py-5 border-b border-white/50 flex justify-between items-center">
              <div>
                <h2 className="text-lg lg:text-xl font-black text-slate-900">Trial Records</h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">{trials.length} entries logged</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/50">
                    <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Day</th>
                    <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Treatment</th>
                    <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Germ Count</th>
                    <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Root Length</th>
                    <th className="hidden md:table-cell px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Shoot Height</th>
                    <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trials.map((trial) => (
                    <tr key={trial.id} className="table-row-lift group">
                      <td className="px-6 lg:px-10 py-5">
                        <span className="font-black text-teal-900">Day {trial.day_number}</span>
                      </td>
                      <td className="px-6 lg:px-10 py-5">
                        <span className="px-3 py-1 bg-teal-50 text-teal-800 rounded-lg text-[10px] font-black uppercase tracking-widest">{trial.treatment_ratio}</span>
                      </td>
                      <td className="px-6 lg:px-10 py-5">
                        <span className="text-lg font-black text-slate-900">{trial.germ_count}</span>
                      </td>
                      <td className="px-6 lg:px-10 py-5">
                        <span className="text-sm font-bold text-slate-700">{trial.root_length.toFixed(2)} cm</span>
                      </td>
                      <td className="hidden md:table-cell px-6 lg:px-10 py-5">
                        <span className="text-sm font-bold text-slate-700">{trial.shoot_height.toFixed(2)} cm</span>
                      </td>
                      <td className="px-6 lg:px-10 py-5 text-right">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => { setEditingTrial(trial); setShowTrialForm(true); }} className="w-9 h-9 rounded-xl hover:bg-sky-50 text-slate-400 hover:text-sky-600 transition-colors flex items-center justify-center" title="Edit">
                            <span className="material-symbols-outlined text-lg">edit</span>
                          </button>
                          <button onClick={() => handleDeleteTrial(trial.id)} className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors flex items-center justify-center" title="Delete">
                            <span className="material-symbols-outlined text-lg">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {trials.length === 0 && (
                <div className="p-12 text-center">
                  <span className="material-symbols-outlined text-slate-300 text-5xl mb-4 block">science</span>
                  <p className="text-slate-500 font-medium">No trial data yet. Add trials manually or use bulk upload.</p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* Chemical Tab */}
      {activeTab === 'chemical' && isAdmin && (
        <div className="space-y-6">
          {!chemical && !showChemicalForm && (
            <button onClick={() => setShowChemicalForm(true)} className="flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] transition-all shadow-lg shadow-primary/20">
              <span className="material-symbols-outlined text-lg">add</span>
              Add Chemical Data
            </button>
          )}
          {showChemicalForm && <ChemicalForm batchId={id} onSuccess={() => { loadData(); setShowChemicalForm(false); }} />}

          {chemical && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-2 md:grid-cols-3 gap-4 lg:gap-6">
              {[
                { label: 'pH Level', value: chemical.ph.toFixed(2), icon: 'water_drop' },
                { label: 'EC (mS/cm)', value: chemical.ec.toFixed(2), icon: 'electric_bolt' },
                { label: 'C:N Ratio', value: chemical.cn_ratio.toFixed(2), icon: 'balance' },
                { label: 'Chromium (mg/kg)', value: chemical.chromium_mg_kg.toFixed(2), icon: 'science' },
                { label: 'E. coli', value: chemical.ecoli_present ? 'DETECTED' : 'CLEAR', icon: 'bug_report', color: chemical.ecoli_present ? 'text-red-500' : 'text-emerald-600' },
                { label: 'Salmonella', value: chemical.salmonella_present ? 'DETECTED' : 'CLEAR', icon: 'coronavirus', color: chemical.salmonella_present ? 'text-red-500' : 'text-emerald-600' },
              ].map((item) => (
                <div key={item.label} className="glass-panel depth-card p-6 rounded-[2rem]">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="material-symbols-outlined text-teal-600 text-lg">{item.icon}</span>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{item.label}</span>
                  </div>
                  <span className={`text-2xl lg:text-3xl font-black ${item.color || 'text-slate-900'}`}>{item.value}</span>
                </div>
              ))}
            </motion.div>
          )}
          {!chemical && !showChemicalForm && (
            <div className="glass-panel p-12 rounded-[2rem] text-center">
              <span className="material-symbols-outlined text-slate-300 text-5xl mb-4 block">labs</span>
              <p className="text-slate-500 font-medium">No chemical analysis data recorded yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Analysis Tab */}
      {activeTab === 'analysis' && (
        <div>
          {report ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
              <div className="glass-panel depth-card p-6 lg:p-8 rounded-[2rem]">
                <span className="text-[10px] font-black text-teal-700/60 uppercase tracking-[0.2em]">Germination Index</span>
                <span className="block text-3xl lg:text-4xl font-black text-slate-900 mt-2">{report.gi_index.toFixed(1)}%</span>
              </div>
              <div className="glass-panel depth-card p-6 lg:p-8 rounded-[2rem]">
                <span className="text-[10px] font-black text-teal-700/60 uppercase tracking-[0.2em]">Inhibition %</span>
                <span className="block text-3xl lg:text-4xl font-black text-slate-900 mt-2">{report.inhibition_pct.toFixed(1)}%</span>
              </div>
              <div className="glass-panel depth-card p-6 lg:p-8 rounded-[2rem]">
                <span className="text-[10px] font-black text-teal-700/60 uppercase tracking-[0.2em]">R² Confidence</span>
                <span className="block text-3xl lg:text-4xl font-black text-slate-900 mt-2">
                  {report.r_squared !== null && report.r_squared !== undefined ? report.r_squared.toFixed(4) : 'N/A'}
                </span>
              </div>
              <div className={`glass-panel depth-card p-6 lg:p-8 rounded-[2rem] ${report.verdict === 'SAFE' ? 'ring-2 ring-emerald-500/20' : report.verdict === 'TOXIC' ? 'ring-2 ring-red-500/20' : ''}`}>
                <span className="text-[10px] font-black text-teal-700/60 uppercase tracking-[0.2em]">Verdict</span>
                <span className={`block text-3xl lg:text-4xl font-black mt-2 ${
                  report.verdict === 'SAFE' ? 'text-emerald-600' :
                  report.verdict === 'TOXIC' ? 'text-red-500' :
                  'text-amber-600'
                }`}>{report.verdict}</span>
                <div className="mt-3">
                  <span className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${
                    report.verdict === 'SAFE' ? 'bg-emerald-500 text-white shadow-emerald-500/30' :
                    report.verdict === 'TOXIC' ? 'bg-red-500 text-white shadow-red-500/30' :
                    'bg-amber-400 text-amber-900'
                  }`}>
                    {report.verdict === 'SAFE' ? 'Certified Safe' : report.verdict === 'TOXIC' ? 'Toxic Hazard' : 'Marginal'}
                  </span>
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="glass-panel p-8 lg:p-12 rounded-[2rem] flex items-start gap-4">
              <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-amber-600" style={{ fontVariationSettings: "'FILL' 1" }}>info</span>
              </div>
              <div>
                <p className="font-black text-teal-950 text-lg">Analysis Not Yet Executed</p>
                <p className="text-sm text-slate-500 mt-1 font-medium">Add at least 2 trial records and click "Calculate GI" to generate the phytotoxicity analysis report.</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Predictions Tab */}
      {activeTab === 'predictions' && (
        <div className="space-y-6">
          {/* Prediction Controls */}
          <div className="glass-panel p-4 lg:p-6 rounded-[2rem] flex flex-wrap gap-3">
            <button
              onClick={() => handlePredictFuture()}
              className="flex items-center gap-2 bg-purple-600 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-purple-600/20"
            >
              <span className="material-symbols-outlined text-lg">trending_up</span>
              Predict Future GI
            </button>
            <button
              onClick={() => handlePredictOptimalTreatment()}
              className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-indigo-600/20"
            >
              <span className="material-symbols-outlined text-lg">target</span>
              Optimal Treatment
            </button>
            <button
              onClick={() => handleForecastGrowth()}
              disabled={forecastLoading}
              className="flex items-center gap-2 bg-emerald-600 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-lg">grass</span>
              Forecast Growth
            </button>
            <button
              onClick={() => handleForecastToxicity()}
              disabled={forecastLoading}
              className="flex items-center gap-2 bg-red-600 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-red-600/20 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-lg">warning</span>
              Forecast Toxicity
            </button>
            <button
              onClick={() => setShowPredictionForm(!showPredictionForm)}
              className="flex items-center gap-2 bg-white text-teal-900 px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:shadow-md transition-all border border-slate-200"
            >
              <span className="material-symbols-outlined text-lg">settings</span>
              Custom Prediction
            </button>
          </div>

          {/* Custom Prediction Form */}
          {showPredictionForm && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="glass-panel p-6 rounded-[2rem]">
              <h3 className="font-black text-teal-950 text-lg mb-4">Custom Prediction Settings</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Future Days (comma-separated)</label>
                  <input
                    type="text"
                    placeholder="7,10,14,21"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const days = e.target.value.split(',').map(d => parseInt(d.trim())).filter(d => !isNaN(d));
                        if (days.length > 0) handlePredictFuture(days);
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Target GI for Optimization</label>
                  <input
                    type="number"
                    placeholder="80"
                    min="0"
                    max="100"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const target = parseFloat(e.target.value);
                        if (!isNaN(target) && target >= 0 && target <= 100) {
                          handlePredictOptimalTreatment(target);
                        }
                      }
                    }}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* Future Predictions */}
          {predictions && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              {/* Prediction Summary */}
              <div className="glass-panel p-6 rounded-[2rem]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-black text-teal-950 text-xl">Future GI Predictions</h3>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-500">Confidence:</span>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                      predictions.confidence_score >= 0.8 ? 'bg-emerald-100 text-emerald-700' :
                      predictions.confidence_score >= 0.6 ? 'bg-amber-100 text-amber-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {(predictions.confidence_score * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Trend Indicator */}
                <div className="mb-4">
                  <span className="text-sm font-bold text-slate-600">Trend: </span>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest ${
                    predictions.trend === 'improving' ? 'bg-emerald-100 text-emerald-700' :
                    predictions.trend === 'worsening' ? 'bg-red-100 text-red-700' :
                    'bg-blue-100 text-blue-700'
                  }`}>
                    {predictions.trend.replace('_', ' ')}
                  </span>
                </div>

                {/* Recommendations */}
                {predictions.recommendations && predictions.recommendations.length > 0 && (
                  <div className="mb-4">
                    <h4 className="font-bold text-teal-900 mb-2">Recommendations:</h4>
                    <ul className="space-y-1">
                      {predictions.recommendations.map((rec, idx) => (
                        <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
                          <span className="material-symbols-outlined text-teal-600 text-sm mt-0.5">lightbulb</span>
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Model Info */}
                {predictions.model_info && (
                  <div className="text-xs text-slate-500 border-t border-slate-200 pt-3">
                    <span>Based on {predictions.model_info.data_points_used} data points, {predictions.model_info.treatments_analyzed} treatments analyzed</span>
                  </div>
                )}
              </div>

              {/* Predictions Table */}
              {predictions.predictions && predictions.predictions.length > 0 && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-panel rounded-[2rem] overflow-hidden">
                  <div className="px-6 lg:px-10 py-5 border-b border-white/50">
                    <h3 className="text-lg lg:text-xl font-black text-slate-900">Predicted Results</h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">GI forecasts for future days</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-slate-50/50">
                          <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Day</th>
                          <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Treatment</th>
                          <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Predicted GI</th>
                          <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Inhibition %</th>
                          <th className="px-6 lg:px-10 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Verdict</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {predictions.predictions.map((pred, idx) => (
                          <tr key={idx} className="table-row-lift group">
                            <td className="px-6 lg:px-10 py-5">
                              <span className="font-black text-teal-900">Day {pred.day}</span>
                            </td>
                            <td className="px-6 lg:px-10 py-5">
                              <span className="px-3 py-1 bg-teal-50 text-teal-800 rounded-lg text-[10px] font-black uppercase tracking-widest">{pred.treatment}</span>
                            </td>
                            <td className="px-6 lg:px-10 py-5">
                              <span className="text-lg font-black text-slate-900">{pred.predicted_gi}%</span>
                            </td>
                            <td className="px-6 lg:px-10 py-5">
                              <span className="text-sm font-bold text-slate-700">{pred.predicted_inhibition}%</span>
                            </td>
                            <td className="px-6 lg:px-10 py-5">
                              <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${
                                pred.predicted_verdict === 'SAFE' ? 'bg-emerald-500 text-white' :
                                pred.predicted_verdict === 'TOXIC' ? 'bg-red-500 text-white' :
                                'bg-amber-400 text-amber-900'
                              }`}>
                                {pred.predicted_verdict}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </motion.div>
          )}

          {/* Optimal Treatment Predictions */}
          {optimalTreatment && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <div className="glass-panel p-6 rounded-[2rem]">
                <h3 className="font-black text-teal-950 text-xl mb-4">Optimal Treatment Analysis</h3>
                <div className="mb-4">
                  <span className="text-sm font-bold text-slate-600">Target GI: </span>
                  <span className="font-black text-teal-900">{optimalTreatment.target_gi}%</span>
                </div>

                {/* Treatment Rankings */}
                {optimalTreatment.optimal_treatments && optimalTreatment.optimal_treatments.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="font-bold text-teal-900">Treatment Performance Ranking:</h4>
                    {optimalTreatment.optimal_treatments.map((treatment, idx) => (
                      <div key={idx} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                        <div className="flex items-center gap-3">
                          <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black ${
                            idx === 0 ? 'bg-emerald-500 text-white' : 'bg-slate-300 text-slate-700'
                          }`}>
                            {idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-slate-900">{treatment.treatment}</span>
                            <div className="text-xs text-slate-500">
                              Avg GI: {treatment.average_gi}% • Distance from target: {treatment.distance_from_target.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          treatment.performance_rating === 'excellent' ? 'bg-emerald-100 text-emerald-700' :
                          treatment.performance_rating === 'good' ? 'bg-blue-100 text-blue-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                          {treatment.performance_rating}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Recommendations */}
                {optimalTreatment.recommendations && optimalTreatment.recommendations.length > 0 && (
                  <div className="mt-4">
                    <h4 className="font-bold text-teal-900 mb-2">Optimization Recommendations:</h4>
                    <ul className="space-y-1">
                      {optimalTreatment.recommendations.map((rec, idx) => (
                        <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
                          <span className="material-symbols-outlined text-teal-600 text-sm mt-0.5">recommend</span>
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Growth Forecast */}
          {growthForecast && !growthForecast.error && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <div className="glass-panel p-6 rounded-[2rem]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-black text-teal-950 text-xl">Growth Trend Forecast (14-Day)</h3>
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest ${
                      growthForecast.trend_risk === 'IMPROVING' ? 'bg-emerald-100 text-emerald-700' :
                      growthForecast.trend_risk === 'DECLINING' ? 'bg-red-100 text-red-700' :
                      'bg-blue-100 text-blue-700'
                    }`}>
                      {growthForecast.trend_risk}
                    </span>
                  </div>
                </div>

                {growthForecast.forecast && growthForecast.forecast.length > 0 && (
                  <div className="w-full h-80 rounded-xl overflow-hidden bg-slate-50 p-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={growthForecast.forecast} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(31,41,51,0.12)" />
                        <XAxis dataKey="day" />
                        <YAxis />
                        <Tooltip 
                          contentStyle={{
                            backgroundColor: '#fff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '0.75rem',
                          }}
                          formatter={(value) => value.toFixed(1)}
                        />
                        <Legend />
                        <Area type="monotone" dataKey="upper_bound" stroke="rgba(34, 197, 94, 0.3)" fill="rgba(34, 197, 94, 0.1)" name="Upper Bound (95% CI)" />
                        <Line type="monotone" dataKey="predicted" stroke="#2EE6A6" strokeWidth={3} dot={{ fill: '#005545', r: 4 }} name="Predicted Growth" />
                        <Area type="monotone" dataKey="lower_bound" stroke="rgba(34, 197, 94, 0.3)" fill="rgba(34, 197, 94, 0.1)" name="Lower Bound (95% CI)" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="mt-4 p-4 bg-slate-50 rounded-xl text-sm text-slate-600">
                  <span className="font-bold">Model Info:</span> R² = {growthForecast.r_squared?.toFixed(4)} | Slope = {growthForecast.slope?.toFixed(3)} units/day
                </div>
              </div>
            </motion.div>
          )}

          {/* Toxicity Forecast */}
          {toxicityForecast && !toxicityForecast.error && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <div className="glass-panel p-6 rounded-[2rem]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-black text-teal-950 text-xl">Toxicity Trend Forecast (14-Day)</h3>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest ${
                    toxicityForecast.slope < -5 ? 'bg-emerald-100 text-emerald-700' :
                    toxicityForecast.slope > 5 ? 'bg-red-100 text-red-700' :
                    'bg-blue-100 text-blue-700'
                  }`}>
                    {toxicityForecast.slope < -5 ? 'Improving' : toxicityForecast.slope > 5 ? 'Worsening' : 'Stable'}
                  </span>
                </div>

                {toxicityForecast.forecast && toxicityForecast.forecast.length > 0 && (
                  <div className="w-full h-80 rounded-xl overflow-hidden bg-slate-50 p-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={toxicityForecast.forecast} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(31,41,51,0.12)" />
                        <XAxis dataKey="day" />
                        <YAxis />
                        <Tooltip 
                          contentStyle={{
                            backgroundColor: '#fff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '0.75rem',
                          }}
                          formatter={(value) => value.toFixed(1)}
                        />
                        <Legend />
                        <Area type="monotone" dataKey="upper_bound" stroke="rgba(239, 68, 68, 0.3)" fill="rgba(239, 68, 68, 0.1)" name="Upper Bound (95% CI)" />
                        <Line type="monotone" dataKey="predicted" stroke="#D63447" strokeWidth={3} dot={{ fill: '#005545', r: 4 }} name="Predicted Toxicity" />
                        <Area type="monotone" dataKey="lower_bound" stroke="rgba(239, 68, 68, 0.3)" fill="rgba(239, 68, 68, 0.1)" name="Lower Bound (95% CI)" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="mt-4 p-4 bg-slate-50 rounded-xl text-sm text-slate-600">
                  <span className="font-bold">Model Info:</span> R² = {toxicityForecast.r_squared?.toFixed(4)} | Slope = {toxicityForecast.slope?.toFixed(3)} units/day
                </div>
              </div>
            </motion.div>
          )}

          {!predictions && !optimalTreatment && !growthForecast && !toxicityForecast && (
            <div className="glass-panel p-8 lg:p-12 rounded-[2rem] flex items-start gap-4">
              <div className="w-12 h-12 bg-purple-100 rounded-2xl flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-purple-600" style={{ fontVariationSettings: "'FILL' 1" }}>trending_up</span>
              </div>
              <div>
                <p className="font-black text-teal-950 text-lg">AI-Powered Predictions</p>
                <p className="text-sm text-slate-500 mt-1 font-medium">
                  Generate future GI forecasts and optimize treatment ratios using advanced statistical modeling.
                  Requires at least 3 trial data points for reliable predictions.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Sub-Components ── */

function TrialForm({ batchId, onSuccess, editingTrial }) {
  const [data, setData] = useState({
    treatment_ratio: 'control', day_number: 1, germ_count: 0, root_length: 0, shoot_height: 0,
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (editingTrial) {
      setData({ treatment_ratio: editingTrial.treatment_ratio, day_number: editingTrial.day_number, germ_count: editingTrial.germ_count, root_length: editingTrial.root_length, shoot_height: editingTrial.shoot_height });
    }
  }, [editingTrial]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingTrial) {
        await batchAPI.updateTrial(editingTrial.id, { batch_id: editingTrial.batch_id, ...data });
      } else {
        await batchAPI.addTrial({ batch_id: parseInt(batchId), ...data });
      }
      onSuccess();
    } catch (err) {
      let errMsg = 'Unexpected error';
      const responseData = err.response?.data;
      if (responseData) {
        if (typeof responseData.detail === 'string') errMsg = responseData.detail;
        else if (Array.isArray(responseData.detail)) errMsg = responseData.detail.map(item => item?.loc && item?.msg ? `${item.loc.join('.')}: ${item.msg}` : JSON.stringify(item)).join('; ');
        else errMsg = JSON.stringify(responseData.detail || responseData);
      } else if (err.message) errMsg = err.message;
      alert('Error: ' + errMsg);
    } finally { setLoading(false); }
  };

  const inputCls = "w-full pl-14 pr-6 py-4 bg-white/80 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none text-teal-950 font-semibold placeholder:text-slate-300";

  return (
    <motion.form initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} onSubmit={handleSubmit} className="glass-card p-6 lg:p-8 rounded-[2rem] shadow-xl border border-white/60 space-y-6">
      <h3 className="text-lg font-black text-teal-950">{editingTrial ? 'Edit Trial Record' : 'Add New Trial Record'}</h3>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Treatment</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">science</span>
            <select value={data.treatment_ratio} onChange={(e) => setData({ ...data, treatment_ratio: e.target.value })} className={`${inputCls} appearance-none cursor-pointer`}>
              <option>control</option><option>test</option><option>1:1</option><option>1:2</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Day</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">today</span>
            <input type="number" value={data.day_number} onChange={(e) => setData({ ...data, day_number: parseInt(e.target.value) })} className={inputCls} required />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Germ Count</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">grass</span>
            <input type="number" value={data.germ_count} onChange={(e) => setData({ ...data, germ_count: parseInt(e.target.value) })} className={inputCls} required />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Root Length</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">straighten</span>
            <input type="number" step="0.1" value={data.root_length} onChange={(e) => setData({ ...data, root_length: parseFloat(e.target.value) })} className={inputCls} required />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Shoot Height</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">height</span>
            <input type="number" step="0.1" value={data.shoot_height} onChange={(e) => setData({ ...data, shoot_height: parseFloat(e.target.value) })} className={inputCls} required />
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={loading} className="bg-primary text-white px-8 py-3 rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-primary/20 disabled:opacity-50">
          {loading ? 'Saving...' : editingTrial ? 'Update Record' : 'Add Record'}
        </button>
        {editingTrial && (
          <button type="button" onClick={() => onSuccess()} className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-500 hover:bg-slate-100 transition-all">Cancel</button>
        )}
      </div>
    </motion.form>
  );
}

function ChemicalForm({ batchId, onSuccess }) {
  const [data, setData] = useState({ batch_id: parseInt(batchId), ph: 7.0, ec: 0, cn_ratio: 0, chromium_mg_kg: 0, ecoli_present: false, salmonella_present: false });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try { await batchAPI.addChemical(data); onSuccess(); } catch (err) { alert('Error: ' + err.response?.data?.detail); } finally { setLoading(false); }
  };

  const inputCls = "w-full pl-14 pr-6 py-4 bg-white/80 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all outline-none text-teal-950 font-semibold";

  return (
    <motion.form initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} onSubmit={handleSubmit} className="glass-card p-6 lg:p-8 rounded-[2rem] shadow-xl border border-white/60 space-y-6">
      <h3 className="text-lg font-black text-teal-950">Chemical Analysis Data</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { key: 'ph', label: 'pH', icon: 'water_drop', step: '0.01' },
          { key: 'ec', label: 'EC (mS/cm)', icon: 'electric_bolt', step: '0.01' },
          { key: 'cn_ratio', label: 'C:N Ratio', icon: 'balance', step: '0.01' },
          { key: 'chromium_mg_kg', label: 'Chromium (mg/kg)', icon: 'science', step: '0.01' },
        ].map(({ key, label, icon, step }) => (
          <div key={key}>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">{label}</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">{icon}</span>
              <input type="number" step={step} value={data[key]} onChange={(e) => setData({ ...data, [key]: parseFloat(e.target.value) })} className={inputCls} required />
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-6">
        {[
          { key: 'ecoli_present', label: 'E. coli Present' },
          { key: 'salmonella_present', label: 'Salmonella Present' },
        ].map(({ key, label }) => (
          <label key={key} className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={data[key]} onChange={(e) => setData({ ...data, [key]: e.target.checked })} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-teal-600 focus:ring-teal-500/20" />
            <span className="text-sm font-bold text-slate-600">{label}</span>
          </label>
        ))}
      </div>
      <button type="submit" disabled={loading} className="bg-primary text-white px-8 py-3 rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-primary/20 disabled:opacity-50">
        {loading ? 'Saving...' : 'Save Chemical Data'}
      </button>
    </motion.form>
  );
}

function BulkUploadForm({ batchId, onSuccess }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!file) { setError('Please select a file'); return; }
    setLoading(true);
    try {
      const response = await batchAPI.uploadExcel(parseInt(batchId), file);
      alert(`✓ Successfully imported ${response.data.records.length} trial records!`);
      setFile(null);
      onSuccess();
    } catch (err) { setError(err.response?.data?.detail || 'Failed to upload Excel file'); } finally { setLoading(false); }
  };

  return (
    <motion.form initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} onSubmit={handleSubmit} className="glass-card p-6 lg:p-8 rounded-[2rem] shadow-xl border border-sky-200/50 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-sky-100 rounded-xl flex items-center justify-center">
          <span className="material-symbols-outlined text-sky-600">cloud_upload</span>
        </div>
        <div>
          <h3 className="font-black text-teal-950">Bulk Import Trial Data</h3>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Excel Upload</p>
        </div>
      </div>
      <div>
        <input type="file" accept=".xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="w-full border border-slate-200 rounded-2xl px-4 py-4 bg-white/80 text-teal-950 font-semibold file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:uppercase file:tracking-widest file:bg-primary file:text-white file:cursor-pointer" required />
        <p className="text-[10px] text-slate-400 mt-2 font-medium">
          <strong>Columns:</strong> Day, Treatment, Germ Count, Root Length (cm), Shoot Height (cm)
        </p>
      </div>
      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl">
          <span className="material-symbols-outlined text-red-500" style={{ fontVariationSettings: "'FILL' 1" }}>error</span>
          <span className="text-sm text-red-700 font-medium">{error}</span>
        </div>
      )}
      <button type="submit" disabled={loading || !file} className="bg-sky-600 text-white px-8 py-3 rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-sky-600/20 disabled:opacity-50">
        {loading ? 'Uploading...' : 'Import Excel'}
      </button>
    </motion.form>
  );
}
