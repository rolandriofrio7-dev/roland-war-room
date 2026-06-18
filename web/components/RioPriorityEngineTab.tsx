'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import {
  getUnifiedScoredLeads, buildPriorityOutreachPrompt,
  GRADE_STYLE, GRADE_DOT,
  type ScoredLead, type LeadGrade,
} from '@/lib/rioLeadScoring';
import { saveProspect } from '@/lib/prospectsStore';
import { saveIntake } from '@/lib/rioIntakeStore';

// ─── Constants ────────────────────────────────────────────────────────────────

type FilterKey =
  | 'all' | 'hot' | 'warm' | 'cold'
  | 'no-contact' | 'ready' | 'followup-due' | 'overdue' | 'no-next-action'
  | 'src-local-search' | 'src-lead-intake' | 'src-instagram' | 'src-referral';

type OutreachType = 'dm' | 'email' | 'followup';

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ─── Add task to board ────────────────────────────────────────────────────────

function addPriorityTask(
  text: string,
  lead: ScoredLead,
  priority: 'high' | 'medium' | 'low' = 'medium'
): { added: boolean; isDuplicate: boolean } {
  try {
    const tasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
    const isDuplicate = tasks.some(
      t => t['sourceId'] === lead.id && (t['text'] as string)?.trim() === text.trim()
    );
    if (isDuplicate) return { added: false, isDuplicate: true };
    const task = {
      id: uid(), text, done: false, section: 'clients', dueDate: 'today',
      priority,
      createdAt: new Date().toISOString(),
      sourceType: 'rio-priority',
      sourceId: lead.id,
      sourceLabel: `RIO Priority — ${lead.businessName}`,
      ...(lead.linkedProspectId ? { linkedProspectId: lead.linkedProspectId } : {}),
      ...(lead.prospectRef ? { linkedProspectId: lead.id } : {}),
    };
    localStorage.setItem('war-room-v1', JSON.stringify([task, ...tasks]));
    return { added: true, isDuplicate: false };
  } catch {
    return { added: false, isDuplicate: false };
  }
}

function taskPriority(lead: ScoredLead): 'high' | 'medium' | 'low' {
  if (lead.grade === 'Hot') return 'high';
  if (lead.grade === 'Warm') return 'medium';
  return 'low';
}

// ─── Outreach panel (inline) ──────────────────────────────────────────────────

