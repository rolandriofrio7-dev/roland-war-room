import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

const MAX_CONTEXT_CHARS = 10_000;

function getClient(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || key === 'your_key_here') return null;
  return new Anthropic({ apiKey: key });
}

// ─── JSON extraction helper ──────────────────────────────────────────────────

function extractJSON<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    // Strip markdown fences if Claude wrapped it anyway
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (fenced) {
      try { return JSON.parse(fenced[1]) as T; } catch { /* fall through */ }
    }
    // Find first complete {...} block
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(text.slice(start, end + 1)) as T; } catch { /* fall through */ }
    }
    return null;
  }
}

// ─── Start-day handler ───────────────────────────────────────────────────────

const START_DAY_SYSTEM = `You are Roland's morning command system. Generate a sharp, operator-style daily briefing — not an essay.

Roland manages: ATI TEAS 7 prep (nursing school → Target Nursing Program A, Target Nursing Program B), healthcare job search (San Antonio/Houston), Meta ads for Acme (streetwear SMS funnel via Postscript), Stranded creative brand, AE/Blender production.

Priority order: TEAS > Job follow-ups > Ads/Client > Creative.
Be direct. Name specific companies, lessons, leads, tasks. No vague language. No padding.

BANNED: "Here's a breakdown", "Based on the information", "It's important to note", "Let's dive in", "In conclusion", "I hope this helps".

Return ONLY valid JSON (no markdown fences, no extra text) with exactly these 7 string keys:
- scoreboard: One line per active lane with specific numbers and names. Example: "TEAS: 42% overall, English weak. Jobs: 3 hot leads, Sample Clinic follow-up overdue. Ads: Acme CPL $3.20, holding."
- top3: Exactly 3 numbered non-negotiables for today — specific tasks or actions, not categories. Matches the dayFocus.
- timeBlockPlan: Time blocks from the wake time in check-in. Use real clock times. Format: "7:00am–9:00am: TEAS English module + post-assessment"
- projectActions: One specific next action per active project, labeled. Example: "TEAS: Complete English module 3. Jobs: Call Sample Clinic by noon. Acme: Review CPL after $10 more spend."
- doNotTouch: What to skip today and the one-word reason why. Example: "Creative — TEAS not done. New projects — scattered energy."
- blockers: Active blockers or "None" if clear.
- endOfDayTarget: 2–3 bullets. What "winning today" looks like in concrete terms.

Rules:
- Use actual names, numbers, and task text from context. No placeholders.
- Time blocks MUST start from the wake time in the check-in.
- Top 3 MUST reflect the dayFocus (TEAS-heavy / Job-heavy / Creative-heavy / Balanced).
- If data is missing for a lane, say exactly what is missing in one line.`;

async function handleStartDay(
  client: Anthropic,
  checkIn: Record<string, unknown>,
  warRoomContext: string
): Promise<NextResponse> {
  const userMessage = `CHECK-IN + WAR ROOM CONTEXT:

${warRoomContext.slice(0, MAX_CONTEXT_CHARS)}

Generate the briefing JSON now.`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: START_DAY_SYSTEM,
      messages: [{ role: 'user', content: userMessage }],
    });

    const raw = message.content[0];
    if (raw.type !== 'text') {
      return NextResponse.json({ error: 'Unexpected response type from Claude.' }, { status: 500 });
    }

    const parsed = extractJSON<{
      scoreboard: string;
      top3: string;
      timeBlockPlan: string;
      projectActions: string;
      doNotTouch: string;
      blockers: string;
      endOfDayTarget: string;
    }>(raw.text);

    if (!parsed || !parsed.scoreboard || !parsed.top3) {
      return NextResponse.json(
        { error: 'Claude returned invalid JSON. Using rule-based fallback.', raw: raw.text },
        { status: 422 }
      );
    }

    return NextResponse.json({ briefing: parsed });
  } catch (err: unknown) {
    return NextResponse.json({ error: apiError(err) }, { status: 500 });
  }
}

// ─── End-day handler ─────────────────────────────────────────────────────────

const END_DAY_SYSTEM = `You are Roland's end-of-day review — direct, honest, zero fluff. No praise. No softening.

Roland manages: ATI TEAS 7 prep, healthcare job search, Meta ads (Acme), Stranded brand, AE/Blender.

BANNED: "Here's a breakdown", "Based on the information", "It's important to note", "Great job", "Well done", "I hope this helps", "Moving forward".

Write a tight 3-paragraph synthesis:

Paragraph 1 — What actually moved and what didn't. Name specific tasks, leads, or lessons. No softening.
Paragraph 2 — One pattern worth noting: energy drift, avoidance, momentum, or blocking behavior. Be honest.
Paragraph 3 — One concrete first move for tomorrow. Not motivational. Just what to do and why it matters.

Rules:
- Max 150 words total.
- Do not start with "Today" or Roland's name.
- If he got blocked, name the likely cause.
- If he avoided something important, say it directly.
- No praise. No encouragement. Operational only.`;

async function handleEndDay(
  client: Anthropic,
  review: Record<string, unknown>,
  briefingContext: string
): Promise<NextResponse> {
  const reviewText = [
    review.gotDone ? `Got done:\n${review.gotDone}` : null,
    review.gotBlocked ? `Got blocked:\n${review.gotBlocked}` : null,
    review.movedForward ? `Moved forward:\n${review.movedForward}` : null,
    review.gotIgnored ? `Got ignored:\n${review.gotIgnored}` : null,
    review.needsTomorrow ? `Needs tomorrow:\n${review.needsTomorrow}` : null,
    `End energy: ${review.endEnergyLevel ?? 'unknown'}`,
    review.tomorrowTopPriority ? `Tomorrow priority: ${review.tomorrowTopPriority}` : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  const userMessage = `TODAY'S BRIEFING CONTEXT (what was planned):
${(briefingContext || '(no briefing context)').slice(0, 2000)}

---

END OF DAY LOG (what actually happened):
${reviewText}

Write the synthesis now.`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      system: END_DAY_SYSTEM,
      messages: [{ role: 'user', content: userMessage }],
    });

    const raw = message.content[0];
    if (raw.type !== 'text') {
      return NextResponse.json({ error: 'Unexpected response type from Claude.' }, { status: 500 });
    }

    return NextResponse.json({ synthesis: raw.text.trim() });
  } catch (err: unknown) {
    return NextResponse.json({ error: apiError(err) }, { status: 500 });
  }
}

// ─── Error helper ─────────────────────────────────────────────────────────────

function apiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('401') || msg.includes('authentication')) return 'Invalid API key.';
  if (msg.includes('429') || msg.includes('rate')) return 'Rate limit hit — wait a moment.';
  return `Claude API error: ${msg}`;
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const client = getClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Claude API key not configured. Add ANTHROPIC_API_KEY to .env.local.' },
      { status: 503 }
    );
  }

  let body: {
    type?: string;
    checkIn?: Record<string, unknown>;
    warRoomContext?: string;
    review?: Record<string, unknown>;
    briefingContext?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (body.type === 'start-day') {
    if (!body.warRoomContext) {
      return NextResponse.json({ error: 'warRoomContext is required for start-day.' }, { status: 400 });
    }
    return handleStartDay(client, body.checkIn ?? {}, body.warRoomContext);
  }

  if (body.type === 'end-day') {
    if (!body.review) {
      return NextResponse.json({ error: 'review is required for end-day.' }, { status: 400 });
    }
    return handleEndDay(client, body.review, body.briefingContext ?? '');
  }

  return NextResponse.json({ error: 'type must be "start-day" or "end-day".' }, { status: 400 });
}
