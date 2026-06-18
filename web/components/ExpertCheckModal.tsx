'use client';

import { useState } from 'react';
import { scoreExpertReasoning, EXPERT_LABEL, EXPERT_STYLE, RISK_STYLE } from '@/lib/expertReasoning';
import { scoreKnowledgeItem, HEALTH_LABEL, HEALTH_STYLE } from '@/lib/knowledgeHealth';
import {
  KNOWLEDGE_TYPES, KNOWLEDGE_TYPE_LABELS, KNOWLEDGE_TYPE_STYLE,
  saveKnowledgeItem,
} from '@/lib/knowledgeStore';
import type { KnowledgeItem, KnowledgeType } from '@/lib/knowledgeStore';

// ─── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  item: KnowledgeItem;
  allItems: KnowledgeItem[];
  onSave: (updated: KnowledgeItem) => void;
  onClose: () => void;
}

// ─── Component ─────────────────────────────────────────────────────────────────

export default function ExpertCheckModal({ item, allItems, onSave, onClose }: Props) {
  const health  = scoreKnowledgeItem(item, allItems);
  const expert  = scoreExpertReasoning(item);
  const hs = HEALTH_STYLE[health.status];
  const es = EXPERT_STYLE[expert.expertStatus];
  const rs = RISK_STYLE[expert.accuracyRisk];

  const { suggestedRewrite } = expert;

  // User approval state for each suggestion
  const [applyTitle,   setApplyTitle]   = useState(!!suggestedRewrite.title);
  const [applySummary, setApplySummary] = useState(!!suggestedRewrite.summary);
  const [selectedRules, setSelectedRules] = useState<boolean[]>(
    suggestedRewrite.additionalRules.map(() => true),
  );
  const [selectedWarns, setSelectedWarns] = useState<boolean[]>(
    suggestedRewrite.warningsToAdd.map(() => true),
  );
  const [knowledgeType, setKnowledgeType] = useState<KnowledgeType>(
    suggestedRewrite.suggestedType,
  );
  const [applyType, setApplyType] = useState(
    suggestedRewrite.suggestedType !== item.knowledgeType,
  );

  const [saved, setSaved] = useState(false);

  const hasAnySuggestion =
    !!suggestedRewrite.title ||
    !!suggestedRewrite.summary ||
    suggestedRewrite.additionalRules.length > 0 ||
    suggestedRewrite.warningsToAdd.length > 0;

  function handleApplySelected() {
    const updated: KnowledgeItem = { ...item, updatedAt: new Date().toISOString() };

    if (applyTitle && suggestedRewrite.title) {
      updated.title = suggestedRewrite.title;
    }
    if (applySummary && suggestedRewrite.summary) {
      updated.summary = suggestedRewrite.summary;
    }
    const newRules = suggestedRewrite.additionalRules.filter((_, i) => selectedRules[i]);
    if (newRules.length > 0) {
      updated.rules = [...item.rules, ...newRules];
    }
    const newWarns = suggestedRewrite.warningsToAdd.filter((_, i) => selectedWarns[i]);
    if (newWarns.length > 0) {
      updated.warnings = [...item.warnings, ...newWarns];
    }
    if (applyType) {
      updated.knowledgeType = knowledgeType;
    }
    updated.lastReviewed = new Date().toISOString().slice(0, 10);

    saveKnowledgeItem(updated);
    onSave(updated);
    setSaved(true);
    setTimeout(onClose, 900);
  }

  function handleMarkConditional() {
    const updated: KnowledgeItem = {
      ...item,
      knowledgeType: 'conditional-rule',
      lastReviewed: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };
    saveKnowledgeItem(updated);
    onSave(updated);
    setSaved(true);
    setTimeout(onClose, 900);
  }

  function handleMarkExpert() {
    const updated: KnowledgeItem = {
      ...item,
      knowledgeType: 'universal-rule',
      verifiedStatus: 'Verified',
      lastReviewed: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };
    saveKnowledgeItem(updated);
    onSave(updated);
    setSaved(true);
    setTimeout(onClose, 900);
  }

  const scoreGap = health.score - expert.expertScore;
  const showGapWarning = health.score >= 70 && expert.expertScore < 55;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-10 pb-8 px-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.85)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl overflow-hidden"
        style={{ background: '#0d1320', border: `1px solid ${es.border}` }}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-slate-800/50">
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-0.5">Expert Reasoning Check</div>
            <div className="text-sm font-semibold text-slate-200 leading-snug max-w-sm pr-4">{item.title}</div>
            {item.knowledgeType && (
              <span className={`inline-flex items-center mt-1 px-2 py-0.5 rounded text-[9px] font-mono border ${KNOWLEDGE_TYPE_STYLE[item.knowledgeType]}`}>
                {KNOWLEDGE_TYPE_LABELS[item.knowledgeType]}
              </span>
            )}
          </div>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-400 transition-colors text-lg flex-shrink-0">✕</button>
        </div>

        <div className="px-5 py-5 space-y-5 max-h-[calc(100vh-180px)] overflow-y-auto">

          {/* Score row */}
          <div className="grid grid-cols-3 gap-3">
            {/* Health */}
            <div
              className="rounded-xl px-3 py-3 text-center"
              style={{ background: 'rgba(15,24,40,0.6)', border: `1px solid ${hs.border}` }}
            >
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Health</div>
              <div className={`text-2xl font-bold font-mono ${hs.text}`}>{health.score}</div>
              <div className="text-[9px] font-mono text-slate-700">/100</div>
              <span className={`inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono border ${hs.badge}`}>
                {HEALTH_LABEL[health.status]}
              </span>
            </div>

            {/* Expert */}
            <div
              className="rounded-xl px-3 py-3 text-center"
              style={{ background: 'rgba(15,24,40,0.6)', border: `1px solid ${es.border}` }}
            >
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Expert</div>
              <div className={`text-2xl font-bold font-mono ${es.text}`}>{expert.expertScore}</div>
              <div className="text-[9px] font-mono text-slate-700">/100</div>
              <span className={`inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono border ${es.badge}`}>
                {EXPERT_LABEL[expert.expertStatus]}
              </span>
            </div>

            {/* Accuracy Risk */}
            <div
              className="rounded-xl px-3 py-3 text-center"
              style={{ background: 'rgba(15,24,40,0.6)', border: '1px solid rgba(30,41,59,0.5)' }}
            >
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Accuracy Risk</div>
              <div className="text-2xl font-bold font-mono text-slate-500">
                {expert.accuracyRisk === 'low' ? '✓' : expert.accuracyRisk === 'medium' ? '~' : '⚠'}
              </div>
              <div className="text-[9px] font-mono text-slate-700">risk</div>
              <span className={`inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono border ${rs.badge}`}>
                {rs.text}
              </span>
            </div>
          </div>

          {/* Gap warning */}
          {showGapWarning && (
            <div
              className="rounded-lg px-3 py-2.5 flex items-center gap-2"
              style={{ background: 'rgba(251,146,60,0.06)', border: '1px solid rgba(251,146,60,0.2)' }}
            >
              <span className="text-orange-400 text-[11px] flex-shrink-0">⚠</span>
              <span className="text-[11px] font-mono text-orange-400/80">
                Formatted well (Health {health.score}) but reasoning may be too broad (Expert {expert.expertScore}). Gap: {scoreGap} points.
              </span>
            </div>
          )}

          {/* Sub-scores */}
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Conditionality', expert.conditionalityScore, 30],
              ['Precision',      expert.precisionScore,      30],
            ].map(([label, score, max]) => (
              <div
                key={label as string}
                className="rounded-lg px-3 py-2 flex items-center justify-between"
                style={{ background: 'rgba(15,24,40,0.4)', border: '1px solid rgba(30,41,59,0.5)' }}
              >
                <span className="text-[10px] font-mono text-slate-600">{label}</span>
                <span className={`text-[11px] font-mono font-medium ${(score as number) >= (max as number) * 0.7 ? 'text-green-400' : (score as number) >= (max as number) * 0.4 ? 'text-yellow-400' : 'text-orange-400'}`}>
                  {score}/{max}
                </span>
              </div>
            ))}
          </div>

          {/* Absolute phrases */}
          {expert.absolutePhrases.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-orange-400/70 uppercase tracking-widest mb-2">Absolute Language Detected</div>
              <div className="space-y-1">
                {expert.absolutePhrases.map((phrase, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-orange-400 text-[10px] flex-shrink-0">▸</span>
                    <span
                      className="text-[11px] font-mono px-2 py-0.5 rounded"
                      style={{ background: 'rgba(251,146,60,0.1)', border: '1px solid rgba(251,146,60,0.2)', color: 'rgba(251,146,60,0.9)' }}
                    >
                      "{phrase}"
                    </span>
                    <span className="text-[10px] font-mono text-slate-600">— used without conditions in this context</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing conditions */}
          {expert.missingConditions.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-cyan-500/50 uppercase tracking-widest mb-2">
                Missing Conditions for {item.category}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {expert.missingConditions.map((cond, i) => (
                  <span
                    key={i}
                    className="text-[10px] font-mono px-2 py-0.5 rounded border border-cyan-900/40 text-cyan-600/70"
                  >
                    + {cond}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Expert reasons */}
          {expert.expertReasons.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Reasoning Issues</div>
              <div className="space-y-1.5">
                {expert.expertReasons.map((r, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className={`text-[10px] mt-0.5 flex-shrink-0 ${es.text}`}>▸</span>
                    <span className="text-[11px] font-mono text-slate-500">{r}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Expert warnings */}
          {expert.expertWarnings.length > 0 && (
            <div
              className="rounded-lg px-3 py-2.5 space-y-1"
              style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.15)' }}
            >
              <div className="text-[9px] font-mono text-red-500/70 uppercase tracking-widest mb-1">What Jarvis Should Avoid</div>
              {expert.expertWarnings.map((w, i) => (
                <div key={i} className="text-[11px] font-mono text-red-400/70">{w}</div>
              ))}
            </div>
          )}

          {/* Suggested improvements */}
          {hasAnySuggestion && (
            <div className="space-y-3">
              <div className="text-[10px] font-mono text-cyan-500/50 uppercase tracking-widest">Suggested Improvements</div>

              {/* Title suggestion */}
              {suggestedRewrite.title && (
                <div
                  className="rounded-lg px-3 py-2.5 space-y-1.5"
                  style={{ background: 'rgba(15,24,40,0.6)', border: '1px solid rgba(30,41,59,0.5)' }}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Title Update</div>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyTitle}
                        onChange={e => setApplyTitle(e.target.checked)}
                        className="accent-cyan-500"
                      />
                      <span className="text-[9px] font-mono text-slate-600">Apply</span>
                    </label>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300">{suggestedRewrite.title}</div>
                </div>
              )}

              {/* Summary suggestion */}
              {suggestedRewrite.summary && (
                <div
                  className="rounded-lg px-3 py-2.5 space-y-1.5"
                  style={{ background: 'rgba(15,24,40,0.6)', border: '1px solid rgba(30,41,59,0.5)' }}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Summary Update</div>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applySummary}
                        onChange={e => setApplySummary(e.target.checked)}
                        className="accent-cyan-500"
                      />
                      <span className="text-[9px] font-mono text-slate-600">Apply</span>
                    </label>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 leading-relaxed">{suggestedRewrite.summary}</div>
                </div>
              )}

              {/* Additional rules */}
              {suggestedRewrite.additionalRules.length > 0 && (
                <div>
                  <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-2">Rules to Add (check to include)</div>
                  <div className="space-y-1.5">
                    {suggestedRewrite.additionalRules.map((rule, i) => (
                      <label
                        key={i}
                        className="flex items-start gap-2 cursor-pointer group"
                      >
                        <input
                          type="checkbox"
                          checked={selectedRules[i] ?? true}
                          onChange={e => setSelectedRules(prev => {
                            const next = [...prev];
                            next[i] = e.target.checked;
                            return next;
                          })}
                          className="accent-cyan-500 flex-shrink-0 mt-0.5"
                        />
                        <span className={`text-[11px] font-mono leading-relaxed transition-colors ${selectedRules[i] ? 'text-slate-300' : 'text-slate-700'}`}>
                          {rule}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings to add */}
              {suggestedRewrite.warningsToAdd.length > 0 && (
                <div>
                  <div className="text-[9px] font-mono text-yellow-600/60 uppercase tracking-widest mb-2">Warnings / Anti-patterns to Add</div>
                  <div className="space-y-1.5">
                    {suggestedRewrite.warningsToAdd.map((warn, i) => (
                      <label
                        key={i}
                        className="flex items-start gap-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedWarns[i] ?? true}
                          onChange={e => setSelectedWarns(prev => {
                            const next = [...prev];
                            next[i] = e.target.checked;
                            return next;
                          })}
                          className="accent-yellow-500 flex-shrink-0 mt-0.5"
                        />
                        <span className={`text-[11px] font-mono leading-relaxed transition-colors ${selectedWarns[i] ? 'text-yellow-500/80' : 'text-slate-700'}`}>
                          ⚠ {warn}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Knowledge type */}
              <div
                className="rounded-lg px-3 py-2.5 space-y-1.5"
                style={{ background: 'rgba(15,24,40,0.6)', border: '1px solid rgba(30,41,59,0.5)' }}
              >
                <div className="flex items-center justify-between">
                  <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Knowledge Type</div>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyType}
                      onChange={e => setApplyType(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    <span className="text-[9px] font-mono text-slate-600">Apply</span>
                  </label>
                </div>
                <select
                  value={knowledgeType}
                  onChange={e => setKnowledgeType(e.target.value as KnowledgeType)}
                  className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
                >
                  {KNOWLEDGE_TYPES.map(t => (
                    <option key={t} value={t}>{KNOWLEDGE_TYPE_LABELS[t]}</option>
                  ))}
                </select>
                <div className="text-[10px] font-mono text-slate-700">
                  {knowledgeType === 'conditional-rule' && 'Jarvis will use this rule only under stated conditions.'}
                  {knowledgeType === 'universal-rule' && 'Jarvis will treat this as broadly applicable guidance.'}
                  {knowledgeType === 'campaign-fact' && 'Jarvis will exclude this from strategy guidance (one-time data).'}
                  {knowledgeType === 'heuristic' && 'Jarvis will cite this as a rule of thumb, not a hard rule.'}
                  {knowledgeType === 'needs-verification' && 'Jarvis will note this needs external verification before citing.'}
                  {knowledgeType === 'workflow' && 'Jarvis will treat this as a step-by-step process.'}
                  {knowledgeType === 'checklist' && 'Jarvis will treat this as a repeatable checklist.'}
                </div>
              </div>
            </div>
          )}

          {!hasAnySuggestion && expert.expertReasons.length === 0 && (
            <div className="py-6 text-center">
              <div className="text-2xl text-slate-800 mb-2">✓</div>
              <p className="text-sm text-slate-600">No specific rewrites suggested. This item looks well-reasoned.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-800/40 space-y-2">
          {saved ? (
            <div className="text-center text-[12px] font-mono text-green-400">✓ Saved</div>
          ) : (
            <>
              {hasAnySuggestion && (
                <button
                  onClick={handleApplySelected}
                  className="w-full text-[11px] font-mono px-4 py-2 rounded-lg border border-cyan-700/50 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 transition-all"
                >
                  Apply Selected Improvements
                </button>
              )}
              <div className="flex gap-2">
                <button
                  onClick={handleMarkConditional}
                  className="flex-1 text-[10px] font-mono px-3 py-1.5 rounded-lg border border-cyan-800/40 text-cyan-500 hover:bg-cyan-900/15 transition-all"
                >
                  Mark as Conditional Rule
                </button>
                <button
                  onClick={handleMarkExpert}
                  className="flex-1 text-[10px] font-mono px-3 py-1.5 rounded-lg border border-green-800/40 text-green-500 hover:bg-green-900/15 transition-all"
                >
                  Mark as Verified Expert Rule
                </button>
              </div>
              <button
                onClick={onClose}
                className="w-full text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
              >
                Leave Unchanged
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
