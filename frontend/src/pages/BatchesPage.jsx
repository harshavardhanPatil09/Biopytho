import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchAPI } from '../lib/api';
import { Plus, Sprout, ArrowRight, AlertCircle } from 'lucide-react';

export default function BatchesPage() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { loadBatches(); }, []);

  const loadBatches = async () => {
    setError('');
    try {
      const res = await batchAPI.list();
      setBatches(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load batches.');
    } finally {
      setLoading(false);
    }
  };

  const statusDot = (status) => {
    if (status === 'SAFE') return 'bg-[#6A8A5B]';
    if (status === 'MARGINAL') return 'bg-[#B45309]';
    if (status === 'TOXIC') return 'bg-[#E8412C]';
    return 'bg-[#9CA3AF]';
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[#1F2419]">Batches</h1>
          <p className="text-[14px] text-[#4A5244] mt-0.5">
            Recorded plant bioassay batches and trial sets
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/batches/create')}
          className="btn-primary h-9 px-4 text-[13px] inline-flex items-center gap-1.5"
        >
          <Plus size={15} strokeWidth={1.75} />
          <span>New batch</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between p-4 bg-[#FDF0EE] border border-[#F5C4BE] rounded-xl text-[13px] text-[#B91C1C]">
          <span className="flex items-center gap-2"><AlertCircle size={16} strokeWidth={1.5} />{error}</span>
          <button type="button" onClick={loadBatches} className="font-medium underline">Retry</button>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-44 shimmer" />
          ))}
        </div>
      )}

      {!loading && batches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.map((batch) => (
            <div
              key={batch.id}
              onClick={() => navigate(`/batches/${batch.id}`)}
              className="surface-card p-5 cursor-pointer hover:border-[#BFC4BA] transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[16px] font-medium text-[#1F2419]">{batch.batch_code}</h3>
                    <p className="text-[13px] text-[#4A5244] mt-0.5">{batch.plant_species}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#4A5244] shrink-0">
                    <span className={`w-2 h-2 rounded-full ${statusDot(batch.status)}`} />
                    {batch.status}
                  </span>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#D6D9D2] flex items-center justify-between text-[13px]">
                <span className="font-mono text-[#737E6D] tabular-nums">
                  {batch.start_date ? new Date(batch.start_date).toLocaleDateString() : 'No start date'}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[#E8412C]">
                  Open <ArrowRight size={14} strokeWidth={1.5} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && batches.length === 0 && !error && (
        <div className="surface-card p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#E8EDE3] flex items-center justify-center mx-auto text-[#737E6D]">
            <Sprout size={22} strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-[16px] font-medium text-[#1F2419]">No batches recorded</h3>
            <p className="text-[13px] text-[#737E6D] mt-1 max-w-md mx-auto">
              Create your first phytotoxicity batch to record trial observations and calculate Germination Index.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/batches/create')}
            className="btn-primary h-9 px-4 text-[13px] inline-flex items-center gap-1.5"
          >
            <Plus size={15} strokeWidth={1.75} />
            <span>Create batch</span>
          </button>
        </div>
      )}
    </div>
  );
}
