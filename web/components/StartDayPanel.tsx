'use client';

import { useState } from 'react';
import type { MorningCheckIn, EnergyLevel, SleepQuality, DayFocus, DailyBriefing } from '@/lib/dailyTypes';
import { generateBriefing, buildWarRoomContextString } from '@/lib/briefingGen';

interface Props {
  onStart: (checkIn: MorningCheckIn, briefing: DailyBriefing) => void;
  onCancel: () => void;
}

const ENERGY_OPTS: EnergyLevel[] = ['Low', 'Medium', 'High'];
const SLEEP_OPTS: SleepQuality[] = ['Poor', 'Okay', 'Good'];
const FOCUS_OPTS: { value: DayFocus; label: string }[] = [
  { value: 'TEAS-heavy', label: 'TEAS' },
  { value: 'Job-heavy', label: 'Job' },
  { value: 'Creative-heavy', label: 'Creative' },
  { value: 'Balanced', label: 'Balanced' },
];

const ENERGY_COLORS: Record<EnergyLevel, string> = {
  Low: 'text-red-400 border-red-800/60 bg-red-500/10',
  Medium: 'text-yellow-400 border-yellow-800/60 bg-yellow-500/10',
  High: 'text-green-400 border-green-800/60 bg-green-500/10',
};
const SLEEP_COLORS: Record<SleepQuality, string> = {
  Poor: 'text-red-400 border-red-800/60 bg-red-500/10',
  Okay: 'text-yellow-400 border-yellow-800/60 bg-yellow-500/10',
  Good: 'text-green-400 border-green-800/60 bg-green-500/10',
};
const FOCUS_COLORS: Record<DayFocus, string> = {
  'TEAS-heavy': 'text-cyan-400 border-cyan-800/60 bg-cyan-500/10',
  'Job-heavy': 'text-blue-400 border-blue-800/60 bg-blue-500/10',
  'Creative-heavy': 'text-purple-400 border-purple-800/60 bg-purple-500/10',
  Balanced: 'text-slate-300 border-slate-600/60 bg-slate-500/10',
};

function ToggleBtn<T extends string>({
  value, active, colors, onClick, disabled,
}: {
  value: T;
  active: boolean;
  colors: Record<T, string>;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`px-3 py-1.5 rounded border text-xs font-mono transition-all disabled:opacity-50 ${
        active ? colors[value] : 'text-slate-600 border-slate-800/40 hover:text-slate-400'
      }`}
    >
      {value}
    </button>
  );
}

