import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  LayoutDashboard,
  FlaskConical,
  Layers,
  FileText,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  Share2,
  Check,
  Sprout,
} from 'lucide-react';

const navItems = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/batches/create', icon: FlaskConical, label: 'New assay' },
  { href: '/batches', icon: Layers, label: 'Batches' },
  { href: '/reports', icon: FileText, label: 'Reports' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 1800);
  };

  const isActive = (href) => {
    if (href === '/batches') {
      return location.pathname === '/batches' || (location.pathname.startsWith('/batches/') && location.pathname !== '/batches/create');
    }
    return location.pathname === href || location.pathname.startsWith(href + '/');
  };

  const roleLabel = user?.role === 'ADMIN' ? 'Administrator' : 'Researcher';

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1F2419] flex">
      {/* ── Sage Sidebar ── */}
      <aside
        className={`
          bg-[#9CAF88] h-screen fixed left-0 top-0 z-40 w-60
          flex flex-col py-5 px-4
          transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-2 pb-6 border-b border-[#8A9E76]">
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white">
              <Sprout size={17} strokeWidth={1.75} />
            </div>
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-white">
              BioPhyto
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-white/70 hover:text-white"
            aria-label="Close navigation"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        {/* Navigation */}
        <div className="mt-6 flex-1">
          <div className="px-2 mb-2 text-[12px] font-medium text-white/60">
            Workspace
          </div>
          <nav className="flex flex-col gap-1">
            {navItems.map(({ href, icon, label }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  to={href}
                  onClick={() => setMobileOpen(false)}
                  className={`
                    h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[14px] transition-colors duration-150
                    ${active
                      ? 'bg-white/20 text-white font-medium'
                      : 'text-white/80 hover:bg-white/10 hover:text-white font-normal'
                    }
                  `}
                >
                  {React.createElement(icon, {
                    size: 16,
                    strokeWidth: 1.5,
                    className: active ? 'text-white' : 'text-white/65',
                  })}
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-[#8A9E76] flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[14px] text-white/80 hover:bg-white/10 hover:text-white transition-colors duration-150 text-left"
          >
            <Settings size={16} strokeWidth={1.5} className="text-white/65" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[14px] text-white/80 hover:bg-white/10 hover:text-white transition-colors duration-150 text-left"
          >
            <LogOut size={16} strokeWidth={1.5} className="text-white/65" />
            <span>Sign out</span>
          </button>

          {user && (
            <div className="mt-3 px-2.5 py-2 rounded-lg bg-white/10 border border-white/15 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-white/20 text-white text-[12px] font-medium flex items-center justify-center shrink-0">
                {user.username?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-white truncate">{user.username}</div>
                <div className="text-[11px] text-white/60">{roleLabel}</div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ── Main Content ── */}
      <div className="flex-1 lg:ml-60 flex flex-col min-w-0">
        <header className="bg-white border-b border-[#D6D9D2] h-16 flex-shrink-0 flex items-center justify-between px-4 sm:px-8 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#4A5244] hover:bg-[#EDEEE9] rounded-lg"
              aria-label="Open navigation"
            >
              <Menu size={18} strokeWidth={1.5} />
            </button>
            <div>
              <span className="text-[14px] font-medium text-[#1F2419]">Phytotoxicity Workbench</span>
              <span className="hidden sm:inline text-[13px] text-[#737E6D] ml-2">
                Zucconi GI · Same-day control
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Copy link"
              onClick={handleShare}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-[#737E6D] hover:bg-[#EDEEE9] hover:text-[#1F2419] transition-colors"
            >
              {copiedNotice ? <Check size={16} strokeWidth={1.5} className="text-[#6A8A5B]" /> : <Share2 size={16} strokeWidth={1.5} />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/batches/create')}
              className="btn-primary h-9 px-3.5 text-[13px] inline-flex items-center gap-1.5"
            >
              <Plus size={15} strokeWidth={1.75} />
              <span>New batch</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8 animate-fade-in">
          {children}
        </main>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 bg-black/25 z-50 flex items-center justify-center p-4"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="bg-white rounded-xl border border-[#D6D9D2] max-w-md w-full p-6 space-y-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#1F2419]">Account settings</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="text-[#737E6D] hover:text-[#1F2419]"
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>
            <div className="space-y-3 text-[13px]">
              <div className="flex justify-between py-2 border-b border-[#D6D9D2]">
                <span className="text-[#737E6D]">Signed in as</span>
                <span className="font-medium text-[#1F2419]">{user?.username}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D6D9D2]">
                <span className="text-[#737E6D]">Role</span>
                <span className="font-medium text-[#9CAF88]">{roleLabel}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D6D9D2]">
                <span className="text-[#737E6D]">API mode</span>
                <span className="font-mono text-[12px] text-[#4A5244]">
                  {import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'Development' : 'Configured')}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleLogout}
                className="h-9 px-3.5 text-[13px] font-medium text-[#B91C1C] hover:bg-red-50 rounded-lg transition-colors"
              >
                Sign out
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="btn-primary h-9 px-4 text-[13px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
