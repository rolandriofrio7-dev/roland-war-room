'use client';

/**
 * VARIANT 2 — TACTICAL WAR ROOM HUD
 * Mission-control operator screen: top status bar, left command stack,
 * center Commander readout, right system radar / brain integrity.
 * Read-only.
 */

import type { MythosSnapshot } from './mythosData';
import { LANE_DOT, LANE_TEXT, INTEGRITY_LABEL } from './mythosData';
import { IntegrityGauge, ConfidenceMeter, MythPill } from './MythosTokens';

// ─── Mission status bar ─────────────────────────────────────────────────────

function StatusBar({ s }: { s: MythosSnapshot }) {
  const dayLabel = s.dayStatus === 'active' ? 'ACTIVE' : s.dayStatus === 'reviewed' ? 'REVIEWED' : 'STANDBY';
  const dayTone = s.dayStatus === 'active' ? 'text-green-400' : s.dayStatus === 'reviewed' ? 'text-cyan-400' : 'text-slate-500';
  const seg = (label: string, value: string, tone = 'text-slate-200') => (
    <div className="flex flex-col px-3 sm:px-4 py-1.5">
      <span className="text-[8px] font-mono text-slate-600 uppercase tracking-[0.2em]">{label}</span>
      <span className={`text-xs font-mono font-semibold ${tone}`}>{value}</span>
    </div>
  );
  return (
    <div className="myth-corner myth-glass flex items-stretch flex-wrap divide-x divide-slate-800/60 overflow-hidden">
      <div className="flex items-center gap-2 px-3 sm:px-4 py-1.5">
        <span className="w-2 h-2 rounded-full bg-green-400 myth-pulse" />
        <span className="text-[10px] font-mono text-green-400 uppercase tracking-[0.2em] font-semibold">Mission</span>
      </div>
      {seg('Objectives', `${s.objectivesDone}/${s.objectivesTotal}`, 'text-cyan-300')}
      {seg('Blockers', s.blockers > 0 ? `${s.blockers}` : '0', s.blockers > 0 ? 'text-red-400' : 'text-slate-500')}
      {seg('Unfinished', `${s.unfinished}`, s.unfinished > 0 ? 'text-yellow-400' : 'text-slate-500')}
      {seg('Day', dayLabel, dayTone)}
      {seg('Integrity', INTEGRITY_LABEL[s.brain.integrity], s.brain.integrity === 'good' ? 'text-green-400' : s.brain.integrity === 'warn' ? 'text-yellow-400' : 'text-red-400')}
    </div>
  );
}

// ─── Command stack (tasks + threats) ────────────────────────────────────────

