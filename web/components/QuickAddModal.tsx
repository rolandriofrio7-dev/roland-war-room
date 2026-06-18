'use client';

import { useState } from 'react';
import type { Priority, Section } from '@/lib/types';
import type { CalendarEvent, CalendarEventType } from '@/lib/calendarStore';

type QuickAddType = 'task' | 'note' | 'blocker' | 'event' | 'priority';

const TYPE_LABELS: Record<QuickAddType, string> = {
  task:     '◫ Task',
  priority: '▸ Priority',
  note:     '✎ Note',
  blocker:  '⚠ Blocker',
  event:    '◈ Event / Block',
};

const SECTION_OPTIONS: { value: Section; label: string }[] = [
  { value: 'top3',     label: 'Top 3' },
  { value: 'teas',     label: 'ATI TEAS' },
  { value: 'jobs',     label: 'Jobs' },
  { value: 'clients',  label: 'Clients' },
  { value: 'ads',      label: 'Ads' },
  { value: 'creative', label: 'Creative' },
  { value: 'stranded', label: 'Stranded' },
  { value: 'blockers', label: 'Blockers' },
  { value: 'waiting',  label: 'Waiting' },
];

const EVENT_TYPES: { value: CalendarEventType; label: string }[] = [
  { value: 'task',       label: 'Task' },
  { value: 'time-block', label: 'Time Block' },
  { value: 'event',      label: 'Event' },
  { value: 'reminder',   label: 'Reminder' },
  { value: 'note',       label: 'Note' },
];

interface QuickAddModalProps {
  defaultDate: string;
  onClose: () => void;
  onAddTask:       (text: string, priority: Priority, section: Section, scheduledDate: string) => void;
  onAddEvent:      (e: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>) => CalendarEvent;
  onAddLogNote:    (date: string, note: string) => void;
  onAddLogPriority:(date: string, p: string) => void;
  onAddLogBlocker: (date: string, b: string) => void;
}

export default function QuickAddModal({
  defaultDate, onClose,
  onAddTask, onAddEvent,
  onAddLogNote, onAddLogPriority, onAddLogBlocker,
}: QuickAddModalProps) {
  const [type,      setType]      = useState<QuickAddType>('task');
  const [text,      setText]      = useState('');
  const [date,      setDate]      = useState(defaultDate);
  const [priority,  setPriority]  = useState<Priority>('medium');
  const [section,   setSection]   = useState<Section>('top3');
  const [startTime, setStartTime] = useState('');
  const [endTime,   setEndTime]   = useState('');
  const [eventType, setEventType] = useState<CalendarEventType>('time-block');
  const [saving,    setSaving]    = useState(false);
  const [saved,     setSaved]     = useState(false);

  const handleSave = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setSaving(true);

    if (type === 'task') {
      onAddTask(trimmed, priority, section, date);
    } else if (type === 'event') {
      onAddEvent({
        title: trimmed,
        date,
        startTime: startTime || undefined,
        endTime:   endTime   || undefined,
        type: eventType,
        sourceType: 'manual',
        priority,
        completed: false,
      });
    } else if (type === 'note') {
      onAddLogNote(date, trimmed);
    } else if (type === 'priority') {
      onAddLogPriority(date, trimmed);
    } else if (type === 'blocker') {
      onAddLogBlocker(date, trimmed);
    }

    setSaved(true);
    setSaving(false);
    setText('');

    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 600);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    }
    if (e.key === 'Escape') onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-md bg-[#0d1320] border border-cyan-900/40 rounded-2xl p-5 shadow-2xl space-y-4 z-10">
        {/* Header */}
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest">Quick Add</span>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-400 text-sm w-6 h-6 flex items-center justify-center rounded hover:bg-slate-800/40 transition-all">✕</button>
        </div>

        {/* Type selector */}
        <div className="flex gap-1 flex-wrap">
          {(Object.keys(TYPE_LABELS) as QuickAddType[]).map(t => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={`text-[10px] font-mono px-2.5 py-1.5 rounded-lg border transition-all ${
                type === t
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-700/50'
                  : 'text-slate-600 border-slate-800/60 hover:text-slate-400 hover:border-slate-700/40'
              }`}
            >
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        {/* Date */}
        <div>
          <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="form-input w-full text-xs font-mono"
          />
        </div>

        {/* Text */}
        <div>
          <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">
            {type === 'task' ? 'Task text' : type === 'event' ? 'Event title' : type === 'priority' ? 'Priority' : type === 'blocker' ? 'Blocker' : 'Note'}
          </label>
          <input
            autoFocus
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              type === 'task'     ? 'What needs to happen?' :
              type === 'event'    ? 'Study session, TEAS block, call...' :
              type === 'priority' ? 'Top priority for this day...' :
              type === 'blocker'  ? "What's blocked and why..." :
                                    'Add a note to this day...'
            }
            className="form-input w-full"
          />
        </div>

        {/* Task-specific fields */}
        {type === 'task' && (
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">Priority</label>
              <select value={priority} onChange={e => setPriority(e.target.value as Priority)} className="form-input w-full text-xs">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div className="flex-1">
              <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">Section</label>
              <select value={section} onChange={e => setSection(e.target.value as Section)} className="form-input w-full text-xs">
                {SECTION_OPTIONS.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Event-specific fields */}
        {type === 'event' && (
          <>
            <div>
              <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">Event Type</label>
              <div className="flex gap-1 flex-wrap">
                {EVENT_TYPES.map(et => (
                  <button
                    key={et.value}
                    onClick={() => setEventType(et.value)}
                    className={`text-[9px] font-mono px-2 py-1 rounded border transition-all ${
                      eventType === et.value
                        ? 'bg-purple-500/15 text-purple-300 border-purple-700/50'
                        : 'text-slate-600 border-slate-800/50 hover:text-slate-400'
                    }`}
                  >
                    {et.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">Start</label>
                <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="form-input w-full text-xs font-mono" />
              </div>
              <div className="flex-1">
                <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">End</label>
                <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="form-input w-full text-xs font-mono" />
              </div>
            </div>
            <div>
              <label className="text-[9px] font-mono text-slate-600 uppercase tracking-widest block mb-1">Priority (optional)</label>
              <select value={priority} onChange={e => setPriority(e.target.value as Priority)} className="form-input w-full text-xs">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </>
        )}

        {/* Note about log notes */}
        {(type === 'note' || type === 'priority' || type === 'blocker') && (
          <p className="text-[9px] font-mono text-slate-700 leading-relaxed">
            Saved to the Daily Log for {date}. View it in Daily Logs.
          </p>
        )}

        {/* Reminder disclaimer for events */}
        {type === 'event' && (
          <p className="text-[9px] font-mono text-slate-700 leading-relaxed">
            Events are stored locally. Reminders only trigger while War Room is open.
          </p>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="btn-ghost btn-sm flex-1">Cancel</button>
          <button
            onClick={handleSave}
            disabled={!text.trim() || saving}
            className={`btn-primary btn-sm flex-1 transition-all ${
              saved ? 'bg-green-500/15 text-green-300 border-green-700/40' : ''
            }`}
          >
            {saved ? '✓ Saved' : saving ? '...' : 'Save  ↵'}
          </button>
        </div>
      </div>
    </div>
  );
}
