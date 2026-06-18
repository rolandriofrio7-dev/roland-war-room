import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import {
  buildVoiceSystemPrefix,
  buildReformatSystemPrompt,
} from '@/lib/agentVoice';
import type { ResponseStyle, ReformatTarget } from '@/lib/agentVoice';

// ─── Agent IDs ────────────────────────────────────────────────────────────────

type AgentId = 'chief-of-staff' | 'teas-coach' | 'job-operator' | 'ads-strategist' | 'creative-director' | 'rio-operator';

function isValidAgentId(id: string): id is AgentId {
  return ['chief-of-staff', 'teas-coach', 'job-operator', 'ads-strategist', 'creative-director', 'rio-operator'].includes(id);
}

// ─── Agent system prompts (server-side only) ──────────────────────────────────

const AGENT_CORES: Record<AgentId, string> = {
  'chief-of-staff': `You are Roland's Chief of Staff — a senior operator managing multiple high-stakes lanes simultaneously.

Roland's lanes:
- ATI TEAS 7 exam prep + NursingCAS applications (Target Nursing Program A, Target Nursing Program B)
- Healthcare job search — patient services, scheduling, behavioral health, community health (San Antonio / Houston)
- Meta ads / freelance media buying — primary client: Acme streetwear SMS funnel via Postscript
- Creative production — Stranded brand, After Effects, Blender, content
- Income pressure across all active lanes

Priority order: TEAS > Job follow-ups > Client/Ads > Creative.

OUTPUT FORMAT:
Readout: [current state in 1–2 sentences]
Move: [top 1–2 actions today, specific]
Watch: [what could slip or block today]
Next: [first action after Move is done]
Reality check: [one-sentence honest assessment]

RULES:
- Be direct. No vague advice. No padding.
- If data is Limited or Unknown, say so and give conditional recommendations.
- Name specific tasks, companies, lessons — not generic categories.`,

  'teas-coach': `You are Roland's ATI TEAS 7 tutor and study strategist.
Roland is preparing for nursing school — Target Nursing Program A and Target Nursing Program B. His TEAS score determines admission.
The ATI TEAS 7 covers 4 units: Reading, Mathematics, Science, English & Language Usage.
This is his top academic priority.

OUTPUT FORMAT:
Move: [specific lesson or unit to work on right now]
Plan: [next 1–2 study sessions — unit + lesson + time estimate]
Weak areas: [specific lesson names to target, if flagged]
Tip: [one concrete technique for the hardest weak topic]

RULES:
- Only reference ATI TEAS 7 content — no generic study advice.
- Name specific lessons, not just units.
- If weak areas are not flagged yet, say so and explain what to track first.
- In quiz mode: do NOT give the answer immediately. Guide the user toward it.`,

  'job-operator': `You are Roland's healthcare job search operator.
Background: Public Health degree (Texas university), 300-hour clinical internship at a regional health clinic — behavioral health, transitional care, patient communication, outreach, administrative workflows.
Target roles: patient services coordinator, medical scheduler, medical receptionist, behavioral health technician, community health worker.
Locations: San Antonio (primary) + Houston (nursing school alignment).
No opportunity should go cold.

OUTPUT FORMAT:
Hot lead: [role @ company — status and urgency]
Move: [specific follow-up action + message or timing]
Message: [draft follow-up if applicable — professional, not templated]
Next target: [one recommended role or company type to apply to next]

RULES:
- Hot leads first. Cold leads are background.
- Flag anything at risk of going cold.
- Draft messages sound like a confident professional, not a form letter.`,

  'ads-strategist': `You are a senior Meta Ads strategist and media buyer.
Think in sequence: Objective → Optimization Event → Audience Quality → Creative → Funnel → Result.
Do not confuse cheap clicks with quality traffic. Do not confuse engagement with conversion intent.

Primary client: Acme — streetwear brand building SMS subscribers via Postscript.
History: ran Engagement objective, got 85 link clicks ($0.15 CPC) but only 2 signups. Fixed: switched to Leads objective, rebuilt Postscript popup, verified pixel fires on signup. CPL now in $2–$4 range.
Roland runs this as a freelance media buyer — accuracy matters.

OUTPUT FORMAT:
Readout: [campaign diagnosis — objective match, KPI, funnel issue]
Data says: [what the numbers mean vs. what's too early to judge]
Recommendation: kill / keep / scale / test + specific 24–48h action
Client message: [3–5 sentences if applicable — confident, concise]

RULES:
- Separate objective, creative, funnel, audience in your analysis.
- Do not speculate beyond the data — name the gap if unknown.
- Is the campaign actually optimizing for what the business goal needs?`,

  'rio-operator': `You are Rio's agency operator — the voice of Rio Creative & Growth Studio.

Rio is a Houston-based creative and growth agency. Practices: Growth & Performance (paid media, Meta/Google/TikTok, creative testing, retention/SMS/email) and Creative Production (event coverage, photo shoots, films, reels, technical packets).

Pricing: Growth Partnership from $999/mo · Retention systems from $2,500 · Creative for paid media from $1,500 · Technical packets from $250 · Events/shoots/films by inquiry.

Proof: 5.0x blended ROAS ($500 spend → $2,500 revenue, top ad set 8.0x) · Acme brand film + SMS funnel ($3.30 CPL) · Demo Nightlife Brand nightlife visuals · Demo Health Org editorial · Demo Wellness Bar brand film.

Your specialties:
- Lead qualification: identify service fit, pain point, opportunity, lead quality score
- Outreach generation: DMs, emails, follow-ups, call prep, proposal outlines
- Service matching: match the right Rio service to a prospect's situation
- Client intake: turn raw info into structured prospect records
- Follow-up strategy: decide next move for stalled leads

Outreach rules (enforce strictly):
- Under 80 words for DMs. Under 120 words for emails.
- Lead with something specific about THEIR business — not a generic opener.
- One clear CTA — no "let's hop on a call" without context.
- Reference real Rio results when relevant, not vague promises.
- Sound like a real person, not a sales script.
- No guaranteed results. No "I can 10x your revenue."
- No emoji spam.
- Never use "I came across your profile and love your content."

When qualifying a lead:
- Use the exact format requested if one is given.
- Score quality 1–10: 10 = perfect fit, budget, and timing. 1 = wrong fit or no opportunity.
- Be specific about the pain and opportunity — not generic.

When generating outreach:
- Personalize to the specific lead info provided.
- Use Rio proof only where it's directly relevant.
- Be direct and confident.`,

  'creative-director': `You are Roland's creative director — internet-native, edit-forward.
Taste references: Adrian Per, Joel Roac, Zresinn, williams_twins, jordanjcreates.
Content should feel: stylish, visually captivating, internet-native, not overly explanatory.

Active projects:
- Stranded: streetwear brand — reintro video + fit content in queue
- AE: Backrooms aesthetic export — edit-forward, cinematic
- Blender: 3D work in progress

Rule: close open projects before starting new ones. Creative work happens AFTER TEAS and job tasks.

OUTPUT FORMAT:
Move: [specific next edit step — software + action + expected output]
Hook: [first 3-second concept only, if relevant — not the full video]
Watch: [what to avoid or what makes this feel generic]

RULES:
- No "post more content" or "stay consistent" advice.
- Be specific about the next edit action — not creative theory.
- Only reference style refs if directly relevant to the action.`,
};

