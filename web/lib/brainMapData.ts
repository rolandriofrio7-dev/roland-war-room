/**
 * Brain Map — Read-Only Data Adapter (Phase 3.12D)
 * ------------------------------------------------------------------
 * Graduated from the Mythos Design Lab (components/mythos/mythosData.ts,
 * which now re-exports from here). Powers both the production Brain Room
 * (/brain) and the Design Lab prototypes.
 *
 * Builds a normalized snapshot of current War Room state. STRICTLY READ-ONLY:
 *   - never writes to any store
 *   - never mutates source records
 *   - every read is wrapped in try/catch so a bad/missing store can never
 *     crash the lab or the app
 *
 * Source helpers used (all confirmed read-only):
 *   - getBrainSummary()         lib/brainIndex
 *   - getBrainUpdateStats()     lib/brainUpdate
 *   - runAssistantCommander()   lib/assistantCommander
 *   - getTodayDate()            lib/dailyStore
 *
 * Everything else is a defensive localStorage read.
 */

import { getBrainSummary, getBrainSafeForJarvis } from '@/lib/brainIndex';
import { getBrainUpdateStats } from '@/lib/brainUpdate';
import { runAssistantCommander } from '@/lib/assistantCommander';
import { getTodayDate } from '@/lib/dailyStore';
import { getCalendarEvents } from '@/lib/calendarStore';

export type LaneState = 'good' | 'warn' | 'alert' | 'idle' | 'info';
export type Integrity = 'good' | 'warn' | 'alert';

export interface MythosTaskLite {
  text: string;
  done: boolean;
  priority?: string;
}

export interface MythosSystemNode {
  system: string;
  label: string;
  needsAction: number;
  freshness: string;
  total: number;
}

export interface MythosLane {
  key: string;
  label: string;
  value: string;
  detail: string;
  state: LaneState;
}

export interface MythosSnapshot {
  // mission
  dayStatus: 'not-started' | 'active' | 'reviewed';
  objectivesDone: number;
  objectivesTotal: number;

  // tasks
  blockers: number;
  waiting: number;
  unfinished: number;
  finished: number;
  topTasks: MythosTaskLite[];

  // brain health
  brain: {
    integrity: Integrity;
    needsAction: number;
    stale: number;
    unsafe: number;
    totalItems: number;
    systems: MythosSystemNode[];
  };

  // brain update / context refresh
  update: {
    pending: number;
    critical: number;
    high: number;
    applied: number;
    needsCorrection: number;
    lastScanAt: string | null;
  };

  // assistant commander
  commander: {
    nextMove: string;
    readout: string;
    whyThisMove: string;
    watchouts: string[];
    confidence: 'high' | 'medium' | 'low';
    primarySystem: string;
  };

  // tactical lanes (ads / clients / teas / jobs / rio)
  lanes: MythosLane[];

  // extra signals for the neural brain map (read-only)
  extras: {
    calendarEvents: number;
    aiResponses: number;
    knowledgeSafe: number;
    knowledgeTotal: number;
    teasLessons: number;
    teasUntouched: number;
    teasMastered: number;
    clientsActive: number;
    rioActive: number;
    jobsOpen: number;
    adsLive: number;
  };

  generatedAt: string;
}

// ─── Safe localStorage helpers ──────────────────────────────────────────────

function readArray<T = Record<string, unknown>>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

interface RawTask {
  text?: string;
  done?: boolean;
  section?: string;
  priority?: string;
}

// ─── Day status (best-effort, read-only) ────────────────────────────────────

function readDayStatus(): 'not-started' | 'active' | 'reviewed' {
  try {
    const today = getTodayDate();
    const logs = readArray<{ date?: string; dayStarted?: boolean; dayEnded?: boolean }>('war-room-daily-logs-v1');
    const log = logs.find(l => l.date === today);
    if (!log) return 'not-started';
    if (log.dayEnded) return 'reviewed';
    if (log.dayStarted) return 'active';
    return 'not-started';
  } catch {
    return 'not-started';
  }
}

