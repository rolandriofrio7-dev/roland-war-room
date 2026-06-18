'use client';

import type { AgentId, AgentPanel } from './agentTypes';
import { generateClaudePrompt } from './promptGen';

export interface AskClaudeResult {
  response: string;
  error?: never;
}
export interface AskClaudeError {
  error: string;
  response?: never;
}

export async function askClaude(
  agentId: AgentId,
  question: string,
  panel: AgentPanel
): Promise<AskClaudeResult | AskClaudeError> {
  // Re-use the existing context builder from promptGen by generating the full
  // prompt text, then splitting off the context section server-side format.
  // Alternatively, we pass the full generated text as warRoomContext and let
  // the server build around it with its own system prompt.
  //
  // Approach: build context client-side (reads localStorage), send to server.
  // Server has system prompt + agent instructions; client has data.
  const fullPrompt = generateClaudePrompt(agentId, question, panel);

  // Extract the WAR ROOM CONTEXT block from the generated prompt
  const contextStart = fullPrompt.indexOf('WAR ROOM CONTEXT (from app data):\n');
  const verifiedStart = fullPrompt.indexOf('\nVERIFIED DATA:\n');
  const assumptionsStart = fullPrompt.indexOf('\nASSUMPTIONS:\n');
  const unknownsStart = fullPrompt.indexOf('\nUNKNOWNS (data we don\'t have):\n');
  const dataStatusStart = fullPrompt.indexOf('\nDATA STATUS:');

  const warRoomContext =
    contextStart >= 0 && verifiedStart >= 0
      ? fullPrompt.slice(contextStart + 'WAR ROOM CONTEXT (from app data):\n'.length, verifiedStart).trim()
      : '';

  const verifiedData =
    verifiedStart >= 0 && assumptionsStart >= 0
      ? fullPrompt.slice(verifiedStart + '\nVERIFIED DATA:\n'.length, assumptionsStart).trim()
      : panel.verifiedData;

  const assumptions =
    assumptionsStart >= 0 && unknownsStart >= 0
      ? fullPrompt.slice(assumptionsStart + '\nASSUMPTIONS:\n'.length, unknownsStart).trim()
      : panel.assumptions;

  const unknowns =
    unknownsStart >= 0 && dataStatusStart >= 0
      ? fullPrompt.slice(unknownsStart + '\nUNKNOWNS (data we don\'t have):\n'.length, dataStatusStart).trim()
      : panel.unknowns;

  try {
    const res = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId,
        question,
        warRoomContext,
        verifiedData,
        assumptions,
        unknowns,
        dataQuality: panel.dataQuality,
        confidence: panel.confidence,
      }),
    });

    const data = await res.json();

    if (!res.ok || data.error) {
      return { error: data.error ?? `Server error ${res.status}` };
    }

    return { response: data.response as string };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { error: `Failed to reach the server: ${msg}` };
  }
}
