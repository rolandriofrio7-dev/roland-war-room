'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';

const LAYOUT_KEY = 'war-room-layout-v1';

const PAGE_TITLES: Record<string, string> = {
  '/':          'Dashboard',
  '/agents':    'Agent Team',
  '/responses': 'AI Responses',
  '/knowledge': 'Knowledge Base',
  '/daily':     'Daily Logs',
  '/health':    'System Health',
  '/teas':      'ATI TEAS',
  '/jobs':      'Job Search',
  '/clients':   'Clients',
  '/ads':       'Ads Analytics',
  '/intake':    'Analytics Intake',
  '/rio':       'RIO Agency',
  '/stranded':  'Stranded Brand',
  '/creative':  'Creative',
  '/mythos-lab':'Design Lab',
};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed]   = useState(false);
  const [mounted, setMounted]       = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}');
      if (stored.collapsed === true) setCollapsed(true);
    } catch {}
  }, []);

  // Close mobile drawer on navigation
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Escape key closes drawer
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const toggleCollapse = useCallback(() => {
    setCollapsed(c => {
      const next = !c;
      try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ collapsed: next })); } catch {}
      return next;
    });
  }, []);

  const pageTitle = PAGE_TITLES[pathname] ?? 'War Room';

  // SSR shell — stable placeholder prevents layout shift before hydration
  if (!mounted) {
    return (
      <div className="flex min-h-screen">
        <div className="hidden lg:block w-56 flex-shrink-0 bg-[#070b10]" style={{ borderRight: '1px solid rgba(6,182,212,0.12)' }} />
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">

      {/* ══════════════════════════════════════════════════════════════════════
          DESKTOP SIDEBAR — normal flex child, only at lg+
          Never fixed, never interferes with mobile layout.
          Pages scroll via the body; sidebar sticks via position:sticky.
          ══════════════════════════════════════════════════════════════════════ */}
      <div
        className={[
          'hidden lg:flex lg:flex-col lg:flex-shrink-0',
          'sticky top-0 h-screen',
          collapsed ? 'lg:w-14' : 'lg:w-56',
        ].join(' ')}
      >
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
        />
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MOBILE DRAWER — completely separate from desktop sidebar.
          Fixed off-canvas element; lg:hidden so it never appears on desktop.
          ══════════════════════════════════════════════════════════════════════ */}

      {/* Backdrop — mobile only */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 lg:hidden"
          style={{ background: 'rgba(4,11,22,0.78)' }}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Drawer panel */}
      <div
        className={[
          'fixed inset-y-0 left-0 z-40',
          'w-[240px] flex flex-col',
          'lg:hidden',
          'transition-transform duration-200 ease-out',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <Sidebar onClose={() => setMobileOpen(false)} />
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MOBILE HEADER — fixed top bar, hidden on desktop
          ══════════════════════════════════════════════════════════════════════ */}
      <div
        className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-4 lg:hidden flex-shrink-0"
        style={{
          background: '#070b10',
          borderBottom: '1px solid rgba(6,182,212,0.12)',
          height: 'calc(3.5rem + env(safe-area-inset-top, 0px))',
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
        }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileOpen(o => !o)}
            className="w-9 h-9 flex items-center justify-center rounded-lg transition-all"
            style={{
              color: mobileOpen ? 'rgba(34,211,238,0.9)' : 'rgba(100,116,139,1)',
              background: mobileOpen ? 'rgba(34,211,238,0.08)' : 'transparent',
            }}
            aria-label="Toggle navigation"
          >
            <span className="text-xl leading-none font-bold">☰</span>
          </button>
          <div>
            <div className="text-[9px] font-mono text-cyan-500/50 uppercase tracking-[0.28em] leading-none">Roland</div>
            <div className="text-white text-[15px] font-bold tracking-tight leading-tight">WAR ROOM</div>
          </div>
        </div>
        <span className="text-[11px] font-mono text-slate-600 truncate max-w-[140px]">{pageTitle}</span>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MAIN CONTENT
          Desktop: takes remaining width after sidebar flex child
          Mobile: full width (sidebar is fixed/out-of-flow), pushed below mobile header
          ══════════════════════════════════════════════════════════════════════ */}
      <main className="flex-1 min-w-0 mobile-content-offset lg:pt-0">
        {children}
      </main>

    </div>
  );
}
