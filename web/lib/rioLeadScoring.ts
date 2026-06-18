'use client';

import type { Prospect } from './prospectsStore';
import type { RioIntake } from './rioIntakeStore';
import type { Opportunity } from './opportunitiesStore';
import { getProspects } from './prospectsStore';
import { getIntakes } from './rioIntakeStore';
import { getOpportunities } from './opportunitiesStore';

export type LeadGrade = 'Hot' | 'Warm' | 'Cold' | 'Not Fit';

export interface ScoredLead {
  id: string;
  type: 'prospect' | 'intake' | 'opportunity';
  businessName: string;
  source: string;
  score: number;
  grade: LeadGrade;
  reasons: string[];
  nextAction: string;
  recommendedTask: string;
  recommendedOutreach: 'dm' | 'email' | 'followup' | null;
  serviceFit: string;
  urgency: string;
  lastContacted: string;
  nextFollowUp: string;
  hasContactInfo: boolean;
  linkedProspectId?: string;
  linkedOpportunityId?: string;
  linkedClientId?: string;
  prospectRef?: Prospect;
  intakeRef?: RioIntake;
  opportunityRef?: Opportunity;
}

// ─── Grade thresholds ─────────────────────────────────────────────────────────

export function gradeFromScore(score: number, forceNotFit?: boolean): LeadGrade {
  if (forceNotFit) return 'Not Fit';
  if (score >= 75) return 'Hot';
  if (score >= 50) return 'Warm';
  if (score >= 25) return 'Cold';
  return 'Not Fit';
}

export const GRADE_STYLE: Record<LeadGrade, string> = {
  Hot:     'text-red-400 border-red-900/40 bg-red-500/5',
  Warm:    'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
  Cold:    'text-slate-400 border-slate-700/40 bg-slate-900/10',
  'Not Fit': 'text-slate-600 border-slate-800/40 bg-slate-900/5',
};

export const GRADE_DOT: Record<LeadGrade, string> = {
  Hot:     'bg-red-400',
  Warm:    'bg-yellow-400',
  Cold:    'bg-slate-500',
  'Not Fit': 'bg-slate-700',
};

// ─── Prospect scoring ─────────────────────────────────────────────────────────

function scoreProspect(p: Prospect): { score: number; reasons: string[] } {
  let score = 40;
  const reasons: string[] = [];
  const today = new Date().toISOString().split('T')[0];

  // Contact info
  const contactCount = [p.email, p.phone, p.instagram].filter(Boolean).length;
  if (contactCount >= 2)      { score += 15; reasons.push('Multiple contact channels'); }
  else if (contactCount === 1) { score += 7;  reasons.push('Has contact info'); }
  else                         { score -= 15; reasons.push('No contact info — research first'); }

  // Service fit
  if (p.serviceFit !== 'Not Sure') { score += 10; reasons.push(`Service: ${p.serviceFit}`); }
  else                             { score -= 5;  reasons.push('Service fit unclear'); }

  // Pain point + angle
  if (p.painPoint)       { score += 8;  reasons.push('Clear pain point'); }
  if (p.outreachAngle)   { score += 7;  reasons.push('Outreach angle defined'); }
  if (p.suggestedOffer)  { score += 4;  }

  // Priority
  if (p.priority === 'high')   { score += 12; reasons.push('High priority'); }
  else if (p.priority === 'medium') { score += 4; }

  // Status bonuses
  if (p.status === 'Outreach Ready')  { score += 15; reasons.push('Ready for first outreach'); }
  else if (p.status === 'Qualified')  { score += 12; reasons.push('Qualified lead'); }
  else if (p.status === 'Call Booked') { score += 12; reasons.push('Call booked'); }
  else if (p.status === 'Proposal Needed') { score += 10; reasons.push('Proposal stage'); }
  else if (p.status === 'Contacted')       { score += 5; }
  else if (p.status === 'Follow-up Needed') { score += 5; reasons.push('Follow-up needed'); }
  else if (p.status === 'Lost' || p.status === 'Not Fit') { score -= 40; }

  // Follow-up timing
  if (p.nextFollowUp) {
    score += 5;
    if (p.nextFollowUp < today)    { score += 3; reasons.push(`Follow-up overdue since ${p.nextFollowUp}`); }
    else if (p.nextFollowUp === today) { score += 5; reasons.push('Follow-up due today'); }
  }

  // Outreach history
  if ((p.outreachHistory ?? []).length > 0) { score += 5; reasons.push('Outreach in progress'); }

  return { score: Math.max(0, Math.min(100, score)), reasons };
}

