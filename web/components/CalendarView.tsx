'use client';

import { useState, useMemo, useCallback } from 'react';
import type { DailyLog } from '@/lib/dailyTypes';
import type { Task, Priority, Section } from '@/lib/types';
import type { CalendarEvent } from '@/lib/calendarStore';
import QuickAddModal from '@/components/QuickAddModal';

// ─── Date utilities ───────────────────────────────────────────────────────────

function toYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function offsetDate(base: string, days: number): string {
  const d = new Date(base + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return toYMD(d);
}

function getMonthDays(year: number, month: number): string[] {
  // month: 0-indexed
  const firstWeekday = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth  = new Date(year, month + 1, 0).getDate();
  const days: string[] = [];

  // Pad from previous month
  for (let i = firstWeekday; i > 0; i--) {
    const d = new Date(year, month, 1 - i);
    days.push(toYMD(d));
  }
  // Current month
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(toYMD(new Date(year, month, d)));
  }
  // Pad to multiple of 7
  let next = 1;
  while (days.length % 7 !== 0) {
    days.push(toYMD(new Date(year, month + 1, next++)));
  }
  // Always show at least 5 rows (35 days)
  while (days.length < 35) {
    days.push(toYMD(new Date(year, month + 1, next++)));
  }
  return days;
}

function getWeekDays(anchor: string): string[] {
  const d = new Date(anchor + 'T12:00:00');
  const dow = d.getDay();
  const sunday = new Date(d);
  sunday.setDate(d.getDate() - dow);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(sunday);
    x.setDate(sunday.getDate() + i);
    return toYMD(x);
  });
}

function getAgendaDays(today: string, count = 60): string[] {
  return Array.from({ length: count }, (_, i) => offsetDate(today, i));
}

function fmtMonthYear(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function fmtDayFull(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

function fmtDayShort(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });
}

// ─── Task → date mapping ──────────────────────────────────────────────────────

function getTaskDate(task: Task, today: string, tomorrow: string): string | null {
  if (task.scheduledDate) return task.scheduledDate;
  if (task.dueDate === 'today')    return today;
  if (task.dueDate === 'tomorrow') return tomorrow;
  return null;
}

// ─── Day summary data ─────────────────────────────────────────────────────────

interface DaySummary {
  taskCount: number;
  doneCount: number;
  eventCount: number;
  hasLog: boolean;
  logStarted: boolean;
  logReviewed: boolean;
  isImportant: boolean;
  hasPriorities: boolean;
}

function buildDaySummaryMap(
  tasks: Task[],
  logs: DailyLog[],
  events: CalendarEvent[],
  today: string,
  tomorrow: string,
): Map<string, DaySummary> {
  const map = new Map<string, DaySummary>();

  const get = (d: string): DaySummary => {
    if (!map.has(d)) map.set(d, { taskCount: 0, doneCount: 0, eventCount: 0, hasLog: false, logStarted: false, logReviewed: false, isImportant: false, hasPriorities: false });
    return map.get(d)!;
  };

  for (const t of tasks) {
    const d = getTaskDate(t, today, tomorrow);
    if (!d) continue;
    const s = get(d);
    s.taskCount++;
    if (t.done) s.doneCount++;
  }
  for (const l of logs) {
    const s = get(l.date);
    s.hasLog = true;
    s.logStarted = l.dayStarted;
    s.logReviewed = l.dayEnded;
    s.isImportant = l.isImportant;
    s.hasPriorities = (l.priorities?.length ?? 0) > 0;
  }
  for (const e of events) {
    get(e.date).eventCount++;
  }
  return map;
}

// ─── Priority color ────────────────────────────────────────────────────────────

const PRIORITY_DOT: Record<string, string> = {
  high:   'bg-red-400',
  medium: 'bg-yellow-400',
  low:    'bg-slate-600',
};
const PRIORITY_TEXT: Record<string, string> = {
  high:   'text-red-400',
  medium: 'text-yellow-400',
  low:    'text-slate-500',
};

// ─── WeekDayHeaders ───────────────────────────────────────────────────────────

const WEEK_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ─── MiniMonth ────────────────────────────────────────────────────────────────

