// Pure localStorage functions — no React hooks — safe to call from anywhere client-side

import type { ActivityEntry, ActivityType, ActivitySource } from './activityTypes';

const KEY = 'war-room-activity-v1';
const MAX = 200;

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function logActivity(
  type: ActivityType,
  summary: string,
  source: ActivitySource = 'system',
  meta?: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: ActivityEntry = { id: uid(), timestamp: new Date().toISOString(), type, summary, source, meta };
    const existing = getActivity();
    const next = [entry, ...existing].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}

export function getActivity(): ActivityEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearActivity(): void {
  if (typeof window === 'undefined') return;
  try { localStorage.removeItem(KEY); } catch {}
}

// ─── Backup timestamp helpers ─────────────────────────────────────────────────

export const EXPORT_KEY  = 'war-room-last-export-at';
export const IMPORT_KEY  = 'war-room-last-import-at';

export function markExport(): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(EXPORT_KEY, new Date().toISOString()); } catch {}
}

export function markImport(): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(IMPORT_KEY, new Date().toISOString()); } catch {}
}

export function getLastExport(): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(EXPORT_KEY); } catch { return null; }
}

export function getLastImport(): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(IMPORT_KEY); } catch { return null; }
}

// Returns true if last export was more than `hoursAgo` hours ago (or never)
export function exportIsStale(hoursAgo = 48): boolean {
  const ts = getLastExport();
  if (!ts) return true;
  const diff = (Date.now() - new Date(ts).getTime()) / (1000 * 3600);
  return diff > hoursAgo;
}
