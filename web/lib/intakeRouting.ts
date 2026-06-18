// Intake → Structured Analytics Routing
//
// Raw pasted analytics/CSV text → Intake Session (raw preserved)
//   → structured extraction preview (this module)
//   → user picks a destination and reviews the extracted fields
//   → user approves
//   → only then the destination store is written.
//
// SAFETY GATES:
// - Nothing in this module runs automatically. routeIntakeToAdsSnapshot() must
//   only be called from an explicit user approval action.
// - Raw pasted text is preserved on the snapshot (rawText) and in the intake
//   session history — routing never destroys the source.
// - Routing with saveAsLatest=false stores the snapshot as excluded (log only),
//   so it never affects dashboard truth.
//
// This phase implements the Ads Campaign Snapshot path. Other destinations are
// declared below as safe TODO hooks so the chooser UI stays honest:
// TODO(routing): Client Update — write an approved update into the client CRM record.
// TODO(routing): Knowledge — save a reviewed extraction as a knowledge item.
// TODO(routing): Brain Update Proposal — create a BrainUpdateProposal (pending review in Brain Room).
// (Task routing already exists via the Suggested Tasks flow on the intake panel.)

import type { ParsedMetrics } from './analyticsTypes';
import type { MetricUpdate, ParsedCsvRow, Creative, AdSet, DataConfidence } from './adsCampaignTypes';
import { parseCsvOrTable, detectCsvLevel } from './adsMetricsParser';
import {
  readAdsCampaigns, readAdsUpdates, readAdsStructure,
  getLatestIncludedAdsSnapshot,
} from './adsReadout';

const STRUCTURE_KEY = 'war-room-ads-structure-v1';
const UPDATES_KEY = 'war-room-ads-updates-v1';

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function round2(n: number): number { return +n.toFixed(2); }

// ── Destinations ──────────────────────────────────────────────────────────────

export type IntakeDestination =
  | 'ads-snapshot'      // implemented in this phase
  | 'client-update'     // TODO hook
  | 'task'              // handled by existing Suggested Tasks flow
  | 'knowledge'         // TODO hook
  | 'brain-proposal'    // TODO hook
  | 'log-only';         // intake session only (existing Save Session)

export const INTAKE_DESTINATIONS: Array<{ key: IntakeDestination; label: string; available: boolean; hint: string }> = [
  { key: 'ads-snapshot', label: 'Ads Campaign Snapshot', available: true, hint: 'Becomes latest campaign truth after approval' },
  { key: 'log-only', label: 'Intake-only note', available: true, hint: 'Save session to intake history, route nowhere' },
  { key: 'task', label: 'Task', available: true, hint: 'Use Suggested Tasks below' },
  { key: 'client-update', label: 'Client Update', available: true, hint: 'Use the Client Update Draft below' },
  { key: 'knowledge', label: 'Knowledge', available: false, hint: 'Routing coming in a later phase' },
  { key: 'brain-proposal', label: 'Brain Update Proposal', available: false, hint: 'Routing coming in a later phase' },
];

// ── Extraction preview (Part C) ───────────────────────────────────────────────

export interface PreviewCreativeRow {
  name: string;
  status?: string;
  spend?: number;
  leads?: number;
  cpl?: number;
  clicks?: number;
  landingPageViews?: number;
}

export interface AdsExtractionPreview {
  campaignNameGuess?: string;
  dateRangeGuess?: string;
  level: 'campaign' | 'adset' | 'creative' | 'text';
  rowsDetected: number;
  spend?: number;
  /** Meta leads ONLY — Postscript/SMS signups are kept separate, never conflated. */
  leads?: number;
  cpl?: number;
  clicks?: number;
  landingPageViews?: number;
  impressions?: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  /** Postscript/SMS signups (attribution-separated from Meta leads). */
  postscriptSignups?: number;
  creativeRows: PreviewCreativeRow[];
  confidence: DataConfidence;
  /** Metric fields successfully detected in the paste. */
  detectedFields: string[];
  missingFields: string[];
  warnings: string[];
  /** Raw structured rows when the paste was a CSV/table — preserved on the snapshot. */
  parsedRows?: ParsedCsvRow[];
}

