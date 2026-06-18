// Analytics Intake — professional media buyer diagnosis engine
// Applies Meta Ads strategy logic. Prioritizes: spend, leads/SMS signups, CPL, objective,
// optimization event, creative quality, social proof, signup flow, data volume.
// Does NOT overvalue clicks. Leads/CPL matter more than CTR/CPC.

import type { ParsedMetrics, Diagnosis, DiagnosisVerdict, SuggestedTask } from './analyticsTypes';

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function runDiagnosis(m: ParsedMetrics): Diagnosis[] {
  const diagnoses: Diagnosis[] = [];

  const spend = m.spend ?? 0;
  const leads = m.leads ?? m.smsSignups ?? 0;
  const cpl = m.cpl ?? (spend > 0 && leads > 0 ? spend / leads : undefined);
  const targetCpl = m.targetCpl;
  const targetCplMax = m.targetCplMax ?? targetCpl;
  const objective = (m.objective ?? '').toLowerCase();
  const freq = m.frequency;
  const ctr = m.ctr;
  const lp = m.landingPageViews;
  const clicks = m.linkClicks;
  const purchases = m.purchases ?? 0;

  // ── 1. Budget too low for signal ──
  if (spend > 0 && spend < 20) {
    diagnoses.push({
      verdict: 'budget-too-low',
      label: 'Budget too low for signal',
      reasoning: `Only $${spend.toFixed(2)} spent. Meta needs at least $20–$50 before the algorithm has enough signal. Do not make optimization decisions yet.`,
      priority: 'monitor',
      confidence: 'high',
    });
    return diagnoses;
  }

  // ── 2. Insufficient data ──
  const hasConversions = leads > 0 || purchases > 0;
  if (spend < 50 && !hasConversions) {
    diagnoses.push({
      verdict: 'insufficient-data',
      label: 'Insufficient data — hold',
      reasoning: `$${spend.toFixed(2)} spend with no conversions yet. Need $50–$100 minimum with at least 3–5 conversions before drawing conclusions. Hold and revisit in 24–48h.`,
      priority: 'monitor',
      confidence: 'high',
    });
    return diagnoses;
  }

  // ── 3. Wrong objective detection ──
  if ((objective.includes('engagement') || objective.includes('traffic')) && (targetCpl || m.smsSignups !== undefined)) {
    diagnoses.push({
      verdict: 'wrong-objective',
      label: 'Objective mismatch — likely wrong campaign type',
      reasoning: `Campaign is running ${m.objective ?? 'Engagement/Traffic'} but the goal appears to be leads/SMS signups. Engagement campaigns build social proof but will NOT efficiently drive signups. Test a Leads or Traffic campaign pointed at your Postscript signup URL.`,
      priority: 'cut',
      confidence: 'high',
    });
  }

  // ── 4. CPL vs target — scale/hold/cut ──
  if (cpl !== undefined && (targetCpl || targetCplMax)) {
    const target = targetCplMax ?? targetCpl!;
    if (cpl <= target && leads >= 10) {
      diagnoses.push({
        verdict: 'scale',
        label: 'CPL within target — scale',
        reasoning: `CPL is $${cpl.toFixed(2)} vs. target $${target.toFixed(2)} or less. With ${leads} conversions, there's enough signal. Increase budget 10–15% and monitor CPL over 24h.`,
        priority: 'scale',
        confidence: leads >= 20 ? 'high' : 'medium',
      });
    } else if (cpl <= target && leads >= 3) {
      diagnoses.push({
        verdict: 'scale-cautiously',
        label: 'CPL within target — scale cautiously',
        reasoning: `CPL is $${cpl.toFixed(2)} (target: $${target.toFixed(2)}). Only ${leads} conversions — data is limited. Consider a small 10% budget increase and revisit after 24h and 5+ more conversions.`,
        priority: 'scale',
        confidence: 'medium',
      });
    } else if (cpl > target && cpl <= target * 1.5) {
      diagnoses.push({
        verdict: 'hold',
        label: 'CPL slightly above target — hold and monitor',
        reasoning: `CPL is $${cpl.toFixed(2)} vs. target $${target.toFixed(2)} — elevated but not catastrophic. Hold spend, do not scale yet. Check creative, audience, and signup flow. Reassess in 24h.`,
        priority: 'hold',
        confidence: 'medium',
      });
    } else if (cpl > target * 1.5) {
      diagnoses.push({
        verdict: 'cut',
        label: 'CPL too high — cut or restructure',
        reasoning: `CPL is $${cpl.toFixed(2)} — ${((cpl / target - 1) * 100).toFixed(0)}% above target. Creative, audience, or funnel is broken. Pause this and test a new creative + signup flow before spending more.`,
        priority: 'cut',
        confidence: leads >= 5 ? 'high' : 'medium',
      });
    }
  } else if (spend >= 50 && !hasConversions) {
    diagnoses.push({
      verdict: 'needs-24h-check',
      label: 'Spend without conversions — check funnel',
      reasoning: `$${spend.toFixed(2)} spent with 0 conversions. Either the funnel is broken (tracking issue, landing page down, SMS signup not working) or the creative is not compelling. Verify tracking pixel, check the signup page, and review creative click-through.`,
      priority: 'hold',
      confidence: 'medium',
    });
  } else if (!cpl && spend > 0 && leads > 0) {
    // Has conversions but no target — just report what we have
    const calcCpl = spend / leads;
    diagnoses.push({
      verdict: 'needs-24h-check',
      label: `CPL: $${calcCpl.toFixed(2)} — no target set`,
      reasoning: `Calculated CPL is $${calcCpl.toFixed(2)} from $${spend.toFixed(2)} spend and ${leads} conversions. Set a target CPL to get a scale/hold/cut recommendation.`,
      priority: 'monitor',
      confidence: 'medium',
    });
  }

  // ── 5. Creative fatigue ──
  if (freq && freq > 3) {
    diagnoses.push({
      verdict: 'creative-fatigue',
      label: `Creative fatigue — frequency ${freq.toFixed(1)}x`,
      reasoning: `Frequency is ${freq.toFixed(1)}. Above 3 means the same people are seeing the same ad repeatedly. CPL typically rises as frequency climbs. Refresh creative immediately or expand the audience.`,
      priority: 'hold',
      confidence: 'high',
    });
  }

  // ── 6. Weak hook (CTR) ──
  if (ctr !== undefined && ctr < 0.5 && (m.impressions ?? 0) > 1000) {
    diagnoses.push({
      verdict: 'weak-hook',
      label: `Weak hook — CTR ${ctr.toFixed(2)}%`,
      reasoning: `CTR of ${ctr.toFixed(2)}% is below the 0.5–1% minimum for Meta. The first 2–3 seconds of the creative are not compelling enough. The offer may be right, but the hook is not stopping the scroll. Test a new hook or format (UGC, social proof, direct CTA).`,
      priority: 'hold',
      confidence: ctr < 0.3 ? 'high' : 'medium',
    });
  }

  // ── 7. Landing page / funnel friction ──
  if (clicks && lp && clicks > 0) {
    const lpRatio = lp / clicks;
    if (lpRatio < 0.5) {
      diagnoses.push({
        verdict: 'landing-page-friction',
        label: `Landing page friction — only ${Math.round(lpRatio * 100)}% reach the page`,
        reasoning: `${clicks} link clicks but only ${lp} landing page views (${Math.round(lpRatio * 100)}%). Massive drop-off between click and page load. Check: page speed, broken URL, mobile rendering, redirect issues. Fix this before scaling.`,
        priority: 'hold',
        confidence: 'high',
      });
    }
  }

  // ── 8. SMS signup friction ──
  if (leads > 0 && m.smsSignups !== undefined && m.smsSignups === 0) {
    diagnoses.push({
      verdict: 'sms-signup-friction',
      label: 'SMS signup friction — leads not converting',
      reasoning: `${leads} leads came through but 0 SMS signups recorded. The lead form may be capturing contact info but not triggering Postscript enrollment. Check the webhook, Postscript flow, and opt-in confirmation step.`,
      priority: 'hold',
      confidence: 'high',
    });
  }

  // ── 9. Social proof strong (positive signal) ──
  const totalEngagement = (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0) + (m.saves ?? 0);
  if (totalEngagement > 50 && (m.impressions ?? 0) > 0) {
    const engRate = (totalEngagement / (m.impressions ?? 1)) * 100;
    if (engRate > 2 || totalEngagement > 200) {
      diagnoses.push({
        verdict: 'social-proof-strong',
        label: 'Strong social proof on this creative',
        reasoning: `${totalEngagement.toLocaleString()} total engagements (${engRate.toFixed(1)}% rate). This creative is resonating. Preserve likes/comments — do not duplicate or reset the post. Use this as social proof in future campaigns.`,
        priority: 'hold',
        confidence: 'medium',
      });
    }
  }

  // ── 10. Insufficient data (fallback — caught conversions but low volume) ──
  if (diagnoses.length === 0 && leads < 3 && spend < 100) {
    diagnoses.push({
      verdict: 'insufficient-data',
      label: 'Not enough data for a verdict',
      reasoning: `Only ${leads} conversions and $${spend.toFixed(2)} spent. Give the campaign 24–48 more hours and $50–$100 more spend before optimizing. Do not touch budgets, bids, or creatives during the learning phase.`,
      priority: 'monitor',
      confidence: 'low',
    });
  }

  return diagnoses;
}