export default function StartDayPanel({ onStart, onCancel }: Props) {
  const [wakeTime, setWakeTime] = useState('');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('Medium');
  const [sleepQuality, setSleepQuality] = useState<SleepQuality>('Okay');
  const [hardAppointments, setHardAppointments] = useState('');
  const [mainConstraint, setMainConstraint] = useState('');
  const [dayFocus, setDayFocus] = useState<DayFocus>('Balanced');
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [usedFallback, setUsedFallback] = useState(false);

  const handleSubmit = async () => {
    const checkIn: MorningCheckIn = {
      wakeTime: wakeTime.trim() || '7:00 AM',
      energyLevel,
      sleepQuality,
      hardAppointments,
      mainConstraint,
      dayFocus,
    };

    // Rule-based briefing always computed first — instant fallback
    const ruleBased = generateBriefing(checkIn);

    setLoading(true);
    setUsedFallback(false);
    setLoadingMsg('Building context…');

    try {
      const warRoomContext = buildWarRoomContextString(checkIn);
      setLoadingMsg('Asking Claude to build your briefing…');

      const res = await fetch('/api/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'start-day', checkIn, warRoomContext }),
      });

      const data = await res.json();

      if (res.ok && data.briefing) {
        const aiBriefing: DailyBriefing = {
          ...data.briefing,
          generatedAt: new Date().toISOString(),
          aiGenerated: true,
        };
        onStart(checkIn, aiBriefing);
        return;
      }

      // API responded but with an error — fall through to fallback
      console.warn('[StartDay] Claude error:', data.error ?? 'unknown');
    } catch (err) {
      console.warn('[StartDay] Network error:', err);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }

    // Fallback: use rule-based output
    setUsedFallback(true);
    onStart(checkIn, ruleBased);
  };

  const disabled = loading;

  return (
    <div className="border border-cyan-900/40 bg-[#0a1020] rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Morning Check-In</h3>
        <button
          type="button"
          onClick={onCancel}
          disabled={disabled}
          className="text-slate-600 hover:text-slate-400 text-xs disabled:opacity-40"
        >
          cancel
        </button>
      </div>

      {/* Row 1: wake time + energy + sleep */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <div className="form-label">Wake Time</div>
          <input
            type="text"
            value={wakeTime}
            onChange={(e) => setWakeTime(e.target.value)}
            placeholder="7:00 AM"
            disabled={disabled}
            className="form-input w-full text-sm disabled:opacity-50"
          />
        </div>
        <div>
          <div className="form-label">Energy</div>
          <div className="flex gap-1.5 mt-1">
            {ENERGY_OPTS.map((opt) => (
              <ToggleBtn key={opt} value={opt} active={energyLevel === opt} colors={ENERGY_COLORS}
                onClick={() => setEnergyLevel(opt)} disabled={disabled} />
            ))}
          </div>
        </div>
        <div>
          <div className="form-label">Sleep</div>
          <div className="flex gap-1.5 mt-1">
            {SLEEP_OPTS.map((opt) => (
              <ToggleBtn key={opt} value={opt} active={sleepQuality === opt} colors={SLEEP_COLORS}
                onClick={() => setSleepQuality(opt)} disabled={disabled} />
            ))}
          </div>
        </div>
      </div>

      {/* Day focus */}
      <div>
        <div className="form-label">Day Focus</div>
        <div className="flex flex-wrap gap-1.5 mt-1">
          {FOCUS_OPTS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => setDayFocus(value)}
              disabled={disabled}
              className={`px-3 py-1.5 rounded border text-xs font-mono transition-all disabled:opacity-50 ${
                dayFocus === value
                  ? FOCUS_COLORS[value]
                  : 'text-slate-600 border-slate-800/40 hover:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Hard appointments */}
      <div>
        <div className="form-label">Hard Appointments (optional)</div>
        <textarea
          value={hardAppointments}
          onChange={(e) => setHardAppointments(e.target.value)}
          placeholder="e.g. 2:00 PM dentist, 6:00 PM class"
          disabled={disabled}
          className="form-input w-full text-sm disabled:opacity-50"
          rows={2}
        />
      </div>

      {/* Main constraint */}
      <div>
        <div className="form-label">Main Constraint Today (optional)</div>
        <input
          type="text"
          value={mainConstraint}
          onChange={(e) => setMainConstraint(e.target.value)}
          placeholder="e.g. only 4 hours, car is in shop, internet is slow"
          disabled={disabled}
          className="form-input w-full text-sm disabled:opacity-50"
        />
      </div>

      {/* Submit */}
      <div className="flex gap-2 pt-1 items-center">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={disabled}
          className="btn-primary flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              <span className="w-3 h-3 border border-cyan-400 border-t-transparent rounded-full animate-spin" />
              {loadingMsg || 'Building briefing…'}
            </>
          ) : (
            '⚡ Generate Today\'s Briefing'
          )}
        </button>
        {!loading && (
          <button type="button" onClick={onCancel} className="btn-ghost btn-sm text-slate-600">
            Cancel
          </button>
        )}
      </div>

      {usedFallback && (
        <p className="text-[11px] text-yellow-600 font-mono">
          Claude unavailable — used rule-based briefing as fallback.
        </p>
      )}
    </div>
  );
}