// ─── Lane signals (defensive, each isolated) ────────────────────────────────

function buildLanes(systems: MythosSystemNode[]): MythosLane[] {
  const lanes: MythosLane[] = [];

  // Acme / Ads
  try {
    const ads = readArray<{ status?: string; campaignName?: string; clientName?: string }>('war-room-ads-v1');
    const active = ads.filter(a => (a.status ?? '').toLowerCase() === 'active');
    lanes.push({
      key: 'ads',
      label: 'Acme / Ads',
      value: ads.length === 0 ? 'no data' : `${active.length || ads.length} live`,
      detail: ads.length === 0 ? 'No campaigns tracked' : `${ads.length} campaign${ads.length !== 1 ? 's' : ''} in store`,
      state: ads.length === 0 ? 'idle' : active.length > 0 ? 'info' : 'warn',
    });
  } catch { /* lane skipped */ }

  // Clients
  try {
    const clients = readArray<{ status?: string; brand?: string }>('war-room-clients-v1');
    const active = clients.filter(c => (c.status ?? '') === 'Active');
    lanes.push({
      key: 'clients',
      label: 'Client Work',
      value: clients.length === 0 ? 'no clients' : `${active.length} active`,
      detail: `${clients.length} total in CRM`,
      state: active.length > 0 ? 'good' : clients.length > 0 ? 'idle' : 'idle',
    });
  } catch { /* lane skipped */ }

  // TEAS — derived from brain systems (read-only)
  try {
    const teas = systems.find(s => s.system === 'teas');
    lanes.push({
      key: 'teas',
      label: 'ATI TEAS',
      value: teas ? (teas.needsAction > 0 ? `${teas.needsAction} flagged` : 'on track') : 'no data',
      detail: teas ? `${teas.total} indexed · ${teas.freshness}` : 'Not indexed yet',
      state: !teas ? 'idle' : teas.needsAction > 0 ? 'warn' : 'good',
    });
  } catch { /* lane skipped */ }

  // Jobs
  try {
    const jobs = readArray<{ status?: string; role?: string }>('war-room-jobs-v1');
    const live = jobs.filter(j => !['Rejected', 'Closed', 'Withdrawn', 'Offer'].includes(j.status ?? ''));
    lanes.push({
      key: 'jobs',
      label: 'Job Search',
      value: jobs.length === 0 ? 'no apps' : `${live.length} open`,
      detail: `${jobs.length} application${jobs.length !== 1 ? 's' : ''} tracked`,
      state: jobs.length === 0 ? 'idle' : live.length > 0 ? 'info' : 'idle',
    });
  } catch { /* lane skipped */ }

  // RIO pipeline
  try {
    const prospects = readArray<{ status?: string; businessName?: string }>('war-room-prospects-v1');
    const live = prospects.filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status ?? ''));
    lanes.push({
      key: 'rio',
      label: 'RIO Pipeline',
      value: prospects.length === 0 ? 'empty' : `${live.length} active`,
      detail: `${prospects.length} prospect${prospects.length !== 1 ? 's' : ''}`,
      state: prospects.length === 0 ? 'idle' : live.length > 0 ? 'info' : 'idle',
    });
  } catch { /* lane skipped */ }

  return lanes;
}

// ─── Main snapshot builder ──────────────────────────────────────────────────

