'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  scanBrain,
  getBrainUpdates,
  saveBrainUpdates,
  applyAcceptedProposals,
  isPlaceholderValue,
  canApplyProposal,
  createCorrectionProposal,
  extractContextForProposal,
  validateProposalValue,
  getFieldType,
  type BrainUpdateProposal,
  type BrainUpdateStatus,
} from '@/lib/brainUpdate';
import {
  buildGuidedQuestion,
  getGuidedExtractor,
  type GuidedExtractionResult,
} from '@/lib/guidedBrainUpdate';
import { resolveSignal, buildLedgerMap, isSignalSuppressedFromMap, restoreEntry } from '@/lib/signalLedger';
import { Z } from '@/lib/zLayers';
import SnoozeDecisionControls from '@/components/brain/SnoozeDecisionControls';

// ─── Label maps ───────────────────────────────────────────────────────────────

const URGENCY_STYLE: Record<string, string> = {
  critical: 'text-red-400 border-red-500/30 bg-red-500/10',
  high:     'text-yellow-400 border-yellow-500/30 bg-yellow-500/10',
  medium:   'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  low:      'text-slate-500 border-slate-700/40 bg-slate-800/30',
};

const CONFIDENCE_STYLE: Record<string, string> = {
  high:   'text-green-400',
  medium: 'text-yellow-400',
  low:    'text-slate-500',
};

const RISK_STYLE: Record<string, string> = {
  high:   'text-red-400',
  medium: 'text-yellow-400/70',
  low:    'text-slate-600',
};

const ACTION_LABEL: Record<string, string> = {
  'fill-field':             'Fill blank field',
  'update-field':           'Update field',
  'correction':             'Correction',
  'knowledge-review':       'Flag for review',
  'urgency-update':         'Urgency signal',
  'create-task-suggestion': 'Task suggestion',
  'review':                 'Review flag',
};

const SYSTEM_LABEL: Record<string, string> = {
  clients:                  'Clients',
  jobs:                     'Jobs',
  knowledge:                'Knowledge',
  teas:                     'ATI TEAS',
  rio:                      'RIO Prospects',
  daily:                    'Daily Logs',
  'brain-update-correction':'Correction',
};

// ─── Review / Snooze lifecycle (Sub-phase 3B) ─────────────────────────────────
// Keyed by proposal.targetSystem. Mirrors MARK_REVIEWED_DEFAULT cadence semantics
// (signalLedger.ts) — that map is keyed by LearningOpportunityType and has no
// entries for 'jobs'/'daily', so Brain Update keeps its own targetSystem map.

type ReviewMode = 'today' | 'seven-days' | 'until-source-changes';

const REVIEW_SUPPRESS_MODE: Record<string, ReviewMode> = {
  clients:   'seven-days',
  jobs:      'seven-days',
  knowledge: 'seven-days',
  teas:      'today',
  rio:       'today',
  daily:     'today',
};

function reviewSuppressModeFor(targetSystem: string): ReviewMode {
  return REVIEW_SUPPRESS_MODE[targetSystem] ?? 'until-source-changes';
}

const REVIEW_STATUS_FOR_MODE: Record<ReviewMode, 'reviewed-today' | 'reviewed-7days' | 'reviewed-until-source-changes'> = {
  'today':                'reviewed-today',
  'seven-days':           'reviewed-7days',
  'until-source-changes': 'reviewed-until-source-changes',
};

const REVIEW_WINDOW_LABEL: Record<ReviewMode, string> = {
  'today':                'hides until tomorrow',
  'seven-days':           'hides for 7 days',
  'until-source-changes': 'hides until source changes',
};

type FilterTab = 'all' | 'pending' | 'accepted' | 'rejected' | 'applied';

interface Props {
  onClose: () => void;
  focusFingerprint?: string;
}

// ─── Modal ────────────────────────────────────────────────────────────────────

/** Drop pending/edited proposals whose fingerprint is currently suppressed by the
 *  Resolution Ledger. The persisted store is a scan cache — after a JSON import or
 *  any stale rebuild it can contain proposals that were already decided (reviewed,
 *  snoozed, rejected). The ledger is authoritative for lifecycle decisions; a
 *  suppressed signal must never display as a pending proposal. Display-only filter:
 *  the store itself is not rewritten here (no silent writes on mount). */
function dropLedgerSuppressed(list: BrainUpdateProposal[]): BrainUpdateProposal[] {
  const map = buildLedgerMap();
  return list.filter(p => {
    if (p.status !== 'pending' && p.status !== 'edited') return true;
    if (!p.signalFingerprint || !p.sourceSnapshotHash) return true;
    return !isSignalSuppressedFromMap(map, p.signalFingerprint, p.sourceSnapshotHash);
  });
}

