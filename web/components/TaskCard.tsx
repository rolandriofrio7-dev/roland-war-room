'use client';

import { useState, useRef, useEffect } from 'react';
import type { Task, Priority } from '@/lib/types';

interface Props {
  task: Task;
  onToggle: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onPriority: (id: string, priority: Priority) => void;
  onMoveToTomorrow: (id: string) => void;
}

const PRIORITY_STYLES: Record<Priority, { badge: string; leftBorder: string }> = {
  high:   { badge: 'text-red-400/80 border-red-900/50',   leftBorder: 'rgba(248,113,113,0.4)' },
  medium: { badge: 'text-yellow-400/70 border-yellow-900/40', leftBorder: 'rgba(250,204,21,0.3)' },
  low:    { badge: 'text-slate-600 border-slate-700/50',   leftBorder: 'transparent' },
};

const PRIORITY_CYCLE: Record<Priority, Priority> = { high: 'medium', medium: 'low', low: 'high' };
const PRIORITY_LABEL: Record<Priority, string> = { high: 'H', medium: 'M', low: 'L' };

export default function TaskCard({ task, onToggle, onEdit, onDelete, onPriority, onMoveToTomorrow }: Props) {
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

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') save();
    if (e.key === 'Escape') { setDraft(task.text); setEditing(false); }
  };

  const styles = PRIORITY_STYLES[task.priority];

  return (
    <div
      className={`group flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all ${
        task.done ? 'opacity-35' : 'hover:bg-white/[0.02]'
      }`}
      style={!task.done && task.priority !== 'low' ? { borderLeft: `2px solid ${styles.leftBorder}` } : { borderLeft: '2px solid transparent' }}
    >
      {/* Checkbox */}
      <button
        onClick={() => onToggle(task.id)}
        className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center transition-all ${
          task.done
            ? 'bg-cyan-500/15 border border-cyan-700/60 text-cyan-400'
            : 'border border-slate-700/60 hover:border-cyan-700/60 hover:bg-cyan-900/15'
        }`}
        aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
      >
        {task.done && <span className="text-[7px] leading-none font-bold">✓</span>}
      </button>

      {/* Text */}
      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={handleKey}
            className="w-full bg-[#0a1525] border border-cyan-700/40 rounded px-2 py-0.5 text-sm text-white outline-none focus:border-cyan-500/60"
          />
        ) : (
          <>
            <span
              onClick={() => !task.done && setEditing(true)}
              className={`text-sm block truncate ${
                task.done
                  ? 'line-through text-slate-600'
                  : 'text-slate-200 cursor-pointer hover:text-white'
              }`}
              title={task.done ? undefined : 'Click to edit'}
            >
              {task.text}
            </span>
            {task.sourceLabel && !task.done && (
              <span className="text-[9px] font-mono text-slate-700 block truncate mt-0.5">⟶ {task.sourceLabel}</span>
            )}
          </>
        )}
      </div>

      {/* Priority badge — click to cycle */}
      <button
        onClick={() => onPriority(task.id, PRIORITY_CYCLE[task.priority])}
        className={`flex-shrink-0 text-[9px] px-1 py-0.5 rounded border font-mono uppercase tracking-wider transition-all opacity-0 group-hover:opacity-100 ${styles.badge}`}
        title="Click to cycle priority"
      >
        {PRIORITY_LABEL[task.priority]}
      </button>

      {/* Actions */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
        {!task.done && (
          <button
            onClick={() => onMoveToTomorrow(task.id)}
            className="w-6 h-6 flex items-center justify-center text-slate-700 hover:text-yellow-400 text-xs rounded hover:bg-yellow-900/20 transition-all"
            title="Move to tomorrow"
          >
            →
          </button>
        )}
        <button
          onClick={() => onDelete(task.id)}
          className="w-6 h-6 flex items-center justify-center text-slate-700 hover:text-red-400 text-sm rounded hover:bg-red-900/20 transition-all"
          title="Delete"
        >
          ×
        </button>
      </div>
    </div>
  );
}
