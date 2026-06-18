'use client';

import { useState, useCallback, useRef } from 'react';
import { useDaily, getTodayDate } from '@/lib/dailyStore';
import { useWarRoom } from '@/lib/store';
import { useCalendar } from '@/lib/calendarStore';
import type {
  DailyLog,
  MorningCheckIn,
  DailyBriefing,
  EndOfDayReview,
  EnergyLevel,
  SleepQuality,
  DayFocus,
} from '@/lib/dailyTypes';
import type { Section, Priority } from '@/lib/types';
import CalendarView from '@/components/CalendarView';
import ErrorBoundary from '@/components/ErrorBoundary';

// ─── Defaults for initializing missing sections ────────────────────────────────
const EMPTY_CHECKIN: MorningCheckIn = {
  wakeTime: '',
  energyLevel: 'Medium',
  sleepQuality: 'Good',
  hardAppointments: '',
  mainConstraint: '',
  dayFocus: 'Balanced',
};

const EMPTY_BRIEFING: DailyBriefing = {
  scoreboard: '',
  top3: '',
  timeBlockPlan: '',
  projectActions: '',
  doNotTouch: '',
  blockers: '',
  endOfDayTarget: '',
  generatedAt: new Date().toISOString(),
};

const EMPTY_EOD: EndOfDayReview = {
  gotDone: '',
  gotBlocked: '',
  movedForward: '',
  gotIgnored: '',
  needsTomorrow: '',
  endEnergyLevel: 'Medium',
  tomorrowTopPriority: '',
  completedAt: new Date().toISOString(),
};

// ─── Display helpers ──────────────────────────────────────────────────────────
const ENERGY_COLORS: Record<string, string> = {
  Low: 'text-red-400',
  Medium: 'text-yellow-400',
  High: 'text-green-400',
};
const FOCUS_COLORS: Record<string, string> = {
  'TEAS-heavy': 'text-cyan-400',
  'Job-heavy': 'text-blue-400',
  'Creative-heavy': 'text-purple-400',
  Balanced: 'text-slate-400',
};

function chipActive(active: boolean) {
  return active
    ? 'text-cyan-400 border-cyan-800/60 bg-cyan-500/10'
    : 'text-slate-600 border-slate-800/40 hover:text-slate-400';
}

