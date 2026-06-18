import type { Task } from '@/lib/types';
import type { ParsedCommand, CommandType } from '@/lib/voiceTypes';
import type { AgentId } from '@/lib/agentTypes';
import { parseReformatCommand, buildFullContextPack } from '@/lib/agentVoice';
import { routeIntent } from '@/lib/jarvisIntentRouter';

// ─── Agent name → AgentId mapping ────────────────────────────────────────────
const AGENT_NAME_MAP: Array<[string, AgentId]> = [
  ['chief of staff', 'chief-of-staff'],
  ['chief', 'chief-of-staff'],
  ['teas coach', 'teas-coach'],
  ['teas', 'teas-coach'],
  ['job operator', 'job-operator'],
  ['job search', 'job-operator'],
  ['jobs', 'job-operator'],
  ['ads strategist', 'ads-strategist'],
  ['meta strategist', 'ads-strategist'],
  ['meta', 'ads-strategist'],
  ['ads', 'ads-strategist'],
  ['creative director', 'creative-director'],
  ['creative', 'creative-director'],
];

// ─── Nav page mapping ─────────────────────────────────────────────────────────
const NAV_MAP: Array<[string, string]> = [
  ['daily logs', '/daily'],
  ['daily', '/daily'],
  ['agent team', '/agents'],
  ['agents', '/agents'],
  ['ai responses', '/responses'],
  ['responses', '/responses'],
  ['teas', '/teas'],
  ['job search', '/jobs'],
  ['jobs', '/jobs'],
  ['clients', '/clients'],
  ['ads analytics', '/ads'],
  ['ads', '/ads'],
  ['stranded', '/stranded'],
  ['creative', '/creative'],
  ['dashboard', '/'],
  ['home', '/'],
  ['brain room', '/brain'],
  ['brain', '/brain'],
];

// ─── Command patterns (order: most-specific first) ────────────────────────────
interface Pattern {
  regex: RegExp;
  type: CommandType;
  extract?: (m: RegExpMatchArray, utterance: string) => Partial<ParsedCommand>;
}

