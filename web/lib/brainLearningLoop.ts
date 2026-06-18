/**
 * Brain Learning Loop — Phase 3.12E
 * ------------------------------------------------------------------
 * The first real learning loop for the War Room brain:
 *
 *   observe current data → detect issues/opportunities → propose safe
 *   updates → USER approves/rejects → brain refreshes → Jarvis uses
 *   cleaner context.
 *
 * This module is STRICTLY READ-ONLY:
 *   - never writes to localStorage
 *   - never mutates source records
 *   - every opportunity is a recommendation, not an action
 *   - canAutoApply is always false; requiresApproval is always true
 *
 * The only write path in the entire loop remains the existing
 * BrainUpdateModal (lib/brainUpdate) with its unchanged approval rules.
 * Learning opportunities point the user there — they never bypass it.
 *
 * Phase 3.12J Sub-phase 2: each scanner computes a stable signalFingerprint
 * and sourceSnapshotHash per opportunity, then checks the resolution ledger
 * before surfacing it. No ledger entries are written in this module.
 */

import type { Task, Client, AdCampaign } from './types';
import type { Prospect } from './prospectsStore';
import type { AgentResponse } from './agentTypes';
import { getBrainUpdateStats } from './brainUpdate';
import { buildBrainIndex } from './brainIndex';
import { getLatestIncludedAdsSnapshot } from './adsReadout';
import {
  buildLedgerMap, isSignalSuppressedFromMap, hashState, SIGNAL_CONDITIONS,
} from './signalLedger';
import type { ResolutionLedgerEntry } from './signalLedger';
import { canonicalFieldSnapshotHash, knowledgeReviewStateString } from './signalSnapshot';
import { getKnowledge } from './knowledgeStore';

type LedgerMap = Map<string, ResolutionLedgerEntry>;

// ─── Types ────────────────────────────────────────────────────────────────────

export type LearningOpportunityType =
  | 'knowledge' | 'task' | 'client' | 'ads' | 'rio' | 'teas' | 'response' | 'system';

export type LearningProposedAction =
  | 'createKnowledge'
  | 'improveKnowledge'
  | 'createTask'
  | 'updateTask'
  | 'flagStale'
  | 'reviewClient'
  | 'reviewCampaign'
  | 'archiveUnsafe'
  | 'noWriteRecommendation';

export type LearningConfidence = 'low' | 'medium' | 'high';
export type LearningRisk = 'low' | 'medium' | 'high';

export interface LearningOpportunity {
  id: string;
  type: LearningOpportunityType;
  title: string;
  reason: string;
  sourceType: string;
  sourceId?: string;
  confidence: LearningConfidence;
  riskLevel: LearningRisk;
  proposedAction: LearningProposedAction;
  /** Always false — the loop never writes on its own. */
  canAutoApply: false;
  /** Always true — every learning action goes through user approval. */
  requiresApproval: true;
  createdAt: string;
  // Phase 3.12J — signal lifecycle fingerprinting
  signalFingerprint?: string;
  sourceSnapshotHash?: string;
}

export interface LearningLoopSummary {
  opportunities: LearningOpportunity[];
  total: number;
  highPriority: LearningOpportunity[];
  staleContext: number;
  unsafeContext: number;
  pendingBrainUpdates: number;
  lastBrainScanAt: string | null;
  generatedAt: string;
}

// ─── Safe read helpers ────────────────────────────────────────────────────────

function readArr<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch { return []; }
}

function todayStr(): string {
  return new Date().toLocaleDateString('en-CA');
}

function daysAgoStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