// ─── Intake scoring ───────────────────────────────────────────────────────────

function scoreIntake(intake: RioIntake): { score: number; reasons: string[] } {
  let score = 40;
  const reasons: string[] = [];

  // Contact info
  const contactCount = [intake.email, intake.phone, intake.instagram].filter(Boolean).length;
  if (contactCount >= 2)      { score += 15; reasons.push('Multiple contact channels'); }
  else if (contactCount === 1) { score += 7;  reasons.push('Has contact info'); }
  else                         { score -= 15; reasons.push('No contact info'); }

  // Pain point
  if (intake.painPoint !== 'Unsure') { score += 10; reasons.push(`Pain: ${intake.painPoint}`); }
  else                               { score -= 5;  reasons.push('Need unclear'); }

  // Service interest
  if (intake.serviceInterest !== 'Not sure yet') { score += 8; reasons.push(`Service: ${intake.serviceInterest}`); }

  // Budget
  if (intake.budget === '$2,500+')       { score += 18; reasons.push('Budget $2,500+'); }
  else if (intake.budget === '$1,000-$2,500') { score += 14; reasons.push('Budget $1k+'); }
  else if (intake.budget === '$500-$1,000')   { score += 8;  reasons.push('Budget $500–$1k'); }
  else if (intake.budget === 'Unknown')        { score -= 5; }

  // Urgency
  if (intake.urgency === 'This week')  { score += 15; reasons.push('This-week urgency'); }
  else if (intake.urgency === 'This month') { score += 10; reasons.push('This-month urgency'); }
  else if (intake.urgency === 'Later') { score -= 5; }

  // Context richness
  if (intake.whatINoticed) { score += 5; reasons.push('Has observed context'); }
  if (intake.offerAngle)   { score += 5; reasons.push('Offer angle defined'); }

  // Conversion state
  if (intake.linkedProspectId) { score += 8; reasons.push('Converted to prospect'); }

  // Fit score bonus
  if (intake.fitScore === 'High')   { score += 8; }
  else if (intake.fitScore === 'Medium') { score += 2; }

  return { score: Math.max(0, Math.min(100, score)), reasons };
}

// ─── Opportunity scoring ──────────────────────────────────────────────────────

function scoreOpportunity(o: Opportunity): { score: number; reasons: string[] } {
  let score = 40;
  const reasons: string[] = [];

  if (o.urgency === 'hot')       { score += 20; reasons.push('Hot urgency'); }
  else if (o.urgency === 'warm') { score += 10; reasons.push('Warm urgency'); }
  else                           { score -= 5; }

  const val = parseFloat((o.estimatedValue ?? '').replace(/[$,]/g, ''));
  if (!isNaN(val) && val > 0) {
    if (val >= 2500)     { score += 15; reasons.push(`Est. $${val.toLocaleString()}`); }
    else if (val >= 1000) { score += 10; reasons.push(`Est. $${val.toLocaleString()}`); }
    else if (val >= 500)  { score += 5; }
  }

  if (o.nextAction)       { score += 5;  reasons.push('Next action defined'); }
  if (o.linkedProspectId) { score += 10; reasons.push('Linked to prospect'); }
  if (o.serviceNeeded)    { score += 5;  reasons.push(`Service: ${o.serviceNeeded}`); }

  if (o.status === 'Outreach Ready')        { score += 15; }
  else if (['Qualified', 'Call Booked'].includes(o.status)) { score += 12; }
  else if (o.status === 'Proposal Needed')  { score += 10; }
  else if (['Contacted', 'Follow-up Due'].includes(o.status)) { score += 5; }
  else if (['Won', 'Lost', 'Not Fit'].includes(o.status))     { score -= 30; }

  return { score: Math.max(0, Math.min(100, score)), reasons };
}

