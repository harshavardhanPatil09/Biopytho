import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import iconDashboard from '../assets/icon_dashboard.png';
import iconAssay from '../assets/icon_assay.png';
import iconHistory from '../assets/icon_history.png';
import iconExport from '../assets/icon_export.png';

const navItems = [
  { href: '/dashboard', iconSrc: iconDashboard, label: 'Dashboard' },
  { href: '/batches/create', iconSrc: iconAssay, label: 'New Assay' },
  { href: '/batches', iconSrc: iconHistory, label: 'History' },
  { href: '/reports', iconSrc: iconExport, label: 'Export' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const isActive = (href) => location.pathname === href || location.pathname.startsWith(href + '/');

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* ── Sliding Sidebar ── */}
      <aside className={`
        bg-white border-r border-slate-200 h-screen fixed left-0 top-0 z-40
        flex flex-col py-6 gap-y-8
        transition-all duration-300 group
        ${mobileOpen ? 'translate-x-0 w-64 shadow-xl' : '-translate-x-full lg:translate-x-0 lg:w-20 lg:hover:w-64'}
        overflow-hidden
      `}>
        {/* Brand Icon */}
        <div className="flex items-center px-5 gap-4 whitespace-nowrap">
          <div className="w-10 h-10 min-w-[40px] bg-teal-800 rounded-xl flex items-center justify-center shadow-sm">
            <span className="material-symbols-outlined text-white text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>biotech</span>
          </div>
          <span className="font-bold text-slate-800 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-200">
            BioPhyto Analytics
          </span>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 w-full flex flex-col px-4 gap-2">
          {navItems.map(({ href, iconSrc, label }) => (
            <Link
              key={href}
              to={href}
              onClick={() => setMobileOpen(false)}
              className={`
                h-12 w-full rounded-xl flex items-center px-2 transition-colors gap-4 whitespace-nowrap
                ${isActive(href)
                  ? 'bg-emerald-50 text-emerald-800 font-bold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800 font-semibold'
                }
              `}
            >
              <div className="min-w-[32px] flex justify-center items-center">
                 <img 
                    src={iconSrc} 
                    alt={label} 
                    className={`w-5 h-5 object-contain transition-all ${isActive(href) ? 'opacity-100' : 'opacity-50 grayscale'}`} 
                 />
              </div>
              <span className="lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-200">{label}</span>
            </Link>
          ))}
        </nav>

        {/* Footer Actions */}
        <div className="mt-auto w-full flex flex-col px-4 gap-2 pt-4 border-t border-slate-100">
          <button className="h-12 w-full rounded-xl flex items-center px-2 text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors gap-4 whitespace-nowrap">
            <span className="material-symbols-outlined text-[24px] min-w-[32px] flex justify-center">settings</span>
            <span className="font-medium lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-200">Settings</span>
          </button>
          <button 
            onClick={handleLogout}
            className="h-12 w-full rounded-xl flex items-center px-2 text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors gap-4 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[24px] min-w-[32px] flex justify-center">logout</span>
            <span className="font-medium lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-200">Logout</span>
          </button>
          
          {user && (
            <div className="mt-4 flex items-center px-3 py-2 gap-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="w-8 h-8 min-w-[32px] rounded-full bg-emerald-100 flex items-center justify-center text-xs font-bold text-emerald-700">
                {user.username?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="flex flex-col lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-200 overflow-hidden">
                <span className="text-sm font-semibold text-slate-800 truncate">{user.username}</span>
                <span className="text-[10px] text-slate-500 font-medium">Administrator</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* ── Mobile Overlay ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/20 z-30 lg:hidden backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ── Main Content Area ── */}
      <div className="flex-1 lg:ml-20 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 h-16 sm:h-20 flex-shrink-0 flex items-center px-4 sm:px-8 z-20">
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden p-2 -ml-2 mr-4 text-slate-500 hover:bg-slate-50 rounded-lg"
          >
            <span className="material-symbols-outlined">menu</span>
          </button>

          <div className="flex flex-col justify-center">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">BioPhyto Analytics</h1>
            <span className="text-[10px] sm:text-xs text-slate-500 font-medium uppercase tracking-wider hidden sm:block">Real-time Phytotoxicity Intelligence</span>
          </div>

          <div className="ml-auto flex items-center gap-4 sm:gap-6">
            {/* Compliance Badges */}
            <div className="hidden xl:flex items-center gap-6 pr-6 border-r border-slate-200">
              <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                <span className="material-symbols-outlined text-base text-teal-600" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                <span>ISO 17025 Certified</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                <span className="material-symbols-outlined text-base text-teal-600">monitor_heart</span>
                <span>GLP Compliant</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                <span className="material-symbols-outlined text-base text-teal-600" style={{ fontVariationSettings: "'FILL' 1" }}>menu_book</span>
                <span>OECD 208 Protocol</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button 
                title="Export Output"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors"
                onClick={() => navigate('/reports')}
              >
                <span className="material-symbols-outlined text-[20px]">download</span>
              </button>
              <button 
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">share</span>
              </button>
              
              <div className="h-6 w-px bg-slate-200 mx-2 hidden sm:block" />
              
              <button
                onClick={() => navigate('/batches/create')}
                className="btn-flat hidden sm:flex bg-teal-800 text-white px-4 py-2 sm:px-5 sm:py-2.5 rounded-lg text-xs font-semibold items-center gap-2 hover:bg-teal-700 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                New Analysis
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8 animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
