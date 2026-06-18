'use client';

/**
 * Mythos Design Lab — Shell / chrome.
 * Variant switcher, desktop/phone preview toggle, read-only banner,
 * back-to-Dashboard link, and a disabled "use this direction" control.
 * Renders the active prototype (passed as children) inside the chosen frame.
 */

import type { ReactNode } from 'react';
import Link from 'next/link';

export type VariantId = 'neural-map' | 'neural' | 'tactical' | 'cyber';
export type PreviewMode = 'desktop' | 'phone';

export interface VariantMeta {
  id: VariantId;
  name: string;
  concept: string;
  experimental?: boolean;
}

export const VARIANTS: VariantMeta[] = [
  { id: 'neural-map', name: 'Neural Brain Map', concept: 'Click the brain to go inside — systems are connected neural nodes you can explore.', experimental: true },
  { id: 'neural',   name: 'Neural Core',     concept: 'Jarvis as the living center of the War Room brain — systems orbit the core.' },
  { id: 'tactical', name: 'Tactical HUD',    concept: 'A serious mission-control operator screen — status bar, command stack, system radar.' },
  { id: 'cyber',    name: 'Cyber Brain',     concept: 'Brain Health + Brain Update + Commander fused into one context engine.' },
];

export default function MythosShell({
  variant,
  onVariant,
  mode,
  onMode,
  children,
}: {
  variant: VariantId;
  onVariant: (v: VariantId) => void;
  mode: PreviewMode;
  onMode: (m: PreviewMode) => void;
  children: ReactNode;
}) {
  const active = VARIANTS.find(v => v.id === variant) ?? VARIANTS[0];

  return (
    <div className="min-h-screen myth-grid-bg" style={{ background: '#070b12' }}>
      {/* ── Top bar ── */}
      <div
        className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b"
        style={{ background: 'rgba(7,11,18,0.92)', borderColor: 'rgba(34,211,238,0.14)', backdropFilter: 'blur(8px)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 myth-pulse" />
            <div className="leading-none">
              <div className="text-[8px] font-mono text-cyan-500/60 uppercase tracking-[0.3em]">Mythos</div>
              <div className="text-sm font-bold text-white tracking-tight">Design Lab</div>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-yellow-600/30 bg-yellow-500/[0.06] text-[9px] font-mono text-yellow-500/90 uppercase tracking-wider">
            ◌ Read-only preview
          </span>
        </div>
        <Link
          href="/"
          className="flex-shrink-0 text-[11px] font-mono text-slate-400 hover:text-cyan-300 border border-slate-700/50 hover:border-cyan-700/50 rounded-lg px-3 py-1.5 transition-colors"
        >
          ← Dashboard
        </Link>
      </div>

      {/* ── Control bar ── */}
      <div className="px-4 sm:px-6 py-3 border-b" style={{ borderColor: 'rgba(51,65,85,0.4)' }}>
        <div className="flex flex-wrap items-center gap-2 justify-between">
          {/* Variant tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {VARIANTS.map(v => (
              <button
                key={v.id}
                onClick={() => onVariant(v.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-mono tracking-wide transition-all border ${
                  variant === v.id
                    ? 'text-cyan-200 border-cyan-600/50 bg-cyan-500/15'
                    : 'text-slate-500 border-slate-700/40 hover:text-slate-300 hover:border-slate-600/60'
                }`}
              >
                {v.name}
              </button>
            ))}
          </div>

          {/* Viewport toggle */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg border border-slate-700/40 bg-slate-900/40">
            {(['desktop', 'phone'] as PreviewMode[]).map(m => (
              <button
                key={m}
                onClick={() => onMode(m)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-mono uppercase tracking-wider transition-all ${
                  mode === m ? 'text-cyan-200 bg-cyan-500/15' : 'text-slate-600 hover:text-slate-400'
                }`}
              >
                {m === 'desktop' ? '▭ Desktop' : '▯ Phone'}
              </button>
            ))}
          </div>
        </div>

        {/* Concept line */}
        <p className="text-[11px] font-mono text-slate-500 mt-2.5 leading-relaxed">
          <span className="text-cyan-400/80">{active.name}</span>
          {active.experimental && (
            <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded border border-purple-600/40 bg-purple-500/10 text-[8px] text-purple-300 uppercase tracking-wider">experimental interaction concept</span>
          )}
          <span className="text-slate-700"> — </span>
          {active.concept}
        </p>
      </div>

      {/* ── Preview area ── */}
      <div className="px-4 sm:px-6 py-6">
        {mode === 'phone' ? (
          <div className="flex justify-center">
            {/* Phone device frame */}
            <div
              className="w-full max-w-[390px] rounded-[2rem] border p-2.5"
              style={{ borderColor: 'rgba(34,211,238,0.2)', background: '#05080e', boxShadow: '0 0 0 1px rgba(34,211,238,0.06), 0 20px 60px rgba(0,0,0,0.6)' }}
            >
              <div className="flex items-center justify-center mb-2">
                <div className="w-16 h-1 rounded-full bg-slate-700/60" />
              </div>
              <div className="rounded-[1.4rem] overflow-hidden" style={{ background: '#070b12' }}>
                {children}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto">{children}</div>
        )}
      </div>

      {/* ── Footer ── */}
      <div className="px-4 sm:px-6 py-5 border-t flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'rgba(51,65,85,0.4)' }}>
        <p className="text-[10px] font-mono text-slate-600 leading-relaxed max-w-md">
          Prototypes are visual concepts only. They read current War Room data but never write to any store.
          The live Dashboard is unchanged.
        </p>
        <button
          disabled
          title="Integration requires approval"
          className="px-4 py-2 rounded-lg text-[11px] font-mono border border-slate-700/50 text-slate-600 cursor-not-allowed opacity-60"
        >
          Use this direction — Integration requires approval
        </button>
      </div>
    </div>
  );
}
