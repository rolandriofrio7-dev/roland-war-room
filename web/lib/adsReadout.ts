// Ads Readout — single source of truth for "current" campaign metrics.
//
// The latest NON-EXCLUDED snapshot in war-room-ads-updates-v1 drives current
// campaign truth. Stored campaign fields (war-room-ads-v1) are used as truth
// ONLY when no snapshot exists at all. When a snapshot exists but is missing
// a field, that field is MISSING — never silently filled from stored values.
//
// Every metric carries an explicit state:
//   known          — present on the latest included snapshot, or derivable
//                    from known snapshot fields, or external (Postscript)
//   missing        — latest snapshot does not contain it and it can't be derived
//   not-applicable — not relevant to this campaign's objective / data setup
//   stale-fallback — an older stored value exists; kept ONLY for labeled
//                    historical display, never shown as current truth
//
// ── AGENT BOUNDARY ────────────────────────────────────────────────────────────
// Jarvis, Brain Room, Learning Loop, and any future Agents must NOT read the
// campaign metric fields on war-room-ads-v1 directly. Always go through:
//   getCurrentCampaignReadout()  — one campaign's current truth (with states)
//   getAllCampaignReadouts()     — every campaign's current truth
//   knownValue(readout, key)     — number | null, null unless state is 'known'
//   readoutAgentSummary(readout) — plain-language known/missing explanation
//   deriveCreativeMetricsFromLatestSnapshot() — creative-level current truth
// Agents may PROPOSE actions from these readouts but must never auto-write.
// All writes stay behind explicit user approval flows. Stored campaign fields
// are never auto-synced from snapshots — only the user's explicit
// "Sync stored fields" action may write them, and only with known values.
// ──────────────────────────────────────────────────────────────────────────────
//
// Pure module: no React, no hooks. Safe to import from lib/ and components/.

import type { AdCampaign } from './types';
import type { MetricUpdate, Creative, AdSet, ParsedCsvRow } from './adsCampaignTypes';

const ADS_KEY = 'war-room-ads-v1';
const STRUCTURE_KEY = 'war-room-ads-structure-v1';
const UPDATES_KEY = 'war-room-ads-updates-v1';

// ── Safe localStorage readers ─────────────────────────────────────────────────

function readLS<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}

export function readAdsCampaigns(): AdCampaign[] {
  const raw = readLS<AdCampaign[]>(ADS_KEY, []);
  return Array.isArray(raw) ? raw : [];
}

export function readAdsUpdates(): MetricUpdate[] {
  const raw = readLS<MetricUpdate[]>(UPDATES_KEY, []);
  return Array.isArray(raw) ? raw : [];
}

export function readAdsStructure(): { adSets: AdSet[]; creatives: Creative[] } {
  const raw = readLS<{ adSets?: AdSet[]; creatives?: Creative[] }>(STRUCTURE_KEY, {});
  return {
    adSets: Array.isArray(raw.adSets) ? raw.adSets : [],
    creatives: Array.isArray(raw.creatives) ? raw.creatives : [],
  };
}

// ── Snapshot selection ────────────────────────────────────────────────────────

