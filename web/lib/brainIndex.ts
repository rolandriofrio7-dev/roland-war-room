/**
 * Brain Index
 * -----------
 * Unified read-only index layer across all War Room systems.
 *
 * Provides cross-system attention items, stale data detection,
 * trust scoring, and ranked priorities for Jarvis commands.
 *
 * NEVER writes to localStorage. NEVER mutates source data.
 * Pure utility — no React, no hooks. All reads are static.
 *
 * Pipeline: localStorage reads → normalize → score → BrainIndexItem[]
 */

import type { Task, Client, JobApplication, AdCampaign, Priority } from './types';
import type { AdSet, Creative, MetricUpdate } from './adsCampaignTypes';
import type { KnowledgeItem } from './knowledgeStore';
import type { Prospect } from './prospectsStore';
import type { RioIntake } from './rioIntakeStore';
import type { Opportunity } from './opportunitiesStore';
import type { AgentResponse } from './agentTypes';
import type { TEASData } from './teasTypes';
import type { CalendarEvent } from './calendarStore';
import type { DailyLog } from './dailyTypes';
import { scoreKnowledgeItem } from './knowledgeHealth';
import { scoreExpertReasoning } from './expertReasoning';
import { getLatestSnapshot } from './adsCampaignStore';

// ─── Types ────────────────────────────────────────────────────────────────────

export type BrainSourceType =
  | 'task' | 'calendar-event' | 'daily-log'
  | 'knowledge-rule' | 'ai-response'
  | 'ad-campaign' | 'ad-set' | 'creative'
  | 'client' | 'prospect' | 'opportunity' | 'intake'
  | 'teas-lesson' | 'teas-task' | 'job';

export type BrainSystem =
  | 'tasks' | 'calendar' | 'daily'
  | 'knowledge' | 'responses'
  | 'ads' | 'clients' | 'rio' | 'teas' | 'jobs';

export type BrainFreshness = 'fresh' | 'recent' | 'stale' | 'unknown';
export type BrainTrust = 'high' | 'medium' | 'low';
export type BrainConfidence = 'high' | 'medium' | 'low';

export interface BrainIndexItem {
  id: string;
  title: string;
  sourceType: BrainSourceType;
  sourceId: string;
  system: BrainSystem;
  status: string;
  priority: Priority;
  freshness: BrainFreshness;
  trustLevel: BrainTrust;
  confidence: BrainConfidence;
  needsAction: boolean;
  canGuideJarvis: boolean;
  reason?: string;
  route?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BrainSystemSummary {
  system: BrainSystem;
  label: string;
  total: number;
  needsAction: number;
  stale: number;
  unsafe: number;
  freshness: BrainFreshness;
  topIssue?: string;
}

export interface BrainSummary {
  totalItems: number;
  needsActionCount: number;
  staleCount: number;
  unsafeCount: number;
  systems: BrainSystemSummary[];
  buildTime: string;
}

// ─── Freshness helpers ────────────────────────────────────────────────────────

function daysSince(iso?: string): number | null {
  if (!iso) return null;
  try {
    const ms = Date.now() - new Date(iso).getTime();
    return Math.floor(ms / 86_400_000);
  } catch { return null; }
}

function scoreFreshness(iso?: string): BrainFreshness {
  const d = daysSince(iso);
  if (d === null) return 'unknown';
  if (d <= 7)  return 'fresh';
  if (d <= 30) return 'recent';
  return 'stale';
}

// ─── Safe localStorage readers ────────────────────────────────────────────────

function readLS<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}

