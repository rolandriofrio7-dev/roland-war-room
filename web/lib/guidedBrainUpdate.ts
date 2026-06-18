/**
 * Guided Brain Update — Phase 3.12G
 * ------------------------------------------------------------------
 * Turns Brain Update proposals into guided questions Roland can answer in
 * plain English, then deterministically extracts a proposal value from the
 * answer. Local string/date logic only — no API, no AI, no MCP.
 *
 * Safety model (unchanged from 3.12F):
 *   - extraction NEVER writes anything
 *   - extracted values land in editableProposedValue through the existing
 *     edit path, where validateProposalValue / canApplyProposal /
 *     applyProposal gates still apply
 *   - the user still has to Accept and Apply explicitly
 *
 * For knowledge-review proposals, applying still only flags the rule as
 * Needs Review (applyKnowledgeReview). The rewritten rule text produced here
 * is guidance for editing the rule in the Knowledge Base — it is never
 * written automatically, and the explanation says so.
 */

import type {
  BrainUpdateProposal,
  BrainUpdateConfidence,
  BrainUpdateRisk,
} from './brainUpdate';
import { getFieldType, isPlaceholderValue } from './brainUpdate';
import type { LearningOpportunity } from './brainLearningLoop';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GuidedQuestion {
  /** What is missing or stale — short label for the card. */
  missing: string;
  /** Why Jarvis needs this answered. */
  why: string;
  /** The exact question Roland should answer. */
  question: string;
  /** Plain-English example answer. */
  exampleAnswer: string;
  /** What the extractor expects to produce. */
  expects: 'date' | 'text' | 'knowledge-rule';
}

export interface GuidedExtractionResult {
  extractedValue: string;
  extractedField: string;
  confidence: BrainUpdateConfidence;
  riskLevel: BrainUpdateRisk;
  explanation: string;
  needsUserConfirmation: boolean;
  validationErrors: string[];
  /** True when the answer contained a time component (e.g. "at 10 am"). */
  hadTimeInAnswer?: boolean;
  /** True when the time was present but discarded because the field is date-only. */
  ignoredTime?: boolean;
  /** Why the time was discarded. */
  ignoredTimeReason?: string;
  /** Non-error note to surface in the UI (e.g. "Time ignored — date-only field"). */
  userFacingNote?: string;
}

// ─── Guided question builder ──────────────────────────────────────────────────

const FIELD_QUESTIONS: Record<string, Record<string, Omit<GuidedQuestion, 'expects'>>> = {
  clients: {
    nextCheckIn: {
      missing: 'Next check-in date',
      why: 'Without a check-in date Jarvis cannot surface this client as due or overdue.',
      question: 'When should Jarvis check this client again?',
      exampleAnswer: 'Tomorrow afternoon after I review Meta and Postscript.',
    },
    goal: {
      missing: 'Client goal',
      why: 'The goal anchors every campaign read and client recommendation Jarvis makes.',
      question: 'What is the client trying to achieve?',
      exampleAnswer: 'They want more IG/TikTok presence and more people showing up to the food truck.',
    },
    nextAction: {
      missing: 'Next action',
      why: 'Jarvis ranks client work by next action — blank means this client falls out of the queue.',
      question: 'What is the next concrete move for this client?',
      exampleAnswer: 'Send Alex the two new creatives and confirm the signup link works.',
    },
  },
  jobs: {
    nextFollowUp: {
      missing: 'Follow-up date',
      why: 'Jarvis flags applications going cold based on this date.',
      question: 'When should you follow up on this application?',
      exampleAnswer: 'Next Friday if they have not responded.',
    },
    notes: {
      missing: 'Application status note',
      why: 'Jarvis uses notes to judge whether a lead is hot, waiting, or cold.',
      question: 'What is the current state of this application?',
      exampleAnswer: 'Recruiter said they are reviewing this week — waiting on scheduling.',
    },
  },
  rio: {
    nextFollowUp: {
      missing: 'Prospect follow-up date',
      why: 'Without it this prospect drops out of the outreach queue.',
      question: 'When should you contact this prospect next?',
      exampleAnswer: 'In 3 days, after the first creative goes out.',
    },
    notes: {
      missing: 'Prospect note',
      why: 'Jarvis ranks prospects by pain point and last touch.',
      question: 'Where does this prospect stand right now?',
      exampleAnswer: 'Owner was interested but asked me to circle back after their event.',
    },
  },
};