const PATTERNS: Pattern[] = [
  // ── Destructive (confirm required) — check before navigate ──
  {
    regex: /\bdelete\s+task\b/i,
    type: 'confirm-destructive',
    extract: (_, u) => ({ destructiveAction: 'delete-task', taskText: u.replace(/delete\s+task\s*/i, '').trim() }),
  },
  {
    regex: /\bdelete\s+(?:today'?s?\s+)?log\b/i,
    type: 'confirm-destructive',
    extract: () => ({ destructiveAction: 'delete-log' }),
  },
  {
    regex: /\breset\s+(?:all\s+)?data\b/i,
    type: 'confirm-destructive',
    extract: () => ({ destructiveAction: 'reset-data' }),
  },
  {
    regex: /\bclear\s+(?:command\s+)?history\b/i,
    type: 'confirm-destructive',
    extract: () => ({ destructiveAction: 'clear-history' }),
  },

  // ── Day workflow ──
  { regex: /\b(start|begin)\s+(my\s+)?day\b/i, type: 'start-day' },
  { regex: /\b(end|finish|wrap\s*up|close)\s+(my\s+)?day\b/i, type: 'end-day' },
  { regex: /\bgenerate\s+(my\s+)?(?:morning\s+)?briefing\b/i, type: 'generate-briefing' },
  { regex: /\badd\s+(?:my\s+)?top\s*3\s+to\s+(?:(?:task|the)\s+)?board\b/i, type: 'add-top3-to-board' },
  { regex: /\bopen\s+(?:today'?s?\s+)?log\b/i, type: 'open-today-log' },
  { regex: /\bshow\s+today'?s?\s+(?:daily\s+)?log\b/i, type: 'open-today-log' },
  { regex: /\bre.?open\s+today\b/i, type: 'reopen-today' },

  // ── Reading ──
  { regex: /\b(give\s+me|read|show)\s+(my\s+)?(daily\s+)?briefing\b/i, type: 'read-briefing' },
  { regex: /\bwhat('s|\s+is)\s+(my\s+)?(today'?s?\s+)?briefing\b/i, type: 'read-briefing' },
  { regex: /\b(read|what('s|\s+(are|is)))\s+(my\s+)?top\s+(3|three)\b/i, type: 'read-top3' },
  { regex: /\b(what\s+are|give\s+me)\s+(my\s+)?(top\s+)?(priorities|priority)\b/i, type: 'read-top3' },
  { regex: /\b(what\s+are?|read|show)\s+(my\s+)?blockers?\b/i, type: 'read-blockers' },
  { regex: /\bshow\s+(?:all\s+)?(?:today'?s?\s+)?tasks?\b/i, type: 'show-tasks' },
  { regex: /\bshow\s+unfinished\s+tasks?\b/i, type: 'show-unfinished' },
  { regex: /\bshow\s+tomorrow'?s?\s+(?:top\s*3|priorities|tasks?)\b/i, type: 'show-tomorrow-top3' },
  { regex: /\bwhat'?s?\s+(?:on\s+)?(?:for\s+)?tomorrow\b/i, type: 'show-tomorrow-top3' },

  // ── What next (before ask-agent) ──
  { regex: /\bwhat\s+should\s+I\s+do\s+(next|first|now)\b/i, type: 'what-next' },
  { regex: /\bwhat('s|\s+is)\s+(my\s+)?next\s+(step|action|task)\b/i, type: 'what-next' },
  { regex: /\bwhat\s+do\s+I\s+do\s+(next|now|first)\b/i, type: 'what-next' },

  // ── Task operations ──
  {
    regex: /\badd\s+(a\s+)?(new\s+)?task\s+(.+)/i,
    type: 'add-task',
    extract: (m) => ({ taskText: m[3].trim() }),
  },
  {
    regex: /\bmark\s+(.+?)\s+(done|complete|finished)\b/i,
    type: 'mark-complete',
    extract: (m) => ({ taskText: m[1].trim() }),
  },
  {
    regex: /\b(complete|finish)\s+task\s+(.+)/i,
    type: 'mark-complete',
    extract: (m) => ({ taskText: m[2].trim() }),
  },
  {
    regex: /\bmove\s+unfinished\s+(?:tasks?\s+)?to\s+tomorrow\b/i,
    type: 'move-unfinished-tomorrow',
  },

  // ── Log operations ──
  {
    regex: /\badd\s+(?:a\s+)?note\s+(?:to\s+(?:today'?s?\s+)?log\s+)?(.+)/i,
    type: 'add-note',
    extract: (m) => ({ noteText: m[1].trim() }),
  },
  { regex: /\bmark\s+today\s+(?:as\s+)?important\b/i, type: 'mark-today-important' },
  { regex: /\bedit\s+(?:today'?s?\s+)?log\b/i, type: 'open-today-log' },

  // ── Response replay / controls (before reformat and ask-agent) ──
  { regex: /\bstop\s+(speaking|talking|voice|audio)\b/i, type: 'stop-speaking' },
  { regex: /\b(pause(\s+voice)?|cut\s+audio|be\s+quiet|quiet(\s+down)?|shush)\b/i, type: 'stop-speaking' },
  { regex: /\b(replay\s+that|say\s+that\s+again)\b/i, type: 'replay-voice' },
  { regex: /\b(resume|resume\s+voice|resume\s+speaking)\b/i, type: 'replay-voice' },
  { regex: /\bwhat\s+was\s+the\s+last\s+(thing|response|answer)\b/i, type: 'what-was-last' },
  { regex: /\bopen\s+last\s+response\b/i, type: 'open-last-response' },
  { regex: /\bsave\s+(that\s+)?to\s+(ai\s+)?responses?\b/i, type: 'save-to-responses' },
  { regex: /\bcopy\s+(that|response|the\s+response)\b/i, type: 'copy-last' },
  { regex: /\b(regenerate|redo)\s+that\b/i, type: 'regenerate-last' },
  { regex: /\bcontinue\s+(that|the\s+response|from\s+there)\b/i, type: 'continue-last' },
  { regex: /\b(show|list)\s+(failed|error|broken)\s+(commands?|responses?|entries?)\b/i, type: 'show-failed-commands' },
  { regex: /\b(show|open)\s+last\s+failed\b/i, type: 'show-failed-commands' },
  // ── Memory loop commands ──
  { regex: /\bwhat\s+did\s+the\s+last\s+agent\s+(tell|say|recommend|advise)\b/i, type: 'what-agent-last' },
  { regex: /\bwhat\s+was\s+the\s+last\s+(agent|ai)\s+(response|advice|recommendation)\b/i, type: 'what-agent-last' },
  { regex: /\b(show|list|what\s+are)\s+(my\s+)?(open\s+|unresolved\s+)?ai\s+action\s+items?\b/i, type: 'show-ai-action-items' },
  { regex: /\bwhat\s+ai\s+action\s+items?\s+are\s+(still\s+)?(open|unresolved)\b/i, type: 'show-ai-action-items' },
  { regex: /\bwhat\s+have\s+I\s+been\s+(ignoring|avoiding|skipping|putting\s+off)\b/i, type: 'show-ignored' },
  { regex: /\bwhat\s+keeps?\s+(getting\s+)?(pushed|rolled|moved)\s+(to\s+tomorrow|forward|over)\b/i, type: 'show-pushed' },
  { regex: /\bwhat\s+keeps?\s+rolling\s+over\b/i, type: 'show-pushed' },
  {
    regex: /\bwhat\s+did\s+(we\s+)?already\s+decide\s+(?:about|on|for)?\s*(.+)/i,
    type: 'show-decided',
    extract: (m) => ({ question: (m[2] ?? '').trim() }),
  },

  // ── RIO Agency commands ──
  { regex: /\b(open|go\s+to)\s+(rio(\s+agency)?|agency)\b/i, type: 'open-rio-agency' },
  { regex: /\badd\s+(a\s+)?prospect\b/i, type: 'add-prospect' },
  { regex: /\b(what|which)\s+prospects?\s+(should\s+I\s+|to\s+)?contact(today|now|first)?\b/i, type: 'what-prospects-to-contact' },
  { regex: /\bwhat\s+prospects?\s+are\s+ready\s+(for\s+outreach|to\s+contact)\b/i, type: 'what-prospects-to-contact' },
  { regex: /\b(what|any)\s+follow[- ]?ups?\s+(are\s+)?(due|today|overdue)\b/i, type: 'follow-ups-due' },
  { regex: /\bwhat\s+follow[- ]?ups?\s+do\s+I\s+have\b/i, type: 'follow-ups-due' },
  { regex: /\b(show|list)\s+(my\s+)?(hot|high\s+priority)\s+prospects?\b/i, type: 'show-hot-prospects' },
  { regex: /\bwho\s+are\s+(my\s+)?(hot|best|top)\s+leads?\b/i, type: 'show-hot-prospects' },
  { regex: /\bshow\s+(outreach\s+ready|ready\s+for\s+outreach)\b/i, type: 'show-outreach-ready' },
  { regex: /\b(show|list|what\s+are)\s+(my\s+)?(local\s+)?opportunities?\b/i, type: 'show-local-opportunities' },
  { regex: /\b(build|create|generate|show)\s+(a\s+)?search\s+brief\b/i, type: 'build-search-brief' },
  { regex: /\b(open|go\s+to|show)\s+(local\s+)?search(\s+tab)?\b/i, type: 'open-local-search' },
  { regex: /\b(show|what\s+was|get)\s+(the\s+)?(my\s+)?latest\s+(local\s+|opportunity\s+)?search(\s+results?)?\b/i, type: 'show-latest-search' },
  { regex: /\b(show|list|find)\s+(high\s+quality|best|top)\s+(local\s+)?leads?\b/i, type: 'show-search-high-quality' },
  { regex: /\b(what|which)\s+leads?\s+(should\s+I\s+|to\s+)?contact\b/i, type: 'what-leads-to-contact-today' },
  { regex: /\bwhat\s+leads?\s+(should\s+I\s+work\s+on|do\s+I\s+have|are\s+ready)\b/i, type: 'what-leads-to-contact-today' },
  { regex: /\bshow\s+(me\s+)?(all\s+)?my\s+leads?\b/i, type: 'what-leads-to-contact-today' },
  { regex: /\bwhat\s+(outreach|leads?|contacts?)\s+(should\s+I|to)\s+(do|work\s+on|prioritize)\s+today\b/i, type: 'what-leads-to-contact-today' },
  { regex: /\b(what|which|show)\s+(local|available|nearby|hot|new)\s+leads?\b/i, type: 'what-leads-to-contact-today' },
  { regex: /\b(summarize|summary\s+of|give\s+me)\s+(my\s+)?(agency|rio)\s+pipeline\b/i, type: 'summarize-agency-pipeline' },
  { regex: /\bwhat('s|\s+is)\s+(my\s+)?(agency|rio)\s+pipeline\b/i, type: 'summarize-agency-pipeline' },
  { regex: /\bshow\s+(prospects?|leads?)\s+(with\s+)?no\s+(follow[- ]?up|next\s+action)\b/i, type: 'show-prospects-no-followup' },
  { regex: /\bshow\s+(me\s+)?(clients?|won)\s+from\s+(rio|prospects?)\b/i, type: 'show-clients-from-rio' },
  { regex: /\b(what|which)\s+(rio\s+)?(tasks?|actions?)\s+(are\s+)?(blocking|revenue|critical)\b/i, type: 'what-rio-tasks-blocking' },

  // ── RIO Lead Intake commands ──
  { regex: /\b(show|list|get)\s+(me\s+)?(recent|latest|my)\s+(lead\s+)?intakes?\b/i, type: 'show-recent-intakes' },
  { regex: /\b(summarize|summary\s+of|what\s+are)\s+(my\s+)?(lead\s+)?intakes?\b/i, type: 'summarize-lead-intakes' },
  { regex: /\bwhat\s+intake\s+leads?\s+(should\s+I\s+)?(contact|call|reach\s+out|action)\b/i, type: 'what-intake-leads-to-contact' },
  { regex: /\bwhich\s+intakes?\s+(should\s+I\s+)?(act\s+on|convert|work\s+on)\b/i, type: 'what-intake-leads-to-contact' },
  { regex: /\bshow\s+(me\s+)?high[- ]fit\s+intakes?\b/i, type: 'what-intake-leads-to-contact' },

  // ── RIO Priority Engine commands ──
  { regex: /\b(rank|score|prioritize)\s+(my\s+)?(rio\s+)?leads?\b/i, type: 'rank-rio-leads' },
  { regex: /\bwhat\s+(rio\s+)?leads?\s+(should\s+I|to)\s+contact\s+first\b/i, type: 'what-rio-leads-to-contact-first' },
  { regex: /\bshow\s+(me\s+)?(my\s+)?hot\s+(rio\s+)?leads?\b/i, type: 'show-hot-rio-leads' },
  { regex: /\bshow\s+(me\s+)?(my\s+)?warm\s+(rio\s+)?leads?\b/i, type: 'show-warm-rio-leads' },
  { regex: /\bshow\s+(leads?|prospects?)\s+(with\s+)?no\s+next\s+action\b/i, type: 'show-leads-no-next-action' },
  { regex: /\b(what|which)\s+lead\s+is\s+(closest|nearest)\s+to\s+(money|close|closing)\b/i, type: 'closest-to-money' },
  { regex: /\bwhat\s+(outreach|dms?|emails?)\s+(should\s+I\s+send|to\s+send)\s+today\b/i, type: 'what-outreach-today' },
  { regex: /\b(what|which|show)\s+(rio\s+)?follow[- ]?ups?\s+(are\s+)?overdue\b/i, type: 'rio-followups-overdue' },

  // ── Knowledge Base commands ──
  { regex: /\bshow\s+(my\s+)?meta\s+ads?\s+playbook\b/i, type: 'show-meta-ads-playbook' },
  { regex: /\bshow\s+(my\s+)?rio\s+(agency\s+)?playbook\b/i, type: 'show-rio-agency-playbook' },
  { regex: /\bwhat\s+(best\s+practices?|rules?|knowledge)\s+(need(s)?\s+review|to\s+review)\b/i, type: 'show-knowledge-needs-review' },
  { regex: /\bshow\s+(me\s+)?(outdated|old|stale)\s+(knowledge|rules?|playbook)\b/i, type: 'show-outdated-knowledge' },
  { regex: /\bshow\s+(me\s+)?(high\s+confidence|verified)\s+rules?\b/i, type: 'show-high-confidence-rules' },
  { regex: /\bwhat\s+does\s+(my\s+)?war\s+room\s+know\s+about\b/i, type: 'show-knowledge-by-topic' },
  { regex: /\bwhat\s+rules?\s+(am\s+I\s+using\s+for|for)\s+lead\s+scor(ing)?\b/i, type: 'what-lead-scoring-rules' },
  { regex: /\b(open|go\s+to)\s+knowledge\s+(base)?\b/i, type: 'open-knowledge-base' },

  // ── Analytics Intake commands ──
  { regex: /\b(open|go\s+to)\s+(analytics?\s+intake|intake)\b/i, type: 'open-analytics-intake' },
  { regex: /\b(analyze\s+pasted\s+(ad\s+)?data|run\s+ad\s+analysis|analyze\s+ads?)\b/i, type: 'open-analytics-intake' },
  { regex: /\bwhat\s+(changed|happened)\s+since\s+(last|the)\s+(ad|ads)\s+(check|review)\b/i, type: 'what-changed-ad-check' },
  { regex: /\b(what|which)\s+ad\s+tasks?\s+(should\s+I\s+do|do\s+I\s+have|are\s+pending)\b/i, type: 'what-ad-tasks' },
  { regex: /\bwhat\s+should\s+I\s+do\s+(with\s+the\s+)?ads?\b/i, type: 'what-ad-tasks' },
  { regex: /\b(generate|write|draft|create)\s+(a\s+)?client\s+update\b/i, type: 'generate-client-update' },
  { regex: /\bwrite\s+(an?\s+)?update\s+for\s+the\s+client\b/i, type: 'generate-client-update' },
  {
    regex: /\bwhat\s+should\s+I\s+(?:tell|say\s+to|send\s+to)\s+(.+)/i,
    type: 'what-should-i-tell-client',
    extract: (m) => ({ question: (m[1] ?? '').trim() }),
  },
  { regex: /\b(what|which)\s+campaigns?\s+(need|needs)\s+(review|checking|attention)\b/i, type: 'campaigns-need-review' },
  { regex: /\bwhat\s+should\s+I\s+check\s+(in\s+the\s+)?ads?\b/i, type: 'campaigns-need-review' },

  // ── Ads Campaign Intelligence ──
  { regex: /\bshow\s+(me\s+)?(acme|kuwap[t]?)\s+performance\b/i, type: 'show-acme-performance' },
  { regex: /\b(how\s+is|what'?s?\s+the\s+status\s+of)\s+(acme|kuwap[t]?)\b/i, type: 'show-acme-performance' },
  { regex: /\bdiagnose\s+(acme|kuwap[t]?|my\s+campaign)\b/i, type: 'diagnose-acme' },
  { regex: /\bwhat'?s?\s+wrong\s+with\s+(acme|the\s+campaign)\b/i, type: 'diagnose-acme' },
  { regex: /\bcompare\s+(my\s+)?creatives?\b/i, type: 'compare-creatives' },
  { regex: /\bwhich\s+creative\s+is\s+(performing|winning|best)\b/i, type: 'compare-creatives' },
  { regex: /\bwhat\s+creative\s+is\s+(carrying|working|winning|running)\b/i, type: 'compare-creatives' },
  { regex: /\bcompare\s+(my\s+)?ad\s+(sets?|batches?)\b/i, type: 'compare-ad-sets' },
  { regex: /\bwhich\s+(ad\s+set|batch)\s+is\s+(performing|winning|best)\b/i, type: 'compare-ad-sets' },
  { regex: /\bwhat\s+ads?\s+(should\s+I\s+scale|to\s+scale)\b/i, type: 'what-ads-to-scale' },
  { regex: /\bwhat\s+(should\s+I\s+scale|is\s+worth\s+scaling)\b/i, type: 'what-ads-to-scale' },
  { regex: /\bwhat\s+ads?\s+(should\s+I\s+keep|to\s+keep)\s*(live|running|on)?\b/i, type: 'what-ads-to-scale' },
  { regex: /\bwhat\s+ads?\s+(should\s+I\s+(cut|kill|pause)|to\s+(cut|kill|pause))\b/i, type: 'what-ads-to-cut' },
  { regex: /\bwhat\s+(should\s+I\s+(cut|kill|pause)|needs?\s+to\s+be\s+(cut|killed|paused))\b/i, type: 'what-ads-to-cut' },
  { regex: /\bwhat\s+campaign(s)?\s+need(s)?\s+attention\b/i, type: 'what-campaigns-need-attention' },
  { regex: /\b(summarize|give\s+me)\s+(my\s+)?campaign\s+performance\b/i, type: 'summarize-campaign-performance' },
  { regex: /\bshow\s+(me\s+)?(the\s+)?(ad\s+)?update\s+history\b/i, type: 'show-update-history' },
  { regex: /\bshow\s+(me\s+)?(my\s+)?recent\s+ad\s+updates?\b/i, type: 'show-recent-ad-updates' },

  // ── Knowledge Health ──
  { regex: /\baudit\s+(my\s+)?knowledge\s+(base|items?)\b/i, type: 'audit-knowledge-base' },
  { regex: /\bwhat\s+knowledge\s+should\s+I\s+clean\s+up\b/i, type: 'show-weak-knowledge' },
  { regex: /\bshow\s+(weak|low.quality|cleanup)\s+knowledge\b/i, type: 'show-weak-knowledge' },
  { regex: /\bshow\s+(duplicate|similar)\s+knowledge\b/i, type: 'show-knowledge-duplicates' },
  { regex: /\bwhat\s+knowledge\s+is\s+safe\s+for\s+jarvis\b/i, type: 'strongest-knowledge-rules' },
  { regex: /\bwhat\s+rules?\s+are\s+(strongest|best|most\s+reliable)\b/i, type: 'strongest-knowledge-rules' },
  { regex: /\bwhat\s+should\s+I\s+verify\s+(in\s+knowledge|in\s+my\s+playbook)?\b/i, type: 'what-knowledge-to-verify' },
  { regex: /\bwhat\s+did\s+I\s+save\s+that\s+is\s+(just|a)\s+(a\s+)?campaign\s+fact\b/i, type: 'show-weak-knowledge' },

  // ── Expert Reasoning ──
  { regex: /\bexpert\s+check\s+(my\s+)?knowledge\s+(base)?\b/i, type: 'expert-check-knowledge-base' },
  { regex: /\bcheck\s+(reasoning|accuracy)\s+(of\s+)?(my\s+)?knowledge\b/i, type: 'expert-check-knowledge-base' },
  { regex: /\bshow\s+(me\s+)?rules?\s+that\s+(are\s+)?too\s+absolute\b/i, type: 'show-too-absolute-knowledge' },
  { regex: /\bshow\s+(me\s+)?too\s+absolute\s+knowledge\b/i, type: 'show-too-absolute-knowledge' },
  { regex: /\bshow\s+(me\s+)?knowledge\s+(that\s+)?(needs|need)\s+conditions?\b/i, type: 'show-needs-conditions-knowledge' },
  { regex: /\bwhat\s+knowledge\s+is\s+unsafe\s+for\s+jarvis\b/i, type: 'what-knowledge-unsafe-jarvis' },
  { regex: /\bwhat\s+rules?\s+(are|is)\s+(risky|unsafe|too\s+broad)\b/i, type: 'what-knowledge-unsafe-jarvis' },
  { regex: /\bwhat\s+knowledge\s+needs\s+verification\b/i, type: 'what-knowledge-needs-verification' },
  { regex: /\bimprove\s+(my\s+)?meta\s+ads?\s+knowledge\b/i, type: 'improve-meta-ads-knowledge' },
  { regex: /\baudit\s+(my\s+)?(reasoning|expert)\s+(quality\s+)?(in\s+)?(knowledge)?\b/i, type: 'audit-reasoning-quality' },

  // ── Calendar ──
  { regex: /\bopen\s+(calendar|daily\s+calendar)\b/i, type: 'open-calendar' },
  { regex: /\b(what('s|\s+is)\s+(due|on\s+my\s+list)\s+today)\b/i, type: 'what-is-due-today' },
  { regex: /\b(show|list|what)\s+(are\s+)?(my\s+)?(due\s+)?tasks?\s+today\b/i, type: 'what-is-due-today' },
  { regex: /\bwhat('s|\s+is)\s+overdue\b/i, type: 'what-is-overdue' },
  { regex: /\b(show|what)\s+(are\s+)?overdue\s+(tasks?|items?)\b/i, type: 'what-is-overdue' },
  { regex: /\bwhat('s|\s+is)\s+on\s+(my\s+)?calendar\s+tomorrow\b/i, type: 'what-is-on-calendar-tomorrow' },
  { regex: /\bwhat('s|\s+is)\s+(scheduled|planned)\s+(for\s+)?tomorrow\b/i, type: 'what-is-on-calendar-tomorrow' },
  { regex: /\b(show|what)\s+(is\s+)?(this\s+week|my\s+week)\s+(calendar|schedule|tasks?)\b/i, type: 'show-this-week-calendar' },
  { regex: /\b(summarize|tell me about)\s+today\b/i, type: 'summarize-today' },
  { regex: /\bhow\s+(does\s+)?today\s+(look|stand)\b/i, type: 'summarize-today' },

  // ── Knowledge extraction ──
  { regex: /\bextract\s+knowledge\s+(from|and\s+tasks?)\b/i, type: 'extract-knowledge' },
  { regex: /\bturn\s+(this|that|last(\s+response)?)\s+into\s+knowledge\b/i, type: 'extract-knowledge' },
  { regex: /\bmake\s+(this|that)\s+a\s+playbook\s+rule\b/i, type: 'extract-knowledge' },
  { regex: /\bwhat\s+should\s+I\s+save\s+to\s+knowledge\b/i, type: 'extract-knowledge' },
  { regex: /\bextract\s+(tasks?\s+and\s+knowledge|knowledge\s+and\s+tasks?)\b/i, type: 'extract-tasks-knowledge' },
  { regex: /\bcreate\s+tasks?\s+from\s+(last|this)\s+response\b/i, type: 'extract-tasks-knowledge' },
  { regex: /\b(open|show)\s+ai\s+responses?\b/i, type: 'open-ai-responses' },
  { regex: /\bopen\s+response\s+archive\b/i, type: 'open-ai-responses' },

  // ── Brain Index ──
  { regex: /\baudit\s+(my\s+)?(war\s+room\s+)?brain\b/i, type: 'audit-brain' },
  { regex: /\b(brain|system|war\s+room)\s+(health|audit)\b/i, type: 'audit-brain' },
  { regex: /\bwhat\s+needs\s+(attention|work|action)\b/i, type: 'brain-attention' },
  { regex: /\bshow\s+(active\s+|all\s+)?blockers?\s*(across\s+systems?)?\b/i, type: 'brain-active-blockers' },
  { regex: /\bwhat('s|\s+is|\s+are)\s+(blocking|blocked)\s+(me|us)\b/i, type: 'brain-active-blockers' },
  { regex: /\bwhat\s+blockers?\s*(are\s+)?(open|active|current)?\b/i, type: 'brain-active-blockers' },
  { regex: /\bshow\s+stale\s+(systems?|data)\b/i, type: 'brain-stale-systems' },
  { regex: /\bwhat\s+(is\s+)?(stale|out\s+of\s+date|old\s+data)\b/i, type: 'brain-stale-systems' },
  { regex: /\b(show\s+)?(current\s+)?client\s+priorities?\b/i, type: 'brain-client-priorities' },
  { regex: /\b(show\s+)?campaign\s+priorities?\b/i, type: 'brain-campaign-priorities' },
  { regex: /\b(show\s+)?personal\s+priorities?\b/i, type: 'brain-personal-priorities' },
  { regex: /\bwhat\s+can\s+(jarvis|i\s+trust)\s+(safely\s+use|use\s+safely)\b/i, type: 'brain-safe-for-jarvis' },
  { regex: /\b(safe|trusted|reliable)\s+knowledge\s+(for\s+jarvis)?\b/i, type: 'brain-safe-for-jarvis' },

  // ── Assistant Commander ──
  { regex: /\b(commander\s+mode|assistant\s+commander|run\s+commander|command\s+mode)\b/i, type: 'commander-mode' },
  { regex: /\bwhat\s+should\s+I\s+work\s+on(\s+right\s+now|\s+today)?\b/i, type: 'commander-mode' },
  { regex: /\bgive\s+(me\s+)?(my\s+)?next\s+move\b/i, type: 'give-next-move' },
  { regex: /\bwhat('s|\s+is)\s+(my\s+)?next\s+move\b/i, type: 'give-next-move' },
  { regex: /\bdecide\s+(my\s+)?next\s+move\b/i, type: 'decide-next-move' },
  { regex: /\b(just\s+)?(decide|tell\s+me\s+what\s+to\s+do|you\s+decide|pick\s+my\s+next)\b/i, type: 'decide-next-move' },
  { regex: /\b(run\s+)?(command|commander|war\s+room)\s+briefing\b/i, type: 'command-briefing' },
  { regex: /\b(sit(uation\s+)?rep(ort)?|sitrep|full\s+readout)\b/i, type: 'command-briefing' },
  { regex: /\bwhat\s+should\s+I\s+do\s+first\b/i, type: 'what-should-first' },
  { regex: /\bwhat\s+do\s+I\s+(start|begin)\s+with\b/i, type: 'what-should-first' },
  { regex: /\b(what'?s?\s+my\s+)?(top|highest|first)\s+priority(\s+now|\s+today)?\b/i, type: 'what-should-first' },
  { regex: /\bwhere\s+do\s+I\s+start\b/i, type: 'what-should-first' },
  { regex: /\bplan\s+(my\s+)?next\s+(2|two)\s+hours?\b/i, type: 'plan-next-2-hours' },
  { regex: /\b(two?|2)\s+hour\s+plan\b/i, type: 'plan-next-2-hours' },
  { regex: /\bplan\s+(today|my\s+day)\s+(from\s+(current\s+)?state|from\s+data)\b/i, type: 'plan-today-from-state' },
  { regex: /\b(full\s+day\s+plan|build\s+(today'?s?\s+)?plan|day\s+plan\s+from\s+data)\b/i, type: 'plan-today-from-state' },

  // ── Brain Learning Loop (Phase 3.12E) — must precede general brain-update ──
  { regex: /\b(scan\s+my\s+brain|run\s+(a\s+)?brain\s+scan|brain\s+scan)\b/i, type: 'run-brain-scan' },
  { regex: /\bshow\s+(the\s+)?learning\s+loop\b|\blearning\s+loop\s+(status|summary)\b|^\s*learning\s+loop\s*$/i, type: 'show-learning-loop' },
  { regex: /\bwhat\s+(did|has)\s+the\s+brain\s+learn(ed)?\b/i, type: 'what-brain-learned' },
  { regex: /\bwhat\s+(should|can)\s+(jarvis|the\s+brain|it)\s+learn(\s+next)?\b/i, type: 'what-learn-next' },
  { regex: /\breview\s+brain\s+updates?\b/i, type: 'show-brain-update-proposals' },
  { regex: /\bwhat\s+context\s+is\s+unsafe\b/i, type: 'what-knowledge-unsafe-jarvis' },
  { regex: /\bwhat\s+context\s+is\s+stale\b/i, type: 'brain-stale-systems' },

  // ── Guided Brain Update (Phase 3.12G) — must precede ALL broader brain-update
  //    patterns: "guide brain update" contains "brain update", and "help me fix
  //    brain update" contains "fix … update" (correct-brain-update would shadow it).
  { regex: /\b(guide(d)?\s+(me\s+)?(through\s+)?brain\s+updates?|guide\s+me\s+through\s+the\s+brain)\b/i, type: 'guide-brain-update' },
  { regex: /\bhelp\s+me\s+(fix|with|answer)\s+(the\s+)?brain\s+updates?\b/i, type: 'guide-brain-update' },
  { regex: /\bask\s+me\s+what\s+the\s+brain\s+needs\b/i, type: 'what-brain-question' },
  { regex: /\bwhat\s+question\s+(should|do)\s+i\s+answer\b/i, type: 'what-brain-question' },
  { regex: /\bwhat\s+does\s+the\s+brain\s+need(\s+from\s+me)?\b/i, type: 'what-brain-question' },
  { regex: /\bextract\s+my\s+answer\b/i, type: 'extract-guided-answer' },
  { regex: /\bimprove\s+this\s+proposal\b/i, type: 'extract-guided-answer' },
  // "show brain updates" (plural, no "proposals") previously fell through to unknown
  { regex: /\b(show|review)\s+(pending\s+)?brain\s+updates\b/i, type: 'show-brain-update-proposals' },

  // ── Brain Update ── (most-specific patterns first to avoid substring shadowing)
  // apply variants — must precede general brain-update
  { regex: /\bapply\s+(accepted\s+)?(brain\s+(update\s+)?|context\s+)(updates?|proposals?)\b/i, type: 'apply-brain-updates' },
  { regex: /\bapply\s+accepted\s+(updates?|proposals?)\b/i, type: 'apply-brain-updates' },
  { regex: /\brun\s+accepted\s+updates?\b/i, type: 'apply-brain-updates' },
  // show proposals — must precede general brain-update (both contain "brain update")
  { regex: /\bshow\s+brain\s+update\s+proposals?\b/i, type: 'show-brain-update-proposals' },
  { regex: /\b(brain\s+(update\s+)?proposals?|pending\s+brain\s+updates?|brain\s+proposals?)\b/i, type: 'show-brain-update-proposals' },
  // general brain-update
  { regex: /\b(brain\s+update|update\s+brain|refresh\s+brain|scan\s+brain|context\s+refresh|audit\s+brain)\b/i, type: 'brain-update' },
  { regex: /\b(run|open)\s+brain\s+update\b/i, type: 'brain-update' },
  // correct/reopen/extract
  { regex: /\b(correct|fix|undo|revert)\s+(applied\s+|bad\s+)?brain\s+update\b/i, type: 'correct-brain-update' },
  { regex: /\b(fix|correct)\s+(applied\s+|bad\s+)?(brain\s+)?update\b/i, type: 'correct-brain-update' },
  { regex: /\b(reopen|what\s+brain\s+update\s+needs)\s+(brain\s+update|correction|proposal)?\b/i, type: 'reopen-brain-update' },
  { regex: /\b(extract\s+(brain\s+update\s+)?context|extract\s+from\s+context|improve\s+brain\s+(update\s+)?proposal|improve\s+brain\s+suggestion)\b/i, type: 'extract-brain-context' },

  // ── Phone / PWA ──
  { regex: /\b(pwa\s+status|app\s+status|install\s+status|progressive\s+web\s+app)\b/i, type: 'pwa-status' },
  { regex: /\b(phone\s+mode|phone\s+(url|setup)|use\s+(war\s+room\s+)?on\s+phone|mobile\s+setup)\b/i, type: 'phone-mode' },
  { regex: /\b(install\s+(app|war\s+room)|add\s+to\s+home\s+screen|install\s+(to\s+)?phone)\b/i, type: 'install-app' },
  { regex: /\b(how\s+do\s+i\s+use|how\s+to\s+use).*(phone|mobile)\b/i, type: 'how-to-use-on-phone' },

  // ── Show all (expand last response) ──
  { regex: /^(show\s+all|show\s+full\s+list|expand|list\s+everything|show\s+everything|full\s+list)(\s+.*)?$/i, type: 'show-all' },

  // ── Reformat last response (before ask-agent) ──
  {
    regex: /^(give me|make it|make that|turn that into|reformat|convert to|just the|only the|write (?:a|an|the))\b/i,
    type: 'reformat-last',
    extract: (_, u) => {
      const target = parseReformatCommand(u);
      return target ? { reformatTarget: target } : {};
    },
  },

  // ── Agent (after specific commands above) ──
  {
    regex: /\bask\s+(.+)/i,
    type: 'ask-agent',
    extract: (m) => parseAskAgent(m[1]),
  },

  // ── Brain Room (Phase 3.12D) — before generic navigate so "show brain
  //    room", "enter the brain", and bare "brain room" all route to /brain.
  //    "open brain update" stays untouched (matched earlier as brain-update).
  {
    regex: /\b(?:open|show|enter|go\s+to)\s+(?:the\s+)?brain\s+room\b|\benter\s+(?:the\s+)?brain\b|^\s*brain\s+room\s*$/i,
    type: 'navigate',
    extract: () => ({ navPath: '/brain' }),
  },

  // ── Navigation ──
  {
    regex: /\b(go\s+to|open|show\s+me|navigate\s+to|switch\s+to)\s+(.+)/i,
    type: 'navigate',
    extract: (m) => ({ navPath: getNavPath(m[2]) ?? undefined }),
  },

  // ── Help ──
  { regex: /\b(help|what\s+can\s+you\s+do|commands?|capabilities)\b/i, type: 'help' },
];

// ─── Parse ask-agent utterance ────────────────────────────────────────────────
function parseAskAgent(rest: string): Partial<ParsedCommand> {
  const lower = rest.toLowerCase();
  let foundId: AgentId | null = null;
  let nameEnd = 0;

  for (const [name, id] of AGENT_NAME_MAP) {
    const withThe = 'the ' + name;
    let idx = lower.indexOf(withThe);
    if (idx >= 0) { foundId = id; nameEnd = idx + withThe.length; break; }
    idx = lower.indexOf(name);
    if (idx >= 0) { foundId = id; nameEnd = idx + name.length; break; }
  }

  if (!foundId) return {};

  let question = rest.slice(nameEnd).trim();
  question = question.replace(/^(?:about|to|regarding|for|on|if|whether|how|what|why|when)\s+/i, '').trim();
  if (!question) question = rest.trim();

  return { agentId: foundId, question };
}

// ─── Nav path lookup ──────────────────────────────────────────────────────────
function getNavPath(text: string): string | null {
  const clean = text
    .toLowerCase()
    .replace(/\b(the|page|section|tab|area|my)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [key, path] of NAV_MAP) {
    if (clean.includes(key)) return path;
  }
  return null;
}

// ─── Main parse function ──────────────────────────────────────────────────────
export function parseCommand(utterance: string): ParsedCommand {
  const base: ParsedCommand = { type: 'unknown', raw: utterance };

  // ── Phase 3.11.6K-PREP-C: Intent Router pre-processing ──
  const intent = routeIntent(utterance);

  // 1. Wake-word-only input — nothing after "jarvis"/"hey jarvis"/etc.
  if (intent.isWakeOnly) {
    return {
      ...base,
      type: 'wake-ready',
      wakeStripped: true,
      routerReason: intent.routeReason,
    };
  }

  // 2. High-confidence alias match — use the router's CommandType directly
  if (intent.confidence === 'high' && intent.commandType) {
    return {
      ...base,
      type: intent.commandType,
      navPath: intent.navPath,
      detectedEntities: intent.detectedEntities,
      wakeStripped: intent.wakeStripped,
      routerReason: intent.routeReason,
    };
  }

  // 3. Use wake-stripped text for regex matching when a wake word was present
  const matchTarget = intent.wakeStripped ? intent.cleanedText : utterance;

  for (const { regex, type, extract } of PATTERNS) {
    const m = matchTarget.match(regex);
    if (m) {
      const extras = extract ? extract(m, matchTarget) : {};
      return {
        ...base,
        ...extras,
        type,
        wakeStripped: intent.wakeStripped,
        detectedEntities: intent.detectedEntities,
      };
    }
  }

  // 4. Medium-confidence alias match (fallback after regex miss)
  if (intent.confidence === 'medium' && intent.commandType) {
    return {
      ...base,
      type: intent.commandType,
      navPath: intent.navPath,
      detectedEntities: intent.detectedEntities,
      wakeStripped: intent.wakeStripped,
      routerReason: intent.routeReason,
    };
  }

  // 5. Unknown — pass detected entities for smarter error message
  return {
    ...base,
    detectedEntities: intent.detectedEntities,
    wakeStripped: intent.wakeStripped,
    routerReason: intent.routeReason,
  };
}

// ─── Fuzzy task matching ──────────────────────────────────────────────────────
export function fuzzyMatchTask(text: string, tasks: Task[]): Task | null {
  if (!text) return null;
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (words.length === 0) return null;

  let best: Task | null = null;
  let bestScore = 0;
  for (const task of tasks) {
    const taskWords = task.text.toLowerCase().split(/\s+/);
    const score = words.filter((w) => taskWords.some((tw) => tw.includes(w) || w.includes(tw))).length;
    if (score > bestScore) { bestScore = score; best = task; }
  }
  return bestScore >= 1 ? best : null;
}

// ─── Build context string for voice agent queries ─────────────────────────────
// Delegates to buildFullContextPack for comprehensive context
export function buildVoiceContext(): string {
  return buildFullContextPack();
}

// ─── Agent labels ─────────────────────────────────────────────────────────────
export const AGENT_LABELS: Record<AgentId, string> = {
  'chief-of-staff': 'Chief of Staff',
  'teas-coach': 'TEAS Coach',
  'job-operator': 'Job Operator',
  'ads-strategist': 'Meta Strategist',
  'creative-director': 'Creative Director',
  'rio-operator': 'Rio Operator',
};

// ─── Capability groups for the UI ─────────────────────────────────────────────
export interface CapabilityCmd {
  label: string;
  utterance: string;
  prefill?: boolean;
}

export interface CapabilityGroup {
  label: string;
  color: string;
  commands: CapabilityCmd[];
}

export const CAPABILITY_GROUPS: CapabilityGroup[] = [
  {
    label: 'Daily',
    color: 'text-cyan-500',
    commands: [
      { label: 'Start my day', utterance: 'start my day' },
      { label: 'End my day', utterance: 'end my day' },
      { label: 'My briefing', utterance: 'give me my briefing' },
      { label: 'Add top 3 to board', utterance: 'add top 3 to board' },
      { label: 'Open today\'s log', utterance: 'open today\'s log' },
      { label: 'Reopen today', utterance: 'reopen today' },
    ],
  },
  {
    label: 'Tasks',
    color: 'text-green-500',
    commands: [
      { label: 'Add task…', utterance: 'add task ', prefill: true },
      { label: 'Mark done…', utterance: 'mark done ', prefill: true },
      { label: 'Show tasks', utterance: 'show today\'s tasks' },
      { label: 'Show unfinished', utterance: 'show unfinished tasks' },
      { label: 'Move to tomorrow', utterance: 'move unfinished tasks to tomorrow' },
    ],
  },
  {
    label: 'Navigation',
    color: 'text-blue-500',
    commands: [
      { label: 'Dashboard', utterance: 'open dashboard' },
      { label: 'Jobs', utterance: 'open job search' },
      { label: 'TEAS', utterance: 'open teas' },
      { label: 'Clients', utterance: 'open clients' },
      { label: 'Agents', utterance: 'open agent team' },
      { label: 'Daily Logs', utterance: 'open daily logs' },
      { label: 'Ads Analytics', utterance: 'open ads analytics' },
      { label: 'Stranded', utterance: 'open stranded' },
      { label: 'Creative', utterance: 'open creative' },
    ],
  },
  {
    label: 'Agents',
    color: 'text-purple-500',
    commands: [
      { label: 'What\'s next?', utterance: 'what should I do next' },
      { label: 'Meta strategist', utterance: 'ask the meta strategist about Acme' },
      { label: 'TEAS coach', utterance: 'ask the teas coach what to study' },
      { label: 'Job operator', utterance: 'ask the job operator what to do next' },
      { label: 'Creative director', utterance: 'ask the creative director what to work on' },
    ],
  },
  {
    label: 'Logs',
    color: 'text-yellow-500',
    commands: [
      { label: 'Edit today\'s log', utterance: 'edit today\'s log' },
      { label: 'Mark today important', utterance: 'mark today important' },
      { label: 'Show blockers', utterance: 'show my blockers' },
      { label: 'Show tomorrow top 3', utterance: 'show tomorrow\'s top 3' },
      { label: 'Add note…', utterance: 'add note to log ', prefill: true },
    ],
  },
  {
    label: 'Replay',
    color: 'text-cyan-400',
    commands: [
      { label: 'Replay that', utterance: 'replay that' },
      { label: 'Stop speaking', utterance: 'stop speaking' },
      { label: 'What was last?', utterance: 'what was the last thing you told me' },
      { label: 'Continue that', utterance: 'continue that' },
      { label: 'Regenerate that', utterance: 'regenerate that' },
      { label: 'Copy that', utterance: 'copy that' },
      { label: 'Save to AI responses', utterance: 'save that to AI responses' },
      { label: 'Show failed', utterance: 'show failed commands' },
    ],
  },
  {
    label: 'Memory',
    color: 'text-violet-500',
    commands: [
      { label: 'Last agent told me', utterance: 'what did the last agent tell me' },
      { label: 'Open AI action items', utterance: 'show my open AI action items' },
      { label: "What I've ignored", utterance: 'what have I been ignoring' },
      { label: 'What keeps getting pushed', utterance: 'what keeps getting pushed to tomorrow' },
      { label: 'What did we decide', utterance: 'what did we already decide about ', prefill: true },
    ],
  },
  {
    label: 'RIO Agency',
    color: 'text-orange-500',
    commands: [
      { label: 'Open Rio Agency', utterance: 'open rio agency' },
      { label: 'Add prospect', utterance: 'add a prospect' },
      { label: 'Prospects to contact', utterance: 'what prospects should I contact today' },
      { label: 'Follow-ups due', utterance: 'what follow-ups are due today' },
      { label: 'Hot leads', utterance: 'show my hot prospects' },
      { label: 'Outreach ready', utterance: 'show outreach ready' },
      { label: 'Opportunities', utterance: 'show my local opportunities' },
      { label: 'Build search brief', utterance: 'build a search brief' },
      { label: 'Open local search', utterance: 'open local search tab' },
      { label: 'Latest search results', utterance: 'show latest opportunity search' },
      { label: 'High quality leads', utterance: 'show high quality leads' },
      { label: 'Leads to contact today', utterance: 'what leads should I contact today' },
      { label: 'Agency pipeline summary', utterance: 'summarize my agency pipeline' },
      { label: 'Prospects no follow-up', utterance: 'show prospects with no follow-up' },
      { label: 'Clients from RIO', utterance: 'show clients from RIO prospects' },
      { label: 'Blocking revenue tasks', utterance: 'what rio tasks are blocking revenue' },
    ],
  },
  {
    label: 'Analytics',
    color: 'text-green-500',
    commands: [
      { label: 'Open Intake', utterance: 'open analytics intake' },
      { label: 'Ad tasks', utterance: 'what ad tasks should I do' },
      { label: 'Ad changes', utterance: 'what changed since last ad check' },
      { label: 'Campaigns review', utterance: 'what campaigns need review' },
      { label: 'Client update', utterance: 'generate client update' },
      { label: 'Tell Alex', utterance: 'what should I tell ', prefill: true },
    ],
  },
  {
    label: 'Reformat',
    color: 'text-orange-500',
    commands: [
      { label: 'Short version', utterance: 'give me the short version' },
      { label: 'Explain why', utterance: 'explain why' },
      { label: 'More direct', utterance: 'make it more direct' },
      { label: 'Less AI', utterance: 'make it sound less AI' },
      { label: 'Client reply', utterance: 'turn that into a client reply' },
      { label: 'Text message', utterance: 'turn that into a text message' },
      { label: 'Next move only', utterance: 'give me the next move only' },
      { label: 'Media buyer readout', utterance: 'give me the media buyer readout' },
      { label: 'TEAS tutor version', utterance: 'give me the TEAS tutor version' },
    ],
  },
];