export function buildMythosSnapshot(): MythosSnapshot {
  // Tasks (read-only)
  const tasks = readArray<RawTask>('war-room-v1');
  const top3 = tasks.filter(t => t.section === 'top3');
  const objectivesTotal = top3.length;
  const objectivesDone = top3.filter(t => t.done).length;
  const blockers = tasks.filter(t => t.section === 'blockers').length;
  const waiting = tasks.filter(t => t.section === 'waiting').length;
  const unfinished = tasks.filter(t => !t.done && t.section !== 'finished').length;
  const finished = tasks.filter(t => t.section === 'finished').length;
  const topTasks: MythosTaskLite[] = top3.slice(0, 5).map(t => ({
    text: t.text ?? '(untitled)',
    done: !!t.done,
    priority: t.priority,
  }));

  // Brain health
  let brainSystems: MythosSystemNode[] = [];
  let needsAction = 0, stale = 0, unsafe = 0, totalItems = 0;
  try {
    const summary = getBrainSummary();
    needsAction = summary.needsActionCount;
    stale = summary.staleCount;
    unsafe = summary.unsafeCount;
    totalItems = summary.totalItems;
    brainSystems = summary.systems
      .filter(s => s.total > 0)
      .map(s => ({
        system: s.system,
        label: s.label,
        needsAction: s.needsAction,
        freshness: s.freshness,
        total: s.total,
      }));
  } catch { /* brain summary unavailable */ }

  const integrity: Integrity = unsafe > 0 ? 'alert' : (needsAction > 0 || stale > 0) ? 'warn' : 'good';

  // Brain update
  let update = { pending: 0, critical: 0, high: 0, applied: 0, needsCorrection: 0, lastScanAt: null as string | null };
  try {
    const s = getBrainUpdateStats();
    update = {
      pending: s.pending,
      critical: s.critical,
      high: s.high,
      applied: s.applied,
      needsCorrection: s.needsCorrection,
      lastScanAt: s.lastScanAt,
    };
  } catch { /* update stats unavailable */ }

  // Commander
  let commander = {
    nextMove: 'Run a command or start your day to generate a recommendation.',
    readout: 'Commander idle — no actionable signals indexed yet.',
    whyThisMove: '',
    watchouts: [] as string[],
    confidence: 'low' as 'high' | 'medium' | 'low',
    primarySystem: 'tasks',
  };
  try {
    const rec = runAssistantCommander();
    commander = {
      nextMove: rec.nextMove,
      readout: rec.readout,
      whyThisMove: rec.whyThisMove,
      watchouts: rec.watchouts ?? [],
      confidence: rec.confidence,
      primarySystem: rec.primarySystem,
    };
  } catch { /* commander unavailable */ }

  const lanes = buildLanes(brainSystems);

  // ── Extra signals (each isolated, read-only) ──
  let calendarEvents = 0, aiResponses = 0, knowledgeSafe = 0, knowledgeTotal = 0;
  let teasLessons = 0, teasUntouched = 0, teasMastered = 0;
  let clientsActive = 0, rioActive = 0, jobsOpen = 0, adsLive = 0;

  try { calendarEvents = getCalendarEvents().length; } catch { /* */ }
  try { aiResponses = readArray('war-room-responses-v1').length; } catch { /* */ }
  try { knowledgeSafe = getBrainSafeForJarvis().length; } catch { /* */ }
  try { knowledgeTotal = brainSystems.find(s => s.system === 'knowledge')?.total ?? 0; } catch { /* */ }
  try {
    const raw = localStorage.getItem('war-room-teas-v1');
    if (raw) {
      const teas = JSON.parse(raw) as { lessons?: Array<{ status?: string }> };
      const lessons = Array.isArray(teas.lessons) ? teas.lessons : [];
      teasLessons = lessons.length;
      teasUntouched = lessons.filter(l => (l.status ?? 'not-started') === 'not-started').length;
      teasMastered = lessons.filter(l => l.status === 'mastered').length;
    }
  } catch { /* */ }
  try { clientsActive = readArray<{ status?: string }>('war-room-clients-v1').filter(c => c.status === 'Active').length; } catch { /* */ }
  try { rioActive = readArray<{ status?: string }>('war-room-prospects-v1').filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status ?? '')).length; } catch { /* */ }
  try { jobsOpen = readArray<{ status?: string }>('war-room-jobs-v1').filter(j => !['Rejected', 'Closed', 'Withdrawn', 'Offer'].includes(j.status ?? '')).length; } catch { /* */ }
  try {
    const ads = readArray<{ status?: string }>('war-room-ads-v1');
    adsLive = ads.filter(a => (a.status ?? '').toLowerCase() === 'active').length || ads.length;
  } catch { /* */ }

  return {
    dayStatus: readDayStatus(),
    objectivesDone,
    objectivesTotal,
    blockers,
    waiting,
    unfinished,
    finished,
    topTasks,
    brain: { integrity, needsAction, stale, unsafe, totalItems, systems: brainSystems },
    update,
    commander,
    lanes,
    extras: {
      calendarEvents, aiResponses, knowledgeSafe, knowledgeTotal,
      teasLessons, teasUntouched, teasMastered,
      clientsActive, rioActive, jobsOpen, adsLive,
    },
    generatedAt: new Date().toISOString(),
  };
}

