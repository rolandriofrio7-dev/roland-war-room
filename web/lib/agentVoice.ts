import {
  buildDailyInsights, buildLast3LogsSummary,
  buildRecentAIResponses, buildUnresolvedActionItems, buildActiveJarvisContext,
} from './dailyMemory';
import { getLatestIntakeContext } from './analyticsIntake';
import { buildProspectsContext } from './prospectsStore';
import { buildOpportunitiesContext } from './opportunitiesStore';
import { buildSearchContext } from './opportunitySearchStore';
import { buildIntakeContext } from './rioIntakeStore';
import { buildPriorityContext } from './rioLeadScoring';
import { buildKnowledgeContext } from './knowledgeStore';
import { getAllCampaignReadouts, knownValue, readoutAgentSummary } from './adsReadout';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ResponseStyle = 'operator' | 'concise' | 'detailed' | 'tutor' | 'client-reply';

export type ResponseMode = 'voice' | 'command' | 'agent' | 'deep' | 'client' | 'tutor';

export type ReformatTarget =
  | 'short' | 'explain' | 'direct' | 'less-ai'
  | 'client-reply' | 'text-message' | 'email' | 'next-move'
  | 'media-buyer' | 'teas-tutor' | 'creative-director';

export interface AgentSection {
  key: string;
  label: string;
  content: string;
}

export interface ParsedAgentResponse {
  sections: AgentSection[];
  spokenResponse: string;
  raw: string;
  hasStructure: boolean;
}

export interface VoiceSpeechSettings {
  voiceName: string;
  voiceURI: string;
  rate: number;
  pitch: number;
  volume: number;
}

// ─── Storage keys ─────────────────────────────────────────────────────────────

export const RESPONSE_STYLE_KEY = 'war-room-response-style';
export const LAST_AI_RESPONSE_KEY = 'war-room-last-ai-response';
export const SPEECH_SETTINGS_KEY = 'war-room-speech-settings-v1';

export const DEFAULT_SPEECH_SETTINGS: VoiceSpeechSettings = {
  voiceName: '', voiceURI: '', rate: 1.1, pitch: 1.0, volume: 1.0,
};

// ─── Banned phrases ───────────────────────────────────────────────────────────

export const BANNED_PHRASES = [
  "Here's a breakdown", "Based on the information provided", "As an AI",
  "It's important to note", "Let's dive in", "In conclusion", "I hope this helps",
  "Great question", "Certainly!", "Of course!", "Absolutely!", "Sure!",
  "I'd be happy to", "Let me explain", "To summarize", "Moving forward",
  "At the end of the day",
];

// ─── Style instruction blocks (server-safe strings) ───────────────────────────

export const STYLE_INSTRUCTIONS: Record<ResponseStyle, string> = {
  operator: `RESPONSE STYLE: Operator (default)
Tactical, direct, short. Lead with the action or finding. No intros, no softening.
Use labeled sections only: "Readout:", "Move:", "Watch:", "Next:".
Max 3 sections. Never padded.`,

  concise: `RESPONSE STYLE: Concise
Shortest possible answer. One or two sentences per point.
No intros, no summaries, no padding. If the answer is one sentence, stop there.`,

  detailed: `RESPONSE STYLE: Detailed
More depth allowed, but only when it adds value.
Still no filler. Structure with clear labeled sections.
Include reasoning only if it changes the recommendation.`,

  tutor: `RESPONSE STYLE: Tutor
Teaching mode. Explain the concept first, then apply it.
TEAS 7 appropriate language — accurate, clinical-adjacent, clear.
Do NOT give quiz answers immediately. Guide the user to the answer.`,

  'client-reply': `RESPONSE STYLE: Client Reply
Write a sendable message to a client.
Casual-professional tone. Confident, not robotic.
Max 5 sentences. No fluff, no over-explaining.
Do not include subject lines or greetings unless asked.`,
};

// ─── Banned phrases instruction ────────────────────────────────────────────────

export const BANNED_INSTRUCTION = `
BANNED PHRASES — never use these in any response:
"Here's a breakdown", "Based on the information provided", "As an AI", "It's important to note",
"Let's dive in", "In conclusion", "I hope this helps", "Great question", "Certainly!", "Of course!",
"Absolutely!", "Sure!", "I'd be happy to", "Let me explain", "To summarize", "Moving forward",
"At the end of the day".

PREFERRED OPENERS: "Move:" / "Next:" / "Watch:" / "Readout:" / "Do this now:" / direct statement of fact.`;

