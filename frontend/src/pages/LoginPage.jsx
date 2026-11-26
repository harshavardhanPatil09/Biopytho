import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Sprout, Eye, EyeOff, ArrowRight, AlertCircle } from 'lucide-react';
import loginHeroImg from '../assets/login-hero.jpg';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('login');
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedUser = username.trim();
    if (trimmedUser.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters for new accounts.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await login(trimmedUser, password);
      } else {
        await register(trimmedUser, password);
      }
      navigate('/dashboard');
    } catch (err) {
      if (err.code === 'ECONNABORTED') {
        setError('Request timed out while contacting the API server. Please try again.');
      } else if (!err.response) {
        setError(
          'Unable to reach the API server. Verify the backend is running, the tunnel is active, and CORS allows this origin.'
        );
      } else {
        const detail = err.response.data?.detail;
        if (typeof detail === 'string' && detail.trim()) {
          setError(detail);
        } else if (Array.isArray(detail) && detail.length > 0) {
          setError(detail.map((item) => item?.msg || JSON.stringify(item)).join('; '));
        } else {
          setError(`Authentication failed (HTTP ${err.response.status}).`);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1F2419] grid grid-cols-1 lg:grid-cols-12">
      {/* ── Left Panel: Botanical Specimen Exhibition (Sage 60%) ── */}
      <section className="lg:col-span-6 bg-[#9CAF88] p-4 sm:p-6 lg:p-8 flex flex-col justify-between min-h-[420px] lg:min-h-screen">
        <div className="relative flex-1 rounded-2xl overflow-hidden border border-white/25 bg-[#869B71] shadow-[0_20px_50px_rgba(31,36,25,0.14)] flex flex-col justify-between min-h-[380px]">
          {/* Bespoke Botanical Studio Photograph */}
          <img
            src={loginHeroImg}
            alt="Germinating seeds and fine roots in a glass petri dish"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />

          {/* Subtle gradient scrims for crisp legibility */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#1F2419]/60 via-transparent to-[#1F2419]/95 pointer-events-none" />

          {/* Top Specimen Header */}
          <div className="relative z-10 p-6 sm:p-8 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F7F5EF]/95 flex items-center justify-center shadow-xs">
                <Sprout size={17} strokeWidth={1.75} className="text-[#4E6B3F]" />
              </div>
              <span className="text-[16px] font-semibold tracking-[-0.01em] text-white drop-shadow-xs">
                BioPhyto
              </span>
            </div>
          </div>

          {/* Bottom Editorial Caption */}
          <div className="relative z-10 p-6 sm:p-8 pt-24 bg-gradient-to-t from-[#1F2419]/95 via-[#1F2419]/75 to-transparent">
            <div className="max-w-md space-y-2.5">
              <h1
                className="text-[32px] sm:text-[38px] leading-[1.08] tracking-[-0.015em] text-[#FFFFFF] drop-shadow-sm"
                style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
              >
                Phytotoxicity analysis with <span className="whitespace-nowrap">same-day</span> control precision.
              </h1>
              <p className="text-[14px] text-[#F7F5EF]/95 leading-relaxed">
                Quantify seed germination, root elongation, and treatment inhibition in one calibrated laboratory workbench.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Right Panel: Quiet Architectural Auth (Off-White 30% + Tomato Red 10%) ── */}
      <section className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-12 lg:p-16">
        <div className="flex items-center justify-between text-[12px] text-[#737E6D]">
          <span className="font-mono">Analytical Workbench</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9CAF88]" />
            <span>Laboratory session</span>
          </span>
        </div>

        <div className="w-full max-w-[420px] mx-auto my-10 space-y-6">
          <div className="space-y-1.5">
            <h2
              className="text-[32px] leading-[1.12] tracking-[-0.015em] text-[#1F2419]"
              style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
            >
              {mode === 'login' ? 'Sign in to your workspace' : 'Create a researcher account'}
            </h2>
            <p className="text-[14px] text-[#4A5244]">
              {mode === 'login'
                ? 'Enter your credentials to access batches, trials, and GI reports.'
                : 'Register an account to record bioassays and export analytical reports.'}
            </p>
          </div>

          <div className="bg-white border border-[#D6D9D2] rounded-2xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(31,36,25,0.04)] space-y-5">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 bg-[#EDEEE9] border border-[#D6D9D2] rounded-lg">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`h-8 text-[13px] font-medium rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-[#1F2419] shadow-xs border border-[#D6D9D2]'
                    : 'text-[#737E6D] hover:text-[#1F2419]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`h-8 text-[13px] font-medium rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-[#1F2419] shadow-xs border border-[#D6D9D2]'
                    : 'text-[#737E6D] hover:text-[#1F2419]'
                }`}
              >
                Create account
              </button>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 p-3.5 bg-[#FDF0EE] border border-[#F5C4BE] rounded-lg text-[13px] text-[#B91C1C]">
                <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">
                  Username or email
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-10 px-3.5 bg-[#F7F5EF]/50 border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] placeholder:text-[#737E6D] focus:bg-white focus:border-[#9CAF88] outline-none transition-colors"
                  placeholder="researcher@biophyto.test"
                  required
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#1F2419] mb-1.5">
                  Password {mode === 'register' && <span className="text-[#737E6D] font-normal">(min 8 characters)</span>}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 pl-3.5 pr-10 bg-[#F7F5EF]/50 border border-[#D6D9D2] rounded-lg text-[14px] text-[#1F2419] placeholder:text-[#737E6D] focus:bg-white focus:border-[#9CAF88] outline-none transition-colors"
                    placeholder="••••••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#737E6D] hover:text-[#1F2419]"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary group w-full h-10 text-[14px] inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{loading ? 'Signing in...' : mode === 'login' ? 'Sign in' : 'Create account'}</span>
                {!loading && (
                  <ArrowRight
                    size={15}
                    strokeWidth={1.75}
                    className="transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                )}
              </button>
            </form>
          </div>
        </div>

        <div className="pt-4 border-t border-[#D6D9D2] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#737E6D]">
          <span>BioPhyto Analytical Platform</span>
          <span className="font-mono">Day-matched control · Replicate statistics</span>
        </div>
      </section>
    </div>
  );
}