// ─── SmallSelect ──────────────────────────────────────────────────────────────
function ChipSelect<T extends string>({
  value,
  options,
  onChange,
  colors = {},
}: {
  value: T;
  options: T[];
  onChange: (v: T) => void;
  colors?: Record<string, string>;
}) {
  return (
    <div className="flex gap-1 flex-wrap">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={`px-2 py-1 rounded border text-xs font-mono transition-all ${
            value === o
              ? colors[o] ?? 'text-cyan-400 border-cyan-800/60 bg-cyan-500/10'
              : 'text-slate-600 border-slate-800/40 hover:text-slate-400'
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

// ─── TextArea field ───────────────────────────────────────────────────────────
function Field({
  label,
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <div>
      <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">{label}</div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="w-full bg-slate-900/40 border border-slate-700/40 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono leading-relaxed outline-none focus:border-slate-600 resize-none"
      />
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHead({ label, badge }: { label: string; badge?: string }) {
  return (
    <div className="flex items-center gap-2 py-1 border-b border-slate-800/40 mb-3">
      <span className="text-[10px] font-mono text-cyan-600/70 uppercase tracking-widest">{label}</span>
      {badge && <span className="text-[9px] text-slate-600 font-mono">{badge}</span>}
    </div>
  );
}

// ─── LogCard ──────────────────────────────────────────────────────────────────
function LogCard({
  log,
  isToday,
  onUpdate,
  onDelete,
  onDuplicate,
  onReopen,
}: {
  log: DailyLog;
  isToday: boolean;
  onUpdate: (id: string, patch: Partial<DailyLog>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onReopen: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DailyLog>(log);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const startEditing = () => {
    setDraft({ ...log });
    setEditing(true);
    setExpanded(true);
  };

  const saveEdit = () => {
    onUpdate(log.id, draft);
    setEditing(false);
  };

  const cancelEdit = () => {
    setDraft({ ...log });
    setEditing(false);
  };

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete(log.id);
    } else {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
    }
  };

  // Draft update helpers
  const patchCheckIn = useCallback(
    <K extends keyof MorningCheckIn>(key: K, value: MorningCheckIn[K]) => {
      setDraft((d) => ({ ...d, checkIn: { ...(d.checkIn ?? EMPTY_CHECKIN), [key]: value } }));
    },
    []
  );

  const patchBriefing = useCallback(
    <K extends keyof DailyBriefing>(key: K, value: DailyBriefing[K]) => {
      setDraft((d) => ({ ...d, briefing: { ...(d.briefing ?? EMPTY_BRIEFING), [key]: value } }));
    },
    []
  );

  const patchEod = useCallback(
    <K extends keyof EndOfDayReview>(key: K, value: EndOfDayReview[K]) => {
      setDraft((d) => ({ ...d, endOfDay: { ...(d.endOfDay ?? EMPTY_EOD), [key]: value } }));
    },
    []
  );

  const dateLabel = new Date(log.date + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div
      className={`border rounded-xl overflow-hidden transition-colors ${
        isToday
          ? 'border-cyan-800/50 bg-cyan-950/10'
          : log.isImportant
          ? 'border-yellow-800/40 bg-yellow-500/3'
          : 'border-slate-800/40 bg-slate-900/20'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-slate-300">{dateLabel}</span>
            {isToday && (
              <span className="text-[10px] text-cyan-400 border border-cyan-800/50 rounded px-1.5 py-0.5">
                ◈ Today
              </span>
            )}
            {log.isImportant && (
              <span className="text-[10px] text-yellow-500 border border-yellow-800/40 rounded px-1.5 py-0.5">
                ★ Important
              </span>
            )}
            {log.dayStarted && (
              <span className="text-[10px] text-green-600 border border-green-900/40 rounded px-1.5 py-0.5">
                Started
              </span>
            )}
            {log.dayEnded && (
              <span className="text-[10px] text-cyan-600 border border-cyan-900/40 rounded px-1.5 py-0.5">
                Reviewed
              </span>
            )}
          </div>
          {log.checkIn && (
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className={`text-[10px] font-mono ${FOCUS_COLORS[log.checkIn.dayFocus] ?? 'text-slate-600'}`}>
                {log.checkIn.dayFocus}
              </span>
              <span className={`text-[10px] font-mono ${ENERGY_COLORS[log.checkIn.energyLevel] ?? 'text-slate-600'}`}>
                {log.checkIn.energyLevel} energy
              </span>
              <span className="text-[10px] text-slate-700 font-mono">wake {log.checkIn.wakeTime}</span>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">
          {editing ? (
            <>
              <button onClick={saveEdit} className="text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors">
                Save
              </button>
              <button onClick={cancelEdit} className="text-[11px] text-slate-600 hover:text-slate-400 transition-colors">
                Cancel
              </button>
            </>
          ) : (
            <>
              <button onClick={startEditing} className="text-[11px] text-slate-500 hover:text-slate-200 transition-colors">
                Edit
              </button>
              <button
                onClick={() => onUpdate(log.id, { isImportant: !log.isImportant })}
                className={`text-[11px] transition-colors ${
                  log.isImportant ? 'text-yellow-500 hover:text-yellow-400' : 'text-slate-700 hover:text-yellow-600'
                }`}
                title={log.isImportant ? 'Unmark important' : 'Mark important'}
              >
                ★
              </button>
              {log.dayEnded && (
                <button onClick={() => onReopen(log.id)} className="text-[11px] text-slate-600 hover:text-cyan-400 transition-colors" title="Re-open day for editing">
                  ↺ Re-open
                </button>
              )}
              <button onClick={() => onDuplicate(log.id)} className="text-[11px] text-slate-600 hover:text-slate-300 transition-colors">
                Duplicate
              </button>
              <button
                onClick={handleDelete}
                className={`text-[11px] transition-colors ${
                  confirmDelete ? 'text-red-400' : 'text-slate-700 hover:text-red-500'
                }`}
              >
                {confirmDelete ? 'Confirm?' : 'Delete'}
              </button>
            </>
          )}
          {!editing && (
            <button
              onClick={() => setExpanded((e) => !e)}
              className="text-slate-600 hover:text-slate-400 text-sm transition-colors w-5 text-center"
            >
              {expanded ? '▾' : '▸'}
            </button>
          )}
        </div>
      </div>

      {/* Expanded / Edit content */}
      {expanded && !editing && <ReadView log={log} />}
      {editing && <EditView draft={draft} setDraft={setDraft} patchCheckIn={patchCheckIn} patchBriefing={patchBriefing} patchEod={patchEod} onSave={saveEdit} onCancel={cancelEdit} />}
    </div>
  );
}

// ─── Read view ────────────────────────────────────────────────────────────────
function ReadView({ log }: { log: DailyLog }) {
  return (
    <div className="border-t border-slate-800/30 divide-y divide-slate-800/20">
      {log.briefing && (
        <>
          <div className="px-4 py-3">
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Top 3</div>
            <pre className="text-xs text-slate-400 font-mono leading-relaxed whitespace-pre-wrap break-words">
              {log.briefing.top3 || '—'}
            </pre>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Scoreboard</div>
            <pre className="text-xs text-slate-500 font-mono leading-relaxed whitespace-pre-wrap break-words">
              {log.briefing.scoreboard || '—'}
            </pre>
          </div>
          {log.briefing.blockers && (
            <div className="px-4 py-3">
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Blockers</div>
              <pre className="text-xs text-slate-500 font-mono leading-relaxed whitespace-pre-wrap break-words">
                {log.briefing.blockers}
              </pre>
            </div>
          )}
        </>
      )}
      {log.endOfDay && (
        <div className="px-4 py-3 space-y-3">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">End of Day</div>
          {[
            { label: 'Done', value: log.endOfDay.gotDone },
            { label: 'Blocked', value: log.endOfDay.gotBlocked },
            { label: 'Moved Forward', value: log.endOfDay.movedForward },
            { label: 'Ignored', value: log.endOfDay.gotIgnored },
            { label: 'Tomorrow', value: log.endOfDay.needsTomorrow },
          ]
            .filter((f) => f.value?.trim())
            .map((f) => (
              <div key={f.label}>
                <div className="text-[10px] text-slate-600 mb-0.5">{f.label}</div>
                <pre className="text-xs text-slate-400 font-mono leading-relaxed whitespace-pre-wrap break-words">
                  {f.value}
                </pre>
              </div>
            ))}
          {log.endOfDay.tomorrowTopPriority && (
            <div>
              <div className="text-[10px] text-slate-600 mb-0.5">Tomorrow's Priority</div>
              <p className="text-sm text-slate-300">{log.endOfDay.tomorrowTopPriority}</p>
            </div>
          )}
          {log.endOfDay.aiSynthesis && (
            <div className="border border-cyan-900/30 bg-cyan-500/5 rounded-lg px-3 py-3">
              <div className="text-[10px] font-mono text-cyan-600/70 uppercase tracking-widest mb-2">✦ Claude's Read</div>
              <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{log.endOfDay.aiSynthesis}</p>
            </div>
          )}
          <div className="flex items-center gap-2 text-[10px] text-slate-600 font-mono pt-1">
            <span>
              End energy:{' '}
              <span className={ENERGY_COLORS[log.endOfDay.endEnergyLevel]}>{log.endOfDay.endEnergyLevel}</span>
            </span>
          </div>
        </div>
      )}
      {log.notes?.trim() && (
        <div className="px-4 py-3">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Notes</div>
          <p className="text-xs text-slate-400">{log.notes}</p>
        </div>
      )}
    </div>
  );
}

// ─── Edit view ────────────────────────────────────────────────────────────────
function EditView({
  draft,
  setDraft,
  patchCheckIn,
  patchBriefing,
  patchEod,
  onSave,
  onCancel,
}: {
  draft: DailyLog;
  setDraft: React.Dispatch<React.SetStateAction<DailyLog>>;
  patchCheckIn: <K extends keyof MorningCheckIn>(k: K, v: MorningCheckIn[K]) => void;
  patchBriefing: <K extends keyof DailyBriefing>(k: K, v: DailyBriefing[K]) => void;
  patchEod: <K extends keyof EndOfDayReview>(k: K, v: EndOfDayReview[K]) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const ci = draft.checkIn;
  const br = draft.briefing;
  const eod = draft.endOfDay;

  return (
    <div className="border-t border-slate-800/30 divide-y divide-slate-800/20">
      {/* Check-in section */}
      <div className="px-4 py-4 space-y-4">
        <SectionHead
          label="Check-In"
          badge={!ci ? '(none — click Initialize to add)' : undefined}
        />
        {!ci ? (
          <button
            onClick={() => setDraft((d) => ({ ...d, checkIn: { ...EMPTY_CHECKIN } }))}
            className="text-xs text-cyan-500 hover:text-cyan-300 border border-cyan-900/40 rounded-lg px-3 py-2 transition-colors"
          >
            + Initialize Check-In
          </button>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Wake Time</div>
                <input
                  type="time"
                  value={ci.wakeTime}
                  onChange={(e) => patchCheckIn('wakeTime', e.target.value)}
                  className="bg-slate-900/40 border border-slate-700/40 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono outline-none focus:border-slate-600 w-full"
                />
              </div>
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Day Focus</div>
                <ChipSelect<DayFocus>
                  value={ci.dayFocus}
                  options={['TEAS-heavy', 'Job-heavy', 'Creative-heavy', 'Balanced']}
                  onChange={(v) => patchCheckIn('dayFocus', v)}
                  colors={FOCUS_COLORS as Record<string, string>}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Energy</div>
                <ChipSelect<EnergyLevel>
                  value={ci.energyLevel}
                  options={['Low', 'Medium', 'High']}
                  onChange={(v) => patchCheckIn('energyLevel', v)}
                  colors={{ Low: 'text-red-400 border-red-800/60 bg-red-500/10', Medium: 'text-yellow-400 border-yellow-800/60 bg-yellow-500/10', High: 'text-green-400 border-green-800/60 bg-green-500/10' }}
                />
              </div>
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Sleep</div>
                <ChipSelect<SleepQuality>
                  value={ci.sleepQuality}
                  options={['Poor', 'Okay', 'Good']}
                  onChange={(v) => patchCheckIn('sleepQuality', v)}
                />
              </div>
            </div>
            <Field
              label="Hard Appointments"
              value={ci.hardAppointments}
              onChange={(v) => patchCheckIn('hardAppointments', v)}
              rows={2}
              placeholder="Fixed commitments, meetings…"
            />
            <Field
              label="Main Constraint"
              value={ci.mainConstraint}
              onChange={(v) => patchCheckIn('mainConstraint', v)}
              rows={2}
              placeholder="What's limiting you today?"
            />
          </>
        )}
      </div>

      {/* Briefing section */}
      <div className="px-4 py-4 space-y-3">
        <SectionHead
          label="Morning Briefing"
          badge={br?.aiGenerated ? '✦ AI generated' : undefined}
        />
        {!br ? (
          <button
            onClick={() => setDraft((d) => ({ ...d, briefing: { ...EMPTY_BRIEFING } }))}
            className="text-xs text-cyan-500 hover:text-cyan-300 border border-cyan-900/40 rounded-lg px-3 py-2 transition-colors"
          >
            + Initialize Briefing
          </button>
        ) : (
          <>
            <Field label="Scoreboard" value={br.scoreboard} onChange={(v) => patchBriefing('scoreboard', v)} rows={6} />
            <Field label="Top 3" value={br.top3} onChange={(v) => patchBriefing('top3', v)} rows={4} />
            <Field label="Time Block Plan" value={br.timeBlockPlan} onChange={(v) => patchBriefing('timeBlockPlan', v)} rows={8} />
            <Field label="Project Actions" value={br.projectActions} onChange={(v) => patchBriefing('projectActions', v)} rows={5} />
            <Field label="Do Not Touch Today" value={br.doNotTouch} onChange={(v) => patchBriefing('doNotTouch', v)} rows={3} />
            <Field label="Blockers" value={br.blockers} onChange={(v) => patchBriefing('blockers', v)} rows={3} />
            <Field label="End of Day Target" value={br.endOfDayTarget} onChange={(v) => patchBriefing('endOfDayTarget', v)} rows={3} />
          </>
        )}
      </div>

      {/* End of Day section */}
      <div className="px-4 py-4 space-y-3">
        <SectionHead label="End of Day Review" />
        {!eod ? (
          <button
            onClick={() => setDraft((d) => ({ ...d, endOfDay: { ...EMPTY_EOD } }))}
            className="text-xs text-cyan-500 hover:text-cyan-300 border border-cyan-900/40 rounded-lg px-3 py-2 transition-colors"
          >
            + Initialize End of Day
          </button>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="What Got Done" value={eod.gotDone} onChange={(v) => patchEod('gotDone', v)} rows={4} />
              <Field label="What Got Blocked" value={eod.gotBlocked} onChange={(v) => patchEod('gotBlocked', v)} rows={4} />
              <Field label="What Moved Forward" value={eod.movedForward} onChange={(v) => patchEod('movedForward', v)} rows={4} />
              <Field label="What Got Ignored" value={eod.gotIgnored} onChange={(v) => patchEod('gotIgnored', v)} rows={4} />
            </div>
            <Field label="What Needs Tomorrow" value={eod.needsTomorrow} onChange={(v) => patchEod('needsTomorrow', v)} rows={4} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">End Energy</div>
                <ChipSelect<EnergyLevel>
                  value={eod.endEnergyLevel}
                  options={['Low', 'Medium', 'High']}
                  onChange={(v) => patchEod('endEnergyLevel', v)}
                  colors={{ Low: 'text-red-400 border-red-800/60 bg-red-500/10', Medium: 'text-yellow-400 border-yellow-800/60 bg-yellow-500/10', High: 'text-green-400 border-green-800/60 bg-green-500/10' }}
                />
              </div>
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Tomorrow's Priority</div>
                <input
                  type="text"
                  value={eod.tomorrowTopPriority}
                  onChange={(e) => patchEod('tomorrowTopPriority', e.target.value)}
                  placeholder="One thing — most important"
                  className="w-full bg-slate-900/40 border border-slate-700/40 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono outline-none focus:border-slate-600"
                />
              </div>
            </div>
            {eod.aiSynthesis && (
              <div className="border border-cyan-900/30 bg-cyan-500/5 rounded-lg px-3 py-3">
                <div className="text-[10px] font-mono text-cyan-600/70 uppercase tracking-widest mb-2">✦ Claude's Read (read only)</div>
                <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">{eod.aiSynthesis}</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Notes */}
      <div className="px-4 py-4">
        <SectionHead label="Notes / Reflections" />
        <Field
          label=""
          value={draft.notes ?? ''}
          onChange={(v) => setDraft((d) => ({ ...d, notes: v }))}
          rows={4}
          placeholder="Additional context, reflections, anything you want to remember…"
        />
      </div>

      {/* Status flags */}
      <div className="px-4 py-4">
        <SectionHead label="Status Flags" />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, dayStarted: !d.dayStarted }))}
            className={`px-3 py-1.5 rounded border text-xs font-mono transition-all ${chipActive(draft.dayStarted)}`}
          >
            {draft.dayStarted ? '✓' : '○'} Day Started
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, dayEnded: !d.dayEnded }))}
            className={`px-3 py-1.5 rounded border text-xs font-mono transition-all ${chipActive(draft.dayEnded)}`}
          >
            {draft.dayEnded ? '✓' : '○'} Day Reviewed
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, isImportant: !d.isImportant }))}
            className={`px-3 py-1.5 rounded border text-xs font-mono transition-all ${
              draft.isImportant
                ? 'text-yellow-400 border-yellow-800/60 bg-yellow-500/10'
                : 'text-slate-600 border-slate-800/40 hover:text-slate-400'
            }`}
          >
            {draft.isImportant ? '★' : '☆'} Important
          </button>
        </div>
      </div>

      {/* Save / Cancel */}
      <div className="px-4 py-3 flex items-center gap-2 bg-slate-900/30">
        <button
          onClick={onSave}
          className="btn-primary text-sm"
        >
          ✓ Save Changes
        </button>
        <button
          onClick={onCancel}
          className="text-sm text-slate-600 hover:text-slate-400 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
