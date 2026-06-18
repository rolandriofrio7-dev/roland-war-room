// Brain Update engine — scan, propose, apply.
// Read-only scan produces proposals. Nothing is written until user explicitly approves + applies.

import { buildLedgerMap, isSignalSuppressedFromMap, resolveSignal } from './signalLedger';
import { canonicalFieldSnapshotHash, knowledgeReviewStateString } from './signalSnapshot';
import type { Client, JobApplication } from './types';
import type { Prospect } from './prospectsStore';
import { getDailyLogsStatic } from './dailyStore';
import { getKnowledge, saveKnowledgeItem } from './knowledgeStore';

export const BRAIN_UPDATES_KEY = 'war-room-brain-updates-v1';

// ─── Types ────────────────────────────────────────────────────────────────────

export type BrainUpdateAction =
  | 'fill-field'        // fill a blank/empty field — low risk
  | 'update-field'      // overwrite an existing field — medium risk
  | 'correction'        // user-initiated correction of a bad applied value
  | 'knowledge-review'  // flag knowledge item as needs review
  | 'urgency-update'    // record urgency signal in brain-updates store only
  | 'create-task-suggestion'  // suggest a task (user manually adds — no auto-create)
  | 'review';           // flag record for manual review

export type BrainUpdateConfidence = 'low' | 'medium' | 'high';
export type BrainUpdateRisk = 'low' | 'medium' | 'high';
export type BrainUpdateUrgency = 'low' | 'medium' | 'high' | 'critical';
export type BrainUpdateStatus = 'pending' | 'edited' | 'accepted' | 'rejected' | 'applied';

export interface BrainUpdateProposal {
  id: string;
  targetSystem: string;
  targetRecordLabel: string;
  targetRecordId?: string;       // used during apply
  proposedAction: BrainUpdateAction;
  fieldName?: string;
  currentValue: string;
  proposedValue: string;
  originalProposedValue: string; // preserved — user can reset to this
  editableProposedValue: string; // what gets written on apply
  reason: string;
  sourceSystem: string;
  sourceLabel: string;
  confidence: BrainUpdateConfidence;
  riskLevel: BrainUpdateRisk;
  urgency: BrainUpdateUrgency;
  urgencyReason: string;
  createdAt: string;
  updatedAt: string;
  status: BrainUpdateStatus;
  userEdited: boolean;
  // Phase 3.12J — optional; populated when proposal originates from a Learning Loop signal
  signalFingerprint?: string;
  sourceSnapshotHash?: string;
}

export interface BrainUpdateStore {
  lastScanAt: string;
  proposals: BrainUpdateProposal[];
}

// ─── Store helpers ────────────────────────────────────────────────────────────

function readLS<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch { return null; }
}

function writeLS<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

export function getBrainUpdates(): BrainUpdateStore | null {
  return readLS<BrainUpdateStore>(BRAIN_UPDATES_KEY);
}

export function saveBrainUpdates(store: BrainUpdateStore): void {
  writeLS(BRAIN_UPDATES_KEY, store);
}