export function buildSuggestedTasks(m: ParsedMetrics, diagnoses: Diagnosis[]): SuggestedTask[] {
  const tasks: SuggestedTask[] = [];
  const verdicts = diagnoses.map(d => d.verdict);
  const campaignLabel = m.campaignName ? `"${m.campaignName.slice(0, 40)}"` : 'this campaign';

  const add = (text: string, section: SuggestedTask['section'], selected = true) =>
    tasks.push({ id: uid(), text, section, selected });

  // Always suggest result check
  add(`Check ${campaignLabel} again in 24 hours`, 'ads');

  // Scale
  if (verdicts.includes('scale') || verdicts.includes('scale-cautiously')) {
    add(`Scale ${campaignLabel} budget 10–15% if CPL holds at check-in`, 'ads');
  }

  // Cut / wrong objective
  if (verdicts.includes('cut')) {
    add(`Pause ${campaignLabel} — CPL too high`, 'ads');
    add('Test new creative or new audience before relaunching', 'creative');
  }
  if (verdicts.includes('wrong-objective')) {
    add('Launch new Leads or Traffic campaign pointed at Postscript signup URL', 'ads');
    add('Keep Engagement campaign only for social proof accumulation, not signups', 'ads');
  }

  // Creative fatigue
  if (verdicts.includes('creative-fatigue')) {
    add('Replace current creative — frequency too high', 'creative', true);
    add('Draft 2–3 new ad variations (UGC, social proof post, direct offer)', 'creative');
  }

  // Weak hook
  if (verdicts.includes('weak-hook')) {
    add('Test new hook — first 2–3 seconds need to stop the scroll', 'creative', true);
    add('Try UGC-style or social proof format to improve CTR', 'creative');
  }

  // Landing page friction
  if (verdicts.includes('landing-page-friction')) {
    add('Audit landing page for load speed, mobile rendering, and broken elements', 'ads');
    add('Verify signup link is correct and functional', 'ads');
  }

  // SMS signup friction
  if (verdicts.includes('sms-signup-friction')) {
    add('Verify Postscript SMS signup flow — test the full opt-in path', 'ads', true);
    add('Check Postscript/webhook connection and lead form integration', 'ads');
  }

  // Needs 24h check or hold
  if (verdicts.includes('needs-24h-check') || verdicts.includes('hold') || verdicts.includes('insufficient-data')) {
    add(`Hold ${campaignLabel} — do not change budget or creative until more data`, 'ads');
  }

  // Always: screenshot + client update
  add('Screenshot results and save to client record', 'clients', false);
  add('Write client update message', 'clients', false);

  return tasks;
}

