'use client';

import { useState } from 'react';

// ─── Pure helpers (exported so callers can compute previews without mounting) ─

/** Snooze preset: now + N days, as ISO. */
export function snoozePresetISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

/** Parse a datetime-local value ("YYYY-MM-DDTHH:mm" — parsed as browser-local time).
 *  Returns ISO string, or null when invalid or not strictly in the future. */
export function parseSnoozeDatetimeLocal(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  if (d.getTime() <= Date.now()) return null; // past or now — rejected
  return d.toISOString();
}

// ─── Component ────────────────────────────────────────────────────────────────
// Owns only interaction and validation. Parent owns resolveSignal(), snoozeOpen
// (mount control), and deciding (double-click guard — passed as disabled prop).

interface Props {
  disabled?: boolean;
  onSnooze: (untilISO: string) => void;
  onCancel: () => void;
}

export default function SnoozeDecisionControls({ disabled, onSnooze, onCancel }: Props) {
  const [snoozeDatetime, setSnoozeDatetime] = useState('');

  return (
    <div className="flex items-center gap-2 flex-wrap pt-1">
      <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Snooze until:</span>
      {[1, 3, 7].map(d => (
        <button
          key={d}
          disabled={disabled}
          onClick={() => onSnooze(snoozePresetISO(d))}
          className="px-2 py-1 rounded text-[11px] font-mono text-slate-400 border border-slate-700/40 hover:text-slate-200 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {d} day{d !== 1 ? 's' : ''}
        </button>
      ))}
      <input
        type="datetime-local"
        value={snoozeDatetime}
        onChange={e => setSnoozeDatetime(e.target.value)}
        className="bg-[#0d1320] border border-slate-700/40 rounded px-2 py-1 text-[11px] font-mono text-slate-300"
      />
      <button
        disabled={disabled || !parseSnoozeDatetimeLocal(snoozeDatetime)}
        onClick={() => {
          const iso = parseSnoozeDatetimeLocal(snoozeDatetime);
          if (!iso) return;
          onSnooze(iso);
        }}
        title={snoozeDatetime && !parseSnoozeDatetimeLocal(snoozeDatetime) ? 'Choose a valid future date and time' : 'Snooze until the chosen local date/time'}
        className="px-2 py-1 rounded text-[11px] font-mono text-cyan-400/80 border border-cyan-700/40 hover:bg-cyan-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        Set
      </button>
      {parseSnoozeDatetimeLocal(snoozeDatetime) && (
        <span className="text-[10px] font-mono text-slate-500">
          returns {new Date(parseSnoozeDatetimeLocal(snoozeDatetime) as string).toLocaleString()}
        </span>
      )}
      <button
        onClick={onCancel}
        className="px-2 py-1 rounded text-[11px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
      >
        Cancel
      </button>
    </div>
  );
}
