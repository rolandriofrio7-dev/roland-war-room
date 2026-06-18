'use client';

import { useState } from 'react';
import { useAds } from '@/lib/adsStore';
import { useClients } from '@/lib/clientsStore';
import { useAdSets, useCreatives, useMetricUpdates } from '@/lib/adsCampaignStore';
import type { AdCampaign, AdRecommendation, DataQuality, MetaObjective } from '@/lib/types';
import type { MetricUpdate, AdSetImportRow, CreativeImportRow } from '@/lib/adsCampaignTypes';
import { getCurrentCampaignReadout, knownValue, staleValue, METRIC_LABELS } from '@/lib/adsReadout';
import type { CampaignReadout, MetricKey, DisplayObjective, MetricReading } from '@/lib/adsReadout';
import Modal from '@/components/Modal';
import CampaignForm from '@/components/CampaignForm';
import ErrorBoundary from '@/components/ErrorBoundary';
import UpdateMetricsModal from '@/components/ads/UpdateMetricsModal';
import CampaignBreakdown from '@/components/ads/CampaignBreakdown';

const REC_BADGE: Record<AdRecommendation, string> = {
  'Keep running': 'badge badge-active',
  Kill: 'badge bg-red-500/10 text-red-400 border border-red-500/20',
  Scale: 'badge bg-green-500/10 text-green-400 border border-green-500/20',
  'Duplicate / test': 'badge bg-purple-500/10 text-purple-400 border border-purple-500/20',
  'Needs more data': 'badge badge-waiting',
};

const QUALITY_COLOR: Record<DataQuality, string> = {
  Strong: 'text-green-400',
  Limited: 'text-yellow-400',
  'Too early': 'text-orange-400',
  Unknown: 'text-slate-500',
};

const OBJ_BADGE: Record<MetaObjective, string> = {
  Awareness: 'badge bg-blue-500/10 text-blue-400 border border-blue-800/40',
  Traffic: 'badge bg-purple-500/10 text-purple-400 border border-purple-800/40',
  Engagement: 'badge bg-pink-500/10 text-pink-400 border border-pink-800/40',
  Leads: 'badge bg-cyan-500/10 text-cyan-400 border border-cyan-800/40',
  'App promotion': 'badge bg-orange-500/10 text-orange-400 border border-orange-800/40',
  Sales: 'badge bg-green-500/10 text-green-400 border border-green-800/40',
};

// Collapsed-card KPI sets per display objective (readout-driven — the card
// never pretends every campaign shares one metric schema; details live in
// the opened breakdown)
const KPI_SETS: Record<DisplayObjective, MetricKey[]> = {
  leads: ['spend', 'leads', 'cpl', 'cpc', 'clicks', 'lpViews'],
  smsSignups: ['spend', 'postscriptSignups', 'costPerPostscriptSignup', 'cpc', 'clicks', 'lpViews'],
  purchases: ['spend', 'purchases', 'costPerPurchase', 'revenue', 'cpc', 'ctr'],
  traffic: ['spend', 'clicks', 'cpc', 'ctr', 'lpViews', 'cpm'],
  unknown: ['spend', 'clicks', 'cpc', 'ctr', 'impressions', 'cpm'],
};

const MONEY_KEYS = new Set<MetricKey>(['spend', 'cpl', 'cpc', 'cpm', 'costPerPurchase', 'costPerPostscriptSignup', 'revenue']);