type PageTab = 'calendar' | 'logs';

export default function DailyPage() {
  const { logs, loaded: logsLoaded, updateLog, deleteLog, duplicateLog, reopenDay, addNoteToDate, addPriorityToDate, addBlockerToDate } = useDaily();
  const { tasks, loaded: tasksLoaded, toggleTask, scheduleTask, addTask } = useWarRoom();
  const { events, loaded: eventsLoaded, addEvent, updateEvent, deleteEvent, toggleEvent } = useCalendar();

  const [tab,    setTab]    = useState<PageTab>('calendar');
  const [filter, setFilter] = useState<'all' | 'started' | 'reviewed' | 'important'>('all');

  // Ref used to scroll to a log entry when navigating from calendar
  const logRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const today = getTodayDate();

  const handleOpenDayLog = useCallback((date: string) => {
    setTab('logs');
    // Scroll after render
    setTimeout(() => {
      const el = logRefs.current[date];
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  }, []);

  const handleAddCalendarTask = useCallback((section: Section, text: string, priority: Priority, scheduledDate?: string) => {
    addTask(section, text, priority, 'today', scheduledDate);
  }, [addTask]);

  const loaded = logsLoaded && tasksLoaded && eventsLoaded;

  if (!loaded) {
    return (
      <div className="p-8 flex items-center gap-3 text-slate-700">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-xs font-mono tracking-widest uppercase">Loading session records…</span>
      </div>
    );
  }

  const filtered = logs.filter((l) => {
    if (filter === 'started') return l.dayStarted;
    if (filter === 'reviewed') return l.dayEnded;
    if (filter === 'important') return l.isImportant;
    return true;
  });

  const importantCount = logs.filter((l) => l.isImportant).length;

  return (
    <ErrorBoundary section="Daily Logs">
    <div className="p-8 max-w-6xl space-y-6">

      {/* ── Page header ────────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <div className="dot-online" />
          <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Operations Archive</span>
        </div>
        <div className="page-header flex items-end justify-between flex-wrap gap-3">
          <div>
            <div className="card-label mb-1">Daily Logs</div>
            <h1 className="page-title">Calendar &amp; Session Records</h1>
            <p className="page-subtitle">
              {logs.length} log{logs.length !== 1 ? 's' : ''} ·{' '}
              {logs.filter(l => l.dayEnded).length} reviewed ·{' '}
              {events.length} calendar event{events.length !== 1 ? 's' : ''}
            </p>
          </div>
          {/* Tab toggle */}
          <div className="flex gap-1 bg-slate-900/40 rounded-lg p-0.5 flex-shrink-0">
            <button
              onClick={() => setTab('calendar')}
              className={`text-[11px] font-mono px-3 py-1.5 rounded transition-all ${tab === 'calendar' ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-700/40' : 'text-slate-500 hover:text-slate-300'}`}
            >
              ◈ Calendar
            </button>
            <button
              onClick={() => setTab('logs')}
              className={`text-[11px] font-mono px-3 py-1.5 rounded transition-all ${tab === 'logs' ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-700/40' : 'text-slate-500 hover:text-slate-300'}`}
            >
              ◫ Session Logs
            </button>
          </div>
        </div>
      </div>

      {/* ── Calendar view ──────────────────────────────────────────────────── */}
      {tab === 'calendar' && (
        <CalendarView
          logs={logs}
          tasks={tasks}
          events={events}
          today={today}
          onToggleTask={toggleTask}
          onScheduleTask={scheduleTask}
          onAddTask={handleAddCalendarTask}
          onToggleEvent={toggleEvent}
          onDeleteEvent={deleteEvent}
          onAddEvent={addEvent}
          onAddLogNote={addNoteToDate}
          onAddLogPriority={addPriorityToDate}
          onAddLogBlocker={addBlockerToDate}
          onOpenDayLog={handleOpenDayLog}
        />
      )}

      {/* ── Log list view ──────────────────────────────────────────────────── */}
      {tab === 'logs' && (
        <>
          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: 'all',       label: 'All Records' },
                { value: 'started',   label: 'Day Started' },
                { value: 'reviewed',  label: 'Reviewed' },
                { value: 'important', label: '★ Important' },
              ] as const
            ).map(({ value, label }) => {
              const count =
                value === 'all'       ? logs.length
                : value === 'started' ? logs.filter((l) => l.dayStarted).length
                : value === 'reviewed'? logs.filter((l) => l.dayEnded).length
                : logs.filter((l) => l.isImportant).length;

              return (
                <button
                  key={value}
                  onClick={() => setFilter(value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                    filter === value
                      ? 'text-cyan-400 border-cyan-800/60 bg-cyan-500/10'
                      : 'text-slate-600 border-slate-800/40 hover:text-slate-400'
                  }`}
                >
                  {label}
                  <span className="ml-1.5 opacity-50">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Log entries */}
          {filtered.length === 0 ? (
            <div className="empty-state py-20">
              <div className="empty-state-icon">◫</div>
              <p className="empty-state-label">
                {logs.length === 0
                  ? 'No session records yet. Start a day from the Dashboard.'
                  : 'No records match this filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((log) => (
                <div key={log.id} ref={el => { logRefs.current[log.date] = el; }}>
                  <LogCard
                    log={log}
                    isToday={log.date === today}
                    onUpdate={updateLog}
                    onDelete={deleteLog}
                    onDuplicate={duplicateLog}
                    onReopen={reopenDay}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
    </ErrorBoundary>
  );
}