const KNOWLEDGE_QUESTION: Omit<GuidedQuestion, 'expects'> = {
  missing: 'Rule needs review',
  why: 'Low-trust rules can steer Jarvis toward weak conclusions until reviewed.',
  question: 'What should this rule mean going forward?',
  exampleAnswer: 'Engagement campaigns build social proof, but test Traffic or Lead campaigns when SMS signups are the KPI.',
};

/** Build the guided question for a proposal. Returns null when there is
 *  nothing to answer (e.g. read-only review flags with no field). */
export function buildGuidedQuestion(proposal: BrainUpdateProposal): GuidedQuestion | null {
  if (proposal.proposedAction === 'knowledge-review') {
    return { ...KNOWLEDGE_QUESTION, expects: 'knowledge-rule' };
  }

  const isWriteAction = proposal.proposedAction === 'fill-field'
    || proposal.proposedAction === 'update-field'
    || proposal.proposedAction === 'correction';
  if (!isWriteAction || !proposal.fieldName) return null;

  const fieldType = getFieldType(proposal.targetSystem, proposal.fieldName);
  const known = FIELD_QUESTIONS[proposal.targetSystem]?.[proposal.fieldName];
  if (known) {
    return { ...known, expects: fieldType === 'date' ? 'date' : 'text' };
  }

  // Unmapped write field — generic question, still funnels into the same gates.
  if (fieldType === 'date') {
    return {
      missing: `${proposal.fieldName} date`,
      why: 'Jarvis needs a real date here to compute due and overdue work.',
      question: `When should ${proposal.fieldName} be for ${proposal.targetRecordLabel}?`,
      exampleAnswer: 'Next Friday.',
      expects: 'date',
    };
  }
  return {
    missing: proposal.fieldName,
    why: 'Jarvis reads this field when ranking and summarizing this record.',
    question: `What should ${proposal.fieldName} say for ${proposal.targetRecordLabel}?`,
    exampleAnswer: 'One or two specific sentences — no placeholders.',
    expects: 'text',
  };
}

// ─── Vague answer rejection ───────────────────────────────────────────────────

const VAGUE_ANSWERS = new Set([
  'idk', 'i dont know', "i don't know", 'dont know', 'dunno', 'no idea',
  'later', 'soon', 'eventually', 'sometime', 'someday', 'whenever',
  'n/a', 'na', 'none', 'nothing', 'tbd', 'tba',
  'maybe', 'not sure', 'unsure', 'whatever', 'idc', 'we will see', "we'll see",
]);

