export type OpportunityStatus =
  | 'Found' | 'Researching' | 'Qualified' | 'Outreach Ready'
  | 'Contacted' | 'Follow-up Due' | 'Call Booked' | 'Proposal Needed'
  | 'Won' | 'Lost' | 'Not Fit';

export const OPPORTUNITY_STATUSES: OpportunityStatus[] = [
  'Found', 'Researching', 'Qualified', 'Outreach Ready',
  'Contacted', 'Follow-up Due', 'Call Booked', 'Proposal Needed',
  'Won', 'Lost', 'Not Fit',
];

export interface Opportunity {
  id: string;
  name: string;
  business: string;
  serviceNeeded: string;
  estimatedValue: string;
  urgency: 'hot' | 'warm' | 'cold';
  source: string;
  status: OpportunityStatus;
  nextAction: string;
  contactMethod: string;
  notes: string;
  linkedProspectId: string;
  linkedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export const OPP_STATUS_COLORS: Record<OpportunityStatus, string> = {
  'Found':           'text-slate-400 border-slate-700/40',
  'Researching':     'text-slate-400 border-slate-700/40',
  'Qualified':       'text-blue-400 border-blue-900/40',
  'Outreach Ready':  'text-green-400 border-green-900/40',
  'Contacted':       'text-yellow-400 border-yellow-900/40',
  'Follow-up Due':   'text-orange-400 border-orange-900/40',
  'Call Booked':     'text-purple-400 border-purple-900/40',
  'Proposal Needed': 'text-pink-400 border-pink-900/40',
  'Won':             'text-emerald-400 border-emerald-900/40',
  'Lost':            'text-red-400 border-red-900/40',
  'Not Fit':         'text-slate-600 border-slate-800/40',
};

const KEY = 'war-room-opportunities-v1';

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export function getOpportunities(): Opportunity[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Opportunity[]; }
  catch { return []; }
}

export function saveOpportunity(o: Opportunity): void {
  const all = getOpportunities();
  const idx = all.findIndex(x => x.id === o.id);
  if (idx >= 0) all[idx] = { ...o, updatedAt: new Date().toISOString() };
  else all.unshift(o);
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function deleteOpportunity(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getOpportunities().filter(o => o.id !== id)));
}

export function createOpportunity(partial: Partial<Opportunity> & { name: string; business: string }): Opportunity {
  const now = new Date().toISOString();
  return {
    id: uid(),
    name:          partial.name,
    business:      partial.business,
    serviceNeeded: partial.serviceNeeded  ?? '',
    estimatedValue: partial.estimatedValue ?? '',
    urgency:       partial.urgency        ?? 'warm',
    source:        partial.source         ?? '',
    status:        partial.status         ?? 'Found',
    nextAction:    partial.nextAction     ?? '',
    contactMethod: partial.contactMethod  ?? '',
    notes:         partial.notes          ?? '',
    linkedProspectId: partial.linkedProspectId ?? '',
    linkedTaskIds: partial.linkedTaskIds  ?? [],
    createdAt: now,
    updatedAt: now,
  };
}

export function buildOpportunitiesContext(): string {
  const all = getOpportunities();
  if (all.length === 0) return '';
  const active = all.filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status));
  const hot = all.filter(o => o.urgency === 'hot' && !['Won', 'Lost', 'Not Fit'].includes(o.status));
  const won = all.filter(o => o.status === 'Won');
  const lines = [
    `OPPORTUNITIES: ${all.length} total | Active: ${active.length} | Hot: ${hot.length} | Won: ${won.length}`,
  ];
  if (hot.length > 0)
    lines.push(`Hot: ${hot.slice(0, 4).map(o => `${o.business} — ${o.serviceNeeded}`).join(' | ')}`);
  const ready = active.filter(o => o.status === 'Outreach Ready' || o.status === 'Qualified');
  if (ready.length > 0)
    lines.push(`Ready: ${ready.slice(0, 4).map(o => o.business).join(' | ')}`);
  return lines.join('\n');
}
