// Daily optimization memory — pure localStorage analysis, no React hooks.
// Reads across logs and task history to surface patterns.

export interface DailyInsight {
  type: 'stale-task' | 'recurring-blocker' | 'ignored-project' | 'overdue-followup' | 'teas-gap' | 'ad-check';
  priority: 'high' | 'medium';
  message: string;
}

function readLS<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}

export function buildDailyInsights(): DailyInsight[] {
  const insights: DailyInsight[] = [];

  try {
    const logs = readLS<Array<{
      date: string;
      endOfDayReview?: {
        gotDone?: string; gotBlocked?: string; gotIgnored?: string; needsTomorrow?: string;
      };
      notes?: string;
    }>>('war-room-daily-logs-v1') ?? [];

    // ── Tasks pushed forward multiple days ──
    const pushedCounts: Record<string, number> = {};
    for (const log of logs.slice(0, 5)) {
      const needs = log.endOfDayReview?.needsTomorrow ?? '';
      needs.split('\n').map(s => s.trim()).filter(Boolean).forEach(line => {
        const key = line.toLowerCase().slice(0, 50);
        pushedCounts[key] = (pushedCounts[key] ?? 0) + 1;
      });
    }
    const stale = Object.entries(pushedCounts).filter(([, c]) => c >= 2).map(([k]) => k);
    if (stale.length > 0) {
      insights.push({
        type: 'stale-task',
        priority: 'high',
        message: `${stale.length} task(s) pushed forward ${stale[0] ? `— "${stale[0].slice(0, 40)}"` : ''}. These keep rolling. Address or drop.`,
      });
    }

    // ── Recurring blockers ──
    const blockerCounts: Record<string, number> = {};
    for (const log of logs.slice(0, 5)) {
      const blocked = log.endOfDayReview?.gotBlocked ?? '';
      blocked.split('\n').map(s => s.trim()).filter(Boolean).forEach(line => {
        const key = line.toLowerCase().slice(0, 50);
        blockerCounts[key] = (blockerCounts[key] ?? 0) + 1;
      });
    }
    const recurring = Object.entries(blockerCounts).filter(([, c]) => c >= 2).map(([k]) => k);
    if (recurring.length > 0) {
      insights.push({
        type: 'recurring-blocker',
        priority: 'high',
        message: `Blocker recurring across ${recurring.length > 1 ? `${recurring.length} items` : 'recent logs'}: "${recurring[0].slice(0, 40)}". Needs a resolution move, not another rollover.`,
      });
    }

    // ── Repeatedly ignored items ──
    const ignoredCounts: Record<string, number> = {};
    for (const log of logs.slice(0, 4)) {
      const ignored = log.endOfDayReview?.gotIgnored ?? '';
      ignored.split('\n').map(s => s.trim()).filter(Boolean).forEach(line => {
        const key = line.toLowerCase().slice(0, 50);
        ignoredCounts[key] = (ignoredCounts[key] ?? 0) + 1;
      });
    }
    const repeated = Object.entries(ignoredCounts).filter(([, c]) => c >= 2).map(([k]) => k);
    if (repeated.length > 0) {
      insights.push({
        type: 'ignored-project',
        priority: 'medium',
        message: `"${repeated[0].slice(0, 40)}" ignored ${repeated.length > 1 ? `and ${repeated.length - 1} other(s)` : ''} across multiple days. Either schedule it or remove it.`,
      });
    }

    // ── TEAS not mentioned in recent logs ──
    const teas = readLS<{ lessons?: Array<{ status: string }> }>('war-room-teas-v1');
    if (teas?.lessons?.length && logs.length >= 2) {
      const recentMentionsTEAS = logs.slice(0, 3).some(log => {
        const done = (log.endOfDayReview?.gotDone ?? '').toLowerCase();
        const notes = (log.notes ?? '').toLowerCase();
        return done.includes('teas') || done.includes('study') || done.includes('lesson') ||
               notes.includes('teas') || notes.includes('study');
      });
      const notStarted = teas.lessons.filter(l => l.status === 'not-started').length;
      if (!recentMentionsTEAS && notStarted > 0) {
        insights.push({
          type: 'teas-gap',
          priority: 'high',
          message: `TEAS not logged in recent sessions. ${notStarted} lessons untouched. This is your top priority — it can't keep slipping.`,
        });
      }
    }
  } catch {}

  try {
    // ── Overdue job follow-ups ──
    const jobs = readLS<Array<{
      isHotLead?: boolean; nextFollowUp?: string; status: string; role: string; company: string;
    }>>('war-room-jobs-v1') ?? [];
    const now = new Date();
    const overdue = jobs.filter(j => {
      if (!j.nextFollowUp) return false;
      if (j.status === 'Rejected' || j.status === 'Accepted') return false;
      try { return new Date(j.nextFollowUp) < now; } catch { return false; }
    });
    if (overdue.length > 0) {
      insights.push({
        type: 'overdue-followup',
        priority: 'high',
        message: `${overdue.length} overdue follow-up${overdue.length > 1 ? 's' : ''}: ${overdue.slice(0, 3).map(j => `${j.role} @ ${j.company}`).join(', ')}`,
      });
    }
  } catch {}

  try {
    // ── Ads needing check ──
    const ads = readLS<Array<{ campaignName?: string; clientName?: string; recommendation?: string; spend?: number }>>('war-room-ads-v1') ?? [];
    const needsReview = ads.filter(c => c.recommendation === 'Review' || c.recommendation === 'TBD' || (!c.recommendation && (c.spend ?? 0) > 0));
    if (needsReview.length > 0) {
      insights.push({
        type: 'ad-check',
        priority: 'medium',
        message: `${needsReview.length} campaign${needsReview.length > 1 ? 's' : ''} need a 24-hour review: ${needsReview.slice(0, 2).map(c => c.campaignName ?? c.clientName).join(', ')}`,
      });
    }
  } catch {}

  return insights;
}