// ─── Next action recommendation ───────────────────────────────────────────────

export function buildNextAction(lead: ScoredLead): string {
  const today = new Date().toISOString().split('T')[0];
  const p = lead.prospectRef;
  const intake = lead.intakeRef;
  const opp = lead.opportunityRef;

  if (!lead.hasContactInfo && lead.type !== 'opportunity') {
    return 'Research Instagram and website — no contact info yet';
  }

  if (p && lead.type === 'prospect') {
    if (p.status === 'Won' && !p.linkedClientId) return 'Convert to client — marked Won but not in CRM';
    if (p.status === 'Not Fit' || p.status === 'Lost') return 'Archive — no longer active';
    if (p.status === 'Proposal Needed') return 'Send proposal — qualified and ready';
    if (p.status === 'Call Booked') return 'Prep for call — review pain point and offer angle';
    if (p.nextFollowUp && p.nextFollowUp < today) return `Follow-up overdue since ${p.nextFollowUp} — contact today`;
    if (p.status === 'Contacted' && !p.nextFollowUp) return 'Add follow-up task — contacted but no next date set';
    if (p.status === 'Outreach Ready' && (p.outreachHistory ?? []).length === 0) return 'Send first DM — ready for outreach, nothing sent yet';
    if (p.status === 'Follow-up Needed') return 'Send follow-up — marked as needing follow-up';
    if (p.status === 'Qualified') return 'Move to outreach — qualified and waiting';
    if (!p.outreachAngle) return 'Define outreach angle before first contact';
    return `Review ${p.businessName} and take next step`;
  }

  if (intake) {
    if (intake.urgency === 'This week') return `Contact NOW — ${intake.serviceInterest} interest, this-week urgency`;
    if (!intake.linkedProspectId) return 'Create Prospect — convert this intake to start tracking outreach';
    return intake.recommendedNextAction || 'Review intake and plan first contact';
  }

  if (opp) {
    if (opp.status === 'Found') return 'Research and qualify — newly found opportunity';
    if (opp.status === 'Outreach Ready') return 'Send outreach — opportunity ready to contact';
    return opp.nextAction || 'Take next step on this opportunity';
  }

  return 'Review and take action';
}

export function buildRecommendedTask(lead: ScoredLead): string {
  const today = new Date().toISOString().split('T')[0];
  const name = lead.businessName;
  const p = lead.prospectRef;
  const intake = lead.intakeRef;
  const opp = lead.opportunityRef;

  if (p) {
    if (!p.outreachAngle && !p.painPoint) return `Research ${name} — Instagram and website quality`;
    if (p.status === 'Outreach Ready' && (p.outreachHistory ?? []).length === 0) return `Send first outreach to ${name}`;
    if (p.status === 'Follow-up Needed' || (p.nextFollowUp && p.nextFollowUp <= today)) return `Follow up with ${name}`;
    return `Review and action ${name}`;
  }
  if (intake) {
    const svc = intake.serviceInterest !== 'Not sure yet' ? ` about ${intake.serviceInterest}` : '';
    if (!intake.linkedProspectId) return `Create prospect for ${name}`;
    return `Follow up with ${name}${svc}`;
  }
  if (opp) return `Research ${name} — ${opp.serviceNeeded || 'opportunity'}`;
  return `Review ${name}`;
}

// ─── Outreach type recommendation ─────────────────────────────────────────────

export function buildRecommendedOutreach(lead: ScoredLead): 'dm' | 'email' | 'followup' | null {
  const p = lead.prospectRef;
  const intake = lead.intakeRef;
  if (p) {
    if ((p.outreachHistory ?? []).length > 0) return 'followup';
    if (p.email) return 'email';
    return 'dm';
  }
  if (intake) {
    if (intake.instagram) return 'dm';
    if (intake.email) return 'email';
    return null;
  }
  return null;
}

