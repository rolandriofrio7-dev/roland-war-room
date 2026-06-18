'use client';

import { useState } from 'react';
import type { AdCampaign } from '@/lib/types';
import type { AdSet, Creative, MetricUpdate, AdSetStatus, CreativeType, CreativeStatus } from '@/lib/adsCampaignTypes';
import { ADSET_STATUS_LABELS, CREATIVE_TYPE_LABELS } from '@/lib/adsCampaignTypes';
import { scoreCpl, scoreCtr, scoreCpc, scoreCpm, scoreLpvRatio, kpiStatusColor, kpiStatusBg } from '@/lib/adsKpiScoring';
import {
  getCurrentCampaignReadout, knownValue, staleValue,
  deriveCreativeMetricsFromLatestSnapshot, METRIC_LABELS,
} from '@/lib/adsReadout';
import type { CampaignReadout, MetricKey } from '@/lib/adsReadout';
import MiniLineChart from './MiniLineChart';
import KpiHeatmapTable from './KpiHeatmapTable';

interface Props {
  campaign: AdCampaign;
  adSets: AdSet[];
  creatives: Creative[];
  updates: MetricUpdate[];
  onAddAdSet: (data: Omit<AdSet, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onEditAdSet: (id: string, data: Partial<AdSet>) => void;
  onDeleteAdSet: (id: string) => void;
  onAddCreative: (data: Omit<Creative, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onEditCreative: (id: string, data: Partial<Creative>) => void;
  onDeleteCreative: (id: string) => void;
  onUpdateUpdate?: (updateId: string, data: Partial<Omit<MetricUpdate, 'id' | 'createdAt'>>, isLatestNonIgnored: boolean) => void;
  onDeleteUpdate?: (updateId: string) => void;
}

const STATUS_BADGE: Record<AdSetStatus, string> = {
  testing: 'badge bg-blue-500/10 text-blue-400 border-blue-500/20',
  active: 'badge badge-active',
  paused: 'badge badge-paused',
  winner: 'badge bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  loser: 'badge bg-red-500/10 text-red-400 border-red-500/20',
  archived: 'badge bg-slate-700/20 text-slate-600 border-slate-700/30',
};

const CREATIVE_STATUS_BADGE: Record<CreativeStatus, string> = STATUS_BADGE as Record<CreativeStatus, string>;

function fmtMoney(n: number) { return n > 0 ? `$${n.toFixed(2)}` : '—'; }
function fmtNum(n: number) { return n > 0 ? n.toLocaleString() : '—'; }
function fmtPct(n: number) { return n > 0 ? `${n.toFixed(2)}%` : '—'; }

// ── Inline form state interfaces ──

interface AdSetFormState {
  name: string;
  audience: string;
  optimizationEvent: string;
  status: AdSetStatus;
  targetCpl: string;
  notes: string;
}

interface CreativeFormState {
  name: string;
  type: CreativeType;
  hook: string;
  angle: string;
  postUrl: string;
  status: CreativeStatus;
  spend: string;
  impressions: string;
  clicks: string;
  landingPageViews: string;
  leads: string;
  purchases: string;
  revenue: string;
  cpl: string;
  cpc: string;
  cpm: string;
  ctr: string;
  notes: string;
}

const defaultAdSetForm = (): AdSetFormState => ({
  name: '', audience: '', optimizationEvent: '', status: 'testing', targetCpl: '', notes: '',
});

const defaultCreativeForm = (): CreativeFormState => ({
  name: '', type: 'video', hook: '', angle: '', postUrl: '', status: 'testing',
  spend: '', impressions: '', clicks: '', landingPageViews: '', leads: '',
  purchases: '', revenue: '', cpl: '', cpc: '', cpm: '', ctr: '', notes: '',
});

interface UpdateEditFormState {
  reportingWindowLabel: string;
  spend: string;
  leads: string;
  cpl: string;
  clicks: string;
  landingPageViews: string;
  reach: string;
  impressions: string;
  ctr: string;
  cpc: string;
  cpm: string;
  sourceType: string;
  correctionNote: string;
}

function defaultUpdateEditForm(u?: MetricUpdate): UpdateEditFormState {
  return {
    reportingWindowLabel: u?.reportingWindowLabel ?? '',
    spend: u?.spend !== undefined ? u.spend.toString() : '',
    leads: u?.leads !== undefined ? u.leads.toString() : '',
    cpl: u?.cpl !== undefined ? u.cpl.toString() : '',
    clicks: u?.clicks !== undefined ? u.clicks.toString() : '',
    landingPageViews: u?.landingPageViews !== undefined ? u.landingPageViews.toString() : '',
    reach: (u as MetricUpdate & { reach?: number })?.reach !== undefined ? String((u as MetricUpdate & { reach?: number }).reach) : '',
    impressions: u?.impressions !== undefined ? u.impressions.toString() : '',
    ctr: u?.ctr !== undefined ? u.ctr.toString() : '',
    cpc: u?.cpc !== undefined ? u.cpc.toString() : '',
    cpm: u?.cpm !== undefined ? u.cpm.toString() : '',
    sourceType: u?.sourceType ?? 'manual',
    correctionNote: u?.correctionNote ?? '',
  };
}

function parseN(s: string): number { return parseFloat(s) || 0; }
function parseI(s: string): number { return parseInt(s) || 0; }

// ── Change diagnosis helper ──
function diagnoseDelta(
  spendDelta?: number,
  leadsDelta?: number,
  cplDelta?: number,
): { label: string; color: string } {
  const newSpend = spendDelta ?? 0;
  const newLeads = leadsDelta ?? 0;
  if (newSpend >= 30 && newLeads >= 3) {
    if (cplDelta !== undefined && cplDelta < 0) return { label: 'Data-backed — CPL improving', color: 'text-green-400' };
    if (cplDelta !== undefined && cplDelta > 0) return { label: 'Data-backed — CPL worsening', color: 'text-red-400' };
    return { label: 'Data-backed', color: 'text-cyan-400' };
  }
  if (newSpend > 0 && newSpend < 30) return { label: 'Limited data — too early to judge', color: 'text-yellow-400' };
  if (cplDelta !== undefined && cplDelta < 0) return { label: 'Playbook-backed — CPL direction positive', color: 'text-green-400/70' };
  return { label: 'Needs verification', color: 'text-slate-500' };
}

export default function CampaignBreakdown({
  campaign, adSets, creatives, updates,
  onAddAdSet, onEditAdSet, onDeleteAdSet,
  onAddCreative, onEditCreative, onDeleteCreative,
  onUpdateUpdate, onDeleteUpdate,
}: Props) {
  const [showAddAdSet, setShowAddAdSet] = useState(false);
  const [editingAdSet, setEditingAdSet] = useState<AdSet | null>(null);
  const [adSetForm, setAdSetForm] = useState<AdSetFormState>(defaultAdSetForm());

  const [expandedAdSet, setExpandedAdSet] = useState<string | null>(adSets[0]?.id ?? null);
  const [showAddCreative, setShowAddCreative] = useState<string | null>(null);
  const [editingCreative, setEditingCreative] = useState<Creative | null>(null);
  const [creativeForm, setCreativeForm] = useState<CreativeFormState>(defaultCreativeForm());

  const [showHistory, setShowHistory] = useState(false);
  const [editingUpdate, setEditingUpdate] = useState<string | null>(null);
  const [updateEditForm, setUpdateEditForm] = useState<UpdateEditFormState>(defaultUpdateEditForm());

  // ── Visible vs all updates ──
  const visibleUpdates = updates.filter(u => !u.ignored);

  // ── Latest / previous snapshot (non-ignored only) ──
  const latestSnap = visibleUpdates[0] ?? null;
  const prevSnap = visibleUpdates[1] ?? null;

  // ── Canonical readout: latest non-excluded snapshot is truth; stored fields
  //    only when no snapshot; missing fields stay missing (scores go gray) ──
  const readout: CampaignReadout = getCurrentCampaignReadout(campaign, updates);
  const kv = (k: MetricKey) => knownValue(readout, k) ?? 0;
  const kpiSpend = kv('spend');
  const kpiLeads = kv('leads');
  const kpiCpl = kv('cpl');
  const kpiClicks = kv('clicks');
  const kpiLpv = kv('lpViews');
  const kpiCtr = kv('ctr');
  const kpiCpc = kv('cpc');
  const kpiCpm = kv('cpm');

  // ── Creative truth from the latest non-excluded snapshot's creative rows ──
  const creativeReadout = deriveCreativeMetricsFromLatestSnapshot(campaign.id, creatives, updates);
  const creativeReadoutById = new Map(creativeReadout.creatives.map(cr => [cr.id, cr]));

  const cplScore = scoreCpl(kpiCpl, undefined, kpiLeads, kpiSpend);
  const ctrScore = scoreCtr(kpiCtr, kv('impressions'));
  const cpcScore = scoreCpc(kpiCpc);
  const cpmScore = scoreCpm(kpiCpm);
  const lpvScore = scoreLpvRatio(kpiClicks, kpiLpv);

  // ── Since Last Update deltas ──
  const spendDelta = latestSnap?.spend !== undefined && prevSnap?.spend !== undefined
    ? +((latestSnap.spend - prevSnap.spend).toFixed(2)) : undefined;
  const leadsDelta = latestSnap?.leads !== undefined && prevSnap?.leads !== undefined
    ? latestSnap.leads - prevSnap.leads : undefined;
  const cplDelta = latestSnap?.cpl !== undefined && prevSnap?.cpl !== undefined
    ? +((latestSnap.cpl - prevSnap.cpl).toFixed(2)) : undefined;
  const clicksDelta = latestSnap?.clicks !== undefined && prevSnap?.clicks !== undefined
    ? latestSnap.clicks - prevSnap.clicks : undefined;

  const hasChange = latestSnap && prevSnap;
  const diagnosis = hasChange ? diagnoseDelta(spendDelta, leadsDelta, cplDelta) : null;

  // ── Build chart data from update history (non-ignored only) ──
  const historyForChart = visibleUpdates.slice(0, 8).reverse().map((u) => ({
    label: new Date(u.createdAt).toLocaleDateString([], { month: 'numeric', day: 'numeric' }),
    value: u.cpl ?? 0,
  }));
  const spendHistory = visibleUpdates.slice(0, 8).reverse().map((u) => ({
    label: new Date(u.createdAt).toLocaleDateString([], { month: 'numeric', day: 'numeric' }),
    value: u.spend ?? 0,
  }));

  // ── Update History handlers ──
  function startEditUpdate(u: MetricUpdate) {
    setEditingUpdate(u.id);
    setUpdateEditForm(defaultUpdateEditForm(u));
  }

  function saveUpdateEdit(updateId: string, isLatestNonIgnored: boolean) {
    if (!onUpdateUpdate) return;
    const f = updateEditForm;
    const data: Partial<Omit<MetricUpdate, 'id' | 'createdAt'>> = {
      reportingWindowLabel: f.reportingWindowLabel || undefined,
      spend: f.spend ? parseFloat(f.spend) : undefined,
      leads: f.leads ? parseInt(f.leads) : undefined,
      cpl: f.cpl ? parseFloat(f.cpl) : undefined,
      clicks: f.clicks ? parseInt(f.clicks) : undefined,
      landingPageViews: f.landingPageViews ? parseInt(f.landingPageViews) : undefined,
      impressions: f.impressions ? parseInt(f.impressions) : undefined,
      ctr: f.ctr ? parseFloat(f.ctr) : undefined,
      cpc: f.cpc ? parseFloat(f.cpc) : undefined,
      cpm: f.cpm ? parseFloat(f.cpm) : undefined,
      sourceType: f.sourceType as MetricUpdate['sourceType'],
      correctionNote: f.correctionNote || undefined,
      isManualCorrection: f.correctionNote ? true : undefined,
      correctedAt: f.correctionNote ? new Date().toISOString() : undefined,
    };
    onUpdateUpdate(updateId, data, isLatestNonIgnored);
    setEditingUpdate(null);
  }

  // ── Ad Set handlers ──
  function saveAdSet() {
    const data: Omit<AdSet, 'id' | 'createdAt' | 'updatedAt'> = {
      campaignId: campaign.id,
      name: adSetForm.name || 'Unnamed Batch',
      audience: adSetForm.audience || undefined,
      optimizationEvent: adSetForm.optimizationEvent || undefined,
      status: adSetForm.status,
      targetCpl: parseN(adSetForm.targetCpl) || undefined,
      notes: adSetForm.notes,
    };
    if (editingAdSet) { onEditAdSet(editingAdSet.id, data); setEditingAdSet(null); }
    else { onAddAdSet(data); setShowAddAdSet(false); }
    setAdSetForm(defaultAdSetForm());
  }

  function startEditAdSet(a: AdSet) {
    setEditingAdSet(a);
    setAdSetForm({ name: a.name, audience: a.audience ?? '', optimizationEvent: a.optimizationEvent ?? '', status: a.status, targetCpl: a.targetCpl?.toString() ?? '', notes: a.notes });
    setShowAddAdSet(false);
  }

  // ── Creative handlers ──
  function saveCreative(adSetId: string) {
    const data: Omit<Creative, 'id' | 'createdAt' | 'updatedAt'> = {
      campaignId: campaign.id, adSetId,
      name: creativeForm.name || 'Unnamed Creative',
      type: creativeForm.type,
      hook: creativeForm.hook || undefined,
      angle: creativeForm.angle || undefined,
      postUrl: creativeForm.postUrl || undefined,
      status: creativeForm.status,
      spend: parseN(creativeForm.spend), impressions: parseI(creativeForm.impressions),
      clicks: parseI(creativeForm.clicks), landingPageViews: parseI(creativeForm.landingPageViews),
      leads: parseI(creativeForm.leads), purchases: parseI(creativeForm.purchases),
      revenue: parseN(creativeForm.revenue), cpl: parseN(creativeForm.cpl),
      cpc: parseN(creativeForm.cpc), cpm: parseN(creativeForm.cpm),
      ctr: parseN(creativeForm.ctr), roas: parseN(creativeForm.revenue) > 0 && parseN(creativeForm.spend) > 0
        ? parseFloat((parseN(creativeForm.revenue) / parseN(creativeForm.spend)).toFixed(2)) : 0,
      notes: creativeForm.notes,
    };
    if (editingCreative) { onEditCreative(editingCreative.id, data); setEditingCreative(null); }
    else { onAddCreative(data); setShowAddCreative(null); }
    setCreativeForm(defaultCreativeForm());
  }

  function startEditCreative(c: Creative) {
    setEditingCreative(c);
    setCreativeForm({
      name: c.name, type: c.type, hook: c.hook ?? '', angle: c.angle ?? '', postUrl: c.postUrl ?? '',
      status: c.status, spend: c.spend > 0 ? c.spend.toString() : '',
      impressions: c.impressions > 0 ? c.impressions.toString() : '',
      clicks: c.clicks > 0 ? c.clicks.toString() : '',
      landingPageViews: c.landingPageViews > 0 ? c.landingPageViews.toString() : '',
      leads: c.leads > 0 ? c.leads.toString() : '',
      purchases: c.purchases > 0 ? c.purchases.toString() : '',
      revenue: c.revenue > 0 ? c.revenue.toString() : '',
      cpl: c.cpl > 0 ? c.cpl.toString() : '',
      cpc: c.cpc > 0 ? c.cpc.toString() : '',
      cpm: c.cpm > 0 ? c.cpm.toString() : '',
      ctr: c.ctr > 0 ? c.ctr.toString() : '',
      notes: c.notes,
    });
    setShowAddCreative(null);
  }

  const formBorder = 'border border-slate-700/50 rounded-xl p-4 space-y-3 bg-[#0a1018]';
  const inputRow = 'grid grid-cols-2 sm:grid-cols-3 gap-3';

  return (
    <div className="space-y-5">

      {/* ── Client link badge ── */}
      {(campaign.clientName || campaign.clientId) && (
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Client</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-[10px] font-mono">
            ◈ {campaign.clientName || campaign.clientId}
          </span>
        </div>
      )}

      {/* ── Tracking + Attribution Notes — current truth only, missing labeled ── */}
      {((campaign.externalTrackedConversions ?? 0) > 0 || campaign.trackingCaveat) && (
        <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(234,179,8,0.025)', border: '1px solid rgba(234,179,8,0.15)' }}>
          <div className="text-[10px] font-mono text-yellow-500/50 uppercase tracking-widest mb-2.5">Tracking + Attribution Notes</div>
          <div className="space-y-2">
            {/* Meta-reported results — readout, never stale stored values */}
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[9px] font-mono text-slate-700 uppercase tracking-wider shrink-0">Meta reported:</span>
              {knownValue(readout, 'leads') !== null ? (
                <span className="text-xs font-mono text-slate-400">
                  {knownValue(readout, 'leads')} leads
                  {knownValue(readout, 'cpl') !== null ? ` · $${knownValue(readout, 'cpl')!.toFixed(2)} CPL` : ''}
                </span>
              ) : (
                <span className="text-xs font-mono text-slate-600">
                  — missing from latest snapshot
                  {staleValue(readout, 'leads') !== null ? ` (stored historical: ${staleValue(readout, 'leads')} leads${staleValue(readout, 'cpl') !== null ? ` · $${staleValue(readout, 'cpl')!.toFixed(2)} CPL` : ''} — not current)` : ''}
                </span>
              )}
            </div>

            {/* External source */}
            {(campaign.externalTrackedConversions ?? 0) > 0 && campaign.externalSourceName && (
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-[9px] font-mono text-slate-700 uppercase tracking-wider shrink-0">{campaign.externalSourceName} tracked:</span>
                <span className="text-xs font-mono text-green-400 font-semibold">{campaign.externalTrackedConversions} signups</span>
                {knownValue(readout, 'costPerPostscriptSignup') !== null && (
                  <span className="text-xs font-mono text-cyan-400">· ${knownValue(readout, 'costPerPostscriptSignup')!.toFixed(2)} per signup</span>
                )}
              </div>
            )}

            {/* Comparison callout — only when BOTH are currently known */}
            {knownValue(readout, 'leads') !== null && (campaign.externalTrackedConversions ?? 0) > 0 && campaign.externalSourceName && (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Meta reported {knownValue(readout, 'leads')} leads, while {campaign.externalSourceName} tracked {campaign.externalTrackedConversions} signups.{' '}
                {campaign.externalTrackedConversions! > (knownValue(readout, 'leads') ?? 0)
                  ? `${campaign.externalSourceName} shows ${campaign.externalTrackedConversions! - (knownValue(readout, 'leads') ?? 0)} more conversions than Meta — likely due to tracking gaps or attribution window differences.`
                  : ''}
              </p>
            )}
            {knownValue(readout, 'leads') === null && (campaign.externalTrackedConversions ?? 0) > 0 && campaign.externalSourceName && (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Latest snapshot has no Meta lead data — {campaign.externalSourceName} ({campaign.externalTrackedConversions} signups) is the only current conversion reference.
              </p>
            )}

            {/* Tracking caveat */}
            {campaign.trackingCaveat && (
              <div className="flex items-start gap-2 mt-1">
                <span className="text-yellow-500/60 text-[10px] shrink-0 mt-0.5">⚠</span>
                <p className="text-[11px] text-yellow-400/70 leading-relaxed">{campaign.trackingCaveat}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Campaign Readout — full metric categories (Part C) ── */}
      <div className="rounded-xl px-4 py-3 space-y-3" style={{ background: 'rgba(14,28,51,0.4)', border: '1px solid rgba(6,182,212,0.10)' }} data-testid="readout-categories">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Campaign Readout</div>
          {readout.source === 'snapshot' && readout.snapshotDate && (
            <span className="text-[9px] font-mono text-cyan-500/50">
              latest snapshot · {new Date(readout.snapshotDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}{readout.snapshotSourceType ? ` · ${readout.snapshotSourceType}` : ''}
            </span>
          )}
          {readout.source !== 'snapshot' && (
            <span className="text-[9px] font-mono text-slate-600">manual stored fields — no snapshot yet</span>
          )}
        </div>
        {([
          { title: 'Meta Delivery', keys: ['spend', 'clicks', 'impressions', 'cpc', 'cpm', 'ctr'] as MetricKey[] },
          { title: 'Meta Conversion', keys: ['leads', 'cpl', 'purchases', 'costPerPurchase'] as MetricKey[] },
          { title: 'Landing Page', keys: ['lpViews'] as MetricKey[] },
          { title: `${campaign.externalSourceName ?? 'Postscript'} / SMS`, keys: ['postscriptSignups', 'costPerPostscriptSignup'] as MetricKey[] },
        ]).map(({ title, keys }) => {
          const visible = keys.filter(k => readout.metrics[k]?.state !== 'not-applicable');
          if (visible.length === 0) return null;
          return (
            <div key={title}>
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1.5">{title}</div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {visible.map(k => {
                  const m = readout.metrics[k];
                  const isKnown = m?.state === 'known' && m.value !== null;
                  return (
                    <div key={k} className="text-center bg-[#0a1018] rounded-lg px-2 py-2"
                      title={m?.state === 'missing' || m?.state === 'stale-fallback' ? 'Missing from latest snapshot' : undefined}>
                      <div className={`text-xs font-bold font-mono ${isKnown ? 'text-slate-200' : 'text-slate-600'}`}>
                        {isKnown
                          ? (k === 'ctr' ? `${m.value!.toFixed(2)}%`
                            : ['spend', 'cpl', 'cpc', 'cpm', 'costPerPurchase', 'costPerPostscriptSignup', 'revenue'].includes(k) ? `$${m.value!.toFixed(2)}`
                            : m.value!.toLocaleString())
                          : '—'}
                      </div>
                      <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">{METRIC_LABELS[k]}</div>
                      {(m?.state === 'missing' || m?.state === 'stale-fallback') && (
                        <div className="text-[8px] font-mono text-yellow-600/60 mt-0.5">missing</div>
                      )}
                    </div>
                  );
                })}
                {title === 'Landing Page' && knownValue(readout, 'lpViews') !== null && knownValue(readout, 'clicks') !== null && knownValue(readout, 'clicks')! > 0 && (
                  <div className="text-center bg-[#0a1018] rounded-lg px-2 py-2">
                    <div className="text-xs font-bold font-mono text-slate-200">
                      {Math.round((knownValue(readout, 'lpViews')! / knownValue(readout, 'clicks')!) * 100)}%
                    </div>
                    <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">LP Rate</div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {/* Missing fields section */}
        {readout.source === 'snapshot' && readout.missingFromSnapshot.length > 0 && (
          <div data-testid="missing-fields-section">
            <div className="text-[9px] font-mono text-yellow-600/60 uppercase tracking-widest mb-1">Missing from latest snapshot</div>
            <p className="text-[10px] font-mono text-slate-500">
              {readout.missingFromSnapshot.filter(k => readout.metrics[k]?.state !== 'not-applicable').map(k => METRIC_LABELS[k]).join(' · ')}
            </p>
            {readout.staleStoredFields.length > 0 && (
              <p className="text-[10px] font-mono text-slate-600 mt-1">
                Stored historical values exist for {readout.staleStoredFields.map(k => METRIC_LABELS[k]).join(', ')} — older data, not shown as current truth.
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Since Last Update ── */}
      {hasChange && (
        <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(34,211,238,0.03)', border: '1px solid rgba(6,182,212,0.12)' }}>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Since Last Update</span>
            {diagnosis && (
              <span className={`text-[10px] font-mono ${diagnosis.color}`}>{diagnosis.label}</span>
            )}
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            {spendDelta !== undefined && spendDelta !== 0 && (
              <div className="text-center">
                <div className={`text-sm font-bold font-mono ${spendDelta > 0 ? 'text-cyan-400' : 'text-slate-400'}`}>
                  {spendDelta > 0 ? '+' : ''}${Math.abs(spendDelta).toFixed(0)}
                </div>
                <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">Spend</div>
              </div>
            )}
            {leadsDelta !== undefined && leadsDelta !== 0 && (
              <div className="text-center">
                <div className={`text-sm font-bold font-mono ${leadsDelta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {leadsDelta > 0 ? '+' : ''}{leadsDelta}
                </div>
                <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">Leads</div>
              </div>
            )}
            {cplDelta !== undefined && cplDelta !== 0 && (
              <div className="text-center">
                <div className={`text-sm font-bold font-mono ${cplDelta < 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {cplDelta > 0 ? '+' : ''}${Math.abs(cplDelta).toFixed(2)}
                </div>
                <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">CPL change</div>
              </div>
            )}
            {clicksDelta !== undefined && clicksDelta !== 0 && (
              <div className="text-center">
                <div className={`text-sm font-bold font-mono ${clicksDelta > 0 ? 'text-cyan-400' : 'text-red-400'}`}>
                  {clicksDelta > 0 ? '+' : ''}{clicksDelta}
                </div>
                <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">Clicks</div>
              </div>
            )}
            {prevSnap && latestSnap && latestSnap.cpl !== undefined && prevSnap.cpl !== undefined && (
              <div className="text-center ml-auto">
                <div className="text-xs font-mono text-slate-500">
                  ${prevSnap.cpl.toFixed(2)} → <span className={latestSnap.cpl <= prevSnap.cpl ? 'text-green-400' : 'text-red-400'}>${latestSnap.cpl.toFixed(2)}</span>
                </div>
                <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">CPL trend</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── KPI Scores + Heatmap Table ── */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">KPI Performance</div>
          {latestSnap && (
            <span className="text-[9px] font-mono text-cyan-500/50">
              from {latestSnap.reportingWindowLabel ?? `snapshot ${new Date(latestSnap.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}`}
            </span>
          )}
        </div>

        {/* Score chips — quick scan row */}
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'CPL', score: cplScore },
            { label: 'CTR', score: ctrScore },
            { label: 'CPC', score: cpcScore },
            { label: 'CPM', score: cpmScore },
            { label: 'LP→Page', score: lpvScore },
          ].map(({ label, score }) => (
            <div key={label} className={`rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 border ${kpiStatusBg(score.status)}`} title={score.reason}>
              <div className={`text-[10px] font-mono font-bold ${kpiStatusColor(score.status)}`}>{score.label}</div>
              <div className="text-[9px] text-slate-600 uppercase tracking-wider">{label}</div>
            </div>
          ))}
        </div>

        {/* Heatmap table — readout-driven; missing fields stay '—', never stored fallback */}
        <KpiHeatmapTable
          readout={readout}
          prevSnap={prevSnap}
          targetCpl={adSets.find(a => a.targetCpl)?.targetCpl}
        />
      </div>

      {/* ── Media Buyer Read ── */}
      {(latestSnap || kpiSpend > 0) && (
        <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(14,28,51,0.5)', border: '1px solid rgba(6,182,212,0.10)' }}>
          <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest mb-2">Media Buyer Read</div>
          <div className="space-y-1.5">
            {diagnosis && (
              <div className="flex items-start gap-2">
                <span className={`text-[10px] font-mono font-bold shrink-0 ${diagnosis.color}`}>{diagnosis.label}</span>
              </div>
            )}
            {cplScore.status !== 'gray' && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <span className={`font-mono font-semibold ${kpiStatusColor(cplScore.status)} mr-1`}>CPL:</span>
                {cplScore.reason}
              </p>
            )}
            {ctrScore.status !== 'gray' && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <span className={`font-mono font-semibold ${kpiStatusColor(ctrScore.status)} mr-1`}>CTR:</span>
                {ctrScore.reason}
              </p>
            )}
            {cpcScore.status !== 'gray' && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <span className={`font-mono font-semibold ${kpiStatusColor(cpcScore.status)} mr-1`}>CPC:</span>
                {cpcScore.reason}
              </p>
            )}
            {cpmScore.status !== 'gray' && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <span className={`font-mono font-semibold ${kpiStatusColor(cpmScore.status)} mr-1`}>CPM:</span>
                {cpmScore.reason}
              </p>
            )}
            {lpvScore.status !== 'gray' && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <span className={`font-mono font-semibold ${kpiStatusColor(lpvScore.status)} mr-1`}>LP→Page:</span>
                {lpvScore.reason}
              </p>
            )}
            {!diagnosis && cplScore.status === 'gray' && ctrScore.status === 'gray' && (
              <p className="text-[11px] text-slate-600 italic">Not enough data to read. Add a metric snapshot to unlock analysis.</p>
            )}
          </div>
        </div>
      )}

      {/* ── Charts (CPL & spend trend over time) ── */}
      {visibleUpdates.length >= 2 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {historyForChart.some(d => d.value > 0) && (
            <div className="card-sm">
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">CPL Trend</div>
              <MiniLineChart
                data={historyForChart}
                color="#22d3ee"
                prefix="$"
                target={kpiCpl && kpiCpl > 0 ? [0, (latestSnap?.cpl ?? kpiCpl) * 1.2] : undefined}
                height={80}
              />
            </div>
          )}
          {spendHistory.some(d => d.value > 0) && (
            <div className="card-sm">
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Spend Trend</div>
              <MiniLineChart data={spendHistory} color="#818cf8" prefix="$" height={80} />
            </div>
          )}
        </div>
      )}

      {/* ── Ad Sets / Batches ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">
            Ad Sets / Batches ({adSets.length})
          </div>
          <button
            onClick={() => { setShowAddAdSet(true); setEditingAdSet(null); setAdSetForm(defaultAdSetForm()); }}
            className="text-[11px] text-cyan-500 hover:text-cyan-300 font-mono transition-all"
          >
            + Add Batch
          </button>
        </div>

        {/* Add/Edit Ad Set form */}
        {(showAddAdSet || editingAdSet) && (
          <div className={`${formBorder} mb-3`}>
            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">{editingAdSet ? 'Edit Batch' : 'New Batch'}</div>
            <div className={inputRow}>
              <div className="col-span-2 sm:col-span-1">
                <label className="form-label">Name</label>
                <input type="text" value={adSetForm.name} onChange={e => setAdSetForm(f => ({ ...f, name: e.target.value }))} className="form-input" placeholder="Batch 1 — Broad" />
              </div>
              <div>
                <label className="form-label">Status</label>
                <select value={adSetForm.status} onChange={e => setAdSetForm(f => ({ ...f, status: e.target.value as AdSetStatus }))} className="form-input">
                  {(Object.keys(ADSET_STATUS_LABELS) as AdSetStatus[]).map(s => (
                    <option key={s} value={s}>{ADSET_STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Target CPL ($)</label>
                <input type="number" step="0.01" value={adSetForm.targetCpl} onChange={e => setAdSetForm(f => ({ ...f, targetCpl: e.target.value }))} className="form-input" placeholder="4.00" />
              </div>
              <div className="col-span-2 sm:col-span-2">
                <label className="form-label">Audience</label>
                <input type="text" value={adSetForm.audience} onChange={e => setAdSetForm(f => ({ ...f, audience: e.target.value }))} className="form-input" placeholder="Broad / streetwear interest" />
              </div>
              <div>
                <label className="form-label">Optimization Event</label>
                <input type="text" value={adSetForm.optimizationEvent} onChange={e => setAdSetForm(f => ({ ...f, optimizationEvent: e.target.value }))} className="form-input" placeholder="Leads" />
              </div>
            </div>
            <div>
              <label className="form-label">Notes</label>
              <textarea value={adSetForm.notes} onChange={e => setAdSetForm(f => ({ ...f, notes: e.target.value }))} className="form-input" rows={2} />
            </div>
            <div className="flex gap-2">
              <button onClick={saveAdSet} className="btn-primary btn-sm">Save</button>
              <button onClick={() => { setShowAddAdSet(false); setEditingAdSet(null); }} className="btn-ghost btn-sm">Cancel</button>
            </div>
          </div>
        )}

        {adSets.length === 0 && !showAddAdSet && (
          <div className="empty-state border border-slate-800/50 rounded-xl">
            <div className="empty-state-icon">◫</div>
            <p className="empty-state-label">No ad sets yet. Add a batch to track creative performance.</p>
          </div>
        )}

        {adSets.map(adSet => {
          const adSetCreatives = creatives.filter(c => c.adSetId === adSet.id);
          const isExpanded = expandedAdSet === adSet.id;

          return (
            <div key={adSet.id} className="mb-3 rounded-xl" style={{ border: '1px solid rgba(6,182,212,0.12)' }}>
              {/* Ad Set header */}
              <div
                className="flex items-center justify-between px-4 py-3 cursor-pointer"
                onClick={() => setExpandedAdSet(isExpanded ? null : adSet.id)}
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-sm font-semibold text-white">{adSet.name}</span>
                  <span className={STATUS_BADGE[adSet.status]}>{ADSET_STATUS_LABELS[adSet.status]}</span>
                  {adSet.targetCpl && (
                    <span className="text-[10px] font-mono text-slate-600">Target CPL: ${adSet.targetCpl}</span>
                  )}
                  <span className="text-[10px] font-mono text-slate-700">{adSetCreatives.length} creative{adSetCreatives.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={e => { e.stopPropagation(); startEditAdSet(adSet); }} className="text-[11px] text-slate-600 hover:text-slate-300 transition-all">Edit</button>
                  <button
                    onClick={e => { e.stopPropagation(); if (confirm(`Delete "${adSet.name}"?`)) onDeleteAdSet(adSet.id); }}
                    className="text-[11px] text-slate-700 hover:text-red-400 transition-all"
                  >✕</button>
                  <span className="text-slate-700 text-sm">{isExpanded ? '▲' : '▼'}</span>
                </div>
              </div>

              {/* Creatives */}
              {isExpanded && (
                <div className="border-t border-slate-800/50 px-4 pt-3 pb-4 space-y-3">
                  {adSet.audience && (
                    <p className="text-xs text-slate-600 font-mono">Audience: {adSet.audience}</p>
                  )}

                  {/* Ad Set snapshot metrics (populated via CSV import) */}
                  {(adSet.spend || adSet.leads) && (
                    <div className="rounded-lg px-3 py-2" style={{ background: 'rgba(34,211,238,0.03)', border: '1px solid rgba(6,182,212,0.1)' }}>
                      <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1.5">Batch Snapshot</div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {[
                          { label: 'Spend', val: adSet.spend ? fmtMoney(adSet.spend) : '—' },
                          { label: 'Leads', val: adSet.leads ? fmtNum(adSet.leads) : '—' },
                          { label: 'CPL', val: adSet.cpl ? fmtMoney(adSet.cpl) : (adSet.spend && adSet.leads && adSet.leads > 0 ? fmtMoney(adSet.spend / adSet.leads) : '—') },
                          { label: 'Clicks', val: adSet.clicks ? fmtNum(adSet.clicks) : '—' },
                          { label: 'LP Views', val: adSet.landingPageViews ? fmtNum(adSet.landingPageViews) : '—' },
                          { label: 'CTR', val: adSet.ctr ? fmtPct(adSet.ctr) : '—' },
                        ].map(({ label, val }) => (
                          <div key={label} className="text-center">
                            <div className="text-xs font-bold font-mono text-slate-300">{val}</div>
                            <div className="text-[9px] text-slate-700 uppercase tracking-wider mt-0.5">{label}</div>
                          </div>
                        ))}
                      </div>
                      {adSet.budget && <div className="text-[9px] text-slate-700 font-mono mt-1.5">Budget: ${adSet.budget}/day · {adSet.budgetType ?? 'daily'}</div>}
                      {adSet.attribution && <div className="text-[9px] text-slate-600 font-mono">Attribution: {adSet.attribution}</div>}
                    </div>
                  )}

                  {/* Add creative button */}
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest">
                      Creatives / Videos
                      {creativeReadout.fromSnapshot && (
                        <span className="ml-2 normal-case tracking-normal text-cyan-500/50">
                          metrics from snapshot {new Date(creativeReadout.fromSnapshot.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => { setShowAddCreative(adSet.id); setEditingCreative(null); setCreativeForm(defaultCreativeForm()); }}
                      className="text-[11px] text-cyan-500 hover:text-cyan-300 font-mono"
                    >
                      + Add Creative
                    </button>
                  </div>

                  {/* Creative form */}
                  {(showAddCreative === adSet.id || (editingCreative && editingCreative.adSetId === adSet.id)) && (
                    <div className={formBorder}>
                      <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                        {editingCreative ? 'Edit Creative' : 'New Creative'}
                      </div>
                      <div className={inputRow}>
                        <div className="col-span-2">
                          <label className="form-label">Name</label>
                          <input type="text" value={creativeForm.name} onChange={e => setCreativeForm(f => ({ ...f, name: e.target.value }))} className="form-input" placeholder="UGC Video v1" />
                        </div>
                        <div>
                          <label className="form-label">Type</label>
                          <select value={creativeForm.type} onChange={e => setCreativeForm(f => ({ ...f, type: e.target.value as CreativeType }))} className="form-input">
                            {(Object.keys(CREATIVE_TYPE_LABELS) as CreativeType[]).map(t => (
                              <option key={t} value={t}>{CREATIVE_TYPE_LABELS[t]}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="form-label">Status</label>
                          <select value={creativeForm.status} onChange={e => setCreativeForm(f => ({ ...f, status: e.target.value as CreativeStatus }))} className="form-input">
                            {(['testing','active','paused','winner','loser','archived'] as CreativeStatus[]).map(s => (
                              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-2 sm:col-span-3">
                          <label className="form-label">Hook</label>
                          <input type="text" value={creativeForm.hook} onChange={e => setCreativeForm(f => ({ ...f, hook: e.target.value }))} className="form-input" placeholder="First 3 seconds..." />
                        </div>
                      </div>
                      <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest pt-1">Metrics</div>
                      <div className={inputRow}>
                        {[
                          { label: 'Spend ($)', key: 'spend' as const },
                          { label: 'Leads', key: 'leads' as const },
                          { label: 'CPL ($)', key: 'cpl' as const },
                          { label: 'Clicks', key: 'clicks' as const },
                          { label: 'LP Views', key: 'landingPageViews' as const },
                          { label: 'Impressions', key: 'impressions' as const },
                          { label: 'CTR (%)', key: 'ctr' as const },
                          { label: 'CPC ($)', key: 'cpc' as const },
                          { label: 'CPM ($)', key: 'cpm' as const },
                        ].map(({ label, key }) => (
                          <div key={key}>
                            <label className="form-label">{label}</label>
                            <input type="number" step="any" value={creativeForm[key]} onChange={e => setCreativeForm(f => ({ ...f, [key]: e.target.value }))} className="form-input" placeholder="0" />
                          </div>
                        ))}
                      </div>
                      <div>
                        <label className="form-label">Notes</label>
                        <textarea value={creativeForm.notes} onChange={e => setCreativeForm(f => ({ ...f, notes: e.target.value }))} className="form-input" rows={2} />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => saveCreative(adSet.id)} className="btn-primary btn-sm">Save</button>
                        <button onClick={() => { setShowAddCreative(null); setEditingCreative(null); }} className="btn-ghost btn-sm">Cancel</button>
                      </div>
                    </div>
                  )}

                  {adSetCreatives.length === 0 && showAddCreative !== adSet.id && !editingCreative && (
                    <p className="text-xs text-slate-700 font-mono italic">No creatives yet.</p>
                  )}

                  {/* Creative cards — metrics/status from latest non-excluded snapshot when available */}
                  <div className="space-y-2">
                    {adSetCreatives.map(cr => {
                      const ro = creativeReadoutById.get(cr.id);
                      const m = ro ?? {
                        status: cr.status, spend: cr.spend, leads: cr.leads,
                        cpl: cr.cpl || (cr.spend > 0 && cr.leads > 0 ? cr.spend / cr.leads : 0),
                        clicks: cr.clicks, ctr: cr.ctr, cpm: cr.cpm, landingPageViews: cr.landingPageViews,
                        impressions: cr.impressions, source: 'structure' as const,
                      };
                      const displayStatus = (m.status in CREATIVE_STATUS_BADGE ? m.status : cr.status) as CreativeStatus;
                      const crCplScore = scoreCpl(m.cpl, adSet.targetCpl, m.leads, m.spend);
                      const crCtrScore = scoreCtr(m.ctr, m.impressions);

                      return (
                        <div key={cr.id} className="rounded-lg px-3 py-3 space-y-2" style={{ background: '#0a1018', border: '1px solid rgba(6,182,212,0.08)' }}>
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-white">{cr.name}</span>
                              <span className="text-[10px] font-mono text-slate-600 bg-slate-800/50 px-1.5 py-0.5 rounded">{CREATIVE_TYPE_LABELS[cr.type]}</span>
                              <span className={CREATIVE_STATUS_BADGE[displayStatus]}>{displayStatus}</span>
                              {m.source === 'snapshot' && (
                                <span className="text-[9px] font-mono text-cyan-500/40" title="Metrics from latest non-excluded snapshot">◉ snapshot</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <button onClick={() => startEditCreative(cr)} className="text-[11px] text-slate-600 hover:text-slate-300 transition-all">Edit</button>
                              <button onClick={() => { if (confirm(`Delete "${cr.name}"?`)) onDeleteCreative(cr.id); }} className="text-[11px] text-slate-700 hover:text-red-400 transition-all">✕</button>
                            </div>
                          </div>
                          {cr.hook && <p className="text-xs text-slate-500 italic">&ldquo;{cr.hook}&rdquo;</p>}
                          {cr.notes && !cr.hook && <p className="text-xs text-slate-600 italic">{cr.notes}</p>}
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                            {[
                              { label: 'Spend', val: fmtMoney(m.spend) },
                              { label: 'Leads', val: fmtNum(m.leads) },
                              { label: 'CPL', val: fmtMoney(m.cpl), score: crCplScore },
                              { label: 'Clicks', val: fmtNum(m.clicks) },
                              { label: 'CTR', val: fmtPct(m.ctr), score: crCtrScore },
                              { label: 'LP Views', val: fmtNum(m.landingPageViews) },
                            ].map(({ label, val, score }) => (
                              <div key={label} className="text-center" title={score?.reason}>
                                <div className={`text-xs font-bold font-mono ${score ? kpiStatusColor(score.status) : 'text-slate-300'}`}>{val}</div>
                                <div className="text-[9px] text-slate-700 uppercase tracking-wider mt-0.5">{label}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Creative comparison callout — uses snapshot-derived metrics */}
                  {(() => {
                    const withData = adSetCreatives
                      .map(c => {
                        const ro = creativeReadoutById.get(c.id);
                        return { id: c.id, name: c.name, spend: ro?.spend ?? c.spend, cpl: ro?.cpl ?? c.cpl };
                      })
                      .filter(c => c.spend > 0 && c.cpl > 0);
                    if (withData.length < 2) return null;
                    const sorted = [...withData].sort((a, b) => a.cpl - b.cpl);
                    const best = sorted[0];
                    const worst = sorted[sorted.length - 1];
                    if (best.id === worst.id) return null;
                    return (
                      <div className="rounded-lg px-3 py-2 flex items-center gap-4 flex-wrap" style={{ background: 'rgba(74,222,128,0.03)', border: '1px solid rgba(74,222,128,0.1)' }}>
                        <div>
                          <div className="text-[9px] font-mono text-green-500/60 uppercase tracking-wider mb-0.5">Best CPL</div>
                          <div className="text-xs font-mono text-green-400">{best.name} · ${best.cpl.toFixed(2)}</div>
                        </div>
                        <div>
                          <div className="text-[9px] font-mono text-red-500/60 uppercase tracking-wider mb-0.5">Highest CPL</div>
                          <div className="text-xs font-mono text-red-400">{worst.name} · ${worst.cpl.toFixed(2)}</div>
                        </div>
                        <div className="text-[9px] font-mono text-slate-700 ml-auto">
                          Δ ${(worst.cpl - best.cpl).toFixed(2)} across {withData.length} creatives
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Update History ── */}
      <div>
        <button
          onClick={() => setShowHistory(h => !h)}
          className="flex items-center gap-2 text-[10px] font-mono text-slate-600 hover:text-slate-400 uppercase tracking-widest transition-all mb-2"
        >
          <span>{showHistory ? '▼' : '▶'}</span>
          Update History ({updates.length}{updates.some(u => u.ignored) ? ` · ${updates.filter(u => u.ignored).length} excluded` : ''})
        </button>

        {showHistory && (
          <div className="space-y-2">
            {updates.length === 0 && <p className="text-xs text-slate-700 italic font-mono">No updates recorded yet.</p>}
            {updates.map((u) => {
              // Determine position within visible (non-ignored) array
              const visIdx = visibleUpdates.findIndex(v => v.id === u.id);
              const isLatestVisible = visIdx === 0;
              const isPrevVisible = visIdx === 1;
              const olderVisible = visIdx >= 0 ? visibleUpdates[visIdx + 1] : undefined;
              const isEditing = editingUpdate === u.id;

              const entrySpendDelta = u.spend !== undefined && olderVisible?.spend !== undefined
                ? +((u.spend - olderVisible.spend).toFixed(2)) : undefined;
              const entryLeadsDelta = u.leads !== undefined && olderVisible?.leads !== undefined
                ? u.leads - olderVisible.leads : undefined;
              const entryCplDelta = u.cpl !== undefined && olderVisible?.cpl !== undefined
                ? +((u.cpl - olderVisible.cpl).toFixed(2)) : undefined;

              const borderColor = u.ignored ? 'rgba(100,116,139,0.15)' : isLatestVisible ? 'rgba(34,211,238,0.15)' : 'rgba(6,182,212,0.07)';

              return (
                <div key={u.id} className="rounded-lg" style={{ background: u.ignored ? 'rgba(15,15,20,0.7)' : '#0a1018', border: `1px solid ${borderColor}` }}>
                  {/* Card header */}
                  <div className="flex items-center justify-between flex-wrap gap-2 px-3 py-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-600'}`}>
                        {new Date(u.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        {u.reportingWindowLabel && <span className="text-slate-700 ml-1">· {u.reportingWindowLabel}</span>}
                      </span>
                      {u.ignored
                        ? <span className="badge bg-slate-700/30 text-slate-600 border-slate-700/30 text-[9px] py-0">Excluded</span>
                        : isLatestVisible
                          ? <span className="badge badge-active text-[9px] py-0">Latest</span>
                          : isPrevVisible
                            ? <span className="badge badge-waiting text-[9px] py-0">Previous</span>
                            : null
                      }
                      {u.isManualCorrection && (
                        <span className="badge bg-purple-500/10 text-purple-400 border-purple-500/20 text-[9px] py-0">Corrected</span>
                      )}
                      <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                        u.sourceType === 'manual' ? 'bg-slate-700/40 text-slate-500'
                        : u.sourceType === 'pasted-text' ? 'bg-cyan-500/10 text-cyan-500/70'
                        : u.sourceType === 'pasted-csv' ? 'bg-purple-500/10 text-purple-400/70'
                        : u.sourceType === 'screenshot' ? 'bg-yellow-500/10 text-yellow-500/70'
                        : u.sourceType === 'intake-routed' || u.sourceType === 'analytics-intake' ? 'bg-green-500/10 text-green-400/70'
                        : u.sourceType === 'future-api' ? 'bg-blue-500/10 text-blue-400/70'
                        : 'bg-slate-700/40 text-slate-500'
                      }`}>
                        {u.sourceType}
                      </span>
                      {u.rawText && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800/60 text-slate-600" title="Raw pasted source is stored with this snapshot">
                          raw saved
                        </span>
                      )}
                    </div>
                    {/* Actions */}
                    {(onUpdateUpdate || onDeleteUpdate) && (
                      <div className="flex items-center gap-3 flex-shrink-0">
                        {onUpdateUpdate && (
                          <button
                            onClick={() => isEditing ? setEditingUpdate(null) : startEditUpdate(u)}
                            className="text-[10px] font-mono text-slate-600 hover:text-slate-300 transition-all"
                          >
                            {isEditing ? 'Cancel' : 'Edit'}
                          </button>
                        )}
                        {onUpdateUpdate && (
                          <button
                            onClick={() => onUpdateUpdate(u.id, { ignored: !u.ignored }, isLatestVisible)}
                            className={`text-[10px] font-mono transition-all ${u.ignored ? 'text-cyan-600 hover:text-cyan-400' : 'text-slate-700 hover:text-yellow-400'}`}
                          >
                            {u.ignored ? 'Restore' : 'Exclude'}
                          </button>
                        )}
                        {onDeleteUpdate && (
                          <button
                            onClick={() => { if (confirm('Delete this snapshot permanently?')) onDeleteUpdate(u.id); }}
                            className="text-[10px] font-mono text-slate-800 hover:text-red-400 transition-all"
                          >✕</button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Snapshot totals */}
                  {!isEditing && (
                    <div className="px-3 pb-2.5 space-y-1">
                      <div className="flex items-center gap-4 flex-wrap">
                        {u.spend !== undefined && <span className={`text-xs font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-400'}`}>Spend: ${u.spend.toFixed(2)}</span>}
                        {u.leads !== undefined && <span className={`text-xs font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-400'}`}>Leads: {u.leads}</span>}
                        {u.cpl !== undefined && <span className={`text-xs font-mono ${u.ignored ? 'text-slate-700' : 'text-cyan-400/80'}`}>CPL: ${u.cpl.toFixed(2)}</span>}
                        {u.clicks !== undefined && <span className={`text-[10px] font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-500'}`}>Clicks: {u.clicks}</span>}
                        {u.landingPageViews !== undefined && <span className={`text-[10px] font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-500'}`}>LPV: {u.landingPageViews}</span>}
                        {u.ctr !== undefined && <span className={`text-[10px] font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-500'}`}>CTR: {u.ctr.toFixed(2)}%</span>}
                        {u.cpc !== undefined && <span className={`text-[10px] font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-500'}`}>CPC: ${u.cpc.toFixed(2)}</span>}
                        {u.cpm !== undefined && <span className={`text-[10px] font-mono ${u.ignored ? 'text-slate-700' : 'text-slate-500'}`}>CPM: ${u.cpm.toFixed(2)}</span>}
                        {u.fileName && <span className="text-xs font-mono text-yellow-400/40">📎 {u.fileName}</span>}
                      </div>

                      {/* Delta vs previous visible */}
                      {!u.ignored && olderVisible && (entrySpendDelta !== undefined || entryLeadsDelta !== undefined) && (
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="text-[9px] font-mono text-slate-700 uppercase tracking-wider">vs prev:</span>
                          {entrySpendDelta !== undefined && entrySpendDelta !== 0 && (
                            <span className={`text-[10px] font-mono ${entrySpendDelta > 0 ? 'text-cyan-400/60' : 'text-slate-500'}`}>
                              {entrySpendDelta > 0 ? '+' : ''}${Math.abs(entrySpendDelta).toFixed(0)} spend
                            </span>
                          )}
                          {entryLeadsDelta !== undefined && entryLeadsDelta !== 0 && (
                            <span className={`text-[10px] font-mono ${entryLeadsDelta > 0 ? 'text-green-400/60' : 'text-red-400/60'}`}>
                              {entryLeadsDelta > 0 ? '+' : ''}{entryLeadsDelta} leads
                            </span>
                          )}
                          {entryCplDelta !== undefined && entryCplDelta !== 0 && (
                            <span className={`text-[10px] font-mono ${entryCplDelta < 0 ? 'text-green-400/60' : 'text-red-400/60'}`}>
                              CPL {entryCplDelta > 0 ? '+' : ''}${entryCplDelta.toFixed(2)}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Correction note */}
                      {u.correctionNote && (
                        <p className="text-[10px] font-mono text-purple-400/60 italic">Note: {u.correctionNote}</p>
                      )}
                      {!u.correctionNote && u.diagnosisSummary && (
                        <p className="text-[10px] text-slate-700 italic">{u.diagnosisSummary.slice(0, 100)}</p>
                      )}
                      {u.warnings.length > 0 && (
                        <p className="text-[10px] text-yellow-500/50">⚠ {u.warnings[0]}</p>
                      )}
                    </div>
                  )}

                  {/* Inline edit form */}
                  {isEditing && (
                    <div className="px-3 pb-3 pt-1 border-t border-slate-800/40 space-y-3">
                      <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Edit Snapshot</div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <div className="col-span-2 sm:col-span-3">
                          <label className="form-label">Reporting Window</label>
                          <input type="text" value={updateEditForm.reportingWindowLabel} onChange={e => setUpdateEditForm(f => ({ ...f, reportingWindowLabel: e.target.value }))} className="form-input" placeholder="Jun 1–8" />
                        </div>
                        {[
                          { label: 'Spend ($)', key: 'spend' as const },
                          { label: 'Leads', key: 'leads' as const },
                          { label: 'CPL ($)', key: 'cpl' as const },
                          { label: 'Clicks', key: 'clicks' as const },
                          { label: 'LP Views', key: 'landingPageViews' as const },
                          { label: 'Impressions', key: 'impressions' as const },
                          { label: 'CTR (%)', key: 'ctr' as const },
                          { label: 'CPC ($)', key: 'cpc' as const },
                          { label: 'CPM ($)', key: 'cpm' as const },
                        ].map(({ label, key }) => (
                          <div key={key}>
                            <label className="form-label">{label}</label>
                            <input type="number" step="any" value={updateEditForm[key]} onChange={e => setUpdateEditForm(f => ({ ...f, [key]: e.target.value }))} className="form-input" />
                          </div>
                        ))}
                        <div>
                          <label className="form-label">Source Type</label>
                          <select value={updateEditForm.sourceType} onChange={e => setUpdateEditForm(f => ({ ...f, sourceType: e.target.value }))} className="form-input">
                            {['manual','pasted-text','pasted-csv','screenshot','analytics-intake','intake-routed','future-api'].map(t => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-2">
                          <label className="form-label">Correction Note</label>
                          <input type="text" value={updateEditForm.correctionNote} onChange={e => setUpdateEditForm(f => ({ ...f, correctionNote: e.target.value }))} className="form-input" placeholder="Why this was edited..." />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => saveUpdateEdit(u.id, isLatestVisible)} className="btn-primary btn-sm">Save</button>
                        <button onClick={() => setEditingUpdate(null)} className="btn-ghost btn-sm">Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
