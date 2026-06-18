'use client';

import { useState } from 'react';
import { createProspect, saveProspect, SERVICE_FITS } from '@/lib/prospectsStore';
import type { ServiceFit } from '@/lib/prospectsStore';
import { RIO_PROFILE } from '@/lib/rioAgencyProfile';

interface FormData {
  name: string;
  businessName: string;
  website: string;
  instagram: string;
  growthGoal: string;
  serviceFit: ServiceFit;
  budget: string;
  timeline: string;
  biggestProblem: string;
  existingAssets: string;
  runningAds: string;
  platform: string;
  contactMethod: string;
  email: string;
  phone: string;
  anythingElse: string;
}

const BUDGET_OPTIONS = ['Under $500/mo', '$500–$1,000/mo', '$1,000–$2,500/mo', '$2,500–$5,000/mo', '$5,000+/mo', 'Not sure yet'];
const TIMELINE_OPTIONS = ['ASAP', '1–2 weeks', '1 month', '2–3 months', 'Just exploring'];

const STEPS = [
  { q: "What's your name and business name?", fields: ['name', 'businessName'] },
  { q: "What's your website and/or Instagram?", fields: ['website', 'instagram'] },
  { q: "What are you trying to grow?", fields: ['growthGoal'] },
  { q: "Which service fits your need best?", fields: ['serviceFit'] },
  { q: "What's your monthly budget range?", fields: ['budget'] },
  { q: "What's your timeline?", fields: ['timeline'] },
  { q: "What's your biggest problem right now?", fields: ['biggestProblem'] },
  { q: "Are you running ads now? Which platform?", fields: ['runningAds', 'platform'] },
  { q: "What content or assets do you already have?", fields: ['existingAssets'] },
  { q: "Best way to reach you?", fields: ['contactMethod', 'email', 'phone'] },
  { q: "Anything else we should know?", fields: ['anythingElse'] },
];

