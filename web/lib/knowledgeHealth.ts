import type { KnowledgeItem } from './knowledgeStore';

// ─── Types ────────────────────────────────────────────────────────────────────

export type KnowledgeHealthStatus = 'strong' | 'needs-review' | 'weak' | 'cleanup';

export interface KnowledgeHealthResult {
  score: number;
  status: KnowledgeHealthStatus;
  reasons: string[];   // issues / negative signals
  positives: string[]; // what's good
  duplicateOf: string[];
}

// ─── Detection helpers ────────────────────────────────────────────────────────

const FACT_PATTERNS: RegExp[] = [
  /\$[\d,]+(\.\d+)?\s*(spend|spent|cpl|cpc|cpm)/i,
  /video\s+\d+\s+(got|spent|had|generated|reached)/i,
  /\d{2,}\s+(leads?|signups?)\s+(today|this\s+week|this\s+month)/i,
  /spent\s+\$[\d,]+/i,
  /(acme|batch\s+\d+)\s+(spent|cost|had|got)/i,
];

const RULE_SIGNAL = /\bshould\b|\bmust\b|\balways\b|\bnever\b|\bdo\s+not\b|\bdon'?t\b|\bif\s+.{5,}\bthen\b|\bwhen\s+.{5,},/i;
const ACTION_SIGNAL = /\buse\b|\bavoid\b|\bcheck\b|\bconfirm\b|\bwait\b|\brun\b|\btest\b|\bmonitor\b|\bpause\b/i;
const VAGUE_SIGNAL = /\bimportant\b|\bgood\s+practice\b|\bbest\s+practice\b|\boptimal\b/i;

function isCampaignFact(item: KnowledgeItem): boolean {
  const text = [item.title, item.summary, ...item.rules].join(' ');
  return FACT_PATTERNS.some(p => p.test(text)) && !RULE_SIGNAL.test(text);
}

function daysSince(dateStr: string): number {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 999;
    return Math.floor((Date.now() - d.getTime()) / 86400000);
  } catch { return 999; }
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

// ─── Main scorer ──────────────────────────────────────────────────────────────