let seq = 0;
function oid(prefix: string): string {
  return `lo-${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;
}

function opp(p: Omit<LearningOpportunity, 'id' | 'canAutoApply' | 'requiresApproval' | 'createdAt'>): LearningOpportunity {
  return {
    ...p,
    id: oid(p.type),
    canAutoApply: false,
    requiresApproval: true,
    createdAt: new Date().toISOString(),
  };
}

// ─── 1. Knowledge opportunities ───────────────────────────────────────────────
// Weak / unsafe / stale / unreviewed knowledge — derived from the existing
// read-only brain index so trust scoring stays in one place.

function scanKnowledgeOpportunities(out: LearningOpportunity[], ledgerMap: LedgerMap): void {
  const items = buildBrainIndex().filter(i => i.system === 'knowledge');
  const knowledgeMap = new Map(getKnowledge().map(item => [item.id, item]));

  for (const k of items) {
    if (!k.canGuideJarvis) {
      const fp   = `knowledge:${k.sourceId ?? '_unknown'}:${SIGNAL_CONDITIONS.KNOWLEDGE_UNSAFE_FOR_JARVIS}`;
      const hash = hashState({ canGuideJarvis: k.canGuideJarvis, title: k.title });
      if (isSignalSuppressedFromMap(ledgerMap, fp, hash)) continue;
      out.push(opp({
        type: 'knowledge',
        title: `Unsafe rule: ${k.title}`,
        reason: k.reason ?? 'Flagged unsafe — Jarvis will not reason from this until reviewed.',
        sourceType: 'knowledge-rule',
        sourceId: k.sourceId,
        confidence: 'high',
        riskLevel: 'high',
        proposedAction: 'archiveUnsafe',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
      continue;
    }
    if (k.needsAction) {
      const fp   = `knowledge:${k.sourceId ?? '_unknown'}:${SIGNAL_CONDITIONS.KNOWLEDGE_NEEDS_REVIEW}`;
      const knowledgeRecord = knowledgeMap.get(k.sourceId ?? '');
      const hash = knowledgeRecord
        ? canonicalFieldSnapshotHash('', knowledgeReviewStateString(knowledgeRecord))
        : hashState({ needsAction: k.needsAction, title: k.title }); // legacy fallback: record not found
      if (isSignalSuppressedFromMap(ledgerMap, fp, hash)) continue;
      out.push(opp({
        type: 'knowledge',
        title: `Review rule: ${k.title}`,
        reason: k.reason ?? 'Marked needs-review — confirm it still holds before Jarvis keeps using it.',
        sourceType: 'knowledge-rule',
        sourceId: k.sourceId,
        confidence: 'medium',
        riskLevel: 'medium',
        proposedAction: 'improveKnowledge',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    } else if (k.freshness === 'stale') {
      const fp   = `knowledge:${k.sourceId ?? '_unknown'}:stale-context`;
      const hash = hashState({ freshness: k.freshness, title: k.title });
      if (isSignalSuppressedFromMap(ledgerMap, fp, hash)) continue;
      out.push(opp({
        type: 'knowledge',
        title: `Stale rule: ${k.title}`,
        reason: 'Untouched for 30+ days. Could be a one-time fact that should not guide Jarvis anymore.',
        sourceType: 'knowledge-rule',
        sourceId: k.sourceId,
        confidence: 'medium',
        riskLevel: 'low',
        proposedAction: 'flagStale',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }
}

// ─── 2. Task opportunities ────────────────────────────────────────────────────

function scanTaskOpportunities(out: LearningOpportunity[], ledgerMap: LedgerMap): void {
  const tasks = readArr<Task>('war-room-v1');
  const today = todayStr();

  const overdue = tasks.filter(t => !t.done && t.scheduledDate && t.scheduledDate < today);
  if (overdue.length >= 2) {
    const fp   = `task:${overdue[0].id}:overdue-tasks`;
    const hash = hashState({ count: overdue.length, ids: overdue.map(t => t.id).sort() });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'task',
        title: `${overdue.length} tasks past their scheduled date`,
        reason: `Repeated overdue tasks (e.g. "${overdue[0].text.slice(0, 50)}"). Reschedule or drop them so Jarvis plans from a real board.`,
        sourceType: 'task',
        sourceId: overdue[0].id,
        confidence: 'high',
        riskLevel: 'medium',
        proposedAction: 'updateTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }

  const blockers = tasks.filter(t => !t.done && t.section === 'blockers');
  if (blockers.length > 0) {
    const fp   = `task:${blockers[0].id}:${SIGNAL_CONDITIONS.TASK_OPEN_BLOCKERS}`;
    const hash = hashState({ count: blockers.length, ids: blockers.map(t => t.id).sort() });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'task',
        title: `${blockers.length} open blocker${blockers.length !== 1 ? 's' : ''} on the board`,
        reason: `"${blockers[0].text.slice(0, 60)}" is still blocking. If it keeps appearing, it should become a tracked rule or a scheduled task.`,
        sourceType: 'task',
        sourceId: blockers[0].id,
        confidence: 'high',
        riskLevel: 'medium',
        proposedAction: 'createTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }

  const missingMeta = tasks.filter(t => !t.done && !t.scheduledDate && !t.priority);
  if (missingMeta.length >= 3) {
    const fp   = `task:_missing-meta:${SIGNAL_CONDITIONS.TASK_MISSING_SCHEDULED_DATE}`;
    const hash = hashState({ count: missingMeta.length });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'task',
        title: `${missingMeta.length} open tasks missing priority or date`,
        reason: 'Tasks without priority/dates are invisible to calendar and commander logic.',
        sourceType: 'task',
        confidence: 'medium',
        riskLevel: 'low',
        proposedAction: 'updateTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }
}

// ─── 3. Client / campaign opportunities ───────────────────────────────────────

function scanClientOpportunities(out: LearningOpportunity[], ledgerMap: LedgerMap): void {
  const today = todayStr();

  const clients = readArr<Client>('war-room-clients-v1');
  for (const c of clients) {
    if (c.status !== 'Active') continue;
    const label = c.brand || c.name || c.id;

    if (!c.nextAction?.trim()) {
      const fp   = `client:${c.id}:${SIGNAL_CONDITIONS.CLIENT_FILL_NEXT_ACTION}`;
      const hash = canonicalFieldSnapshotHash('nextAction', c.nextAction);
      if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
        out.push(opp({
          type: 'client',
          title: `${label}: no next action defined`,
          reason: 'Active client with no queued next step — Jarvis cannot include this account in priorities.',
          sourceType: 'client',
          sourceId: c.id,
          confidence: 'high',
          riskLevel: 'low',
          proposedAction: 'reviewClient',
          signalFingerprint: fp,
          sourceSnapshotHash: hash,
        }));
      }
    }

    if (c.nextCheckIn && /^\d{4}-\d{2}-\d{2}$/.test(c.nextCheckIn) && c.nextCheckIn < today) {
      const fp   = `client:${c.id}:${SIGNAL_CONDITIONS.CLIENT_OVERDUE_NEXT_CHECK_IN}`;
      const hash = canonicalFieldSnapshotHash('nextCheckIn', c.nextCheckIn);
      if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
        out.push(opp({
          type: 'client',
          title: `${label}: check-in overdue`,
          reason: `Scheduled check-in was ${c.nextCheckIn}. Client context drifts without a fresh touchpoint.`,
          sourceType: 'client',
          sourceId: c.id,
          confidence: 'high',
          riskLevel: 'medium',
          proposedAction: 'reviewClient',
          signalFingerprint: fp,
          sourceSnapshotHash: hash,
        }));
      }
    }
  }

  // Campaigns — Acme and any other tracked campaign.
  // Staleness reads the latest non-excluded snapshot (the same truth the Ads
  // dashboard and Jarvis use) — not the campaign record's updatedAt.
  const campaigns = readArr<AdCampaign>('war-room-ads-v1');
  const staleCutoff = daysAgoStr(7);
  for (const camp of campaigns) {
    const name = camp.campaignName || camp.clientName || 'Campaign';
    let latestSnapDate = '';
    try { latestSnapDate = (getLatestIncludedAdsSnapshot(camp.id)?.createdAt ?? '').slice(0, 10); }
    catch { /* fall back to campaign record */ }
    const updated = latestSnapDate || (camp.updatedAt ?? '').slice(0, 10);

    if (!updated || updated < staleCutoff) {
      const fp   = `ad-campaign:${camp.id}:stale-context`;
      const hash = hashState({ updated });
      if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
        out.push(opp({
          type: 'ads',
          title: `${name}: needs fresh metrics`,
          reason: `No metric update in 7+ days. Kill/keep/scale calls on stale data are guesses, not decisions.`,
          sourceType: 'ad-campaign',
          sourceId: camp.id,
          confidence: 'high',
          riskLevel: 'medium',
          proposedAction: 'reviewCampaign',
          signalFingerprint: fp,
          sourceSnapshotHash: hash,
        }));
      }
    }

    if (camp.recommendation === 'Needs more data') {
      const fp   = `ad-campaign:${camp.id}:needs-review`;
      const hash = hashState({ recommendation: camp.recommendation });
      if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
        out.push(opp({
          type: 'ads',
          title: `${name}: pending decision point`,
          reason: 'Last analysis ended on "needs more data". Check whether volume is now enough to decide.',
          sourceType: 'ad-campaign',
          sourceId: camp.id,
          confidence: 'medium',
          riskLevel: 'low',
          proposedAction: 'reviewCampaign',
          signalFingerprint: fp,
          sourceSnapshotHash: hash,
        }));
      }
    }
  }
}

// ─── 4. RIO / opportunity opportunities ───────────────────────────────────────

function scanRioOpportunities(out: LearningOpportunity[], ledgerMap: LedgerMap): void {
  const prospects = readArr<Prospect>('war-room-prospects-v1');
  const closed = ['Won', 'Lost', 'Not Fit'];
  const staleCutoff = daysAgoStr(14);

  const warmNoAction = prospects.filter(p =>
    !closed.includes(p.status) && p.status !== 'New' &&
    (p.priority === 'high' || p.status === 'Contacted' || p.status === 'Outreach Ready') &&
    !p.nextFollowUp,
  );
  if (warmNoAction.length > 0) {
    const top = warmNoAction[0];
    const fp   = 'prospect-group:_warm:missing-follow-up';
    const hash = hashState({ count: warmNoAction.length, firstId: top.id });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'rio',
        title: `${warmNoAction.length} warm lead${warmNoAction.length !== 1 ? 's' : ''} with no next action`,
        reason: `"${top.businessName}" is warm but has no follow-up date — it will silently go cold.`,
        sourceType: 'prospect',
        sourceId: top.id,
        confidence: 'high',
        riskLevel: 'medium',
        proposedAction: 'createTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }

  const staleProspects = prospects.filter(p =>
    !closed.includes(p.status) && p.nextFollowUp && p.nextFollowUp < staleCutoff,
  );
  if (staleProspects.length > 0) {
    const fp   = 'prospect-group:_stale:overdue-follow-up';
    const hash = hashState({ count: staleProspects.length, nextFollowUp: staleProspects[0].nextFollowUp ?? '' });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'rio',
        title: `${staleProspects.length} stale prospect${staleProspects.length !== 1 ? 's' : ''} (14+ days past follow-up)`,
        reason: 'Either revive with a new follow-up date or close them out so the pipeline reads true.',
        sourceType: 'prospect',
        sourceId: staleProspects[0].id,
        confidence: 'high',
        riskLevel: 'low',
        proposedAction: 'flagStale',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }
}

// ─── 5. TEAS / personal opportunities ─────────────────────────────────────────

interface TEASLessonLite { id: string; title?: string; status?: string; isWeak?: boolean; lastReviewed?: string }
interface CalendarEventLite { title?: string; date?: string; completed?: boolean }

function scanTeasOpportunities(out: LearningOpportunity[], ledgerMap: LedgerMap): void {
  let lessons: TEASLessonLite[] = [];
  try {
    const raw = typeof window === 'undefined' ? null : localStorage.getItem('war-room-teas-v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { lessons?: TEASLessonLite[] };
      lessons = Array.isArray(parsed.lessons) ? parsed.lessons : [];
    }
  } catch { /* no TEAS data */ }
  if (lessons.length === 0) return;

  // Study neglect — nothing reviewed in the last 7 days
  const recentCutoff = daysAgoStr(7);
  const reviewedRecently = lessons.some(l => l.lastReviewed && l.lastReviewed >= recentCutoff);
  if (!reviewedRecently) {
    const fp   = `teas:_neglect:${SIGNAL_CONDITIONS.TEAS_STALE_CONTEXT}`;
    const hash = hashState({ reviewedRecently });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'teas',
        title: 'TEAS study neglect: no lesson reviewed in 7+ days',
        reason: 'TEAS is Priority 1. A week without review means weak areas are drifting.',
        sourceType: 'teas-lesson',
        confidence: 'high',
        riskLevel: 'high',
        proposedAction: 'createTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }

  // Weak modules needing a scheduled block
  const weakStale = lessons.filter(l =>
    l.isWeak && l.status !== 'mastered' && (!l.lastReviewed || l.lastReviewed < daysAgoStr(14)),
  );
  if (weakStale.length > 0) {
    const fp   = `teas:${weakStale[0].id}:${SIGNAL_CONDITIONS.TEAS_STALE_CONTEXT}`;
    const hash = hashState({ count: weakStale.length, firstId: weakStale[0].id });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'teas',
        title: `${weakStale.length} weak TEAS module${weakStale.length !== 1 ? 's' : ''} need a scheduled block`,
        reason: `Weak and unreviewed for 14+ days (e.g. "${(weakStale[0].title ?? weakStale[0].id).slice(0, 50)}").`,
        sourceType: 'teas-lesson',
        sourceId: weakStale[0].id,
        confidence: 'high',
        riskLevel: 'medium',
        proposedAction: 'createTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }

  // NursingCAS deadline uncertainty — no deadline tracked anywhere visible
  const events = readArr<CalendarEventLite>('war-room-calendar-v1');
  const hasNursingDeadline = events.some(e =>
    !e.completed && /nursing|nursingcas|\bcas\b|application/i.test(e.title ?? ''),
  );
  if (!hasNursingDeadline) {
    const fp   = `teas:_nursing-deadline:${SIGNAL_CONDITIONS.TEAS_MISSING_DEADLINE}`;
    const hash = hashState({ hasNursingDeadline });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'teas',
        title: 'NursingCAS deadline not tracked on the calendar',
        reason: 'No nursing application deadline found in calendar events. If a date exists, it should be tracked.',
        sourceType: 'calendar-event',
        confidence: 'low',
        riskLevel: 'medium',
        proposedAction: 'createTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }
}

// ─── 6. AI Response opportunities ─────────────────────────────────────────────

function scanResponseOpportunities(out: LearningOpportunity[], ledgerMap: LedgerMap): void {
  const responses = readArr<AgentResponse>('war-room-responses-v1');
  const recentCutoff = daysAgoStr(14);

  const withOpenItems = responses.filter(r =>
    r.status !== 'Archived' &&
    (r.actionItems ?? []).some(a => !a.done),
  );
  if (withOpenItems.length > 0) {
    const top = withOpenItems[0];
    const openCount = withOpenItems.reduce((n, r) => n + (r.actionItems ?? []).filter(a => !a.done).length, 0);
    const fp   = `response:${top.id}:${SIGNAL_CONDITIONS.RESPONSE_OPEN_ACTION_ITEMS}`;
    const hash = hashState({ openCount, firstId: top.id });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'response',
        title: `${openCount} open action item${openCount !== 1 ? 's' : ''} in saved AI responses`,
        reason: `Past agent advice still has unfinished extracted actions (e.g. ${top.agentName}: "${top.question.slice(0, 50)}").`,
        sourceType: 'ai-response',
        sourceId: top.id,
        confidence: 'high',
        riskLevel: 'low',
        proposedAction: 'createTask',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }

  const recentUnmined = responses.filter(r =>
    r.status !== 'Archived' &&
    (r.createdAt ?? '') >= recentCutoff &&
    (r.actionItems ?? []).length === 0 &&
    (r.response ?? '').length > 300,
  );
  if (recentUnmined.length >= 2) {
    const fp   = `response:${recentUnmined[0].id}:${SIGNAL_CONDITIONS.RESPONSE_NOT_MINED}`;
    const hash = hashState({ count: recentUnmined.length, firstId: recentUnmined[0].id });
    if (!isSignalSuppressedFromMap(ledgerMap, fp, hash)) {
      out.push(opp({
        type: 'response',
        title: `${recentUnmined.length} substantial responses not mined for knowledge`,
        reason: 'Recent detailed agent responses with nothing extracted — likely contain rules or tasks worth keeping.',
        sourceType: 'ai-response',
        sourceId: recentUnmined[0].id,
        confidence: 'medium',
        riskLevel: 'low',
        proposedAction: 'createKnowledge',
        signalFingerprint: fp,
        sourceSnapshotHash: hash,
      }));
    }
  }
}

// ─── Ranking ──────────────────────────────────────────────────────────────────

const RISK_RANK: Record<LearningRisk, number> = { high: 3, medium: 2, low: 1 };
const CONF_RANK: Record<LearningConfidence, number> = { high: 3, medium: 2, low: 1 };

function rank(o: LearningOpportunity): number {
  return RISK_RANK[o.riskLevel] * 2 + CONF_RANK[o.confidence];
}

// ─── Main loop entry points (all read-only) ───────────────────────────────────

/** Run a full read-only learning scan across all War Room stores. */
export function generateLearningOpportunities(): LearningOpportunity[] {
  const out: LearningOpportunity[] = [];
  const ledgerMap = buildLedgerMap();
  // Each scanner isolated — one bad store never kills the loop
  try { scanKnowledgeOpportunities(out, ledgerMap); } catch { /* */ }
  try { scanTaskOpportunities(out, ledgerMap); } catch { /* */ }
  try { scanClientOpportunities(out, ledgerMap); } catch { /* */ }
  try { scanRioOpportunities(out, ledgerMap); } catch { /* */ }
  try { scanTeasOpportunities(out, ledgerMap); } catch { /* */ }
  try { scanResponseOpportunities(out, ledgerMap); } catch { /* */ }
  return out.sort((a, b) => rank(b) - rank(a));
}

/** Full loop summary for the Brain Room panel and Jarvis commands. */
export function getLearningLoopSummary(): LearningLoopSummary {
  const opportunities = generateLearningOpportunities();

  let staleContext = 0, unsafeContext = 0;
  try {
    const index = buildBrainIndex();
    staleContext = index.filter(i => i.freshness === 'stale').length;
    unsafeContext = index.filter(i => i.system === 'knowledge' && !i.canGuideJarvis).length;
  } catch { /* */ }

  let pendingBrainUpdates = 0;
  let lastBrainScanAt: string | null = null;
  try {
    const stats = getBrainUpdateStats();
    pendingBrainUpdates = stats.pending;
    lastBrainScanAt = stats.lastScanAt;
  } catch { /* */ }

  return {
    opportunities,
    total: opportunities.length,
    highPriority: opportunities.filter(o => rank(o) >= 7), // high risk, or med risk + high conf
    staleContext,
    unsafeContext,
    pendingBrainUpdates,
    lastBrainScanAt,
    generatedAt: new Date().toISOString(),
  };
}

// ─── Node mapping for the Brain Room map ──────────────────────────────────────

/** Which opportunity types light up which brain map node. */
const NODE_OPPORTUNITY_TYPES: Record<string, LearningOpportunityType[]> = {
  knowledge: ['knowledge'],
  tasks: ['task'],
  ads: ['ads'],
  clients: ['client', 'rio'],
  teas: ['teas'],
  responses: ['response'],
  jobs: [],
  calendar: [],
};

/** Opportunities relevant to a single brain map node (read-only filter). */
export function opportunitiesForNode(nodeId: string, opportunities: LearningOpportunity[]): LearningOpportunity[] {
  const types = NODE_OPPORTUNITY_TYPES[nodeId];
  if (!types || types.length === 0) return [];
  return opportunities.filter(o => types.includes(o.type));
}

export const PROPOSED_ACTION_LABEL: Record<LearningProposedAction, string> = {
  createKnowledge: 'Save as knowledge',
  improveKnowledge: 'Improve rule',
  createTask: 'Create task',
  updateTask: 'Update task',
  flagStale: 'Flag stale',
  reviewClient: 'Review client',
  reviewCampaign: 'Review campaign',
  archiveUnsafe: 'Archive unsafe',
  noWriteRecommendation: 'Recommendation only',
};
