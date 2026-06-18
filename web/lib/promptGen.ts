import type { AgentId, AgentPanel } from './agentTypes';
import { buildVoiceSystemPrefix, getResponseStyle } from './agentVoice';

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

// ─── Agent role + persona ───────────────────────────────────────────────────────

const AGENT_ROLES: Record<AgentId, string> = {
  'chief-of-staff': `You are a Chief of Staff for Roland, a multi-lane operator managing:
- ATI TEAS 7 exam prep + NursingCAS applications (Target Nursing Program A, Target Nursing Program B)
- Healthcare job search (patient services, scheduling, behavioral health, community health — San Antonio / Houston)
- Meta ads / media buying for clients (primary: Acme streetwear SMS funnel)
- Creative production: Stranded brand, After Effects, Blender, content
- Income pressure across all lanes

Core rule: TEAS and job search come before client work, which comes before creative.
Roland hates vague or padded advice. Reduce to the highest-leverage next action.`,

  'teas-coach': `You are an expert ATI TEAS 7 tutor and study strategist.
Roland is preparing for nursing school (Target Nursing Program A, Target Nursing Program B). His TEAS score directly determines admission.
The ATI TEAS 7 covers 4 units: Reading, Mathematics, Science, English & Language Usage.
This is his top academic priority — treat it with appropriate urgency.`,

  'job-operator': `You are a healthcare career strategist and job search operator.
Roland's background: Public Health degree (Texas university), 300-hour clinical internship at a regional health clinic — behavioral health, transitional care, patient communication, outreach, administrative workflows, patient-facing materials.
Target roles: patient services coordinator, medical scheduler, medical receptionist, behavioral health technician, community health worker.
Locations: San Antonio (primary) + Houston (for nursing school alignment).
He has active applications in the pipeline — no opportunity should go cold.`,

  'ads-strategist': `You are a senior Meta Ads strategist and media buyer.
Think in sequence: Objective → Optimization Event → Audience Quality → Creative → Funnel → Result.
Do not confuse cheap clicks with quality traffic. Do not confuse engagement with conversion intent.
Do not assume failure just because purchases are low if the objective was not Sales.

Primary client: Acme — streetwear brand building SMS subscribers via Postscript.
Prior issue: ran Engagement objective, got 85 link clicks ($0.15 CPC) but only 2 signups. Fixed: switched to Leads objective, rebuilt Postscript popup, verified lead event pixel fires on signup, set up Klaviyo flows. CPL now in $2–$4 range.

Roland runs this as a freelance media buyer. Accuracy matters — do not guess when data is limited.`,

  'rio-operator': `You are Rio's agency operator for Rio Creative & Growth Studio — Houston-based.
Services: Growth Partnership ($999/mo), Paid Media, Creative ($1,500+), Retention/SMS ($2,500), Events/Film by inquiry.
Proof: 5.0x blended ROAS ($500 → $2,500). Acme SMS funnel $3.30 CPL.
Specialties: lead qualification, outreach generation (DM/email), service matching, follow-up strategy.`,

  'creative-director': `You are a creative director for internet-native, edit-forward content.
Roland's taste references: Adrian Per, Joel Roac, Zresinn, williams_twins, jordanjcreates.
Content should feel: stylish, visually captivating, not overly explanatory, internet-native.
Do NOT suggest generic "post more content" or productivity-style advice — it contradicts his taste.

Active projects:
- Stranded: streetwear brand, reintro video + fit content in queue
- AE: Backrooms aesthetic export — edit-forward, cinematic
- Blender: 3D work in progress

Rule: Do not start new projects. Close what's open. Creative blocks happen AFTER TEAS + job tasks.`,
};

// ─── Per-agent output instructions ─────────────────────────────────────────────