function formatMetricValue(key: MetricKey, value: number): string {
  if (key === 'ctr') return `${value.toFixed(2)}%`;
  if (MONEY_KEYS.has(key)) return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

// State hint shown under a non-known metric cell — missing data is labeled,
// never silently filled or faked.
function metricStateHint(m: MetricReading | undefined): { text: string; title: string } | null {
  if (!m || m.state === 'known') return null;
  if (m.state === 'missing') return { text: 'missing', title: 'Missing from latest snapshot — not in the last CSV/update' };
  if (m.state === 'stale-fallback') return { text: 'missing', title: `Missing from latest snapshot. Stored historical value (${m.value !== null ? formatMetricValue(m.key, m.value) : '—'}) is older and not shown as current truth.` };
  return { text: 'n/a', title: 'Not applicable to this campaign objective' };
}

function fmt(n: number, prefix = ''): string {
  if (!n) return '—';
  return `${prefix}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function isGoodMetric(key: MetricKey, v: number): boolean {
  if (key === 'cpl') return v > 0 && v <= 4;
  if (key === 'costPerPostscriptSignup') return v > 0 && v <= 5;
  if (key === 'cpc') return v > 0 && v < 1.5;
  if (key === 'ctr') return v >= 2;
  return false;
}

const SNAP_SOURCE_LABELS: Record<string, string> = {
  'manual': 'manual entry',
  'pasted-text': 'pasted text',
  'pasted-csv': 'pasted CSV',
  'screenshot': 'screenshot',
  'analytics-intake': 'intake-routed',
  'intake-routed': 'intake-routed',
  'future-api': 'API',
};

// Gauge bounds per objective
const GAUGE_CONFIG: Record<MetaObjective, { max: number; goodMin: number; goodMax: number }> = {
  Awareness: { max: 30, goodMin: 0, goodMax: 15 },
  Traffic: { max: 5, goodMin: 0, goodMax: 1.5 },
  Engagement: { max: 0.5, goodMin: 0, goodMax: 0.10 },
  Leads: { max: 10, goodMin: 2, goodMax: 4 },
  'App promotion': { max: 8, goodMin: 0, goodMax: 3 },
  Sales: { max: 50, goodMin: 0, goodMax: 20 },
};

const GAUGE_LABEL: Record<MetaObjective, string> = {
  Awareness: 'CPM — $0–$15 target',
  Traffic: 'CPC — $0–$1.50 target',
  Engagement: 'Cost/Eng. — $0–$0.10 target',
  Leads: 'CPL — $2–$4 target',
  'App promotion': 'CPI — $0–$3 target',
  Sales: 'CPA — lower is better',
};

export default function AdsPage() {
  const { campaigns, loaded, addCampaign, updateCampaign, deleteCampaign } = useAds();
  const { clients } = useClients();
  const { adSets, addAdSet, updateAdSet, deleteAdSet } = useAdSets();
  const { creatives, addCreative, updateCreative, deleteCreative } = useCreatives();
  const { updates, addUpdate, updateUpdate, deleteUpdate } = useMetricUpdates();

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<AdCampaign | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<string | null>(null);
  const [updatingMetrics, setUpdatingMetrics] = useState<AdCampaign | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  function handleMetricsUpdate(
    campaignId: string,
    campaignUpdate: Partial<AdCampaign>,
    metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'>,
    adSetImports?: AdSetImportRow[],
    creativeImports?: CreativeImportRow[],
    parentAdSetId?: string,
  ) {
    // Stored campaign fields are NEVER auto-synced from snapshots. The only
    // stored-field write here is the Manual Entry tab's explicit user-typed
    // values (campaignUpdate). Dashboard truth derives from the snapshot.
    if (Object.keys(campaignUpdate).length > 0) {
      updateCampaign(campaignId, campaignUpdate);
    }
    addUpdate({ ...metricUpdate, campaignId });

    // Upsert ad sets
    const adSetIdByName: Record<string, string> = {};
    if (adSetImports && adSetImports.length > 0) {
      for (const imp of adSetImports) {
        const existing = adSets.find(
          a => a.campaignId === campaignId && a.name.toLowerCase() === imp.name.toLowerCase()
        );
        if (existing) {
          updateAdSet(existing.id, imp.data);
          adSetIdByName[imp.name] = existing.id;
        } else {
          const newItem = addAdSet({ ...imp.data, campaignId });
          if (newItem) adSetIdByName[imp.name] = newItem.id;
        }
      }
    }

    // Upsert creatives
    if (creativeImports && creativeImports.length > 0) {
      // Resolve target adSetId for this batch
      let resolvedAdSetId = parentAdSetId || '';
      if (!resolvedAdSetId) {
        const names = Object.keys(adSetIdByName);
        if (names.length > 0) {
          resolvedAdSetId = adSetIdByName[names[0]];
        } else {
          const firstExisting = adSets.find(a => a.campaignId === campaignId);
          resolvedAdSetId = firstExisting?.id ?? '';
        }
      }
      // If still no adSetId, create a default ad set to hold the creatives
      if (!resolvedAdSetId) {
        const defaultItem = addAdSet({ campaignId, name: 'Default Ad Set', status: 'active', notes: '' });
        if (defaultItem) resolvedAdSetId = defaultItem.id;
      }

      for (const imp of creativeImports) {
        let adSetId = resolvedAdSetId;
        if (imp.adSetName && adSetIdByName[imp.adSetName]) {
          adSetId = adSetIdByName[imp.adSetName];
        }
        const existing = creatives.find(
          cr => cr.campaignId === campaignId && cr.name.toLowerCase() === imp.name.toLowerCase()
        );
        if (existing) {
          updateCreative(existing.id, { ...imp.data, adSetId });
        } else {
          addCreative({ ...imp.data, campaignId, adSetId });
        }
      }
    }

    setUpdatingMetrics(null);
  }

  // Explicit, user-confirmed sync (Part D): writes ONLY the readout's KNOWN
  // values to stored campaign fields. Missing/stale/n-a fields are never
  // written, so a sync can never overwrite stored values with blanks.
  function syncKnownFields(readout: CampaignReadout) {
    const missingLabels = readout.staleStoredFields.map(k => METRIC_LABELS[k]).join(', ');
    const ok = window.confirm(
      `This will sync only known latest snapshot values. Missing fields${missingLabels ? ` (${missingLabels})` : ''} will be left untouched.`
    );
    if (!ok) return;
    const f: Partial<AdCampaign> = {};
    const setIfKnown = (key: MetricKey, assign: (v: number) => void) => {
      const v = knownValue(readout, key);
      // Only direct snapshot/derived values — never external or stored echoes
      const src = readout.metrics[key]?.source;
      if (v !== null && (src === 'latest-snapshot' || src === 'derived')) assign(v);
    };
    setIfKnown('spend', v => { f.spend = v; });
    setIfKnown('leads', v => { f.leads = v; });
    setIfKnown('cpl', v => { f.costPerResult = v; });
    setIfKnown('clicks', v => { f.linkClicks = v; });
    setIfKnown('lpViews', v => { f.landingPageViews = v; });
    setIfKnown('impressions', v => { f.impressions = v; });
    setIfKnown('ctr', v => { f.ctr = v; });
    setIfKnown('cpc', v => { f.cpc = v; });
    setIfKnown('cpm', v => { f.cpm = v; });
    setIfKnown('purchases', v => { f.purchases = v; });
    setIfKnown('revenue', v => { f.revenue = v; });
    if (Object.keys(f).length > 0) updateCampaign(readout.campaignId, f);
  }

  // Exclude/restore/edit/delete only touch update history — stored campaign
  // fields are never auto-synced; the dashboard re-derives from the new latest.
  function handleUpdateSnapshot(
    campaignId: string,
    updateId: string,
    data: Partial<Omit<import('@/lib/adsCampaignTypes').MetricUpdate, 'id' | 'createdAt'>>,
  ) {
    void campaignId;
    updateUpdate(updateId, data);
  }

  function handleDeleteUpdate(campaignId: string, updateId: string) {
    void campaignId;
    deleteUpdate(updateId);
  }

  if (!loaded) return <div className="p-4 sm:p-8 text-slate-600 text-sm font-mono">Loading...</div>;

  // Current truth per campaign: latest non-excluded snapshot; stored fields
  // only when no snapshot exists; missing stays missing.
  const readouts = new Map<string, CampaignReadout>(
    campaigns.map(c => [c.id, getCurrentCampaignReadout(c, updates)])
  );
  const readoutList = Array.from(readouts.values());

  // Safe aggregates: only sum KNOWN values — never silently fill from stored fields
  const sumKnown = (key: MetricKey) => readoutList.reduce((acc, r) => {
    const v = knownValue(r, key);
    return v !== null ? { total: acc.total + v, count: acc.count + 1 } : acc;
  }, { total: 0, count: 0 });

  const aggSpend = sumKnown('spend');
  const aggLeads = sumKnown('leads');
  const aggPurchases = sumKnown('purchases');
  const aggRevenue = sumKnown('revenue');
  const aggPostscript = sumKnown('postscriptSignups');

  // 3rd card: prefer Leads → SMS signups → Purchases; never show Purchases
  // without known purchase data
  const resultsCard = aggLeads.count > 0
    ? { value: aggLeads.total.toLocaleString(), label: 'Total Leads', hint: '' }
    : aggPostscript.count > 0
      ? { value: aggPostscript.total.toLocaleString(), label: 'SMS Signups', hint: 'Postscript-tracked' }
      : aggPurchases.count > 0
        ? { value: aggPurchases.total.toLocaleString(), label: 'Purchases', hint: '' }
        : { value: '—', label: 'Results', hint: 'not tracked in latest snapshot' };

  // 4th card: ROAS → Avg CPL (only with known leads) → cost per SMS signup
  const efficiencyCard = aggRevenue.total > 0 && aggSpend.total > 0
    ? { value: `${(aggRevenue.total / aggSpend.total).toFixed(2)}x`, label: 'ROAS', hint: '' }
    : aggLeads.count > 0 && aggLeads.total > 0 && aggSpend.total > 0
      ? { value: `$${(aggSpend.total / aggLeads.total).toFixed(2)}`, label: 'Avg CPL', hint: '' }
      : aggPostscript.count > 0 && aggPostscript.total > 0 && aggSpend.total > 0
        ? { value: `$${(aggSpend.total / aggPostscript.total).toFixed(2)}`, label: 'Cost / SMS Signup', hint: 'Postscript-tracked' }
        : { value: '—', label: 'Avg CPL', hint: 'missing from latest snapshot' };

  const thisWeekUpdates = updates.filter(u => {
    const d = new Date(u.createdAt).getTime();
    return Date.now() - d < 7 * 24 * 3600 * 1000;
  }).length;

  const needsAttention = campaigns.filter(c =>
    c.recommendation === 'Kill' || c.recommendation === 'Needs more data'
  ).length;

  return (
    <ErrorBoundary section="Ads Analytics">
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="card-label">Ads Analytics</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Campaign Dashboard</h1>
          <p className="text-xs text-slate-500 mt-1">{campaigns.length} campaign{campaigns.length !== 1 ? 's' : ''} · Manual data — future Meta API integration ready</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary">+ Add Campaign</button>
      </div>

      {/* Summary stats */}
      {campaigns.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="card-sm text-center">
            <div className="text-2xl font-bold text-cyan-400">{campaigns.length}</div>
            <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">Campaigns</div>
          </div>
          <div className="card-sm text-center">
            <div className="text-2xl font-bold text-white">{aggSpend.count > 0 ? `$${aggSpend.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}</div>
            <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">Total Spend</div>
            {aggSpend.count === 0 && <div className="text-[9px] font-mono text-slate-600 mt-0.5">missing from latest snapshot</div>}
          </div>
          <div className="card-sm text-center">
            <div className="text-2xl font-bold text-green-400">{resultsCard.value}</div>
            <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">{resultsCard.label}</div>
            {resultsCard.hint && <div className="text-[9px] font-mono text-slate-600 mt-0.5">{resultsCard.hint}</div>}
          </div>
          <div className="card-sm text-center">
            <div className="text-2xl font-bold text-yellow-400">{efficiencyCard.value}</div>
            <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">{efficiencyCard.label}</div>
            {efficiencyCard.hint && <div className="text-[9px] font-mono text-slate-600 mt-0.5">{efficiencyCard.hint}</div>}
          </div>
        </div>
      )}

      {/* Intelligence row */}
      {campaigns.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 flex items-center gap-2" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.12)' }}>
            <div className="text-sm font-bold font-mono text-cyan-400">{adSets.length}</div>
            <div className="text-[10px] text-slate-600 uppercase tracking-wider">Ad Sets</div>
          </div>
          <div className="rounded-lg px-3 py-2 flex items-center gap-2" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.12)' }}>
            <div className="text-sm font-bold font-mono text-slate-300">{creatives.length}</div>
            <div className="text-[10px] text-slate-600 uppercase tracking-wider">Creatives</div>
          </div>
          <div className={`rounded-lg px-3 py-2 flex items-center gap-2 ${needsAttention > 0 ? '' : ''}`} style={{ background: needsAttention > 0 ? 'rgba(234,179,8,0.06)' : 'rgba(34,211,238,0.04)', border: `1px solid ${needsAttention > 0 ? 'rgba(234,179,8,0.2)' : 'rgba(6,182,212,0.12)'}` }}>
            <div className={`text-sm font-bold font-mono ${needsAttention > 0 ? 'text-yellow-400' : 'text-green-400'}`}>{needsAttention}</div>
            <div className="text-[10px] text-slate-600 uppercase tracking-wider">Need Attention</div>
          </div>
          <div className="rounded-lg px-3 py-2 flex items-center gap-2" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.12)' }}>
            <div className="text-sm font-bold font-mono text-purple-400">{thisWeekUpdates}</div>
            <div className="text-[10px] text-slate-600 uppercase tracking-wider">Updates (7d)</div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {campaigns.length === 0 && (
        <div className="card text-center py-12">
          <p className="text-slate-500 text-sm mb-3">No campaigns yet.</p>
          <button onClick={() => setShowAdd(true)} className="btn-primary btn-sm">+ Add your first campaign</button>
        </div>
      )}

      {/* Campaign cards */}
      {campaigns.map((c) => {
        const readout = readouts.get(c.id) ?? getCurrentCampaignReadout(c, updates);
        const isExpanded = expanded === c.id;
        const isConfirmingDelete = confirmDelete === c.id;
        // Collapsed card KPIs follow the readout's display objective — not a
        // one-size-fits-all schema. Full categories live in the breakdown.
        const kpiKeys = KPI_SETS[readout.displayObjective];
        const gauge = GAUGE_CONFIG[c.objective];
        const cplKnown = knownValue(readout, 'cpl');
        const fromSnapshot = readout.source === 'snapshot';
        const snapDateLabel = readout.snapshotDate
          ? new Date(readout.snapshotDate).toLocaleDateString([], { month: 'short', day: 'numeric' })
          : '';
        const snapSourceLabel = readout.snapshotSourceType
          ? (SNAP_SOURCE_LABELS[readout.snapshotSourceType] ?? readout.snapshotSourceType)
          : '';
        const leadsMissing = readout.metrics.leads?.state === 'missing' || readout.metrics.leads?.state === 'stale-fallback';
        const smsReadoutActive = readout.displayObjective === 'smsSignups' && leadsMissing;
        const staleLeads = staleValue(readout, 'leads');
        const staleCpl = staleValue(readout, 'cpl');

        return (
          <div key={c.id} className="card">
            {/* Card header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap mb-1.5">
                  <h2 className="text-base font-bold text-white">{c.campaignName}</h2>
                  <span className={OBJ_BADGE[c.objective]}>{c.objective}</span>
                  <span className={REC_BADGE[c.recommendation]}>{c.recommendation}</span>
                  <span className={`text-xs font-mono ${QUALITY_COLOR[c.dataQuality]}`}>{c.dataQuality} data</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                  {c.clientName
                    ? <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 font-mono text-[10px]">◈ {c.clientName}</span>
                    : <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-700/30 border border-slate-700/40 text-slate-600 font-mono text-[10px]">Unlinked</span>
                  }
                  {c.startDate && <span className="font-mono">started {c.startDate}</span>}
                  {c.conversionLocation && <span className="text-slate-600">→ {c.conversionLocation}</span>}
                </div>
              </div>
              <button onClick={() => setExpanded(isExpanded ? null : c.id)}
                className="text-slate-500 hover:text-slate-300 border border-slate-700/50 hover:border-slate-600 rounded px-2 py-1 text-xs transition-all flex-shrink-0">
                {isExpanded ? '▲ Less' : '▼ More'}
              </button>
            </div>

            {/* Readout KPI row — every cell knows its state; missing is labeled, never faked */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mt-4 pt-3 border-t border-slate-800/50">
              {kpiKeys.map((key) => {
                const m = readout.metrics[key];
                const v = m?.state === 'known' && m.value !== null ? m.value : null;
                const hint = metricStateHint(m);
                const hi = v !== null && isGoodMetric(key, v);
                return (
                  <div key={key} className="text-center" title={hint?.title}>
                    <div className={`text-sm font-bold font-mono ${v === null ? 'text-slate-600' : hi ? 'text-green-400' : 'text-slate-200'}`}>
                      {v !== null ? formatMetricValue(key, v) : '—'}
                    </div>
                    <div className="text-[10px] text-slate-600 uppercase tracking-wider mt-0.5">{METRIC_LABELS[key]}</div>
                    {hint && <div className="text-[8px] font-mono text-yellow-600/60 mt-0.5">{hint.text}</div>}
                  </div>
                );
              })}
            </div>

            {/* Readout chips: source + what's missing */}
            <div className="flex items-center gap-2 mt-2 flex-wrap" data-testid="data-source-strip">
              {fromSnapshot ? (
                <span className="inline-flex items-center gap-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-400/80">
                  ◉ Latest snapshot source: {snapDateLabel}{snapSourceLabel ? ` ${snapSourceLabel}` : ''}
                  {readout.reportingWindowLabel ? ` · ${readout.reportingWindowLabel}` : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-700/30 border border-slate-700/40 text-slate-500">
                  ○ Manual stored fields — no snapshot yet
                </span>
              )}
              {smsReadoutActive && (
                <span className="inline-flex items-center gap-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-yellow-500/10 border border-yellow-600/25 text-yellow-400/80" data-testid="sms-readout-chip">
                  Latest CSV missing Meta leads — showing SMS signup readout
                </span>
              )}
              {fromSnapshot && !smsReadoutActive && (() => {
                const importantMissing = kpiKeys.filter(k => {
                  const st = readout.metrics[k]?.state;
                  return st === 'missing' || st === 'stale-fallback';
                });
                if (importantMissing.length === 0) return null;
                return (
                  <span className="inline-flex items-center gap-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-yellow-500/10 border border-yellow-600/25 text-yellow-400/80">
                    Missing from latest snapshot: {importantMissing.map(k => METRIC_LABELS[k]).join(', ')}
                  </span>
                );
              })()}
            </div>

            {/* Part D — stored-field truth handling, never hidden, never auto-overwritten */}
            {fromSnapshot && readout.staleStoredFields.length > 0 && (
              <div className="mt-2 rounded-lg px-3 py-2" style={{ background: 'rgba(234,179,8,0.04)', border: '1px solid rgba(234,179,8,0.15)' }} data-testid="stale-stored-info">
                <span className="text-[10px] font-mono text-yellow-400/70">
                  ⚠ Stored campaign fields contain older values ({readout.staleStoredFields.slice(0, 3).map(k => {
                    const sv = staleValue(readout, k);
                    return sv !== null ? `${formatMetricValue(k, sv)} ${METRIC_LABELS[k]}` : METRIC_LABELS[k];
                  }).join(' · ')}). Latest snapshot is missing {readout.staleStoredFields.slice(0, 4).map(k => METRIC_LABELS[k]).join(', ')}, so War Room is not overwriting them.
                </span>
              </div>
            )}
            {fromSnapshot && readout.conflictingStoredFields.length > 0 && (
              <div className="flex items-center gap-3 mt-2 rounded-lg px-3 py-2 flex-wrap" style={{ background: 'rgba(234,179,8,0.05)', border: '1px solid rgba(234,179,8,0.2)' }} data-testid="conflict-warning">
                <span className="text-[10px] font-mono text-yellow-400/80">
                  ⚠ Stored {readout.conflictingStoredFields.map(k => METRIC_LABELS[k]).join(', ')} differ{readout.conflictingStoredFields.length === 1 ? 's' : ''} from the latest snapshot — showing snapshot values.
                </span>
                <button
                  onClick={() => syncKnownFields(readout)}
                  className="text-[10px] font-mono text-yellow-400 hover:text-yellow-200 border border-yellow-700/40 rounded px-2 py-0.5 transition-all"
                >
                  Sync stored fields
                </button>
              </div>
            )}

            {/* External conversion attribution row — Meta vs Postscript stay separated */}
            {(readout.externalTrackedConversions ?? 0) > 0 && readout.externalSourceName && (
              <div className="mt-3 pt-2 border-t border-slate-800/30 flex items-center gap-4 flex-wrap">
                <span className="text-[9px] font-mono text-yellow-500/50 uppercase tracking-widest shrink-0">Attribution</span>
                <div className="text-center" title={knownValue(readout, 'leads') === null ? 'Meta leads missing from latest snapshot' : undefined}>
                  <div className={`text-xs font-bold font-mono ${knownValue(readout, 'leads') === null ? 'text-slate-600' : 'text-slate-400'}`}>
                    {knownValue(readout, 'leads') ?? '—'}
                  </div>
                  <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">
                    Meta-reported{knownValue(readout, 'leads') === null ? ' (missing)' : ''}
                  </div>
                </div>
                <div className="text-[9px] text-slate-700">·</div>
                <div className="text-center">
                  <div className="text-xs font-bold font-mono text-green-400">{readout.externalTrackedConversions}</div>
                  <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">{readout.externalSourceName}</div>
                </div>
                {knownValue(readout, 'costPerPostscriptSignup') !== null && (
                  <>
                    <div className="text-[9px] text-slate-700">·</div>
                    <div className="text-center">
                      <div className="text-xs font-bold font-mono text-cyan-400">${knownValue(readout, 'costPerPostscriptSignup')!.toFixed(2)}</div>
                      <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">Per {readout.externalSourceName} signup</div>
                    </div>
                  </>
                )}
                {readout.trackingCaveat && (
                  <span className="text-[9px] font-mono text-yellow-500/50 ml-auto">⚠ tracking caveat</span>
                )}
              </div>
            )}

            {/* Since Last Update — per-campaign snapshot change (excluded snapshots never count) */}
            {(() => {
              const cUpdates = updates.filter(u => u.campaignId === c.id && !u.ignored);
              const latest = cUpdates[0];
              const prev = cUpdates[1];
              if (!latest || !prev) return null;
              const sd = latest.spend !== undefined && prev.spend !== undefined ? +((latest.spend - prev.spend).toFixed(0)) : undefined;
              const ld = latest.leads !== undefined && prev.leads !== undefined ? latest.leads - prev.leads : undefined;
              const cd = latest.cpl !== undefined && prev.cpl !== undefined ? +((latest.cpl - prev.cpl).toFixed(2)) : undefined;
              if (sd === undefined && ld === undefined && cd === undefined) return null;
              return (
                <div className="flex items-center gap-3 mt-3 flex-wrap">
                  <span className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Since last update:</span>
                  {sd !== undefined && sd !== 0 && (
                    <span className={`text-[10px] font-mono ${sd > 0 ? 'text-cyan-400/70' : 'text-slate-500'}`}>
                      {sd > 0 ? '+' : ''}{sd < 0 ? '' : ''}${Math.abs(sd)} spend
                    </span>
                  )}
                  {ld !== undefined && ld !== 0 && (
                    <span className={`text-[10px] font-mono ${ld > 0 ? 'text-green-400/70' : 'text-red-400/70'}`}>
                      {ld > 0 ? '+' : ''}{ld} leads
                    </span>
                  )}
                  {cd !== undefined && cd !== 0 && (
                    <span className={`text-[10px] font-mono ${cd < 0 ? 'text-green-400/70' : 'text-red-400/70'}`}>
                      CPL {cd > 0 ? '↑' : '↓'}${Math.abs(cd).toFixed(2)}
                    </span>
                  )}
                  {latest.reportingWindowLabel && (
                    <span className="text-[9px] font-mono text-slate-700">{latest.reportingWindowLabel}</span>
                  )}
                </div>
              );
            })()}

            {/* Gauge bar — only renders from a KNOWN current CPL, never stored fallback */}
            {cplKnown !== null && cplKnown > 0 && (
              <div className="mt-3">
                <div className="flex justify-between text-[10px] font-mono text-slate-600 mb-1">
                  <span>$0</span>
                  <span className="text-green-400/60">{GAUGE_LABEL[c.objective]}</span>
                  <span>${gauge.max}+</span>
                </div>
                <div className="relative h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div className="absolute top-0 h-full bg-green-500/20 border-x border-green-500/30" style={{
                    left: `${(gauge.goodMin / gauge.max) * 100}%`,
                    width: `${((gauge.goodMax - gauge.goodMin) / gauge.max) * 100}%`
                  }} />
                  <div className="absolute top-0 h-full w-0.5 bg-cyan-400" style={{ left: `${Math.min((cplKnown / gauge.max) * 100, 100)}%` }} />
                </div>
              </div>
            )}

            {/* Expanded detail */}
            {isExpanded && (
              <div className="mt-4 pt-4 border-t border-slate-800/50 space-y-4">
                {/* Campaign setup info */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                  {[
                    { label: 'Budget Type', value: c.budgetType || '—' },
                    { label: 'Daily Budget', value: fmt(c.dailyBudget, '$') },
                    { label: 'Placements', value: c.placementType ? c.placementType.replace('Advantage+ placements', 'Adv+') : '—' },
                    { label: 'Audience', value: c.audience || '—' },
                    { label: 'Attribution', value: c.attribution || '—' },
                    { label: 'Check-in', value: c.nextCheckIn || '—' },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-[#0a1018] rounded-lg p-3">
                      <div className="text-xs font-mono text-slate-300 truncate" title={value}>{value}</div>
                      <div className="text-[10px] text-slate-600 uppercase tracking-wider mt-0.5">{label}</div>
                    </div>
                  ))}
                </div>

                {c.hook && (
                  <div>
                    <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Hook</div>
                    <p className="text-sm text-slate-300">{c.hook}</p>
                  </div>
                )}
                {c.diagnosis && (
                  <div>
                    <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Diagnosis</div>
                    <p className="text-sm text-slate-300 leading-relaxed">{c.diagnosis}</p>
                  </div>
                )}
                {c.notes && (
                  <div>
                    <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Notes</div>
                    <p className="text-sm text-slate-400 whitespace-pre-wrap">{c.notes}</p>
                  </div>
                )}
              </div>
            )}

            {/* Footer actions */}
            <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-800/50 flex-wrap">
              <button
                onClick={() => setUpdatingMetrics(c)}
                className="btn-primary btn-sm"
              >
                ↑ Update Metrics
              </button>
              <button onClick={() => setEditing(c)} className="btn-ghost btn-sm">Edit Campaign</button>
              <button
                onClick={() => setBreakdown(breakdown === c.id ? null : c.id)}
                className={`btn-sm border rounded-lg px-2.5 py-1 text-xs transition-all ${
                  breakdown === c.id
                    ? 'text-cyan-300 border-cyan-700/50 bg-cyan-500/10'
                    : 'text-slate-500 border-slate-700/50 hover:text-slate-300 hover:border-slate-600'
                }`}
              >
                {breakdown === c.id ? '▲ Breakdown' : '▼ Breakdown'}
              </button>
              {!isConfirmingDelete ? (
                <button onClick={() => setConfirmDelete(c.id)}
                  className="btn-sm text-slate-600 hover:text-red-400 border border-transparent hover:border-red-900/40 rounded-lg px-2.5 py-1 text-xs transition-all ml-auto">
                  Delete
                </button>
              ) : (
                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-xs text-red-400">Confirm?</span>
                  <button onClick={() => { deleteCampaign(c.id); setConfirmDelete(null); }} className="btn-danger btn-sm">Yes</button>
                  <button onClick={() => setConfirmDelete(null)} className="btn-ghost btn-sm">No</button>
                </div>
              )}
            </div>

            {/* Campaign Breakdown (inline drill-down) */}
            {breakdown === c.id && (
              <div className="mt-4 pt-4 border-t border-slate-800/50">
                <CampaignBreakdown
                  campaign={c}
                  adSets={adSets.filter(a => a.campaignId === c.id)}
                  creatives={creatives.filter(cr => cr.campaignId === c.id)}
                  updates={updates.filter(u => u.campaignId === c.id)}
                  onAddAdSet={addAdSet}
                  onEditAdSet={updateAdSet}
                  onDeleteAdSet={deleteAdSet}
                  onAddCreative={addCreative}
                  onEditCreative={updateCreative}
                  onDeleteCreative={deleteCreative}
                  onUpdateUpdate={(id, data) => handleUpdateSnapshot(c.id, id, data)}
                  onDeleteUpdate={(id) => handleDeleteUpdate(c.id, id)}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Future integration banner */}
      <div className="border border-slate-700/40 bg-slate-900/20 rounded-xl px-5 py-5">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-700/30 flex items-center justify-center flex-shrink-0 text-cyan-400 text-sm">⚡</div>
          <div>
            <div className="text-xs font-mono text-cyan-500/60 uppercase tracking-widest mb-1">Future Integration Ready</div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Manual data entry for now. Structured to connect to{' '}
              <span className="text-slate-300">Meta Ads API</span>,{' '}
              <span className="text-slate-300">Shopify</span>,{' '}
              <span className="text-slate-300">Postscript</span>,{' '}
              <span className="text-slate-300">Klaviyo</span>, and{' '}
              <span className="text-slate-300">Google Ads</span>.
              All fields map to their API equivalents.
            </p>
          </div>
        </div>
      </div>

      {/* Update Metrics modal */}
      {updatingMetrics && (
        <UpdateMetricsModal
          campaign={updatingMetrics}
          adSets={adSets.filter(a => a.campaignId === updatingMetrics.id)}
          onSave={(campaignUpdate, metricUpdate, adSetImports, creativeImports, parentAdSetId) =>
            handleMetricsUpdate(updatingMetrics.id, campaignUpdate, metricUpdate, adSetImports, creativeImports, parentAdSetId)
          }
          onCancel={() => setUpdatingMetrics(null)}
        />
      )}

      {/* Add modal */}
      {showAdd && (
        <Modal title="Add Campaign" onClose={() => setShowAdd(false)} wide>
          <CampaignForm
            clients={clients}
            onSave={(data) => { addCampaign(data); setShowAdd(false); }}
            onCancel={() => setShowAdd(false)}
          />
        </Modal>
      )}

      {/* Edit modal */}
      {editing && (
        <Modal title={`Edit — ${editing.campaignName}`} onClose={() => setEditing(null)} wide>
          <CampaignForm
            initial={editing}
            clients={clients}
            onSave={(data) => { updateCampaign(editing.id, data); setEditing(null); }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
    </ErrorBoundary>
  );
}
