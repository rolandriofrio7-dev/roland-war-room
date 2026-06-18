export type ProspectStatus =
  | 'New'
  | 'Researching'
  | 'Qualified'
  | 'Outreach Ready'
  | 'Contacted'
  | 'Follow-up Needed'
  | 'Call Booked'
  | 'Proposal Needed'
  | 'Won'
  | 'Lost'
  | 'Not Fit';

export type ServiceFit =
  | 'Growth & Performance'
  | 'Creative Production'
  | 'Paid Media'
  | 'Content / Creative'
  | 'Event Coverage'
  | 'Photo Shoot'
  | 'Film/Edit'
  | 'Retention/SMS/Email'
  | 'Technical Packet'
  | 'Not Sure';

export interface Prospect {
  id: string;
  businessName: string;
  contactName: string;
  location: string;
  industry: string;
  website: string;
  instagram: string;
  email: string;
  phone: string;
  source: string;
  leadType: string;
  serviceFit: ServiceFit;
  status: ProspectStatus;
  priority: 'high' | 'medium' | 'low';
  painPoint: string;
  opportunity: string;
  notes: string;
  lastContacted: string;
  nextFollowUp: string;
  suggestedOffer: string;
  outreachAngle: string;
  qualityScore: number;
  linkedTaskIds: string[];
  linkedClientId: string;
  outreachHistory?: OutreachEntry[];
  linkedIntakeId?: string;
  createdAt: string;
  updatedAt: string;
}

export const PROSPECT_STATUSES: ProspectStatus[] = [
  'New', 'Researching', 'Qualified', 'Outreach Ready',
  'Contacted', 'Follow-up Needed', 'Call Booked',
  'Proposal Needed', 'Won', 'Lost', 'Not Fit',
];

export const SERVICE_FITS: ServiceFit[] = [
  'Growth & Performance', 'Creative Production', 'Paid Media',
  'Content / Creative', 'Event Coverage', 'Photo Shoot',
  'Film/Edit', 'Retention/SMS/Email', 'Technical Packet', 'Not Sure',
];

export const STATUS_COLORS: Record<ProspectStatus, string> = {
  'New':              'text-cyan-400 border-cyan-900/40 bg-cyan-500/5',
  'Researching':      'text-slate-400 border-slate-700/40 bg-slate-900/20',
  'Qualified':        'text-blue-400 border-blue-900/40 bg-blue-500/5',
  'Outreach Ready':   'text-green-400 border-green-900/40 bg-green-500/5',
  'Contacted':        'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
  'Follow-up Needed': 'text-orange-400 border-orange-900/40 bg-orange-500/5',
  'Call Booked':      'text-purple-400 border-purple-900/40 bg-purple-500/5',
  'Proposal Needed':  'text-pink-400 border-pink-900/40 bg-pink-500/5',
  'Won':              'text-emerald-400 border-emerald-900/40 bg-emerald-500/5',
  'Lost':             'text-red-400 border-red-900/40 bg-red-500/5',
  'Not Fit':          'text-slate-600 border-slate-800/40 bg-slate-900/10',
};

export interface OutreachEntry {
  id: string;
  type: 'dm' | 'email' | 'followup' | 'callprep' | 'proposal';
  content: string;
  generatedAt: string;
  sentAt?: string;
  response?: string;
}

const KEY = 'war-room-prospects-v1';

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export function getProspects(): Prospect[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Prospect[]; }
  catch { return []; }
}

export function saveProspect(p: Prospect): void {
  const all = getProspects();
  const idx = all.findIndex(x => x.id === p.id);
  if (idx >= 0) all[idx] = { ...p, updatedAt: new Date().toISOString() };
  else all.unshift(p);
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function deleteProspect(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getProspects().filter(p => p.id !== id)));
}

export function createProspect(partial: Partial<Prospect> & { businessName: string }): Prospect {
  const now = new Date().toISOString();
  return {
    id: uid(),
    businessName: partial.businessName,
    contactName:  partial.contactName  ?? '',
    location:     partial.location     ?? '',
    industry:     partial.industry     ?? '',
    website:      partial.website      ?? '',
    instagram:    partial.instagram    ?? '',
    email:        partial.email        ?? '',
    phone:        partial.phone        ?? '',
    source:       partial.source       ?? '',
    leadType:     partial.leadType     ?? '',
    serviceFit:   partial.serviceFit   ?? 'Not Sure',
    status:       partial.status       ?? 'New',
    priority:     partial.priority     ?? 'medium',
    painPoint:    partial.painPoint    ?? '',
    opportunity:  partial.opportunity  ?? '',
    notes:        partial.notes        ?? '',
    lastContacted:  partial.lastContacted  ?? '',
    nextFollowUp:   partial.nextFollowUp   ?? '',
    suggestedOffer: partial.suggestedOffer ?? '',
    outreachAngle:  partial.outreachAngle  ?? '',
    qualityScore:   partial.qualityScore   ?? 5,
    linkedTaskIds:   partial.linkedTaskIds   ?? [],
    linkedClientId:  partial.linkedClientId  ?? '',
    outreachHistory: partial.outreachHistory ?? [],
    linkedIntakeId:  partial.linkedIntakeId,
    createdAt: now,
    updatedAt: now,
  };
}

export function getFollowUpsDue(today = new Date()): Prospect[] {
  const todayStr = today.toISOString().split('T')[0];
  return getProspects().filter(p =>
    p.nextFollowUp && p.nextFollowUp <= todayStr &&
    !['Won', 'Lost', 'Not Fit'].includes(p.status)
  );
}

export function getOutreachReady(): Prospect[] {
  return getProspects().filter(p => p.status === 'Outreach Ready' || p.status === 'Qualified');
}

export function getHotProspects(): Prospect[] {
  return getProspects().filter(p =>
    p.priority === 'high' && !['Won', 'Lost', 'Not Fit'].includes(p.status)
  );
}

export function buildProspectsContext(): string {
  const all = getProspects();
  if (all.length === 0) return '';
  const hot       = getHotProspects();
  const followUps = getFollowUpsDue();
  const ready     = getOutreachReady();
  const won       = all.filter(p => p.status === 'Won');
  const lines = [
    `PROSPECTS: ${all.length} total | Hot: ${hot.length} | Follow-ups due: ${followUps.length} | Outreach ready: ${ready.length} | Won: ${won.length}`,
  ];
  if (hot.length > 0)
    lines.push(`Hot leads: ${hot.slice(0, 4).map(p => `${p.businessName} (${p.serviceFit})`).join(' | ')}`);
  if (followUps.length > 0)
    lines.push(`Follow-ups due: ${followUps.slice(0, 4).map(p => `${p.businessName} — ${p.nextFollowUp}`).join(' | ')}`);
  if (ready.length > 0)
    lines.push(`Outreach ready: ${ready.slice(0, 4).map(p => p.businessName).join(' | ')}`);
  return lines.join('\n');
}
