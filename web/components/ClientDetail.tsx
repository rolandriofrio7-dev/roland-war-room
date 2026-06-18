'use client';

import { useState, useEffect } from 'react';
import type { Client, ClientStatus, ClientNote } from '@/lib/types';
import type { Section } from '@/lib/types';
import AnalyticsIntakePanel from '@/components/AnalyticsIntakePanel';
import { getProspects } from '@/lib/prospectsStore';
import type { Prospect } from '@/lib/prospectsStore';
import { getIntakeSessions, getSessionsForClient } from '@/lib/analyticsIntake';
import type { IntakeSession } from '@/lib/analyticsTypes';
import { getIntakes } from '@/lib/rioIntakeStore';
import type { RioIntake } from '@/lib/rioIntakeStore';

type Tab = 'overview' | 'analysis' | 'notes' | 'actions' | 'analytics' | 'intelligence' | 'ads';

const STATUS_OPTIONS: ClientStatus[] = ['Lead', 'Active', 'Waiting on client', 'Paused', 'Completed'];

const STATUS_BADGE: Record<ClientStatus, string> = {
  Lead: 'badge badge-waiting',
  Active: 'badge badge-active',
  'Waiting on client': 'badge badge-stalled',
  Paused: 'badge badge-paused',
  Completed: 'badge bg-blue-500/10 text-blue-400 border border-blue-500/20',
};

function InlineField({ label, value, onChange, textarea = false, placeholder }: {
  label: string; value: string; onChange: (v: string) => void;
  textarea?: boolean; placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const save = () => { onChange(draft); setEditing(false); };
  const cancel = () => { setDraft(value); setEditing(false); };

  if (editing) {
    return (
      <div>
        <div className="form-label">{label}</div>
        {textarea ? (
          <textarea
            autoFocus value={draft} onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Escape') cancel(); }}
            className="form-input w-full"
            rows={3}
          />
        ) : (
          <input
            autoFocus value={draft} onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }}
            className="form-input w-full"
            placeholder={placeholder}
          />
        )}
        <div className="flex gap-2 mt-1">
          <button onClick={save} className="text-xs text-cyan-400 hover:text-cyan-300">Save</button>
          <button onClick={cancel} className="text-xs text-slate-500 hover:text-slate-300">Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="form-label">{label}</div>
      <div
        onClick={() => { setDraft(value); setEditing(true); }}
        className={`text-sm leading-relaxed cursor-pointer hover:bg-white/[0.03] rounded px-2 -mx-2 py-1 transition-all group ${value ? 'text-slate-300' : 'text-slate-600 italic'}`}
      >
        {value || placeholder || `Click to add ${label.toLowerCase()}…`}
        <span className="ml-2 text-[10px] text-slate-700 group-hover:text-slate-500 transition-colors">✎</span>
      </div>
    </div>
  );
}

interface Props {
  client: Client;
  onUpdate: (id: string, data: Partial<Client>) => void;
  onAddNote: (clientId: string, text: string) => void;
  onEditNote: (clientId: string, noteId: string, text: string) => void;
  onToggleNoteImportant: (clientId: string, noteId: string) => void;
  onDeleteNote: (clientId: string, noteId: string) => void;
  onClose: () => void;
}

