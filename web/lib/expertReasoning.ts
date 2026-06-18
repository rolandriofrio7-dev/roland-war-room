import type { KnowledgeItem, KnowledgeCategory, KnowledgeType } from './knowledgeStore';

// ─── Types ─────────────────────────────────────────────────────────────────────

export type ExpertStatus = 'expert-ready' | 'needs-conditions' | 'too-absolute' | 'risky';
export type AccuracyRisk = 'low' | 'medium' | 'high';

export interface ExpertSuggestedRewrite {
  title?: string;
  summary?: string;
  additionalRules: string[];
  warningsToAdd: string[];
  suggestedType: KnowledgeType;
}

export interface ExpertReasoningResult {
  expertScore: number;
  expertStatus: ExpertStatus;
  expertReasons: string[];
  expertWarnings: string[];
  conditionalityScore: number;
  precisionScore: number;
  accuracyRisk: AccuracyRisk;
  suggestedType: KnowledgeType;
  absolutePhrases: string[];
  missingConditions: string[];
  suggestedRewrite: ExpertSuggestedRewrite;
}

// ─── Detection helpers ─────────────────────────────────────────────────────────

const ABSOLUTE_SIGNAL: Array<{ regex: RegExp; phrase: string }> = [
  { regex: /\bshould\s+always\b/i, phrase: 'should always' },
  { regex: /never\s+more(\s+than)?\b/i, phrase: 'never more than' },
  { regex: /\ball\s+(campaigns?|clients?|nursing\s+programs?|cases?|situations?)\b/i, phrase: 'all [scope]' },
  { regex: /\bevery\s+time\b/i, phrase: 'every time' },
  { regex: /\bguaranteed\b/i, phrase: 'guaranteed' },
  { regex: /\buniversally\b/i, phrase: 'universally' },
  { regex: /\bwithout\s+exception\b/i, phrase: 'without exception' },
  { regex: /\bin\s+all\s+cases\b/i, phrase: 'in all cases' },
  { regex: /\bmust\s+always\b/i, phrase: 'must always' },
  { regex: /\balways\s+works\b/i, phrase: 'always works' },
  { regex: /\balways\s+scale\b/i, phrase: 'always scale' },
  { regex: /\balways\s+test\b/i, phrase: 'always test' },
  { regex: /\balways\s+run\b/i, phrase: 'always run' },
];

const CONDITION_PATTERNS: RegExp[] = [
  /\bwhen\b/i,
  /\bif\b/i,
  /\bunless\b/i,
  /\bdepends?\s+on\b/i,
  /\bbased\s+on\b/i,
  /\bfor\s+(low|high|limited|small|large|certain|specific)\b/i,
  /\bwith\s+(limited|clean|good|strong|poor|sufficient|enough)\s+(data|tracking|signal|volume|budget)/i,
  /\bonce\s+(enough|at\s+least|sufficient|adequate)\b/i,
  /\bmay\s+vary\b/i,
  /\bvaries?\s+by\b/i,
  /\bdepending\s+on\b/i,
  /\bnot\s+always\b/i,
  /\bconversion\s+volume\b/i,
  /\bbefore\s+(scaling|killing|changing|launching|testing|spending)\b/i,
  /\bafter\s+(tracking|spending|accumulating|reaching|getting|confirming)\b/i,
  /\bunder\s+(these|those|certain|specific)\s+condition/i,
  /\bprovided\s+that\b/i,
  /\bin\s+this\s+case\b/i,
  /\bverify\b/i,
  /\bcheck\s+(with|each|specific|program|the)\b/i,
];

const FACT_PATTERNS: RegExp[] = [
  /\$[\d,]+(\.\d+)?\s*(spend|spent|cpl|cpc|cpm)/i,
  /video\s+\d+\s+(got|spent|had|generated|reached)/i,
  /\d{2,}\s+(leads?|signups?)\s+(today|this\s+week|this\s+month)/i,
  /spent\s+\$[\d,]+/i,
  /(acme|batch\s+\d+)\s+(spent|cost|had|got)/i,
];

const RULE_SIGNAL = /\bshould\b|\bmust\b|\balways\b|\bnever\b|\bdo\s+not\b|\bdon'?t\b|\bif\s+.{5,}\bthen\b|\bwhen\s+.{5,},/i;

