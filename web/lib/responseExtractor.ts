import { getKnowledge } from './knowledgeStore';
import type {
  KnowledgeCategory,
  KnowledgeExpertMode,
  VerifiedStatus,
  KnowledgeConfidence,
} from './knowledgeStore';
import type { ActionItemCategory } from './agentTypes';

// ─── Output types ─────────────────────────────────────────────────────────────

export interface SuggestedKnowledgeItem {
  id: string;
  title: string;
  category: KnowledgeCategory;
  expertMode: KnowledgeExpertMode;
  verifiedStatus: VerifiedStatus;
  confidence: KnowledgeConfidence;
  summary: string;
  rules: string[];
  tags: string[];
  sourceSnippet: string;
  included: boolean;
  duplicateOf?: string; // title of an existing item that looks similar
}

export interface SuggestedTaskItem {
  id: string;
  text: string;
  priority: 'high' | 'medium' | 'low';
  category: ActionItemCategory;
  sourceSnippet: string;
  included: boolean;
}

export interface ExtractedResult {
  knowledge: SuggestedKnowledgeItem[];
  tasks: SuggestedTaskItem[];
  ignoredFacts: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ─── Fact detection (one-time data, should NOT become knowledge) ──────────────

const FACT_PATTERNS: RegExp[] = [
  /\$[\d,]+(\.\d+)?\s*(spend|spent|cpl|cpc|cpm|per\s+(lead|signup|click))/i,
  /\d+\s+(leads?|signups?|conversions?|clicks?|impressions?|results?)\s*(total|reported|tracked)?\b/i,
  /(video|ad|creative)\s+\d+\s+(spent|got|had|generated|reached)\s+\$?[\d,]+/i,
  /spent?\s+\$[\d,]+/i,
  /meta.reported\s+(leads?|cpl|signups?)/i,
  /postscript.tracked\s+(leads?|signups?)/i,
  /cost\s+per\s+(lead|signup|click)\s*[:=]\s*\$[\d,.]+/i,
  /batch\s+\d+\s+spent/i,
  /total\s+(spend|leads?|signups?):\s*[\d$]/i,
];

const RULE_SIGNAL_PATTERNS: RegExp[] = [
  /\bshould\b|\bmust\b|\balways\b|\bnever\b|\bdo\s+not\b|\bdon't\b/i,
  /\bif\s+.{5,}\s+then\b/i,
  /\bwhen\s+.{5,},\s*(use|check|avoid|confirm)/i,
  /\bnot\s+(just|only)\b|\binstead\b|\bdo\s+not\s+use\b/i,
];

function looksLikeFact(sentence: string): boolean {
  if (RULE_SIGNAL_PATTERNS.some(p => p.test(sentence))) return false;
  return FACT_PATTERNS.some(p => p.test(sentence));
}

function isJunkLine(s: string): boolean {
  if (s.length < 10 || s.length > 250) return true;
  if (/^(readout|move|next|watch|done\.|processing|summary|status|overview|report):/i.test(s)) return true;
  if (/^\w[\w\s]+:\s*\$?[\d,]+/.test(s)) return true;
  if (/^(spend|leads?|cpl|cpc|cpm|impressions?|clicks?|signups?)\s*:/i.test(s)) return true;
  return false;
}

// ─── Topic signal detection ───────────────────────────────────────────────────

interface TopicSignal {
  key: string;
  pattern: RegExp;
}

const TOPIC_SIGNALS: TopicSignal[] = [
  { key: 'meta-postscript', pattern: /postscript|external\s+signup|tracking\s+caveat|not\s+fully\s+active|meta.*lead.*postscript|postscript.*vs.*meta/i },
  { key: 'tracking-issue', pattern: /tracking\s*(was\s*)?(broken|fix|fixed|not\s+active|incomplete|not\s+fully)|post.?fix/i },
  { key: 'creative-performance', pattern: /video\s+\d|creative.*cpl|cpl.*creative|strongest.*creative|weakest.*creative|paused.*inefficient|above.*target.*cpl/i },
  { key: 'scale-signal', pattern: /scal(e|ing)|10.15%|budget\s+increase|before\s+scaling|confirm.*before.*scal/i },
  { key: 'objective-mismatch', pattern: /wrong\s+objective|not\s+optimiz|engagement.*no.*signup|engagement.*sign.*up|campaign\s+objective.*align/i },
  { key: 'data-insufficient', pattern: /too\s+early|limited\s+data|not\s+enough\s+data|insufficient|more\s+spend\s+before/i },
  { key: 'funnel-issue', pattern: /funnel|landing\s+page|form\s+friction|destination|click.*but.*no.*sign|strong.*ctr.*weak.*sign/i },
  { key: 'rio-outreach', pattern: /outreach\s+cadence|follow.?up.*due|follow.up\s+protocol|prospect.*contact|DM\s+them|3\s+touches/i },
  { key: 'teas-study', pattern: /TEAS|ATI\s+TEAS|nursing\s+school|study\s+loop|weak\s+area.*TEAS|subdomain/i },
  { key: 'creative-export', pattern: /after\s+effects|blender|video\s+edit|export.*video|hook\s+quality|hook\s+first/i },
  { key: 'lead-quality', pattern: /lead\s+quality|subscriber\s+quality|qualified.*lead|junk\s+lead|confirm.*quality/i },
  { key: 'budget-pacing', pattern: /budget.*pacing|spend.*pace|daily\s+budget|budget.*flat|underspend|overspend/i },
];

function detectTopics(text: string): Set<string> {
  const found = new Set<string>();
  for (const signal of TOPIC_SIGNALS) {
    if (signal.pattern.test(text)) found.add(signal.key);
  }
  return found;
}

// ─── Knowledge templates ──────────────────────────────────────────────────────

interface KnowledgeTemplate {
  triggers: string[];
  title: string;
  category: KnowledgeCategory;
  expertMode: KnowledgeExpertMode;
  verifiedStatus: VerifiedStatus;
  confidence: KnowledgeConfidence;
  summary: string;
  rules: string[];
  tags: string[];
}

const KNOWLEDGE_TEMPLATES: KnowledgeTemplate[] = [
  {
    triggers: ['meta-postscript', 'tracking-issue'],
    title: 'Separate Meta Leads From External Signup Sources',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'When Meta lead tracking was not fully active during the early campaign window, external signup sources like Postscript must be kept separate from Meta-reported leads. Use the external source as the stronger reference for total volume; use Meta data directionally for creative and ad set performance after the tracking fix.',
    rules: [
      'Do not combine Meta-reported leads and external tracked signups into a single number.',
      'If Meta tracking was broken early, use Postscript or the external platform as the reference for total signup volume.',
      'Use Meta data for directional campaign, ad set, and creative performance only after tracking is confirmed fixed.',
      'Always explain the tracking caveat clearly when Meta leads and external signups do not match.',
    ],
    tags: ['meta ads', 'postscript', 'tracking', 'attribution', 'lead tracking', 'sms signups'],
  },
  {
    triggers: ['tracking-issue', 'creative-performance'],
    title: 'Creative-Level Data After Tracking Fix Is Cleaner',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'When the conversion event, embed form, or success-page tracking was broken early in a campaign, give more weight to creative performance data collected after the tracking fix. Do not over-penalize or over-reward creatives based on the broken-tracking window.',
    rules: [
      'Give more weight to creative data from after the conversion event and signup flow are confirmed working.',
      'Do not make final scale or cut decisions based on a window when tracking was incomplete.',
      'Use post-fix creative performance to decide which ads to keep live, monitor, or cut.',
    ],
    tags: ['meta ads', 'creative testing', 'tracking', 'conversion tracking', 'cpl'],
  },
  {
    triggers: ['creative-performance', 'scale-signal'],
    title: 'Do Not Scale Aggressively From One Strong Creative Too Early',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'When one creative is outperforming but data is still limited, keep it live and monitor quality before scaling. A controlled 10–15% budget increase is safer than a large jump.',
    rules: [
      'Keep the strongest creative live when it is under target CPL.',
      'Confirm lead or signup quality before any budget increase.',
      'Avoid aggressive budget jumps when the campaign still has limited data.',
      'Use controlled 10–15% budget increases only after performance holds for at least 48 hours.',
    ],
    tags: ['meta ads', 'scaling', 'creative testing', 'limited data', 'cpl'],
  },
  {
    triggers: ['lead-quality'],
    title: 'Confirm Lead or Signup Quality Before Scaling',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'Low CPL or high signup volume only matters if the leads are qualified. Always check quality before scaling — junk signups at a cheap CPL are still junk.',
    rules: [
      'Before scaling a campaign with low CPL, confirm lead or subscriber quality with the client.',
      'Check Postscript or CRM open/click rates if email or SMS quality is the metric.',
      'If quality is poor, pause scale decisions and review creative and audience targeting.',
    ],
    tags: ['meta ads', 'lead quality', 'scaling', 'signups', 'postscript'],
  },
  {
    triggers: ['objective-mismatch'],
    title: 'Campaign Objective Must Match Business Goal',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'Objective, optimization event, CTA, and destination must all point at the same business goal. Engagement campaigns build social proof but do not drive SMS signups or sales.',
    rules: [
      'If the goal is SMS signups, run Traffic or Lead Gen — not Engagement.',
      'If the goal is sales, optimize for Purchase — not Link Click.',
      'The destination URL must complete what the ad promises.',
      'Engagement campaigns do not drive signups or sales efficiently.',
    ],
    tags: ['meta ads', 'objective', 'optimization event', 'funnel', 'engagement'],
  },
  {
    triggers: ['funnel-issue'],
    title: 'Check Funnel When Clicks Are Strong But Conversions Are Weak',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'Strong CTR or landing page views combined with weak signups or conversions means the issue is in the funnel, not the ad. Check the landing page, form, CTA clarity, and tracking event before killing the creative.',
    rules: [
      'Strong CTR + weak conversions = funnel issue, not creative issue.',
      'Check landing page load speed, mobile layout, and form friction.',
      'Verify the conversion event fires on the correct success page.',
      'Do not kill the ad before confirming whether the landing page converts.',
    ],
    tags: ['meta ads', 'funnel', 'landing page', 'conversion', 'tracking', 'ctr'],
  },
  {
    triggers: ['data-insufficient'],
    title: 'Wait for Sufficient Data Volume Before Scaling or Killing',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'Do not scale or kill campaigns based on insufficient data. Name data limitations explicitly when making recommendations instead of pretending to know.',
    rules: [
      'Need at least 50 optimization events before making confident campaign decisions.',
      'For low-volume events like purchases or leads, wait 7+ days before scaling decisions.',
      'Do not panic-kill campaigns in the learning phase.',
      'State data limitations clearly when making recommendations.',
    ],
    tags: ['meta ads', 'data', 'decisions', 'learning phase', 'limited data'],
  },
  {
    triggers: ['budget-pacing'],
    title: 'Diagnose Underspend Before Adjusting Creative or Audience',
    category: 'Meta Ads',
    expertMode: 'ads-strategist',
    verifiedStatus: 'User Playbook',
    confidence: 'Medium',
    summary: 'When a campaign is underspending, check budget, audience size, bid strategy, and ad quality score before blaming creative. Underspend is often structural, not creative.',
    rules: [
      'Check audience size and overlap before changing creative for underspend.',
      'Verify bid cap is not too restrictive if using manual bidding.',
      'Confirm the ad is approved and not stuck in review.',
      'Expanding audience is often more effective than new creative for underspend.',
    ],
    tags: ['meta ads', 'budget', 'pacing', 'underspend', 'delivery'],
  },
  {
    triggers: ['rio-outreach'],
    title: 'Outreach Cadence and Follow-Up Protocol',
    category: 'RIO Agency',
    expertMode: 'rio-operator',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'First contact → wait 3 days → follow-up → wait 5 days → final follow-up. Move to Not Fit if no response after 3 touches.',
    rules: [
      'Day 0: First DM or email.',
      'Day 3: Follow-up if no reply.',
      'Day 8: Final follow-up referencing something specific about their business.',
      'If no reply after 3 touches, mark Not Fit and archive for 90 days.',
    ],
    tags: ['rio', 'outreach', 'follow-up', 'cadence', 'dm'],
  },
  {
    triggers: ['teas-study'],
    title: 'TEAS Study Loop — Target Weak Subdomains First',
    category: 'TEAS',
    expertMode: 'teas-coach',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'Focus every study session on lowest-scored subdomains first. Do not distribute time evenly across all sections.',
    rules: [
      'Identify the 2 lowest-scoring subdomains each week.',
      'Do 2–3 focused practice sessions per weak area before retesting.',
      'Only move on when the weak area scores consistently above 70%.',
      'Use ATI official practice tests, not third-party, unless no ATI material exists.',
    ],
    tags: ['teas', 'study', 'weak areas', 'subdomain', 'ati'],
  },
  {
    triggers: ['creative-export'],
    title: 'Hook-First Production Workflow for Short-Form Video',
    category: 'Creative Production',
    expertMode: 'creative-director',
    verifiedStatus: 'User Playbook',
    confidence: 'High',
    summary: 'Always build the hook before anything else. If the first 2 seconds do not grab attention, the rest of the edit does not matter.',
    rules: [
      'Build the hook first — do not start with B-roll or ambient shots.',
      'Test the hook by watching only the first 2 seconds out of context.',
      'Match edit pace to music or sound design — do not cut randomly.',
      'Export a draft before perfecting audio or color — review shape first.',
    ],
    tags: ['creative', 'hook', 'video editing', 'after effects', 'short form'],
  },
];

// ─── Task extraction ──────────────────────────────────────────────────────────

const TASK_ACTION_VERBS = /\b(monitor|check|pull|send|review|cut|replace|export|verify|confirm|scale|pause|test|update|draft|run|import|analyze|follow\s+up|reach\s+out|watch|contact|research)\b/i;

const TIME_TODAY = /\btoday\b|\bright\s+now\b|\basap\b|\bimmediately\b/i;
const TIME_TOMORROW = /\btomorrow\b|24.48\s*(hour|hr|h)\b|next\s+24/i;
const TIME_WEEK = /this\s+week|next\s+few\s+days|in\s+a\s+few\s+days/i;

function detectDueBucket(s: string): 'Today' | 'Tomorrow' | 'This Week' | 'Someday' {
  if (TIME_TODAY.test(s)) return 'Today';
  if (TIME_TOMORROW.test(s)) return 'Tomorrow';
  if (TIME_WEEK.test(s)) return 'This Week';
  return 'Someday';
}

function detectTaskCategory(s: string): ActionItemCategory {
  const l = s.toLowerCase();
  if (/acme|campaign|cpl|meta\s+ad|ad\s+set|creative|postscript|video\s+\d|ads?\s+(performance|budget|spend)/.test(l)) return 'Ads';
  if (/prospect|outreach|rio|pipeline|dm|follow.?up.*prospect|contact.*business/.test(l)) return 'Client';
  if (/job|application|interview|resume|healthcare.*job|apply.*to/.test(l)) return 'Job Search';
  if (/teas|ati|study|module|nursing\s+school/.test(l)) return 'TEAS';
  if (/stranded|brand\s+drop|brand\s+content/.test(l)) return 'Stranded';
  if (/creative|edit|export|blender|after\s+effects/.test(l)) return 'Creative';
  if (/blocker|blocked|stuck|can't\s+move/.test(l)) return 'Blocker';
  if (/waiting.*for|waiting.*on|pending.*confirm/.test(l)) return 'Waiting On';
  return 'Today';
}

function detectTaskPriority(s: string): 'high' | 'medium' | 'low' {
  const l = s.toLowerCase();
  if (/urgent|asap|critical|immediately|today.*before|confirm.*cpl.*before|cut.*ad|pause.*ad/.test(l)) return 'high';
  if (/tomorrow|24.48|monitor|check|review|pull|follow\s+up/.test(l)) return 'medium';
  return 'low';
}

function extractTaskSentences(text: string): string[] {
  // Split on sentence-ending punctuation or newlines
  const lines = text.split(/\n/);
  const sentences: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // Pull content from "Next:", "Move:", "Watch:" lines — high signal
    const prefixed = line.match(/^(?:next|move|watch|do\s+this\s+now)\s*:\s*(.+)/i);
    if (prefixed && prefixed[1].length > 8) {
      const t = prefixed[1].trim();
      if (!/review each section|open \/rio to action|open dashboard|open \/ads/i.test(t)) {
        sentences.push(t);
      }
      continue;
    }

    // Split regular paragraphs into sentences
    for (const s of line.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 10)) {
      sentences.push(s);
    }
  }

