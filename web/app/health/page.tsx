'use client';

import { useState, useEffect, useCallback } from 'react';
import { exportAll, ALL_KEYS } from '@/components/DataControls';
import { getActivity, clearActivity, getLastExport, getLastImport, markExport, logActivity } from '@/lib/activityLog';
import type { ActivityEntry } from '@/lib/activityTypes';
import type { VoiceEntry } from '@/lib/voiceTypes';
import ErrorBoundary from '@/components/ErrorBoundary';
import { buildContextMemoryStatus, type ContextMemoryStatus } from '@/lib/dailyMemory';
import { getUnifiedScoredLeads } from '@/lib/rioLeadScoring';
import { getKnowledge } from '@/lib/knowledgeStore';
import { getAdsStructureStats, getLinkedCampaignStats, getIgnoredUpdateStats } from '@/lib/adsCampaignStore';

const APP_PHASE = '3.6C';

const KEY_META: Record<string, { label: string; section?: string; storageKey?: string }> = {
  'war-room-v1':              { label: 'Tasks',           section: 'Dashboard',   storageKey: 'war-room-v1' },
  'war-room-clients-v1':      { label: 'Clients',          section: 'Clients',     storageKey: 'war-room-clients-v1' },
  'war-room-jobs-v1':         { label: 'Job Applications', section: 'Job Search',  storageKey: 'war-room-jobs-v1' },
  'war-room-ads-v1':          { label: 'Ad Campaigns',     section: 'Ads Analytics', storageKey: 'war-room-ads-v1' },
  'war-room-teas-v1':         { label: 'TEAS Data',        section: 'ATI TEAS',    storageKey: 'war-room-teas-v1' },
  'war-room-agents-v1':       { label: 'Agent Panels',     section: 'Agent Team',  storageKey: 'war-room-agents-v1' },
  'war-room-responses-v1':    { label: 'AI Responses',     section: 'AI Responses', storageKey: 'war-room-responses-v1' },
  'war-room-daily-logs-v1':   { label: 'Daily Logs',       section: 'Daily Logs',  storageKey: 'war-room-daily-logs-v1' },
  'war-room-voice-v1':        { label: 'Jarvis History',   section: 'Jarvis',      storageKey: 'war-room-voice-v1' },
  'war-room-voice-settings-v1':       { label: 'Voice Settings',        section: 'Jarvis' },
  'war-room-active-jarvis-response':  { label: 'Active Jarvis Response', section: 'Jarvis' },
  'war-room-last-ai-response':        { label: 'Last AI Response (text)', section: 'Jarvis' },
  'war-room-activity-v1':             { label: 'Activity Log',            section: 'System' },
  'war-room-analytics-intake-v1':     { label: 'Analytics Intake',        section: 'Intake' },
  'war-room-prospects-v1':            { label: 'Prospects',               section: 'RIO Agency' },
  'war-room-opportunities-v1':        { label: 'Opportunities',           section: 'RIO Agency' },
  'war-room-opportunity-searches-v1': { label: 'Local Search Sessions',   section: 'RIO Agency' },
  'war-room-rio-intakes-v1':          { label: 'RIO Lead Intakes',         section: 'RIO Agency' },
  'war-room-knowledge-v1':            { label: 'Knowledge Base',           section: 'Knowledge' },
  'war-room-ads-structure-v1':        { label: 'Ad Sets & Creatives',      section: 'Ads Analytics' },
  'war-room-ads-updates-v1':          { label: 'Metric Updates',            section: 'Ads Analytics' },
};

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function countItems(val: unknown): number {
  if (Array.isArray(val)) return val.length;
  if (val && typeof val === 'object') {
    const v = val as Record<string, unknown>;
    for (const k of ['lessons', 'flashcards', 'studyTasks', 'units']) {
      if (Array.isArray(v[k])) return (v[k] as unknown[]).length;
    }
    return 1;
  }
  return 0;
}
function fmtTs(ts: string | null): string {
  if (!ts) return 'Never';
  const d = new Date(ts);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Data inventory ───────────────────────────────────────────────────────────
interface StoreInfo {
  key: string;
  label: string;
  present: boolean;
  rawSize: number;
  count: number;
  extra?: string;
}

function readStoreInfo(): StoreInfo[] {
  return ALL_KEYS.map((k) => {
    const raw = localStorage.getItem(k);
    const present = raw !== null;
    const rawSize = raw ? raw.length : 0;
    let val: unknown = null;
    try { if (raw) val = JSON.parse(raw); } catch {}
    const count = present ? countItems(val) : 0;
    let extra = '';
    if (k === 'war-room-v1' && Array.isArray(val)) {
      const tasks = val as Array<{ done?: boolean }>;
      const open = tasks.filter(t => !t.done).length;
      extra = `${open} open / ${tasks.length - open} done`;
    }
    if (k === 'war-room-daily-logs-v1' && Array.isArray(val)) {
      const logs = val as Array<{ dayEnded?: boolean; isImportant?: boolean }>;
      const reviewed = logs.filter(l => l.dayEnded).length;
      const imp = logs.filter(l => l.isImportant).length;
      extra = `${reviewed} reviewed · ${imp} important`;
    }
    if (k === 'war-room-responses-v1' && Array.isArray(val)) {
      const resp = val as Array<{ status?: string; addedTaskIds?: string[] }>;
      const fresh = resp.filter(r => r.status === 'New').length;
      const unactioned = resp.filter(r => r.status === 'New' || r.status === 'In Progress').length;
      const tasksExtracted = resp.reduce((s, r) => s + (r.addedTaskIds?.length ?? 0), 0);
      const parts: string[] = [];
      if (fresh > 0) parts.push(`${fresh} new`);
      if (unactioned > 0) parts.push(`${unactioned} unactioned`);
      if (tasksExtracted > 0) parts.push(`${tasksExtracted} tasks extracted`);
      if (parts.length > 0) extra = parts.join(' · ');
    }
    if (k === 'war-room-voice-v1' && Array.isArray(val)) {
      const entries = val as VoiceEntry[];
      const failed = entries.filter(e => !e.success).length;
      const changed = entries.filter(e => e.changedData).length;
      extra = `${failed} failed · ${changed} data changes`;
    }
    return { key: k, label: KEY_META[k]?.label ?? k, present, rawSize, count, extra };
  });
}

// ─── Jarvis audit stats ───────────────────────────────────────────────────────
interface JarvisStats {
  total: number;
  failed: number;
  changedData: number;
  usedApi: number;
  requiredConfirmation: number;
  recent: VoiceEntry[];
  failedRecent: VoiceEntry[];
  dataChanges: VoiceEntry[];
}

function readJarvisStats(): JarvisStats {
  try {
    const raw = localStorage.getItem('war-room-voice-v1');
    if (!raw) return { total: 0, failed: 0, changedData: 0, usedApi: 0, requiredConfirmation: 0, recent: [], failedRecent: [], dataChanges: [] };
    const entries: VoiceEntry[] = JSON.parse(raw);
    return {
      total: entries.length,
      failed: entries.filter(e => !e.success).length,
      changedData: entries.filter(e => e.changedData).length,
      usedApi: entries.filter(e => e.usedApi).length,
      requiredConfirmation: entries.filter(e => e.requiredConfirmation).length,
      recent: entries.slice(0, 5),
      failedRecent: entries.filter(e => !e.success).slice(0, 3),
      dataChanges: entries.filter(e => e.changedData).slice(0, 5),
    };
  } catch {
    return { total: 0, failed: 0, changedData: 0, usedApi: 0, requiredConfirmation: 0, recent: [], failedRecent: [], dataChanges: [] };
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHead({ label, right }: { label: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <div className="card-label mb-0">{label}</div>
      {right}
    </div>
  );
}

function StatCell({ label, value, color = 'text-slate-200', sub }: { label: string; value: string | number; color?: string; sub?: string }) {
  return (
    <div className="data-cell">
      <div className="data-cell-label text-slate-600">{label}</div>
      <div className={`data-cell-value ${color}`}>{value}</div>
      {sub && <div className="data-cell-sub">{sub}</div>}
    </div>
  );
}

function ConfirmButton({
  label, confirmLabel, onConfirm, danger = false,
}: { label: string; confirmLabel?: string; onConfirm: () => void; danger?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(t);
  }, [confirming]);
  return (
    <button
      onClick={() => { if (confirming) { onConfirm(); setConfirming(false); } else setConfirming(true); }}
      className={`text-xs px-3 py-1.5 rounded border transition-all ${
        confirming
          ? danger
            ? 'text-red-300 border-red-700/60 bg-red-950/25'
            : 'text-yellow-400 border-yellow-700/50 bg-yellow-950/20'
          : danger
            ? 'text-red-500 border-red-900/40 hover:bg-red-950/20'
            : 'text-slate-500 border-slate-700/50 hover:text-slate-300'
      }`}
    >
      {confirming ? (confirmLabel ?? `Confirm: ${label}`) : label}
    </button>
  );
}

function JarvisEntryRow({ entry }: { entry: VoiceEntry }) {
  return (
    <div className="px-3 py-2.5 rounded-lg" style={{ background: '#080d18', border: '1px solid rgba(15,24,40,0.8)' }}>
      <div className="flex items-center gap-2 mb-1">
        <span className={`text-[9px] font-mono ${entry.success ? 'text-green-600' : 'text-red-500'}`}>
          {entry.success ? '✓' : '✕'}
        </span>
        <span className="text-[10px] font-mono text-slate-600">{entry.commandType}</span>
        {entry.changedData && <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/40 px-1 rounded">data</span>}
        {entry.usedApi && <span className="text-[9px] font-mono text-purple-700 border border-purple-900/40 px-1 rounded">api</span>}
        {entry.requiredConfirmation && <span className="text-[9px] font-mono text-yellow-700 border border-yellow-900/40 px-1 rounded">confirm</span>}
        <span className="text-[9px] text-slate-700 ml-auto">{timeAgo(entry.timestamp)}</span>
      </div>
      <p className="text-[11px] text-slate-500 truncate">{entry.utterance}</p>
    </div>
  );
}

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  const typeColor: Record<string, string> = {
    export: 'text-green-600', 'import-merge': 'text-cyan-600', 'import-replace': 'text-yellow-600',
    'data-clear': 'text-red-500', 'data-reset': 'text-red-600',
    'api-call': 'text-purple-600', 'api-error': 'text-red-500',
    'jarvis-data-change': 'text-cyan-700', 'jarvis-api': 'text-purple-700',
  };
  return (
    <div className="flex items-start gap-3 py-2.5" style={{ borderBottom: '1px solid rgba(15,24,40,0.8)' }}>
      <div className="timeline-dot mt-1" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className={`text-[9px] font-mono uppercase ${typeColor[entry.type] ?? 'text-slate-600'}`}>{entry.type}</span>
          <span className="text-[9px] text-slate-700">{timeAgo(entry.timestamp)}</span>
          <span className="text-[9px] font-mono text-slate-800 border border-slate-800/60 px-1 rounded">{entry.source}</span>
        </div>
        <p className="text-xs text-slate-500 truncate">{entry.summary}</p>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function SystemHealthPage() {
  const [stores, setStores] = useState<StoreInfo[]>([]);
  const [jarvis, setJarvis] = useState<JarvisStats>({ total: 0, failed: 0, changedData: 0, usedApi: 0, requiredConfirmation: 0, recent: [], failedRecent: [], dataChanges: [] });
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [apiStatus, setApiStatus] = useState<{ configured: boolean } | null>(null);
  const [placesApiStatus, setPlacesApiStatus] = useState<{ configured: boolean } | null>(null);
  const [apiTestResult, setApiTestResult] = useState<{ status: string; latencyMs: number; error?: string } | null>(null);
  const [testingApi, setTestingApi] = useState(false);
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [lastImport, setLastImport] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [clearConfirms, setClearConfirms] = useState<Record<string, boolean>>({});
  const [copyDone, setCopyDone] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'jarvis' | 'activity' | 'recovery'>('overview');
  const [contextMemory, setContextMemory] = useState<ContextMemoryStatus | null>(null);
  const [priorityStats, setPriorityStats] = useState<{ total: number; hot: number; warm: number; cold: number; noAction: number; overdue: number } | null>(null);
  const [knowledgeStats, setKnowledgeStats] = useState<{ total: number; verified: number; playbook: number; needsReview: number; outdated: number; lastReviewed: string } | null>(null);
  const [adsStructStats, setAdsStructStats] = useState<ReturnType<typeof getAdsStructureStats> | null>(null);
  const [adsLinkStats, setAdsLinkStats] = useState<{ linked: number; unlinked: number } | null>(null);
  const [adsIgnoredStats, setAdsIgnoredStats] = useState<ReturnType<typeof getIgnoredUpdateStats> | null>(null);

  const refresh = useCallback(() => {
    setStores(readStoreInfo());
    setJarvis(readJarvisStats());
    setActivity(getActivity().slice(0, 30));
    setLastExport(getLastExport());
    setLastImport(getLastImport());
    try { setContextMemory(buildContextMemoryStatus()); } catch {}
    try {
      const leads = getUnifiedScoredLeads();
      const today = new Date().toISOString().slice(0, 10);
      setPriorityStats({
        total: leads.length,
        hot: leads.filter(l => l.grade === 'Hot').length,
        warm: leads.filter(l => l.grade === 'Warm').length,
        cold: leads.filter(l => l.grade === 'Cold').length,
        noAction: leads.filter(l => !l.nextAction || l.nextAction === 'No action defined').length,
        overdue: leads.filter(l => l.nextFollowUp && l.nextFollowUp < today && l.grade !== 'Not Fit').length,
      });
    } catch {}
    try { setAdsStructStats(getAdsStructureStats()); } catch {}
    try { setAdsLinkStats(getLinkedCampaignStats()); } catch {}
    try { setAdsIgnoredStats(getIgnoredUpdateStats()); } catch {}
    try {
      const kb = getKnowledge().filter(x => !x.archived);
      const sorted = kb.slice().sort((a, b) => b.lastReviewed.localeCompare(a.lastReviewed));
      setKnowledgeStats({
        total: kb.length,
        verified: kb.filter(x => x.verifiedStatus === 'Verified').length,
        playbook: kb.filter(x => x.verifiedStatus === 'User Playbook').length,
        needsReview: kb.filter(x => x.verifiedStatus === 'Needs Review').length,
        outdated: kb.filter(x => x.verifiedStatus === 'Outdated').length,
        lastReviewed: sorted[0]?.lastReviewed ?? '—',
      });
    } catch {}
  }, []);

  useEffect(() => {
    setMounted(true);
    refresh();
    fetch('/api/health').then(r => r.json()).then(setApiStatus).catch(() => setApiStatus({ configured: false }));
    fetch('/api/opportunities/search').then(r => r.json()).then(setPlacesApiStatus).catch(() => setPlacesApiStatus({ configured: false }));
  }, [refresh]);

  const testApi = async () => {
    setTestingApi(true);
    setApiTestResult(null);
    try {
      const r = await fetch('/api/health', { method: 'POST' });
      const data = await r.json();
      setApiTestResult(data);
      logActivity(data.status === 'ok' ? 'api-call' : 'api-error', `API test: ${data.status} (${data.latencyMs}ms)`, 'user');
    } catch {
      setApiTestResult({ status: 'error', latencyMs: 0, error: 'Network error' });
    }
    setTestingApi(false);
  };

  const handleExport = () => { exportAll(); markExport(); setLastExport(new Date().toISOString()); };

  const handleCopyAll = async () => {
    const data: Record<string, unknown> = {};
    ALL_KEYS.forEach(k => { try { data[k] = JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { data[k] = null; } });
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopyDone(true);
    setTimeout(() => setCopyDone(false), 2000);
  };

  const clearKey = (key: string) => {
    localStorage.removeItem(key);
    logActivity('data-clear', `Cleared: ${KEY_META[key]?.label ?? key}`, 'user', { key });
    refresh();
  };

  const clearAllActivity = () => {
    clearActivity();
    setActivity([]);
  };

  if (!mounted) {
    return (
      <div className="p-4 sm:p-8 flex items-center gap-3 text-slate-600">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-xs font-mono tracking-widest uppercase">Loading system health…</span>
      </div>
    );
  }

  const totalTasks = stores.find(s => s.key === 'war-room-v1')?.count ?? 0;
  const lastExportStale = !lastExport || (Date.now() - new Date(lastExport).getTime()) > 48 * 3600 * 1000;

  return (
    <ErrorBoundary section="System Health">
      <div className="p-4 sm:p-8 space-y-8 max-w-5xl">

        {/* ── Header ────────────────────────────────────────────────────────── */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="dot-online" />
            <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Diagnostics</span>
            <span className="text-slate-800">·</span>
            <span className="text-[10px] font-mono text-cyan-700">Phase {APP_PHASE}</span>
          </div>
          <div className="page-header">
            <div>
              <div className="card-label mb-1">Operations Console</div>
              <h1 className="page-title">System Health</h1>
              <p className="page-subtitle">
                Diagnostics · data integrity · backup · recovery · command audit
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={handleExport} className="btn-primary btn-sm">↓ Export Backup</button>
              <button onClick={refresh} className="btn-ghost btn-sm">↺ Refresh</button>
            </div>
          </div>
        </div>

        {/* ── Backup status banner ──────────────────────────────────────────── */}
        {lastExportStale && (
          <div
            className="flex items-center gap-3 rounded-lg px-4 py-3"
            style={{ background: 'rgba(234,179,8,0.07)', border: '1px solid rgba(234,179,8,0.25)' }}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-yellow-400 flex-shrink-0 animate-pulse" />
            <div className="flex-1">
              <p className="text-xs text-yellow-500 font-mono">
                {lastExport ? `Last backup: ${fmtTs(lastExport)}` : 'No backup has been exported yet.'}
              </p>
              <p className="text-[10px] text-yellow-700 mt-0.5">Export a backup before making major changes or running recovery tools.</p>
            </div>
            <button onClick={handleExport} className="btn-confirm btn-sm flex-shrink-0">Export Now</button>
          </div>
        )}

        {/* ── Status overview stats ─────────────────────────────────────────── */}
        <div>
          <SectionHead label="System Status" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <StatCell label="App Phase" value={APP_PHASE} color="text-cyan-400" />
            <StatCell
              label="Claude API"
              value={apiStatus === null ? '…' : apiStatus.configured ? 'Configured' : 'Not set'}
              color={apiStatus?.configured ? 'text-green-400' : 'text-red-400'}
            />
            <StatCell
              label="Google Places API"
              value={placesApiStatus === null ? '…' : placesApiStatus.configured ? 'Configured' : 'Not set'}
              color={placesApiStatus?.configured ? 'text-green-400' : 'text-yellow-500'}
            />
            <StatCell label="Last Export" value={lastExport ? fmtTs(lastExport) : 'Never'} color={lastExportStale ? 'text-yellow-400' : 'text-green-400'} />
            <StatCell label="Last Import" value={lastImport ? fmtTs(lastImport) : 'Never'} color="text-slate-400" />
          </div>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────────────── */}
        <div className="flex gap-1 flex-wrap" style={{ borderBottom: '1px solid rgba(15,24,40,0.8)', paddingBottom: '0' }}>
          {([
            ['overview', 'Data Inventory'],
            ['jarvis', 'Jarvis Audit'],
            ['activity', 'Activity Log'],
            ['recovery', 'Data Recovery'],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className="text-xs font-mono px-4 py-2.5 transition-all -mb-px"
              style={{
                borderBottom: activeTab === tab ? '2px solid rgba(34,211,238,0.7)' : '2px solid transparent',
                color: activeTab === tab ? 'rgba(103,232,249,0.9)' : 'rgba(100,116,139,0.8)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── TAB: Data Inventory ───────────────────────────────────────────── */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            <div className="card">
              <table className="war-table">
                <thead>
                  <tr>
                    <th>Store</th>
                    <th className="text-right">Count</th>
                    <th className="hidden sm:table-cell text-right">Size</th>
                    <th className="hidden md:table-cell">Details</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stores.map((s) => (
                    <tr key={s.key}>
                      <td>
                        <div className="text-sm text-slate-300">{s.label}</div>
                        <div className="text-[10px] font-mono text-slate-700">{s.key}</div>
                      </td>
                      <td className="text-right font-mono text-slate-200">{s.count}</td>
                      <td className="hidden sm:table-cell text-right font-mono text-slate-700 text-[11px]">
                        {s.rawSize > 1024 ? `${(s.rawSize / 1024).toFixed(1)} KB` : `${s.rawSize} B`}
                      </td>
                      <td className="hidden md:table-cell text-[11px] text-slate-600">{s.extra || '—'}</td>
                      <td>
                        {s.present
                          ? <span className="badge-active text-[10px]">Present</span>
                          : <span className="badge-paused text-[10px]">Empty</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* RIO Lead Scoring stats */}
            {priorityStats && (
              <div className="card">
                <SectionHead label="RIO Lead Scoring — Priority Engine" />
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  <StatCell label="Total Scored" value={priorityStats.total} />
                  <StatCell label="Hot" value={priorityStats.hot} color={priorityStats.hot > 0 ? 'text-red-400' : 'text-slate-600'} />
                  <StatCell label="Warm" value={priorityStats.warm} color={priorityStats.warm > 0 ? 'text-orange-400' : 'text-slate-600'} />
                  <StatCell label="Cold" value={priorityStats.cold} color="text-slate-500" />
                  <StatCell label="No Next Action" value={priorityStats.noAction} color={priorityStats.noAction > 0 ? 'text-yellow-400' : 'text-slate-600'} />
                  <StatCell label="Overdue" value={priorityStats.overdue} color={priorityStats.overdue > 0 ? 'text-red-400' : 'text-slate-600'} />
                </div>
                <p className="text-[10px] text-slate-700 mt-2 font-mono">Unified ranking across Prospects + Intakes + Opportunities. De-duplicated by linked IDs. Open /rio → Priority Engine to act.</p>
              </div>
            )}

            {/* Knowledge Base stats */}
            {knowledgeStats && (
              <div className="card">
                <SectionHead label="Knowledge Base" />
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  <StatCell label="Total Items" value={knowledgeStats.total} />
                  <StatCell label="Verified" value={knowledgeStats.verified} color={knowledgeStats.verified > 0 ? 'text-green-400' : 'text-slate-600'} />
                  <StatCell label="Playbook" value={knowledgeStats.playbook} color="text-cyan-400" />
                  <StatCell label="Needs Review" value={knowledgeStats.needsReview} color={knowledgeStats.needsReview > 0 ? 'text-yellow-400' : 'text-slate-600'} />
                  <StatCell label="Outdated" value={knowledgeStats.outdated} color={knowledgeStats.outdated > 0 ? 'text-red-400' : 'text-slate-600'} />
                  <div className="card-sm text-center py-2">
                    <div className="text-xs font-mono text-slate-500">{knowledgeStats.lastReviewed}</div>
                    <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mt-0.5">Last Reviewed</div>
                  </div>
                </div>
                <p className="text-[10px] text-slate-700 mt-2 font-mono">Playbook rules, expert guidance, and source-aware best practices. Open /knowledge to add or review.</p>
              </div>
            )}

            {/* Ads Campaign Intelligence stats */}
            {adsStructStats && (
              <div className="card">
                <SectionHead label="Ads Campaign Intelligence" />
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  <StatCell label="Ad Sets" value={adsStructStats.adSets} color="text-cyan-400" />
                  <StatCell label="Creatives" value={adsStructStats.creatives} />
                  <StatCell label="Updates" value={adsStructStats.updates} />
                  <StatCell label="Linked" value={adsLinkStats?.linked ?? 0} color={adsLinkStats && adsLinkStats.linked > 0 ? 'text-green-400' : 'text-slate-600'} />
                  <StatCell label="Unlinked" value={adsLinkStats?.unlinked ?? 0} color={adsLinkStats && adsLinkStats.unlinked > 0 ? 'text-yellow-400' : 'text-slate-600'} />
                  <StatCell label="High Confidence" value={adsStructStats.highConfidence} color={adsStructStats.highConfidence > 0 ? 'text-green-400' : 'text-slate-600'} />
                </div>
                {adsIgnoredStats && (adsIgnoredStats.ignored > 0 || adsIgnoredStats.corrected > 0) && (
                  <div className="flex items-center gap-4 mt-2 pt-2 border-t border-slate-800/40">
                    {adsIgnoredStats.ignored > 0 && (
                      <span className="text-[10px] font-mono text-yellow-500/60">
                        {adsIgnoredStats.ignored} snapshot{adsIgnoredStats.ignored !== 1 ? 's' : ''} excluded from dashboard
                      </span>
                    )}
                    {adsIgnoredStats.corrected > 0 && (
                      <span className="text-[10px] font-mono text-purple-400/60">
                        {adsIgnoredStats.corrected} manually corrected
                      </span>
                    )}
                  </div>
                )}
                {adsStructStats.lastUpdate && (
                  <p className="text-[10px] text-slate-700 mt-2 font-mono">Last update: {new Date(adsStructStats.lastUpdate).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                )}
              </div>
            )}

            {/* API test */}
            <div className="card">
              <SectionHead label="Claude API Connection" right={
                <button onClick={testApi} disabled={testingApi} className="btn-ghost btn-sm text-xs disabled:opacity-40">
                  {testingApi ? '…Testing' : 'Test Connection'}
                </button>
              } />
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${apiStatus?.configured ? 'bg-green-400' : 'bg-red-500'}`} />
                  <span className="text-sm text-slate-300">
                    Key: {apiStatus === null ? 'Checking…' : apiStatus.configured ? 'Configured (/api/health)' : 'NOT SET — check .env.local'}
                  </span>
                </div>
                {apiTestResult && (
                  <div className={`flex items-center gap-2 text-xs font-mono ${apiTestResult.status === 'ok' ? 'text-green-400' : 'text-red-400'}`}>
                    {apiTestResult.status === 'ok'
                      ? `✓ Connected — ${apiTestResult.latencyMs}ms`
                      : `✕ Failed — ${apiTestResult.error}`}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── TAB: Jarvis Audit ─────────────────────────────────────────────── */}
        {activeTab === 'jarvis' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <StatCell label="Total commands" value={jarvis.total} />
              <StatCell label="Failed" value={jarvis.failed} color={jarvis.failed > 0 ? 'text-red-400' : 'text-slate-600'} />
              <StatCell label="Data changes" value={jarvis.changedData} color="text-cyan-400" />
              <StatCell label="API calls" value={jarvis.usedApi} color="text-purple-400" />
              <StatCell label="Needed confirm" value={jarvis.requiredConfirmation} color="text-yellow-400" />
            </div>

            {/* Recent commands */}
            <div className="card">
              <SectionHead label="Recent Commands" />
              {jarvis.recent.length === 0 ? (
                <div className="empty-state py-8"><div className="empty-state-icon">⊛</div><p className="empty-state-label">No commands yet.</p></div>
              ) : (
                <div className="space-y-2">
                  {jarvis.recent.map((e) => <JarvisEntryRow key={e.id} entry={e} />)}
                </div>
              )}
            </div>

            {/* Data-changing commands */}
            {jarvis.dataChanges.length > 0 && (
              <div className="card">
                <SectionHead label="Data-Changing Commands" />
                <div className="space-y-2">
                  {jarvis.dataChanges.map((e) => <JarvisEntryRow key={e.id} entry={e} />)}
                </div>
              </div>
            )}

            {/* Failed commands */}
            {jarvis.failedRecent.length > 0 && (
              <div className="card" style={{ borderColor: 'rgba(239,68,68,0.2)' }}>
                <SectionHead label="Failed Commands" />
                <div className="space-y-2">
                  {jarvis.failedRecent.map((e) => <JarvisEntryRow key={e.id} entry={e} />)}
                </div>
              </div>
            )}

            {/* Context memory preview */}
            {contextMemory && (
              <div className="card" style={{ borderColor: 'rgba(139,92,246,0.2)' }}>
                <SectionHead label="Context Memory Preview" right={
                  <span className="text-[9px] font-mono text-purple-700 uppercase tracking-widest">Phase 3.6C</span>
                } />
                <p className="text-[10px] text-slate-600 mb-3 font-mono">
                  What the context pack includes the next time an agent is called.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                  <StatCell
                    label="AI responses in context"
                    value={contextMemory.aiResponsesCount > 0 ? `Yes (${contextMemory.aiResponsesCount})` : 'None'}
                    color={contextMemory.aiResponsesCount > 0 ? 'text-green-400' : 'text-slate-600'}
                  />
                  <StatCell
                    label="Jarvis history in context"
                    value={contextMemory.jarvisHistoryCount > 0 ? `Yes (${contextMemory.jarvisHistoryCount})` : 'None'}
                    color={contextMemory.jarvisHistoryCount > 0 ? 'text-green-400' : 'text-slate-600'}
                  />
                  <StatCell
                    label="Active response loaded"
                    value={contextMemory.hasActiveResponse ? 'Yes' : 'No'}
                    color={contextMemory.hasActiveResponse ? 'text-cyan-400' : 'text-slate-600'}
                  />
                  <StatCell
                    label="Unresolved AI actions"
                    value={contextMemory.unresolvedActionItemsCount}
                    color={contextMemory.unresolvedActionItemsCount > 0 ? 'text-yellow-400' : 'text-slate-600'}
                  />
                </div>
                <div className="rounded-lg px-3 py-2.5" style={{ background: '#080d18', border: '1px solid rgba(139,92,246,0.12)' }}>
                  <div className="text-[9px] font-mono text-purple-800 uppercase tracking-widest mb-1.5">Context pack estimate</div>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {contextMemory.aiResponsesCount === 0 && !contextMemory.hasActiveResponse
                      ? 'Minimal — no saved responses or active Jarvis session yet. Start the day and talk to agents.'
                      : `Active: ${contextMemory.hasActiveResponse ? 'last Jarvis response' : '—'} · AI responses: ${contextMemory.aiResponsesCount} · Open action items: ${contextMemory.unresolvedActionItemsCount} · Agents always check prior recommendations before repeating advice.`
                    }
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB: Activity Log ─────────────────────────────────────────────── */}
        {activeTab === 'activity' && (
          <div className="card">
            <SectionHead
              label="Recent System Changes"
              right={
                <ConfirmButton
                  label="Clear activity log"
                  confirmLabel="Confirm clear"
                  onConfirm={clearAllActivity}
                  danger
                />
              }
            />
            {activity.length === 0 ? (
              <div className="empty-state py-10">
                <div className="empty-state-icon">◫</div>
                <p className="empty-state-label">No system activity recorded yet.</p>
                <p className="text-[10px] text-slate-700 mt-1 font-mono">Activity is logged when you export, import, use Jarvis, or trigger recovery tools.</p>
              </div>
            ) : (
              <div>
                {activity.map((e) => <ActivityRow key={e.id} entry={e} />)}
              </div>
            )}
          </div>
        )}

        {/* ── TAB: Data Recovery ───────────────────────────────────────────── */}
        {activeTab === 'recovery' && (
          <div className="space-y-6">
            {/* Warning */}
            <div className="rounded-lg px-4 py-3" style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.2)' }}>
              <p className="text-xs text-red-400 font-mono">⚠ Recovery tools are destructive. Export a backup before proceeding. Cleared data cannot be recovered without a backup.</p>
            </div>

            {/* Bulk tools */}
            <div className="card">
              <SectionHead label="Bulk Actions" />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleExport}
                  className="btn-primary btn-sm"
                >
                  ↓ Export Full Backup
                </button>
                <button
                  onClick={handleCopyAll}
                  className="btn-ghost btn-sm"
                >
                  {copyDone ? '✓ Copied' : '⊙ Copy All as JSON'}
                </button>
              </div>
            </div>

            {/* Per-store clear tools */}
            <div className="card">
              <SectionHead label="Clear Individual Stores" />
              <p className="text-xs text-slate-600 mb-4">Each clear removes only that store. Other data is unaffected. Page reloads after clear.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { key: 'war-room-voice-v1',      label: 'Jarvis Command History' },
                  { key: 'war-room-responses-v1',  label: 'AI Responses' },
                  { key: 'war-room-daily-logs-v1', label: 'Daily Logs' },
                  { key: 'war-room-v1',            label: 'Tasks' },
                  { key: 'war-room-clients-v1',    label: 'Clients' },
                  { key: 'war-room-ads-v1',        label: 'Ads Campaigns' },
                  { key: 'war-room-jobs-v1',       label: 'Job Applications' },
                  { key: 'war-room-teas-v1',       label: 'TEAS Data' },
                  { key: 'war-room-activity-v1',   label: 'Activity Log' },
                ].map(({ key, label }) => {
                  const store = stores.find(s => s.key === key);
                  const confirming = clearConfirms[key];
                  return (
                    <div key={key} className="flex items-center justify-between px-3 py-2.5 rounded-lg" style={{ background: '#080d18', border: '1px solid rgba(15,24,40,0.8)' }}>
                      <div>
                        <div className="text-xs text-slate-400">{label}</div>
                        <div className="text-[10px] font-mono text-slate-700">{store?.count ?? 0} items · {store?.rawSize ? `${Math.round(store.rawSize / 1024 * 10) / 10} KB` : '0 B'}</div>
                      </div>
                      <button
                        onClick={() => {
                          if (!confirming) {
                            setClearConfirms(p => ({ ...p, [key]: true }));
                            setTimeout(() => setClearConfirms(p => ({ ...p, [key]: false })), 4000);
                          } else {
                            clearKey(key);
                            setClearConfirms(p => ({ ...p, [key]: false }));
                            setTimeout(() => window.location.reload(), 300);
                          }
                        }}
                        className={`text-[11px] px-2.5 py-1 rounded border transition-all ${
                          confirming
                            ? 'text-red-300 border-red-700/50 bg-red-950/20'
                            : 'text-red-600/60 border-red-900/30 hover:text-red-400 hover:border-red-700/50'
                        }`}
                      >
                        {confirming ? 'Confirm' : 'Clear'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Restore from JSON */}
            <div className="card">
              <SectionHead label="Restore from Pasted JSON" />
              <RestoreFromPaste onRestore={refresh} />
            </div>
          </div>
        )}

      </div>
    </ErrorBoundary>
  );
}

// ─── Restore from paste ───────────────────────────────────────────────────────
function RestoreFromPaste({ onRestore }: { onRestore: () => void }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [preview, setPreview] = useState<Record<string, number> | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const parseAndPreview = () => {
    try {
      const d = JSON.parse(text) as Record<string, unknown>;
      const counts: Record<string, number> = {};
      ALL_KEYS.filter(k => d[k] != null).forEach(k => { counts[k] = countItems(d[k]); });
      setPreview(counts);
      setStatus('idle');
    } catch {
      setPreview(null);
      setStatus('err');
    }
  };

  const apply = () => {
    try {
      const d = JSON.parse(text) as Record<string, unknown>;
      ALL_KEYS.forEach(k => { if (d[k] != null) localStorage.setItem(k, JSON.stringify(d[k])); });
      logActivity('import-replace', 'Restored from pasted JSON', 'user');
      setStatus('ok');
      onRestore();
      setTimeout(() => window.location.reload(), 600);
    } catch {
      setStatus('err');
    }
  };

  const KEY_LABELS_LOCAL: Record<string, string> = {
    'war-room-v1': 'Tasks', 'war-room-clients-v1': 'Clients', 'war-room-jobs-v1': 'Jobs',
    'war-room-ads-v1': 'Ads', 'war-room-teas-v1': 'TEAS', 'war-room-agents-v1': 'Agents',
    'war-room-responses-v1': 'Responses', 'war-room-daily-logs-v1': 'Daily Logs',
    'war-room-voice-v1': 'Jarvis', 'war-room-activity-v1': 'Activity',
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600">Paste the full JSON from a previously exported backup.</p>
      <textarea
        value={text}
        onChange={e => { setText(e.target.value); setPreview(null); setConfirmed(false); setStatus('idle'); }}
        className="form-input text-[11px] font-mono"
        rows={6}
        placeholder='{"war-room-v1": [...], "war-room-daily-logs-v1": [...], ...}'
      />
      {status === 'err' && <p className="text-xs text-red-400 font-mono">Invalid JSON — check the pasted content.</p>}
      {status === 'ok' && <p className="text-xs text-green-400 font-mono">✓ Restored — reloading…</p>}

      {preview && (
        <div className="rounded-lg px-3 py-2.5" style={{ background: '#080d18', border: '1px solid rgba(6,182,212,0.15)' }}>
          <div className="text-[10px] font-mono text-slate-600 mb-2 uppercase tracking-widest">Detected</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(preview).map(([k, v]) => (
              <span key={k} className="text-[10px] font-mono text-cyan-600/80 border border-cyan-900/30 px-1.5 py-0.5 rounded">
                {KEY_LABELS_LOCAL[k] ?? k}: {v}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {!preview ? (
          <button onClick={parseAndPreview} disabled={!text.trim()} className="btn-primary btn-sm disabled:opacity-40">Preview</button>
        ) : !confirmed ? (
          <button onClick={() => setConfirmed(true)} className="btn-confirm btn-sm">Confirm Replace</button>
        ) : (
          <button onClick={apply} className="text-xs px-3 py-1.5 rounded border text-red-300 border-red-700/50 bg-red-950/20 transition-all">Apply Restore</button>
        )}
        {(preview || text) && (
          <button onClick={() => { setText(''); setPreview(null); setConfirmed(false); setStatus('idle'); }} className="btn-ghost btn-sm">Clear</button>
        )}
      </div>
    </div>
  );
}