function uid(): string {
  return `bu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function now(): string {
  return new Date().toISOString();
}

/** Local date as YYYY-MM-DD using the browser's system timezone.
 *  Avoids the UTC-midnight trap where new Date('YYYY-MM-DD') < new Date()
 *  is true for all of today because date-only strings parse as UTC midnight. */
function localTodayStr(): string {
  return new Date().toLocaleDateString('en-CA');
}

// ─── Proposal factory ─────────────────────────────────────────────────────────

function makeProposal(p: Omit<BrainUpdateProposal,
  'id' | 'createdAt' | 'updatedAt' | 'status' | 'userEdited' | 'originalProposedValue' | 'editableProposedValue'
>): BrainUpdateProposal {
  return {
    ...p,
    id: uid(),
    originalProposedValue: p.proposedValue,
    editableProposedValue: p.proposedValue,
    createdAt: now(),
    updatedAt: now(),
    status: 'pending',
    userEdited: false,
  };
}

// ─── Scan: Clients ────────────────────────────────────────────────────────────

function scanClients(proposals: BrainUpdateProposal[]): void {
  const clients = readLS<Client[]>('war-room-clients-v1') ?? [];

  for (const client of clients) {
    if (client.status === 'Completed') continue; // skip completed

    const label = client.name && client.brand ? `${client.name} / ${client.brand}` : client.brand || client.name || client.id;
    const isActive = client.status === 'Active';

    if (!client.goal?.trim()) {
      proposals.push(makeProposal({
        targetSystem: 'clients',
        targetRecordLabel: label,
        targetRecordId: client.id,
        proposedAction: 'fill-field',
        fieldName: 'goal',
        currentValue: '',
        proposedValue: '',
        reason: `Client goal is blank. Jarvis cannot assess campaign alignment without one. Edit this field — e.g. "Increase SMS subscribers to 500" or "Drive product sales for ${client.brand}".`,
        sourceSystem: 'clients',
        sourceLabel: label,
        confidence: 'high',
        riskLevel: 'low',
        urgency: isActive ? 'high' : 'medium',
        urgencyReason: isActive
          ? 'Active client with no goal — strategy recommendations are unreliable without one.'
          : 'Goal undefined for client.',
      }));
    }

    if (!client.nextAction?.trim()) {
      proposals.push(makeProposal({
        targetSystem: 'clients',
        targetRecordLabel: label,
        targetRecordId: client.id,
        proposedAction: 'fill-field',
        fieldName: 'nextAction',
        currentValue: '',
        proposedValue: '',
        reason: `No next action defined for ${client.brand || client.name}. Jarvis cannot include this client in priority recommendations. Edit and type the actual next step.`,
        sourceSystem: 'clients',
        sourceLabel: label,
        confidence: 'high',
        riskLevel: 'low',
        urgency: isActive ? 'high' : 'low',
        urgencyReason: isActive ? 'Active client with no next action queued.' : 'Missing next action.',
      }));
    }

    if (client.nextCheckIn) {
      const todayLocal = localTodayStr();
      // Strict less-than: today's date is "due today" not "overdue".
      // Using string comparison avoids the UTC-midnight trap where
      // new Date('YYYY-MM-DD') always falls before new Date() in any
      // UTC-behind timezone, making today's date appear overdue.
      if (client.nextCheckIn < todayLocal) {
        const msPerDay = 86_400_000;
        const todayMs = new Date(todayLocal + 'T00:00:00').getTime();
        const checkInMs = new Date(client.nextCheckIn + 'T00:00:00').getTime();
        const daysOverdue = Math.max(1, Math.floor((todayMs - checkInMs) / msPerDay));
        proposals.push(makeProposal({
          targetSystem: 'clients',
          targetRecordLabel: label,
          targetRecordId: client.id,
          proposedAction: 'update-field',
          fieldName: 'nextCheckIn',
          currentValue: client.nextCheckIn,
          proposedValue: '',
          reason: `Check-in date is ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue. Client context will drift without a new scheduled check-in.`,
          sourceSystem: 'clients',
          sourceLabel: label,
          confidence: 'high',
          riskLevel: 'medium',
          urgency: daysOverdue > 14 ? 'critical' : daysOverdue > 7 ? 'high' : 'medium',
          urgencyReason: `${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} past scheduled check-in date.`,
        }));
      }
    }
  }
}

// ─── Scan: Jobs ───────────────────────────────────────────────────────────────

function scanJobs(proposals: BrainUpdateProposal[]): void {
  const jobs = readLS<JobApplication[]>('war-room-jobs-v1') ?? [];
  const todayStr = new Date().toISOString().slice(0, 10);

  for (const job of jobs) {
    if (['Rejected', 'Offer'].includes(job.status)) continue;

    const label = `${job.role} @ ${job.company}`;

    if (job.nextFollowUp && job.nextFollowUp < todayStr) {
      const daysOverdue = Math.floor((Date.now() - new Date(job.nextFollowUp).getTime()) / 86400000);
      proposals.push(makeProposal({
        targetSystem: 'jobs',
        targetRecordLabel: label,
        targetRecordId: job.id,
        proposedAction: 'update-field',
        fieldName: 'nextFollowUp',
        currentValue: job.nextFollowUp,
        proposedValue: '',
        reason: `Follow-up was due ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} ago. Job lead ${job.status === 'Follow-up needed' ? 'is actively waiting for follow-up.' : 'may be going cold.'}`,
        sourceSystem: 'jobs',
        sourceLabel: label,
        confidence: 'high',
        riskLevel: 'low',
        urgency: daysOverdue > 7 ? 'critical' : daysOverdue > 3 ? 'high' : 'medium',
        urgencyReason: `${label} — follow-up ${daysOverdue} days overdue.`,
      }));
    }

    if (!job.notes?.trim() && job.isHotLead) {
      proposals.push(makeProposal({
        targetSystem: 'jobs',
        targetRecordLabel: label,
        targetRecordId: job.id,
        proposedAction: 'fill-field',
        fieldName: 'notes',
        currentValue: '',
        proposedValue: '',
        reason: `${label} is a hot lead with no notes. Add context: contact name, recruiter info, role details, compensation range, or any relevant intel.`,
        sourceSystem: 'jobs',
        sourceLabel: label,
        confidence: 'medium',
        riskLevel: 'low',
        urgency: 'medium',
        urgencyReason: 'Hot lead with no supporting notes.',
      }));
    }
  }
}

// ─── Scan: Knowledge ──────────────────────────────────────────────────────────

function scanKnowledge(proposals: BrainUpdateProposal[]): void {
  const items = getKnowledge().filter(k => !k.archived);
  const cutoff60Date = new Date();
  cutoff60Date.setDate(cutoff60Date.getDate() - 60);
  const cutoff60 = cutoff60Date.toISOString().slice(0, 10);

  for (const item of items) {
    const isOld = !item.lastReviewed || item.lastReviewed < cutoff60;
    const isLowConf = item.confidence === 'Low';
    const isUnverified = item.verifiedStatus === 'Needs Review' || item.verifiedStatus === 'Outdated';

    if (isLowConf || (isOld && isUnverified)) {
      const reason = isLowConf
        ? `"${item.title}" has Low confidence. Jarvis may draw weak conclusions from this rule.`
        : `"${item.title}" has not been reviewed in over 60 days and is unverified.`;

      proposals.push(makeProposal({
        targetSystem: 'knowledge',
        targetRecordLabel: item.title,
        targetRecordId: item.id,
        proposedAction: 'knowledge-review',
        currentValue: knowledgeReviewStateString(item),
        proposedValue: 'Mark as Needs Review so Jarvis flags this as low-trust context.',
        reason,
        sourceSystem: 'knowledge',
        sourceLabel: item.category,
        confidence: isLowConf ? 'high' : 'medium',
        riskLevel: 'low',
        urgency: isLowConf ? 'high' : 'medium',
        urgencyReason: isLowConf
          ? 'Low-confidence rule is being used for Jarvis guidance — should be reviewed first.'
          : 'Unreviewed rule older than 60 days may reflect outdated context.',
      }));
    }
  }
}

// ─── Scan: TEAS weak lessons ──────────────────────────────────────────────────

interface TEASStoreRaw {
  lessons?: Array<{
    id: string;
    title?: string;
    status?: string;
    confidence?: string;
    isWeak?: boolean;
    lastReviewed?: string;
    unitId?: string;
  }>;
}

function scanTEAS(proposals: BrainUpdateProposal[]): void {
  const teas = readLS<TEASStoreRaw>('war-room-teas-v1');
  if (!teas?.lessons) return;

  const cutoff14 = new Date();
  cutoff14.setDate(cutoff14.getDate() - 14);
  const cutoff14Str = cutoff14.toISOString().slice(0, 10);

  const weakUnreviewed = teas.lessons.filter(l =>
    l.isWeak === true &&
    l.status !== 'mastered' &&
    (!l.lastReviewed || l.lastReviewed < cutoff14Str),
  );

  if (weakUnreviewed.length > 0) {
    proposals.push(makeProposal({
      targetSystem: 'teas',
      targetRecordLabel: `${weakUnreviewed.length} weak TEAS lesson${weakUnreviewed.length !== 1 ? 's' : ''} not reviewed in 14+ days`,
      proposedAction: 'review',
      currentValue: weakUnreviewed.slice(0, 3).map(l => l.title ?? l.id).join(', ') + (weakUnreviewed.length > 3 ? ` +${weakUnreviewed.length - 3} more` : ''),
      proposedValue: 'Schedule a dedicated TEAS review session for weak lessons before nursing application prep window closes.',
      reason: `${weakUnreviewed.length} weak lesson${weakUnreviewed.length !== 1 ? 's' : ''} flagged as not mastered and not reviewed recently. ATI TEAS is Priority 1.`,
      sourceSystem: 'teas',
      sourceLabel: 'ATI TEAS Tracker',
      confidence: 'high',
      riskLevel: 'low',
      urgency: weakUnreviewed.length >= 5 ? 'critical' : weakUnreviewed.length >= 3 ? 'high' : 'medium',
      urgencyReason: 'Weak TEAS lessons directly affect nursing application readiness.',
    }));
  }
}

// ─── Scan: RIO Prospects ──────────────────────────────────────────────────────

function scanProspects(proposals: BrainUpdateProposal[]): void {
  const prospects = readLS<Prospect[]>('war-room-prospects-v1') ?? [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const closedStatuses = ['Won', 'Lost', 'Not Fit'];

  for (const p of prospects) {
    if (closedStatuses.includes(p.status)) continue;

    const label = `${p.businessName}${p.contactName ? ` (${p.contactName})` : ''}`;

    if (p.nextFollowUp && p.nextFollowUp < todayStr) {
      const daysOverdue = Math.floor((Date.now() - new Date(p.nextFollowUp).getTime()) / 86400000);
      proposals.push(makeProposal({
        targetSystem: 'rio',
        targetRecordLabel: label,
        targetRecordId: p.id,
        proposedAction: 'update-field',
        fieldName: 'nextFollowUp',
        currentValue: p.nextFollowUp,
        proposedValue: '',
        reason: `Follow-up overdue by ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''}. ${label} is in "${p.status}" status and may go cold.`,
        sourceSystem: 'rio',
        sourceLabel: 'RIO Prospect Pipeline',
        confidence: 'high',
        riskLevel: 'low',
        urgency: daysOverdue > 7 ? 'high' : 'medium',
        urgencyReason: `${label} — ${daysOverdue} days overdue.`,
      }));
    }

    if (!p.nextFollowUp && !closedStatuses.includes(p.status) && p.status !== 'New') {
      proposals.push(makeProposal({
        targetSystem: 'rio',
        targetRecordLabel: label,
        targetRecordId: p.id,
        proposedAction: 'fill-field',
        fieldName: 'nextFollowUp',
        currentValue: '',
        proposedValue: '',
        reason: `${label} has no next follow-up date. Without a date, this lead will not appear in follow-up reminders.`,
        sourceSystem: 'rio',
        sourceLabel: 'RIO Prospect Pipeline',
        confidence: 'high',
        riskLevel: 'low',
        urgency: 'medium',
        urgencyReason: 'Active prospect with no scheduled follow-up.',
      }));
    }
  }
}

// ─── Scan: Daily blocker patterns ─────────────────────────────────────────────

function scanDailyBlockers(proposals: BrainUpdateProposal[]): void {
  const logs = getDailyLogsStatic().slice(0, 7); // last 7 days
  const blockerCounts: Record<string, number> = {};

  for (const log of logs) {
    const blocked = log.endOfDay?.gotBlocked ?? '';
    const needs = log.endOfDay?.needsTomorrow ?? '';
    const combined = `${blocked}\n${needs}`.toLowerCase();

    combined
      .split('\n')
      .map(s => s.trim())
      .filter(s => s.length > 10)
      .forEach(line => {
        const key = line.slice(0, 60);
        blockerCounts[key] = (blockerCounts[key] ?? 0) + 1;
      });
  }

  const repeated = Object.entries(blockerCounts)
    .filter(([, count]) => count >= 2)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);

  if (repeated.length > 0) {
    const topBlocker = repeated[0][0];
    const topCount = repeated[0][1];

    proposals.push(makeProposal({
      targetSystem: 'daily',
      targetRecordLabel: `${repeated.length} recurring blocker${repeated.length !== 1 ? 's' : ''} from daily logs`,
      proposedAction: 'urgency-update',
      currentValue: repeated.map(([k, c]) => `"${k}" (${c}×)`).join(' | '),
      proposedValue: `Recurring blocker: "${topBlocker}" — appeared ${topCount}× in recent logs. Consider adding this as a task or knowledge note.`,
      reason: `${repeated.length} item${repeated.length !== 1 ? 's' : ''} keep appearing in daily blockers. Jarvis should treat these as active friction points.`,
      sourceSystem: 'daily',
      sourceLabel: 'Daily Log Patterns',
      confidence: 'medium',
      riskLevel: 'low',
      urgency: topCount >= 4 ? 'high' : 'medium',
      urgencyReason: `"${topBlocker.slice(0, 40)}" has blocked ${topCount} times — may be a systemic issue.`,
    }));
  }
}

// ─── Scan: existing bad date field values ────────────────────────────────────

function scanBadDateFields(proposals: BrainUpdateProposal[]): void {
  // Clients — nextCheckIn
  const clients = readLS<Client[]>('war-room-clients-v1') ?? [];
  for (const client of clients) {
    if (client.status === 'Completed') continue;
    const label = client.brand || client.name || client.id;
    const val = (client.nextCheckIn ?? '').trim();
    if (!val) continue; // blank — handled by other scan
    if (DATE_FORMAT_RE.test(val)) continue; // valid date — no issue

    // Non-date text in a date field
    const looksLikeInstruction = val.length > 15 && !/^\d/.test(val);
    proposals.push(makeProposal({
      targetSystem: 'clients',
      targetRecordLabel: label,
      targetRecordId: client.id,
      proposedAction: 'correction',
      fieldName: 'nextCheckIn',
      currentValue: val,
      proposedValue: '',
      reason: `nextCheckIn contains "${val.slice(0, 60)}" — not a valid YYYY-MM-DD date. ${looksLikeInstruction ? 'Looks like an instruction. Clear the date field and move this to nextAction instead.' : 'Replace with a valid date or clear it.'}`,
      sourceSystem: 'clients',
      sourceLabel: label,
      confidence: 'high',
      riskLevel: 'medium',
      urgency: 'critical',
      urgencyReason: 'Date field contains non-date text — overdue/upcoming check-in logic is broken.',
    }));

    // If it looks like an instruction AND nextAction is blank, suggest rescuing the text
    if (looksLikeInstruction && !client.nextAction?.trim()) {
      proposals.push(makeProposal({
        targetSystem: 'clients',
        targetRecordLabel: label,
        targetRecordId: client.id,
        proposedAction: 'fill-field',
        fieldName: 'nextAction',
        currentValue: '',
        proposedValue: val,
        reason: `Instruction text rescued from invalid nextCheckIn field. Review and edit before accepting.`,
        sourceSystem: 'clients-field-rescue',
        sourceLabel: `${label} (field rescue)`,
        confidence: 'medium',
        riskLevel: 'low',
        urgency: 'high',
        urgencyReason: 'Instruction text should live in nextAction, not in the date field.',
      }));
    }
  }

  // Jobs — nextFollowUp
  const jobs = readLS<JobApplication[]>('war-room-jobs-v1') ?? [];
  for (const job of jobs) {
    if (['Rejected', 'Offer'].includes(job.status)) continue;
    const val = (job.nextFollowUp ?? '').trim();
    if (!val || DATE_FORMAT_RE.test(val)) continue;

    proposals.push(makeProposal({
      targetSystem: 'jobs',
      targetRecordLabel: `${job.role} @ ${job.company}`,
      targetRecordId: job.id,
      proposedAction: 'correction',
      fieldName: 'nextFollowUp',
      currentValue: val,
      proposedValue: '',
      reason: `nextFollowUp contains "${val.slice(0, 60)}" — not a valid YYYY-MM-DD date. Enter a valid date or clear it.`,
      sourceSystem: 'jobs',
      sourceLabel: `${job.role} @ ${job.company}`,
      confidence: 'high',
      riskLevel: 'medium',
      urgency: 'critical',
      urgencyReason: 'Date field contains non-date text — follow-up scheduling broken.',
    }));
  }

  // Prospects — nextFollowUp
  const prospects = readLS<Prospect[]>('war-room-prospects-v1') ?? [];
  const closedStatuses = ['Won', 'Lost', 'Not Fit'];
  for (const p of prospects) {
    if (closedStatuses.includes(p.status)) continue;
    const val = (p.nextFollowUp ?? '').trim();
    if (!val || DATE_FORMAT_RE.test(val)) continue;

    const label = `${p.businessName}${p.contactName ? ` (${p.contactName})` : ''}`;
    proposals.push(makeProposal({
      targetSystem: 'rio',
      targetRecordLabel: label,
      targetRecordId: p.id,
      proposedAction: 'correction',
      fieldName: 'nextFollowUp',
      currentValue: val,
      proposedValue: '',
      reason: `nextFollowUp contains "${val.slice(0, 60)}" — not a valid YYYY-MM-DD date. Enter a valid date or clear it.`,
      sourceSystem: 'rio',
      sourceLabel: label,
      confidence: 'high',
      riskLevel: 'medium',
      urgency: 'critical',
      urgencyReason: 'Date field contains non-date text — follow-up pipeline broken.',
    }));
  }
}

// ─── Phase 3.12J Sub-phase 2: fingerprint helpers ────────────────────────────

const SYSTEM_TO_SOURCE_TYPE: Record<string, string> = {
  clients:   'client',
  jobs:      'job',
  rio:       'prospect',
  knowledge: 'knowledge',
  teas:      'teas',
  daily:     'daily-log',
};

function proposalConditionKey(p: BrainUpdateProposal): string {
  switch (p.proposedAction) {
    case 'knowledge-review':       return 'needs-review';
    case 'urgency-update':         return 'blocker-repeated';
    case 'review':                 return 'needs-review';
    case 'fill-field':             return `fill-field:${p.fieldName ?? 'unknown'}`;
    case 'update-field':           return `overdue:${p.fieldName ?? 'unknown'}`;
    case 'correction':             return `correction:${p.fieldName ?? 'unknown'}`;
    case 'create-task-suggestion': return 'create-task-suggestion';
    default:                       return p.proposedAction;
  }
}

function proposalFingerprint(p: BrainUpdateProposal): string {
  const src = SYSTEM_TO_SOURCE_TYPE[p.targetSystem] ?? p.targetSystem;
  const id  = p.targetRecordId ?? '_singleton';
  return `${src}:${id}:${proposalConditionKey(p)}`;
}

// ─── Main scan ────────────────────────────────────────────────────────────────

export function scanBrain(): BrainUpdateProposal[] {
  const proposals: BrainUpdateProposal[] = [];

  try { scanBadDateFields(proposals); } catch { /* */ } // run first — critical urgency
  try { scanClients(proposals); } catch { /* one scanner failing doesn't block others */ }
  try { scanJobs(proposals); } catch { /* */ }
  try { scanKnowledge(proposals); } catch { /* */ }
  try { scanTEAS(proposals); } catch { /* */ }
  try { scanProspects(proposals); } catch { /* */ }
  try { scanDailyBlockers(proposals); } catch { /* */ }

  // Sort by urgency priority: critical > high > medium > low
  const urgencyOrder: Record<BrainUpdateUrgency, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  proposals.sort((a, b) => (urgencyOrder[b.urgency] ?? 1) - (urgencyOrder[a.urgency] ?? 1));

  // Phase 3.12J Sub-phase 2 — attach fingerprints and suppress handled signals
  const ledgerMap = buildLedgerMap();
  return proposals.flatMap(p => {
    const fp   = proposalFingerprint(p);
    const hash = canonicalFieldSnapshotHash(p.fieldName ?? '', p.currentValue);
    if (isSignalSuppressedFromMap(ledgerMap, fp, hash)) return [];
    return [{ ...p, signalFingerprint: fp, sourceSnapshotHash: hash }];
  });
}

// ─── Placeholder detection ────────────────────────────────────────────────────

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^(n\/?a)$/i,
  /^(unknown|tbd|todo|placeholder|none|null|undefined)$/i,
  /^needs?\s+(user\s+)?input$/i,
  /^e\.g\.\s*/i,
  /^\(e\.g\./i,
  /^add\s+(context|info|notes?|detail)/i,
  /^hot\s+lead\s+—/i,
  /^see\s+(notes?|above)/i,
];

/** Returns true for values that must not be written to records without user editing. */
export function isPlaceholderValue(value: string): boolean {
  if (!value.trim()) return true;
  return PLACEHOLDER_PATTERNS.some(p => p.test(value.trim()));
}

// ─── Field type schema ────────────────────────────────────────────────────────

const DATE_FORMAT_RE = /^\d{4}-\d{2}-\d{2}$/;

const FIELD_TYPE_MAP: Record<string, Record<string, 'date' | 'text'>> = {
  clients: {
    nextCheckIn:  'date',
    goal:         'text',
    nextAction:   'text',
    notes:        'text',
    brand:        'text',
    name:         'text',
    offer:        'text',
    lastRecommendation: 'text',
  },
  jobs: {
    nextFollowUp: 'date',
    notes:        'text',
    role:         'text',
    company:      'text',
  },
  rio: {
    nextFollowUp: 'date',
    notes:        'text',
    businessName: 'text',
    painPoint:    'text',
  },
};

/** Returns the expected type for a system/field combination, or 'unknown' if not mapped. */
export function getFieldType(targetSystem: string, fieldName: string): 'date' | 'text' | 'unknown' {
  return FIELD_TYPE_MAP[targetSystem]?.[fieldName] ?? 'unknown';
}

export interface FieldValidationResult {
  valid: boolean;
  reason: string;
  expectedFormat?: string;
}

/**
 * Validates the editableProposedValue against the field's expected type.
 * Date fields require YYYY-MM-DD. Text fields accept any non-placeholder string.
 */
export function validateProposalValue(proposal: BrainUpdateProposal): FieldValidationResult {
  const { targetSystem, fieldName, editableProposedValue } = proposal;
  if (!fieldName) return { valid: true, reason: '' };

  const fieldType = getFieldType(targetSystem, fieldName);
  if (fieldType === 'unknown') return { valid: true, reason: '' }; // not mapped — don't block

  const value = editableProposedValue.trim();

  if (fieldType === 'date') {
    if (!value) return { valid: false, reason: 'Date field requires a value.', expectedFormat: 'YYYY-MM-DD' };

    if (!DATE_FORMAT_RE.test(value)) {
      const hint = value.length > 40 ? `"${value.slice(0, 40)}…"` : `"${value}"`;
      return {
        valid: false,
        reason: `Date field requires YYYY-MM-DD format. ${hint} is not a valid date.`,
        expectedFormat: 'YYYY-MM-DD',
      };
    }

    const d = new Date(value);
    if (isNaN(d.getTime())) {
      return {
        valid: false,
        reason: `"${value}" is not a valid calendar date.`,
        expectedFormat: 'YYYY-MM-DD',
      };
    }

    return { valid: true, reason: '' };
  }

  // Text fields: structural validity handled elsewhere (isPlaceholderValue)
  return { valid: true, reason: '' };
}

/** Safe-apply check — use before writing any fill-field/update-field/correction. */
export function canApplyProposal(proposal: BrainUpdateProposal): { safe: boolean; reason: string } {
  const isWriteAction = proposal.proposedAction === 'fill-field'
    || proposal.proposedAction === 'update-field'
    || proposal.proposedAction === 'correction';
  if (!isWriteAction) return { safe: true, reason: '' };
  if (isPlaceholderValue(proposal.editableProposedValue)) {
    const display = proposal.editableProposedValue.trim().slice(0, 40) || '(empty)';
    return {
      safe: false,
      reason: `Value "${display}" is a placeholder. Edit to a real value before applying.`,
    };
  }
  const typeCheck = validateProposalValue(proposal);
  if (!typeCheck.valid) return { safe: false, reason: typeCheck.reason };
  return { safe: true, reason: '' };
}

// ─── Correction proposals ─────────────────────────────────────────────────────

/** Create a new pending correction proposal targeting the same field as an applied one. */
export function createCorrectionProposal(
  original: BrainUpdateProposal,
  correctedValue = '',
): BrainUpdateProposal {
  const n = now();
  return {
    id: uid(),
    targetSystem: original.targetSystem,
    targetRecordLabel: original.targetRecordLabel,
    targetRecordId: original.targetRecordId,
    proposedAction: 'correction',
    fieldName: original.fieldName,
    currentValue: `Applied value: "${original.editableProposedValue.slice(0, 60)}" (Brain Update id: …${original.id.slice(-6)})`,
    proposedValue: correctedValue,
    originalProposedValue: correctedValue,
    editableProposedValue: correctedValue,
    reason: `Correction requested after applied Brain Update. Original applied value was: "${original.editableProposedValue.slice(0, 80)}".`,
    sourceSystem: 'brain-update-correction',
    sourceLabel: `Correction: ${original.targetRecordLabel}`,
    confidence: correctedValue.trim() ? 'high' : 'low',
    riskLevel: 'medium',
    urgency: 'high',
    urgencyReason: 'User-initiated correction of a previously applied update.',
    createdAt: n,
    updatedAt: n,
    status: 'pending',
    userEdited: !!correctedValue.trim(),
  };
}

// ─── Context extraction ───────────────────────────────────────────────────────

export interface ExtractResult {
  extractedValue: string;
  confidence: BrainUpdateConfidence;
  sources: string[];
  note: string;
}

const NO_EXTRACT: ExtractResult = {
  extractedValue: '',
  confidence: 'low',
  sources: [],
  note: 'Not enough context to infer safely. Edit manually.',
};

function extractClientContext(proposal: BrainUpdateProposal): ExtractResult {
  const clients = readLS<Client[]>('war-room-clients-v1') ?? [];
  const client = clients.find(c => c.id === proposal.targetRecordId);
  if (!client) return NO_EXTRACT;

  const brand = (client.brand?.trim() || client.name?.trim() || 'this client');
  const sources: string[] = [];

  if (proposal.fieldName === 'goal') {
    if (client.offer?.trim()) {
      sources.push('offer field');
      return {
        extractedValue: `Promote ${client.offer.trim()} and grow sales/visibility for ${brand}`,
        confidence: 'medium',
        sources,
        note: 'Extracted from offer field. Edit to match the actual campaign objective.',
      };
    }
    if (client.notes?.trim()) {
      sources.push('client notes');
      const firstLine = client.notes.trim().split(/[\n.;]/)[0]?.trim() ?? '';
      if (firstLine.length > 20) {
        return {
          extractedValue: `Grow online presence for ${brand} — ${firstLine.slice(0, 100)}`,
          confidence: 'low',
          sources,
          note: 'Extracted from notes (first line). Low confidence — edit to be specific.',
        };
      }
    }
    sources.push('brand name only');
    return {
      extractedValue: `Grow awareness and drive sales for ${brand}`,
      confidence: 'low',
      sources,
      note: 'Generic suggestion — only brand name available. Edit to match actual goal.',
    };
  }

  if (proposal.fieldName === 'nextAction') {
    sources.push('client status');
    const statusMap: Record<string, string> = {
      Active: `Send weekly campaign update to ${brand}`,
      Lead:   `Follow up with ${brand} to qualify and propose services`,
      Paused: `Check in with ${brand} about restarting campaign`,
    };
    const suggestion = statusMap[client.status ?? ''] ?? `Review account and reach out to ${brand}`;
    return {
      extractedValue: suggestion,
      confidence: 'medium',
      sources,
      note: 'Based on client status. Edit to match the actual next step.',
    };
  }

  return NO_EXTRACT;
}

function extractJobContext(proposal: BrainUpdateProposal): ExtractResult {
  const jobs = readLS<JobApplication[]>('war-room-jobs-v1') ?? [];
  const job = jobs.find(j => j.id === proposal.targetRecordId);
  if (!job) return NO_EXTRACT;

  if (proposal.fieldName === 'nextFollowUp') {
    // Suggest a follow-up date 3 days from today
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return {
      extractedValue: d.toISOString().slice(0, 10),
      confidence: 'medium',
      sources: ['today\'s date + 3 days'],
      note: 'Suggested follow-up 3 days out. Edit to a specific date.',
    };
  }

  if (proposal.fieldName === 'notes') {
    const parts: string[] = [];
    if (job.role) parts.push(`Role: ${job.role}`);
    if (job.company) parts.push(`Company: ${job.company}`);
    if (job.status) parts.push(`Status: ${job.status}`);
    if (parts.length > 0) {
      return {
        extractedValue: parts.join(' | '),
        confidence: 'low',
        sources: ['job record fields'],
        note: 'Auto-populated from existing fields. Edit to add real context.',
      };
    }
  }

  return NO_EXTRACT;
}

function extractProspectContext(proposal: BrainUpdateProposal): ExtractResult {
  const prospects = readLS<Prospect[]>('war-room-prospects-v1') ?? [];
  const p = prospects.find(x => x.id === proposal.targetRecordId);
  if (!p) return NO_EXTRACT;

  if (proposal.fieldName === 'nextFollowUp') {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return {
      extractedValue: d.toISOString().slice(0, 10),
      confidence: 'medium',
      sources: ['today\'s date + 3 days'],
      note: 'Suggested follow-up 3 days out. Edit to a specific date.',
    };
  }

  return NO_EXTRACT;
}

/** Deterministic local extraction — no API, no hallucination, low-confidence fallback. */
export function extractContextForProposal(proposal: BrainUpdateProposal): ExtractResult {
  try {
    if (proposal.targetSystem === 'clients') return extractClientContext(proposal);
    if (proposal.targetSystem === 'jobs') return extractJobContext(proposal);
    if (proposal.targetSystem === 'rio') return extractProspectContext(proposal);
  } catch { /* */ }
  return NO_EXTRACT;
}

// ─── Apply: safe writes only ──────────────────────────────────────────────────

function applyClientField(proposal: BrainUpdateProposal): boolean {
  const clients = readLS<Client[]>('war-room-clients-v1');
  if (!clients || !proposal.targetRecordId) return false;

  const idx = clients.findIndex(c => c.id === proposal.targetRecordId);
  if (idx < 0) return false;

  const field = proposal.fieldName as keyof Client;
  const current = clients[idx][field];

  // fill-field: only write if blank
  if (proposal.proposedAction === 'fill-field' && current && String(current).trim()) {
    return false; // field is no longer empty — skip
  }

  const value = proposal.editableProposedValue.trim();
  if (!value || isPlaceholderValue(value)) return false; // block empty and placeholder values

  (clients[idx] as unknown as Record<string, unknown>)[field as string] = value;
  (clients[idx] as unknown as Record<string, unknown>)['updatedAt'] = now();
  writeLS('war-room-clients-v1', clients);
  return true;
}

function applyJobField(proposal: BrainUpdateProposal): boolean {
  const jobs = readLS<JobApplication[]>('war-room-jobs-v1');
  if (!jobs || !proposal.targetRecordId) return false;

  const idx = jobs.findIndex(j => j.id === proposal.targetRecordId);
  if (idx < 0) return false;

  const field = proposal.fieldName as keyof JobApplication;
  const current = jobs[idx][field];

  if (proposal.proposedAction === 'fill-field' && current && String(current).trim()) return false;

  const value = proposal.editableProposedValue.trim();
  if (!value || isPlaceholderValue(value)) return false;

  (jobs[idx] as unknown as Record<string, unknown>)[field as string] = value;
  (jobs[idx] as unknown as Record<string, unknown>)['updatedAt'] = now();
  writeLS('war-room-jobs-v1', jobs);
  return true;
}

function applyProspectField(proposal: BrainUpdateProposal): boolean {
  const prospects = readLS<Prospect[]>('war-room-prospects-v1');
  if (!prospects || !proposal.targetRecordId) return false;

  const idx = prospects.findIndex(p => p.id === proposal.targetRecordId);
  if (idx < 0) return false;

  const field = proposal.fieldName as keyof Prospect;
  const current = prospects[idx][field];

  if (proposal.proposedAction === 'fill-field' && current && String(current).trim()) return false;

  const value = proposal.editableProposedValue.trim();
  if (!value || isPlaceholderValue(value)) return false;

  (prospects[idx] as unknown as Record<string, unknown>)[field as string] = value;
  (prospects[idx] as unknown as Record<string, unknown>)['updatedAt'] = now();
  writeLS('war-room-prospects-v1', prospects);
  return true;
}

function applyKnowledgeReview(proposal: BrainUpdateProposal): boolean {
  if (!proposal.targetRecordId) return false;
  const item = getKnowledge().find(k => k.id === proposal.targetRecordId);
  if (!item) return false;
  saveKnowledgeItem({ ...item, verifiedStatus: 'Needs Review', updatedAt: now() });
  return true;
}

export function applyProposal(proposal: BrainUpdateProposal): boolean {
  if (proposal.status !== 'accepted') return false;

  switch (proposal.proposedAction) {
    case 'fill-field':
    case 'update-field':
    case 'correction': {
      // Block placeholder values at the gate — belt-and-suspenders over per-function checks
      if (!canApplyProposal(proposal).safe) return false;
      if (proposal.targetSystem === 'clients') return applyClientField(proposal);
      if (proposal.targetSystem === 'jobs') return applyJobField(proposal);
      if (proposal.targetSystem === 'rio') return applyProspectField(proposal);
      return false; // other systems: no auto-write
    }
    case 'knowledge-review':
      return applyKnowledgeReview(proposal);

    case 'urgency-update':
    case 'review':
    case 'create-task-suggestion':
      return true; // stored in brain-updates store — status update is the "apply"

    default:
      return false;
  }
}

export function applyAcceptedProposals(proposals: BrainUpdateProposal[]): {
  applied: number;
  skipped: number;
  updatedProposals: BrainUpdateProposal[];
} {
  let applied = 0;
  let skipped = 0;
  const updated = proposals.map(p => {
    if (p.status !== 'accepted') return p;
    const success = applyProposal(p);
    if (success) {
      applied++;
      // Phase 3.12J-Core: write resolution ledger entry after successful apply.
      // Only for proposals that carry a fingerprint (sourced from a Phase 3.12J scan).
      if (p.signalFingerprint && p.sourceSnapshotHash) {
        resolveSignal({
          fingerprint:         p.signalFingerprint,
          sourceSnapshotHash:  p.sourceSnapshotHash,
          status:              'applied-resolved',
          suppressMode:        'until-source-changes',
          proposalId:          p.id,
          destination:         'brain-update',
          reason:              `Applied via Brain Update: ${p.targetRecordLabel}`,
        });
      }
      return { ...p, status: 'applied' as BrainUpdateStatus, updatedAt: now() };
    } else {
      skipped++;
      // Write-failed entry so the signal resurfaces on next scan.
      // applied-write-failed is never suppressed by isSignalSuppressedFromMap.
      if (p.signalFingerprint && p.sourceSnapshotHash) {
        resolveSignal({
          fingerprint:        p.signalFingerprint,
          sourceSnapshotHash: p.sourceSnapshotHash,
          status:             'applied-write-failed',
          suppressMode:       'until-source-changes',
          proposalId:         p.id,
          warningMessage:     `Apply ran but field did not change: ${p.fieldName ?? p.proposedAction}`,
        });
      }
      return p;
    }
  });
  return { applied, skipped, updatedProposals: updated };
}

// ─── Quick stats for Jarvis / BrainHealthPanel ────────────────────────────────

export interface BrainUpdateStats {
  lastScanAt: string | null;
  pending: number;
  accepted: number;
  applied: number;
  rejected: number;
  critical: number;
  high: number;
  totalProposals: number;
  needsCorrection: number; // applied proposals flagged as needing correction
}

export function getBrainUpdateStats(): BrainUpdateStats {
  const store = getBrainUpdates();
  if (!store) return { lastScanAt: null, pending: 0, accepted: 0, applied: 0, rejected: 0, critical: 0, high: 0, totalProposals: 0, needsCorrection: 0 };

  const ps = store.proposals;
  const appliedProposals = ps.filter(p => p.status === 'applied');
  return {
    lastScanAt: store.lastScanAt,
    pending: ps.filter(p => p.status === 'pending' || p.status === 'edited').length,
    accepted: ps.filter(p => p.status === 'accepted').length,
    applied: appliedProposals.length,
    rejected: ps.filter(p => p.status === 'rejected').length,
    critical: ps.filter(p => p.urgency === 'critical' && p.status !== 'rejected' && p.status !== 'applied').length,
    high: ps.filter(p => p.urgency === 'high' && p.status !== 'rejected' && p.status !== 'applied').length,
    totalProposals: ps.length,
    // applied proposals where a correction proposal (pending/edited) exists for the same record/field
    needsCorrection: ps.filter(p =>
      p.status === 'pending' && p.proposedAction === 'correction'
    ).length,
  };
}
