'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import DataControls from './DataControls';

interface SidebarProps {
  collapsed?: boolean;
  onClose?: () => void;
  onToggleCollapse?: () => void;
}

const NAV_GROUPS = [
  {
    label: 'Command',
    items: [
      { href: '/',      label: 'Dashboard',  icon: '▣' },
      { href: '/brain', label: 'Brain Room', icon: '⊚' },
    ],
  },
  {
    label: 'Intel',
    items: [
      { href: '/agents',    label: 'Agent Team',    icon: '⊛' },
      { href: '/responses', label: 'AI Responses',  icon: '⊙' },
      { href: '/knowledge', label: 'Knowledge',     icon: '◈' },
      { href: '/daily',     label: 'Daily Logs',    icon: '◫' },
      { href: '/health',    label: 'System Health', icon: '◎' },
    ],
  },
  {
    label: 'Tracks',
    items: [
      { href: '/teas',    label: 'ATI TEAS',      icon: '◉' },
      { href: '/jobs',    label: 'Job Search',    icon: '⊕' },
      { href: '/clients', label: 'Clients',       icon: '◇' },
      { href: '/ads',     label: 'Ads Analytics', icon: '◆' },
      { href: '/intake',  label: 'Intake',        icon: '▤' },
      { href: '/rio',     label: 'RIO Agency',    icon: '◈' },
    ],
  },
  {
    label: 'Production',
    items: [
      { href: '/stranded', label: 'Stranded Brand', icon: '◑' },
      { href: '/creative', label: 'Creative',        icon: '◐' },
    ],
  },
  {
    // TODO (pre-production): hide the Design Lab behind a dev flag or remove
    // from main nav before final release. Kept visible during prototyping.
    label: 'Lab',
    items: [
      { href: '/mythos-lab', label: 'Design Lab', icon: '◈' },
    ],
  },
];

export default function Sidebar({ collapsed = false, onClose, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }));
      setDateStr(now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }));
    };
    update();
    const t = setInterval(update, 30_000);
    return () => clearInterval(t);
  }, []);

  return (
    <aside
      className="w-full h-full flex flex-col"
      style={{ background: '#070b10', borderRight: '1px solid rgba(6,182,212,0.12)' }}
    >
      {/* ── Identity block ──────────────────────────────────────────────────── */}
      {!collapsed && (
        <div
          className="px-5 py-5 flex-shrink-0"
          style={{ borderBottom: '1px solid rgba(6,182,212,0.1)' }}
        >
          <div className="text-[9px] font-mono text-cyan-500/50 uppercase tracking-[0.3em] mb-0.5">
            Roland
          </div>
          <div className="text-white text-[18px] font-bold tracking-tight leading-tight">
            WAR ROOM
          </div>
          <div className="flex items-center gap-1.5 mt-2">
            <div className="dot-online" />
            <span className="text-[9px] font-mono text-slate-600 tracking-widest uppercase">
              System Online
            </span>
          </div>
        </div>
      )}

      {collapsed && (
        <div
          className="flex items-center justify-center h-14 flex-shrink-0"
          style={{ borderBottom: '1px solid rgba(6,182,212,0.1)' }}
        >
          <span className="text-cyan-400 text-sm font-bold">⊛</span>
        </div>
      )}

      {/* ── Navigation ──────────────────────────────────────────────────────── */}
      <nav className="flex-1 px-2 py-1 overflow-y-auto">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div className="nav-group-label">{group.label}</div>
            )}
            {collapsed && <div className="mt-2" />}

            {group.items.map(({ href, label, icon }) => {
              const active = pathname === href;

              if (collapsed) {
                return (
                  <Link
                    key={href}
                    href={href}
                    title={label}
                    onClick={() => onClose?.()}
                    className={`
                      flex items-center justify-center w-10 h-10 mx-auto rounded-lg mb-0.5 transition-all
                      ${active
                        ? 'bg-cyan-500/[0.1] text-cyan-400'
                        : 'text-slate-600 hover:text-slate-300 hover:bg-white/[0.03]'
                      }
                    `}
                  >
                    <span className="text-[15px] leading-none">{icon}</span>
                  </Link>
                );
              }

              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => onClose?.()}
                  className={`
                    flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium
                    transition-all duration-100 relative mb-0.5
                    ${active
                      ? 'bg-cyan-500/[0.07] text-cyan-300'
                      : 'text-slate-500 hover:text-slate-300 hover:bg-white/[0.025]'
                    }
                  `}
                  style={active ? {
                    borderLeft: '2px solid rgba(34,211,238,0.7)',
                    paddingLeft: '10px',
                  } : { borderLeft: '2px solid transparent', paddingLeft: '10px' }}
                >
                  <span className={`text-[13px] leading-none w-4 text-center flex-shrink-0 ${
                    active ? 'text-cyan-400' : 'text-slate-700'
                  }`}>
                    {icon}
                  </span>
                  <span className="truncate">{label}</span>
                  {active && (
                    <span className="ml-auto w-1 h-1 rounded-full bg-cyan-400 flex-shrink-0" />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* ── Clock / date (full mode only) ───────────────────────────────────── */}
      {!collapsed && timeStr && (
        <div
          className="px-5 py-3 flex items-center justify-between flex-shrink-0"
          style={{ borderTop: '1px solid rgba(6,182,212,0.07)' }}
        >
          <span className="text-[11px] font-mono text-slate-600">{dateStr}</span>
          <span className="text-[11px] font-mono text-cyan-600/70">{timeStr}</span>
        </div>
      )}

      {/* ── Collapse toggle (desktop only, via onToggleCollapse) ─────────────── */}
      {onToggleCollapse && (
        <div
          className="flex-shrink-0 hidden lg:flex items-center px-2 py-2"
          style={{ borderTop: '1px solid rgba(6,182,212,0.08)' }}
        >
          <button
            onClick={onToggleCollapse}
            className="w-full flex items-center justify-center rounded-lg py-1.5 text-slate-700 hover:text-slate-400 hover:bg-white/[0.03] transition-all text-xs font-mono"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? '→' : '← Collapse'}
          </button>
        </div>
      )}

      {/* ── Data controls (full mode only) ───────────────────────────────────── */}
      {!collapsed && (
        <div className="flex-shrink-0" style={{ borderTop: '1px solid rgba(6,182,212,0.08)' }}>
          <DataControls />
        </div>
      )}
    </aside>
  );
}