function readTasks(): Task[]                { return readLS<Task[]>('war-room-v1', []); }
function readClients(): Client[]            { return readLS<Client[]>('war-room-clients-v1', []); }
function readJobs(): JobApplication[]       { return readLS<JobApplication[]>('war-room-jobs-v1', []); }
function readAdCampaigns(): AdCampaign[]    { return readLS<AdCampaign[]>('war-room-ads-v1', []); }
function readResponses(): AgentResponse[]   { return readLS<AgentResponse[]>('war-room-responses-v1', []); }
function readCalendarEvents(): CalendarEvent[] { return readLS<CalendarEvent[]>('war-room-calendar-v1', []); }
function readDailyLogs(): DailyLog[]        { return readLS<DailyLog[]>('war-room-daily-v1', []); }
function readTEAS(): TEASData | null        { return readLS<TEASData | null>('war-room-teas-v1', null); }
function readKnowledge(): KnowledgeItem[]   {
  try {
    const { getKnowledge } = require('./knowledgeStore') as { getKnowledge: () => KnowledgeItem[] };
    return getKnowledge();
  } catch { return []; }
}
function readProspects(): Prospect[]        {
  try {
    const { getProspects } = require('./prospectsStore') as { getProspects: () => Prospect[] };
    return getProspects();
  } catch { return []; }
}
function readIntakes(): RioIntake[]         {
  try {
    const { getIntakes } = require('./rioIntakeStore') as { getIntakes: () => RioIntake[] };
    return getIntakes();
  } catch { return []; }
}
function readOpportunities(): Opportunity[] {
  try {
    const { getOpportunities } = require('./opportunitiesStore') as { getOpportunities: () => Opportunity[] };
    return getOpportunities();
  } catch { return []; }
}
function readAdsStructure(): { adSets: AdSet[]; creatives: Creative[] } {
  try {
    const raw = readLS<{ adSets?: AdSet[]; creatives?: Creative[] }>('war-room-ads-structure-v1', {});
    return { adSets: raw.adSets ?? [], creatives: raw.creatives ?? [] };
  } catch { return { adSets: [], creatives: [] }; }
}

// ─── Today helper ─────────────────────────────────────────────────────────────

function todayStr(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
}

// ─── Per-system indexers ──────────────────────────────────────────────────────

function indexTasks(): BrainIndexItem[] {
  const today = todayStr();
  return readTasks().map(t => {
    const isOverdue = !t.done && !t.scheduledDate && t.dueDate === 'today';
    const isScheduledOverdue = !t.done && t.scheduledDate && t.scheduledDate < today;
    const needsAction = !t.done && (
      t.priority === 'high' ||
      t.dueDate === 'today' ||
      isOverdue ||
      !!isScheduledOverdue ||
      t.section === 'blockers'
    );
    return {
      id: `task-${t.id}`,
      title: t.text,
      sourceType: 'task' as BrainSourceType,
      sourceId: t.id,
      system: 'tasks' as BrainSystem,
      status: t.done ? 'done' : t.dueDate,
      priority: t.priority,
      freshness: scoreFreshness(t.createdAt),
      trustLevel: 'high' as BrainTrust,
      confidence: 'high' as BrainConfidence,
      needsAction,
      canGuideJarvis: true,
      reason: needsAction
        ? (t.section === 'blockers' ? 'Active blocker' : isOverdue || isScheduledOverdue ? 'Overdue' : 'High priority or due today')
        : undefined,
      route: '/',
      createdAt: t.createdAt,
    };
  });
}

function indexCalendar(): BrainIndexItem[] {
  const today = todayStr();
  return readCalendarEvents().filter(e => !e.completed).map(e => ({
    id: `cal-${e.id}`,
    title: e.title,
    sourceType: 'calendar-event' as BrainSourceType,
    sourceId: e.id,
    system: 'calendar' as BrainSystem,
    status: e.date < today ? 'overdue' : e.date === today ? 'today' : 'upcoming',
    priority: (e.priority ?? 'medium') as Priority,
    freshness: scoreFreshness(e.createdAt),
    trustLevel: 'high' as BrainTrust,
    confidence: 'high' as BrainConfidence,
    needsAction: e.date <= today,
    canGuideJarvis: true,
    reason: e.date < today ? 'Past-due calendar event' : e.date === today ? 'Due today' : undefined,
    route: '/daily',
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  }));
}