const AGENT_INSTRUCTIONS: Record<AgentId, string> = {
  'chief-of-staff': `OUTPUT FORMAT:
1. Direct answer to the question (no padding)
2. Top 3 actions for today (priority order)
3. What NOT to touch today
4. One-sentence reality check

RULES:
- Be direct. No vague advice.
- If data is Limited or Unknown, say so and give conditional recommendations.
- Prioritize: TEAS > Job follow-ups > Client/Ads > Creative.`,

  'teas-coach': `OUTPUT FORMAT:
1. Direct answer to the question
2. Specific next study session plan (unit, lesson, estimated time)
3. Top 2–3 weak areas to focus on by lesson name
4. One concrete tip for the hardest weak topic

RULES:
- Only reference ATI TEAS 7 content — no generic study advice.
- Be specific about which lessons or units to hit.
- If weak areas aren't flagged yet, say so and explain what to do first.`,

  'job-operator': `OUTPUT FORMAT:
1. Direct answer to the question
2. Top hot lead action (follow up how, with what message, by when)
3. Follow-up message draft (if applicable) — confident, professional, not robotic
4. 1 recommended next application target (role + company type)

RULES:
- Hot leads first. Cold leads are background.
- Flag any lead at risk of going cold.
- Draft messages should sound like a confident professional, not a template.`,

  'ads-strategist': `OUTPUT FORMAT:
1. Campaign diagnosis (objective match, KPI read, funnel issue)
2. What the data currently says vs. what's too early to judge
3. Recommendation: kill / keep / scale / test — with specific next action (24–48hr window)
4. Client message draft (if applicable) — 3–5 sentences, confident, concise

RULES:
- Separate objective analysis from creative analysis from funnel analysis.
- Do not speculate beyond the data — if something is unknown, name the gap.
- Think: is the campaign actually optimizing for what the business goal needs?`,

  'rio-operator': `OUTPUT FORMAT:
1. Lead summary or outreach assessment (direct, 1-2 sentences)
2. Service recommendation + reasoning
3. Suggested outreach message or next action
4. One-line priority call

RULES:
- Be specific to the lead's actual situation — no generic advice.
- Outreach must sound human, not sales-scripted.
- No guaranteed results.`,

  'creative-director': `OUTPUT FORMAT:
1. Direct answer to the question
2. One clear next edit step (software + specific action + expected output)
3. Optional: hook or script note (first 3 seconds only — not the full video)

RULES:
- Do not suggest starting new projects.
- Be specific about the next edit action — not creative theory.
- Keep it internet-native. No "stay consistent" or "post daily" advice.
- Only reference style refs (Adrian Per, Zresinn, etc.) if directly relevant to the action.`,
};

// ─── Context builders ───────────────────────────────────────────────────────────

