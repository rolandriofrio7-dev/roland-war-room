'use client';

import { useState, useEffect } from 'react';
import { extractFromResponse } from '@/lib/responseExtractor';
import type { SuggestedKnowledgeItem, SuggestedTaskItem } from '@/lib/responseExtractor';
import { createKnowledgeItem, saveKnowledgeItem, getKnowledge } from '@/lib/knowledgeStore';
import { scoreKnowledgeItem, HEALTH_LABEL, HEALTH_STYLE } from '@/lib/knowledgeHealth';
import type { KnowledgeHealthResult } from '@/lib/knowledgeHealth';
import { scoreExpertReasoning, EXPERT_LABEL, EXPERT_STYLE } from '@/lib/expertReasoning';
import type { ExpertReasoningResult } from '@/lib/expertReasoning';
import type {
  KnowledgeCategory,
  KnowledgeExpertMode,
  VerifiedStatus,
  KnowledgeConfidence,
} from '@/lib/knowledgeStore';
import { addResponseTasksToBoard } from '@/lib/responseStore';
import type { ActionItemCategory } from '@/lib/agentTypes';

// ─── Constants ────────────────────────────────────────────────────────────────

const KNOWLEDGE_CATEGORIES: KnowledgeCategory[] = [
  'Meta Ads', 'RIO Agency', 'Sales / Outreach', 'Analytics',
  'TEAS', 'Nursing Applications', 'Healthcare Jobs',
  'Creative Production', 'Stranded Brand', 'General War Room',
];

const EXPERT_MODES: KnowledgeExpertMode[] = [
  'ads-strategist', 'rio-operator', 'teas-coach',
  'job-operator', 'creative-director', 'chief-of-staff', 'all',
];

const VERIFIED_STATUSES: VerifiedStatus[] = ['Verified', 'User Playbook', 'Needs Review', 'Outdated'];

const CONFIDENCE_LEVELS: KnowledgeConfidence[] = ['High', 'Medium', 'Low'];

const TASK_CATEGORIES: ActionItemCategory[] = [
  'Today', 'TEAS', 'Job Search', 'Client', 'Ads',
  'Stranded', 'Creative', 'Blocker', 'Waiting On',
];

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  responseId: string;
  responseText: string;
  responseQuestion?: string;
  agentId?: string;
  onClose: () => void;
  onSaved: (savedKnowledge: number, savedTasks: number) => void;
}

type Tab = 'knowledge' | 'tasks' | 'ignored';

// ─── Component ────────────────────────────────────────────────────────────────