function sumDefined(rows: ParsedCsvRow[], key: keyof ParsedCsvRow): number | undefined {
  let any = false;
  let total = 0;
  for (const r of rows) {
    const v = r[key];
    if (typeof v === 'number') { total += v; any = true; }
  }
  return any ? round2(total) : undefined;
}

/** Parse pasted analytics text or CSV into a structured, reviewable preview. */
export function buildAdsExtractionPreview(rawText: string, textMetrics?: ParsedMetrics | null): AdsExtractionPreview {
  const rows = parseCsvOrTable(rawText);
  const warnings: string[] = [];
  const missingFields: string[] = [];

  let preview: AdsExtractionPreview;

  if (rows.length > 0) {
    const level = detectCsvLevel(rows);
    const spend = sumDefined(rows, 'spend');
    const leads = sumDefined(rows, 'leads');
    const clicks = sumDefined(rows, 'clicks');
    const impressions = sumDefined(rows, 'impressions');
    const landingPageViews = sumDefined(rows, 'landingPageViews');
    const cpl = spend && leads ? round2(spend / leads) : undefined;
    const cpc = spend && clicks ? round2(spend / clicks) : undefined;
    const ctr = impressions && clicks ? round2((clicks / impressions) * 100) : undefined;
    const cpm = spend && impressions ? round2((spend / impressions) * 1000) : undefined;

    const creativeRows: PreviewCreativeRow[] = rows
      .filter(r => typeof r.creative === 'string' && (r.creative as string).trim().length > 0)
      .map(r => ({
        name: (r.creative as string).trim(),
        status: r.status as string | undefined,
        spend: r.spend as number | undefined,
        leads: r.leads as number | undefined,
        cpl: (r.cpl as number | undefined) ?? (typeof r.spend === 'number' && typeof r.leads === 'number' && r.leads > 0 ? round2(r.spend / r.leads) : undefined),
        clicks: r.clicks as number | undefined,
        landingPageViews: r.landingPageViews as number | undefined,
      }));

    preview = {
      campaignNameGuess: (rows.find(r => typeof r.campaign === 'string')?.campaign as string | undefined) ?? textMetrics?.campaignName,
      level,
      rowsDetected: rows.length,
      spend, leads, cpl, clicks, landingPageViews, impressions, ctr, cpc, cpm,
      creativeRows,
      confidence: 'low',
      detectedFields: [], missingFields, warnings,
      parsedRows: rows,
    };
  } else {
    const m = textMetrics ?? null;
    const spend = m?.spend;
    // Meta leads ONLY — SMS signups stay separate (attribution separation)
    const leads = m?.leads;
    const clicks = m?.linkClicks;
    const impressions = m?.impressions;
    preview = {
      campaignNameGuess: m?.campaignName,
      level: 'text',
      rowsDetected: 0,
      spend,
      leads,
      cpl: m?.cpl ?? (spend && leads ? round2(spend / leads) : undefined),
      clicks,
      landingPageViews: m?.landingPageViews,
      impressions,
      ctr: m?.ctr ?? (impressions && clicks ? round2((clicks / impressions) * 100) : undefined),
      cpc: m?.cpc ?? (spend && clicks ? round2(spend / clicks) : undefined),
      cpm: m?.cpm ?? (spend && impressions ? round2((spend / impressions) * 1000) : undefined),
      postscriptSignups: m?.smsSignups,
      creativeRows: [],
      confidence: 'low',
      detectedFields: [], missingFields, warnings,
    };
  }

  // Detected fields — exactly what the paste carries (Part E)
  const detected: Array<[string, number | undefined]> = [
    ['spend', preview.spend], ['Meta leads', preview.leads], ['CPL', preview.cpl],
    ['clicks', preview.clicks], ['LP views', preview.landingPageViews],
    ['impressions', preview.impressions], ['CTR', preview.ctr], ['CPC', preview.cpc],
    ['CPM', preview.cpm], ['SMS signups', preview.postscriptSignups],
  ];
  preview.detectedFields = detected.filter(([, v]) => v !== undefined).map(([label]) => label);

  // Missing fields + warnings — the user can still save, but nothing is faked
  if (preview.spend === undefined) missingFields.push('spend');
  if (preview.leads === undefined) missingFields.push('Meta leads');
  if (preview.clicks === undefined) missingFields.push('clicks');
  if (preview.landingPageViews === undefined) missingFields.push('landing page views');
  if (preview.impressions === undefined) {
    missingFields.push('impressions');
    if (preview.ctr === undefined) warnings.push('No impressions in the paste — CTR and CPM cannot be derived.');
  }
  if (preview.spend !== undefined && preview.leads === undefined) {
    const has = preview.detectedFields.filter(f => f !== 'Meta leads').slice(0, 4).join('/');
    warnings.push(`This paste has ${has || 'spend'} but no Meta leads — CPL cannot be calculated. The snapshot will save without lead data and the dashboard will show Meta leads as missing.`);
  }
  if (preview.postscriptSignups !== undefined && preview.leads === undefined) {
    warnings.push('SMS signups detected without Meta leads — these are kept separate (Postscript attribution), not counted as Meta leads.');
  }

  // Confidence
  preview.confidence =
    (preview.spend ?? 0) >= 30 && (preview.leads ?? 0) >= 3 ? 'high'
    : (preview.spend ?? 0) > 0 ? 'medium'
    : 'low';

  return preview;
}