export default function ClientDetail({ client, onUpdate, onAddNote, onEditNote, onToggleNoteImportant, onDeleteNote, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('overview');
  const [newNote, setNewNote] = useState('');
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [editNoteDraft, setEditNoteDraft] = useState('');
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<string | null>(null);
  const [linkedProspect, setLinkedProspect] = useState<Prospect | null>(null);
  const [linkedSessions, setLinkedSessions] = useState<IntakeSession[]>([]);
  const [linkedTasks, setLinkedTasks] = useState<Array<Record<string, unknown>>>([]);
  const [linkedIntake, setLinkedIntake] = useState<RioIntake | null>(null);
  const [linkedCampaigns, setLinkedCampaigns] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    // Find linked prospect
    if (client.linkedProspectId) {
      const p = getProspects().find(x => x.id === client.linkedProspectId) ?? null;
      setLinkedProspect(p);
    } else {
      // Try matching by brand name
      const match = getProspects().find(p => p.businessName.toLowerCase() === client.brand.toLowerCase());
      setLinkedProspect(match ?? null);
    }
    // Load analytics sessions
    const sessions = client.id ? getSessionsForClient(client.id) : [];
    const allSessions = getIntakeSessions();
    const prospectSessions = client.linkedProspectId
      ? allSessions.filter(s => s.linkedProspectId === client.linkedProspectId)
      : [];
    const combined = [...sessions, ...prospectSessions.filter(s => !sessions.find(x => x.id === s.id))];
    setLinkedSessions(combined.slice(0, 10));
    // Load linked tasks
    try {
      const allTasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
      const clientTasks = allTasks.filter(t =>
        t['linkedClientId'] === client.id ||
        (client.linkedProspectId && t['linkedProspectId'] === client.linkedProspectId)
      );
      setLinkedTasks(clientTasks.slice(0, 10));
    } catch { setLinkedTasks([]); }
    // Load linked intake (via prospect's linkedIntakeId)
    try {
      const prospects = getProspects();
      const prospect = client.linkedProspectId
        ? prospects.find(p => p.id === client.linkedProspectId)
        : prospects.find(p => p.businessName.toLowerCase() === client.brand.toLowerCase());
      if (prospect?.linkedIntakeId) {
        const intake = getIntakes().find(x => x.id === prospect.linkedIntakeId) ?? null;
        setLinkedIntake(intake);
      } else {
        setLinkedIntake(null);
      }
    } catch { setLinkedIntake(null); }
    // Load linked ad campaigns
    try {
      const allCampaigns = JSON.parse(localStorage.getItem('war-room-ads-v1') ?? '[]') as Array<Record<string, unknown>>;
      const filtered = allCampaigns.filter(c =>
        c['clientId'] === client.id ||
        (typeof c['clientName'] === 'string' && typeof client.brand === 'string' &&
         c['clientName'].toLowerCase() === client.brand.toLowerCase())
      );
      setLinkedCampaigns(filtered);
    } catch { setLinkedCampaigns([]); }
  }, [client.id, client.linkedProspectId, client.brand]);

  const update = (key: keyof Client, val: string) => onUpdate(client.id, { [key]: val });

  const addNote = () => {
    if (newNote.trim()) { onAddNote(client.id, newNote.trim()); setNewNote(''); }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'analysis', label: 'CRM Analysis' },
    { key: 'notes', label: `Notes (${(client.activityNotes ?? []).length})` },
    { key: 'actions', label: 'Actions' },
    { key: 'analytics', label: '◆ Analytics' },
    { key: 'intelligence', label: `⊗ Linked Intel${(linkedProspect || linkedSessions.length > 0 || linkedTasks.length > 0) ? ' ●' : ''}` },
    { key: 'ads', label: `◈ Ads${linkedCampaigns.length > 0 ? ` (${linkedCampaigns.length})` : ''}` },
  ];

  const handleAnalyticsTasksAdded = (tasks: Array<{ text: string; section: Section }>) => {
    try {
      const existing = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<{
        id: string; text: string; done: boolean; priority: string;
        section: string; dueDate: string; createdAt: string;
      }>;
      const newTasks = tasks.map(t => ({
        id: Math.random().toString(36).slice(2),
        text: t.text, done: false, priority: 'medium',
        section: t.section, dueDate: 'today',
        createdAt: new Date().toISOString(),
      }));
      localStorage.setItem('war-room-v1', JSON.stringify([...newTasks, ...existing]));
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer from right */}
      <div className="relative ml-auto w-full max-w-2xl bg-[#0a0e17] border-l border-cyan-900/30 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white">{client.brand}</h2>
                <span className={STATUS_BADGE[client.status]}>{client.status}</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{client.name}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white text-xl w-8 h-8 flex items-center justify-center rounded hover:bg-white/5 transition-all">×</button>
        </div>

        {/* Tab bar */}
        <div className="flex border-b border-slate-800 flex-shrink-0 px-6">
          {tabs.map(({ key, label }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`px-3 py-3 text-xs font-medium border-b-2 transition-all -mb-px ${
                tab === key ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}>
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">

          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="form-label">Client Name</div>
                  <p className="text-sm text-slate-300">{client.name}</p>
                </div>
                <div>
                  <div className="form-label">Brand</div>
                  <p className="text-sm text-slate-300">{client.brand}</p>
                </div>
                <div>
                  <div className="form-label">Client Types</div>
                  <div className="flex flex-wrap gap-1.5">
                    {client.clientTypes.length > 0 ? client.clientTypes.map((t) => (
                      <span key={t} className="chip-on text-[10px]">{t}</span>
                    )) : <span className="text-xs text-slate-600">—</span>}
                  </div>
                </div>
                <div>
                  <div className="form-label">Platforms</div>
                  <div className="flex flex-wrap gap-1.5">
                    {client.platforms.length > 0 ? client.platforms.map((p) => (
                      <span key={p} className="chip-on text-[10px]">{p}</span>
                    )) : <span className="text-xs text-slate-600">—</span>}
                  </div>
                </div>
              </div>

              <InlineField label="Goal" value={client.goal} onChange={(v) => update('goal', v)} textarea placeholder="What are we trying to achieve?" />
              <InlineField label="Current Offer" value={client.offer} onChange={(v) => update('offer', v)} placeholder="10% off via SMS signup…" />

              <div className="grid grid-cols-2 gap-4">
                <InlineField label="Next Action" value={client.nextAction} onChange={(v) => update('nextAction', v)} placeholder="Pull 24hr metrics…" />
                <InlineField label="Next Check-in" value={client.nextCheckIn} onChange={(v) => update('nextCheckIn', v)} placeholder="YYYY-MM-DD" />
              </div>

              <InlineField label="Last Recommendation" value={client.lastRecommendation} onChange={(v) => update('lastRecommendation', v)} textarea placeholder="Scale 15% if CPL holds…" />
              <InlineField label="General Notes" value={client.notes} onChange={(v) => update('notes', v)} textarea placeholder="Background context, history…" />
            </div>
          )}

          {/* CRM ANALYSIS */}
          {tab === 'analysis' && (
            <div className="space-y-5">
              <div className="card-sm bg-cyan-950/10 border-cyan-900/30">
                <p className="text-xs text-cyan-400/70">These fields are your internal CRM analysis — not visible to the client. Click any field to edit it.</p>
              </div>
              <InlineField label="Target Customer" value={client.targetCustomer} onChange={(v) => update('targetCustomer', v)} placeholder="Streetwear shoppers, 18–35, Instagram/TikTok…" />
              <InlineField label="Funnel Stage" value={client.funnelStage} onChange={(v) => update('funnelStage', v)} placeholder="TOFU / MOFU / BOFU — where in the funnel are they?" />
              <InlineField label="What Is Working" value={client.whatIsWorking} onChange={(v) => update('whatIsWorking', v)} textarea placeholder="CPL in range, automations live…" />
              <InlineField label="What Is Broken / Not Working" value={client.whatIsBroken} onChange={(v) => update('whatIsBroken', v)} textarea placeholder="Engagement objective mismatch, high CPL on ad X…" />
              <InlineField label="What Data Is Missing" value={client.whatIsMissing} onChange={(v) => update('whatIsMissing', v)} textarea placeholder="Revenue attribution, post-signup conversions…" />
              <InlineField label="Recommended Next Move" value={client.recommendedMove} onChange={(v) => update('recommendedMove', v)} textarea placeholder="Scale 15%, test a second creative, add welcome flow…" />

              <div>
                <div className="form-label">Client Message Draft</div>
                <div className="bg-[#0a1018] border border-slate-700/40 rounded-lg p-4 relative group">
                  {client.clientMessageDraft ? (
                    <p className="text-sm text-slate-300 whitespace-pre-wrap">{client.clientMessageDraft}</p>
                  ) : (
                    <p className="text-sm text-slate-600 italic">Click to draft a message to send the client…</p>
                  )}
                  <button onClick={() => {
                    const val = prompt('Edit client message draft:', client.clientMessageDraft);
                    if (val !== null) update('clientMessageDraft', val);
                  }} className="absolute top-2 right-2 text-[10px] text-slate-600 hover:text-cyan-400 border border-transparent hover:border-cyan-800/50 rounded px-1.5 py-0.5 transition-all">
                    ✎ Edit
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* NOTES */}
          {tab === 'notes' && (
            <div className="space-y-4">
              {/* Add note */}
              <div className="flex gap-2">
                <input
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }}
                  placeholder="Add a note… (Enter to save)"
                  className="form-input flex-1"
                />
                <button onClick={addNote} className="btn-primary px-4" disabled={!newNote.trim()}>Add</button>
              </div>

              {/* Notes list */}
              {(client.activityNotes ?? []).length === 0 && (
                <p className="text-slate-600 text-sm italic text-center py-6">No notes yet. Add one above.</p>
              )}

              {(client.activityNotes ?? []).map((note: ClientNote) => {
                const isEditing = editingNote === note.id;
                return (
                  <div key={note.id} className={`bg-[#0d1320] border rounded-xl p-4 ${note.important ? 'border-yellow-800/40' : 'border-slate-800/60'}`}>
                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          autoFocus
                          value={editNoteDraft}
                          onChange={(e) => setEditNoteDraft(e.target.value)}
                          className="form-input w-full"
                          rows={3}
                        />
                        <div className="flex gap-2">
                          <button onClick={() => { onEditNote(client.id, note.id, editNoteDraft); setEditingNote(null); }} className="btn-primary btn-sm">Save</button>
                          <button onClick={() => setEditingNote(null)} className="btn-ghost btn-sm">Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start gap-2">
                          {note.important && <span className="text-yellow-400 text-sm flex-shrink-0">★</span>}
                          <p className="text-sm text-slate-300 flex-1 leading-relaxed">{note.text}</p>
                        </div>
                        <div className="flex items-center gap-3 mt-3">
                          <span className="text-[10px] font-mono text-slate-600">
                            {new Date(note.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <div className="flex items-center gap-2 ml-auto">
                            <button onClick={() => onToggleNoteImportant(client.id, note.id)}
                              className={`text-xs border rounded px-1.5 py-0.5 transition-all ${note.important ? 'text-yellow-400 border-yellow-800/40 hover:border-yellow-700' : 'text-slate-600 border-slate-700/40 hover:text-yellow-400 hover:border-yellow-800/40'}`}>
                              {note.important ? '★ Important' : '☆ Mark'}
                            </button>
                            <button onClick={() => { setEditNoteDraft(note.text); setEditingNote(note.id); }}
                              className="text-xs text-slate-600 hover:text-cyan-400 border border-slate-700/40 hover:border-cyan-800/50 rounded px-1.5 py-0.5 transition-all">
                              Edit
                            </button>
                            {confirmDeleteNote === note.id ? (
                              <>
                                <button onClick={() => { onDeleteNote(client.id, note.id); setConfirmDeleteNote(null); }}
                                  className="text-xs text-red-400 border border-red-900/40 rounded px-1.5 py-0.5">
                                  Delete
                                </button>
                                <button onClick={() => setConfirmDeleteNote(null)} className="text-xs text-slate-500 px-1">✕</button>
                              </>
                            ) : (
                              <button onClick={() => setConfirmDeleteNote(note.id)}
                                className="text-xs text-slate-600 hover:text-red-400 border border-transparent hover:border-red-900/30 rounded px-1.5 py-0.5 transition-all">
                                ×
                              </button>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ANALYTICS */}
          {tab === 'analytics' && (
            <div>
              <div className="mb-4">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Client Intelligence</div>
                <p className="text-xs text-slate-500">Paste ad data, IG insights, or Postscript/Klaviyo metrics for {client.brand}. Diagnosis and client update will be scoped to this client.</p>
              </div>
              <AnalyticsIntakePanel
                clientId={client.id}
                clientName={client.brand}
                onTasksAdded={handleAnalyticsTasksAdded}
              />
            </div>
          )}

          {/* LINKED INTELLIGENCE */}
          {tab === 'intelligence' && (
            <div className="space-y-5">
              {/* RIO Prospect link */}
              <div>
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-2">RIO Prospect</div>
                {linkedProspect ? (
                  <div className="card space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm text-white font-semibold">{linkedProspect.businessName}</span>
                      <span className="text-[9px] font-mono text-slate-500 border border-slate-700/40 px-1.5 py-0.5 rounded">{linkedProspect.status}</span>
                      <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/30 px-1.5 py-0.5 rounded">{linkedProspect.serviceFit}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                      {linkedProspect.source && <div><span className="text-slate-600">Source: </span><span className="text-slate-400">{linkedProspect.source}</span></div>}
                      {linkedProspect.location && <div><span className="text-slate-600">Location: </span><span className="text-slate-400">{linkedProspect.location}</span></div>}
                      {linkedProspect.outreachAngle && <div className="col-span-2"><span className="text-slate-600">Angle: </span><span className="text-slate-400 italic">{linkedProspect.outreachAngle}</span></div>}
                      {linkedProspect.painPoint && <div className="col-span-2"><span className="text-slate-600">Pain Point: </span><span className="text-slate-400">{linkedProspect.painPoint}</span></div>}
                    </div>
                    {(linkedProspect.outreachHistory ?? []).length > 0 && (
                      <div className="pt-2" style={{ borderTop: '1px solid rgba(15,24,40,0.5)' }}>
                        <div className="text-[9px] font-mono text-slate-600 mb-1">Outreach history ({linkedProspect.outreachHistory!.length})</div>
                        {linkedProspect.outreachHistory!.slice(0, 2).map(e => (
                          <div key={e.id} className="text-[10px] text-slate-500 font-mono mb-0.5">
                            {e.type.toUpperCase()} — {new Date(e.generatedAt).toLocaleDateString()}{e.sentAt ? ' ✓ Sent' : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="card text-center py-4 space-y-2">
                    <p className="text-[11px] text-slate-600">No linked RIO prospect yet.</p>
                    <p className="text-[10px] text-slate-700">Convert a prospect in RIO Agency → it links here automatically.</p>
                    <a href="/rio" className="inline-block text-[10px] font-mono text-cyan-700 hover:text-cyan-400 transition-colors mt-1">Open RIO Agency →</a>
                  </div>
                )}
              </div>

              {/* Linked tasks */}
              <div>
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-2">Linked Tasks ({linkedTasks.filter(t => !t['done']).length} open)</div>
                {linkedTasks.length > 0 ? (
                  <div className="space-y-1">
                    {linkedTasks.map((t, i) => {
                      const done = Boolean(t['done']);
                      const prio = String(t['priority'] ?? '');
                      return (
                        <div key={String(t['id'] ?? i)} className="flex items-start gap-2 px-2 py-1.5 rounded" style={{ background: 'rgba(10,16,24,0.5)', border: '1px solid rgba(15,24,40,0.6)' }}>
                          <span className={`text-[9px] font-mono mt-0.5 ${done ? 'text-green-600' : 'text-slate-600'}`}>{done ? '✓' : '○'}</span>
                          <div className="flex-1 min-w-0">
                            <span className={`text-[10px] font-mono ${done ? 'line-through text-slate-600' : 'text-slate-300'}`}>{String(t['text'] ?? '')}</span>
                            {!!t['sourceLabel'] && !done && (
                              <div className="text-[9px] font-mono text-slate-700 mt-0.5">⟶ {String(t['sourceLabel'])}</div>
                            )}
                          </div>
                          {prio && <span className={`text-[8px] font-mono flex-shrink-0 ${prio === 'high' ? 'text-red-600' : prio === 'medium' ? 'text-yellow-700' : 'text-slate-700'}`}>{prio}</span>}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="card text-center py-3">
                    <p className="text-[11px] text-slate-600">No linked tasks yet.</p>
                    <p className="text-[10px] text-slate-700 mt-1">Tasks created from RIO prospects or Analytics Intake will appear here.</p>
                  </div>
                )}
              </div>

              {/* Analytics sessions */}
              <div>
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-2">Analytics Intake Sessions ({linkedSessions.length})</div>
                {linkedSessions.length > 0 ? (
                  <div className="space-y-2">
                    {linkedSessions.map(s => {
                      const verdict = s.diagnoses[0]?.label ?? 'No diagnosis';
                      const spend = s.parsedMetrics.spend ? `$${s.parsedMetrics.spend}` : null;
                      const cpl = s.parsedMetrics.cpl ? `$${s.parsedMetrics.cpl.toFixed(2)} CPL` : null;
                      return (
                        <div key={s.id} className="card text-[10px] font-mono space-y-1">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-slate-400">{s.platform.toUpperCase()} — {new Date(s.createdAt).toLocaleDateString()}</span>
                            <span className="text-[9px] border border-slate-700/30 px-1.5 py-0.5 rounded text-slate-600">{s.status}</span>
                          </div>
                          {s.parsedMetrics.campaignName && <div className="text-slate-600">Campaign: {s.parsedMetrics.campaignName}</div>}
                          <div className="flex gap-3 flex-wrap">
                            {spend && <span className="text-slate-500">Spend: {spend}</span>}
                            {cpl && <span className="text-slate-500">{cpl}</span>}
                          </div>
                          <div className="text-cyan-700">Verdict: {verdict}</div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="card text-center py-4">
                    <p className="text-[11px] text-slate-600">No analytics sessions linked yet.</p>
                    <p className="text-[10px] text-slate-700 mt-1">Go to Analytics Intake and link this client or their prospect to a session.</p>
                  </div>
                )}
              </div>

              {/* Lead Intake Origin */}
              {linkedIntake && (
                <div>
                  <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-2">Lead Intake Origin</div>
                  <div className="card space-y-2 text-[10px] font-mono">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-slate-400">Source: </span><span className="text-slate-300">{linkedIntake.source}</span>
                      <span className={`ml-auto px-1.5 py-0.5 rounded border text-[9px] ${linkedIntake.fitScore === 'High' ? 'text-green-400 border-green-900/40' : linkedIntake.fitScore === 'Medium' ? 'text-yellow-400 border-yellow-900/40' : 'text-red-400 border-red-900/40'}`}>{linkedIntake.fitScore} Fit</span>
                    </div>
                    {linkedIntake.painPoint !== 'Unsure' && <div><span className="text-slate-600">Original pain: </span><span className="text-slate-400">{linkedIntake.painPoint}</span></div>}
                    <div><span className="text-slate-600">Service interest: </span><span className="text-slate-400">{linkedIntake.serviceInterest}</span></div>
                    {linkedIntake.budget !== 'Unknown' && <div><span className="text-slate-600">Budget signal: </span><span className="text-slate-400">{linkedIntake.budget}</span></div>}
                    {linkedIntake.urgency !== 'Unknown' && <div><span className="text-slate-600">Urgency at intake: </span><span className="text-slate-400">{linkedIntake.urgency}</span></div>}
                    {linkedIntake.whatINoticed && <div className="col-span-2"><span className="text-slate-600">What I noticed: </span><span className="text-slate-400 italic">{linkedIntake.whatINoticed}</span></div>}
                    {linkedIntake.suggestedOffer && <div className="col-span-2"><span className="text-slate-600">Original offer angle: </span><span className="text-cyan-700">{linkedIntake.suggestedOffer}</span></div>}
                    {(linkedIntake.createdTaskIds ?? []).length > 0 && (
                      <div className="text-slate-600">{linkedIntake.createdTaskIds!.length} task{linkedIntake.createdTaskIds!.length !== 1 ? 's' : ''} created from intake</div>
                    )}
                    <div className="text-slate-700">Captured: {new Date(linkedIntake.createdAt).toLocaleDateString()}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ADS CAMPAIGNS */}
          {tab === 'ads' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Linked Ad Campaigns</div>
                <a href="/ads" className="text-[11px] text-cyan-500 hover:text-cyan-300 font-mono transition-all">Open Ads →</a>
              </div>

              {linkedCampaigns.length === 0 && (
                <div className="py-10 text-center">
                  <div className="text-2xl text-slate-800 mb-2">◈</div>
                  <p className="text-sm text-slate-600 italic">No linked campaigns.</p>
                  <p className="text-[10px] text-slate-700 mt-1 font-mono">Link a campaign via Ads Analytics → Add/Edit Campaign → select this client.</p>
                </div>
              )}

              {linkedCampaigns.map((c, i) => {
                const name = typeof c['campaignName'] === 'string' ? c['campaignName'] : 'Unnamed';
                const obj = typeof c['objective'] === 'string' ? c['objective'] : '';
                const rec = typeof c['recommendation'] === 'string' ? c['recommendation'] : '';
                const spend = typeof c['spend'] === 'number' ? c['spend'] : 0;
                const leads = typeof c['leads'] === 'number' ? c['leads'] : 0;
                const cpl = typeof c['costPerResult'] === 'number' ? c['costPerResult'] : 0;
                const purchases = typeof c['purchases'] === 'number' ? c['purchases'] : 0;
                const status = typeof c['status'] === 'string' ? c['status'] : '';

                const recColor = rec === 'Kill' ? 'text-red-400' : rec === 'Scale' ? 'text-green-400'
                  : rec === 'Keep running' ? 'text-cyan-400' : 'text-yellow-400';

                return (
                  <div key={i} className="rounded-xl px-4 py-3" style={{ background: '#0d1320', border: '1px solid rgba(6,182,212,0.12)' }}>
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">{name}</span>
                        {obj && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">{obj}</span>}
                        {status && <span className="text-[10px] font-mono text-slate-600">{status}</span>}
                      </div>
                      {rec && <span className={`text-[10px] font-mono font-semibold ${recColor}`}>{rec}</span>}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="text-center">
                        <div className="text-sm font-bold font-mono text-slate-200">${spend.toFixed(0)}</div>
                        <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">Spend</div>
                      </div>
                      <div className="text-center">
                        <div className="text-sm font-bold font-mono text-green-400">{leads > 0 ? leads : purchases > 0 ? purchases : '—'}</div>
                        <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">{leads > 0 ? 'Leads' : 'Purchases'}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-sm font-bold font-mono text-cyan-400">{cpl > 0 ? `$${cpl.toFixed(2)}` : '—'}</div>
                        <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">CPL</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ACTIONS */}
          {tab === 'actions' && (
            <div className="space-y-6">
              <div>
                <div className="form-label">Set Status</div>
                <div className="flex flex-wrap gap-2">
                  {STATUS_OPTIONS.map((s) => (
                    <button key={s} onClick={() => onUpdate(client.id, { status: s })}
                      className={`px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                        client.status === s
                          ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                          : 'border-slate-700/50 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="form-label">Update Next Action</div>
                <div className="flex gap-2">
                  <input
                    defaultValue={client.nextAction}
                    onBlur={(e) => update('nextAction', e.target.value)}
                    className="form-input flex-1"
                    placeholder="Pull 24hr metrics…"
                  />
                </div>
              </div>

              <div>
                <div className="form-label">Update Check-in Date</div>
                <input
                  type="date"
                  defaultValue={client.nextCheckIn}
                  onBlur={(e) => update('nextCheckIn', e.target.value)}
                  className="form-input w-48"
                />
              </div>

              <div className="pt-4 border-t border-slate-800">
                <div className="form-label">Last Updated</div>
                <p className="text-xs font-mono text-slate-600">{new Date(client.updatedAt).toLocaleString()}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