// ─── AI Responses memory helpers ─────────────────────────────────────────────

export function buildRecentAIResponses(limit = 3): string {
  try {
    const responses = readLS<Array<{
      agentName: string; question: string; response: string;
      status: string; createdAt: string;
      actionItems?: Array<{ text: string; done: boolean }>;
    }>>('war-room-responses-v1') ?? [];
    if (responses.length === 0) return '';
    const lines = [`RECENT AI RESPONSES (${Math.min(responses.length, limit)} of ${responses.length}):`];
    responses.slice(0, limit).forEach(r => {
      const ts = new Date(r.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
      lines.push(`  [${r.agentName ?? 'Agent'} — ${ts}] Q: "${r.question.slice(0, 70)}"`);
      lines.push(`  Response: ${r.response.slice(0, 250)}${r.response.length > 250 ? '…' : ''}`);
      const openItems = (r.actionItems ?? []).filter(a => !a.done);
      if (openItems.length > 0) lines.push(`  Open action items: ${openItems.slice(0, 3).map(a => a.text).join(' / ')}`);
      lines.push('');
    });
    return lines.join('\n').trim();
  } catch { return ''; }
}

export function buildUnresolvedActionItems(): string {
  try {
    const responses = readLS<Array<{
      agentName: string; question: string; status: string; createdAt: string;
      actionItems?: Array<{ text: string; done: boolean; category?: string }>;
    }>>('war-room-responses-v1') ?? [];
    const items: Array<{ agent: string; text: string; category: string; daysAgo: number }> = [];
    for (const r of responses.filter(r => r.status !== 'Archived').slice(0, 15)) {
      for (const a of (r.actionItems ?? []).filter(a => !a.done)) {
        const daysAgo = Math.floor((Date.now() - new Date(r.createdAt).getTime()) / 86400000);
        items.push({ agent: r.agentName ?? 'Agent', text: a.text, category: a.category ?? 'General', daysAgo });
      }
    }
    if (items.length === 0) return '';
    const lines = [`UNRESOLVED AI ACTION ITEMS (${items.length}):`];
    items.slice(0, 8).forEach(item => {
      lines.push(`  - [${item.agent}/${item.category}] ${item.text}${item.daysAgo > 0 ? ` (${item.daysAgo}d ago)` : ''}`);
    });
    return lines.join('\n');
  } catch { return ''; }
}

export function buildActiveJarvisContext(): string {
  try {
    const active = readLS<{
      commandText: string; commandType: string; screenResponse: string;
      agentId?: string; agentName?: string; timestamp: string; source: string;
    }>('war-room-active-jarvis-response');
    if (!active?.screenResponse) return '';
    const ts = new Date(active.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const lines = ['LAST ACTIVE JARVIS RESPONSE:'];
    lines.push(`  Command: "${active.commandText.slice(0, 80)}"`);
    if (active.agentName) lines.push(`  Agent: ${active.agentName}`);
    lines.push(`  At: ${ts} (${active.source})`);
    lines.push(`  Response: ${active.screenResponse.slice(0, 350)}${active.screenResponse.length > 350 ? '…' : ''}`);
    return lines.join('\n');
  } catch { return ''; }
}

export interface ContextMemoryStatus {
  aiResponsesCount: number;
  jarvisHistoryCount: number;
  hasActiveResponse: boolean;
  unresolvedActionItemsCount: number;
}

export function buildContextMemoryStatus(): ContextMemoryStatus {
  const aiResponses = readLS<unknown[]>('war-room-responses-v1') ?? [];
  const jarvisHistory = readLS<unknown[]>('war-room-voice-v1') ?? [];
  const active = readLS<{ screenResponse?: string }>('war-room-active-jarvis-response');
  const responses = readLS<Array<{
    status: string; actionItems?: Array<{ done: boolean }>;
  }>>('war-room-responses-v1') ?? [];
  let unresolvedActionItemsCount = 0;
  responses.filter(r => r.status !== 'Archived').forEach(r => {
    unresolvedActionItemsCount += (r.actionItems ?? []).filter(a => !a.done).length;
  });
  return {
    aiResponsesCount: aiResponses.length,
    jarvisHistoryCount: jarvisHistory.length,
    hasActiveResponse: !!(active?.screenResponse),
    unresolvedActionItemsCount,
  };
}

export function buildLast3LogsSummary(): string {
  try {
    const logs = readLS<Array<{
      date: string; dayStarted: boolean; dayEnded: boolean;
      endOfDayReview?: { gotDone?: string; gotBlocked?: string; gotIgnored?: string; needsTomorrow?: string };
      briefing?: { scoreboard?: string };
    }>>('war-room-daily-logs-v1') ?? [];
    if (logs.length === 0) return '';
    const lines: string[] = ['LAST 3 LOGS:'];
    for (const log of logs.slice(0, 3)) {
      const parts: string[] = [`  ${log.date}: `];
      if (!log.dayStarted) { parts.push('not started'); }
      else if (!log.dayEnded) { parts.push('in progress'); }
      else {
        const done = log.endOfDayReview?.gotDone ?? '';
        const needs = log.endOfDayReview?.needsTomorrow ?? '';
        const blocked = log.endOfDayReview?.gotBlocked ?? '';
        if (done) parts.push(`Done — ${done.split('\n')[0].slice(0, 60)}`);
        if (blocked) parts.push(`Blocked — ${blocked.split('\n')[0].slice(0, 40)}`);
        if (needs) parts.push(`Rolled over — ${needs.split('\n')[0].slice(0, 40)}`);
      }
      lines.push(parts.join(''));
    }
    return lines.join('\n');
  } catch { return ''; }
}