function isVagueAnswer(answer: string): boolean {
  const norm = answer.toLowerCase().replace(/[.!?,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  return VAGUE_ANSWERS.has(norm);
}

// ─── Deterministic date extraction ────────────────────────────────────────────

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'];
const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, a: 1, an: 1, couple: 2, few: 3,
};

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

interface DateMatch {
  iso: string;
  matched: string;       // the phrase that produced the date
  confidence: BrainUpdateConfidence;
  ambiguous: boolean;    // calendar interpretation worth confirming
}

/** Deterministic natural-date parser. Returns null when no date phrase is found. */
export function parseNaturalDate(answer: string, today: Date = new Date()): DateMatch | null {
  const text = answer.toLowerCase().replace(/\s+/g, ' ').trim();

  // 1. Explicit ISO date
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const d = new Date(`${iso[0]}T00:00:00`);
    if (!isNaN(d.getTime())) {
      return { iso: iso[0], matched: iso[0], confidence: 'high', ambiguous: false };
    }
  }

  // 2. Numeric M/D or M/D/YYYY
  const numeric = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (numeric) {
    const month = parseInt(numeric[1], 10);
    const day = parseInt(numeric[2], 10);
    let year = numeric[3] ? parseInt(numeric[3], 10) : today.getFullYear();
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      let d = new Date(year, month - 1, day);
      if (!numeric[3] && d < addDays(today, 0)) d = new Date(year + 1, month - 1, day);
      if (d.getMonth() === month - 1) {
        return { iso: toISO(d), matched: numeric[0], confidence: 'high', ambiguous: !numeric[3] };
      }
    }
  }

  // 3. Relative phrases (order matters: longest/most specific first)
  if (/\bday after tomorrow\b/.test(text)) {
    return { iso: toISO(addDays(today, 2)), matched: 'day after tomorrow', confidence: 'high', ambiguous: false };
  }
  if (/\btomorrow\b/.test(text)) {
    return { iso: toISO(addDays(today, 1)), matched: 'tomorrow', confidence: 'high', ambiguous: false };
  }
  if (/\b(today|tonight|this (morning|afternoon|evening)|later today|end of (the )?day)\b/.test(text)) {
    return { iso: toISO(today), matched: 'today', confidence: 'high', ambiguous: false };
  }

  // "in 3 days", "in two weeks", "3 days from now"
  const inN = text.match(/\b(?:in|after)\s+(\d+|[a-z]+)\s+(day|week)s?\b/)
    ?? text.match(/\b(\d+|[a-z]+)\s+(day|week)s?\s+from\s+(?:now|today)\b/);
  if (inN) {
    const n = /^\d+$/.test(inN[1]) ? parseInt(inN[1], 10) : WORD_NUMBERS[inN[1]];
    if (n !== undefined && n > 0 && n <= 90) {
      const days = inN[2] === 'week' ? n * 7 : n;
      return { iso: toISO(addDays(today, days)), matched: inN[0], confidence: 'high', ambiguous: false };
    }
  }

  if (/\bnext week\b/.test(text)) {
    return { iso: toISO(addDays(today, 7)), matched: 'next week', confidence: 'medium', ambiguous: true };
  }
  if (/\bend of (the )?week\b/.test(text)) {
    const dow = today.getDay();
    const toFriday = ((5 - dow) + 7) % 7 || 7;
    return { iso: toISO(addDays(today, toFriday)), matched: 'end of week', confidence: 'medium', ambiguous: true };
  }

  // Weekdays: "friday", "this friday", "next friday"
  for (let i = 0; i < WEEKDAYS.length; i++) {
    const wd = WEEKDAYS[i];
    const re = new RegExp(`\\b(next\\s+|this\\s+)?${wd}\\b`);
    const m = text.match(re);
    if (m) {
      const isNext = (m[1] ?? '').trim() === 'next';
      let offset = ((i - today.getDay()) + 7) % 7;
      if (offset === 0) offset = 7; // bare weekday on that weekday → the coming one
      if (isNext && offset < 7) offset += 7; // "next friday" → the one after this week's
      return {
        iso: toISO(addDays(today, offset)),
        matched: m[0],
        confidence: isNext ? 'medium' : 'high',
        ambiguous: isNext,
      };
    }
  }

  // Month-name dates: "june 15", "june 15th", "15 june"
  for (let i = 0; i < MONTHS.length; i++) {
    const mo = MONTHS[i];
    const m = text.match(new RegExp(`\\b${mo}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`))
      ?? text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${mo}\\b`));
    if (m) {
      const day = parseInt(m[1], 10);
      if (day >= 1 && day <= 31) {
        let d = new Date(today.getFullYear(), i, day);
        if (d < addDays(today, 0)) d = new Date(today.getFullYear() + 1, i, day);
        if (d.getMonth() === i) {
          return { iso: toISO(d), matched: m[0], confidence: 'medium', ambiguous: true };
        }
      }
    }
  }

  return null;
}

// ─── Time-presence detector ───────────────────────────────────────────────────

/** Returns true when the answer contains a time component that cannot be stored
 *  in a date-only (YYYY-MM-DD) field — e.g. "at 10 am", "afternoon", "tonight". */
function hasTimeInfo(text: string): boolean {
  return /\b(at\s+\d{1,2}(:\d{2})?\s*(am|pm)|in\s+the\s+(morning|afternoon|evening)|this\s+(morning|afternoon|evening)|after\s+lunch|after\s+breakfast|after\s+dinner|tonight|noon|midnight|morning|afternoon|evening)\b/i.test(text);
}

// ─── Text cleanup ─────────────────────────────────────────────────────────────

const LEAD_IN_RE = /^(i think|i guess|i mean|well|um|uh|so|basically|honestly|probably)[,\s]+/i;
const WANT_RE = /^(they|we|he|she|the client|client)\s+(want(s)?|need(s)?|would like)\s+(to\s+)?/i;
const GOAL_RE = /^(the\s+)?goal\s+is\s+(to\s+)?/i;

function cleanupText(answer: string): string {
  let t = answer.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD_IN_RE, '');
  t = t.replace(WANT_RE, '').replace(GOAL_RE, '');
  t = t.replace(/[.\s]+$/, '');
  if (t) t = t.charAt(0).toUpperCase() + t.slice(1);
  return t.slice(0, 220);
}

// Deterministic softening for knowledge rules — replaces absolutes with
// testable language. Not AI; a fixed word map.
const SOFTEN_MAP: Array<[RegExp, string]> = [
  [/\balways\b/gi, 'usually'],
  [/\bnever\b/gi, 'rarely'],
  [/\bevery time\b/gi, 'in most cases'],
  [/\bguaranteed\b/gi, 'likely'],
  [/\bdefinitely\b/gi, 'typically'],
];

function softenKnowledgeRule(text: string): { value: string; softened: boolean } {
  let value = text;
  let softened = false;
  for (const [re, repl] of SOFTEN_MAP) {
    if (re.test(value)) {
      value = value.replace(re, repl);
      softened = true;
    }
    re.lastIndex = 0;
  }
  return { value, softened };
}

// ─── Main extractor ───────────────────────────────────────────────────────────

const REJECTED: Omit<GuidedExtractionResult, 'extractedField' | 'riskLevel' | 'validationErrors'> = {
  extractedValue: '',
  confidence: 'low',
  explanation: '',
  needsUserConfirmation: true,
};

/**
 * Deterministically extract a proposal value from a plain-English answer.
 * Pure local logic. Never writes. The result still has to pass the existing
 * Brain Update validation + Accept + Apply gates.
 */
export function extractGuidedBrainAnswer(
  proposal: BrainUpdateProposal,
  answer: string,
  today: Date = new Date(),
): GuidedExtractionResult {
  const field = proposal.fieldName ?? (proposal.proposedAction === 'knowledge-review' ? 'knowledge-rule' : '');
  const baseRisk: BrainUpdateRisk = proposal.riskLevel;
  const trimmed = answer.replace(/\s+/g, ' ').trim();

  if (!trimmed) {
    return {
      ...REJECTED, extractedField: field, riskLevel: baseRisk,
      explanation: 'Empty answer — nothing to extract.',
      validationErrors: ['Type an answer first.'],
    };
  }

  if (isVagueAnswer(trimmed) || trimmed.length < 3) {
    return {
      ...REJECTED, extractedField: field, riskLevel: baseRisk,
      explanation: `"${trimmed.slice(0, 40)}" is too vague to turn into a safe value.`,
      validationErrors: ['Answer is too vague. Give a real date or a specific sentence.'],
    };
  }

  // ── Knowledge rule rewrite (flag-only apply path) ──
  if (proposal.proposedAction === 'knowledge-review') {
    const cleaned = cleanupText(trimmed);
    if (cleaned.length < 12) {
      return {
        ...REJECTED, extractedField: field, riskLevel: baseRisk,
        explanation: 'Too short to be a reusable rule.',
        validationErrors: ['A knowledge rule needs at least one full, specific sentence.'],
      };
    }
    const { value, softened } = softenKnowledgeRule(cleaned);
    return {
      extractedValue: value,
      extractedField: field,
      confidence: 'medium',
      riskLevel: 'low',
      explanation: softened
        ? 'Cleaned your answer and softened absolute wording (always/never) into testable language. Applying this proposal only flags the rule as Needs Review — paste the rewritten rule into the Knowledge Base when you review it.'
        : 'Cleaned your answer. Applying this proposal only flags the rule as Needs Review — paste the rewritten rule into the Knowledge Base when you review it.',
      needsUserConfirmation: true,
      validationErrors: [],
    };
  }

  const fieldType = proposal.fieldName ? getFieldType(proposal.targetSystem, proposal.fieldName) : 'unknown';

  // ── Date fields ──
  if (fieldType === 'date') {
    const match = parseNaturalDate(trimmed, today);
    if (!match) {
      return {
        ...REJECTED, extractedField: field, riskLevel: baseRisk,
        explanation: `No date found in "${trimmed.slice(0, 60)}".`,
        validationErrors: ['Couldn\'t find a date. Try "tomorrow", "next Friday", "in 3 days", or 2026-06-15.'],
      };
    }
    const hadTime = hasTimeInfo(trimmed);
    const isOverwrite = proposal.proposedAction !== 'fill-field';
    return {
      extractedValue: match.iso,
      extractedField: field,
      confidence: match.confidence,
      riskLevel: baseRisk,
      explanation: `Read "${match.matched}" as ${match.iso}.${match.ambiguous ? ' Double-check the calendar date before accepting.' : ''}`,
      needsUserConfirmation: match.ambiguous || isOverwrite,
      validationErrors: [],
      hadTimeInAnswer: hadTime,
      ignoredTime: hadTime,
      ignoredTimeReason: hadTime ? 'This field stores dates only (YYYY-MM-DD).' : undefined,
      userFacingNote: hadTime ? 'Time ignored — this field stores dates only.' : undefined,
    };
  }

  // ── Text fields ──
  const cleaned = cleanupText(trimmed);
  if (cleaned.length < 8) {
    return {
      ...REJECTED, extractedField: field, riskLevel: baseRisk,
      explanation: 'Answer is too short after cleanup.',
      validationErrors: ['Too short to be useful. Give one specific sentence.'],
    };
  }
  if (isPlaceholderValue(cleaned)) {
    return {
      ...REJECTED, extractedField: field, riskLevel: baseRisk,
      explanation: `"${cleaned.slice(0, 40)}" reads as a placeholder.`,
      validationErrors: ['That still looks like a placeholder. Describe the real goal or action.'],
    };
  }
  const isOverwrite = proposal.proposedAction !== 'fill-field';
  return {
    extractedValue: cleaned,
    extractedField: field,
    confidence: 'medium',
    riskLevel: baseRisk,
    explanation: 'Cleaned your answer into a field-ready value. Edit it if the wording is off.',
    needsUserConfirmation: isOverwrite,
    validationErrors: [],
  };
}

// ─── Learning Loop → guided question hints (read-only) ───────────────────────

/** Short "answer this" hint for a learning opportunity. Read-only text —
 *  it points Roland at the guided Brain Update flow, never writes.
 *  Returns null for types the Brain Update flow doesn't write (e.g. ads —
 *  Ads truth stays snapshot-driven per 3.12F). */
export function guidedQuestionForOpportunity(o: LearningOpportunity): string | null {
  switch (o.proposedAction) {
    case 'reviewClient':
      return 'When should Jarvis check this client again, and what is the next concrete move?';
    case 'flagStale':
      return 'What changed since the last update on this record?';
    case 'improveKnowledge':
    case 'archiveUnsafe':
      return 'What should this rule mean going forward?';
    case 'createKnowledge':
      if (o.type === 'response') {
        return 'What reusable rule or decision principle does this response contain? One sentence with conditions.';
      }
      return 'What reusable rule did you learn here — with its conditions?';
    case 'createTask':
      if (o.type === 'teas') {
        return 'What TEAS deadline or nursing program requirement should Jarvis track? Include a target date if you have one.';
      }
      if (o.type === 'response') {
        return 'Is this AI response worth saving as knowledge, a task, or can it be archived?';
      }
      return 'What is the next action, and when is it due?';
    case 'updateTask':
      return 'What is the next action, and when is it due?';
    case 'reviewCampaign':
      return 'What changed since the last metrics check? If you have fresh ROAS, spend, or click data, paste it in.';
    case 'noWriteRecommendation':
      return 'Is there a rule or follow-up action you want to keep from this recommendation?';
    default:
      return null;
  }
}

// ─── AI adapter boundary (extension point only — nothing wired) ──────────────

export interface GuidedAnswerExtractor {
  readonly id: string;
  readonly kind: 'deterministic' | 'ai';
  extract(proposal: BrainUpdateProposal, answer: string, today?: Date): GuidedExtractionResult;
}

export const deterministicGuidedExtractor: GuidedAnswerExtractor = {
  id: 'deterministic-v1',
  kind: 'deterministic',
  extract: extractGuidedBrainAnswer,
};

/**
 * Future extension point: a real AI-backed extractor can be returned here
 * once an actual integration exists. Today this ALWAYS returns the
 * deterministic extractor — no AI is wired, and the UI must label results
 * as local extraction.
 */
export function getGuidedExtractor(): GuidedAnswerExtractor {
  return deterministicGuidedExtractor;
}
