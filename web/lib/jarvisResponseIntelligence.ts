/**
 * Jarvis Response Intelligence Layer
 * ------------------------------------
 * Post-processes any Jarvis command response before display or TTS.
 *
 * Responsibilities:
 * - Translate internal labels ([clients/medium] → Client · Medium priority)
 * - Rank and limit items lists (top N by style, with "say show all" gate)
 * - Ensure every operational response has a next move
 * - Generate a short spoken summary for TTS
 * - Format by response style: concise / operator / detailed
 *
 * This is a PURE utility module. No React, no hooks, no side effects.
 */

// ─── Label translation ────────────────────────────────────────────────────────

export const SECTION_LABELS: Record<string, string> = {
  top3:      'Top 3',
  teas:      'TEAS',
  jobs:      'Jobs',
  clients:   'Client',
  ads:       'Ads',
  creative:  'Creative',
  stranded:  'Stranded',
  blockers:  'Blocker',
  waiting:   'Waiting',
  finished:  'Done',
  rio:       'RIO Agency',
  daily:     'Daily Log',
  knowledge: 'Knowledge',
  responses: 'AI Response',
  calendar:  'Calendar',
};

export const PRIORITY_LABELS: Record<string, string> = {
  high:   'High priority',
  medium: 'Medium priority',
  low:    'Low priority',
};

/** Translate one [section/priority] or [section] bracket token to a human label. */
function translateBracket(inner: string): string {
  const parts = inner.split('/');
  const section  = SECTION_LABELS[parts[0]] ?? parts[0];
  const priority = parts[1] ? (PRIORITY_LABELS[parts[1]] ?? parts[1]) : '';
  if (priority) return `${section} · ${priority} —`;
  return `${section} —`;
}

/**
 * Strip raw internal labels from any response text.
 * Handles:
 *   [clients/medium] → "Client · Medium priority —"
 *   [teas/high]      → "TEAS · High priority —"
 *   [ads]            → "Ads —"
 *   store keys: "war-room-v1" → omit entirely in spoken, keep in display
 */
export function cleanRawText(text: string): string {
  return text
    // Translate [section/priority] and [section] bracket labels
    .replace(/\[([a-z][a-z0-9-]*(?:\/[a-z][a-z0-9-]*)?)\]/g, (_, inner) => translateBracket(inner));
}

// ─── Spoken summary ───────────────────────────────────────────────────────────

