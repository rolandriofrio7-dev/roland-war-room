import { NextRequest } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

// GET — returns whether the API key is configured, without exposing it
export async function GET() {
  const configured = !!(process.env.ANTHROPIC_API_KEY?.trim());
  return Response.json({
    configured,
    phase: '3.5B',
    timestamp: new Date().toISOString(),
  });
}

// POST — live connectivity test using a minimal (1-token) call
export async function POST(_req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ status: 'error', error: 'ANTHROPIC_API_KEY not set', latencyMs: 0 });
  }
  const start = Date.now();
  try {
    const client = new Anthropic({ apiKey });
    await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1,
      messages: [{ role: 'user', content: 'hi' }],
    });
    return Response.json({ status: 'ok', latencyMs: Date.now() - start, model: 'claude-haiku-4-5' });
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 120) : 'Unknown error';
    return Response.json({ status: 'error', error: msg, latencyMs: Date.now() - start });
  }
}
