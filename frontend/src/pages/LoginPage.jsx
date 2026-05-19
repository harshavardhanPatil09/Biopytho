import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { motion } from 'framer-motion';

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
    setLoading(true);

    try {
      if (mode === 'login') {
        await login(username, password);
      } else {
        await register(username, password);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || 'Authentication failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full">
      {/* ── Global Header (Log In) ── */}
      <header className="absolute top-0 w-full z-50 bg-white border-b border-slate-200">
        <nav className="flex justify-between items-center px-4 lg:px-8 h-16 sm:h-20 w-full text-sm font-medium tracking-tight">
          <div className="flex items-center gap-2">
            <span className="text-xl lg:text-2xl font-bold tracking-tight text-slate-900">
              BioPhyto <span className="font-normal text-slate-500 text-lg">Analytics</span>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-6">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
              <span className="text-xs font-semibold">ISO 17025 Certified</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <span className="material-symbols-outlined text-[20px]">gavel</span>
              <span className="text-xs font-semibold">GLP Compliant</span>
            </div>
            <div className="flex items-center gap-2 text-teal-700 font-bold">
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>menu_book</span>
              <span className="text-xs">OECD 208 Protocol</span>
            </div>
          </div>
        </nav>
      </header>

      {/* ── Dual Panel Container ── */}
      <main className="w-full min-h-screen grid grid-cols-1 lg:grid-cols-12 overflow-hidden">

        {/* ── Left Panel: Brand Hero ── */}
        <section className="lg:col-span-5 relative bg-[#1c5f4b] flex flex-col justify-between p-8 lg:p-16 xl:p-24 overflow-hidden pt-28 min-h-[50vh] lg:min-h-screen">
          <motion.div
            className="relative z-10"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            {/* Logo Mark */}
            <div className="flex items-center gap-3 mb-10 lg:mb-16">
              <div className="w-10 h-10 bg-[#34d399] rounded text-teal-900 flex items-center justify-center">
                <span className="material-symbols-outlined font-bold" style={{ fontVariationSettings: "'FILL' 1" }}>biotech</span>
              </div>
              <span className="text-2xl font-bold tracking-tight text-white">
                BioPhyto
              </span>
            </div>

            {/* Hero Text */}
            <div className="space-y-6 lg:space-y-8">
              <h1 className="text-3xl lg:text-5xl xl:text-[3.5rem] font-bold text-white leading-[1.1] tracking-tight">
                Precision<br />
                Analytics for<br />
                <span className="text-[#34d399]">Phytotoxicity.</span>
              </h1>
              <p className="text-emerald-50 text-lg max-w-md font-normal leading-snug">
                Advanced algorithmic processing for environmental impact assessment and toxicological profiling.
              </p>
            </div>

            {/* Feature List */}
            <ul className="mt-10 lg:mt-12 space-y-6">
              <li className="flex items-start gap-4">
                <div className="mt-0.5 w-5 h-5 rounded-full bg-[#1c5f4b] border border-[#34d399] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[12px] text-[#34d399]" style={{ fontVariationSettings: "'FILL' 1" }}>check</span>
                </div>
                <div>
                  <span className="block text-white font-semibold text-base mb-0.5">Phytotoxicity Analysis</span>
                  <span className="text-emerald-50/70 text-sm font-normal">Automated morphological assessment of growth inhibition.</span>
                </div>
              </li>
              <li className="flex items-start gap-4">
                <div className="mt-0.5 w-5 h-5 rounded-full bg-[#1c5f4b] border border-[#34d399] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[12px] text-[#34d399]" style={{ fontVariationSettings: "'FILL' 1" }}>calculate</span>
                </div>
                <div>
                  <span className="block text-white font-semibold text-base mb-0.5">GI % Calculation</span>
                  <span className="text-emerald-50/70 text-sm font-normal">Real-time Germination Index modeling and statistical validation.</span>
                </div>
              </li>
              <li className="flex items-start gap-4">
                <div className="mt-0.5 w-5 h-5 rounded-full bg-[#1c5f4b] border border-[#34d399] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[12px] text-[#34d399]" style={{ fontVariationSettings: "'FILL' 1" }}>bar_chart</span>
                </div>
                <div>
                  <span className="block text-white font-semibold text-base mb-0.5">Interactive Reporting</span>
                  <span className="text-emerald-50/70 text-sm font-normal">Editorial-grade data visualization for laboratory publication.</span>
                </div>
              </li>
            </ul>
          </motion.div>

          {/* Trust Footer */}
          <div className="relative z-10 flex items-center gap-4 pt-10 border-t border-white/10 mt-10">
            <div className="flex -space-x-2">
              <div className="w-8 h-8 rounded-full border border-[#1c5f4b] bg-[#34d399] flex items-center justify-center text-[10px] font-bold text-teal-900">DR</div>
              <div className="w-8 h-8 rounded-full border border-[#1c5f4b] bg-teal-100 flex items-center justify-center text-[10px] font-bold text-teal-900">AS</div>
            </div>
            <div>
              <p className="text-[10px] text-emerald-50 font-semibold uppercase tracking-wider">Trusted by 250+ global research units</p>
            </div>
          </div>
        </section>

        {/* ── Right Panel: Auth Form ── */}
        <section className="lg:col-span-7 bg-white relative flex flex-col justify-center items-center p-6 lg:p-16 xl:p-24 pt-24 lg:pt-32">
          <motion.div
            className="w-full max-w-md p-8 lg:p-0 relative z-10"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          >
            {/* Auth Header */}
            <div className="mb-8 text-center lg:text-left">
              <h2 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight mb-2">Clinical Curator Portal</h2>
              <p className="text-slate-500 font-medium">Access your phyto-analytical dashboard.</p>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 p-1 bg-[#eef2f6] rounded-xl mb-8">
              <button
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 py-2.5 px-4 text-sm font-semibold rounded-lg transition-all ${
                  mode === 'login'
                    ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign-in
              </button>
              <button
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex-1 py-2.5 px-4 text-sm font-semibold rounded-lg transition-all ${
                  mode === 'register'
                    ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign-up
              </button>
            </div>

            {/* SSO Button */}
            <button className="w-full flex items-center justify-center gap-3 py-3 px-6 bg-[#eef2f6] hover:bg-slate-200 text-teal-900 font-semibold rounded-xl transition-colors mb-8">
              <span className="material-symbols-outlined text-teal-700">account_balance</span>
              Continue with University SSO
            </button>

            {/* Divider */}
            <div className="relative flex items-center gap-4 mb-8">
              <div className="flex-grow h-px bg-slate-200" />
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">OR ANALYTICAL ID</span>
              <div className="flex-grow h-px bg-slate-200" />
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl mb-6">
                <span className="material-symbols-outlined text-red-500 text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>error</span>
                <span className="text-sm text-red-700 font-medium">{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-widest mb-2 px-1">
                  {mode === 'login' ? 'Institutional Email' : 'Choose Username'}
                </label>
                <div className="relative group">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-xl transition-colors">alternate_email</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-slate-900 font-medium placeholder:text-slate-400 transition-colors"
                    placeholder="researcher@university.edu"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2 px-1">
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-widest">Security Token</label>
                  {mode === 'login' && (
                    <button type="button" className="text-[11px] font-bold text-teal-700 hover:underline">Reset Access</button>
                  )}
                </div>
                <div className="relative group">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-xl transition-colors">key</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-12 pr-12 py-3 bg-white border border-slate-200 rounded-xl focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-slate-900 font-medium placeholder:text-slate-400 transition-colors"
                    placeholder="••••••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors focus:outline-none"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Remember */}
              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="remember"
                  className="w-4 h-4 rounded text-teal-700 border-slate-300 focus:ring-teal-500"
                />
                <label htmlFor="remember" className="text-sm font-medium text-slate-600 cursor-pointer select-none">
                  Maintain session on this workstation
                </label>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="btn-flat w-full py-3.5 bg-[#065f46] text-white font-bold rounded-xl flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed hover:bg-[#064e3b]"
              >
                {loading ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-sm">progress_activity</span>
                    Processing...
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Authorize Access' : 'Create Account'}
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </>
                )}
              </button>
            </form>

            {/* Footer */}
            <footer className="mt-8 pt-6 border-t border-slate-100 text-center lg:text-left">
              <p className="text-xs text-slate-500 font-medium">
                By authorizing, you agree to the{' '}
                <a className="text-teal-700 font-bold hover:underline" href="#">Protocol Standards</a>.
              </p>
              <div className="mt-6 flex items-center justify-center lg:justify-start gap-4">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-widest flex items-center gap-1.5 border border-slate-200 px-2.5 py-1 rounded">
                  <span className="material-symbols-outlined text-[14px]">verified_user</span>
                  HIPAA Compliant
                </span>
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-widest flex items-center gap-1.5 border border-slate-200 px-2.5 py-1 rounded">
                  <span className="material-symbols-outlined text-[14px]">encrypted</span>
                  AES-256 Bit
                </span>
              </div>
            </footer>
          </motion.div>
        </section>
      </main>
    </div>
  );
}