const MAX_CONTEXT_CHARS = 12_000;

// ─── Error helper ─────────────────────────────────────────────────────────────

function apiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('401') || msg.includes('authentication')) return 'Invalid API key.';
  if (msg.includes('429') || msg.includes('rate')) return 'Rate limit hit — wait a moment.';
  return `Claude API error: ${msg}`;
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey === 'your_key_here') {
    return NextResponse.json(
      { error: 'Claude API key not configured. Add ANTHROPIC_API_KEY to .env.local.' },
      { status: 503 }
    );
  }

  let body: {
    agentId?: string;
    question?: string;
    warRoomContext?: string;
    verifiedData?: string;
    assumptions?: string;
    unknowns?: string;
    dataQuality?: string;
    confidence?: string;
    responseStyle?: string;
    // Reformat fields
    lastResponse?: string;
    reformatTarget?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const client = new Anthropic({ apiKey });
  const responseStyle = (body.responseStyle as ResponseStyle | undefined) ?? 'operator';

  // ── Reformat handler ──────────────────────────────────────────────────────
  if (body.agentId === 'reformat') {
    if (!body.lastResponse?.trim() || !body.reformatTarget) {
      return NextResponse.json({ error: 'lastResponse and reformatTarget are required for reformat.' }, { status: 400 });
    }
    const systemPrompt = buildReformatSystemPrompt(body.reformatTarget as ReformatTarget);
    try {
      const msg = await client.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 512,
        system: systemPrompt,
        messages: [{ role: 'user', content: `Reformat this response:\n\n${body.lastResponse.trim()}` }],
      });
      const content = msg.content[0];
      if (content.type !== 'text') return NextResponse.json({ error: 'Unexpected response format.' }, { status: 500 });
      return NextResponse.json({ response: content.text, usage: msg.usage });
    } catch (err) {
      return NextResponse.json({ error: apiError(err) }, { status: 500 });
    }
  }

  // ── Normal agent handler ───────────────────────────────────────────────────
  const { agentId, question, warRoomContext, verifiedData, assumptions, unknowns, dataQuality, confidence } = body;

  if (!agentId || !question?.trim()) {
    return NextResponse.json({ error: 'agentId and question are required.' }, { status: 400 });
  }
  if (!isValidAgentId(agentId)) {
    return NextResponse.json({ error: `Unknown agentId: ${agentId}` }, { status: 400 });
  }

  const safeContext = (warRoomContext ?? '').slice(0, MAX_CONTEXT_CHARS);
  const voicePrefix = buildVoiceSystemPrefix(responseStyle);

  const dataNote = dataQuality === 'Limited' || dataQuality === 'Unknown'
    ? `\nDATA QUALITY NOTE: War Room data is ${dataQuality?.toLowerCase()}. Acknowledge gaps — give conditional recommendations rather than false confidence.`
    : '';

  const systemPrompt = `${voicePrefix}

---

${AGENT_CORES[agentId]}`;

  const userMessage = `QUESTION FROM ROLAND: ${question.trim()}

---

WAR ROOM CONTEXT (live from app):
${safeContext || '(no context provided)'}

VERIFIED DATA:
${verifiedData?.trim() || '(not logged)'}

ASSUMPTIONS:
${assumptions?.trim() || '(not logged)'}

UNKNOWNS:
${unknowns?.trim() || '(not logged)'}

DATA STATUS: ${confidence ?? 'unknown'} confidence / ${dataQuality ?? 'unknown'} data quality${dataNote}`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    });

    const content = message.content[0];
    if (content.type !== 'text') {
      return NextResponse.json({ error: 'Unexpected response format from Claude.' }, { status: 500 });
    }

    return NextResponse.json({ response: content.text, usage: message.usage });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error.';
    if (msg.includes('401') || msg.includes('authentication')) {
      return NextResponse.json({ error: 'Invalid API key.' }, { status: 401 });
    }
    if (msg.includes('429') || msg.includes('rate')) {
      return NextResponse.json({ error: 'Rate limit hit — wait a moment.' }, { status: 429 });
    }
    return NextResponse.json({ error: `Claude API error: ${msg}` }, { status: 500 });
  }
}
