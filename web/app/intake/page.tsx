'use client';

import { useState, useEffect } from 'react';
import AnalyticsIntakePanel from '@/components/AnalyticsIntakePanel';
import ErrorBoundary from '@/components/ErrorBoundary';
import { useClients } from '@/lib/clientsStore';
import { getProspects } from '@/lib/prospectsStore';
import type { Prospect } from '@/lib/prospectsStore';
import type { Section } from '@/lib/types';

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export default function IntakePage() {
  const { clients } = useClients();
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedProspectId, setSelectedProspectId] = useState('');
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [tasksFeedback, setTasksFeedback] = useState<string | null>(null);

  useEffect(() => { setProspects(getProspects().filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status))); }, []);

  const selectedClient  = clients.find(c => c.id === selectedClientId);
  const selectedProspect = prospects.find(p => p.id === selectedProspectId);

  const handleTasksAdded = (tasks: Array<{ text: string; section: Section }>) => {
    try {
      const existing = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
      const newTasks = tasks.map(t => ({
        id: uid(), text: t.text, done: false, priority: 'medium',
        section: t.section, dueDate: 'today', createdAt: new Date().toISOString(),
        sourceType: 'analytics-intake',
        linkedClientId: selectedClientId || undefined,
        linkedProspectId: selectedProspectId || undefined,
        sourceLabel: selectedClient
          ? `Analytics Intake — ${selectedClient.brand}`
          : selectedProspect
            ? `Analytics Intake — ${selectedProspect.businessName}`
            : 'Analytics Intake',
      }));
      localStorage.setItem('war-room-v1', JSON.stringify([...newTasks, ...existing]));
      setTasksFeedback(`Added ${tasks.length} task${tasks.length === 1 ? '' : 's'} to ${tasks.map(t => t.section).join(', ')}`);
      setTimeout(() => setTasksFeedback(null), 3000);
    } catch {}
  };

  return (
    <ErrorBoundary section="Analytics Intake">
      <div className="p-8 space-y-6 max-w-4xl">
        {/* Header */}
        <div>
          <div className="card-label">Ads & Analytics</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Analytics Intake</h1>
          <p className="text-xs text-slate-500 mt-1">
            Paste Meta Ads, IG, TikTok, Shopify, Postscript, or Klaviyo data — get a media buyer diagnosis, client update, and tasks.
          </p>
        </div>

        {/* Link selectors */}
        <div className="card space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Link to Client (optional)</div>
              <select
                value={selectedClientId}
                onChange={e => { setSelectedClientId(e.target.value); if (e.target.value) setSelectedProspectId(''); }}
                className="w-full bg-[#0a1018] border border-slate-700/40 text-xs text-slate-400 rounded-lg px-3 py-2 outline-none hover:border-slate-600 cursor-pointer"
              >
                <option value="">No client — general intake</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.brand} ({c.name})</option>
                ))}
              </select>
              {selectedClient && (
                <p className="text-[10px] font-mono text-cyan-600 mt-1">{selectedClient.status} · {selectedClient.platforms.join(', ')}</p>
              )}
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Link to RIO Prospect (optional)</div>
              <select
                value={selectedProspectId}
                onChange={e => { setSelectedProspectId(e.target.value); if (e.target.value) setSelectedClientId(''); }}
                className="w-full bg-[#0a1018] border border-slate-700/40 text-xs text-slate-400 rounded-lg px-3 py-2 outline-none hover:border-slate-600 cursor-pointer"
              >
                <option value="">No prospect linked</option>
                {prospects.map(p => (
                  <option key={p.id} value={p.id}>{p.businessName} ({p.status})</option>
                ))}
              </select>
              {selectedProspect && (
                <p className="text-[10px] font-mono text-orange-600 mt-1">{selectedProspect.serviceFit} · {selectedProspect.location || 'No location'}</p>
              )}
            </div>
          </div>
        </div>

        {/* Task feedback banner */}
        {tasksFeedback && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-lg"
            style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)' }}>
            <div className="w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0" />
            <span className="text-xs text-green-400 font-mono">{tasksFeedback}</span>
          </div>
        )}

        {/* Main intake panel */}
        <AnalyticsIntakePanel
          clientId={selectedClientId || undefined}
          clientName={selectedClient?.brand}
          linkedProspectId={selectedProspectId || undefined}
          onTasksAdded={handleTasksAdded}
        />
      </div>
    </ErrorBoundary>
  );
}
