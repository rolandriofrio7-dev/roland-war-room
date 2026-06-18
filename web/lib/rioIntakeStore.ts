'use client';

export type IntakePainPoint =
  | 'Needs more leads'
  | 'Needs better content'
  | 'Needs ads'
  | 'Needs website'
  | 'Needs email/SMS'
  | 'Needs branding'
  | 'Needs product/ecommerce growth'
  | 'Needs event coverage'
  | 'Unsure';

export type IntakeServiceInterest =
  | 'Paid ads'
  | 'Content production'
  | 'Website / landing page'
  | 'Email / SMS'
  | 'Brand visuals'
  | 'Full growth partnership'
  | 'One-time project'
  | 'Not sure yet';

export type IntakeLeadSource =
  | 'Local Search'
  | 'Instagram'
  | 'Referral'
  | 'Website'
  | 'In person'
  | 'Existing network'
  | 'Manual entry'
  | 'Other';

export type IntakeBudget = 'Under $500' | '$500-$1,000' | '$1,000-$2,500' | '$2,500+' | 'Unknown';
export type IntakeUrgency = 'This week' | 'This month' | 'Later' | 'Unknown';
export type FitScore = 'High' | 'Medium' | 'Low';

export interface RioIntake {
  id: string;
  createdAt: string;
  updatedAt: string;
  // Business info
  businessName: string;
  contactName: string;
  contactRole: string;
  email: string;
  phone: string;
  instagram: string;
  website: string;
  location: string;
  category: string;
  // Lead source
  source: IntakeLeadSource;
  // Needs
  painPoint: IntakePainPoint;
  serviceInterest: IntakeServiceInterest;
  budget: IntakeBudget;
  urgency: IntakeUrgency;
  // Notes
  notes: string;
  whatINoticed: string;
  offerAngle: string;
  nextAction: string;
  // Computed
  fitScore: FitScore;
  suggestedOffer: string;
  recommendedNextAction: string;
  // Links
  linkedProspectId?: string;
  linkedOpportunityId?: string;
  createdTaskIds?: string[];
  archived?: boolean;
}

export const INTAKE_PAIN_POINTS: IntakePainPoint[] = [
  'Needs more leads', 'Needs better content', 'Needs ads', 'Needs website',
  'Needs email/SMS', 'Needs branding', 'Needs product/ecommerce growth',
  'Needs event coverage', 'Unsure',
];

export const INTAKE_SERVICE_INTERESTS: IntakeServiceInterest[] = [
  'Paid ads', 'Content production', 'Website / landing page', 'Email / SMS',
  'Brand visuals', 'Full growth partnership', 'One-time project', 'Not sure yet',
];

export const INTAKE_LEAD_SOURCES: IntakeLeadSource[] = [
  'Local Search', 'Instagram', 'Referral', 'Website',
  'In person', 'Existing network', 'Manual entry', 'Other',
];

export const INTAKE_BUDGETS: IntakeBudget[] = [
  'Under $500', '$500-$1,000', '$1,000-$2,500', '$2,500+', 'Unknown',
];

export const INTAKE_URGENCIES: IntakeUrgency[] = [
  'This week', 'This month', 'Later', 'Unknown',
];

const KEY = 'war-room-rio-intakes-v1';

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export function getIntakes(): RioIntake[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as RioIntake[]; }
  catch { return []; }
}

export function saveIntake(intake: RioIntake): void {
  const all = getIntakes();
  const idx = all.findIndex(x => x.id === intake.id);
  if (idx >= 0) all[idx] = { ...intake, updatedAt: new Date().toISOString() };
  else all.unshift(intake);
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function deleteIntake(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getIntakes().filter(x => x.id !== id)));
}

export function computeFitScore(intake: Partial<RioIntake>): FitScore {
  const hasContact = !!(intake.email || intake.phone || intake.instagram);
  const hasClearPain = !!intake.painPoint && intake.painPoint !== 'Unsure';
  const hasClearService = !!intake.serviceInterest && intake.serviceInterest !== 'Not sure yet';
  const hasBudgetSignal = intake.budget === '$1,000-$2,500' || intake.budget === '$2,500+';
  const hasBusinessInfo = !!intake.businessName?.trim();

  if (hasContact && hasClearPain && hasClearService && hasBudgetSignal) return 'High';
  if (hasBusinessInfo && hasContact && (hasClearPain || hasClearService)) return 'Medium';
  return 'Low';
}

