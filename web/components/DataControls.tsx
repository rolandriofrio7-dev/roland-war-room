'use client';

import { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useWarRoom } from '@/lib/store';
import { defaultClients } from '@/lib/clientsStore';
import { defaultJobs } from '@/lib/jobsStore';
import { defaultCampaigns } from '@/lib/adsStore';
import { markExport, markImport, getLastExport, exportIsStale, logActivity } from '@/lib/activityLog';
import { Z } from '@/lib/zLayers';

export const ALL_KEYS = [
  'war-room-v1',
  'war-room-clients-v1',
  'war-room-jobs-v1',
  'war-room-ads-v1',
  'war-room-teas-v1',
  'war-room-agents-v1',
  'war-room-responses-v1',
  'war-room-daily-logs-v1',
  'war-room-voice-v1',
  'war-room-voice-settings-v1',
  'war-room-activity-v1',
  'war-room-analytics-intake-v1',
  'war-room-prospects-v1',
  'war-room-opportunities-v1',
  'war-room-opportunity-searches-v1',
  'war-room-rio-intakes-v1',
  'war-room-knowledge-v1',
  'war-room-ads-structure-v1',
  'war-room-ads-updates-v1',
  'war-room-calendar-v1',
  'war-room-brain-updates-v1',
  'war-room-signal-ledger-v1',   // Phase 3.12J — flat ResolutionLedgerEntry[]
];

const KEY_LABELS: Record<string, string> = {
  'war-room-v1':              'Tasks',
  'war-room-clients-v1':      'Clients',
  'war-room-jobs-v1':         'Jobs',
  'war-room-ads-v1':          'Ads',
  'war-room-teas-v1':         'TEAS',
  'war-room-agents-v1':       'Agent panels',
  'war-room-responses-v1':    'AI Responses',
  'war-room-daily-logs-v1':   'Daily Logs',
  'war-room-voice-v1':        'Jarvis history',
  'war-room-voice-settings-v1': 'Voice settings',
  'war-room-activity-v1':     'Activity log',
  'war-room-analytics-intake-v1': 'Analytics Intake',
  'war-room-prospects-v1':    'Prospects',
  'war-room-opportunities-v1': 'Opportunities',
  'war-room-opportunity-searches-v1': 'Local Searches',
  'war-room-rio-intakes-v1':         'RIO Lead Intakes',
  'war-room-knowledge-v1':           'Knowledge Base',
  'war-room-ads-structure-v1':       'Ad Sets & Creatives',
  'war-room-ads-updates-v1':         'Metric Updates',
  'war-room-calendar-v1':            'Calendar Events',
  'war-room-brain-updates-v1':       'Brain Updates',
  'war-room-signal-ledger-v1':       'Signal Ledger',
};

function countItems(val: unknown): number {
  if (Array.isArray(val)) return val.length;
  if (val && typeof val === 'object') {
    const v = val as Record<string, unknown>;
    const arrayKeys = ['lessons', 'flashcards', 'studyTasks', 'units'];
    for (const k of arrayKeys) {
      if (Array.isArray(v[k])) return (v[k] as unknown[]).length;
    }
    return 1;
  }
  return 0;
}

