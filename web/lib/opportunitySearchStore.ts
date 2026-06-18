import type { SearchSession } from './opportunitySearchTypes';

const KEY = 'war-room-opportunity-searches-v1';

export function getSearchSessions(): SearchSession[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SearchSession[]; }
  catch { return []; }
}

export function saveSearchSession(s: SearchSession): void {
  const all = getSearchSessions();
  const idx = all.findIndex(x => x.id === s.id);
  if (idx >= 0) all[idx] = s;
  else all.unshift(s);
  localStorage.setItem(KEY, JSON.stringify(all.slice(0, 20)));
}

export function deleteSearchSession(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getSearchSessions().filter(s => s.id !== id)));
}

export function markResultImported(sessionId: string, resultId: string): void {
  const all = getSearchSessions();
  const idx = all.findIndex(s => s.id === sessionId);
  if (idx >= 0 && !all[idx].importedResultIds.includes(resultId)) {
    all[idx].importedResultIds.push(resultId);
    localStorage.setItem(KEY, JSON.stringify(all));
  }
}

export function getLatestSearchSession(): SearchSession | null {
  return getSearchSessions()[0] ?? null;
}

export function buildSearchContext(): string {
  const all = getSearchSessions();
  if (all.length === 0) return '';
  const latest = all[0];
  const total    = latest.results.length;
  const imported = latest.importedResultIds.length;
  const highQ    = latest.results.filter(r => r.leadQuality === 'high');
  const medQ     = latest.results.filter(r => r.leadQuality === 'medium');
  const unimportedHigh = highQ.filter(r => !latest.importedResultIds.includes(r.id));
  const topNames = unimportedHigh.slice(0, 5).map(r =>
    `${r.businessName}${r.rating ? ` ★${r.rating}` : ''}${r.website ? ' (has website)' : ''}`
  );
  return [
    `OPPORTUNITY SEARCHES: ${all.length} session${all.length !== 1 ? 's' : ''} saved | Latest: "${latest.query}" in ${latest.city} (${new Date(latest.timestamp).toLocaleDateString()})`,
    `Results: ${total} total | ${highQ.length} high quality | ${medQ.length} medium | ${imported} imported to prospects`,
    unimportedHigh.length > 0
      ? `Unimported high-quality leads (${unimportedHigh.length}): ${topNames.join(', ')}`
      : 'All high-quality results have been imported.',
    'Note: Google Places data only — Instagram/content quality unknown until manually researched.',
  ].filter(Boolean).join('\n');
}
