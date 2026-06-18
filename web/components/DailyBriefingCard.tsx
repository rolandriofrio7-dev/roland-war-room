'use client';

import { useState, useCallback } from 'react';
import type { DailyBriefing, MorningCheckIn } from '@/lib/dailyTypes';
import { generateBriefing } from '@/lib/briefingGen';

interface Props {
  briefing: DailyBriefing;
  checkIn?: MorningCheckIn;
  onUpdate: (patch: Partial<DailyBriefing>) => void;
}

const SECTIONS: { key: keyof DailyBriefing; label: string; rows: number }[] = [
  { key: 'scoreboard', label: 'Scoreboard', rows: 7 },
  { key: 'top3', label: 'Top 3 Non-Negotiables', rows: 4 },
  { key: 'timeBlockPlan', label: 'Time Block Plan', rows: 10 },
  { key: 'projectActions', label: 'Project Actions', rows: 7 },
  { key: 'doNotTouch', label: 'Do Not Touch Today', rows: 4 },
  { key: 'blockers', label: 'Blockers', rows: 3 },
  { key: 'endOfDayTarget', label: 'End of Day Target', rows: 3 },
];

export default function DailyBriefingCard({ briefing, checkIn, onUpdate }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DailyBriefing>(briefing);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const handleSave = useCallback(() => {
    onUpdate(draft);
    setEditing(false);
  }, [draft, onUpdate]);

  const handleDiscard = () => {
    setDraft(briefing);
    setEditing(false);
  };

  const handleRegenerate = () => {
    if (!checkIn) return;
    setRegenerating(true);
    try {
      const fresh = generateBriefing(checkIn);
      setDraft(fresh);
      onUpdate(fresh);
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopy = () => {
    const text = SECTIONS.map(
      (s) => `## ${s.label}\n${(briefing[s.key] as string) ?? ''}`
    ).join('\n\n');
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const genTime = briefing.generatedAt
    ? new Date(briefing.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="border border-cyan-900/30 bg-[#060d18] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-cyan-900/20">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-slate-200">Today's Briefing</span>
          {briefing.aiGenerated && (
            <span className="text-[10px] font-mono text-cyan-500 border border-cyan-900/50 rounded px-1.5 py-0.5 ml-1">
              ✦ AI
            </span>
          )}
          {genTime && (
            <span className="text-[10px] text-slate-600 font-mono ml-2">
              generated {genTime}{briefing.editedAt ? ' · edited' : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {checkIn && !editing && (
            <button
              onClick={handleRegenerate}
              disabled={regenerating}
              className="text-[11px] text-slate-600 hover:text-cyan-400 transition-colors"
            >
              ↺ Regenerate
            </button>
          )}
          <button
            onClick={handleCopy}
            className="text-[11px] text-slate-600 hover:text-slate-300 transition-colors"
          >
            {copied ? '✓ Copied' : 'Copy'}
          </button>
          {!editing ? (
            <button
              onClick={() => { setDraft(briefing); setEditing(true); setCollapsed(false); }}
              className="text-[11px] text-slate-600 hover:text-slate-300 transition-colors"
            >
              Edit
            </button>
          ) : (
            <>
              <button
                onClick={handleSave}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Save
              </button>
              <button
                onClick={handleDiscard}
                className="text-[11px] text-slate-600 hover:text-slate-400 transition-colors"
              >
                Discard
              </button>
            </>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="text-slate-600 hover:text-slate-400 text-sm transition-colors w-5 text-center"
          >
            {collapsed ? '▸' : '▾'}
          </button>
        </div>
      </div>

      {/* Body */}
      {!collapsed && (
        <div className="divide-y divide-slate-800/30">
          {SECTIONS.map((s) => {
            const value = (editing ? draft[s.key] : briefing[s.key]) as string ?? '';
            return (
              <div key={s.key} className="px-4 py-3">
                <div className="text-[10px] font-mono text-cyan-600/70 uppercase tracking-widest mb-1.5">
                  {s.label}
                </div>
                {editing ? (
                  <textarea
                    value={value}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [s.key]: e.target.value }))
                    }
                    rows={s.rows}
                    className="w-full bg-transparent text-xs text-slate-300 font-mono leading-relaxed outline-none resize-none border border-slate-700/40 rounded px-2 py-1.5"
                  />
                ) : (
                  <pre className="text-xs text-slate-300 font-mono leading-relaxed whitespace-pre-wrap break-words">
                    {value || <span className="text-slate-700 italic">—</span>}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}

      {collapsed && (
        <div className="px-4 py-2.5 text-xs text-slate-600 font-mono">
          {(briefing.top3 ?? '').split('\n')[0] || 'Click ▸ to expand'}
        </div>
      )}
    </div>
  );
}
