'use client';

// ─── Types ────────────────────────────────────────────────────────────────────

export type KnowledgeCategory =
  | 'Meta Ads'
  | 'RIO Agency'
  | 'Sales / Outreach'
  | 'Analytics'
  | 'TEAS'
  | 'Nursing Applications'
  | 'Healthcare Jobs'
  | 'Creative Production'
  | 'Stranded Brand'
  | 'General War Room';

export type KnowledgeExpertMode =
  | 'ads-strategist'
  | 'rio-operator'
  | 'teas-coach'
  | 'job-operator'
  | 'creative-director'
  | 'chief-of-staff'
  | 'all';

export type VerifiedStatus = 'Verified' | 'User Playbook' | 'Needs Review' | 'Outdated';
export type KnowledgeConfidence = 'High' | 'Medium' | 'Low';
export type SourceType =
  | 'AI Response'
  | 'Personal Experience'
  | 'External Source'
  | 'War Room Data'
  | 'Assumption';

export type KnowledgeType =
  | 'universal-rule'
  | 'conditional-rule'
  | 'campaign-fact'
  | 'workflow'
  | 'checklist'
  | 'heuristic'
  | 'needs-verification';

export interface KnowledgeItem {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  category: KnowledgeCategory;
  expertMode: KnowledgeExpertMode;
  summary: string;
  sourceType: SourceType;
  sourceName?: string;
  sourceUrl?: string;
  sourceDate?: string;
  verifiedStatus: VerifiedStatus;
  confidence: KnowledgeConfidence;
  appliesTo: string;
  rules: string[];
  examples: string[];
  warnings: string[];
  lastReviewed: string;
  tags: string[];
  archived?: boolean;
  linkedResponseId?: string;
  knowledgeType?: KnowledgeType;
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const KNOWLEDGE_CATEGORIES: KnowledgeCategory[] = [
  'Meta Ads', 'RIO Agency', 'Sales / Outreach', 'Analytics',
  'TEAS', 'Nursing Applications', 'Healthcare Jobs',
  'Creative Production', 'Stranded Brand', 'General War Room',
];

export const KNOWLEDGE_EXPERT_MODES: KnowledgeExpertMode[] = [
  'ads-strategist', 'rio-operator', 'teas-coach',
  'job-operator', 'creative-director', 'chief-of-staff', 'all',
];

export const EXPERT_MODE_LABELS: Record<KnowledgeExpertMode, string> = {
  'ads-strategist':    'Meta Ads Strategist',
  'rio-operator':      'RIO Agency Operator',
  'teas-coach':        'TEAS Coach',
  'job-operator':      'Job Search Operator',
  'creative-director': 'Creative Director',
  'chief-of-staff':    'Chief of Staff',
  'all':               'All Modes',
};

export const VERIFIED_STATUSES: VerifiedStatus[] = [
  'Verified', 'User Playbook', 'Needs Review', 'Outdated',
];

export const CONFIDENCE_LEVELS: KnowledgeConfidence[] = ['High', 'Medium', 'Low'];

export const SOURCE_TYPES: SourceType[] = [
  'AI Response', 'Personal Experience', 'External Source', 'War Room Data', 'Assumption',
];

export const KNOWLEDGE_TYPES: KnowledgeType[] = [
  'universal-rule', 'conditional-rule', 'campaign-fact',
  'workflow', 'checklist', 'heuristic', 'needs-verification',
];

export const KNOWLEDGE_TYPE_LABELS: Record<KnowledgeType, string> = {
  'universal-rule':     'Universal Rule',
  'conditional-rule':   'Conditional Rule',
  'campaign-fact':      'Campaign Fact',
  'workflow':           'Workflow',
  'checklist':          'Checklist',
  'heuristic':          'Heuristic',
  'needs-verification': 'Needs Verification',
};

export const KNOWLEDGE_TYPE_STYLE: Record<KnowledgeType, string> = {
  'universal-rule':     'text-green-400 border-green-500/20 bg-green-500/10',
  'conditional-rule':   'text-cyan-400 border-cyan-500/20 bg-cyan-500/10',
  'campaign-fact':      'text-slate-500 border-slate-700/40 bg-slate-800/20',
  'workflow':           'text-blue-400 border-blue-500/20 bg-blue-500/10',
  'checklist':          'text-blue-400 border-blue-500/20 bg-blue-500/10',
  'heuristic':          'text-purple-400 border-purple-500/20 bg-purple-500/10',
  'needs-verification': 'text-yellow-400 border-yellow-500/20 bg-yellow-500/10',
};

export const VERIFIED_STATUS_STYLE: Record<VerifiedStatus, string> = {
  'Verified':      'text-green-400 border-green-500/20 bg-green-500/10',
  'User Playbook': 'text-cyan-400 border-cyan-500/20 bg-cyan-500/10',
  'Needs Review':  'text-yellow-400 border-yellow-500/20 bg-yellow-500/10',
  'Outdated':      'text-slate-500 border-slate-700/40 bg-slate-800/20',
};

export const CONFIDENCE_STYLE: Record<KnowledgeConfidence, string> = {
  'High':   'text-green-400',
  'Medium': 'text-yellow-400',
  'Low':    'text-slate-500',
};

// ─── Storage ──────────────────────────────────────────────────────────────────

const KEY = 'war-room-knowledge-v1';

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function getKnowledge(): KnowledgeItem[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? getDefaultPlaybook(); }
  catch { return getDefaultPlaybook(); }
}