function CommandStack({ s }: { s: MythosSnapshot }) {
  return (
    <div className="space-y-3">
      <div className="myth-glass p-3.5">
        <div className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.2em] mb-2.5">Command Stack · Top 3</div>
        {s.topTasks.length === 0 ? (
          <p className="text-[11px] font-mono text-slate-600 italic">No priority objectives set.</p>
        ) : (
          <div className="space-y-1.5">
            {s.topTasks.map((t, i) => (
              <div key={i} className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${t.done ? 'border-green-900/30 bg-green-950/10' : 'border-slate-800/60 bg-slate-900/30'}`}>
                <span className={`w-5 h-5 flex items-center justify-center rounded text-[10px] font-mono flex-shrink-0 ${t.done ? 'bg-green-500/15 text-green-400' : 'bg-cyan-500/10 text-cyan-400'}`}>
                  {t.done ? '✓' : i + 1}
                </span>
                <span className={`text-[11px] leading-snug ${t.done ? 'text-slate-600 line-through' : 'text-slate-200'}`}>{t.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="myth-glass p-3.5">
        <div className="text-[9px] font-mono text-red-400/80 uppercase tracking-[0.2em] mb-2.5">Threat Board · Blockers</div>
        {s.blockers === 0 ? (
          <p className="text-[11px] font-mono text-green-500/70">No active threats. Lanes clear.</p>
        ) : (
          <div className="flex items-center gap-2.5 rounded-lg border border-red-900/40 bg-red-950/15 px-3 py-2.5 myth-glow-red">
            <span className="text-red-400 text-lg">⚠</span>
            <div>
              <div className="text-sm font-mono font-semibold text-red-400">{s.blockers} active blocker{s.blockers !== 1 ? 's' : ''}</div>
              <div className="text-[10px] font-mono text-red-500/60">Resolve before advancing objectives</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Commander hero (dominant readout) ──────────────────────────────────────

function CommanderHero({ s }: { s: MythosSnapshot }) {
  return (
    <div className="myth-glass myth-glow-cyan p-5 h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.25em]">Commander · Next Move</div>
        <ConfidenceMeter confidence={s.commander.confidence} />
      </div>
      <p className="text-lg sm:text-xl leading-snug text-white font-semibold tracking-tight">{s.commander.nextMove}</p>
      {s.commander.whyThisMove && (
        <p className="text-[12px] text-slate-400 leading-relaxed mt-3">
          <span className="text-cyan-500/70 font-mono text-[10px] uppercase tracking-wider mr-1.5">Why</span>
          {s.commander.whyThisMove}
        </p>
      )}
      <div className="mt-auto pt-4 space-y-2">
        {s.commander.watchouts.slice(0, 2).map((w, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="text-yellow-500/80 text-[10px] mt-0.5">▲</span>
            <span className="text-[11px] text-yellow-400/80 leading-snug">{w}</span>
          </div>
        ))}
        <div className="flex items-center gap-2 pt-1">
          <span className="text-[9px] font-mono text-slate-600 uppercase tracking-wider">Primary lane</span>
          <span className="text-[10px] font-mono text-cyan-300 uppercase tracking-wider">{s.commander.primarySystem}</span>
        </div>
      </div>
    </div>
  );
}

// ─── System radar / brain integrity ─────────────────────────────────────────

function SystemRadar({ s }: { s: MythosSnapshot }) {
  return (
    <div className="myth-glass p-4 space-y-4">
      <div className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.2em]">System Radar</div>
      <div className="flex items-center gap-3">
        <IntegrityGauge integrity={s.brain.integrity} needsAction={s.brain.needsAction} total={s.brain.totalItems} size={104} />
        <div className="space-y-1.5 min-w-0">
          <MythPill state={s.brain.integrity} pulse={s.brain.integrity === 'alert'}>{INTEGRITY_LABEL[s.brain.integrity]}</MythPill>
          <div className="text-[10px] font-mono text-slate-500">{s.brain.totalItems} indexed</div>
          <div className="text-[10px] font-mono text-slate-500">{s.update.pending} update{s.update.pending !== 1 ? 's' : ''} pending</div>
          {s.update.needsCorrection > 0 && (
            <div className="text-[10px] font-mono text-red-400/70">{s.update.needsCorrection} need correction</div>
          )}
        </div>
      </div>
      <div className="space-y-1">
        {s.brain.systems.slice(0, 6).map(sys => (
          <div key={sys.system} className="flex items-center gap-2 py-1 border-b border-slate-800/40 last:border-0">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${sys.freshness === 'fresh' ? 'bg-green-400' : sys.freshness === 'recent' ? 'bg-yellow-400' : sys.freshness === 'stale' ? 'bg-red-400' : 'bg-slate-600'}`} />
            <span className="text-[10px] font-mono text-slate-400 flex-1 truncate">{sys.label}</span>
            {sys.needsAction > 0
              ? <span className="text-[10px] font-mono text-yellow-400/80">{sys.needsAction}</span>
              : <span className="text-[10px] font-mono text-slate-700">ok</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Tactical lanes ─────────────────────────────────────────────────────────

function Lanes({ s }: { s: MythosSnapshot }) {
  if (s.lanes.length === 0) return null;
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
      {s.lanes.map(l => (
        <div key={l.key} className="myth-glass-soft px-3 py-2.5">
          <div className="flex items-center gap-1.5 mb-1">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${LANE_DOT[l.state]}`} />
            <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider truncate">{l.label}</span>
          </div>
          <div className={`text-xs font-mono font-semibold ${LANE_TEXT[l.state]}`}>{l.value}</div>
          <div className="text-[9px] font-mono text-slate-700 mt-0.5 truncate">{l.detail}</div>
        </div>
      ))}
    </div>
  );
}

export default function TacticalHudPrototype({ snapshot, compact }: { snapshot: MythosSnapshot; compact: boolean }) {
  if (compact) {
    return (
      <div className="p-4 space-y-3">
        <StatusBar s={snapshot} />
        <CommanderHero s={snapshot} />
        <CommandStack s={snapshot} />
        <Lanes s={snapshot} />
        <SystemRadar s={snapshot} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <StatusBar s={snapshot} />
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-4"><CommandStack s={snapshot} /></div>
        <div className="col-span-5"><CommanderHero s={snapshot} /></div>
        <div className="col-span-3"><SystemRadar s={snapshot} /></div>
      </div>
      <Lanes s={snapshot} />
    </div>
  );
}
