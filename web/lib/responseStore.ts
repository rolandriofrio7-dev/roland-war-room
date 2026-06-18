'use client';

import { useState, useEffect, useCallback } from 'react';
import type { AgentResponse, ActionItem, ActionItemCategory } from './agentTypes';
import type { Section } from './types';

const KEY = 'war-room-responses-v1';

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

// ─── Action item extraction ─────────────────────────────────────────────────────

export function extractActionItems(text: string): string[] {
  const lines = text.split('\n');
  const items: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.length < 8) continue;

    // Numbered list: 1. or 1)
    let m = line.match(/^\d+[\.\)]\s+(.+)/);
    if (m) { items.push(m[1].replace(/\*\*/g, '').trim()); continue; }

    // Checkbox: [ ] or [x] with optional leading dash
    m = line.match(/^-?\s*\[[ xX]\]\s+(.+)/);
    if (m) { items.push(m[1].trim()); continue; }

    // Bold numbered: **1.** or **1)**
    m = line.match(/^\*\*\d+[\.\)]\*\*\s*(.+)/);
    if (m) { items.push(m[1].replace(/\*\*/g, '').trim()); continue; }

    // Bullet: - or * or • (min 10 chars to skip section headers)
    m = line.match(/^[-*•]\s+(.+)/);
    if (m && m[1].length >= 10) {
      items.push(m[1].replace(/\*\*/g, '').trim());
    }
  }

  return Array.from(new Set(items.filter(Boolean)));
}

// ─── Category → dashboard section map ──────────────────────────────────────────

export const CATEGORY_SECTION: Record<ActionItemCategory, Section> = {
  'Today': 'top3',
  'TEAS': 'teas',
  'Job Search': 'jobs',
  'Client': 'clients',
  'Ads': 'ads',
  'Stranded': 'stranded',
  'Creative': 'creative',
  'Blocker': 'blockers',
  'Waiting On': 'waiting',
};

export const ALL_CATEGORIES: ActionItemCategory[] = [
  'Today', 'Client', 'Ads', 'TEAS', 'Job Search', 'Creative', 'Stranded', 'Blocker', 'Waiting On',
];

export function suggestCategory(text: string): ActionItemCategory {
  const l = text.toLowerCase();
  if (/acme|campaign|cpl|roas|cpc|cpm|meta\s+ads?|ad\s+set|creative\s+test|postscript|klaviyo/.test(l)) return 'Ads';
  if (/\bteas\b|ati\s+teas|module\s+\d|reading\s+comp|science\s+review|math\s+review|assessment|nursingcas/.test(l)) return 'TEAS';
  if (/\bjob\b|indeed|inovi|interview|resume|linkedin|application|apply\s+to|cover\s+letter/.test(l)) return 'Job Search';
  if (/backrooms|after\s*effects|\bae\b|blender|\bedit\b|short.?form\s+video|film|export\s+(reel|video|clip)/.test(l)) return 'Creative';
  if (/stranded\s+brand|stranded\s+drop|stranded\s+content/.test(l)) return 'Stranded';
  if (/\bblocker\b|deadline\s+risk|blocking\s+revenue|stuck\s+on|critical\s+issue/.test(l)) return 'Blocker';
  if (/waiting\s+on|waiting\s+for|pending\s+confirm|ask\s+(them|client)/.test(l)) return 'Waiting On';
  if (/prospect|outreach|rio\s+lead|local\s+search|follow.?up|contact\s+business|research\s+business|import.*prospect/.test(l)) return 'Client';
  if (/client|ahmed|brand\s+update|proposal|campaign\s+update|follow.?up.*brand/.test(l)) return 'Client';
  return 'Today';
}