export function saveKnowledgeItem(item: KnowledgeItem): void {
  const all = getKnowledge();
  const idx = all.findIndex(x => x.id === item.id);
  if (idx >= 0) all[idx] = { ...item, updatedAt: new Date().toISOString() };
  else all.unshift(item);
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function deleteKnowledgeItem(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getKnowledge().filter(x => x.id !== id)));
}

export function archiveKnowledgeItem(id: string): void {
  const all = getKnowledge();
  const idx = all.findIndex(x => x.id === id);
  if (idx >= 0) {
    all[idx] = { ...all[idx], archived: true, updatedAt: new Date().toISOString() };
    localStorage.setItem(KEY, JSON.stringify(all));
  }
}

export function createKnowledgeItem(
  partial: Partial<KnowledgeItem> & { title: string; category: KnowledgeCategory }
): KnowledgeItem {
  const now = new Date().toISOString();
  return {
    id:             uid(),
    createdAt:      now,
    updatedAt:      now,
    title:          partial.title,
    category:       partial.category,
    expertMode:     partial.expertMode     ?? 'all',
    summary:        partial.summary        ?? '',
    sourceType:     partial.sourceType     ?? 'Personal Experience',
    sourceName:     partial.sourceName,
    sourceUrl:      partial.sourceUrl,
    sourceDate:     partial.sourceDate,
    verifiedStatus: partial.verifiedStatus ?? 'Needs Review',
    confidence:     partial.confidence     ?? 'Medium',
    appliesTo:      partial.appliesTo      ?? '',
    rules:          partial.rules          ?? [],
    examples:       partial.examples       ?? [],
    warnings:       partial.warnings       ?? [],
    lastReviewed:   partial.lastReviewed   ?? now.slice(0, 10),
    tags:           partial.tags           ?? [],
    archived:       false,
    linkedResponseId: partial.linkedResponseId,
    knowledgeType:    partial.knowledgeType,
  };
}

// ─── Context builder for Jarvis ───────────────────────────────────────────────

