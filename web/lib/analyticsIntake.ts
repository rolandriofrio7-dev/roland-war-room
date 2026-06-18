// Analytics Intake — localStorage read/write helpers

import type { IntakeSession } from './analyticsTypes';

const INTAKE_KEY = 'war-room-analytics-intake-v1';

function readLS<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch { return null; }
}

export function getIntakeSessions(): IntakeSession[] {
  return readLS<IntakeSession[]>(INTAKE_KEY) ?? [];
}

export function saveIntakeSession(session: IntakeSession): void {
  const sessions = getIntakeSessions();
  const idx = sessions.findIndex(s => s.id === session.id);
  if (idx >= 0) {
    sessions[idx] = { ...session, updatedAt: new Date().toISOString() };
  } else {
    sessions.unshift({ ...session, updatedAt: new Date().toISOString() });
  }
  // Keep 50 sessions max
  try { localStorage.setItem(INTAKE_KEY, JSON.stringify(sessions.slice(0, 50))); } catch {}
}

export function deleteIntakeSession(id: string): void {
  const sessions = getIntakeSessions().filter(s => s.id !== id);
  try { localStorage.setItem(INTAKE_KEY, JSON.stringify(sessions)); } catch {}
}

export function getSessionsForClient(clientId: string): IntakeSession[] {
  return getIntakeSessions().filter(s => s.clientId === clientId);
}

export function getLatestIntakeContext(limit = 2): string {
  const sessions = getIntakeSessions().filter(s => s.status !== 'archived').slice(0, limit);
  if (sessions.length === 0) return '';
  const lines = [`ANALYTICS INTAKE SESSIONS (${sessions.length} recent):`];
  sessions.forEach(s => {
    const ts = new Date(s.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
    const m = s.parsedMetrics;
    const verdict = s.diagnoses[0]?.label ?? 'No diagnosis';
    const spend = m.spend ? `$${m.spend}` : '?';
    const leads = m.leads ?? m.smsSignups;
    const cpl = m.cpl ? `$${m.cpl.toFixed(2)} CPL` : '';
    lines.push(`  [${ts}] ${s.platform.toUpperCase()}${s.clientName ? ` · ${s.clientName}` : ''}`);
    if (m.campaignName) lines.push(`  Campaign: ${m.campaignName}`);
    lines.push(`  Spend: ${spend} | ${leads != null ? `Conversions: ${leads}` : 'No conversions'} | ${cpl || 'No CPL'}`);
    lines.push(`  Verdict: ${verdict}`);
    const pendingTasks = s.suggestedTasks.filter(t => t.selected).length;
    if (pendingTasks > 0) lines.push(`  Tasks suggested: ${pendingTasks}`);
  });
  return lines.join('\n');
}