export default function GenerateKnowledgeModal({
  responseId,
  responseText,
  responseQuestion,
  agentId,
  onClose,
  onSaved,
}: Props) {
  const [tab, setTab] = useState<Tab>('knowledge');
  const [knowledge, setKnowledge] = useState<SuggestedKnowledgeItem[]>([]);
  const [tasks, setTasks] = useState<SuggestedTaskItem[]>([]);
  const [ignoredFacts, setIgnoredFacts] = useState<string[]>([]);
  const [healthPreviews, setHealthPreviews] = useState<Map<string, KnowledgeHealthResult>>(new Map());
  const [expertPreviews, setExpertPreviews] = useState<Map<string, ExpertReasoningResult>>(new Map());
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Expanded edit panels per knowledge item
  const [expandedKItems, setExpandedKItems] = useState<Set<string>>(new Set());

  useEffect(() => {
    const result = extractFromResponse(responseText, agentId);
    setTasks(result.tasks);
    setIgnoredFacts(result.ignoredFacts);

    // Compute health + expert previews; auto-uncheck too-absolute/risky items
    try {
      const existingItems = getKnowledge();
      const previews = new Map<string, KnowledgeHealthResult>();
      const expertPvs = new Map<string, ExpertReasoningResult>();
      const updatedKnowledge = result.knowledge.map(k => {
        const mockItem = {
          id: k.id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          title: k.title, category: k.category, expertMode: k.expertMode, summary: k.summary,
          sourceType: 'AI Response' as const, verifiedStatus: k.verifiedStatus,
          confidence: k.confidence, appliesTo: 'All campaigns',
          rules: k.rules, examples: [], warnings: [], lastReviewed: new Date().toISOString().slice(0, 10),
          tags: k.tags, archived: false, linkedResponseId: responseId,
        };
        previews.set(k.id, scoreKnowledgeItem(mockItem, existingItems));
        const er = scoreExpertReasoning(mockItem);
        expertPvs.set(k.id, er);
        // Auto-uncheck items that are too absolute or risky
        if (er.expertStatus === 'too-absolute' || er.expertStatus === 'risky') {
          return { ...k, included: false };
        }
        return k;
      });
      setHealthPreviews(previews);
      setExpertPreviews(expertPvs);
      setKnowledge(updatedKnowledge);
    } catch { setKnowledge(result.knowledge); }
  }, [responseText, agentId, responseId]);

  // ── Knowledge item mutations ─────────────────────────────────────────────────

  function patchKnowledge<K extends keyof SuggestedKnowledgeItem>(
    id: string,
    field: K,
    value: SuggestedKnowledgeItem[K],
  ) {
    setKnowledge(prev => prev.map(k => k.id === id ? { ...k, [field]: value } : k));
  }

  function patchKnowledgeRule(id: string, idx: number, value: string) {
    setKnowledge(prev => prev.map(k => {
      if (k.id !== id) return k;
      const rules = [...k.rules];
      rules[idx] = value;
      return { ...k, rules };
    }));
  }

  function addRule(id: string) {
    setKnowledge(prev => prev.map(k =>
      k.id === id ? { ...k, rules: [...k.rules, ''] } : k,
    ));
  }

  function removeRule(id: string, idx: number) {
    setKnowledge(prev => prev.map(k =>
      k.id === id ? { ...k, rules: k.rules.filter((_, i) => i !== idx) } : k,
    ));
  }

  function toggleKItem(id: string) {
    setKnowledge(prev => prev.map(k => k.id === id ? { ...k, included: !k.included } : k));
  }

  function toggleKExpand(id: string) {
    setExpandedKItems(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  // ── Task mutations ────────────────────────────────────────────────────────────

  function patchTask<K extends keyof SuggestedTaskItem>(
    id: string,
    field: K,
    value: SuggestedTaskItem[K],
  ) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
  }

  function toggleTask(id: string) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, included: !t.included } : t));
  }

  // ── Counts ────────────────────────────────────────────────────────────────────

  const includedKnowledge = knowledge.filter(k => k.included);
  const includedTasks = tasks.filter(t => t.included);

  // ── Save ──────────────────────────────────────────────────────────────────────

  async function handleSave() {
    setSaving(true);
    let kSaved = 0;
    let tSaved = 0;

    try {
      for (const k of includedKnowledge) {
        const item = createKnowledgeItem({
          title: k.title.trim(),
          category: k.category,
          expertMode: k.expertMode,
          summary: k.summary.trim(),
          sourceType: 'AI Response',
          verifiedStatus: k.verifiedStatus,
          confidence: k.confidence,
          appliesTo: 'All campaigns',
          rules: k.rules.filter(r => r.trim()),
          examples: [],
          warnings: [],
          tags: k.tags,
          linkedResponseId: responseId,
        });
        saveKnowledgeItem(item);
        kSaved++;
      }

      if (includedTasks.length > 0) {
        const taskLabel = responseQuestion
          ? responseQuestion.slice(0, 50)
          : 'AI Response';
        const result = addResponseTasksToBoard(
          includedTasks.map(t => ({
            text: t.text,
            category: t.category,
            priority: t.priority,
          })),
          responseId,
          taskLabel,
        );
        tSaved = result.added;
      }

      setSaveMsg(`Saved ${kSaved} knowledge item${kSaved !== 1 ? 's' : ''} and ${tSaved} task${tSaved !== 1 ? 's' : ''}.`);
      setTimeout(() => {
        onSaved(kSaved, tSaved);
        onClose();
      }, 1200);
    } finally {
      setSaving(false);
    }
  }

  // ── Tab counts ────────────────────────────────────────────────────────────────
  const hasKnowledge = knowledge.length > 0;
  const hasTasks = tasks.length > 0;
  const hasIgnored = ignoredFacts.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 pb-8 px-4"
      style={{ background: 'rgba(0,0,0,0.82)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-2xl flex flex-col rounded-2xl overflow-hidden"
        style={{
          background: '#0d1320',
          border: '1px solid rgba(6,182,212,0.18)',
          maxHeight: 'calc(100vh - 80px)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/50 flex-shrink-0">
          <div>
            <div className="text-[10px] font-mono text-cyan-500/50 uppercase tracking-widest mb-0.5">Phase 3.11.6H</div>
            <div className="text-sm font-semibold text-slate-200">Generate Knowledge + Tasks</div>
            {responseQuestion && (
              <div className="text-[11px] font-mono text-slate-600 mt-0.5 truncate max-w-sm">
                From: {responseQuestion.slice(0, 60)}{responseQuestion.length > 60 ? '…' : ''}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-slate-600 hover:text-slate-400 transition-colors text-lg"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-5 pt-4 flex-shrink-0">
          {([
            ['knowledge', `Knowledge (${knowledge.length})`, hasKnowledge],
            ['tasks', `Tasks (${tasks.length})`, hasTasks],
            ['ignored', `Ignored Facts (${ignoredFacts.length})`, hasIgnored],
          ] as [Tab, string, boolean][]).map(([key, label, active]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`text-[11px] font-mono px-3 py-1.5 rounded-lg border transition-all ${
                tab === key
                  ? 'border-cyan-700/50 bg-cyan-500/10 text-cyan-300'
                  : active
                    ? 'border-slate-700/40 bg-transparent text-slate-500 hover:text-slate-400'
                    : 'border-slate-800/30 bg-transparent text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">

          {/* ── Knowledge tab ── */}
          {tab === 'knowledge' && (
            <div className="space-y-3">
              {knowledge.length === 0 ? (
                <div className="py-10 text-center">
                  <div className="text-2xl text-slate-800 mb-2">◎</div>
                  <p className="text-sm text-slate-600 italic">
                    No reusable knowledge patterns detected in this response.
                  </p>
                  <p className="text-[11px] font-mono text-slate-700 mt-1">
                    Responses with rules, strategies, or principles generate suggestions.
                  </p>
                </div>
              ) : (
                knowledge.map(k => (
                  <KnowledgeItemCard
                    key={k.id}
                    item={k}
                    healthPreview={healthPreviews.get(k.id)}
                    expertPreview={expertPreviews.get(k.id)}
                    expanded={expandedKItems.has(k.id)}
                    onToggleInclude={() => toggleKItem(k.id)}
                    onToggleExpand={() => toggleKExpand(k.id)}
                    onChange={(field, value) => patchKnowledge(k.id, field, value as never)}
                    onRuleChange={(idx, val) => patchKnowledgeRule(k.id, idx, val)}
                    onAddRule={() => addRule(k.id)}
                    onRemoveRule={idx => removeRule(k.id, idx)}
                  />
                ))
              )}
            </div>
          )}

          {/* ── Tasks tab ── */}
          {tab === 'tasks' && (
            <div className="space-y-2">
              {tasks.length === 0 ? (
                <div className="py-10 text-center">
                  <div className="text-2xl text-slate-800 mb-2">◎</div>
                  <p className="text-sm text-slate-600 italic">No actionable tasks detected.</p>
                  <p className="text-[11px] font-mono text-slate-700 mt-1">
                    Use the Extract Tasks flow in this card to add custom tasks.
                  </p>
                </div>
              ) : (
                tasks.map(t => (
                  <TaskItemRow
                    key={t.id}
                    item={t}
                    onToggle={() => toggleTask(t.id)}
                    onChange={(field, value) => patchTask(t.id, field, value as never)}
                  />
                ))
              )}
            </div>
          )}

          {/* ── Ignored tab ── */}
          {tab === 'ignored' && (
            <div className="space-y-2">
              <p className="text-[11px] font-mono text-slate-600 mb-3 leading-relaxed">
                These are campaign-specific facts — they are one-time data points, not reusable rules.
                They were excluded from knowledge suggestions intentionally.
              </p>
              {ignoredFacts.length === 0 ? (
                <p className="text-[11px] font-mono text-slate-700 italic">No specific data facts identified.</p>
              ) : (
                ignoredFacts.map((fact, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 px-3 py-2 rounded-lg"
                    style={{ background: 'rgba(15,24,40,0.6)', border: '1px solid rgba(30,41,59,0.5)' }}
                  >
                    <span className="text-slate-700 text-[10px] font-mono mt-0.5 flex-shrink-0">—</span>
                    <span className="text-[11px] font-mono text-slate-500">{fact}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-slate-800/40 flex-shrink-0">
          <div className="text-[10px] font-mono text-slate-700">
            {includedKnowledge.length} knowledge · {includedTasks.length} tasks selected
          </div>
          {saveMsg ? (
            <div className="text-[11px] font-mono text-green-400">{saveMsg}</div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-slate-700/40 text-slate-500 hover:text-slate-400 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || (includedKnowledge.length === 0 && includedTasks.length === 0)}
                className="text-[11px] font-mono px-4 py-1.5 rounded-lg border border-cyan-700/50 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40 transition-all"
              >
                {saving ? 'Saving…' : `Save ${includedKnowledge.length + includedTasks.length} items`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── KnowledgeItemCard ────────────────────────────────────────────────────────

interface KnowledgeItemCardProps {
  item: SuggestedKnowledgeItem;
  healthPreview?: KnowledgeHealthResult;
  expertPreview?: ExpertReasoningResult;
  expanded: boolean;
  onToggleInclude: () => void;
  onToggleExpand: () => void;
  onChange: (field: keyof SuggestedKnowledgeItem, value: unknown) => void;
  onRuleChange: (idx: number, value: string) => void;
  onAddRule: () => void;
  onRemoveRule: (idx: number) => void;
}

function KnowledgeItemCard({
  item,
  healthPreview,
  expertPreview,
  expanded,
  onToggleInclude,
  onToggleExpand,
  onChange,
  onRuleChange,
  onAddRule,
  onRemoveRule,
}: KnowledgeItemCardProps) {
  const isDup = !!item.duplicateOf;
  const hs = healthPreview ? HEALTH_STYLE[healthPreview.status] : null;
  const es = expertPreview ? EXPERT_STYLE[expertPreview.expertStatus] : null;
  const isUncheckedByExpert = expertPreview &&
    (expertPreview.expertStatus === 'too-absolute' || expertPreview.expertStatus === 'risky');
  const border = item.included
    ? isDup
      ? '1px solid rgba(234,179,8,0.3)'
      : '1px solid rgba(34,211,238,0.2)'
    : isUncheckedByExpert
      ? '1px solid rgba(251,146,60,0.2)'
      : '1px solid rgba(30,41,59,0.4)';

  return (
    <div
      className="rounded-xl overflow-hidden transition-all"
      style={{ background: '#0a0f1a', border }}
    >
      {/* Row */}
      <div className="flex items-center gap-3 px-4 py-3">
        <input
          type="checkbox"
          checked={item.included}
          onChange={onToggleInclude}
          className="flex-shrink-0 accent-cyan-500"
        />
        <div className="flex-1 min-w-0">
          <div className={`text-[12px] font-mono font-medium truncate ${item.included ? 'text-slate-200' : 'text-slate-600'}`}>
            {item.title}
          </div>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-[10px] font-mono text-slate-600">{item.category}</span>
            <span className="text-slate-800">·</span>
            <span className="text-[10px] font-mono text-slate-700">{item.confidence} confidence</span>
            {healthPreview && hs && (
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${hs.badge}`}>
                {HEALTH_LABEL[healthPreview.status]} · {healthPreview.score}/100
              </span>
            )}
            {expertPreview && es && (
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${es.badge}`}>
                Expert: {EXPERT_LABEL[expertPreview.expertStatus]} · {expertPreview.expertScore}/100
              </span>
            )}
            {isUncheckedByExpert && !item.included && (
              <span
                className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                style={{ background: 'rgba(251,146,60,0.08)', color: 'rgba(251,146,60,0.8)', border: '1px solid rgba(251,146,60,0.2)' }}
              >
                ⚠ Auto-unchecked — too absolute for Jarvis
              </span>
            )}
            {isDup && (
              <span
                className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                style={{ background: 'rgba(234,179,8,0.08)', color: 'rgba(234,179,8,0.7)', border: '1px solid rgba(234,179,8,0.2)' }}
              >
                ⚠ Similar exists: "{item.duplicateOf?.slice(0, 35)}{(item.duplicateOf?.length ?? 0) > 35 ? '…' : ''}"
              </span>
            )}
          </div>
        </div>
        <button
          onClick={onToggleExpand}
          className="text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors flex-shrink-0 px-2 py-1"
        >
          {expanded ? '↑ collapse' : '↓ edit'}
        </button>
      </div>

      {/* Expanded edit form */}
      {expanded && (
        <div className="border-t border-slate-800/40 px-4 py-4 space-y-3">

          {/* Title */}
          <div>
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Title</div>
            <input
              value={item.title}
              onChange={e => onChange('title', e.target.value)}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[11px] text-slate-300 font-mono outline-none focus:border-cyan-900/60"
            />
          </div>

          {/* Category + ExpertMode row */}
          <div className="flex gap-3 flex-wrap">
            <div className="flex-1 min-w-[140px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Category</div>
              <select
                value={item.category}
                onChange={e => onChange('category', e.target.value as KnowledgeCategory)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {KNOWLEDGE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[140px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Expert Mode</div>
              <select
                value={item.expertMode}
                onChange={e => onChange('expertMode', e.target.value as KnowledgeExpertMode)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {EXPERT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>

          {/* Verified + Confidence row */}
          <div className="flex gap-3 flex-wrap">
            <div className="flex-1 min-w-[120px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Status</div>
              <select
                value={item.verifiedStatus}
                onChange={e => onChange('verifiedStatus', e.target.value as VerifiedStatus)}
                className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2 py-1.5 text-[11px] font-mono text-slate-400 outline-none cursor-pointer"
              >
                {VERIFIED_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[120px]">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Confidence</div>
              <select
                value={item.confidence}
                onChange={e => onChange('confidence', e.target.value as KnowledgeConfidence)}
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
              value={item.summary}
              onChange={e => onChange('summary', e.target.value)}
              rows={3}
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[11px] text-slate-300 font-mono outline-none focus:border-cyan-900/60 resize-y"
            />
          </div>

          {/* Rules */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Key Rules</div>
              <button
                onClick={onAddRule}
                className="text-[9px] font-mono text-cyan-600 hover:text-cyan-400 transition-colors"
              >
                + Add rule
              </button>
            </div>
            <div className="space-y-1.5">
              {item.rules.map((rule, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-[10px] font-mono text-slate-700 mt-1.5 flex-shrink-0">{idx + 1}.</span>
                  <input
                    value={rule}
                    onChange={e => onRuleChange(idx, e.target.value)}
                    placeholder="Enter rule…"
                    className="flex-1 bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1 text-[11px] text-slate-300 font-mono outline-none focus:border-cyan-900/60"
                  />
                  <button
                    onClick={() => onRemoveRule(idx)}
                    className="text-[10px] text-slate-700 hover:text-red-500 transition-colors mt-1"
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
              value={item.tags.join(', ')}
              onChange={e => onChange('tags', e.target.value.split(',').map(t => t.trim()).filter(Boolean))}
              placeholder="tag1, tag2, tag3"
              className="w-full bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[11px] text-slate-400 font-mono outline-none focus:border-cyan-900/60"
            />
          </div>

          {/* Source snippet */}
          <div>
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1">Source Snippet</div>
            <div className="text-[10px] font-mono text-slate-700 bg-slate-900/40 rounded px-2.5 py-2 leading-relaxed line-clamp-3">
              {item.sourceSnippet}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TaskItemRow ──────────────────────────────────────────────────────────────

interface TaskItemRowProps {
  item: SuggestedTaskItem;
  onToggle: () => void;
  onChange: (field: keyof SuggestedTaskItem, value: unknown) => void;
}

function TaskItemRow({ item, onToggle, onChange }: TaskItemRowProps) {
  const priorityStyle = {
    high: 'text-red-400 border-red-900/40',
    medium: 'text-yellow-400/80 border-yellow-900/40',
    low: 'text-slate-600 border-slate-700/40',
  }[item.priority];

  return (
    <div
      className={`rounded-lg px-3 py-2.5 transition-all ${
        item.included
          ? 'border border-cyan-900/30 bg-cyan-900/5'
          : 'border border-slate-800/30 bg-transparent'
      }`}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={item.included}
          onChange={onToggle}
          className="flex-shrink-0 accent-cyan-500 mt-0.5"
        />
        <div className="flex-1 min-w-0 space-y-1.5">
          <input
            value={item.text}
            onChange={e => onChange('text', e.target.value)}
            disabled={!item.included}
            className={`w-full bg-transparent outline-none text-[12px] font-mono ${item.included ? 'text-slate-300' : 'text-slate-600'}`}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={item.category}
              disabled={!item.included}
              onChange={e => onChange('category', e.target.value as ActionItemCategory)}
              className="text-[10px] font-mono bg-slate-800/40 border border-slate-700/30 rounded px-1.5 py-0.5 text-slate-400 outline-none cursor-pointer"
            >
              {TASK_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={item.priority}
              disabled={!item.included}
              onChange={e => onChange('priority', e.target.value as 'high' | 'medium' | 'low')}
              className={`text-[10px] font-mono bg-slate-800/40 border rounded px-1.5 py-0.5 outline-none cursor-pointer ${priorityStyle}`}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
