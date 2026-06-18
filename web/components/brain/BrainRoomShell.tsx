'use client';

/**
 * BRAIN ROOM — production shell (Phase 3.12J-Core)
 * The operating interface for War Room brain/context systems:
 * Brain Index, Brain Health, Brain Update, Assistant Commander, Knowledge,
 * AI Responses, live signals from every track — and the Brain Learning Loop.
 *
 * Architecture: Dashboard = daily operations · Brain Room = Jarvis brain &
 * context integrity · Design Lab = prototypes.
 *
 * Reads are strictly read-only via lib/brainMapData + lib/brainLearningLoop.
 * Learning Loop cards write decision records to the Resolution Ledger
 * (reviewed/snoozed/rejected only); Brain Update remains the only field-write
 * surface. Decision records go through resolveSignal() — never during scan.
 */

import { useState, useEffect, useCallback } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import BrainUpdateModal from '@/components/BrainUpdateModal';
import BrainRoomMap from './BrainRoomMap';
import SnoozeDecisionControls from '@/components/brain/SnoozeDecisionControls';
import { buildMythosSnapshot, type MythosSnapshot } from '@/lib/brainMapData';
import {
  getLearningLoopSummary, PROPOSED_ACTION_LABEL,
  type LearningLoopSummary, type LearningOpportunity,
} from '@/lib/brainLearningLoop';
import { guidedQuestionForOpportunity } from '@/lib/guidedBrainUpdate';
import {
  resolveSignal, buildLedgerMap, isSignalSuppressedFromMap,
  MARK_REVIEWED_DEFAULT, type SuppressMode,
} from '@/lib/signalLedger';
import { getBrainUpdates, type BrainUpdateProposal } from '@/lib/brainUpdate';

// ─── Constants ────────────────────────────────────────────────────────────────

const RISK_DOT: Record<'low' | 'medium' | 'high', string> = {
  high: 'bg-red-400', medium: 'bg-yellow-400', low: 'bg-slate-500',
};

const REVIEW_WINDOW_LABEL: Record<SuppressMode, string> = {
  'today':                'hides until tomorrow',
  'seven-days':           'hides for 7 days',
  'until-source-changes': 'hides until source changes',
  'permanent':            'hides permanently',
};

const REVIEW_STATUS_FOR_MODE = {
  'today':                'reviewed-today',
  'seven-days':           'reviewed-7days',
  'until-source-changes': 'reviewed-until-source-changes',
  'permanent':            'reviewed-until-source-changes',
} as const;

const NOT_USEFUL_CHOICES = [
  'Wrong or irrelevant',
  'Duplicate / already handled',
  'Not actionable',
  'False positive / noise',
] as const;

// ─── Proposal match map ───────────────────────────────────────────────────────

/** Build fingerprint → proposal map for active (pending/edited, not suppressed) proposals.
 *  Prospect-group cards have unique fp strings that never match any proposal fp
 *  (proposals use prospect:{id}:... format), so no explicit exclusion is needed. */
function buildMatchingProposalMap(): Map<string, BrainUpdateProposal> {
  const ledgerMap = buildLedgerMap();
  const proposals = getBrainUpdates()?.proposals ?? [];
  const map = new Map<string, BrainUpdateProposal>();
  for (const p of proposals) {
    if (p.status !== 'pending' && p.status !== 'edited') continue;
    if (!p.signalFingerprint || !p.sourceSnapshotHash) continue;
    if (isSignalSuppressedFromMap(ledgerMap, p.signalFingerprint, p.sourceSnapshotHash)) continue;
    map.set(p.signalFingerprint, p);
  }
  return map;
}

// ─── Time display ─────────────────────────────────────────────────────────────

function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  try {
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  } catch { return 'unknown'; }
}

// ─── OpportunityCard ──────────────────────────────────────────────────────────

interface OpportunityCardProps {
  o: LearningOpportunity;
  matchingProposal: BrainUpdateProposal | undefined;
  onOpenProposal: (fp: string) => void;
  onDecisionComplete: () => void;
}