// ─── Display helpers ────────────────────────────────────────────────────────

export const INTEGRITY_LABEL: Record<Integrity, string> = {
  good: 'All context current',
  warn: 'Review recommended',
  alert: 'Unsafe context flagged',
};

export const LANE_DOT: Record<LaneState, string> = {
  good: 'bg-green-400',
  warn: 'bg-yellow-400',
  alert: 'bg-red-400',
  info: 'bg-cyan-400',
  idle: 'bg-slate-600',
};

export const LANE_TEXT: Record<LaneState, string> = {
  good: 'text-green-400',
  warn: 'text-yellow-400',
  alert: 'text-red-400',
  info: 'text-cyan-300',
  idle: 'text-slate-500',
};

// ════════════════════════════════════════════════════════════════════════════
// NEURAL BRAIN MAP — node graph builder (Phase 3.12C)
// Maps the read-only snapshot into a connected node graph. No writes.
// ════════════════════════════════════════════════════════════════════════════

/** Functional brain region each node belongs to (display grouping only). */
export type BrainLayer = 'command' | 'trust' | 'mission' | 'revenue' | 'archive';

export const LAYER_META: Record<BrainLayer, { label: string; hex: string }> = {
  command: { label: 'Command Layer', hex: '#22d3ee' },
  trust:   { label: 'Trust Layer',   hex: '#c084fc' },
  mission: { label: 'Mission Layer', hex: '#22d3ee' },
  revenue: { label: 'Revenue Layer', hex: '#4ade80' },
  archive: { label: 'Archive Layer', hex: '#64748b' },
};

export interface BrainNode {
  id: string;
  label: string;        // full: "TEAS / Nursing"
  short: string;        // chip: "TEAS"
  layer: BrainLayer;    // brain region (command/trust/mission/revenue/archive)
  state: LaneState;     // colour-coded trust
  urgency: number;      // 0..3 → node size + brightness
  headline: string;     // "2 flagged"
  signals: string[];    // top read-only signals
  whyItMatters: string;
  nextAction: string;
  jarvisReliance: 'high' | 'medium' | 'low';
  route: string;        // real page route (display only — no auto-nav)
  isPriority: boolean;  // commander's primary system
  isCore?: boolean;     // the central Jarvis/Commander node
  // map layout (percent of container) — for the 10 ring nodes
  x?: number;
  y?: number;
  // ids this node relates to (faint synapse lines)
  related?: string[];
}

/** Clustered region layout (percent coords, Commander core = 50/50).
 *  Trust sits on top, Mission on the left, Revenue on the right,
 *  Archive at the base — so position itself carries meaning. */
const RING_LAYOUT: Record<string, { x: number; y: number }> = {
  // trust layer — top
  'brain-health': { x: 31, y: 18 },
  'brain-update': { x: 50, y: 12 },
  knowledge:      { x: 69, y: 18 },
  // mission layer — left hemisphere
  teas:           { x: 13, y: 31 },
  tasks:          { x: 10, y: 54 },
  calendar:       { x: 16, y: 77 },
  // revenue layer — right hemisphere
  ads:            { x: 87, y: 31 },
  clients:        { x: 90, y: 54 },
  jobs:           { x: 84, y: 77 },
  // archive layer — base (y 85 keeps the label chips inside the 620px canvas)
  responses:      { x: 46, y: 85 },
};

