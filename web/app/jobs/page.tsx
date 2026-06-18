'use client';

import { useState } from 'react';
import { useJobs } from '@/lib/jobsStore';
import type { JobApplication, JobStatus, JobManualStats } from '@/lib/types';
import Modal from '@/components/Modal';
import JobForm from '@/components/JobForm';
import ErrorBoundary from '@/components/ErrorBoundary';

const STATUS_BADGE: Record<JobStatus, string> = {
  Applied: 'badge badge-pending',
  Waiting: 'badge badge-waiting',
  'Follow-up needed': 'badge badge-hot',
  'Interview scheduled': 'badge badge-active',
  Rejected: 'badge bg-red-500/10 text-red-400 border border-red-500/20',
  Offer: 'badge bg-purple-500/10 text-purple-400 border border-purple-500/20',
};

const STATUSES: JobStatus[] = ['Applied', 'Waiting', 'Follow-up needed', 'Interview scheduled', 'Rejected', 'Offer'];
const BEST_FIT = ['Patient Services', 'Scheduling Coordinator', 'Medical Receptionist', 'Behavioral Health Liaison', 'Community Health', 'Patient Access Rep'];

function StatCell({ label, value, sub, valueClass = 'text-cyan-400', editable = false, onEdit }: {
  label: string; value: string | number; sub: string; valueClass?: string;
  editable?: boolean; onEdit?: (v: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));

  if (editable && editing) {
    return (
      <div className="card-sm text-center">
        <input
          autoFocus
          type="number"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { onEdit?.(parseInt(draft) || 0); setEditing(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { onEdit?.(parseInt(draft) || 0); setEditing(false); } if (e.key === 'Escape') setEditing(false); }}
          className="w-full text-center bg-transparent text-2xl font-bold text-white border-b border-cyan-500 outline-none"
        />
        <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">{label}</div>
      </div>
    );
  }

  return (
    <div
      className={`card-sm text-center ${editable ? 'cursor-pointer hover:border-cyan-800/50 transition-all' : ''}`}
      onClick={() => editable && setEditing(true)}
      title={editable ? 'Click to edit' : undefined}
    >
      <div className={`text-3xl font-bold ${valueClass}`}>{value}</div>
      <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">{label}</div>
      <div className="text-xs text-slate-600 mt-0.5">{sub}</div>
      {editable && <div className="text-[9px] text-slate-700 mt-0.5 font-mono">click to edit</div>}
    </div>
  );
}

