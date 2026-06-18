'use client';

import { useState } from 'react';
import type {
  AdCampaign, MetaObjective, BudgetType, ConversionLocation,
  PlacementType, AdFormat, DataQuality, AdRecommendation
} from '@/lib/types';
import type { Client } from '@/lib/types';

type FormData = Omit<AdCampaign, 'id' | 'createdAt' | 'updatedAt'>;
type FormTab = 'campaign' | 'adset' | 'creative' | 'metrics' | 'diagnosis';

const OBJECTIVES: MetaObjective[] = ['Awareness', 'Traffic', 'Engagement', 'Leads', 'App promotion', 'Sales'];
const BUDGET_TYPES: BudgetType[] = ['ABO', 'CBO', 'ACB'];
const CONVERSION_LOCATIONS: ConversionLocation[] = ['Website', 'App', 'Messaging apps', 'Instant forms', 'Calls', 'Website and app', 'Instagram profile', 'Facebook page', 'Other'];
const PLACEMENT_TYPES: PlacementType[] = ['Advantage+ placements', 'Manual placements'];
const AD_FORMATS: AdFormat[] = ['Single image', 'Video', 'Carousel', 'Collection', 'Reel', 'Story'];
const DATA_QUALITIES: DataQuality[] = ['Strong', 'Limited', 'Too early', 'Unknown'];
const RECOMMENDATIONS: AdRecommendation[] = ['Keep running', 'Kill', 'Scale', 'Duplicate / test', 'Needs more data'];

const PERFORMANCE_GOALS: Record<MetaObjective, string[]> = {
  Awareness: ['Reach', 'Impressions', 'ThruPlay', 'Ad recall lift'],
  Traffic: ['Link clicks', 'Landing page views', 'Daily unique reach'],
  Engagement: ['Post engagement', 'Video views', 'ThruPlay', 'Page follows'],
  Leads: ['Leads', 'Conversion leads'],
  'App promotion': ['App installs', 'App events', 'App installs and events'],
  Sales: ['Conversions', 'Catalog sales', 'Value'],
};

const CONVERSION_DEFAULTS: Record<MetaObjective, ConversionLocation[]> = {
  Awareness: ['Website', 'Instagram profile', 'Facebook page'],
  Traffic: ['Website', 'App', 'Messaging apps'],
  Engagement: ['Website', 'Instagram profile', 'Facebook page', 'Messaging apps'],
  Leads: ['Website', 'Instant forms', 'Messaging apps', 'Calls'],
  'App promotion': ['App', 'Website and app'],
  Sales: ['Website', 'App', 'Website and app'],
};

const RESULT_LABEL: Record<MetaObjective, string> = {
  Awareness: 'CPM',
  Traffic: 'CPC',
  Engagement: 'Cost/Engagement',
  Leads: 'CPL',
  'App promotion': 'CPI',
  Sales: 'CPA',
};

const RESULT_FIELD: Record<MetaObjective, string> = {
  Awareness: 'CPM (cost per 1,000 impressions)',
  Traffic: 'CPC (cost per click)',
  Engagement: 'Cost per engagement',
  Leads: 'CPL (cost per lead)',
  'App promotion': 'CPI (cost per install)',
  Sales: 'CPA (cost per purchase)',
};

function getWarnings(form: FormData): string[] {
  const w: string[] = [];
  if (form.objective === 'Engagement' && form.leads > 2) {
    w.push('Engagement objective is not optimized for lead collection. Consider switching to Leads objective if SMS signups are the goal.');
  }
  if (form.objective === 'Traffic' && form.leads > 5) {
    w.push('Traffic objective optimizes for clicks, not leads. A Leads objective with Instant Form or Website conversion will be more efficient.');
  }
  if (form.objective === 'Awareness' && (form.leads > 0 || form.purchases > 0)) {
    w.push('Awareness campaigns are for reach/impressions — not conversions. If you\'re tracking leads/purchases, the wrong objective is active.');
  }
  if (form.objective === 'Leads' && form.conversionLocation === 'Instagram profile') {
    w.push('Instagram profile is not a typical conversion location for a Leads objective. Use Instant forms or Website.');
  }
  if (form.spend > 0 && form.leads === 0 && form.purchases === 0 && form.objective !== 'Awareness' && form.objective !== 'Engagement') {
    w.push('Spend recorded but zero results. Check that conversion events are firing and the pixel is active.');
  }
  return w;
}