export function scoreKnowledgeItem(
  item: KnowledgeItem,
  allItems: KnowledgeItem[],
): KnowledgeHealthResult {
  let score = 0;
  const reasons: string[] = [];
  const positives: string[] = [];
  const duplicateOf: string[] = [];
  const fact = isCampaignFact(item);

  // ── 1. Completeness (25 pts) ─────────────────────────────────────────────
  {
    let pts = 0;
    if (item.title.length >= 10)   { pts += 5; } else { reasons.push('Title is too short'); }
    if (item.summary.length >= 50) { pts += 5; } else { reasons.push(item.summary.length > 0 ? 'Summary is too short' : 'Missing summary'); }
    if (item.rules.length >= 3)    { pts += 5; }
    else if (item.rules.length === 2) { pts += 3; }
    else if (item.rules.length === 1) { pts += 1; reasons.push('Only one rule — add more'); }
    else                              { reasons.push('Missing key rules'); }
    if (item.tags.length >= 2)     { pts += 5; } else { reasons.push('Missing tags'); }
    if (item.category !== 'General War Room') { pts += 3; }
    if (item.expertMode !== 'all')            { pts += 2; }
    score += pts;
  }

  // ── 2. Reusability (20 pts) ──────────────────────────────────────────────
  if (fact) {
    reasons.push('Looks like a one-time campaign fact, not a reusable rule');
  } else {
    score += 10;
    const text = [item.title, item.summary, ...item.rules].join(' ');
    if (RULE_SIGNAL.test(text))        { score += 10; positives.push('Contains clear rule conditions'); }
    else if (ACTION_SIGNAL.test(text)) { score += 6; }
    else                               { score += 2; reasons.push('Rules lack clear conditions — add if/when/should/never language'); }
  }

  // ── 3. Specificity (15 pts) ──────────────────────────────────────────────
  if (!fact) {
    const hasVague = VAGUE_SIGNAL.test(item.rules.join(' '));
    if      (item.rules.length >= 3 && !hasVague) { score += 15; positives.push('Rules are specific and actionable'); }
    else if (item.rules.length >= 2 && !hasVague) { score += 10; }
    else if (item.rules.length >= 2)              { score += 7;  if (hasVague) reasons.push('Rules contain vague language'); }
    else                                           { score += 3; }
  }

  // ── 4. Source quality (10 pts) ───────────────────────────────────────────
  {
    let pts = 0;
    if (item.linkedResponseId) { pts += 5; positives.push('Has source AI response'); }
    switch (item.sourceType) {
      case 'Personal Experience': pts += 5; break;
      case 'War Room Data':       pts += 5; break;
      case 'AI Response':         pts += 4; break;
      case 'External Source':     pts += 3; break;
      case 'Assumption':          pts += 1; reasons.push('Source is Assumption — verify when possible'); break;
    }
    if (!item.linkedResponseId && !item.sourceName) reasons.push('Missing source link');
    score += pts;
  }

  // ── 5. Freshness (10 pts) ────────────────────────────────────────────────
  {
    const days = daysSince(item.lastReviewed);
    if      (days < 14)  { score += 10; positives.push('Reviewed recently'); }
    else if (days < 30)  { score += 7; }
    else if (days < 90)  { score += 4; reasons.push('Not reviewed recently (30+ days)'); }
    else                 { reasons.push(`Not reviewed in ${Math.floor(days / 30)} months`); }
  }

  // ── 6. Status (10 pts) ───────────────────────────────────────────────────
  switch (item.verifiedStatus) {
    case 'Verified':      score += 10; positives.push('Verified status'); break;
    case 'User Playbook': score += 7;  positives.push('Active playbook rule'); break;
    case 'Needs Review':  score += 2;  reasons.push('Status: Needs Review — mark Verified or User Playbook'); break;
    case 'Outdated':      score -= 15; reasons.push('Marked Outdated — Jarvis will not use this rule'); break;
  }

  // ── 7. Confidence (10 pts) ───────────────────────────────────────────────
  switch (item.confidence) {
    case 'High':   score += 10; break;
    case 'Medium': score += 5;  break;
    case 'Low':    score += 0;  reasons.push('Low confidence — upgrade when confirmed by data'); break;
  }

  // ── 8. Duplicate detection (penalty) ─────────────────────────────────────
  const normTitle = norm(item.title);
  const titleWords = normTitle.split(' ').filter(w => w.length > 4);
  for (const other of allItems) {
    if (other.id === item.id || other.archived) continue;
    const otherNorm = norm(other.title);
    if (otherNorm === normTitle) {
      duplicateOf.push(other.title); score -= 20;
      reasons.push(`Exact duplicate of: "${other.title}"`);
      continue;
    }
    if (titleWords.length >= 3) {
      const otherWords = otherNorm.split(' ');
      const overlap = titleWords.filter(w => otherWords.includes(w));
      if (overlap.length >= Math.ceil(titleWords.length * 0.55)) {
        duplicateOf.push(other.title); score -= 10;
        reasons.push(`Similar to: "${other.title}"`);
        continue;
      }
    }
    // Rule-level overlap (first rule only)
    if (item.rules.length > 0 && other.rules.length > 0 && !duplicateOf.includes(other.title)) {
      const irW = norm(item.rules[0]).split(' ').filter(w => w.length > 5);
      const orW = norm(other.rules[0]).split(' ');
      const overlap = irW.filter(w => orW.includes(w));
      if (irW.length >= 5 && overlap.length >= Math.ceil(irW.length * 0.65)) {
        duplicateOf.push(other.title); score -= 8;
        reasons.push(`Rules overlap with: "${other.title}"`);
      }
    }
  }

  score = Math.min(100, Math.max(0, score));

  let status: KnowledgeHealthStatus;
  if      (score >= 85) { status = 'strong';       if (!positives.length) positives.push('Strong reusable rule'); }
  else if (score >= 65) { status = 'needs-review'; }
  else if (score >= 40) { status = 'weak'; }
  else                  { status = 'cleanup'; }

  return { score, status, reasons, positives, duplicateOf };
}

// ─── Batch scoring ────────────────────────────────────────────────────────────

export function scoreAllKnowledge(items: KnowledgeItem[]): Map<string, KnowledgeHealthResult> {
  const map = new Map<string, KnowledgeHealthResult>();
  for (const item of items) map.set(item.id, scoreKnowledgeItem(item, items));
  return map;
}

// ─── Style constants ──────────────────────────────────────────────────────────

export const HEALTH_LABEL: Record<KnowledgeHealthStatus, string> = {
  'strong':       'Strong',
  'needs-review': 'Needs Review',
  'weak':         'Weak',
  'cleanup':      'Cleanup',
};

export const HEALTH_STYLE: Record<KnowledgeHealthStatus, {
  badge: string; border: string; bar: string; dot: string; text: string;
}> = {
  'strong':       { badge: 'text-green-400 border-green-500/25 bg-green-500/10',   border: 'rgba(74,222,128,0.18)',  bar: '#4ade80', dot: 'bg-green-400',  text: 'text-green-400' },
  'needs-review': { badge: 'text-yellow-400 border-yellow-500/25 bg-yellow-500/10', border: 'rgba(250,204,21,0.2)',   bar: '#facc15', dot: 'bg-yellow-400', text: 'text-yellow-400' },
  'weak':         { badge: 'text-orange-400 border-orange-500/25 bg-orange-500/10', border: 'rgba(251,146,60,0.22)',  bar: '#fb923c', dot: 'bg-orange-400', text: 'text-orange-400' },
  'cleanup':      { badge: 'text-red-400 border-red-500/25 bg-red-500/10',          border: 'rgba(248,113,113,0.22)', bar: '#f87171', dot: 'bg-red-400',    text: 'text-red-400' },
};