export default function JobsPage() {
  const {
    jobs, manualStats, loaded, trackedCount, trackedInterviews, trackedHotLeads, trackedFollowUps,
    updateManualStats, addJob, updateJob, deleteJob, setStatus, toggleHotLead,
  } = useJobs();

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<JobApplication | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [filter, setFilter] = useState<JobStatus | 'all' | 'hot'>('all');

  if (!loaded) return <div className="p-8 text-slate-600 text-sm font-mono">Loading...</div>;

  const filtered = jobs.filter((j) => {
    if (filter === 'all') return true;
    if (filter === 'hot') return j.isHotLead;
    return j.status === filter;
  });

  const actionNeeded = jobs.filter((j) => j.status === 'Follow-up needed' || j.isHotLead);

  const filterCount = (f: typeof filter) => {
    if (f === 'all') return jobs.length;
    if (f === 'hot') return trackedHotLeads;
    return jobs.filter((j) => j.status === f).length;
  };

  return (
    <ErrorBoundary section="Job Search">
    <div className="p-8 space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="card-label">Career</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Healthcare Job Search</h1>
          <p className="text-xs text-slate-500 mt-1">Check Indeed/email daily. Respond fast. Apply to 1-3 quality roles.</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary">+ Add Application</button>
      </div>

      {/* Stats — manual editable + tracked */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="card-label mb-0">Headline Stats</span>
          <span className="text-[10px] text-slate-600 font-mono">(click any stat to edit manually)</span>
        </div>
        <div className="grid grid-cols-4 gap-4">
          <StatCell label="Applications" value={manualStats.totalApplications} sub={`${trackedCount} tracked in app`} valueClass="text-cyan-400" editable onEdit={(v) => updateManualStats({ totalApplications: v })} />
          <StatCell label="Interviews" value={manualStats.confirmedInterviews > 0 ? manualStats.confirmedInterviews : trackedInterviews} sub={`${trackedInterviews} tracked in app`} valueClass="text-green-400" editable onEdit={(v) => updateManualStats({ confirmedInterviews: v })} />
          <StatCell label="Hot Leads" value={trackedHotLeads} sub="tracked in app" valueClass="text-yellow-400" />
          <StatCell label="Follow-ups" value={trackedFollowUps} sub="follow-up needed" valueClass="text-orange-400" />
        </div>
      </div>

      {/* Action required */}
      {actionNeeded.length > 0 && (
        <div className="border border-cyan-500/25 bg-cyan-950/15 rounded-xl p-4">
          <div className="card-label" style={{ color: '#22d3ee70' }}>Action Required</div>
          <div className="space-y-2">
            {actionNeeded.slice(0, 3).map((j) => (
              <div key={j.id} className="flex items-start gap-3">
                <div className="dot-hot mt-1.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-white text-sm font-medium">{j.role}</span>
                  {j.company && j.company !== '—' && <span className="text-slate-500 text-sm ml-2">@ {j.company}</span>}
                  {j.notes && <p className="text-xs text-yellow-300/70 mt-0.5 truncate">{j.notes}</p>}
                </div>
                <button onClick={() => setStatus(j.id, 'Waiting')}
                  className="text-[10px] text-slate-600 hover:text-green-400 border border-slate-700/40 hover:border-green-800 rounded px-2 py-0.5 transition-all flex-shrink-0 whitespace-nowrap">
                  Mark done
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-xs text-slate-600 font-mono uppercase tracking-wider mr-1">Filter:</span>
        {(['all', 'hot', ...STATUSES] as const).map((f) => {
          const count = filterCount(f);
          return (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-xs px-2.5 py-1 rounded-lg border transition-all whitespace-nowrap ${
                filter === f
                  ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                  : 'border-slate-700/50 text-slate-500 hover:border-slate-600 hover:text-slate-400'
              }`}>
              {f === 'all' ? 'All' : f === 'hot' ? '🔥 Hot' : f}
              {count > 0 && <span className="ml-1 opacity-50">({count})</span>}
            </button>
          );
        })}
      </div>

      {/* Applications list — clean card-per-row */}
      <div className="space-y-2">
        {filtered.length === 0 && (
          <div className="card py-10 text-center text-slate-600 text-sm italic">
            {filter === 'all' ? 'No applications yet. Click "+ Add Application" to start.' : `No applications with status "${filter}".`}
          </div>
        )}

        {filtered.map((job) => (
          <div key={job.id} className="bg-[#0d1320] border border-cyan-900/20 rounded-xl p-4 hover:border-slate-700/50 transition-all">
            <div className="flex items-start gap-3">
              {/* Hot lead toggle */}
              <button onClick={() => toggleHotLead(job.id)} title="Toggle hot lead" className="flex-shrink-0 text-lg mt-0.5">
                <span className={job.isHotLead ? 'opacity-100' : 'opacity-20 hover:opacity-60 transition-opacity'}>🔥</span>
              </button>

              {/* Content */}
              <div className="flex-1 min-w-0">
                {/* Line 1: title + company */}
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="text-sm font-semibold text-slate-100">{job.role}</span>
                  {job.company && job.company !== '—' && (
                    <span className="text-xs text-slate-500">@ {job.company}</span>
                  )}
                </div>
                {/* Line 2: badges */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={STATUS_BADGE[job.status]}>{job.status}</span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                    job.priority === 'high' ? 'text-red-400 border-red-900/50 bg-red-950/20'
                    : job.priority === 'medium' ? 'text-yellow-400 border-yellow-900/50 bg-yellow-950/20'
                    : 'text-slate-500 border-slate-700/50'
                  }`}>{job.priority}</span>
                  {job.dateApplied && <span className="text-xs text-slate-600 font-mono">{job.dateApplied}</span>}
                  {job.nextFollowUp && (
                    <span className="text-xs text-orange-400/70 font-mono">↻ {job.nextFollowUp}</span>
                  )}
                </div>
                {/* Line 3: notes */}
                {job.notes && (
                  <p className="text-xs text-slate-500 mt-1.5 leading-snug">{job.notes}</p>
                )}
              </div>

              {/* Right actions */}
              <div className="flex flex-col items-end gap-2 flex-shrink-0">
                {/* Status change */}
                <select
                  value={job.status}
                  onChange={(e) => setStatus(job.id, e.target.value as JobStatus)}
                  className="bg-[#0a1018] border border-slate-700/40 text-xs text-slate-400 rounded-lg px-2 py-1.5 outline-none hover:border-slate-600 cursor-pointer"
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                {/* Edit / Delete */}
                <div className="flex items-center gap-1.5">
                  <button onClick={() => setEditing(job)}
                    className="text-xs text-slate-500 hover:text-cyan-400 border border-slate-700/40 hover:border-cyan-800/50 rounded px-2 py-0.5 transition-all">
                    Edit
                  </button>
                  {confirmDelete === job.id ? (
                    <div className="flex items-center gap-1">
                      <button onClick={() => { deleteJob(job.id); setConfirmDelete(null); }}
                        className="text-xs text-red-400 border border-red-900/40 rounded px-2 py-0.5 hover:bg-red-950/20 transition-all">
                        Delete
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className="text-xs text-slate-600 hover:text-slate-400 px-1">✕</button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmDelete(job.id)}
                      className="text-xs text-slate-600 hover:text-red-400 border border-transparent hover:border-red-900/30 rounded px-2 py-0.5 transition-all">
                      ×
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Best fit roles */}
      <div className="card">
        <span className="card-label">Best-Fit Role Types</span>
        <div className="flex flex-wrap gap-2">
          {BEST_FIT.map((r) => (
            <div key={r} className="bg-[#0a1018] border border-cyan-900/30 rounded-lg px-3 py-1.5 text-sm text-slate-300">{r}</div>
          ))}
        </div>
        <p className="text-xs text-slate-600 mt-3">Filter Indeed by these role types. Skip anything heavy in insurance auth/billing.</p>
      </div>

      {/* Modals */}
      {showAdd && (
        <Modal title="Add Job Application" onClose={() => setShowAdd(false)}>
          <JobForm onSave={(data) => { addJob(data); setShowAdd(false); }} onCancel={() => setShowAdd(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title={`Edit — ${editing.role}`} onClose={() => setEditing(null)}>
          <JobForm initial={editing} onSave={(data) => { updateJob(editing.id, data); setEditing(null); }} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
    </ErrorBoundary>
  );
}