function isCampaignFact(item: KnowledgeItem): boolean {
  const text = [item.title, item.summary, ...item.rules].join(' ');
  return FACT_PATTERNS.some(p => p.test(text)) && !RULE_SIGNAL.test(text);
}

// ─── Category-specific checks ──────────────────────────────────────────────────

interface CatCheck {
  deductions: number;
  reasons: string[];
  missing: string[];
}

function checkCategorySpecific(item: KnowledgeItem, text: string): CatCheck {
  const result: CatCheck = { deductions: 0, reasons: [], missing: [] };

  switch (item.category as KnowledgeCategory) {
    case 'Meta Ads': {
      // Creative count without budget/volume conditions
      if (/\d[–\-]\d\s+creative|\btest\s+\d+\s+creative|creatives?\s+per\s+batch/i.test(text)) {
        if (!/(budget|conversion\s+volume|testing\s+goal|spend\s+distribution|how\s+much)/i.test(text)) {
          result.deductions += 8;
          result.reasons.push('Creative testing rule has no budget or conversion volume condition');
          result.missing.push('budget', 'conversion volume', 'testing goal');
        }
      }
      // Learning phase without threshold
      if (/learning\s+phase/i.test(text)) {
        if (!/(50\s+(optimization|events?)|spend\s+threshold|conversion\s+volume|optimization\s+event)/i.test(text)) {
          result.deductions += 5;
          result.reasons.push('Learning phase rule missing spend threshold or optimization event count');
          result.missing.push('spend threshold', 'optimization event count');
        }
      }
      // Scaling % without stability conditions
      if (/(scale|scaling)/i.test(text) && /\d+%/i.test(text)) {
        if (!/(cpl\s+trend|lead\s+quality|stability|sustainable|consistent)/i.test(text)) {
          result.deductions += 6;
          result.reasons.push('Scaling rule missing CPL trend and lead quality conditions');
          result.missing.push('CPL trend', 'lead quality', 'budget stability');
        }
      }
      // CPL/CTR benchmarks as absolutes
      if (/\$[\d.]+\s*(cpl|cpc|ctr)\b|\bcpl\s+\$[\d.]+/i.test(text)) {
        if (!/(varies|depends|objective|industry|offer|funnel)/i.test(text)) {
          result.deductions += 4;
          result.reasons.push('CPL/CTR benchmark given without noting it depends on objective, audience, and offer');
          result.missing.push('campaign objective', 'industry context', 'offer quality');
        }
      }
      break;
    }
    case 'TEAS':
    case 'Nursing Applications': {
      if (/\d+%|\bscore\b|\btarget\b|\bcomposite\b/i.test(text)) {
        if (!/(verify|varies\s+by\s+program|specific\s+program|official|program\s+requirement|check\s+(each|with))/i.test(text)) {
          result.deductions += 10;
          result.reasons.push('TEAS score target missing "verify with program" or "varies by program" caveat');
          result.missing.push('program-specific verification', 'official policy check');
        }
      }
      break;
    }
    case 'Healthcare Jobs': {
      if (/day\s+\d+|\d+\s+days?\b/i.test(text)) {
        if (!/(business\s+day|may\s+vary|posting\s+age)/i.test(text)) {
          result.deductions += 5;
          result.reasons.push('Follow-up timing should specify business days — calendar days vary with weekends');
          result.missing.push('business days qualifier', 'posting age consideration');
        }
      }
      break;
    }
    case 'RIO Agency':
    case 'Sales / Outreach': {
      if (/(cadence|follow.?up|outreach)/i.test(text) && /day\s+\d+|\d+\s+days?\b/i.test(text)) {
        if (!/(warmth|relationship|response\s+histor|business\s+type|platform\s+context|lead\s+quality)/i.test(text)) {
          result.deductions += 5;
          result.reasons.push('Outreach cadence missing relationship warmth and lead quality conditions');
          result.missing.push('lead warmth', 'response history', 'business type');
        }
      }
      break;
    }
    case 'Creative Production': {
      if (/\bhook\b|\bfirst\s+\d+\s+second|\bshort.form\b/i.test(text)) {
        if (!/(platform|format|audience|tiktok|reels|instagram|youtube)/i.test(text)) {
          result.deductions += 4;
          result.reasons.push('Creative rule missing platform or content format condition');
          result.missing.push('platform', 'content format', 'audience context');
        }
      }
      break;
    }
  }

  return result;
}

