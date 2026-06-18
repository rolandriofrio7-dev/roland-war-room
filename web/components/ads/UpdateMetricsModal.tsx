'use client';

import { useState, useRef } from 'react';
import type { AdCampaign } from '@/lib/types';
import type { AdSet, MetricUpdate, CsvImportLevel, AdSetImportRow, CreativeImportRow } from '@/lib/adsCampaignTypes';
import { parseAnalyticsText } from '@/lib/adsMetricsParser';
import { parseCsvOrTable, summarizeCsvRows, detectCsvLevel, buildAdSetImports, buildCreativeImports } from '@/lib/adsMetricsParser';
import { runDiagnosis } from '@/lib/analyticsDiagnosis';

type Tab = 'manual' | 'paste-text' | 'paste-csv' | 'screenshot';

interface Props {
  campaign: AdCampaign;
  adSets: AdSet[];
  onSave: (
    campaignUpdate: Partial<AdCampaign>,
    metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'>,
    adSetImports?: AdSetImportRow[],
    creativeImports?: CreativeImportRow[],
    parentAdSetId?: string,
  ) => void;
  onCancel: () => void;
}

const TAB_LABELS: Record<Tab, string> = {
  'manual': 'Manual Entry',
  'paste-text': 'Paste Text',
  'paste-csv': 'Paste CSV / Table',
  'screenshot': 'Screenshot',
};

const LEVEL_LABELS: Record<CsvImportLevel, string> = {
  campaign: 'Campaign',
  adset: 'Ad Set / Batch',
  creative: 'Creative / Ad',
};

function fmt2(n: number): string { return n > 0 ? n.toFixed(2) : ''; }
function fmtInt(n: number): string { return n > 0 ? n.toString() : ''; }

// Clear next step for the paste flow: route into dashboard truth, or log only.
function SaveModeChooser({ ignored, onChange }: { ignored: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ background: 'rgba(34,211,238,0.03)', border: '1px solid rgba(6,182,212,0.12)' }}>
      <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">Next step</div>
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="radio" name="csv-save-mode" checked={!ignored} onChange={() => onChange(false)} className="mt-0.5 accent-cyan-500" />
        <span className="text-[11px] font-mono text-slate-300">
          Route to Campaign Snapshot — <span className="text-cyan-400/80">becomes the latest dashboard truth</span>
        </span>
      </label>
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="radio" name="csv-save-mode" checked={ignored} onChange={() => onChange(true)} className="mt-0.5 accent-cyan-500" />
        <span className="text-[11px] font-mono text-slate-300">
          Log only — <span className="text-slate-500">saved to update history, excluded from dashboard</span>
        </span>
      </label>
    </div>
  );
}