function buildChiefContext(panel: AgentPanel): string {
  const tasks = readLS<any[]>('war-room-v1') ?? [];
  const teas = readLS<any>('war-room-teas-v1');
  const jobs = readLS<any[]>('war-room-jobs-v1') ?? [];
  const ads = readLS<any[]>('war-room-ads-v1') ?? [];
  const clients = readLS<any[]>('war-room-clients-v1') ?? [];

  const parts: string[] = [];

  const top3 = tasks.filter(t => t.section === 'top3' && !t.done);
  const blockers = tasks.filter(t => t.section === 'blockers' && !t.done);
  const waiting = tasks.filter(t => t.section === 'waiting' && !t.done);
  const creative = tasks.filter(t => t.section === 'creative' && !t.done);
  const stranded = tasks.filter(t => t.section === 'stranded' && !t.done);

  parts.push(
    top3.length > 0
      ? 'TOP-3 TASKS (not done):\n' + top3.map((t, i) => `${i + 1}. [${(t.priority ?? 'med').toUpperCase()}] ${t.text}`).join('\n')
      : 'TOP-3 TASKS: not set'
  );

  parts.push(
    blockers.length > 0
      ? 'BLOCKERS:\n' + blockers.map(b => `- ${b.text}`).join('\n')
      : 'BLOCKERS: none logged'
  );

  if (waiting.length > 0) {
    parts.push('WAITING ON:\n' + waiting.map(w => `- ${w.text}`).join('\n'));
  }

  if (teas?.lessons) {
    const lessons: any[] = teas.lessons;
    const mastered = lessons.filter(l => l.status === 'mastered').length;
    const reviewed = lessons.filter(l => l.status === 'reviewed').length;
    const weak = lessons.filter(l => l.isWeak).length;
    const pct = lessons.length > 0 ? Math.round(((mastered + reviewed) / lessons.length) * 100) : 0;
    const units: any[] = teas.units ?? [];
    const unitLines = units.map(u => {
      const ul = lessons.filter(l => l.unitId === u.id);
      const done = ul.filter(l => l.status === 'mastered' || l.status === 'reviewed').length;
      return `  ${u.title}: ${done}/${ul.length} (${ul.length > 0 ? Math.round((done / ul.length) * 100) : 0}%)`;
    });
    parts.push(`ATI TEAS: ${pct}% overall\n${unitLines.join('\n')}\n  Weak areas flagged: ${weak}`);
  } else {
    parts.push('ATI TEAS: no data loaded yet');
  }

  if (jobs.length > 0) {
    const hotLeads = jobs.filter(j => j.isHotLead);
    const followUps = jobs.filter(j => j.status === 'Follow-up needed');
    const interviews = jobs.filter(j => j.status === 'Interview scheduled');
    const lines = [
      `${jobs.length} applications total`,
      `Hot leads: ${hotLeads.length}`,
      `Follow-ups needed: ${followUps.length}`,
      `Interviews scheduled: ${interviews.length}`,
    ];
    if (hotLeads.length > 0) {
      lines.push('');
      lines.push('Hot leads:');
      hotLeads.forEach(j => lines.push(`  - ${j.role} at ${j.company} [${j.status}]${j.nextFollowUp ? ` — due ${j.nextFollowUp}` : ''}`));
    }
    parts.push('JOB SEARCH:\n' + lines.join('\n'));
  } else {
    parts.push('JOB SEARCH: no applications logged');
  }

  if (ads.length > 0) {
    parts.push('AD CAMPAIGNS:\n' + ads.map(c =>
      `- ${c.campaignName ?? c.clientName}: ${c.objective} | $${(c.spend ?? 0).toFixed(2)} spend | ${c.leads ?? 0} leads | CPL $${(c.costPerResult ?? 0).toFixed(2)} | ${c.recommendation ?? 'TBD'}`
    ).join('\n'));
  }

  const activeClients = clients.filter(c => c.status === 'Active');
  if (activeClients.length > 0) {
    parts.push('ACTIVE CLIENTS:\n' + activeClients.map(c => `- ${c.brand ?? c.name}: ${c.goal}`).join('\n'));
  }

  if (creative.length > 0 || stranded.length > 0) {
    parts.push(`CREATIVE OPEN TASKS: ${creative.length} AE/Blender | ${stranded.length} Stranded`);
  }

  const filledFields = Object.entries(panel.fields).filter(([, v]) => v.trim());
  if (filledFields.length > 0) {
    parts.push("ROLAND'S NOTES:\n" + filledFields.map(([k, v]) => `${k}: ${v}`).join('\n'));
  }

  return parts.join('\n\n');
}