/** Strip markdown and metadata for clean TTS output. */
function stripForSpeech(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/#{1,6}\s+/g, '')
    .replace(/─{2,}/g, '')
    .replace(/={2,}/g, '')
    .replace(/^Sources:.*$/gm, '')
    .replace(/^Trust:.*$/gm, '')
    .replace(/^Caveats?:.*$/gm, '')
    .replace(/[◈◫▸▹◦•·]/g, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Build a voice-friendly spoken summary from a display response.
 * - Extracts the readout line and top 3 bullet items
 * - Appends the next move if present
 * - Targets ~50 words
 */
export function buildSpokenSummary(displayText: string): string {
  const lines = displayText.split('\n').map(l => l.trim()).filter(Boolean);

  // Grab the first non-empty, non-separator line as the readout
  const readoutLine = lines.find(l => !l.match(/^[-─=◦◈]{3,}$/));

  // Grab bullet items (lines starting with •, -, *, ▸, numbers)
  const bullets = lines.filter(l =>
    /^[•\-\*▸▹◦\d+\.]\s/.test(l) && !l.match(/^[-─=]{3,}$/)
  ).slice(0, 3);

  // Find next move line
  const nextLine = lines.find(l =>
    /^(next|move|next move|start with|do this)[\s:]/i.test(l)
  );

  const parts: string[] = [];
  if (readoutLine) parts.push(stripForSpeech(readoutLine));
  bullets.forEach(b => parts.push(stripForSpeech(b.replace(/^[•\-\*▸▹◦\d+\.\s]+/, ''))));
  if (nextLine) parts.push(stripForSpeech(nextLine));

  const combined = parts.join('. ').replace(/\.\./g, '.').trim();
  const words = combined.split(/\s+/).filter(Boolean);
  if (words.length > 60) return words.slice(0, 60).join(' ') + '…';
  return combined || stripForSpeech(displayText).split(/\s+/).slice(0, 50).join(' ');
}

// ─── Item ranking ─────────────────────────────────────────────────────────────

export interface RankableItem {
  text: string;
  section?: string;
  priority?: 'high' | 'medium' | 'low';
  done?: boolean;
  date?: string;
  isBlocker?: boolean;
  urgencyScore?: number;
  revenueImpact?: 'high' | 'medium' | 'low';
}

/** Rank items by urgency. Returns a new array sorted highest priority first. */
export function rankJarvisItems<T extends RankableItem>(items: T[]): T[] {
  const priorityScore: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const sectionScore: Record<string, number> = {
    top3:     10,
    blockers:  9,
    teas:      8,
    jobs:      7,
    clients:   6,
    ads:       5,
    creative:  4,
    stranded:  3,
    waiting:   2,
    finished:  0,
  };

  return [...items].sort((a, b) => {
    if (a.done && !b.done) return 1;
    if (!a.done && b.done) return -1;
    if (a.isBlocker && !b.isBlocker) return -1;
    if (!a.isBlocker && b.isBlocker) return 1;
    const pa = (priorityScore[a.priority ?? 'medium'] ?? 2) + (sectionScore[a.section ?? ''] ?? 0);
    const pb = (priorityScore[b.priority ?? 'medium'] ?? 2) + (sectionScore[b.section ?? ''] ?? 0);
    if (pb !== pa) return pb - pa;
    // Earlier date = more urgent
    if (a.date && b.date) return a.date < b.date ? -1 : 1;
    if (a.date) return -1;
    if (b.date) return 1;
    return 0;
  });
}

// ─── Style limits ─────────────────────────────────────────────────────────────

/** Max bullet items to show per response style. */
const STYLE_MAX: Record<string, number> = {
  concise:  3,
  operator: 5,
  detailed: Infinity,
};

interface LimitResult {
  text: string;
  hasMore: boolean;
  totalBullets: number;
}

/**
 * Limit bullet/list items in a text block to the max for the given style.
 * Appends "Say 'show all' to see the full list." when truncated.
 * Preserves header line, metadata lines, and next move.
 */
export function applyStyleLimits(
  text: string,
  style: 'concise' | 'operator' | 'detailed',
  showAll = false,
): LimitResult {
  const max = showAll ? Infinity : (STYLE_MAX[style] ?? 5);
  if (max === Infinity) return { text, hasMore: false, totalBullets: 0 };

  const lines = text.split('\n');
  const result: string[] = [];
  let bulletCount = 0;
  let truncated = false;
  const totalBullets = lines.filter(l => /^[•\-\*▸▹◦\d]+[\s\.\)]\s/.test(l.trim())).length;

  for (const line of lines) {
    const isBullet = /^[•\-\*▸▹◦\d]+[\s\.\)]\s/.test(line.trim());
    if (isBullet) {
      if (bulletCount >= max) {
        truncated = true;
        continue;
      }
      bulletCount++;
    }
    result.push(line);
  }

  let out = result.join('\n');
  if (truncated) {
    const remaining = totalBullets - max;
    out += `\n… and ${remaining} more. Say "show all" for the full list.`;
  }

  return { text: out, hasMore: truncated, totalBullets };
}

// ─── Next move injection ──────────────────────────────────────────────────────

const NEXT_MOVE_DEFAULTS: Record<string, string> = {
  'what-is-due-today':            'Start with the highest-priority item above.',
  'what-is-overdue':              'Open Calendar, pick the most important overdue item, and reschedule or complete it.',
  'what-is-on-calendar-tomorrow': 'Review tomorrow\'s schedule and adjust priorities tonight.',
  'show-this-week-calendar':      'Identify the highest-leverage day and block it first.',
  'summarize-today':              'Start your morning session — open Daily Logs to begin.',
  'audit-knowledge-base':         'Open /knowledge and run a health audit on the lowest-scoring items.',
  'what-knowledge-unsafe-jarvis': 'Open /knowledge → Expert Check on the riskiest item above.',
  'show-acme-performance':      'Review Meta vs external tracking gap, then decide scale or test.',
  'rank-rio-leads':               'Contact your top Hot lead first — copy the outreach draft from RIO Agency.',
};

/** Append a next move to a response if none exists yet. */
export function ensureNextMove(text: string, commandType?: string): string {
  const hasNextMove = /^(next|next move|move|start with|do this now)[\s:]/im.test(text);
  if (hasNextMove) return text;

  const defaultMove = commandType ? (NEXT_MOVE_DEFAULTS[commandType] ?? '') : '';
  if (!defaultMove) return text;

  return `${text}\n\nNext: ${defaultMove}`;
}

// ─── Item formatter ───────────────────────────────────────────────────────────

/**
 * Format a ranked item for display.
 * sectionLabel + priority label + em dash + text
 * e.g. "Client · Medium priority — Follow up with Alex"
 */
export function formatItem(item: RankableItem): string {
  const section  = item.section ? (SECTION_LABELS[item.section] ?? item.section) : null;
  const priority = item.priority ? (PRIORITY_LABELS[item.priority] ?? item.priority) : null;
  const prefix   = [section, priority].filter(Boolean).join(' · ');
  return prefix ? `• ${prefix} — ${item.text}` : `• ${item.text}`;
}

/**
 * Format a ranked item for spoken TTS — no labels, just the task text.
 */