function MiniMonth({
  year, month, selectedDate, today, summaryMap,
  onSelectDate, onPrev, onNext,
}: {
  year: number; month: number;
  selectedDate: string; today: string;
  summaryMap: Map<string, DaySummary>;
  onSelectDate: (d: string) => void;
  onPrev: () => void; onNext: () => void;
}) {
  const days = getMonthDays(year, month);
  const curMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;

  return (
    <div className="card" style={{ border: '1px solid rgba(6,182,212,0.1)' }}>
      <div className="flex items-center justify-between mb-2">
        <button onClick={onPrev} className="text-slate-600 hover:text-slate-300 px-1 text-sm">‹</button>
        <span className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest">
          {new Date(year, month, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
        </span>
        <button onClick={onNext} className="text-slate-600 hover:text-slate-300 px-1 text-sm">›</button>
      </div>
      <div className="grid grid-cols-7 gap-px">
        {WEEK_LABELS.map(l => (
          <div key={l} className="text-center text-[8px] font-mono text-slate-700 pb-0.5">{l[0]}</div>
        ))}
        {days.map(d => {
          const isCurrentMonth = d.startsWith(curMonthStr);
          const isToday    = d === today;
          const isSelected = d === selectedDate;
          const s = summaryMap.get(d);
          const hasActivity = s && (s.taskCount > 0 || s.hasLog || s.eventCount > 0);
          return (
            <button
              key={d}
              onClick={() => onSelectDate(d)}
              className={`relative h-6 w-full flex items-center justify-center rounded text-[9px] font-mono transition-all
                ${isSelected ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-700/50' :
                  isToday    ? 'bg-slate-700/30 text-white border border-slate-600/40' :
                  isCurrentMonth ? 'text-slate-400 hover:bg-slate-800/40' : 'text-slate-700'}`}
            >
              {new Date(d + 'T12:00:00').getDate()}
              {hasActivity && !isSelected && !isToday && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-cyan-600/60" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── DayPanel ─────────────────────────────────────────────────────────────────

function DayPanel({
  date, log, tasks, events, today, tomorrow,
  onToggleTask, onScheduleTask, onToggleEvent, onDeleteEvent, onOpenDayLog,
}: {
  date: string;
  log: DailyLog | null;
  tasks: Task[];
  events: CalendarEvent[];
  today: string; tomorrow: string;
  onToggleTask: (id: string) => void;
  onScheduleTask: (id: string, date: string) => void;
  onToggleEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onOpenDayLog: (date: string) => void;
}) {
  const isToday = date === today;
  const isOverdue = date < today;

  return (
    <div className="card space-y-3" style={{ border: '1px solid rgba(6,182,212,0.12)' }}>
      {/* Date header */}
      <div>
        <div className="text-[10px] font-mono text-cyan-500/50 uppercase tracking-widest mb-0.5">Selected Day</div>
        <div className="text-sm font-semibold text-slate-200">{fmtDayFull(date)}</div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {isToday && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-cyan-700/50 bg-cyan-500/10 text-cyan-300">◈ Today</span>}
          {isOverdue && !isToday && <span className="text-[9px] font-mono text-orange-400/60">past</span>}
          {log?.dayStarted && <span className="text-[9px] font-mono text-green-500/70 border border-green-900/30 rounded px-1.5 py-0.5">Started</span>}
          {log?.dayEnded   && <span className="text-[9px] font-mono text-cyan-500/70 border border-cyan-900/30 rounded px-1.5 py-0.5">Reviewed</span>}
          {log?.isImportant && <span className="text-[9px] font-mono text-yellow-500/70">★</span>}
        </div>
      </div>

      {/* Priorities from calendar notes */}
      {(log?.priorities?.length ?? 0) > 0 && (
        <div>
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Priorities</div>
          <ul className="space-y-0.5">
            {log!.priorities!.map((p, i) => (
              <li key={i} className="text-[11px] font-mono text-cyan-400/80 flex gap-1.5"><span>▸</span><span>{p}</span></li>
            ))}
          </ul>
        </div>
      )}

      {/* Log notes snippet */}
      {log?.briefing?.top3 && (
        <div>
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Top 3</div>
          <p className="text-[10px] font-mono text-slate-500 leading-relaxed line-clamp-3">{log.briefing.top3}</p>
        </div>
      )}

      {/* Calendar notes */}
      {(log?.calendarNotes?.length ?? 0) > 0 && (
        <div>
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Notes</div>
          <ul className="space-y-0.5">
            {log!.calendarNotes!.slice(-4).map((n, i) => (
              <li key={i} className="text-[10px] font-mono text-slate-500">{n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Blockers */}
      {(log?.blockerNotes?.length ?? 0) > 0 && (
        <div>
          <div className="text-[9px] font-mono text-yellow-600/60 uppercase tracking-widest mb-1">Blockers</div>
          <ul className="space-y-0.5">
            {log!.blockerNotes!.map((b, i) => (
              <li key={i} className="text-[10px] font-mono text-yellow-500/70 flex gap-1"><span>⚠</span><span>{b}</span></li>
            ))}
          </ul>
        </div>
      )}

      {/* Tasks */}
      {tasks.length > 0 && (
        <div>
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">
            Tasks ({tasks.filter(t => !t.done).length} open · {tasks.filter(t => t.done).length} done)
          </div>
          <div className="space-y-1">
            {tasks.slice(0, 8).map(t => (
              <div key={t.id} className="flex items-center gap-2 group">
                <button
                  onClick={() => onToggleTask(t.id)}
                  className={`w-3.5 h-3.5 rounded border flex-shrink-0 transition-all ${
                    t.done ? 'bg-green-500/20 border-green-600/50' : 'border-slate-700/60 hover:border-cyan-700/60'
                  }`}
                >
                  {t.done && <span className="text-green-400 text-[8px] flex items-center justify-center w-full h-full">✓</span>}
                </button>
                <span className={`text-[11px] font-mono flex-1 truncate ${t.done ? 'line-through text-slate-700' : 'text-slate-300'}`}>
                  {t.text}
                </span>
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${PRIORITY_DOT[t.priority] ?? 'bg-slate-700'}`} />
                {!t.done && (
                  <button
                    onClick={() => onScheduleTask(t.id, tomorrow)}
                    className="text-[8px] font-mono text-slate-700 hover:text-slate-400 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                    title="Move to tomorrow"
                  >
                    →tom
                  </button>
                )}
              </div>
            ))}
            {tasks.length > 8 && (
              <div className="text-[9px] font-mono text-slate-700">+{tasks.length - 8} more</div>
            )}
          </div>
        </div>
      )}

      {/* Calendar events */}
      {events.length > 0 && (
        <div>
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Events / Blocks</div>
          <div className="space-y-1">
            {events.map(e => (
              <div key={e.id} className="flex items-center gap-2 group">
                <button
                  onClick={() => onToggleEvent(e.id)}
                  className={`w-3.5 h-3.5 rounded border flex-shrink-0 transition-all ${
                    e.completed ? 'bg-green-500/20 border-green-600/50' : 'border-slate-700/60 hover:border-purple-700/60'
                  }`}
                >
                  {e.completed && <span className="text-green-400 text-[8px] flex items-center justify-center w-full h-full">✓</span>}
                </button>
                <span className={`text-[11px] font-mono flex-1 truncate ${e.completed ? 'line-through text-slate-700' : 'text-slate-400'}`}>
                  {e.startTime && <span className="text-slate-600 mr-1">{e.startTime}</span>}
                  {e.title}
                </span>
                <span className="text-[8px] font-mono text-slate-700 border border-slate-800/40 rounded px-1">{e.type}</span>
                <button
                  onClick={() => onDeleteEvent(e.id)}
                  className="text-[8px] text-slate-700 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {tasks.length === 0 && events.length === 0 && !log && (
        <div className="py-4 text-center">
          <div className="text-2xl text-slate-800 mb-1">◫</div>
          <div className="text-[10px] font-mono text-slate-700">Nothing scheduled</div>
        </div>
      )}

      {/* Actions */}
      <div className="pt-2 border-t border-slate-800/40 flex flex-wrap gap-1.5">
        <button
          onClick={() => onOpenDayLog(date)}
          className="text-[10px] font-mono px-2.5 py-1 rounded border border-cyan-700/40 text-cyan-400 hover:bg-cyan-500/10 transition-all"
        >
          Open Day Log →
        </button>
      </div>

      {/* Reminder note */}
      <p className="text-[9px] font-mono text-slate-700 leading-relaxed">
        Local reminders work while War Room is open. Full reminders require future Google Calendar / SMS integration.
      </p>
    </div>
  );
}

// ─── Month grid cell ──────────────────────────────────────────────────────────

function MonthCell({
  date, isCurrentMonth, isToday, isSelected, summary,
  onClick,
}: {
  date: string; isCurrentMonth: boolean; isToday: boolean; isSelected: boolean;
  summary?: DaySummary;
  onClick: () => void;
}) {
  const day = new Date(date + 'T12:00:00').getDate();
  const openTasks = (summary?.taskCount ?? 0) - (summary?.doneCount ?? 0);

  return (
    <button
      onClick={onClick}
      className={`relative min-h-[72px] sm:min-h-[80px] p-1.5 rounded-lg border text-left transition-all flex flex-col ${
        isSelected
          ? 'border-cyan-600/60 bg-cyan-500/[0.06]'
          : isToday
            ? 'border-slate-600/50 bg-slate-800/30'
            : 'border-slate-800/30 hover:border-slate-700/50 hover:bg-slate-800/20'
      }`}
    >
      {/* Date number */}
      <span className={`text-[11px] font-mono font-semibold mb-1 ${
        isToday    ? 'text-cyan-400' :
        isSelected ? 'text-cyan-300' :
        isCurrentMonth ? 'text-slate-400' : 'text-slate-700'
      }`}>
        {isToday ? (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-cyan-500/20 border border-cyan-600/50 text-cyan-300 text-[10px]">
            {day}
          </span>
        ) : day}
      </span>

      {/* Indicators */}
      <div className="flex flex-wrap gap-0.5 mt-auto">
        {summary?.hasLog && (
          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
            summary.logReviewed ? 'bg-cyan-500/60' : summary.logStarted ? 'bg-green-500/60' : 'bg-slate-600/60'
          }`} />
        )}
        {openTasks > 0 && (
          <span className="text-[8px] font-mono text-slate-500 bg-slate-800/60 rounded px-1 leading-tight">
            {openTasks}
          </span>
        )}
        {(summary?.doneCount ?? 0) > 0 && (
          <span className="text-[8px] font-mono text-green-600/70 bg-slate-800/40 rounded px-1 leading-tight">
            ✓{summary!.doneCount}
          </span>
        )}
        {(summary?.eventCount ?? 0) > 0 && (
          <span className="text-[8px] font-mono text-purple-500/70">◈</span>
        )}
        {summary?.isImportant && <span className="text-[8px] text-yellow-500/60">★</span>}
        {summary?.hasPriorities && <span className="text-[8px] font-mono text-cyan-600/60">▸</span>}
      </div>
    </button>
  );
}

// ─── Month view ────────────────────────────────────────────────────────────────

function MonthGrid({
  year, month, selectedDate, today, summaryMap, onSelectDate,
}: {
  year: number; month: number;
  selectedDate: string; today: string;
  summaryMap: Map<string, DaySummary>;
  onSelectDate: (d: string) => void;
}) {
  const days = getMonthDays(year, month);
  const curMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;

  return (
    <div>
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {WEEK_LABELS.map(l => (
          <div key={l} className="text-center text-[9px] font-mono text-slate-700 uppercase tracking-widest py-1">{l}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {days.map(d => (
          <MonthCell
            key={d}
            date={d}
            isCurrentMonth={d.startsWith(curMonthStr)}
            isToday={d === today}
            isSelected={d === selectedDate}
            summary={summaryMap.get(d)}
            onClick={() => onSelectDate(d)}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Week view ─────────────────────────────────────────────────────────────────

function WeekGrid({
  anchor, selectedDate, today, tomorrow, tasks, logs, events, summaryMap, onSelectDate,
  onToggleTask, onScheduleTask,
}: {
  anchor: string; selectedDate: string; today: string; tomorrow: string;
  tasks: Task[]; logs: DailyLog[]; events: CalendarEvent[];
  summaryMap: Map<string, DaySummary>;
  onSelectDate: (d: string) => void;
  onToggleTask: (id: string) => void;
  onScheduleTask: (id: string, date: string) => void;
}) {
  const days = getWeekDays(anchor);

  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map(d => {
        const dayTasks  = tasks.filter(t => getTaskDate(t, today, tomorrow) === d);
        const dayEvents = events.filter(e => e.date === d);
        const log       = logs.find(l => l.date === d);
        const isToday   = d === today;
        const isSelected = d === selectedDate;
        const dayNum    = new Date(d + 'T12:00:00');

        return (
          <div
            key={d}
            onClick={() => onSelectDate(d)}
            className={`min-h-[140px] rounded-xl p-2 border transition-all cursor-pointer ${
              isSelected ? 'border-cyan-600/60 bg-cyan-500/[0.05]' :
              isToday    ? 'border-slate-600/50 bg-slate-800/20' :
                           'border-slate-800/30 hover:border-slate-700/40'
            }`}
          >
            {/* Day header */}
            <div className={`text-[10px] font-mono font-semibold mb-2 ${isToday ? 'text-cyan-400' : isSelected ? 'text-cyan-300' : 'text-slate-500'}`}>
              <div>{dayNum.toLocaleDateString('en-US', { weekday: 'short' })}</div>
              <div className={`text-base leading-none ${isToday ? 'text-cyan-300' : 'text-slate-400'}`}>
                {dayNum.getDate()}
              </div>
            </div>

            {/* Log dot */}
            {log && (
              <div className={`w-1.5 h-1.5 rounded-full mb-1 ${log.dayEnded ? 'bg-cyan-500/50' : log.dayStarted ? 'bg-green-500/50' : 'bg-slate-700'}`} />
            )}

            {/* Tasks */}
            <div className="space-y-0.5">
              {dayTasks.slice(0, 4).map(t => (
                <button
                  key={t.id}
                  onClick={e => { e.stopPropagation(); onToggleTask(t.id); }}
                  className={`w-full text-left text-[9px] font-mono px-1 py-0.5 rounded truncate border transition-all ${
                    t.done
                      ? 'line-through text-slate-700 border-transparent'
                      : `border-l-2 ${t.priority === 'high' ? 'border-red-500/60 text-slate-400' : t.priority === 'medium' ? 'border-yellow-500/40 text-slate-400' : 'border-slate-700/60 text-slate-500'}`
                  }`}
                >
                  {t.text}
                </button>
              ))}
              {dayTasks.length > 4 && (
                <div className="text-[8px] font-mono text-slate-700">+{dayTasks.length - 4}</div>
              )}
            </div>

            {/* Events */}
            {dayEvents.slice(0, 2).map(e => (
              <div key={e.id} className={`text-[9px] font-mono mt-0.5 px-1 py-0.5 rounded border border-purple-900/30 bg-purple-500/5 truncate ${e.completed ? 'line-through text-slate-700' : 'text-purple-400/70'}`}>
                {e.startTime && <span className="text-slate-700 mr-0.5">{e.startTime}</span>}
                {e.title}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

// ─── Agenda view ───────────────────────────────────────────────────────────────

function AgendaList({
  today, tomorrow, tasks, logs, events,
  selectedDate, onSelectDate, onToggleTask,
}: {
  today: string; tomorrow: string;
  tasks: Task[]; logs: DailyLog[]; events: CalendarEvent[];
  selectedDate: string;
  onSelectDate: (d: string) => void;
  onToggleTask: (id: string) => void;
}) {
  const agendaDays = getAgendaDays(offsetDate(today, -2), 62);

  // Backlog tasks (no specific date)
  const backlogTasks = tasks.filter(t => !t.done && !t.scheduledDate && t.dueDate === 'backlog');
  const thisWeekTasks = tasks.filter(t => !t.done && !t.scheduledDate && t.dueDate === 'this-week');

  return (
    <div className="space-y-1">
      {agendaDays.map(d => {
        const dayTasks  = tasks.filter(t => getTaskDate(t, today, tomorrow) === d);
        const dayEvents = events.filter(e => e.date === d);
        const log       = logs.find(l => l.date === d);

        if (!dayTasks.length && !dayEvents.length && !log) return null;

        const isToday    = d === today;
        const isSelected = d === selectedDate;
        const isPast     = d < today;

        return (
          <div key={d}
            className={`rounded-xl border transition-all ${
              isSelected ? 'border-cyan-600/40 bg-cyan-500/[0.04]' :
              isToday    ? 'border-slate-600/40 bg-slate-800/20' :
              isPast     ? 'border-slate-800/20 opacity-70' :
                           'border-slate-800/30'
            }`}
          >
            {/* Day header */}
            <button
              onClick={() => onSelectDate(d)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-left"
            >
              <div className="flex-shrink-0 w-16">
                <div className={`text-[10px] font-mono ${isToday ? 'text-cyan-400' : isPast ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isToday ? '◈ Today' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {log?.dayStarted && <span className="text-[8px] font-mono text-green-600/60 border border-green-900/30 rounded px-1">started</span>}
                {log?.dayEnded   && <span className="text-[8px] font-mono text-cyan-600/60 border border-cyan-900/30 rounded px-1">reviewed</span>}
                {log?.isImportant && <span className="text-yellow-500/60 text-[9px]">★</span>}
                {dayTasks.filter(t => !t.done).length > 0 && (
                  <span className="text-[8px] font-mono text-slate-500 bg-slate-800/40 rounded px-1">
                    {dayTasks.filter(t => !t.done).length} task{dayTasks.filter(t => !t.done).length !== 1 ? 's' : ''}
                  </span>
                )}
                {dayTasks.filter(t => t.done).length > 0 && (
                  <span className="text-[8px] font-mono text-green-600/50 bg-slate-800/40 rounded px-1">
                    ✓{dayTasks.filter(t => t.done).length}
                  </span>
                )}
                {dayEvents.length > 0 && (
                  <span className="text-[8px] font-mono text-purple-500/60 bg-slate-800/40 rounded px-1">
                    {dayEvents.length} event{dayEvents.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </button>

            {/* Items */}
            <div className="px-4 pb-2.5 space-y-0.5">
              {dayTasks.map(t => (
                <div key={t.id} className="flex items-center gap-2">
                  <button
                    onClick={() => onToggleTask(t.id)}
                    className={`w-3.5 h-3.5 rounded border flex-shrink-0 transition-all ${
                      t.done ? 'bg-green-500/20 border-green-600/50' : 'border-slate-700/60 hover:border-cyan-700/60'
                    }`}
                  >
                    {t.done && <span className="text-green-400 text-[8px] flex items-center justify-center w-full h-full">✓</span>}
                  </button>
                  <span className={`text-[11px] font-mono flex-1 ${t.done ? 'line-through text-slate-700' : 'text-slate-300'}`}>{t.text}</span>
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${PRIORITY_DOT[t.priority] ?? 'bg-slate-700'}`} />
                  <span className="text-[8px] font-mono text-slate-700">{t.section}</span>
                </div>
              ))}
              {dayEvents.map(e => (
                <div key={e.id} className="flex items-center gap-2 text-[11px] font-mono text-purple-400/70">
                  <span className="text-slate-700">◈</span>
                  {e.startTime && <span className="text-slate-600">{e.startTime}</span>}
                  <span>{e.title}</span>
                  <span className="text-[8px] font-mono text-slate-700 border border-slate-800/40 rounded px-1">{e.type}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {/* This-week unscheduled */}
      {thisWeekTasks.length > 0 && (
        <div className="card mt-4 space-y-1" style={{ border: '1px solid rgba(6,182,212,0.08)' }}>
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Unscheduled This Week</div>
          {thisWeekTasks.map(t => (
            <div key={t.id} className="flex items-center gap-2">
              <button onClick={() => onToggleTask(t.id)} className="w-3.5 h-3.5 rounded border border-slate-700/60 hover:border-cyan-700/60 flex-shrink-0" />
              <span className="text-[11px] font-mono text-slate-400 flex-1">{t.text}</span>
              <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${PRIORITY_DOT[t.priority] ?? 'bg-slate-700'}`} />
            </div>
          ))}
        </div>
      )}

      {/* Backlog */}
      {backlogTasks.length > 0 && (
        <div className="card mt-4 space-y-1" style={{ border: '1px solid rgba(30,41,59,0.5)' }}>
          <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Backlog (undated)</div>
          {backlogTasks.map(t => (
            <div key={t.id} className="flex items-center gap-2">
              <button onClick={() => onToggleTask(t.id)} className="w-3.5 h-3.5 rounded border border-slate-800/60 hover:border-slate-700/60 flex-shrink-0" />
              <span className="text-[11px] font-mono text-slate-600 flex-1">{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── CalendarView props ────────────────────────────────────────────────────────

export interface CalendarViewProps {
  logs: DailyLog[];
  tasks: Task[];
  events: CalendarEvent[];
  today: string;
  onToggleTask:   (id: string) => void;
  onScheduleTask: (id: string, date: string) => void;
  onAddTask:      (section: Section, text: string, priority: Priority, scheduledDate?: string) => void;
  onToggleEvent:  (id: string) => void;
  onDeleteEvent:  (id: string) => void;
  onAddEvent:     (e: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>) => CalendarEvent;
  onAddLogNote:      (date: string, note: string) => void;
  onAddLogPriority:  (date: string, p: string) => void;
  onAddLogBlocker:   (date: string, b: string) => void;
  onOpenDayLog:   (date: string) => void;
}

// ─── CalendarView ─────────────────────────────────────────────────────────────

type CalView = 'month' | 'week' | 'agenda';

export default function CalendarView({
  logs, tasks, events, today,
  onToggleTask, onScheduleTask, onAddTask,
  onToggleEvent, onDeleteEvent, onAddEvent,
  onAddLogNote, onAddLogPriority, onAddLogBlocker,
  onOpenDayLog,
}: CalendarViewProps) {
  const todayDate = new Date(today + 'T12:00:00');
  const [view,         setView]         = useState<CalView>('month');
  const [selectedDate, setSelectedDate] = useState(today);
  const [curYear,      setCurYear]      = useState(todayDate.getFullYear());
  const [curMonth,     setCurMonth]     = useState(todayDate.getMonth());
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const tomorrow = useMemo(() => offsetDate(today, 1), [today]);

  const summaryMap = useMemo(
    () => buildDaySummaryMap(tasks, logs, events, today, tomorrow),
    [tasks, logs, events, today, tomorrow]
  );

  const selectedLog    = logs.find(l => l.date === selectedDate) ?? null;
  const selectedTasks  = tasks.filter(t => getTaskDate(t, today, tomorrow) === selectedDate);
  const selectedEvents = events.filter(e => e.date === selectedDate);

  const prevMonth = useCallback(() => {
    if (curMonth === 0) { setCurMonth(11); setCurYear(y => y - 1); }
    else setCurMonth(m => m - 1);
  }, [curMonth]);

  const nextMonth = useCallback(() => {
    if (curMonth === 11) { setCurMonth(0); setCurYear(y => y + 1); }
    else setCurMonth(m => m + 1);
  }, [curMonth]);

  // Add task wrapper that accepts scheduledDate
  const handleAddTask = useCallback((
    text: string, priority: Priority, section: Section, scheduledDate: string
  ) => {
    onAddTask(section, text, priority, scheduledDate);
  }, [onAddTask]);

  return (
    <div className="flex flex-col lg:flex-row gap-4">

      {/* ── Main calendar area ─────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 space-y-3">

        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* View tabs */}
          <div className="flex gap-1 bg-slate-900/40 rounded-lg p-0.5">
            {(['month', 'week', 'agenda'] as CalView[]).map(v => (
              <button key={v}
                onClick={() => setView(v)}
                className={`text-[10px] font-mono px-3 py-1.5 rounded transition-all capitalize ${
                  view === v ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-700/40' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {/* Month navigation (month/week) */}
          {view !== 'agenda' && (
            <div className="flex items-center gap-2">
              <button onClick={prevMonth} className="text-slate-600 hover:text-slate-300 w-7 h-7 rounded border border-slate-800/40 hover:border-slate-700/60 flex items-center justify-center transition-all text-sm">‹</button>
              <span className="text-[11px] font-mono text-slate-400 min-w-[130px] text-center">
                {fmtMonthYear(curYear, curMonth)}
              </span>
              <button onClick={nextMonth} className="text-slate-600 hover:text-slate-300 w-7 h-7 rounded border border-slate-800/40 hover:border-slate-700/60 flex items-center justify-center transition-all text-sm">›</button>
            </div>
          )}

          {/* Today button */}
          <button
            onClick={() => { setSelectedDate(today); setCurYear(todayDate.getFullYear()); setCurMonth(todayDate.getMonth()); }}
            className="text-[10px] font-mono px-2.5 py-1.5 rounded border border-slate-700/40 text-slate-500 hover:text-slate-300 hover:border-slate-600/50 transition-all"
          >
            Today
          </button>

          <div className="flex-1" />

          {/* Selected date label */}
          <span className="text-[10px] font-mono text-slate-600 hidden sm:block">{fmtDayShort(selectedDate)}</span>

          {/* Quick Add */}
          <button
            onClick={() => setShowQuickAdd(true)}
            className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-cyan-700/50 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 transition-all"
          >
            <span className="text-base leading-none">+</span> Add
          </button>
        </div>

        {/* Calendar grid */}
        {view === 'month' && (
          <MonthGrid
            year={curYear} month={curMonth}
            selectedDate={selectedDate} today={today}
            summaryMap={summaryMap}
            onSelectDate={setSelectedDate}
          />
        )}
        {view === 'week' && (
          <WeekGrid
            anchor={selectedDate}
            selectedDate={selectedDate} today={today} tomorrow={tomorrow}
            tasks={tasks} logs={logs} events={events} summaryMap={summaryMap}
            onSelectDate={setSelectedDate}
            onToggleTask={onToggleTask}
            onScheduleTask={onScheduleTask}
          />
        )}
        {view === 'agenda' && (
          <AgendaList
            today={today} tomorrow={tomorrow}
            tasks={tasks} logs={logs} events={events}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onToggleTask={onToggleTask}
          />
        )}

        {/* Mobile day panel (below grid on small screens) */}
        <div className="lg:hidden">
          <DayPanel
            date={selectedDate} log={selectedLog}
            tasks={selectedTasks} events={selectedEvents}
            today={today} tomorrow={tomorrow}
            onToggleTask={onToggleTask}
            onScheduleTask={onScheduleTask}
            onToggleEvent={onToggleEvent}
            onDeleteEvent={onDeleteEvent}
            onOpenDayLog={onOpenDayLog}
          />
        </div>
      </div>

      {/* ── Right sidebar (desktop) ───────────────────────────────────────── */}
      <div className="hidden lg:flex flex-col gap-4 w-72 flex-shrink-0">
        <MiniMonth
          year={curYear} month={curMonth}
          selectedDate={selectedDate} today={today}
          summaryMap={summaryMap}
          onSelectDate={setSelectedDate}
          onPrev={prevMonth} onNext={nextMonth}
        />
        <DayPanel
          date={selectedDate} log={selectedLog}
          tasks={selectedTasks} events={selectedEvents}
          today={today} tomorrow={tomorrow}
          onToggleTask={onToggleTask}
          onScheduleTask={onScheduleTask}
          onToggleEvent={onToggleEvent}
          onDeleteEvent={onDeleteEvent}
          onOpenDayLog={onOpenDayLog}
        />
      </div>

      {/* Quick Add Modal */}
      {showQuickAdd && (
        <QuickAddModal
          defaultDate={selectedDate}
          onClose={() => setShowQuickAdd(false)}
          onAddTask={handleAddTask}
          onAddEvent={onAddEvent}
          onAddLogNote={onAddLogNote}
          onAddLogPriority={onAddLogPriority}
          onAddLogBlocker={onAddLogBlocker}
        />
      )}
    </div>
  );
}
