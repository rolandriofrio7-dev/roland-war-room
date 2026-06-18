/**
 * Universal Jarvis Intent Router
 * ---------------------------------
 * Runs before regex pattern matching in commandParser.
 *
 * Pipeline:
 *   normalizeInput → stripWakeWords → matchAlias → detectEntities → return IntentResult
 *
 * Responsibilities:
 * - Wake word detection and stripping (hey jarvis, yo jarvis, etc.)
 * - Alias matching: "overdue" → what-is-overdue, "acme" → show-acme-performance
 * - Confidence scoring: high (exact), medium (partial/entity), low (ambiguous)
 * - Entity detection for smart "not recognized" messages
 * - navPath resolution for navigate aliases
 *
 * Does NOT: call any API, modify state, or format responses.
 * Those belong to commandResponses + jarvisResponseIntelligence.
 */

import type { CommandType } from './voiceTypes';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface IntentResult {
  normalizedText: string;   // lowercase, trimmed, punctuation stripped
  cleanedText: string;      // wake-word-stripped text for regex fallback
  commandType?: CommandType;
  confidence: 'high' | 'medium' | 'low';
  routeReason?: string;
  isWakeOnly?: boolean;
  needsClarification?: boolean;
  clarificationPrompt?: string;
  detectedEntities?: string[];
  navPath?: string;
  wakeStripped?: boolean;
}

// ─── Wake words ───────────────────────────────────────────────────────────────

const WAKE_WORDS: string[] = [
  'hey jarvis',
  'yo jarvis',
  'ok jarvis',
  'okay jarvis',
  'hey assistant',
  'war room',
  'commander',
  'jarvis',    // must come after compound "hey jarvis" etc.
  'assistant',
];

// ─── Normalizer ───────────────────────────────────────────────────────────────