  const tasks: string[] = [];
  for (const s of sentences) {
    if (isJunkLine(s)) continue;
    if (looksLikeFact(s)) continue;
    if (!TASK_ACTION_VERBS.test(s)) continue;
    // Skip meta-advice that isn't actionable
    if (/^(this means|this shows|this indicates|this is because)/i.test(s)) continue;
    tasks.push(s);
  }

  // Deduplicate
  const seen = new Set<string>();
  return tasks.filter(t => {
    const k = t.toLowerCase().slice(0, 40);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 6);
}

function extractFactSentences(text: string): string[] {
  const lines = text.split(/\n/);
  const facts: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.length < 5 || line.length > 150) continue;
    if (!looksLikeFact(line)) continue;
    // Must not be a rule masquerading as a fact
    if (RULE_SIGNAL_PATTERNS.some(p => p.test(line))) continue;
    facts.push(line.replace(/^[-•*]\s*/, ''));
  }

  // Also scan sentences inside paragraphs
  for (const s of text.split(/[.!?\n]+/).map(s => s.trim())) {
    if (s.length < 8 || s.length > 120) continue;
    if (!looksLikeFact(s)) continue;
    if (RULE_SIGNAL_PATTERNS.some(p => p.test(s))) continue;
    facts.push(s);
  }

  const seen = new Set<string>();
  return facts
    .filter(f => {
      const k = f.toLowerCase().slice(0, 40);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 10);
}