// ─── Suggested type logic ──────────────────────────────────────────────────────

function inferSuggestedType(
  item: KnowledgeItem,
  isFact: boolean,
  conditionCount: number,
  absolutePhrases: string[],
): KnowledgeType {
  if (item.knowledgeType) return item.knowledgeType; // respect user-set type
  if (isFact) return 'campaign-fact';
  if (item.category === 'TEAS' || item.category === 'Nursing Applications') return 'needs-verification';
  // Has numbered steps → workflow
  const rulesText = item.rules.join(' ');
  if (/\bday\s+0\b|\bstep\s+\d\b|\b1\.\s/i.test(rulesText) && item.rules.length >= 3) return 'workflow';
  // Checklist-type items
  if (/\bconfirm\b|\bcheck\s+that\b|\bverify\s+that\b/i.test(rulesText) && item.rules.length >= 3) return 'checklist';
  // Well-conditioned
  if (conditionCount >= 3 && absolutePhrases.length === 0) return 'conditional-rule';
  // Broadly true universal with minimal absolutes
  if (absolutePhrases.length === 0 && conditionCount >= 1 && item.confidence === 'High') return 'universal-rule';
  return 'heuristic';
}

// ─── Suggested rewrite builder ─────────────────────────────────────────────────

function buildSuggestedRewrite(
  item: KnowledgeItem,
  absolutePhrases: string[],
  missingConditions: string[],
  suggestedType: KnowledgeType,
): ExpertSuggestedRewrite {
  const text = [item.title, item.summary, ...item.rules].join(' ').toLowerCase();
  const additionalRules: string[] = [];
  const warningsToAdd: string[] = [];
  let title: string | undefined;
  let summary: string | undefined;

  if (item.category === 'Meta Ads') {
    // Creative testing
    if (/creative.*test|test.*creative|\d[–\-]\d\s+creative|creatives?\s+per\s+batch/i.test(text)) {
      if (missingConditions.includes('budget') || missingConditions.includes('conversion volume')) {
        if (!item.title.toLowerCase().includes('budget') && !item.title.toLowerCase().includes('depends')) {
          title = item.title + ' (Budget-Dependent)';
        }
        additionalRules.push('The correct number of creatives to test depends on budget, conversion volume, and testing goal.');
        additionalRules.push('When budget is limited, test fewer creatives so each gets enough spend for a fair signal — do not spread spend too thin.');
        additionalRules.push('Do not treat 2–3 creatives as a universal rule. It is a low-budget testing structure, not a Meta Ads law.');
        warningsToAdd.push('Do not tell Roland to always test 2–3 creatives. Clarify it depends on budget, conversion volume, and testing goal.');
      }
    }
    // Learning phase
    if (/learning\s+phase/i.test(text) && missingConditions.includes('spend threshold')) {
      additionalRules.push('Learning phase exit depends on accumulating 50 optimization events — but this threshold varies by objective. High-volume events (clicks) exit learning faster than low-volume events (purchases).');
      warningsToAdd.push('Do not assume learning phase length is the same for every campaign. It depends on optimization event volume and campaign objective.');
    }
    // Scaling
    if (/(scale|scaling)/i.test(text) && missingConditions.includes('CPL trend')) {
      additionalRules.push('Only scale budget after confirming CPL trend is stable, lead quality is consistent, and there is sufficient data — not on a fixed day or percentage.');
      warningsToAdd.push('Do not recommend a fixed scaling percentage without checking CPL trend, lead quality, and account stability first.');
    }
  }

  if (item.category === 'TEAS' || item.category === 'Nursing Applications') {
    if (missingConditions.includes('program-specific verification')) {
      if (!item.summary.toLowerCase().includes('verify')) {
        summary = item.summary + ' Always verify with the specific program before treating these as targets.';
      }
      additionalRules.push('Score targets vary by nursing program. Always verify the specific program\'s current TEAS requirements before the test date.');
      additionalRules.push('Competitive score thresholds depend on the applicant pool, GPA, prerequisites, and program selectivity — not just the TEAS score alone.');
      warningsToAdd.push('Do not tell Roland a TEAS score target is universal. Always note that it must be verified with the specific program.');
    }
  }

  if (item.category === 'Healthcare Jobs') {
    if (missingConditions.includes('business days qualifier')) {
      additionalRules.push('Follow-up timing should be counted in business days, not calendar days. Adjust for weekends and holidays.');
      additionalRules.push('Timing depends on the job posting age, employer response rate, and application platform. Adjust if the posting is very recent.');
      warningsToAdd.push('Remind Roland that follow-up counts are business days, not calendar days, and may vary by employer and platform.');
    }
  }

  if (item.category === 'RIO Agency' || item.category === 'Sales / Outreach') {
    if (missingConditions.includes('lead warmth')) {
      additionalRules.push('Outreach cadence depends on lead warmth, relationship history, and response signals. Cold contacts may need more space; warm contacts can be contacted sooner.');
      additionalRules.push('The cadence is a framework — adjust based on whether they engaged with your content, responded previously, or were referred.');
      warningsToAdd.push('Do not give Roland a rigid outreach schedule without noting it depends on relationship warmth and platform context.');
    }
  }

  if (item.category === 'Creative Production') {
    if (missingConditions.includes('platform')) {
      additionalRules.push('Hook and creative rules vary by platform (Reels vs. TikTok vs. YouTube Shorts), content format, and audience familiarity. What works on one platform may not translate directly.');
      warningsToAdd.push('Do not treat hook timing rules as universal. Clarify which platform and format the rule applies to.');
    }
  }

  // Generic fallback
  if (additionalRules.length === 0 && absolutePhrases.length > 0) {
    additionalRules.push(`This rule uses ${absolutePhrases.slice(0, 2).join(' / ')} language. Add conditions: when this applies and when it does not.`);
    warningsToAdd.push('Clarify the conditions under which this rule applies before treating it as always true.');
  }

  return { title, summary, additionalRules, warningsToAdd, suggestedType };
}