const EMPTY: FormData = {
  clientId: '', clientName: '',
  campaignName: '', objective: 'Leads', buyingType: 'Auction', budgetType: 'ABO',
  dailyBudget: 0, lifetimeBudget: 0,
  conversionLocation: 'Website', performanceGoal: 'Leads', attribution: '7-day click, 1-day view',
  audience: '', placementType: 'Advantage+ placements', startDate: '', endDate: '',
  creativeName: '', adFormat: 'Single image', ctaButton: '', destinationUrl: '', postId: '', hook: '', offerText: '',
  spend: 0, reach: 0, impressions: 0, frequency: 0, cpm: 0, cpc: 0, ctr: 0,
  linkClicks: 0, landingPageViews: 0, leads: 0, purchases: 0, costPerResult: 0,
  revenue: 0, engagements: 0, videoViews: 0, appInstalls: 0,
  diagnosis: '', dataQuality: 'Too early', recommendation: 'Needs more data', nextCheckIn: '', notes: '',
  externalTrackedConversions: 0, externalSourceName: '', trackingCaveat: '',
};

interface Props {
  initial?: AdCampaign;
  clients: Client[];
  onSave: (data: FormData) => void;
  onCancel: () => void;
}

function N({ label, value, onChange, hint }: { label: string; value: number; onChange: (n: number) => void; hint?: string }) {
  return (
    <div>
      <label className="form-label">{label}{hint && <span className="text-slate-600 font-normal ml-1 normal-case tracking-normal">({hint})</span>}</label>
      <input type="number" step="0.01" min="0" className="form-input w-full"
        value={value || ''}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        placeholder="0" />
    </div>
  );
}

