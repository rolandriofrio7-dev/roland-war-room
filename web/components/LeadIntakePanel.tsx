'use client';

import { useState } from 'react';
import { createProspect, saveProspect, SERVICE_FITS } from '@/lib/prospectsStore';
import type { Prospect, ServiceFit } from '@/lib/prospectsStore';
import { RIO_PROFILE } from '@/lib/rioAgencyProfile';

interface ParsedLead {
  business: string;
  industry: string;
  serviceFit: ServiceFit;
  priority: 'high' | 'medium' | 'low';
  painPoint: string;
  opportunity: string;
  qualityScore: number;
  outreachAngle: string;
  notes: string;
  rawAnalysis: string;
}

function parseLead(text: string): ParsedLead {
  const get = (field: string) => {
    const m = text.match(new RegExp(`^${field}[:\\s]+(.+)`, 'mi'));
    return m?.[1]?.trim() ?? '';
  };
  const serviceFitRaw = get('SERVICE FIT');
  const serviceFit = SERVICE_FITS.find(f =>
    serviceFitRaw.toLowerCase().includes(f.toLowerCase())
  ) ?? 'Not Sure';
  const priorityRaw = get('PRIORITY').toLowerCase();
  const priority = priorityRaw.includes('high') ? 'high' : priorityRaw.includes('low') ? 'low' : 'medium';
  const qualityScore = Math.min(10, Math.max(1, parseInt(get('QUALITY')) || 5));
  return {
    business: get('BUSINESS') || get('BUSINESS NAME'),
    industry: get('INDUSTRY'),
    serviceFit,
    priority,
    painPoint: get('PAIN POINT') || get('PAIN'),
    opportunity: get('OPPORTUNITY'),
    qualityScore,
    outreachAngle: get('OUTREACH ANGLE') || get('OUTREACH'),
    notes: get('NOTES'),
    rawAnalysis: text,
  };
}

function buildQualifyPrompt(rawText: string): string {
  return `You are qualifying a prospect for Rio Creative & Growth Studio — a Houston-based creative and growth agency.

Rio services: Growth Partnership ($999/mo), Paid Media Management, Creative for Paid Media ($1,500), Retention/SMS/Email ($2,500), Event Coverage, Photo Shoot, Film/Edit, Technical Packet ($250).
Rio proof: 5.0x blended ROAS ($500 → $2,500), Acme brand film + SMS funnel at $3.30 CPL.

Analyze the pasted lead info and respond in EXACTLY this format (one line per field):

BUSINESS: [business name]
INDUSTRY: [industry category]
SERVICE FIT: [one of: Growth & Performance | Creative Production | Paid Media | Content / Creative | Event Coverage | Photo Shoot | Film/Edit | Retention/SMS/Email | Technical Packet | Not Sure]
PRIORITY: [high | medium | low]
PAIN POINT: [what problem this business has that Rio can solve — 1 sentence]
OPPORTUNITY: [the best angle for Rio to help — 1 sentence]
QUALITY: [1-10 where 10 = perfect Rio prospect]
OUTREACH ANGLE: [the first sentence you'd send them — direct and specific, not generic]
NOTES: [anything else worth knowing]

Lead info to analyze:
${rawText.trim()}`;
}

interface Props {
  onProspectSaved?: (p: Prospect) => void;
}