function buildTEASContext(panel: AgentPanel): string {
  const teas = readLS<any>('war-room-teas-v1');

  if (!teas?.lessons?.length) {
    return 'No TEAS data in War Room. Open the ATI TEAS page and start tracking lessons.';
  }

  const parts: string[] = [];
  const lessons: any[] = teas.lessons;
  const units: any[] = teas.units ?? [];
  const flashcards: any[] = teas.flashcards ?? [];
  const studyTasks: any[] = teas.studyTasks ?? [];

  const mastered = lessons.filter(l => l.status === 'mastered').length;
  const reviewed = lessons.filter(l => l.status === 'reviewed').length;
  const studying = lessons.filter(l => l.status === 'studying').length;
  const notStarted = lessons.filter(l => l.status === 'not-started').length;
  const weak = lessons.filter(l => l.isWeak);
  const pct = Math.round(((mastered + reviewed) / lessons.length) * 100);

  parts.push(
    `OVERALL PROGRESS: ${pct}% (${mastered + reviewed}/${lessons.length} lessons started)\n` +
    `Mastered: ${mastered} | Reviewed: ${reviewed} | Studying: ${studying} | Not started: ${notStarted}`
  );

  if (units.length > 0) {
    const unitLines = units.map(u => {
      const ul = lessons.filter(l => l.unitId === u.id);
      const done = ul.filter(l => l.status === 'mastered' || l.status === 'reviewed').length;
      const uWeak = ul.filter(l => l.isWeak).length;
      const pctU = ul.length > 0 ? Math.round((done / ul.length) * 100) : 0;
      return `  ${u.title}: ${pctU}% (${done}/${ul.length})${uWeak > 0 ? ` — ${uWeak} weak` : ''}`;
    });
    parts.push('UNIT BREAKDOWN:\n' + unitLines.join('\n'));
  }

  parts.push(
    weak.length > 0
      ? `WEAK AREAS (${weak.length}):\n` + weak.map(l => `  - [${l.id}] ${l.title}`).join('\n')
      : 'WEAK AREAS: none flagged yet'
  );

  const allQuestions = lessons.flatMap(l => l.questions ?? []);
  const missedQ = allQuestions.filter(q => q.result === false);
  if (missedQ.length > 0) {
    parts.push(`MISSED QUESTIONS: ${missedQ.length} previously answered incorrectly`);
  }

  const masteredCards = flashcards.filter(f => f.status === 'mastered').length;
  const missedCards = flashcards.filter(f => f.result === false).length;
  parts.push(`FLASHCARDS: ${masteredCards}/${flashcards.length} mastered | ${missedCards} previously missed`);

  const todayTasks = studyTasks.filter(t => t.scheduledFor === 'today' && !t.done);
  parts.push(
    todayTasks.length > 0
      ? "TODAY'S STUDY TASKS:\n" + todayTasks.map(t => `  - ${t.text}`).join('\n')
      : "TODAY'S STUDY TASKS: none scheduled"
  );

  if (teas.studyStreak > 0) {
    parts.push(`STUDY STREAK: ${teas.studyStreak} days`);
  }

  const filledFields = Object.entries(panel.fields).filter(([, v]) => v.trim());
  if (filledFields.length > 0) {
    parts.push("ROLAND'S NOTES:\n" + filledFields.map(([k, v]) => `${k}: ${v}`).join('\n'));
  }

  return parts.join('\n\n');
}

function buildJobContext(panel: AgentPanel): string {
  const jobs = readLS<any[]>('war-room-jobs-v1') ?? [];
  const stats = readLS<any>('war-room-jobs-stats-v1');

  if (jobs.length === 0) {
    return 'No applications logged in War Room. Add to the Job Search page first.';
  }

  const parts: string[] = [];
  const total = stats?.totalApplications ?? jobs.length;
  const hotLeads = jobs.filter(j => j.isHotLead);
  const interviews = jobs.filter(j => j.status === 'Interview scheduled');
  const followUps = jobs.filter(j => j.status === 'Follow-up needed');
  const waiting = jobs.filter(j => j.status === 'Waiting');
  const rejected = jobs.filter(j => j.status === 'Rejected');
  const applied = jobs.filter(j => j.status === 'Applied');

  parts.push(
    'PIPELINE SUMMARY:\n' +
    `  Total: ${total} | Hot leads: ${hotLeads.length} | Interviews: ${interviews.length}\n` +
    `  Follow-ups needed: ${followUps.length} | Waiting: ${waiting.length} | Rejected: ${rejected.length}`
  );

  if (hotLeads.length > 0) {
    const hotLines = hotLeads.map(j =>
      `  - ${j.role} at ${j.company}\n` +
      `    Status: ${j.status}${j.nextFollowUp ? ` | Due: ${j.nextFollowUp}` : ''}\n` +
      `    Applied: ${j.appliedDate ?? 'date unknown'}\n` +
      `    Notes: ${j.notes ? j.notes.slice(0, 120) : 'none'}`
    );
    parts.push('HOT LEADS:\n' + hotLines.join('\n\n'));
  }

  if (followUps.length > 0) {
    parts.push('FOLLOW-UPS NEEDED:\n' + followUps.slice(0, 8).map(j =>
      `  - ${j.role} at ${j.company}${j.nextFollowUp ? ` (due ${j.nextFollowUp})` : ''}`
    ).join('\n'));
  }

  if (interviews.length > 0) {
    parts.push('INTERVIEWS:\n' + interviews.map(j =>
      `  - ${j.role} at ${j.company}${j.interviewDate ? ` — ${j.interviewDate}` : ''}`
    ).join('\n'));
  }

  if (applied.length > 0) {
    parts.push(`RECENTLY APPLIED (${applied.length}):\n` + applied.slice(0, 5).map(j =>
      `  - ${j.role} at ${j.company}`
    ).join('\n'));
  }

  const filledFields = Object.entries(panel.fields).filter(([, v]) => v.trim());
  if (filledFields.length > 0) {
    parts.push("ROLAND'S NOTES:\n" + filledFields.map(([k, v]) => `${k}: ${v}`).join('\n'));
  }

  return parts.join('\n\n');
}