// ─── Duplicate detection ──────────────────────────────────────────────────────

function normalizeTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function findDuplicate(title: string): string | undefined {
  try {
    const existing = getKnowledge();
    const norm = normalizeTitle(title);
    for (const item of existing) {
      if (item.archived) continue;
      const existNorm = normalizeTitle(item.title);
      if (existNorm === norm) return item.title;
      const words = norm.split(' ').filter(w => w.length > 4);
      const existWords = existNorm.split(' ');
      const overlap = words.filter(w => existWords.includes(w));
      if (words.length >= 4 && overlap.length >= Math.floor(words.length * 0.55)) {
        return item.title;
      }
    }
  } catch {
    // localStorage may not be available during SSR
  }
  return undefined;
}

// ─── Source snippet helper ────────────────────────────────────────────────────

function buildSnippet(text: string): string {
  return text.replace(/\n/g, ' ').trim().slice(0, 280);
}

// ─── Main extractor ───────────────────────────────────────────────────────────

export function extractFromResponse(
  text: string,
  _agentId?: string,
): ExtractedResult {
  if (!text || text.trim().length < 20) {
    return { knowledge: [], tasks: [], ignoredFacts: [] };
  }

  const topics = detectTopics(text);
  const usedTitles = new Set<string>();
  const knowledge: SuggestedKnowledgeItem[] = [];

  for (const tmpl of KNOWLEDGE_TEMPLATES) {
    if (!tmpl.triggers.some(t => topics.has(t))) continue;
    if (usedTitles.has(tmpl.title)) continue;
    usedTitles.add(tmpl.title);

    const dup = findDuplicate(tmpl.title);
    knowledge.push({
      id: uid(),
      title: tmpl.title,
      category: tmpl.category,
      expertMode: tmpl.expertMode,
      verifiedStatus: tmpl.verifiedStatus,
      confidence: tmpl.confidence,
      summary: tmpl.summary,
      rules: [...tmpl.rules],
      tags: [...tmpl.tags],
      sourceSnippet: buildSnippet(text),
      included: !dup, // auto-uncheck if duplicate
      ...(dup ? { duplicateOf: dup } : {}),
    });
  }

  const taskSentences = extractTaskSentences(text);
  const tasks: SuggestedTaskItem[] = taskSentences.map(s => ({
    id: uid(),
    text: s,
    priority: detectTaskPriority(s),
    category: detectTaskCategory(s),
    sourceSnippet: s,
    included: true,
  }));

  const ignoredFacts = extractFactSentences(text);

  return { knowledge, tasks, ignoredFacts };
}