function OutreachPanel({ lead, onClose }: { lead: ScoredLead; onClose: () => void }) {
  const [type, setType] = useState<OutreachType>(lead.recommendedOutreach ?? 'dm');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');

  const generate = async () => {
    setLoading(true);
    setResult('');
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: buildPriorityOutreachPrompt(lead, type),
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium', responseStyle: 'operator',
        }),
      });
      if (res.ok) { const data = await res.json(); setResult(data.response ?? ''); }
    } catch {}
    setLoading(false);
  };

  return (
    <div className="mt-3 rounded-lg px-4 py-3 space-y-3" style={{ background: 'rgba(10,16,24,0.7)', border: '1px solid rgba(34,211,238,0.08)' }}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Generate Outreach</span>
        {(['dm', 'email', 'followup'] as OutreachType[]).map(t => (
          <button key={t} onClick={() => setType(t)}
            className={`text-[9px] font-mono px-2 py-0.5 rounded border transition-all ${type === t ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 text-slate-600 hover:text-slate-300'}`}>
            {t === 'dm' ? 'DM' : t === 'email' ? 'Email' : 'Follow-up'}
          </button>
        ))}
        <button onClick={generate} disabled={loading}
          className="text-[9px] font-mono px-2.5 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 transition-all disabled:opacity-40 ml-2">
          {loading ? '…' : '▶ Generate'}
        </button>
        <button onClick={onClose} className="text-[9px] font-mono text-slate-600 hover:text-slate-400 ml-auto">✕</button>
      </div>
      {result && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-mono text-slate-700 uppercase">Generated {type}</span>
            <button onClick={async () => { try { await navigator.clipboard.writeText(result); } catch {} }}
              className="text-[9px] font-mono text-slate-600 hover:text-cyan-400">⎘ Copy</button>
          </div>
          <div className="rounded px-3 py-2" style={{ background: 'rgba(14,20,32,0.8)', border: '1px solid rgba(15,24,40,0.8)' }}>
            <p className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap">{result}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Lead card ────────────────────────────────────────────────────────────────

function LeadCard({
  lead, rank, onReload,
}: {
  lead: ScoredLead;
  rank: number;
  onReload: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [taskFeedback, setTaskFeedback] = useState<string | null>(null);
  const [showOutreach, setShowOutreach] = useState(false);
  const [contactedDone, setContactedDone] = useState(false);
  const [contactedFeedback, setContactedFeedback] = useState<string | null>(null);

  const prio = taskPriority(lead);

  const addTask = (type: 'research' | 'outreach' | 'followup') => {
    const textMap = {
      research: `Research ${lead.businessName} — Instagram presence and website quality`,
      outreach: `Send first outreach to ${lead.businessName}`,
      followup: `Follow up with ${lead.businessName}`,
    };
    const { added, isDuplicate } = addPriorityTask(textMap[type], lead, prio);
    if (isDuplicate) {
      setTaskFeedback('Already on board');
    } else if (added) {
      setTaskFeedback(`✓ ${type === 'research' ? 'Research' : type === 'outreach' ? 'Outreach' : 'Follow-up'} task added`);
    }
    setTimeout(() => setTaskFeedback(null), 3000);
  };

  const markContacted = () => {
    const p = lead.prospectRef;
    if (!p) return;
    const now = new Date();
    const suggestedDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    saveProspect({ ...p, status: 'Contacted', lastContacted: now.toISOString().split('T')[0], updatedAt: now.toISOString() });
    setContactedDone(true);
    setContactedFeedback(suggestedDate);
    onReload();
  };

  const markNotFit = () => {
    const p = lead.prospectRef;
    if (!p) return;
    saveProspect({ ...p, status: 'Not Fit', updatedAt: new Date().toISOString() });
    onReload();
  };

  const handleContactedFollowUp = (date: string) => {
    const p = lead.prospectRef;
    if (!p) return;
    // Add task
    addPriorityTask(`Follow up with ${lead.businessName} by ${date}`, lead, prio);
    saveProspect({ ...p, nextFollowUp: date, updatedAt: new Date().toISOString() });
    setContactedFeedback(null);
    onReload();
  };

  const typeChip: Record<string, string> = {
    prospect:    'text-cyan-700 border-cyan-900/30',
    intake:      'text-purple-700 border-purple-900/30',
    opportunity: 'text-orange-700 border-orange-900/30',
  };
  const typeLabel: Record<string, string> = {
    prospect: 'Prospect', intake: 'Intake', opportunity: 'Opportunity',
  };

  return (
    <div className="card space-y-0">
      {/* Header row */}
      <div className="flex items-start gap-3 cursor-pointer" onClick={() => setExpanded(e => !e)}>
        {/* Rank + dot */}
        <div className="flex items-center gap-2 flex-shrink-0 mt-0.5">
          <span className="text-[10px] font-mono text-slate-700 w-5 text-right">{rank}</span>
          <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${GRADE_DOT[lead.grade]}`} />
        </div>

        {/* Main info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-white font-semibold truncate">{lead.businessName}</span>
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${GRADE_STYLE[lead.grade]}`}>{lead.grade}</span>
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${typeChip[lead.type]}`}>{typeLabel[lead.type]}</span>
            {lead.serviceFit && <span className="text-[9px] font-mono text-cyan-800 border border-cyan-900/20 px-1.5 py-0.5 rounded">{lead.serviceFit}</span>}
          </div>
          <div className="flex items-center gap-3 flex-wrap mt-0.5">
            <span className="text-[9px] font-mono text-slate-700">{lead.source}</span>
            {lead.urgency && <span className={`text-[9px] font-mono ${lead.urgency === 'This week' ? 'text-red-500' : 'text-orange-500'}`}>{lead.urgency}</span>}
            {lead.nextFollowUp && (
              <span className={`text-[9px] font-mono ${lead.nextFollowUp < new Date().toISOString().split('T')[0] ? 'text-red-400' : 'text-orange-400'}`}>
                {lead.nextFollowUp < new Date().toISOString().split('T')[0] ? `⚠ Overdue ${lead.nextFollowUp}` : `Due ${lead.nextFollowUp}`}
              </span>
            )}
            {lead.lastContacted && <span className="text-[9px] font-mono text-slate-700">Last: {lead.lastContacted}</span>}
          </div>
          {!expanded && (
            <p className="text-[10px] text-cyan-700 font-mono mt-1 truncate">{lead.nextAction}</p>
          )}
        </div>

        {/* Score */}
        <div className="text-right flex-shrink-0">
          <div className="text-sm font-bold font-mono text-white">{lead.score}</div>
          <div className="text-[9px] font-mono text-slate-700">/ 100</div>
        </div>
        <span className="text-[10px] text-slate-600 hover:text-slate-300 transition-colors flex-shrink-0 ml-1">{expanded ? '▴' : '▾'}</span>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="mt-3 pt-3 space-y-3" style={{ borderTop: '1px solid rgba(15,24,40,0.5)' }}>
          {/* Next action */}
          <div className="rounded px-3 py-2" style={{ background: 'rgba(10,16,24,0.5)', border: '1px solid rgba(15,24,40,0.6)' }}>
            <div className="text-[9px] font-mono text-slate-600 mb-0.5">Next Action</div>
            <p className="text-[11px] text-cyan-300 font-mono">{lead.nextAction}</p>
          </div>

          {/* Reason bullets */}
          {lead.reasons.length > 0 && (
            <div>
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Score factors</div>
              <div className="flex flex-wrap gap-1.5">
                {lead.reasons.map((r, i) => (
                  <span key={i} className="text-[9px] font-mono px-2 py-0.5 rounded" style={{ background: 'rgba(15,24,40,0.7)', border: '1px solid rgba(30,41,60,0.6)', color: '#64748b' }}>{r}</span>
                ))}
              </div>
            </div>
          )}

          {/* Intake details if merged */}
          {lead.intakeRef && (
            <div className="text-[10px] font-mono space-y-0.5">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Lead Intake</div>
              {lead.intakeRef.painPoint !== 'Unsure' && <div><span className="text-slate-600">Pain: </span><span className="text-slate-400">{lead.intakeRef.painPoint}</span></div>}
              {lead.intakeRef.budget !== 'Unknown' && <div><span className="text-slate-600">Budget: </span><span className="text-slate-400">{lead.intakeRef.budget}</span></div>}
              {lead.intakeRef.suggestedOffer && <div><span className="text-slate-600">Offer: </span><span className="text-cyan-800">{lead.intakeRef.suggestedOffer}</span></div>}
            </div>
          )}

          {/* Opportunity details if merged */}
          {lead.opportunityRef && (
            <div className="text-[10px] font-mono space-y-0.5">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Opportunity</div>
              {lead.opportunityRef.estimatedValue && <div><span className="text-slate-600">Value: </span><span className="text-slate-400">{lead.opportunityRef.estimatedValue}</span></div>}
              {lead.opportunityRef.nextAction && <div><span className="text-slate-600">Opp next: </span><span className="text-slate-400">{lead.opportunityRef.nextAction}</span></div>}
            </div>
          )}

          {/* Contacted follow-up prompt */}
          {contactedFeedback && (
            <div className="flex items-center gap-2 flex-wrap px-2 py-2 rounded" style={{ background: 'rgba(20,40,20,0.5)', border: '1px solid rgba(34,197,94,0.15)' }}>
              <span className="text-[9px] font-mono text-green-600">✓ Marked contacted.</span>
              <span className="text-[9px] font-mono text-slate-500">Follow up by {contactedFeedback}?</span>
              <button onClick={() => handleContactedFollowUp(contactedFeedback)}
                className="text-[9px] font-mono px-2 py-0.5 rounded border border-green-900/40 text-green-500 hover:text-green-300 transition-colors">
                + Add Follow-up Task
              </button>
              <button onClick={() => setContactedFeedback(null)}
                className="text-[9px] font-mono text-slate-600 hover:text-slate-400 ml-auto">Dismiss</button>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-1.5 pt-1" style={{ borderTop: '1px solid rgba(15,24,40,0.4)' }}>
            <button onClick={() => addTask('research')}
              className="text-[9px] font-mono px-2.5 py-1 rounded border border-slate-700/30 text-slate-500 hover:text-slate-200 transition-all">
              + Research
            </button>
            <button onClick={() => addTask('outreach')}
              className="text-[9px] font-mono px-2.5 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 transition-all">
              + Outreach Task
            </button>
            <button onClick={() => addTask('followup')}
              className="text-[9px] font-mono px-2.5 py-1 rounded border border-green-900/30 bg-green-500/5 text-green-700 hover:text-green-300 transition-all">
              + Follow-up Task
            </button>
            {(lead.type === 'prospect' || lead.type === 'intake') && (
              <button onClick={() => setShowOutreach(s => !s)}
                className="text-[9px] font-mono px-2.5 py-1 rounded border border-purple-900/30 bg-purple-500/5 text-purple-700 hover:text-purple-300 transition-all">
                ▶ Generate Outreach
              </button>
            )}
            {lead.prospectRef && !contactedDone && lead.prospectRef.status !== 'Contacted' && (
              <button onClick={markContacted}
                className="text-[9px] font-mono px-2.5 py-1 rounded border border-yellow-900/30 bg-yellow-500/5 text-yellow-700 hover:text-yellow-300 transition-all">
                ✓ Mark Contacted
              </button>
            )}
            {lead.prospectRef && !['Not Fit', 'Lost'].includes(lead.prospectRef.status) && (
              <button onClick={markNotFit}
                className="text-[9px] font-mono text-slate-600 hover:text-orange-400 transition-colors px-2 py-1">
                ✕ Not Fit
              </button>
            )}
            {taskFeedback && <span className="text-[9px] font-mono text-green-400 self-center">{taskFeedback}</span>}
          </div>

          {/* Outreach generator */}
          {showOutreach && <OutreachPanel lead={lead} onClose={() => setShowOutreach(false)} />}
        </div>
      )}
    </div>
  );
}

// ─── Priority Engine Tab ──────────────────────────────────────────────────────

interface Props {
  onProspectUpdated?: () => void;
}

export default function RioPriorityEngineTab({ onProspectUpdated }: Props) {
  const [leads, setLeads] = useState<ScoredLead[]>([]);
  const [filter, setFilter] = useState<FilterKey>('all');

  const reload = useCallback(() => {
    setLeads(getUnifiedScoredLeads());
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const handleReload = useCallback(() => {
    reload();
    onProspectUpdated?.();
  }, [reload, onProspectUpdated]);

  const today = new Date().toISOString().split('T')[0];

  // Counts for filter chips
  const counts = useMemo(() => ({
    all:            leads.filter(l => l.grade !== 'Not Fit').length,
    hot:            leads.filter(l => l.grade === 'Hot').length,
    warm:           leads.filter(l => l.grade === 'Warm').length,
    cold:           leads.filter(l => l.grade === 'Cold').length,
    'no-contact':   leads.filter(l => !l.hasContactInfo && l.grade !== 'Not Fit').length,
    ready:          leads.filter(l => l.prospectRef?.status === 'Outreach Ready' || l.intakeRef?.urgency === 'This week').length,
    'followup-due': leads.filter(l => l.nextFollowUp === today).length,
    overdue:        leads.filter(l => l.nextFollowUp && l.nextFollowUp < today).length,
    'no-next-action': leads.filter(l => !l.nextFollowUp && l.grade !== 'Not Fit' && l.grade !== 'Cold').length,
    'src-local-search': leads.filter(l => l.source === 'Google Places' || l.source === 'Local Search').length,
    'src-lead-intake':  leads.filter(l => l.source === 'Lead Intake' || l.type === 'intake').length,
    'src-instagram':    leads.filter(l => l.source === 'Instagram').length,
    'src-referral':     leads.filter(l => l.source === 'Referral').length,
  }), [leads, today]);

  const filtered = useMemo(() => {
    const active = leads.filter(l => l.grade !== 'Not Fit');
    if (filter === 'all') return active;
    if (filter === 'hot')  return active.filter(l => l.grade === 'Hot');
    if (filter === 'warm') return active.filter(l => l.grade === 'Warm');
    if (filter === 'cold') return active.filter(l => l.grade === 'Cold');
    if (filter === 'no-contact')   return active.filter(l => !l.hasContactInfo);
    if (filter === 'ready')        return active.filter(l => l.prospectRef?.status === 'Outreach Ready' || l.intakeRef?.urgency === 'This week');
    if (filter === 'followup-due') return active.filter(l => l.nextFollowUp === today);
    if (filter === 'overdue')      return active.filter(l => l.nextFollowUp && l.nextFollowUp < today);
    if (filter === 'no-next-action') return active.filter(l => !l.nextFollowUp && l.grade !== 'Cold');
    if (filter === 'src-local-search') return active.filter(l => l.source === 'Google Places' || l.source === 'Local Search');
    if (filter === 'src-lead-intake')  return active.filter(l => l.source === 'Lead Intake' || l.type === 'intake');
    if (filter === 'src-instagram')    return active.filter(l => l.source === 'Instagram');
    if (filter === 'src-referral')     return active.filter(l => l.source === 'Referral');
    return active;
  }, [leads, filter, today]);

  const FILTERS: Array<{ key: FilterKey; label: string; accent?: string }> = [
    { key: 'all',            label: 'All Active' },
    { key: 'hot',            label: 'Hot',             accent: 'text-red-400' },
    { key: 'warm',           label: 'Warm',            accent: 'text-yellow-400' },
    { key: 'cold',           label: 'Cold' },
    { key: 'no-contact',     label: 'No Contact Info', accent: 'text-orange-500' },
    { key: 'ready',          label: 'Ready to Send',   accent: 'text-green-400' },
    { key: 'followup-due',   label: 'Follow-up Due',   accent: 'text-orange-400' },
    { key: 'overdue',        label: 'Overdue',         accent: 'text-red-400' },
    { key: 'no-next-action', label: 'No Next Action',  accent: 'text-slate-400' },
    { key: 'src-local-search', label: '⊗ Local Search' },
    { key: 'src-lead-intake',  label: '▤ Lead Intake' },
    { key: 'src-instagram',    label: '◈ Instagram' },
    { key: 'src-referral',     label: '◇ Referral' },
  ];

  if (leads.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="text-3xl text-slate-800 mb-3">◈</div>
        <p className="text-sm text-slate-600 italic">No leads to rank yet.</p>
        <p className="text-[11px] text-slate-700 mt-1">Add prospects in the Prospects tab, capture leads in Lead Intake, or run a Local Search to populate the priority engine.</p>
      </div>
    );
  }

  const hot = leads.filter(l => l.grade === 'Hot').length;
  const warm = leads.filter(l => l.grade === 'Warm').length;
  const cold = leads.filter(l => l.grade === 'Cold').length;
  const overdueCt = leads.filter(l => l.nextFollowUp && l.nextFollowUp < today).length;

  return (
    <div className="space-y-5">
      {/* Stat bar */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Hot', value: hot, accent: hot > 0 ? 'text-red-400' : 'text-slate-600' },
          { label: 'Warm', value: warm, accent: warm > 0 ? 'text-yellow-400' : 'text-slate-600' },
          { label: 'Cold', value: cold, accent: 'text-slate-500' },
          { label: 'Overdue', value: overdueCt, accent: overdueCt > 0 ? 'text-red-400' : 'text-slate-600' },
        ].map(s => (
          <div key={s.label} className="card text-center py-3">
            <div className={`text-xl font-bold font-mono ${s.accent}`}>{s.value}</div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter chips */}
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map(f => {
          const ct = counts[f.key] ?? 0;
          return (
            <button key={f.key} onClick={() => setFilter(f.key)}
              className={`text-[10px] font-mono px-3 py-1.5 rounded border transition-all ${filter === f.key ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/20 text-slate-500 hover:text-slate-300'}`}>
              {f.label}
              {ct > 0 && (
                <span className={`ml-1 ${filter === f.key ? '' : (f.accent ?? '')}`}>({ct})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Ranked list */}
      {filtered.length === 0 ? (
        <div className="text-center py-10">
          <div className="text-2xl text-slate-800 mb-2">◎</div>
          <p className="text-sm text-slate-600 italic">No leads match this filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((lead, i) => (
            <LeadCard key={lead.id} lead={lead} rank={i + 1} onReload={handleReload} />
          ))}
        </div>
      )}
    </div>
  );
}
