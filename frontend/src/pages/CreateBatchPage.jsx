import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchAPI } from '../lib/api';
import { Upload, FileSpreadsheet, ArrowRight, AlertCircle, X } from 'lucide-react';

export default function CreateBatchPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [formData, setFormData] = useState({
    batch_code: '',
    plant_species: '',
    custom_species: '',
    start_date: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const resolvedSpecies =
    formData.plant_species === 'Other' ? formData.custom_species.trim() : formData.plant_species;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!formData.batch_code.trim()) {
      setError('Batch code is required.');
      return;
    }
    if (!resolvedSpecies) {
      setError('Plant species is required.');
      return;
    }

    setLoading(true);
    try {
      const res = await batchAPI.create({
        batch_code: formData.batch_code.trim(),
        plant_species: resolvedSpecies,
        start_date: formData.start_date || null,
        notes: formData.notes.trim() || null,
      });
      const createdId = res.data.id;

      if (selectedFile) {
        try {
          await batchAPI.uploadExcel(createdId, selectedFile);
        } catch (uploadErr) {
          setError(
            `Batch created, but Excel upload failed: ${uploadErr.response?.data?.detail || uploadErr.message}`
          );
          setLoading(false);
          return;
        }
      }

      navigate(`/batches/${createdId}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Error creating batch.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (file) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith('.xlsx') && !name.endsWith('.xls')) {
      setError('Only .xlsx or .xls Excel files are supported.');
      return;
    }
    setError('');
    setSelectedFile(file);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileSelect(file);
  };

  return (
    <div className="max-w-[1120px] mx-auto space-y-6">
      <div>
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[#1F2419]">New assay batch</h1>
        <p className="text-[14px] text-[#4A5244] mt-0.5">
          Configure batch metadata and optionally attach an Excel spreadsheet of trial observations
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Optional Excel Ingestion */}
        <div className="lg:col-span-5 surface-card p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-[16px] font-medium text-[#1F2419]">Excel import</h2>
              <p className="text-[12px] font-mono text-[#737E6D] mt-0.5">.xlsx / .xls · Max 5 MB</p>
            </div>
            <Upload size={18} strokeWidth={1.5} className="text-[#737E6D]" />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />

          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex-1 min-h-[180px] rounded-lg border border-dashed flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors ${
              dragActive ? 'bg-[#E8EDE3] border-[#9CAF88]' : 'bg-[#F7F5EF] border-[#BFC4BA] hover:bg-[#EDEEE9]'
            }`}
          >
            <FileSpreadsheet size={24} strokeWidth={1.5} className="text-[#9CAF88] mb-3" />
            {selectedFile ? (
              <div className="space-y-1">
                <p className="text-[14px] font-medium text-[#1F2419]">{selectedFile.name}</p>
                <p className="text-[12px] font-mono text-[#737E6D] tabular-nums">
                  {(selectedFile.size / 1024).toFixed(1)} KB staged
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] text-[#B91C1C] hover:underline mt-2"
                >
                  <X size={13} strokeWidth={1.5} /> Remove
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-[14px] font-medium text-[#1F2419]">Drop Excel file or browse</p>
                <p className="text-[12px] text-[#737E6D]">
                  Optional — you can also add trials manually after creating the batch
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#D6D9D2] space-y-2">
            <div className="text-[12px] font-medium text-[#1F2419]">Required columns</div>
            <div className="font-mono text-[12px] text-[#4A5244] space-y-1">
              <div>day_number, treatment_ratio, germ_count</div>
              <div>root_length (cm), shoot_height (cm)</div>
            </div>
          </div>
        </div>

        {/* Right: Batch Form */}
        <div className="lg:col-span-7 surface-card p-6">
          <h2 className="text-[16px] font-medium text-[#1F2419] mb-5">Batch details</h2>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 bg-[#FDF0EE] border border-[#F5C4BE] rounded-lg text-[13px] text-[#B91C1C] mb-5">
              <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Batch code</label>
              <input
                type="text"
                value={formData.batch_code}
                onChange={(e) => setFormData({ ...formData, batch_code: e.target.value })}
                className="w-full h-10 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] placeholder:text-[#737E6D] outline-none focus:border-[#9CAF88]"
                placeholder="PHY-2026-004"
                required
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Plant species</label>
              <select
                value={formData.plant_species}
                onChange={(e) => setFormData({ ...formData, plant_species: e.target.value })}
                className="w-full h-10 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] outline-none focus:border-[#9CAF88]"
                required
              >
                <option value="">Select species</option>
                <option value="Lactuca sativa">Lactuca sativa (Lettuce)</option>
                <option value="Brassica rapa">Brassica rapa (Mustard)</option>
                <option value="Solanum lycopersicum">Solanum lycopersicum (Tomato)</option>
                <option value="Triticum aestivum">Triticum aestivum (Wheat)</option>
                <option value="Vigna radiata">Vigna radiata (Mung Bean)</option>
                <option value="Cucumis sativus">Cucumis sativus (Cucumber)</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {formData.plant_species === 'Other' && (
              <div>
                <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Custom species name</label>
                <input
                  type="text"
                  value={formData.custom_species}
                  onChange={(e) => setFormData({ ...formData, custom_species: e.target.value })}
                  className="w-full h-10 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] outline-none focus:border-[#9CAF88]"
                  placeholder="Lepidium sativum"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Start date</label>
              <input
                type="date"
                value={formData.start_date}
                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                className="w-full h-10 px-3 bg-white border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] font-mono outline-none focus:border-[#9CAF88]"
                required
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">Notes (optional)</label>
              <textarea
                rows={2}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full p-3 bg-white border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] placeholder:text-[#737E6D] outline-none focus:border-[#9CAF88]"
                placeholder="Compost source, dilution ratio, incubation temperature"
              />
            </div>

            <div className="pt-4 border-t border-[#D6D9D2] flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigate('/batches')}
                className="btn-secondary h-9 px-4 text-[13px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !formData.batch_code || !resolvedSpecies}
                className="btn-primary h-9 px-4 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <span>{loading ? 'Creating...' : selectedFile ? 'Create and import' : 'Create batch'}</span>
                {!loading && <ArrowRight size={15} strokeWidth={1.75} />}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