/** All non-excluded snapshots for a campaign, newest first. */
export function getIncludedAdsSnapshots(campaignId: string, updates?: MetricUpdate[]): MetricUpdate[] {
  const all = updates ?? readAdsUpdates();
  return all
    .filter(u => u.campaignId === campaignId && !u.ignored)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/** Latest non-excluded snapshot — the one that drives current dashboard truth. */
export function getLatestIncludedAdsSnapshot(campaignId: string, updates?: MetricUpdate[]): MetricUpdate | null {
  return getIncludedAdsSnapshots(campaignId, updates)[0] ?? null;
}

/** Previous non-excluded snapshot (comparison truth). */
export function getPreviousIncludedAdsSnapshot(campaignId: string, updates?: MetricUpdate[]): MetricUpdate | null {
  return getIncludedAdsSnapshots(campaignId, updates)[1] ?? null;
}

// ── Canonical metric schema (Part A) ──────────────────────────────────────────

export type MetricKey =
  | 'spend' | 'leads' | 'purchases' | 'clicks' | 'impressions' | 'lpViews'
  | 'cpc' | 'cpm' | 'ctr' | 'cpl' | 'costPerPurchase' | 'revenue'
  | 'postscriptSignups' | 'costPerPostscriptSignup';

export const METRIC_KEYS: MetricKey[] = [
  'spend', 'leads', 'purchases', 'clicks', 'impressions', 'lpViews',
  'cpc', 'cpm', 'ctr', 'cpl', 'costPerPurchase', 'revenue',
  'postscriptSignups', 'costPerPostscriptSignup',
];

export const METRIC_LABELS: Record<MetricKey, string> = {
  spend: 'Spend', leads: 'Meta leads', purchases: 'Purchases', clicks: 'Clicks',
  impressions: 'Impressions', lpViews: 'LP views', cpc: 'CPC', cpm: 'CPM',
  ctr: 'CTR', cpl: 'CPL', costPerPurchase: 'Cost/Purchase', revenue: 'Revenue',
  postscriptSignups: 'SMS signups', costPerPostscriptSignup: 'Cost/SMS signup',
};

export type MetricState = 'known' | 'missing' | 'not-applicable' | 'stale-fallback';
export type MetricSource = 'latest-snapshot' | 'derived' | 'stored-fallback' | 'external' | 'none';

export interface MetricReading {
  key: MetricKey;
  /** Numeric value for 'known' and 'stale-fallback' states; null otherwise.
   *  A 'stale-fallback' value must only ever render with a historical label. */
  value: number | null;
  state: MetricState;
  source: MetricSource;
}

export type DisplayObjective = 'leads' | 'purchases' | 'smsSignups' | 'traffic' | 'unknown';

export interface CampaignReadout {
  campaignId: string;
  campaignName: string;
  clientName: string;
  /** Where current truth comes from overall. */
  source: 'snapshot' | 'manual-fallback' | 'none';
  snapshotId?: string;
  snapshotDate?: string;
  snapshotSourceType?: MetricUpdate['sourceType'];
  reportingWindowLabel?: string;
  /** What readout the collapsed card should lead with. */
  displayObjective: DisplayObjective;
  metrics: Record<MetricKey, MetricReading>;
  /** Keys the latest snapshot doesn't carry (and can't derive). */
  missingFromSnapshot: MetricKey[];
  /** Keys where stored fields hold an older value the snapshot is missing —
   *  NOT current truth, NOT sync-eligible (syncing would overwrite with blanks). */
  staleStoredFields: MetricKey[];
  /** Keys where stored fields disagree with KNOWN snapshot values — sync-eligible. */
  conflictingStoredFields: MetricKey[];
  // Qualitative pass-through from the campaign record
  recommendation: AdCampaign['recommendation'];
  dataQuality: AdCampaign['dataQuality'];
  diagnosis: string;
  externalTrackedConversions?: number;
  externalSourceName?: string;
  trackingCaveat?: string;
}

function round2(n: number): number { return +n.toFixed(2); }

/** The only safe way to read a number off a readout: null unless known. */
export function knownValue(r: CampaignReadout, key: MetricKey): number | null {
  const m = r.metrics[key];
  return m && m.state === 'known' ? m.value : null;
}

/** Historical stored value (labeled fallback display only); null if none. */
export function staleValue(r: CampaignReadout, key: MetricKey): number | null {
  const m = r.metrics[key];
  return m && m.state === 'stale-fallback' ? m.value : null;
}

// Stored campaign field per metric key (0 = treated as absent for fallback purposes)
function storedField(c: AdCampaign, key: MetricKey): number | undefined {
  const map: Partial<Record<MetricKey, number | undefined>> = {
    spend: c.spend, leads: c.leads, purchases: c.purchases, clicks: c.linkClicks,
    impressions: c.impressions, lpViews: c.landingPageViews, cpc: c.cpc, cpm: c.cpm,
    ctr: c.ctr, cpl: c.costPerResult, revenue: c.revenue,
    costPerPurchase: c.spend > 0 && c.purchases > 0 ? round2(c.spend / c.purchases) : undefined,
  };
  const v = map[key];
  return v !== undefined && v > 0 ? v : undefined;
}

// Snapshot field per metric key (undefined = not in this snapshot)
function snapshotField(s: MetricUpdate, key: MetricKey): number | undefined {
  switch (key) {
    case 'spend': return s.spend;
    case 'leads': return s.leads;
    case 'purchases': return s.purchases;
    case 'clicks': return s.clicks;
    case 'impressions': return s.impressions;
    case 'lpViews': return s.landingPageViews;
    case 'cpc': return s.cpc;
    case 'cpm': return s.cpm;
    case 'ctr': return s.ctr;
    case 'cpl': return s.cpl;
    case 'revenue': return s.revenue;
    case 'postscriptSignups': return s.postscriptSignups;
    default: return undefined;
  }
}

// Metrics that only make sense for certain objectives (when no data exists anywhere)
function isApplicable(key: MetricKey, objective: AdCampaign['objective'], hasExternal: boolean): boolean {
  if (key === 'postscriptSignups' || key === 'costPerPostscriptSignup') return hasExternal;
  if (key === 'purchases' || key === 'costPerPurchase' || key === 'revenue') return objective === 'Sales';
  if (key === 'leads' || key === 'cpl') return objective === 'Leads';
  return true; // delivery metrics apply everywhere
}

/**
 * Build the canonical readout for one campaign (Part A).
 * Latest non-excluded snapshot wins. Stored fields are truth only when no
 * snapshot exists. Missing snapshot fields are NEVER filled from stored values
 * — they surface as 'missing', with the stored value kept as 'stale-fallback'.
 */
export function getCurrentCampaignReadout(
  campaign: AdCampaign,
  updates?: MetricUpdate[],
): CampaignReadout {
  const snap = getLatestIncludedAdsSnapshot(campaign.id, updates);
  const hasExternal = !!campaign.externalSourceName || (campaign.externalTrackedConversions ?? 0) > 0 || (snap?.postscriptSignups ?? 0) > 0;

  const metrics = {} as Record<MetricKey, MetricReading>;
  const missingFromSnapshot: MetricKey[] = [];
  const staleStoredFields: MetricKey[] = [];
  const conflictingStoredFields: MetricKey[] = [];

  const set = (key: MetricKey, value: number | null, state: MetricState, source: MetricSource) => {
    metrics[key] = { key, value, state, source };
  };

  // External Postscript/SMS data lives on the campaign record (or snapshot if present)
  const psFromSnap = snap?.postscriptSignups;
  const psExternal = campaign.externalTrackedConversions;
  const postscript = psFromSnap ?? (psExternal && psExternal > 0 ? psExternal : undefined);

  if (snap) {
    // Pass 1 — direct snapshot fields
    const direct: Partial<Record<MetricKey, number>> = {};
    for (const key of METRIC_KEYS) {
      const v = snapshotField(snap, key);
      if (v !== undefined) direct[key] = v;
    }

    // Pass 2 — derive rates strictly from KNOWN snapshot fields (never stored)
    const d = direct;
    if (d.cpl === undefined && d.spend !== undefined && d.leads !== undefined && d.leads > 0) d.cpl = round2(d.spend / d.leads);
    if (d.cpc === undefined && d.spend !== undefined && d.clicks !== undefined && d.clicks > 0) d.cpc = round2(d.spend / d.clicks);
    if (d.cpm === undefined && d.spend !== undefined && d.impressions !== undefined && d.impressions > 0) d.cpm = round2((d.spend / d.impressions) * 1000);
    if (d.ctr === undefined && d.clicks !== undefined && d.impressions !== undefined && d.impressions > 0) d.ctr = round2((d.clicks / d.impressions) * 100);
    if (d.costPerPurchase === undefined && d.spend !== undefined && d.purchases !== undefined && d.purchases > 0) d.costPerPurchase = round2(d.spend / d.purchases);
    if (postscript !== undefined) {
      d.postscriptSignups = postscript;
      if (d.spend !== undefined && postscript > 0) d.costPerPostscriptSignup = round2(d.spend / postscript);
    }

    const directKeys = new Set(Object.keys(direct).filter(k => snapshotField(snap, k as MetricKey) !== undefined));

    for (const key of METRIC_KEYS) {
      const v = d[key];
      if (v !== undefined) {
        const source: MetricSource =
          key === 'postscriptSignups' && psFromSnap === undefined ? 'external'
          : key === 'costPerPostscriptSignup' ? 'derived'
          : directKeys.has(key) ? 'latest-snapshot' : 'derived';
        set(key, v, 'known', source);
        // Conflict check: stored field exists and visibly disagrees with known truth
        const stored = storedField(campaign, key);
        if (stored !== undefined && Math.abs(stored - v) > 0.011) conflictingStoredFields.push(key);
      } else if (!isApplicable(key, campaign.objective, hasExternal)) {
        set(key, null, 'not-applicable', 'none');
      } else {
        const stored = storedField(campaign, key);
        if (stored !== undefined) {
          // Older stored value exists but the snapshot is missing this field:
          // keep it ONLY as labeled historical fallback — never current truth.
          set(key, stored, 'stale-fallback', 'stored-fallback');
          staleStoredFields.push(key);
        } else {
          set(key, null, 'missing', 'none');
        }
        missingFromSnapshot.push(key);
      }
    }
  } else {
    // No snapshot at all — stored fields are the only truth available
    for (const key of METRIC_KEYS) {
      if (key === 'postscriptSignups' || key === 'costPerPostscriptSignup') continue;
      const stored = storedField(campaign, key);
      if (stored !== undefined) set(key, stored, 'known', 'stored-fallback');
      else if (!isApplicable(key, campaign.objective, hasExternal)) set(key, null, 'not-applicable', 'none');
      else set(key, null, 'missing', 'none');
    }
    if (postscript !== undefined) {
      set('postscriptSignups', postscript, 'known', 'external');
      const sp = storedField(campaign, 'spend');
      if (sp !== undefined && postscript > 0) set('costPerPostscriptSignup', round2(sp / postscript), 'known', 'derived');
      else set('costPerPostscriptSignup', null, 'missing', 'none');
    } else {
      set('postscriptSignups', null, hasExternal ? 'missing' : 'not-applicable', 'none');
      set('costPerPostscriptSignup', null, hasExternal ? 'missing' : 'not-applicable', 'none');
    }
  }

  // Display objective (Part A.5): what the collapsed card should lead with
  const leadsKnown = metrics.leads?.state === 'known';
  const psKnown = metrics.postscriptSignups?.state === 'known';
  let displayObjective: DisplayObjective;
  switch (campaign.objective) {
    case 'Sales': displayObjective = 'purchases'; break;
    case 'Leads': displayObjective = leadsKnown ? 'leads' : psKnown ? 'smsSignups' : 'leads'; break;
    case 'Traffic': displayObjective = 'traffic'; break;
    default: displayObjective = psKnown ? 'smsSignups' : 'unknown';
  }

  return {
    campaignId: campaign.id,
    campaignName: campaign.campaignName,
    clientName: campaign.clientName,
    source: snap ? 'snapshot' : (METRIC_KEYS.some(k => metrics[k]?.state === 'known') ? 'manual-fallback' : 'none'),
    snapshotId: snap?.id,
    snapshotDate: snap?.createdAt,
    snapshotSourceType: snap?.sourceType,
    reportingWindowLabel: snap?.reportingWindowLabel,
    displayObjective,
    metrics,
    missingFromSnapshot,
    staleStoredFields,
    conflictingStoredFields,
    recommendation: campaign.recommendation,
    dataQuality: campaign.dataQuality,
    diagnosis: campaign.diagnosis,
    externalTrackedConversions: campaign.externalTrackedConversions,
    externalSourceName: campaign.externalSourceName,
    trackingCaveat: campaign.trackingCaveat,
  };
}

/** Readouts for every campaign — reads localStorage directly (Jarvis/Brain/Agents path). */
export function getAllCampaignReadouts(): CampaignReadout[] {
  const updates = readAdsUpdates();
  return readAdsCampaigns().map(c => getCurrentCampaignReadout(c, updates));
}

/** Find one campaign readout by campaign or client name fragment (e.g. "acme"). */
export function findCampaignReadout(query: string): CampaignReadout | null {
  const q = query.toLowerCase();
  return getAllCampaignReadouts().find(r =>
    r.campaignName?.toLowerCase().includes(q) || r.clientName?.toLowerCase().includes(q)
  ) ?? null;
}

// ── Agent/Jarvis plain-language summary (Part F) ─────────────────────────────

/**
 * One or two sentences explaining what the latest snapshot knows and what is
 * missing — so Jarvis/agents never present blanks or stale values as truth.
 */
export function readoutAgentSummary(r: CampaignReadout): string {
  if (r.source === 'none') return 'No metric data yet — no snapshot and no stored fields.';
  if (r.source === 'manual-fallback') return 'No snapshot yet — numbers come from manually stored campaign fields.';

  const importantKnown = (['spend', 'leads', 'clicks', 'lpViews', 'purchases', 'postscriptSignups'] as MetricKey[])
    .filter(k => r.metrics[k]?.state === 'known');
  const importantMissing = (['leads', 'purchases', 'impressions'] as MetricKey[])
    .filter(k => isImportantForObjective(k, r) && (r.metrics[k]?.state === 'missing' || r.metrics[k]?.state === 'stale-fallback'));

  const knownLabels = importantKnown.map(k => METRIC_LABELS[k]);
  const parts: string[] = [];
  if (knownLabels.length > 0) parts.push(`Latest snapshot has ${listJoin(knownLabels)}`);

  const leadsState = r.metrics.leads?.state;
  if (leadsState === 'missing' || leadsState === 'stale-fallback') {
    parts.push('but Meta leads are missing, so CPL is unknown for this snapshot');
  } else if (importantMissing.length > 0) {
    parts.push(`but ${listJoin(importantMissing.map(k => METRIC_LABELS[k]))} ${importantMissing.length === 1 ? 'is' : 'are'} missing from it`);
  }
  let out = parts.join(', ') + '.';
  const staleLeads = staleValue(r, 'leads');
  const staleCpl = staleValue(r, 'cpl');
  if (staleLeads !== null || staleCpl !== null) {
    out += ` Stored historical values (${[staleLeads !== null ? `${staleLeads} leads` : null, staleCpl !== null ? `$${staleCpl.toFixed(2)} CPL` : null].filter(Boolean).join(' · ')}) are older and NOT current truth.`;
  }
  return out;
}

function isImportantForObjective(key: MetricKey, r: CampaignReadout): boolean {
  if (key === 'leads') return r.displayObjective === 'leads' || r.displayObjective === 'smsSignups';
  if (key === 'purchases') return r.displayObjective === 'purchases';
  return false;
}

function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

// ── Explicit sync support (Part D) — user-approved writes only ───────────────

type SnapshotMetricFields = Pick<MetricUpdate,
  'spend' | 'leads' | 'cpl' | 'clicks' | 'landingPageViews' | 'impressions' | 'ctr' | 'cpc' | 'cpm' | 'purchases' | 'revenue'>;

/**
 * Undefined-preserving: returns ONLY the fields the snapshot actually carries
 * (or that are derivable from carried fields). Used by the explicit
 * "Sync stored fields" action — missing fields are never written, so a sync
 * can never overwrite stored values with blanks or zeros.
 */
export function deriveDefinedSnapshotMetrics(snap: SnapshotMetricFields): Partial<SnapshotMetricFields> {
  const { spend, leads, clicks, impressions } = snap;
  return {
    spend,
    leads,
    cpl: snap.cpl ?? (spend && leads ? round2(spend / leads) : undefined),
    clicks,
    landingPageViews: snap.landingPageViews,
    impressions,
    ctr: snap.ctr ?? (impressions && clicks ? round2((clicks / impressions) * 100) : undefined),
    cpc: snap.cpc ?? (spend && clicks ? round2(spend / clicks) : undefined),
    cpm: snap.cpm ?? (spend && impressions ? round2((spend / impressions) * 1000) : undefined),
    purchases: snap.purchases,
    revenue: snap.revenue,
  };
}

// ── Creative readout ──────────────────────────────────────────────────────────

export interface CreativeReadout {
  /** Structure-store creative id when matched; otherwise a name-derived key. */
  id: string;
  name: string;
  status: string;
  spend: number;
  leads: number;
  cpl: number;
  clicks: number;
  landingPageViews: number;
  impressions: number;
  ctr: number;
  cpc: number;
  cpm: number;
  notes: string;
  /** 'snapshot' = from latest non-excluded snapshot rows; 'structure' = structure store value. */
  source: 'snapshot' | 'structure';
  /** Fields the snapshot row did not contain (0 in the numbers above = unknown). */
  missingFields: string[];
}

function creativeStatusFromRow(raw?: string): string {
  const s = (raw ?? '').toLowerCase();
  if (s.includes('active') && !s.includes('inactive')) return 'active';
  if (s.includes('inactive') || s.includes('paused')) return 'paused';
  if (s.includes('archived')) return 'archived';
  if (s.includes('winner')) return 'winner';
  if (s.includes('loser')) return 'loser';
  return 'testing';
}

/** Latest non-excluded snapshot that carries creative-level rows. */
export function getLatestCreativeSnapshot(campaignId: string, updates?: MetricUpdate[]): MetricUpdate | null {
  return getIncludedAdsSnapshots(campaignId, updates)
    .find(u => (u.parsedRows ?? []).some(r => typeof r.creative === 'string' && (r.creative as string).trim().length > 0)) ?? null;
}

/**
 * Creative metrics derived from the latest non-excluded snapshot's creative
 * rows. Structure-store creatives fill in anything the snapshot doesn't cover,
 * so excluding/deleting a snapshot rolls creative truth back with it.
 */
export function deriveCreativeMetricsFromLatestSnapshot(
  campaignId: string,
  creatives?: Creative[],
  updates?: MetricUpdate[],
): { creatives: CreativeReadout[]; fromSnapshot: MetricUpdate | null } {
  const structureCreatives = creatives ?? readAdsStructure().creatives.filter(c => c.campaignId === campaignId);
  const snap = getLatestCreativeSnapshot(campaignId, updates);

  const fromStructure = (c: Creative): CreativeReadout => ({
    id: c.id, name: c.name, status: c.status,
    spend: c.spend, leads: c.leads,
    cpl: c.cpl || (c.spend > 0 && c.leads > 0 ? round2(c.spend / c.leads) : 0),
    clicks: c.clicks, landingPageViews: c.landingPageViews,
    impressions: c.impressions, ctr: c.ctr, cpc: c.cpc, cpm: c.cpm,
    notes: c.notes, source: 'structure', missingFields: [],
  });

  if (!snap) {
    return { creatives: structureCreatives.map(fromStructure), fromSnapshot: null };
  }

  const rows = (snap.parsedRows ?? []).filter(
    (r): r is ParsedCsvRow & { creative: string } => typeof r.creative === 'string' && r.creative.trim().length > 0
  );

  const byName = new Map<string, Creative>();
  structureCreatives.forEach(c => byName.set(c.name.toLowerCase(), c));

  const seen = new Set<string>();
  const out: CreativeReadout[] = rows.map(r => {
    const name = r.creative.trim();
    const match = byName.get(name.toLowerCase());
    if (match) seen.add(match.id);
    const spend = (r.spend as number) ?? 0;
    const leads = (r.leads as number) ?? 0;
    const clicks = (r.clicks as number) ?? 0;
    const impressions = (r.impressions as number) ?? 0;
    const missingFields: string[] = [];
    if (r.spend === undefined) missingFields.push('spend');
    if (r.leads === undefined) missingFields.push('leads');
    if (r.clicks === undefined) missingFields.push('clicks');
    return {
      id: match?.id ?? `row-${name.toLowerCase().replace(/\s+/g, '-')}`,
      name,
      status: r.status !== undefined ? creativeStatusFromRow(r.status as string) : (match?.status ?? 'testing'),
      spend, leads,
      cpl: (r.cpl as number) ?? (spend > 0 && leads > 0 ? round2(spend / leads) : 0),
      clicks,
      landingPageViews: (r.landingPageViews as number) ?? 0,
      impressions,
      ctr: (r.ctr as number) ?? (impressions > 0 && clicks > 0 ? round2((clicks / impressions) * 100) : 0),
      cpc: (r.cpc as number) ?? (spend > 0 && clicks > 0 ? round2(spend / clicks) : 0),
      cpm: (r.cpm as number) ?? (spend > 0 && impressions > 0 ? round2((spend / impressions) * 1000) : 0),
      notes: (r.notes as string) ?? match?.notes ?? '',
      source: 'snapshot',
      missingFields,
    };
  });

  // Structure creatives the snapshot didn't mention stay visible (structure values)
  structureCreatives.filter(c => !seen.has(c.id)).forEach(c => out.push(fromStructure(c)));

  return { creatives: out, fromSnapshot: snap };
}

/**
 * Ad set metrics: ad set records carry the snapshot fields written by the last
 * import. If the latest non-excluded snapshot has ad-set-level rows, those win.
 * TODO(agents): move to per-ad-set snapshot history once updates carry adSetId.
 */
export function deriveAdSetMetricsFromLatestSnapshot(
  campaignId: string,
  adSets?: AdSet[],
  updates?: MetricUpdate[],
): AdSet[] {
  const structureAdSets = adSets ?? readAdsStructure().adSets.filter(a => a.campaignId === campaignId);
  const snap = getIncludedAdsSnapshots(campaignId, updates)
    .find(u => (u.parsedRows ?? []).some(r => typeof r.adSet === 'string' && (r.adSet as string).trim().length > 0));
  if (!snap) return structureAdSets;

  const rowByName = new Map<string, ParsedCsvRow>();
  (snap.parsedRows ?? []).forEach(r => {
    if (typeof r.adSet === 'string' && r.adSet.trim()) rowByName.set(r.adSet.trim().toLowerCase(), r);
  });

  return structureAdSets.map(a => {
    const r = rowByName.get(a.name.toLowerCase());
    if (!r) return a;
    return {
      ...a,
      spend: (r.spend as number) ?? a.spend,
      leads: (r.leads as number) ?? a.leads,
      cpl: (r.cpl as number) ?? a.cpl,
      clicks: (r.clicks as number) ?? a.clicks,
      impressions: (r.impressions as number) ?? a.impressions,
      ctr: (r.ctr as number) ?? a.ctr,
      cpc: (r.cpc as number) ?? a.cpc,
      cpm: (r.cpm as number) ?? a.cpm,
      landingPageViews: (r.landingPageViews as number) ?? a.landingPageViews,
    };
  });
}
