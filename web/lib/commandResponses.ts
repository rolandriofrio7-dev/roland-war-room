import type { CommandType } from './voiceTypes';
import { runAssistantCommander, runPlanNext2Hours, runPlanTodayFromState, type CommanderRecommendation } from './assistantCommander';
import { getBrainUpdateStats, getBrainUpdates, getFieldType, scanBrain } from './brainUpdate';
import { buildGuidedQuestion, type GuidedQuestion } from './guidedBrainUpdate';
import { getLearningLoopSummary, generateLearningOpportunities, PROPOSED_ACTION_LABEL, type LearningOpportunityType } from './brainLearningLoop';
import { getFollowUpsDue, getOutreachReady, getHotProspects } from './prospectsStore';
import type { Prospect } from './prospectsStore';
import { getOpportunities } from './opportunitiesStore';
import { getLatestSearchSession } from './opportunitySearchStore';
import { getIntakes } from './rioIntakeStore';
import { getUnifiedScoredLeads } from './rioLeadScoring';
import {
  getKnowledge, getKnowledgeByMode, formatKnowledgeItem,
} from './knowledgeStore';
import { SECTION_LABELS, PRIORITY_LABELS, rankJarvisItems } from './jarvisResponseIntelligence';
import {
  buildBrainIndex, getBrainAttentionItems, getBrainStaleItems,
  getBrainUnsafeItems, getBrainCampaignPriorities, getBrainPersonalPriorities,
  getBrainClientPriorities, getBrainSafeForJarvis, getBrainSummary,
  type BrainIndexItem, type BrainSystem,
} from './brainIndex';
// Ads truth: ALWAYS read campaigns through the derived readout (latest
// non-excluded snapshot; stored fields only as fallback). Never read the
// metric fields on war-room-ads-v1 directly — they can lag the latest paste.
import {
  getAllCampaignReadouts, getLatestIncludedAdsSnapshot, getPreviousIncludedAdsSnapshot,
  deriveCreativeMetricsFromLatestSnapshot, readAdsCampaigns,
  knownValue, staleValue, readoutAgentSummary,
} from './adsReadout';
import type { CampaignReadout } from './adsReadout';

function readProspects(): Prospect[] {
  try { return JSON.parse(localStorage.getItem('war-room-prospects-v1') ?? '[]') as Prospect[]; } catch { return []; }
}

// ── Known command start phrases for collapsed-paste detection ─────────────────
const KNOWN_PHRASES: string[] = [
  'summarize my agency pipeline',
  'summarize agency pipeline',
  'what local leads should i contact',
  'what local leads',
  'what rio tasks are blocking',
  'what rio tasks',
  'show prospects with no follow',
  'show prospects no follow',
  'show prospects ready for outreach',
  'show outreach ready',
  'show latest opportunity search',
  'show latest search',
  'show latest local search',
  'show high quality leads',
  'show high-quality leads',
  'what ad tasks should i do',
  'what ad tasks',
  'what changed since last ad check',
  'what changed since',
  'what ai action items are still open',
  'what ai action items',
  'what have i been ignoring',
  'what keeps getting pushed to tomorrow',
  'what keeps getting pushed',
  'follow-ups due',
  'follow ups due',
  'show hot prospects',
  'show hot leads',
  'what prospects should i contact',
  'what prospects to contact',
  'what prospects should i reach out to',
  'show clients from rio',
  'show clients converted',
  'show recent lead intakes',
  'summarize lead intakes',
  'summarize my lead intakes',
  'what intake leads should i contact',
  'show high-fit intakes',
  'show high fit intakes',
  'rank my rio leads',
  'rank rio leads',
  'what rio leads should i contact first',
  'show hot rio leads',
  'show warm rio leads',
  'show leads with no next action',
  'what lead is closest to money',
  'what outreach should i send today',
  'what rio follow-ups are overdue',
  // Knowledge health
  'audit my knowledge base',
  'audit knowledge base',
  'what knowledge should i clean up',
  'show weak knowledge',
  'show cleanup knowledge',
  'show duplicate knowledge',
  'what should i verify in knowledge',
  'what rules are strongest',
  'what knowledge is safe for jarvis',
  'show my meta ads playbook',
  'show meta ads playbook',
  'show my rio agency playbook',
  'show rio agency playbook',
  'what best practices need review',
  'show outdated knowledge',
  'show high confidence rules',
  'show verified rules',
  'what rules am i using for lead scoring',
  // Ads Campaign Intelligence
  'show acme performance',
  'diagnose acme',
  'compare creatives',
  'compare ad sets',
  'compare batches',
  'what ads should i scale',
  'what ads should i cut',
  'what campaigns need attention',
  'summarize campaign performance',
  'show update history',
  'show recent ad updates',
  // Knowledge extraction
  'extract knowledge from',
  'extract tasks and knowledge',
  'turn this into knowledge',
  'make this a playbook rule',
  'what should i save to knowledge',
  'open ai responses',
  // Expert reasoning
  'expert check my knowledge base',
  'expert check knowledge',
  'check reasoning quality',
  'show rules that are too absolute',
  'show too absolute knowledge',
  'show knowledge that needs conditions',
  'what knowledge is unsafe for jarvis',
  'what rules are risky',
  'what knowledge needs verification',
  'improve my meta ads knowledge',
  'audit reasoning quality',
  // Calendar
  'open calendar',
  'what is due today',
  'what is overdue',
  'what is on my calendar tomorrow',
  'what is scheduled for tomorrow',
  'show this week calendar',
  'show my week',
  'summarize today',
  'how does today look',
  // Show all
  'show all',
  'show full list',
  'list everything',
  'full list',
  // Brain Index
  'audit my war room brain',
  'brain audit',
  'brain health',
  'system health',
  'what needs attention',
  'show active blockers',
  'show stale systems',
  'show current client priorities',
  'show campaign priorities',
  'show personal priorities',
  'what can jarvis safely use',
  // Brain Learning Loop
  'scan my brain',
  'run brain scan',
  'refresh brain scan',
  'what is missing from the brain',
  'what does the brain not know',
  'show missing context',
  'show learning loop',
  'what did the brain learn',
  'what should jarvis learn next',
  'review brain updates',
  'what context is unsafe',
  'what context is stale',
  // Assistant Commander
  'commander mode', 'assistant commander', 'command briefing', 'run command briefing',
  'give me my next move', 'decide my next move', 'what should i do first',
  'plan my next 2 hours', 'plan today from current state', 'plan today from state',
  'sitrep', 'situation report', 'full readout', 'commander readout',
  // Blockers (brain index)
  'what is blocking me', "what's blocking me", 'what is blocking us',
  'show blockers', 'active blockers', 'what blockers are open',
];

/**
 * Splits raw Jarvis input into individual commands.
 * Handles: newlines, semicolons, numbered lists, bullet lists, and collapsed paste.
 * Returns a single-element array for normal single commands.
 */
export function extractBatchCommands(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. Real newlines — browser textarea paste preserves these
  const byNewline = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
  if (byNewline.length >= 2) return byNewline;

  // 2. Semicolons
  if (trimmed.includes(';')) {
    const bySemi = trimmed.split(';').map(l => l.trim()).filter(Boolean);
    if (bySemi.length >= 2) return bySemi;
  }

  // 3. Numbered list  "1. cmd  2. cmd"
  if (/^\d+[\.\)]\s/.test(trimmed)) {
    const byNum = trimmed.split(/\d+[\.\)]\s+/).map(l => l.trim()).filter(Boolean);
    if (byNum.length >= 2) return byNum;
  }

  // 4. Bullet list  "• cmd  • cmd"  or  "- cmd  - cmd"
  if (/^[•\-\*]\s/.test(trimmed)) {
    const byBullet = trimmed.split(/[•\-\*]\s+/).map(l => l.trim()).filter(Boolean);
    if (byBullet.length >= 2) return byBullet;
  }

  // 5. Collapsed paste — split on known command start phrases (case-insensitive)
  // Sort longest first so "summarize my agency pipeline" matches before "summarize"
  const lower = trimmed.toLowerCase();
  const sorted = KNOWN_PHRASES.slice().sort((a, b) => b.length - a.length);

  // Find all phrase start positions
  const positions: number[] = [];
  for (const phrase of sorted) {
    let pos = lower.indexOf(phrase);
    while (pos !== -1) {
      // Only record if no existing position within 3 chars (avoids double-counting overlapping phrases)
      if (!positions.some(p => Math.abs(p - pos) < 3)) {
        positions.push(pos);
      }
      pos = lower.indexOf(phrase, pos + 1);
    }
  }
  positions.sort((a, b) => a - b);

  if (positions.length >= 2) {
    const parts: string[] = [];
    if (positions[0] > 0) {
      const prefix = trimmed.slice(0, positions[0]).trim();
      if (prefix) parts.push(prefix);
    }
    for (let i = 0; i < positions.length; i++) {
      const start = positions[i];
      const end = i + 1 < positions.length ? positions[i + 1] : trimmed.length;
      const piece = trimmed.slice(start, end).trim();
      if (piece) parts.push(piece);
    }
    if (parts.length >= 2) return parts;
  }

  return [trimmed];
}

// ── Human-readable labels for batch section headers ───────────────────────────
export const BATCH_COMMAND_LABELS: Partial<Record<CommandType, string>> = {
  'summarize-agency-pipeline':   'Agency Pipeline',
  'what-leads-to-contact-today': 'Local Leads',
  'what-rio-tasks-blocking':     'Revenue Blockers',
  'show-prospects-no-followup':  'No Follow-Up',
  'show-latest-search':          'Latest Search',
  'show-search-high-quality':    'High-Quality Leads',
  'show-outreach-ready':         'Outreach Ready',
  'follow-ups-due':              'Follow-Ups Due',
  'show-hot-prospects':          'Hot Prospects',
  'show-local-opportunities':    'Opportunities',
  'what-prospects-to-contact':   'Prospects to Contact',
  'show-clients-from-rio':       'Clients from RIO',
  'what-changed-ad-check':       'Ad Check',
  'what-ad-tasks':               'Ad Tasks',
  'show-recent-intakes':         'Recent Lead Intakes',
  'summarize-lead-intakes':      'Lead Intake Summary',
  'what-intake-leads-to-contact':'Intake Leads to Contact',
  'rank-rio-leads':                  'RIO Lead Rankings',
  'what-rio-leads-to-contact-first': 'Contact Priority',
  'show-hot-rio-leads':              'Hot RIO Leads',
  'show-warm-rio-leads':             'Warm RIO Leads',
  'show-leads-no-next-action':       'No Next Action',
  'closest-to-money':                'Closest to Close',
  'what-outreach-today':             'Outreach for Today',
  'rio-followups-overdue':           'Overdue Follow-ups',
  'show-meta-ads-playbook':          'Meta Ads Playbook',
  'show-rio-agency-playbook':        'RIO Agency Playbook',
  'show-knowledge-needs-review':     'Needs Review',
  'show-outdated-knowledge':         'Outdated Knowledge',
  'show-high-confidence-rules':      'High Confidence Rules',
  'what-lead-scoring-rules':         'Lead Scoring Rules',
  'show-acme-performance':         'Acme Performance',
  'diagnose-acme':                 'Campaign Diagnosis',
  'compare-creatives':               'Creative Comparison',
  'compare-ad-sets':                 'Ad Set Comparison',
  'what-ads-to-scale':               'Scale Candidates',
  'what-ads-to-cut':                 'Cut Candidates',
  'what-campaigns-need-attention':   'Campaigns Needing Attention',
  'summarize-campaign-performance':  'Campaign Summary',
  'show-update-history':             'Update History',
  'show-recent-ad-updates':          'Recent Ad Updates',
  'expert-check-knowledge-base':     'Expert Reasoning Audit',
  'show-needs-conditions-knowledge': 'Needs Conditions',
  'show-too-absolute-knowledge':     'Too Absolute Rules',
  'what-knowledge-unsafe-jarvis':    'Unsafe for Jarvis',
  'what-knowledge-needs-verification':'Needs Verification',
  'improve-meta-ads-knowledge':      'Meta Ads Reasoning',
  'audit-reasoning-quality':         'Reasoning Audit',
  'what-is-due-today':              'Due Today',
  'what-is-overdue':                'Overdue',
  'what-is-on-calendar-tomorrow':   'Tomorrow',
  'show-this-week-calendar':        'This Week',
  'summarize-today':                'Today Summary',
  // Brain Index
  'audit-brain':               'Brain Audit',
  'brain-attention':           'Needs Attention',
  'brain-active-blockers':     'Active Blockers',
  'brain-stale-systems':       'Stale Systems',
  'brain-client-priorities':   'Client Priorities',
  'brain-campaign-priorities': 'Campaign Priorities',
  'brain-personal-priorities': 'Personal Priorities',
  'brain-safe-for-jarvis':     'Safe for Jarvis',
  // Assistant Commander
  'commander-mode':          'Commander Readout',
  'command-briefing':        'Command Briefing',
  'give-next-move':          'Next Move',
  'decide-next-move':        'Decision',
  'what-should-first':       'First Priority',
  'plan-next-2-hours':       '2-Hour Plan',
  'plan-today-from-state':   'Day Plan',
  'what-next':               'Next Move (Local)',
  // Brain Learning Loop
  'run-brain-scan':                'Brain Scan',
  'show-learning-loop':            'Learning Loop',
  'what-brain-learned':            'Brain Learnings',
  'what-learn-next':               'Learn Next',
  'what-is-missing-from-brain':    'Missing Brain Context',
  'brain-update':                  'Brain Update',
  'show-brain-update-proposals': 'Brain Proposals',
  'apply-brain-updates':     'Apply Brain Updates',
  'correct-brain-update':    'Correct Brain Update',
  'reopen-brain-update':     'Reopen Brain Update',
  'extract-brain-context':   'Extract Brain Context',
  'guide-brain-update':      'Guided Brain Update',
  'what-brain-question':     'Brain Question',
  'extract-guided-answer':   'Extract Answer',
  'pwa-status':              'PWA Status',
  'phone-mode':              'Phone Mode',
  'install-app':             'Install App',
  'how-to-use-on-phone':     'Phone Guide',
};

export interface ReadOnlyOptions {
  /** When true, skip item truncation and return the full list. */
  showAll?: boolean;
}

// Internal helpers — format task/event items without raw bracket labels
function fmtTask(t: { text: string; section?: string; priority?: string }): string {
  const sec = t.section ? (SECTION_LABELS[t.section] ?? t.section) : null;
  const pri = t.priority ? (PRIORITY_LABELS[t.priority] ?? t.priority) : null;
  const prefix = [sec, pri].filter(Boolean).join(' · ');
  return prefix ? `• ${prefix} — ${t.text}` : `• ${t.text}`;
}
function fmtTaskSpoken(t: { text: string }): string { return t.text; }

/**
 * Returns a formatted response string for read-only Jarvis commands.
 * Used by the batch command handler so multiple queries can run together.
 * Returns null for commands that cannot run in batch (navigation, data-change, API calls).
 */