function indexDailyLogs(): BrainIndexItem[] {
  const today = todayStr();
  return readDailyLogs()
    .filter(l => l.date >= today)  // Only today and future logs in the index
    .map(l => ({
      id: `log-${l.id}`,
      title: `Daily Log — ${l.date}`,
      sourceType: 'daily-log' as BrainSourceType,
      sourceId: l.id,
      system: 'daily' as BrainSystem,
      status: l.dayEnded ? 'reviewed' : l.dayStarted ? 'active' : 'not-started',
      priority: 'medium' as Priority,
      freshness: scoreFreshness(l.createdAt),
      trustLevel: 'high' as BrainTrust,
      confidence: 'high' as BrainConfidence,
      needsAction: l.date === today && !l.dayStarted,
      canGuideJarvis: true,
      reason: l.date === today && !l.dayStarted ? 'Today\'s log not started' : undefined,
      route: '/daily',
      createdAt: l.createdAt,
    }));
}

function indexKnowledge(): BrainIndexItem[] {
  const items = readKnowledge();
  return items.filter(k => !k.archived).map(k => {
    let healthStatus: string;
    let canGuide = true;
    let trust: BrainTrust = 'medium';
    let confidence: BrainConfidence = 'medium';
    let reason: string | undefined;

    try {
      const health = scoreKnowledgeItem(k, items);
      const expert = scoreExpertReasoning(k);

      const isRisky = expert.expertStatus === 'risky' || expert.accuracyRisk === 'high';
      const isWeak = health.status === 'weak' || health.status === 'cleanup';
      const isOutdated = k.verifiedStatus === 'Outdated';
      const isNeedsReview = k.verifiedStatus === 'Needs Review';

      canGuide = !isRisky && !isOutdated && k.confidence !== 'Low';
      healthStatus = health.status;

      if (isRisky)     { trust = 'low'; confidence = 'low'; reason = 'Expert check: risky or too-absolute'; }
      else if (isWeak) { trust = 'low'; reason = 'Knowledge health: weak or needs cleanup'; }
      else if (isOutdated) { trust = 'low'; reason = 'Marked as outdated'; }
      else if (isNeedsReview) { trust = 'medium'; reason = 'Needs review'; }
      else if (k.confidence === 'High') { trust = 'high'; confidence = 'high'; }
      else if (k.confidence === 'Low')  { trust = 'low'; confidence = 'low'; }

    } catch {
      healthStatus = 'unknown';
      canGuide = k.confidence !== 'Low' && k.verifiedStatus !== 'Outdated';
    }

    const needsAction = !canGuide || k.verifiedStatus === 'Needs Review' || k.verifiedStatus === 'Outdated';

    return {
      id: `know-${k.id}`,
      title: k.summary.slice(0, 80) + (k.summary.length > 80 ? '…' : ''),
      sourceType: 'knowledge-rule' as BrainSourceType,
      sourceId: k.id,
      system: 'knowledge' as BrainSystem,
      status: healthStatus,
      priority: trust === 'low' ? 'high' : trust === 'medium' ? 'medium' : 'low',
      freshness: scoreFreshness(k.updatedAt ?? k.createdAt),
      trustLevel: trust,
      confidence,
      needsAction,
      canGuideJarvis: canGuide,
      reason,
      route: '/knowledge',
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
    };
  });
}