// ─── Main scorer ───────────────────────────────────────────────────────────────

export function scoreExpertReasoning(item: KnowledgeItem): ExpertReasoningResult {
  const text = [item.title, item.summary, ...item.rules, ...item.warnings].join(' ');

  const expertReasons: string[] = [];
  const expertWarnings: string[] = [];
  const absolutePhrases: string[] = [];
  const missingConditions: string[] = [];

  // ── 1. Detect absolute phrases (only flag if unconditioned in that sentence) ──
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 8);
  for (const sent of sentences) {
    const sentConditions = CONDITION_PATTERNS.filter(c => c.test(sent)).length;
    for (const { regex, phrase } of ABSOLUTE_SIGNAL) {
      if (regex.test(sent) && sentConditions === 0 && !absolutePhrases.includes(phrase)) {
        absolutePhrases.push(phrase);
      }
    }
  }

  // ── 2. Count condition words in full text ──────────────────────────────────
  const conditionCount = CONDITION_PATTERNS.filter(c => c.test(text)).length;

  // ── 3. Conditionality score (0–30) ────────────────────────────────────────
  const conditionalityScore = Math.min(30, conditionCount * 7);

  // ── 4. Precision score (0–30) ─────────────────────────────────────────────
  // Start at 30, penalize each unconditioned absolute phrase
  let precisionPenalty = 0;
  for (const phrase of absolutePhrases) {
    void phrase;
    precisionPenalty += conditionCount > 0 ? 5 : 10;
  }
  const precisionScore = Math.max(0, 30 - precisionPenalty);

  // ── 5. Campaign fact check (0–20) ─────────────────────────────────────────
  const fact = isCampaignFact(item);
  const reusabilityScore = fact ? 0 : 20;
  if (fact) {
    expertReasons.push('Contains campaign-specific facts — not reusable as expert guidance');
    expertWarnings.push('Do not use campaign-specific numbers as strategy rules');
  }

  // ── 6. Category accuracy (0–20) ───────────────────────────────────────────
  const lowerText = text.toLowerCase();
  const catCheck = checkCategorySpecific(item, lowerText);
  const categoryScore = Math.max(0, 20 - catCheck.deductions);
  expertReasons.push(...catCheck.reasons);
  missingConditions.push(...catCheck.missing);

  // ── 7. Build human-readable expert reasons ────────────────────────────────
  if (absolutePhrases.length > 0 && conditionCount === 0) {
    expertReasons.push(`Uses absolute language without any conditions: ${absolutePhrases.join(', ')}`);
  } else if (absolutePhrases.length > 0) {
    expertReasons.push(`Uses absolute language — partially conditioned but could be clearer: ${absolutePhrases.join(', ')}`);
  }
  if (conditionalityScore < 8 && !fact && catCheck.reasons.length === 0) {
    expertReasons.push('Missing explicit conditions — add "when", "if", "depends on", or "based on" language');
  }

  // ── 8. Determine suggested type ───────────────────────────────────────────
  const suggestedType = inferSuggestedType(item, fact, conditionCount, absolutePhrases);

  // ── 9. Final score ────────────────────────────────────────────────────────
  let expertScore = conditionalityScore + precisionScore + categoryScore + reusabilityScore;
  expertScore = Math.min(100, Math.max(0, expertScore));

  // ── 10. Expert status ─────────────────────────────────────────────────────
  let expertStatus: ExpertStatus;
  if      (expertScore >= 75) expertStatus = 'expert-ready';
  else if (expertScore >= 55) expertStatus = 'needs-conditions';
  else if (expertScore >= 35) expertStatus = 'too-absolute';
  else                        expertStatus = 'risky';

  // ── 11. Accuracy risk ─────────────────────────────────────────────────────
  let accuracyRisk: AccuracyRisk;
  if      (expertScore >= 75) accuracyRisk = 'low';
  else if (expertScore >= 45) accuracyRisk = 'medium';
  else                        accuracyRisk = 'high';

  // ── 12. Expert warnings (what Jarvis should avoid) ────────────────────────
  if (suggestedType === 'needs-verification') {
    expertWarnings.push('Verify this rule against official sources before Jarvis uses it as definitive guidance.');
  }
  if (suggestedType === 'campaign-fact') {
    expertWarnings.push('This is campaign-specific data, not a reusable rule. Jarvis should not cite it as strategy guidance.');
  }

  // ── 13. Suggested rewrite ─────────────────────────────────────────────────
  const suggestedRewrite = buildSuggestedRewrite(item, absolutePhrases, missingConditions, suggestedType);

  return {
    expertScore,
    expertStatus,
    expertReasons,
    expertWarnings,
    conditionalityScore,
    precisionScore,
    accuracyRisk,
    suggestedType,
    absolutePhrases,
    missingConditions,
    suggestedRewrite,
  };
}