// ─── Outreach prompt for priority engine ─────────────────────────────────────

export function buildPriorityOutreachPrompt(lead: ScoredLead, type: 'dm' | 'email' | 'followup'): string {
  const p = lead.prospectRef;
  const intake = lead.intakeRef;
  const proof = `Rio proof: 5.0x blended ROAS ($500 → $2,500), Acme brand film + SMS funnel. Houston-based creative + growth studio.`;

  const leadInfo = [
    `Business: ${lead.businessName}`,
    lead.source ? `Source: ${lead.source}` : '',
    lead.serviceFit ? `Service fit: ${lead.serviceFit}` : '',
    p?.contactName ? `Contact: ${p.contactName}` : intake?.contactName ? `Contact: ${intake.contactName}` : '',
    p?.painPoint ? `Pain: ${p.painPoint}` : (intake?.painPoint && intake.painPoint !== 'Unsure') ? `Pain: ${intake.painPoint}` : '',
    p?.outreachAngle || intake?.offerAngle ? `Opening angle: ${p?.outreachAngle || intake?.offerAngle}` : '',
    intake?.urgency && intake.urgency !== 'Unknown' ? `Urgency: ${intake.urgency}` : '',
  ].filter(Boolean).join('\n');

  const typeMap: Record<string, string> = {
    dm:       `Write a cold Instagram DM — 2 to 4 sentences max. Lead with ONE specific observation about their content or business gap. End with a soft, natural CTA. No guaranteed results. No emoji spam. No numbered bullets.`,
    email:    `Write a cold email. Format: Subject line on its own line, then body. 3–5 sentences: (1) why them specifically, (2) one clear offer angle, (3) simple CTA. Under 120 words. Lead with their problem, not your services.`,
    followup: `Write a short follow-up message — 2 to 3 sentences. Casual-professional tone. Reference the previous contact naturally without guilt. Move forward with a new angle or direct question. Under 60 words.`,
  };

  return `${typeMap[type]}\n\nLead info:\n${leadInfo}\n\n${proof}`;
}

// ─── Unified lead builder — de-duplicated ─────────────────────────────────────