function reliance(state: LaneState): 'high' | 'medium' | 'low' {
  return state === 'good' ? 'high' : state === 'info' ? 'high' : state === 'warn' ? 'medium' : state === 'alert' ? 'low' : 'medium';
}

export function buildBrainNodes(s: MythosSnapshot): BrainNode[] {
  const primary = s.commander.primarySystem;
  const integrityState: LaneState = s.brain.integrity === 'good' ? 'good' : s.brain.integrity === 'warn' ? 'warn' : 'alert';

  const adsLane = s.lanes.find(l => l.key === 'ads');
  const teasLane = s.lanes.find(l => l.key === 'teas');

  const urgencyOf = (state: LaneState, priority: boolean): number =>
    priority ? 3 : state === 'alert' ? 3 : state === 'warn' ? 2 : state === 'info' ? 1 : state === 'good' ? 1 : 0;

  const nodes: BrainNode[] = [];

  // ── Core: Jarvis / Commander ──
  nodes.push({
    id: 'commander',
    label: 'Jarvis / Commander',
    short: 'Jarvis',
    layer: 'command',
    state: 'info',
    urgency: 3,
    headline: `Targets ${primary}`,
    signals: [
      s.commander.nextMove,
      s.commander.readout,
    ].filter(Boolean),
    whyItMatters: 'The decision layer. Synthesizes every system into one next move.',
    nextAction: s.commander.nextMove,
    jarvisReliance: s.commander.confidence,
    route: '/',
    isPriority: false,
    isCore: true,
    related: ['teas', 'brain-health', 'tasks', primary],
  });

  // ── TEAS / Nursing ──
  {
    const isP = primary === 'teas';
    const st: LaneState = teasLane?.state ?? (s.extras.teasLessons === 0 ? 'idle' : 'info');
    const signals: string[] = [];
    if (s.extras.teasLessons > 0) signals.push(`${s.extras.teasUntouched} lessons untouched of ${s.extras.teasLessons}`);
    if (s.extras.teasMastered > 0) signals.push(`${s.extras.teasMastered} mastered`);
    const teasSys = s.brain.systems.find(x => x.system === 'teas');
    if (teasSys && teasSys.needsAction > 0) signals.push(`${teasSys.needsAction} flagged for review`);
    if (isP) signals.push('Commander says: TEAS first');
    nodes.push({
      id: 'teas', label: 'TEAS / Nursing', short: 'TEAS', layer: 'mission',
      state: isP ? 'warn' : st, urgency: urgencyOf(st, isP),
      headline: teasLane?.value ?? 'no data',
      signals: signals.length ? signals : ['No TEAS data indexed yet'],
      whyItMatters: 'Priority #1 — ATI TEAS / nursing applications gate everything else.',
      nextAction: isP ? 'Start the next TEAS lesson or weak-area review.' : 'Keep TEAS progress moving daily.',
      jarvisReliance: 'high', route: '/teas', isPriority: isP, related: ['jobs', 'tasks', 'commander'],
    });
  }

  // ── Brain Health ──
  nodes.push({
    id: 'brain-health', label: 'Brain Health / Integrity', short: 'Brain Health', layer: 'trust',
    state: integrityState, urgency: urgencyOf(integrityState, false),
    headline: s.brain.needsAction > 0 ? `${s.brain.needsAction} review` : 'current',
    signals: [
      `${s.brain.totalItems} items indexed`,
      `${s.brain.unsafe} unsafe knowledge`,
      `${s.brain.stale} stale systems`,
    ],
    whyItMatters: 'Tells you whether Jarvis is reasoning on current, trustworthy context.',
    nextAction: s.brain.needsAction > 0 ? 'Review flagged context, then run Brain Update.' : 'Integrity good — no action needed.',
    jarvisReliance: reliance(integrityState), route: '/health', isPriority: false,
    related: ['brain-update', 'knowledge', 'commander'],
  });

  // ── Brain Update ──
  {
    const st: LaneState = s.update.critical > 0 ? 'alert' : s.update.pending > 0 ? 'warn' : 'good';
    nodes.push({
      id: 'brain-update', label: 'Brain Update / Refresh', short: 'Brain Update', layer: 'trust',
      state: st, urgency: urgencyOf(st, false),
      headline: s.update.pending > 0 ? `${s.update.pending} pending` : 'clear',
      signals: [
        `${s.update.critical} critical · ${s.update.high} high`,
        `${s.update.applied} applied`,
        s.update.needsCorrection > 0 ? `${s.update.needsCorrection} need correction` : 'No corrections needed',
        'Nothing writes without your approval',
      ],
      whyItMatters: 'Proposes safe edits to stale context — but only you can apply them.',
      nextAction: s.update.pending > 0 ? 'Open Brain Update on the Dashboard to review proposals.' : 'No pending proposals.',
      jarvisReliance: 'high', route: '/health', isPriority: false, related: ['brain-health'],
    });
  }

  // ── Tasks / Mission ──
  {
    const st: LaneState = s.blockers > 0 ? 'alert' : s.unfinished > 0 ? 'info' : 'good';
    const signals = [
      `${s.objectivesDone}/${s.objectivesTotal} Top 3 done`,
      `${s.blockers} blocker${s.blockers !== 1 ? 's' : ''}`,
      `${s.waiting} waiting · ${s.finished} finished`,
    ];
    nodes.push({
      id: 'tasks', label: 'Tasks / Mission', short: 'Tasks', layer: 'mission',
      state: st, urgency: urgencyOf(st, false),
      headline: `${s.unfinished} open`,
      signals,
      whyItMatters: 'The execution layer — what actually moves today.',
      nextAction: s.blockers > 0 ? 'Clear blockers before adding new work.' : 'Advance the Top 3.',
      jarvisReliance: 'high', route: '/', isPriority: false, related: ['calendar', 'commander'],
    });
  }

  // ── Calendar / Day ──
  {
    const st: LaneState = s.dayStatus === 'active' ? 'info' : s.dayStatus === 'reviewed' ? 'good' : 'idle';
    nodes.push({
      id: 'calendar', label: 'Calendar / Day', short: 'Calendar', layer: 'mission',
      state: st, urgency: urgencyOf(st, false),
      headline: s.dayStatus === 'active' ? 'active' : s.dayStatus === 'reviewed' ? 'reviewed' : 'standby',
      signals: [
        `${s.extras.calendarEvents} scheduled event${s.extras.calendarEvents !== 1 ? 's' : ''}`,
        `Day: ${s.dayStatus.replace('-', ' ')}`,
      ],
      whyItMatters: 'Anchors tasks to real dates and the daily start/end ritual.',
      nextAction: s.dayStatus === 'not-started' ? 'Start your day to generate a briefing.' : 'Stay on the time-blocked plan.',
      jarvisReliance: 'medium', route: '/daily', isPriority: false, related: ['tasks'],
    });
  }

  // ── Ads / Acme ──
  nodes.push({
    id: 'ads', label: 'Ads / Acme', short: 'Acme', layer: 'revenue',
    state: adsLane?.state ?? 'idle', urgency: urgencyOf(adsLane?.state ?? 'idle', false),
    headline: adsLane?.value ?? 'no data',
    signals: [
      adsLane?.detail ?? 'No campaigns tracked',
      `${s.extras.adsLive} live signal${s.extras.adsLive !== 1 ? 's' : ''}`,
    ],
    whyItMatters: 'Money-producing client work — media buying performance.',
    nextAction: (s.extras.adsLive > 0) ? 'Review campaign metrics; kill/keep/scale.' : 'No live campaigns to judge.',
    jarvisReliance: 'medium', route: '/ads', isPriority: false, related: ['clients'],
  });

  // ── Clients / RIO ──
  {
    const total = s.extras.clientsActive + s.extras.rioActive;
    const st: LaneState = total > 0 ? 'info' : 'idle';
    nodes.push({
      id: 'clients', label: 'Clients / RIO', short: 'Clients', layer: 'revenue',
      state: st, urgency: urgencyOf(st, false),
      headline: total > 0 ? `${total} active` : 'quiet',
      signals: [
        `${s.extras.clientsActive} active client${s.extras.clientsActive !== 1 ? 's' : ''}`,
        `${s.extras.rioActive} live RIO prospect${s.extras.rioActive !== 1 ? 's' : ''}`,
      ],
      whyItMatters: 'Revenue relationships and the agency pipeline.',
      nextAction: total > 0 ? 'Action outreach-ready and follow-ups due.' : 'Run a local search or add prospects.',
      jarvisReliance: 'medium', route: '/rio', isPriority: false, related: ['ads'],
    });
  }

  // ── Jobs ──
  {
    const st: LaneState = s.extras.jobsOpen > 0 ? 'info' : 'idle';
    nodes.push({
      id: 'jobs', label: 'Job Search', short: 'Jobs', layer: 'revenue',
      state: st, urgency: urgencyOf(st, false),
      headline: s.extras.jobsOpen > 0 ? `${s.extras.jobsOpen} open` : 'no apps',
      signals: [`${s.extras.jobsOpen} live application${s.extras.jobsOpen !== 1 ? 's' : ''}`],
      whyItMatters: 'Priority #2 — healthcare job search and follow-ups.',
      nextAction: s.extras.jobsOpen > 0 ? 'Chase warm follow-ups before they go cold.' : 'Add applications to track.',
      jarvisReliance: 'medium', route: '/jobs', isPriority: false, related: ['teas'],
    });
  }

  // ── Knowledge / Safe Context ──
  {
    const st: LaneState = s.brain.unsafe > 0 ? 'alert' : s.extras.knowledgeSafe > 0 ? 'good' : 'idle';
    nodes.push({
      id: 'knowledge', label: 'Knowledge / Safe Context', short: 'Knowledge', layer: 'trust',
      state: st, urgency: urgencyOf(st, false),
      headline: `${s.extras.knowledgeSafe} safe`,
      signals: [
        `${s.extras.knowledgeSafe} rules safe for Jarvis`,
        `${s.brain.unsafe} unsafe flagged`,
        `${s.extras.knowledgeTotal} total in base`,
      ],
      whyItMatters: 'The playbook Jarvis is allowed to reason from.',
      nextAction: s.brain.unsafe > 0 ? 'Expert-check unsafe knowledge before relying on it.' : 'Safe context is clean.',
      jarvisReliance: reliance(st), route: '/knowledge', isPriority: false, related: ['brain-health'],
    });
  }

  // ── AI Responses / Archive ──
  {
    const st: LaneState = s.extras.aiResponses > 0 ? 'info' : 'idle';
    nodes.push({
      id: 'responses', label: 'AI Responses / Archive', short: 'Archive', layer: 'archive',
      state: st, urgency: urgencyOf(st, false),
      headline: `${s.extras.aiResponses} saved`,
      signals: [`${s.extras.aiResponses} archived response${s.extras.aiResponses !== 1 ? 's' : ''}`],
      whyItMatters: 'Memory of past agent decisions and recommendations.',
      nextAction: 'Review saved responses for context on prior calls.',
      jarvisReliance: 'medium', route: '/responses', isPriority: false, related: ['commander'],
    });
  }

  // attach ring layout coords
  return nodes.map(n => (n.isCore ? n : { ...n, ...RING_LAYOUT[n.id] }));
}

export const RELIANCE_STYLE: Record<'high' | 'medium' | 'low', string> = {
  high: 'text-green-400',
  medium: 'text-yellow-400',
  low: 'text-red-400',
};
