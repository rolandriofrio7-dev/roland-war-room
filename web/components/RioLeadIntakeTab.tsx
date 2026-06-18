'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  createIntake, saveIntake, getIntakes, deleteIntake,
  computeFitScore, buildIntakeSuggestedOffer, buildIntakeNextAction,
  INTAKE_PAIN_POINTS, INTAKE_SERVICE_INTERESTS, INTAKE_LEAD_SOURCES,
  INTAKE_BUDGETS, INTAKE_URGENCIES,
  type RioIntake, type IntakePainPoint, type IntakeServiceInterest,
  type IntakeLeadSource, type IntakeBudget, type IntakeUrgency, type FitScore,
} from '@/lib/rioIntakeStore';
import { createProspect, saveProspect, getProspects } from '@/lib/prospectsStore';
import type { ServiceFit } from '@/lib/prospectsStore';
import { createOpportunity, saveOpportunity } from '@/lib/opportunitiesStore';

// ─── Constants ────────────────────────────────────────────────────────────────

const SERVICE_INTEREST_TO_FIT: Record<IntakeServiceInterest, ServiceFit> = {
  'Paid ads':               'Paid Media',
  'Content production':     'Content / Creative',
  'Website / landing page': 'Technical Packet',
  'Email / SMS':            'Retention/SMS/Email',
  'Brand visuals':          'Creative Production',
  'Full growth partnership':'Growth & Performance',
  'One-time project':       'Not Sure',
  'Not sure yet':           'Not Sure',
};

const BUDGET_TO_VALUE: Record<IntakeBudget, string> = {
  'Under $500':    '$250',
  '$500-$1,000':   '$750',
  '$1,000-$2,500': '$1,750',
  '$2,500+':       '$3,000',
  'Unknown':       '',
};

const FIT_STYLE: Record<FitScore, string> = {
  High:   'text-green-400 border-green-900/40 bg-green-500/5',
  Medium: 'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
  Low:    'text-red-400 border-red-900/40 bg-red-500/5',
};

const FIT_DOT: Record<FitScore, string> = {
  High:   'bg-green-400',
  Medium: 'bg-yellow-400',
  Low:    'bg-red-400',
};

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  onProspectCreated?: () => void;
}

// ─── Empty form state ─────────────────────────────────────────────────────────

function emptyForm() {
  return {
    businessName: '', contactName: '', contactRole: '', email: '',
    phone: '', instagram: '', website: '', location: '', category: '',
    source: 'Manual entry' as IntakeLeadSource,
    painPoint: 'Unsure' as IntakePainPoint,
    serviceInterest: 'Not sure yet' as IntakeServiceInterest,
    budget: 'Unknown' as IntakeBudget,
    urgency: 'Unknown' as IntakeUrgency,
    notes: '', whatINoticed: '', offerAngle: '', nextAction: '',
  };
}

// ─── Field label ──────────────────────────────────────────────────────────────

function FL({ label }: { label: string }) {
  return <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">{label}</div>;
}

function FieldInput({ label, value, onChange, placeholder, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string;
}) {
  return (
    <div>
      <FL label={label} />
      <input type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono placeholder:text-slate-700" />
    </div>
  );
}

