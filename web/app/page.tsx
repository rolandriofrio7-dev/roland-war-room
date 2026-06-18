'use client';

import { useState, useEffect, useRef } from 'react';
import { useWarRoom } from '@/lib/store';
import { useDaily, getTodayDisplay } from '@/lib/dailyStore';
import TaskList from '@/components/TaskList';
import StartDayPanel from '@/components/StartDayPanel';
import EndDayPanel from '@/components/EndDayPanel';
import DailyBriefingCard from '@/components/DailyBriefingCard';
import AgentReadStrip from '@/components/AgentReadStrip';
import DataWarnings from '@/components/DataWarnings';
import JarvisCommandCenter from '@/components/JarvisCommandCenter';
import ScoreboardPanel from '@/components/ScoreboardPanel';
import Link from 'next/link';
import { exportAll } from '@/components/DataControls';
import { exportIsStale, getLastExport } from '@/lib/activityLog';
import type { Section } from '@/lib/types';
import ErrorBoundary from '@/components/ErrorBoundary';
import BrainHealthPanel from '@/components/BrainHealthPanel';

interface ScoreboardMeta {
  section: Section;
  label: string;
  color: string;
  accent: string;
  route: string;
}

const SCOREBOARD_SECTIONS: ScoreboardMeta[] = [
  { section: 'teas',     label: 'ATI TEAS',    color: 'text-cyan-400',   accent: 'rgba(34,211,238,0.5)',   route: '/teas' },
  { section: 'jobs',     label: 'Job Search',   color: 'text-blue-400',   accent: 'rgba(96,165,250,0.5)',   route: '/jobs' },
  { section: 'clients',  label: 'Client Work',  color: 'text-green-400',  accent: 'rgba(74,222,128,0.5)',   route: '/clients' },
  { section: 'ads',      label: 'Acme Ads',   color: 'text-orange-400', accent: 'rgba(251,146,60,0.5)',   route: '/ads' },
  { section: 'stranded', label: 'Stranded',     color: 'text-purple-400', accent: 'rgba(192,132,252,0.5)', route: '/stranded' },
  { section: 'creative', label: 'Creative',     color: 'text-pink-400',   accent: 'rgba(244,114,182,0.5)', route: '/creative' },
];

