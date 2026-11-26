import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { batchAPI, analysisAPI } from '../lib/api';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import {
  ArrowLeft, Pencil, Trash2, Play, Download, Upload, Plus,
  FlaskConical, Beaker, BarChart2, TrendingUp, AlertCircle, Info
} from 'lucide-react';

export default function BatchDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [batch, setBatch] = useState(null);
  const [trials, setTrials] = useState([]);
  const [chemical, setChemical] = useState(null);
  const [compliance, setCompliance] = useState(null);
  const [report, setReport] = useState(null);
  const [giDetails, setGiDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [actionError, setActionError] = useState('');
  const [activeTab, setActiveTab] = useState('trials');
  const [showEditBatch, setShowEditBatch] = useState(false);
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

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, [id]);

  const loadData = async () => {
    setPageError('');
    setActionError('');
    try {
      const [batchRes, trialsRes] = await Promise.all([batchAPI.get(id), batchAPI.getTrials(id)]);
      setBatch(batchRes.data);
      setTrials(trialsRes.data);
      try {
        const chemRes = await batchAPI.getChemical(id);
        setChemical(chemRes.data);
        try {
          const compRes = await analysisAPI.checkCompliance(id);
          setCompliance(compRes.data);
        } catch { setCompliance(null); }
      } catch {
        setChemical(null);
        setCompliance(null);
      }
      try {
        const reportsRes = await analysisAPI.listReports();
        const batchReport = reportsRes.data.find((r) => r.batch_id === parseInt(id, 10));
        if (batchReport) setReport(batchReport);
      } catch { /* no reports data */ }
    } catch (err) {
      setPageError(err.response?.data?.detail || 'Failed to load batch details.');
    } finally {
      setLoading(false);
    }
  };

  const formatApiError = (err) => {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail.map((item) => (item?.loc && item?.msg ? `${item.loc.join('.')}: ${item.msg}` : JSON.stringify(item))).join('; ');
    }
    return err.message || 'Request failed';
  };

  const handleCalculateGI = async () => {
    setActionError('');
    try {
      const res = await analysisAPI.calculateGI(id);
      setReport(res.data);
      setGiDetails(res.data);
      setActiveTab('analysis');
      loadData();
    } catch (err) {
      setActionError(formatApiError(err));
    }
  };

  const handleDownloadCertificate = async () => {
    setActionError('');
    try {
      const blob = await analysisAPI.getCertificate(id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `biophyto_report_${batch.batch_code}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(formatApiError(err));
    }
  };

  const handlePredictFuture = async (futureDays = null) => {
    setActionError('');
    try {
      const res = await analysisAPI.predictFuture(id, futureDays);
      setPredictions(res.data);
    } catch (err) {
      setActionError('Prediction error: ' + formatApiError(err));
    }
  };

  const handlePredictOptimalTreatment = async (targetGI = 80) => {
    setActionError('');
    try {
      const res = await analysisAPI.predictOptimalTreatment(id, targetGI);
      setOptimalTreatment(res.data);
    } catch (err) {
      setActionError('Optimization error: ' + formatApiError(err));
    }
  };

  const handleForecastGrowth = async () => {
    setActionError('');
    setForecastLoading(true);
    try {
      const res = await analysisAPI.forecastGrowth(id, 14);
      setGrowthForecast(res.data);
    } catch (err) {
      setActionError('Growth forecast error: ' + formatApiError(err));
    } finally {
      setForecastLoading(false);
    }
  };

  const handleForecastToxicity = async () => {
    setActionError('');
    setForecastLoading(true);
    try {
      const res = await analysisAPI.forecastToxicity(id, 14);
      setToxicityForecast(res.data);
    } catch (err) {
      setActionError('Toxicity forecast error: ' + formatApiError(err));
    } finally {
      setForecastLoading(false);
    }
  };

  const handleDeleteTrial = async (trialId) => {
    if (!window.confirm('Delete this trial record? This cannot be undone.')) return;
    setActionError('');
    try {
      await batchAPI.deleteTrial(trialId);
      loadData();
    } catch (err) {
      setActionError(formatApiError(err));
    }
  };

  const handleDeleteBatch = async () => {
    if (!window.confirm(`Delete batch "${batch.batch_code}"? All associated trials, chemical data, and reports will be permanently removed.`)) return;
    setActionError('');
    try {
      await batchAPI.delete(id);
      navigate('/batches');
    } catch (err) {
      setActionError(formatApiError(err));
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto space-y-6">
        <div className="surface-card h-24 shimmer" />
        <div className="surface-card h-80 shimmer" />
      </div>
    );
  }

  if (pageError || !batch) {
    return (
      <div className="max-w-[640px] mx-auto surface-card p-10 text-center space-y-4">
        <AlertCircle size={32} strokeWidth={1.5} className="text-[#E8412C] mx-auto" />
        <h2 className="text-[18px] font-medium text-[#1F2419]">{pageError || 'Batch not found'}</h2>
        <button type="button" onClick={() => navigate('/batches')} className="btn-primary h-9 px-4 text-[13px]">
          Back to batches
        </button>
      </div>
    );
  }

  const statusDot =
    batch.status === 'SAFE' ? 'bg-[#6A8A5B]' :
    batch.status === 'MARGINAL' ? 'bg-[#B45309]' :
    batch.status === 'TOXIC' ? 'bg-[#E8412C]' : 'bg-[#9CA3AF]';

  const tabs = [
    { key: 'trials', label: 'Trials', icon: FlaskConical },
    { key: 'chemical', label: 'Chemical', icon: Beaker },
    { key: 'analysis', label: 'Analysis', icon: BarChart2 },
    { key: 'predictions', label: 'Projections', icon: TrendingUp },
  ];

  const giMarkerLeft = report ? `${Math.min(100, Math.max(0, report.gi_index))}%` : '0%';

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/batches')}
            className="h-9 w-9 rounded-lg border border-[#D6D9D2] bg-white flex items-center justify-center text-[#4A5244] hover:bg-[#EDEEE9]"
            aria-label="Back to batches"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[#1F2419] leading-tight">
                {batch.batch_code}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#4A5244] px-2.5 py-0.5 bg-white border border-[#D6D9D2] rounded-md">
                <span className={`w-2 h-2 rounded-full ${statusDot}`} />
                {batch.status}
              </span>
            </div>
            <p className="text-[14px] text-[#4A5244] mt-0.5">
              {batch.plant_species}
              {batch.start_date && <span className="font-mono text-[13px] text-[#737E6D] ml-3">Started {new Date(batch.start_date).toLocaleDateString()}</span>}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEditBatch(!showEditBatch)}
            className="btn-secondary h-9 px-3 text-[13px] inline-flex items-center gap-1.5"
          >
            <Pencil size={14} strokeWidth={1.5} />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteBatch}
            className="h-9 px-3 text-[13px] font-medium text-[#B91C1C] bg-white border border-[#D6D9D2] hover:bg-[#FDF0EE] rounded-lg inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 size={14} strokeWidth={1.5} />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {showEditBatch && (
        <EditBatchForm
          batch={batch}
          onCancel={() => setShowEditBatch(false)}
          onSuccess={() => {
            setShowEditBatch(false);
            loadData();
          }}
        />
      )}

      {actionError && (
        <div className="flex items-center justify-between p-4 bg-[#FDF0EE] border border-[#F5C4BE] rounded-xl text-[13px] text-[#B91C1C]">
          <span className="flex items-center gap-2"><AlertCircle size={16} strokeWidth={1.5} />{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="font-medium underline">Dismiss</button>
        </div>
      )}

      {/* ── Action Bar ── */}
      <div className="surface-card p-3 flex flex-wrap items-center gap-2">
        {trials.length >= 2 && (
          <button
            type="button"
            onClick={handleCalculateGI}
            className="btn-primary h-9 px-3.5 text-[13px] inline-flex items-center gap-1.5"
          >
            <Play size={14} strokeWidth={1.75} />
            <span>Calculate GI</span>
          </button>
        )}
        {report && (
          <button
            type="button"
            onClick={handleDownloadCertificate}
            className="btn-secondary h-9 px-3.5 text-[13px] inline-flex items-center gap-1.5"
          >
            <Download size={14} strokeWidth={1.5} />
            <span>Download PDF report</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => { setActiveTab('trials'); setShowBulkUpload(!showBulkUpload); }}
          className="btn-secondary h-9 px-3.5 text-[13px] inline-flex items-center gap-1.5"
        >
          <Upload size={14} strokeWidth={1.5} />
          <span>Import Excel</span>
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab('trials'); setShowTrialForm(!showTrialForm); setEditingTrial(null); }}
          className="btn-secondary h-9 px-3.5 text-[13px] inline-flex items-center gap-1.5"
        >
          <Plus size={14} strokeWidth={1.5} />
          <span>Add trial</span>
        </button>
      </div>

      {/* ── Tab Switcher ── */}
      <div className="inline-flex p-1 bg-[#EDEEE9] border border-[#D6D9D2] rounded-lg gap-1">
        {tabs.map(({ key, label, icon }) => {
          const active = activeTab === key;
          return (
            <button
              type="button"
              key={key}
              onClick={() => setActiveTab(key)}
              className={`h-8 px-3.5 rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-white text-[#1F2419] shadow-xs border border-[#D6D9D2]'
                  : 'text-[#737E6D] hover:text-[#1F2419]'
              }`}
            >
              {React.createElement(icon, {
                size: 14,
                strokeWidth: 1.5,
                className: active ? 'text-[#E8412C]' : '',
              })}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* ── Trials Tab ── */}
      {activeTab === 'trials' && (
        <div className="space-y-4">
          {showBulkUpload && <BulkUploadForm batchId={id} onSuccess={() => { loadData(); setShowBulkUpload(false); }} />}
          {showTrialForm && (
            <TrialForm
              batchId={id}
              onSuccess={() => { loadData(); setShowTrialForm(false); setEditingTrial(null); }}
              onCancel={() => { setShowTrialForm(false); setEditingTrial(null); }}
              editingTrial={editingTrial}
            />
          )}

          <div className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#D6D9D2] flex justify-between items-center">
              <div>
                <h2 className="text-[16px] font-medium text-[#1F2419]">Trial observations</h2>
                <p className="text-[13px] text-[#737E6D] font-mono tabular-nums">{trials.length} records</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F5EF] border-b border-[#D6D9D2] text-[12px] font-medium text-[#737E6D]">
                    <th className="px-6 py-3">Day</th>
                    <th className="px-6 py-3">Treatment</th>
                    <th className="px-6 py-3 text-right">Replicate</th>
                    <th className="px-6 py-3 text-right">Germ count</th>
                    <th className="px-6 py-3 text-right">Root (cm)</th>
                    <th className="hidden md:table-cell px-6 py-3 text-right">Shoot (cm)</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6D9D2] text-[14px]">
                  {trials.map((trial) => (
                    <tr key={trial.id} className="hover:bg-[#F7F5EF] transition-colors">
                      <td className="px-6 py-3.5 font-mono text-[#1F2419] tabular-nums">Day {trial.day_number}</td>
                      <td className="px-6 py-3.5 font-medium text-[#1F2419]">{trial.treatment_ratio}</td>
                      <td className="px-6 py-3.5 text-right font-mono text-[#737E6D] tabular-nums">{trial.replicate || 1}</td>
                      <td className="px-6 py-3.5 text-right font-mono text-[#1F2419] tabular-nums">{trial.germ_count}</td>
                      <td className="px-6 py-3.5 text-right font-mono text-[#1F2419] tabular-nums">{trial.root_length.toFixed(2)}</td>
                      <td className="hidden md:table-cell px-6 py-3.5 text-right font-mono text-[#4A5244] tabular-nums">{trial.shoot_height.toFixed(2)}</td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => { setEditingTrial(trial); setShowTrialForm(true); }}
                            className="p-1.5 text-[#737E6D] hover:text-[#1F2419] rounded-md hover:bg-[#EDEEE9]"
                            title="Edit"
                          >
                            <Pencil size={14} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTrial(trial.id)}
                            className="p-1.5 text-[#737E6D] hover:text-[#B91C1C] rounded-md hover:bg-[#FDF0EE]"
                            title="Delete"
                          >
                            <Trash2 size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {trials.length === 0 && (
                <div className="p-12 text-center text-[13px] text-[#737E6D]">
                  No trial observations yet. Add a trial manually or import an Excel sheet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Chemical Tab ── */}
      {activeTab === 'chemical' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowChemicalForm(!showChemicalForm)}
              className="btn-primary h-9 px-4 text-[13px] inline-flex items-center gap-1.5"
            >
              {chemical ? <Pencil size={14} strokeWidth={1.5} /> : <Plus size={14} strokeWidth={1.5} />}
              <span>{chemical ? 'Update chemical data' : 'Add chemical data'}</span>
            </button>
          </div>
          {showChemicalForm && (
            <ChemicalForm
              batchId={id}
              existing={chemical}
              onSuccess={() => { loadData(); setShowChemicalForm(false); }}
            />
          )}

          {chemical ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[
                  { label: 'pH level', value: chemical.ph.toFixed(2), unit: 'pH' },
                  { label: 'Electrical conductivity', value: chemical.ec.toFixed(2), unit: 'dS/m' },
                  { label: 'C:N ratio', value: chemical.cn_ratio.toFixed(2), unit: ':1' },
                  { label: 'Chromium', value: chemical.chromium_mg_kg.toFixed(2), unit: 'mg/kg' },
                  { label: 'E. coli', value: chemical.ecoli_present ? 'Detected' : 'Clear', bad: chemical.ecoli_present },
                  { label: 'Salmonella', value: chemical.salmonella_present ? 'Detected' : 'Clear', bad: chemical.salmonella_present },
                ].map((item) => (
                  <div key={item.label} className="surface-card p-5">
                    <div className="text-[13px] text-[#737E6D]">{item.label}</div>
                    <div className={`mt-2 text-[26px] font-medium font-mono tabular-nums leading-none ${
                      item.bad === true ? 'text-[#E8412C]' : item.bad === false ? 'text-[#6A8A5B]' : 'text-[#1F2419]'
                    }`}>
                      {item.value}
                      {item.unit && <span className="text-[13px] text-[#737E6D] ml-1.5 font-normal">{item.unit}</span>}
                    </div>
                  </div>
                ))}
              </div>

              {compliance && (
                <div className={`p-5 rounded-xl border ${compliance.passed ? 'bg-[#E8EDE3] border-[#C5D1B9]' : 'bg-[#FDF0EE] border-[#F5C4BE]'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-[14px] font-medium text-[#1F2419]">Chemical parameter screening</h3>
                    <span className={`font-mono text-[12px] font-medium ${compliance.passed ? 'text-[#4E6B3F]' : 'text-[#B91C1C]'}`}>
                      {compliance.grade}
                    </span>
                  </div>
                  {compliance.flags?.length > 0 ? (
                    <ul className="list-disc pl-5 text-[13px] text-[#B91C1C] space-y-1">
                      {compliance.flags.map((f, idx) => <li key={idx}>{f}</li>)}
                    </ul>
                  ) : (
                    <p className="text-[13px] text-[#4E6B3F]">
                      All measured chemical and pathogen parameters are within reference thresholds.
                    </p>
                  )}
                </div>
              )}
            </>
          ) : !showChemicalForm && (
            <div className="surface-card p-12 text-center text-[13px] text-[#737E6D]">
              No chemical analysis data recorded yet.
            </div>
          )}
        </div>
      )}

      {/* ── Analysis Tab ── */}
      {activeTab === 'analysis' && (
        <div className="space-y-6">
          {report ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="surface-card p-5">
                  <div className="text-[13px] text-[#737E6D]">Germination Index</div>
                  <div className="mt-2 text-[30px] font-medium font-mono tabular-nums text-[#E8412C] leading-none">
                    {report.gi_index.toFixed(2)}%
                  </div>
                </div>
                <div className="surface-card p-5">
                  <div className="text-[13px] text-[#737E6D]">Inhibition</div>
                  <div className="mt-2 text-[30px] font-medium font-mono tabular-nums text-[#1F2419] leading-none">
                    {report.inhibition_pct.toFixed(2)}%
                  </div>
                </div>
                <div className="surface-card p-5">
                  <div className="text-[13px] text-[#737E6D]">Regression R²</div>
                  <div className="mt-2 text-[30px] font-medium font-mono tabular-nums text-[#1F2419] leading-none">
                    {report.r_squared !== null && report.r_squared !== undefined ? report.r_squared.toFixed(4) : 'N/A'}
                  </div>
                </div>
                <div className="surface-card p-5">
                  <div className="text-[13px] text-[#737E6D]">Classification</div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${statusDot}`} />
                    <span className="text-[24px] font-medium text-[#1F2419] leading-none">{report.verdict}</span>
                  </div>
                </div>
              </div>

              {/* Signature GI Threshold Ruler */}
              <div className="surface-card p-6 space-y-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#1F2419]">GI threshold scale</span>
                  <span className="font-mono text-[#4A5244] tabular-nums">Measured: {report.gi_index.toFixed(2)}%</span>
                </div>
                <div className="relative pt-2 pb-1">
                  <div className="h-2.5 w-full rounded-full overflow-hidden flex">
                    <div className="w-1/2 bg-[#E8412C]/85" />
                    <div className="w-[30%] bg-[#B45309]/80" />
                    <div className="w-[20%] bg-[#6A8A5B]/90" />
                  </div>
                  <div
                    className="absolute top-0.5 -translate-x-1/2 w-3 h-5 bg-[#1F2419] rounded-xs border-2 border-white shadow-xs"
                    style={{ left: giMarkerLeft }}
                    title={`GI: ${report.gi_index.toFixed(2)}%`}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-[#737E6D] tabular-nums">
                  <span>0% Toxic</span>
                  <span>50% Marginal</span>
                  <span>80% Safe</span>
                  <span>100%</span>
                </div>
              </div>

              {giDetails?.day_breakdown?.length > 0 && (
                <div className="surface-card overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#D6D9D2]">
                    <h3 className="text-[16px] font-medium text-[#1F2419]">Day-matched treatment vs control</h3>
                    <p className="text-[13px] text-[#737E6D]">RSG%, RRG%, and GI% computed against same-day control</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="bg-[#F7F5EF] border-b border-[#D6D9D2] text-[12px] font-medium text-[#737E6D]">
                          <th className="px-4 py-3">Day</th>
                          <th className="px-4 py-3">Treatment</th>
                          <th className="px-4 py-3 text-right">Ctrl germ</th>
                          <th className="px-4 py-3 text-right">Trt germ</th>
                          <th className="px-4 py-3 text-right">Ctrl root (cm)</th>
                          <th className="px-4 py-3 text-right">Trt root (cm)</th>
                          <th className="px-4 py-3 text-right">RSG %</th>
                          <th className="px-4 py-3 text-right">RRG %</th>
                          <th className="px-4 py-3 text-right">GI %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D6D9D2] font-mono tabular-nums">
                        {giDetails.day_breakdown.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[#F7F5EF]">
                            <td className="px-4 py-3 font-sans font-medium">Day {row.day_number}</td>
                            <td className="px-4 py-3 font-sans">{row.treatment_ratio}</td>
                            <td className="px-4 py-3 text-right">{row.control_germ_mean.toFixed(1)}</td>
                            <td className="px-4 py-3 text-right">{row.treatment_germ_mean.toFixed(1)}</td>
                            <td className="px-4 py-3 text-right">{row.control_root_mean.toFixed(2)}</td>
                            <td className="px-4 py-3 text-right">{row.treatment_root_mean.toFixed(2)}</td>
                            <td className="px-4 py-3 text-right">{row.rsg_pct.toFixed(1)}%</td>
                            <td className="px-4 py-3 text-right">{row.rrg_pct.toFixed(1)}%</td>
                            <td className="px-4 py-3 text-right font-medium text-[#6A8A5B]">{row.gi_index.toFixed(2)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="surface-card p-8 flex items-start gap-3">
              <Info size={18} strokeWidth={1.5} className="text-[#737E6D] shrink-0 mt-0.5" />
              <div>
                <p className="text-[15px] font-medium text-[#1F2419]">Analysis not yet executed</p>
                <p className="text-[13px] text-[#737E6D] mt-1">
                  Add control and treatment trial records and click Calculate GI to generate the phytotoxicity report.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Projections Tab ── */}
      {activeTab === 'predictions' && (
        <div className="space-y-4">
          <div className="surface-card p-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => handlePredictFuture()} className="btn-primary h-9 px-3.5 text-[13px]">
              Project future GI
            </button>
            <button type="button" onClick={() => handlePredictOptimalTreatment()} className="btn-secondary h-9 px-3.5 text-[13px]">
              Compare treatments
            </button>
            <button type="button" onClick={handleForecastGrowth} disabled={forecastLoading} className="btn-secondary h-9 px-3.5 text-[13px] disabled:opacity-50">
              Forecast GI trend
            </button>
            <button type="button" onClick={handleForecastToxicity} disabled={forecastLoading} className="btn-secondary h-9 px-3.5 text-[13px] disabled:opacity-50">
              Forecast inhibition trend
            </button>
            <button type="button" onClick={() => setShowPredictionForm(!showPredictionForm)} className="btn-secondary h-9 px-3.5 text-[13px]">
              Custom horizon
            </button>
          </div>

          {showPredictionForm && (
            <div className="surface-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Future days (comma-separated, press Enter)</label>
                <input
                  type="text"
                  placeholder="7,10,14,21"
                  className="w-full h-9 px-3 border border-[#D6D9D2] rounded-lg text-[13px] font-mono outline-none focus:border-[#9CAF88]"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const days = e.target.value.split(',').map((d) => parseInt(d.trim(), 10)).filter((d) => !isNaN(d) && d > 0);
                      if (days.length > 0) handlePredictFuture(days);
                    }
                  }}
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Target GI % (press Enter)</label>
                <input
                  type="number"
                  placeholder="80"
                  min="0"
                  max="100"
                  className="w-full h-9 px-3 border border-[#D6D9D2] rounded-lg text-[13px] font-mono outline-none focus:border-[#9CAF88]"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const target = parseFloat(e.target.value);
                      if (!isNaN(target) && target >= 0 && target <= 100) handlePredictOptimalTreatment(target);
                    }
                  }}
                />
              </div>
            </div>
          )}

          {predictions && (
            <div className="surface-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-medium text-[#1F2419]">Future GI projections</h3>
                <span className="font-mono text-[12px] text-[#4A5244] bg-[#EDEEE9] px-2.5 py-1 rounded-md">
                  Model fit R²: {predictions.r_squared != null ? predictions.r_squared.toFixed(4) : 'N/A'}
                </span>
              </div>
              {predictions.recommendations?.map((rec, idx) => (
                <p key={idx} className="text-[13px] text-[#4A5244]">{rec}</p>
              ))}
              {predictions.model_info?.limitation && (
                <p className="text-[12px] text-[#737E6D] border-t border-[#D6D9D2] pt-3">
                  {predictions.model_info.limitation}
                </p>
              )}
              {predictions.predictions?.length > 0 && (
                <div className="overflow-x-auto border border-[#D6D9D2] rounded-lg">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[#F7F5EF] border-b border-[#D6D9D2] text-[12px] text-[#737E6D]">
                      <tr>
                        <th className="px-4 py-2.5">Day</th>
                        <th className="px-4 py-2.5">Treatment</th>
                        <th className="px-4 py-2.5 text-right">Projected GI</th>
                        <th className="px-4 py-2.5 text-right">Inhibition %</th>
                        <th className="px-4 py-2.5">Class</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D6D9D2] font-mono tabular-nums">
                      {predictions.predictions.map((pred, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2.5 font-sans">Day {pred.day}</td>
                          <td className="px-4 py-2.5 font-sans">{pred.treatment}</td>
                          <td className="px-4 py-2.5 text-right">{pred.predicted_gi}%</td>
                          <td className="px-4 py-2.5 text-right">{pred.predicted_inhibition}%</td>
                          <td className="px-4 py-2.5 font-sans">{pred.predicted_verdict}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {optimalTreatment && (
            <div className="surface-card p-6 space-y-3">
              <h3 className="text-[16px] font-medium text-[#1F2419]">Treatment comparison (Target GI: {optimalTreatment.target_gi}%)</h3>
              <div className="space-y-2">
                {optimalTreatment.optimal_treatments?.map((t, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-[#F7F5EF] border border-[#D6D9D2] rounded-lg text-[13px]">
                    <div>
                      <span className="font-medium text-[#1F2419]">{t.treatment}</span>
                      <span className="font-mono text-[#737E6D] ml-3">Mean GI: {t.average_gi}%</span>
                    </div>
                    <span className="font-mono text-[12px] text-[#6A8A5B]">{t.performance_rating}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {growthForecast && !growthForecast.error && (
            <div className="surface-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-medium text-[#1F2419]">GI trend forecast (14-day)</h3>
                <span className="font-mono text-[12px] text-[#4A5244]">{growthForecast.trend_risk}</span>
              </div>
              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={growthForecast.forecast} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D6D9D2" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                    <Tooltip formatter={(v) => v.toFixed(1)} />
                    <Legend />
                    <Area type="monotone" dataKey="upper_bound" stroke="#9CAF88" fill="#E8EDE3" name="Upper 95% PI" />
                    <Line type="monotone" dataKey="predicted" stroke="#6A8A5B" strokeWidth={2} dot={{ r: 3 }} name="Projected GI (%)" />
                    <Area type="monotone" dataKey="lower_bound" stroke="#9CAF88" fill="#E8EDE3" name="Lower 95% PI" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="font-mono text-[12px] text-[#737E6D]">
                R² = {growthForecast.r_squared?.toFixed(4)} | Slope = {growthForecast.slope?.toFixed(3)} %/day
              </p>
            </div>
          )}

          {toxicityForecast && !toxicityForecast.error && (
            <div className="surface-card p-6 space-y-4">
              <h3 className="text-[16px] font-medium text-[#1F2419]">Inhibition trend forecast (14-day)</h3>
              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={toxicityForecast.forecast} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D6D9D2" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#737E6D', fontFamily: 'DM Mono' }} />
                    <Tooltip formatter={(v) => v.toFixed(1)} />
                    <Legend />
                    <Area type="monotone" dataKey="upper_bound" stroke="#F5C4BE" fill="#FDF0EE" name="Upper 95% PI" />
                    <Line type="monotone" dataKey="predicted" stroke="#E8412C" strokeWidth={2} dot={{ r: 3 }} name="Projected Inhibition (%)" />
                    <Area type="monotone" dataKey="lower_bound" stroke="#F5C4BE" fill="#FDF0EE" name="Lower 95% PI" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="font-mono text-[12px] text-[#737E6D]">
                R² = {toxicityForecast.r_squared?.toFixed(4)} | Slope = {toxicityForecast.slope?.toFixed(3)} %/day
              </p>
            </div>
          )}

          {!predictions && !optimalTreatment && !growthForecast && !toxicityForecast && (
            <div className="surface-card p-8 flex items-start gap-3">
              <TrendingUp size={18} strokeWidth={1.5} className="text-[#737E6D] shrink-0 mt-0.5" />
              <div>
                <p className="text-[15px] font-medium text-[#1F2419]">Statistical trend projections</p>
                <p className="text-[13px] text-[#737E6D] mt-1">
                  Run linear or polynomial trend projections across day-matched observations. Requires at least 2 distinct observation days with both control and treatment data.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EditBatchForm({ batch, onCancel, onSuccess }) {
  const [formData, setFormData] = useState({
    batch_code: batch.batch_code || '',
    plant_species: batch.plant_species || '',
    start_date: batch.start_date || '',
    notes: batch.notes || '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await batchAPI.update(batch.id, {
        batch_code: formData.batch_code.trim(),
        plant_species: formData.plant_species.trim(),
        start_date: formData.start_date || null,
        notes: formData.notes.trim() || null,
      });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update batch.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="surface-card p-5 space-y-4">
      <h3 className="text-[15px] font-medium text-[#1F2419]">Edit batch metadata</h3>
      {error && <p className="text-[13px] text-[#B91C1C]">{error}</p>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <input type="text" value={formData.batch_code} onChange={(e) => setFormData({ ...formData, batch_code: e.target.value })} placeholder="Batch code" className="h-9 px-3 border border-[#D6D9D2] rounded-lg text-[13px] outline-none focus:border-[#9CAF88]" required />
        <input type="text" value={formData.plant_species} onChange={(e) => setFormData({ ...formData, plant_species: e.target.value })} placeholder="Plant species" className="h-9 px-3 border border-[#D6D9D2] rounded-lg text-[13px] outline-none focus:border-[#9CAF88]" required />
        <input type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} className="h-9 px-3 border border-[#D6D9D2] rounded-lg text-[13px] font-mono outline-none focus:border-[#9CAF88]" />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={loading} className="btn-primary h-8 px-3.5 text-[13px]">
          {loading ? 'Saving...' : 'Save changes'}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary h-8 px-3.5 text-[13px]">
          Cancel
        </button>
      </div>
    </form>
  );
}

function TrialForm({ batchId, onSuccess, onCancel, editingTrial }) {
  const [data, setData] = useState({
    treatment_ratio: 'control',
    day_number: 1,
    replicate: 1,
    germ_count: 0,
    root_length: 0,
    shoot_height: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (editingTrial) {
      setData({
        treatment_ratio: editingTrial.treatment_ratio,
        day_number: editingTrial.day_number,
        replicate: editingTrial.replicate || 1,
        germ_count: editingTrial.germ_count,
        root_length: editingTrial.root_length,
        shoot_height: editingTrial.shoot_height,
      });
    }
  }, [editingTrial]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!data.treatment_ratio.trim()) {
      setError('Treatment ratio is required.');
      return;
    }
    if (data.day_number < 0 || data.germ_count < 0 || data.root_length < 0 || data.shoot_height < 0) {
      setError('Measurements and day number cannot be negative.');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        ...data,
        treatment_ratio: data.treatment_ratio.trim(),
        batch_id: editingTrial ? editingTrial.batch_id : parseInt(batchId, 10),
      };
      if (editingTrial) {
        await batchAPI.updateTrial(editingTrial.id, payload);
      } else {
        await batchAPI.addTrial(payload);
      }
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save trial record.');
    } finally {
      setLoading(false);
    }
  };

  const inputCls = "w-full h-9 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] font-mono text-[#1F2419] outline-none focus:border-[#9CAF88]";

  return (
    <form onSubmit={handleSubmit} className="surface-card p-5 space-y-4">
      <h3 className="text-[15px] font-medium text-[#1F2419]">{editingTrial ? 'Edit trial record' : 'Add trial record'}</h3>
      {error && <p className="text-[13px] text-[#B91C1C]">{error}</p>}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[12px] text-[#737E6D] mb-1">Treatment</label>
          <input type="text" list="treatment-presets" value={data.treatment_ratio} onChange={(e) => setData({ ...data, treatment_ratio: e.target.value })} className={`${inputCls} font-sans`} placeholder="control / 50%" required />
          <datalist id="treatment-presets">
            <option value="control" />
            <option value="25%" />
            <option value="50%" />
            <option value="75%" />
            <option value="100%" />
          </datalist>
        </div>
        <div>
          <label className="block text-[12px] text-[#737E6D] mb-1">Day</label>
          <input type="number" min="0" value={data.day_number} onChange={(e) => setData({ ...data, day_number: parseInt(e.target.value, 10) || 0 })} className={inputCls} required />
        </div>
        <div>
          <label className="block text-[12px] text-[#737E6D] mb-1">Replicate</label>
          <input type="number" min="1" value={data.replicate} onChange={(e) => setData({ ...data, replicate: parseInt(e.target.value, 10) || 1 })} className={inputCls} required />
        </div>
        <div>
          <label className="block text-[12px] text-[#737E6D] mb-1">Germ count</label>
          <input type="number" min="0" value={data.germ_count} onChange={(e) => setData({ ...data, germ_count: parseInt(e.target.value, 10) || 0 })} className={inputCls} required />
        </div>
        <div>
          <label className="block text-[12px] text-[#737E6D] mb-1">Root (cm)</label>
          <input type="number" min="0" step="0.01" value={data.root_length} onChange={(e) => setData({ ...data, root_length: parseFloat(e.target.value) || 0 })} className={inputCls} required />
        </div>
        <div>
          <label className="block text-[12px] text-[#737E6D] mb-1">Shoot (cm)</label>
          <input type="number" min="0" step="0.01" value={data.shoot_height} onChange={(e) => setData({ ...data, shoot_height: parseFloat(e.target.value) || 0 })} className={inputCls} required />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={loading} className="btn-primary h-8 px-4 text-[13px] disabled:opacity-50">
          {loading ? 'Saving...' : editingTrial ? 'Update' : 'Add record'}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary h-8 px-4 text-[13px]">
          Cancel
        </button>
      </div>
    </form>
  );
}

function ChemicalForm({ batchId, existing, onSuccess }) {
  const [data, setData] = useState({
    batch_id: parseInt(batchId, 10),
    ph: existing?.ph ?? 7.0,
    ec: existing?.ec ?? 0,
    cn_ratio: existing?.cn_ratio ?? 0,
    chromium_mg_kg: existing?.chromium_mg_kg ?? 0,
    ecoli_present: existing?.ecoli_present ?? false,
    salmonella_present: existing?.salmonella_present ?? false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await batchAPI.addChemical(data);
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save chemical data.');
    } finally {
      setLoading(false);
    }
  };

  const inputCls = "w-full h-9 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[13px] font-mono text-[#1F2419] outline-none focus:border-[#9CAF88]";

  return (
    <form onSubmit={handleSubmit} className="surface-card p-5 space-y-4">
      <h3 className="text-[15px] font-medium text-[#1F2419]">Chemical analysis data</h3>
      {error && <p className="text-[13px] text-[#B91C1C]">{error}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { key: 'ph', label: 'pH (0–14)', min: 0, max: 14, step: '0.01' },
          { key: 'ec', label: 'EC (dS/m)', min: 0, step: '0.01' },
          { key: 'cn_ratio', label: 'C:N ratio', min: 0, step: '0.01' },
          { key: 'chromium_mg_kg', label: 'Chromium (mg/kg)', min: 0, step: '0.01' },
        ].map(({ key, label, min, max, step }) => (
          <div key={key}>
            <label className="block text-[12px] text-[#737E6D] mb-1">{label}</label>
            <input type="number" min={min} max={max} step={step} value={data[key]} onChange={(e) => setData({ ...data, [key]: parseFloat(e.target.value) || 0 })} className={inputCls} required />
          </div>
        ))}
      </div>
      <div className="flex gap-6 text-[13px]">
        {[
          { key: 'ecoli_present', label: 'E. coli present' },
          { key: 'salmonella_present', label: 'Salmonella present' },
        ].map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2 cursor-pointer text-[#1F2419]">
            <input type="checkbox" checked={data[key]} onChange={(e) => setData({ ...data, [key]: e.target.checked })} className="w-4 h-4 rounded" />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <button type="submit" disabled={loading} className="btn-primary h-8 px-4 text-[13px] disabled:opacity-50">
        {loading ? 'Saving...' : 'Save chemical data'}
      </button>
    </form>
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
      await batchAPI.uploadExcel(parseInt(batchId, 10), file);
      setFile(null);
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to upload Excel file');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="surface-card p-5 space-y-3">
      <h3 className="text-[15px] font-medium text-[#1F2419]">Import trial data (.xlsx / .xls)</h3>
      <input
        type="file"
        accept=".xlsx,.xls"
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        className="w-full text-[13px] text-[#4A5244] border border-[#D6D9D2] rounded-lg p-2 bg-[#F7F5EF]"
        required
      />
      <p className="text-[12px] font-mono text-[#737E6D]">
        Columns: day_number, treatment_ratio, germ_count, root_length, shoot_height
      </p>
      {error && (
        <div className="p-3 bg-[#FDF0EE] border border-[#F5C4BE] rounded-lg text-[13px] text-[#B91C1C]">
          {error}
        </div>
      )}
      <button type="submit" disabled={loading || !file} className="btn-primary h-8 px-4 text-[13px] disabled:opacity-50">
        {loading ? 'Uploading...' : 'Import Excel'}
      </button>
    </form>
  );
}