export default function RioIntakeFormPage() {
  const [step, setStep] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState<FormData>({
    name: '', businessName: '', website: '', instagram: '',
    growthGoal: '', serviceFit: 'Not Sure', budget: '', timeline: '',
    biggestProblem: '', existingAssets: '', runningAds: '', platform: '',
    contactMethod: '', email: '', phone: '', anythingElse: '',
  });

  const set = (k: keyof FormData, v: string) => setForm(f => ({ ...f, [k]: v }));

  const next = () => { if (step < STEPS.length - 1) setStep(s => s + 1); };
  const back = () => { if (step > 0) setStep(s => s - 1); };

  const submit = () => {
    const notes = [
      form.growthGoal      && `Growth goal: ${form.growthGoal}`,
      form.biggestProblem  && `Biggest problem: ${form.biggestProblem}`,
      form.existingAssets  && `Existing assets: ${form.existingAssets}`,
      form.runningAds      && `Running ads: ${form.runningAds}`,
      form.platform        && `Platform: ${form.platform}`,
      form.budget          && `Budget: ${form.budget}`,
      form.timeline        && `Timeline: ${form.timeline}`,
      form.anythingElse    && `Other: ${form.anythingElse}`,
    ].filter(Boolean).join('\n');

    const p = createProspect({
      businessName: form.businessName || form.name || 'Unknown',
      contactName:  form.name,
      website:      form.website,
      instagram:    form.instagram,
      email:        form.email,
      phone:        form.phone,
      serviceFit:   form.serviceFit,
      painPoint:    form.biggestProblem,
      notes,
      source:       'intake-form',
      leadType:     'inbound',
      status:       'Qualified',
      priority:     'medium',
    });
    saveProspect(p);
    setSubmitted(true);
  };

  const progress = Math.round(((step + 1) / STEPS.length) * 100);
  const current = STEPS[step];

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8" style={{ background: '#040b16' }}>
        <div className="max-w-md w-full text-center space-y-6">
          <div className="text-4xl">◈</div>
          <div>
            <h2 className="text-2xl font-bold text-white">Thanks, {form.name.split(' ')[0] || 'there'}.</h2>
            <p className="text-slate-400 mt-2 text-sm">
              We received your info for <span className="text-cyan-400">{form.businessName}</span>.
              We'll review it and reach out via {form.contactMethod || 'the best channel'}.
            </p>
          </div>
          <div className="card text-left space-y-1">
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-2">What happens next</div>
            <p className="text-[11px] text-slate-400">1. We review your info and identify the best fit.</p>
            <p className="text-[11px] text-slate-400">2. We reach out within 24–48 hours.</p>
            <p className="text-[11px] text-slate-400">3. We schedule a quick strategy call if it's a good match.</p>
          </div>
          <p className="text-[10px] text-slate-600 font-mono">
            {RIO_PROFILE.brand} · {RIO_PROFILE.location}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#040b16' }}>
      {/* Header */}
      <div className="px-8 py-6" style={{ borderBottom: '1px solid rgba(6,182,212,0.08)' }}>
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono text-cyan-600/60 uppercase tracking-widest">Rio Creative & Growth Studio</div>
            <div className="text-white font-bold text-lg">Client Intake</div>
          </div>
          <div className="text-[10px] font-mono text-slate-600">{step + 1} / {STEPS.length}</div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-0.5" style={{ background: 'rgba(6,182,212,0.08)' }}>
        <div className="h-full bg-cyan-600/60 transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>

      {/* Step content */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="max-w-lg w-full space-y-8">
          <h2 className="text-xl font-semibold text-white">{current.q}</h2>

          <div className="space-y-4">
            {/* Step 0: name + businessName */}
            {step === 0 && (
              <>
                <div>
                  <div className="text-[10px] font-mono text-slate-600 mb-1">Your Name</div>
                  <input autoFocus type="text" value={form.name} onChange={e => set('name', e.target.value)}
                    placeholder="Roland" onKeyDown={e => e.key === 'Enter' && next()}
                    className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 transition-all font-mono" />
                </div>
                <div>
                  <div className="text-[10px] font-mono text-slate-600 mb-1">Business Name</div>
                  <input type="text" value={form.businessName} onChange={e => set('businessName', e.target.value)}
                    placeholder="Acme Brand" onKeyDown={e => e.key === 'Enter' && next()}
                    className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 transition-all font-mono" />
                </div>
              </>
            )}

            {/* Step 1: website + instagram */}
            {step === 1 && (
              <>
                <div>
                  <div className="text-[10px] font-mono text-slate-600 mb-1">Website (optional)</div>
                  <input autoFocus type="text" value={form.website} onChange={e => set('website', e.target.value)}
                    placeholder="yourbrand.com"
                    className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 transition-all font-mono" />
                </div>
                <div>
                  <div className="text-[10px] font-mono text-slate-600 mb-1">Instagram handle (optional)</div>
                  <input type="text" value={form.instagram} onChange={e => set('instagram', e.target.value)}
                    placeholder="@yourbrand"
                    className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 transition-all font-mono" />
                </div>
              </>
            )}

            {/* Step 2: growthGoal */}
            {step === 2 && (
              <textarea autoFocus value={form.growthGoal} onChange={e => set('growthGoal', e.target.value)}
                placeholder="More sales, more followers, more SMS subscribers, event coverage, better content…"
                className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 transition-all font-mono resize-y"
                rows={4} />
            )}

            {/* Step 3: serviceFit */}
            {step === 3 && (
              <div className="grid grid-cols-2 gap-2">
                {SERVICE_FITS.map(s => (
                  <button
                    key={s}
                    onClick={() => set('serviceFit', s)}
                    className={`text-left text-[11px] font-mono px-3 py-2.5 rounded-lg border transition-all ${form.serviceFit === s ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/30 text-slate-500 hover:text-slate-300 hover:border-slate-600/40'}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Step 4: budget */}
            {step === 4 && (
              <div className="space-y-2">
                {BUDGET_OPTIONS.map(b => (
                  <button
                    key={b}
                    onClick={() => set('budget', b)}
                    className={`w-full text-left text-sm font-mono px-4 py-3 rounded-lg border transition-all ${form.budget === b ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/30 text-slate-400 hover:text-slate-200 hover:border-slate-600/40'}`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            )}

            {/* Step 5: timeline */}
            {step === 5 && (
              <div className="space-y-2">
                {TIMELINE_OPTIONS.map(t => (
                  <button
                    key={t}
                    onClick={() => set('timeline', t)}
                    className={`w-full text-left text-sm font-mono px-4 py-3 rounded-lg border transition-all ${form.timeline === t ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/30 text-slate-400 hover:text-slate-200 hover:border-slate-600/40'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            {/* Step 6: biggestProblem */}
            {step === 6 && (
              <textarea autoFocus value={form.biggestProblem} onChange={e => set('biggestProblem', e.target.value)}
                placeholder="Not enough traffic, bad creative, no follow-up system, inconsistent posting…"
                className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 transition-all font-mono resize-y"
                rows={4} />
            )}

            {/* Step 7: runningAds + platform */}
            {step === 7 && (
              <>
                <div className="flex gap-3">
                  {['Yes', 'No', 'Used to'].map(v => (
                    <button key={v} onClick={() => set('runningAds', v)}
                      className={`flex-1 text-sm font-mono py-3 rounded-lg border transition-all ${form.runningAds === v ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/30 text-slate-400 hover:text-slate-200'}`}>
                      {v}
                    </button>
                  ))}
                </div>
                {form.runningAds === 'Yes' && (
                  <input type="text" value={form.platform} onChange={e => set('platform', e.target.value)}
                    placeholder="Meta, TikTok, Google…"
                    className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 font-mono" />
                )}
              </>
            )}

            {/* Step 8: existingAssets */}
            {step === 8 && (
              <textarea autoFocus value={form.existingAssets} onChange={e => set('existingAssets', e.target.value)}
                placeholder="Photos, videos, brand kit, previous ad creatives, product shots…"
                className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 font-mono resize-y"
                rows={4} />
            )}

            {/* Step 9: contact */}
            {step === 9 && (
              <>
                <div className="flex gap-3">
                  {['Instagram DM', 'Email', 'Text / Phone'].map(v => (
                    <button key={v} onClick={() => set('contactMethod', v)}
                      className={`flex-1 text-xs font-mono py-3 rounded-lg border transition-all ${form.contactMethod === v ? 'border-cyan-700/60 bg-cyan-900/20 text-cyan-300' : 'border-slate-700/30 bg-slate-900/30 text-slate-400 hover:text-slate-200'}`}>
                      {v}
                    </button>
                  ))}
                </div>
                <input type="email" value={form.email} onChange={e => set('email', e.target.value)}
                  placeholder="email@example.com (optional)"
                  className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 font-mono" />
                <input type="tel" value={form.phone} onChange={e => set('phone', e.target.value)}
                  placeholder="Phone number (optional)"
                  className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 font-mono" />
              </>
            )}

            {/* Step 10: anythingElse */}
            {step === 10 && (
              <textarea autoFocus value={form.anythingElse} onChange={e => set('anythingElse', e.target.value)}
                placeholder="Any context, questions, or details that would help us understand your situation…"
                className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-700/60 font-mono resize-y"
                rows={4} />
            )}
          </div>

          {/* Nav buttons */}
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button onClick={back} className="btn-ghost btn-sm text-slate-500">← Back</button>
            )}
            {step < STEPS.length - 1 ? (
              <button onClick={next} className="btn-primary btn-sm ml-auto">Next →</button>
            ) : (
              <button onClick={submit} className="btn-confirm btn-sm ml-auto">Submit →</button>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-8 py-4 text-center" style={{ borderTop: '1px solid rgba(6,182,212,0.06)' }}>
        <p className="text-[10px] text-slate-700 font-mono">{RIO_PROFILE.tagline} · {RIO_PROFILE.location}</p>
      </div>
    </div>
  );
}