function OpportunityCard({ o, matchingProposal, onOpenProposal, onDecisionComplete }: OpportunityCardProps) {
  const [snoozeOpen, setSnoozeOpen]       = useState(false);
  const [notUsefulOpen, setNotUsefulOpen] = useState(false);
  const [deciding, setDeciding]           = useState(false);

  const hasDecisionPath = !!o.signalFingerprint && !!o.sourceSnapshotHash;
  const guidedHint = guidedQuestionForOpportunity(o);
  const reviewMode: SuppressMode = MARK_REVIEWED_DEFAULT[o.type] ?? 'until-source-changes';

  const handleReviewed = () => {
    if (!hasDecisionPath || deciding) return;
    setDeciding(true);
    resolveSignal({
      fingerprint:        o.signalFingerprint!,
      sourceSnapshotHash: o.sourceSnapshotHash!,
      status:             REVIEW_STATUS_FOR_MODE[reviewMode],
      suppressMode:       reviewMode,
      destination:        'reviewed',
      reason:             `Marked reviewed via Learning Loop (${REVIEW_WINDOW_LABEL[reviewMode]}): ${o.title}`,
    });
    onDecisionComplete();
  };

  const handleSnooze = (iso: string) => {
    if (!hasDecisionPath) return;
    resolveSignal({
      fingerprint:           o.signalFingerprint!,
      sourceSnapshotHash:    o.sourceSnapshotHash!,
      status:                'snoozed',
      suppressMode:          'until-source-changes',
      explicitSuppressUntil: iso,
      reason:                `Snoozed via Learning Loop until ${iso}: ${o.title}`,
    });
    onDecisionComplete();
  };

  const handleNotUseful = (choice: string) => {
    if (!hasDecisionPath || deciding) return;
    setDeciding(true);
    resolveSignal({
      fingerprint:        o.signalFingerprint!,
      sourceSnapshotHash: o.sourceSnapshotHash!,
      status:             'rejected',
      suppressMode:       'until-source-changes',
      destination:        'rejected',
      reason:             `Not useful — ${choice}: ${o.title}`,
    });
    setNotUsefulOpen(false);
    onDecisionComplete();
  };

  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-slate-800/50 bg-slate-900/30 px-3 py-2.5">
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-[5px] ${RISK_DOT[o.riskLevel]}`} />
      <div className="min-w-0 flex-1 space-y-1.5">

        {/* Title + reason */}
        <div className="text-[12px] text-slate-300 leading-snug">{o.title}</div>
        <div className="text-[11px] text-slate-500 leading-relaxed">{o.reason}</div>

        {/* Link or loop-only status */}
        {matchingProposal ? (
          <button
            type="button"
            onClick={() => onOpenProposal(o.signalFingerprint!)}
            className="text-[10px] font-mono text-cyan-500/80 leading-relaxed hover:text-cyan-300 underline underline-offset-2 cursor-pointer transition-colors text-left"
          >
            Open matching proposal
          </button>
        ) : (
          <span className="text-[10px] font-mono text-slate-600 leading-relaxed">
            No structured Brain Update proposal is available for this signal yet.
          </span>
        )}

        {/* Static question context */}
        {guidedHint && (
          <div className="text-[10px] font-mono text-slate-600 leading-relaxed">
            Question to answer: &quot;{guidedHint}&quot;
          </div>
        )}

        {/* Decision verbs */}
        {hasDecisionPath && (
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            <button
              onClick={handleReviewed}
              disabled={deciding}
              title={`Marks as seen — ${REVIEW_WINDOW_LABEL[reviewMode]}. Not resolved, not learned.`}
              className="px-2 py-0.5 rounded text-[10px] font-mono text-cyan-400/80 border border-cyan-700/40 bg-cyan-500/5 hover:bg-cyan-500/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Reviewed · {REVIEW_WINDOW_LABEL[reviewMode]}
            </button>
            <button
              onClick={() => { setNotUsefulOpen(false); setSnoozeOpen(v => !v); }}
              disabled={deciding}
              title="Hide until a time you choose. Not reviewed, not resolved, not learned."
              className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-400 border border-slate-700/40 hover:text-slate-200 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Snooze…
            </button>
            <button
              onClick={() => { setSnoozeOpen(false); setNotUsefulOpen(v => !v); }}
              disabled={deciding}
              title="Mark as not useful — requires a reason."
              className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-500 border border-slate-700/40 hover:text-slate-300 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Not useful…
            </button>
          </div>
        )}

        {/* Snooze row */}
        {snoozeOpen && hasDecisionPath && (
          <SnoozeDecisionControls
            disabled={deciding}
            onSnooze={(iso) => { setDeciding(true); setSnoozeOpen(false); handleSnooze(iso); }}
            onCancel={() => setSnoozeOpen(false)}
          />
        )}

        {/* Not useful — quick reason (required; no default) */}
        {notUsefulOpen && hasDecisionPath && (
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Not useful because:</span>
            {NOT_USEFUL_CHOICES.map(choice => (
              <button
                key={choice}
                disabled={deciding}
                onClick={() => handleNotUseful(choice)}
                className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-400 border border-slate-700/40 hover:text-slate-200 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {choice}
              </button>
            ))}
            <button
              onClick={() => setNotUsefulOpen(false)}
              className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
            >
              Cancel
            </button>
          </div>
        )}

      </div>
      <span className="flex-shrink-0 text-[9px] font-mono text-cyan-500/70 uppercase tracking-wider border border-cyan-900/40 bg-cyan-500/5 rounded px-1.5 py-0.5 mt-0.5">
        {PROPOSED_ACTION_LABEL[o.proposedAction]}
      </span>
    </div>
  );
}

// ─── LearningLoopPanel ────────────────────────────────────────────────────────

function LearningLoopPanel({
  learning, matchMap, onRefresh, onReviewUpdates, onOpenProposal, onDecisionComplete,
}: {
  learning: LearningLoopSummary;
  matchMap: Map<string, BrainUpdateProposal>;
  onRefresh: () => void;
  onReviewUpdates: () => void;
  onOpenProposal: (fp: string) => void;
  onDecisionComplete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? learning.opportunities : learning.opportunities.slice(0, 4);

  const stats = [
    { v: learning.total, l: 'opportunities', tone: learning.total > 0 ? 'text-cyan-300' : 'text-slate-500' },
    { v: learning.highPriority.length, l: 'high priority', tone: learning.highPriority.length > 0 ? 'text-yellow-400' : 'text-slate-500' },
    { v: learning.staleContext, l: 'stale context', tone: learning.staleContext > 0 ? 'text-yellow-400' : 'text-slate-500' },
    { v: learning.unsafeContext, l: 'unsafe context', tone: learning.unsafeContext > 0 ? 'text-red-400' : 'text-slate-500' },
    { v: learning.pendingBrainUpdates, l: 'pending updates', tone: learning.pendingBrainUpdates > 0 ? 'text-yellow-400' : 'text-slate-500' },
  ];

  return (
    <div className="myth-glass p-5">
      {/* panel header */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div className="flex items-center gap-2.5">
          <div
            className="w-[3px] h-3.5 rounded-full flex-shrink-0"
            style={{ background: 'linear-gradient(180deg, rgba(34,211,238,0.9), rgba(34,211,238,0.25))', boxShadow: '0 0 8px rgba(34,211,238,0.35)' }}
          />
          <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-cyan-400/90">Learning Loop</span>
          <span className="text-[10px] font-mono text-slate-600">scan {timeAgo(learning.generatedAt)} · brain update scan {timeAgo(learning.lastBrainScanAt)}</span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-lg text-[11px] font-mono text-slate-400 border border-slate-700/50 hover:text-slate-200 hover:border-slate-600 transition-colors"
            title="Re-run the read-only learning scan"
          >
            ⟳ Refresh Brain Scan
          </button>
          <button
            onClick={onReviewUpdates}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono text-yellow-300 border border-yellow-600/40 bg-yellow-500/10 hover:bg-yellow-500/20 hover:border-yellow-500/60 transition-colors"
            title="Open the Brain Update approval flow"
          >
            ◈ Review Brain Updates
            {learning.pendingBrainUpdates > 0 && (
              <span className="px-1.5 rounded text-[10px] font-mono text-yellow-400 bg-yellow-500/15">{learning.pendingBrainUpdates}</span>
            )}
          </button>
        </div>
      </div>

      {/* stat strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
        {stats.map((s, i) => (
          <div key={i} className="myth-glass-soft py-2.5 px-2 text-center">
            <div className={`text-base font-bold leading-none ${s.tone}`}>{s.v}</div>
            <div className="text-[8px] font-mono text-slate-600 uppercase tracking-widest mt-1.5">{s.l}</div>
          </div>
        ))}
      </div>

      {/* opportunities */}
      {learning.total === 0 ? (
        <p className="text-[12px] text-slate-600 italic py-2">
          No learning opportunities found. The brain is working from current, reviewed context.
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map(o => (
            <OpportunityCard
              key={o.id}
              o={o}
              matchingProposal={o.signalFingerprint ? matchMap.get(o.signalFingerprint) : undefined}
              onOpenProposal={onOpenProposal}
              onDecisionComplete={onDecisionComplete}
            />
          ))}
          {learning.opportunities.length > 4 && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="text-[11px] font-mono text-slate-500 hover:text-cyan-300 transition-colors pl-1"
            >
              {expanded ? '− Show less' : `+ ${learning.opportunities.length - 4} more opportunities`}
            </button>
          )}
        </div>
      )}

      <p className="text-[10px] font-mono text-slate-700 mt-4">
        Read-only scan. Reviewed/Snoozed/Not useful decisions write to the Signal Ledger only — no field writes. Field updates go through Brain Update.
      </p>
    </div>
  );
}

// ─── Shell ────────────────────────────────────────────────────────────────────

export default function BrainRoomShell() {
  const [snapshot, setSnapshot] = useState<MythosSnapshot | null>(null);
  const [learning, setLearning] = useState<LearningLoopSummary | null>(null);
  const [matchMap, setMatchMap] = useState<Map<string, BrainUpdateProposal>>(() => new Map());
  const [isPhone, setIsPhone] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [focusFingerprint, setFocusFingerprint] = useState<string | undefined>(undefined);

  const refresh = useCallback(() => {
    try { setSnapshot(buildMythosSnapshot()); } catch { setSnapshot(null); }
    try { setLearning(getLearningLoopSummary()); } catch { setLearning(null); }
    try { setMatchMap(buildMatchingProposalMap()); } catch { setMatchMap(new Map()); }
  }, []);

  useEffect(() => {
    setMounted(true);
    refresh();
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsPhone(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [refresh]);

  useEffect(() => {
    const handler = () => refresh();
    window.addEventListener('war-room-brain-applied', handler);
    return () => window.removeEventListener('war-room-brain-applied', handler);
  }, [refresh]);

  const handleModalClose = () => {
    setShowUpdateModal(false);
    setFocusFingerprint(undefined);
    refresh();
  };

  const handleOpenProposal = (fp: string) => {
    setFocusFingerprint(fp);
    setShowUpdateModal(true);
  };

  if (!mounted) {
    return (
      <div className="p-8 flex items-center gap-3">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-xs font-mono tracking-widest uppercase text-slate-600">Waking the brain…</span>
      </div>
    );
  }

  return (
    <>
      {showUpdateModal && (
        <BrainUpdateModal onClose={handleModalClose} focusFingerprint={focusFingerprint} />
      )}

      <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
        {/* ── Page header ── */}
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <div className="card-label">Command · Neural Interface</div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Brain Room</h1>
            <p className="text-[12px] text-slate-500 mt-1">
              Jarvis context integrity, memory, and command intelligence.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={refresh}
              className="px-3 py-1.5 rounded-lg text-[11px] font-mono text-slate-400 border border-slate-700/50 hover:text-slate-200 hover:border-slate-600 transition-colors"
              title="Re-read all War Room systems"
            >
              ⟳ Refresh
            </button>
            <button
              onClick={() => setShowUpdateModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono text-cyan-300 border border-cyan-600/40 bg-cyan-500/10 hover:bg-cyan-500/20 hover:border-cyan-500/60 transition-colors"
              title="Scan War Room stores for stale context and propose updates"
            >
              ◈ Brain Update
              {snapshot && snapshot.update.pending > 0 && (
                <span className={`ml-0.5 px-1.5 rounded text-[10px] font-mono ${
                  snapshot.update.critical > 0 ? 'text-red-400 bg-red-500/15' :
                  snapshot.update.high > 0 ? 'text-yellow-400 bg-yellow-500/10' :
                  'text-cyan-400 bg-cyan-500/10'
                }`}>
                  {snapshot.update.pending}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ── Neural brain map ── */}
        <ErrorBoundary>
          {snapshot ? (
            <BrainRoomMap
              snapshot={snapshot}
              compact={isPhone}
              learning={learning?.opportunities}
              onRunBrainUpdate={() => setShowUpdateModal(true)}
            />
          ) : (
            <div className="card py-10 text-center">
              <p className="text-sm text-slate-600 italic">
                Couldn&apos;t read War Room systems. Open the Dashboard once, then come back.
              </p>
            </div>
          )}
        </ErrorBoundary>

        {/* ── Brain Learning Loop — read-only scan, ledger-backed decisions ── */}
        <ErrorBoundary>
          {learning && (
            <LearningLoopPanel
              learning={learning}
              matchMap={matchMap}
              onRefresh={refresh}
              onReviewUpdates={() => setShowUpdateModal(true)}
              onOpenProposal={handleOpenProposal}
              onDecisionComplete={refresh}
            />
          )}
        </ErrorBoundary>
      </div>
    </>
  );
}