export function computeReadOnlyResponse(type: CommandType, _utterance?: string, opts: ReadOnlyOptions = {}): string | null {
  const showAll = opts.showAll ?? false;
  const TOP = showAll ? Infinity : 5;
  try {
    switch (type) {

      // what-next in batch: provide local commander guidance instead of skipping (API unavailable in batch)
      case 'what-next': {
        const rec = runAssistantCommander();
        const lines: string[] = [
          `Commander Readout: ${rec.readout}`,
          '',
          `Recommended Next Move: ${rec.nextMove}`,
          '',
          `Why: ${rec.whyThisMove}`,
        ];
        if (rec.watchouts.length > 0) lines.push(`\nWatch: ${rec.watchouts[0]}`);
        lines.push(`\nFollow-up: ${rec.followUpAction}`);
        return lines.join('\n');
      }

      case 'summarize-agency-pipeline': {
        const allProspects  = readProspects();
        const ready         = getOutreachReady();
        const due           = getFollowUpsDue();
        const won           = allProspects.filter(p => p.status === 'Won');
        const active        = allProspects.filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status));
        const opps          = getOpportunities();
        const activeOpps    = opps.filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status));
        const session       = getLatestSearchSession();
        const clients       = (() => { try { return JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{ brand: string; status: string }>; } catch { return []; } })();
        const activeClients = clients.filter(c => c.status === 'Active');
        const parts: string[] = [
          `Agency Pipeline — ${new Date().toLocaleDateString()}`,
          `Prospects: ${allProspects.length} total | ${active.length} active | ${ready.length} outreach-ready | ${due.length} follow-ups due | ${won.length} won`,
          `Opportunities: ${opps.length} total | ${activeOpps.length} active | ${activeOpps.filter(o => o.urgency === 'hot').length} hot`,
          `Clients: ${clients.length} total | ${activeClients.length} active`,
        ];
        if (ready.length > 0)
          parts.push(`Ready to contact: ${ready.slice(0, 4).map(p => p.businessName).join(', ')}.`);
        if (due.length > 0)
          parts.push(`Follow-ups due: ${due.slice(0, 3).map(p => `${p.businessName} (${p.nextFollowUp})`).join(', ')}.`);
        if (session)
          parts.push(`Latest search: "${session.query}" — ${session.results.length} results, ${session.results.filter(r => r.leadQuality === 'high').length} high-quality, ${session.importedResultIds.length} imported.`);
        if (won.length > 0)
          parts.push(`Won this pipeline: ${won.slice(0, 4).map(p => p.businessName).join(', ')}.`);
        return parts.join('\n\n');
      }

      case 'show-prospects-no-followup': {
        const all = readProspects();
        const noAction = all.filter(p =>
          !['Won', 'Lost', 'Not Fit'].includes(p.status) && !p.nextFollowUp && p.status !== 'Outreach Ready'
        );
        if (noAction.length === 0)
          return 'All active prospects have a follow-up date set. Pipeline looks organized.';
        const list = noAction.slice(0, 8).map((p, i) =>
          `${i + 1}. ${p.businessName} — ${p.status} | ${p.serviceFit}`
        ).join('\n');
        return `${noAction.length} prospect${noAction.length > 1 ? 's' : ''} with no follow-up date:\n\n${list}\n\nOpen /rio → Prospects to set follow-up dates.`;
      }

      case 'show-clients-from-rio': {
        const prospects = readProspects();
        const converted  = prospects.filter(p => p.status === 'Won' && p.linkedClientId);
        const clients    = (() => { try { return JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{ id: string; brand: string; status: string }>; } catch { return []; } })();
        if (converted.length === 0)
          return 'No prospects have been converted to clients yet. Open a prospect in /rio and click "Convert to Client".';
        const lines = converted.slice(0, 8).map(p => {
          const client = clients.find(c => c.id === p.linkedClientId);
          return `• ${p.businessName} → ${client ? `${client.brand} (${client.status})` : 'client created'}`;
        });
        return `${converted.length} prospect${converted.length > 1 ? 's' : ''} converted to clients:\n\n${lines.join('\n')}`;
      }

      case 'what-rio-tasks-blocking': {
        const tasks = (() => { try { return JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<{ text: string; done: boolean; section: string; dueDate: string; sourceLabel?: string }>; } catch { return []; } })();
        const rioTasks = tasks.filter(t =>
          !t.done && (t.section === 'clients' || t.section === 'ads') &&
          (t.dueDate === 'today' || t.dueDate === 'tomorrow')
        );
        const blocking = rioTasks.filter(t =>
          /research|follow.?up|outreach|contact|draft|send|call|proposal/i.test(t.text)
        );
        if (blocking.length === 0 && rioTasks.length === 0)
          return 'No active RIO/client tasks found. Add tasks from /rio → Prospects or Analytics Intake.';
        const list = (blocking.length > 0 ? blocking : rioTasks).slice(0, 8).map((t, i) =>
          `${i + 1}. ${t.text}${t.sourceLabel ? ` [${t.sourceLabel}]` : ''}`
        ).join('\n');
        return `${blocking.length > 0 ? blocking.length : rioTasks.length} revenue-adjacent task${blocking.length !== 1 ? 's' : ''} pending:\n\n${list}\n\nOpen Dashboard to action these.`;
      }

      case 'what-leads-to-contact-today': {
        const ready   = getOutreachReady();
        const due     = getFollowUpsDue();
        const hot     = getHotProspects();
        const opps    = getOpportunities().filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status) && o.urgency === 'hot');
        const session = getLatestSearchSession();
        const parts: string[] = [];

        if (ready.length > 0)
          parts.push(`1. Outreach Ready (${ready.length}) — contact now:\n${ready.slice(0, 4).map(p => `   • ${p.businessName} — ${p.serviceFit}`).join('\n')}`);
        if (due.length > 0)
          parts.push(`2. Follow-ups Due (${due.length}):\n${due.slice(0, 3).map(p => `   • ${p.businessName} — due ${p.nextFollowUp}`).join('\n')}`);
        if (opps.length > 0)
          parts.push(`3. Hot Opportunities (${opps.length}):\n${opps.slice(0, 3).map(o => `   • ${o.business} — ${o.serviceNeeded}`).join('\n')}`);
        if (hot.length > 0 && ready.length === 0)
          parts.push(`4. High-priority prospects not yet at outreach (${hot.length}): ${hot.slice(0, 3).map(p => p.businessName).join(', ')}. Update status in /rio.`);

        if (session && session.results.length > 0) {
          const unimported = session.results.filter(r => !session.importedResultIds.includes(r.id));
          const highQ = unimported.filter(r => r.leadQuality === 'high');
          if (highQ.length > 0) {
            const label = parts.length === 0 ? '1.' : `${parts.length + 1}.`;
            parts.push(`${label} Unimported search leads — research before outreach (${highQ.length}):\n${highQ.slice(0, 4).map(r => `   • ${r.businessName}${r.rating ? ` ★${r.rating}` : ''} — check IG/website, then import`).join('\n')}`);
          }
        }

        if (parts.length === 0)
          return 'Nothing actionable yet. Run a Local Search in /rio → Local Search, add prospects, or update existing prospect statuses to Outreach Ready.';
        return `Today\'s lead priorities:\n\n${parts.join('\n\n')}`;
      }

      case 'show-latest-search': {
        const session = getLatestSearchSession();
        if (!session)
          return 'No saved local search session yet. Run a Local Search in /rio → Local Search and the session saves automatically.';
        const total    = session.results.length;
        const highQ    = session.results.filter(r => r.leadQuality === 'high');
        const medQ     = session.results.filter(r => r.leadQuality === 'medium');
        const imported = session.importedResultIds.length;
        const unimportedHigh = highQ.filter(r => !session.importedResultIds.includes(r.id));
        const topNames = unimportedHigh.slice(0, 4).map(r =>
          `${r.businessName}${r.rating ? ` (★${r.rating}, ${r.reviewCount} reviews)` : ''}`
        );
        const parts: string[] = [
          `Latest search: "${session.query}" — ${new Date(session.timestamp).toLocaleDateString()}.`,
          `Results: ${total} total | ${highQ.length} high quality | ${medQ.length} medium | ${imported} imported.`,
        ];
        if (unimportedHigh.length > 0)
          parts.push(`Top unimported leads:\n${topNames.map(n => `• ${n}`).join('\n')}`);
        parts.push(`Move: Review top results in /rio → Local Search. Import strongest 1–3 as Prospects, create Research Tasks for the rest.`);
        parts.push(`Watch: Google data only — Instagram/content quality unknown until you research manually.`);
        return parts.join('\n\n');
      }

      case 'show-search-high-quality': {
        const session  = getLatestSearchSession();
        const ready    = getOutreachReady();
        const opps     = getOpportunities().filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status) && o.urgency === 'hot');
        const parts: string[] = [];

        if (ready.length > 0)
          parts.push(`Prospects ready for outreach (${ready.length}): ${ready.slice(0, 4).map(p => `${p.businessName} — ${p.serviceFit}`).join(', ')}.`);
        if (opps.length > 0)
          parts.push(`Hot opportunities (${opps.length}): ${opps.slice(0, 4).map(o => `${o.business} — ${o.serviceNeeded}`).join(', ')}.`);
        if (session && session.results.length > 0) {
          const unimported = session.results.filter(r => !session.importedResultIds.includes(r.id));
          const highQ = unimported.filter(r => r.leadQuality === 'high');
          const medQ  = unimported.filter(r => r.leadQuality === 'medium');
          if (highQ.length > 0) {
            const list = highQ.slice(0, 5).map(r =>
              `• ${r.businessName}${r.rating ? ` ★${r.rating} (${r.reviewCount} reviews)` : ''} — Research needed: Instagram/content quality unknown.`
            ).join('\n');
            parts.push(`High-quality search results not yet imported (${highQ.length}):\n${list}`);
          }
          if (medQ.length > 0 && highQ.length < 3)
            parts.push(`Medium quality also available (${medQ.length}): ${medQ.slice(0, 3).map(r => r.businessName).join(', ')}.`);
        }

        if (parts.length === 0)
          return 'No high-quality leads found anywhere. Run a Local Search in /rio → Local Search or add prospects manually.';
        return parts.join('\n\n');
      }

      case 'show-outreach-ready': {
        const ready = getOutreachReady();
        if (ready.length === 0)
          return 'No prospects at Outreach Ready status. Open /rio → Prospects to update statuses.';
        const list = ready.slice(0, 6).map((p, i) =>
          `${i + 1}. ${p.businessName} — ${p.serviceFit}${p.painPoint ? ` | ${p.painPoint.slice(0, 60)}` : ''}`
        ).join('\n');
        return `${ready.length} prospect${ready.length > 1 ? 's' : ''} ready for outreach:\n\n${list}\n\nOpen /rio → Outreach Queue to take action.`;
      }

      case 'follow-ups-due': {
        const due = getFollowUpsDue();
        if (due.length === 0)
          return 'No follow-ups due today. All clear on the prospect follow-up front.';
        const list = due.slice(0, 6).map((p, i) =>
          `${i + 1}. ${p.businessName} (${p.status}) — due ${p.nextFollowUp}`
        ).join('\n');
        return `${due.length} follow-up${due.length > 1 ? 's' : ''} due:\n\n${list}\n\nOpen /rio → Prospects to action these.`;
      }

      case 'show-hot-prospects': {
        const hot = getHotProspects();
        if (hot.length === 0)
          return 'No high-priority prospects right now. Go to /rio to add prospects or bump priority.';
        const list = hot.slice(0, 6).map((p, i) =>
          `${i + 1}. ${p.businessName} — ${p.serviceFit} | ${p.status}${p.painPoint ? ` | ${p.painPoint.slice(0, 60)}` : ''}`
        ).join('\n');
        return `${hot.length} hot prospect${hot.length > 1 ? 's' : ''}:\n\n${list}`;
      }

      case 'show-local-opportunities': {
        const opps = getOpportunities();
        if (opps.length === 0)
          return 'No opportunities tracked. Open /rio → Opportunities to add some.';
        const active = opps.filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status));
        const hot    = active.filter(o => o.urgency === 'hot');
        const parts: string[] = [`${opps.length} total opportunities | ${active.length} active | ${hot.length} hot.`];
        if (hot.length > 0) parts.push(`Hot: ${hot.slice(0, 4).map(o => `${o.business} — ${o.serviceNeeded}`).join(', ')}.`);
        const ready = active.filter(o => o.status === 'Outreach Ready' || o.status === 'Qualified');
        if (ready.length > 0) parts.push(`Ready to contact: ${ready.slice(0, 4).map(o => o.business).join(', ')}.`);
        parts.push('Open /rio → Opportunities to manage the board.');
        return parts.join(' ');
      }

      case 'what-prospects-to-contact': {
        const ready   = getOutreachReady();
        const due     = getFollowUpsDue();
        const session = getLatestSearchSession();
        const parts: string[] = [];

        if (ready.length > 0)
          parts.push(`${ready.length} outreach-ready: ${ready.slice(0, 4).map(p => `${p.businessName} (${p.serviceFit})`).join(', ')}.`);
        if (due.length > 0)
          parts.push(`${due.length} follow-up${due.length > 1 ? 's' : ''} due: ${due.slice(0, 3).map(p => `${p.businessName} — due ${p.nextFollowUp}`).join(', ')}.`);

        if (parts.length === 0 && session && session.results.length > 0) {
          const unimported = session.results.filter(r => !session.importedResultIds.includes(r.id));
          const highQ = unimported.filter(r => r.leadQuality === 'high');
          parts.push(`No prospects at outreach stage yet.`);
          parts.push(`Latest search "${session.query}" has ${session.results.length} results — ${highQ.length} high quality, ${unimported.length} not yet imported.`);
          parts.push(`Next: import top results in /rio → Local Search, run website/IG research, then move them to Outreach Ready.`);
        }

        if (parts.length === 0)
          return 'No prospects or search results to act on. Run a Local Search in /rio first, or add prospects manually.';
        parts.push('Open /rio to take action.');
        return parts.join(' ');
      }

      case 'what-changed-ad-check': {
        const sessions = (() => { try { return JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{ clientName?: string; platform: string; parsedMetrics: Record<string, unknown>; diagnoses: Array<{ verdict: string; message: string }>; createdAt: string; }>; } catch { return []; } })();
        if (sessions.length === 0) return 'No analytics intake sessions found. Go to Intake and paste your ad data first.';
        const latest  = sessions[sessions.length - 1];
        const m       = latest.parsedMetrics as Record<string, number | string | null>;
        const verdict = latest.diagnoses?.[0]?.verdict ?? 'unknown';
        const msg     = latest.diagnoses?.[0]?.message ?? '';
        const parts   = [
          `Latest intake: ${latest.clientName ?? 'Unknown'} on ${latest.platform} (${new Date(latest.createdAt).toLocaleDateString()}).`,
          m.spend     != null ? `Spend: $${(m.spend as number).toFixed(0)}.` : '',
          m.leads     != null ? `Leads: ${m.leads}.` : '',
          m.costPerLead != null ? `CPL: $${(m.costPerLead as number).toFixed(2)}.` : '',
          `Verdict: ${verdict.replace(/-/g, ' ')}.`,
          msg,
        ].filter(Boolean);
        return parts.join(' ');
      }

      case 'what-ad-tasks': {
        const sessions = (() => { try { return JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{ suggestedTasks: Array<{ text: string; done: boolean; priority: string }>; clientName?: string; }>; } catch { return []; } })();
        const pending  = sessions.flatMap(s =>
          (s.suggestedTasks ?? []).filter(t => !t.done).map(t => `[${t.priority.toUpperCase()}] ${t.text} (${s.clientName ?? 'Unknown'})`)
        );
        if (pending.length === 0) return 'No pending ad tasks from intake sessions. Run an intake first.';
        return `${pending.length} pending ad task${pending.length === 1 ? '' : 's'}:\n\n${pending.slice(0, 6).join('\n')}`;
      }

      case 'show-ai-action-items': {
        const saved = (() => { try { return JSON.parse(localStorage.getItem('war-room-responses-v1') ?? '[]') as Array<{ agentName: string; status: string; addedTaskIds?: string[]; actionItems?: Array<{ text: string; done: boolean; category?: string }> }>; } catch { return []; } })();
        const unactioned = saved.filter(r => r.status === 'New' || r.status === 'In Progress');
        const open = unactioned.flatMap(r =>
          (r.actionItems ?? []).filter(a => !a.done).map(a => `[${a.category ?? 'General'}] ${a.text}`)
        );
        const totalAdded = saved.reduce((sum, r) => sum + (r.addedTaskIds?.length ?? 0), 0);
        const parts: string[] = [`${saved.length} saved AI responses | ${unactioned.length} unactioned | ${totalAdded} tasks extracted.`];
        if (open.length > 0) {
          parts.push(`Open action items (${open.length}):\n${open.slice(0, 5).join('\n')}`);
          parts.push(`Open AI Responses at /responses to extract tasks and mark actioned.`);
        } else if (unactioned.length > 0) {
          parts.push(`${unactioned.length} responses need review — no saved action items yet. Open /responses and click Extract Tasks.`);
        } else {
          parts.push(`All saved responses are actioned or archived. Keep archiving Jarvis responses with the ⎘ Save button.`);
        }
        return parts.join('\n\n');
      }

      case 'show-recent-intakes': {
        const intakes = getIntakes().filter(x => !x.archived);
        if (intakes.length === 0) return `No lead intakes yet.\nnext: Open RIO Agency → Lead Intake to add your first manual lead.`;
        const recent = intakes.slice(0, 5);
        const parts = [`Recent lead intakes (${intakes.length} total):`];
        recent.forEach(x => {
          const linked = x.linkedProspectId ? ' ✓ Prospect' : '';
          const tasks = (x.createdTaskIds ?? []).length > 0 ? ` · ${x.createdTaskIds!.length} task${x.createdTaskIds!.length !== 1 ? 's' : ''}` : '';
          parts.push(`• ${x.businessName} — ${x.fitScore} fit | ${x.serviceInterest} | ${x.urgency}${linked}${tasks}`);
        });
        const unconverted = intakes.filter(x => x.fitScore === 'High' && !x.linkedProspectId);
        if (unconverted.length > 0) parts.push(`\n⚠ High-fit not converted: ${unconverted.map(x => x.businessName).join(', ')}`);
        parts.push(`\nnext: Open RIO Agency → Lead Intake to action any unconverted leads.`);
        return parts.join('\n');
      }

      case 'summarize-lead-intakes': {
        const intakes = getIntakes().filter(x => !x.archived);
        if (intakes.length === 0) return `No lead intakes on file.\nnext: Open RIO Agency → Lead Intake to start capturing leads.`;
        const high = intakes.filter(x => x.fitScore === 'High');
        const med  = intakes.filter(x => x.fitScore === 'Medium');
        const low  = intakes.filter(x => x.fitScore === 'Low');
        const converted = intakes.filter(x => x.linkedProspectId);
        const withTasks = intakes.filter(x => (x.createdTaskIds ?? []).length > 0);
        const thisWeek = intakes.filter(x => x.urgency === 'This week');
        const parts = [
          `Lead Intake Summary — ${intakes.length} total`,
          `Fit: High ${high.length} | Medium ${med.length} | Low ${low.length}`,
          `Converted to prospect: ${converted.length} | Tasks created: ${withTasks.length}`,
        ];
        if (thisWeek.length > 0) parts.push(`This week urgency: ${thisWeek.map(x => x.businessName).join(', ')}`);
        if (high.length > 0) {
          const top = high.slice(0, 3);
          parts.push(`Top high-fit leads: ${top.map(x => `${x.businessName} (${x.serviceInterest})`).join(' | ')}`);
        }
        const services: Record<string, number> = {};
        intakes.forEach(x => { services[x.serviceInterest] = (services[x.serviceInterest] ?? 0) + 1; });
        const topService = Object.entries(services).sort((a, b) => b[1] - a[1])[0];
        if (topService) parts.push(`Most common service interest: ${topService[0]} (${topService[1]})`);
        parts.push(`\nnext: ${converted.length < high.length ? `Convert remaining ${high.length - converted.length} high-fit lead${high.length - converted.length !== 1 ? 's' : ''} to prospects in RIO Agency → Lead Intake` : 'Add follow-up tasks to uncontacted prospects in Outreach tab'}`);
        return parts.join('\n');
      }

      case 'what-intake-leads-to-contact': {
        const intakes = getIntakes().filter(x => !x.archived);
        if (intakes.length === 0) return `No lead intakes yet.\nnext: Open RIO Agency → Lead Intake to add a manual lead.`;
        const urgent = intakes.filter(x => x.urgency === 'This week' && !x.linkedProspectId);
        const highFit = intakes.filter(x => x.fitScore === 'High' && !x.linkedProspectId);
        const withNextAction = intakes.filter(x => x.nextAction && !x.linkedProspectId);
        const parts: string[] = ['Intake leads to contact:'];
        if (urgent.length > 0) {
          parts.push(`Urgent (this week): ${urgent.map(x => `${x.businessName} — ${x.recommendedNextAction}`).join('\n  ')}`);
        }
        if (highFit.length > 0) {
          parts.push(`High-fit not yet converted: ${highFit.slice(0, 4).map(x => `${x.businessName} (${x.serviceInterest})`).join(' | ')}`);
        }
        if (withNextAction.length > 0) {
          parts.push(`With defined next actions: ${withNextAction.slice(0, 3).map(x => `${x.businessName} → ${x.nextAction}`).join('\n  ')}`);
        }
        if (urgent.length === 0 && highFit.length === 0) {
          parts.push(`No high-priority intakes waiting. ${intakes.filter(x => !x.linkedProspectId).length} total not yet converted to prospects.`);
        }
        parts.push(`\nnext: Open RIO Agency → Lead Intake and create prospects from any high-fit leads.`);
        return parts.join('\n\n');
      }

      // ── Knowledge Base ───────────────────────────────────────────────────────

      // ── Knowledge Health Audit ───────────────────────────────────────────────

      case 'audit-knowledge-base': {
        const all = getKnowledge().filter(x => !x.archived);
        if (all.length === 0) return 'Knowledge Base is empty. Open /knowledge to add your first rules.';
        const verified   = all.filter(x => x.verifiedStatus === 'Verified').length;
        const playbook   = all.filter(x => x.verifiedStatus === 'User Playbook').length;
        const needsRev   = all.filter(x => x.verifiedStatus === 'Needs Review').length;
        const outdated   = all.filter(x => x.verifiedStatus === 'Outdated').length;
        const noRules    = all.filter(x => x.rules.length === 0).length;
        const noTags     = all.filter(x => x.tags.length === 0).length;
        const noSource   = all.filter(x => !x.linkedResponseId && !x.sourceName).length;
        const assumption = all.filter(x => x.sourceType === 'Assumption').length;
        const stale      = all.filter(x => {
          const d = Math.floor((Date.now() - new Date(x.lastReviewed).getTime()) / 86400000);
          return d > 30;
        }).length;
        const safeToUse  = all.filter(x =>
          (x.verifiedStatus === 'Verified' || x.verifiedStatus === 'User Playbook') &&
          x.confidence !== 'Low' && x.rules.length > 0
        ).length;
        const lines = [
          `Knowledge Base Audit — ${all.length} active items`,
          `Status: ${verified} Verified | ${playbook} User Playbook | ${needsRev} Needs Review | ${outdated} Outdated`,
          `Quality: ${noRules} missing rules | ${noTags} missing tags | ${noSource} missing source | ${assumption} Assumption source`,
          `Freshness: ${stale} items not reviewed in 30+ days`,
          `\nSafe for Jarvis to use: ${safeToUse} item${safeToUse !== 1 ? 's' : ''}`,
        ];
        if (needsRev > 0) lines.push(`\nFocus: ${needsRev} item${needsRev !== 1 ? 's' : ''} need review — open /knowledge, filter "Review", and mark verified ones as User Playbook.`);
        if (noRules > 0) lines.push(`Missing rules: ${noRules} item${noRules !== 1 ? 's' : ''} have no key rules — open /knowledge and use "Improve" to add them.`);
        lines.push('\nnext: Open /knowledge → Health dashboard → filter "Cleanup" or "Weak" to see the worst items first.');
        return lines.join('\n');
      }

      case 'show-weak-knowledge': {
        const all = getKnowledge().filter(x => !x.archived);
        const weak = all.filter(x =>
          x.verifiedStatus === 'Needs Review' ||
          x.rules.length === 0 ||
          x.sourceType === 'Assumption' ||
          x.confidence === 'Low'
        );
        if (weak.length === 0) return 'No weak knowledge items found. Your playbook looks clean.';
        const lines = [`${weak.length} low-quality item${weak.length !== 1 ? 's' : ''} in your Knowledge Base:`];
        weak.slice(0, 8).forEach(item => {
          const issues: string[] = [];
          if (item.verifiedStatus === 'Needs Review') issues.push('Needs Review');
          if (item.rules.length === 0) issues.push('no rules');
          if (item.sourceType === 'Assumption') issues.push('Assumption source');
          if (item.confidence === 'Low') issues.push('Low confidence');
          lines.push(`• ${item.title} [${issues.join(', ')}]`);
        });
        lines.push('\nnext: Open /knowledge → click "Cleanup First" sort → use "⟳ Improve" on each weak item.');
        return lines.join('\n');
      }

      case 'show-knowledge-duplicates': {
        const all = getKnowledge().filter(x => !x.archived);
        const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        const pairs: string[] = [];
        const seen = new Set<string>();
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const a = all[i]; const b = all[j];
            const pairKey = [a.id, b.id].sort().join('_');
            if (seen.has(pairKey)) continue;
            const aN = norm(a.title); const bN = norm(b.title);
            const aW = aN.split(' ').filter(w => w.length > 4);
            const bW = bN.split(' ');
            const overlap = aW.filter(w => bW.includes(w));
            if (aN === bN || (aW.length >= 3 && overlap.length >= Math.ceil(aW.length * 0.55))) {
              seen.add(pairKey);
              pairs.push(`• "${a.title}" ↔ "${b.title}"`);
            }
          }
        }
        if (pairs.length === 0) return 'No duplicate knowledge items detected.';
        const lines = [`${pairs.length} possible duplicate pair${pairs.length !== 1 ? 's' : ''}:`];
        pairs.slice(0, 6).forEach(p => lines.push(p));
        lines.push('\nnext: Open /knowledge → click "Dupes" filter → use "⇌ Merge" on similar items to archive the weaker one.');
        return lines.join('\n');
      }

      case 'what-knowledge-to-verify': {
        const needsReview = getKnowledge().filter(x => !x.archived && x.verifiedStatus === 'Needs Review');
        if (needsReview.length === 0) return 'All active knowledge items are verified or marked User Playbook.';
        const lines = [`${needsReview.length} item${needsReview.length !== 1 ? 's' : ''} need verification:`];
        needsReview.slice(0, 8).forEach(item => {
          lines.push(`• ${item.title} [${item.category}] — last reviewed ${item.lastReviewed}`);
        });
        lines.push('\nnext: Open /knowledge → filter "Needs Review" → read each rule and mark it User Playbook or Verified if you trust it.');
        return lines.join('\n');
      }

      case 'strongest-knowledge-rules': {
        const strong = getKnowledge().filter(x =>
          !x.archived &&
          (x.verifiedStatus === 'Verified' || x.verifiedStatus === 'User Playbook') &&
          x.confidence === 'High' &&
          x.rules.length >= 2
        );
        if (strong.length === 0) {
          return 'No high-confidence verified rules yet. Add rules, mark them User Playbook, and set confidence to High in /knowledge.';
        }
        const lines = [`Strongest rules safe for Jarvis (${strong.length}):`];
        strong.slice(0, 8).forEach(item => {
          const src = item.verifiedStatus === 'Verified' ? '[Verified]' : '[Playbook]';
          lines.push(`\n${src} ${item.title}`);
          if (item.rules[0]) lines.push(`  • ${item.rules[0]}`);
        });
        lines.push('\nnext: Jarvis uses these rules when answering questions about strategy. Open /knowledge to see all items sorted by health.');
        return lines.join('\n');
      }

      case 'show-meta-ads-playbook': {
        const items = getKnowledgeByMode('ads-strategist');
        if (items.length === 0) return 'No Meta Ads playbook items yet. Open /knowledge to add your first rule.';
        const lines = ['Based on your saved Meta Ads playbook:'];
        items.forEach(item => lines.push('\n' + formatKnowledgeItem(item)));
        lines.push('\nnext: Open /knowledge to add or refine these rules.');
        return lines.join('\n');
      }

      case 'show-rio-agency-playbook': {
        const items = getKnowledgeByMode('rio-operator');
        if (items.length === 0) return 'No RIO Agency playbook items yet. Open /knowledge to add outreach and lead scoring rules.';
        const lines = ['Based on your saved RIO Agency playbook:'];
        items.forEach(item => lines.push('\n' + formatKnowledgeItem(item)));
        lines.push('\nnext: Open /knowledge to add or refine these rules.');
        return lines.join('\n');
      }

      case 'show-knowledge-needs-review': {
        const needs = getKnowledge().filter(x => !x.archived && x.verifiedStatus === 'Needs Review');
        if (needs.length === 0) return 'No knowledge items need review. Your playbook is current.';
        const lines = [`${needs.length} item${needs.length !== 1 ? 's' : ''} need review:`];
        needs.forEach(item => {
          lines.push(`• ${item.title} [${item.category}] — last reviewed ${item.lastReviewed}`);
        });
        lines.push('\nnext: Open /knowledge, review each item, and update the status to Verified or User Playbook.');
        return lines.join('\n');
      }

      case 'show-outdated-knowledge': {
        const outdated = getKnowledge().filter(x => !x.archived && x.verifiedStatus === 'Outdated');
        if (outdated.length === 0) return 'No outdated knowledge items. Everything is marked current.';
        const lines = [`${outdated.length} outdated item${outdated.length !== 1 ? 's' : ''}:`];
        outdated.forEach(item => {
          lines.push(`• ${item.title} [${item.category}] — last reviewed ${item.lastReviewed}`);
        });
        lines.push('\nnext: Open /knowledge, update or delete these rules before relying on them.');
        return lines.join('\n');
      }

      case 'show-high-confidence-rules': {
        const high = getKnowledge().filter(x =>
          !x.archived && x.confidence === 'High' &&
          (x.verifiedStatus === 'Verified' || x.verifiedStatus === 'User Playbook')
        );
        if (high.length === 0) return 'No high-confidence verified rules yet. Add rules and mark them High confidence in /knowledge.';
        const lines = [`High confidence rules (${high.length}):`];
        high.forEach(item => lines.push('\n' + formatKnowledgeItem(item)));
        return lines.join('\n');
      }

      case 'show-knowledge-by-topic': {
        const all = getKnowledge().filter(x => !x.archived);
        if (all.length === 0) return 'Knowledge Base is empty. Open /knowledge to add your first rules.';
        const byCategory = all.reduce<Record<string, number>>((acc, item) => {
          acc[item.category] = (acc[item.category] ?? 0) + 1;
          return acc;
        }, {});
        const lines = [`Your War Room knows about (${all.length} items total):`];
        Object.entries(byCategory).forEach(([cat, count]) => {
          lines.push(`• ${cat}: ${count} item${count !== 1 ? 's' : ''}`);
        });
        lines.push('\nnext: Say "show my [category] playbook" or open /knowledge to search by topic.');
        return lines.join('\n');
      }

      case 'what-lead-scoring-rules': {
        const items = getKnowledge().filter(x =>
          !x.archived &&
          (x.category === 'RIO Agency' || x.category === 'Sales / Outreach') &&
          (x.tags.some(t => ['scoring', 'qualification', 'lead', 'priority'].includes(t.toLowerCase())) ||
           x.title.toLowerCase().includes('scor') ||
           x.title.toLowerCase().includes('qualif'))
        );
        const allRio = getKnowledgeByMode('rio-operator');
        const combined = items.length > 0 ? items : allRio.slice(0, 4);
        if (combined.length === 0) return 'No lead scoring rules saved yet. Open /knowledge to add your qualification criteria.';
        const lines = ['From your saved playbook (user rules — not external source):'];
        combined.forEach(item => lines.push('\n' + formatKnowledgeItem(item)));
        lines.push('\nnote: These are user playbook rules. External source refresh not connected yet.');
        return lines.join('\n');
      }

      case 'open-knowledge-base': {
        return 'Navigate to /knowledge to open the Knowledge Base. You can add rules, view playbooks by expert mode, and save AI responses as reusable guidance.';
      }

      // ── Expert Reasoning ─────────────────────────────────────────────────────

      case 'expert-check-knowledge-base': {
        const { scoreAllExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived);
        if (items.length === 0) return 'No active knowledge items. Open /knowledge to add rules first.';
        const expertMap: Map<string, { expertScore: number; expertStatus: string }> = scoreAllExpertReasoning(items);
        let expertReady = 0, needsConds = 0, tooAbsolute = 0, risky = 0;
        expertMap.forEach((r) => {
          if (r.expertStatus === 'expert-ready') expertReady++;
          else if (r.expertStatus === 'needs-conditions') needsConds++;
          else if (r.expertStatus === 'too-absolute') tooAbsolute++;
          else if (r.expertStatus === 'risky') risky++;
        });
        const lines = [`Expert Reasoning Audit (${items.length} items):`];
        lines.push(`• Expert Ready: ${expertReady}`);
        lines.push(`• Needs Conditions: ${needsConds}`);
        lines.push(`• Too Absolute: ${tooAbsolute}`);
        lines.push(`• Risky: ${risky}`);
        if (tooAbsolute + risky > 0) {
          lines.push(`\n${tooAbsolute + risky} rules are too broad for Jarvis to use safely.`);
          lines.push('next: Open /knowledge → click "Too Absolute" filter → run Expert Check on each card to fix the reasoning.');
        } else {
          lines.push('\nnext: Open /knowledge to see individual expert scores on each card.');
        }
        return lines.join('\n');
      }

      case 'show-too-absolute-knowledge': {
        const { scoreExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived);
        const absolute = items.filter(item => {
          const r = scoreExpertReasoning(item);
          return r.expertStatus === 'too-absolute' || r.expertStatus === 'risky';
        });
        if (absolute.length === 0) return 'No rules flagged as too absolute. Your knowledge base looks clean.';
        const lines = [`${absolute.length} rule${absolute.length !== 1 ? 's' : ''} too absolute for Jarvis:`];
        absolute.slice(0, 8).forEach(item => {
          lines.push(`• "${item.title}" [${item.category}]`);
        });
        lines.push('\nnext: Open /knowledge → "Too Absolute" filter → click "◈ Expert Check" on each card to add conditions.');
        return lines.join('\n');
      }

      case 'show-needs-conditions-knowledge': {
        const { scoreExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived);
        const needsConds = items.filter(item => scoreExpertReasoning(item).expertStatus === 'needs-conditions');
        if (needsConds.length === 0) return 'No rules flagged as needing conditions. Good shape.';
        const lines = [`${needsConds.length} rule${needsConds.length !== 1 ? 's' : ''} need more conditions:`];
        needsConds.slice(0, 8).forEach(item => {
          lines.push(`• "${item.title}" [${item.category}]`);
        });
        lines.push('\nnext: Open /knowledge → "Needs Conds" filter → use Expert Check to add condition rules.');
        return lines.join('\n');
      }

      case 'what-knowledge-unsafe-jarvis': {
        const { scoreExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived);
        const unsafe = items.filter(item => {
          const r = scoreExpertReasoning(item);
          return r.expertStatus === 'too-absolute' || r.expertStatus === 'risky' || r.accuracyRisk === 'high';
        });
        if (unsafe.length === 0) return 'No unsafe knowledge detected. All active rules are within acceptable accuracy range.';
        const lines = [`${unsafe.length} item${unsafe.length !== 1 ? 's' : ''} flagged as unsafe for Jarvis:`];
        unsafe.slice(0, 8).forEach(item => {
          lines.push(`• "${item.title}" [${item.category}]`);
        });
        lines.push('\nnext: Open /knowledge → "Risky" or "Too Absolute" filter → fix or archive these before Jarvis uses them.');
        return lines.join('\n');
      }

      case 'what-knowledge-needs-verification': {
        const { scoreExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived);
        const needsVerify = items.filter(item => scoreExpertReasoning(item).suggestedType === 'needs-verification');
        if (needsVerify.length === 0) return 'No knowledge items flagged for external verification. All are treated as rules, not claims.';
        const lines = [`${needsVerify.length} item${needsVerify.length !== 1 ? 's' : ''} need verification:`];
        needsVerify.slice(0, 8).forEach(item => {
          lines.push(`• "${item.title}" [${item.category}]`);
        });
        lines.push('\nnext: Open /knowledge → "Needs Verify" filter → confirm each rule against current data before marking Verified.');
        return lines.join('\n');
      }

      case 'improve-meta-ads-knowledge': {
        const { scoreExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived && x.category === 'Meta Ads');
        if (items.length === 0) return 'No Meta Ads knowledge items yet. Open /knowledge to add campaign rules.';
        const poorReasoning = items.filter(item => scoreExpertReasoning(item).expertScore < 70);
        if (poorReasoning.length === 0) return `All ${items.length} Meta Ads rules have strong expert reasoning.`;
        const lines = [`${poorReasoning.length} Meta Ads rule${poorReasoning.length !== 1 ? 's' : ''} need improved reasoning:`];
        poorReasoning.slice(0, 8).forEach(item => {
          lines.push(`• "${item.title}"`);
        });
        lines.push('\nnext: Open /knowledge → filter "Meta Ads" → click "◈ Expert Check" to add campaign conditions and budgets.');
        return lines.join('\n');
      }

      case 'audit-reasoning-quality': {
        const { scoreAllExpertReasoning } = require('@/lib/expertReasoning');
        const items = getKnowledge().filter(x => !x.archived);
        if (items.length === 0) return 'No active knowledge items to audit.';
        const expertMap: Map<string, { expertScore: number; expertStatus: string; accuracyRisk: string }> = scoreAllExpertReasoning(items);
        let total = 0, count = 0;
        let highRisk = 0;
        expertMap.forEach(r => {
          total += r.expertScore;
          count++;
          if (r.accuracyRisk === 'high') highRisk++;
        });
        const avg = count > 0 ? Math.round(total / count) : 0;
        const lines = [`Reasoning Quality Audit — ${count} items`];
        lines.push(`• Average Expert Score: ${avg}/100`);
        lines.push(`• High Accuracy Risk: ${highRisk} item${highRisk !== 1 ? 's' : ''}`);
        if (avg >= 75) lines.push('Overall: Strong. Most rules are safe for Jarvis.');
        else if (avg >= 55) lines.push('Overall: Moderate. Several rules need conditions or specificity.');
        else lines.push('Overall: Weak. Many rules are too broad to be safe for Jarvis guidance.');
        lines.push('\nnext: Open /knowledge → use "Expert Reasoning Audit" panel filters to address the lowest-scoring items.');
        return lines.join('\n');
      }

      // ── RIO Priority Engine ──────────────────────────────────────────────────

      case 'rank-rio-leads': {
        const leads = getUnifiedScoredLeads();
        if (leads.length === 0) return 'No leads to rank yet. Add prospects, lead intakes, or opportunities in RIO Agency.';
        const top = leads.slice(0, 8);
        const hot = leads.filter(l => l.grade === 'Hot').length;
        const warm = leads.filter(l => l.grade === 'Warm').length;
        const lines = [`RIO Lead Rankings — ${leads.length} total | Hot: ${hot} | Warm: ${warm}`];
        top.forEach((l, i) => {
          lines.push(`${i + 1}. [${l.grade.toUpperCase()}] ${l.businessName} — Score: ${l.score} | ${l.nextAction}`);
        });
        lines.push(`\nnext: Open RIO Agency → Priority Engine tab to act on these leads.`);
        return lines.join('\n');
      }

      case 'what-rio-leads-to-contact-first': {
        const leads = getUnifiedScoredLeads().filter(l => l.hasContactInfo && l.grade !== 'Not Fit');
        if (leads.length === 0) return 'No contactable leads right now. Add contact info to your prospects in RIO Agency.';
        const top = leads.slice(0, 5);
        const lines = [`Top leads to contact first:`];
        top.forEach((l, i) => {
          const method = l.recommendedOutreach ? ` via ${l.recommendedOutreach}` : '';
          lines.push(`${i + 1}. ${l.businessName} [${l.grade}]${method} — ${l.nextAction}`);
        });
        lines.push(`\nnext: Open RIO Agency → Priority Engine and generate outreach for the top lead.`);
        return lines.join('\n');
      }

      case 'show-hot-rio-leads': {
        const hot = getUnifiedScoredLeads().filter(l => l.grade === 'Hot');
        if (hot.length === 0) return 'No hot leads right now. Keep building your pipeline in RIO Agency.';
        const lines = [`Hot RIO Leads (${hot.length}):`];
        hot.forEach((l, i) => {
          lines.push(`${i + 1}. ${l.businessName} — Score: ${l.score} | ${l.nextAction}`);
        });
        return lines.join('\n');
      }

      case 'show-warm-rio-leads': {
        const warm = getUnifiedScoredLeads().filter(l => l.grade === 'Warm');
        if (warm.length === 0) return 'No warm leads right now. Check RIO Agency to qualify more prospects.';
        const lines = [`Warm RIO Leads (${warm.length}):`];
        warm.slice(0, 6).forEach((l, i) => {
          lines.push(`${i + 1}. ${l.businessName} — Score: ${l.score} | ${l.nextAction}`);
        });
        return lines.join('\n');
      }

      case 'show-leads-no-next-action': {
        const noAction = getUnifiedScoredLeads().filter(l => !l.nextAction || l.nextAction === 'No action defined');
        if (noAction.length === 0) return 'All leads have a next action defined. Good pipeline hygiene.';
        const lines = [`Leads with no next action (${noAction.length}):`];
        noAction.slice(0, 6).forEach((l, i) => {
          lines.push(`${i + 1}. ${l.businessName} [${l.grade}] — ${l.source}`);
        });
        lines.push(`\nnext: Open Priority Engine → add a task or outreach step for each.`);
        return lines.join('\n');
      }

      case 'closest-to-money': {
        const leads = getUnifiedScoredLeads().filter(l => !['Not Fit'].includes(l.grade));
        if (leads.length === 0) return 'No active leads in the pipeline.';
        const top = leads[0];
        const second = leads[1];
        const lines = [
          `Closest lead to closing: ${top.businessName} [${top.grade}] — Score ${top.score}`,
          `Next action: ${top.nextAction}`,
        ];
        if (top.opportunityRef?.estimatedValue) {
          lines.push(`Estimated value: $${top.opportunityRef.estimatedValue.toLocaleString()}`);
        }
        if (second) lines.push(`Runner-up: ${second.businessName} [${second.grade}] — Score ${second.score}`);
        lines.push(`\nnext: Open Priority Engine and generate outreach for ${top.businessName}.`);
        return lines.join('\n');
      }

      case 'what-outreach-today': {
        const today = new Date().toISOString().slice(0, 10);
        const leads = getUnifiedScoredLeads().filter(l =>
          l.hasContactInfo && l.grade !== 'Not Fit' &&
          (l.recommendedOutreach === 'dm' || l.recommendedOutreach === 'email') &&
          (!l.nextFollowUp || l.nextFollowUp <= today)
        );
        if (leads.length === 0) return 'No outreach queued for today. Check RIO Agency → Outreach tab.';
        const lines = [`Outreach to send today (${leads.length}):`];
        leads.slice(0, 5).forEach((l, i) => {
          lines.push(`${i + 1}. ${l.businessName} — ${l.recommendedOutreach?.toUpperCase()} | ${l.nextAction}`);
        });
        lines.push(`\nnext: Open Priority Engine and click Generate Outreach on each.`);
        return lines.join('\n');
      }

      case 'rio-followups-overdue': {
        const today = new Date().toISOString().slice(0, 10);
        const overdue = getUnifiedScoredLeads().filter(l =>
          l.nextFollowUp && l.nextFollowUp < today && l.grade !== 'Not Fit'
        );
        if (overdue.length === 0) return 'No overdue follow-ups. You are on top of your pipeline.';
        const lines = [`Overdue RIO follow-ups (${overdue.length}):`];
        overdue.forEach((l, i) => {
          const daysLate = Math.floor((Date.now() - new Date(l.nextFollowUp).getTime()) / 86400000);
          lines.push(`${i + 1}. ${l.businessName} — ${daysLate}d overdue | ${l.nextAction}`);
        });
        lines.push(`\nnext: Open RIO Agency → Follow-Ups tab or Priority Engine to take action.`);
        return lines.join('\n');
      }

      // ── Ads Campaign Intelligence ────────────────────────────────────────────

      case 'show-acme-performance':
      case 'diagnose-acme':
      case 'summarize-campaign-performance': {
        // Single source of truth: derived readouts (latest non-excluded snapshot).
        const readouts = getAllCampaignReadouts();
        if (readouts.length === 0) return 'No campaigns saved. Open Ads Analytics to add a campaign.';
        const target = type === 'show-acme-performance' || type === 'diagnose-acme'
          ? readouts.find(r => r.clientName?.toLowerCase().includes('acme') || r.campaignName?.toLowerCase().includes('acme')) ?? null
          : null;
        const list = target ? [target] : readouts;
        const lines: string[] = [];
        const fmtKnown = (r: CampaignReadout, key: Parameters<typeof knownValue>[1], money = false): string => {
          const v = knownValue(r, key);
          if (v === null) return 'unknown';
          return money ? `$${v.toFixed(2)}` : String(v);
        };
        list.forEach(r => {
          const spendK = knownValue(r, 'spend');
          const leadsK = knownValue(r, 'leads');
          const cplK = knownValue(r, 'cpl');
          const snapDate = r.snapshotDate ? new Date(r.snapshotDate).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
          const snapLabel = r.source === 'snapshot'
            ? ` (latest snapshot${r.reportingWindowLabel ? ': ' + r.reportingWindowLabel : snapDate ? ' ' + snapDate : ''})`
            : ' (manual fields — no snapshot yet)';
          lines.push(`${r.campaignName}${snapLabel}`);
          const spendStr = spendK !== null ? `$${spendK.toFixed(2)}` : 'unknown';
          const leadsStr = leadsK !== null ? String(leadsK) : 'missing from latest snapshot';
          const cplStr = cplK !== null ? `$${cplK.toFixed(2)}` : leadsK === null ? 'unknown (no Meta leads in snapshot)' : 'no CPL';
          // Show Meta-reported vs external conversions separately when both exist
          const psK = knownValue(r, 'postscriptSignups');
          const psCostK = knownValue(r, 'costPerPostscriptSignup');
          const extSource = r.externalSourceName ?? 'Postscript';
          if (psK !== null) {
            lines.push(`  Spend: ${spendStr} | ${r.recommendation} | ${r.dataQuality} data`);
            lines.push(`  Meta-reported leads: ${leadsStr} · Meta CPL: ${cplStr}`);
            lines.push(`  ${extSource}-tracked signups: ${psK}${psCostK !== null ? ` · Cost per ${extSource} signup: $${psCostK.toFixed(2)}` : ''}`);
            if (r.trackingCaveat) {
              lines.push(`  ⚠ Tracking caveat: ${r.trackingCaveat.slice(0, 120)}`);
            } else {
              lines.push(`  Note: ${extSource} is the better reference for total signups. Meta data remains useful for directional creative-level performance.`);
            }
          } else {
            lines.push(`  Spend: ${spendStr} | Leads: ${leadsStr} | CPL: ${cplStr} | ${r.recommendation} | ${r.dataQuality} data`);
          }
          // Explain what the latest snapshot knows vs misses — never stale truth
          if (r.source === 'snapshot' && (r.missingFromSnapshot.length > 0 || r.staleStoredFields.length > 0)) {
            lines.push(`  Readout: ${readoutAgentSummary(r)}`);
          }
          {
            const extra = [
              knownValue(r, 'clicks') !== null ? `Clicks: ${fmtKnown(r, 'clicks')}` : null,
              knownValue(r, 'lpViews') !== null ? `LP views: ${fmtKnown(r, 'lpViews')}` : null,
              knownValue(r, 'ctr') !== null ? `CTR: ${knownValue(r, 'ctr')!.toFixed(2)}%` : null,
              knownValue(r, 'cpc') !== null ? `CPC: ${fmtKnown(r, 'cpc', true)}` : null,
              knownValue(r, 'cpm') !== null ? `CPM: ${fmtKnown(r, 'cpm', true)}` : null,
            ].filter(Boolean);
            if (extra.length > 0) lines.push(`  ${extra.join(' | ')}`);
          }
          // Change since previous non-excluded snapshot
          const latestSnap = getLatestIncludedAdsSnapshot(r.campaignId);
          const prevSnap = getPreviousIncludedAdsSnapshot(r.campaignId);
          if (latestSnap && prevSnap && latestSnap.spend !== undefined && prevSnap.spend !== undefined) {
            const sd = +(latestSnap.spend - prevSnap.spend).toFixed(0);
            const ld = latestSnap.leads !== undefined && prevSnap.leads !== undefined ? latestSnap.leads - prevSnap.leads : undefined;
            const cd = latestSnap.cpl !== undefined && prevSnap.cpl !== undefined ? +((latestSnap.cpl - prevSnap.cpl).toFixed(2)) : undefined;
            const changes = [
              sd !== 0 ? `${sd > 0 ? '+' : ''}$${Math.abs(sd)} spend` : null,
              ld !== undefined && ld !== 0 ? `${ld > 0 ? '+' : ''}${ld} leads (Meta-reported)` : null,
              cd !== undefined && cd !== 0 ? `CPL ${cd > 0 ? '↑' : '↓'}$${Math.abs(cd).toFixed(2)}` : null,
            ].filter(Boolean);
            if (changes.length > 0) lines.push(`  Change since prev: ${changes.join(' | ')}`);
          }
          if (r.diagnosis) lines.push(`  Diagnosis: ${r.diagnosis.slice(0, 150)}`);
        });
        if (type === 'diagnose-acme' && !target) lines.unshift('No Acme campaign found. Showing all campaigns:');
        // Creative read — derived from the latest non-excluded snapshot's creative rows
        if (target && (type === 'show-acme-performance' || type === 'diagnose-acme')) {
          const { creatives: campCreatives, fromSnapshot } = deriveCreativeMetricsFromLatestSnapshot(target.campaignId);
          if (campCreatives.length === 0) {
            lines.push('\nCreative records: not imported yet. Upload a Creative-level CSV from Meta Ads Manager via Update Metrics → View Breakdown.');
          } else {
            const withData = campCreatives.filter(cr => cr.spend > 0);
            const sorted = [...withData].sort((a, b) => (a.cpl || 999) - (b.cpl || 999));
            const best = sorted[0];
            const worst = sorted[sorted.length - 1];
            const paused = campCreatives.filter(cr => cr.status === 'paused' || cr.status === 'loser' || cr.status === 'archived');
            const snapNote = fromSnapshot ? ` — from snapshot ${new Date(fromSnapshot.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : '';
            const creativeLines: string[] = [`\nCreatives (${campCreatives.length} tracked${snapNote}):`];
            sorted.slice(0, 6).forEach(cr => {
              const cpl = cr.cpl > 0 ? `$${cr.cpl.toFixed(2)} CPL` : 'no CPL';
              const note = cr.notes ? ` — ${cr.notes.slice(0, 60)}` : '';
              creativeLines.push(`  ${cr.name}: $${cr.spend.toFixed(2)} spend · ${cr.leads} leads · ${cpl} · ${cr.status}${note}`);
            });
            if (best && worst && best.id !== worst.id && best.cpl > 0 && worst.cpl > 0) {
              creativeLines.push(`  → Strongest: ${best.name} at $${best.cpl.toFixed(2)} CPL`);
              creativeLines.push(`  → Weakest: ${worst.name} at $${worst.cpl.toFixed(2)} CPL`);
            } else if (best && best.cpl > 0) {
              creativeLines.push(`  → Strongest: ${best.name} at $${best.cpl.toFixed(2)} CPL`);
            }
            if (paused.length > 0) {
              creativeLines.push(`  → Paused/off: ${paused.map(cr => cr.name).join(', ')}`);
            }
            lines.push(creativeLines.join('\n'));
          }
        }
        lines.push('\nnext: Open Ads Analytics → View Breakdown to see Tracking + Attribution Notes and update history.');
        return lines.join('\n');
      }

      case 'compare-creatives': {
        // Creative truth derives from each campaign's latest non-excluded snapshot rows
        const campaignsForCreatives = readAdsCampaigns();
        const creatives = campaignsForCreatives.flatMap(c => deriveCreativeMetricsFromLatestSnapshot(c.id).creatives);
        if (creatives.length === 0) return 'No creatives saved yet. Open Ads Analytics → View Breakdown → Add Batch → Add Creative to track individual ad performance.';
        const sorted = [...creatives].sort((a, b) => (a.cpl || 999) - (b.cpl || 999));
        const withData = sorted.filter(cr => cr.spend > 0 && cr.cpl > 0);
        const lines = [`Creative Comparison (${creatives.length} creatives) — sorted by CPL, latest snapshot values:`];
        sorted.slice(0, 8).forEach((cr, i) => {
          const cpl = cr.cpl > 0 ? `$${cr.cpl.toFixed(2)}` : 'no data';
          const notesStr = cr.notes ? ` | Note: ${cr.notes.slice(0, 60)}` : '';
          lines.push(`${i + 1}. ${cr.name} — CPL: ${cpl} | Spend: $${cr.spend > 0 ? cr.spend.toFixed(2) : '0'} | Leads: ${cr.leads} | CTR: ${cr.ctr > 0 ? `${cr.ctr.toFixed(2)}%` : '—'} | ${cr.status}${notesStr}`);
        });
        if (withData.length >= 2) {
          const best = withData[0];
          const worst = withData[withData.length - 1];
          lines.push(`\nBest CPL: ${best.name} $${best.cpl.toFixed(2)} | Highest CPL: ${worst.name} $${worst.cpl.toFixed(2)} | Δ $${(worst.cpl - best.cpl).toFixed(2)}`);
        }
        return lines.join('\n');
      }

      case 'compare-ad-sets': {
        const structure2: { adSets?: Array<{ name: string; campaignId: string; status: string; targetCpl?: number; notes: string; spend?: number; leads?: number; cpl?: number; clicks?: number; landingPageViews?: number; budget?: number; budgetType?: string }> } = (() => {
          try { return JSON.parse(localStorage.getItem('war-room-ads-structure-v1') ?? '{}'); } catch { return {}; }
        })();
        const adSets = structure2.adSets ?? [];
        if (adSets.length === 0) return 'No ad sets saved yet. Open Ads Analytics → View Breakdown → Add Batch to track ad set performance.';
        const lines = [`Ad Set / Batch Comparison (${adSets.length} batches):`];
        adSets.forEach((a, i) => {
          const spendStr = a.spend ? ` | Spend: $${a.spend.toFixed(2)}` : '';
          const leadsStr = a.leads ? ` | Leads: ${a.leads}` : '';
          const cplStr = a.cpl ? ` | CPL: $${a.cpl.toFixed(2)}` : (a.spend && a.leads && a.leads > 0 ? ` | CPL: $${(a.spend / a.leads).toFixed(2)}` : '');
          const budgetStr = a.budget ? ` | Budget: $${a.budget}/day` : '';
          const targetStr = a.targetCpl ? ` | Target: $${a.targetCpl}` : '';
          lines.push(`${i + 1}. ${a.name} — ${a.status}${budgetStr}${spendStr}${leadsStr}${cplStr}${targetStr}`);
        });
        return lines.join('\n');
      }

      case 'what-ads-to-scale': {
        const scalable = getAllCampaignReadouts().filter(r => r.recommendation === 'Scale' || r.recommendation === 'Keep running');
        if (scalable.length === 0) return 'No campaigns currently marked to scale. Update your campaign recommendations in Ads Analytics.';
        const lines = ['Campaigns with scale signal (latest snapshot values):'];
        scalable.forEach(r => {
          const spendK = knownValue(r, 'spend');
          const leadsK = knownValue(r, 'leads');
          const cplK = knownValue(r, 'cpl');
          lines.push(`→ ${r.campaignName} — ${r.recommendation} | Spend: ${spendK !== null ? `$${spendK.toFixed(2)}` : 'unknown'} | Leads: ${leadsK !== null ? leadsK : 'missing from latest snapshot'}${cplK !== null ? ` | CPL $${cplK.toFixed(2)}` : ' | CPL unknown'}`);
        });
        lines.push('\nRule: Only scale 10–15% per 24h window. Do not scale without checking CPL trend.');
        return lines.join('\n');
      }

      case 'what-ads-to-cut': {
        const readoutsForCut = getAllCampaignReadouts();
        const cuts = readoutsForCut.filter(r => r.recommendation === 'Kill');
        const watching = readoutsForCut.filter(r => r.recommendation === 'Needs more data' && (knownValue(r, 'spend') ?? 0) > 50);
        const lines: string[] = [];
        if (cuts.length > 0) {
          lines.push('Cut / Kill:');
          cuts.forEach(r => {
            const spendK = knownValue(r, 'spend');
            const cplK = knownValue(r, 'cpl');
            lines.push(`✕ ${r.campaignName} — Spend: ${spendK !== null ? `$${spendK.toFixed(2)}` : 'unknown'} | CPL: ${cplK !== null ? `$${cplK.toFixed(2)}` : 'unknown (missing from latest snapshot)'}`);
          });
        }
        if (watching.length > 0) {
          lines.push('\nWatch closely (over $50 spend, still unclear):');
          watching.forEach(r => lines.push(`● ${r.campaignName} — Spend: $${knownValue(r, 'spend')!.toFixed(2)}`));
        }
        if (lines.length === 0) return 'No campaigns flagged to cut right now. All campaigns are either scaling or in hold/watch mode.';
        return lines.join('\n');
      }

      case 'what-campaigns-need-attention': {
        const attention = getAllCampaignReadouts().filter(r =>
          r.recommendation === 'Kill' || r.recommendation === 'Needs more data' || r.dataQuality === 'Unknown'
        );
        if (attention.length === 0) return 'No campaigns need immediate attention. All are either scaling or being monitored.';
        const campaignsById = new Map(readAdsCampaigns().map(c => [c.id, c]));
        const lines = [`${attention.length} campaign${attention.length !== 1 ? 's' : ''} need attention:`];
        attention.forEach(r => {
          const nextCheckIn = campaignsById.get(r.campaignId)?.nextCheckIn;
          lines.push(`→ ${r.campaignName} — ${r.recommendation} | ${r.dataQuality} data${nextCheckIn ? ` | Check-in: ${nextCheckIn}` : ''}`);
        });
        lines.push('\nnext: Open Ads Analytics → Update Metrics for each flagged campaign.');
        return lines.join('\n');
      }

      case 'show-update-history':
      case 'show-recent-ad-updates': {
        const updates: Array<{ campaignId: string; createdAt: string; sourceType: string; spend?: number; leads?: number; cpl?: number; confidence: string; reportingWindowLabel?: string; ignored?: boolean; correctionNote?: string }> = (() => {
          try { return JSON.parse(localStorage.getItem('war-room-ads-updates-v1') ?? '[]'); } catch { return []; }
        })();
        if (updates.length === 0) return 'No metric updates recorded yet. Use "Update Metrics" on any campaign in Ads Analytics to start tracking update history.';
        const ignoredCount = updates.filter(u => u.ignored).length;
        const activeUpdates = updates.filter(u => !u.ignored);
        const recent = updates.slice(0, 8);
        // Group by campaignId to label latest non-ignored per campaign
        const latestByCampaign = new Map<string, string>();
        activeUpdates.forEach(u => { if (!latestByCampaign.has(u.campaignId)) latestByCampaign.set(u.campaignId, u.createdAt); });
        const headerSuffix = ignoredCount > 0 ? ` · ${ignoredCount} excluded from dashboard` : '';
        const lines = [`Recent snapshots (${updates.length} total${headerSuffix}):`];
        recent.forEach((u, idx) => {
          const d = new Date(u.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
          const isLatest = !u.ignored && latestByCampaign.get(u.campaignId) === u.createdAt;
          const label = u.ignored ? ' [Excluded]' : isLatest ? ' [latest snapshot]' : '';
          const reportWin = u.reportingWindowLabel ? ` (${u.reportingWindowLabel})` : '';
          const metrics = [
            u.spend ? `$${u.spend.toFixed(0)} spend` : null,
            u.leads ? `${u.leads} leads` : null,
            u.cpl ? `CPL $${u.cpl.toFixed(2)}` : null,
          ].filter(Boolean).join(', ');
          // Change vs previous non-ignored entry for same campaign
          const prevForCampaign = activeUpdates.slice(activeUpdates.findIndex(a => a.createdAt === u.createdAt) + 1).find(p => p.campaignId === u.campaignId);
          const changeStr = !u.ignored && prevForCampaign && u.leads !== undefined && prevForCampaign.leads !== undefined
            ? ` | Δleads ${u.leads - prevForCampaign.leads > 0 ? '+' : ''}${u.leads - prevForCampaign.leads}` : '';
          const noteStr = u.correctionNote ? ` | note: ${u.correctionNote.slice(0, 60)}` : '';
          lines.push(`${d}${reportWin}${label} — ${u.sourceType} | ${metrics || 'no metrics'}${changeStr}${noteStr} | ${u.confidence} confidence`);
          void idx; // suppress unused var warning
        });
        return lines.join('\n');
      }

      // ── Knowledge extraction commands ─────────────────────────────────────────

      case 'extract-knowledge': {
        return [
          'To extract knowledge from an AI Response:',
          '1. Open AI Responses (/responses)',
          '2. Expand the response card',
          '3. Click "◈ Generate Knowledge + Tasks"',
          '4. Review the suggested knowledge items and rules',
          '5. Edit if needed, then save selected items',
          '\nThis generates reusable rules (not one-time campaign facts) and saves them to your Knowledge Base.',
          '\nnext: Open AI Responses to run the extraction on your latest saved response.',
        ].join('\n');
      }

      case 'extract-tasks-knowledge': {
        return [
          'To extract both tasks and knowledge from an AI Response:',
          '1. Open AI Responses (/responses)',
          '2. Expand the response card',
          '3. Click "◈ Generate Knowledge + Tasks"',
          '4. Review the Knowledge tab — edit or remove suggested items',
          '5. Review the Tasks tab — edit priority and category',
          '6. Click "Save X items" to write to Knowledge Base and Dashboard',
          '\nThe extractor separates reusable rules (saved to Knowledge Base) from campaign-specific facts (ignored) and actionable steps (saved to task board).',
          '\nnext: Navigate to /responses and open the latest response card.',
        ].join('\n');
      }

      case 'open-ai-responses': {
        return 'Navigate to /responses to open the AI Response Archive. From there you can extract knowledge and tasks from any saved response.';
      }

      case 'open-calendar': {
        return 'Calendar is in Daily Logs. Open /daily and switch to the Calendar tab at the top.';
      }

      case 'what-is-due-today': {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
        type RawTask = { text: string; done: boolean; dueDate: string; scheduledDate?: string; priority: string; section: string };
        type RawEvent = { title: string; date: string; type: string; completed?: boolean };
        const rawTasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as RawTask[];
        const calEvents = JSON.parse(localStorage.getItem('war-room-calendar-v1') ?? '[]') as RawEvent[];
        const dueTasks = rawTasks.filter(t => !t.done && (t.scheduledDate === today || (!t.scheduledDate && t.dueDate === 'today')));
        const dueEvents = calEvents.filter(e => e.date === today && !e.completed);
        if (dueTasks.length === 0 && dueEvents.length === 0) {
          return 'Nothing scheduled for today.\n\nNext: Open Calendar to add tasks or priorities.';
        }
        const ranked = rankJarvisItems(dueTasks.map(t => ({
          text: t.text, section: t.section, priority: t.priority as 'high' | 'medium' | 'low',
        })));
        const showing = Math.min(ranked.length, TOP);
        const lines = [`Due today — ${dueTasks.length} task${dueTasks.length !== 1 ? 's' : ''}${dueEvents.length ? `, ${dueEvents.length} event${dueEvents.length !== 1 ? 's' : ''}` : ''}`];
        ranked.slice(0, showing).forEach(t => lines.push(fmtTask(t)));
        if (dueTasks.length > showing) {
          lines.push(`… and ${dueTasks.length - showing} more. Say "show all" for the full list.`);
        }
        if (dueEvents.length > 0) {
          lines.push('');
          dueEvents.slice(0, 3).forEach(e => lines.push(`◈ ${e.title} (${e.type})`));
          if (dueEvents.length > 3) lines.push(`… and ${dueEvents.length - 3} more events.`);
        }
        const topTask = ranked[0];
        lines.push(`\nNext: Start with ${topTask ? `"${topTask.text}"` : 'the highest-priority item above'}.`);
        return lines.join('\n');
      }

      case 'what-is-overdue': {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
        type RawTask = { text: string; done: boolean; dueDate: string; scheduledDate?: string; priority: string; section: string };
        type RawEvent = { title: string; date: string; type: string; completed?: boolean };
        const rawTasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as RawTask[];
        const calEvents = JSON.parse(localStorage.getItem('war-room-calendar-v1') ?? '[]') as RawEvent[];
        const overdueTasks = rawTasks.filter(t => !t.done && t.scheduledDate && t.scheduledDate < today);
        const overdueEvents = calEvents.filter(e => e.date < today && !e.completed && e.type !== 'note');
        if (overdueTasks.length === 0 && overdueEvents.length === 0) {
          return 'No overdue tasks or events. Clean slate.\n\nNext: No immediate action — run "what is due today" to check today\'s load.';
        }
        const ranked = rankJarvisItems(overdueTasks.map(t => ({
          text: t.text, section: t.section, priority: t.priority as 'high' | 'medium' | 'low',
          date: t.scheduledDate,
        })));
        const showing = Math.min(ranked.length, TOP);
        const lines = [`Overdue — ${overdueTasks.length} task${overdueTasks.length !== 1 ? 's' : ''}${overdueEvents.length ? `, ${overdueEvents.length} event${overdueEvents.length !== 1 ? 's' : ''}` : ''}`];
        ranked.slice(0, showing).forEach(t => {
          const dateStr = t.date ? ` (was ${new Date(t.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})` : '';
          lines.push(`${fmtTask(t)}${dateStr}`);
        });
        if (overdueTasks.length > showing) {
          lines.push(`… and ${overdueTasks.length - showing} more. Say "show all" for the full list.`);
        }
        overdueEvents.slice(0, 3).forEach(e =>
          lines.push(`◈ ${e.title} — was ${new Date(e.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)
        );
        lines.push('\nNext: Pick the oldest high-priority item and either complete it now or reschedule it in Calendar.');
        return lines.join('\n');
      }

      case 'what-is-on-calendar-tomorrow': {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
        const tomorrowDate = (() => { const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA'); })();
        const tomorrowLabel = new Date(tomorrowDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        type RawTask = { text: string; done: boolean; dueDate: string; scheduledDate?: string; priority: string; section: string };
        type RawEvent = { title: string; date: string; type: string; startTime?: string; completed?: boolean };
        const rawTasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as RawTask[];
        const calEvents = JSON.parse(localStorage.getItem('war-room-calendar-v1') ?? '[]') as RawEvent[];
        const tomorrowTasks = rawTasks.filter(t => !t.done && (t.scheduledDate === tomorrowDate || (!t.scheduledDate && t.dueDate === 'tomorrow')));
        const tomorrowEvents = calEvents.filter(e => e.date === tomorrowDate && !e.completed);
        if (tomorrowTasks.length === 0 && tomorrowEvents.length === 0) {
          return `Nothing scheduled for ${tomorrowLabel}.\n\nNext: Open Calendar to plan tomorrow before you end today.`;
        }
        const ranked = rankJarvisItems(tomorrowTasks.map(t => ({
          text: t.text, section: t.section, priority: t.priority as 'high' | 'medium' | 'low',
        })));
        const showing = Math.min(ranked.length, TOP);
        const lines = [`${tomorrowLabel} — ${tomorrowTasks.length} task${tomorrowTasks.length !== 1 ? 's' : ''}${tomorrowEvents.length ? `, ${tomorrowEvents.length} event${tomorrowEvents.length !== 1 ? 's' : ''}` : ''}`];
        ranked.slice(0, showing).forEach(t => lines.push(fmtTask(t)));
        if (tomorrowTasks.length > showing) {
          lines.push(`… and ${tomorrowTasks.length - showing} more. Say "show all" to see everything.`);
        }
        const sortedEvents = [...tomorrowEvents].sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));
        sortedEvents.forEach(e => lines.push(`◈ ${e.startTime ? e.startTime + ' — ' : ''}${e.title} (${e.type})`));
        const topTask = ranked[0];
        lines.push(`\nNext: ${topTask ? `Lead with "${topTask.text}" first thing.` : 'Plan tomorrow before ending today.'}`);
        return lines.join('\n');
      }

      case 'show-this-week-calendar': {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
        type RawTask = { text: string; done: boolean; dueDate: string; scheduledDate?: string; section: string; priority: string };
        type RawEvent = { title: string; date: string; type: string };
        const rawTasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as RawTask[];
        const calEvents = JSON.parse(localStorage.getItem('war-room-calendar-v1') ?? '[]') as RawEvent[];
        const weekDays: string[] = [];
        for (let i = 0; i < 7; i++) {
          const d = new Date(today + 'T12:00:00');
          d.setDate(d.getDate() + i);
          weekDays.push(d.toLocaleDateString('en-CA'));
        }
        const weekTasks = rawTasks.filter(t => !t.done && t.scheduledDate && weekDays.includes(t.scheduledDate));
        const weekEvents = calEvents.filter(e => weekDays.includes(e.date));
        if (weekTasks.length === 0 && weekEvents.length === 0) {
          return 'Nothing explicitly scheduled this week — "today" bucket tasks still appear in Calendar.\n\nNext: Open Calendar and use Quick Add to schedule your key tasks.';
        }
        const lines = [`This week — ${weekTasks.length} task${weekTasks.length !== 1 ? 's' : ''}, ${weekEvents.length} event${weekEvents.length !== 1 ? 's' : ''} across 7 days`];
        let shownItems = 0;
        for (const day of weekDays) {
          const dt = rawTasks.filter(t => !t.done && t.scheduledDate === day);
          const de = calEvents.filter(e => e.date === day);
          if (!dt.length && !de.length) continue;
          const dayLabel = day === today
            ? 'Today'
            : new Date(day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
          lines.push(`\n${dayLabel}`);
          const ranked = rankJarvisItems(dt.map(t => ({ text: t.text, section: t.section, priority: t.priority as 'high' | 'medium' | 'low' })));
          if (!showAll && shownItems >= TOP) {
            lines.push(`  … (${dt.length + de.length} more items — say "show all" for full week)`);
            break;
          }
          ranked.slice(0, showAll ? undefined : Math.max(0, TOP - shownItems)).forEach(t => lines.push(`  ${fmtTask(t)}`));
          de.forEach(e => lines.push(`  ◈ ${e.title}`));
          shownItems += ranked.length + de.length;
        }
        const busiest = weekDays.reduce((best, day) => {
          const count = rawTasks.filter(t => !t.done && t.scheduledDate === day).length + calEvents.filter(e => e.date === day).length;
          const bestCount = rawTasks.filter(t => !t.done && t.scheduledDate === best).length + calEvents.filter(e => e.date === best).length;
          return count > bestCount ? day : best;
        }, weekDays[0]);
        const busiestLabel = busiest === today ? 'Today' : new Date(busiest + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' });
        lines.push(`\nNext: ${busiestLabel} is your heaviest day — protect your deep-work blocks.`);
        return lines.join('\n');
      }

      case 'summarize-today': {
        const { getDailyLogsStatic } = require('@/lib/dailyStore');
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
        type LogType = { date: string; dayStarted: boolean; dayEnded: boolean; checkIn?: { energyLevel: string; dayFocus: string }; briefing?: { top3: string }; priorities?: string[]; blockerNotes?: string[] };
        type TaskType = { done: boolean; dueDate: string; scheduledDate?: string; text: string; section: string; priority: string };
        const logs = getDailyLogsStatic() as LogType[];
        const todayLog = logs.find(l => l.date === today);
        const tasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as TaskType[];
        const todayTasks = tasks.filter(t => t.scheduledDate === today || (!t.scheduledDate && t.dueDate === 'today'));
        const openTasks = todayTasks.filter(t => !t.done);
        const doneTasks = todayTasks.filter(t => t.done);
        const todayDateLabel = new Date(today + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        const lines: string[] = [`Today — ${todayDateLabel}`];
        if (todayLog?.checkIn) {
          lines.push(`${todayLog.checkIn.energyLevel} energy · ${todayLog.checkIn.dayFocus} focus`);
        }
        const statusFlags = [];
        if (todayLog?.dayStarted) statusFlags.push('Day started');
        if (todayLog?.dayEnded) statusFlags.push('Day reviewed');
        if (statusFlags.length) lines.push(statusFlags.join(' · '));
        lines.push(`Tasks: ${doneTasks.length} done · ${openTasks.length} open`);
        if (todayLog?.priorities?.length) {
          lines.push(`\nPriorities for today:`);
          todayLog.priorities.slice(0, 3).forEach(p => lines.push(`• ${p}`));
        } else if (todayLog?.briefing?.top3) {
          lines.push(`\nTop 3: ${todayLog.briefing.top3.split('\n')[0]}`);
        }
        if (todayLog?.blockerNotes?.length) {
          lines.push(`\nBlockers: ${todayLog.blockerNotes.slice(0, 2).join(' | ')}`);
        }
        if (!todayLog) {
          lines.push('\nDay log not started yet.');
          lines.push('\nNext: Open Dashboard and click "Start My Day" to generate your briefing.');
        } else if (!todayLog.dayStarted) {
          lines.push('\nNext: Start your day from Dashboard to generate your briefing and priorities.');
        } else {
          const topOpen = rankJarvisItems(openTasks.map(t => ({ text: t.text, section: t.section, priority: t.priority as 'high' | 'medium' | 'low' })))[0];
          lines.push(`\nNext: ${topOpen ? `Continue with "${topOpen.text}".` : 'All tasks done — use this time for creative or learning.'}`);
        }
        return lines.join('\n');
      }

      // ─── Brain Index commands ──────────────────────────────────────────────────

      case 'audit-brain': {
        const summary = getBrainSummary();
        const TOP = showAll ? Infinity : 5;
        const lines: string[] = [
          `Readout: War Room brain health check complete. ${summary.totalItems} records indexed across ${summary.systems.filter(s => s.total > 0).length} systems.`,
          `System Trust: ${summary.needsActionCount} flagged for review · ${summary.staleCount} stale systems · ${summary.unsafeCount} unsafe knowledge`,
        ];
        // System-specific flag labels — "unsafe knowledge" only applies to Knowledge Base
        const NEEDS_REVIEW_LABEL: Record<string, string> = {
          knowledge: 'weak or unsafe rules',
          teas: 'study context needs review',
          ads: 'campaign signals need review',
          clients: 'client context needs review',
          jobs: 'job context needs review',
          tasks: 'task context needs review',
          calendar: 'calendar context needs review',
          responses: 'AI responses need review',
          rio: 'pipeline context needs review',
          daily: 'daily context needs review',
        };
        lines.push('');
        const activeSystems = summary.systems.filter(s => s.total > 0);
        for (const sys of activeSystems.slice(0, TOP)) {
          const flags: string[] = [];
          const reviewLabel = NEEDS_REVIEW_LABEL[sys.system] ?? 'needs review';
          if (sys.needsAction > 0)  flags.push(`${sys.needsAction} ${reviewLabel}`);
          if (sys.stale > 0)        flags.push(`${sys.stale} stale`);
          // unsafe only ever > 0 for knowledge system after the brainIndex fix
          if (sys.unsafe > 0)       flags.push(`${sys.unsafe} unsafe knowledge`);
          const flagStr = flags.length ? ` — ${flags.join(', ')}` : ' — current';
          // Only show ⚠ for stale; suppress '?' for unknown (many systems lack optional dates)
          const freshIcon = sys.freshness === 'stale' ? ' ⚠' : '';
          lines.push(`• ${sys.label}${freshIcon}${flagStr}`);
        }
        if (activeSystems.length > TOP) {
          lines.push(`… and ${activeSystems.length - TOP} more systems. Say "show all" to expand.`);
        }
        const topAttention = summary.systems.filter(s => s.needsAction > 0).sort((a, b) => b.needsAction - a.needsAction)[0];
        lines.push(`\nNext: ${topAttention ? `Review ${topAttention.label} — Jarvis should not rely on ${topAttention.needsAction} unverified item${topAttention.needsAction !== 1 ? 's' : ''} there.` : 'All War Room systems are current — Jarvis has clean context.'}`);
        return lines.join('\n');
      }

      case 'brain-attention': {
        const items = getBrainAttentionItems();
        const TOP = showAll ? Infinity : 5;
        if (items.length === 0) {
          return 'Readout: War Room systems are current. No items flagged for Jarvis review.\n\nNext: Run "audit brain" for a full system integrity check.';
        }
        const lines = [`Readout: ${items.length} item${items.length !== 1 ? 's' : ''} across War Room systems need review before Jarvis should rely on them.`, ''];
        const sysLabel: Record<BrainSystem, string> = {
          tasks: 'Task', calendar: 'Calendar', daily: 'Daily', knowledge: 'Knowledge',
          responses: 'AI Response', ads: 'Ads', clients: 'Client', rio: 'RIO',
          teas: 'TEAS', jobs: 'Jobs',
        };
        items.slice(0, TOP).forEach(item => {
          const sys = sysLabel[item.system] ?? item.system;
          const pri = item.priority === 'high' ? ' · High priority' : '';
          const reason = item.reason ? ` — ${item.reason}` : '';
          lines.push(`• ${sys}${pri} — ${item.title}${reason}`);
        });
        if (items.length > TOP) {
          lines.push(`… and ${items.length - TOP} more. Say "show all" to see everything.`);
        }
        const top = items[0];
        lines.push(`\nNext: Address ${sysLabel[top.system]} — "${top.title}" so Jarvis has accurate context there.`);
        return lines.join('\n');
      }

      case 'brain-active-blockers': {
        const all = buildBrainIndex();
        const blockers = all.filter(i =>
          (i.system === 'tasks' && i.sourceType === 'task' && i.status === 'blockers') ||
          (i.system === 'knowledge' && !i.canGuideJarvis) ||
          (i.needsAction && i.reason?.toLowerCase().includes('block'))
        ).sort((a, b) => {
          const ps: Record<string, number> = { high: 3, medium: 2, low: 1 };
          return (ps[b.priority] ?? 2) - (ps[a.priority] ?? 2);
        });
        const taskBlockers = all.filter(i => i.sourceType === 'task' && i.reason?.includes('blocker'));
        const combined = [...taskBlockers, ...blockers.filter(b => !taskBlockers.find(t => t.id === b.id))];
        if (combined.length === 0) {
          return 'Readout: No active blockers found across War Room systems.\n\nNext: Run "what needs attention" for full system integrity check.';
        }
        const TOP = showAll ? Infinity : 5;
        const lines = [`Readout: ${combined.length} active blocker${combined.length !== 1 ? 's' : ''} across War Room systems. Jarvis cannot reliably guide decisions while these are open.`, ''];
        combined.slice(0, TOP).forEach(b => {
          const label = b.system.charAt(0).toUpperCase() + b.system.slice(1);
          lines.push(`• ${label} — ${b.title}${b.reason ? ` (${b.reason})` : ''}`);
        });
        if (combined.length > TOP) lines.push(`… and ${combined.length - TOP} more. Say "show all".`);
        lines.push(`\nNext: Clear the top blocker — "${combined[0]?.title}" — to restore Jarvis context accuracy.`);
        return lines.join('\n');
      }

      case 'brain-stale-systems': {
        const stale = getBrainStaleItems();
        const summary = getBrainSummary();
        const staleSystems = summary.systems.filter(s => s.freshness === 'stale' || s.stale > 0);
        if (staleSystems.length === 0 && stale.length === 0) {
          return 'Readout: No stale War Room systems detected. Data freshness is current across all systems.\n\nNext: Run "audit brain" for full system integrity.';
        }
        const TOP = showAll ? Infinity : 5;
        const lines = [
          `Readout: ${staleSystems.length} stale War Room system${staleSystems.length !== 1 ? 's' : ''} detected. Jarvis context in these areas may not reflect current state.`, '',
        ];
        staleSystems.slice(0, 3).forEach(s => {
          lines.push(`• ${s.label} — ${s.stale} stale record${s.stale !== 1 ? 's' : ''} (${s.total} total in system)`);
        });
        if (stale.length > 0) {
          lines.push('\nStale context signals:');
          stale.slice(0, TOP).forEach(i => {
            const label = i.system.charAt(0).toUpperCase() + i.system.slice(1);
            lines.push(`• ${label} — ${i.title}`);
          });
          if (stale.length > TOP) lines.push(`… and ${stale.length - TOP} more. Say "show all".`);
        }
        const top = staleSystems[0];
        lines.push(`\nNext: Refresh ${top?.label ?? 'the stale system'} — current source records override archived context. Jarvis will use updated data immediately.`);
        return lines.join('\n');
      }

      case 'brain-client-priorities': {
        const clients = getBrainClientPriorities();
        if (clients.length === 0) {
          return 'Readout: Client context is current. Jarvis has safe client signals for all active accounts.\n\nNext: Check RIO pipeline for incoming leads.';
        }
        const TOP = showAll ? Infinity : 5;
        const lines = [`Readout: ${clients.length} client record${clients.length !== 1 ? 's' : ''} flagged. Jarvis client context needs update before recommendations can be trusted here.`, ''];
        clients.slice(0, TOP).forEach(c => {
          const pri = c.priority === 'high' ? ' · High priority' : '';
          lines.push(`• Client${pri} — ${c.title}${c.reason ? ` — ${c.reason}` : ''}`);
        });
        if (clients.length > TOP) lines.push(`… and ${clients.length - TOP} more. Say "show all".`);
        lines.push(`\nNext: Open Clients and update "${clients[0]?.title?.split(' — ')[0] ?? 'top client'}" — current source records override archived AI responses.`);
        return lines.join('\n');
      }

      case 'brain-campaign-priorities': {
        const campaigns = getBrainCampaignPriorities();
        if (campaigns.length === 0) {
          return 'Readout: Campaign signals are current. Jarvis has safe context across all tracked campaigns.\n\nNext: Run "show Acme performance" for a detailed readout.';
        }
        const TOP = showAll ? Infinity : 5;
        const lines = [`Readout: ${campaigns.length} campaign signal${campaigns.length !== 1 ? 's' : ''} flagged. These need a decision before Jarvis can recommend confidently.`, ''];
        campaigns.slice(0, TOP).forEach(c => {
          const type = c.sourceType === 'ad-campaign' ? 'Campaign' : c.sourceType === 'ad-set' ? 'Ad Set' : 'Creative';
          lines.push(`• ${type} — ${c.title}${c.reason ? ` — ${c.reason}` : ''}`);
        });
        if (campaigns.length > TOP) lines.push(`… and ${campaigns.length - TOP} more. Say "show all".`);
        const top = campaigns[0];
        lines.push(`\nNext: Open Ads Analytics — action "${top?.title}" (${top?.reason ?? 'review status'}) to restore clean campaign context.`);
        return lines.join('\n');
      }

      case 'brain-personal-priorities': {
        const personal = getBrainPersonalPriorities();
        if (personal.length === 0) {
          return 'Readout: Personal context signals are current. Tasks, TEAS, and Job context Jarvis is using are all up to date.\n\nNext: Review calendar for upcoming deadlines.';
        }
        const TOP = showAll ? Infinity : 5;
        const sysLabel: Record<string, string> = { tasks: 'Task', teas: 'TEAS', jobs: 'Jobs' };
        const lines = [`Readout: ${personal.length} personal-context signal${personal.length !== 1 ? 's' : ''} Jarvis is using to guide recommendations. These need attention.`, ''];
        personal.slice(0, TOP).forEach(i => {
          const sys = sysLabel[i.system] ?? i.system;
          const pri = i.priority === 'high' ? ' · High priority' : '';
          lines.push(`• ${sys}${pri} — ${i.title}${i.reason ? ` — ${i.reason}` : ''}`);
        });
        if (personal.length > TOP) lines.push(`… and ${personal.length - TOP} more. Say "show all".`);
        const top = personal[0];
        lines.push(`\nNext: Address ${sysLabel[top.system] ?? top.system} — "${top.title}" to keep Jarvis personal context current.`);
        return lines.join('\n');
      }

      case 'brain-safe-for-jarvis': {
        const safe = getBrainSafeForJarvis();
        const unsafe = getBrainUnsafeItems();
        const TOP = showAll ? Infinity : 5;
        const lines = [
          `Readout: Jarvis has safe context in ${safe.length} verified knowledge rule${safe.length !== 1 ? 's' : ''}. ${unsafe.length} rule${unsafe.length !== 1 ? 's' : ''} are flagged as unsafe and should not guide decisions.`,
          '',
        ];
        if (safe.length === 0) {
          lines.push('No verified safe-to-use knowledge found. Run "audit knowledge base" to score rules.');
        } else {
          lines.push('Safe-to-use context:');
          safe.slice(0, TOP).forEach(k => lines.push(`• ${k.title}`));
          if (safe.length > TOP) lines.push(`… and ${safe.length - TOP} more. Say "show all".`);
        }
        if (unsafe.length > 0) {
          lines.push(`\nWatch: ${unsafe.length} unsafe knowledge rule${unsafe.length !== 1 ? 's' : ''} — Jarvis will not use these until reviewed. Say "show unsafe knowledge" to inspect.`);
        }
        lines.push(`\nNext: Run "expert check knowledge base" to audit reasoning quality and expand the safe-to-use pool.`);
        return lines.join('\n');
      }

      // ── Assistant Commander ──────────────────────────────────────────────────

      case 'commander-mode':
      case 'command-briefing': {
        const rec = runAssistantCommander();
        const lines: string[] = [
          `Commander Readout: ${rec.readout}`,
          '',
          `Recommended Next Move: ${rec.nextMove}`,
          '',
          `Why This Move: ${rec.whyThisMove}`,
        ];
        if (rec.watchouts.length > 0) {
          lines.push('');
          lines.push('Watch:');
          rec.watchouts.forEach(w => lines.push(`• ${w}`));
        }
        lines.push('');
        lines.push(`Follow-up Action: ${rec.followUpAction}`);
        if (rec.confidence !== 'high') {
          lines.push('');
          lines.push(`Note: ${rec.confidence === 'low' ? 'Limited data in War Room — update your logs, task board, and TEAS tracker for stronger guidance.' : 'Some systems have sparse data — results are directional, not definitive.'}`);
        }
        return lines.join('\n');
      }

      case 'give-next-move':
      case 'decide-next-move': {
        const rec = runAssistantCommander();
        const lines: string[] = [
          `Move: ${rec.nextMove}`,
          '',
          `Why: ${rec.whyThisMove}`,
          '',
          `Next: ${rec.followUpAction}`,
        ];
        if (rec.watchouts.length > 0) {
          lines.push('');
          lines.push(`Watch: ${rec.watchouts[0]}`);
        }
        return lines.join('\n');
      }

      case 'what-should-first': {
        const rec = runAssistantCommander();
        const lines: string[] = [
          `First: ${rec.nextMove}`,
          '',
          `Why: ${rec.whyThisMove}`,
        ];
        if (rec.watchouts.length > 0) {
          lines.push(`Watch: ${rec.watchouts[0]}`);
        }
        return lines.join('\n');
      }

      case 'plan-next-2-hours': {
        const rec = runPlanNext2Hours();
        const lines: string[] = [
          `Commander Readout: ${rec.readout}`,
          '',
          '2-Hour Plan:',
          rec.nextMove,
          '',
          `Follow-up: ${rec.followUpAction}`,
        ];
        if (rec.watchouts.length > 0) {
          lines.push('');
          lines.push('Watch:');
          rec.watchouts.slice(0, 2).forEach(w => lines.push(`• ${w}`));
        }
        return lines.join('\n');
      }

      case 'plan-today-from-state': {
        const rec = runPlanTodayFromState();
        const lines: string[] = [
          `Commander Readout: ${rec.readout}`,
          '',
          'Today\'s Plan (from War Room state):',
          rec.nextMove,
          '',
          `End of Day: ${rec.followUpAction}`,
        ];
        if (rec.watchouts.length > 0) {
          lines.push('');
          lines.push('Watch:');
          rec.watchouts.slice(0, 2).forEach(w => lines.push(`• ${w}`));
        }
        if (rec.confidence !== 'high') {
          lines.push('');
          lines.push('Note: More accurate with a fuller task board, TEAS tracker, and daily log.');
        }
        return lines.join('\n');
      }

      // ── Brain Learning Loop (Phase 3.12E) — read-only, approval-gated ────────

      case 'run-brain-scan':
      case 'show-learning-loop': {
        const loop = getLearningLoopSummary();
        const TYPE_LABEL: Record<LearningOpportunityType, string> = {
          knowledge: 'Knowledge', task: 'Tasks', client: 'Clients', ads: 'Ads',
          rio: 'RIO', teas: 'TEAS', response: 'AI Responses', system: 'System',
        };
        if (loop.total === 0) {
          const tail = loop.pendingBrainUpdates > 0
            ? `\n\nWatch: ${loop.pendingBrainUpdates} Brain Update proposal${loop.pendingBrainUpdates !== 1 ? 's' : ''} still pending — say "review brain updates" to approve or reject.`
            : '';
          return `Readout: Brain scan complete. No learning opportunities found — the brain is working from current, reviewed context.${tail}\n\nNext: Keep the loop alive — re-scan after your next work block.`;
        }
        const lines = [
          `Readout: Brain scan complete. ${loop.total} learning opportunit${loop.total !== 1 ? 'ies' : 'y'} found — ${loop.highPriority.length} high priority, ${loop.staleContext} stale context item${loop.staleContext !== 1 ? 's' : ''}, ${loop.unsafeContext} unsafe.`,
          '',
        ];
        loop.opportunities.slice(0, TOP).forEach(o => {
          lines.push(`• ${TYPE_LABEL[o.type]} — ${o.title}`);
        });
        if (loop.opportunities.length > TOP) {
          lines.push(`… and ${loop.opportunities.length - TOP} more. Say "show all" or open Brain Room → Learning Loop.`);
        }
        if (loop.pendingBrainUpdates > 0) {
          lines.push('', `Watch: ${loop.pendingBrainUpdates} Brain Update proposal${loop.pendingBrainUpdates !== 1 ? 's' : ''} pending your approval.`);
        }
        lines.push('', 'Nothing is written automatically — every learning action goes through Brain Update approval.');
        const top = loop.opportunities[0];
        lines.push(`\nNext: Start with "${top.title}" — ${PROPOSED_ACTION_LABEL[top.proposedAction].toLowerCase()}, then say "review brain updates" to approve changes.`);
        return lines.join('\n');
      }

      case 'what-brain-learned': {
        const stats = getBrainUpdateStats();
        const store = getBrainUpdates();
        const safe = getBrainSafeForJarvis();
        const lines = [
          `Readout: The brain has ${stats.applied} applied update${stats.applied !== 1 ? 's' : ''} on record and ${safe.length} verified rule${safe.length !== 1 ? 's' : ''} safe for Jarvis to reason from.`,
        ];
        const applied = (store?.proposals ?? []).filter(p => p.status === 'applied').slice(-3).reverse();
        if (applied.length > 0) {
          lines.push('', 'Most recent approved learnings:');
          applied.forEach(p => lines.push(`• ${p.targetRecordLabel}${p.fieldName ? ` — ${p.fieldName} updated` : ''}`));
        } else {
          lines.push('', 'No approved learnings applied yet — the loop is observing, not writing.');
        }
        if (stats.pending > 0) {
          lines.push('', `Watch: ${stats.pending} proposal${stats.pending !== 1 ? 's' : ''} waiting for your decision.`);
        }
        lines.push('\nNext: Say "run brain scan" to surface what the brain should learn next.');
        return lines.join('\n');
      }

      case 'what-learn-next': {
        const opportunities = generateLearningOpportunities();
        if (opportunities.length === 0) {
          return 'Readout: Nothing urgent for the brain to learn. Context is current and reviewed.\n\nNext: Re-scan after your next work session — say "run brain scan".';
        }
        const lines = [
          `Readout: ${opportunities.length} thing${opportunities.length !== 1 ? 's' : ''} the brain should learn next, ranked by risk and confidence.`,
          '',
        ];
        opportunities.slice(0, TOP).forEach(o => {
          lines.push(`• ${o.title}`);
          lines.push(`  ${o.reason}`);
        });
        if (opportunities.length > TOP) lines.push(`… and ${opportunities.length - TOP} more. Say "show all".`);
        lines.push('', 'These are recommendations only — you approve every change through Brain Update.');
        lines.push(`\nNext: ${PROPOSED_ACTION_LABEL[opportunities[0].proposedAction]} for "${opportunities[0].title}".`);
        return lines.join('\n');
      }

      case 'what-is-missing-from-brain': {
        const allProposals = scanBrain();
        const missing = allProposals.filter(p => p.proposedAction === 'fill-field');
        if (missing.length === 0) {
          const loop = getLearningLoopSummary();
          const worth = loop.opportunities
            .filter(o => o.proposedAction === 'createKnowledge' || o.proposedAction === 'createTask')
            .slice(0, 3);
          const lines = [
            'Readout: No critical blank fields. The brain has current context across all tracked records.',
          ];
          if (worth.length > 0) {
            lines.push('', 'Still worth learning:');
            worth.forEach(o => lines.push(`• ${o.title} — ${o.reason}`));
            lines.push('', '(These are learning opportunities, not missing fields — say "what should Jarvis learn next" for the full list.)');
          }
          lines.push('\nNext: Re-scan after your next work session — say "run brain scan".');
          return lines.join('\n');
        }
        const URGENCY_RANK: Record<string, number> = { critical: 3, high: 2, medium: 1, low: 0 };
        const sorted = [...missing].sort((a, b) => (URGENCY_RANK[b.urgency] ?? 0) - (URGENCY_RANK[a.urgency] ?? 0));
        const lines = [
          `Readout: ${missing.length} blank field${missing.length !== 1 ? 's' : ''} the brain cannot use — these gaps affect Jarvis readouts, rankings, and follow-up logic.`,
          '',
        ];
        sorted.slice(0, TOP).forEach(p => {
          lines.push(`• ${p.targetRecordLabel} — ${p.fieldName}`);
          lines.push(`  ${p.reason}`);
        });
        if (missing.length > TOP) {
          lines.push(`… and ${missing.length - TOP} more. Say "show all" or open Brain Room → Brain Update.`);
        }
        lines.push('', 'Nothing writes automatically — fill these in Brain Update → guided fix.');
        lines.push(`\nNext: Open Brain Update, find "${sorted[0].targetRecordLabel}" and answer the guided question for ${sorted[0].fieldName}.`);
        return lines.join('\n');
      }

      case 'brain-update': {
        const stats = getBrainUpdateStats();
        const store = getBrainUpdates();
        if (!stats.lastScanAt) {
          return [
            'Brain Update — No scan data yet.',
            '',
            'Open Brain Health panel and click "Brain Update" to scan War Room stores for stale context.',
            'Scanner checks: clients, jobs, knowledge base, TEAS weak lessons, RIO prospects, daily log blockers, and invalid structured field values.',
          ].join('\n');
        }
        const scanDate = new Date(stats.lastScanAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const lines = [
          `Brain Update — Last scan: ${scanDate}`,
          '',
          `${stats.totalProposals} proposals | ${stats.pending} pending | ${stats.accepted} accepted | ${stats.applied} applied | ${stats.rejected} rejected`,
        ];
        if (stats.critical > 0) lines.push(`⚠ ${stats.critical} critical urgency — open Brain Update to review.`);
        if (stats.high > 0) lines.push(`${stats.high} high-priority pending.`);
        // Flag invalid date field proposals specifically
        const badDateProposals = store?.proposals.filter(p =>
          p.proposedAction === 'correction' &&
          p.fieldName && getFieldType(p.targetSystem, p.fieldName) === 'date' &&
          p.status !== 'applied' && p.status !== 'rejected',
        ) ?? [];
        if (badDateProposals.length > 0) {
          lines.push('');
          lines.push(`⚠ ${badDateProposals.length} date field${badDateProposals.length !== 1 ? 's' : ''} contain${badDateProposals.length === 1 ? 's' : ''} non-date text. Jarvis cannot compute overdue/upcoming dates until corrected.`);
          badDateProposals.slice(0, 2).forEach(p =>
            lines.push(`  • ${p.targetRecordLabel} /${p.fieldName}: "${p.currentValue.slice(0, 40)}"`)
          );
        }
        if (stats.accepted > 0) lines.push(``, `${stats.accepted} accepted and ready — say "apply accepted brain updates" or open Brain Update panel to apply.`);
        lines.push('', 'Next: Brain Health → Brain Update → review proposals → Apply Accepted.');
        return lines.join('\n');
      }

      case 'show-brain-update-proposals': {
        const stats = getBrainUpdateStats();
        const store = getBrainUpdates();
        if (!stats.lastScanAt || !store) {
          return [
            'Brain Update Proposals — No scan data yet.',
            '',
            'Open Brain Health → Brain Update and click Scan Brain to generate proposals.',
          ].join('\n');
        }
        const scanDate = new Date(stats.lastScanAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const lines = [
          `Brain Update Proposals — Last scan: ${scanDate}`,
          '',
          `Total: ${stats.totalProposals} | Pending: ${stats.pending} | Accepted: ${stats.accepted} | Applied: ${stats.applied} | Rejected: ${stats.rejected}`,
        ];
        const pending = store.proposals.filter(p => p.status === 'pending' || p.status === 'edited');
        // Surface invalid date field proposals at the top
        const badDateProposals2 = pending.filter(p =>
          p.proposedAction === 'correction' && p.fieldName && getFieldType(p.targetSystem, p.fieldName) === 'date'
        );
        if (badDateProposals2.length > 0) {
          lines.push('', `⚠ ${badDateProposals2.length} date field${badDateProposals2.length !== 1 ? 's' : ''} contain non-date text:`);
          badDateProposals2.forEach(p =>
            lines.push(`  • ${p.targetRecordLabel} /${p.fieldName}: "${p.currentValue.slice(0, 40)}"`)
          );
        }
        if (pending.length > 0) {
          lines.push('', 'Pending proposals:');
          pending.slice(0, 3).forEach(p => {
            const urgencyTag = p.urgency === 'critical' ? ' ⚠' : p.urgency === 'high' ? ' ↑' : '';
            const actionTag = p.proposedAction === 'correction' ? ' [correction]' : '';
            lines.push(`• [${p.targetSystem}] ${p.targetRecordLabel}${urgencyTag}${actionTag}`);
          });
          if (pending.length > 3) lines.push(`  … and ${pending.length - 3} more.`);
        }
        if (stats.accepted > 0) {
          lines.push('', `${stats.accepted} accepted and ready to apply — say "apply accepted brain updates" or use the Brain Update panel.`);
        }
        if (stats.pending === 0 && stats.accepted === 0) {
          lines.push('', 'No pending proposals. Re-scan to check current state.');
        }
        return lines.join('\n');
      }

      case 'apply-brain-updates': {
        const stats = getBrainUpdateStats();
        if (!stats.lastScanAt) {
          return [
            'Apply Brain Updates — No scan data yet.',
            '',
            'Run "brain update" first to scan stores and generate proposals.',
            'Then accept proposals in Brain Health → Brain Update, and apply from there.',
          ].join('\n');
        }
        if (stats.accepted === 0) {
          const hasPending = stats.pending > 0;
          const lines = [
            'Apply Brain Updates — No accepted proposals are ready.',
            '',
            hasPending
              ? `There ${stats.pending === 1 ? 'is' : 'are'} ${stats.pending} pending proposal${stats.pending !== 1 ? 's' : ''} waiting for review.`
              : 'No pending proposals. Run a new scan to check current state.',
          ];
          if (hasPending) lines.push('', 'Open Brain Health → Brain Update → review proposals → Accept → Apply Accepted.');
          return lines.join('\n');
        }
        return [
          `Apply Brain Updates — ${stats.accepted} accepted proposal${stats.accepted !== 1 ? 's' : ''} ready.`,
          '',
          'For safety, writes are applied through the Brain Update panel — not from Jarvis chat.',
          'Only accepted proposals are applied. Pending and rejected proposals are never touched.',
          '',
          'Next: Open Brain Health → Brain Update → press "Apply Accepted" button.',
        ].join('\n');
      }

      case 'correct-brain-update': {
        const stats = getBrainUpdateStats();
        const store = getBrainUpdates();
        if (!stats.lastScanAt || !store) {
          return [
            'Correct Brain Update — No scan data yet.',
            '',
            'Run "brain update" first to generate proposals.',
          ].join('\n');
        }
        const corrections = store.proposals.filter(p => p.proposedAction === 'correction' && (p.status === 'pending' || p.status === 'edited'));
        const applied = store.proposals.filter(p => p.status === 'applied');
        const lines = ['Correct Brain Update — Applied updates can be corrected safely.', ''];
        if (corrections.length > 0) {
          lines.push(`${corrections.length} correction proposal${corrections.length !== 1 ? 's' : ''} pending:`);
          corrections.slice(0, 3).forEach(p => lines.push(`• ${p.targetRecordLabel} /${p.fieldName ?? ''}`));
          lines.push('', 'Open Brain Health → Brain Update → Pending tab → Accept correction → Apply Accepted.');
        } else if (applied.length > 0) {
          lines.push(`${applied.length} applied update${applied.length !== 1 ? 's' : ''} on record.`);
          lines.push('', 'To correct: open Brain Health → Brain Update → Applied tab → Correct button → type correct value → Create → accept → Apply Accepted.');
          lines.push('', 'Correction creates a new pending proposal. The original applied entry is preserved as audit history.');
        } else {
          lines.push('No applied updates to correct yet.');
        }
        return lines.join('\n');
      }

      case 'reopen-brain-update': {
        const stats = getBrainUpdateStats();
        const store = getBrainUpdates();
        const lines = ['Reopen Brain Update — Correction flow.', ''];
        if (!stats.lastScanAt || !store) {
          lines.push('No Brain Update data yet. Run "brain update" to scan first.');
          return lines.join('\n');
        }
        lines.push('How to reopen / correct an applied Brain Update:');
        lines.push('');
        lines.push('1. Open Brain Health panel → Brain Update button');
        lines.push('2. Click the Applied tab');
        lines.push('3. Find the applied update → click "Correct"');
        lines.push('4. Type the correct value in the inline field → click Create');
        lines.push('5. This creates a new pending correction proposal (original preserved)');
        lines.push('6. Go to Pending tab → Accept the correction → Apply Accepted');
        if (stats.needsCorrection > 0) {
          lines.push('', `${stats.needsCorrection} correction proposal${stats.needsCorrection !== 1 ? 's' : ''} already pending — check Pending tab.`);
        }
        return lines.join('\n');
      }

      case 'extract-brain-context': {
        return [
          'Extract Brain Context — Local context extraction.',
          '',
          'Each pending Brain Update proposal has an "extract" button next to the value field.',
          'It reads available War Room data (client notes, offers, job records, prospect info) and suggests a value.',
          '',
          'This is local-only — no API, no AI generation. Confidence is always labeled.',
          'Low-confidence extractions still require your edit before accepting.',
          '',
          'Next: Open Brain Health → Brain Update → find a pending proposal → click "extract" next to the value.',
        ].join('\n');
      }

      // ── Guided Brain Update (Phase 3.12G) — read-only guidance ────────────

      case 'guide-brain-update': {
        const stats = getBrainUpdateStats();
        const store = getBrainUpdates();
        if (!stats.lastScanAt || !store) {
          return [
            'Guided Brain Update — no scan data yet.',
            '',
            'Open Brain Room → Brain Update → Scan Brain first.',
            'After the scan, each pending proposal gets a ◈ Guided fix block: Jarvis asks the question, you answer in plain English, and Extract Proposal turns it into a value.',
            '',
            'Next: Say "open brain room", run the scan, then say "what question should I answer".',
          ].join('\n');
        }
        const pending = store.proposals.filter(p => p.status === 'pending' || p.status === 'edited');
        const answerable = pending.filter(p => buildGuidedQuestion(p) !== null);
        const lines = [
          `Guided Brain Update — ${pending.length} pending proposal${pending.length !== 1 ? 's' : ''}, ${answerable.length} with a guided question ready.`,
        ];
        if (answerable.length > 0) {
          lines.push('', 'Answer these:');
          answerable.slice(0, 3).forEach(p => {
            const q = buildGuidedQuestion(p);
            lines.push(`• ${p.targetRecordLabel} — ${q?.question ?? ''}`);
          });
          if (answerable.length > 3) lines.push(`  … and ${answerable.length - 3} more.`);
        } else if (pending.length === 0) {
          lines.push('', 'Nothing pending. Re-scan after your next work block to surface new gaps.');
        }
        lines.push('', 'Flow: Brain Room → Brain Update → ◈ Guided fix → answer in plain English → Extract Proposal → Use as proposed value → Accept → Apply.');
        lines.push('Extraction is local and deterministic — no AI, no API. Nothing writes until you Accept and Apply.');
        return lines.join('\n');
      }

      case 'what-brain-question': {
        const store = getBrainUpdates();
        const URGENCY_RANK: Record<string, number> = { critical: 3, high: 2, medium: 1, low: 0 };
        const pending = (store?.proposals ?? [])
          .filter(p => p.status === 'pending' || p.status === 'edited')
          .sort((a, b) => (URGENCY_RANK[b.urgency] ?? 0) - (URGENCY_RANK[a.urgency] ?? 0));
        const answerable: Array<{ p: (typeof pending)[number]; q: GuidedQuestion }> = [];
        for (const prop of pending) {
          const q = buildGuidedQuestion(prop);
          if (q) answerable.push({ p: prop, q });
        }
        if (answerable.length === 0) {
          return [
            'No question waiting. The brain has no pending proposals with a guided fix.',
            '',
            'Next: Run "brain scan" or open Brain Room → Brain Update → Scan Brain to check for stale context.',
          ].join('\n');
        }
        const { p, q } = answerable[0];
        const rest = answerable.length - 1;
        return [
          `Answer this first: ${p.targetRecordLabel} — ${q.missing.toLowerCase()}.`,
          '',
          `Question: ${q.question}`,
          `Why: ${q.why}`,
          `Example answer: ${q.exampleAnswer}`,
          '',
          `Where: Brain Room → Brain Update → ${p.targetRecordLabel} → ◈ Guided fix.${rest > 0 ? ` ${rest} more question${rest !== 1 ? 's' : ''} after this one.` : ''}`,
        ].join('\n');
      }

      case 'extract-guided-answer': {
        return [
          'Extract Answer — runs inside the Brain Update modal, not from chat.',
          '',
          '1. Open Brain Room → Brain Update → pick a pending proposal → ◈ Guided fix.',
          '2. Type your answer in plain English — "tomorrow", "next Friday", "in 3 days", or a real sentence.',
          '3. Press Extract Proposal. Extraction is local and deterministic — no AI, no API.',
          '4. Review the value, confidence, and risk. Then Use as proposed value → Accept → Apply.',
          '',
          'Vague answers (idk, later, soon, maybe) are rejected with a fix hint.',
          'Nothing is written from the answer box — every value still passes Accept and Apply.',
        ].join('\n');
      }

      case 'pwa-status': {
        return [
          'PWA / App Status',
          '',
          'War Room is a local Next.js app — no cloud, no sync.',
          'A PWA manifest is installed: app name "Roland War Room", theme dark/cyan.',
          '',
          'Current limitations:',
          '· Full PWA install (offline shell) requires HTTPS — not available on local network HTTP.',
          '· Service worker not active on http://[local-ip]:3000.',
          '· Push notifications: not supported (local-only app).',
          '· Data: stored in browser localStorage — no background sync.',
          '',
          'To get a phone URL: run  npm run dev -- --hostname 0.0.0.0  and open the network URL from the terminal.',
          'To get full PWA install: deploy to Vercel at HTTPS.',
        ].join('\n');
      }

      case 'phone-mode': {
        return [
          'Phone Setup',
          '',
          '1. On your Mac, run:  npm run dev -- --hostname 0.0.0.0',
          '2. Terminal shows a Network URL like:  http://10.0.0.X:3000',
          '3. On your phone (same Wi-Fi), open that URL in Safari or Chrome.',
          '',
          'Add to Home Screen:',
          '   iOS Safari → Share → Add to Home Screen.',
          '   Android Chrome → Menu → Add to Home Screen.',
          '',
          'Important: data is stored in the phone browser — not synced with Mac.',
          'To share data between devices: Export backup on one → Import on the other.',
        ].join('\n');
      }

      case 'install-app': {
        return [
          'Install War Room as an App',
          '',
          'iOS (Safari):',
          '1. Open the War Room URL in Safari.',
          '2. Tap the Share button (box with arrow).',
          '3. Tap "Add to Home Screen".',
          '4. Tap "Add" — it will appear on your home screen as "War Room".',
          '',
          'Android (Chrome):',
          '1. Open the URL in Chrome.',
          '2. Tap the three-dot menu.',
          '3. Tap "Add to Home Screen" or "Install App".',
          '',
          'Note: Full offline PWA install requires HTTPS.',
          'On local network HTTP, install will work as a web shortcut, not a full PWA.',
        ].join('\n');
      }

      case 'how-to-use-on-phone': {
        return [
          'Using War Room on Phone',
          '',
          '1. Start dev server:  npm run dev -- --hostname 0.0.0.0',
          '2. Get network URL from terminal output.',
          '3. Open URL on phone (same Wi-Fi).',
          '',
          'Navigation:',
          '   Tap ☰ (top left) to open the sidebar / nav menu.',
          '   Tap outside the menu or navigate to a page to close it.',
          '',
          'Jarvis on phone:',
          '   Tap the orb to use voice (if browser allows mic).',
          '   Or type commands in the text input below the orb.',
          '   Long Jarvis responses scroll — swipe up inside the response box.',
          '',
          'Brain Update modal:',
          '   Scrolls internally — swipe inside the proposal list.',
          '',
          'Data:',
          '   Each browser has its own localStorage.',
          '   Export on one device → Import on another to share data.',
          '   Reminders only work while the browser tab is open.',
        ].join('\n');
      }

      default:
        return null;
    }
  } catch {
    return `Could not read data for this command. Try running it individually.`;
  }
}