export function getUnifiedScoredLeads(): ScoredLead[] {
  const prospects = getProspects();
  const intakes = getIntakes().filter(x => !x.archived);
  const opportunities = getOpportunities();

  const leads: ScoredLead[] = [];
  const usedIntakeIds = new Set<string>();
  const usedOppIds = new Set<string>();

  // Prospects are primary records — intakes/opps merge into them
  for (const p of prospects) {
    const isInactive = p.status === 'Not Fit' || p.status === 'Lost';
    const { score: rawScore, reasons } = scoreProspect(p);

    const linkedIntake = intakes.find(x => x.linkedProspectId === p.id);
    if (linkedIntake) usedIntakeIds.add(linkedIntake.id);

    const linkedOpp = opportunities.find(x => x.linkedProspectId === p.id);
    if (linkedOpp) usedOppIds.add(linkedOpp.id);

    let finalScore = rawScore;
    if (linkedIntake?.fitScore === 'High') finalScore = Math.min(100, finalScore + 5);

    const hasContactInfo = !!(p.email || p.phone || p.instagram);

    const lead: ScoredLead = {
      id: p.id,
      type: 'prospect',
      businessName: p.businessName,
      source: p.source || 'Manual',
      score: finalScore,
      grade: gradeFromScore(finalScore, isInactive),
      reasons,
      nextAction: '',
      recommendedTask: '',
      recommendedOutreach: null,
      serviceFit: p.serviceFit !== 'Not Sure' ? p.serviceFit : '',
      urgency: '',
      lastContacted: p.lastContacted,
      nextFollowUp: p.nextFollowUp,
      hasContactInfo,
      linkedClientId: p.linkedClientId || undefined,
      prospectRef: p,
      intakeRef: linkedIntake,
      opportunityRef: linkedOpp,
    };
    lead.nextAction = buildNextAction(lead);
    lead.recommendedTask = buildRecommendedTask(lead);
    lead.recommendedOutreach = buildRecommendedOutreach(lead);
    leads.push(lead);
  }

  // Intakes not yet converted to a prospect
  for (const intake of intakes) {
    if (usedIntakeIds.has(intake.id)) continue;
    const { score, reasons } = scoreIntake(intake);
    const hasContactInfo = !!(intake.email || intake.phone || intake.instagram);

    const lead: ScoredLead = {
      id: intake.id,
      type: 'intake',
      businessName: intake.businessName,
      source: intake.source,
      score,
      grade: gradeFromScore(score),
      reasons,
      nextAction: '',
      recommendedTask: '',
      recommendedOutreach: null,
      serviceFit: intake.serviceInterest !== 'Not sure yet' ? intake.serviceInterest : '',
      urgency: intake.urgency !== 'Unknown' ? intake.urgency : '',
      lastContacted: '',
      nextFollowUp: '',
      hasContactInfo,
      linkedProspectId: intake.linkedProspectId,
      intakeRef: intake,
    };
    lead.nextAction = buildNextAction(lead);
    lead.recommendedTask = buildRecommendedTask(lead);
    lead.recommendedOutreach = buildRecommendedOutreach(lead);
    leads.push(lead);
  }

  // Opportunities not linked to any prospect
  for (const opp of opportunities) {
    if (usedOppIds.has(opp.id)) continue;
    if (['Won', 'Lost', 'Not Fit'].includes(opp.status)) continue;

    const { score, reasons } = scoreOpportunity(opp);

    const lead: ScoredLead = {
      id: opp.id,
      type: 'opportunity',
      businessName: opp.business,
      source: opp.source || 'Manual',
      score,
      grade: gradeFromScore(score),
      reasons,
      nextAction: '',
      recommendedTask: '',
      recommendedOutreach: null,
      serviceFit: opp.serviceNeeded || '',
      urgency: opp.urgency,
      lastContacted: '',
      nextFollowUp: '',
      hasContactInfo: false,
      linkedProspectId: opp.linkedProspectId || undefined,
      opportunityRef: opp,
    };
    lead.nextAction = buildNextAction(lead);
    lead.recommendedTask = buildRecommendedTask(lead);
    leads.push(lead);
  }

  return leads.sort((a, b) => b.score - a.score);
}

// ─── Context builder for Jarvis ───────────────────────────────────────────────

export function buildPriorityContext(): string {
  const leads = getUnifiedScoredLeads();
  if (leads.length === 0) return '';

  const today = new Date().toISOString().split('T')[0];
  const hot = leads.filter(l => l.grade === 'Hot');
  const warm = leads.filter(l => l.grade === 'Warm');
  const overdue = leads.filter(l => l.nextFollowUp && l.nextFollowUp < today);
  const noAction = leads.filter(l => !l.nextFollowUp && l.grade !== 'Not Fit');
  const top5 = leads.filter(l => l.grade !== 'Not Fit').slice(0, 5);

  const closestToMoney = leads.find(l =>
    ['Call Booked', 'Proposal Needed', 'Qualified'].includes(l.prospectRef?.status ?? '')
  );

  const lines = [
    `RIO PRIORITY ENGINE: ${leads.length} leads scored | Hot: ${hot.length} | Warm: ${warm.length} | Overdue: ${overdue.length} | No next action: ${noAction.length}`,
  ];

  if (top5.length > 0) {
    lines.push(`Top leads: ${top5.map(l => `${l.businessName} (${l.grade}, score ${l.score})`).join(' | ')}`);
  }

  if (closestToMoney) {
    lines.push(`Closest to close: ${closestToMoney.businessName} — ${closestToMoney.nextAction}`);
  }

  if (overdue.length > 0) {
    lines.push(`Overdue follow-ups: ${overdue.slice(0, 3).map(l => l.businessName).join(', ')}`);
  }

  return lines.join('\n');
}
