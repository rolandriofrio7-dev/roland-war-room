'use client';

import { useState } from 'react';
import { scoreKnowledgeItem, HEALTH_LABEL, HEALTH_STYLE } from '@/lib/knowledgeHealth';
import { scoreExpertReasoning, EXPERT_LABEL, EXPERT_STYLE } from '@/lib/expertReasoning';
import type { KnowledgeItem, KnowledgeCategory, KnowledgeExpertMode, VerifiedStatus, KnowledgeConfidence } from '@/lib/knowledgeStore';
import { KNOWLEDGE_CATEGORIES, KNOWLEDGE_EXPERT_MODES, EXPERT_MODE_LABELS, VERIFIED_STATUSES, CONFIDENCE_LEVELS } from '@/lib/knowledgeStore';

// ─── Campaign fact detection (mirrors health engine) ──────────────────────────

const FACT_PATTERNS: RegExp[] = [
  /\$[\d,]+(\.\d+)?\s*(spend|spent|cpl|cpc|cpm)/i,
  /video\s+\d+\s+(got|spent|had|generated)/i,
  /\d{2,}\s+(leads?|signups?)\s+(today|this\s+week)/i,
  /spent\s+\$[\d,]+/i,
];

const RULE_SIGNAL = /\bshould\b|\bmust\b|\balways\b|\bnever\b|\bdo\s+not\b|\bdon'?t\b|\bif\s+.{5,}\bthen\b/i;

function looksLikeFact(item: KnowledgeItem): boolean {
  const text = [item.title, item.summary, ...item.rules].join(' ');
  return FACT_PATTERNS.some(p => p.test(text)) && !RULE_SIGNAL.test(text);
}

// ─── Category-specific tag suggestions ───────────────────────────────────────

const CATEGORY_TAGS: Record<KnowledgeCategory, string[]> = {
  'Meta Ads':            ['meta ads', 'campaign', 'creative', 'cpl', 'optimization'],
  'RIO Agency':          ['outreach', 'prospect', 'cadence', 'rio', 'lead'],
  'Sales / Outreach':    ['dm', 'pitch', 'offer', 'positioning', 'follow-up'],
  'Analytics':           ['data', 'metrics', 'reporting', 'analysis'],
  'TEAS':                ['teas', 'study', 'ati', 'nursing', 'score'],
  'Nursing Applications':['nursing', 'application', 'program', 'deadline'],
  'Healthcare Jobs':     ['job', 'healthcare', 'apply', 'follow-up'],
  'Creative Production': ['creative', 'video', 'edit', 'hook', 'workflow'],
  'Stranded Brand':      ['stranded', 'brand', 'drop', 'content'],
  'General War Room':    ['war room', 'workflow', 'system'],
};

// ─── Types ────────────────────────────────────────────────────────────────────

interface Props {
  item: KnowledgeItem;
  allItems: KnowledgeItem[];
  onSave: (updated: KnowledgeItem) => void;
  onClose: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function KnowledgeImproveModal({ item, allItems, onSave, onClose }: Props) {
  const health = scoreKnowledgeItem(item, allItems);
  const expert = scoreExpertReasoning(item);
  const isFact = looksLikeFact(item);
  const hs = HEALTH_STYLE[health.status];
  const es = EXPERT_STYLE[expert.expertStatus];

  const [form, setForm] = useState<KnowledgeItem>({ ...item });
  const [tagsInput, setTagsInput] = useState(item.tags.join(', '));
  const [ruleInputs, setRuleInputs] = useState<string[]>([...item.rules, '']);
  const [saved, setSaved] = useState(false);
  const [appliedSuggestions, setAppliedSuggestions] = useState<Set<string>>(new Set());

  const set = <K extends keyof KnowledgeItem>(k: K, v: KnowledgeItem[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  const suggestedTags = (CATEGORY_TAGS[form.category] ?? []).filter(
    t => !tagsInput.toLowerCase().includes(t)
  ).slice(0, 4);

  function addSuggestedTag(tag: string) {
    const current = tagsInput.trim();
    setTagsInput(current ? `${current}, ${tag}` : tag);
    setAppliedSuggestions(s => new Set(Array.from(s).concat([`tag:${tag}`])));
  }

  function handleApplyStatus() {
    set('verifiedStatus', 'User Playbook');
    setAppliedSuggestions(s => new Set(Array.from(s).concat(['status'])));
  }

  function handleApplyConfidence() {
    set('confidence', 'High');
    setAppliedSuggestions(s => new Set(Array.from(s).concat(['confidence'])));
  }

  function handleApplyReviewed() {
    set('lastReviewed', new Date().toISOString().slice(0, 10));
    setAppliedSuggestions(s => new Set(Array.from(s).concat(['reviewed'])));
  }

  function addBlankRule() {
    setRuleInputs(r => [...r, '']);
  }

  function patchRule(i: number, v: string) {
    setRuleInputs(r => { const n = [...r]; n[i] = v; return n; });
  }

  function removeRule(i: number) {
    setRuleInputs(r => r.filter((_, j) => j !== i));
  }

  function handleSave() {
    const tags = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
    const rules = ruleInputs.map(r => r.trim()).filter(Boolean);
    const updated: KnowledgeItem = {
      ...form,
      tags,
      rules,
      lastReviewed: form.lastReviewed,
      updatedAt: new Date().toISOString(),
    };
    onSave(updated);
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 1000);
  }

  // Compute fresh health after edits (approximate — tags from input)
  const previewItem: KnowledgeItem = {
    ...form,
    rules: ruleInputs.filter(Boolean),
    tags: tagsInput.split(',').map(t => t.trim()).filter(Boolean),
  };
  const previewHealth = scoreKnowledgeItem(previewItem, allItems.filter(a => a.id !== item.id));
  const phs = HEALTH_STYLE[previewHealth.status];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-8 px-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.82)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl overflow-hidden"
        style={{ background: '#0d1320', border: `1px solid ${hs.border}` }}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-slate-800/50">
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">Knowledge Improve</div>
            <div className="text-sm font-semibold text-slate-200 leading-snug max-w-sm">{item.title}</div>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${hs.badge}`}>
                {HEALTH_LABEL[health.status]} — {health.score}/100
              </span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${es.badge}`}>
                Expert: {EXPERT_LABEL[expert.expertStatus]} — {expert.expertScore}/100
              </span>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-400 transition-colors text-lg flex-shrink-0">✕</button>
        </div>