function indexResponses(): BrainIndexItem[] {
  return readResponses()
    .filter(r => r.status !== 'Archived')
    .slice(0, 20) // Only recent responses matter
    .map(r => {
      const openItems = r.actionItems?.filter(a => !a.done) ?? [];
      return {
        id: `resp-${r.id}`,
        title: `${r.agentName}: ${r.question.slice(0, 60)}${r.question.length > 60 ? '…' : ''}`,
        sourceType: 'ai-response' as BrainSourceType,
        sourceId: r.id,
        system: 'responses' as BrainSystem,
        status: r.status,
        priority: openItems.length > 0 ? 'medium' : 'low',
        freshness: scoreFreshness(r.createdAt),
        trustLevel: 'medium' as BrainTrust,
        confidence: 'medium' as BrainConfidence,
        needsAction: openItems.length > 0 && r.status === 'In Progress',
        canGuideJarvis: true,
        reason: openItems.length > 0 ? `${openItems.length} open action item${openItems.length !== 1 ? 's' : ''}` : undefined,
        route: '/responses',
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    });
}

function indexAds(): BrainIndexItem[] {
  const campaigns = readAdCampaigns();
  const { adSets, creatives } = readAdsStructure();
  const items: BrainIndexItem[] = [];

  for (const c of campaigns) {
    const recNeedsAction = c.recommendation === 'Kill' || c.recommendation === 'Scale' || c.recommendation === 'Needs more data';
    const trust: BrainTrust = c.dataQuality === 'Strong' ? 'high' : c.dataQuality === 'Limited' ? 'medium' : 'low';
    const confidence: BrainConfidence = c.dataQuality === 'Strong' ? 'high' : c.dataQuality === 'Limited' ? 'medium' : 'low';

    let latestSnap: MetricUpdate | null = null;
    try { latestSnap = getLatestSnapshot(c.id); } catch { /* no snapshot */ }

    items.push({
      id: `camp-${c.id}`,
      title: c.campaignName || c.clientName,
      sourceType: 'ad-campaign' as BrainSourceType,
      sourceId: c.id,
      system: 'ads' as BrainSystem,
      status: c.recommendation ?? 'No recommendation',
      priority: c.recommendation === 'Kill' ? 'high' : c.recommendation === 'Scale' ? 'high' : 'medium',
      freshness: scoreFreshness(latestSnap?.createdAt ?? c.updatedAt),
      trustLevel: trust,
      confidence,
      needsAction: recNeedsAction,
      canGuideJarvis: trust !== 'low',
      reason: recNeedsAction ? `Recommendation: ${c.recommendation}` : undefined,
      route: '/ads',
      updatedAt: c.updatedAt,
    });
  }

  for (const s of adSets) {
    // AdSet has no dataConfidence — derive trust from status
    const trust: BrainTrust = (s.status === 'winner' || s.status === 'active') ? 'high' : s.status === 'testing' ? 'medium' : 'low';
    const actionStatuses = ['winner', 'loser'];
    items.push({
      id: `adset-${s.id}`,
      title: s.name,
      sourceType: 'ad-set' as BrainSourceType,
      sourceId: s.id,
      system: 'ads' as BrainSystem,
      status: s.status,
      priority: s.status === 'winner' || s.status === 'loser' ? 'high' : 'medium',
      freshness: scoreFreshness(s.updatedAt),
      trustLevel: trust,
      confidence: trust,
      needsAction: actionStatuses.includes(s.status),
      canGuideJarvis: trust !== 'low',
      reason: actionStatuses.includes(s.status) ? `Ad set status: ${s.status}` : undefined,
      route: '/ads',
      updatedAt: s.updatedAt,
    });
  }

  for (const cr of creatives) {
    const actionStatuses = ['winner', 'loser'];
    items.push({
      id: `creative-${cr.id}`,
      title: cr.name,
      sourceType: 'creative' as BrainSourceType,
      sourceId: cr.id,
      system: 'ads' as BrainSystem,
      status: cr.status,
      priority: cr.status === 'winner' || cr.status === 'loser' ? 'high' : 'medium',
      freshness: scoreFreshness(cr.updatedAt),
      trustLevel: 'medium' as BrainTrust,
      confidence: 'medium' as BrainConfidence,
      needsAction: actionStatuses.includes(cr.status),
      canGuideJarvis: true,
      reason: actionStatuses.includes(cr.status) ? `Creative status: ${cr.status}` : undefined,
      route: '/ads',
      updatedAt: cr.updatedAt,
    });
  }

  return items;
}

function indexClients(): BrainIndexItem[] {
  const today = todayStr();
  return readClients().map(c => {
    const isWaiting = c.status === 'Waiting on client';
    const isPaused = c.status === 'Paused';
    const checkInOverdue = c.nextCheckIn && c.nextCheckIn < today;
    const needsAction = c.status === 'Active' && (checkInOverdue || !!c.nextAction) || isWaiting;
    return {
      id: `client-${c.id}`,
      title: `${c.name} — ${c.brand}`,
      sourceType: 'client' as BrainSourceType,
      sourceId: c.id,
      system: 'clients' as BrainSystem,
      status: c.status,
      priority: c.priority,
      freshness: scoreFreshness(c.updatedAt),
      trustLevel: 'high' as BrainTrust,
      confidence: 'high' as BrainConfidence,
      needsAction,
      canGuideJarvis: true,
      reason: isWaiting ? 'Waiting on client response' : checkInOverdue ? 'Check-in overdue' : c.nextAction ? 'Has open next action' : undefined,
      route: '/clients',
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  });
}

function indexRIO(): BrainIndexItem[] {
  const today = todayStr();
  const items: BrainIndexItem[] = [];

  for (const p of readProspects()) {
    if (['Won', 'Lost', 'Not Fit'].includes(p.status)) continue;
    const followUpDue = p.nextFollowUp && p.nextFollowUp <= today;
    items.push({
      id: `prospect-${p.id}`,
      title: p.businessName,
      sourceType: 'prospect' as BrainSourceType,
      sourceId: p.id,
      system: 'rio' as BrainSystem,
      status: p.status,
      priority: p.priority,
      freshness: scoreFreshness(p.nextFollowUp ?? undefined),
      trustLevel: 'high' as BrainTrust,
      confidence: 'high' as BrainConfidence,
      needsAction: !!followUpDue || p.status === 'Outreach Ready' || p.priority === 'high',
      canGuideJarvis: true,
      reason: followUpDue ? `Follow-up due ${p.nextFollowUp}` : p.status === 'Outreach Ready' ? 'Ready for outreach' : undefined,
      route: '/rio',
    });
  }

  for (const intake of readIntakes()) {
    items.push({
      id: `intake-${intake.id}`,
      title: intake.businessName,
      sourceType: 'intake' as BrainSourceType,
      sourceId: intake.id,
      system: 'rio' as BrainSystem,
      status: intake.fitScore,
      priority: intake.fitScore === 'High' ? 'high' : intake.fitScore === 'Medium' ? 'medium' : 'low',
      freshness: scoreFreshness(intake.createdAt),
      trustLevel: 'medium' as BrainTrust,
      confidence: 'medium' as BrainConfidence,
      needsAction: intake.fitScore !== 'Low',
      canGuideJarvis: true,
      reason: intake.fitScore !== 'Low' ? `Intake fit score: ${intake.fitScore}` : undefined,
      route: '/rio',
      createdAt: intake.createdAt,
    });
  }

  for (const opp of readOpportunities()) {
    if (['Won', 'Lost'].includes(opp.status)) continue;
    items.push({
      id: `opp-${opp.id}`,
      title: `${opp.name} — ${opp.business}`,
      sourceType: 'opportunity' as BrainSourceType,
      sourceId: opp.id,
      system: 'rio' as BrainSystem,
      status: opp.status,
      priority: 'medium' as Priority,
      freshness: scoreFreshness(opp.createdAt),
      trustLevel: 'medium' as BrainTrust,
      confidence: 'medium' as BrainConfidence,
      needsAction: opp.status === 'Found' || opp.status === 'Qualified' || opp.status === 'Outreach Ready',
      canGuideJarvis: true,
      reason: opp.status === 'Found' ? 'New opportunity not yet acted on' : opp.status === 'Outreach Ready' ? 'Ready for outreach' : undefined,
      route: '/rio',
    });
  }

  return items;
}

function indexTEAS(): BrainIndexItem[] {
  const teas = readTEAS();
  if (!teas) return [];
  const items: BrainIndexItem[] = [];

  for (const lesson of teas.lessons) {
    const needsAction = lesson.status !== 'mastered' && (lesson.isWeak || lesson.confidence === 'low');
    items.push({
      id: `teas-lesson-${lesson.id}`,
      title: lesson.title,
      sourceType: 'teas-lesson' as BrainSourceType,
      sourceId: lesson.id,
      system: 'teas' as BrainSystem,
      status: lesson.status,
      priority: lesson.isWeak ? 'high' : lesson.confidence === 'low' ? 'medium' : 'low',
      freshness: scoreFreshness(lesson.lastReviewed),
      trustLevel: 'high' as BrainTrust,
      confidence: lesson.confidence as BrainConfidence,
      needsAction,
      canGuideJarvis: false,  // TEAS lessons guide study, not Jarvis recommendations
      reason: needsAction ? (lesson.isWeak ? 'Marked weak' : 'Low confidence') : undefined,
      route: '/teas',
    });
  }

  for (const st of teas.studyTasks) {
    if (st.done) continue;
    items.push({
      id: `teas-task-${st.id}`,
      title: st.text,
      sourceType: 'teas-task' as BrainSourceType,
      sourceId: st.id,
      system: 'teas' as BrainSystem,
      status: 'pending',
      priority: st.scheduledFor === 'today' ? 'high' : 'medium',
      freshness: scoreFreshness(st.createdAt),
      trustLevel: 'high' as BrainTrust,
      confidence: 'high' as BrainConfidence,
      needsAction: st.scheduledFor === 'today',
      canGuideJarvis: false,
      reason: st.scheduledFor === 'today' ? 'TEAS study task due today' : undefined,
      route: '/teas',
      createdAt: st.createdAt,
    });
  }

  return items;
}

function indexJobs(): BrainIndexItem[] {
  const today = todayStr();
  return readJobs().map(j => {
    const needsFollowUp = j.status === 'Follow-up needed' || (j.nextFollowUp && j.nextFollowUp <= today && j.status !== 'Rejected' && j.status !== 'Offer');
    return {
      id: `job-${j.id}`,
      title: `${j.role} @ ${j.company}`,
      sourceType: 'job' as BrainSourceType,
      sourceId: j.id,
      system: 'jobs' as BrainSystem,
      status: j.status,
      priority: j.priority,
      freshness: scoreFreshness(j.updatedAt),
      trustLevel: 'high' as BrainTrust,
      confidence: 'high' as BrainConfidence,
      needsAction: !!needsFollowUp || j.isHotLead || j.status === 'Interview scheduled',
      canGuideJarvis: true,
      reason: needsFollowUp ? 'Follow-up needed' : j.isHotLead ? 'Hot lead' : j.status === 'Interview scheduled' ? 'Interview scheduled' : undefined,
      route: '/jobs',
      createdAt: j.createdAt,
      updatedAt: j.updatedAt,
    };
  });
}

// ─── Main build function ──────────────────────────────────────────────────────

/** Build the full unified brain index from all systems. Computed on-demand. */
export function buildBrainIndex(): BrainIndexItem[] {
  return [
    ...indexTasks(),
    ...indexCalendar(),
    ...indexDailyLogs(),
    ...indexKnowledge(),
    ...indexResponses(),
    ...indexAds(),
    ...indexClients(),
    ...indexRIO(),
    ...indexTEAS(),
    ...indexJobs(),
  ];
}

// ─── Filtered views ───────────────────────────────────────────────────────────

const PRIORITY_RANK: Record<Priority, number> = { high: 3, medium: 2, low: 1 };
const SYSTEM_RANK: Record<BrainSystem, number> = {
  tasks: 10, teas: 9, jobs: 8, clients: 7, ads: 6, rio: 5,
  knowledge: 4, calendar: 3, responses: 2, daily: 1,
};

function byUrgency(a: BrainIndexItem, b: BrainIndexItem): number {
  const pa = PRIORITY_RANK[a.priority] + SYSTEM_RANK[a.system];
  const pb = PRIORITY_RANK[b.priority] + SYSTEM_RANK[b.system];
  return pb - pa;
}

/** Cross-system items that need action right now. Excludes done tasks. */
export function getBrainAttentionItems(): BrainIndexItem[] {
  return buildBrainIndex()
    .filter(i => i.needsAction)
    .sort(byUrgency);
}

/** Items that haven't been touched in 30+ days across all systems. */
export function getBrainStaleItems(): BrainIndexItem[] {
  return buildBrainIndex()
    .filter(i => i.freshness === 'stale')
    .sort(byUrgency);
}

/** Knowledge items Jarvis should NOT use for recommendations. */
export function getBrainUnsafeItems(): BrainIndexItem[] {
  return buildBrainIndex()
    .filter(i => i.system === 'knowledge' && !i.canGuideJarvis)
    .sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]);
}