export default function Dashboard() {
  const {
    loaded: tasksLoaded,
    tasks,
    getSection,
    addTask,
    toggleTask,
    editTask,
    setPriority,
    deleteTask,
    moveToTomorrow,
    rolloverUnfinished,
    archiveDone,
    clearFinished,
  } = useWarRoom();

  const {
    loaded: dailyLoaded,
    todayLog,
    startDay,
    updateBriefing,
    updateLog,
    endDay,
    reopenDay,
  } = useDaily();

  const [showStartPanel, setShowStartPanel] = useState(false);
  const [showEndPanel, setShowEndPanel] = useState(false);
  const [todayDisplay, setTodayDisplay] = useState('');
  const [rolloverMsg, setRolloverMsg] = useState(false);
  const [archiveMsg, setArchiveMsg] = useState(false);
  const [clearMsg, setClearMsg] = useState(false);
  const [backupStale, setBackupStale] = useState(false);
  const [lastExportLabel, setLastExportLabel] = useState<string | null>(null);
  const [backupDismissed, setBackupDismissed] = useState(false);

  // Scoreboard drill-down
  const [selectedScore, setSelectedScore] = useState<Section | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTodayDisplay(getTodayDisplay());
    setBackupStale(exportIsStale(48));
    const ts = getLastExport();
    if (ts) setLastExportLabel(new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' }));
  }, []);

  // Scroll panel into view when it opens
  useEffect(() => {
    if (selectedScore && panelRef.current) {
      setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    }
  }, [selectedScore]);

  const loaded = tasksLoaded && dailyLoaded;

  const top3     = getSection('top3');
  const blockers = getSection('blockers');
  const waiting  = getSection('waiting');
  const finished = getSection('finished');

  const taskProps = (section: Section) => ({
    section,
    tasks: getSection(section),
    onToggle: toggleTask,
    onEdit: editTask,
    onDelete: deleteTask,
    onPriority: setPriority,
    onMoveToTomorrow: moveToTomorrow,
    onAdd: addTask,
  });

  if (!loaded) {
    return (
      <div className="p-8 flex items-center gap-3 text-slate-600">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-xs font-mono tracking-widest uppercase">Initializing war room…</span>
      </div>
    );
  }

  const top3Done = top3.filter((t) => t.done).length;
  const allTop3Complete = top3.length > 0 && top3Done === top3.length;
  const blockerCount = blockers.length;

  const dayNotStarted = !todayLog?.dayStarted;
  const dayActive     = todayLog?.dayStarted && !todayLog?.dayEnded;
  const dayReviewed   = todayLog?.dayEnded;

  // Selected scoreboard meta
  const selectedMeta = SCOREBOARD_SECTIONS.find((s) => s.section === selectedScore) ?? null;

  return (
    <ErrorBoundary section="Dashboard">
    <div className="p-4 sm:p-8 space-y-6 sm:space-y-8 max-w-5xl">

      {/* ── Page header ─────────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-3 mb-3">
          <div className="dot-online" />
          <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Mission Active</span>
          <span className="text-slate-800">·</span>
          <span className="text-[10px] font-mono text-slate-700">
            {top3Done}/{top3.length} objectives complete
          </span>
          {blockerCount > 0 && (
            <>
              <span className="text-slate-800">·</span>
              <span className="text-[10px] font-mono text-red-500/70">
                {blockerCount} blocker{blockerCount > 1 ? 's' : ''}
              </span>
            </>
          )}
        </div>

        <div className="page-header">
          <div>
            <div className="card-label mb-1">Morning Briefing</div>
            <h1 className="text-3xl font-bold text-white tracking-tight">
              {todayDisplay || 'War Room'}
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {dayNotStarted && (
              <button onClick={() => setShowStartPanel((s) => !s)} className="btn-primary flex items-center gap-2">
                <span className="text-cyan-400">▷</span> Start Day
              </button>
            )}
            {dayActive && (
              <button onClick={() => setShowEndPanel((s) => !s)} className="btn-ghost btn-sm flex items-center gap-1.5">
                <span>◻</span> End Day
              </button>
            )}
            {dayReviewed && (
              <div className="flex items-center gap-1.5 border border-green-900/40 bg-green-950/10 rounded px-2.5 py-1">
                <span className="text-[10px] text-green-400">✓</span>
                <span className="text-[10px] font-mono text-green-600 uppercase tracking-wider">Day reviewed</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Backup reminder ─────────────────────────────────────────────────── */}
      {backupStale && !backupDismissed && (
        <div
          className="flex items-center gap-3 rounded-lg px-4 py-2.5"
          style={{ background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.2)' }}
        >
          <div className="w-1.5 h-1.5 rounded-full bg-yellow-500 flex-shrink-0" />
          <p className="text-xs text-yellow-600 flex-1 font-mono">
            {lastExportLabel ? `Last backup: ${lastExportLabel}` : 'No backup exported yet'} — export before making major changes.
          </p>
          <button
            onClick={() => { exportAll(); setBackupStale(false); setLastExportLabel(new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })); }}
            className="text-[11px] font-mono text-yellow-500 hover:text-yellow-300 border border-yellow-800/40 px-2.5 py-1 rounded transition-all flex-shrink-0"
          >
            Export Now
          </button>
          <Link href="/health" className="text-[11px] font-mono text-slate-600 hover:text-slate-400 flex-shrink-0">Health →</Link>
          <button onClick={() => setBackupDismissed(true)} className="text-slate-700 hover:text-slate-500 text-sm flex-shrink-0">✕</button>
        </div>
      )}

      {/* ── COMMAND zone — Jarvis Command Center ─────────────────────────────── */}
      <div>
        <div className="console-header">
          <div className="console-header-bar" />
          <span className="console-header-label">Command</span>
          <span className="console-header-sub">· Jarvis interface</span>
        </div>
        <JarvisCommandCenter
          tasks={tasks}
          onAddTask={addTask}
          onToggleTask={toggleTask}
          todayLog={todayLog}
          onOpenStartDay={() => { setShowStartPanel(true); setShowEndPanel(false); }}
          onOpenEndDay={() => { setShowEndPanel(true); setShowStartPanel(false); }}
          onRolloverUnfinished={rolloverUnfinished}
          onUpdateLog={updateLog}
          onReopenDay={reopenDay}
        />
      </div>

      {/* ── Start Day Panel ──────────────────────────────────────────────────── */}
      {showStartPanel && (
        <StartDayPanel
          onStart={(checkIn, briefing) => { startDay(checkIn, briefing); setShowStartPanel(false); }}
          onCancel={() => setShowStartPanel(false)}
        />
      )}

      {/* ── End Day Panel ────────────────────────────────────────────────────── */}
      {showEndPanel && (
        <EndDayPanel
          onEnd={(review) => { endDay(review); setShowEndPanel(false); }}
          onCancel={() => setShowEndPanel(false)}
          todayBriefing={todayLog?.briefing}
        />
      )}

      {/* ── Daily Briefing ───────────────────────────────────────────────────── */}
      {todayLog?.briefing && (
        <DailyBriefingCard briefing={todayLog.briefing} checkIn={todayLog.checkIn} onUpdate={updateBriefing} />
      )}

      {/* ── Agent Read Strip ─────────────────────────────────────────────────── */}
      <AgentReadStrip />

      {/* ── Data Warnings ────────────────────────────────────────────────────── */}
      <DataWarnings />

      {/* ── MISSION STATUS zone — Top 3 + Scoreboard ─────────────────────────── */}
      <div>
      <div className="console-header">
        <div className="console-header-bar" />
        <span className="console-header-label">Mission Status</span>
        <span className="console-header-sub">· objectives &amp; tracks</span>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">

        {/* Top 3 */}
        <div className="xl:col-span-3">
          <div className="flex items-center gap-3 mb-3">
            <div className="card-label mb-0">Priority Objectives</div>
            {allTop3Complete && <span className="badge-active text-[10px]">All complete</span>}
          </div>
          <TaskList
            title="TODAY'S TOP 3"
            {...taskProps('top3')}
            emptyText="No priority objectives set. What must get done today?"
            defaultPriority="high"
          />
          {allTop3Complete && (
            <div className="mt-2 px-4 py-2.5 bg-green-950/20 border border-green-800/30 rounded-lg flex items-center gap-2">
              <span className="text-green-400 text-sm">✓</span>
              <p className="text-xs text-green-500/80">Objectives clear. Move to creative or extend if energy allows.</p>
            </div>
          )}
        </div>

        {/* Scoreboard */}
        <div className="xl:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div className="card-label mb-0">Mission Scoreboard</div>
            <span className="text-[9px] font-mono text-slate-700">click to drill down</span>
          </div>
          <div className="card" style={selectedScore ? { borderColor: 'rgba(34,211,238,0.2)' } : {}}>
            <div className="grid grid-cols-2 gap-2">
              {SCOREBOARD_SECTIONS.map(({ section, label, color, accent }) => {
                const allTasks  = getSection(section);
                const open      = allTasks.filter((t) => !t.done);
                const doneCount = allTasks.filter((t) => t.done).length;
                const isSelected = selectedScore === section;
                const hasDone = doneCount > 0;

                return (
                  <button
                    key={section}
                    onClick={() => setSelectedScore(isSelected ? null : section)}
                    className="data-cell text-left transition-all duration-150 rounded-lg focus:outline-none"
                    style={{
                      borderLeftColor: isSelected ? accent.replace('0.5)', '0.9)') : hasDone ? accent : undefined,
                      borderLeftWidth: isSelected || hasDone ? '2px' : undefined,
                      background: isSelected ? `${accent.replace('0.5)', '0.07)')}` : undefined,
                      boxShadow: isSelected ? `0 0 12px ${accent.replace('0.5)', '0.12)')}` : undefined,
                    }}
                  >
                    <div className={`data-cell-label ${color} flex items-center justify-between`}>
                      <span>{label}</span>
                      {isSelected && <span className="text-[8px] opacity-60">▾</span>}
                    </div>
                    <div className="data-cell-value">
                      {open.length}
                    </div>
                    <div className="data-cell-sub">
                      {open.length === 0
                        ? (doneCount > 0 ? `all ${doneCount} done` : 'no tasks')
                        : doneCount > 0
                        ? `${doneCount} done`
                        : 'open'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* ── Scoreboard drill-down panel ──────────────────────────────────────── */}
      {selectedScore && selectedMeta && (
        <div ref={panelRef}>
          <ScoreboardPanel
            section={selectedScore}
            label={selectedMeta.label}
            route={selectedMeta.route}
            color={selectedMeta.color}
            accentColor={selectedMeta.accent}
            tasks={getSection(selectedScore)}
            onToggle={toggleTask}
            onEdit={editTask}
            onDelete={deleteTask}
            onPriority={setPriority}
            onAdd={addTask}
            onClose={() => setSelectedScore(null)}
          />
        </div>
      )}

      {/* ── OPERATIONS zone — Blockers + Waiting On ──────────────────────────── */}
      <div>
        <div className="console-header">
          <div className="console-header-bar is-dim" />
          <span className="console-header-label is-dim">Operations</span>
          <span className="console-header-sub">· blockers &amp; waiting</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <TaskList title="BLOCKERS" {...taskProps('blockers')} emptyText="No active blockers." defaultPriority="high" />
          <TaskList title="WAITING ON" {...taskProps('waiting')} emptyText="Nothing waiting on others." defaultPriority="medium" />
        </div>
      </div>

      {/* ── Task controls ────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 pt-4" style={{ borderTop: '1px solid rgba(30,41,59,0.6)' }}>
        <span className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mr-1">Rollover</span>
        <button onClick={() => { rolloverUnfinished(); setRolloverMsg(true); setTimeout(() => setRolloverMsg(false), 3000); }} className="btn-ghost btn-sm text-slate-600 hover:text-slate-300">
          {rolloverMsg ? '✓ Moved to tomorrow' : '→ Unfinished → Tomorrow'}
        </button>
        <button onClick={() => { archiveDone(); setArchiveMsg(true); setTimeout(() => setArchiveMsg(false), 3000); }} className="btn-ghost btn-sm text-slate-600 hover:text-slate-300">
          {archiveMsg ? '✓ Archived' : '⊙ Archive Completed'}
        </button>
        {finished.length > 0 && (
          <button onClick={() => { clearFinished(); setClearMsg(true); setTimeout(() => setClearMsg(false), 3000); }} className="btn-ghost btn-sm text-slate-600 hover:text-slate-300">
            {clearMsg ? '✓ Cleared' : `✕ Clear Finished (${finished.length})`}
          </button>
        )}
      </div>

      {/* ── Finished tasks ───────────────────────────────────────────────────── */}
      {finished.length > 0 && (
        <TaskList title="FINISHED" {...taskProps('finished')} emptyText="Nothing marked done yet." defaultPriority="medium" />
      )}

      {/* ── BRAIN zone — Context Integrity ───────────────────────────────────── */}
      <div>
        <div className="console-header">
          <div className="console-header-bar" />
          <span className="console-header-label">Brain</span>
          <span className="console-header-sub">· context integrity &amp; memory</span>
        </div>
        <BrainHealthPanel />
      </div>

      {/* ── Reality check ────────────────────────────────────────────────────── */}
      <div className="reality-check">
        <div className="card-label">Reality Check</div>
        <p className="text-slate-300 text-sm leading-relaxed">
          {todayLog?.briefing?.endOfDayTarget
            ? todayLog.briefing.endOfDayTarget.split('\n')[0]
            : 'Today is not for opening five new projects. Finish ATI, check job responses, and export one creative asset.'}
        </p>
      </div>

    </div>
    </ErrorBoundary>
  );
}