export default function UpdateMetricsModal({ campaign, adSets, onSave, onCancel }: Props) {
  const [tab, setTab] = useState<Tab>('manual');
  const [targetAdSet, setTargetAdSet] = useState<string>('campaign');
  const [reportingWindow, setReportingWindow] = useState('');

  // Manual tab state — prefill from campaign
  const [spend, setSpend]     = useState(fmt2(campaign.spend));
  const [leads, setLeads]     = useState(fmtInt(campaign.leads));
  const [clicks, setClicks]   = useState(fmtInt(campaign.linkClicks));
  const [lpv, setLpv]         = useState(fmtInt(campaign.landingPageViews));
  const [impressions, setImpressions] = useState(fmtInt(campaign.impressions));
  const [cpc, setCpc]         = useState(fmt2(campaign.cpc));
  const [cpm, setCpm]         = useState(fmt2(campaign.cpm));
  const [ctr, setCtr]         = useState(campaign.ctr > 0 ? campaign.ctr.toFixed(2) : '');
  const [purchases, setPurchases] = useState(fmtInt(campaign.purchases));
  const [revenue, setRevenue] = useState(fmt2(campaign.revenue));
  const [notes, setNotes]     = useState('');

  // Paste text tab
  const [rawText, setRawText] = useState('');
  const [textParsed, setTextParsed] = useState<ReturnType<typeof parseAnalyticsText> | null>(null);
  const [textDiagnoses, setTextDiagnoses] = useState<ReturnType<typeof runDiagnosis>>([]);

  // Paste CSV tab
  const [csvRaw, setCsvRaw]     = useState('');
  const [csvRows, setCsvRows]   = useState<ReturnType<typeof parseCsvOrTable>>([]);
  const [csvSummary, setCsvSummary] = useState('');
  const [csvReviewed, setCsvReviewed] = useState(false);
  const [csvLevel, setCsvLevel] = useState<CsvImportLevel | null>(null);
  const [csvAdSetImports, setCsvAdSetImports] = useState<AdSetImportRow[]>([]);
  const [csvCreativeImports, setCsvCreativeImports] = useState<CreativeImportRow[]>([]);
  const [csvParentAdSetId, setCsvParentAdSetId] = useState<string>('');
  const [csvIsOutdated, setCsvIsOutdated] = useState(false);
  const [csvSaveAsIgnored, setCsvSaveAsIgnored] = useState(false);

  // Screenshot tab
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [screenshotName, setScreenshotName] = useState<string | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);

  // ── Handlers ──

  function handleParseText() {
    const parsed = parseAnalyticsText(rawText);
    const diagnoses = runDiagnosis({
      ...parsed,
      targetCpl: campaign.costPerResult > 0 ? campaign.costPerResult * 1.3 : undefined,
    });
    setTextParsed(parsed);
    setTextDiagnoses(diagnoses);
  }

  function handleParseCsv() {
    const rows = parseCsvOrTable(csvRaw);
    setCsvRows(rows);
    setCsvSummary(summarizeCsvRows(rows));
    setCsvReviewed(false);
    setCsvSaveAsIgnored(false);

    if (rows.length > 0) {
      const level = detectCsvLevel(rows);
      setCsvLevel(level);
      if (level === 'adset') {
        setCsvAdSetImports(buildAdSetImports(rows));
        setCsvCreativeImports([]);
      } else if (level === 'creative') {
        setCsvCreativeImports(buildCreativeImports(rows));
        setCsvAdSetImports([]);
      } else {
        setCsvAdSetImports([]);
        setCsvCreativeImports([]);
      }

      // Outdated detection (campaign level only): warn if new totals are lower than stored
      if (level === 'campaign') {
        const newSpend = rows.reduce((s, r) => s + ((r.spend as number) ?? 0), 0);
        const newLeads = rows.reduce((s, r) => s + ((r.leads as number) ?? 0), 0);
        const outdated = (
          (newSpend > 0 && campaign.spend > 0 && newSpend < campaign.spend * 0.95) ||
          (newLeads > 0 && campaign.leads > 0 && newLeads < campaign.leads)
        );
        setCsvIsOutdated(outdated);
        if (outdated) setCsvSaveAsIgnored(true); // default to exclude if outdated
      } else {
        setCsvIsOutdated(false);
      }
    } else {
      setCsvLevel(null);
      setCsvAdSetImports([]);
      setCsvCreativeImports([]);
      setCsvIsOutdated(false);
    }
  }

  function handleScreenshotChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScreenshotName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string') setScreenshotPreview(result);
    };
    reader.readAsDataURL(file);
  }

  // ── CSV totals for review (rows sum to campaign truth at every level) ──
  function getCsvTotals() {
    const totalSpend = +csvRows.reduce((s, r) => s + ((r.spend as number) ?? 0), 0).toFixed(2);
    const totalLeads = csvRows.reduce((s, r) => s + ((r.leads as number) ?? 0), 0);
    const totalClicks = csvRows.reduce((s, r) => s + ((r.clicks as number) ?? 0), 0);
    const totalImpressions = csvRows.reduce((s, r) => s + ((r.impressions as number) ?? 0), 0);
    const totalLpv = csvRows.reduce((s, r) => s + ((r.landingPageViews as number) ?? 0), 0);
    const cpl = totalSpend > 0 && totalLeads > 0 ? +(totalSpend / totalLeads).toFixed(2) : 0;
    const cpc = totalSpend > 0 && totalClicks > 0 ? +(totalSpend / totalClicks).toFixed(2) : 0;
    const ctr = totalImpressions > 0 && totalClicks > 0 ? +((totalClicks / totalImpressions) * 100).toFixed(2) : 0;
    const cpm = totalSpend > 0 && totalImpressions > 0 ? +((totalSpend / totalImpressions) * 1000).toFixed(2) : 0;
    return { totalSpend, totalLeads, totalClicks, totalImpressions, totalLpv, cpl, cpc, ctr, cpm };
  }

  // ── Build functions ──

  function buildManualUpdate(): { campaignUpdate: Partial<AdCampaign>; metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> } {
    const sp = parseFloat(spend) || 0;
    const ld = parseInt(leads) || 0;
    const cl = parseInt(clicks) || 0;
    const lv = parseInt(lpv) || 0;
    const im = parseInt(impressions) || 0;
    const cp = parseFloat(cpc) || 0;
    const cm = parseFloat(cpm) || 0;
    const ct = parseFloat(ctr) || 0;
    const pu = parseInt(purchases) || 0;
    const rv = parseFloat(revenue) || 0;
    const calculatedCpl = sp > 0 && ld > 0 ? parseFloat((sp / ld).toFixed(2)) : (parseFloat(spend) > 0 ? campaign.costPerResult : 0);

    const campaignUpdate: Partial<AdCampaign> = {
      spend: sp || campaign.spend,
      leads: ld || campaign.leads,
      linkClicks: cl || campaign.linkClicks,
      landingPageViews: lv || campaign.landingPageViews,
      impressions: im || campaign.impressions,
      cpc: cp || campaign.cpc,
      cpm: cm || campaign.cpm,
      ctr: ct || campaign.ctr,
      purchases: pu || campaign.purchases,
      revenue: rv || campaign.revenue,
      costPerResult: calculatedCpl || campaign.costPerResult,
    };

    const metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> = {
      campaignId: campaign.id,
      sourceType: 'manual',
      updateMode: 'snapshot',
      reportingWindowLabel: reportingWindow || undefined,
      spend: sp || undefined,
      leads: ld || undefined,
      cpl: calculatedCpl || undefined,
      clicks: cl || undefined,
      impressions: im || undefined,
      ctr: ct || undefined,
      cpc: cp || undefined,
      cpm: cm || undefined,
      purchases: pu || undefined,
      revenue: rv || undefined,
      rawText: notes || undefined,
      confidence: (sp > 0 && (ld >= 3 || pu >= 1)) ? 'high' : sp > 0 ? 'medium' : 'low',
      diagnosisSummary: notes || 'Manual metrics snapshot',
      warnings: [],
      nextActions: [],
    };

    return { campaignUpdate, metricUpdate };
  }

  function buildTextUpdate(): { campaignUpdate: Partial<AdCampaign>; metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> } | null {
    if (!textParsed) return null;
    const p = textParsed;
    const sp = p.spend ?? 0;
    // Meta leads ONLY — SMS signups stay separate (Postscript attribution),
    // never conflated into the Meta leads/CPL fields.
    const ld = p.leads ?? 0;
    const calculatedCpl = p.cpl ?? (sp > 0 && ld > 0 ? parseFloat((sp / ld).toFixed(2)) : 0);

    const warnings: string[] = p.missingFields ? [`Missing: ${p.missingFields.join(', ')}`] : [];
    if (sp > 0 && ld === 0) warnings.push('No Meta leads in this paste — CPL cannot be calculated; leads will show as missing.');
    if (p.smsSignups && ld === 0) warnings.push('SMS signups detected — kept separate from Meta leads (Postscript attribution).');

    const primaryDiag = textDiagnoses[0];
    const metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> = {
      campaignId: campaign.id,
      sourceType: 'pasted-text',
      updateMode: 'snapshot',
      reportingWindowLabel: reportingWindow || undefined,
      spend: p.spend,
      leads: ld || undefined,
      cpl: calculatedCpl || undefined,
      clicks: p.linkClicks,
      landingPageViews: p.landingPageViews,
      impressions: p.impressions,
      ctr: p.ctr,
      cpc: p.cpc,
      cpm: p.cpm,
      purchases: p.purchases,
      revenue: p.revenue,
      postscriptSignups: p.smsSignups,
      rawText,
      confidence: (sp >= 30 && ld >= 3) ? 'high' : sp > 0 ? 'medium' : 'low',
      diagnosisSummary: primaryDiag ? `${primaryDiag.label}: ${primaryDiag.reasoning.slice(0, 120)}` : 'Pasted text snapshot — no strong diagnosis',
      warnings,
      nextActions: textDiagnoses.filter(d => d.priority === 'scale' || d.priority === 'cut').map(d => d.label),
    };

    // Stored campaign fields are not auto-synced from pasted data — the
    // dashboard derives current truth from this snapshot directly.
    return { campaignUpdate: {}, metricUpdate };
  }

  function buildCsvUpdate(): {
    campaignUpdate: Partial<AdCampaign>;
    metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'>;
    adSetImports?: AdSetImportRow[];
    creativeImports?: CreativeImportRow[];
    parentAdSetId?: string;
  } | null {
    if (csvRows.length === 0) return null;
    const { totalSpend, totalLeads, totalClicks, totalImpressions, totalLpv, cpl, cpc, ctr, cpm } = getCsvTotals();

    // Stored campaign fields are NEVER auto-synced from a CSV. The snapshot
    // below carries the row totals and drives the dashboard directly; missing
    // columns stay missing instead of leaving stale stored values in place.
    const campaignUpdate: Partial<AdCampaign> = {};

    const csvWarnings: string[] = [];
    if (csvSaveAsIgnored) csvWarnings.push(csvIsOutdated ? 'Saved as excluded — lower values than current stored data' : 'Saved as log only — excluded from dashboard');
    if (totalSpend > 0 && totalLeads === 0) csvWarnings.push('No Meta leads/results column in this CSV — CPL cannot be calculated; leads will show as missing on the dashboard.');
    if (totalImpressions === 0 && ctr === 0) csvWarnings.push('No impressions column — CTR and CPM cannot be derived from this CSV.');

    const metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> = {
      campaignId: campaign.id,
      sourceType: 'pasted-csv',
      updateMode: 'snapshot',
      reportingWindowLabel: reportingWindow || undefined,
      spend: totalSpend || undefined,
      leads: totalLeads || undefined,
      cpl: cpl || undefined,
      clicks: totalClicks || undefined,
      impressions: totalImpressions || undefined,
      landingPageViews: totalLpv || undefined,
      cpc: cpc || undefined,
      ctr: ctr || undefined,
      cpm: cpm || undefined,
      rawText: csvRaw,
      parsedRows: csvRows,
      confidence: (totalSpend >= 30 && totalLeads >= 3) ? 'high' : csvRows.length >= 3 ? 'medium' : 'low',
      diagnosisSummary: csvSummary,
      warnings: csvWarnings,
      nextActions: [],
      ignored: csvSaveAsIgnored || undefined,
    };

    // Log-only saves never touch structure (ad sets / creatives) or campaign fields
    return {
      campaignUpdate,
      metricUpdate,
      adSetImports: !csvSaveAsIgnored && csvAdSetImports.length > 0 ? csvAdSetImports : undefined,
      creativeImports: !csvSaveAsIgnored && csvCreativeImports.length > 0 ? csvCreativeImports : undefined,
      parentAdSetId: csvParentAdSetId || undefined,
    };
  }

  function buildScreenshotUpdate(): { campaignUpdate: Partial<AdCampaign>; metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> } | null {
    if (!screenshotName) return null;
    const metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> = {
      campaignId: campaign.id,
      sourceType: 'screenshot',
      updateMode: 'snapshot',
      reportingWindowLabel: reportingWindow || undefined,
      fileName: screenshotName,
      confidence: 'low',
      diagnosisSummary: 'Screenshot uploaded — no automatic parsing. Use Paste Text tab to run analysis.',
      warnings: ['Automatic image parsing is not connected. Paste the data from your screenshot in the Paste Text tab.'],
      nextActions: ['Paste the text from this screenshot in the Paste Text tab to run diagnosis'],
    };
    return { campaignUpdate: {}, metricUpdate };
  }

  function handleSave() {
    let result: ReturnType<typeof buildCsvUpdate> | { campaignUpdate: Partial<AdCampaign>; metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'> } | null = null;
    if (tab === 'manual') result = buildManualUpdate();
    else if (tab === 'paste-text') result = buildTextUpdate();
    else if (tab === 'paste-csv') result = buildCsvUpdate();
    else if (tab === 'screenshot') result = buildScreenshotUpdate();
    if (!result) return;
    const r = result as {
      campaignUpdate: Partial<AdCampaign>;
      metricUpdate: Omit<MetricUpdate, 'id' | 'createdAt'>;
      adSetImports?: AdSetImportRow[];
      creativeImports?: CreativeImportRow[];
      parentAdSetId?: string;
    };
    onSave(r.campaignUpdate, r.metricUpdate, r.adSetImports, r.creativeImports, r.parentAdSetId);
  }

  const canSave = tab === 'manual'
    || (tab === 'paste-text' && !!textParsed)
    || (tab === 'paste-csv' && csvRows.length > 0 && csvReviewed)
    || (tab === 'screenshot' && !!screenshotName);

  const csvTotals = csvRows.length > 0 ? getCsvTotals() : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: 'rgba(4,11,22,0.85)' }}>
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl"
        style={{ background: '#0d1320', border: '1px solid rgba(6,182,212,0.18)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 flex-shrink-0" style={{ borderBottom: '1px solid rgba(6,182,212,0.12)' }}>
          <div>
            <div className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest">Update Metrics — Snapshot</div>
            <div className="text-sm font-semibold text-white truncate max-w-[360px]">{campaign.campaignName}</div>
          </div>
          <button onClick={onCancel} className="text-slate-600 hover:text-slate-300 w-7 h-7 flex items-center justify-center">✕</button>
        </div>

        {/* Reporting window */}
        <div className="px-5 pt-3 pb-0 flex-shrink-0">
          <div className="flex items-center gap-3">
            <label className="form-label mb-0 whitespace-nowrap">Reporting window</label>
            <input
              type="text"
              value={reportingWindow}
              onChange={e => setReportingWindow(e.target.value)}
              className="form-input flex-1 text-xs"
              placeholder="e.g. Jun 1–8, Last 7 days (optional)"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-3 pb-0 flex-shrink-0 overflow-x-auto">
          {(Object.keys(TAB_LABELS) as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-t-lg text-xs font-mono transition-all whitespace-nowrap ${
                tab === t
                  ? 'bg-cyan-500/10 text-cyan-300 border border-b-0 border-cyan-700/40'
                  : 'text-slate-600 hover:text-slate-400'
              }`}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4" style={{ borderTop: '1px solid rgba(6,182,212,0.1)' }}>

          {/* ── Manual Entry ── */}
          {tab === 'manual' && (
            <div className="space-y-4">
              <div className="rounded-lg px-3 py-2 text-xs text-slate-500 font-mono" style={{ background: 'rgba(34,211,238,0.03)', border: '1px solid rgba(6,182,212,0.1)' }}>
                <span className="text-cyan-500/60">Snapshot mode:</span> These values replace the current campaign totals. Enter cumulative totals for the current reporting window.
              </div>
              {adSets.length > 0 && (
                <div>
                  <label className="form-label">Apply to</label>
                  <select value={targetAdSet} onChange={e => setTargetAdSet(e.target.value)} className="form-input">
                    <option value="campaign">Campaign level</option>
                    {adSets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Spend ($)', val: spend, set: setSpend },
                  { label: 'Leads / Results', val: leads, set: setLeads },
                  { label: 'Link Clicks', val: clicks, set: setClicks },
                  { label: 'LP Views', val: lpv, set: setLpv },
                  { label: 'Impressions', val: impressions, set: setImpressions },
                  { label: 'CPM ($)', val: cpm, set: setCpm },
                  { label: 'CPC ($)', val: cpc, set: setCpc },
                  { label: 'CTR (%)', val: ctr, set: setCtr },
                  { label: 'Purchases', val: purchases, set: setPurchases },
                  { label: 'Revenue ($)', val: revenue, set: setRevenue },
                ].map(({ label, val, set }) => (
                  <div key={label}>
                    <label className="form-label">{label}</label>
                    <input type="number" step="any" value={val} onChange={e => set(e.target.value)} className="form-input" placeholder="0" />
                  </div>
                ))}
              </div>
              <div>
                <label className="form-label">Notes (optional)</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} className="form-input" rows={2} placeholder="What changed? Any observations..." />
              </div>
              {spend && leads && parseFloat(spend) > 0 && parseInt(leads) > 0 && (
                <div className="rounded-lg px-3 py-2 text-sm font-mono" style={{ background: 'rgba(34,211,238,0.06)', border: '1px solid rgba(34,211,238,0.15)' }}>
                  <span className="text-cyan-400">CPL: ${(parseFloat(spend) / parseInt(leads)).toFixed(2)}</span>
                  <span className="text-slate-600 ml-2">calculated from spend ÷ leads</span>
                </div>
              )}
            </div>
          )}

          {/* ── Paste Text ── */}
          {tab === 'paste-text' && (
            <div className="space-y-4">
              <div>
                <label className="form-label">Paste data from Meta Ads Manager, Postscript, Shopify, or your notes</label>
                <textarea
                  value={rawText}
                  onChange={e => { setRawText(e.target.value); setTextParsed(null); }}
                  className="form-input font-mono text-xs"
                  rows={8}
                  placeholder={`Examples:\n\nSpend: $76.40\nLeads: 23\nCPL: $3.32\nCTR: 1.2%\nClicks: 95\nLP Views: 81\n\nor just paste the numbers from Meta's column export`}
                />
              </div>
              {rawText.trim() && !textParsed && (
                <button onClick={handleParseText} className="btn-primary w-full">Parse Data</button>
              )}
              {textParsed && (
                <div className="space-y-3">
                  <div className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest">Parsed Metrics</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      ['Spend', textParsed.spend ? `$${textParsed.spend.toFixed(2)}` : null],
                      ['Leads', textParsed.leads ?? textParsed.smsSignups],
                      ['CPL', textParsed.cpl ? `$${textParsed.cpl.toFixed(2)}` : null],
                      ['Clicks', textParsed.linkClicks],
                      ['LP Views', textParsed.landingPageViews],
                      ['CTR', textParsed.ctr ? `${textParsed.ctr.toFixed(2)}%` : null],
                      ['CPM', textParsed.cpm ? `$${textParsed.cpm.toFixed(2)}` : null],
                      ['CPC', textParsed.cpc ? `$${textParsed.cpc.toFixed(2)}` : null],
                      ['Impressions', textParsed.impressions],
                      ['Purchases', textParsed.purchases],
                      ['Revenue', textParsed.revenue ? `$${textParsed.revenue.toFixed(2)}` : null],
                    ].filter(([, v]) => v !== null && v !== undefined && v !== 0).map(([label, val]) => (
                      <div key={label as string} className="rounded px-2.5 py-2" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.12)' }}>
                        <div className="text-xs font-mono text-slate-200">{val}</div>
                        <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">{label}</div>
                      </div>
                    ))}
                  </div>
                  {textParsed.missingFields && textParsed.missingFields.length > 0 && (
                    <p className="text-[11px] text-yellow-500/70 font-mono">Missing: {textParsed.missingFields.join(', ')}</p>
                  )}
                  {textDiagnoses.length > 0 && (
                    <div className="rounded-lg px-3 py-2.5 space-y-1" style={{ background: 'rgba(14,58,74,0.2)', border: '1px solid rgba(6,182,212,0.12)' }}>
                      <div className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest mb-1.5">Diagnosis</div>
                      {textDiagnoses.slice(0, 3).map((d, i) => (
                        <div key={i} className="text-xs text-slate-300">
                          <span className={`font-mono mr-1.5 ${d.priority === 'scale' ? 'text-green-400' : d.priority === 'cut' ? 'text-red-400' : 'text-yellow-400'}`}>
                            {d.priority === 'scale' ? '↑' : d.priority === 'cut' ? '✕' : '●'}
                          </span>
                          <span className="font-medium">{d.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Paste CSV ── */}
          {tab === 'paste-csv' && (
            <div className="space-y-4">
              <div>
                <label className="form-label">Paste CSV or copied table from Meta Ads Manager or spreadsheet</label>
                <p className="text-[10px] text-slate-600 mb-2">
                  Supports comma-separated, tab-separated, and copied table data. First row should be headers.
                  Columns auto-detected: Campaign / Ad Set / Ad (creative) level.
                </p>
                <textarea
                  value={csvRaw}
                  onChange={e => { setCsvRaw(e.target.value); setCsvRows([]); setCsvReviewed(false); setCsvLevel(null); }}
                  className="form-input font-mono text-xs"
                  rows={7}
                  placeholder={`Ad set name\tSpend\tResults\tCost per result\nBATCH 3 I VIDEOS...\t168.55\t20\t8.43\n\nor paste creative-level:\nAd name\tSpend\tResults\nVideo 1\t20\t5`}
                />
              </div>
              {csvRaw.trim() && csvRows.length === 0 && (
                <button onClick={handleParseCsv} className="btn-primary w-full">Parse Table</button>
              )}

              {csvRows.length > 0 && (
                <div className="space-y-3">
                  {/* Level badge */}
                  {csvLevel && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest">{csvSummary}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono border bg-cyan-500/10 text-cyan-300 border-cyan-700/40">
                        Detected: {LEVEL_LABELS[csvLevel]}
                      </span>
                    </div>
                  )}
                  {!csvLevel && (
                    <div className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-widest">{csvSummary}</div>
                  )}

                  {/* Row preview */}
                  <div className="overflow-x-auto rounded-lg" style={{ border: '1px solid rgba(6,182,212,0.12)' }}>
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="border-b border-slate-800">
                          {Object.keys(csvRows[0]).map(k => (
                            <th key={k} className="px-2 py-1.5 text-left text-slate-600 uppercase text-[9px] tracking-wider">{k}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {csvRows.slice(0, 8).map((row, i) => (
                          <tr key={i} className="border-b border-slate-800/40">
                            {Object.values(row).map((v, j) => (
                              <td key={j} className="px-2 py-1.5 text-slate-300">{String(v ?? '—')}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {csvRows.length > 8 && <p className="text-[10px] text-slate-600 font-mono">+ {csvRows.length - 8} more rows</p>}

                  {/* ── Ad Set level review ── */}
                  {csvLevel === 'adset' && !csvReviewed && csvAdSetImports.length > 0 && (
                    <div className="rounded-xl px-4 py-3 space-y-3" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.2)' }}>
                      <div className="text-[10px] font-mono text-cyan-500/70 uppercase tracking-widest">Ad Set Snapshot — confirm before saving</div>
                      <div className="overflow-x-auto rounded-lg" style={{ border: '1px solid rgba(6,182,212,0.1)' }}>
                        <table className="w-full text-xs font-mono">
                          <thead>
                            <tr className="border-b border-slate-800">
                              {['Ad Set Name', 'Status', 'Budget', 'Spend', 'Leads', 'CPL'].map(h => (
                                <th key={h} className="px-2 py-1.5 text-left text-slate-600 uppercase text-[9px] tracking-wider whitespace-nowrap">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {csvAdSetImports.map((imp, i) => (
                              <tr key={i} className="border-b border-slate-800/40">
                                <td className="px-2 py-1.5 text-cyan-300 max-w-[160px] truncate">{imp.name}</td>
                                <td className="px-2 py-1.5 text-slate-400">{imp.data.status}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.budget ? `$${imp.data.budget}/day` : '—'}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.spend ? `$${imp.data.spend.toFixed(2)}` : '—'}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.leads ?? '—'}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.cpl ? `$${imp.data.cpl.toFixed(2)}` : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-[10px] text-slate-600 font-mono">
                        {csvAdSetImports.length} ad set{csvAdSetImports.length !== 1 ? 's' : ''} will be created or updated under this campaign.
                      </p>
                      <SaveModeChooser ignored={csvSaveAsIgnored} onChange={setCsvSaveAsIgnored} />
                      <button onClick={() => setCsvReviewed(true)} className="btn-primary w-full">Confirm Ad Set Snapshot</button>
                    </div>
                  )}

                  {/* ── Creative level review ── */}
                  {csvLevel === 'creative' && !csvReviewed && csvCreativeImports.length > 0 && (
                    <div className="rounded-xl px-4 py-3 space-y-3" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.2)' }}>
                      <div className="text-[10px] font-mono text-cyan-500/70 uppercase tracking-widest">Creative Snapshot — confirm before saving</div>

                      {/* Parent ad set selector */}
                      {adSets.length > 0 && (
                        <div>
                          <label className="form-label">Assign creatives to ad set (optional)</label>
                          <select value={csvParentAdSetId} onChange={e => setCsvParentAdSetId(e.target.value)} className="form-input text-xs">
                            <option value="">Auto-assign (first existing or create new)</option>
                            {adSets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                          </select>
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-lg" style={{ border: '1px solid rgba(6,182,212,0.1)' }}>
                        <table className="w-full text-xs font-mono">
                          <thead>
                            <tr className="border-b border-slate-800">
                              {['Creative Name', 'Type', 'Status', 'Spend', 'Leads', 'CPL', 'Notes'].map(h => (
                                <th key={h} className="px-2 py-1.5 text-left text-slate-600 uppercase text-[9px] tracking-wider whitespace-nowrap">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {csvCreativeImports.map((imp, i) => (
                              <tr key={i} className="border-b border-slate-800/40">
                                <td className="px-2 py-1.5 text-cyan-300 max-w-[140px] truncate">{imp.name}</td>
                                <td className="px-2 py-1.5 text-slate-400">{imp.data.type}</td>
                                <td className="px-2 py-1.5 text-slate-400">{imp.data.status}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.spend > 0 ? `$${imp.data.spend.toFixed(2)}` : '—'}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.leads > 0 ? imp.data.leads : '—'}</td>
                                <td className="px-2 py-1.5 text-slate-300">{imp.data.cpl > 0 ? `$${imp.data.cpl.toFixed(2)}` : '—'}</td>
                                <td className="px-2 py-1.5 text-slate-500 max-w-[120px] truncate">{imp.data.notes || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-[10px] text-slate-600 font-mono">
                        {csvCreativeImports.length} creative{csvCreativeImports.length !== 1 ? 's' : ''} will be created or updated.
                      </p>
                      {csvTotals && csvTotals.totalSpend > 0 && csvTotals.totalLeads === 0 && (
                        <p className="text-[10px] font-mono text-yellow-400/80">
                          ⚠ This CSV has no Meta leads column — CPL cannot be calculated. The snapshot saves without lead data; the dashboard will show Meta leads as missing.
                        </p>
                      )}
                      <SaveModeChooser ignored={csvSaveAsIgnored} onChange={setCsvSaveAsIgnored} />
                      <button onClick={() => setCsvReviewed(true)} className="btn-primary w-full">Confirm Creative Snapshot</button>
                    </div>
                  )}

                  {/* ── Campaign level review (original) ── */}
                  {(csvLevel === 'campaign' || !csvLevel) && !csvReviewed && csvTotals && (
                    <div className="rounded-xl px-4 py-3 space-y-3" style={{ background: 'rgba(34,211,238,0.04)', border: '1px solid rgba(6,182,212,0.2)' }}>
                      <div className="text-[10px] font-mono text-cyan-500/70 uppercase tracking-widest">Snapshot Totals — confirm before saving</div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                        {[
                          { label: 'Spend', val: csvTotals.totalSpend > 0 ? `$${csvTotals.totalSpend.toFixed(2)}` : '—' },
                          { label: 'Leads', val: csvTotals.totalLeads > 0 ? csvTotals.totalLeads.toString() : '—' },
                          { label: 'CPL', val: csvTotals.cpl > 0 ? `$${csvTotals.cpl.toFixed(2)}` : '—' },
                          { label: 'Clicks', val: csvTotals.totalClicks > 0 ? csvTotals.totalClicks.toString() : '—' },
                          { label: 'Rows', val: csvRows.length.toString() },
                        ].map(({ label, val }) => (
                          <div key={label} className="text-center">
                            <div className="text-sm font-bold font-mono text-cyan-300">{val}</div>
                            <div className="text-[9px] text-slate-600 uppercase tracking-wider mt-0.5">{label}</div>
                          </div>
                        ))}
                      </div>
                      {/* Detected vs missing key fields — visible before saving */}
                      <p className="text-[10px] font-mono text-green-500/70">
                        Detected: {[
                          csvTotals.totalSpend > 0 ? 'spend' : null,
                          csvTotals.totalLeads > 0 ? 'Meta leads' : null,
                          csvTotals.totalClicks > 0 ? 'clicks' : null,
                          csvTotals.totalLpv > 0 ? 'LP views' : null,
                          csvTotals.totalImpressions > 0 ? 'impressions' : null,
                        ].filter(Boolean).join(' · ') || 'no metric columns'}
                      </p>
                      {csvTotals.totalSpend > 0 && csvTotals.totalLeads === 0 && (
                        <p className="text-[10px] font-mono text-yellow-400/80">
                          ⚠ This CSV has no Meta leads — CPL cannot be calculated. It will save without lead data; the dashboard will show Meta leads as missing (not stale stored values).
                        </p>
                      )}

                      {/* Outdated snapshot warning */}
                      {csvIsOutdated && (
                        <div className="rounded-lg px-3 py-2.5 space-y-2" style={{ background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.25)' }}>
                          <div className="flex items-center gap-2">
                            <span className="text-yellow-400 text-sm">⚠</span>
                            <div className="text-[10px] font-mono text-yellow-400/80 uppercase tracking-widest">Outdated CSV Detected</div>
                          </div>
                          <p className="text-[11px] text-yellow-400/70 leading-relaxed">
                            This snapshot has lower values than the current stored data. This may be an older CSV or incorrect reporting window.
                            {campaign.leads > 0 && csvTotals.totalLeads > 0 && csvTotals.totalLeads < campaign.leads && (
                              <span className="block mt-0.5 font-mono">Current: {campaign.leads} leads → This CSV: {csvTotals.totalLeads} leads</span>
                            )}
                          </p>
                        </div>
                      )}

                      <SaveModeChooser ignored={csvSaveAsIgnored} onChange={setCsvSaveAsIgnored} />

                      <button onClick={() => setCsvReviewed(true)} className="btn-primary w-full">Confirm Snapshot</button>
                    </div>
                  )}

                  {/* Confirmed state */}
                  {csvReviewed && csvTotals && (
                    <div className="rounded-lg px-3 py-2 flex items-center gap-3" style={{ background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)' }}>
                      <span className="text-green-400 text-sm">✓</span>
                      <span className="text-xs font-mono text-green-400/80">
                        {csvLevel === 'adset'
                          ? `${csvAdSetImports.length} ad set${csvAdSetImports.length !== 1 ? 's' : ''} confirmed`
                          : csvLevel === 'creative'
                          ? `${csvCreativeImports.length} creative${csvCreativeImports.length !== 1 ? 's' : ''} confirmed`
                          : `Snapshot confirmed: $${csvTotals.totalSpend.toFixed(2)} spend, ${csvTotals.totalLeads} leads${csvTotals.cpl > 0 ? `, CPL $${csvTotals.cpl.toFixed(2)}` : ''}`
                        }
                      </span>
                      <button onClick={() => setCsvReviewed(false)} className="ml-auto text-[10px] text-slate-600 hover:text-slate-400 font-mono">Edit</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Screenshot ── */}
          {tab === 'screenshot' && (
            <div className="space-y-4">
              <div className="rounded-xl px-4 py-4 space-y-2" style={{ background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.18)' }}>
                <div className="text-[10px] font-mono text-yellow-500/80 uppercase tracking-widest">Automatic parsing not connected</div>
                <p className="text-sm text-yellow-400/80 leading-relaxed">
                  Screenshot saved to update history, but automatic image/OCR parsing is not connected.
                  After uploading, go to the <strong>Paste Text</strong> tab and paste the numbers from your screenshot to run full diagnosis.
                </p>
              </div>
              <div>
                <label className="form-label">Upload Screenshot (PNG / JPG / JPEG)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg"
                  className="hidden"
                  onChange={handleScreenshotChange}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-ghost w-full py-8 border-dashed border-slate-700/60 text-slate-500 hover:text-slate-300 hover:border-slate-600"
                >
                  {screenshotName ? `✓ ${screenshotName}` : '+ Click to upload screenshot'}
                </button>
              </div>
              {screenshotPreview && (
                <div className="rounded-lg overflow-hidden" style={{ border: '1px solid rgba(6,182,212,0.12)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={screenshotPreview} alt="Screenshot preview" className="w-full max-h-48 object-contain bg-black" />
                </div>
              )}
              {screenshotName && (
                <p className="text-[11px] text-slate-600 font-mono">
                  File saved: {screenshotName}. Use Paste Text tab to add the numbers from this screenshot.
                </p>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-5 py-3 flex-shrink-0" style={{ borderTop: '1px solid rgba(6,182,212,0.1)' }}>
          <button onClick={onCancel} className="btn-ghost">Cancel</button>
          <button onClick={handleSave} disabled={!canSave} className="btn-primary flex-1 disabled:opacity-40 disabled:cursor-not-allowed">
            {tab === 'paste-csv' && !csvReviewed && csvRows.length > 0
              ? 'Confirm snapshot first ↑'
              : tab === 'screenshot' && screenshotName ? 'Save Screenshot'
              : tab === 'paste-csv' && csvReviewed && csvSaveAsIgnored ? 'Save as Log Only'
              : csvLevel === 'adset' && csvReviewed ? 'Save Ad Sets'
              : csvLevel === 'creative' && csvReviewed ? 'Save Creatives'
              : 'Save Snapshot'}
          </button>
        </div>
      </div>
    </div>
  );
}
