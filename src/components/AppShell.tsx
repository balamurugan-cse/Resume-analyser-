import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Compass,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Target,
  UploadCloud,
  X,
} from 'lucide-react';
import { type AppPage, useApp } from '../context/AppContext.tsx';

interface NavItem {
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', label: 'Resume Upload', icon: UploadCloud },
  { id: 'analysis', label: 'Resume Analysis', icon: FileText },
  { id: 'improve', label: 'Improve Resume PDF', icon: FileCheck2 },
  { id: 'job-matching', label: 'Job Matching', icon: Briefcase },
  { id: 'skill-gap', label: 'Skill Gap Analysis', icon: Target },
  { id: 'roadmap', label: 'Career Roadmap', icon: Compass },
  { id: 'reports', label: 'Reports & Email', icon: FileSpreadsheet },
  { id: 'settings', label: 'Profile & Settings', icon: Settings },
];

const PAGE_TITLES: Record<AppPage, { title: string; section: string }> = {
  landing: { title: 'Home', section: 'ResumeIQ' },
  login: { title: 'Sign In', section: 'Account' },
  register: { title: 'Create Account', section: 'Account' },
  dashboard: { title: 'Dashboard', section: 'Workspace' },
  upload: { title: 'Resume Upload & Verification', section: 'Workspace' },
  analysis: { title: 'AI Resume Analysis', section: 'Evaluations' },
  improve: { title: 'Improve Resume & Export PDF', section: 'Evaluations' },
  'job-matching': { title: 'Job Description Matching', section: 'Evaluations' },
  'skill-gap': { title: 'Skill Gap Analysis', section: 'Intelligence' },
  roadmap: { title: 'Career Roadmap', section: 'Intelligence' },
  reports: { title: 'PDF Reports & SMTP Email', section: 'Exports' },
  settings: { title: 'Profile & Settings', section: 'Account' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { page, navigate, user, profile, theme, toggleTheme, logout, configStatus } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const meta = PAGE_TITLES[page] || { title: 'Workspace', section: 'ResumeIQ' };

  const handleNav = (id: AppPage) => {
    navigate(id);
    setMobileOpen(false);
  };

  const primaryAction =
    page === 'upload'
      ? { label: 'View Analyses', target: 'analysis' as AppPage }
      : { label: 'Upload Resume', target: 'upload' as AppPage };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1324] text-slate-100 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 h-16 border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
        >
          <span className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-white" />
          </span>
          <span className="font-semibold text-base tracking-tight text-white whitespace-nowrap">
            ResumeIQ
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label="Workspace navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer: Theme + Account */}
      <div className="p-4 border-t border-slate-800/80 space-y-3 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-300 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 transition-colors"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-blue-400" />}
            {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">
              {profile?.displayName || user?.displayName || 'Member'}
            </p>
            <p className="text-xs text-slate-400 truncate">{user?.email || ''}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#080E1A] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0C1426]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {meta.section}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {configStatus && !configStatus.geminiConfigured && (
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="hidden sm:inline-flex items-center text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
              >
                Setup Required
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(primaryAction.target)}
              className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              {primaryAction.label}
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