// ─── Voice system prefix builder (server-safe) ────────────────────────────────

export function buildVoiceSystemPrefix(style: ResponseStyle = 'operator'): string {
  return `${STYLE_INSTRUCTIONS[style]}
${BANNED_INSTRUCTION}

NO MARKDOWN: Never use **, *, #, backticks, or any markdown formatting.
Plain text only. Labels use this format: "Move: [text]" — NOT "**Move:** [text]".
No bullet points with * or -. Use numbered lists or plain sentences instead.

CORE RULES:
- Speak like a tactical operator, not a chatbot.
- Use current War Room context. If data is missing, name what is missing.
- Do not pretend to know data that is not in the context.
- After an action: "Done. [result]. Next: [action]." format.
- Agent readouts: Readout → Move → Watch → Next.
- Time of day is included in context — use it to tune recommendations.`;
}

// ─── Reformat prompt builder (server-safe) ───────────────────────────────────

const REFORMAT_INSTRUCTIONS: Record<ReformatTarget, string> = {
  short: 'Rewrite in 1–3 sentences. Keep only the most important action or finding. Cut everything else.',
  explain: 'Explain the reasoning behind this response. Why is this the recommendation? Under 100 words.',
  direct: 'Rewrite more directly. Lead with the action. Remove any softening language, explanations, or padding.',
  'less-ai': 'Rewrite to sound less like AI output. Natural, confident, like a peer talking. Remove any AI-ish phrases. No markdown.',
  'client-reply': 'Turn into a message I can send to a client. Casual-professional. Max 4 sentences. No fluff.',
  'text-message': 'Turn into a text message. Informal, direct, max 2 sentences.',
  email: 'Turn into a brief email. Subject line on first line, then 3–5 sentences. Professional but not stiff.',
  'next-move': 'Extract only the single next action from this response. One sentence, starts with a verb.',
  'media-buyer': 'Reformat as a media buyer readout:\nReadout: [diagnosis]\nMove: [action]\nWatch: [risk or metric]',
  'teas-tutor': 'Reformat as a TEAS tutor response. Explain the concept simply. ATI TEAS 7 level. No advanced jargon.',
  'creative-director': 'Reformat as a creative director note. Cinematic, taste-driven. Specific about the next edit step. Not generic advice.',
};

export function buildReformatSystemPrompt(target: ReformatTarget): string {
  return `You are reformatting a War Room AI response into a different format.

${REFORMAT_INSTRUCTIONS[target]}

Rules:
- Do not add new information. Only reformat what was provided.
- No markdown. No **, *, or backticks.
- ${BANNED_INSTRUCTION.trim()}`;
}

// ─── localStorage helpers ─────────────────────────────────────────────────────

function safeLSGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(key); } catch { return null; }
}

function safeLSSet(key: string, val: string): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(key, val); } catch {}
}

export function getResponseStyle(): ResponseStyle {
  const v = safeLSGet(RESPONSE_STYLE_KEY);
  if (v === 'operator' || v === 'concise' || v === 'detailed' || v === 'tutor' || v === 'client-reply') return v;
  return 'operator';
}

export function setResponseStyle(style: ResponseStyle): void {
  safeLSSet(RESPONSE_STYLE_KEY, style);
}

export function saveLastAiResponse(text: string): void {
  safeLSSet(LAST_AI_RESPONSE_KEY, text.slice(0, 8000));
}

export function getLastAiResponse(): string {
  return safeLSGet(LAST_AI_RESPONSE_KEY) ?? '';
}

export function getVoiceSpeechSettings(): VoiceSpeechSettings {
  try {
    const v = safeLSGet(SPEECH_SETTINGS_KEY);
    if (!v) return { ...DEFAULT_SPEECH_SETTINGS };
    return { ...DEFAULT_SPEECH_SETTINGS, ...JSON.parse(v) };
  } catch { return { ...DEFAULT_SPEECH_SETTINGS }; }
}

export function setVoiceSpeechSettings(s: VoiceSpeechSettings): void {
  safeLSSet(SPEECH_SETTINGS_KEY, JSON.stringify(s));
}

// ─── Time label helper ────────────────────────────────────────────────────────