        <div className="px-5 py-4 space-y-5 max-h-[calc(100vh-200px)] overflow-y-auto">

          {/* Campaign fact warning */}
          {isFact && (
            <div
              className="rounded-xl px-4 py-3 space-y-1.5"
              style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)' }}
            >
              <div className="text-[11px] font-mono text-red-400 font-semibold">⚠ Campaign Fact Detected</div>
              <p className="text-[11px] text-red-400/70 leading-relaxed">
                This item contains campaign-specific numbers (spend, CPL, leads) rather than reusable strategy rules.
                Jarvis cannot use this as actionable guidance. Consider archiving it and saving the underlying principle instead.
              </p>
              <p className="text-[10px] font-mono text-red-500/60">
                Example fix: Instead of "Video 4 got $3.96 CPL", save "Monitor the leading creative for 48h before scaling budget."
              </p>
            </div>
          )}

          {/* Issues */}
          {health.reasons.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Issues Detected</div>
              <div className="space-y-1.5">
                {health.reasons.map((r, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="text-orange-400 text-[10px] mt-0.5 flex-shrink-0">▸</span>
                    <span className="text-[11px] font-mono text-slate-400">{r}</span>
                    {/* Quick-fix buttons for specific issues */}
                    {r.includes('Needs Review') && !appliedSuggestions.has('status') && (
                      <button
                        onClick={handleApplyStatus}
                        className="text-[9px] font-mono px-2 py-0.5 rounded border border-cyan-800/40 text-cyan-400 hover:bg-cyan-900/20 transition-all flex-shrink-0"
                      >
                        → Mark User Playbook
                      </button>
                    )}
                    {r.includes('Low confidence') && !appliedSuggestions.has('confidence') && (
                      <button
                        onClick={handleApplyConfidence}
                        className="text-[9px] font-mono px-2 py-0.5 rounded border border-cyan-800/40 text-cyan-400 hover:bg-cyan-900/20 transition-all flex-shrink-0"
                      >
                        → Set High
                      </button>
                    )}
                    {r.includes('reviewed') && !appliedSuggestions.has('reviewed') && (
                      <button
                        onClick={handleApplyReviewed}
                        className="text-[9px] font-mono px-2 py-0.5 rounded border border-cyan-800/40 text-cyan-400 hover:bg-cyan-900/20 transition-all flex-shrink-0"
                      >
                        → Mark Reviewed Today
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Expert reasoning section */}
          {(expert.absolutePhrases.length > 0 || expert.missingConditions.length > 0 || expert.expertWarnings.length > 0) && (
            <div
              className="rounded-xl px-4 py-3 space-y-3"
              style={{ background: 'rgba(192,132,252,0.04)', border: '1px solid rgba(192,132,252,0.15)' }}
            >
              <div className="text-[10px] font-mono text-purple-400/70 uppercase tracking-widest">Expert Reasoning Audit</div>

              {expert.absolutePhrases.length > 0 && (
                <div>
                  <div className="text-[9px] font-mono text-slate-600 mb-1.5">Absolute language detected — may need conditions:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {expert.absolutePhrases.map((phrase, i) => (
                      <span key={i}
                        className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                        style={{ background: 'rgba(251,146,60,0.08)', color: 'rgba(251,146,60,0.8)', border: '1px solid rgba(251,146,60,0.2)' }}
                      >
                        &quot;{phrase}&quot;
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {expert.missingConditions.length > 0 && (
                <div>
                  <div className="text-[9px] font-mono text-slate-600 mb-1.5">Suggested conditions to add as rules:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {expert.missingConditions.map((cond, i) => (
                      <button key={i}
                        onClick={() => {
                          setRuleInputs(r => [...r.filter(Boolean), cond, '']);
                        }}
                        className="text-[9px] font-mono px-2 py-0.5 rounded border border-purple-800/40 text-purple-400 hover:bg-purple-900/20 transition-all"
                      >
                        + {cond}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {expert.expertWarnings.length > 0 && (
                <div className="space-y-1">
                  {expert.expertWarnings.map((w, i) => (
                    <div key={i} className="text-[10px] font-mono text-orange-400/70 flex items-start gap-1.5">
                      <span className="flex-shrink-0">⚠</span><span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Title</div>
            <input
              value={form.title}
              onChange={e => set('title', e.target.value)}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[12px] text-slate-200 font-mono outline-none focus:border-cyan-900/60"
            />
          </div>

          {/* Category + Expert Mode */}
          <div className="flex gap-3 flex-wrap">
            <div className="flex-1 min-w-[140px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Category</div>
              <select
                value={form.category}
                onChange={e => set('category', e.target.value as KnowledgeCategory)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {KNOWLEDGE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[140px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Expert Mode</div>
              <select
                value={form.expertMode}
                onChange={e => set('expertMode', e.target.value as KnowledgeExpertMode)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {KNOWLEDGE_EXPERT_MODES.map(m => <option key={m} value={m}>{EXPERT_MODE_LABELS[m]}</option>)}
              </select>
            </div>
          </div>

          {/* Status + Confidence */}
          <div className="flex gap-3 flex-wrap">
            <div className="flex-1 min-w-[120px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Status</div>
              <select
                value={form.verifiedStatus}
                onChange={e => set('verifiedStatus', e.target.value as VerifiedStatus)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {VERIFIED_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[120px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Confidence</div>
              <select
                value={form.confidence}
                onChange={e => set('confidence', e.target.value as KnowledgeConfidence)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {CONFIDENCE_LEVELS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {/* Summary */}
          <div>
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Summary</div>
            <textarea
              value={form.summary}
              onChange={e => set('summary', e.target.value)}
              rows={3}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[11px] text-slate-300 font-mono outline-none focus:border-cyan-900/60 resize-y"
            />
          </div>

          {/* Rules */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Key Rules</div>
              <button
                onClick={addBlankRule}
                className="text-[9px] font-mono text-cyan-600 hover:text-cyan-400 transition-colors"
              >
                + Add Rule
              </button>
            </div>
            <div className="space-y-1.5">
              {ruleInputs.map((rule, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-700 flex-shrink-0">{i + 1}.</span>
                  <input
                    value={rule}
                    onChange={e => patchRule(i, e.target.value)}
                    placeholder="Enter rule…"
                    className="flex-1 bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1 text-[11px] text-slate-300 font-mono outline-none focus:border-cyan-900/60"
                  />
                  <button
                    onClick={() => removeRule(i)}
                    className="text-[10px] text-slate-700 hover:text-red-500 transition-colors"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Tags */}
          <div>
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Tags (comma-separated)</div>
            <input
              value={tagsInput}
              onChange={e => setTagsInput(e.target.value)}
              placeholder="meta ads, campaign, creative, cpl"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[11px] text-slate-400 font-mono outline-none focus:border-cyan-900/60"
            />
            {suggestedTags.length > 0 && (
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className="text-[9px] font-mono text-slate-700">Suggested:</span>
                {suggestedTags.map(tag => (
                  <button
                    key={tag}
                    onClick={() => addSuggestedTag(tag)}
                    className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-slate-700/40 text-slate-600 hover:text-slate-400 hover:border-slate-600/50 transition-all"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Health preview */}
          <div
            className="rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
            style={{ background: 'rgba(15,24,40,0.6)', border: '1px solid rgba(30,41,59,0.5)' }}
          >
            <div>
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-0.5">Health Preview</div>
              <div className="text-[11px] font-mono text-slate-500">Based on current edits</div>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-right">
                <div className={`text-lg font-bold font-mono ${phs.text}`}>{previewHealth.score}</div>
                <div className="text-[9px] font-mono text-slate-700">/100</div>
              </div>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${phs.badge}`}>
                {HEALTH_LABEL[previewHealth.status]}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-slate-800/40">
          <button
            onClick={onClose}
            className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-slate-700/40 text-slate-500 hover:text-slate-400 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!form.title.trim() || saved}
            className="text-[11px] font-mono px-4 py-1.5 rounded-lg border border-cyan-700/50 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40 transition-all"
          >
            {saved ? '✓ Saved' : 'Save Improvements'}
          </button>
        </div>
      </div>
    </div>
  );
}