// ─── Batch scoring ─────────────────────────────────────────────────────────────

export function scoreAllExpertReasoning(items: KnowledgeItem[]): Map<string, ExpertReasoningResult> {
  const map = new Map<string, ExpertReasoningResult>();
  for (const item of items) map.set(item.id, scoreExpertReasoning(item));
  return map;
}

// ─── Style constants ───────────────────────────────────────────────────────────

export const EXPERT_LABEL: Record<ExpertStatus, string> = {
  'expert-ready':    'Expert Ready',
  'needs-conditions':'Needs Conditions',
  'too-absolute':    'Too Absolute',
  'risky':           'Risky',
};

export const EXPERT_STYLE: Record<ExpertStatus, {
  badge: string; border: string; bar: string; dot: string; text: string;
}> = {
  'expert-ready':    { badge: 'text-green-400 border-green-500/25 bg-green-500/10',      border: 'rgba(74,222,128,0.18)',   bar: '#4ade80', dot: 'bg-green-400',  text: 'text-green-400'  },
  'needs-conditions':{ badge: 'text-cyan-400 border-cyan-500/25 bg-cyan-500/10',         border: 'rgba(34,211,238,0.18)',   bar: '#22d3ee', dot: 'bg-cyan-400',   text: 'text-cyan-400'   },
  'too-absolute':    { badge: 'text-orange-400 border-orange-500/25 bg-orange-500/10',   border: 'rgba(251,146,60,0.22)',   bar: '#fb923c', dot: 'bg-orange-400', text: 'text-orange-400' },
  'risky':           { badge: 'text-red-400 border-red-500/25 bg-red-500/10',            border: 'rgba(248,113,113,0.22)', bar: '#f87171', dot: 'bg-red-400',    text: 'text-red-400'    },
};

export const RISK_STYLE: Record<AccuracyRisk, { badge: string; text: string }> = {
  'low':    { badge: 'text-green-400 border-green-500/20 bg-green-500/10',  text: 'Low Risk'    },
  'medium': { badge: 'text-yellow-400 border-yellow-500/20 bg-yellow-500/10', text: 'Medium Risk' },
  'high':   { badge: 'text-red-400 border-red-500/20 bg-red-500/10',         text: 'High Risk'   },
};