/** Normalize: lowercase, trim, collapse whitespace, normalize apostrophes. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[''""′″]/g, "'") // smart quotes
    .replace(/[!?,;:.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─── Wake word stripping ──────────────────────────────────────────────────────

interface StripResult {
  cleaned: string;
  hadWake: boolean;
}

function stripWakeWords(normalized: string): StripResult {
  for (const w of WAKE_WORDS) {
    if (normalized === w) return { cleaned: '', hadWake: true };
    if (normalized.startsWith(w + ' ')) return { cleaned: normalized.slice(w.length).trim(), hadWake: true };
    if (normalized.startsWith(w + ',')) return { cleaned: normalized.slice(w.length + 1).trim(), hadWake: true };
  }
  return { cleaned: normalized, hadWake: false };
}

// ─── Alias map ────────────────────────────────────────────────────────────────

interface AliasEntry {
  aliases: string[];
  type: CommandType;
  navPath?: string;
  confidence?: 'high' | 'medium';
}

const ALIAS_MAP: AliasEntry[] = [

  // ── Calendar / Daily ────────────────────────────────────────────────────────
  {
    aliases: [
      'due today', 'tasks today', 'today tasks', "what's due", "what's due today",
      'what do i have today', 'today', 'my tasks today', 'what is due today',
      "what's on today", 'show today tasks', "today's tasks", 'list today tasks',
    ],
    type: 'what-is-due-today',
  },
  {
    aliases: [
      'overdue', 'show overdue', 'overdue tasks', "what's overdue", 'what is overdue',
      "what's late", 'late tasks', 'past due', 'show late tasks', 'what is late',
      'show past due', 'list overdue',
    ],
    type: 'what-is-overdue',
  },
  {
    aliases: [
      'tomorrow', 'tomorrow tasks', 'calendar tomorrow', "what's tomorrow",
      'what do i have tomorrow', 'what is on tomorrow', 'what is on calendar tomorrow',
      "tomorrow's tasks", 'show tomorrow', 'list tomorrow', 'tomorrows tasks',
    ],
    type: 'what-is-on-calendar-tomorrow',
  },
  {
    aliases: [
      'this week', 'weekly calendar', 'week view', 'tasks this week',
      "what's this week", 'what do i have this week', 'show week',
      'show this week', 'week schedule', "this week's tasks", 'week tasks',
    ],
    type: 'show-this-week-calendar',
  },
  {
    aliases: [
      "how does today look", 'summarize today', "how's today", 'today summary',
      'today status', "what's going on today", 'day summary', 'summarize my day',
    ],
    type: 'summarize-today',
  },

  // ── Show all (expand last response) ─────────────────────────────────────────
  {
    aliases: [
      'show all', 'show full list', 'expand', 'list everything', 'full list',
      'show everything', 'see all', 'all of them', 'list all', 'show more',
      'give me everything', 'full results',
    ],
    type: 'show-all',
  },

  // ── Ads ─────────────────────────────────────────────────────────────────────
  {
    aliases: [
      'acme', 'show acme', 'acme performance', 'how is acme doing',
      "what's going on with acme", 'read acme', 'show campaign performance',
      "how's acme", 'acme status', 'acme metrics', 'check acme',
      'acme results', 'acme stats',
    ],
    type: 'show-acme-performance',
  },
  {
    aliases: [
      'diagnose acme', "what's wrong with acme", 'analyze acme',
      'audit acme', 'acme diagnosis', 'whats wrong with acme',
      'fix acme', 'acme problems',
    ],
    type: 'diagnose-acme',
  },
  {
    aliases: [
      'compare creatives', 'creative comparison', 'what creative is winning',
      'what creative is carrying', 'which ad is carrying', 'winning creative',
      'best creative', 'worst creative', 'top creative', 'weakest creative',
      'creative performance', 'which creative is best', 'ad creative comparison',
    ],
    type: 'compare-creatives',
  },
  {
    aliases: [
      'compare ad sets', 'compare batches', 'ad set comparison', 'batch comparison',
      'compare adsets', 'adset comparison', 'batch performance', 'ad batches',
    ],
    type: 'compare-ad-sets',
  },
  {
    aliases: [
      'what ads should i scale', 'what to scale', 'scale candidates',
      'what ads are scaling', 'best performers', 'what should i scale',
      'ads to scale', 'scale these ads',
    ],
    type: 'what-ads-to-scale',
  },
  {
    aliases: [
      'what ads should i cut', 'what to cut', 'cut candidates',
      'kill these ads', 'what ads to kill', 'worst performers',
      'ads to cut', 'what should i kill',
    ],
    type: 'what-ads-to-cut',
  },
  {
    aliases: [
      'campaign performance', 'summarize campaigns', 'all campaigns',
      'campaign summary', 'show all campaigns', 'what campaigns', 'all ads',
    ],
    type: 'summarize-campaign-performance',
  },
  {
    aliases: [
      'what campaigns need attention', 'which campaigns need work',
      'campaign issues', 'campaigns to check', 'campaigns needing attention',
    ],
    type: 'what-campaigns-need-attention',
  },
  {
    aliases: [
      'recent ad updates', 'ad updates', 'show ad updates', 'latest ad updates',
    ],
    type: 'show-recent-ad-updates',
  },
  {
    aliases: [
      'ad update history', 'update history', 'show update history',
    ],
    type: 'show-update-history',
  },

  // ── Knowledge ────────────────────────────────────────────────────────────────
  {
    aliases: [
      'audit knowledge', 'audit my knowledge base', 'knowledge audit',
      'knowledge health', 'check knowledge health', 'knowledge base health',
    ],
    type: 'audit-knowledge-base',
  },
  {
    aliases: [
      'unsafe knowledge', 'what knowledge is unsafe', 'what knowledge should jarvis not use',
      'risky knowledge', 'dangerous knowledge', 'jarvis unsafe knowledge',
      'knowledge jarvis cant use', 'what rules are risky',
    ],
    type: 'what-knowledge-unsafe-jarvis',
  },
  {
    aliases: [
      'weak knowledge', 'show weak knowledge', 'cleanup knowledge',
      'what should i clean up', 'knowledge needs improvement',
      'poor knowledge', 'low quality knowledge', 'fix knowledge',
    ],
    type: 'show-weak-knowledge',
  },
  {
    aliases: [
      'expert check knowledge', 'expert check my knowledge', 'reasoning audit',
      'audit reasoning quality', 'check reasoning', 'knowledge reasoning check',
      'expert reasoning', 'knowledge reasoning',
    ],
    type: 'expert-check-knowledge-base',
  },
  {
    aliases: [
      'knowledge that needs review', 'outdated knowledge', 'stale knowledge',
      'needs review knowledge', 'knowledge to verify', 'verify knowledge',
    ],
    type: 'show-knowledge-needs-review',
  },
  {
    aliases: [
      'show meta ads playbook', 'meta ads playbook', 'meta playbook',
      'meta ads rules', 'meta knowledge',
    ],
    type: 'show-meta-ads-playbook',
  },
  {
    aliases: [
      'high confidence rules', 'strongest knowledge', 'best knowledge',
      'trusted knowledge', 'reliable knowledge',
    ],
    type: 'show-high-confidence-rules',
  },

  // ── AI Responses ─────────────────────────────────────────────────────────────
  {
    aliases: [
      'responses', 'ai responses', 'response archive',
      'show responses', 'go to responses',
    ],
    type: 'open-ai-responses',
  },
  {
    aliases: [
      'turn this into knowledge', 'extract knowledge', 'save as knowledge',
      'make this a playbook rule', 'extract from this', 'save to knowledge',
    ],
    type: 'extract-knowledge',
  },
  {
    aliases: [
      'ai action items', 'open action items', 'what ai tasks are open',
      'action items from responses', 'open action items',
    ],
    type: 'show-ai-action-items',
  },
  {
    aliases: [
      'what was last', 'last response', 'show last response', 'replay last',
      "what's the last response",
    ],
    type: 'what-was-last',
  },

  // ── RIO Agency ───────────────────────────────────────────────────────────────
  {
    aliases: [
      'rio priorities', 'show rio priorities', 'who should i contact',
      'who should i outreach', 'rio outreach', 'top rio leads', 'best leads to contact',
      'rank rio leads', 'rio lead rankings',
    ],
    type: 'rank-rio-leads',
  },
  {
    aliases: [
      'warm leads', 'show warm leads', 'warm rio leads', 'medium leads',
    ],
    type: 'show-warm-rio-leads',
  },
  {
    aliases: [
      'hot leads', 'show hot leads', 'hot rio leads', 'hot prospects',
    ],
    type: 'show-hot-rio-leads',
  },
  {
    aliases: [
      'follow ups due', 'follow-ups due', 'follow ups', 'what follow ups',
      'overdue follow ups', 'who to follow up with', 'follow up today',
    ],
    type: 'follow-ups-due',
  },
  {
    aliases: [
      'outreach ready', 'who is ready for outreach', 'show outreach',
      'prospects ready', 'prospects to contact', 'show outreach ready',
    ],
    type: 'show-outreach-ready',
  },
  {
    aliases: [
      'rio pipeline', 'agency pipeline', 'summarize pipeline', 'rio summary',
      'summarize agency pipeline',
    ],
    type: 'summarize-agency-pipeline',
  },
  {
    aliases: [
      'what leads to contact today', 'leads to contact today', 'rio leads today',
      'who to contact today',
    ],
    type: 'what-leads-to-contact-today',
  },
  {
    aliases: [
      'local opportunities', 'show opportunities', 'local opps',
      'show local opportunities',
    ],
    type: 'show-local-opportunities',
  },
  {
    aliases: [
      'lead intakes', 'show intakes', 'recent intakes', 'show recent intakes',
    ],
    type: 'show-recent-intakes',
  },

  // ── Day workflow ─────────────────────────────────────────────────────────────
  {
    aliases: [
      "what should i do", "what should i do next", "next move", "what now",
      "what's next", "guide me", "what do i do", "what do i do next",
      "what's my next move", "what should i start with",
    ],
    type: 'what-next',
  },
  {
    aliases: [
      'start my day', 'start day', 'morning check in', 'start morning',
      'begin my day', 'open start day', 'begin day', 'kick off my day',
    ],
    type: 'start-day',
  },
  {
    aliases: [
      'end my day', 'end day', 'day review', 'end of day review', 'finish day',
      'close out my day', 'open end day', 'wrap up my day', 'finish my day',
    ],
    type: 'end-day',
  },
  {
    aliases: [
      'read briefing', 'read my briefing', 'what is my briefing',
      "what's my briefing", 'morning briefing', 'show briefing',
      'briefing', 'show my briefing',
    ],
    type: 'read-briefing',
  },
  {
    aliases: [
      'read top 3', 'show top 3', 'my top 3', 'top 3',
      'what are my top 3', 'top three', 'top priorities',
    ],
    type: 'read-top3',
  },
  {
    aliases: [
      'show tasks', 'my tasks', 'task list', 'what tasks do i have',
      'show task board', 'show my tasks', 'list tasks',
    ],
    type: 'show-tasks',
  },
  {
    aliases: [
      'show unfinished', 'unfinished tasks', 'incomplete tasks',
      'what is unfinished', "what's unfinished", 'not done tasks',
    ],
    type: 'show-unfinished',
  },
  {
    aliases: [
      'read blockers', 'my blockers',
    ],
    type: 'read-blockers',
  },
  {
    aliases: [
      'move unfinished to tomorrow', 'roll over tasks', 'rollover tasks',
      'move tasks to tomorrow',
    ],
    type: 'move-unfinished-tomorrow',
  },
  {
    aliases: [
      'mark today important', 'flag today', 'important day',
    ],
    type: 'mark-today-important',
  },

  // ── Brain Index ──────────────────────────────────────────────────────────────
  {
    aliases: [
      'audit my war room brain', 'audit brain', 'brain audit', 'war room brain',
      'system health', 'full brain audit', 'check all systems', 'brain health',
      'audit all systems', 'war room health', 'audit system health',
    ],
    type: 'audit-brain',
  },
  {
    aliases: [
      'what needs attention', 'needs attention', 'urgent items',
      'what is urgent', 'show urgent', 'urgent across systems',
      'what should i handle', 'what needs work', 'action items',
      'what is actionable', 'cross system priorities', 'what needs to be done',
    ],
    type: 'brain-attention',
  },
  {
    aliases: [
      'show active blockers', 'active blockers', 'show blockers', 'blockers',
      'what is blocking me', "what's blocking me", 'what is blocking us',
      'show all blockers', 'current blockers', 'blockers across systems',
      'what blockers', 'list blockers', 'what blockers are open',
      'what is blocked', 'what is still blocked',
    ],
    type: 'brain-active-blockers',
  },
  {
    aliases: [
      'show stale systems', 'stale systems', 'what is stale',
      'what has not been updated', 'stale data', 'old data',
      'what is out of date', 'outdated systems', 'neglected systems',
    ],
    type: 'brain-stale-systems',
  },
  {
    aliases: [
      'show current client priorities', 'client priorities', 'client focus',
      'what clients need attention', 'client action items', 'current clients',
      'which clients need work', 'clients to action',
    ],
    type: 'brain-client-priorities',
  },
  {
    aliases: [
      'show campaign priorities', 'campaign priorities', 'ads priorities',
      'what campaigns need decisions', 'campaign decisions', 'campaign focus',
      'ads decisions', 'what to do with ads', 'ad account priorities',
    ],
    type: 'brain-campaign-priorities',
  },
  {
    aliases: [
      'show personal priorities', 'personal priorities', 'my priorities',
      'tasks and teas and jobs', 'personal focus', 'personal action items',
      'what do i personally need to do', 'personal next steps',
    ],
    type: 'brain-personal-priorities',
  },
  {
    aliases: [
      'what can jarvis safely use', 'jarvis safe knowledge', 'safe knowledge',
      'what knowledge is reliable', 'trusted knowledge for jarvis',
      'what rules can jarvis use', 'reliable knowledge',
      'what can i trust jarvis with', 'jarvis trusted rules',
    ],
    type: 'brain-safe-for-jarvis',
  },

  // ── Assistant Commander ───────────────────────────────────────────────────────
  {
    aliases: [
      'commander mode', 'assistant commander', 'run commander', 'activate commander',
      'commander', 'go commander', 'enter commander mode', 'switch to commander',
      'run assistant commander', 'what should i do', 'command me', 'command mode',
    ],
    type: 'commander-mode',
  },
  {
    aliases: [
      'give me my next move', 'give me a move', 'next move', 'my next move',
      'what move should i make', 'what is my next move', "what's my next move",
      'give me my move', 'what move', 'next action', 'my next action',
    ],
    type: 'give-next-move',
  },
  {
    aliases: [
      'decide my next move', 'decide for me', 'just decide', 'make the decision',
      'you decide', 'pick my next move', 'tell me what to do', 'just tell me what to do',
      'make a decision', 'what do i do', 'what should i work on',
    ],
    type: 'decide-next-move',
  },
  {
    aliases: [
      'run command briefing', 'command briefing', 'situation report', 'sitrep',
      'give me a briefing', 'war room briefing', 'full briefing', 'full commander briefing',
      'status briefing', 'run briefing', 'full readout', 'commander readout',
    ],
    type: 'command-briefing',
  },
  {
    aliases: [
      'what should i do first', 'what do i start with', 'what to start with',
      'what is first', 'first priority', 'top priority now', 'what is my top priority',
      "what's my top priority", 'highest priority', 'where do i start',
    ],
    type: 'what-should-first',
  },
  {
    aliases: [
      'plan my next 2 hours', 'plan next 2 hours', 'plan the next two hours',
      'next 2 hours', 'two hour plan', '2 hour plan', 'plan next two hours',
      'what do i do in the next 2 hours', 'plan my next hour', 'next hour plan',
    ],
    type: 'plan-next-2-hours',
  },
  {
    aliases: [
      'plan today from current state', 'plan today from state', 'plan my day from state',
      'plan my today', 'build todays plan', "build today's plan", 'plan from state',
      'full day plan', 'plan today', 'day plan from data', 'plan day from data',
    ],
    type: 'plan-today-from-state',
  },

  // ── Brain Learning Loop ───────────────────────────────────────────────────────
  {
    aliases: [
      'scan my brain', 'run brain scan', 'show learning loop', 'refresh brain scan',
      'rescan brain', 're-scan brain',
    ],
    type: 'run-brain-scan',
  },
  {
    aliases: [
      'what is missing from the brain', 'what is missing from brain',
      'what does the brain not know', 'what brain fields are blank',
      'what context is missing', 'show missing context',
    ],
    type: 'what-is-missing-from-brain',
  },

  // ── Guided Brain Update (Phase 3.12G) ────────────────────────────────────────
  // Must come BEFORE the 'brain-update' entry: the contains-match step walks
  // ALIAS_MAP in order, and "guide brain update" contains "brain update".
  {
    aliases: [
      'guide brain update', 'guided brain update', 'guide me through brain update',
      'help me fix brain update', 'help me fix brain updates', 'guide brain updates',
    ],
    type: 'guide-brain-update',
  },
  {
    aliases: [
      'ask me what the brain needs', 'what question should i answer',
      'what does the brain need', 'what does the brain need from me',
    ],
    type: 'what-brain-question',
  },
  {
    aliases: ['extract my answer', 'improve this proposal'],
    type: 'extract-guided-answer',
  },
  {
    aliases: ['show brain updates', 'review brain updates'],
    type: 'show-brain-update-proposals',
  },

  // ── Brain Update ─────────────────────────────────────────────────────────────
  {
    aliases: [
      'brain update', 'update brain', 'refresh brain', 'scan brain',
      'context refresh', 'run brain update', 'open brain update', 'audit brain',
    ],
    type: 'brain-update',
  },
  {
    aliases: [
      'show brain update proposals', 'brain update proposals', 'show proposals',
      'pending brain updates', 'brain proposals',
    ],
    type: 'show-brain-update-proposals',
  },
  {
    aliases: [
      'apply accepted brain updates', 'apply brain updates', 'apply accepted updates',
      'apply context updates', 'apply brain update proposals',
      'apply accepted proposals', 'run accepted updates',
    ],
    type: 'apply-brain-updates',
  },
  {
    aliases: [
      'correct brain update', 'fix applied brain update', 'correct applied update',
      'fix brain update', 'undo bad brain update', 'revert brain update',
      'correct brain', 'fix bad applied update',
    ],
    type: 'correct-brain-update',
  },
  {
    aliases: [
      'reopen brain update', 'reopen brain update proposal', 'reopen applied update',
      'what brain update needs correction', 'show corrections needed',
    ],
    type: 'reopen-brain-update',
  },
  {
    aliases: [
      'extract brain update context', 'extract context', 'improve brain update proposal',
      'improve brain suggestion', 'extract from context',
    ],
    type: 'extract-brain-context',
  },

  // ── Phone / PWA ───────────────────────────────────────────────────────────────
  {
    aliases: [
      'pwa status', 'app status', 'pwa', 'web app status', 'install status',
      'is this a pwa', 'progressive web app status',
    ],
    type: 'pwa-status',
  },
  {
    aliases: [
      'phone mode', 'use on phone', 'how to use on phone', 'open on phone',
      'use war room on phone', 'phone setup', 'mobile setup', 'phone url',
    ],
    type: 'phone-mode',
  },
  {
    aliases: [
      'install app', 'install war room', 'add to home screen', 'install to phone',
      'how to install', 'install instructions',
    ],
    type: 'install-app',
  },
  {
    aliases: [
      'how do i use war room on phone', 'phone guide', 'mobile guide',
      'phone help', 'how to use this on phone',
    ],
    type: 'how-to-use-on-phone',
  },

  // ── Help ─────────────────────────────────────────────────────────────────────
  {
    aliases: [
      'help', 'what can you do', 'show commands', 'what commands', 'capabilities',
      'how do i use this', 'what do you know',
    ],
    type: 'help',
  },

  // ── Navigation aliases (single-word / short phrases not caught by nav regex) ─
  {
    aliases: ['go to daily logs', 'open daily logs', 'open logs', 'daily logs'],
    type: 'open-today-log',
  },
  { aliases: ['open calendar', 'go to calendar'],          type: 'open-calendar' },
  { aliases: ['open rio agency', 'go to rio', 'open rio'], type: 'open-rio-agency' },
  { aliases: ['open knowledge base', 'go to knowledge'],   type: 'open-knowledge-base' },
  {
    aliases: ['open ai responses', 'open responses archive', 'go to ai responses'],
    type: 'open-ai-responses',
  },
  {
    aliases: ['open analytics intake', 'analytics intake'],
    type: 'open-analytics-intake',
  },
];

// ─── Entity detection ─────────────────────────────────────────────────────────

interface Entity {
  pattern: RegExp;
  name: string;
}

const ENTITIES: Entity[] = [
  { pattern: /\bacme\b/i,              name: 'acme' },
  { pattern: /\bcampaign\b/i,            name: 'campaign' },
  { pattern: /\bknowledge\b/i,           name: 'knowledge' },
  { pattern: /\bteas\b/i,                name: 'teas' },
  { pattern: /\brio\b/i,                 name: 'rio' },
  { pattern: /\bjobs?\b/i,               name: 'jobs' },
  { pattern: /\bclient\b/i,              name: 'clients' },
  { pattern: /\bads?\b/i,                name: 'ads' },
  { pattern: /\bcreative\b/i,            name: 'creative' },
  { pattern: /\b(task|tasks)\b/i,        name: 'tasks' },
  { pattern: /\b(lead|leads)\b/i,        name: 'leads' },
  { pattern: /\bprospect\b/i,            name: 'prospects' },
  { pattern: /\b(calendar|schedule)\b/i, name: 'calendar' },
];

// Clarification prompts for ambiguous single-entity input
const ENTITY_CLARIFICATIONS: Record<string, string> = {
  acme:   'I heard Acme. Want performance, diagnosis, creatives, or ad sets?',
  campaign: 'Which campaign? Say "show Acme performance" or "summarize campaigns".',
  knowledge: 'Did you want to audit knowledge, check unsafe rules, or run an expert check?',
  leads:    'Leads from RIO? Say "hot leads", "warm leads", "follow-ups due", or "rank RIO leads".',
  creative: 'Did you mean compare creatives, or ask the creative director agent?',
};

// ─── Main router ──────────────────────────────────────────────────────────────

export function routeIntent(rawInput: string): IntentResult {
  const normalizedText = normalize(rawInput);
  const { cleaned: cleanedAfterWake, hadWake } = stripWakeWords(normalizedText);

  // Check if it was ONLY a wake word
  if (hadWake && !cleanedAfterWake) {
    return {
      normalizedText, cleanedText: '',
      isWakeOnly: true, wakeStripped: true,
      commandType: 'wake-ready',
      confidence: 'high',
      routeReason: 'wake-only',
    };
  }

  // Text to match aliases against — preferring wake-stripped version
  const textToMatch = cleanedAfterWake || normalizedText;

  // 1. Exact alias match (high confidence)
  for (const entry of ALIAS_MAP) {
    for (const alias of entry.aliases) {
      if (textToMatch === alias) {
        return {
          normalizedText, cleanedText: textToMatch,
          commandType: entry.type, confidence: 'high',
          routeReason: `exact: "${alias}"`,
          wakeStripped: hadWake,
          navPath: entry.navPath,
        };
      }
    }
  }

  // 1b. Wake-word-qualified exact match: if wake was stripped and cleaned text missed,
  //     retry against the full normalized text. Handles "commander mode" where "commander"
  //     is stripped as a wake word but "commander mode" is itself a valid command alias.
  if (hadWake && textToMatch !== normalizedText) {
    for (const entry of ALIAS_MAP) {
      for (const alias of entry.aliases) {
        if (normalizedText === alias) {
          return {
            normalizedText, cleanedText: textToMatch,
            commandType: entry.type, confidence: 'high',
            routeReason: `exact-wake-qualified: "${alias}"`,
            wakeStripped: hadWake,
            navPath: entry.navPath,
          };
        }
      }
    }
  }

  // 2. Contains alias match — alias must be a complete word/phrase in the input
  for (const entry of ALIAS_MAP) {
    for (const alias of entry.aliases) {
      if (alias.length >= 4 && textToMatch.includes(alias)) {
        const beforeIdx = textToMatch.indexOf(alias);
        const afterIdx = beforeIdx + alias.length;
        const before = textToMatch[beforeIdx - 1];
        const after = textToMatch[afterIdx];
        const wordBoundaryBefore = !before || /\s/.test(before);
        const wordBoundaryAfter  = !after  || /\s/.test(after);
        if (wordBoundaryBefore && wordBoundaryAfter) {
          return {
            normalizedText, cleanedText: textToMatch,
            commandType: entry.type, confidence: hadWake ? 'high' : 'medium',
            routeReason: `contains: "${alias}"`,
            wakeStripped: hadWake,
            navPath: entry.navPath,
          };
        }
      }
    }
  }

  // 3. Entity detection for smart unknown message
  const detectedEntities = ENTITIES
    .filter(e => e.pattern.test(rawInput))
    .map(e => e.name);

  // 4. Clarification for ambiguous entity-only input
  if (detectedEntities.length === 1) {
    const entity = detectedEntities[0];
    const prompt = ENTITY_CLARIFICATIONS[entity];
    if (prompt && textToMatch.split(' ').length <= 3) {
      return {
        normalizedText, cleanedText: textToMatch,
        confidence: 'low',
        needsClarification: true,
        clarificationPrompt: prompt,
        detectedEntities,
        wakeStripped: hadWake,
        routeReason: `ambiguous entity: ${entity}`,
      };
    }
  }

  return {
    normalizedText, cleanedText: textToMatch,
    confidence: 'low',
    detectedEntities: detectedEntities.length > 0 ? detectedEntities : undefined,
    wakeStripped: hadWake,
    routeReason: 'no-match',
  };
}
