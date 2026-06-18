'use client';

/**
 * Mythos Design Lab — Shared visual primitives.
 * Pure presentational components used across all three prototypes.
 * No data access, no side effects.
 */

import type { ReactNode } from 'react';
import type { LaneState, Integrity } from './mythosData';

// ─── Glow panel ─────────────────────────────────────────────────────────────

export function GlowPanel({
  children,
  glow = 'cyan',
  className = '',
}: {
  children: ReactNode;
  glow?: 'cyan' | 'amber' | 'red' | 'green' | 'none';
  className?: string;
}) {
  const glowClass =
    glow === 'cyan' ? 'myth-glow-cyan'
    : glow === 'amber' ? 'myth-glow-amber'
    : glow === 'red' ? 'myth-glow-red'
    : glow === 'green' ? 'myth-glow-green'
    : '';
  return <div className={`myth-glass ${glowClass} ${className}`}>{children}</div>;
}

// ─── Section label with accent bar ──────────────────────────────────────────

export function MythLabel({ children, dim = false }: { children: ReactNode; dim?: boolean }) {
  return (
    <div className="flex items-center gap-2 mb-2.5">
      <div
        className="w-[3px] h-3 rounded-full flex-shrink-0"
        style={{
          background: dim
            ? 'linear-gradient(180deg, rgba(100,116,139,0.7), rgba(100,116,139,0.15))'
            : 'linear-gradient(180deg, rgba(34,211,238,0.9), rgba(34,211,238,0.25))',
          boxShadow: dim ? 'none' : '0 0 8px rgba(34,211,238,0.35)',
        }}
      />
      <span className={`text-[10px] font-mono uppercase tracking-[0.22em] ${dim ? 'text-slate-500' : 'text-cyan-400/90'}`}>
        {children}
      </span>
    </div>
  );
}

// ─── Status pill ────────────────────────────────────────────────────────────

const PILL_STYLE: Record<LaneState | Integrity, string> = {
  good: 'text-green-400 border-green-500/25 bg-green-500/[0.06]',
  warn: 'text-yellow-400 border-yellow-500/25 bg-yellow-500/[0.06]',
  alert: 'text-red-400 border-red-500/30 bg-red-500/[0.07]',
  info: 'text-cyan-300 border-cyan-600/30 bg-cyan-500/[0.06]',
  idle: 'text-slate-500 border-slate-700/40 bg-slate-800/30',
};

const PILL_DOT: Record<LaneState | Integrity, string> = {
  good: 'bg-green-400',
  warn: 'bg-yellow-400',
  alert: 'bg-red-400',
  info: 'bg-cyan-400',
  idle: 'bg-slate-600',
};

export function MythPill({
  state,
  children,
  pulse = false,
}: {
  state: LaneState | Integrity;
  children: ReactNode;
  pulse?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-mono tracking-wider border ${PILL_STYLE[state]}`}>
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${PILL_DOT[state]} ${pulse ? 'myth-pulse' : ''}`} />
      {children}
    </span>
  );
}

// ─── Metric block (big number + label) ──────────────────────────────────────

export function MetricBlock({
  value,
  label,
  tone = 'slate',
  sub,
}: {
  value: ReactNode;
  label: string;
  tone?: 'cyan' | 'amber' | 'red' | 'green' | 'slate';
  sub?: string;
}) {
  const toneClass =
    tone === 'cyan' ? 'text-cyan-300'
    : tone === 'amber' ? 'text-yellow-400'
    : tone === 'red' ? 'text-red-400'
    : tone === 'green' ? 'text-green-400'
    : 'text-slate-200';
  return (
    <div className="flex flex-col">
      <span className={`text-2xl font-bold leading-none tracking-tight ${toneClass}`}>{value}</span>
      <span className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mt-1.5">{label}</span>
      {sub && <span className="text-[9px] font-mono text-slate-700 mt-0.5">{sub}</span>}
    </div>
  );
}

// ─── Radial integrity gauge (SVG, no deps) ──────────────────────────────────

export function IntegrityGauge({
  integrity,
  needsAction,
  total,
  size = 132,
}: {
  integrity: Integrity;
  needsAction: number;
  total: number;
  size?: number;
}) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  // ratio of "clean" context
  const clean = total > 0 ? Math.max(0, Math.min(1, (total - needsAction) / total)) : 1;
  const dash = c * clean;
  const color =
    integrity === 'good' ? '#4ade80'
    : integrity === 'warn' ? '#facc15'
    : '#f87171';

  return (
    <div className="relative flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(51,65,85,0.35)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          style={{ transition: 'stroke-dasharray 0.6s ease', filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tracking-tight" style={{ color }}>{Math.round(clean * 100)}<span className="text-sm">%</span></span>
        <span className="text-[8px] font-mono text-slate-600 uppercase tracking-[0.2em] mt-0.5">integrity</span>
      </div>
    </div>
  );
}

// ─── Confidence meter (3 bars) ──────────────────────────────────────────────

export function ConfidenceMeter({ confidence }: { confidence: 'high' | 'medium' | 'low' }) {
  const level = confidence === 'high' ? 3 : confidence === 'medium' ? 2 : 1;
  const color = confidence === 'high' ? 'bg-green-400' : confidence === 'medium' ? 'bg-yellow-400' : 'bg-slate-500';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex items-end gap-0.5 h-3">
        {[1, 2, 3].map(i => (
          <span
            key={i}
            className={`w-1 rounded-sm ${i <= level ? color : 'bg-slate-800'}`}
            style={{ height: `${i * 33}%` }}
          />
        ))}
      </span>
      <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider">{confidence} conf</span>
    </span>
  );
}
