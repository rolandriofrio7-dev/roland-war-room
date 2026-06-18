'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import type { Task, Section, Priority } from '@/lib/types';

interface Props {
  section: Section;
  label: string;
  route: string;
  color: string;
  accentColor: string;
  tasks: Task[];
  onToggle: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onPriority: (id: string, priority: Priority) => void;
  onAdd: (section: Section, text: string, priority: Priority) => void;
  onClose: () => void;
}

const PRIORITY_CYCLE: Record<Priority, Priority> = { high: 'medium', medium: 'low', low: 'high' };
const PRIORITY_LABEL: Record<Priority, string> = { high: 'H', medium: 'M', low: 'L' };
const PRIORITY_COLOR: Record<Priority, string> = {
  high: 'text-red-400 border-red-900/50',
  medium: 'text-yellow-400 border-yellow-900/40',
  low: 'text-slate-600 border-slate-700/40',
};
const PRIORITY_LEFT: Record<Priority, string> = {
  high: 'rgba(248,113,113,0.4)',
  medium: 'rgba(250,204,21,0.3)',
  low: 'transparent',
};

function InlineTask({
  task, onToggle, onEdit, onDelete, onPriority,
}: {
  task: Task;
  onToggle: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onPriority: (id: string, p: Priority) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.text);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);
  useEffect(() => { if (!editing) setDraft(task.text); }, [task.text, editing]);

  const save = () => {
    if (draft.trim()) onEdit(task.id, draft.trim());
    else setDraft(task.text);
    setEditing(false);
  };

  return (
    <div
      className="group flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all hover:bg-white/[0.02]"
      style={{ borderLeft: `2px solid ${PRIORITY_LEFT[task.priority]}` }}
    >
      {/* Checkbox */}
      <button
        onClick={() => onToggle(task.id)}
        className="w-4 h-4 rounded border border-slate-700/60 flex-shrink-0 flex items-center justify-center
          hover:border-cyan-700/60 hover:bg-cyan-900/15 transition-all"
        aria-label="Mark complete"
      >
        <span className="text-[7px] text-cyan-400 opacity-0 group-hover:opacity-50">✓</span>
      </button>

      {/* Text */}
      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setDraft(task.text); setEditing(false); } }}
            className="w-full bg-[#0a1525] border border-cyan-700/40 rounded px-2 py-0.5 text-sm text-white outline-none focus:border-cyan-500/60"
          />
        ) : (
          <span
            onClick={() => setEditing(true)}
            className="text-sm text-slate-200 cursor-pointer hover:text-white block truncate"
            title="Click to edit"
          >
            {task.text}
          </span>
        )}
      </div>

      {/* Priority chip */}
      <button
        onClick={() => onPriority(task.id, PRIORITY_CYCLE[task.priority])}
        className={`flex-shrink-0 text-[9px] px-1 py-0.5 rounded border font-mono uppercase tracking-wider
          transition-all opacity-0 group-hover:opacity-100 ${PRIORITY_COLOR[task.priority]}`}
        title="Cycle priority"
      >
        {PRIORITY_LABEL[task.priority]}
      </button>

      {/* Delete */}
      <button
        onClick={() => onDelete(task.id)}
        className="w-5 h-5 flex items-center justify-center text-slate-700 hover:text-red-400 text-sm rounded
          hover:bg-red-900/20 transition-all opacity-0 group-hover:opacity-100 flex-shrink-0"
        title="Delete task"
      >
        ×
      </button>
    </div>
  );
}