function FieldSelect<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: T[];
}) {
  return (
    <div>
      <FL label={label} />
      <select value={value} onChange={e => onChange(e.target.value as T)}
        className="w-full bg-slate-800/50 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] text-slate-300 outline-none font-mono">
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

// ─── Intake History Card ──────────────────────────────────────────────────────

function IntakeHistoryCard({
  intake, onDelete, onCreateProspect, onAddTask, expanded, onToggle,
}: {
  intake: RioIntake;
  onDelete: () => void;
  onCreateProspect: () => void;
  onAddTask: () => void;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const age = useMemo(() => {
    const diff = Date.now() - new Date(intake.createdAt).getTime();
    const h = Math.floor(diff / 3600000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }, [intake.createdAt]);

  return (
    <div className="card" style={{ cursor: expanded ? 'default' : 'pointer' }}
      onClick={!expanded ? onToggle : undefined}>
      <div className="flex items-start gap-3">
        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${FIT_DOT[intake.fitScore]}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-white font-semibold truncate">{intake.businessName}</span>
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${FIT_STYLE[intake.fitScore]}`}>{intake.fitScore} Fit</span>
            {intake.linkedProspectId && <span className="text-[9px] font-mono text-emerald-600">✓ Prospect</span>}
            {(intake.createdTaskIds ?? []).length > 0 && <span className="text-[9px] font-mono text-cyan-700">{intake.createdTaskIds!.length} task{intake.createdTaskIds!.length !== 1 ? 's' : ''}</span>}
            <span className="text-[9px] font-mono text-slate-700 ml-auto">{age}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-0.5">
            <span className="text-[9px] font-mono text-slate-600">{intake.serviceInterest}</span>
            <span className="text-[9px] font-mono text-slate-700">·</span>
            <span className="text-[9px] font-mono text-slate-600">{intake.source}</span>
            {intake.urgency !== 'Unknown' && <span className={`text-[9px] font-mono ${intake.urgency === 'This week' ? 'text-red-500' : 'text-orange-500'}`}>{intake.urgency}</span>}
          </div>
          {!expanded && intake.painPoint !== 'Unsure' && (
            <p className="text-[10px] text-slate-500 mt-0.5 truncate">{intake.painPoint}</p>
          )}
        </div>
        <button onClick={e => { e.stopPropagation(); onToggle(); }}
          className="text-[10px] text-slate-600 hover:text-slate-300 transition-colors flex-shrink-0">
          {expanded ? '▴' : '▾'}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 space-y-3" style={{ borderTop: '1px solid rgba(15,24,40,0.6)' }}>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
            {intake.contactName && <div><span className="text-slate-600">Contact: </span><span className="text-slate-400">{intake.contactName}{intake.contactRole ? ` (${intake.contactRole})` : ''}</span></div>}
            {intake.location && <div><span className="text-slate-600">Location: </span><span className="text-slate-400">{intake.location}</span></div>}
            {intake.email && <div><span className="text-slate-600">Email: </span><span className="text-slate-400">{intake.email}</span></div>}
            {intake.phone && <div><span className="text-slate-600">Phone: </span><span className="text-slate-400">{intake.phone}</span></div>}
            {intake.instagram && <div><span className="text-slate-600">Instagram: </span><span className="text-slate-400">{intake.instagram}</span></div>}
            {intake.website && <div><span className="text-slate-600">Website: </span><span className="text-slate-400 truncate">{intake.website}</span></div>}
            {intake.budget !== 'Unknown' && <div><span className="text-slate-600">Budget: </span><span className="text-slate-400">{intake.budget}</span></div>}
            <div><span className="text-slate-600">Source: </span><span className="text-slate-400">{intake.source}</span></div>
          </div>
          {intake.painPoint !== 'Unsure' && <div className="text-[10px] font-mono"><span className="text-slate-600">Pain point: </span><span className="text-slate-400">{intake.painPoint}</span></div>}
          {intake.suggestedOffer && <div className="text-[10px] font-mono"><span className="text-slate-600">Offer: </span><span className="text-cyan-700">{intake.suggestedOffer}</span></div>}
          {intake.recommendedNextAction && <div className="text-[10px] font-mono"><span className="text-slate-600">Next: </span><span className="text-slate-300">{intake.recommendedNextAction}</span></div>}
          {(intake.whatINoticed || intake.notes) && (
            <div className="text-[10px] font-mono text-slate-500 italic">{intake.whatINoticed || intake.notes}</div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-1" style={{ borderTop: '1px solid rgba(15,24,40,0.4)' }}>
            {!intake.linkedProspectId && (
              <button onClick={e => { e.stopPropagation(); onCreateProspect(); }}
                className="text-[9px] font-mono px-2.5 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 transition-all">
                + Create Prospect
              </button>
            )}
            <button onClick={e => { e.stopPropagation(); onAddTask(); }}
              className="text-[9px] font-mono px-2.5 py-1 rounded border border-green-900/30 bg-green-500/5 text-green-700 hover:text-green-300 transition-all">
              + Add Task
            </button>
            {!confirm ? (
              <button onClick={e => { e.stopPropagation(); setConfirm(true); }}
                className="text-[9px] font-mono text-slate-600 hover:text-red-400 transition-colors ml-auto px-2 py-1">
                Archive
              </button>
            ) : (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-[9px] text-red-400 font-mono">Confirm?</span>
                <button onClick={e => { e.stopPropagation(); onDelete(); }} className="text-[9px] text-red-400 font-mono hover:text-red-300">Yes</button>
                <button onClick={e => { e.stopPropagation(); setConfirm(false); }} className="text-[9px] text-slate-500 font-mono">No</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function RioLeadIntakeTab({ onProspectCreated }: Props) {
  const [form, setForm] = useState(emptyForm());
  const [intakes, setIntakes] = useState<RioIntake[]>([]);
  const [savedIntake, setSavedIntake] = useState<RioIntake | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'warn'; msg: string } | null>(null);
  const [prospectCreated, setProspectCreated] = useState(false);
  const [oppCreated, setOppCreated] = useState(false);
  const [taskFeedback, setTaskFeedback] = useState(false);

  const reloadIntakes = useCallback(() => setIntakes(getIntakes().filter(x => !x.archived)), []);
  useEffect(() => { reloadIntakes(); }, [reloadIntakes]);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  // Live fit score
  const liveFit = useMemo(() => computeFitScore(form), [form]);
  const liveSuggestedOffer = useMemo(() => buildIntakeSuggestedOffer(form), [form]);
  const liveNextAction = useMemo(() => buildIntakeNextAction(form), [form]);

  const handleSave = () => {
    if (!form.businessName.trim()) return;
    const intake = createIntake(form);
    saveIntake(intake);
    setSavedIntake(intake);
    reloadIntakes();
    setProspectCreated(false);
    setOppCreated(false);
    setTaskFeedback(false);
    setFeedback({ type: 'success', msg: `Intake saved — ${intake.businessName} (${intake.fitScore} fit)` });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleReset = () => {
    setForm(emptyForm());
    setSavedIntake(null);
    setDuplicateWarning(null);
    setFeedback(null);
    setProspectCreated(false);
    setOppCreated(false);
    setTaskFeedback(false);
  };

  const doCreateProspect = (intake: RioIntake) => {
    const norm = (s: string) => s.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').trim();
    const normPhone = (s: string) => s.replace(/\D/g, '');
    const normIG = (s: string) => s.toLowerCase().replace(/^@/, '').trim();

    const existing = getProspects();
    const dupe = existing.find(ep =>
      ep.businessName.toLowerCase() === intake.businessName.toLowerCase() ||
      (intake.website && ep.website && norm(ep.website) === norm(intake.website)) ||
      (intake.phone && ep.phone && normPhone(ep.phone) === normPhone(intake.phone)) ||
      (intake.email && ep.email && ep.email.toLowerCase() === intake.email.toLowerCase()) ||
      (intake.instagram && ep.instagram && normIG(ep.instagram) === normIG(intake.instagram))
    );
    if (dupe) {
      setDuplicateWarning(`Already exists: "${dupe.businessName}" (status: ${dupe.status}). Link to existing or choose Cancel.`);
      // Link intake to existing prospect anyway
      const updated: RioIntake = { ...intake, linkedProspectId: dupe.id };
      saveIntake(updated);
      if (savedIntake?.id === intake.id) setSavedIntake(updated);
      reloadIntakes();
      return;
    }

    const prospect = createProspect({
      businessName:  intake.businessName,
      contactName:   intake.contactName,
      location:      intake.location,
      industry:      intake.category,
      website:       intake.website,
      instagram:     intake.instagram,
      email:         intake.email,
      phone:         intake.phone,
      source:        'Lead Intake',
      serviceFit:    SERVICE_INTEREST_TO_FIT[intake.serviceInterest],
      priority:      intake.fitScore === 'High' ? 'high' : intake.fitScore === 'Medium' ? 'medium' : 'low',
      status:        intake.fitScore === 'High' ? 'Outreach Ready' : 'New',
      painPoint:     intake.painPoint === 'Unsure' ? '' : intake.painPoint,
      outreachAngle: intake.offerAngle || intake.suggestedOffer,
      suggestedOffer: intake.suggestedOffer,
      notes: [intake.whatINoticed, intake.notes].filter(Boolean).join('\n'),
      linkedIntakeId: intake.id,
    });
    saveProspect(prospect);

    const updated: RioIntake = { ...intake, linkedProspectId: prospect.id };
    saveIntake(updated);
    if (savedIntake?.id === intake.id) setSavedIntake(updated);
    reloadIntakes();

    setProspectCreated(true);
    setDuplicateWarning(null);
    setFeedback({ type: 'success', msg: `Prospect created — ${prospect.businessName} (${prospect.status})` });
    setTimeout(() => setFeedback(null), 4000);
    onProspectCreated?.();
  };

  const doCreateOpportunity = (intake: RioIntake) => {
    const urgencyMap: Record<IntakeUrgency, 'hot' | 'warm' | 'cold'> = {
      'This week': 'hot', 'This month': 'warm', 'Later': 'cold', 'Unknown': 'cold',
    };
    const opp = createOpportunity({
      name: `${intake.businessName} — ${intake.serviceInterest}`,
      business: intake.businessName,
      serviceNeeded: intake.serviceInterest,
      estimatedValue: BUDGET_TO_VALUE[intake.budget],
      urgency: urgencyMap[intake.urgency],
      source: 'Lead Intake',
      status: 'Found',
      nextAction: intake.recommendedNextAction,
      linkedProspectId: intake.linkedProspectId ?? '',
      notes: [
        intake.painPoint !== 'Unsure' ? `Pain: ${intake.painPoint}` : '',
        intake.budget !== 'Unknown' ? `Budget: ${intake.budget}` : '',
        intake.whatINoticed,
        intake.notes,
      ].filter(Boolean).join('\n'),
    });
    saveOpportunity(opp);

    const updated: RioIntake = { ...intake, linkedOpportunityId: opp.id };
    saveIntake(updated);
    if (savedIntake?.id === intake.id) setSavedIntake(updated);
    reloadIntakes();

    setOppCreated(true);
    setFeedback({ type: 'success', msg: `Opportunity created — ${intake.businessName}` });
    setTimeout(() => setFeedback(null), 4000);
  };

  const doAddTask = (intake: RioIntake, suggestedText?: string) => {
    try {
      const tasks = JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<Record<string, unknown>>;
      const text = suggestedText ?? `Follow up with ${intake.businessName} — ${intake.serviceInterest}`;
      const id = uid();
      const task = {
        id, text, done: false, section: 'clients', dueDate: 'today',
        priority: intake.fitScore === 'High' ? 'high' : intake.fitScore === 'Medium' ? 'medium' : 'low',
        createdAt: new Date().toISOString(),
        sourceType: 'lead-intake',
        sourceId: intake.id,
        sourceLabel: `RIO Lead Intake — ${intake.businessName}`,
        linkedProspectId: intake.linkedProspectId,
      };
      localStorage.setItem('war-room-v1', JSON.stringify([task, ...tasks]));

      const updated: RioIntake = {
        ...intake, createdTaskIds: [...(intake.createdTaskIds ?? []), id],
      };
      saveIntake(updated);
      if (savedIntake?.id === intake.id) setSavedIntake(updated);
      reloadIntakes();

      setTaskFeedback(true);
      setFeedback({ type: 'success', msg: `Task added to Dashboard — "${text.slice(0, 50)}"` });
      setTimeout(() => { setFeedback(null); setTaskFeedback(false); }, 4000);
    } catch {}
  };

  const handleHistoryCreateProspect = (intake: RioIntake) => {
    doCreateProspect(intake);
  };
  const handleHistoryAddTask = (intake: RioIntake) => {
    doAddTask(intake);
  };
  const handleHistoryDelete = (id: string) => {
    const all = getIntakes();
    const updated = all.map(x => x.id === id ? { ...x, archived: true } : x);
    localStorage.setItem('war-room-rio-intakes-v1', JSON.stringify(updated));
    reloadIntakes();
  };

  // Task suggestion text based on intake state
  const taskSuggestions = useMemo(() => {
    if (!savedIntake) return [];
    const { businessName, serviceInterest, urgency } = savedIntake;
    return [
      `Research ${businessName} — Instagram and website quality`,
      urgency === 'This week'
        ? `Send first outreach to ${businessName} TODAY`
        : `Send first outreach to ${businessName}`,
      `Follow up with ${businessName} about ${serviceInterest}`,
      `Build offer angle for ${businessName}`,
    ];
  }, [savedIntake]);

  return (
    <div className="space-y-6">

      {/* ── Form ── */}
      <div className="card space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="text-[10px] font-mono text-cyan-600 uppercase tracking-widest">New Lead Intake</div>
            <p className="text-[10px] text-slate-600 mt-0.5">Capture an inbound or manual lead and turn it into a prospect, opportunity, or task.</p>
          </div>
          {form.businessName.trim() && (
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-[10px] font-mono font-semibold ${FIT_STYLE[liveFit]}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${FIT_DOT[liveFit]}`} />
              {liveFit} Fit
            </div>
          )}
        </div>

        {/* Business Info */}
        <div>
          <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-2 pb-1" style={{ borderBottom: '1px solid rgba(15,24,40,0.6)' }}>Business Info</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <FieldInput label="Business Name *" value={form.businessName}
                onChange={v => set('businessName', v)} placeholder="e.g. Taco Bella Food Truck" />
            </div>
            <FieldInput label="Contact Name" value={form.contactName} onChange={v => set('contactName', v)} placeholder="Owner's name" />
            <FieldInput label="Contact Role" value={form.contactRole} onChange={v => set('contactRole', v)} placeholder="Owner, GM, Manager..." />
            <FieldInput label="Email" value={form.email} onChange={v => set('email', v)} type="email" />
            <FieldInput label="Phone" value={form.phone} onChange={v => set('phone', v)} type="tel" />
            <FieldInput label="Instagram" value={form.instagram} onChange={v => set('instagram', v)} placeholder="@handle" />
            <FieldInput label="Website" value={form.website} onChange={v => set('website', v)} />
            <FieldInput label="Location / City" value={form.location} onChange={v => set('location', v)} placeholder="Houston, TX" />
            <FieldInput label="Category / Niche" value={form.category} onChange={v => set('category', v)} placeholder="Food truck, salon, gym..." />
          </div>
        </div>

        {/* Lead Details */}
        <div>
          <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-2 pb-1" style={{ borderBottom: '1px solid rgba(15,24,40,0.6)' }}>Lead Details</div>
          <div className="grid grid-cols-2 gap-3">
            <FieldSelect<IntakeLeadSource> label="Lead Source" value={form.source} onChange={v => set('source', v)} options={INTAKE_LEAD_SOURCES} />
            <FieldSelect<IntakePainPoint> label="Pain Point / Need" value={form.painPoint} onChange={v => set('painPoint', v)} options={INTAKE_PAIN_POINTS} />
            <FieldSelect<IntakeServiceInterest> label="Service Interest" value={form.serviceInterest} onChange={v => set('serviceInterest', v)} options={INTAKE_SERVICE_INTERESTS} />
            <FieldSelect<IntakeBudget> label="Budget Signal" value={form.budget} onChange={v => set('budget', v)} options={INTAKE_BUDGETS} />
            <FieldSelect<IntakeUrgency> label="Urgency" value={form.urgency} onChange={v => set('urgency', v)} options={INTAKE_URGENCIES} />
          </div>
        </div>

        {/* Notes */}
        <div>
          <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-2 pb-1" style={{ borderBottom: '1px solid rgba(15,24,40,0.6)' }}>Notes</div>
          <div className="space-y-3">
            <div>
              <FL label="What I Noticed" />
              <textarea value={form.whatINoticed} onChange={e => set('whatINoticed', e.target.value)}
                placeholder="What stood out — weak content, no website, high engagement but no ads..."
                rows={2} className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono resize-none placeholder:text-slate-700" />
            </div>
            <div>
              <FL label="Offer Angle" />
              <input type="text" value={form.offerAngle} onChange={e => set('offerAngle', e.target.value)}
                placeholder="How Rio specifically helps them..."
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono placeholder:text-slate-700" />
            </div>
            <div>
              <FL label="Next Action" />
              <input type="text" value={form.nextAction} onChange={e => set('nextAction', e.target.value)}
                placeholder="DM, research, call, email..."
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono placeholder:text-slate-700" />
            </div>
            <div>
              <FL label="General Notes" />
              <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
                rows={2} className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono resize-none" />
            </div>
          </div>
        </div>

        {/* Summary card (live) */}
        {form.businessName.trim() && (
          <div className="rounded-lg px-4 py-3 space-y-2" style={{ background: 'rgba(10,16,24,0.6)', border: '1px solid rgba(15,24,40,0.8)' }}>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Lead Summary</div>
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
              <div><span className="text-slate-600">Business: </span><span className="text-slate-300">{form.businessName}</span></div>
              <div><span className="text-slate-600">Service fit: </span><span className="text-cyan-700">{SERVICE_INTEREST_TO_FIT[form.serviceInterest]}</span></div>
              {form.painPoint !== 'Unsure' && <div className="col-span-2"><span className="text-slate-600">Pain point: </span><span className="text-slate-400">{form.painPoint}</span></div>}
              <div className="col-span-2"><span className="text-slate-600">Suggested offer: </span><span className="text-slate-300">{liveSuggestedOffer}</span></div>
              <div className="col-span-2"><span className="text-slate-600">Next action: </span><span className="text-slate-300">{liveNextAction}</span></div>
            </div>
          </div>
        )}

        {/* Feedback banner */}
        {feedback && (
          <div className={`text-[10px] font-mono px-3 py-2 rounded ${feedback.type === 'success' ? 'text-green-400 bg-green-500/5 border border-green-900/20' : feedback.type === 'warn' ? 'text-yellow-400 bg-yellow-500/5 border border-yellow-900/20' : 'text-red-400 bg-red-500/5 border border-red-900/20'}`}>
            {feedback.msg}
          </div>
        )}

        {duplicateWarning && (
          <div className="text-[10px] font-mono px-3 py-2 rounded text-yellow-400 bg-yellow-500/5 border border-yellow-900/20">
            ⚠ {duplicateWarning}
            <button onClick={() => setDuplicateWarning(null)} className="ml-2 text-slate-500 hover:text-slate-300">Dismiss</button>
          </div>
        )}

        {/* Save / Reset */}
        <div className="flex gap-2 pt-1" style={{ borderTop: '1px solid rgba(15,24,40,0.4)' }}>
          <button onClick={handleSave} disabled={!form.businessName.trim()}
            className="btn-confirm btn-sm disabled:opacity-40">
            Save Intake
          </button>
          <button onClick={handleReset} className="btn-ghost btn-sm text-slate-500">Reset</button>
        </div>
      </div>

      {/* ── Post-save actions ── */}
      {savedIntake && (
        <div className="card space-y-4">
          <div className="text-[10px] font-mono text-slate-400">
            <span className="text-slate-600">Saved: </span>
            <span className="text-white font-semibold">{savedIntake.businessName}</span>
            <span className={`ml-2 px-1.5 py-0.5 rounded border text-[9px] ${FIT_STYLE[savedIntake.fitScore]}`}>{savedIntake.fitScore} Fit</span>
          </div>

          {/* Create Prospect */}
          <div className="space-y-1.5">
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Create RIO Prospect</div>
            {!prospectCreated ? (
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={() => doCreateProspect(savedIntake)}
                  className="text-[10px] font-mono px-3 py-1.5 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 transition-all">
                  + Create Prospect
                </button>
                <span className="text-[9px] font-mono text-slate-600">
                  → {savedIntake.fitScore === 'High' ? 'Outreach Ready' : 'New'} · {SERVICE_INTEREST_TO_FIT[savedIntake.serviceInterest]}
                </span>
              </div>
            ) : (
              <div className="text-[10px] font-mono text-emerald-400">✓ Prospect created in RIO Agency</div>
            )}
          </div>

          {/* Create Opportunity */}
          <div className="space-y-1.5">
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Create Opportunity</div>
            {!oppCreated ? (
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={() => doCreateOpportunity(savedIntake)}
                  className="text-[10px] font-mono px-3 py-1.5 rounded border border-orange-900/30 bg-orange-500/5 text-orange-700 hover:text-orange-300 transition-all">
                  + Create Opportunity
                </button>
                {savedIntake.budget !== 'Unknown' && (
                  <span className="text-[9px] font-mono text-slate-600">Est. value: {BUDGET_TO_VALUE[savedIntake.budget]}</span>
                )}
              </div>
            ) : (
              <div className="text-[10px] font-mono text-emerald-400">✓ Opportunity created</div>
            )}
          </div>

          {/* Add Follow-up Tasks */}
          <div className="space-y-1.5">
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Add Follow-up Task</div>
            <div className="flex flex-wrap gap-2">
              {taskSuggestions.map((text, i) => (
                <button key={i} onClick={() => doAddTask(savedIntake, text)}
                  className="text-[9px] font-mono px-2.5 py-1 rounded border border-green-900/20 bg-green-500/4 text-green-800 hover:text-green-300 hover:border-green-900/40 transition-all text-left">
                  {text.slice(0, 55)}{text.length > 55 ? '…' : ''}
                </button>
              ))}
            </div>
            {(savedIntake.createdTaskIds ?? []).length > 0 && (
              <div className="text-[9px] font-mono text-cyan-700">{savedIntake.createdTaskIds!.length} task{savedIntake.createdTaskIds!.length !== 1 ? 's' : ''} created from this intake</div>
            )}
          </div>
        </div>
      )}

      {/* ── Intake History ── */}
      {intakes.length > 0 && (
        <div className="space-y-3">
          <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
            Intake History ({intakes.length})
          </div>
          {intakes.map(intake => (
            <IntakeHistoryCard
              key={intake.id}
              intake={intake}
              expanded={expandedId === intake.id}
              onToggle={() => setExpandedId(id => id === intake.id ? null : intake.id)}
              onDelete={() => handleHistoryDelete(intake.id)}
              onCreateProspect={() => handleHistoryCreateProspect(intake)}
              onAddTask={() => handleHistoryAddTask(intake)}
            />
          ))}
        </div>
      )}

      {intakes.length === 0 && !savedIntake && (
        <div className="text-center py-8">
          <div className="text-xl mb-2 text-slate-700">▤</div>
          <p className="text-[11px] text-slate-600 font-mono">No intakes yet.</p>
          <p className="text-[10px] text-slate-700 font-mono mt-1">Fill out the form above to capture your first lead.</p>
        </div>
      )}
    </div>
  );
}