const OFFER_MAP: Partial<Record<IntakePainPoint, string>> = {
  'Needs more leads':               'Lead generation campaign — Meta Ads + landing page',
  'Needs better content':           'Content production package — short-form video + reels',
  'Needs ads':                      'Paid media management — Meta Ads setup + creative',
  'Needs website':                  'Website or landing page build (Technical Packet)',
  'Needs email/SMS':                'SMS/email retention setup (Postscript + Klaviyo)',
  'Needs branding':                 'Brand visual identity package',
  'Needs product/ecommerce growth': 'Full growth partnership — ads + content + email',
  'Needs event coverage':           'Event coverage — photo + video package',
};

const NEXT_ACTION_MAP: Partial<Record<IntakeServiceInterest, string>> = {
  'Paid ads':               'Send DM with ad results / Acme case study',
  'Content production':     'Send portfolio reel with content samples',
  'Website / landing page': 'Share a landing page example built for similar brand',
  'Email / SMS':            'Share SMS funnel results — $3.30 CPL case study',
  'Brand visuals':          'DM with brand visual sample or moodboard',
  'Full growth partnership':'Book intro call — explain full partnership scope',
  'One-time project':       'Clarify project scope in DM or email',
  'Not sure yet':           'Research Instagram and website before first outreach',
};

export function buildIntakeSuggestedOffer(intake: Partial<RioIntake>): string {
  return OFFER_MAP[intake.painPoint as IntakePainPoint]
    ?? `Research what ${intake.businessName ?? 'this business'} actually needs before pitching`;
}

export function buildIntakeNextAction(intake: Partial<RioIntake>): string {
  const base = NEXT_ACTION_MAP[intake.serviceInterest as IntakeServiceInterest]
    ?? 'Research and qualify before first contact';
  if (intake.urgency === 'This week') return `Contact NOW — ${base}`;
  if (intake.urgency === 'This month') return base;
  return `When ready: ${base}`;
}

export function createIntake(partial: Partial<RioIntake> & { businessName: string }): RioIntake {
  const now = new Date().toISOString();
  return {
    id: uid(),
    createdAt: now,
    updatedAt: now,
    businessName:    partial.businessName,
    contactName:     partial.contactName     ?? '',
    contactRole:     partial.contactRole     ?? '',
    email:           partial.email           ?? '',
    phone:           partial.phone           ?? '',
    instagram:       partial.instagram       ?? '',
    website:         partial.website         ?? '',
    location:        partial.location        ?? '',
    category:        partial.category        ?? '',
    source:          partial.source          ?? 'Manual entry',
    painPoint:       partial.painPoint       ?? 'Unsure',
    serviceInterest: partial.serviceInterest ?? 'Not sure yet',
    budget:          partial.budget          ?? 'Unknown',
    urgency:         partial.urgency         ?? 'Unknown',
    notes:           partial.notes           ?? '',
    whatINoticed:    partial.whatINoticed    ?? '',
    offerAngle:      partial.offerAngle      ?? '',
    nextAction:      partial.nextAction      ?? '',
    fitScore:        computeFitScore(partial),
    suggestedOffer:  buildIntakeSuggestedOffer(partial),
    recommendedNextAction: buildIntakeNextAction(partial),
    linkedProspectId:    partial.linkedProspectId,
    linkedOpportunityId: partial.linkedOpportunityId,
    createdTaskIds:      partial.createdTaskIds ?? [],
    archived:            partial.archived ?? false,
  };
}

export function buildIntakeContext(): string {
  const all = getIntakes().filter(x => !x.archived);
  if (all.length === 0) return '';
  const high = all.filter(x => x.fitScore === 'High');
  const withProspect = all.filter(x => x.linkedProspectId);
  const withTasks = all.filter(x => (x.createdTaskIds ?? []).length > 0);
  const recent = all.slice(0, 4);
  const lines = [
    `RIO LEAD INTAKES: ${all.length} total | High fit: ${high.length} | Converted: ${withProspect.length} | Tasks created: ${withTasks.length}`,
  ];
  if (recent.length > 0) {
    lines.push(`Recent: ${recent.map(x => `${x.businessName} (${x.fitScore}, ${x.serviceInterest})`).join(' | ')}`);
  }
  const unconverted = high.filter(x => !x.linkedProspectId);
  if (unconverted.length > 0) {
    lines.push(`High-fit not yet converted to prospect: ${unconverted.map(x => x.businessName).join(', ')}`);
  }
  return lines.join('\n');
}