export function extractResponseTasks(responseText: string, commandType?: string): Array<{ text: string; category: ActionItemCategory }> {
  const lines = responseText.split('\n');
  const results: Array<{ text: string; category: ActionItemCategory }> = [];
  const seen = new Set<string>();
  let currentCategory: ActionItemCategory = 'Today';

  const add = (text: string, cat?: ActionItemCategory) => {
    const clean = text.replace(/\*\*/g, '').replace(/\[.*?\]/g, '').trim();
    if (clean.length < 8 || seen.has(clean)) return;
    // Skip pure stats lines like "Prospects: 5 total | 2 active"
    if (/^\w[\w\s]+:\s*\d+\s+(total|active|done)/.test(clean)) return;
    // Skip section header lines
    if (/^(agency pipeline|local leads|revenue blockers|no follow.?up|outreach ready|hot prospects|ad check|ad tasks|latest search|high.quality leads|follow.ups due):/i.test(clean)) return;
    seen.add(clean);
    results.push({ text: clean, category: cat ?? (suggestCategory(clean) || currentCategory) });
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const lower = line.toLowerCase();

    // Detect section context for category auto-assign
    if (/^(agency pipeline|no follow.?up|revenue blockers|prospects to contact|outreach ready):/i.test(line)) {
      currentCategory = 'Client';
    } else if (/^(local leads|follow.?ups due|hot prospects):/i.test(line)) {
      currentCategory = 'Client';
    } else if (/^(ad check|ad tasks):/i.test(line)) {
      currentCategory = 'Ads';
    }

    // "next:" / "move:" section content → actionable
    const nextMatch = line.match(/^(next|move):\s*(.+)/i);
    if (nextMatch && nextMatch[2].length > 8) {
      const t = nextMatch[2].trim();
      // Skip generic "Review each section" or "Open /rio" lines unless they have specifics
      if (!/review each section|open \/rio to action|open dashboard/i.test(t)) {
        add(t);
      }
      continue;
    }

    // "Ready to contact: A, B, C" → "Contact A", "Contact B"
    if (/^ready to contact:/i.test(line)) {
      const names = line.replace(/^ready to contact:\s*/i, '').split(',')
        .map(n => n.replace(/\(.*?\)/g, '').replace(/—.*/g, '').trim()).filter(n => n.length > 1);
      names.forEach(n => add(`Contact ${n}`, 'Client'));
      continue;
    }

    // "Follow-ups due: A (due date), B" → "Follow up with A"
    if (/^follow.?ups? due:/i.test(line)) {
      const names = line.replace(/^follow.?ups? due:\s*/i, '').split(',')
        .map(n => n.replace(/\(.*?\)/g, '').replace(/—.*/g, '').trim()).filter(n => n.length > 1);
      names.forEach(n => add(`Follow up with ${n}`, 'Client'));
      continue;
    }

    // Numbered item: "1. Research Business X [source]"
    let m = line.match(/^\d+[\.\)]\s+(.+)/);
    if (m) { add(m[1]); continue; }

    // Inline indented bullet: "   • Business A — check IG" style
    m = line.match(/^\s+[•\-\*]\s+(.+)/);
    if (m) {
      const raw2 = m[1].replace(/\*\*/g, '').trim();
      // "Business A — contact now" → "Contact Business A"
      if (/—\s*(contact|outreach|call|send|email)/i.test(raw2)) {
        add(`Contact ${raw2.split('—')[0].trim()}`, 'Client');
      } else if (/—\s*(check|research|review|import)/i.test(raw2)) {
        add(`Research ${raw2.split('—')[0].trim()}`, 'Client');
      } else if (raw2.length >= 8) {
        add(raw2);
      }
      continue;
    }

    // Top-level bullet: "• Business A — due 2026-06-10"
    m = line.match(/^[•\-\*]\s+(.+)/);
    if (m) {
      const raw2 = m[1].replace(/\*\*/g, '').trim();
      if (/—\s*(contact|outreach|call|send|email)/i.test(raw2)) {
        add(`Contact ${raw2.split('—')[0].trim()}`, 'Client');
      } else if (/—\s*(check|research|review|import)/i.test(raw2)) {
        add(`Research ${raw2.split('—')[0].trim()}`, 'Client');
      } else if (raw2.length >= 10 && !/^\w+:\s*\d+/.test(raw2)) {
        add(raw2);
      }
    }
  }

  // For batch responses: inject generic task if nothing extracted
  if (results.length === 0 && commandType === 'batch') {
    results.push({ text: 'Review Jarvis batch response and take action', category: 'Today' });
  }

  return results;
}

export function addResponseTasksToBoard(
  tasks: Array<{ text: string; category: ActionItemCategory; priority: 'high' | 'medium' | 'low' }>,
  responseId: string,
  responseLabel: string,
  linkedClientId?: string,
  linkedProspectId?: string
): { added: number; taskIds: string[]; duplicateCount: number } {
  try {
    const existing: Array<Record<string, unknown>> = readLS<Array<Record<string, unknown>>>('war-room-v1') ?? [];
    const newTasks: Array<Record<string, unknown>> = [];
    let duplicateCount = 0;
    const taskIds: string[] = [];

    for (const task of tasks) {
      if (!task.text.trim()) continue;
      const isDuplicate = existing.some(
        t => t['sourceId'] === responseId && (t['text'] as string)?.trim() === task.text.trim()
      );
      if (isDuplicate) { duplicateCount++; continue; }
      const id = uid();
      taskIds.push(id);
      newTasks.push({
        id,
        text: task.text.trim(),
        section: CATEGORY_SECTION[task.category],
        done: false,
        priority: task.priority,
        dueDate: 'today',
        createdAt: new Date().toISOString(),
        sourceType: 'ai-response',
        sourceId: responseId,
        sourceLabel: responseLabel,
        ...(linkedClientId ? { linkedClientId } : {}),
        ...(linkedProspectId ? { linkedProspectId } : {}),
      });
    }

    localStorage.setItem('war-room-v1', JSON.stringify([...existing, ...newTasks]));
    return { added: newTasks.length, taskIds, duplicateCount };
  } catch {
    return { added: 0, taskIds: [], duplicateCount: 0 };
  }
}

// ─── Hook ──────────────────────────────────────────────────────────────────────

export function useResponses() {
  const [responses, setResponses] = useState<AgentResponse[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setResponses(readLS<AgentResponse[]>(KEY) ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(responses));
  }, [responses, loaded]);

  const saveResponse = useCallback((r: AgentResponse) => {
    setResponses((prev) => [r, ...prev]);
  }, []);

  const updateResponse = useCallback((id: string, patch: Partial<AgentResponse>) => {
    setResponses((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r
      )
    );
  }, []);

  const deleteResponse = useCallback((id: string) => {
    setResponses((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const addToTaskBoard = useCallback((items: ActionItem[]): number => {
    try {
      const existing: any[] = readLS<any[]>('war-room-v1') ?? [];
      const newTasks = items
        .filter((item) => item.text.trim())
        .map((item) => ({
          id: uid(),
          text: item.text.trim(),
          section: CATEGORY_SECTION[item.category] as Section,
          done: false,
          priority: 'medium' as const,
          dueDate: 'today' as const,
          createdAt: new Date().toISOString(),
        }));
      localStorage.setItem('war-room-v1', JSON.stringify([...existing, ...newTasks]));
      return newTasks.length;
    } catch {
      return 0;
    }
  }, []);

  return { responses, loaded, saveResponse, updateResponse, deleteResponse, addToTaskBoard };
}
