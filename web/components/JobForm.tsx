'use client';

import { useState } from 'react';
import type { JobApplication, JobStatus, Priority } from '@/lib/types';

const STATUSES: JobStatus[] = ['Applied', 'Waiting', 'Follow-up needed', 'Interview scheduled', 'Rejected', 'Offer'];
const PRIORITIES: Priority[] = ['high', 'medium', 'low'];

type FormData = Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>;

const EMPTY: FormData = {
  role: '', company: '', status: 'Applied', priority: 'medium',
  dateApplied: new Date().toISOString().split('T')[0],
  nextFollowUp: '', notes: '', isHotLead: false,
};

interface Props {
  initial?: JobApplication;
  onSave: (data: FormData) => void;
  onCancel: () => void;
}

export default function JobForm({ initial, onSave, onCancel }: Props) {
  const [form, setForm] = useState<FormData>(initial ? {
    role: initial.role, company: initial.company, status: initial.status,
    priority: initial.priority, dateApplied: initial.dateApplied,
    nextFollowUp: initial.nextFollowUp, notes: initial.notes, isHotLead: initial.isHotLead,
  } : EMPTY);

  const set = (key: keyof FormData, val: unknown) => setForm((f) => ({ ...f, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.role.trim()) return;
    onSave(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Role + Company */}
      <div className="grid grid-cols-2 gap-4">
        <div className="form-section">
          <label className="form-label">Job Title *</label>
          <input className="form-input" value={form.role} onChange={(e) => set('role', e.target.value)} placeholder="Patient Service Coordinator" required />
        </div>
        <div className="form-section">
          <label className="form-label">Company</label>
          <input className="form-input" value={form.company} onChange={(e) => set('company', e.target.value)} placeholder="Sample Health Clinic" />
        </div>
      </div>

      {/* Status */}
      <div className="form-section">
        <label className="form-label">Application Status</label>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button key={s} type="button" onClick={() => set('status', s)}
              className={`chip ${form.status === s ? 'chip-on' : 'chip-off'}`}>
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Priority + Hot lead */}
      <div className="grid grid-cols-2 gap-4">
        <div className="form-section">
          <label className="form-label">Priority</label>
          <div className="flex gap-2 mt-1">
            {PRIORITIES.map((p) => (
              <button key={p} type="button" onClick={() => set('priority', p)}
                className={`flex-1 py-1.5 rounded-lg border text-xs font-medium capitalize transition-all ${
                  form.priority === p
                    ? p === 'high' ? 'bg-red-950/30 border-red-700/50 text-red-400'
                      : p === 'medium' ? 'bg-yellow-950/30 border-yellow-700/50 text-yellow-400'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                    : 'border-slate-700/50 text-slate-500 hover:border-slate-600'
                }`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <div className="form-section flex items-end pb-0.5">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <div
              onClick={() => set('isHotLead', !form.isHotLead)}
              className={`w-9 h-5 rounded-full transition-all relative ${form.isHotLead ? 'bg-cyan-500' : 'bg-slate-700'}`}
            >
              <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${form.isHotLead ? 'left-4' : 'left-0.5'}`} />
            </div>
            <span className="text-sm text-slate-300">Hot Lead</span>
          </label>
        </div>
      </div>

      {/* Dates */}
      <div className="grid grid-cols-2 gap-4">
        <div className="form-section">
          <label className="form-label">Date Applied</label>
          <input type="date" className="form-input" value={form.dateApplied} onChange={(e) => set('dateApplied', e.target.value)} />
        </div>
        <div className="form-section">
          <label className="form-label">Next Follow-up Date</label>
          <input type="date" className="form-input" value={form.nextFollowUp} onChange={(e) => set('nextFollowUp', e.target.value)} />
        </div>
      </div>

      {/* Notes */}
      <div className="form-section">
        <label className="form-label">Notes</label>
        <textarea className="form-input" value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Context, contact info, what was said…" />
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-2 border-t border-slate-800">
        <button type="submit" className="btn-primary">{initial ? 'Save Changes' : 'Add Application'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
  );
}