export function generateLocalClientUpdate(m: ParsedMetrics, diagnoses: Diagnosis[], clientName?: string): string {
  const name = clientName ?? 'the client';
  const primary = diagnoses[0];
  const campaignLabel = m.campaignName ? `"${m.campaignName}"` : 'your campaign';
  const spend = m.spend ? `$${m.spend.toFixed(2)}` : 'some spend';
  const leads = m.leads ?? m.smsSignups ?? 0;
  const cpl = m.cpl ?? (m.spend && leads > 0 ? m.spend / leads : undefined);

  const lines: string[] = [];

  lines.push(`Quick update on ${campaignLabel}:`);
  lines.push('');

  // What happened
  if (m.spend && leads > 0) {
    lines.push(`We've spent ${spend} and generated ${leads} ${m.smsSignups !== undefined ? 'SMS signups' : 'leads'}.${cpl ? ` Cost per ${m.smsSignups !== undefined ? 'subscriber' : 'lead'} is sitting at $${cpl.toFixed(2)}.` : ''}`);
  } else if (m.spend) {
    lines.push(`We've spent ${spend} so far.`);
  }

  // What it means
  if (primary) {
    if (primary.verdict === 'scale' || primary.verdict === 'scale-cautiously') {
      lines.push(`Numbers are looking good — CPL is in range. We're on track.`);
    } else if (primary.verdict === 'hold') {
      lines.push(`CPL is slightly elevated so we're holding spend while we monitor performance.`);
    } else if (primary.verdict === 'cut') {
      lines.push(`CPL is higher than target, so we're pausing to adjust before spending more.`);
    } else if (primary.verdict === 'creative-fatigue') {
      lines.push(`The creative is showing fatigue (frequency too high). We're refreshing the ad.`);
    } else if (primary.verdict === 'insufficient-data') {
      lines.push(`Still in early data collection — it's too soon to optimize. Giving it more time.`);
    } else if (primary.verdict === 'wrong-objective') {
      lines.push(`The current campaign objective isn't optimized for signups. We'll test a more targeted campaign type.`);
    }
  }

  // What we're doing next
  const scaleDiag = diagnoses.find(d => d.verdict === 'scale' || d.verdict === 'scale-cautiously');
  const cutDiag = diagnoses.find(d => d.verdict === 'cut');

  lines.push('');
  lines.push('Next steps:');
  if (scaleDiag) {
    lines.push('→ Scaling budget 10–15% to keep momentum.');
  } else if (cutDiag) {
    lines.push('→ Pausing this and testing fresh creative.');
  } else {
    lines.push('→ Monitoring for another 24 hours before making changes.');
  }

  // What we're watching
  const watching: string[] = [];
  if (cpl) watching.push('CPL');
  if (m.frequency) watching.push('frequency');
  if (watching.length > 0) {
    lines.push(`→ Watching: ${watching.join(', ')}.`);
  }

  return lines.join('\n');
}
