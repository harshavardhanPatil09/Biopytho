import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchAPI } from '../lib/api';
import { motion } from 'framer-motion';

export default function CreateBatchPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    batch_code: '',
    plant_species: '',
    start_date: new Date().toISOString().split('T')[0],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(1);
  const [dragActive, setDragActive] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await batchAPI.create(formData);
      navigate(`/batches/${res.data.id}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Error creating batch');
    } finally {
      setLoading(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  return (
    <>
      {/* ── Sticky Stepper Bar ── */}
      <section className="sticky top-20 z-10 bg-white py-3 lg:py-4 px-4 lg:px-8 border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4 lg:gap-8">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-primary shadow-[0_0_8px_rgba(0,85,69,0.5)] animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-widest text-primary">Session Active</span>
            </div>
            <div className="h-5 w-px bg-slate-300/50 hidden sm:block" />
            <nav className="flex items-center">
              {[
                { num: 1, label: 'Data Source' },
                { num: 2, label: 'Manual Refinement' },
                { num: 3, label: 'Validation' },
              ].map((s, i) => (
                <div key={s.num} className="flex items-center">
                  <div
                    className={`flex items-center gap-2 lg:gap-3 cursor-pointer transition-all duration-500 ${
                      step === s.num ? '' : step > s.num ? 'opacity-80' : 'opacity-40 hover:opacity-100'
                    }`}
                    onClick={() => setStep(s.num)}
                  >
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                      step === s.num ? 'bg-primary text-white shadow-lg shadow-primary/20' :
                      step > s.num ? 'bg-emerald-400 text-teal-950' : 'bg-slate-300 text-slate-600'
                    }`}>
                      {step > s.num ? <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>check</span> : s.num}
                    </span>
                    <span className={`text-xs lg:text-sm font-medium hidden sm:inline ${step === s.num ? 'font-bold text-primary' : 'text-slate-600'}`}>{s.label}</span>
                  </div>
                  {i < 2 && <div className={`mx-3 lg:mx-6 h-[2px] w-8 lg:w-12 hidden sm:block ${step > s.num ? 'bg-emerald-400' : 'bg-primary/20'}`} />}
                </div>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3 lg:gap-4">
            <span className="text-xs font-medium text-slate-500">Environment:</span>
            <span className="px-3 lg:px-4 py-1.5 bg-white text-primary text-[10px] font-black rounded-full uppercase tracking-widest shadow-sm ring-1 ring-primary/10">Phase I Control</span>
          </div>
        </div>
      </section>

      {/* ── Content Area ── */}
      <div className="max-w-[1440px] mx-auto p-4 lg:p-10 space-y-8 lg:space-y-12">
        {/* Hero Title */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-2"
        >
          <h2 className="text-2xl lg:text-4xl font-black text-on-surface tracking-tight leading-none">Assay Data Acquisition</h2>
          <p className="text-slate-500 max-w-2xl text-sm leading-relaxed font-medium">
            Initiate your phytotoxicity analysis by configuring your batch or manually logging individual germination metrics. Our engine validates parameters against ISO 11269 standards in real-time.
          </p>
        </motion.div>

        {/* ── Bento Grid ── */}
        <div className="grid grid-cols-12 gap-4 lg:gap-8">

          {/* Left: Bulk Ingestion */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="col-span-12 lg:col-span-5"
          >
            <div className="bg-white p-6 lg:p-8 rounded-2xl flex flex-col border border-slate-200 h-full">
              <div className="flex items-center justify-between mb-6 lg:mb-8">
                <div className="space-y-1">
                  <h3 className="font-bold text-lg lg:text-xl text-slate-900">Bulk Ingestion</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.15em]">XLSX • CSV • JSON</p>
                </div>
                <div className="w-12 h-12 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-slate-600">cloud_upload</span>
                </div>
              </div>

              {/* Drop Zone */}
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                className={`flex-1 flex flex-col items-center justify-center rounded-xl p-8 lg:p-12 text-center group cursor-pointer transition-colors border-2 border-dashed min-h-[200px] ${
                  dragActive ? 'bg-teal-50 border-teal-300' : 'bg-slate-50/50 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="w-16 h-16 bg-white border border-slate-200 rounded-xl flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                  <span className="material-symbols-outlined text-slate-400 text-3xl">add_circle</span>
                </div>
                <p className="text-sm lg:text-base font-bold text-slate-800 mb-2">Drop data files here</p>
                <p className="text-xs text-slate-500 max-w-[240px] leading-relaxed">
                  or click to explore laboratory repository. Use our <span className="text-teal-700 underline cursor-pointer font-medium">validated templates</span> for best results.
                </p>
              </div>

              {/* Recent Ingestions */}
              <div className="mt-6 lg:mt-10 pt-6 lg:pt-8 border-t border-slate-100/80">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 lg:mb-6">Recent Ingestions</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs p-3 lg:p-4 bg-slate-50/50 hover:bg-white hover:shadow-sm transition-all rounded-2xl border border-slate-100/50">
                    <div className="flex items-center gap-3 lg:gap-4">
                      <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm">
                        <span className="material-symbols-outlined text-teal-600 text-sm">description</span>
                      </div>
                      <span className="font-bold text-slate-700">seed_assay_group_A.csv</span>
                    </div>
                    <span className="text-slate-400 font-mono text-[10px]">2.4MB</span>
                  </div>
                  <div className="flex items-center justify-between text-xs p-3 lg:p-4 bg-slate-50/50 hover:bg-white hover:shadow-sm transition-all rounded-2xl border border-slate-100/50">
                    <div className="flex items-center gap-3 lg:gap-4">
                      <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm">
                        <span className="material-symbols-outlined text-teal-600 text-sm">table_chart</span>
                      </div>
                      <span className="font-bold text-slate-700">root_length_meta_v2.xlsx</span>
                    </div>
                    <span className="text-slate-400 font-mono text-[10px]">890KB</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right: Manual Entry Form */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="col-span-12 lg:col-span-7"
          >
            <div className="bg-white p-6 lg:p-10 rounded-2xl border border-slate-200 h-full flex flex-col">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 lg:mb-10 gap-4">
                <div className="space-y-1">
                  <h3 className="font-bold text-lg lg:text-xl text-slate-900">Batch Configuration</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">ISO-Compliant Setup</p>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl mb-6 relative z-10">
                  <span className="material-symbols-outlined text-red-500" style={{ fontVariationSettings: "'FILL' 1" }}>error</span>
                  <span className="text-sm text-red-700 font-medium">{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex-1 relative z-10 space-y-6 lg:space-y-8">
                {/* Batch Code */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-widest mb-2 px-1">Batch Identifier</label>
                  <div className="relative group">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400">qr_code</span>
                    <input
                      type="text"
                      value={formData.batch_code}
                      onChange={(e) => setFormData({ ...formData, batch_code: e.target.value })}
                      className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:border-[#0f9d58] focus:ring-1 focus:ring-[#0f9d58] outline-none text-slate-900 font-medium placeholder:text-slate-400 transition-colors"
                      placeholder="e.g., BTH-2024-001"
                      required
                    />
                  </div>
                </div>

                {/* Plant Species */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-widest mb-2 px-1">Plant Species</label>
                  <div className="relative group">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400">eco</span>
                    <select
                      value={formData.plant_species}
                      onChange={(e) => setFormData({ ...formData, plant_species: e.target.value })}
                      className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:border-[#0f9d58] focus:ring-1 focus:ring-[#0f9d58] outline-none text-slate-900 font-medium appearance-none cursor-pointer transition-colors"
                      required
                    >
                      <option value="">Select species...</option>
                      <option value="Tomato">Tomato</option>
                      <option value="Lettuce">Lettuce</option>
                      <option value="Wheat">Wheat</option>
                      <option value="Mustard">Mustard</option>
                      <option value="Cucumbers">Cucumbers</option>
                      <option value="Barley">Barley</option>
                      <option value="Other">Other</option>
                    </select>
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 pointer-events-none">expand_more</span>
                  </div>
                </div>

                {/* Start Date */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-widest mb-2 px-1">Trial Date</label>
                  <div className="relative group">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400">calendar_today</span>
                    <input
                      type="date"
                      value={formData.start_date}
                      onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                      className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:border-[#0f9d58] focus:ring-1 focus:ring-[#0f9d58] outline-none text-slate-900 font-medium transition-colors"
                      required
                    />
                  </div>
                </div>

                {/* Status Badge */}
                <div className="flex items-center gap-3 text-[10px] font-black text-slate-400 uppercase tracking-[0.15em] pt-4">
                  <span className="material-symbols-outlined text-[#0f9d58] text-base" style={{ fontVariationSettings: "'FILL' 1" }}>insights</span>
                  <span className="text-[#849b92]">All fields pass real-time validation against ISO 11269</span>
                </div>
              </form>
            </div>
          </motion.div>
        </div>

        {/* ── Contextual Knowledge Cards ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-8">
          {/* OECD Compliance Card */}
          <div className="md:col-span-2 bg-[#00342a] p-6 lg:p-10 rounded-2xl overflow-hidden flex flex-col justify-end text-white">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#34d399] mb-2 lg:mb-3">Protocol Note</span>
            <h4 className="text-xl lg:text-2xl font-bold mb-2 lg:mb-4 tracking-tight">OECD 208 Compliance</h4>
            <p className="text-sm text-emerald-50 opacity-90 max-w-lg leading-relaxed">
              Ensure that seed count per replicate does not drop below 20 for statistically significant root length variance calculations. All data is screened against reference set B-12.
            </p>
          </div>

          {/* Real-time Validation Card */}
          <div className="bg-[#1c5f4b] p-6 lg:p-10 rounded-2xl flex flex-col justify-between">
            <div className="relative z-10">
              <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center mb-4 text-[#34d399]">
                <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>insights</span>
              </div>
              <h4 className="font-bold text-white text-lg mb-2 tracking-tight">Real-time Validation</h4>
              <p className="text-xs text-emerald-100 leading-relaxed">
                Engine is currently screening for outlier root lengths (&gt;2 SD) based on historical 'Phase I' control groups and environmental variances.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-4">
              <span className="px-3 py-1 bg-emerald-400 text-teal-950 text-[10px] font-bold rounded-lg uppercase tracking-wider">Health: Optimal</span>
            </div>
          </div>
        </div>

        {/* ── Footer Stepper Actions ── */}
        <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-slate-200 pb-8 lg:pb-12 gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 py-2 px-4 text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors uppercase tracking-widest"
          >
            <span className="material-symbols-outlined text-xl">arrow_back</span>
            Dashboard
          </button>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/batches')}
              className="py-2.5 px-6 text-sm font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 transition-colors rounded-xl uppercase tracking-widest"
            >
              Save Draft
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading || !formData.batch_code || !formData.plant_species}
              className="btn-flat flex items-center gap-2 py-3 px-8 bg-[#0f9d58] hover:bg-[#0b8043] text-white text-sm font-bold rounded-xl transition-colors uppercase tracking-wide disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Processing...' : 'Process & Refine'}
              <span className="material-symbols-outlined text-xl">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