export default function ScoreboardPanel({
  section, label, route, color, accentColor,
  tasks, onToggle, onEdit, onDelete, onPriority, onAdd, onClose,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const addInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const [showDone, setShowDone] = useState(false);

  useEffect(() => {
    if (adding) addInputRef.current?.focus();
  }, [adding]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const submitAdd = () => {
    if (newText.trim()) {
      onAdd(section, newText.trim(), newPriority);
      setNewText('');
      setAdding(false);
      setNewPriority('medium');
    }
  };

  return (
    <div
      ref={panelRef}
      className="rounded-xl overflow-hidden"
      style={{
        background: '#0a1020',
        border: `1px solid ${accentColor}`,
        boxShadow: `0 0 32px ${accentColor.replace('0.5', '0.08')}`,
      }}
    >
      {/* Panel header */}
      <div
        className="flex items-center justify-between px-5 py-3.5"
        style={{ borderBottom: `1px solid ${accentColor.replace('0.5', '0.15')}`, background: '#080d18' }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{ background: accentColor.replace('0.5)', '1)'), boxShadow: `0 0 6px ${accentColor}` }}
          />
          <span className={`text-sm font-semibold ${color}`}>{label}</span>
          <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">
            {open.length} open{done.length > 0 ? ` · ${done.length} done` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={route}
            className="text-[11px] font-mono text-slate-600 hover:text-cyan-400 border border-slate-800 hover:border-cyan-800/50 px-2.5 py-1 rounded transition-all"
          >
            Open {label} →
          </Link>
          <button
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-slate-600 hover:text-slate-300 text-sm rounded hover:bg-slate-800/60 transition-all"
            title="Close"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Task list */}
      <div className="px-3 py-3">
        {open.length === 0 && !adding ? (
          <div className="py-8 text-center">
            <div className="text-xl text-slate-800 mb-2">◌</div>
            <p className="text-xs text-slate-600 italic mb-4">No open tasks in {label}.</p>
            <button
              onClick={() => setAdding(true)}
              className="text-xs font-mono text-slate-600 hover:text-cyan-400 border border-slate-800 hover:border-cyan-800/50 px-3 py-1.5 rounded-lg transition-all"
            >
              + Add first task
            </button>
          </div>
        ) : (
          <div className="space-y-0.5">
            {open.map((task) => (
              <InlineTask
                key={task.id}
                task={task}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
                onPriority={onPriority}
              />
            ))}
          </div>
        )}

        {/* Completed toggle */}
        {done.length > 0 && (
          <div className="mt-3" style={{ borderTop: '1px solid rgba(30,41,59,0.4)', paddingTop: '8px' }}>
            <button
              onClick={() => setShowDone((s) => !s)}
              className="text-[10px] font-mono text-slate-700 hover:text-slate-500 flex items-center gap-1.5 transition-colors"
            >
              <span>{showDone ? '▾' : '▸'}</span>
              {done.length} completed
            </button>
            {showDone && (
              <div className="mt-2 space-y-0.5 opacity-40">
                {done.map((task) => (
                  <div key={task.id} className="flex items-center gap-2.5 px-3 py-2">
                    <button
                      onClick={() => onToggle(task.id)}
                      className="w-4 h-4 rounded bg-cyan-500/15 border border-cyan-700/60 flex items-center justify-center flex-shrink-0 text-cyan-400"
                    >
                      <span className="text-[7px] font-bold">✓</span>
                    </button>
                    <span className="text-sm text-slate-600 line-through truncate">{task.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Add task form */}
        {adding ? (
          <div
            className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg"
            style={{ background: 'rgba(6,182,212,0.04)', border: '1px solid rgba(6,182,212,0.2)' }}
          >
            <input
              ref={addInputRef}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitAdd(); if (e.key === 'Escape') { setNewText(''); setAdding(false); } }}
              placeholder={`New task for ${label}…`}
              className="flex-1 bg-transparent text-sm text-white placeholder-slate-600 outline-none"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as Priority)}
              className="bg-[#0a1018] border border-slate-700/50 text-[11px] text-slate-500 rounded px-1.5 py-1 outline-none font-mono"
            >
              <option value="high">High</option>
              <option value="medium">Med</option>
              <option value="low">Low</option>
            </select>
            <button
              onClick={submitAdd}
              className="text-[11px] font-mono bg-cyan-500/15 text-cyan-400 border border-cyan-600/40 px-2.5 py-1 rounded hover:bg-cyan-500/25 transition-all"
            >
              Add
            </button>
            <button onClick={() => { setNewText(''); setAdding(false); }} className="text-slate-600 hover:text-slate-400 text-sm">✕</button>
          </div>
        ) : (
          open.length > 0 && (
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid rgba(30,41,59,0.3)' }}>
              <button
                onClick={() => setAdding(true)}
                className="text-[11px] font-mono text-slate-700 hover:text-cyan-400 border border-slate-800 hover:border-cyan-800/50 px-2.5 py-1.5 rounded-lg transition-all"
              >
                + Add task to {label}
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