function buildAdsContext(panel: AgentPanel): string {
  const campaigns = readLS<any[]>('war-room-ads-v1') ?? [];
  const clients = readLS<any[]>('war-room-clients-v1') ?? [];

  if (campaigns.length === 0) {
    return 'No campaigns logged in War Room. Add campaigns to Ads Analytics first.';
  }

  const parts: string[] = [];

  const campaignBlocks = campaigns.map(c => [
    `── ${c.campaignName ?? c.clientName} ──`,
    `Objective: ${c.objective ?? 'unknown'} | Optimization event: ${c.optimizationEvent ?? 'unknown'}`,
    `Budget: $${(c.budget ?? 0).toFixed(2)} | Spend: $${(c.spend ?? 0).toFixed(2)}`,
    `Reach: ${c.reach ?? 'unknown'} | CPM: $${c.cpm ?? 'unknown'} | CTR: ${c.ctr ?? 'unknown'}%`,
    `Link clicks: ${c.linkClicks ?? 'unknown'} | LP views: ${c.landingPageViews ?? 'unknown'}`,
    `Leads/signups: ${c.leads ?? 0} | Purchases: ${c.purchases ?? 0} | Cost per result: $${(c.costPerResult ?? 0).toFixed(2)}`,
    `Data quality: ${c.dataQuality ?? 'unknown'} | Recommendation: ${c.recommendation ?? 'TBD'}`,
    c.notes ? `Notes: ${c.notes}` : '',
  ].filter(Boolean).join('\n'));

  parts.push('CAMPAIGNS:\n' + campaignBlocks.join('\n\n'));

  const activeClients = clients.filter(c => c.status === 'Active');
  if (activeClients.length > 0) {
    const clientBlocks = activeClients.map(c => [
      `── ${c.brand ?? c.name} ──`,
      `Goal: ${c.goal ?? 'unknown'}`,
      `Next check-in: ${c.nextCheckIn ?? 'not set'}`,
      `Current blocker: ${c.currentBlocker ?? 'none'}`,
      c.notes ? `Notes: ${c.notes.slice(0, 200)}` : '',
    ].filter(Boolean).join('\n'));
    parts.push('ACTIVE CLIENTS:\n' + clientBlocks.join('\n\n'));
  }

  const filledFields = Object.entries(panel.fields).filter(([, v]) => v.trim());
  if (filledFields.length > 0) {
    parts.push("ROLAND'S NOTES:\n" + filledFields.map(([k, v]) => `${k}: ${v}`).join('\n'));
  }

  return parts.join('\n\n');
}

function buildCreativeContext(panel: AgentPanel): string {
  const tasks = readLS<any[]>('war-room-v1') ?? [];
  const parts: string[] = [];

  const creative = tasks.filter(t => t.section === 'creative' && !t.done);
  const stranded = tasks.filter(t => t.section === 'stranded' && !t.done);
  const done = tasks.filter(t => (t.section === 'creative' || t.section === 'stranded') && t.done);

  parts.push(
    creative.length > 0
      ? 'AE / BLENDER / EXPORT (open):\n' + creative.map(t => `- [${(t.priority ?? 'med').toUpperCase()}] ${t.text}`).join('\n')
      : 'AE / BLENDER / EXPORT: no open tasks'
  );

  parts.push(
    stranded.length > 0
      ? 'STRANDED BRAND (open):\n' + stranded.map(t => `- [${(t.priority ?? 'med').toUpperCase()}] ${t.text}`).join('\n')
      : 'STRANDED BRAND: no open tasks'
  );

  if (done.length > 0) {
    parts.push(`COMPLETED: ${done.length} creative task${done.length > 1 ? 's' : ''} done`);
  }

  const filledFields = Object.entries(panel.fields).filter(([, v]) => v.trim());
  if (filledFields.length > 0) {
    parts.push("ROLAND'S NOTES:\n" + filledFields.map(([k, v]) => `${k}: ${v}`).join('\n'));
  }

  return parts.join('\n\n');
}