export function buildKnowledgeContext(): string {
  if (typeof window === 'undefined') return '';
  const all = getKnowledge().filter(x => !x.archived);
  if (all.length === 0) return '';

  const verified   = all.filter(x => x.verifiedStatus === 'Verified');
  const playbook   = all.filter(x => x.verifiedStatus === 'User Playbook');
  const needsReview = all.filter(x => x.verifiedStatus === 'Needs Review');
  const outdated   = all.filter(x => x.verifiedStatus === 'Outdated');
  const highConf   = all.filter(x => x.confidence === 'High');

  const lines: string[] = [
    `KNOWLEDGE BASE: ${all.length} items | Verified: ${verified.length} | User Playbook: ${playbook.length} | Needs Review: ${needsReview.length} | High confidence: ${highConf.length}`,
  ];

  // Compact top rules per expert mode (max 2 per mode)
  const modeGroups: Partial<Record<KnowledgeExpertMode, KnowledgeItem[]>> = {};
  for (const item of all.filter(x => x.confidence === 'High' || x.verifiedStatus === 'Verified')) {
    const mode = item.expertMode === 'all' ? 'chief-of-staff' : item.expertMode;
    if (!modeGroups[mode]) modeGroups[mode] = [];
    if ((modeGroups[mode]?.length ?? 0) < 2) modeGroups[mode]?.push(item);
  }

  for (const [mode, items] of Object.entries(modeGroups)) {
    if (!items?.length) continue;
    const label = EXPERT_MODE_LABELS[mode as KnowledgeExpertMode] ?? mode;
    const rules = items.map(i => {
      const src = i.verifiedStatus === 'Verified' ? '[Verified]'
        : i.verifiedStatus === 'User Playbook' ? '[Playbook]'
        : '[Needs Review]';
      return `  ${src} ${i.title}: ${i.rules.slice(0, 1).join(' ')}`;
    });
    lines.push(`${label}:\n${rules.join('\n')}`);
  }

  if (outdated.length > 0) {
    lines.push(`Outdated rules needing update: ${outdated.map(x => x.title).join(', ')}`);
  }

  const campaignFacts = all.filter(x => x.knowledgeType === 'campaign-fact');
  const needsVerify = all.filter(x => x.knowledgeType === 'needs-verification');
  if (campaignFacts.length > 0) {
    lines.push(`Note: ${campaignFacts.length} campaign-fact item${campaignFacts.length !== 1 ? 's' : ''} excluded from guidance (one-time data, not reusable rules).`);
  }
  if (needsVerify.length > 0) {
    lines.push(`Needs external verification: ${needsVerify.map(x => x.title).join(', ')}`);
  }

  return lines.join('\n');
}

// ─── Jarvis response helpers ──────────────────────────────────────────────────

export function getKnowledgeByMode(mode: KnowledgeExpertMode): KnowledgeItem[] {
  return getKnowledge().filter(x =>
    !x.archived && (x.expertMode === mode || x.expertMode === 'all')
  );
}

export function getKnowledgeByCategory(category: KnowledgeCategory): KnowledgeItem[] {
  return getKnowledge().filter(x => !x.archived && x.category === category);
}

export function formatKnowledgeItem(item: KnowledgeItem): string {
  const src = item.verifiedStatus === 'Verified' ? '[Verified]'
    : item.verifiedStatus === 'User Playbook' ? '[Playbook]'
    : item.verifiedStatus === 'Outdated' ? '[Outdated]'
    : '[Needs Review]';
  const conf = `${item.confidence} confidence`;
  const typeTag = item.knowledgeType ? ` [${KNOWLEDGE_TYPE_LABELS[item.knowledgeType]}]` : '';
  const lines = [`${src} ${item.title}${typeTag} (${conf})`];
  if (item.summary) lines.push(`  ${item.summary}`);
  if (item.rules.length > 0) lines.push(...item.rules.slice(0, 3).map(r => `  • ${r}`));
  if (item.warnings.length > 0) lines.push(...item.warnings.slice(0, 2).map(w => `  ⚠ ${w}`));
  return lines.join('\n');
}

// ─── Default Playbook Data ────────────────────────────────────────────────────

function defaultItem(
  id: string,
  partial: Omit<KnowledgeItem, 'id' | 'createdAt' | 'updatedAt' | 'archived'>
): KnowledgeItem {
  const now = '2026-06-09T00:00:00.000Z';
  return { id, createdAt: now, updatedAt: now, archived: false, ...partial };
}