export default function LeadIntakePanel({ onProspectSaved }: Props) {
  const [rawText, setRawText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ParsedLead | null>(null);
  const [showSave, setShowSave] = useState(false);
  const [form, setForm] = useState<Partial<Prospect>>({});
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [dmText, setDmText] = useState('');
  const [dmLoading, setDmLoading] = useState(false);

  const analyze = async () => {
    if (!rawText.trim()) return;
    setIsAnalyzing(true);
    setAnalysis(null);
    setShowSave(false);
    setDmText('');
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: buildQualifyPrompt(rawText),
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium',
          responseStyle: 'operator',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = parseLead(data.response ?? '');
        setAnalysis(parsed);
        setForm({
          businessName: parsed.business,
          industry: parsed.industry,
          serviceFit: parsed.serviceFit,
          priority: parsed.priority,
          painPoint: parsed.painPoint,
          opportunity: parsed.opportunity,
          outreachAngle: parsed.outreachAngle,
          qualityScore: parsed.qualityScore,
          notes: `${parsed.notes}\n\n--- Raw paste ---\n${rawText.slice(0, 500)}`.trim(),
          source: 'manual-intake',
        });
      }
    } catch {}
    setIsAnalyzing(false);
  };

  const generateDm = async () => {
    if (!analysis) return;
    setDmLoading(true);
    const proof = RIO_PROFILE.proof.headline;
    const prompt = `Write an Instagram DM to ${form.businessName || 'this business'} for Rio Creative & Growth Studio. Keep it under 80 words. Lead with something specific about their business. One clear, direct CTA. Sound like a real person. No "I came across your profile." No guaranteed results. No emoji spam.

Lead: ${[form.businessName, form.industry, form.location].filter(Boolean).join(' | ')}
Pain: ${form.painPoint || 'unknown'}
Angle: ${form.outreachAngle || ''}
Service fit: ${form.serviceFit || 'not sure'}
Rio proof: ${proof}`;
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'rio-operator',
          question: prompt,
          warRoomContext: '',
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium',
          responseStyle: 'operator',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDmText(data.response ?? '');
      }
    } catch {}
    setDmLoading(false);
  };

  const save = () => {
    if (!form.businessName?.trim()) return;
    const p = createProspect(form as Prospect & { businessName: string });
    saveProspect(p);
    onProspectSaved?.(p);
    setSavedFeedback(true);
    setTimeout(() => { setSavedFeedback(false); setShowSave(false); setAnalysis(null); setRawText(''); setDmText(''); }, 2000);
  };

  const qColor = (q: number) =>
    q >= 8 ? 'text-green-400' : q >= 5 ? 'text-yellow-400' : 'text-red-400';

  return (
    <div className="space-y-5">
      {/* Paste area */}
      <div>
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">
          Paste Lead Info
        </div>
        <textarea
          value={rawText}
          onChange={e => setRawText(e.target.value)}
          placeholder={`Paste anything: Instagram bio, website copy, Google Maps listing, DM notes, conversation summary, or your own notes about a business.\n\nExample:\nTexas Tapas Houston\nIG: @texastapas\nDowntown Houston restaurant, 4.8 stars, 2.1k followers\nLooks like they don't run ads. No reels, only static posts.\nEvent space available for private dining. Could use event coverage or brand content.`}
          className="w-full bg-slate-900/40 border border-slate-700/30 rounded-lg px-3 py-3 text-xs text-slate-300 placeholder-slate-700 outline-none focus:border-cyan-900/60 transition-all font-mono resize-y"
          rows={8}
        />
        <div className="flex gap-2 mt-2">
          <button
            onClick={analyze}
            disabled={!rawText.trim() || isAnalyzing}
            className="btn-primary btn-sm disabled:opacity-40"
          >
            {isAnalyzing ? '⊛ Qualifying…' : '⊛ Qualify Lead'}
          </button>
          {(rawText || analysis) && (
            <button onClick={() => { setRawText(''); setAnalysis(null); setShowSave(false); setDmText(''); }}
              className="btn-ghost btn-sm text-slate-500">
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Analysis results */}
      {analysis && (
        <>
          {/* Quality + summary row */}
          <div className="card">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-1.5">
                <div className="text-white font-semibold text-sm">{analysis.business || '(unknown business)'}</div>
                <div className="text-[11px] text-slate-500 font-mono">{analysis.industry}</div>
                <div className="flex items-center gap-2 flex-wrap mt-2">
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-cyan-900/40 text-cyan-600 bg-cyan-500/5">{analysis.serviceFit}</span>
                  <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${analysis.priority === 'high' ? 'border-red-900/40 text-red-400' : analysis.priority === 'low' ? 'border-slate-800/40 text-slate-600' : 'border-yellow-900/40 text-yellow-500'}`}>
                    {analysis.priority} priority
                  </span>
                </div>
              </div>
              <div className="text-center flex-shrink-0">
                <div className={`text-2xl font-bold font-mono ${qColor(analysis.qualityScore)}`}>{analysis.qualityScore}</div>
                <div className="text-[9px] text-slate-600 uppercase tracking-widest">/ 10</div>
              </div>
            </div>

            {analysis.painPoint && (
              <div className="mt-3 pt-3" style={{ borderTop: '1px solid rgba(15,24,40,0.6)' }}>
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Pain Point</div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{analysis.painPoint}</p>
              </div>
            )}
            {analysis.opportunity && (
              <div className="mt-2">
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Opportunity</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{analysis.opportunity}</p>
              </div>
            )}
            {analysis.outreachAngle && (
              <div className="mt-2">
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Outreach Angle</div>
                <p className="text-[11px] text-cyan-400 font-mono leading-relaxed">{analysis.outreachAngle}</p>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => setShowSave(s => !s)}
              className="btn-confirm btn-sm"
            >
              {savedFeedback ? '✓ Saved' : '★ Save as Prospect'}
            </button>
            <button
              onClick={generateDm}
              disabled={dmLoading}
              className="btn-ghost btn-sm disabled:opacity-40"
            >
              {dmLoading ? '⊛ Generating…' : '▶ Generate DM'}
            </button>
          </div>

          {/* DM output */}
          {dmText && (
            <div className="card space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Generated DM</div>
                <button
                  onClick={async () => { try { await navigator.clipboard.writeText(dmText); } catch {} }}
                  className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors"
                >
                  ⎘ Copy
                </button>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">{dmText}</p>
            </div>
          )}

          {/* Save form */}
          {showSave && !savedFeedback && (
            <div className="card space-y-3">
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-1">Confirm & Save Prospect</div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Business Name *', field: 'businessName' },
                  { label: 'Contact Name', field: 'contactName' },
                  { label: 'Location', field: 'location' },
                  { label: 'Industry', field: 'industry' },
                  { label: 'Instagram', field: 'instagram' },
                  { label: 'Website', field: 'website' },
                  { label: 'Email', field: 'email' },
                  { label: 'Source', field: 'source' },
                ].map(({ label, field }) => (
                  <div key={field}>
                    <div className="text-[9px] font-mono text-slate-600 mb-0.5">{label}</div>
                    <input
                      type="text"
                      value={(form[field as keyof Prospect] as string) ?? ''}
                      onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))}
                      className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono"
                    />
                  </div>
                ))}
              </div>
              <div>
                <div className="text-[9px] font-mono text-slate-600 mb-0.5">Follow-up Date</div>
                <input
                  type="date"
                  value={(form.nextFollowUp as string) ?? ''}
                  onChange={e => setForm(f => ({ ...f, nextFollowUp: e.target.value }))}
                  className="bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-cyan-900/60 font-mono"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={save} disabled={!form.businessName?.trim()} className="btn-confirm btn-sm disabled:opacity-40">
                  {savedFeedback ? '✓ Saved!' : 'Save Prospect'}
                </button>
                <button onClick={() => setShowSave(false)} className="btn-ghost btn-sm text-slate-500">Cancel</button>
              </div>
            </div>
          )}
          {savedFeedback && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-lg" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)' }}>
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0" />
              <span className="text-xs text-green-400 font-mono">Prospect saved — find them in the Prospects tab.</span>
            </div>
          )}
        </>
      )}

      {/* Empty state */}
      {!analysis && !rawText && !isAnalyzing && (
        <div className="text-center py-8">
          <div className="text-2xl mb-3">◈</div>
          <p className="text-[11px] text-slate-600 font-mono">Paste anything about a potential client above</p>
          <p className="text-[10px] text-slate-700 font-mono mt-1">Instagram bio · website copy · Google listing · DM conversation · your own notes</p>
        </div>
      )}
    </div>
  );
}
