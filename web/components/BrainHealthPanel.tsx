'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { getBrainSummary, getBrainAttentionItems, type BrainSummary, type BrainSystem } from '@/lib/brainIndex';
import { getBrainUpdateStats, type BrainUpdateStats } from '@/lib/brainUpdate';
import BrainUpdateModal from './BrainUpdateModal';

const SYSTEM_ROUTE: Partial<Record<BrainSystem, string>> = {
  tasks: '/', teas: '/teas', jobs: '/jobs', clients: '/clients',
  ads: '/ads', rio: '/rio', knowledge: '/knowledge',
  calendar: '/daily', responses: '/responses', daily: '/daily',
};

const FRESHNESS_DOT: Record<string, string> = {
  fresh: 'bg-green-400',
  recent: 'bg-yellow-400',
  stale: 'bg-red-400',
  unknown: 'bg-slate-600',
};

export default function BrainHealthPanel() {
  const [summary, setSummary] = useState<BrainSummary | null>(null);
  const [topItems, setTopItems] = useState<ReturnType<typeof getBrainAttentionItems>>([]);
  const [expanded, setExpanded] = useState(false);
  const [updateStats, setUpdateStats] = useState<BrainUpdateStats | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  useEffect(() => {
    try {
      setSummary(getBrainSummary());
      setTopItems(getBrainAttentionItems().slice(0, 5));
      setUpdateStats(getBrainUpdateStats());
    } catch {
      // silently fail — brain index is always optional
    }
  }, []);

  const handleModalClose = () => {
    setShowUpdateModal(false);
    // Refresh stats after modal closes (user may have applied updates)
    try { setUpdateStats(getBrainUpdateStats()); } catch { /* */ }
  };

  if (!summary) return null;

  const activeSystems = summary.systems.filter(s => s.total > 0);
  const alertSystems  = activeSystems.filter(s => s.needsAction > 0 || s.stale > 0 || s.unsafe > 0);

  // Derived display state — overall context-integrity read (presentation only)
  const integrity: 'good' | 'warn' | 'alert' =
    summary.unsafeCount > 0 ? 'alert'
    : (summary.needsActionCount > 0 || summary.staleCount > 0) ? 'warn'
    : 'good';
  const integrityLabel =
    integrity === 'good'  ? 'All context current'
    : integrity === 'warn' ? 'Review recommended'
    : 'Unsafe context flagged';
  const integrityPillClass =
    integrity === 'good'  ? 'status-pill-good'
    : integrity === 'warn' ? 'status-pill-warn'
    : 'status-pill-alert';

  return (
    <>
    {showUpdateModal && <BrainUpdateModal onClose={handleModalClose} />}
    <div className="console-module p-5 space-y-3">
      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="card-label mb-0">Context Integrity</div>
          <span className={integrityPillClass}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              integrity === 'good' ? 'bg-green-400' : integrity === 'warn' ? 'bg-yellow-400' : 'bg-red-400 animate-pulse'
            }`} />
            {integrityLabel}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Link
            href="/brain"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono text-slate-400 border border-slate-700/50 hover:text-cyan-300 hover:border-cyan-700/50 transition-colors"
            title="Open the Brain Room — the neural command interface for all context systems"
          >
            ⊚ Brain Room
          </Link>
          <button
            onClick={() => setShowUpdateModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono text-cyan-300 border border-cyan-600/40 bg-cyan-500/10 hover:bg-cyan-500/20 hover:border-cyan-500/60 transition-colors"
            title="Scan War Room stores for stale context and propose updates"
          >
            ◈ Brain Update
            {updateStats && updateStats.pending > 0 && (
              <span className={`ml-0.5 px-1.5 rounded text-[10px] font-mono ${
                updateStats.critical > 0 ? 'text-red-400 bg-red-500/15' :
                updateStats.high > 0 ? 'text-yellow-400 bg-yellow-500/10' :
                'text-cyan-400 bg-cyan-500/10'
              }`}>
                {updateStats.pending}
              </span>
            )}
          </button>
          <button
            onClick={() => setExpanded(v => !v)}
            className="text-[10px] font-mono text-cyan-500/60 hover:text-cyan-400 transition-colors px-1.5 py-1"
          >
            {expanded ? 'collapse' : 'expand'}
          </button>
        </div>
      </div>

      {/* ── Subtitle ── */}
      <p className="text-[10px] font-mono text-slate-600 leading-relaxed">
        Whether Jarvis has current, trustworthy, and safe context to guide decisions.
      </p>

      {/* ── Summary row ── */}
      <div className="flex items-center gap-4 text-xs font-mono">
        <span className={summary.needsActionCount > 0 ? 'text-yellow-400' : 'text-green-400'}>
          {summary.needsActionCount} needs review
        </span>
        {summary.staleCount > 0 && (
          <span className="text-slate-500">{summary.staleCount} stale systems</span>
        )}
        {summary.unsafeCount > 0 && (
          <span className="text-red-400/70">{summary.unsafeCount} unsafe knowledge</span>
        )}
        <span className="text-slate-700 ml-auto">{summary.totalItems} indexed</span>
      </div>

      {/* ── System trust grid ── */}
      <div className="flex flex-wrap gap-2">
        {activeSystems.map(sys => (
          <a
            key={sys.system}
            href={SYSTEM_ROUTE[sys.system] ?? '#'}
            className="trust-cell"
            title={`${sys.label}: ${sys.needsAction} items flagged for review`}
          >
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${FRESHNESS_DOT[sys.freshness]}`} />
            <span className="text-[10px] font-mono text-slate-400">{sys.label}</span>
            {sys.needsAction > 0 && (
              <span className="text-[10px] font-mono text-yellow-400/80">{sys.needsAction}</span>
            )}
          </a>
        ))}
      </div>

      {/* ── Low-trust context (expanded) ── */}
      {expanded && topItems.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-slate-800/40">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Low-Trust Context</div>
          {topItems.map(item => (
            <div key={item.id} className="flex items-start gap-2">
              <span className="text-[10px] font-mono text-cyan-500/50 mt-0.5 flex-shrink-0 w-14 truncate capitalize">
                {item.system}
              </span>
              <span className="text-xs text-slate-300 flex-1 min-w-0 truncate">{item.title}</span>
              {item.priority === 'high' && (
                <span className="text-[10px] font-mono text-red-400/70 flex-shrink-0">HIGH</span>
              )}
            </div>
          ))}
          {summary.needsActionCount > 5 && (
            <div className="text-[10px] text-slate-600 font-mono">
              +{summary.needsActionCount - 5} more — say "what needs attention" to Jarvis
            </div>
          )}
        </div>
      )}

      {/* ── Stale system flags (collapsed) ── */}
      {!expanded && alertSystems.length > 0 && (
        <div className="text-[10px] font-mono text-slate-600">
          Stale War Room systems: {alertSystems.map(s => s.label).slice(0, 3).join(' · ')}
          {alertSystems.length > 3 && ` +${alertSystems.length - 3}`}
          {' '}&mdash; say "show stale systems"
        </div>
      )}

      {/* ── Clean state ── */}
      {summary.needsActionCount === 0 && (
        <div className="text-[10px] font-mono text-green-400/60">Jarvis Brain Integrity — all context current</div>
      )}
    </div>
    </>
  );
}
