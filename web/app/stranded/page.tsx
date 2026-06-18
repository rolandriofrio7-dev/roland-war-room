'use client';

import { useWarRoom } from '@/lib/store';
import TaskList from '@/components/TaskList';
import ErrorBoundary from '@/components/ErrorBoundary';

const ASSETS = [
  { item: 'Hoodie', ready: true },
  { item: 'Sweats', ready: true },
  { item: 'Sample photos organized', ready: false },
  { item: 'Sample videos organized', ready: false },
  { item: 'Logo assets organized', ready: false },
];

export default function StrandedPage() {
  const { loaded, getSection, addTask, toggleTask, editTask, setPriority, deleteTask, moveToTomorrow } = useWarRoom();

  if (!loaded) return <div className="p-8 text-slate-600 text-sm font-mono">Loading...</div>;

  const strandedTasks = getSection('stranded');

  const taskProps = {
    section: 'stranded' as const,
    tasks: strandedTasks,
    onToggle: toggleTask,
    onEdit: editTask,
    onDelete: deleteTask,
    onPriority: setPriority,
    onMoveToTomorrow: moveToTomorrow,
    onAdd: addTask,
  };

  const readyCount = ASSETS.filter((a) => a.ready).length;

  return (
    <ErrorBoundary section="Stranded Brand">
    <div className="p-8 space-y-8 max-w-5xl">
      <div className="flex items-start justify-between">
        <div>
          <div className="card-label">Brand</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Stranded</h1>
          <p className="text-xs text-slate-500 mt-1">Clothing brand — currently paused</p>
        </div>
        <span className="badge-paused">Paused</span>
      </div>

      {/* Priority warning */}
      <div className="border border-yellow-500/20 bg-yellow-950/10 rounded-xl px-5 py-4">
        <div className="card-label" style={{ color: '#eab30880' }}>Priority Warning</div>
        <p className="text-sm text-yellow-300/80">
          Stranded is not today&apos;s priority. Only move here after TEAS, job search, and Acme are handled.
          Do not let brand planning eat study time.
        </p>
      </div>

      {/* Tasks + Asset checklist */}
      <div className="grid grid-cols-2 gap-6">
        <TaskList
          title="STRANDED TASKS"
          {...taskProps}
          emptyText="No Stranded tasks. Add one."
          defaultPriority="medium"
        />

        <div className="card">
          <span className="card-label">Asset Checklist ({readyCount}/{ASSETS.length})</span>
          <div className="progress-track mb-4">
            <div className="progress-fill" style={{ width: `${(readyCount / ASSETS.length) * 100}%` }} />
          </div>
          <div className="space-y-2">
            {ASSETS.map(({ item, ready }) => (
              <div key={item} className="check-item">
                <div className={ready ? 'check-box-done' : 'check-box'}>
                  {ready && <span className="text-cyan-400 text-[10px]">✓</span>}
                </div>
                <span className={`text-sm ${ready ? 'text-slate-300' : 'text-slate-500'}`}>{item}</span>
                {!ready && <span className="ml-auto text-[10px] text-orange-400/60">needed</span>}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Decision */}
      <div className="border border-cyan-900/40 bg-cyan-950/10 rounded-xl px-5 py-4">
        <div className="card-label">Decision Required</div>
        <p className="text-sm text-slate-200 font-medium">
          Choose ONE: reintro video OR simple fit post. Commit to it. Do not replan.
        </p>
        <p className="text-xs text-slate-600 mt-2">A single clean fit photo is better than another planning session.</p>
      </div>

      {/* Content ideas */}
      <div className="card">
        <span className="card-label">Content Ideas</span>
        <div className="space-y-2">
          {['Reintroduction video (full)', 'Simplified fit montage with hoodie and sweats', 'Single clean product post'].map((idea, i) => (
            <div key={i} className="flex items-center gap-3 bg-[#0a1018] border border-slate-800 rounded-lg px-4 py-3">
              <span className="text-xs font-mono text-slate-600">{String(i + 1).padStart(2, '0')}</span>
              <span className="text-sm text-slate-300">{idea}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card-sm">
        <span className="card-label">Networking</span>
        <p className="text-sm text-slate-400">Light artist/brand outreach only. Do not let this eat TEAS time.</p>
      </div>
    </div>
    </ErrorBoundary>
  );
}
