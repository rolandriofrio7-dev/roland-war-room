'use client';

/**
 * VARIANT 3 — CYBERNETIC BRAIN CONSOLE
 * Brain Health + Brain Update + Assistant Commander fused into one
 * "context engine": integrity gauge, decision output, memory banks,
 * and proposed-edit status. Read-only.
 */

import type { MythosSnapshot } from './mythosData';
import { INTEGRITY_LABEL } from './mythosData';
import { IntegrityGauge, ConfidenceMeter, MythPill } from './MythosTokens';

// ─── Decision output (terminal-style commander readout) ─────────────────────

function DecisionOutput({ s }: { s: MythosSnapshot }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.25em]">Decision Output</span>
        <ConfidenceMeter confidence={s.commander.confidence} />
      </div>
      <div className="rounded-lg border border-cyan-900/30 bg-[#04080f] p-3.5 flex-1">
        <div className="flex items-start gap-2">
          <span className="text-cyan-500 font-mono text-xs mt-0.5">&gt;</span>
          <p className="text-[13px] leading-snug text-cyan-100 font-mono">{s.commander.nextMove}</p>
        </div>
        {s.commander.readout && (
          <div className="flex items-start gap-2 mt-2.5 pt-2.5 border-t border-slate-800/50">
            <span className="text-slate-600 font-mono text-xs mt-0.5">#</span>
            <p className="text-[11px] leading-relaxed text-slate-500 font-mono">{s.commander.readout}</p>
          </div>
        )}
        <div className="flex items-center gap-2 mt-2.5">
          <span className="text-[9px] font-mono text-slate-700 uppercase tracking-wider">target</span>
          <span className="text-[10px] font-mono text-cyan-300 uppercase tracking-wider">{s.commander.primarySystem}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Memory banks (trust systems grid) ──────────────────────────────────────

function MemoryBanks({ s }: { s: MythosSnapshot }) {
  return (
    <div className="myth-glass p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.2em]">Memory Banks</span>
        <span className="text-[9px] font-mono text-slate-600">{s.brain.totalItems} indexed</span>
      </div>
      {s.brain.systems.length === 0 ? (
        <p className="text-[11px] font-mono text-slate-600 italic">No systems indexed yet.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {s.brain.systems.map(sys => {
            const tone = sys.needsAction > 0 ? 'warn' : sys.freshness === 'stale' ? 'alert' : 'good';
            const dot = tone === 'good' ? 'bg-green-400' : tone === 'warn' ? 'bg-yellow-400' : 'bg-red-400';
            const txt = tone === 'good' ? 'text-green-400/70' : tone === 'warn' ? 'text-yellow-400/80' : 'text-red-400/80';
            return (
              <div key={sys.system} className="myth-bank">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dot}`} />
                  <span className="text-[9px] font-mono text-slate-400 uppercase tracking-wider truncate">{sys.label}</span>
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-base font-mono font-bold text-slate-200">{sys.total}</span>
                  <span className={`text-[9px] font-mono ${txt}`}>{sys.needsAction > 0 ? `${sys.needsAction} review` : sys.freshness}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-800/50">
        <span className="text-[10px] font-mono text-green-400/70">safe context active</span>
        {s.brain.unsafe > 0 && <span className="text-[10px] font-mono text-red-400/70">{s.brain.unsafe} unsafe flagged</span>}
        {s.brain.stale > 0 && <span className="text-[10px] font-mono text-slate-500">{s.brain.stale} stale</span>}
      </div>
    </div>
  );
}

// ─── Proposed edits (brain update status) ───────────────────────────────────

function ProposedEdits({ s }: { s: MythosSnapshot }) {
  // Explicit text + bar classes (no runtime class derivation — keeps Tailwind JIT happy)
  const rows: { label: string; value: number; text: string; bar: string }[] = [
    { label: 'Pending review', value: s.update.pending,        text: 'text-cyan-300',   bar: 'bg-cyan-400' },
    { label: 'Critical',       value: s.update.critical,       text: 'text-red-400',    bar: 'bg-red-400' },
    { label: 'High priority',  value: s.update.high,           text: 'text-yellow-400', bar: 'bg-yellow-400' },
    { label: 'Applied',        value: s.update.applied,        text: 'text-green-400',  bar: 'bg-green-400' },
    { label: 'Need correction',value: s.update.needsCorrection,text: 'text-red-400',    bar: 'bg-red-400' },
  ];
  const max = Math.max(1, ...rows.map(r => r.value));
  return (
    <div className="myth-glass p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.2em]">Proposed Edits</span>
        <span className="text-[9px] font-mono text-slate-600">context refresh</span>
      </div>
      <div className="space-y-2.5">
        {rows.map(r => (
          <div key={r.label}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">{r.label}</span>
              <span className={`text-[11px] font-mono font-semibold ${r.value > 0 ? r.text : 'text-slate-700'}`}>{r.value}</span>
            </div>
            <div className="h-1 rounded-full bg-slate-800/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${r.value > 0 ? r.bar : 'bg-slate-800'}`}
                style={{ width: `${(r.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="text-[9px] font-mono text-slate-600 leading-relaxed mt-3 pt-3 border-t border-slate-800/50">
        Nothing is written without approval. Open Brain Update on the Dashboard to review &amp; apply.
      </p>
    </div>
  );
}

// ─── Context engine hero ────────────────────────────────────────────────────

function ContextEngine({ s }: { s: MythosSnapshot }) {
  return (
    <div className="myth-glass myth-glow-cyan p-5">
      <div className="flex items-center gap-2 mb-4">
        <span className="w-2 h-2 rounded-full bg-cyan-400 myth-pulse" />
        <span className="text-[10px] font-mono text-cyan-300 uppercase tracking-[0.25em] font-semibold">Context Engine</span>
        <span className="text-[9px] font-mono text-slate-600 ml-auto">brain · update · commander</span>
      </div>
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="flex flex-col items-center gap-2 flex-shrink-0">
          <IntegrityGauge integrity={s.brain.integrity} needsAction={s.brain.needsAction} total={s.brain.totalItems} size={132} />
          <MythPill state={s.brain.integrity} pulse={s.brain.integrity === 'alert'}>{INTEGRITY_LABEL[s.brain.integrity]}</MythPill>
        </div>
        <DecisionOutput s={s} />
      </div>
    </div>
  );
}

export default function CyberBrainPrototype({ snapshot, compact }: { snapshot: MythosSnapshot; compact: boolean }) {
  if (compact) {
    return (
      <div className="p-4 space-y-3">
        <ContextEngine s={snapshot} />
        <MemoryBanks s={snapshot} />
        <ProposedEdits s={snapshot} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ContextEngine s={snapshot} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <MemoryBanks s={snapshot} />
        <ProposedEdits s={snapshot} />
      </div>
    </div>
  );
}
