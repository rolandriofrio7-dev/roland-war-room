'use client';

import { useState } from 'react';
import type { EndOfDayReview, EnergyLevel } from '@/lib/dailyTypes';
import type { DailyBriefing } from '@/lib/dailyTypes';

interface Props {
  onEnd: (review: EndOfDayReview) => void;
  onCancel: () => void;
  todayBriefing?: DailyBriefing;
}

const ENERGY_OPTS: EnergyLevel[] = ['Low', 'Medium', 'High'];
const ENERGY_COLORS: Record<EnergyLevel, string> = {
  Low: 'text-red-400 border-red-800/60 bg-red-500/10',
  Medium: 'text-yellow-400 border-yellow-800/60 bg-yellow-500/10',
  High: 'text-green-400 border-green-800/60 bg-green-500/10',
};

export default function EndDayPanel({ onEnd, onCancel, todayBriefing }: Props) {
  const [gotDone, setGotDone] = useState('');
  const [gotBlocked, setGotBlocked] = useState('');
  const [movedForward, setMovedForward] = useState('');
  const [gotIgnored, setGotIgnored] = useState('');
  const [needsTomorrow, setNeedsTomorrow] = useState('');
  const [endEnergyLevel, setEndEnergyLevel] = useState<EnergyLevel>('Medium');
  const [tomorrowTopPriority, setTomorrowTopPriority] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');

  const canSubmit = !loading && (gotDone.trim().length > 0 || needsTomorrow.trim().length > 0);

  const handleSubmit = async () => {
    const review: EndOfDayReview = {
      gotDone: gotDone.trim(),
      gotBlocked: gotBlocked.trim(),
      movedForward: movedForward.trim(),
      gotIgnored: gotIgnored.trim(),
      needsTomorrow: needsTomorrow.trim(),
      endEnergyLevel,
      tomorrowTopPriority: tomorrowTopPriority.trim(),
      completedAt: new Date().toISOString(),
    };

    setLoading(true);
    setLoadingMsg('Getting Claude\'s read on your day…');

    try {
      const briefingContext = todayBriefing
        ? `TOP 3:\n${todayBriefing.top3}\n\nSCOREBOARD:\n${todayBriefing.scoreboard}\n\nEND OF DAY TARGET:\n${todayBriefing.endOfDayTarget}`
        : '';

      const res = await fetch('/api/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'end-day',
          review,
          briefingContext,
        }),
      });

      const data = await res.json();

      if (res.ok && data.synthesis) {
        onEnd({ ...review, aiSynthesis: data.synthesis });
        return;
      }

      console.warn('[EndDay] Claude error:', data.error ?? 'unknown');
    } catch (err) {
      console.warn('[EndDay] Network error:', err);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }

    // Fallback: save without synthesis
    onEnd(review);
  };

  return (
    <div className="border border-slate-700/40 bg-[#0a1020] rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">End of Day Review</h3>
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="text-slate-600 hover:text-slate-400 text-xs disabled:opacity-40"
        >
          cancel
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="form-label">What got done</div>
          <textarea value={gotDone} onChange={(e) => setGotDone(e.target.value)}
            disabled={loading} className="form-input w-full text-sm disabled:opacity-50"
            rows={3} placeholder="List what you actually completed…" />
        </div>
        <div>
          <div className="form-label">What got blocked</div>
          <textarea value={gotBlocked} onChange={(e) => setGotBlocked(e.target.value)}
            disabled={loading} className="form-input w-full text-sm disabled:opacity-50"
            rows={3} placeholder="What hit a wall today…" />
        </div>
        <div>
          <div className="form-label">What moved forward</div>
          <textarea value={movedForward} onChange={(e) => setMovedForward(e.target.value)}
            disabled={loading} className="form-input w-full text-sm disabled:opacity-50"
            rows={3} placeholder="Progress made, even if incomplete…" />
        </div>
        <div>
          <div className="form-label">What got ignored</div>
          <textarea value={gotIgnored} onChange={(e) => setGotIgnored(e.target.value)}
            disabled={loading} className="form-input w-full text-sm disabled:opacity-50"
            rows={3} placeholder="Things you skipped (no judgment)…" />
        </div>
      </div>

      <div>
        <div className="form-label">What needs tomorrow</div>
        <textarea value={needsTomorrow} onChange={(e) => setNeedsTomorrow(e.target.value)}
          disabled={loading} className="form-input w-full text-sm disabled:opacity-50"
          rows={3} placeholder="Top carry-overs for tomorrow…" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="form-label">End Energy</div>
          <div className="flex gap-1.5 mt-1">
            {ENERGY_OPTS.map((opt) => (
              <button key={opt} type="button" onClick={() => setEndEnergyLevel(opt)}
                disabled={loading}
                className={`px-3 py-1.5 rounded border text-xs font-mono transition-all disabled:opacity-50 ${
                  endEnergyLevel === opt ? ENERGY_COLORS[opt] : 'text-slate-600 border-slate-800/40 hover:text-slate-400'
                }`}>
                {opt}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="form-label">Tomorrow's Top Priority</div>
          <input type="text" value={tomorrowTopPriority}
            onChange={(e) => setTomorrowTopPriority(e.target.value)}
            disabled={loading}
            placeholder="One thing — the most important"
            className="form-input w-full text-sm disabled:opacity-50" />
        </div>
      </div>

      <div className="flex gap-2 pt-1 items-center">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {loading ? (
            <>
              <span className="w-3 h-3 border border-cyan-400 border-t-transparent rounded-full animate-spin" />
              {loadingMsg || 'Saving…'}
            </>
          ) : (
            '⚡ Save + Get Claude\'s Read'
          )}
        </button>
        {!loading && (
          <button type="button" onClick={onCancel} className="btn-ghost btn-sm text-slate-600">
            Cancel
          </button>
        )}
      </div>

      {!loading && (
        <p className="text-[10px] text-slate-700 font-mono">
          Claude will synthesize your day in ~3 paragraphs. If unavailable, review saves without it.
        </p>
      )}
    </div>
  );
}
