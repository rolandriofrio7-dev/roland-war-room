// Read-only assistant commander — no writes, no API calls, no external services.
// Synthesizes Brain Index + daily insights to recommend the single highest-leverage next action.

import {
  getBrainAttentionItems,
  getBrainPersonalPriorities,
  getBrainCampaignPriorities,
  getBrainClientPriorities,
  getBrainSafeForJarvis,
  getBrainSummary,
  type BrainIndexItem,
} from './brainIndex';
import { buildDailyInsights } from './dailyMemory';

export interface CommanderRecommendation {
  readout: string;
  nextMove: string;
  whyThisMove: string;
  watchouts: string[];
  followUpAction: string;
  confidence: 'high' | 'medium' | 'low';
  primarySystem: string;
}

// Priority order from CLAUDE.md
const SYSTEM_PRIORITY: Record<string, number> = {
  teas:      1,  // ATI TEAS / nursing applications
  jobs:      2,  // Healthcare job search and follow-ups
  clients:   3,  // Money-producing client work
  ads:       3,  // Ad work (same tier as clients)
  rio:       4,  // RIO pipeline / creative outreach
  tasks:     4,  // General tasks
  knowledge: 5,
  calendar:  5,
  responses: 6,
  daily:     6,
};

function sysPriority(system: string): number {
  return SYSTEM_PRIORITY[system] ?? 9;
}

function itemUrgency(item: BrainIndexItem): number {
  const sp = sysPriority(item.system);
  const pp = item.priority === 'high' ? 0 : item.priority === 'medium' ? 1 : 2;
  return sp * 10 + pp;
}

function pickTopItem(items: BrainIndexItem[]): BrainIndexItem | null {
  if (items.length === 0) return null;
  return [...items].sort((a, b) => itemUrgency(a) - itemUrgency(b))[0];
}

function systemLabel(system: string): string {
  const LABELS: Record<string, string> = {
    teas:      'ATI TEAS',
    jobs:      'Job Search',
    clients:   'Clients',
    ads:       'Ads',
    tasks:     'Tasks',
    rio:       'RIO Pipeline',
    knowledge: 'Knowledge Base',
    calendar:  'Calendar',
    responses: 'AI Responses',
    daily:     'Daily Log',
  };
  return LABELS[system] ?? system;
}

function buildWhyThisMove(
  item: BrainIndexItem,
  teasCount: number,
  jobCount: number,
  clientCount: number,
  adCount: number,
  safeKnowledgeCount: number,
): string {
  switch (item.system) {
    case 'teas':
      return `ATI TEAS is Priority 1. ${teasCount > 1 ? `${teasCount} items flagged — clearing this protects your nursing application timeline.` : 'Nursing application progress is the top mission track.'}`;
    case 'jobs':
      return `Job leads go cold. ${jobCount > 1 ? `${jobCount} follow-ups waiting.` : 'This follow-up needs a response.'} Healthcare job search is Priority 2.`;
    case 'clients':
      return `Client work is the direct money track. ${clientCount > 1 ? `${clientCount} open client actions.` : 'One open client action is enough to block momentum.'}`;
    case 'ads':
      return `Ad signals affect client results. ${adCount > 1 ? `${adCount} campaigns flagged.` : 'One campaign needs a decision.'} This is Priority 3.`;
    case 'rio':
      return 'RIO pipeline is the outreach engine. An unworked lead or follow-up here costs potential revenue.';
    case 'tasks':
      return safeKnowledgeCount > 0
        ? 'No higher-priority signals active. Clear task queue to stay unblocked and ready.'
        : 'No higher-priority signals detected. Task board is the next lever.';
    default:
      return 'This is the highest-leverage item in the current War Room state.';
  }
}

function buildFollowUp(item: BrainIndexItem): string {
  switch (item.system) {
    case 'teas':    return 'After TEAS block — check job follow-ups, then ad/client work.';
    case 'jobs':    return 'After follow-ups — run "summarize agency pipeline" or check campaign status.';
    case 'clients': return 'After client actions — run "summarize campaign performance" for ad context.';
    case 'ads':     return 'After ad review — say "generate client update" to send findings to client.';
    case 'rio':     return 'After outreach — say "follow-ups due" to check if anything else is time-sensitive.';
    case 'tasks':   return 'After clearing tasks — say "end day" to log what moved.';
    default:        return 'After this — run "audit brain" to check if any other systems need attention.';
  }
}

