'use client';

import { useState } from 'react';
import type { Client, ClientType, Platform, ClientStatus, Priority } from '@/lib/types';

const CLIENT_TYPES: ClientType[] = ['E-commerce', 'SMS / Email', 'Meta Ads', 'Creative Assets', 'Website / Landing Page', 'Other'];
const PLATFORMS: Platform[] = ['Meta', 'Instagram', 'TikTok', 'Google', 'Shopify', 'Postscript', 'Klaviyo', 'Other'];
const STATUSES: ClientStatus[] = ['Lead', 'Active', 'Waiting on client', 'Paused', 'Completed'];
const PRIORITIES: Priority[] = ['high', 'medium', 'low'];

type FormData = Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;

const EMPTY: FormData = {
  name: '', brand: '', clientTypes: [], goal: '', offer: '', platforms: [],
  status: 'Lead', lastRecommendation: '', nextAction: '', nextCheckIn: '',
  notes: '', priority: 'medium',
  targetCustomer: '', funnelStage: '', whatIsWorking: '', whatIsBroken: '',
  whatIsMissing: '', recommendedMove: '', clientMessageDraft: '', activityNotes: [],
};

interface Props {
  initial?: Client;
  onSave: (data: FormData) => void;
  onCancel: () => void;
}

function toggle<T>(arr: T[], val: T): T[] {
  return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
}

export default function ClientForm({ initial, onSave, onCancel }: Props) {
  const [form, setForm] = useState<FormData>(initial ? {
    name: initial.name, brand: initial.brand, clientTypes: initial.clientTypes,
    goal: initial.goal, offer: initial.offer, platforms: initial.platforms,
    status: initial.status, lastRecommendation: initial.lastRecommendation,
    nextAction: initial.nextAction, nextCheckIn: initial.nextCheckIn,
    notes: initial.notes, priority: initial.priority,
    targetCustomer: initial.targetCustomer ?? '', funnelStage: initial.funnelStage ?? '',
    whatIsWorking: initial.whatIsWorking ?? '', whatIsBroken: initial.whatIsBroken ?? '',
    whatIsMissing: initial.whatIsMissing ?? '', recommendedMove: initial.recommendedMove ?? '',
    clientMessageDraft: initial.clientMessageDraft ?? '', activityNotes: initial.activityNotes ?? [],
  } : EMPTY);

  const set = (key: keyof FormData, val: unknown) => setForm((f) => ({ ...f, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.brand.trim()) return;
    onSave(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Row 1 */}
      <div className="grid grid-cols-2 gap-4">
        <div className="form-section">
          <label className="form-label">Client Name *</label>
          <input className="form-input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Alex" required />
        </div>
        <div className="form-section">
          <label className="form-label">Brand / Business *</label>
          <input className="form-input" value={form.brand} onChange={(e) => set('brand', e.target.value)} placeholder="Acme" required />
        </div>
      </div>

      {/* Client types */}
      <div className="form-section">
        <label className="form-label">Client Type</label>
        <div className="flex flex-wrap gap-2">
          {CLIENT_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => set('clientTypes', toggle(form.clientTypes, t))}
              className={form.clientTypes.includes(t) ? 'chip-on' : 'chip-off'}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Goal + Offer */}
      <div className="form-section">
        <label className="form-label">Main Goal</label>
        <input className="form-input" value={form.goal} onChange={(e) => set('goal', e.target.value)} placeholder="Grow SMS list via Postscript…" />
      </div>
      <div className="form-section">
        <label className="form-label">Current Offer</label>
        <input className="form-input" value={form.offer} onChange={(e) => set('offer', e.target.value)} placeholder="10% off via SMS signup popup" />
      </div>

      {/* Platforms */}
      <div className="form-section">
        <label className="form-label">Platforms</label>
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <button key={p} type="button" onClick={() => set('platforms', toggle(form.platforms, p))}
              className={form.platforms.includes(p) ? 'chip-on' : 'chip-off'}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Status + Priority */}
      <div className="grid grid-cols-2 gap-4">
        <div className="form-section">
          <label className="form-label">Status</label>
          <select className="form-input" value={form.status} onChange={(e) => set('status', e.target.value as ClientStatus)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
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
      </div>

      {/* Last rec + next action */}
      <div className="form-section">
        <label className="form-label">Last Recommendation</label>
        <textarea className="form-input" value={form.lastRecommendation} onChange={(e) => set('lastRecommendation', e.target.value)} placeholder="Scale 15% if CPL holds…" />
      </div>
      <div className="form-section">
        <label className="form-label">Next Action</label>
        <input className="form-input" value={form.nextAction} onChange={(e) => set('nextAction', e.target.value)} placeholder="Pull 24hr metrics…" />
      </div>

      {/* Check-in date + Notes */}
      <div className="grid grid-cols-2 gap-4">
        <div className="form-section">
          <label className="form-label">Next Check-in Date</label>
          <input type="date" className="form-input" value={form.nextCheckIn} onChange={(e) => set('nextCheckIn', e.target.value)} />
        </div>
      </div>
      <div className="form-section">
        <label className="form-label">Notes</label>
        <textarea className="form-input" value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Campaign details, history, context…" />
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-2 border-t border-slate-800">
        <button type="submit" className="btn-primary">
          {initial ? 'Save Changes' : 'Add Client'}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
  );
}