export function exportAll() {
  const data: Record<string, unknown> = {};
  ALL_KEYS.forEach((k) => {
    try { data[k] = JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { data[k] = null; }
  });
  // Flat array stores that start uninitialized must export as [] not null
  if (data['war-room-signal-ledger-v1'] === null) data['war-room-signal-ledger-v1'] = [];
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `war-room-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  markExport();
  logActivity('export', 'Full War Room backup exported', 'user');
}

interface BackupPreview {
  raw: string;
  parsed: Record<string, unknown>;
  counts: Record<string, number>;
  keys: string[];
}

function buildPreview(json: string): BackupPreview | null {
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const keys = Object.keys(parsed).filter((k) => k.startsWith('war-room'));
    const counts: Record<string, number> = {};
    keys.forEach((k) => { counts[k] = countItems(parsed[k]); });
    return { raw: json, parsed, counts, keys };
  } catch {
    return null;
  }
}

function mergeData(backup: Record<string, unknown>): void {
  ALL_KEYS.forEach((k) => {
    const bk = backup[k];
    if (bk === null || bk === undefined) return;
    const cur = (() => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } })();
    if (Array.isArray(bk) && Array.isArray(cur)) {
      const existingIds = new Set((cur as Array<{ id?: string }>).map((x) => x.id).filter(Boolean));
      const newItems = (bk as Array<{ id?: string }>).filter((x) => x.id && !existingIds.has(x.id));
      if (newItems.length > 0) localStorage.setItem(k, JSON.stringify([...cur, ...newItems]));
    } else {
      // Key missing locally (or shape differs): restore wholesale from backup.
      // Without this, merging into a fresh browser silently skipped array keys.
      localStorage.setItem(k, JSON.stringify(bk));
    }
  });
}

function replaceData(backup: Record<string, unknown>): void {
  ALL_KEYS.forEach((k) => {
    const bk = backup[k];
    if (bk !== null && bk !== undefined) localStorage.setItem(k, JSON.stringify(bk));
  });
}

function resetAll() {
  localStorage.removeItem('war-room-v1');
  localStorage.removeItem('war-room-teas-v1');
  localStorage.removeItem('war-room-agents-v1');
  localStorage.removeItem('war-room-responses-v1');
  localStorage.removeItem('war-room-daily-logs-v1');
  localStorage.setItem('war-room-clients-v1', JSON.stringify(defaultClients));
  localStorage.setItem('war-room-jobs-v1', JSON.stringify(defaultJobs));
  localStorage.setItem('war-room-ads-v1', JSON.stringify(defaultCampaigns));
  window.location.reload();
}

// ─── Preview Modal ────────────────────────────────────────────────────────────
function ImportPreviewModal({
  preview,
  onClose,
  onApply,
}: {
  preview: BackupPreview;
  onClose: () => void;
  onApply: (mode: 'merge' | 'replace') => void;
}) {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [confirmed, setConfirmed] = useState(false);

  const currentCounts: Record<string, number> = {};
  ALL_KEYS.forEach((k) => {
    try {
      const v = JSON.parse(localStorage.getItem(k) ?? 'null');
      currentCounts[k] = countItems(v);
    } catch { currentCounts[k] = 0; }
  });

  if (typeof document === 'undefined') return null;

  // Portal to <body>: the sidebar is position:sticky, which creates a stacking
  // context — a fixed modal rendered inside it can never out-stack the floating
  // orb, whatever its z-index. Escaping to <body> makes Z.modal authoritative.
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ background: 'rgba(4,8,20,0.90)', backdropFilter: 'blur(4px)', zIndex: Z.modal }}
    >
      <div
        className="w-full max-w-lg rounded-2xl overflow-hidden"
        style={{ background: '#0a1020', border: '1px solid rgba(6,182,212,0.25)', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div className="px-5 py-4 flex items-center justify-between flex-shrink-0" style={{ borderBottom: '1px solid rgba(6,182,212,0.12)' }}>
          <div>
            <div className="text-[10px] font-mono text-cyan-600 uppercase tracking-widest mb-0.5">Import Preview</div>
            <div className="text-sm font-semibold text-white">Review backup before applying</div>
          </div>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-300 text-sm w-7 h-7 flex items-center justify-center">✕</button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Detected keys / counts */}
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Backup Contents vs Current</div>
            <div className="rounded-lg overflow-hidden" style={{ border: '1px solid rgba(30,41,59,0.6)' }}>
              <table className="w-full text-xs">
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(30,41,59,0.6)', background: '#070b10' }}>
                    <th className="text-left px-3 py-2 font-mono text-slate-700 uppercase tracking-wider text-[9px]">Store</th>
                    <th className="text-right px-3 py-2 font-mono text-slate-700 uppercase tracking-wider text-[9px]">Current</th>
                    <th className="text-right px-3 py-2 font-mono text-slate-700 uppercase tracking-wider text-[9px]">Backup</th>
                  </tr>
                </thead>
                <tbody>
                  {ALL_KEYS.filter((k) => preview.counts[k] !== undefined || currentCounts[k]).map((k) => {
                    const cur = currentCounts[k] ?? 0;
                    const bak = preview.counts[k] ?? 0;
                    const diff = bak - cur;
                    return (
                      <tr key={k} style={{ borderBottom: '1px solid rgba(15,24,40,0.8)' }}>
                        <td className="px-3 py-2 text-slate-500 font-mono">{KEY_LABELS[k] ?? k}</td>
                        <td className="px-3 py-2 text-right text-slate-600 font-mono">{cur}</td>
                        <td className={`px-3 py-2 text-right font-mono ${diff > 0 ? 'text-cyan-400' : diff < 0 ? 'text-yellow-400' : 'text-slate-600'}`}>
                          {bak} {diff !== 0 && <span className="text-[10px]">({diff > 0 ? '+' : ''}{diff})</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mode selector */}
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Import Mode</div>
            <div className="grid grid-cols-2 gap-2">
              {([['merge', 'Merge', 'Add new items from backup without removing current data'],
                 ['replace', 'Replace', 'Overwrite current data with backup — current data is lost']] as const).map(([v, label, desc]) => (
                <button
                  key={v}
                  onClick={() => { setMode(v); setConfirmed(false); }}
                  className="text-left p-3 rounded-lg border transition-all"
                  style={{
                    borderColor: mode === v ? (v === 'replace' ? 'rgba(239,68,68,0.4)' : 'rgba(6,182,212,0.4)') : 'rgba(30,41,59,0.6)',
                    background: mode === v ? (v === 'replace' ? 'rgba(239,68,68,0.06)' : 'rgba(6,182,212,0.06)') : 'transparent',
                  }}
                >
                  <div className={`text-xs font-semibold mb-1 ${mode === v ? (v === 'replace' ? 'text-red-400' : 'text-cyan-400') : 'text-slate-500'}`}>{label}</div>
                  <div className="text-[10px] text-slate-600 leading-relaxed">{desc}</div>
                </button>
              ))}
            </div>
          </div>

          {mode === 'replace' && (
            <div className="rounded-lg px-3 py-2.5" style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.25)' }}>
              <p className="text-xs text-red-400">⚠ Replace mode will overwrite your current data. Export a backup first if needed.</p>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3 flex items-center gap-3 flex-shrink-0" style={{ borderTop: '1px solid rgba(6,182,212,0.1)' }}>
          {mode === 'replace' && !confirmed ? (
            <button
              onClick={() => setConfirmed(true)}
              className="flex-1 py-2 text-sm text-red-400 border border-red-800/50 rounded-lg hover:bg-red-950/20 transition-all"
            >
              Confirm Replace
            </button>
          ) : (
            <button
              onClick={() => onApply(mode)}
              className={`flex-1 py-2 text-sm rounded-lg transition-all ${
                mode === 'replace'
                  ? 'bg-red-500/15 text-red-300 border border-red-600/40 hover:bg-red-500/25'
                  : 'bg-cyan-500/15 text-cyan-300 border border-cyan-600/40 hover:bg-cyan-500/25'
              }`}
            >
              {mode === 'replace' ? '⚠ Apply Replace' : '→ Apply Merge'}
            </button>
          )}
          <button onClick={onClose} className="btn-ghost btn-sm">Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function DataControls() {
  const { resetToDefault } = useWarRoom();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importStatus, setImportStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [stale, setStale] = useState(false);
  const [showPhoneHelp, setShowPhoneHelp] = useState(false);

  useEffect(() => { setStale(exportIsStale(48)); }, []);

  const handleExport = () => { exportAll(); setStale(false); };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const prev = buildPreview(text);
      if (!prev) {
        setImportStatus('err');
        setTimeout(() => setImportStatus('idle'), 2000);
      } else {
        setPreview(prev);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApply = (mode: 'merge' | 'replace') => {
    if (!preview) return;
    try {
      if (mode === 'merge') mergeData(preview.parsed);
      else replaceData(preview.parsed);
      markImport();
      logActivity(mode === 'merge' ? 'import-merge' : 'import-replace', `Backup ${mode} applied`, 'user');
      setPreview(null);
      setImportStatus('ok');
      setTimeout(() => { setImportStatus('idle'); window.location.reload(); }, 800);
    } catch {
      setPreview(null);
      setImportStatus('err');
      setTimeout(() => setImportStatus('idle'), 2000);
    }
  };

  const handleReset = () => {
    if (confirmReset) {
      resetToDefault();
      resetAll();
      setConfirmReset(false);
    } else {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3000);
    }
  };

  const lastExport = getLastExport();
  const lastExportLabel = lastExport
    ? new Date(lastExport).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <>
      {preview && (
        <ImportPreviewModal
          preview={preview}
          onClose={() => setPreview(null)}
          onApply={handleApply}
        />
      )}

      <div className="px-4 py-3 space-y-2">
        {/* Stale backup warning */}
        {stale && (
          <div
            className="rounded px-2 py-1.5 mb-1"
            style={{ background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.2)' }}
          >
            <p className="text-[10px] font-mono text-yellow-500/80">
              {lastExportLabel ? `Last export: ${lastExportLabel}` : 'No backup exported yet'}
            </p>
            <p className="text-[9px] text-yellow-700 mt-0.5">Export a backup soon</p>
          </div>
        )}

        <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest mb-1">Data</div>
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="flex-1 text-[11px] text-slate-500 hover:text-cyan-400 border border-slate-800 hover:border-cyan-900 px-2 py-1.5 rounded transition-all"
          >
            Export
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className={`flex-1 text-[11px] border px-2 py-1.5 rounded transition-all ${
              importStatus === 'ok'  ? 'text-green-400 border-green-800'
              : importStatus === 'err' ? 'text-red-400 border-red-800'
              : 'text-slate-500 hover:text-cyan-400 border-slate-800 hover:border-cyan-900'
            }`}
          >
            {importStatus === 'ok' ? 'Imported!' : importStatus === 'err' ? 'Invalid' : 'Import'}
          </button>
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleFileChange} />
        </div>
        <button
          onClick={handleReset}
          className={`w-full text-[11px] border px-2 py-1.5 rounded transition-all ${
            confirmReset
              ? 'text-red-400 border-red-800 bg-red-950/20'
              : 'text-slate-600 hover:text-red-400 border-slate-800 hover:border-red-900'
          }`}
        >
          {confirmReset ? 'Confirm — reset everything' : 'Reset to Default'}
        </button>
        <p className="text-[9px] text-slate-700 leading-relaxed pt-1">
          Data is stored in this browser only. To use the same War Room on another device, export a backup here and import it there.
        </p>

        {/* ── Phone / PWA install help ─────────────────────────────────── */}
        <div className="pt-1">
          <button
            onClick={() => setShowPhoneHelp(v => !v)}
            className="flex items-center justify-between w-full text-[10px] font-mono text-slate-700 uppercase tracking-widest hover:text-slate-500 transition-colors"
          >
            <span>Phone / Install</span>
            <span>{showPhoneHelp ? '▾' : '▸'}</span>
          </button>
          {showPhoneHelp && (
            <div className="mt-2 space-y-2 rounded-lg px-3 py-2.5" style={{ background: 'rgba(6,182,212,0.04)', border: '1px solid rgba(6,182,212,0.12)' }}>
              <div className="text-[9px] font-mono text-cyan-600/70 uppercase tracking-wider">On same Wi-Fi</div>
              <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
                Open <span className="text-cyan-500">http://[your-mac-ip]:3000</span> in your phone browser. Check terminal output when you run <span className="text-slate-300">npm run dev -- --hostname 0.0.0.0</span> for the exact local URL.
              </p>
              <div className="text-[9px] font-mono text-cyan-600/70 uppercase tracking-wider pt-1">Add to Home Screen</div>
              <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
                iOS Safari → Share → Add to Home Screen.<br/>
                Android Chrome → Menu → Add to Home Screen.
              </p>
              <div className="text-[9px] font-mono text-yellow-600/70 uppercase tracking-wider pt-1">Limitations</div>
              <ul className="text-[10px] font-mono text-slate-500 space-y-1 leading-relaxed">
                <li>· Data is browser-local — no cloud sync</li>
                <li>· Export/import JSON to move data between devices</li>
                <li>· Local HTTP blocks full PWA install on phone</li>
                <li>· Offline mode requires HTTPS (deploy to Vercel)</li>
                <li>· Reminders only work while browser tab is open</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
