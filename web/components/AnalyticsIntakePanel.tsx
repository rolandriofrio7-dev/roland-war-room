'use client';

import { useState, useEffect, useCallback } from 'react';
import type { IntakePlatform, IntakeSession, ParsedMetrics, Diagnosis, SuggestedTask } from '@/lib/analyticsTypes';
import { PLATFORM_LABELS } from '@/lib/analyticsTypes';
import { parseAnalyticsText } from '@/lib/analyticsParser';
import { runDiagnosis, buildSuggestedTasks, generateLocalClientUpdate } from '@/lib/analyticsDiagnosis';
import { getIntakeSessions, saveIntakeSession, deleteIntakeSession, getSessionsForClient } from '@/lib/analyticsIntake';
import {
  INTAKE_DESTINATIONS, buildAdsExtractionPreview, checkPreviewAgainstCampaign, routeIntakeToAdsSnapshot,
} from '@/lib/intakeRouting';
import type { IntakeDestination, AdsExtractionPreview } from '@/lib/intakeRouting';
import { readAdsCampaigns } from '@/lib/adsReadout';
import type { Task, Section } from '@/lib/types';

function uid(): string { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

interface Props {
  clientId?: string;
  clientName?: string;
  linkedProspectId?: string;
  onTasksAdded?: (tasks: Array<{ text: string; section: Section }>) => void;
}

const PLATFORMS: IntakePlatform[] = ['meta', 'instagram', 'tiktok', 'google', 'shopify', 'postscript', 'klaviyo', 'manual'];

const VERDICT_COLORS: Record<string, string> = {
  scale: 'text-green-400 border-green-900/40 bg-green-500/5',
  'scale-cautiously': 'text-green-400 border-green-900/40 bg-green-500/5',
  hold: 'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
  cut: 'text-red-400 border-red-900/40 bg-red-500/5',
  'creative-fatigue': 'text-orange-400 border-orange-900/40 bg-orange-500/5',
  'wrong-objective': 'text-red-400 border-red-900/40 bg-red-500/5',
  'weak-hook': 'text-orange-400 border-orange-900/40 bg-orange-500/5',
  'low-intent-traffic': 'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
  'landing-page-friction': 'text-red-400 border-red-900/40 bg-red-500/5',
  'sms-signup-friction': 'text-red-400 border-red-900/40 bg-red-500/5',
  'social-proof-strong': 'text-cyan-400 border-cyan-900/40 bg-cyan-500/5',
  'insufficient-data': 'text-slate-400 border-slate-700/40 bg-slate-900/20',
  'tracking-issue': 'text-red-400 border-red-900/40 bg-red-500/5',
  'budget-too-low': 'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
  'needs-24h-check': 'text-yellow-400 border-yellow-900/40 bg-yellow-500/5',
};

const PRIORITY_COLOR: Record<string, string> = {
  scale: 'text-green-400',
  hold: 'text-yellow-400',
  cut: 'text-red-400',
  monitor: 'text-slate-400',
};

function MetricRow({ label, value, highlight }: { label: string; value?: number | string; highlight?: boolean }) {
  if (value === undefined || value === null) return null;
  const display = typeof value === 'number' ? (
    label.toLowerCase().includes('ctr') ? `${value}%` :
    label.toLowerCase().includes('cpl') || label.toLowerCase().includes('cpc') || label.toLowerCase().includes('cpm') || label.toLowerCase().includes('spend') || label.toLowerCase().includes('budget') || label.toLowerCase().includes('cpa') || label.toLowerCase().includes('revenue') ? `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` :
    label.toLowerCase().includes('roas') ? `${value}x` :
    label.toLowerCase().includes('freq') ? value.toFixed(2) :
    value.toLocaleString()
  ) : value;
  return (
    <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid rgba(15,24,40,0.6)' }}>
      <span className="text-[11px] text-slate-500 font-mono">{label}</span>
      <span className={`text-[11px] font-mono font-semibold ${highlight ? 'text-cyan-300' : 'text-slate-200'}`}>{display}</span>
    </div>
  );
}

export default function AnalyticsIntakePanel({ clientId, clientName, linkedProspectId, onTasksAdded }: Props) {
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [platform, setPlatform] = useState<IntakePlatform>('meta');
  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<ParsedMetrics | null>(null);
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
  const [tasks, setTasks] = useState<SuggestedTask[]>([]);
  const [clientUpdate, setClientUpdate] = useState('');
  const [sessions, setSessions] = useState<IntakeSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [addedTasksFeedback, setAddedTasksFeedback] = useState(false);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // ── Routing state (Intake → structured destination) ──
  const [routeDest, setRouteDest] = useState<IntakeDestination | null>(null);
  const [routePreview, setRoutePreview] = useState<AdsExtractionPreview | null>(null);
  const [routeCampaignId, setRouteCampaignId] = useState('');
  const [routeSaveAsLatest, setRouteSaveAsLatest] = useState(true);
  const [routeKeepSession, setRouteKeepSession] = useState(true);
  const [routeFeedback, setRouteFeedback] = useState<string | null>(null);
  const [routeCampaigns, setRouteCampaigns] = useState<Array<{ id: string; campaignName: string; clientName?: string }>>([]);

  const loadSessions = useCallback(() => {
    const all = clientId ? getSessionsForClient(clientId) : getIntakeSessions();
    setSessions(all.slice(0, 20));
  }, [clientId]);

  useEffect(() => { loadSessions(); }, [loadSessions]);

  const resetRouting = () => {
    setRouteDest(null);
    setRoutePreview(null);
    setRouteCampaignId('');
    setRouteSaveAsLatest(true);
    setRouteKeepSession(true);
    setRouteFeedback(null);
  };

  const handleParse = () => {
    if (!rawText.trim()) return;
    const metrics = parseAnalyticsText(rawText);
    const diags = runDiagnosis(metrics);
    const suggested = buildSuggestedTasks(metrics, diags);
    setParsed(metrics);
    setDiagnoses(diags);
    setTasks(suggested);
    setClientUpdate(generateLocalClientUpdate(metrics, diags, clientName));
    setActiveSessionId(null);
    resetRouting();
  };

  const handleSelectDestination = (dest: IntakeDestination) => {
    setRouteFeedback(null);
    if (routeDest === dest) { setRouteDest(null); return; }
    setRouteDest(dest);
    if (dest === 'ads-snapshot' && parsed) {
      const preview = buildAdsExtractionPreview(rawText, parsed);
      setRoutePreview(preview);
      const campaigns = readAdsCampaigns().map(c => ({ id: c.id, campaignName: c.campaignName, clientName: c.clientName }));
      setRouteCampaigns(campaigns);
      // Preselect by linked client or campaign name guess
      const guess = (preview.campaignNameGuess ?? clientName ?? '').toLowerCase();
      const match = guess
        ? campaigns.find(c => c.campaignName.toLowerCase().includes(guess) || (c.clientName ?? '').toLowerCase().includes(guess) || (clientName && (c.clientName ?? '').toLowerCase().includes(clientName.toLowerCase())))
        : campaigns.length === 1 ? campaigns[0] : undefined;
      setRouteCampaignId(match?.id ?? (campaigns.length === 1 ? campaigns[0].id : ''));
    }
  };

  // USER APPROVAL GATE — this is the only place the ads stores get written from intake.
  const handleApproveAdsRoute = () => {
    if (!routePreview || !routeCampaignId) return;
    // 1. Preserve the raw paste in intake history first
    let sessionId = activeSessionId ?? undefined;
    if (routeKeepSession && parsed) {
      const session: IntakeSession = {
        id: activeSessionId ?? uid(),
        createdAt: activeSessionId ? (sessions.find(s => s.id === activeSessionId)?.createdAt ?? new Date().toISOString()) : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        platform, clientId, clientName, linkedProspectId,
        rawText, parsedMetrics: parsed, diagnoses, suggestedTasks: tasks, clientUpdate,
        linkedCampaignId: routeCampaignId,
        status: 'reviewed',
      };
      saveIntakeSession(session);
      sessionId = session.id;
      setActiveSessionId(session.id);
      loadSessions();
    }
    // 2. Write the approved snapshot
    const result = routeIntakeToAdsSnapshot(routePreview, rawText, {
      campaignId: routeCampaignId,
      saveAsLatest: routeSaveAsLatest,
      intakeSessionId: sessionId,
    });
    setRouteFeedback(result.ok
      ? `✓ Snapshot written to ${result.campaignName} — ${routeSaveAsLatest ? 'now the latest dashboard truth' : 'logged as excluded (reference only)'}. Open /ads to verify.`
      : `✕ ${result.error}`);
  };

  const handleSave = () => {
    if (!parsed) return;
    const session: IntakeSession = {
      id: activeSessionId ?? uid(),
      createdAt: activeSessionId ? (sessions.find(s => s.id === activeSessionId)?.createdAt ?? new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      platform,
      clientId,
      clientName,
      linkedProspectId,
      rawText,
      parsedMetrics: parsed,
      diagnoses,
      suggestedTasks: tasks,
      clientUpdate,
      status: 'new',
    };
    saveIntakeSession(session);
    setActiveSessionId(session.id);
    loadSessions();
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleAddTasks = () => {
    const selected = tasks.filter(t => t.selected);
    if (selected.length === 0 || !onTasksAdded) return;
    onTasksAdded(selected.map(t => ({ text: t.text, section: t.section as Section })));
    setAddedTasksFeedback(true);
    setTimeout(() => setAddedTasksFeedback(false), 2000);
  };

  const handleEnhanceWithAI = async () => {
    if (!parsed) return;
    setIsGenerating(true);
    try {
      const prompt = `You are a senior Meta Ads strategist helping write a concise client update message. Keep it under 150 words. Sound confident and professional — not robotic. Use plain language.

Campaign data:
${parsed.campaignName ? `Campaign: ${parsed.campaignName}` : ''}
${parsed.spend ? `Spend: $${parsed.spend}` : ''}
${parsed.leads ? `Leads: ${parsed.leads}` : ''}${parsed.smsSignups ? `SMS Signups: ${parsed.smsSignups}` : ''}
${parsed.cpl ? `CPL: $${parsed.cpl.toFixed(2)}` : ''}
${parsed.targetCpl ? `Target CPL: $${parsed.targetCpl}–$${parsed.targetCplMax ?? parsed.targetCpl}` : ''}

Diagnosis: ${diagnoses.map(d => d.label).join('. ')}

Write a short client-ready update message. No bullet points unless needed. Sound like a real media buyer texting a client.`;

      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'meta-strategist',
          question: prompt,
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium',
          responseStyle: 'operator',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setClientUpdate(data.response ?? clientUpdate);
      }
    } catch {}
    setIsGenerating(false);
  };

  const loadSession = (s: IntakeSession) => {
    setPlatform(s.platform);
    setRawText(s.rawText);
    setParsed(s.parsedMetrics);
    setDiagnoses(s.diagnoses);
    setTasks(s.suggestedTasks);
    setClientUpdate(s.clientUpdate ?? '');
    setActiveSessionId(s.id);
    setTab('new');
  };

  const handleDelete = (id: string) => {
    deleteIntakeSession(id);
    loadSessions();
    if (activeSessionId === id) { setParsed(null); setDiagnoses([]); setTasks([]); setActiveSessionId(null); }
    setConfirmDeleteId(null);
  };

  const reset = () => {
    setRawText('');
    setParsed(null);
    setDiagnoses([]);
    setTasks([]);
    setClientUpdate('');
    setActiveSessionId(null);
    resetRouting();
  };

  const primaryVerdict = diagnoses[0]?.verdict;
  const targetWarnings = routeDest === 'ads-snapshot' && routeCampaignId && routePreview
    ? checkPreviewAgainstCampaign(routePreview, routeCampaignId)
    : [];

  return (
    <div className="space-y-5">
      {/* Tabs */}
      <div className="flex gap-1" style={{ borderBottom: '1px solid rgba(15,24,40,0.8)', paddingBottom: 0 }}>
        {([['new', 'New Intake'], ['history', `Sessions (${sessions.length})`]] as const).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className="text-xs font-mono px-4 py-2 -mb-px transition-all"
            style={{
              borderBottom: tab === t ? '2px solid rgba(34,211,238,0.7)' : '2px solid transparent',
              color: tab === t ? 'rgba(103,232,249,0.9)' : 'rgba(100,116,139,0.8)',
            }}>{label}</button>
        ))}
      </div>

      {/* ── TAB: New Intake ── */}
      {tab === 'new' && (
        <div className="space-y-5">
          {/* Platform + paste area */}
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Platform</div>
              <div className="flex flex-wrap gap-1">
                {PLATFORMS.map(p => (
                  <button key={p} onClick={() => setPlatform(p)}
                    className={`text-[9px] font-mono px-2 py-0.5 rounded border transition-all ${platform === p ? 'text-cyan-300 border-cyan-700/50 bg-cyan-900/20' : 'text-slate-600 border-slate-800/40 hover:text-slate-400'}`}>
                    {PLATFORM_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              value={rawText}
              onChange={e => setRawText(e.target.value)}
              placeholder={`Paste ${PLATFORM_LABELS[platform]} data here — ad metrics, CSV rows, screenshot text, or manual notes.\n\nExample:\nAcme SMS Signup Campaign\nObjective: Leads\nSpend: $86\nLeads: 23\nCPL: $3.70\nTarget CPL: $2-$4\nNotes: social proof creative, SMS signup flow, data limited`}
              className="w-full bg-slate-900/40 border border-slate-700/30 rounded-lg px-3 py-3 text-xs text-slate-300 placeholder-slate-700 outline-none focus:border-cyan-900/60 transition-all font-mono resize-y"
              rows={8}
            />
            <div className="flex gap-2 mt-2">
              <button
                onClick={handleParse}
                disabled={!rawText.trim()}
                className="btn-primary btn-sm disabled:opacity-40"
              >
                ⊛ Parse + Diagnose
              </button>
              {parsed && (
                <button onClick={reset} className="btn-ghost btn-sm text-slate-500">Clear</button>
              )}
            </div>
          </div>

          {/* Results */}
          {parsed && (
            <>
              {/* Verdict banner */}
              {primaryVerdict && (
                <div className={`flex items-center gap-3 px-4 py-3 rounded-lg border ${VERDICT_COLORS[primaryVerdict] ?? 'text-slate-400 border-slate-700/40'}`}>
                  <div className="flex-1">
                    <div className="text-[9px] font-mono uppercase tracking-widest opacity-70 mb-0.5">Primary Verdict</div>
                    <div className="text-sm font-semibold">{diagnoses[0].label}</div>
                  </div>
                  <div className={`text-[10px] font-mono uppercase tracking-widest ${PRIORITY_COLOR[diagnoses[0].priority]}`}>
                    {diagnoses[0].priority}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Parsed metrics */}
                <div className="card">
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Parsed Metrics</div>
                  {parsed.campaignName && <div className="text-xs text-white font-semibold mb-2 truncate">{parsed.campaignName}</div>}
                  <MetricRow label="Objective" value={parsed.objective} />
                  <MetricRow label="Spend" value={parsed.spend} highlight />
                  <MetricRow label="Budget" value={parsed.budget} />
                  <MetricRow label="Leads" value={parsed.leads} highlight={!!parsed.leads} />
                  <MetricRow label="SMS Signups" value={parsed.smsSignups} highlight={!!parsed.smsSignups} />
                  <MetricRow label="Purchases" value={parsed.purchases} highlight={!!parsed.purchases} />
                  <MetricRow label="CPL" value={parsed.cpl} highlight />
                  <MetricRow label="Target CPL" value={parsed.targetCpl ? `$${parsed.targetCpl}–$${parsed.targetCplMax ?? parsed.targetCpl}` : undefined} />
                  <MetricRow label="CPC" value={parsed.cpc} />
                  <MetricRow label="CTR" value={parsed.ctr} />
                  <MetricRow label="CPM" value={parsed.cpm} />
                  <MetricRow label="Link Clicks" value={parsed.linkClicks} />
                  <MetricRow label="LP Views" value={parsed.landingPageViews} />
                  <MetricRow label="Impressions" value={parsed.impressions} />
                  <MetricRow label="Reach" value={parsed.reach} />
                  <MetricRow label="Frequency" value={parsed.frequency} />
                  <MetricRow label="Revenue" value={parsed.revenue} />
                  <MetricRow label="ROAS" value={parsed.roas} />
                  {parsed.missingFields && parsed.missingFields.length > 0 && (
                    <div className="mt-2 pt-2" style={{ borderTop: '1px solid rgba(15,24,40,0.6)' }}>
                      <div className="text-[9px] font-mono text-orange-600 uppercase tracking-widest mb-1">Could not parse</div>
                      <p className="text-[10px] text-slate-600 font-mono">{parsed.missingFields.join(', ')}</p>
                    </div>
                  )}
                </div>

                {/* Diagnoses */}
                <div className="space-y-3">
                  <div className="card">
                    <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Media Buyer Diagnosis</div>
                    <div className="space-y-3">
                      {diagnoses.map((d, i) => (
                        <div key={i} className={`rounded-lg p-3 border ${VERDICT_COLORS[d.verdict] ?? 'border-slate-800/40'}`}>
                          <div className="flex items-center justify-between mb-1">
                            <div className="text-[11px] font-semibold font-mono">{d.label}</div>
                            <span className={`text-[9px] font-mono ${PRIORITY_COLOR[d.priority]}`}>{d.priority.toUpperCase()}</span>
                          </div>
                          <p className="text-[10px] text-slate-400 leading-relaxed">{d.reasoning}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Route This Data — choose a destination, review, approve ── */}
              <div className="card" data-testid="intake-routing">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1.5">Route This Data</div>
                <p className="text-[10px] text-slate-600 mb-3">
                  Nothing is written anywhere until you review the extraction and approve the destination.
                </p>
                <div className="flex flex-wrap gap-1.5 mb-1">
                  {INTAKE_DESTINATIONS.map(d => (
                    <button
                      key={d.key}
                      onClick={() => d.available && handleSelectDestination(d.key)}
                      disabled={!d.available}
                      title={d.hint}
                      className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-all ${
                        !d.available ? 'text-slate-700 border-slate-800/40 cursor-not-allowed'
                        : routeDest === d.key ? 'text-cyan-300 border-cyan-700/50 bg-cyan-900/20'
                        : 'text-slate-500 border-slate-800/40 hover:text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {d.label}{!d.available ? ' · soon' : ''}
                    </button>
                  ))}
                </div>

                {routeDest === 'log-only' && (
                  <p className="text-[11px] text-slate-500 font-mono mt-2">Use ★ Save Session below — the raw paste stays in intake history and routes nowhere.</p>
                )}
                {routeDest === 'task' && (
                  <p className="text-[11px] text-slate-500 font-mono mt-2">Use the Suggested Tasks card below to add selected tasks to the board.</p>
                )}
                {routeDest === 'client-update' && (
                  <p className="text-[11px] text-slate-500 font-mono mt-2">Use the Client Update Draft card below — edit, then copy or AI-enhance it.</p>
                )}

                {/* ── Ads Campaign Snapshot routing ── */}
                {routeDest === 'ads-snapshot' && routePreview && (
                  <div className="mt-3 space-y-3" data-testid="ads-route-panel">
                    {/* Extraction preview */}
                    <div className="rounded-lg px-3 py-2.5" style={{ background: 'rgba(34,211,238,0.03)', border: '1px solid rgba(6,182,212,0.15)' }}>
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <span className="text-[9px] font-mono text-cyan-500/70 uppercase tracking-widest">Extraction Preview</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800/60 text-slate-500">
                          {routePreview.rowsDetected > 0 ? `${routePreview.rowsDetected} rows · ${routePreview.level} level` : 'freeform text'}
                        </span>
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                          routePreview.confidence === 'high' ? 'bg-green-500/10 text-green-400'
                          : routePreview.confidence === 'medium' ? 'bg-yellow-500/10 text-yellow-400'
                          : 'bg-slate-700/40 text-slate-500'
                        }`}>{routePreview.confidence} confidence</span>
                      </div>
                      {/* Detected vs missing — the user sees exactly what the paste carries */}
                      {routePreview.detectedFields.length > 0 && (
                        <p className="text-[10px] font-mono text-green-500/70 mb-1.5">
                          Detected: {routePreview.detectedFields.join(' · ')}
                        </p>
                      )}
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-2">
                        {[
                          { label: 'Spend', v: routePreview.spend !== undefined ? `$${routePreview.spend.toFixed(2)}` : '—' },
                          { label: 'Meta Leads', v: routePreview.leads !== undefined ? String(routePreview.leads) : '—' },
                          { label: 'CPL', v: routePreview.cpl !== undefined ? `$${routePreview.cpl.toFixed(2)}` : '—' },
                          { label: 'Clicks', v: routePreview.clicks !== undefined ? String(routePreview.clicks) : '—' },
                          { label: 'LP Views', v: routePreview.landingPageViews !== undefined ? String(routePreview.landingPageViews) : '—' },
                          { label: 'CTR', v: routePreview.ctr !== undefined ? `${routePreview.ctr.toFixed(2)}%` : '—' },
                          { label: 'CPC', v: routePreview.cpc !== undefined ? `$${routePreview.cpc.toFixed(2)}` : '—' },
                          { label: 'CPM', v: routePreview.cpm !== undefined ? `$${routePreview.cpm.toFixed(2)}` : '—' },
                          { label: 'Impressions', v: routePreview.impressions !== undefined ? routePreview.impressions.toLocaleString() : '—' },
                          ...(routePreview.postscriptSignups !== undefined
                            ? [{ label: 'SMS Signups', v: String(routePreview.postscriptSignups) }]
                            : []),
                        ].map(({ label, v }) => (
                          <div key={label} className="text-center bg-slate-900/40 rounded px-1.5 py-1.5" title={v === '—' ? 'Not detected in this paste — will save as missing, never faked' : undefined}>
                            <div className={`text-[11px] font-mono font-semibold ${v === '—' ? 'text-slate-600' : 'text-slate-200'}`}>{v}</div>
                            <div className="text-[8px] text-slate-600 uppercase tracking-wider mt-0.5">{label}</div>
                          </div>
                        ))}
                      </div>
                      {routePreview.creativeRows.length > 0 && (
                        <div className="overflow-x-auto rounded" style={{ border: '1px solid rgba(6,182,212,0.1)' }}>
                          <table className="w-full text-[10px] font-mono">
                            <thead>
                              <tr className="border-b border-slate-800">
                                {['Creative', 'Status', 'Spend', 'Leads', 'CPL', 'Clicks', 'LP Views'].map(h => (
                                  <th key={h} className="px-2 py-1 text-left text-slate-600 uppercase text-[8px] tracking-wider whitespace-nowrap">{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {routePreview.creativeRows.map((r, i) => (
                                <tr key={i} className="border-b border-slate-800/40">
                                  <td className="px-2 py-1 text-cyan-300 max-w-[140px] truncate">{r.name}</td>
                                  <td className="px-2 py-1 text-slate-400">{r.status ?? '—'}</td>
                                  <td className="px-2 py-1 text-slate-300">{r.spend !== undefined ? `$${r.spend.toFixed(2)}` : '—'}</td>
                                  <td className="px-2 py-1 text-slate-300">{r.leads ?? '—'}</td>
                                  <td className="px-2 py-1 text-slate-300">{r.cpl !== undefined ? `$${r.cpl.toFixed(2)}` : '—'}</td>
                                  <td className="px-2 py-1 text-slate-300">{r.clicks ?? '—'}</td>
                                  <td className="px-2 py-1 text-slate-300">{r.landingPageViews ?? '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {routePreview.missingFields.length > 0 && (
                        <p className="text-[10px] text-orange-500/70 font-mono mt-2">Missing: {routePreview.missingFields.join(', ')}</p>
                      )}
                      {[...routePreview.warnings, ...targetWarnings].map((w, i) => (
                        <p key={i} className="text-[10px] text-yellow-500/70 font-mono mt-1">⚠ {w}</p>
                      ))}
                    </div>

                    {/* Destination controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Target campaign</div>
                        <select
                          value={routeCampaignId}
                          onChange={e => setRouteCampaignId(e.target.value)}
                          className="w-full bg-[#0a1018] border border-slate-700/40 text-xs text-slate-300 rounded-lg px-3 py-2 outline-none hover:border-slate-600 cursor-pointer"
                        >
                          <option value="">Select a campaign…</option>
                          {routeCampaigns.map(c => (
                            <option key={c.id} value={c.id}>{c.campaignName}{c.clientName ? ` — ${c.clientName}` : ''}</option>
                          ))}
                        </select>
                        {routeCampaigns.length === 0 && (
                          <p className="text-[10px] text-slate-600 font-mono mt-1">No campaigns yet — add one in /ads first.</p>
                        )}
                      </div>
                      <div className="space-y-1.5 pt-0.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={routeSaveAsLatest} onChange={e => setRouteSaveAsLatest(e.target.checked)} className="accent-cyan-500" />
                          <span className="text-[11px] font-mono text-slate-300">Save as latest snapshot (drives dashboard)</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={routeKeepSession} onChange={e => setRouteKeepSession(e.target.checked)} className="accent-cyan-500" />
                          <span className="text-[11px] font-mono text-slate-300">Keep intake session logged (raw preserved)</span>
                        </label>
                      </div>
                    </div>

                    {/* Approval gate */}
                    {!routeFeedback?.startsWith('✓') && (
                      <button
                        onClick={handleApproveAdsRoute}
                        disabled={!routeCampaignId}
                        className="btn-confirm btn-sm disabled:opacity-40"
                      >
                        ✓ Approve → Write to Ads Campaign
                      </button>
                    )}
                    {routeFeedback && (
                      <p className={`text-[11px] font-mono ${routeFeedback.startsWith('✓') ? 'text-green-400' : 'text-red-400'}`}>{routeFeedback}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Suggested tasks */}
              <div className="card">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Suggested Tasks</div>
                  {onTasksAdded && (
                    <button
                      onClick={handleAddTasks}
                      disabled={tasks.filter(t => t.selected).length === 0}
                      className="btn-primary btn-sm text-[10px] disabled:opacity-40"
                    >
                      {addedTasksFeedback ? '✓ Added' : `+ Add Selected (${tasks.filter(t => t.selected).length})`}
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {tasks.map(task => (
                    <label key={task.id} className="flex items-start gap-2.5 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={task.selected}
                        onChange={() => setTasks(prev => prev.map(t => t.id === task.id ? { ...t, selected: !t.selected } : t))}
                        className="mt-0.5 accent-cyan-500 flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-[11px] text-slate-300 group-hover:text-white transition-colors">{task.text}</span>
                        <span className={`ml-2 text-[9px] font-mono px-1 rounded border ${task.section === 'ads' ? 'text-cyan-700 border-cyan-900/40' : task.section === 'clients' ? 'text-purple-700 border-purple-900/40' : 'text-orange-700 border-orange-900/40'}`}>
                          {task.section}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Client update */}
              <div className="card">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Client Update Draft</div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleEnhanceWithAI}
                      disabled={isGenerating}
                      className="btn-ghost btn-sm text-[10px] disabled:opacity-40"
                    >
                      {isGenerating ? '…Generating' : '⊛ AI Enhance'}
                    </button>
                    <button
                      onClick={async () => {
                        try { await navigator.clipboard.writeText(clientUpdate); } catch {}
                      }}
                      className="btn-ghost btn-sm text-[10px]"
                    >
                      ⎘ Copy
                    </button>
                  </div>
                </div>
                <textarea
                  value={clientUpdate}
                  onChange={e => setClientUpdate(e.target.value)}
                  className="w-full bg-slate-900/40 border border-slate-700/30 rounded-lg px-3 py-3 text-xs text-slate-300 outline-none focus:border-cyan-900/60 transition-all font-mono resize-y"
                  rows={6}
                />
              </div>

              {/* Save */}
              <div className="flex items-center gap-3">
                <button onClick={handleSave} className="btn-confirm btn-sm">
                  {savedFeedback ? '✓ Saved' : activeSessionId ? '↺ Update Session' : '★ Save Session'}
                </button>
                <span className="text-[10px] text-slate-600 font-mono">
                  {clientName ? `Will link to ${clientName}` : 'Save to intake history'}
                </span>
              </div>
            </>
          )}

          {/* Empty state */}
          {!parsed && !rawText && (
            <div className="text-center py-8">
              <div className="text-2xl mb-3">◆</div>
              <p className="text-[11px] text-slate-600 font-mono">Paste ad data above to analyze</p>
              <p className="text-[10px] text-slate-700 font-mono mt-1">Supports Meta, IG, TikTok, Shopify, Postscript, Klaviyo, or manual notes</p>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: History ── */}
      {tab === 'history' && (
        <div className="space-y-3">
          {sessions.length === 0 && (
            <div className="text-center py-10">
              <p className="text-[11px] text-slate-600 font-mono">No sessions yet.</p>
              <p className="text-[10px] text-slate-700 font-mono mt-1">Saved sessions appear here after you analyze and save data.</p>
            </div>
          )}
          {sessions.map(s => {
            const primary = s.diagnoses[0];
            const isExpanded = expandedSession === s.id;
            const isConfirming = confirmDeleteId === s.id;
            return (
              <div key={s.id} className="card cursor-pointer" onClick={() => setExpandedSession(isExpanded ? null : s.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-[9px] font-mono text-slate-600 uppercase border border-slate-800/40 px-1.5 rounded">{PLATFORM_LABELS[s.platform]}</span>
                      {s.clientName && <span className="text-[9px] font-mono text-purple-600 border border-purple-900/30 px-1.5 rounded">{s.clientName}</span>}
                      <span className={`text-[9px] font-mono border px-1.5 rounded ${s.status === 'new' ? 'text-cyan-600 border-cyan-900/30' : s.status === 'reviewed' ? 'text-green-600 border-green-900/30' : 'text-slate-600 border-slate-800/30'}`}>{s.status}</span>
                      <span className="text-[9px] font-mono text-slate-700 ml-auto">{new Date(s.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {s.parsedMetrics.campaignName && <div className="text-xs text-white font-semibold truncate">{s.parsedMetrics.campaignName}</div>}
                    {primary && <div className={`text-[10px] font-mono mt-0.5 ${VERDICT_COLORS[primary.verdict]?.split(' ')[0] ?? 'text-slate-400'}`}>{primary.label}</div>}
                  </div>
                  <div className="flex-shrink-0 flex items-center gap-1.5">
                    <span className="text-[9px] font-mono text-slate-700">{isExpanded ? '▴' : '▾'}</span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 space-y-2" style={{ borderTop: '1px solid rgba(15,24,40,0.6)' }} onClick={e => e.stopPropagation()}>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      {[
                        { label: 'Spend', v: s.parsedMetrics.spend ? `$${s.parsedMetrics.spend}` : '—' },
                        { label: 'Conversions', v: (s.parsedMetrics.leads ?? s.parsedMetrics.smsSignups ?? s.parsedMetrics.purchases ?? '—').toString() },
                        { label: 'CPL', v: s.parsedMetrics.cpl ? `$${s.parsedMetrics.cpl.toFixed(2)}` : '—' },
                      ].map(({ label, v }) => (
                        <div key={label} className="bg-slate-900/40 rounded p-2">
                          <div className="text-xs font-mono text-slate-200">{v}</div>
                          <div className="text-[9px] text-slate-600 uppercase tracking-wider">{label}</div>
                        </div>
                      ))}
                    </div>
                    {s.clientUpdate && (
                      <div className="text-[10px] text-slate-500 leading-relaxed line-clamp-3 italic">{s.clientUpdate}</div>
                    )}
                    <div className="flex gap-2 flex-wrap pt-1">
                      <button onClick={() => loadSession(s)} className="btn-ghost btn-sm text-[10px]">↩ Load</button>
                      {!isConfirming ? (
                        <button onClick={() => setConfirmDeleteId(s.id)} className="text-[10px] font-mono text-slate-600 hover:text-red-400 transition-colors">Delete</button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-red-400 font-mono">Confirm?</span>
                          <button onClick={() => handleDelete(s.id)} className="text-[10px] text-red-400 font-mono hover:text-red-300">Yes</button>
                          <button onClick={() => setConfirmDeleteId(null)} className="text-[10px] text-slate-500 font-mono">No</button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
