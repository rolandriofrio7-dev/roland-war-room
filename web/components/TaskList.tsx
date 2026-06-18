'use client';

import { useState } from 'react';
import type { Task, Section, Priority } from '@/lib/types';
import TaskCard from './TaskCard';

interface Props {
  title: string;
  section: Section;
  tasks: Task[];
  onToggle: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onPriority: (id: string, priority: Priority) => void;
  onMoveToTomorrow: (id: string) => void;
  onAdd: (section: Section, text: string, priority: Priority) => void;
  emptyText?: string;
  defaultPriority?: Priority;
  showAddButton?: boolean;
}

export default function TaskList({
  title,
  section,
  tasks,
  onToggle,
  onEdit,
  onDelete,
  onPriority,
  onMoveToTomorrow,
  onAdd,
  emptyText = 'No tasks here.',
  defaultPriority = 'medium',
  showAddButton = true,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>(defaultPriority);

  const submit = () => {
    if (newText.trim()) {
      onAdd(section, newText.trim(), newPriority);
      setNewText('');
      setAdding(false);
      setNewPriority(defaultPriority);
    }
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') submit();
    if (e.key === 'Escape') { setNewText(''); setAdding(false); }
  };

  const active = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);

  return (
    <div className="card glow-hover">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <span className="card-label mb-0">{title}</span>
          {active.length > 0 && (
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: 'rgba(34,211,238,0.08)', color: 'rgba(103,232,249,0.9)', border: '1px solid rgba(34,211,238,0.2)' }}
            >
              {active.length}
            </span>
          )}
        </div>
        {showAddButton && !adding && (
          <button
            onClick={() => setAdding(true)}
            className="text-[11px] font-mono text-slate-700 hover:text-cyan-400 border border-slate-800 hover:border-cyan-800/50 px-2 py-1 rounded transition-all"
          >
            + Add
          </button>
        )}
      </div>

      {/* Add task form */}
      {adding && (
        <div
          className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg"
          style={{ background: 'rgba(6,182,212,0.04)', border: '1px solid rgba(6,182,212,0.2)' }}
        >
          <input
            autoFocus
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Task description…"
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
            onClick={submit}
            className="text-[11px] font-mono bg-cyan-500/15 text-cyan-400 border border-cyan-600/40 px-2.5 py-1 rounded hover:bg-cyan-500/25 transition-all"
          >
            Add
          </button>
          <button
            onClick={() => { setNewText(''); setAdding(false); }}
            className="text-slate-600 hover:text-slate-400 text-sm w-5 text-center"
          >
            ✕
          </button>
        </div>
      )}

      {/* Empty state */}
      {tasks.length === 0 && (
        <div className="py-8 text-center">
          <div className="text-xl text-slate-800 mb-1">◌</div>
          <p className="text-xs text-slate-600 italic">{emptyText}</p>
        </div>
      )}

      {/* Active tasks */}
      <div className="space-y-0.5">
        {active.map((t) => (
          <TaskCard
            key={t.id}
            task={t}
            onToggle={onToggle}
            onEdit={onEdit}
            onDelete={onDelete}
            onPriority={onPriority}
            onMoveToTomorrow={onMoveToTomorrow}
          />
        ))}
      </div>

      {/* Completed tasks (collapsed) */}
      {done.length > 0 && (
        <details className="mt-3">
          <summary
            className="text-[10px] font-mono text-slate-700 cursor-pointer hover:text-slate-500 py-1 select-none list-none flex items-center gap-1.5"
            style={{ borderTop: active.length > 0 ? '1px solid rgba(30,41,59,0.4)' : 'none', paddingTop: active.length > 0 ? '8px' : '0' }}
          >
            <span className="text-slate-800">▸</span>
            {done.length} completed
          </summary>
          <div className="mt-1 space-y-0.5 opacity-60">
            {done.map((t) => (
              <TaskCard
                key={t.id}
                task={t}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
                onPriority={onPriority}
                onMoveToTomorrow={onMoveToTomorrow}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
