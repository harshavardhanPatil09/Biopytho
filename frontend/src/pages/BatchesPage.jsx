import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchAPI } from '../lib/api';
import { motion } from 'framer-motion';

export default function BatchesPage() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadBatches(); }, []);

  const loadBatches = async () => {
    try {
      const res = await batchAPI.list();
      setBatches(res.data);
    } finally {
      setLoading(false);
    }
  };

  const fadeUp = {
    hidden: { opacity: 0, y: 20 },
    visible: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.08, duration: 0.4 } }),
  };

  return (
    <div className="max-w-[1440px] mx-auto p-4 lg:p-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-800 tracking-tight mb-1">Batches</h1>
          <p className="text-slate-500 text-sm">Manage all plant trials and experiments</p>
        </div>
        <button
          onClick={() => navigate('/batches/create')}
          className="flex items-center gap-1.5 btn-flat bg-[#0f9d58] hover:bg-[#0b8043] text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
        >
          <span className="material-symbols-outlined text-lg">add</span>
          New Batch
        </button>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="panel-flat p-8 h-64 shimmer" />
          ))}
        </div>
      )}

      {/* Batch Cards */}
      {!loading && batches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
          {batches.map((batch, i) => (
            <motion.div
              key={batch.id}
              custom={i}
              initial="hidden"
              animate="visible"
              variants={fadeUp}
              onClick={() => navigate(`/batches/${batch.id}`)}
              className="bg-white rounded-xl border border-slate-100 shadow-sm p-5 cursor-pointer hover:shadow-md transition-shadow flex flex-col"
            >
              <div className="flex items-start justify-between mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-[#e6f4ea] rounded-xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-[#0f9d58]">eco</span>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">{batch.batch_code}</h3>
                    <p className="text-sm text-slate-500">{batch.plant_species}</p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-slate-400 text-sm mt-1">arrow_forward_ios</span>
              </div>

              <div className="space-y-2 mb-6">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500">Status:</span>
                  <span className={`text-sm font-semibold uppercase ${
                    batch.status === 'COMPLETED' ? 'text-[#e6b800]' : // Matching screenshot orange-ish for SAFE/TOXIC or standard.
                    batch.status === 'PENDING' ? 'text-[#e6b800]' :
                    'text-slate-600'
                  }`}>
                    {batch.status === 'COMPLETED' ? 'SAFE' : 'TOXIC'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500">Date:</span>
                  <span className="text-sm font-medium text-slate-800">{new Date(batch.start_date).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="mt-auto pt-2 border-t border-transparent">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/batches/${batch.id}`);
                  }}
                  className="w-full py-2.5 bg-[#e6f4ea] hover:bg-[#d4eadc] text-[#0f9d58] font-medium text-sm rounded-lg transition-colors"
                >
                  View Details
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && batches.length === 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="panel-flat p-12 lg:p-20 text-center"
        >
          <div className="w-20 h-20 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-8 border border-slate-200">
            <span className="material-symbols-outlined text-slate-400 text-4xl">science</span>
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-3 tracking-tight">No Assays Recorded</h3>
          <p className="text-slate-500 mb-8 max-w-md mx-auto text-sm">
            Start your first phytotoxicity analysis by creating a new batch. All data will be validated against ISO 11269 standards.
          </p>
          <button
            onClick={() => navigate('/batches/create')}
            className="btn-flat bg-[#065f46] hover:bg-[#064e3b] text-white px-8 py-3.5 rounded-xl font-bold uppercase tracking-wider text-sm inline-flex items-center gap-3"
          >
            <span className="material-symbols-outlined">add</span>
            Create First Assay
          </button>
        </motion.div>
      )}
    </div>
  );
}