/** Compare a preview against the target campaign's current latest snapshot. */
export function checkPreviewAgainstCampaign(preview: AdsExtractionPreview, campaignId: string): string[] {
  const warnings: string[] = [];
  const latest = getLatestIncludedAdsSnapshot(campaignId);
  if (!latest) return warnings;
  if (preview.spend !== undefined && latest.spend !== undefined && preview.spend < latest.spend * 0.95) {
    warnings.push(`Spend ($${preview.spend.toFixed(2)}) is lower than the current latest snapshot ($${latest.spend.toFixed(2)}) — this may be an older export or a different reporting window.`);
  }
  if (preview.leads !== undefined && latest.leads !== undefined && preview.leads < latest.leads) {
    warnings.push(`Leads (${preview.leads}) are below the current latest snapshot (${latest.leads}) — confirm the reporting window before saving as latest.`);
  }
  return warnings;
}

// ── Snapshot application (Part D) ─────────────────────────────────────────────

export interface RouteToAdsOptions {
  campaignId: string;
  /** true → snapshot becomes latest dashboard truth; false → stored as excluded (log only). */
  saveAsLatest: boolean;
  reportingWindowLabel?: string;
  /** Intake session id, recorded on the snapshot for traceability. */
  intakeSessionId?: string;
}

export interface RouteToAdsResult {
  ok: boolean;
  snapshotId?: string;
  campaignName?: string;
  error?: string;
}

/**
 * Write an approved extraction into war-room-ads-updates-v1.
 * USER APPROVAL REQUIRED — only call from an explicit approve action.
 */