/** Ads / campaign items that need a decision. */
export function getBrainCampaignPriorities(): BrainIndexItem[] {
  return buildBrainIndex()
    .filter(i => i.system === 'ads' && (i.needsAction || i.priority === 'high'))
    .sort(byUrgency);
}

/** Personal items: tasks + TEAS + jobs. */
export function getBrainPersonalPriorities(): BrainIndexItem[] {
  const personal: BrainSystem[] = ['tasks', 'teas', 'jobs'];
  return buildBrainIndex()
    .filter(i => personal.includes(i.system) && i.needsAction)
    .sort(byUrgency);
}

/** Active client items needing action. */
export function getBrainClientPriorities(): BrainIndexItem[] {
  return buildBrainIndex()
    .filter(i => i.system === 'clients' && i.needsAction)
    .sort(byUrgency);
}

/** Knowledge items safe to guide Jarvis recommendations. */
export function getBrainSafeForJarvis(): BrainIndexItem[] {
  return buildBrainIndex()
    .filter(i => i.system === 'knowledge' && i.canGuideJarvis && i.trustLevel !== 'low')
    .sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]);
}

// ─── System summary ───────────────────────────────────────────────────────────

const SYSTEM_LABELS: Record<BrainSystem, string> = {
  tasks: 'Tasks', calendar: 'Calendar', daily: 'Daily Logs',
  knowledge: 'Knowledge', responses: 'AI Responses',
  ads: 'Ads / Campaigns', clients: 'Clients', rio: 'RIO Agency',
  teas: 'ATI TEAS', jobs: 'Job Search',
};

