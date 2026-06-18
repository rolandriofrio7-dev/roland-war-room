'use client';

import { useWarRoom } from '@/lib/store';
import TaskList from '@/components/TaskList';
import ErrorBoundary from '@/components/ErrorBoundary';

export default function CreativePage() {
  const { loaded, getSection, addTask, toggleTask, editTask, setPriority, deleteTask, moveToTomorrow } = useWarRoom();

  if (!loaded) return <div className="p-8 text-slate-600 text-sm font-mono">Loading...</div>;

  const creativeTasks = getSection('creative');
  const done = creativeTasks.filter((t) => t.done).length;

  const taskProps = {
    section: 'creative' as const,
    tasks: creativeTasks,
    onToggle: toggleTask,
    onEdit: editTask,
    onDelete: deleteTask,
    onPriority: setPriority,
    onMoveToTomorrow: moveToTomorrow,
    onAdd: addTask,
  };

  return (
    <ErrorBoundary section="Creative">
    <div className="p-8 space-y-8 max-w-5xl">
      <div>
        <div className="card-label">Creative Production</div>
        <h1 className="text-3xl font-bold text-white tracking-tight">AE / Blender Projects</h1>
        <p className="text-xs text-slate-500 mt-1">AE/Blender learning through active projects only — no standalone tutorial sessions.</p>
      </div>

      {/* Priority note */}
      <div className="border border-slate-700/40 bg-slate-900/20 rounded-xl px-5 py-4">
        <div className="card-label" style={{ color: '#4b556380' }}>Priority Note</div>
        <p className="text-sm text-slate-400">
          Creative block is Block 3 — only starts after TEAS and job tasks are done.
          No new projects until Backrooms clip is exported.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-cyan-400">{done}/{creativeTasks.length}</div>
          <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">Steps Done</div>
          <div className="text-xs text-slate-600 mt-0.5">Backrooms clip</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-green-400">Done</div>
          <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">Blender Render</div>
          <div className="text-xs text-slate-600 mt-0.5">needs AE handoff</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-yellow-400">5-10s</div>
          <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">Export Goal</div>
          <div className="text-xs text-slate-600 mt-0.5">final clip length</div>
        </div>
      </div>

      {/* Blender status */}
      <div className="card">
        <span className="card-label">Blender — Backrooms Environment</span>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-white font-semibold mb-1">Backrooms Environment</div>
            <p className="text-sm text-slate-400">Render complete. Need to confirm export format for AE handoff.</p>
          </div>
          <span className="badge-active">Render Complete</span>
        </div>
      </div>

      {/* AE project + tasks */}
      <div className="grid grid-cols-2 gap-6">
        <TaskList
          title="CREATIVE TASKS"
          {...taskProps}
          emptyText="No creative tasks. Add one."
          defaultPriority="medium"
        />

        <div className="card">
          <span className="card-label">AE — Backrooms Clip Status</span>

          {/* Progress bar */}
          <div className="progress-track mb-4">
            <div className="progress-fill" style={{ width: creativeTasks.length > 0 ? `${(done / creativeTasks.length) * 100}%` : '0%' }} />
          </div>

          {/* Step list */}
          <div className="space-y-2">
            {['Confirm PNG sequence or video import in AE', 'Add 3D tracked text or subtle environment text', 'Add VHS / grain / chromatic aberration', 'Export 5-10 second clip', 'Post or save as portfolio proof'].map((step, i) => {
              const matchingTask = creativeTasks[i];
              const isDone = matchingTask?.done ?? false;
              const isNext = !isDone && (i === 0 || creativeTasks[i - 1]?.done);
              return (
                <div key={i} className={`flex items-start gap-3 p-2.5 rounded-lg ${isNext ? 'bg-cyan-950/20 border border-cyan-800/30' : 'bg-[#0a1018]'}`}>
                  <div className={isDone ? 'check-box-done' : 'check-box'}>
                    {isDone && <span className="text-cyan-400 text-[10px]">✓</span>}
                  </div>
                  <span className={`text-xs flex-1 ${isDone ? 'line-through text-slate-600' : 'text-slate-300'}`}>{step}</span>
                  {isNext && <span className="text-[10px] text-cyan-400 font-mono flex-shrink-0">← NEXT</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Blocker */}
      <div className="border border-red-900/30 bg-red-950/10 rounded-xl px-5 py-4">
        <div className="card-label" style={{ color: '#f8717180' }}>Active Blocker</div>
        <p className="text-sm text-red-300/80">AE import step not confirmed — gating all downstream steps.</p>
        <p className="text-xs text-slate-600 mt-2">Resolve this first. Everything else depends on it.</p>
      </div>
    </div>
    </ErrorBoundary>
  );
}