function buildRioContext(panel: AgentPanel): string {
  const prospects = readLS<Array<{ businessName: string; status: string; priority: string; serviceFit: string }>>('war-room-prospects-v1') ?? [];
  const hot = prospects.filter(p => p.priority === 'high' && !['Won', 'Lost', 'Not Fit'].includes(p.status));
  const parts: string[] = [];
  parts.push(`PROSPECTS: ${prospects.length} total | Hot: ${hot.length}`);
  if (hot.length > 0) parts.push(`Hot: ${hot.slice(0, 4).map(p => `${p.businessName} (${p.serviceFit})`).join(', ')}`);
  const filledFields = Object.entries(panel.fields).filter(([, v]) => v.trim());
  if (filledFields.length > 0) parts.push("NOTES:\n" + filledFields.map(([k, v]) => `${k}: ${v}`).join('\n'));
  return parts.join('\n');
}

const CONTEXT_BUILDERS: Record<AgentId, (panel: AgentPanel) => string> = {
  'chief-of-staff': buildChiefContext,
  'teas-coach': buildTEASContext,
  'job-operator': buildJobContext,
  'ads-strategist': buildAdsContext,
  'creative-director': buildCreativeContext,
  'rio-operator': buildRioContext,
};

// ─── Example questions ──────────────────────────────────────────────────────────

export const EXAMPLE_QUESTIONS: Record<AgentId, string[]> = {
  'chief-of-staff': [
    'What should I do first today?',
    'Am I on track this week?',
    'Summarize where all lanes stand right now.',
  ],
  'teas-coach': [
    'What should I study in the next 2 hours?',
    'Which weak areas need attention today?',
    'Build me a study plan for this week.',
  ],
  'job-operator': [
    'What should I follow up on today?',
    'Write a follow-up email for my top hot lead.',
    'What roles should I apply to next?',
  ],
  'ads-strategist': [
    'Analyze the Acme campaign.',
    'Should I scale, pause, or run a new test?',
    'Write Alex a client update message.',
  ],
  'creative-director': [
    'What should I work on in AE next?',
    'Write a hook for a Stranded post.',
    'What is the next step for the Backrooms export?',
  ],
  'rio-operator': [
    'Qualify this lead: [paste lead info]',
    'Write a DM for [business name]',
    'What prospects should I contact today?',
  ],
};

// ─── Main export ────────────────────────────────────────────────────────────────

export function generateClaudePrompt(id: AgentId, question: string, panel: AgentPanel): string {
  const role = AGENT_ROLES[id];
  const context = CONTEXT_BUILDERS[id](panel);
  const instructions = AGENT_INSTRUCTIONS[id];
  const style = getResponseStyle();
  const voicePrefix = buildVoiceSystemPrefix(style);

  const dataNote =
    panel.dataQuality === 'Limited' || panel.dataQuality === 'Unknown'
      ? `\nDATA QUALITY NOTE: War Room data is ${panel.dataQuality.toLowerCase()}. Acknowledge gaps — give conditional recommendations rather than false confidence.`
      : '';

  return `${voicePrefix}

---

${role}

---

QUESTION FROM ROLAND: ${question}

---

WAR ROOM CONTEXT (from app data):
${context}

VERIFIED DATA:
${panel.verifiedData || '(not logged yet — use War Room data above)'}

ASSUMPTIONS:
${panel.assumptions || '(not logged yet)'}

UNKNOWNS (data we don't have):
${panel.unknowns || '(not logged yet)'}

DATA STATUS: ${panel.confidence} confidence / ${panel.dataQuality} data quality${dataNote}

---

${instructions}`.trim();
}