export function buildTimeLabel(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 9) return 'early morning';
  if (h >= 9 && h < 12) return 'morning';
  if (h >= 12 && h < 14) return 'midday';
  if (h >= 14 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

// ─── Full context pack builder (client-side only) ────────────────────────────

export function buildFullContextPack(): string {
  if (typeof window === 'undefined') return '';
  const lines: string[] = [];
  const now = new Date();

  lines.push(`DATE: ${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`);
  lines.push(`TIME: ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })} (${buildTimeLabel()})`);

  try {
    const tasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<{
      section: string; text: string; done: boolean; priority?: string; dueDate?: string;
    }>;
    const top3Open = tasks.filter(t => t.section === 'top3' && !t.done);
    const top3Done = tasks.filter(t => t.section === 'top3' && t.done);
    const blockers = tasks.filter(t => t.section === 'blockers' && !t.done);
    const waiting = tasks.filter(t => t.section === 'waiting' && !t.done);
    const creative = tasks.filter(t => t.section === 'creative' && !t.done);
    const stranded = tasks.filter(t => t.section === 'stranded' && !t.done);
    const allOpen = tasks.filter(t => !t.done);

    lines.push(`\n== TASKS ==`);
    lines.push(`Top 3 open: ${top3Open.length} | done: ${top3Done.length}`);
    if (top3Open.length > 0) {
      lines.push(top3Open.map((t, i) => `  ${i + 1}. [${(t.priority ?? 'med').toUpperCase()}] ${t.text}`).join('\n'));
    } else {
      lines.push('  (top 3 not set)');
    }
    if (blockers.length > 0) lines.push(`\nBlockers (${blockers.length}):\n` + blockers.map(t => `  - ${t.text}`).join('\n'));
    else lines.push('\nBlockers: none');
    if (waiting.length > 0) lines.push(`Waiting on:\n` + waiting.map(t => `  - ${t.text}`).join('\n'));
    lines.push(`Creative open: ${creative.length} | Stranded open: ${stranded.length}`);
    lines.push(`Total open tasks: ${allOpen.length}`);
  } catch {}

  try {
    const logs = JSON.parse(localStorage.getItem('war-room-daily-logs-v1') ?? '[]') as Array<{
      date: string; dayStarted: boolean; dayEnded: boolean; isImportant?: boolean;
      checkIn?: { energyLevel: string; sleepQuality: string; dayFocus: string; wakeTime?: string };
      briefing?: { scoreboard?: string; top3?: string; endOfDayTarget?: string; blockers?: string; doNotTouch?: string };
      notes?: string;
    }>;
    const today = logs[0];
    if (today) {
      lines.push(`\n== DAILY LOG — ${today.date} ==`);
      lines.push(`  Day started: ${today.dayStarted ? 'yes' : 'no'} | Day ended: ${today.dayEnded ? 'yes' : 'no'}`);
      if (today.checkIn) {
        lines.push(`  Energy: ${today.checkIn.energyLevel} | Sleep: ${today.checkIn.sleepQuality} | Focus: ${today.checkIn.dayFocus}`);
        if (today.checkIn.wakeTime) lines.push(`  Wake time: ${today.checkIn.wakeTime}`);
      }
      if (today.briefing?.scoreboard) lines.push(`  Scoreboard: ${today.briefing.scoreboard.split('\n')[0]}`);
      if (today.briefing?.top3) lines.push(`  Today targets: ${today.briefing.top3.split('\n').slice(0, 3).join(' / ')}`);
      if (today.briefing?.doNotTouch) lines.push(`  Do not touch: ${today.briefing.doNotTouch}`);
      if (today.briefing?.blockers && today.briefing.blockers !== 'None logged — add if something comes up') {
        lines.push(`  Briefing blockers: ${today.briefing.blockers}`);
      }
      if (today.notes) lines.push(`  Notes: ${today.notes.slice(0, 300)}`);
    }
  } catch {}

  // Last 3 logs summary
  try {
    const logsSummary = buildLast3LogsSummary();
    if (logsSummary) lines.push(`\n${logsSummary}`);
  } catch {}

  // Daily optimization insights
  try {
    const insights = buildDailyInsights();
    if (insights.length > 0) {
      lines.push('\n== DAILY OPTIMIZATION INSIGHTS ==');
      insights.forEach(ins => {
        lines.push(`  [${ins.priority.toUpperCase()}] ${ins.message}`);
      });
    }
  } catch {}

  try {
    const teas = JSON.parse(localStorage.getItem('war-room-teas-v1') ?? 'null') as {
      lessons?: Array<{ status: string; isWeak?: boolean; title: string; unitId: string }>;
      units?: Array<{ id: string; title: string }>;
      flashcards?: Array<{ status: string }>;
      studyTasks?: Array<{ text: string; done: boolean; scheduledFor?: string }>;
    } | null;
    if (teas?.lessons?.length) {
      const lessons = teas.lessons;
      const mastered = lessons.filter(l => l.status === 'mastered').length;
      const reviewed = lessons.filter(l => l.status === 'reviewed').length;
      const studying = lessons.filter(l => l.status === 'studying').length;
      const weak = lessons.filter(l => l.isWeak);
      const pct = Math.round(((mastered + reviewed) / lessons.length) * 100);
      lines.push(`\n== ATI TEAS ==`);
      lines.push(`  Progress: ${pct}% (${mastered + reviewed}/${lessons.length} done | ${studying} in progress)`);
      if (weak.length > 0) {
        lines.push(`  Weak areas (${weak.length}): ${weak.slice(0, 6).map(l => l.title).join(', ')}`);
      } else {
        lines.push('  Weak areas: none flagged');
      }
      if (teas.units?.length) {
        const unitSummary = teas.units.map(u => {
          const ul = lessons.filter(l => l.unitId === u.id);
          const done = ul.filter(l => l.status === 'mastered' || l.status === 'reviewed').length;
          const pctU = ul.length > 0 ? Math.round((done / ul.length) * 100) : 0;
          return `${u.title}: ${pctU}%`;
        }).join(' | ');
        lines.push(`  Units: ${unitSummary}`);
      }
      if (teas.flashcards?.length) {
        const mastCards = teas.flashcards.filter(f => f.status === 'mastered').length;
        lines.push(`  Flashcards: ${mastCards}/${teas.flashcards.length} mastered`);
      }
      if (teas.studyTasks?.length) {
        const todayStudy = teas.studyTasks.filter(t => t.scheduledFor === 'today' && !t.done);
        if (todayStudy.length > 0) lines.push(`  Today study tasks: ${todayStudy.map(t => t.text).join(', ')}`);
      }
    }
  } catch {}

  try {
    const jobs = JSON.parse(localStorage.getItem('war-room-jobs-v1') ?? '[]') as Array<{
      role: string; company: string; status: string; isHotLead?: boolean; nextFollowUp?: string; appliedDate?: string;
    }>;
    if (jobs.length > 0) {
      const hot = jobs.filter(j => j.isHotLead);
      const followUps = jobs.filter(j => j.status === 'Follow-up needed');
      const interviews = jobs.filter(j => j.status === 'Interview scheduled');
      lines.push(`\n== JOB SEARCH ==`);
      lines.push(`  Total: ${jobs.length} | Hot leads: ${hot.length} | Follow-ups needed: ${followUps.length} | Interviews: ${interviews.length}`);
      if (hot.length > 0) lines.push(`  Hot leads: ${hot.slice(0, 4).map(j => `${j.role} @ ${j.company}${j.nextFollowUp ? ` (due ${j.nextFollowUp})` : ''}`).join(' | ')}`);
      if (followUps.length > 0) lines.push(`  Follow-ups: ${followUps.slice(0, 4).map(j => `${j.role} @ ${j.company}`).join(' | ')}`);
      if (interviews.length > 0) lines.push(`  Interviews: ${interviews.map(j => `${j.role} @ ${j.company}`).join(' | ')}`);
    } else {
      lines.push('\n== JOB SEARCH ==\n  No applications logged.');
    }
  } catch {}

  try {
    const clients = JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{
      name: string; brand?: string; status: string; goal?: string; currentBlocker?: string; nextCheckIn?: string;
    }>;
    const active = clients.filter(c => c.status === 'Active');
    if (active.length > 0) {
      lines.push(`\n== CLIENTS ==`);
      active.forEach(c => {
        lines.push(`  - ${c.brand ?? c.name}: ${c.goal ?? 'no goal set'}${c.currentBlocker ? ` | Blocker: ${c.currentBlocker}` : ''}${c.nextCheckIn ? ` | Check-in: ${c.nextCheckIn}` : ''}`);
      });
    }
  } catch {}

  try {
    // Derived readouts — latest non-excluded snapshot is truth; missing fields
    // are stated as missing, never filled from stale stored campaign fields
    const adsReadouts = getAllCampaignReadouts();
    if (adsReadouts.length > 0) {
      lines.push(`\n== AD CAMPAIGNS (latest snapshot truth) ==`);
      adsReadouts.slice(0, 4).forEach(r => {
        const src = r.source === 'snapshot' ? 'snapshot' : 'manual fields';
        const spendK = knownValue(r, 'spend');
        const leadsK = knownValue(r, 'leads');
        const cplK = knownValue(r, 'cpl');
        const psK = knownValue(r, 'postscriptSignups');
        const psCostK = knownValue(r, 'costPerPostscriptSignup');
        const parts = [
          spendK !== null ? `$${spendK.toFixed(2)} spent` : 'spend unknown',
          leadsK !== null ? `${leadsK} Meta leads` : 'Meta leads MISSING from latest snapshot',
          cplK !== null ? `CPL $${cplK.toFixed(2)}` : 'CPL unknown',
          psK !== null ? `${psK} SMS signups${psCostK !== null ? ` ($${psCostK.toFixed(2)}/signup)` : ''}` : null,
          `${r.recommendation ?? 'TBD'}`,
          `Quality: ${r.dataQuality ?? 'unknown'}`,
          `source: ${src}`,
        ].filter(Boolean);
        lines.push(`  - ${r.campaignName || r.clientName}: ${parts.join(' | ')}`);
        if (r.source === 'snapshot' && (r.missingFromSnapshot.length > 0 || r.staleStoredFields.length > 0)) {
          lines.push(`    Readout: ${readoutAgentSummary(r)}`);
        }
      });
    }
  } catch {}

  try {
    const voice = JSON.parse(localStorage.getItem('war-room-voice-v1') ?? '[]') as Array<{
      utterance: string; commandType: string; timestamp: string; success: boolean;
    }>;
    const recent = voice.filter(v => v.success).slice(0, 5);
    if (recent.length > 0) {
      lines.push(`\n== RECENT JARVIS COMMANDS ==`);
      lines.push('  ' + recent.map(v => v.utterance).join(' | '));
    }
  } catch {}

  // ── Memory loop: AI responses, active response, unresolved action items ──
  try {
    const recentAI = buildRecentAIResponses(3);
    if (recentAI) lines.push(`\n== ${recentAI}`);
  } catch {}

  try {
    const activeCtx = buildActiveJarvisContext();
    if (activeCtx) lines.push(`\n== ${activeCtx}`);
  } catch {}

  try {
    const unresolved = buildUnresolvedActionItems();
    if (unresolved) lines.push(`\n== ${unresolved}`);
  } catch {}

  try {
    const intakeCtx = getLatestIntakeContext(2);
    if (intakeCtx) lines.push(`\n== ${intakeCtx}`);
  } catch {}

  try {
    const prospectsCtx = buildProspectsContext();
    if (prospectsCtx) lines.push(`\n== ${prospectsCtx}`);
  } catch {}

  try {
    const opportunitiesCtx = buildOpportunitiesContext();
    if (opportunitiesCtx) lines.push(`\n== ${opportunitiesCtx}`);
  } catch {}

  try {
    const searchCtx = buildSearchContext();
    if (searchCtx) lines.push(`\n== ${searchCtx}`);
  } catch {}

  try {
    const intakeCtx = buildIntakeContext();
    if (intakeCtx) lines.push(`\n== ${intakeCtx}`);
  } catch {}

  try {
    const priorityCtx = buildPriorityContext();
    if (priorityCtx) lines.push(`\n== ${priorityCtx}`);
  } catch {}

  try {
    const knowledgeCtx = buildKnowledgeContext();
    if (knowledgeCtx) lines.push(`\n== ${knowledgeCtx}`);
  } catch {}

  try {
    const saved = JSON.parse(localStorage.getItem('war-room-responses-v1') ?? '[]') as Array<{
      status?: string; agentName?: string; question?: string; addedTaskIds?: string[];
    }>;
    const unactioned = saved.filter(r => r.status === 'New' || r.status === 'In Progress');
    const tasksExtracted = saved.reduce((s, r) => s + (r.addedTaskIds?.length ?? 0), 0);
    if (unactioned.length > 0) {
      const preview = unactioned.slice(0, 3).map(r => `"${(r.question ?? '').slice(0, 60)}"`).join(', ');
      lines.push(`\n== AI RESPONSE STATUS: ${saved.length} saved | ${unactioned.length} unactioned (${preview}) | ${tasksExtracted} tasks extracted to Dashboard`);
    }
  } catch {}

  lines.push(`\n== AGENT INSTRUCTION: Before giving new advice, check the RECENT AI RESPONSES section above. If a previous recommendation is unresolved or was not acted on, name it explicitly before suggesting new actions. Do not repeat advice that was already given unless the situation changed.`);

  return lines.join('\n').slice(0, 14000);
}

// ─── Strip markdown for TTS (legacy — kept for backwards compat) ──────────────

export function stripForTTS(text: string): string {
  return stripMarkdownForSpeech(text);
}

// ─── Strip markdown for speech (comprehensive) ───────────────────────────────

export function stripMarkdownForSpeech(text: string): string {
  return text
    // Remove code blocks
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`([^`]+)`/g, '$1')
    // Remove bold/italic (order matters: triple before double before single)
    .replace(/\*{3}(.*?)\*{3}/g, '$1')
    .replace(/\*{2}(.*?)\*{2}/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/_{2}(.*?)_{2}/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    // Remove headers
    .replace(/#{1,6}\s+/g, '')
    // Remove markdown links
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove horizontal rules
    .replace(/^---+$/gm, '')
    .replace(/^===+$/gm, '')
    // Strip known section labels at line start ("Move:", "Watch:", etc.)
    .replace(/^[A-Za-z][A-Za-z\s]{0,25}[:–—]\s*/gm, '')
    // Convert bullet points to plain text
    .replace(/^[-*•]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    // Collapse multiple newlines into sentence-ending space
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    // Remove war-room icon chars
    .replace(/[★◈▷◎❶◻⚠]/g, '')
    // Clean double spaces and trailing periods
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\.\s*/g, '. ')
    .trim();
}

// ─── Parse agent response into structured sections ────────────────────────────

const KNOWN_SECTION_DEFS: Array<{ regex: RegExp; label: string; key: string }> = [
  { regex: /^readout$/i, label: 'Readout', key: 'readout' },
  { regex: /^move$/i, label: 'Move', key: 'move' },
  { regex: /^watch$/i, label: 'Watch', key: 'watch' },
  { regex: /^next$/i, label: 'Next', key: 'next' },
  { regex: /^plan$/i, label: 'Plan', key: 'plan' },
  { regex: /^hot\s+lead$/i, label: 'Hot Lead', key: 'hot-lead' },
  { regex: /^data\s+says$/i, label: 'Data Says', key: 'data' },
  { regex: /^data$/i, label: 'Data', key: 'data' },
  { regex: /^recommendation$/i, label: 'Recommendation', key: 'recommendation' },
  { regex: /^client\s+message$/i, label: 'Client Message', key: 'client' },
  { regex: /^reality\s+check$/i, label: 'Reality Check', key: 'reality' },
  { regex: /^hook$/i, label: 'Hook', key: 'hook' },
  { regex: /^weak\s+areas?$/i, label: 'Weak Areas', key: 'weak' },
  { regex: /^tip$/i, label: 'Tip', key: 'tip' },
  { regex: /^message$/i, label: 'Message', key: 'message' },
  { regex: /^next\s+target$/i, label: 'Next Target', key: 'next-target' },
  { regex: /^next\s+move$/i, label: 'Next Move', key: 'next-move' },
];

// Matches "**Label:** rest" or "Label: rest" or "Label — rest" at start of line
const HEADER_RE = /^\*{0,2}([A-Za-z][A-Za-z\s]{0,25?})\*{0,2}\s*(?::|–|—|-)\s*(.*)/;

export function parseAgentResponse(text: string): ParsedAgentResponse {
  const raw = text.trim();
  const lines = raw.split('\n');
  const sections: AgentSection[] = [];

  let currentSection: AgentSection | null = null;
  const pendingLines: string[] = [];

  const flushPending = () => {
    if (currentSection && pendingLines.length > 0) {
      const extra = pendingLines.join('\n').trim();
      if (extra) currentSection.content = [currentSection.content, extra].filter(Boolean).join('\n');
      pendingLines.length = 0;
    }
  };

  for (const line of lines) {
    const m = line.match(HEADER_RE);
    if (m) {
      const candidate = m[1].trim();
      const rest = m[2]?.trim() ?? '';
      const def = KNOWN_SECTION_DEFS.find(d => d.regex.test(candidate));
      if (def) {
        flushPending();
        if (currentSection) sections.push(currentSection);
        currentSection = { key: def.key, label: def.label, content: rest };
        continue;
      }
    }

    if (currentSection) {
      pendingLines.push(line);
    } else if (line.trim()) {
      // Unstructured line before any header
      const last = sections[sections.length - 1];
      if (last?.key === 'raw') {
        last.content += '\n' + line.trim();
      } else {
        sections.push({ key: 'raw', label: '', content: line.trim() });
      }
    }
  }

  flushPending();
  if (currentSection) sections.push(currentSection);

  const structuredCount = sections.filter(s => s.key !== 'raw').length;
  const hasStructure = structuredCount >= 2;

  // Build spoken response — extract Move/Next/Recommendation, strip markdown, cap at ~60 words
  let spokenResponse = '';
  if (hasStructure) {
    const moveSection = sections.find(s => s.key === 'move' || s.key === 'recommendation' || s.key === 'next-move');
    const nextSection = sections.find(s => s.key === 'next' || s.key === 'next-target');
    const parts: string[] = [];
    if (moveSection?.content) parts.push(stripMarkdownForSpeech(moveSection.content));
    if (nextSection?.content) parts.push(stripMarkdownForSpeech(nextSection.content));
    spokenResponse = parts.filter(Boolean).join(' ').trim();
  }

  if (!spokenResponse) {
    // Fallback: first 3 sentences of the full stripped text
    const stripped = stripMarkdownForSpeech(raw);
    const sentences = stripped.split(/(?<=[.!?])\s+/);
    spokenResponse = sentences.slice(0, 3).join(' ');
  }

  // Hard cap at 60 words
  const words = spokenResponse.split(/\s+/);
  if (words.length > 60) spokenResponse = words.slice(0, 60).join(' ').replace(/[,;:–—]$/, '') + '.';

  return { sections, spokenResponse, raw, hasStructure };
}

// ─── Parse reformat command ───────────────────────────────────────────────────

const REFORMAT_MAP: Array<[RegExp, ReformatTarget]> = [
  [/\bnext\s+move\s+only\b/i, 'next-move'],
  [/\bclient\s+reply\b/i, 'client-reply'],
  [/\btext\s+message\b/i, 'text-message'],
  [/\bemail\b/i, 'email'],
  [/\bmedia\s+buyer\s+readout\b/i, 'media-buyer'],
  [/\bteas\s+tutor\s+version\b/i, 'teas-tutor'],
  [/\bcreative\s+director\s+version\b/i, 'creative-director'],
  [/\bless\s+(ai|like\s+ai)\b/i, 'less-ai'],
  [/\bmore\s+direct\b/i, 'direct'],
  [/\bexplain\s+(that\s+)?why\b/i, 'explain'],
  [/\bshort(\s+version)?\b/i, 'short'],
];

const REFORMAT_TRIGGERS = /^(give me|make it|make that|turn that into|reformat|convert to|write (?:a|an|the)|just the|only the)/i;

export function parseReformatCommand(utterance: string): ReformatTarget | null {
  const lower = utterance.toLowerCase().trim();
  if (!REFORMAT_TRIGGERS.test(lower)) return null;
  for (const [regex, target] of REFORMAT_MAP) {
    if (regex.test(lower)) return target;
  }
  return null;
}

// ─── Human-readable labels ────────────────────────────────────────────────────

export const REFORMAT_LABELS: Record<ReformatTarget, string> = {
  'short': 'Short version',
  'explain': 'Explain why',
  'direct': 'More direct',
  'less-ai': 'Less AI',
  'client-reply': 'Client reply',
  'text-message': 'Text message',
  'email': 'Email',
  'next-move': 'Next move only',
  'media-buyer': 'Media buyer readout',
  'teas-tutor': 'TEAS tutor',
  'creative-director': 'Creative director',
};

export const STYLE_LABELS: Record<ResponseStyle, string> = {
  operator: 'Operator',
  concise: 'Concise',
  detailed: 'Detailed',
  tutor: 'Tutor',
  'client-reply': 'Client',
};