export default function BrainUpdateModal({ onClose, focusFingerprint }: Props) {
  const focusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusFingerprint && focusRef.current) {
      focusRef.current.scrollIntoView({ block: 'center' });
    }
  }, [focusFingerprint]);

  const [proposals, setProposals] = useState<BrainUpdateProposal[]>(() => {
    const existing = getBrainUpdates();
    return dropLedgerSuppressed(existing?.proposals ?? []);
  });
  const [lastScanAt, setLastScanAt] = useState<string | null>(() => {
    return getBrainUpdates()?.lastScanAt ?? null;
  });
  const [scanning, setScanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<{ applied: number; skipped: number; blocked: number } | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>('pending');

  const save = useCallback((next: BrainUpdateProposal[]) => {
    saveBrainUpdates({ lastScanAt: lastScanAt ?? new Date().toISOString(), proposals: next });
  }, [lastScanAt]);

  // ─── Scan ────────────────────────────────────────────────────────────────

  const runScan = useCallback(() => {
    setScanning(true);
    setApplyResult(null);
    setDecisionNotice(null);
    setTimeout(() => {
      try {
        const fresh = scanBrain();
        const scanTime = new Date().toISOString();
        saveBrainUpdates({ lastScanAt: scanTime, proposals: fresh });
        setProposals(fresh);
        setLastScanAt(scanTime);
        setActiveTab('pending');
      } catch { /* scan error — leave existing */ } finally {
        setScanning(false);
      }
    }, 50);
  }, []);

  // ─── Proposal mutations ──────────────────────────────────────────────────

  const patch = useCallback((id: string, p: Partial<BrainUpdateProposal>) => {
    setProposals(prev => {
      const next = prev.map(x => x.id === id ? { ...x, ...p, updatedAt: new Date().toISOString() } : x);
      save(next);
      return next;
    });
  }, [save]);

  const accept = useCallback((id: string) => {
    patch(id, { status: 'accepted' });
  }, [patch]);

  const reject = useCallback((id: string) => {
    patch(id, { status: 'rejected' });
    // Phase 3.12J-Core: write resolution ledger entry so signal is suppressed on re-scan.
    // suppressMode 'until-source-changes' means the signal resurfaces if source data changes.
    const proposal = proposals.find(x => x.id === id);
    if (proposal?.signalFingerprint && proposal.sourceSnapshotHash) {
      resolveSignal({
        fingerprint:        proposal.signalFingerprint,
        sourceSnapshotHash: proposal.sourceSnapshotHash,
        status:             'rejected',
        suppressMode:       'until-source-changes',
        proposalId:         proposal.id,
        destination:        'rejected',
        reason:             `Rejected via Brain Update: ${proposal.targetRecordLabel}`,
      });
    }
  }, [patch, proposals]);

  const resetStatus = useCallback((id: string) => {
    const proposal = proposals.find(x => x.id === id);
    if (!proposal) return;

    if (proposal.status === 'rejected' && proposal.signalFingerprint) {
      // Ledger write first — UI only becomes pending when the ledger confirms the restore.
      // restoreEntry stamps restoredAt; isSignalSuppressedFromMap will return false
      // only when isRestoredAfterDecision(entry) is true (latest-action rule).
      const wrote = restoreEntry(proposal.signalFingerprint);
      if (!wrote) {
        setDecisionNotice(
          'Restore failed — ledger write unsuccessful. Check browser storage limits.',
        );
        return; // do NOT change UI to pending
      }
    }

    patch(id, { status: 'pending' });
  }, [patch, proposals]);

  // ─── Sub-phase 3B: Review / Snooze ──────────────────────────────────────────
  // Option B design: the Resolution Ledger is authoritative for these decisions.
  // The handled proposal is removed from the active scan-cache view (the store is
  // fully rewritten by every scan; the durable decision record is the ledger entry).
  // One user action = exactly one resolveSignal() upsert keyed by signalFingerprint.

  const removeProposal = useCallback((id: string) => {
    setProposals(prev => {
      const next = prev.filter(x => x.id !== id);
      save(next);
      return next;
    });
  }, [save]);

  const markReviewed = useCallback((id: string) => {
    const proposal = proposals.find(x => x.id === id);
    if (!proposal?.signalFingerprint || !proposal.sourceSnapshotHash) return;
    const mode = reviewSuppressModeFor(proposal.targetSystem);
    resolveSignal({
      fingerprint:        proposal.signalFingerprint,
      sourceSnapshotHash: proposal.sourceSnapshotHash,
      status:             REVIEW_STATUS_FOR_MODE[mode],
      suppressMode:       mode,
      proposalId:         proposal.id,
      destination:        'reviewed',
      reason:             `Marked reviewed via Brain Update (${REVIEW_WINDOW_LABEL[mode]}): ${proposal.targetRecordLabel}`,
    });
    removeProposal(id);
    setDecisionNotice(`Marked reviewed — ${REVIEW_WINDOW_LABEL[mode]}. Not resolved, not learned.`);
  }, [proposals, removeProposal]);

  const snoozeProposal = useCallback((id: string, untilISO: string) => {
    const proposal = proposals.find(x => x.id === id);
    if (!proposal?.signalFingerprint || !proposal.sourceSnapshotHash) return;
    resolveSignal({
      fingerprint:           proposal.signalFingerprint,
      sourceSnapshotHash:    proposal.sourceSnapshotHash,
      status:                'snoozed',
      suppressMode:          'until-source-changes',
      explicitSuppressUntil: untilISO,
      proposalId:            proposal.id,
      reason:                `Snoozed via Brain Update until ${untilISO}: ${proposal.targetRecordLabel}`,
    });
    removeProposal(id);
    setDecisionNotice(`Snoozed — returns ${new Date(untilISO).toLocaleString()} (or earlier if the source data changes). Not reviewed, not resolved.`);
  }, [proposals, removeProposal]);

  const resetValue = useCallback((id: string) => {
    setProposals(prev => {
      const next = prev.map(x =>
        x.id === id
          ? { ...x, editableProposedValue: x.originalProposedValue, userEdited: false, updatedAt: new Date().toISOString() }
          : x,
      );
      save(next);
      return next;
    });
  }, [save]);

  const editValue = useCallback((id: string, value: string) => {
    setProposals(prev => {
      const next = prev.map(x =>
        x.id === id
          ? {
              ...x,
              editableProposedValue: value,
              userEdited: true,
              status: (x.status === 'pending' ? 'edited' : x.status) as BrainUpdateStatus,
              updatedAt: new Date().toISOString(),
            }
          : x,
      );
      save(next);
      return next;
    });
  }, [save]);

  // ─── Correction: create a new pending proposal targeting the same record ─

  const createCorrection = useCallback((original: BrainUpdateProposal, correctedValue: string) => {
    const correction = createCorrectionProposal(original, correctedValue);
    setProposals(prev => {
      const next = [...prev, correction];
      save(next);
      return next;
    });
    setActiveTab('pending');
  }, [save]);

  // ─── Extract context for a proposal ─────────────────────────────────────

  const extractContext = useCallback((id: string) => {
    setProposals(prev => {
      const proposal = prev.find(x => x.id === id);
      if (!proposal) return prev;
      const result = extractContextForProposal(proposal);
      if (!result.extractedValue) return prev; // nothing found — don't overwrite
      const next = prev.map(x =>
        x.id === id
          ? {
              ...x,
              editableProposedValue: result.extractedValue,
              confidence: result.confidence,
              userEdited: true,
              status: (x.status === 'pending' ? 'edited' : x.status) as BrainUpdateStatus,
              reason: `${x.reason} [Extracted from ${result.sources.join(', ')}: ${result.note}]`,
              updatedAt: new Date().toISOString(),
            }
          : x,
      );
      save(next);
      return next;
    });
  }, [save]);

  // ─── Apply ───────────────────────────────────────────────────────────────

  const applyAccepted = useCallback(() => {
    // Pre-flight: count how many accepted proposals would be blocked by placeholder check
    const blockedByPlaceholder = proposals.filter(
      p => p.status === 'accepted' && !canApplyProposal(p).safe,
    );
    if (blockedByPlaceholder.length > 0) {
      // Move blocked proposals back to edited state with a warning in reason
      setProposals(prev => {
        const next = prev.map(p => {
          if (p.status !== 'accepted' || canApplyProposal(p).safe) return p;
          return {
            ...p,
            status: 'edited' as BrainUpdateStatus,
            reason: `⚠ PLACEHOLDER BLOCKED: Value "${p.editableProposedValue}" cannot be applied. ${p.reason}`,
            updatedAt: new Date().toISOString(),
          };
        });
        save(next);
        return next;
      });
      setApplyResult({ applied: 0, skipped: 0, blocked: blockedByPlaceholder.length });
      return;
    }

    setApplying(true);
    setTimeout(() => {
      try {
        const { applied, skipped, updatedProposals } = applyAcceptedProposals(proposals);
        saveBrainUpdates({ lastScanAt: lastScanAt ?? new Date().toISOString(), proposals: updatedProposals });
        setProposals(updatedProposals);
        setApplyResult({ applied, skipped, blocked: 0 });
        if (applied > 0) {
          window.dispatchEvent(new CustomEvent('war-room-brain-applied'));
        }
        setActiveTab('applied');
      } catch { /* apply error */ } finally {
        setApplying(false);
      }
    }, 50);
  }, [proposals, lastScanAt, save]);

  // ─── Filtered view ───────────────────────────────────────────────────────

  const filtered = proposals.filter(p => {
    if (activeTab === 'all')      return true;
    if (activeTab === 'pending')  return p.status === 'pending' || p.status === 'edited';
    if (activeTab === 'accepted') return p.status === 'accepted';
    if (activeTab === 'rejected') return p.status === 'rejected';
    if (activeTab === 'applied')  return p.status === 'applied';
    return true;
  });

  const counts = {
    all:      proposals.length,
    pending:  proposals.filter(p => p.status === 'pending' || p.status === 'edited').length,
    accepted: proposals.filter(p => p.status === 'accepted').length,
    rejected: proposals.filter(p => p.status === 'rejected').length,
    applied:  proposals.filter(p => p.status === 'applied').length,
  };

  const criticalCount = proposals.filter(p => p.urgency === 'critical' && p.status !== 'rejected' && p.status !== 'applied').length;
  const highCount     = proposals.filter(p => p.urgency === 'high'     && p.status !== 'rejected' && p.status !== 'applied').length;

  // Accepted proposals that can't be applied yet (placeholder values)
  const acceptedBlocked = proposals.filter(p => p.status === 'accepted' && !canApplyProposal(p).safe);

  const tabs: FilterTab[] = ['pending', 'accepted', 'applied', 'rejected', 'all'];

  if (typeof document === 'undefined') return null;

  // Portal to <body> so no ancestor stacking context can trap the modal
  // below the floating orb or Brain Room layers.
  return createPortal(
    <div className="fixed inset-0 flex items-end sm:items-center justify-center p-2 sm:p-4" style={{ background: 'rgba(4,11,22,0.88)', zIndex: Z.modal }}>
      <div
        className="w-full max-w-3xl flex flex-col rounded-2xl border border-cyan-900/30 bg-[#0d1320] shadow-2xl"
        style={{
          boxShadow: '0 0 60px rgba(34,211,238,0.08)',
          maxHeight: 'calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 1rem)',
        }}
      >
        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-cyan-900/20">
          <div className="min-w-0">
            <div className="card-label mb-0.5">Brain Update · Context Refresh</div>
            <h2 className="text-lg font-bold text-white tracking-tight">Review proposed context edits</h2>
            <p className="text-[10px] font-mono text-slate-600 mt-1 leading-relaxed hidden sm:block">
              Nothing is written without your approval. Edit, accept, or reject each proposal.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            {lastScanAt && (
              <span className="text-[10px] font-mono text-slate-600 hidden sm:inline">
                Last scan: {new Date(lastScanAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors text-2xl leading-none w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800/40">×</button>
          </div>
        </div>

        {/* ── Urgency bar ── */}
        {(criticalCount > 0 || highCount > 0) && (
          <div className="flex items-center gap-4 px-6 py-2.5 border-b border-cyan-900/10 bg-[#070b10]">
            {criticalCount > 0 && (
              <span className="flex items-center gap-1.5 text-xs font-mono text-red-400">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                {criticalCount} critical
              </span>
            )}
            {highCount > 0 && (
              <span className="flex items-center gap-1.5 text-xs font-mono text-yellow-400">
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />
                {highCount} high priority
              </span>
            )}
            <span className="text-[10px] font-mono text-slate-600 ml-auto">Review proposals before applying</span>
          </div>
        )}

        {/* ── Tabs + scan ── */}
        <div className="flex items-center gap-1 px-6 py-3 border-b border-cyan-900/10 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 rounded text-[11px] font-mono transition-colors flex-shrink-0 ${
                activeTab === tab
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-600/40'
                  : 'text-slate-500 border border-transparent hover:text-slate-300 hover:border-slate-700/50'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {counts[tab] > 0 && (
                <span className={`ml-1 ${activeTab === tab ? 'text-cyan-400' : 'text-slate-600'}`}>({counts[tab]})</span>
              )}
            </button>
          ))}
          <div className="flex-1" />
          <button
            onClick={runScan}
            disabled={scanning}
            className="btn-primary btn-sm flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {scanning ? 'Scanning…' : proposals.length === 0 ? 'Scan Brain' : 'Re-Scan'}
          </button>
        </div>

        {/* ── Result banner ── */}
        {applyResult && (
          <div className={`mx-6 mt-3 px-4 py-2 rounded-lg border text-xs font-mono ${
            applyResult.blocked > 0
              ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400'
              : 'border-green-500/30 bg-green-500/10 text-green-400'
          }`}>
                {applyResult.blocked > 0
              ? `${applyResult.blocked} proposal${applyResult.blocked !== 1 ? 's' : ''} moved back to Pending — placeholder values detected. Edit values before re-accepting.`
              : (
                <span className="flex items-center gap-3 flex-wrap">
                  <span>Applied {applyResult.applied} update{applyResult.applied !== 1 ? 's' : ''}.{applyResult.skipped > 0 ? ` ${applyResult.skipped} skipped.` : ''}</span>
                  {applyResult.applied > 0 && (
                    <span className="text-[11px] font-mono text-green-400/80">Brain refreshed</span>
                  )}
                </span>
              )
            }
          </div>
        )}

        {/* ── Review/Snooze confirmation (3B) ── */}
        {decisionNotice && !applyResult && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-lg border border-cyan-700/30 bg-cyan-500/5 text-xs font-mono text-cyan-300">
            {decisionNotice}
          </div>
        )}

        {/* ── Blocked-accepted warning ── */}
        {acceptedBlocked.length > 0 && !applyResult && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-lg border border-yellow-600/30 bg-yellow-500/5 text-xs font-mono text-yellow-400">
            {acceptedBlocked.length} accepted proposal{acceptedBlocked.length !== 1 ? 's' : ''} have placeholder values and cannot be applied. Edit each value first.
          </div>
        )}

        {/* ── Proposal list ── */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {proposals.length === 0 && !scanning && (
            <div className="py-12 text-center">
              <div className="text-2xl text-slate-800 mb-2">◈</div>
              <p className="text-sm text-slate-600 italic">No proposals yet. Run Scan Brain to check for stale context.</p>
              <button onClick={runScan} className="btn-ghost btn-sm mt-4">Scan Brain</button>
            </div>
          )}
          {scanning && (
            <div className="py-12 text-center">
              <div className="text-2xl text-slate-800 mb-2 animate-pulse">◈</div>
              <p className="text-sm text-slate-500 font-mono">Scanning War Room stores…</p>
            </div>
          )}
          {!scanning && proposals.length > 0 && filtered.length === 0 && (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-600 italic">No {activeTab} proposals.</p>
            </div>
          )}
          {!scanning && filtered.map(p => {
            const isFocused = !!focusFingerprint && p.signalFingerprint === focusFingerprint;
            return (
              <div key={p.id} ref={isFocused ? focusRef : undefined} className={isFocused ? 'rounded-xl ring-1 ring-cyan-400/60' : undefined}>
                <ProposalCard
                  proposal={p}
                  onAccept={() => accept(p.id)}
                  onReject={() => reject(p.id)}
                  onReviewed={() => markReviewed(p.id)}
                  onSnooze={(untilISO) => snoozeProposal(p.id, untilISO)}
                  onResetStatus={() => resetStatus(p.id)}
                  onResetValue={() => resetValue(p.id)}
                  onEditValue={(v) => editValue(p.id, v)}
                  onExtract={() => extractContext(p.id)}
                  onCorrect={(correctedValue) => createCorrection(p, correctedValue)}
                />
              </div>
            );
          })}
        </div>

        {/* ── Footer ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-cyan-900/20 safe-bottom">
          <p className="text-[10px] font-mono text-slate-600 leading-relaxed max-w-sm">
            Jarvis never writes without your approval. Placeholder values are blocked. Applied updates can be corrected from the Applied tab.
          </p>
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="btn-ghost btn-sm">Close</button>
            <button
              onClick={applyAccepted}
              disabled={applying || counts.accepted === 0}
              className="btn-primary btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {applying ? 'Applying…' : `Apply Accepted (${counts.accepted})`}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── ProposalCard ─────────────────────────────────────────────────────────────

interface CardProps {
  proposal: BrainUpdateProposal;
  onAccept:      () => void;
  onReject:      () => void;
  onReviewed:    () => void;
  onSnooze:      (untilISO: string) => void;
  onResetStatus: () => void;
  onResetValue:  () => void;
  onEditValue:   (v: string) => void;
  onExtract:     () => void;
  onCorrect:     (correctedValue: string) => void;
}

function ProposalCard({
  proposal: p,
  onAccept, onReject, onReviewed, onSnooze, onResetStatus, onResetValue, onEditValue, onExtract, onCorrect,
}: CardProps) {
  const [editingValue, setEditingValue]   = useState(false);
  const [draft, setDraft]                 = useState(p.editableProposedValue);
  const [correctingApplied, setCorr]      = useState(false);
  const [correctionDraft, setCorrDraft]   = useState('');
  const [extractFeedback, setExtractFb]   = useState('');
  // Guided answer flow (Phase 3.12G) — extraction is local-only; staging a
  // value goes through onEditValue, so Accept/Apply gates are unchanged.
  const [guidedOpen, setGuidedOpen]       = useState(false);
  const [guidedAnswer, setGuidedAnswer]   = useState('');
  const [guidedResult, setGuidedResult]   = useState<GuidedExtractionResult | null>(null);
  const [guidedStaged, setGuidedStaged]   = useState(false);
  const [ruleCopied, setRuleCopied]       = useState(false);
  // 3B Review/Snooze — deciding guards rapid double-clicks until the card unmounts
  const [snoozeOpen, setSnoozeOpen]       = useState(false);
  const [deciding, setDeciding]           = useState(false);

  const isWriteAction = p.proposedAction === 'fill-field'
    || p.proposedAction === 'update-field'
    || p.proposedAction === 'correction';
  const canEdit = isWriteAction && p.status !== 'applied';

  const fieldType = p.fieldName ? getFieldType(p.targetSystem, p.fieldName) : 'unknown';
  const isDateField = fieldType === 'date';

  const valueIsPlaceholder = isWriteAction && isPlaceholderValue(p.editableProposedValue);
  const typeValidation = isWriteAction ? validateProposalValue(p) : { valid: true, reason: '', expectedFormat: undefined };
  // Combined block reason: placeholder takes priority, then type mismatch
  const blockReason = valueIsPlaceholder
    ? 'Edit value before accepting.'
    : (!typeValidation.valid ? typeValidation.reason : '');

  const statusStyle: Record<BrainUpdateStatus, string> = {
    pending:  'border-slate-700/50 bg-[#0d1320]',
    edited:   'border-cyan-700/40 bg-cyan-500/[0.03]',
    accepted: 'border-green-700/40 bg-green-500/[0.04]',
    rejected: 'border-slate-800/30 bg-slate-900/20 opacity-50',
    applied:  'border-slate-700/30 bg-slate-900/20 opacity-60',
  };

  const commitEdit = () => {
    onEditValue(draft);
    setEditingValue(false);
  };

  // ── Guided flow (3.12G) ──
  const guidedQuestion = (p.status === 'pending' || p.status === 'edited')
    ? buildGuidedQuestion(p)
    : null;
  const isKnowledgeGuide = p.proposedAction === 'knowledge-review';

  const runGuidedExtract = () => {
    const result = getGuidedExtractor().extract(p, guidedAnswer);
    setGuidedResult(result);
    setGuidedStaged(false);
    setRuleCopied(false);
  };

  const stageGuidedValue = () => {
    if (!guidedResult || !guidedResult.extractedValue) return;
    onEditValue(guidedResult.extractedValue); // existing edit path — status → edited, gates unchanged
    setGuidedStaged(true);
  };

  const copyGuidedRule = async () => {
    if (!guidedResult?.extractedValue) return;
    try {
      await navigator.clipboard.writeText(guidedResult.extractedValue);
      setRuleCopied(true);
    } catch { /* clipboard unavailable */ }
  };

  const handleExtract = () => {
    setExtractFb('Extracting…');
    onExtract();
    setTimeout(() => setExtractFb(''), 1500);
  };

  const commitCorrection = () => {
    if (!correctionDraft.trim()) return;
    onCorrect(correctionDraft.trim());
    setCorr(false);
    setCorrDraft('');
  };

  return (
    <div className={`rounded-xl border p-4 space-y-3 transition-colors ${statusStyle[p.status]}`}>

      {/* Row 1: system + urgency + action + status controls */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest flex-shrink-0">
            {SYSTEM_LABEL[p.targetSystem] ?? p.targetSystem}
          </span>
          {p.fieldName && (
            <span className="text-[10px] font-mono text-slate-700">/{p.fieldName}</span>
          )}
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono border ${URGENCY_STYLE[p.urgency]}`}>
            {p.urgency}
          </span>
          <span className="text-[10px] font-mono text-slate-600 bg-slate-800/40 px-1.5 py-0.5 rounded">
            {ACTION_LABEL[p.proposedAction] ?? p.proposedAction}
          </span>
          {p.userEdited && (
            <span className="text-[10px] font-mono text-cyan-500/70 bg-cyan-500/5 border border-cyan-800/30 px-1.5 py-0.5 rounded">
              edited by user
            </span>
          )}
          {p.proposedAction === 'correction' && (
            <span className="text-[10px] font-mono text-yellow-400/70 bg-yellow-500/5 border border-yellow-800/30 px-1.5 py-0.5 rounded">
              correction
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {(p.status === 'pending' || p.status === 'edited') && (
            <>
              {blockReason ? (
                <span className="px-2 py-1 rounded text-[11px] font-mono text-yellow-400/80 border border-yellow-700/30 bg-yellow-500/5 cursor-not-allowed" title={blockReason}>
                  Fix value
                </span>
              ) : (
                <button onClick={onAccept} className="px-2 py-1 rounded text-[11px] font-mono text-green-400 border border-green-700/40 bg-green-500/5 hover:bg-green-500/15 transition-colors">
                  Accept
                </button>
              )}
              <button onClick={onReject} className="px-2 py-1 rounded text-[11px] font-mono text-slate-500 border border-slate-700/40 hover:text-slate-300 hover:border-slate-600 transition-colors">
                Reject
              </button>
              {p.signalFingerprint && p.sourceSnapshotHash && (
                <>
                  <button
                    onClick={() => { if (deciding) return; setDeciding(true); onReviewed(); }}
                    disabled={deciding}
                    title={`Marks as seen — ${REVIEW_WINDOW_LABEL[reviewSuppressModeFor(p.targetSystem)]}. Not resolved, not learned.`}
                    className="px-2 py-1 rounded text-[11px] font-mono text-cyan-400/80 border border-cyan-700/40 bg-cyan-500/5 hover:bg-cyan-500/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Reviewed · {REVIEW_WINDOW_LABEL[reviewSuppressModeFor(p.targetSystem)]}
                  </button>
                  <button
                    onClick={() => setSnoozeOpen(v => !v)}
                    disabled={deciding}
                    title="Hide until a time you choose. Not reviewed, not resolved, not learned."
                    className="px-2 py-1 rounded text-[11px] font-mono text-slate-400 border border-slate-700/40 hover:text-slate-200 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Snooze…
                  </button>
                </>
              )}
            </>
          )}
          {p.status === 'accepted' && (
            <button onClick={onResetStatus} className="px-2 py-1 rounded text-[11px] font-mono text-yellow-400/70 border border-yellow-700/30 hover:border-yellow-600/50 transition-colors">
              Undo
            </button>
          )}
          {p.status === 'rejected' && (
            <button onClick={onResetStatus} className="px-2 py-1 rounded text-[11px] font-mono text-slate-500 border border-slate-700/30 hover:text-slate-300 transition-colors">
              Restore
            </button>
          )}
          {p.status === 'applied' && !correctingApplied && (
            <button
              onClick={() => setCorr(true)}
              className="px-2 py-1 rounded text-[11px] font-mono text-yellow-400/80 border border-yellow-700/40 bg-yellow-500/5 hover:bg-yellow-500/15 transition-colors"
            >
              Correct
            </button>
          )}
        </div>
      </div>

      {/* Snooze picker (3B) — no default selection; Set requires a valid future datetime */}
      {snoozeOpen && (p.status === 'pending' || p.status === 'edited') && (
        <SnoozeDecisionControls
          disabled={deciding}
          onSnooze={(iso) => { setDeciding(true); onSnooze(iso); }}
          onCancel={() => setSnoozeOpen(false)}
        />
      )}

      {/* Row 2: record label */}
      <div>
        <span className="text-sm font-medium text-slate-200">{p.targetRecordLabel}</span>
      </div>

      {/* Row 3: reason */}
      <p className="text-xs text-slate-400 leading-relaxed">{p.reason}</p>

      {/* Value validation warning */}
      {blockReason && p.status !== 'applied' && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-yellow-600/30 bg-yellow-500/5">
          <span className="text-[10px] font-mono text-yellow-400 leading-relaxed">
            ⚠ {blockReason}
            {isDateField && typeValidation.expectedFormat && (
              <span className="block mt-0.5 text-slate-500">Expected: {typeValidation.expectedFormat}</span>
            )}
          </span>
        </div>
      )}

      {/* Row 4: current → proposed (write actions) */}
      {isWriteAction && (
        <div className="space-y-2">
          {p.currentValue && (
            <div className="flex items-start gap-2">
              <span className="text-[10px] font-mono text-slate-600 flex-shrink-0 mt-0.5">Current</span>
              <span className="text-xs text-slate-500 font-mono break-all">{p.currentValue || '(empty)'}</span>
            </div>
          )}
          <div className="flex items-start gap-2">
            <div className="flex flex-col flex-shrink-0 mt-0.5">
              <span className="text-[10px] font-mono text-cyan-600/60">Proposed</span>
              {isDateField && (
                <span className="text-[9px] font-mono text-slate-700 mt-0.5">YYYY-MM-DD</span>
              )}
            </div>
            {editingValue ? (
              <div className="flex-1 flex items-start gap-2">
                {isDateField ? (
                  <input
                    type="date"
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    className="flex-1 text-xs font-mono text-cyan-300 bg-slate-900/60 border border-cyan-700/40 rounded px-2 py-1 focus:outline-none focus:border-cyan-600/60"
                    autoFocus
                  />
                ) : (
                  <textarea
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    className="flex-1 text-xs font-mono text-cyan-300 bg-slate-900/60 border border-cyan-700/40 rounded px-2 py-1 resize-none focus:outline-none focus:border-cyan-600/60"
                    rows={2}
                    autoFocus
                  />
                )}
                <div className="flex flex-col gap-1">
                  <button onClick={commitEdit} className="px-2 py-0.5 rounded text-[10px] font-mono text-green-400 border border-green-700/30 hover:bg-green-500/10">Save</button>
                  <button onClick={() => setEditingValue(false)} className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-500 border border-slate-700/30 hover:text-slate-300">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-start gap-2">
                <span className={`text-xs font-mono break-all flex-1 ${
                  blockReason ? 'text-yellow-400/60 italic' :
                  p.userEdited ? 'text-cyan-300' : 'text-slate-300'
                }`}>
                  {p.editableProposedValue || '(blank — enter a value before accepting)'}
                </span>
                {canEdit && (
                  <div className="flex gap-1 flex-shrink-0">
                    <button
                      onClick={() => { setDraft(p.editableProposedValue); setEditingValue(true); }}
                      className="text-[10px] font-mono text-slate-600 hover:text-cyan-400 transition-colors"
                    >
                      edit
                    </button>
                    {p.userEdited && (
                      <button onClick={onResetValue} className="text-[10px] font-mono text-slate-700 hover:text-slate-400 transition-colors">
                        reset
                      </button>
                    )}
                    {/* Extract From Context — only for pending/edited write actions */}
                    {(p.status === 'pending' || p.status === 'edited') && (
                      <button
                        onClick={handleExtract}
                        className="text-[10px] font-mono text-cyan-600/60 hover:text-cyan-400 transition-colors"
                        title="Extract a value from available War Room context (local only)"
                      >
                        {extractFeedback || 'extract'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Guided answer flow (3.12G) — Jarvis asks, Roland answers in plain English.
          Extraction is deterministic + local. Staged values still need Accept → Apply. */}
      {guidedQuestion && (
        <div className="rounded-lg border border-cyan-900/30 bg-cyan-500/[0.03]">
          <button
            onClick={() => setGuidedOpen(o => !o)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-mono text-cyan-500/80 uppercase tracking-widest flex-shrink-0">◈ Guided fix</span>
              <span className="text-[11px] text-slate-500 truncate">{guidedQuestion.missing}</span>
            </span>
            <span className="text-[10px] font-mono text-slate-600 flex-shrink-0">{guidedOpen ? '▾' : '▸'}</span>
          </button>

          {guidedOpen && (
            <div className="px-3 pb-3 space-y-2.5">
              <p className="text-[11px] text-slate-500 leading-relaxed">{guidedQuestion.why}</p>
              <p className="text-xs text-slate-200 font-medium leading-snug">{guidedQuestion.question}</p>
              <p className="text-[10px] font-mono text-slate-600 italic">e.g. "{guidedQuestion.exampleAnswer}"</p>

              <div className="flex items-start gap-2">
                <textarea
                  value={guidedAnswer}
                  onChange={e => setGuidedAnswer(e.target.value)}
                  placeholder="Answer in plain English…"
                  className="flex-1 text-xs text-slate-300 bg-slate-900/60 border border-slate-700/40 rounded px-2 py-1.5 resize-none focus:outline-none focus:border-cyan-700/60"
                  rows={2}
                />
                <button
                  onClick={runGuidedExtract}
                  disabled={!guidedAnswer.trim()}
                  className="px-2.5 py-1.5 rounded text-[11px] font-mono text-cyan-300 border border-cyan-700/40 bg-cyan-500/10 hover:bg-cyan-500/20 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                >
                  Extract Proposal
                </button>
              </div>

              {guidedResult && (
                <div className={`rounded-lg border px-3 py-2.5 space-y-1.5 ${
                  guidedResult.validationErrors.length > 0
                    ? 'border-yellow-600/30 bg-yellow-500/5'
                    : 'border-cyan-800/30 bg-slate-900/40'
                }`}>
                  {guidedResult.validationErrors.length > 0 ? (
                    guidedResult.validationErrors.map((err, i) => (
                      <p key={i} className="text-[11px] font-mono text-yellow-400 leading-relaxed">⚠ {err}</p>
                    ))
                  ) : (
                    <>
                      <div className="flex items-start gap-2">
                        <span className="text-[10px] font-mono text-cyan-600/60 flex-shrink-0 mt-0.5">Extracted</span>
                        <span className="text-xs font-mono text-cyan-300 break-all">{guidedResult.extractedValue}</span>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className={`text-[10px] font-mono ${CONFIDENCE_STYLE[guidedResult.confidence]}`}>
                          {guidedResult.confidence} confidence
                        </span>
                        <span className={`text-[10px] font-mono ${RISK_STYLE[guidedResult.riskLevel]}`}>
                          {guidedResult.riskLevel} risk
                        </span>
                        {guidedResult.needsUserConfirmation && (
                          <span className="text-[10px] font-mono text-yellow-400/80">review before accepting</span>
                        )}
                      </div>
                    </>
                  )}
                  <p className="text-[10px] text-slate-500 leading-relaxed">{guidedResult.explanation}</p>
                  {guidedResult.userFacingNote && (
                    <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
                      ◈ {guidedResult.userFacingNote}
                    </p>
                  )}

                  {guidedResult.extractedValue && (
                    <div className="flex items-center gap-2 pt-0.5">
                      {isKnowledgeGuide ? (
                        <button
                          onClick={copyGuidedRule}
                          className="px-2 py-1 rounded text-[10px] font-mono text-cyan-400 border border-cyan-800/40 hover:bg-cyan-500/10 transition-colors"
                        >
                          {ruleCopied ? '✓ Copied' : '⎘ Copy rewritten rule'}
                        </button>
                      ) : guidedStaged ? (
                        <span className="text-[10px] font-mono text-green-400">✓ Staged as proposed value — review, then Accept.</span>
                      ) : (
                        <button
                          onClick={stageGuidedValue}
                          className="px-2 py-1 rounded text-[10px] font-mono text-green-400 border border-green-700/40 bg-green-500/5 hover:bg-green-500/15 transition-colors"
                        >
                          Use as proposed value
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <p className="text-[9px] font-mono text-slate-700">
                Local extraction — no AI, no API. Nothing is written until you Accept and Apply.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Correction UI (inline — for applied proposals) */}
      {correctingApplied && (
        <div className="space-y-2 pt-2 border-t border-yellow-700/20">
          <p className="text-[10px] font-mono text-yellow-400/80">
            Create a correction proposal. This will NOT edit the record directly — it creates a new pending proposal you can review and apply.
            {isDateField && <span className="block mt-0.5 text-slate-500">Date field — enter YYYY-MM-DD format.</span>}
          </p>
          <div className="flex items-start gap-2">
            {isDateField ? (
              <input
                type="date"
                value={correctionDraft}
                onChange={e => setCorrDraft(e.target.value)}
                className="flex-1 text-xs font-mono text-cyan-300 bg-slate-900/60 border border-yellow-700/40 rounded px-2 py-1 focus:outline-none focus:border-yellow-600/60"
                autoFocus
              />
            ) : (
              <textarea
                value={correctionDraft}
                onChange={e => setCorrDraft(e.target.value)}
                placeholder="Enter the correct value…"
                className="flex-1 text-xs font-mono text-cyan-300 bg-slate-900/60 border border-yellow-700/40 rounded px-2 py-1 resize-none focus:outline-none focus:border-yellow-600/60"
                rows={2}
                autoFocus
              />
            )}
            <div className="flex flex-col gap-1">
              <button
                onClick={commitCorrection}
                disabled={!correctionDraft.trim()}
                className="px-2 py-0.5 rounded text-[10px] font-mono text-yellow-400 border border-yellow-700/30 hover:bg-yellow-500/10 disabled:opacity-40"
              >
                Create
              </button>
              <button
                onClick={() => { setCorr(false); setCorrDraft(''); }}
                className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-500 border border-slate-700/30 hover:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Row 5: meta row */}
      <div className="flex items-center gap-3 flex-wrap pt-0.5">
        <span className="text-[10px] font-mono text-slate-600">{p.urgencyReason}</span>
        <span className={`text-[10px] font-mono ml-auto ${CONFIDENCE_STYLE[p.confidence]}`}>
          {p.confidence} confidence
        </span>
        <span className={`text-[10px] font-mono ${RISK_STYLE[p.riskLevel]}`}>
          {p.riskLevel} risk
        </span>
      </div>
    </div>
  );
}