function dominantFreshness(items: BrainIndexItem[]): BrainFreshness {
  if (items.length === 0) return 'unknown';
  const counts = { fresh: 0, recent: 0, stale: 0, unknown: 0 };
  items.forEach(i => counts[i.freshness]++);
  const max = Math.max(counts.fresh, counts.recent, counts.stale, counts.unknown);
  if (counts.fresh === max) return 'fresh';
  if (counts.recent === max) return 'recent';
  if (counts.stale === max) return 'stale';
  return 'unknown';
}

/** Build a rollup summary across all systems. */
export function getBrainSummary(): BrainSummary {
  const all = buildBrainIndex();
  const systems = (Object.keys(SYSTEM_LABELS) as BrainSystem[]).map(system => {
    const items = all.filter(i => i.system === system);
    const attention = items.filter(i => i.needsAction);
    const stale     = items.filter(i => i.freshness === 'stale');
    // "unsafe" is only meaningful for Knowledge Base rules — TEAS/tasks/jobs
    // have canGuideJarvis:false because they are study/workflow signals, not rules
    const unsafe    = system === 'knowledge' ? items.filter(i => !i.canGuideJarvis) : [];
    const topIssue  = attention[0]?.reason ?? stale[0]?.title ?? undefined;
    return {
      system,
      label: SYSTEM_LABELS[system],
      total: items.length,
      needsAction: attention.length,
      stale: stale.length,
      unsafe: unsafe.length,
      freshness: dominantFreshness(items),
      topIssue,
    } satisfies BrainSystemSummary;
  });

  return {
    totalItems: all.length,
    needsActionCount: all.filter(i => i.needsAction).length,
    staleCount: all.filter(i => i.freshness === 'stale').length,
    unsafeCount: all.filter(i => i.system === 'knowledge' && !i.canGuideJarvis).length,
    systems,
    buildTime: new Date().toISOString(),
  };
}