export function formatItemSpoken(item: RankableItem): string {
  return item.text;
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export type ResponseStyle = 'concise' | 'operator' | 'detailed';

export interface JarvisProcessOptions {
  commandType?: string;
  style?: ResponseStyle;
  showAll?: boolean;
}

export interface JarvisProcessResult {
  displayText: string;
  spokenSummary: string;
  hasMore: boolean;
}

/**
 * Main intelligence layer entry point.
 * Takes any raw Jarvis response string and returns:
 *   - displayText: cleaned, label-translated, style-limited for screen
 *   - spokenSummary: short TTS version
 *   - hasMore: whether list was truncated
 */
export function processResponse(
  rawText: string,
  opts: JarvisProcessOptions = {},
): JarvisProcessResult {
  const style = opts.style ?? 'operator';
  const showAll = opts.showAll ?? false;

  // 1. Clean raw labels
  let display = cleanRawText(rawText);

  // 2. Apply style limits (truncate long bullet lists)
  const limited = applyStyleLimits(display, style, showAll);
  display = limited.text;

  // 3. Ensure next move
  display = ensureNextMove(display, opts.commandType);

  // 4. Build spoken summary
  const spoken = buildSpokenSummary(display);

  return {
    displayText: display,
    spokenSummary: spoken,
    hasMore: limited.hasMore,
  };
}

// ─── Batch formatting ─────────────────────────────────────────────────────────

export interface BatchSection {
  label: string;
  commandType: string;
  raw: string;
}

// Commander-type command types — deduplicate in batch (same recommendation, no need to repeat)
const COMMANDER_BATCH_TYPES = new Set([
  'commander-mode', 'command-briefing', 'give-next-move', 'decide-next-move',
  'what-should-first', 'plan-next-2-hours', 'plan-today-from-state', 'what-next',
]);

/**
 * Format multiple batch command results into a clean unified response.
 * Each section gets cleaned + limited. Final section has overall next move.
 * Spoken summary stays short — one sentence per section.
 * Commander-type sections are deduplicated — only the first full readout shown.
 */
export function formatBatchResponse(
  sections: BatchSection[],
  skipped: string[],
  style: ResponseStyle = 'operator',
): JarvisProcessResult {
  if (sections.length === 0) {
    return {
      displayText: 'No batch results. All commands were skipped or unsupported.',
      spokenSummary: 'No batch results.',
      hasMore: false,
    };
  }

  // Deduplicate commander-type sections: show first full, collapse the rest
  let commanderShown = false;
  const commanderDedupedLabels: string[] = [];
  const dedupedSections: BatchSection[] = [];
  for (const section of sections) {
    if (COMMANDER_BATCH_TYPES.has(section.commandType)) {
      if (commanderShown) {
        commanderDedupedLabels.push(section.label);
        continue;
      }
      commanderShown = true;
    }
    dedupedSections.push(section);
  }

  const displayParts: string[] = [];
  const spokenParts: string[] = [];
  let anyHasMore = false;

  displayParts.push(`Readout: ${sections.length} command${sections.length !== 1 ? 's' : ''} processed.`);

  for (const section of dedupedSections) {
    const processed = processResponse(section.raw, {
      commandType: section.commandType,
      style,
      showAll: false,
    });
    if (processed.hasMore) anyHasMore = true;

    displayParts.push(`\n── ${section.label} ──\n${processed.displayText}`);

    // Spoken: grab just the first sentence of each section
    const firstSentence = processed.spokenSummary.split(/[.!?]/)[0]?.trim();
    if (firstSentence) spokenParts.push(firstSentence);
  }

  if (commanderDedupedLabels.length > 0) {
    displayParts.push(
      `\n── Commander aliases (same War Room state) ──\n` +
      `These commands share the same data state as the readout above.\n` +
      `Run them individually to see each in their own format:\n` +
      commanderDedupedLabels.map(l => `• ${l}`).join('\n'),
    );
  }

  if (skipped.length > 0) {
    displayParts.push(`\nWatch: ${skipped.length} skipped (run individually):\n${skipped.map(s => `• ${s}`).join('\n')}`);
  }

  if (anyHasMore) {
    displayParts.push('\nSay "show all" on any section to expand it.');
  }

  // Overall next move: take the first section's next move as the overall
  const firstSectionProcessed = processResponse(sections[0].raw, { commandType: sections[0].commandType, style });
  const overallNextLine = firstSectionProcessed.displayText
    .split('\n')
    .find(l => /^next[\s:]/i.test(l));
  if (overallNextLine) {
    displayParts.push(`\nOverall: ${overallNextLine.replace(/^next[\s:]*/i, '')}`);
  }

  const displayText = displayParts.join('\n');
  const spokenSummary = spokenParts.slice(0, 3).join('. ') + (spokenParts.length > 3 ? `. Plus ${spokenParts.length - 3} more.` : '.');

  return { displayText, spokenSummary, hasMore: anyHasMore };
}
