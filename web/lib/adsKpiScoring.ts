// KPI color / performance scoring for Ads Analytics
// Returns green/yellow/red/gray based on metric values and spend thresholds.
// Does NOT make hard recommendations on low data.

import type { KpiScore, KpiStatus } from './adsCampaignTypes';

const MIN_SPEND_FOR_SIGNAL = 30;  // below this = gray "limited data"
const MIN_LEADS_FOR_SIGNAL = 3;   // below this = yellow "limited data"

function gray(reason: string): KpiScore {
  return { status: 'gray', label: 'Limited data', reason };
}

export function scoreCpl(
  cpl: number | undefined,
  targetMax: number | undefined,
  leads: number,
  spend: number,
): KpiScore {
  if (!cpl || cpl === 0) return gray('No CPL data');
  if (spend < MIN_SPEND_FOR_SIGNAL) return { status: 'gray', label: `$${cpl.toFixed(2)}`, reason: `Only $${spend.toFixed(0)} spent — need $${MIN_SPEND_FOR_SIGNAL}+ for signal` };
  if (leads < MIN_LEADS_FOR_SIGNAL) return { status: 'yellow', label: `$${cpl.toFixed(2)}`, reason: `Only ${leads} conversion${leads !== 1 ? 's' : ''} — watch before acting` };
  if (!targetMax) return { status: 'yellow', label: `$${cpl.toFixed(2)}`, reason: 'No target CPL set — set a target to score' };
  if (cpl <= targetMax) return { status: 'green', label: `$${cpl.toFixed(2)}`, reason: `In target ($${targetMax.toFixed(2)} max)` };
  if (cpl <= targetMax * 1.4) return { status: 'yellow', label: `$${cpl.toFixed(2)}`, reason: `${Math.round((cpl / targetMax - 1) * 100)}% above target — monitor` };
  return { status: 'red', label: `$${cpl.toFixed(2)}`, reason: `${Math.round((cpl / targetMax - 1) * 100)}% above target — needs action` };
}

export function scoreCtr(ctr: number | undefined, impressions: number): KpiScore {
  if (!ctr || ctr === 0) return gray('No CTR data');
  if (impressions < 1000) return { status: 'gray', label: `${ctr.toFixed(2)}%`, reason: 'Under 1k impressions — limited signal' };
  if (ctr >= 2) return { status: 'green', label: `${ctr.toFixed(2)}%`, reason: 'Strong CTR — hook is working' };
  if (ctr >= 0.8) return { status: 'yellow', label: `${ctr.toFixed(2)}%`, reason: 'Average CTR — acceptable, test new hooks' };
  if (ctr >= 0.5) return { status: 'yellow', label: `${ctr.toFixed(2)}%`, reason: 'Below average — hook needs improvement' };
  return { status: 'red', label: `${ctr.toFixed(2)}%`, reason: 'Weak hook — CTR below 0.5%' };
}

export function scoreCpc(cpc: number | undefined, targetCpc?: number): KpiScore {
  if (!cpc || cpc === 0) return gray('No CPC data');
  const target = targetCpc ?? 2.0;
  if (cpc <= target) return { status: 'green', label: `$${cpc.toFixed(2)}`, reason: `CPC under $${target.toFixed(2)} target` };
  if (cpc <= target * 1.5) return { status: 'yellow', label: `$${cpc.toFixed(2)}`, reason: `CPC elevated — monitor audience/creative` };
  return { status: 'red', label: `$${cpc.toFixed(2)}`, reason: `CPC too high — creative or audience issue` };
}

export function scoreCpm(cpm: number | undefined): KpiScore {
  if (!cpm || cpm === 0) return gray('No CPM data');
  if (cpm <= 12) return { status: 'green', label: `$${cpm.toFixed(2)}`, reason: 'CPM under $12 — healthy delivery' };
  if (cpm <= 20) return { status: 'yellow', label: `$${cpm.toFixed(2)}`, reason: 'CPM elevated — check audience size and creative' };
  return { status: 'red', label: `$${cpm.toFixed(2)}`, reason: 'CPM over $20 — audience too narrow or creative fatigue' };
}

export function scoreRoas(roas: number | undefined, targetRoas?: number, spend?: number): KpiScore {
  if (!roas || roas === 0) return gray('No ROAS data');
  if (spend && spend < MIN_SPEND_FOR_SIGNAL) return { status: 'gray', label: `${roas.toFixed(2)}x`, reason: 'Limited spend — check after $50+' };
  const target = targetRoas ?? 2.0;
  if (roas >= target) return { status: 'green', label: `${roas.toFixed(2)}x`, reason: `ROAS at ${roas.toFixed(2)}x — above ${target.toFixed(2)}x target` };
  if (roas >= target * 0.7) return { status: 'yellow', label: `${roas.toFixed(2)}x`, reason: `ROAS below target — monitor funnel` };
  return { status: 'red', label: `${roas.toFixed(2)}x`, reason: `ROAS too low — ${target.toFixed(2)}x target not met` };
}

export function scoreLpvRatio(clicks: number, lpv: number): KpiScore {
  if (!clicks || clicks === 0) return gray('No click data');
  if (!lpv) return gray('No LP view data');
  const ratio = lpv / clicks;
  if (ratio >= 0.8) return { status: 'green', label: `${Math.round(ratio * 100)}%`, reason: 'Good LP click-through — minimal funnel friction' };
  if (ratio >= 0.5) return { status: 'yellow', label: `${Math.round(ratio * 100)}%`, reason: 'Some landing page friction — check page speed' };
  return { status: 'red', label: `${Math.round(ratio * 100)}%`, reason: `Only ${Math.round(ratio * 100)}% reach the page — fix LP before scaling` };
}

export function kpiStatusColor(status: KpiStatus): string {
  switch (status) {
    case 'green': return 'text-green-400';
    case 'yellow': return 'text-yellow-400';
    case 'red': return 'text-red-400';
    case 'gray': return 'text-slate-600';
  }
}

export function kpiStatusBg(status: KpiStatus): string {
  switch (status) {
    case 'green': return 'bg-green-500/10 border-green-500/20';
    case 'yellow': return 'bg-yellow-500/10 border-yellow-500/20';
    case 'red': return 'bg-red-500/10 border-red-500/20';
    case 'gray': return 'bg-slate-800/40 border-slate-700/30';
  }
}

// Score an entire campaign and return an overall status
export function scoreCampaign(
  spend: number,
  leads: number,
  cpl: number,
  targetCpl?: number,
): { status: KpiStatus; label: string } {
  const s = scoreCpl(cpl || (spend > 0 && leads > 0 ? spend / leads : 0), targetCpl, leads, spend);
  return { status: s.status, label: s.label };
}
