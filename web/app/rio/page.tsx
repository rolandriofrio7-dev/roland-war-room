'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import RioLeadIntakeTab from '@/components/RioLeadIntakeTab';
import RioPriorityEngineTab from '@/components/RioPriorityEngineTab';
import {
  getProspects, saveProspect, deleteProspect, createProspect,
  getFollowUpsDue, getOutreachReady, getHotProspects,
  PROSPECT_STATUSES, SERVICE_FITS, STATUS_COLORS,
} from '@/lib/prospectsStore';
import type { Prospect, ProspectStatus, ServiceFit, OutreachEntry } from '@/lib/prospectsStore';
import {
  getOpportunities, saveOpportunity, deleteOpportunity, createOpportunity,
  OPPORTUNITY_STATUSES, OPP_STATUS_COLORS,
} from '@/lib/opportunitiesStore';
import type { Opportunity, OpportunityStatus } from '@/lib/opportunitiesStore';
import { RIO_PROFILE } from '@/lib/rioAgencyProfile';
import { getSearchSessions, saveSearchSession, markResultImported } from '@/lib/opportunitySearchStore';
import type { OpportunitySearchResult, SearchSession } from '@/lib/opportunitySearchTypes';

// ─── Shared helpers ───────────────────────────────────────────────────────────

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function addFollowUpTask(businessName: string, prospectId?: string, date?: string): void {
  try {
    const tasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
    const task: Record<string, unknown> = {
      id: uid(),
      text: `Follow up with ${businessName}${date ? ` by ${date}` : ''}`,
      done: false, priority: 'medium', section: 'clients', dueDate: 'today',
      createdAt: new Date().toISOString(),
    };
    if (prospectId) {
      task.sourceType = 'prospect';
      task.sourceId = prospectId;
      task.sourceLabel = `RIO Prospect — ${businessName}`;
      task.linkedProspectId = prospectId;
    }
    localStorage.setItem('war-room-v1', JSON.stringify([task, ...tasks]));
  } catch {}
}

function buildOutreachPrompt(p: Prospect, type: string): string {
  const lead = [
    `Business: ${p.businessName}`,
    p.contactName   ? `Contact: ${p.contactName}` : '',
    p.industry      ? `Industry: ${p.industry}` : '',
    p.location      ? `Location: ${p.location}` : '',
    p.serviceFit !== 'Not Sure' ? `Service fit: ${p.serviceFit}` : '',
    p.painPoint     ? `Pain: ${p.painPoint}` : '',
    p.opportunity   ? `Opportunity: ${p.opportunity}` : '',
    p.outreachAngle ? `Opening angle: ${p.outreachAngle}` : '',
    p.notes         ? `Notes: ${p.notes.slice(0, 200)}` : '',
  ].filter(Boolean).join('\n');

  const proof = `Rio proof: 5.0x blended ROAS ($500 → $2,500), Acme brand film + SMS funnel. Houston-based creative + growth studio.`;

  const typeMap: Record<string, string> = {
    dm:       `Write a cold Instagram DM — 2 to 4 sentences max. Lead with ONE specific observation about their content, business, or gap you noticed (no "I came across your profile"). End with a soft CTA that feels natural, not salesy (e.g. "would love to show you an example" or "worth a quick look?"). Sound like a human, not a template. No guaranteed results. No emoji spam. No numbered bullets.`,
    email:    `Write a cold email. Format: Subject line on its own line, then body. Body = 3–5 sentences: (1) why them specifically, (2) one clear offer angle relevant to their situation, (3) simple CTA. Under 120 words. Professional but human. Lead with their problem, not your service list.`,
    followup: `Write a short follow-up message — 2 to 3 sentences. Casual-professional tone. Reference the previous outreach naturally without being awkward about it. Do not guilt-trip or say "I just wanted to follow up" or "just checking in." Move the conversation forward with a new angle or a direct question. Under 60 words.`,
    callprep: `Write a call prep sheet. Include: their situation, Rio's value for this specific lead, likely objections + responses, questions to ask, ideal next step.`,
    proposal: `Write a concise proposal outline for this client. Sections: Their Situation, Recommended Service (with why), Expected Outcome (reference relevant Rio proof if applicable), Pricing Tier, Next Step.`,
  };

  return `${typeMap[type] ?? typeMap.dm}\n\nLead info:\n${lead}\n\n${proof}`;
}

function generateSearchBrief(inputs: { city: string; niche: string; service: string; source: string; criteria: string }): string {
  const { city, niche, service, source, criteria } = inputs;
  const loc = city || 'Houston';
  const cityTag = loc.split(',')[0].trim().replace(/\s+/g, '');
  const nicheTag = (niche || 'business').split(' ')[0].toLowerCase();

  return [
    `SEARCH BRIEF — ${(niche || 'LOCAL BUSINESS').toUpperCase()} IN ${loc.toUpperCase()}`,
    `Service angle: ${service || 'Not specified'}`,
    `Primary source: ${source || 'Instagram'}`,
    ``,
    `WHERE TO LOOK`,
    source.toLowerCase().includes('instagram') || !source
      ? `□ Instagram: #${nicheTag}${cityTag}, #${cityTag}${nicheTag}, browse competitor/niche accounts` : '',
    source.toLowerCase().includes('google')
      ? `□ Google Maps: "${niche} near ${loc}" — sort by rating, look at websites in results` : '',
    source.toLowerCase().includes('tiktok')
      ? `□ TikTok: "${niche} ${loc}" — look for local creators and small businesses` : '',
    `□ Look for: active business with weak or no content (low quality, static posts, no reels)`,
    criteria ? `□ ${criteria}` : '',
    ``,
    `WHAT TO LOOK FOR`,
    `□ Active business (recent posts/hours, someone responds to DMs)`,
    `□ Visible offer (product, menu, event, service they're selling)`,
    `□ Content weakness (phone quality photos, no video, no reels, no paid ads)`,
    `□ Reachable owner (DMs open, email in bio, contact form)`,
    `□ Budget signal (physical location, staff, paid events, visible revenue)`,
    ``,
    `QUALIFICATION CHECKLIST (score 7+/10 before adding as prospect)`,
    `□ Right niche: ${niche || 'fits Rio target market'}`,
    `□ Right service need: ${service || 'content, ads, or creative'}`,
    `□ Has something to sell/promote`,
    `□ Content is clearly below potential`,
    `□ Owner is findable and DMs are open`,
    `□ Not a national chain or corporate brand`,
    ``,
    `LEAD INTAKE PASTE TEMPLATE`,
    `────────────────────────────`,
    `Business: [name]`,
    `Instagram: @[handle]`,
    `Website: [url if any]`,
    `Location: ${loc}`,
    `Industry: ${niche}`,
    `What I noticed: [what was weak or interesting about their content/business]`,
    `Why Rio: ${service}`,
    `Notes: Found via ${source}`,
    `────────────────────────────`,
    `Paste the above into the Lead Intake tab, fill in what you found.`,
    ``,
    `OUTREACH ANGLE`,
    `□ Lead with ONE specific thing you noticed about their business`,
    `□ Don't lead with ROAS or numbers unless they already sell online`,
    `□ Don't say "I love your content" — be specific or don't say it`,
    `□ Offer: reference the service gap you spotted, not the full menu`,
    `□ CTA: specific (portfolio DM, free review, sample reel) — not "let's hop on a call"`,
  ].filter(s => s !== null && s !== undefined).join('\n');
}

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function StatPill({ label, value, accent, onClick }: { label: string; value: number; accent?: string; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`text-center px-4 py-3 rounded-xl border transition-all ${onClick ? 'cursor-pointer hover:border-cyan-800/50' : 'cursor-default'}`}
      style={{ background: '#0a1018', borderColor: 'rgba(30,41,60,0.8)' }}
    >
      <div className={`text-xl font-bold font-mono ${accent ?? 'text-white'}`}>{value}</div>
      <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mt-0.5">{label}</div>
    </button>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div>
      <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">{label}</div>
      <div className="text-[11px] text-slate-300">{value}</div>
    </div>
  );
}

function TaskAdded() {
  return <span className="text-[10px] text-green-400 font-mono animate-pulse">✓ Task added to Dashboard</span>;
}

// ─── ProspectCard (full detail card used in Prospects tab) ────────────────────

type OutreachType = 'dm' | 'email' | 'followup' | 'callprep' | 'proposal';

interface ProspectCardProps {
  p: Prospect;
  expanded: boolean;
  onToggle: () => void;
  onUpdate: (p: Prospect) => void;
  onDelete: (id: string) => void;
}