export function runAssistantCommander(): CommanderRecommendation {
  const personal      = getBrainPersonalPriorities();
  const campaigns     = getBrainCampaignPriorities();
  const clients       = getBrainClientPriorities();
  const safeKnowledge = getBrainSafeForJarvis();
  const summary       = getBrainSummary();
  const insights      = buildDailyInsights();

  const teasItems   = personal.filter(i => i.system === 'teas');
  const jobItems    = personal.filter(i => i.system === 'jobs');
  const taskItems   = personal.filter(i => i.system === 'tasks');
  const clientItems = clients;
  const adItems     = campaigns;

  const allActionable = [...personal, ...campaigns, ...clients];
  const topItem       = pickTopItem(allActionable);

  // Confidence: how much data is driving this
  const confidence: 'high' | 'medium' | 'low' =
    allActionable.length >= 5 ? 'high' :
    allActionable.length >= 2 ? 'medium' : 'low';

  const primarySystem = topItem?.system ?? 'tasks';

  // ── Readout ───────────────────────────────────────────────────────────────────
  const statParts: string[] = [];
  if (teasItems.length > 0)   statParts.push(`${teasItems.length} TEAS item${teasItems.length !== 1 ? 's' : ''}`);
  if (jobItems.length > 0)    statParts.push(`${jobItems.length} job follow-up${jobItems.length !== 1 ? 's' : ''}`);
  if (clientItems.length > 0) statParts.push(`${clientItems.length} client action${clientItems.length !== 1 ? 's' : ''}`);
  if (adItems.length > 0)     statParts.push(`${adItems.length} campaign signal${adItems.length !== 1 ? 's' : ''}`);
  if (taskItems.length > 0)   statParts.push(`${taskItems.length} open task${taskItems.length !== 1 ? 's' : ''}`);

  let readout: string;
  if (statParts.length === 0) {
    readout = 'War Room is clear. No high-priority items flagged across systems.';
  } else {
    readout = `Active: ${statParts.join(', ')}.`;
    if (summary.staleCount > 0) {
      readout += ` ${summary.staleCount} system${summary.staleCount !== 1 ? 's' : ''} have stale context.`;
    }
    if (summary.unsafeCount > 0) {
      readout += ` ${summary.unsafeCount} unsafe knowledge rule${summary.unsafeCount !== 1 ? 's' : ''} excluded from guidance.`;
    }
  }

  // ── Next move ─────────────────────────────────────────────────────────────────
  let nextMove: string;
  let whyThisMove: string;
  let followUpAction: string;

  if (!topItem) {
    nextMove      = 'Open your task board and review for any stalled items.';
    whyThisMove   = 'No high-priority signals detected. Start with a manual review.';
    followUpAction = 'After review — say "add task" to queue anything you find.';
  } else {
    const sysLabel = systemLabel(topItem.system);
    nextMove = topItem.reason
      ? `${sysLabel} — ${topItem.reason}`
      : `${sysLabel} — Address "${topItem.title}"`;
    whyThisMove   = buildWhyThisMove(topItem, teasItems.length, jobItems.length, clientItems.length, adItems.length, safeKnowledge.length);
    followUpAction = buildFollowUp(topItem);
  }

  // ── Watchouts ─────────────────────────────────────────────────────────────────
  const watchouts: string[] = [];

  const highInsights = insights.filter(i => i.priority === 'high').slice(0, 2);
  highInsights.forEach(ins => watchouts.push(ins.message));

  const staleSystems = summary.systems.filter(s => s.freshness === 'stale' && s.total > 0);
  if (staleSystems.length > 0) {
    watchouts.push(`${staleSystems.map(s => s.label).join(', ')} — data may be outdated.`);
  }

  if (summary.unsafeCount > 0 && (primarySystem === 'ads' || primarySystem === 'clients')) {
    watchouts.push(`${summary.unsafeCount} unsafe knowledge rule${summary.unsafeCount !== 1 ? 's' : ''} — run "expert check knowledge base" to fix before relying on them.`);
  }

  return {
    readout,
    nextMove,
    whyThisMove,
    watchouts,
    followUpAction,
    confidence,
    primarySystem,
  };
}

export function runPlanNext2Hours(): CommanderRecommendation {
  const rec       = runAssistantCommander();
  const personal  = getBrainPersonalPriorities();
  const campaigns = getBrainCampaignPriorities();
  const clients   = getBrainClientPriorities();

  const allSorted = [...personal, ...campaigns, ...clients]
    .sort((a, b) => itemUrgency(a) - itemUrgency(b));

  const block1 = allSorted[0];
  const block2 = allSorted.find(i => i !== block1 && i.system !== block1?.system) ?? allSorted[1];

  const b1Label = block1 ? `${systemLabel(block1.system)} — ${block1.reason ?? block1.title}` : 'Review task board';
  const b2Label = block2 ? `${systemLabel(block2.system)} — ${block2.reason ?? block2.title}` : 'Check job follow-ups or ad status';

  return {
    ...rec,
    nextMove: `[Hour 1] ${b1Label}\n[Hour 2] ${b2Label}`,
    followUpAction: 'After both blocks — run "end day" or say "what is blocking me" to check remaining blockers.',
  };
}

export function runPlanTodayFromState(): CommanderRecommendation {
  const rec       = runAssistantCommander();
  const personal  = getBrainPersonalPriorities();
  const campaigns = getBrainCampaignPriorities();
  const clients   = getBrainClientPriorities();

  const teasItems   = personal.filter(i => i.system === 'teas');
  const jobItems    = personal.filter(i => i.system === 'jobs');
  const clientItems = clients;
  const adItems     = campaigns;
  const taskItems   = personal.filter(i => i.system === 'tasks');

  const blocks: string[] = [];
  if (teasItems.length > 0)   blocks.push(`[Block 1 — ATI TEAS] ${teasItems[0].reason ?? teasItems[0].title}`);
  if (jobItems.length > 0)    blocks.push(`[Block 2 — Job Search] ${jobItems[0].reason ?? jobItems[0].title}`);
  if (clientItems.length > 0) blocks.push(`[Block 3 — Client] ${clientItems[0].reason ?? clientItems[0].title}`);
  if (adItems.length > 0)     blocks.push(`[Block 3 — Ads] ${adItems[0].reason ?? adItems[0].title}`);
  if (taskItems.length > 0)   blocks.push(`[Block 4 — Tasks] ${taskItems[0].reason ?? taskItems[0].title}`);

  if (blocks.length === 0) blocks.push('[No high-priority items flagged — review task board manually.]');

  return {
    ...rec,
    nextMove: blocks.join('\n'),
    followUpAction: 'End of day — run "end day" to log what moved and flag what needs tomorrow.',
  };
}