export default function CampaignForm({ initial, clients, onSave, onCancel }: Props) {
  const [tab, setTab] = useState<FormTab>('campaign');
  const [form, setForm] = useState<FormData>(initial ? {
    clientId: initial.clientId, clientName: initial.clientName,
    campaignName: initial.campaignName, objective: initial.objective,
    buyingType: initial.buyingType, budgetType: initial.budgetType,
    dailyBudget: initial.dailyBudget, lifetimeBudget: initial.lifetimeBudget,
    conversionLocation: initial.conversionLocation, performanceGoal: initial.performanceGoal,
    attribution: initial.attribution, audience: initial.audience,
    placementType: initial.placementType, startDate: initial.startDate, endDate: initial.endDate,
    creativeName: initial.creativeName, adFormat: initial.adFormat, ctaButton: initial.ctaButton,
    destinationUrl: initial.destinationUrl, postId: initial.postId, hook: initial.hook, offerText: initial.offerText,
    spend: initial.spend, reach: initial.reach, impressions: initial.impressions,
    frequency: initial.frequency, cpm: initial.cpm, cpc: initial.cpc, ctr: initial.ctr,
    linkClicks: initial.linkClicks, landingPageViews: initial.landingPageViews,
    leads: initial.leads, purchases: initial.purchases, costPerResult: initial.costPerResult,
    revenue: initial.revenue, engagements: initial.engagements, videoViews: initial.videoViews,
    appInstalls: initial.appInstalls,
    diagnosis: initial.diagnosis, dataQuality: initial.dataQuality,
    recommendation: initial.recommendation, nextCheckIn: initial.nextCheckIn, notes: initial.notes,
    externalTrackedConversions: initial.externalTrackedConversions ?? 0,
    externalSourceName: initial.externalSourceName ?? '',
    trackingCaveat: initial.trackingCaveat ?? '',
  } : EMPTY);

  const set = <K extends keyof FormData>(key: K, val: FormData[K]) => setForm((f) => ({ ...f, [key]: val }));

  const handleObjectiveChange = (obj: MetaObjective) => {
    const goals = PERFORMANCE_GOALS[obj];
    setForm((f) => ({
      ...f,
      objective: obj,
      performanceGoal: goals[0],
    }));
  };

  const handleClientChange = (clientId: string) => {
    const client = clients.find((c) => c.id === clientId);
    setForm((f) => ({ ...f, clientId, clientName: client?.brand ?? '' }));
  };

  const warnings = getWarnings(form);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.campaignName.trim()) { setTab('campaign'); return; }
    onSave(form);
  };

  const tabs: { key: FormTab; label: string }[] = [
    { key: 'campaign', label: 'Campaign' },
    { key: 'adset', label: 'Ad Set' },
    { key: 'creative', label: 'Ad Creative' },
    { key: 'metrics', label: 'Metrics' },
    { key: 'diagnosis', label: 'Diagnosis' },
  ];

  const objColor: Record<MetaObjective, string> = {
    Awareness: 'bg-blue-500/10 text-blue-400 border-blue-800/40',
    Traffic: 'bg-purple-500/10 text-purple-400 border-purple-800/40',
    Engagement: 'bg-pink-500/10 text-pink-400 border-pink-800/40',
    Leads: 'bg-cyan-500/10 text-cyan-400 border-cyan-800/40',
    'App promotion': 'bg-orange-500/10 text-orange-400 border-orange-800/40',
    Sales: 'bg-green-500/10 text-green-400 border-green-800/40',
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-0">
      {/* Tab bar */}
      <div className="flex border-b border-slate-800 -mx-1 mb-5">
        {tabs.map(({ key, label }) => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-all -mb-px ${
              tab === key ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {/* CAMPAIGN TAB */}
      {tab === 'campaign' && (
        <div className="space-y-4">
          <div>
            <label className="form-label">Campaign Name *</label>
            <input className="form-input w-full" value={form.campaignName}
              onChange={(e) => set('campaignName', e.target.value)}
              placeholder="Acme SMS Signup — June 2026" required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Client</label>
              <select className="form-input w-full" value={form.clientId} onChange={(e) => handleClientChange(e.target.value)}>
                <option value="">— Select client —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.brand} ({c.name})</option>)}
                <option value="__manual">Manual entry</option>
              </select>
            </div>
            {form.clientId === '__manual' && (
              <div>
                <label className="form-label">Client Name</label>
                <input className="form-input w-full" value={form.clientName}
                  onChange={(e) => set('clientName', e.target.value)} placeholder="Brand name" />
              </div>
            )}
          </div>

          <div>
            <label className="form-label">Campaign Objective</label>
            <p className="text-[10px] text-slate-600 mb-2">This determines which KPIs are tracked and what Meta optimizes for.</p>
            <div className="grid grid-cols-3 gap-2">
              {OBJECTIVES.map((obj) => (
                <button key={obj} type="button" onClick={() => handleObjectiveChange(obj)}
                  className={`border rounded-lg px-3 py-2.5 text-sm font-medium transition-all text-left ${
                    form.objective === obj
                      ? `${objColor[obj]} border`
                      : 'border-slate-700/50 text-slate-400 hover:border-slate-600'
                  }`}>
                  {obj}
                  {form.objective === obj && (
                    <div className="text-[10px] mt-0.5 opacity-60">{RESULT_LABEL[obj]}</div>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="form-label">Budget Type</label>
              <div className="flex gap-2">
                {BUDGET_TYPES.map((b) => (
                  <button key={b} type="button" onClick={() => set('budgetType', b)}
                    className={`chip ${form.budgetType === b ? 'chip-on' : 'chip-off'}`}>{b}</button>
                ))}
              </div>
            </div>
            <N label="Daily Budget ($)" value={form.dailyBudget} onChange={(v) => set('dailyBudget', v)} />
            <N label="Lifetime Budget ($)" value={form.lifetimeBudget} onChange={(v) => set('lifetimeBudget', v)} />
          </div>

          <div>
            <label className="form-label">Buying Type</label>
            <input className="form-input w-48" value={form.buyingType}
              onChange={(e) => set('buyingType', e.target.value)} placeholder="Auction" />
          </div>
        </div>
      )}

      {/* AD SET TAB */}
      {tab === 'adset' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Conversion Location</label>
              <p className="text-[10px] text-slate-600 mb-1">Typical for {form.objective}: {CONVERSION_DEFAULTS[form.objective].join(', ')}</p>
              <select className="form-input w-full" value={form.conversionLocation}
                onChange={(e) => set('conversionLocation', e.target.value as ConversionLocation)}>
                {CONVERSION_LOCATIONS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Performance Goal</label>
              <select className="form-input w-full" value={form.performanceGoal}
                onChange={(e) => set('performanceGoal', e.target.value)}>
                {PERFORMANCE_GOALS[form.objective].map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="form-label">Attribution Window</label>
            <input className="form-input w-full" value={form.attribution}
              onChange={(e) => set('attribution', e.target.value)} placeholder="7-day click, 1-day view" />
          </div>

          <div>
            <label className="form-label">Audience</label>
            <input className="form-input w-full" value={form.audience}
              onChange={(e) => set('audience', e.target.value)} placeholder="Broad / interest-based streetwear, 18-35…" />
          </div>

          <div>
            <label className="form-label">Placements</label>
            <div className="flex gap-2">
              {PLACEMENT_TYPES.map((p) => (
                <button key={p} type="button" onClick={() => set('placementType', p)}
                  className={`chip ${form.placementType === p ? 'chip-on' : 'chip-off'}`}>{p}</button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Start Date</label>
              <input type="date" className="form-input w-full" value={form.startDate}
                onChange={(e) => set('startDate', e.target.value)} />
            </div>
            <div>
              <label className="form-label">End Date</label>
              <input type="date" className="form-input w-full" value={form.endDate}
                onChange={(e) => set('endDate', e.target.value)} />
            </div>
          </div>
        </div>
      )}

      {/* AD CREATIVE TAB */}
      {tab === 'creative' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Creative / Ad Name</label>
              <input className="form-input w-full" value={form.creativeName}
                onChange={(e) => set('creativeName', e.target.value)} placeholder="V1 - Hoodie static" />
            </div>
            <div>
              <label className="form-label">Ad Format</label>
              <select className="form-input w-full" value={form.adFormat}
                onChange={(e) => set('adFormat', e.target.value as AdFormat)}>
                {AD_FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">CTA Button</label>
              <input className="form-input w-full" value={form.ctaButton}
                onChange={(e) => set('ctaButton', e.target.value)} placeholder="Sign Up / Shop Now / Learn More" />
            </div>
            <div>
              <label className="form-label">Destination URL</label>
              <input className="form-input w-full" value={form.destinationUrl}
                onChange={(e) => set('destinationUrl', e.target.value)} placeholder="https://…" />
            </div>
          </div>

          <div>
            <label className="form-label">Post ID (optional)</label>
            <input className="form-input w-full" value={form.postId}
              onChange={(e) => set('postId', e.target.value)} placeholder="123456789" />
          </div>

          <div>
            <label className="form-label">Hook / Opening Line</label>
            <input className="form-input w-full" value={form.hook}
              onChange={(e) => set('hook', e.target.value)} placeholder="SMS-first offer: get 10% off your order" />
          </div>

          <div>
            <label className="form-label">Offer Copy</label>
            <textarea className="form-input w-full" value={form.offerText} rows={2}
              onChange={(e) => set('offerText', e.target.value)} placeholder="10% off first order via SMS signup" />
          </div>
        </div>
      )}

      {/* METRICS TAB */}
      {tab === 'metrics' && (
        <div className="space-y-4">
          <div className="card-sm bg-cyan-950/10 border-cyan-900/30 mb-2">
            <p className="text-xs text-cyan-400/70">
              Objective: <strong>{form.objective}</strong> — Primary KPI: <strong>{RESULT_FIELD[form.objective]}</strong>
            </p>
          </div>

          {/* Always visible */}
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Spend & Reach</div>
            <div className="grid grid-cols-3 gap-3">
              <N label="Spend ($)" value={form.spend} onChange={(v) => set('spend', v)} />
              <N label="Reach" value={form.reach} onChange={(v) => set('reach', v)} />
              <N label="Impressions" value={form.impressions} onChange={(v) => set('impressions', v)} />
              <N label="Frequency" value={form.frequency} onChange={(v) => set('frequency', v)} />
              <N label="CPM ($)" value={form.cpm} onChange={(v) => set('cpm', v)} hint="cost per 1,000 impr." />
              <N label="CTR (%)" value={form.ctr} onChange={(v) => set('ctr', v)} />
            </div>
          </div>

          {/* Traffic metrics */}
          {(form.objective === 'Traffic' || form.objective === 'Leads' || form.objective === 'Sales') && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Traffic</div>
              <div className="grid grid-cols-3 gap-3">
                <N label="Link Clicks" value={form.linkClicks} onChange={(v) => set('linkClicks', v)} />
                <N label="CPC ($)" value={form.cpc} onChange={(v) => set('cpc', v)} />
                <N label="LP Views" value={form.landingPageViews} onChange={(v) => set('landingPageViews', v)} />
              </div>
            </div>
          )}

          {/* Engagement metrics */}
          {(form.objective === 'Engagement') && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Engagement</div>
              <div className="grid grid-cols-3 gap-3">
                <N label="Post Engagements" value={form.engagements} onChange={(v) => set('engagements', v)} />
                <N label="Video Views" value={form.videoViews} onChange={(v) => set('videoViews', v)} />
                <N label="Link Clicks" value={form.linkClicks} onChange={(v) => set('linkClicks', v)} />
                <N label="CPC ($)" value={form.cpc} onChange={(v) => set('cpc', v)} />
              </div>
            </div>
          )}

          {/* Lead metrics */}
          {form.objective === 'Leads' && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Leads (Primary KPI)</div>
              <div className="grid grid-cols-2 gap-3">
                <N label="Leads" value={form.leads} onChange={(v) => set('leads', v)} />
                <N label="CPL ($)" value={form.costPerResult} onChange={(v) => set('costPerResult', v)} hint="cost per lead" />
              </div>
            </div>
          )}

          {/* Sales metrics */}
          {form.objective === 'Sales' && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Sales (Primary KPI)</div>
              <div className="grid grid-cols-3 gap-3">
                <N label="Purchases" value={form.purchases} onChange={(v) => set('purchases', v)} />
                <N label="CPA ($)" value={form.costPerResult} onChange={(v) => set('costPerResult', v)} hint="cost per purchase" />
                <N label="Revenue ($)" value={form.revenue} onChange={(v) => set('revenue', v)} />
              </div>
            </div>
          )}

          {/* App installs */}
          {form.objective === 'App promotion' && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">App Installs (Primary KPI)</div>
              <div className="grid grid-cols-2 gap-3">
                <N label="App Installs" value={form.appInstalls} onChange={(v) => set('appInstalls', v)} />
                <N label="CPI ($)" value={form.costPerResult} onChange={(v) => set('costPerResult', v)} hint="cost per install" />
              </div>
            </div>
          )}

          {/* Awareness */}
          {form.objective === 'Awareness' && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">Awareness (Primary KPI)</div>
              <div className="grid grid-cols-2 gap-3">
                <N label="CPM ($)" value={form.cpm} onChange={(v) => set('cpm', v)} />
                <N label="Cost/Result ($)" value={form.costPerResult} onChange={(v) => set('costPerResult', v)} />
                <N label="Video Views" value={form.videoViews} onChange={(v) => set('videoViews', v)} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* DIAGNOSIS TAB */}
      {tab === 'diagnosis' && (
        <div className="space-y-4">
          {/* Auto-warnings */}
          {warnings.length > 0 && (
            <div className="space-y-2">
              {warnings.map((w, i) => (
                <div key={i} className="flex gap-2 bg-yellow-900/10 border border-yellow-800/30 rounded-lg p-3">
                  <span className="text-yellow-400 text-sm flex-shrink-0">⚠</span>
                  <p className="text-xs text-yellow-300/80 leading-relaxed">{w}</p>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="form-label">Data Quality</label>
            <div className="flex flex-wrap gap-2">
              {DATA_QUALITIES.map((q) => (
                <button key={q} type="button" onClick={() => set('dataQuality', q)}
                  className={`chip ${form.dataQuality === q ? 'chip-on' : 'chip-off'}`}>{q}</button>
              ))}
            </div>
          </div>

          <div>
            <label className="form-label">Recommendation</label>
            <div className="flex flex-wrap gap-2">
              {RECOMMENDATIONS.map((r) => (
                <button key={r} type="button" onClick={() => set('recommendation', r)}
                  className={`chip ${form.recommendation === r ? 'chip-on' : 'chip-off'}`}>{r}</button>
              ))}
            </div>
          </div>

          <div>
            <label className="form-label">Diagnosis</label>
            <textarea className="form-input w-full" rows={4} value={form.diagnosis}
              onChange={(e) => set('diagnosis', e.target.value)}
              placeholder="What's working, what's broken, what needs to change…" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Next Check-in Date</label>
              <input type="date" className="form-input w-full" value={form.nextCheckIn}
                onChange={(e) => set('nextCheckIn', e.target.value)} />
            </div>
          </div>

          {/* External Conversion Tracking */}
          <div className="pt-2 border-t border-slate-800/50">
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-3">External Conversion Tracking (optional)</div>
            <p className="text-[10px] text-slate-700 mb-3">Use when a non-Meta tool (Postscript, Klaviyo, etc.) is the source of truth for conversions.</p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="form-label">External Source Name</label>
                <input className="form-input w-full" value={form.externalSourceName ?? ''}
                  onChange={(e) => set('externalSourceName', e.target.value)}
                  placeholder="Postscript, Klaviyo…" />
              </div>
              <N label="External Tracked Conversions" value={form.externalTrackedConversions ?? 0}
                onChange={(v) => set('externalTrackedConversions', v)} hint="total from external source" />
            </div>
            {(form.externalTrackedConversions ?? 0) > 0 && form.spend > 0 && (
              <p className="text-[10px] font-mono text-cyan-500/60 mb-2">
                Auto-computed: ${(form.spend / (form.externalTrackedConversions ?? 1)).toFixed(2)} per {form.externalSourceName || 'external'} conversion
              </p>
            )}
            <div>
              <label className="form-label">Tracking Caveat</label>
              <textarea className="form-input w-full" rows={2} value={form.trackingCaveat ?? ''}
                onChange={(e) => set('trackingCaveat', e.target.value)}
                placeholder="e.g. Meta lead event not fully active early in campaign — external source is the better reference for total conversions." />
            </div>
          </div>

          <div>
            <label className="form-label">Notes</label>
            <textarea className="form-input w-full" rows={3} value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="Scale rules, creative notes, anything to remember…" />
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="flex gap-3 pt-4 mt-4 border-t border-slate-800">
        <button type="submit" className="btn-primary">{initial ? 'Save Changes' : 'Add Campaign'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
        {warnings.length > 0 && (
          <button type="button" onClick={() => setTab('diagnosis')}
            className="ml-auto text-xs text-yellow-400/80 border border-yellow-800/30 rounded-lg px-3 py-1.5 hover:border-yellow-700/50 transition-all">
            ⚠ {warnings.length} warning{warnings.length !== 1 ? 's' : ''} — view
          </button>
        )}
      </div>
    </form>
  );
}