function ProspectCard({ p, expanded, onToggle, onUpdate, onDelete }: ProspectCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Prospect>(p);
  const [outreachLoading, setOutreachLoading] = useState<string | null>(null);
  const [outreachResult, setOutreachResult] = useState<{ type: string; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [taskAdded, setTaskAdded] = useState(false);

  useEffect(() => { setDraft(p); }, [p]);

  const generateOutreach = async (type: OutreachType) => {
    setOutreachLoading(type);
    setOutreachResult(null);
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: buildOutreachPrompt(p, type),
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium', responseStyle: 'operator',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.response ?? '';
        setOutreachResult({ type, text });
        // Save to prospect's outreach history
        const entry: OutreachEntry = {
          id: uid(),
          type,
          content: text,
          generatedAt: new Date().toISOString(),
        };
        const updated: Prospect = {
          ...p,
          outreachHistory: [entry, ...(p.outreachHistory ?? [])].slice(0, 10),
          updatedAt: new Date().toISOString(),
        };
        onUpdate(updated);
      }
    } catch {}
    setOutreachLoading(null);
  };

  const handleAddTask = () => {
    addFollowUpTask(p.businessName, p.id, p.nextFollowUp);
    setTaskAdded(true);
    setTimeout(() => setTaskAdded(false), 3000);
  };

  const [convertFeedback, setConvertFeedback] = useState<string | null>(null);

  const convertToClient = () => {
    try {
      const clients = JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<Record<string, unknown>>;
      const now = new Date().toISOString();
      // Duplicate check: same brand name (case-insensitive)
      const existing = clients.find(c =>
        String(c.brand ?? '').toLowerCase() === p.businessName.toLowerCase()
      );
      if (existing) {
        // Link prospect to existing client instead of creating duplicate
        onUpdate({ ...p, status: 'Won', linkedClientId: String(existing.id), updatedAt: now });
        setConvertFeedback(`Linked to existing client: ${String(existing.brand)}`);
        setTimeout(() => setConvertFeedback(null), 4000);
        return;
      }
      const newClient = {
        id: `client-${p.id}`,
        name: p.contactName || p.businessName, brand: p.businessName,
        clientTypes: [p.serviceFit === 'Paid Media' ? 'Meta Ads' : p.serviceFit === 'Content / Creative' ? 'Creative Assets' : 'Other'] as string[],
        goal: p.opportunity || p.painPoint || '', offer: p.suggestedOffer || '',
        platforms: [] as string[], status: 'Lead',
        lastRecommendation: p.suggestedOffer || '',
        nextAction: 'Schedule onboarding call', nextCheckIn: p.nextFollowUp || '',
        notes: [
          p.notes, p.outreachAngle ? `Outreach angle: ${p.outreachAngle}` : '',
          p.source ? `Source: ${p.source}` : '',
        ].filter(Boolean).join('\n'),
        priority: p.priority,
        targetCustomer: '', funnelStage: '', whatIsWorking: '', whatIsBroken: '',
        whatIsMissing: '', recommendedMove: '', clientMessageDraft: '',
        activityNotes: [{ id: uid(), text: `Converted from RIO prospect on ${new Date().toLocaleDateString()}`, createdAt: now, important: true }],
        linkedProspectId: p.id,
        linkedSearchSessionId: '',
        createdAt: now, updatedAt: now,
      };
      localStorage.setItem('war-room-clients-v1', JSON.stringify([newClient, ...clients]));
      onUpdate({ ...p, status: 'Won', linkedClientId: newClient.id, updatedAt: now });
      setConvertFeedback('Converted — new client created in CRM');
      setTimeout(() => setConvertFeedback(null), 4000);
    } catch {}
  };

  const statusColor = STATUS_COLORS[p.status] ?? 'text-slate-400 border-slate-700/40';
  const pColor = p.priority === 'high' ? 'bg-red-500' : p.priority === 'low' ? 'bg-slate-600' : 'bg-yellow-500';

  const linkedTaskCount = useMemo(() => {
    try {
      const ts = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
      return ts.filter(t => t['linkedProspectId'] === p.id && !t['done']).length;
    } catch { return 0; }
  }, [p.id]);

  const linkedClientName = useMemo(() => {
    if (!p.linkedClientId) return null;
    try {
      const cs = JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<Record<string, unknown>>;
      const c = cs.find(c => String(c['id']) === p.linkedClientId);
      return c ? String(c['brand'] ?? c['name'] ?? p.linkedClientId) : p.linkedClientId;
    } catch { return p.linkedClientId; }
  }, [p.linkedClientId]);

  return (
    <div className="card" onClick={!expanded ? onToggle : undefined} style={{ cursor: expanded ? 'default' : 'pointer' }}>
      <div className="flex items-start gap-3">
        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${pColor}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-white font-semibold truncate">{p.businessName}</span>
            {p.contactName && <span className="text-[10px] text-slate-500 font-mono">· {p.contactName}</span>}
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColor}`}>{p.status}</span>
            {p.serviceFit !== 'Not Sure' && <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/30 px-1.5 py-0.5 rounded">{p.serviceFit}</span>}
            {p.industry && <span className="text-[9px] text-slate-600 font-mono">{p.industry}</span>}
            {p.location && <span className="text-[9px] text-slate-700 font-mono">· {p.location}</span>}
            {p.qualityScore > 0 && (
              <span className={`text-[9px] font-mono ml-auto ${p.qualityScore >= 8 ? 'text-green-400' : p.qualityScore >= 5 ? 'text-yellow-500' : 'text-red-400'}`}>Q{p.qualityScore}</span>
            )}
          </div>
          {p.painPoint && !expanded && <p className="text-[10px] text-slate-500 mt-1 line-clamp-1">{p.painPoint}</p>}
        </div>
        <button onClick={e => { e.stopPropagation(); onToggle(); }}
          className="text-[10px] text-slate-600 hover:text-slate-300 flex-shrink-0 ml-2 transition-colors">
          {expanded ? '▴' : '▾'}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 pt-4 space-y-4" style={{ borderTop: '1px solid rgba(15,24,40,0.6)' }}>
          <div className="flex items-center gap-3 flex-wrap">
            <select value={draft.status} onChange={e => { const v = e.target.value as ProspectStatus; setDraft(d => ({ ...d, status: v })); onUpdate({ ...draft, status: v }); }}
              className="bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
              {PROSPECT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={draft.priority} onChange={e => { const v = e.target.value as 'high' | 'medium' | 'low'; setDraft(d => ({ ...d, priority: v })); onUpdate({ ...draft, priority: v }); }}
              className="bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
              {['high', 'medium', 'low'].map(v => <option key={v} value={v}>{v} priority</option>)}
            </select>
            <select value={draft.serviceFit} onChange={e => { const v = e.target.value as ServiceFit; setDraft(d => ({ ...d, serviceFit: v })); onUpdate({ ...draft, serviceFit: v }); }}
              className="bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
              {SERVICE_FITS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {!editing ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Pain Point" value={p.painPoint} />
              <Field label="Opportunity" value={p.opportunity} />
              <Field label="Outreach Angle" value={p.outreachAngle} />
              <Field label="Suggested Offer" value={p.suggestedOffer} />
              <Field label="Next Follow-up" value={p.nextFollowUp} />
              <Field label="Last Contacted" value={p.lastContacted} />
              <Field label="Source" value={p.source} />
              {linkedClientName && (
                <div>
                  <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">Linked Client</div>
                  <div className="text-[11px] text-emerald-500 font-mono">✓ {linkedClientName}</div>
                </div>
              )}
              {linkedTaskCount > 0 && (
                <div>
                  <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">Open Tasks</div>
                  <div className="text-[11px] text-slate-300 font-mono">{linkedTaskCount} task{linkedTaskCount !== 1 ? 's' : ''}</div>
                </div>
              )}
              {[p.instagram, p.website, p.email, p.phone].some(Boolean) && (
                <div className="col-span-2 flex flex-wrap gap-3">
                  <Field label="Instagram" value={p.instagram} />
                  <Field label="Website" value={p.website} />
                  <Field label="Email" value={p.email} />
                  <Field label="Phone" value={p.phone} />
                </div>
              )}
              {p.notes && (
                <div className="col-span-2">
                  <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">Notes</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed whitespace-pre-wrap line-clamp-3">{p.notes}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {[
                ['businessName', 'Business Name'], ['contactName', 'Contact Name'],
                ['location', 'Location'], ['industry', 'Industry'],
                ['instagram', 'Instagram'], ['website', 'Website'],
                ['email', 'Email'], ['phone', 'Phone'],
                ['suggestedOffer', 'Suggested Offer'], ['nextFollowUp', 'Next Follow-up'],
                ['lastContacted', 'Last Contacted'], ['outreachAngle', 'Outreach Angle'],
              ].map(([field, label]) => (
                <div key={field}>
                  <div className="text-[9px] font-mono text-slate-600 mb-0.5">{label}</div>
                  <input type="text" value={(draft[field as keyof Prospect] as string) ?? ''}
                    onChange={e => setDraft(d => ({ ...d, [field]: e.target.value }))}
                    className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
                </div>
              ))}
              {(['painPoint', 'opportunity', 'notes'] as const).map(field => (
                <div key={field} className="col-span-2">
                  <div className="text-[9px] font-mono text-slate-600 mb-0.5">{field.replace(/([A-Z])/g, ' $1').trim()}</div>
                  <textarea value={draft[field]} onChange={e => setDraft(d => ({ ...d, [field]: e.target.value }))}
                    className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono resize-y" rows={2} />
                </div>
              ))}
              <div className="col-span-2 flex gap-2">
                <button onClick={() => { onUpdate(draft); setEditing(false); }} className="btn-confirm btn-sm">Save</button>
                <button onClick={() => { setDraft(p); setEditing(false); }} className="btn-ghost btn-sm text-slate-500">Cancel</button>
              </div>
            </div>
          )}

          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Outreach Tools</div>
            <div className="flex flex-wrap gap-2">
              {(['dm', 'email', 'followup', 'callprep', 'proposal'] as OutreachType[]).map(type => (
                <button key={type} onClick={() => generateOutreach(type)} disabled={outreachLoading === type}
                  className="text-[10px] font-mono px-3 py-1.5 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 hover:bg-cyan-500/10 transition-all disabled:opacity-40">
                  {outreachLoading === type ? '…' : { dm: '▶ DM', email: '▶ Email', followup: '▶ Follow-up', callprep: '▶ Call Prep', proposal: '▶ Proposal' }[type]}
                </button>
              ))}
              <button onClick={handleAddTask}
                className="text-[10px] font-mono px-3 py-1.5 rounded border border-green-900/30 bg-green-500/5 text-green-700 hover:text-green-300 hover:bg-green-500/10 transition-all">
                + Task
              </button>
              {taskAdded && <TaskAdded />}
            </div>
            {outreachResult && (
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Generated {outreachResult.type}</span>
                  <button onClick={async () => { try { await navigator.clipboard.writeText(outreachResult.text); } catch {} }}
                    className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors">⎘ Copy</button>
                </div>
                <div className="bg-slate-900/60 rounded-lg px-3 py-3" style={{ border: '1px solid rgba(15,24,40,0.8)' }}>
                  <p className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap">{outreachResult.text}</p>
                </div>
              </div>
            )}
          </div>

          {/* Outreach history */}
          {(p.outreachHistory ?? []).length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Outreach History ({p.outreachHistory!.length})</div>
              {p.outreachHistory!.slice(0, 3).map(entry => (
                <div key={entry.id} className="px-2 py-1.5 rounded" style={{ background: 'rgba(15,24,40,0.5)', border: '1px solid rgba(15,24,40,0.8)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[9px] font-mono text-slate-600 uppercase">{entry.type} — {new Date(entry.generatedAt).toLocaleDateString()}</span>
                    {entry.sentAt && <span className="text-[9px] font-mono text-green-600">✓ Sent</span>}
                  </div>
                  <p className="text-[10px] text-slate-400 line-clamp-2">{entry.content}</p>
                </div>
              ))}
            </div>
          )}

          {/* Convert feedback */}
          {convertFeedback && (
            <div className="text-[10px] font-mono text-emerald-400 px-1">{convertFeedback}</div>
          )}

          <div className="flex items-center justify-between pt-1 flex-wrap gap-2" style={{ borderTop: '1px solid rgba(15,24,40,0.4)' }}>
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setEditing(e => !e)} className="btn-ghost btn-sm text-[10px]">{editing ? 'Cancel edit' : '✎ Edit'}</button>
              {!['Won', 'Not Fit', 'Lost'].includes(p.status) && (
                <button onClick={convertToClient} className="btn-ghost btn-sm text-[10px] text-emerald-600 hover:text-emerald-400">✓ Convert to Client</button>
              )}
              {linkedClientName && (
                <span className="text-[9px] font-mono text-emerald-700 self-center">✓ {linkedClientName}</span>
              )}
              {p.status !== 'Not Fit' && (
                <button onClick={() => onUpdate({ ...p, status: 'Not Fit', updatedAt: new Date().toISOString() })}
                  className="text-[10px] font-mono text-slate-600 hover:text-orange-400 transition-colors">✕ Not Fit</button>
              )}
              {p.status !== 'Lost' && (
                <button onClick={() => onUpdate({ ...p, status: 'Lost', updatedAt: new Date().toISOString() })}
                  className="text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors">⊘ Archive</button>
              )}
            </div>
            <div className="flex gap-2">
              {!confirmDelete ? (
                <button onClick={() => setConfirmDelete(true)} className="text-[10px] font-mono text-slate-600 hover:text-red-400 transition-colors">Delete</button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-red-400 font-mono">Confirm?</span>
                  <button onClick={() => onDelete(p.id)} className="text-[10px] text-red-400 font-mono hover:text-red-300">Yes</button>
                  <button onClick={() => setConfirmDelete(false)} className="text-[10px] text-slate-500 font-mono">No</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Add Prospect Form ────────────────────────────────────────────────────────

function AddProspectForm({ onSave, onCancel }: { onSave: (p: Prospect) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    businessName: '', contactName: '', location: '', industry: '',
    serviceFit: 'Not Sure' as ServiceFit, priority: 'medium' as 'high' | 'medium' | 'low',
    status: 'New' as ProspectStatus, painPoint: '', outreachAngle: '',
    instagram: '', website: '', nextFollowUp: '',
  });
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="card space-y-3">
      <div className="text-[10px] font-mono text-cyan-600 uppercase tracking-widest">Add Prospect</div>
      <div className="grid grid-cols-2 gap-3">
        {[['businessName', 'Business Name *'], ['contactName', 'Contact'], ['location', 'Location'], ['industry', 'Industry'], ['instagram', 'Instagram'], ['website', 'Website']].map(([field, label]) => (
          <div key={field}>
            <div className="text-[9px] font-mono text-slate-600 mb-0.5">{label}</div>
            <input type="text" value={form[field as keyof typeof form] as string} onChange={e => set(field, e.target.value)}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
        ))}
        <div>
          <div className="text-[9px] font-mono text-slate-600 mb-0.5">Service Fit</div>
          <select value={form.serviceFit} onChange={e => set('serviceFit', e.target.value)}
            className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
            {SERVICE_FITS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <div className="text-[9px] font-mono text-slate-600 mb-0.5">Priority</div>
          <select value={form.priority} onChange={e => set('priority', e.target.value)}
            className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
            {['high', 'medium', 'low'].map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div>
          <div className="text-[9px] font-mono text-slate-600 mb-0.5">Status</div>
          <select value={form.status} onChange={e => set('status', e.target.value)}
            className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
            {PROSPECT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <div className="text-[9px] font-mono text-slate-600 mb-0.5">Follow-up Date</div>
          <input type="date" value={form.nextFollowUp} onChange={e => set('nextFollowUp', e.target.value)}
            className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
        </div>
      </div>
      <div>
        <div className="text-[9px] font-mono text-slate-600 mb-0.5">Pain Point</div>
        <input type="text" value={form.painPoint} onChange={e => set('painPoint', e.target.value)}
          className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
      </div>
      <div>
        <div className="text-[9px] font-mono text-slate-600 mb-0.5">Outreach Angle</div>
        <input type="text" value={form.outreachAngle} onChange={e => set('outreachAngle', e.target.value)}
          className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
      </div>
      <div className="flex gap-2">
        <button onClick={() => form.businessName.trim() && onSave(createProspect(form))} disabled={!form.businessName.trim()}
          className="btn-confirm btn-sm disabled:opacity-40">Add Prospect</button>
        <button onClick={onCancel} className="btn-ghost btn-sm text-slate-500">Cancel</button>
      </div>
    </div>
  );
}

// ─── Outreach Queue Tab ────────────────────────────────────────────────────────

function OutreachQueueTab({ prospects, onUpdate, reload }: { prospects: Prospect[]; onUpdate: (p: Prospect) => void; reload: () => void }) {
  const [statusFilter, setStatusFilter] = useState<string>('all-active');
  const [outreachLoading, setOutreachLoading] = useState<string | null>(null);
  const [outreachResults, setOutreachResults] = useState<Record<string, string>>({});
  const [taskAdded, setTaskAdded] = useState<string | null>(null);
  const [contactedFeedback, setContactedFeedback] = useState<Record<string, string>>({});

  const today = new Date().toISOString().split('T')[0];

  const queueProspects = useMemo(() => {
    const active = prospects.filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status));
    if (statusFilter === 'all-active') return active;
    if (statusFilter === 'ready') return active.filter(p => p.status === 'Outreach Ready');
    if (statusFilter === 'contacted') return active.filter(p => p.status === 'Contacted');
    if (statusFilter === 'followup-due') return active.filter(p => p.nextFollowUp === today);
    if (statusFilter === 'overdue') return active.filter(p => p.nextFollowUp && p.nextFollowUp < today);
    if (statusFilter === 'no-next-action') return active.filter(p => !p.nextFollowUp);
    return active.filter(p => p.status === statusFilter);
  }, [prospects, statusFilter, today]);

  const generate = async (p: Prospect, type: OutreachType) => {
    const key = `${p.id}-${type}`;
    setOutreachLoading(key);
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: buildOutreachPrompt(p, type),
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium', responseStyle: 'operator',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setOutreachResults(r => ({ ...r, [key]: data.response ?? '' }));
      }
    } catch {}
    setOutreachLoading(null);
  };

  const markContacted = (p: Prospect) => {
    const now = new Date();
    const suggestedDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    onUpdate({ ...p, status: 'Contacted', lastContacted: now.toISOString().split('T')[0], updatedAt: now.toISOString() });
    setContactedFeedback(f => ({ ...f, [p.id]: suggestedDate }));
  };

  const handleContactedFollowUp = (p: Prospect, date: string) => {
    addFollowUpTask(p.businessName, p.id, date);
    onUpdate({ ...p, nextFollowUp: date, updatedAt: new Date().toISOString() });
    setContactedFeedback(f => { const n = { ...f }; delete n[p.id]; return n; });
    reload();
  };

  const handleAddTask = (p: Prospect) => {
    addFollowUpTask(p.businessName, p.id, p.nextFollowUp);
    setTaskAdded(p.id);
    setTimeout(() => setTaskAdded(null), 3000);
  };

  const active = prospects.filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status));

  const STATUS_FILTERS = [
    { value: 'all-active', label: 'All Active', count: active.length },
    { value: 'ready', label: 'Ready', count: active.filter(p => p.status === 'Outreach Ready').length },
    { value: 'contacted', label: 'Contacted', count: active.filter(p => p.status === 'Contacted').length },
    { value: 'followup-due', label: 'Follow-up Due', count: active.filter(p => p.nextFollowUp === today).length },
    { value: 'overdue', label: 'Overdue', count: active.filter(p => p.nextFollowUp && p.nextFollowUp < today).length },
    { value: 'no-next-action', label: 'No Next Action', count: active.filter(p => !p.nextFollowUp).length },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {STATUS_FILTERS.map(f => (
          <button key={f.value} onClick={() => setStatusFilter(f.value)}
            className={`text-[10px] font-mono px-3 py-1.5 rounded border transition-all ${statusFilter === f.value ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/20 text-slate-500 hover:text-slate-300'}`}>
            {f.label} {f.count > 0 && <span className={`ml-1 ${f.value === 'overdue' ? 'text-red-400' : f.value === 'followup-due' ? 'text-orange-400' : f.value === 'ready' ? 'text-green-400' : ''}`}>({f.count})</span>}
          </button>
        ))}
      </div>

      {queueProspects.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-2xl mb-3">▶</div>
          <p className="text-[11px] text-slate-600 font-mono">No prospects at this stage.</p>
          <p className="text-[10px] text-slate-700 font-mono mt-1">Add prospects or change their status in the Prospects tab.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {queueProspects.map(p => {
            const statusColor = STATUS_COLORS[p.status] ?? 'text-slate-400 border-slate-700/40';
            const pDot = p.priority === 'high' ? 'bg-red-500' : p.priority === 'low' ? 'bg-slate-600' : 'bg-yellow-500';
            return (
              <div key={p.id} className="card space-y-3">
                <div className="flex items-start gap-3">
                  <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${pDot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-sm text-white font-semibold">{p.businessName}</span>
                      {p.contactName && <span className="text-[10px] text-slate-500 font-mono">· {p.contactName}</span>}
                      <span className={`ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColor}`}>{p.status}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {p.serviceFit !== 'Not Sure' && <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/30 px-1.5 py-0.5 rounded">{p.serviceFit}</span>}
                      {p.industry && <span className="text-[9px] text-slate-600 font-mono">{p.industry}</span>}
                      {p.location && <span className="text-[9px] text-slate-700 font-mono">· {p.location}</span>}
                      {p.nextFollowUp && <span className="text-[9px] text-orange-500 font-mono ml-auto">Due: {p.nextFollowUp}</span>}
                    </div>
                    {p.outreachAngle && <p className="text-[10px] text-cyan-700 font-mono mt-1.5 italic">{p.outreachAngle}</p>}
                    {p.painPoint && <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{p.painPoint}</p>}
                  </div>
                </div>

                {/* Quick action buttons */}
                <div className="flex flex-wrap gap-1.5 pt-1" style={{ borderTop: '1px solid rgba(15,24,40,0.5)' }}>
                  {(['dm', 'email', 'followup'] as OutreachType[]).map(type => {
                    const key = `${p.id}-${type}`;
                    return (
                      <button key={type} onClick={() => generate(p, type)} disabled={outreachLoading === key}
                        className="text-[9px] font-mono px-2.5 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 hover:bg-cyan-500/10 transition-all disabled:opacity-40">
                        {outreachLoading === key ? '…' : ({ dm: '▶ DM', email: '▶ Email', followup: '▶ Follow-up' } as Partial<Record<OutreachType, string>>)[type]}
                      </button>
                    );
                  })}
                  {p.status !== 'Contacted' && (
                    <button onClick={() => markContacted(p)}
                      className="text-[9px] font-mono px-2.5 py-1 rounded border border-yellow-900/30 bg-yellow-500/5 text-yellow-700 hover:text-yellow-300 transition-all">
                      ✓ Contacted
                    </button>
                  )}
                  <button onClick={() => handleAddTask(p)}
                    className="text-[9px] font-mono px-2.5 py-1 rounded border border-green-900/30 bg-green-500/5 text-green-700 hover:text-green-300 transition-all">
                    + Task
                  </button>
                  {taskAdded === p.id && <span className="text-[9px] text-green-400 font-mono self-center">✓ Added</span>}
                </div>

                {/* Contacted → follow-up suggestion */}
                {contactedFeedback[p.id] && (
                  <div className="flex items-center gap-2 flex-wrap px-2 py-2 rounded" style={{ background: 'rgba(20,40,20,0.5)', border: '1px solid rgba(34,197,94,0.15)' }}>
                    <span className="text-[9px] font-mono text-green-600">✓ Marked contacted.</span>
                    <span className="text-[9px] font-mono text-slate-500">Follow up by {contactedFeedback[p.id]}?</span>
                    <button onClick={() => handleContactedFollowUp(p, contactedFeedback[p.id])}
                      className="text-[9px] font-mono px-2 py-0.5 rounded border border-green-900/40 text-green-500 hover:text-green-300 transition-colors">
                      + Add Follow-up Task
                    </button>
                    <button onClick={() => setContactedFeedback(f => { const n = { ...f }; delete n[p.id]; return n; })}
                      className="text-[9px] font-mono text-slate-600 hover:text-slate-400 ml-auto transition-colors">Dismiss</button>
                  </div>
                )}

                {/* Outreach results */}
                {(['dm', 'email', 'followup'] as OutreachType[]).map(type => {
                  const key = `${p.id}-${type}`;
                  const result = outreachResults[key];
                  if (!result) return null;
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Generated {type}</span>
                        <button onClick={async () => { try { await navigator.clipboard.writeText(result); } catch {} }}
                          className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors">⎘ Copy</button>
                      </div>
                      <div className="bg-slate-900/60 rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(15,24,40,0.8)' }}>
                        <p className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap">{result}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Follow-ups Tab ────────────────────────────────────────────────────────────

function FollowUpsTab({ prospects, onUpdate, reload }: { prospects: Prospect[]; onUpdate: (p: Prospect) => void; reload: () => void }) {
  const today = new Date().toISOString().split('T')[0];
  const [reschedule, setReschedule] = useState<Record<string, string>>({});
  const [taskAdded, setTaskAdded] = useState<string | null>(null);
  const [outreachLoading, setOutreachLoading] = useState<string | null>(null);
  const [outreachResults, setOutreachResults] = useState<Record<string, string>>({});
  const [contactedFeedback, setContactedFeedback] = useState<Record<string, string>>({});

  const overdue = useMemo(() => prospects.filter(p => p.nextFollowUp && p.nextFollowUp < today && !['Won', 'Lost', 'Not Fit'].includes(p.status)).sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp)), [prospects, today]);
  const dueToday = useMemo(() => prospects.filter(p => p.nextFollowUp === today && !['Won', 'Lost', 'Not Fit'].includes(p.status)), [prospects, today]);

  const markContacted = (p: Prospect) => {
    const suggestedDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    onUpdate({ ...p, status: 'Contacted', lastContacted: today, updatedAt: new Date().toISOString() });
    setContactedFeedback(f => ({ ...f, [p.id]: suggestedDate }));
    reload();
  };

  const handleContactedFollowUp = (p: Prospect, date: string) => {
    addFollowUpTask(p.businessName, p.id, date);
    onUpdate({ ...p, nextFollowUp: date, updatedAt: new Date().toISOString() });
    setContactedFeedback(f => { const n = { ...f }; delete n[p.id]; return n; });
    reload();
  };

  const handleReschedule = (p: Prospect) => {
    const date = reschedule[p.id];
    if (!date) return;
    onUpdate({ ...p, nextFollowUp: date, status: 'Follow-up Needed', updatedAt: new Date().toISOString() });
    setReschedule(r => ({ ...r, [p.id]: '' }));
    reload();
  };

  const handleAddTask = (p: Prospect) => {
    addFollowUpTask(p.businessName, p.id, p.nextFollowUp);
    setTaskAdded(p.id);
    setTimeout(() => setTaskAdded(null), 3000);
  };

  const generateFollowUp = async (p: Prospect) => {
    const key = p.id;
    setOutreachLoading(key);
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: buildOutreachPrompt(p, 'followup'),
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium', responseStyle: 'operator',
        }),
      });
      if (res.ok) { const data = await res.json(); setOutreachResults(r => ({ ...r, [key]: data.response ?? '' })); }
    } catch {}
    setOutreachLoading(null);
  };

  const FollowUpCard = ({ p, isOverdue }: { p: Prospect; isOverdue?: boolean }) => (
    <div key={p.id} className="card space-y-3">
      <div className="flex items-start gap-3">
        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${isOverdue ? 'bg-red-500' : 'bg-orange-500'}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-white font-semibold">{p.businessName}</span>
            {p.contactName && <span className="text-[10px] text-slate-500 font-mono">· {p.contactName}</span>}
            <span className={`ml-auto text-[9px] font-mono ${isOverdue ? 'text-red-400' : 'text-orange-400'}`}>
              {isOverdue ? `Overdue: ${p.nextFollowUp}` : `Due today`}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            {p.serviceFit !== 'Not Sure' && <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/30 px-1.5 py-0.5 rounded">{p.serviceFit}</span>}
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${STATUS_COLORS[p.status] ?? 'text-slate-400 border-slate-700/40'}`}>{p.status}</span>
          </div>
          {p.outreachAngle && <p className="text-[10px] text-cyan-700 font-mono mt-1.5 italic">{p.outreachAngle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1" style={{ borderTop: '1px solid rgba(15,24,40,0.5)' }}>
        <button onClick={() => generateFollowUp(p)} disabled={outreachLoading === p.id}
          className="text-[9px] font-mono px-2.5 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 transition-all disabled:opacity-40">
          {outreachLoading === p.id ? '…' : '▶ Follow-up'}
        </button>
        <button onClick={() => markContacted(p)}
          className="text-[9px] font-mono px-2.5 py-1 rounded border border-yellow-900/30 bg-yellow-500/5 text-yellow-700 hover:text-yellow-300 transition-all">
          ✓ Contacted
        </button>
        <button onClick={() => handleAddTask(p)}
          className="text-[9px] font-mono px-2.5 py-1 rounded border border-green-900/30 bg-green-500/5 text-green-700 hover:text-green-300 transition-all">
          + Task
        </button>
        {taskAdded === p.id && <span className="text-[9px] text-green-400 font-mono">✓ Added</span>}
        <div className="flex items-center gap-1 ml-auto">
          <input type="date" value={reschedule[p.id] ?? ''} onChange={e => setReschedule(r => ({ ...r, [p.id]: e.target.value }))}
            className="bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1 text-[10px] text-slate-400 outline-none font-mono" />
          <button onClick={() => handleReschedule(p)} disabled={!reschedule[p.id]}
            className="text-[9px] font-mono px-2 py-1 rounded border border-slate-700/30 text-slate-500 hover:text-slate-300 disabled:opacity-40 transition-all">
            Reschedule
          </button>
        </div>
      </div>
      {contactedFeedback[p.id] && (
        <div className="flex items-center gap-2 flex-wrap px-2 py-2 rounded" style={{ background: 'rgba(20,40,20,0.5)', border: '1px solid rgba(34,197,94,0.15)' }}>
          <span className="text-[9px] font-mono text-green-600">✓ Marked contacted.</span>
          <span className="text-[9px] font-mono text-slate-500">Follow up by {contactedFeedback[p.id]}?</span>
          <button onClick={() => handleContactedFollowUp(p, contactedFeedback[p.id])}
            className="text-[9px] font-mono px-2 py-0.5 rounded border border-green-900/40 text-green-500 hover:text-green-300 transition-colors">
            + Add Follow-up Task
          </button>
          <button onClick={() => setContactedFeedback(f => { const n = { ...f }; delete n[p.id]; return n; })}
            className="text-[9px] font-mono text-slate-600 hover:text-slate-400 ml-auto transition-colors">Dismiss</button>
        </div>
      )}
      {outreachResults[p.id] && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Generated Follow-up</span>
            <button onClick={async () => { try { await navigator.clipboard.writeText(outreachResults[p.id]); } catch {} }}
              className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors">⎘ Copy</button>
          </div>
          <div className="bg-slate-900/60 rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(15,24,40,0.8)' }}>
            <p className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap">{outreachResults[p.id]}</p>
          </div>
        </div>
      )}
    </div>
  );

  if (overdue.length === 0 && dueToday.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-2xl mb-3">◎</div>
        <p className="text-[11px] text-slate-500 font-mono">No follow-ups due today.</p>
        <p className="text-[10px] text-slate-700 font-mono mt-1">Add follow-up dates to prospects in the Prospects tab.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {overdue.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-mono text-red-400 uppercase tracking-widest">Overdue ({overdue.length})</div>
          {overdue.map(p => <FollowUpCard key={p.id} p={p} isOverdue />)}
        </div>
      )}
      {dueToday.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-mono text-orange-400 uppercase tracking-widest">Due Today ({dueToday.length})</div>
          {dueToday.map(p => <FollowUpCard key={p.id} p={p} />)}
        </div>
      )}
    </div>
  );
}

// ─── Opportunities Tab ────────────────────────────────────────────────────────

function OpportunitiesTab() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', business: '', serviceNeeded: '', estimatedValue: '', urgency: 'warm' as 'hot' | 'warm' | 'cold', source: '', status: 'Found' as OpportunityStatus, nextAction: '', contactMethod: '', notes: '' });

  const reload = useCallback(() => setOpportunities(getOpportunities()), []);
  useEffect(() => { reload(); }, [reload]);

  const setF = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const handleAdd = () => {
    if (!form.name.trim() || !form.business.trim()) return;
    saveOpportunity(createOpportunity(form));
    reload();
    setShowAddForm(false);
    setForm({ name: '', business: '', serviceNeeded: '', estimatedValue: '', urgency: 'warm', source: '', status: 'Found', nextAction: '', contactMethod: '', notes: '' });
  };

  const filtered = statusFilter ? opportunities.filter(o => o.status === statusFilter) : opportunities;
  const stats = { total: opportunities.length, active: opportunities.filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status)).length, won: opportunities.filter(o => o.status === 'Won').length };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex gap-3 mr-auto">
          <span className="text-[10px] font-mono text-slate-600">{stats.total} total · <span className="text-cyan-600">{stats.active} active</span> · <span className="text-emerald-600">{stats.won} won</span></span>
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="bg-slate-800/50 border border-slate-700/30 rounded-lg px-2 py-2 text-[11px] text-slate-400 outline-none font-mono">
          <option value="">All statuses</option>
          {OPPORTUNITY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={() => setShowAddForm(s => !s)} className="btn-primary btn-sm">+ Add Opportunity</button>
      </div>

      {showAddForm && (
        <div className="card space-y-3">
          <div className="text-[10px] font-mono text-cyan-600 uppercase tracking-widest">New Opportunity</div>
          <div className="grid grid-cols-2 gap-3">
            {[['name', 'Opportunity Name *'], ['business', 'Business / Client *'], ['serviceNeeded', 'Service Needed'], ['estimatedValue', 'Est. Value'], ['source', 'Source'], ['contactMethod', 'Contact Method']].map(([field, label]) => (
              <div key={field}>
                <div className="text-[9px] font-mono text-slate-600 mb-0.5">{label}</div>
                <input type="text" value={(form as Record<string, string>)[field]} onChange={e => setF(field, e.target.value)}
                  className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
              </div>
            ))}
            <div>
              <div className="text-[9px] font-mono text-slate-600 mb-0.5">Urgency</div>
              <select value={form.urgency} onChange={e => setF('urgency', e.target.value)}
                className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
                {['hot', 'warm', 'cold'].map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div>
              <div className="text-[9px] font-mono text-slate-600 mb-0.5">Status</div>
              <select value={form.status} onChange={e => setF('status', e.target.value)}
                className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
                {OPPORTUNITY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 mb-0.5">Next Action</div>
            <input type="text" value={form.nextAction} onChange={e => setF('nextAction', e.target.value)}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 mb-0.5">Notes</div>
            <textarea value={form.notes} onChange={e => setF('notes', e.target.value)}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono resize-y" rows={2} />
          </div>
          <div className="flex gap-2">
            <button onClick={handleAdd} disabled={!form.name.trim() || !form.business.trim()} className="btn-confirm btn-sm disabled:opacity-40">Add</button>
            <button onClick={() => setShowAddForm(false)} className="btn-ghost btn-sm text-slate-500">Cancel</button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-2xl mb-3">◆</div>
          <p className="text-[11px] text-slate-600 font-mono">{opportunities.length === 0 ? 'No opportunities tracked yet.' : 'No matches for this filter.'}</p>
          <p className="text-[10px] text-slate-700 font-mono mt-1">Track local content gigs, creative jobs, and business leads here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(o => (
            <div key={o.id} className="card cursor-pointer" onClick={() => setExpandedId(id => id === o.id ? null : o.id)}>
              <div className="flex items-start gap-3">
                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${o.urgency === 'hot' ? 'bg-red-500' : o.urgency === 'warm' ? 'bg-yellow-500' : 'bg-slate-600'}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-sm text-white font-semibold truncate">{o.name}</span>
                    <span className="text-[10px] text-slate-500 font-mono">· {o.business}</span>
                    <span className={`ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border ${OPP_STATUS_COLORS[o.status]}`}>{o.status}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {o.serviceNeeded && <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/30 px-1.5 py-0.5 rounded">{o.serviceNeeded}</span>}
                    {o.estimatedValue && <span className="text-[9px] text-slate-500 font-mono">{o.estimatedValue}</span>}
                    {o.source && <span className="text-[9px] text-slate-700 font-mono">via {o.source}</span>}
                  </div>
                  {o.nextAction && !expandedId && <p className="text-[10px] text-slate-500 mt-1">Next: {o.nextAction}</p>}
                </div>
                <span className="text-[10px] text-slate-600">{expandedId === o.id ? '▴' : '▾'}</span>
              </div>
              {expandedId === o.id && (
                <div className="mt-3 pt-3 space-y-3" style={{ borderTop: '1px solid rgba(15,24,40,0.6)' }} onClick={e => e.stopPropagation()}>
                  <div className="flex gap-2 flex-wrap">
                    <select value={o.status} onChange={e => { saveOpportunity({ ...o, status: e.target.value as OpportunityStatus }); reload(); }}
                      className="bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
                      {OPPORTUNITY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select value={o.urgency} onChange={e => { saveOpportunity({ ...o, urgency: e.target.value as 'hot' | 'warm' | 'cold' }); reload(); }}
                      className="bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
                      {['hot', 'warm', 'cold'].map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                  {o.notes && <p className="text-[11px] text-slate-400 leading-relaxed">{o.notes}</p>}
                  <div className="flex items-center justify-between">
                    <button onClick={() => { addFollowUpTask(o.business); }} className="text-[9px] font-mono text-green-700 hover:text-green-400 border border-green-900/30 px-2 py-1 rounded transition-colors">+ Task</button>
                    <button onClick={() => { deleteOpportunity(o.id); reload(); setExpandedId(null); }}
                      className="text-[9px] font-mono text-slate-600 hover:text-red-400 transition-colors">Delete</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Local Search Tab ─────────────────────────────────────────────────────────

function LocalSearchTab({ onProspectCreated }: { onProspectCreated: () => void }) {
  const [city, setCity] = useState('Houston');
  const [niche, setNiche] = useState('food trucks');
  const [serviceAngle, setServiceAngle] = useState('short-form content + paid social');
  const [searchQuery, setSearchQuery] = useState('food trucks in Houston');
  const [maxResults, setMaxResults] = useState(10);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<OpportunitySearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SearchSession[]>([]);
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());
  const [taskFeedback, setTaskFeedback] = useState<string | null>(null);
  const [successFeedback, setSuccessFeedback] = useState<string | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [savedToJarvis, setSavedToJarvis] = useState(false);

  useEffect(() => { setSessions(getSearchSessions()); }, []);

  const syncQuery = (c: string, n: string) => setSearchQuery(`${n} in ${c}`);

  const runSearch = async () => {
    setLoading(true);
    setError(null);
    setResults([]);
    setSavedToJarvis(false);
    try {
      const res = await fetch('/api/opportunities/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, city, niche, serviceAngle, maxResults }),
      });
      const data = await res.json() as { results?: OpportunitySearchResult[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Search failed');
      } else {
        const found = data.results ?? [];
        setResults(found);
        const sid = uid();
        const session: SearchSession = {
          id: sid, timestamp: new Date().toISOString(),
          query: searchQuery, city, niche, serviceAngle,
          provider: 'Google Places', results: found,
          importedResultIds: [], status: 'complete',
        };
        saveSearchSession(session);
        setCurrentSessionId(sid);
        setSessions(getSearchSessions());
        setSavedToJarvis(true);
      }
    } catch {
      setError('Network error — check your connection and try again.');
    }
    setLoading(false);
  };

  const doAddProspect = (r: OpportunitySearchResult) => {
    // Duplicate prevention: check by business name, website, or phone
    try {
      const existing = JSON.parse(localStorage.getItem('war-room-prospects-v1') ?? '[]') as Array<Record<string, unknown>>;
      const norm = (s: string) => s.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').trim();
      const normPhone = (s: string) => s.replace(/\D/g, '');
      const isDuplicate = existing.some(ep => {
        const nameEq = String(ep.businessName ?? '').toLowerCase() === r.businessName.toLowerCase();
        const webEq = r.website && ep.website && norm(String(ep.website)) === norm(r.website);
        const phoneEq = r.phone && ep.phone && normPhone(String(ep.phone)) === normPhone(r.phone);
        return nameEq || webEq || phoneEq;
      });
      if (isDuplicate) {
        setSuccessFeedback(`${r.id}:duplicate`);
        setTimeout(() => setSuccessFeedback(null), 4000);
        return;
      }
    } catch {}

    const sfMap: Partial<Record<string, ServiceFit>> = {
      'Short-Form Content': 'Content / Creative',
      'Meta Ads': 'Paid Media',
      'Brand Film': 'Film/Edit',
      'Web Design': 'Technical Packet',
      'Growth & Performance': 'Growth & Performance',
    };
    const p = createProspect({
      businessName: r.businessName, location: r.formattedAddress,
      website: r.website, phone: r.phone, source: 'Google Places', status: 'Researching',
      serviceFit: sfMap[r.serviceFit] ?? 'Not Sure',
      outreachAngle: r.outreachAngle,
      notes: [
        r.primaryCategory ? `Type: ${r.primaryCategory}` : '',
        r.rating != null ? `Rating: ${r.rating} (${r.reviewCount} reviews)` : '',
        r.mapsUri ? `Maps: ${r.mapsUri}` : '',
        r.businessStatus && r.businessStatus !== 'OPERATIONAL' ? `Status: ${r.businessStatus}` : '',
      ].filter(Boolean).join('\n'),
    });
    saveProspect(p);
    onProspectCreated();
    if (currentSessionId) markResultImported(currentSessionId, r.id);
    setImportedIds(prev => new Set(Array.from(prev).concat(r.id)));
    setSuccessFeedback(`${r.id}:prospect`);
    setTimeout(() => setSuccessFeedback(null), 3000);
  };

  const doAddOpportunity = (r: OpportunitySearchResult) => {
    const o = createOpportunity({
      name: `${r.businessName} — ${r.serviceFit || 'TBD'}`,
      business: r.businessName, serviceNeeded: r.serviceFit, source: 'Google Places',
      status: 'Found',
      urgency: r.leadQuality === 'high' ? 'hot' : r.leadQuality === 'medium' ? 'warm' : 'cold',
      notes: [
        r.formattedAddress,
        r.rating != null ? `★ ${r.rating} (${r.reviewCount} reviews)` : '',
        r.website ? `Website: ${r.website}` : '',
        r.mapsUri ? `Maps: ${r.mapsUri}` : '',
      ].filter(Boolean).join('\n'),
    });
    saveOpportunity(o);
    if (currentSessionId) markResultImported(currentSessionId, r.id);
    setImportedIds(prev => new Set(Array.from(prev).concat(r.id)));
    setSuccessFeedback(`${r.id}:opp`);
    setTimeout(() => setSuccessFeedback(null), 3000);
  };

  const doAddTask = (r: OpportunitySearchResult) => {
    try {
      const tasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
      tasks.unshift({
        id: uid(), done: false, priority: 'medium', section: 'clients', dueDate: 'today',
        text: `Research ${r.businessName} — Instagram presence, website quality, owner contact`,
        createdAt: new Date().toISOString(),
        sourceType: 'local-search',
        sourceId: currentSessionId ?? undefined,
        sourceLabel: `Local Search — ${searchQuery}`,
      });
      localStorage.setItem('war-room-v1', JSON.stringify(tasks));
      setTaskFeedback(r.id);
      setTimeout(() => setTaskFeedback(null), 3000);
    } catch {}
  };

  const loadSession = (s: SearchSession) => {
    setResults(s.results); setCity(s.city); setNiche(s.niche);
    setServiceAngle(s.serviceAngle); setSearchQuery(s.query);
    setCurrentSessionId(s.id); setImportedIds(new Set(s.importedResultIds));
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="card-label">Live Local Search</div>
        <p className="text-xs text-slate-500">Find local businesses via Google Places. Results import directly into Prospects, Opportunities, or Tasks. Requires <span className="font-mono text-slate-400">GOOGLE_MAPS_API_KEY</span> in .env.local.</p>
      </div>

      <div className="card space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">City / Area</div>
            <input type="text" value={city}
              onChange={e => { setCity(e.target.value); syncQuery(e.target.value, niche); }}
              placeholder="Houston, TX"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Niche</div>
            <input type="text" value={niche}
              onChange={e => { setNiche(e.target.value); syncQuery(city, e.target.value); }}
              placeholder="food trucks"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div className="col-span-2">
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Service Angle</div>
            <input type="text" value={serviceAngle} onChange={e => setServiceAngle(e.target.value)}
              placeholder="short-form content + paid social"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Search Query (editable)</div>
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="food trucks in Houston"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Max Results (1–20)</div>
            <input type="number" min={1} max={20} value={maxResults}
              onChange={e => setMaxResults(Math.min(20, Math.max(1, parseInt(e.target.value) || 10)))}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={runSearch} disabled={loading || !searchQuery.trim()} className="btn-primary btn-sm">
            {loading ? '⟳ Searching…' : '⊗ Search Opportunities'}
          </button>
          <button onClick={() => { setResults([]); setError(null); setCurrentSessionId(null); setSavedToJarvis(false); }} className="btn-ghost btn-sm">
            Clear
          </button>
          {savedToJarvis && (
            <span className="text-[9px] font-mono text-green-500 flex items-center gap-1">
              ✓ Saved to Jarvis memory
            </span>
          )}
          <span className="text-[9px] font-mono text-slate-700 ml-auto">
            {sessions.length > 0 ? `${sessions.length} session${sessions.length !== 1 ? 's' : ''} saved` : 'Provider: Google Places'}
          </span>
        </div>
        {savedToJarvis && results.length > 0 && (
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[9px] font-mono text-slate-600">Ask Jarvis:</span>
            <button
              onClick={() => {
                const el = document.querySelector<HTMLInputElement>('[data-jarvis-input]');
                if (el) { el.value = 'show latest opportunity search'; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); }
              }}
              className="text-[9px] font-mono px-2 py-0.5 rounded border border-slate-700/30 text-slate-500 hover:text-cyan-400 hover:border-cyan-900/40 transition-all">
              show latest opportunity search
            </button>
            <button
              onClick={() => {
                const el = document.querySelector<HTMLInputElement>('[data-jarvis-input]');
                if (el) { el.value = 'show high quality leads'; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); }
              }}
              className="text-[9px] font-mono px-2 py-0.5 rounded border border-slate-700/30 text-slate-500 hover:text-cyan-400 hover:border-cyan-900/40 transition-all">
              show high quality leads
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl px-4 py-4 space-y-2"
          style={{
            background: error.includes('not configured') ? 'rgba(234,179,8,0.06)' : 'rgba(239,68,68,0.06)',
            border: `1px solid ${error.includes('not configured') ? 'rgba(234,179,8,0.3)' : 'rgba(239,68,68,0.3)'}`,
          }}>
          <p className={`text-xs font-semibold font-mono ${error.includes('not configured') ? 'text-yellow-400' : 'text-red-400'}`}>
            {error.includes('not configured') ? '⚙ Google Places Not Configured' : '⚠ Search Error'}
          </p>
          <p className="text-[11px] text-slate-400">{error}</p>
          {error.includes('not configured') && (
            <div className="pt-2 border-t border-slate-800/40 space-y-1">
              <p className="text-[10px] font-mono text-slate-500">To enable live search:</p>
              <p className="text-[10px] font-mono text-slate-600">1. Go to console.cloud.google.com → enable "Places API (New)"</p>
              <p className="text-[10px] font-mono text-slate-600">2. Create an API key, restrict it to Places API</p>
              <p className="text-[10px] font-mono text-slate-600">3. Add GOOGLE_MAPS_API_KEY=your_key to web/.env.local</p>
              <p className="text-[10px] font-mono text-slate-600">4. Restart dev server: npm run dev</p>
              <p className="text-[10px] font-mono text-green-600 mt-2">✓ Manual prospects, Search Brief, and all other features work without this key.</p>
            </div>
          )}
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="card-label">{results.length} Results — {searchQuery}</div>
            <div className="flex gap-3 text-[10px] font-mono">
              <span className="text-green-400">{results.filter(r => r.leadQuality === 'high').length} high</span>
              <span className="text-yellow-400">{results.filter(r => r.leadQuality === 'medium').length} medium</span>
              <span className="text-red-400">{results.filter(r => r.leadQuality === 'low').length} low</span>
            </div>
          </div>
          {results.map(r => {
            const isImported = importedIds.has(r.id);
            const qBadge = r.leadQuality === 'high'   ? 'text-green-400 border-green-900/40'
                         : r.leadQuality === 'medium' ? 'text-yellow-400 border-yellow-900/40'
                         : r.leadQuality === 'low'    ? 'text-red-400 border-red-900/40'
                                                      : 'text-slate-500 border-slate-700/40';
            return (
              <div key={r.id} className="card space-y-2"
                style={{ borderColor: isImported ? 'rgba(34,211,238,0.18)' : undefined }}>
                <div className="flex items-start gap-2 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-sm text-white font-semibold">{r.businessName}</span>
                      {r.primaryCategory && (
                        <span className="text-[9px] font-mono text-slate-600 border border-slate-800/40 px-1.5 py-0.5 rounded">{r.primaryCategory}</span>
                      )}
                      <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${qBadge}`}>{r.leadQuality} lead</span>
                      {isImported && <span className="text-[9px] font-mono text-cyan-600 border border-cyan-900/30 px-1.5 py-0.5 rounded">✓ imported</span>}
                    </div>
                    {r.formattedAddress && <p className="text-[10px] text-slate-500 font-mono">{r.formattedAddress}</p>}
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      {r.rating != null && <span className="text-[10px] text-slate-400 font-mono">★ {r.rating} ({r.reviewCount} reviews)</span>}
                      {r.serviceFit && r.serviceFit !== 'Not Sure' && <span className="text-[10px] text-cyan-700 font-mono">→ {r.serviceFit}</span>}
                      {r.businessStatus && r.businessStatus !== 'OPERATIONAL' && <span className="text-[10px] text-red-500 font-mono">{r.businessStatus.replace(/_/g, ' ')}</span>}
                    </div>
                    {r.phone && <p className="text-[10px] text-slate-600 font-mono mt-0.5">{r.phone}</p>}
                    <p className="text-[10px] text-slate-600 italic mt-1">{r.outreachAngle}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  {r.website && <a href={r.website} target="_blank" rel="noopener noreferrer" className="text-[10px] text-slate-500 hover:text-cyan-400 font-mono transition-colors">↗ Website</a>}
                  {r.mapsUri  && <a href={r.mapsUri}  target="_blank" rel="noopener noreferrer" className="text-[10px] text-slate-500 hover:text-green-400 font-mono transition-colors">↗ Maps</a>}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-2" style={{ borderTop: '1px solid rgba(15,24,40,0.5)' }}>
                  <button onClick={() => doAddProspect(r)}
                    className={`text-[9px] font-mono px-2.5 py-1 rounded border transition-all ${isImported ? 'text-slate-600 border-slate-800/30 cursor-default' : 'text-cyan-700 border-cyan-900/30 bg-cyan-500/5 hover:text-cyan-300 hover:bg-cyan-500/10'}`}>
                    + Prospect
                  </button>
                  <button onClick={() => doAddOpportunity(r)}
                    className="text-[9px] font-mono px-2.5 py-1 rounded border border-orange-900/30 bg-orange-500/5 text-orange-700 hover:text-orange-300 hover:bg-orange-500/10 transition-all">
                    + Opportunity
                  </button>
                  <button onClick={() => doAddTask(r)}
                    className="text-[9px] font-mono px-2.5 py-1 rounded border border-green-900/30 bg-green-500/5 text-green-700 hover:text-green-300 hover:bg-green-500/10 transition-all">
                    + Research Task
                  </button>
                  <button
                    onClick={async () => { try { await navigator.clipboard.writeText([r.businessName, r.formattedAddress, r.website, r.phone, r.mapsUri].filter(Boolean).join('\n')); } catch {} }}
                    className="text-[9px] font-mono px-2.5 py-1 rounded border border-slate-800/30 text-slate-600 hover:text-slate-300 transition-all">
                    ⎘ Copy
                  </button>
                  {successFeedback === `${r.id}:prospect`  && <span className="text-[9px] text-cyan-400 font-mono self-center">✓ Added to Prospects</span>}
                  {successFeedback === `${r.id}:opp`       && <span className="text-[9px] text-orange-400 font-mono self-center">✓ Added to Opportunities</span>}
                  {successFeedback === `${r.id}:duplicate` && <span className="text-[9px] text-yellow-500 font-mono self-center">⚠ Already in Prospects</span>}
                  {taskFeedback === r.id                    && <span className="text-[9px] text-green-400 font-mono self-center">✓ Task added to Dashboard</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {results.length === 0 && !loading && !error && sessions.length > 0 && (
        <div className="space-y-3">
          <div className="card-label">Past Search Sessions</div>
          {sessions.slice(0, 5).map(s => (
            <button key={s.id} onClick={() => loadSession(s)}
              className="w-full text-left card hover:border-slate-700/60 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300 font-semibold">{s.niche} in {s.city}</span>
                <span className="text-[9px] font-mono text-slate-600">{new Date(s.timestamp).toLocaleDateString()}</span>
              </div>
              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                {s.results.length} results · {s.importedResultIds.length} imported · {s.provider}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Search Brief Tab ─────────────────────────────────────────────────────────

const NICHES = ['Food & Beverage / Restaurant', 'Food Truck', 'Nightlife / Events / Venue', 'Barber / Salon / Beauty', 'Boutique / Fashion', 'Fitness / Gym', 'Health / Wellness / Med Spa', 'Clinic / Healthcare', 'Music / Artist', 'Streetwear / Clothing', 'E-commerce Brand', 'Real Estate', 'Professional Services', 'Other'];
const SOURCES = ['Instagram', 'Google Maps', 'TikTok', 'Referral / Network', 'Local Event / Market', 'LinkedIn', 'Cold Research'];

function SearchBriefTab() {
  const [inputs, setInputs] = useState({ city: 'Houston', niche: '', service: '', source: 'Instagram', criteria: '' });
  const [brief, setBrief] = useState('');
  const [copied, setCopied] = useState(false);
  const setI = (k: string, v: string) => setInputs(f => ({ ...f, [k]: v }));

  const generate = () => {
    setBrief(generateSearchBrief(inputs));
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(brief); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="card-label">Search Brief Generator</div>
        <p className="text-xs text-slate-500">Define your target and get a manual search checklist. No live search — use this to guide your Instagram/Google/TikTok prospecting sessions.</p>
      </div>

      <div className="card space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">City / Area</div>
            <input type="text" value={inputs.city} onChange={e => setI('city', e.target.value)} placeholder="Houston, TX"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Niche</div>
            <select value={inputs.niche} onChange={e => setI('niche', e.target.value)}
              className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
              <option value="">Select niche…</option>
              {NICHES.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Service Angle</div>
            <input type="text" value={inputs.service} onChange={e => setI('service', e.target.value)} placeholder="Short-form content + paid social"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Primary Source</div>
            <select value={inputs.source} onChange={e => setI('source', e.target.value)}
              className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
              {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Additional Criteria (optional)</div>
            <input type="text" value={inputs.criteria} onChange={e => setI('criteria', e.target.value)} placeholder="e.g. Owner under 40, active social, accepts DMs"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono" />
          </div>
        </div>
        <button onClick={generate} disabled={!inputs.niche || !inputs.service} className="btn-primary btn-sm disabled:opacity-40">
          ⊛ Generate Search Brief
        </button>
      </div>

      {brief && (
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-[10px] font-mono text-cyan-600 uppercase tracking-widest">Search Brief</div>
            <button onClick={copy} className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors">
              {copied ? '✓ Copied' : '⎘ Copy All'}
            </button>
          </div>
          <pre className="text-[10px] text-slate-300 font-mono leading-relaxed whitespace-pre-wrap overflow-x-auto">{brief}</pre>
        </div>
      )}
    </div>
  );
}

// ─── Rio Agent Tab ────────────────────────────────────────────────────────────

const QUICK_QUESTIONS = [
  'Review my pipeline and give me the top 3 actions right now',
  'Who should I contact first today?',
  'What should I lead with for a food truck prospect?',
  'Write an outreach angle for Houston nightlife venues',
  'What questions should I ask on a prospect discovery call?',
  'How should I price a growth partnership for a small brand?',
];

function RioAgentTab() {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const ask = async () => {
    if (!question.trim() || isLoading) return;
    setIsLoading(true);
    setResponse('');
    try {
      const prospects = JSON.parse(localStorage.getItem('war-room-prospects-v1') ?? '[]') as Array<{ businessName: string; priority: string; status: string; serviceFit: string; nextFollowUp?: string }>;
      const opportunities = JSON.parse(localStorage.getItem('war-room-opportunities-v1') ?? '[]') as Array<{ business: string; serviceNeeded: string; urgency: string }>;
      const today = new Date().toISOString().split('T')[0];
      const hot = prospects.filter(p => p.priority === 'high' && !['Won', 'Lost', 'Not Fit'].includes(p.status));
      const due = prospects.filter(p => p.nextFollowUp && p.nextFollowUp <= today && !['Won', 'Lost', 'Not Fit'].includes(p.status));
      const ctx = [
        `PROSPECTS: ${prospects.length} total | Hot: ${hot.length} | Follow-ups due: ${due.length}`,
        hot.length > 0 ? `Hot: ${hot.slice(0, 5).map(p => `${p.businessName} (${p.serviceFit})`).join(', ')}` : '',
        due.length > 0 ? `Follow-ups due: ${due.slice(0, 5).map(p => `${p.businessName}`).join(', ')}` : '',
        opportunities.length > 0 ? `OPPORTUNITIES: ${opportunities.length} | Hot: ${opportunities.filter(o => o.urgency === 'hot').map(o => o.business).join(', ')}` : '',
        ``,
        `Rio proof: 5.0x blended ROAS ($500 → $2,500). Acme SMS funnel $3.30 CPL.`,
        `Services: Growth Partnership ($999/mo), Paid Media, Creative ($1,500+), Retention ($2,500), Events/Film by inquiry, Technical Packets ($250).`,
      ].filter(Boolean).join('\n');

      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: question.trim(),
          warRoomContext: ctx,
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium', responseStyle: 'operator',
        }),
      });
      if (res.ok) { const data = await res.json(); setResponse(data.response ?? ''); }
      else setResponse('API unavailable — check that ANTHROPIC_API_KEY is configured.');
    } catch { setResponse('Connection error.'); }
    setIsLoading(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="card-label">Rio Agent</div>
        <p className="text-xs text-slate-500">Ask about pipeline, offers, outreach strategy, or lead qualification. Rio Agent uses your current prospects and opportunities as context.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map(q => (
          <button key={q} onClick={() => setQuestion(q)}
            className="text-[10px] font-mono px-2.5 py-1.5 rounded border border-orange-900/30 bg-orange-500/5 text-orange-700 hover:text-orange-300 hover:bg-orange-500/10 transition-all text-left">
            {q.length > 48 ? q.slice(0, 48) + '…' : q}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        <textarea value={question} onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask(); }}
          placeholder="Ask Rio Agent about your pipeline, prospects, or outreach…"
          className="w-full bg-slate-900/40 border border-slate-700/30 rounded-lg px-3 py-3 text-xs text-slate-300 placeholder-slate-700 outline-none focus:border-orange-900/40 transition-all font-mono resize-y"
          rows={4} />
        <button onClick={ask} disabled={!question.trim() || isLoading}
          className="px-4 py-2 rounded-lg text-xs font-mono font-medium transition-all disabled:opacity-40"
          style={{ background: 'rgba(249,115,22,0.12)', border: '1px solid rgba(249,115,22,0.3)', color: 'rgba(253,186,116,0.9)' }}>
          {isLoading ? '⊛ Thinking…' : '⊛ Ask Rio Agent'}
        </button>
      </div>
      {response && (
        <div className="card space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-mono text-orange-500 uppercase tracking-widest">Rio Operator</span>
            <button onClick={async () => { try { await navigator.clipboard.writeText(response); } catch {} }}
              className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors">⎘ Copy</button>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">{response}</p>
        </div>
      )}
    </div>
  );
}

// ─── Agency Profile Tab (compact) ─────────────────────────────────────────────

function AgencyProfileTab() {
  return (
    <div className="space-y-5 max-w-2xl">
      <div className="card">
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Proof</div>
        <div className="grid grid-cols-3 gap-3 text-center mb-4">
          <div><div className="text-xl font-bold text-green-400 font-mono">5.0x</div><div className="text-[9px] text-slate-600">Blended ROAS</div></div>
          <div><div className="text-xl font-bold text-cyan-400 font-mono">$2,500</div><div className="text-[9px] text-slate-600">Revenue on $500</div></div>
          <div><div className="text-xl font-bold text-purple-400 font-mono">8.0x</div><div className="text-[9px] text-slate-600">Top Ad Set</div></div>
        </div>
        <div className="space-y-1">
          {RIO_PROFILE.caseStudies.map((cs, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="text-[9px] text-slate-600 font-mono flex-shrink-0 mt-0.5">·</span>
              <div><span className="text-[11px] text-white font-medium">{cs.client}</span><span className="text-[10px] text-slate-500"> — {cs.result}</span></div>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Services + Pricing</div>
        <div className="space-y-1.5">
          {RIO_PROFILE.services.map(s => (
            <div key={s.id} className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-300">{s.name}</span>
              <span className="text-[10px] font-mono text-cyan-700 flex-shrink-0">{s.startingPrice}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Target Markets</div>
        <div className="flex flex-wrap gap-1.5">
          {RIO_PROFILE.targetMarkets.map(m => <span key={m} className="text-[9px] font-mono px-2 py-0.5 rounded border border-slate-800/40 text-slate-500">{m}</span>)}
        </div>
      </div>
      <div className="card">
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Outreach Rules</div>
        <div className="space-y-1">
          {RIO_PROFILE.outreachRules.map((r, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="text-[9px] text-slate-600 font-mono flex-shrink-0 mt-0.5">□</span>
              <span className="text-[10px] text-slate-400">{r}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-[10px] text-slate-700 font-mono text-center">{RIO_PROFILE.tagline} · <a href={RIO_PROFILE.website} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-600 transition-colors">{RIO_PROFILE.website}</a></p>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

type Tab = 'prospects' | 'intake' | 'outreach' | 'followups' | 'opportunities' | 'localsearch' | 'searchbrief' | 'rioagent' | 'profile' | 'priority';

export default function RioPage() {
  const [tab, setTab] = useState<Tab>('prospects');
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterFit, setFilterFit] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [search, setSearch] = useState('');

  const reload = useCallback(() => setProspects(getProspects()), []);
  useEffect(() => { reload(); }, [reload]);

  const stats = useMemo(() => ({
    total:  prospects.length,
    hot:    getHotProspects().length,
    due:    getFollowUpsDue().length,
    ready:  getOutreachReady().length,
    won:    prospects.filter(p => p.status === 'Won').length,
  }), [prospects]);

  const filtered = useMemo(() => {
    let ps = prospects;
    if (search)         ps = ps.filter(p => `${p.businessName} ${p.contactName} ${p.industry}`.toLowerCase().includes(search.toLowerCase()));
    if (filterStatus)   ps = ps.filter(p => p.status === filterStatus);
    if (filterFit)      ps = ps.filter(p => p.serviceFit === filterFit);
    if (filterPriority) ps = ps.filter(p => p.priority === filterPriority);
    return ps;
  }, [prospects, search, filterStatus, filterFit, filterPriority]);

  const handleAdd     = (p: Prospect) => { saveProspect(p); reload(); setShowAddForm(false); };
  const handleUpdate  = useCallback((p: Prospect) => { saveProspect(p); reload(); }, [reload]);
  const handleDelete  = (id: string) => { deleteProspect(id); reload(); setExpandedId(null); };

  const TABS: Array<{ key: Tab; label: string; badge?: number; accent?: string }> = [
    { key: 'prospects',    label: '◇ Prospects',     badge: prospects.length },
    { key: 'outreach',     label: '▶ Outreach',       badge: getOutreachReady().length, accent: getOutreachReady().length > 0 ? 'text-green-400' : undefined },
    { key: 'followups',    label: '◎ Follow-ups',     badge: stats.due, accent: stats.due > 0 ? 'text-orange-400' : undefined },
    { key: 'priority',     label: '◈ Priority Engine' },
    { key: 'intake',       label: '▤ Lead Intake' },
    { key: 'opportunities',label: '◆ Opportunities' },
    { key: 'localsearch',  label: '⊗ Local Search' },
    { key: 'searchbrief',  label: '⊛ Search Brief' },
    { key: 'rioagent',     label: '◈ Rio Agent' },
    { key: 'profile',      label: '◉ Profile' },
  ];

  return (
    <ErrorBoundary section="RIO Agency">
      <div className="p-4 sm:p-8 space-y-6 max-w-5xl">

        {/* Header */}
        <div>
          <div className="card-label">Agency Operating System</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">RIO Agency</h1>
          <p className="text-xs text-slate-600 mt-1 font-mono">Prospect · Qualify · Outreach · Close · Repeat</p>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3">
          <StatPill label="Prospects" value={stats.total} onClick={() => setTab('prospects')} />
          <StatPill label="Hot Leads"  value={stats.hot}   accent={stats.hot > 0 ? 'text-red-400' : undefined} onClick={() => { setTab('prospects'); setFilterPriority('high'); }} />
          <StatPill label="Follow-ups Due" value={stats.due} accent={stats.due > 0 ? 'text-orange-400' : undefined} onClick={() => setTab('followups')} />
          <StatPill label="Outreach Ready" value={stats.ready} accent={stats.ready > 0 ? 'text-green-400' : undefined} onClick={() => setTab('outreach')} />
          <StatPill label="Won" value={stats.won} accent="text-emerald-400" />
        </div>

        {/* Tab bar — scrollable */}
        <div className="overflow-x-auto -mx-1 px-1">
          <div className="flex gap-0 min-w-max" style={{ borderBottom: '1px solid rgba(15,24,40,0.8)' }}>
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className="text-[11px] font-mono px-4 py-2 -mb-px transition-all whitespace-nowrap flex items-center gap-1.5"
                style={{
                  borderBottom: tab === t.key ? '2px solid rgba(34,211,238,0.7)' : '2px solid transparent',
                  color: tab === t.key ? 'rgba(103,232,249,0.9)' : 'rgba(100,116,139,0.8)',
                }}>
                {t.label}
                {t.badge !== undefined && t.badge > 0 && (
                  <span className={`text-[9px] font-bold px-1 rounded ${t.accent ?? 'text-slate-500'}`}>{t.badge}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ── Prospects Tab ── */}
        {tab === 'prospects' && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search prospects…"
                className="bg-slate-900/40 border border-slate-700/30 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 outline-none focus:border-cyan-900/60 font-mono flex-1 min-w-48" />
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className="bg-slate-800/50 border border-slate-700/30 rounded-lg px-2 py-2 text-[11px] text-slate-400 outline-none font-mono">
                <option value="">All statuses</option>
                {PROSPECT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={filterFit} onChange={e => setFilterFit(e.target.value)}
                className="bg-slate-800/50 border border-slate-700/30 rounded-lg px-2 py-2 text-[11px] text-slate-400 outline-none font-mono">
                <option value="">All services</option>
                {SERVICE_FITS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)}
                className="bg-slate-800/50 border border-slate-700/30 rounded-lg px-2 py-2 text-[11px] text-slate-400 outline-none font-mono">
                <option value="">All priorities</option>
                {['high', 'medium', 'low'].map(v => <option key={v} value={v}>{v}</option>)}
              </select>
              <button onClick={() => setShowAddForm(s => !s)} className="btn-primary btn-sm flex-shrink-0">+ Add Prospect</button>
            </div>
            {filterStatus || filterFit || filterPriority || search ? (
              <button onClick={() => { setFilterStatus(''); setFilterFit(''); setFilterPriority(''); setSearch(''); }}
                className="text-[9px] font-mono text-slate-600 hover:text-slate-300 transition-colors">✕ Clear filters</button>
            ) : null}
            {showAddForm && <AddProspectForm onSave={handleAdd} onCancel={() => setShowAddForm(false)} />}
            {stats.due > 0 && !filterStatus && (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg cursor-pointer" style={{ background: 'rgba(249,115,22,0.06)', border: '1px solid rgba(249,115,22,0.25)' }} onClick={() => setTab('followups')}>
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse flex-shrink-0" />
                <span className="text-[11px] text-orange-400 font-mono">{stats.due} follow-up{stats.due > 1 ? 's' : ''} due today →</span>
              </div>
            )}
            {filtered.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-2xl mb-3">◇</div>
                {prospects.length === 0 ? (
                  <>
                    <p className="text-[11px] text-slate-600 font-mono">No prospects yet.</p>
                    <p className="text-[10px] text-slate-700 font-mono mt-1">Add manually above, or use Lead Intake to paste and qualify a business.</p>
                  </>
                ) : <p className="text-[11px] text-slate-600 font-mono">No prospects match the current filters.</p>}
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map(p => (
                  <ProspectCard key={p.id} p={p} expanded={expandedId === p.id}
                    onToggle={() => setExpandedId(id => id === p.id ? null : p.id)}
                    onUpdate={handleUpdate} onDelete={handleDelete} />
                ))}
                <p className="text-[10px] text-slate-700 font-mono text-center pt-2">{filtered.length} of {prospects.length} prospects</p>
              </div>
            )}
          </div>
        )}

        {/* ── Outreach Queue Tab ── */}
        {tab === 'outreach' && <OutreachQueueTab prospects={prospects} onUpdate={handleUpdate} reload={reload} />}

        {/* ── Follow-ups Tab ── */}
        {tab === 'followups' && <FollowUpsTab prospects={prospects} onUpdate={handleUpdate} reload={reload} />}

        {/* ── Lead Intake Tab ── */}
        {/* ── Priority Engine Tab ── */}
        {tab === 'priority' && <RioPriorityEngineTab onProspectUpdated={reload} />}

        {tab === 'intake' && (
          <RioLeadIntakeTab onProspectCreated={() => { reload(); }} />
        )}

        {/* ── Opportunities Tab ── */}
        {tab === 'opportunities' && <OpportunitiesTab />}

        {/* ── Local Search Tab ── */}
        {tab === 'localsearch' && <LocalSearchTab onProspectCreated={reload} />}

        {/* ── Search Brief Tab ── */}
        {tab === 'searchbrief' && <SearchBriefTab />}

        {/* ── Rio Agent Tab ── */}
        {tab === 'rioagent' && <RioAgentTab />}

        {/* ── Agency Profile Tab ── */}
        {tab === 'profile' && <AgencyProfileTab />}
      </div>
    </ErrorBoundary>
  );
}