export function getDefaultPlaybook(): KnowledgeItem[] {
  return [

    // ── Meta Ads ─────────────────────────────────────────────────────────────

    defaultItem('kb-meta-001', {
      title: 'Campaign Objective Alignment',
      category: 'Meta Ads',
      expertMode: 'ads-strategist',
      summary: 'Objective, optimization event, CTA, and destination must all point at the same business goal.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'All Meta campaigns',
      rules: [
        'If the goal is SMS signups, run Traffic or Lead Gen — not Engagement.',
        'If the goal is sales, optimize for Purchase — not Link Click or Landing Page View.',
        'The destination URL must complete what the ad promises.',
        'Engagement campaigns build social proof but do not drive SMS signups or sales efficiently.',
      ],
      examples: [
        'Acme: Engagement campaigns grew likes but zero SMS signups. Switched to Traffic → Postscript flow.',
      ],
      warnings: [
        'Do not run Engagement campaigns and expect conversion results.',
        'Cheap clicks ≠ quality traffic. Watch the next step in the funnel.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['objective', 'optimization', 'funnel', 'acme'],
    }),

    defaultItem('kb-meta-002', {
      title: 'Creative Testing Structure',
      category: 'Meta Ads',
      expertMode: 'ads-strategist',
      summary: 'Test 2–3 creatives at a time against the same audience and offer. Let winners emerge before scaling.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'Creative testing phase',
      rules: [
        'Test 2–3 creatives per batch, never more.',
        'Use the same signup page/link so creatives compete cleanly.',
        'Let one or two winning creatives emerge before scaling budget.',
        'Hook is the most important variable — test hooks before anything else.',
      ],
      examples: [],
      warnings: [
        'Do not change audience AND creative at the same time — isolate variables.',
        'Do not kill a creative before it has spent enough to get meaningful data.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['creative', 'testing', 'scaling', 'abt'],
    }),

    defaultItem('kb-meta-003', {
      title: 'Data Volume Before Decisions',
      category: 'Meta Ads',
      expertMode: 'ads-strategist',
      summary: 'Do not kill or scale campaigns based on insufficient data. Wait for statistical signal.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'Campaign decisions',
      rules: [
        'Need at least 50 optimization events before judging a campaign.',
        'For low-volume events (purchases, leads), wait 7+ days before scaling decisions.',
        'For high-volume events (clicks, views), 3–5 days may be enough.',
        'External source refresh not connected yet — thresholds are from operator experience.',
      ],
      examples: [],
      warnings: [
        'Do not panic-kill campaigns in the learning phase.',
        'High CPM alone is not a reason to kill — check CTR and downstream conversion.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['data', 'decisions', 'learning phase', 'cpm'],
    }),

    // ── RIO Agency ───────────────────────────────────────────────────────────

    defaultItem('kb-rio-001', {
      title: 'Outreach Cadence',
      category: 'RIO Agency',
      expertMode: 'rio-operator',
      summary: 'First contact → wait 3 days → follow-up → wait 5 days → final follow-up. Move to Not Fit if no response.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'Cold and warm outreach',
      rules: [
        'Day 0: First DM or email.',
        'Day 3: Follow-up if no reply.',
        'Day 8: Final follow-up — reference something specific about their business.',
        'If no reply after 3 touches, mark Not Fit and archive for 90 days.',
      ],
      examples: [],
      warnings: [
        'Do not follow up same-day — it reads as desperate.',
        'Do not send generic copy — reference the specific business in every message.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['outreach', 'follow-up', 'cadence', 'dm'],
    }),

    defaultItem('kb-rio-002', {
      title: 'Lead Qualification Criteria',
      category: 'RIO Agency',
      expertMode: 'rio-operator',
      summary: 'A qualified lead has clear pain, budget signal, and at least one contact channel.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'Prospect and intake qualification',
      rules: [
        'Must have at least one active contact channel (email, phone, or Instagram DM).',
        'Must show at least one clear pain point (not "Unsure").',
        'Budget of $1,000+ signals serious buyer intent.',
        'Urgency "This week" or "This month" = contact now.',
      ],
      examples: [],
      warnings: [
        'Do not waste outreach on businesses with no contact info.',
        'Low budget + unclear pain = not a good use of time right now.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['qualification', 'leads', 'budget', 'pain-point'],
    }),

    defaultItem('kb-rio-003', {
      title: 'Offer Positioning',
      category: 'Sales / Outreach',
      expertMode: 'rio-operator',
      summary: 'Lead with the result, not the service. Connect the offer directly to the business\'s current pain.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'Medium',
      appliesTo: 'DMs, emails, proposals',
      rules: [
        'Open with the result they want, not "I offer ads management."',
        'Reference something specific you noticed about their business.',
        'Keep first DM to 3 sentences max.',
        'Use a case study or result when available (e.g., Acme $3.30 CPL).',
      ],
      examples: [
        'Acme case study: $3.30 cost per lead — use this for SMS/email pitches.',
      ],
      warnings: [
        'Do not send a pitch without doing at least 60 seconds of research first.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['offer', 'dm', 'positioning', 'pitch'],
    }),

    // ── TEAS ─────────────────────────────────────────────────────────────────

    defaultItem('kb-teas-001', {
      title: 'Weak Area Study Loop',
      category: 'TEAS',
      expertMode: 'teas-coach',
      summary: 'Focus every session on lowest-scored subdomains first. Do not distribute time evenly.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'ATI TEAS 7 prep',
      rules: [
        'Identify the 2 lowest-scoring subdomains each week.',
        'Do 2–3 focused practice sessions per weak area before retesting.',
        'Only move on when the weak area scores consistently above 70%.',
        'Use ATI official practice tests — not third-party unless no ATI material exists.',
      ],
      examples: [],
      warnings: [
        'Do not spend equal time on areas you are already strong in.',
        'Do not try to study all sections in one session.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['teas', 'study', 'weak-areas', 'subdomain'],
    }),

    defaultItem('kb-teas-002', {
      title: 'ATI TEAS Score Targets',
      category: 'TEAS',
      expertMode: 'teas-coach',
      summary: 'Composite 70%+ is baseline for most nursing programs. Aim for 75%+ to be competitive.',
      sourceType: 'Assumption',
      verifiedStatus: 'Needs Review',
      confidence: 'Medium',
      appliesTo: 'Nursing application benchmarks',
      rules: [
        'Overall composite: aim for 75%+ to stay competitive.',
        'Reading and Math tend to carry the most weight — prioritize these.',
        'External source refresh not connected yet — verify with specific program requirements.',
      ],
      examples: [],
      warnings: [
        'Target score varies by program. Do not treat 70% as a universal pass.',
        'Check each program\'s specific TEAS requirement before test date.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['teas', 'score', 'target', 'nursing'],
    }),

    // ── Job Search ────────────────────────────────────────────────────────────

    defaultItem('kb-jobs-001', {
      title: 'Healthcare Admin Follow-Up Protocol',
      category: 'Healthcare Jobs',
      expertMode: 'job-operator',
      summary: 'Apply → follow up in 5 business days → second follow-up at 10 days → move to cold.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'Medium',
      appliesTo: 'Healthcare admin applications',
      rules: [
        'Apply and confirm application received.',
        'Follow up by email at day 5 if no response.',
        'Second follow-up at day 10 — reference specific role and your relevant background.',
        'If no response after 2 follow-ups, mark as Cold and prioritize active leads.',
      ],
      examples: [],
      warnings: [
        'Do not follow up more than twice — it damages reputation.',
        'Do not send generic follow-up emails — reference the specific role.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['job', 'follow-up', 'healthcare', 'admin'],
    }),

    // ── Creative ──────────────────────────────────────────────────────────────

    defaultItem('kb-creative-001', {
      title: 'Hook Quality Standard',
      category: 'Creative Production',
      expertMode: 'creative-director',
      summary: 'The hook must create immediate tension, curiosity, or visual contrast in the first 2 seconds.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'Short-form video, reels, TikTok',
      rules: [
        'First 2 seconds must deliver the hook — visual or spoken.',
        'Avoid slow zooms, logos, or title cards at the start.',
        'Strong hooks: tension, contrast, bold claim, or unexpected visual.',
        'Reference: Adrian Per, Joel Roac, Zresinn for hook structure.',
      ],
      examples: [],
      warnings: [
        'Do not open with a greeting or your name.',
        'Do not use stock-looking B-roll as the first frame.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['hook', 'short-form', 'reels', 'creative'],
    }),

    defaultItem('kb-creative-002', {
      title: 'Project Completion Before Starting New',
      category: 'Creative Production',
      expertMode: 'creative-director',
      summary: 'Do not open new creative projects while another is in export or edit queue.',
      sourceType: 'Personal Experience',
      verifiedStatus: 'User Playbook',
      confidence: 'High',
      appliesTo: 'Creative workflow',
      rules: [
        'Finish the current edit before starting a new shoot.',
        'Export must happen the same session as the final edit cut.',
        'One active AE/Blender project at a time unless the other is render-queued.',
      ],
      examples: [],
      warnings: [
        'Scattered creative work results in nothing shipping. Finish → ship → start next.',
      ],
      lastReviewed: '2026-06-09',
      tags: ['workflow', 'creative', 'completion', 'production'],
    }),

  ];
}