export function routeIntakeToAdsSnapshot(
  preview: AdsExtractionPreview,
  rawText: string,
  opts: RouteToAdsOptions,
): RouteToAdsResult {
  if (typeof window === 'undefined') return { ok: false, error: 'Not in a browser context.' };

  const campaign = readAdsCampaigns().find(c => c.id === opts.campaignId);
  if (!campaign) return { ok: false, error: 'Target campaign not found.' };

  const snapshot: MetricUpdate = {
    id: uid(),
    createdAt: new Date().toISOString(),
    campaignId: campaign.id,
    sourceType: 'intake-routed',
    updateMode: 'snapshot',
    reportingWindowLabel: opts.reportingWindowLabel || preview.dateRangeGuess || undefined,
    spend: preview.spend,
    leads: preview.leads,
    cpl: preview.cpl,
    clicks: preview.clicks,
    landingPageViews: preview.landingPageViews,
    impressions: preview.impressions,
    ctr: preview.ctr,
    cpc: preview.cpc,
    cpm: preview.cpm,
    postscriptSignups: preview.postscriptSignups,
    rawText,
    parsedRows: preview.parsedRows,
    confidence: preview.confidence,
    diagnosisSummary: `Routed from Analytics Intake${opts.intakeSessionId ? ` (session ${opts.intakeSessionId})` : ''}${preview.rowsDetected > 0 ? ` — ${preview.rowsDetected} rows (${preview.level} level)` : ''}`,
    warnings: opts.saveAsLatest ? [...preview.warnings] : ['Saved as log only — excluded from dashboard', ...preview.warnings],
    nextActions: [],
    ignored: opts.saveAsLatest ? undefined : true,
  };

  try {
    // 1. Append to update history (newest first — preserves all previous snapshots)
    const updates = readAdsUpdates();
    localStorage.setItem(UPDATES_KEY, JSON.stringify([snapshot, ...updates]));

    // 2. Stored campaign fields are NEVER auto-synced from a routed snapshot.
    //    The dashboard derives current truth from the snapshot itself; stored
    //    fields only change via the explicit "Sync stored fields" action.
    // 3. Upsert creatives from creative-level rows so structure stays current.
    if (opts.saveAsLatest && preview.creativeRows.length > 0 && preview.parsedRows) {
      upsertCreativesFromRows(campaign.id, preview.parsedRows);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Failed to write snapshot.' };
  }

  return { ok: true, snapshotId: snapshot.id, campaignName: campaign.campaignName };
}

// ── Internal write helpers (only reached through routeIntakeToAdsSnapshot) ────

function creativeStatusFromRow(raw?: string): Creative['status'] {
  const s = (raw ?? '').toLowerCase();
  if (s.includes('active') && !s.includes('inactive')) return 'active';
  if (s.includes('inactive') || s.includes('paused')) return 'paused';
  if (s.includes('archived')) return 'archived';
  if (s.includes('winner')) return 'winner';
  if (s.includes('loser')) return 'loser';
  return 'testing';
}

function upsertCreativesFromRows(campaignId: string, rows: ParsedCsvRow[]): void {
  const structure = readAdsStructure();
  const now = new Date().toISOString();

  // Resolve a parent ad set: first existing for this campaign, else a default
  let adSet: AdSet | undefined = structure.adSets.find(a => a.campaignId === campaignId);
  if (!adSet) {
    adSet = {
      id: uid(), campaignId, name: 'Default Ad Set', status: 'active', notes: '',
      createdAt: now, updatedAt: now,
    };
    structure.adSets = [adSet, ...structure.adSets];
  }

  for (const r of rows) {
    if (typeof r.creative !== 'string' || !r.creative.trim()) continue;
    const name = r.creative.trim();
    const spend = (r.spend as number) ?? 0;
    const leads = (r.leads as number) ?? 0;
    const data = {
      status: creativeStatusFromRow(r.status as string | undefined),
      spend,
      leads,
      cpl: (r.cpl as number) ?? (spend > 0 && leads > 0 ? round2(spend / leads) : 0),
      clicks: (r.clicks as number) ?? 0,
      landingPageViews: (r.landingPageViews as number) ?? 0,
      impressions: (r.impressions as number) ?? 0,
      ctr: (r.ctr as number) ?? 0,
      cpc: (r.cpc as number) ?? 0,
      cpm: (r.cpm as number) ?? 0,
      purchases: (r.purchases as number) ?? 0,
      revenue: (r.revenue as number) ?? 0,
      roas: (r.roas as number) ?? 0,
      updatedAt: now,
    };
    const existing = structure.creatives.find(
      c => c.campaignId === campaignId && c.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      Object.assign(existing, data);
    } else {
      structure.creatives = [{
        id: uid(), campaignId, adSetId: adSet.id, name, type: 'video',
        notes: (r.notes as string) ?? '', createdAt: now,
        ...data,
      }, ...structure.creatives];
    }
  }

  localStorage.setItem(STRUCTURE_KEY, JSON.stringify(structure));
}
