'use client';

import { useState, useEffect, useMemo } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import KnowledgeImproveModal from '@/components/KnowledgeImproveModal';
import {
  getKnowledge, saveKnowledgeItem, deleteKnowledgeItem, archiveKnowledgeItem, createKnowledgeItem,
  KNOWLEDGE_CATEGORIES, KNOWLEDGE_EXPERT_MODES, EXPERT_MODE_LABELS,
  VERIFIED_STATUSES, CONFIDENCE_LEVELS, SOURCE_TYPES,
  VERIFIED_STATUS_STYLE, CONFIDENCE_STYLE,
} from '@/lib/knowledgeStore';
import type {
  KnowledgeItem, KnowledgeCategory, KnowledgeExpertMode,
  VerifiedStatus, KnowledgeConfidence, SourceType,
} from '@/lib/knowledgeStore';
import {
  scoreAllKnowledge, HEALTH_LABEL, HEALTH_STYLE,
} from '@/lib/knowledgeHealth';
import type { KnowledgeHealthStatus, KnowledgeHealthResult } from '@/lib/knowledgeHealth';
import {
  scoreAllExpertReasoning, EXPERT_LABEL, EXPERT_STYLE,
} from '@/lib/expertReasoning';
import type { ExpertStatus, ExpertReasoningResult } from '@/lib/expertReasoning';
import {
  KNOWLEDGE_TYPES, KNOWLEDGE_TYPE_LABELS, KNOWLEDGE_TYPE_STYLE,
} from '@/lib/knowledgeStore';
import type { KnowledgeType } from '@/lib/knowledgeStore';
import ExpertCheckModal from '@/components/ExpertCheckModal';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86400000);
  if (d === 0) return 'today';
  if (d === 1) return '1d ago';
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

// ─── Empty form ───────────────────────────────────────────────────────────────

function emptyForm(): Omit<KnowledgeItem, 'id' | 'createdAt' | 'updatedAt' | 'archived'> {
  return {
    title: '', category: 'General War Room', expertMode: 'all', summary: '',
    sourceType: 'Personal Experience', sourceName: '', sourceUrl: '', sourceDate: '',
    verifiedStatus: 'Needs Review', confidence: 'Medium', appliesTo: '',
    rules: [], examples: [], warnings: [],
    lastReviewed: new Date().toISOString().slice(0, 10), tags: [],
  };
}

// ─── ListField ────────────────────────────────────────────────────────────────

function ListField({ label, items, onChange, placeholder }: {
  label: string; items: string[]; onChange: (v: string[]) => void; placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim();
    if (t && !items.includes(t)) { onChange([...items, t]); setDraft(''); }
  };
  return (
    <div>
      <div className="form-label mb-1">{label}</div>
      <div className="space-y-1 mb-1.5">
        {items.map((it, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="text-xs text-slate-300 flex-1 font-mono bg-slate-800/40 rounded px-2 py-1">{it}</span>
            <button onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="text-[10px] text-red-500/70 hover:text-red-400 mt-1.5">✕</button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="form-input flex-1 text-xs" placeholder={placeholder}
          value={draft} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())} />
        <button onClick={add} className="btn-ghost btn-sm text-xs px-3">Add</button>
      </div>
    </div>
  );
}

// ─── KnowledgeForm ────────────────────────────────────────────────────────────

function KnowledgeForm({ initial, onSave, onCancel }: {
  initial: Omit<KnowledgeItem, 'id' | 'createdAt' | 'updatedAt' | 'archived'> & { id?: string };
  onSave: (item: KnowledgeItem) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [tagsInput, setTagsInput] = useState(initial.tags.join(', '));
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  const handleSave = () => {
    if (!form.title.trim()) return;
    const tags = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
    const item: KnowledgeItem = form.id
      ? { ...form, tags, id: form.id, createdAt: (initial as KnowledgeItem).createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), archived: false }
      : createKnowledgeItem({ ...form, tags });
    onSave(item);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <div className="card-label">{'id' in form && form.id ? 'Edit Knowledge Item' : 'New Knowledge Item'}</div>
        <button onClick={onCancel} className="text-slate-600 hover:text-slate-400 text-sm">✕ Cancel</button>
      </div>
      <div>
        <div className="form-label">Title *</div>
        <input className="form-input" placeholder="Short, specific rule or principle"
          value={form.title} onChange={e => set('title', e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="form-label">Category</div>
          <select className="form-input" value={form.category}
            onChange={e => set('category', e.target.value as KnowledgeCategory)}>
            {KNOWLEDGE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <div className="form-label">Expert Mode</div>
          <select className="form-input" value={form.expertMode}
            onChange={e => set('expertMode', e.target.value as KnowledgeExpertMode)}>
            {KNOWLEDGE_EXPERT_MODES.map(m => <option key={m} value={m}>{EXPERT_MODE_LABELS[m]}</option>)}
          </select>
        </div>
      </div>
      <div>
        <div className="form-label">Summary</div>
        <textarea className="form-input min-h-[56px]" placeholder="One-line explanation of this principle"
          value={form.summary} onChange={e => set('summary', e.target.value)} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <div className="form-label">Status</div>
          <select className="form-input" value={form.verifiedStatus}
            onChange={e => set('verifiedStatus', e.target.value as VerifiedStatus)}>
            {VERIFIED_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <div className="form-label">Confidence</div>
          <select className="form-input" value={form.confidence}
            onChange={e => set('confidence', e.target.value as KnowledgeConfidence)}>
            {CONFIDENCE_LEVELS.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <div className="form-label">Source Type</div>
          <select className="form-input" value={form.sourceType}
            onChange={e => set('sourceType', e.target.value as SourceType)}>
            {SOURCE_TYPES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="form-label">Source Name (optional)</div>
          <input className="form-input text-sm" placeholder="e.g. Acme campaign"
            value={form.sourceName ?? ''} onChange={e => set('sourceName', e.target.value)} />
        </div>
        <div>
          <div className="form-label">Applies To</div>
          <input className="form-input text-sm" placeholder="e.g. All Meta campaigns"
            value={form.appliesTo} onChange={e => set('appliesTo', e.target.value)} />
        </div>
      </div>
      <ListField label="Rules (one per entry)" items={form.rules} onChange={v => set('rules', v)}
        placeholder="Enter a specific rule or principle…" />
      <ListField label="Warnings / Anti-patterns" items={form.warnings} onChange={v => set('warnings', v)}
        placeholder="Enter a warning or thing to avoid…" />
      <ListField label="Examples (optional)" items={form.examples} onChange={v => set('examples', v)}
        placeholder="Enter a concrete example…" />
      <div>
        <div className="form-label">Tags (comma-separated)</div>
        <input className="form-input text-sm" placeholder="e.g. creative, hook, teas, outreach"
          value={tagsInput} onChange={e => setTagsInput(e.target.value)} />
      </div>
      <div className="flex gap-2 pt-1">
        <button onClick={handleSave} className="btn-primary btn-sm px-4">
          {saved ? '✓ Saved' : 'Save Item'}
        </button>
        <button onClick={onCancel} className="btn-ghost btn-sm px-4">Cancel</button>
      </div>
    </div>
  );
}

// ─── MiniHealthBar ────────────────────────────────────────────────────────────

function MiniHealthBar({ score, status }: { score: number; status: KnowledgeHealthStatus }) {
  const hs = HEALTH_STYLE[status];
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-16 h-1 rounded-full bg-slate-800/60 overflow-hidden flex-shrink-0">
        <div className="h-full rounded-full" style={{ width: `${score}%`, background: hs.bar }} />
      </div>
      <span className={`text-[9px] font-mono ${hs.text}`}>{score}</span>
    </div>
  );
}

// ─── KnowledgeCard ────────────────────────────────────────────────────────────

function KnowledgeCard({
  item,
  health,
  expert,
  allItems,
  onEdit,
  onArchive,
  onDelete,
  onMarkReviewed,
  onImprove,
  onExpertCheck,
  onMergeWith,
}: {
  item: KnowledgeItem;
  health: KnowledgeHealthResult;
  expert: ExpertReasoningResult | undefined;
  allItems: KnowledgeItem[];
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onMarkReviewed: () => void;
  onImprove: () => void;
  onExpertCheck: () => void;
  onMergeWith: (otherTitle: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const [showMergePanel, setShowMergePanel] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const hs = HEALTH_STYLE[health.status];
  const verifiedStyle = VERIFIED_STATUS_STYLE[item.verifiedStatus];
  const confStyle = CONFIDENCE_STYLE[item.confidence];

  const handleCopy = () => {
    const text = [item.title, item.summary, ...item.rules.map(r => `• ${r}`), ...item.warnings.map(w => `⚠ ${w}`)].filter(Boolean).join('\n');
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const borderColor = item.verifiedStatus === 'Outdated'
    ? 'rgba(100,116,139,0.2)'
    : health.status === 'cleanup'
      ? 'rgba(248,113,113,0.15)'
      : health.status === 'weak'
        ? 'rgba(251,146,60,0.12)'
        : item.verifiedStatus === 'Verified'
          ? 'rgba(74,222,128,0.15)'
          : 'rgba(6,182,212,0.12)';

  return (
    <div className="card" style={{ borderColor, opacity: item.verifiedStatus === 'Outdated' ? 0.65 : 1 }}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <button onClick={() => setExpanded(x => !x)} className="text-left w-full group">
            <div className="text-sm font-medium text-slate-200 group-hover:text-white leading-snug">
              {expanded ? '▾' : '▸'} {item.title}
            </div>
          </button>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
          {/* Health badge */}
          <button
            onClick={() => setShowHealth(x => !x)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-medium ${hs.badge}`}
            title="Click to see health details"
          >
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${hs.dot}`} />
            {HEALTH_LABEL[health.status]}
          </button>
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border ${verifiedStyle}`}>
            {item.verifiedStatus}
          </span>
          <span className={`text-[10px] font-mono ${confStyle}`}>{item.confidence}</span>
        </div>
      </div>

      {/* Health bar + expert badge + score */}
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        <MiniHealthBar score={health.score} status={health.status} />
        {expert && (
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono ${EXPERT_STYLE[expert.expertStatus].badge}`}>
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${EXPERT_STYLE[expert.expertStatus].dot}`} />
            Expert: {expert.expertScore}
          </span>
        )}
        {expert && health.score >= 70 && expert.expertScore < 55 && (
          <span
            className="text-[9px] font-mono px-1.5 py-0.5 rounded"
            style={{ background: 'rgba(251,146,60,0.08)', color: 'rgba(251,146,60,0.8)', border: '1px solid rgba(251,146,60,0.2)' }}
          >
            ⚠ Formatted well, but reasoning may be too broad
          </span>
        )}
        {item.knowledgeType && (
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[9px] font-mono ${KNOWLEDGE_TYPE_STYLE[item.knowledgeType]}`}>
            {KNOWLEDGE_TYPE_LABELS[item.knowledgeType]}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        <span className="text-[10px] font-mono text-slate-600">{item.category}</span>
        <span className="text-[10px] font-mono text-cyan-600/60">{EXPERT_MODE_LABELS[item.expertMode]}</span>
        {item.sourceName && <span className="text-[10px] font-mono text-slate-700">via {item.sourceName}</span>}
        <span className="text-[10px] font-mono text-slate-700">reviewed {timeAgo(item.lastReviewed)}</span>
        {item.tags.slice(0, 3).map(t => (
          <span key={t} className="text-[9px] font-mono text-slate-700 border border-slate-800 rounded px-1">{t}</span>
        ))}
      </div>

      {/* Duplicate warning */}
      {health.duplicateOf.length > 0 && (
        <div className="flex items-center gap-2 mb-2 flex-wrap">
          {health.duplicateOf.slice(0, 2).map(dup => (
            <span key={dup}
              className="text-[9px] font-mono px-2 py-0.5 rounded"
              style={{ background: 'rgba(234,179,8,0.08)', color: 'rgba(234,179,8,0.7)', border: '1px solid rgba(234,179,8,0.2)' }}
            >
              ⚠ Similar: "{dup.slice(0, 40)}{dup.length > 40 ? '…' : ''}"
            </span>
          ))}
        </div>
      )}

      {/* Health reasons panel */}
      {showHealth && (
        <div
          className="rounded-lg px-3 py-2.5 mb-2 space-y-1.5"
          style={{ background: 'rgba(15,24,40,0.6)', border: `1px solid ${hs.border}` }}
        >
          <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Health Read — {health.score}/100</div>
          {health.positives.map((p, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="text-green-600 text-[10px]">✓</span>
              <span className="text-[10px] font-mono text-slate-500">{p}</span>
            </div>
          ))}
          {health.reasons.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className={`text-[10px] ${hs.text}`}>▸</span>
              <span className="text-[10px] font-mono text-slate-500">{r}</span>
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      {item.summary && <p className="text-xs text-slate-400 mb-2 leading-relaxed">{item.summary}</p>}

      {/* Expanded content */}
      {expanded && (
        <div className="space-y-3 mt-3 pt-3 border-t border-slate-800/60">
          {item.rules.length > 0 && (
            <div>
              <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Rules</div>
              <ul className="space-y-1">
                {item.rules.map((r, i) => (
                  <li key={i} className="text-xs text-slate-300 flex gap-2">
                    <span className="text-cyan-700 flex-shrink-0">•</span><span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {item.examples.length > 0 && (
            <div>
              <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Examples</div>
              <ul className="space-y-1">{item.examples.map((e, i) => <li key={i} className="text-xs text-slate-500 italic">{e}</li>)}</ul>
            </div>
          )}
          {item.warnings.length > 0 && (
            <div>
              <div className="text-[9px] font-mono text-yellow-600/60 uppercase tracking-widest mb-1">Warnings</div>
              <ul className="space-y-1">
                {item.warnings.map((w, i) => (
                  <li key={i} className="text-xs text-yellow-500/80 flex gap-2">
                    <span className="flex-shrink-0">⚠</span><span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {item.appliesTo && <div className="text-[10px] font-mono text-slate-600">Applies to: {item.appliesTo}</div>}
          {item.linkedResponseId && <div className="text-[10px] font-mono text-slate-700">Source: AI Response #{item.linkedResponseId.slice(-6)}</div>}
        </div>
      )}

      {/* Merge panel */}
      {showMergePanel && health.duplicateOf.length > 0 && (
        <div
          className="mt-3 rounded-lg px-3 py-3 space-y-2"
          style={{ background: 'rgba(234,179,8,0.04)', border: '1px solid rgba(234,179,8,0.18)' }}
        >
          <div className="text-[9px] font-mono text-yellow-500/70 uppercase tracking-widest">Merge Options</div>
          <p className="text-[10px] font-mono text-slate-600">This item is similar to one or more other items. Choose how to resolve:</p>
          {health.duplicateOf.map(dup => {
            const target = allItems.find(x => x.title === dup);
            if (!target) return null;
            return (
              <div key={dup} className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono text-slate-500 flex-1 min-w-[160px]">"{dup.slice(0, 45)}{dup.length > 45 ? '…' : ''}"</span>
                <button
                  onClick={() => { onMergeWith(dup); setShowMergePanel(false); }}
                  className="text-[9px] font-mono px-2 py-1 rounded border border-yellow-700/40 text-yellow-400 hover:bg-yellow-900/10 transition-all"
                >
                  Archive this → Keep "{dup.slice(0, 20)}"
                </button>
              </div>
            );
          })}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowMergePanel(false)}
              className="text-[9px] font-mono text-slate-600 hover:text-slate-400"
            >
              Keep both
            </button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-800/40 flex-wrap">
        <button onClick={handleCopy} className="btn-ghost btn-sm text-[10px] px-2">
          {copied ? '✓ Copied' : '⧉ Copy'}
        </button>
        <button onClick={onEdit} className="btn-ghost btn-sm text-[10px] px-2">✎ Edit</button>
        <button
          onClick={onMarkReviewed}
          className="btn-ghost btn-sm text-[10px] px-2 text-cyan-600 hover:text-cyan-400"
        >
          ↺ Mark Reviewed
        </button>
        {(health.status === 'weak' || health.status === 'cleanup' || health.status === 'needs-review') && (
          <button
            onClick={onImprove}
            className="btn-ghost btn-sm text-[10px] px-2 text-purple-400 hover:text-purple-300"
          >
            ⟳ Improve
          </button>
        )}
        <button
          onClick={onExpertCheck}
          className={`btn-ghost btn-sm text-[10px] px-2 ${expert && expert.expertScore < 55 ? 'text-orange-400 hover:text-orange-300' : 'text-purple-400 hover:text-purple-300'}`}
        >
          ◈ Expert Check
        </button>
        {health.duplicateOf.length > 0 && (
          <button
            onClick={() => setShowMergePanel(x => !x)}
            className="btn-ghost btn-sm text-[10px] px-2 text-yellow-500 hover:text-yellow-400"
          >
            ⇌ Merge
          </button>
        )}
        <button onClick={onArchive} className="btn-ghost btn-sm text-[10px] px-2 text-slate-600">Archive</button>
        <button
          onClick={() => { if (confirmDelete) onDelete(); else { setConfirmDelete(true); setTimeout(() => setConfirmDelete(false), 3000); } }}
          className={`btn-sm text-[10px] px-2 ${confirmDelete ? 'text-red-400 border-red-900/40' : 'text-slate-700 border-transparent'}`}
        >
          {confirmDelete ? '✕ Confirm' : '✕'}
        </button>
      </div>
    </div>
  );
}

// ─── Health Dashboard ─────────────────────────────────────────────────────────

function HealthDashboard({
  healthMap,
  expertMap,
  activeItems,
  onFilterChange,
  currentFilter,
}: {
  healthMap: Map<string, KnowledgeHealthResult>;
  expertMap: Map<string, ExpertReasoningResult>;
  activeItems: KnowledgeItem[];
  onFilterChange: (f: string) => void;
  currentFilter: string;
}) {
  const scores = activeItems.map(item => healthMap.get(item.id));
  const experts = activeItems.map(item => expertMap.get(item.id));

  const strong      = scores.filter(h => h?.status === 'strong').length;
  const needsReview = scores.filter(h => h?.status === 'needs-review').length;
  const weak        = scores.filter(h => h?.status === 'weak').length;
  const cleanup     = scores.filter(h => h?.status === 'cleanup').length;
  const dupes       = scores.filter(h => (h?.duplicateOf.length ?? 0) > 0).length;
  const missingSource = activeItems.filter(i => !i.linkedResponseId && !i.sourceName).length;
  const notReviewed = activeItems.filter(i => {
    const d = Math.floor((Date.now() - new Date(i.lastReviewed).getTime()) / 86400000);
    return d > 30;
  }).length;

  const expertReady    = experts.filter(e => e?.expertStatus === 'expert-ready').length;
  const needsConds     = experts.filter(e => e?.expertStatus === 'needs-conditions').length;
  const tooAbsolute    = experts.filter(e => e?.expertStatus === 'too-absolute').length;
  const risky          = experts.filter(e => e?.expertStatus === 'risky').length;
  const campaignFacts  = experts.filter(e => e?.suggestedType === 'campaign-fact').length;
  const needsVerify    = experts.filter(e => e?.suggestedType === 'needs-verification').length;
  const gapItems       = activeItems.filter(item => {
    const hs = healthMap.get(item.id)?.score ?? 0;
    const es = expertMap.get(item.id)?.expertScore ?? 0;
    return hs >= 70 && es < 55;
  }).length;

  const alertCount = weak + cleanup + dupes + tooAbsolute + risky;

  const HEALTH_FILTERS: Array<[string, string, string]> = [
    ['all',            `All (${activeItems.length})`,   'text-slate-400 border-slate-700/40'],
    ['strong',         `Strong (${strong})`,            strong > 0 ? 'text-green-400 border-green-800/40 bg-green-900/10' : 'text-slate-700 border-slate-800/30'],
    ['needs-review',   `Review (${needsReview})`,       needsReview > 0 ? 'text-yellow-400 border-yellow-800/40 bg-yellow-900/10' : 'text-slate-700 border-slate-800/30'],
    ['weak',           `Weak (${weak})`,                weak > 0 ? 'text-orange-400 border-orange-800/40 bg-orange-900/10' : 'text-slate-700 border-slate-800/30'],
    ['cleanup',        `Cleanup (${cleanup})`,          cleanup > 0 ? 'text-red-400 border-red-800/40 bg-red-900/10' : 'text-slate-700 border-slate-800/30'],
    ['duplicates',     `Dupes (${dupes})`,              dupes > 0 ? 'text-yellow-400 border-yellow-800/40 bg-yellow-900/10' : 'text-slate-700 border-slate-800/30'],
    ['missing-source', `No Source (${missingSource})`,  'text-slate-600 border-slate-800/30'],
    ['not-reviewed',   `Stale (${notReviewed})`,        notReviewed > 0 ? 'text-slate-500 border-slate-700/40' : 'text-slate-700 border-slate-800/30'],
  ];

  const EXPERT_FILTERS: Array<[string, string, string]> = [
    ['expert-ready',          `Expert Ready (${expertReady})`,    expertReady > 0 ? 'text-green-400 border-green-800/40 bg-green-900/10' : 'text-slate-700 border-slate-800/30'],
    ['needs-conditions',      `Needs Conds (${needsConds})`,     needsConds > 0 ? 'text-cyan-400 border-cyan-800/40 bg-cyan-900/10' : 'text-slate-700 border-slate-800/30'],
    ['too-absolute',          `Too Absolute (${tooAbsolute})`,   tooAbsolute > 0 ? 'text-orange-400 border-orange-800/40 bg-orange-900/10' : 'text-slate-700 border-slate-800/30'],
    ['risky',                 `Risky (${risky})`,                risky > 0 ? 'text-red-400 border-red-800/40 bg-red-900/10' : 'text-slate-700 border-slate-800/30'],
    ['needs-verification',    `Needs Verify (${needsVerify})`,   needsVerify > 0 ? 'text-yellow-400 border-yellow-800/40 bg-yellow-900/10' : 'text-slate-700 border-slate-800/30'],
    ['campaign-facts',        `Campaign Facts (${campaignFacts})`, campaignFacts > 0 ? 'text-slate-500 border-slate-700/40' : 'text-slate-700 border-slate-800/30'],
    ['high-health-low-expert',`H↑ E↓ Gap (${gapItems})`,        gapItems > 0 ? 'text-orange-400 border-orange-800/40 bg-orange-900/10' : 'text-slate-700 border-slate-800/30'],
  ];

  return (
    <div className="space-y-3">
      {/* Health panel */}
      <div className="card space-y-3" style={{ border: '1px solid rgba(6,182,212,0.1)' }}>
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-mono text-cyan-500/50 uppercase tracking-[0.18em]">Knowledge Health</div>
          {alertCount > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
              <span className="text-[10px] font-mono text-orange-400/80">{alertCount} item{alertCount !== 1 ? 's' : ''} need attention</span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {([
            ['Total',   activeItems.length, 'text-slate-300'],
            ['Strong',  strong,             'text-green-400'],
            ['Review',  needsReview,        needsReview > 0 ? 'text-yellow-400' : 'text-slate-700'],
            ['Weak',    weak,               weak > 0 ? 'text-orange-400' : 'text-slate-700'],
            ['Cleanup', cleanup,            cleanup > 0 ? 'text-red-400' : 'text-slate-700'],
            ['Dupes',   dupes,              dupes > 0 ? 'text-yellow-500' : 'text-slate-700'],
            ['Stale',   notReviewed,        notReviewed > 0 ? 'text-slate-500' : 'text-slate-700'],
          ] as [string, number, string][]).map(([label, value, color]) => (
            <div key={label} className="text-center">
              <div className={`text-lg font-bold font-mono ${color}`}>{value}</div>
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">{label}</div>
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {HEALTH_FILTERS.map(([key, label, style]) => (
            <button key={key}
              onClick={() => onFilterChange(currentFilter === key ? 'all' : key)}
              className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-all ${currentFilter === key ? 'border-cyan-700/50 bg-cyan-500/10 text-cyan-300' : style}`}
            >{label}</button>
          ))}
        </div>
      </div>

      {/* Expert audit panel */}
      <div className="card space-y-3" style={{ border: '1px solid rgba(192,132,252,0.1)' }}>
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-mono text-purple-500/50 uppercase tracking-[0.18em]">Expert Reasoning Audit</div>
          {(tooAbsolute + risky) > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
              <span className="text-[10px] font-mono text-red-400/80">{tooAbsolute + risky} rule{(tooAbsolute + risky) !== 1 ? 's' : ''} too broad for Jarvis</span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {([
            ['Expert ✓', expertReady,   expertReady > 0 ? 'text-green-400' : 'text-slate-700'],
            ['Conds',    needsConds,    needsConds > 0 ? 'text-cyan-400' : 'text-slate-700'],
            ['Absolute', tooAbsolute,   tooAbsolute > 0 ? 'text-orange-400' : 'text-slate-700'],
            ['Risky',    risky,         risky > 0 ? 'text-red-400' : 'text-slate-700'],
            ['Verify',   needsVerify,   needsVerify > 0 ? 'text-yellow-400' : 'text-slate-700'],
            ['Facts',    campaignFacts, campaignFacts > 0 ? 'text-slate-500' : 'text-slate-700'],
            ['H↑E↓',     gapItems,     gapItems > 0 ? 'text-orange-400' : 'text-slate-700'],
          ] as [string, number, string][]).map(([label, value, color]) => (
            <div key={label} className="text-center">
              <div className={`text-lg font-bold font-mono ${color}`}>{value}</div>
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">{label}</div>
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {EXPERT_FILTERS.map(([key, label, style]) => (
            <button key={key}
              onClick={() => onFilterChange(currentFilter === key ? 'all' : key)}
              className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-all ${currentFilter === key ? 'border-purple-700/50 bg-purple-500/10 text-purple-300' : style}`}
            >{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type SortBy =
  | 'health-asc' | 'health-desc' | 'recent' | 'reviewed' | 'confidence' | 'status'
  | 'expert-asc' | 'expert-desc' | 'expert-gap';
type HealthFilter =
  | 'all' | 'strong' | 'needs-review' | 'weak' | 'cleanup' | 'duplicates' | 'missing-source' | 'not-reviewed'
  | 'expert-ready' | 'needs-conditions' | 'too-absolute' | 'risky'
  | 'campaign-facts' | 'needs-verification' | 'high-health-low-expert';

export default function KnowledgePage() {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<KnowledgeItem | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [improveItem, setImproveItem] = useState<KnowledgeItem | null>(null);
  const [expertCheckItem, setExpertCheckItem] = useState<KnowledgeItem | null>(null);

  // Standard filters
  const [filterCategory, setFilterCategory] = useState('');
  const [filterMode, setFilterMode] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterConf, setFilterConf] = useState('');
  const [search, setSearch] = useState('');

  // Health filters + sort
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('health-asc');

  const reload = () => setItems(getKnowledge());

  useEffect(() => { setMounted(true); reload(); }, []);

  const active = useMemo(() => items.filter(x => !x.archived), [items]);
  const archived = useMemo(() => items.filter(x => x.archived), [items]);

  // Health + expert scores (computed for all active items together)
  const healthMap  = useMemo(() => scoreAllKnowledge(active), [active]);
  const expertMap  = useMemo(() => scoreAllExpertReasoning(active), [active]);

  const handleSave = (item: KnowledgeItem) => {
    saveKnowledgeItem(item);
    reload();
    setShowForm(false);
    setEditItem(null);
  };

  const handleMarkReviewed = (id: string) => {
    const all = getKnowledge();
    const idx = all.findIndex(x => x.id === id);
    if (idx >= 0) {
      all[idx] = { ...all[idx], lastReviewed: new Date().toISOString().slice(0, 10), updatedAt: new Date().toISOString() };
      localStorage.setItem('war-room-knowledge-v1', JSON.stringify(all));
      reload();
    }
  };

  const handleMerge = (keepId: string, archiveId: string) => {
    const all = getKnowledge();
    const keepItem = all.find(x => x.id === keepId);
    const archiveItem = all.find(x => x.id === archiveId);
    if (!keepItem || !archiveItem) return;

    const archiveIdx = all.findIndex(x => x.id === archiveId);
    if (archiveIdx >= 0) {
      all[archiveIdx] = {
        ...archiveItem,
        archived: true,
        updatedAt: new Date().toISOString(),
        sourceName: `Merged into "${keepItem.title}"`,
      };
      localStorage.setItem('war-room-knowledge-v1', JSON.stringify(all));
      reload();
    }
  };

  const handleMergeWith = (sourceId: string, targetTitle: string) => {
    const targetItem = active.find(x => x.title === targetTitle);
    if (targetItem) handleMerge(targetItem.id, sourceId);
  };

  const handleArchive = (id: string) => { archiveKnowledgeItem(id); reload(); };
  const handleDelete = (id: string) => { deleteKnowledgeItem(id); reload(); };

  // ── Filtered + sorted list ────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = showArchived ? archived : active;

    // Standard filters
    if (filterCategory) list = list.filter(x => x.category === filterCategory);
    if (filterMode)     list = list.filter(x => x.expertMode === filterMode || x.expertMode === 'all');
    if (filterStatus)   list = list.filter(x => x.verifiedStatus === filterStatus);
    if (filterConf)     list = list.filter(x => x.confidence === filterConf);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(x =>
        x.title.toLowerCase().includes(q) ||
        x.summary.toLowerCase().includes(q) ||
        x.tags.some(t => t.toLowerCase().includes(q)) ||
        x.rules.some(r => r.toLowerCase().includes(q))
      );
    }

    // Health + expert filter
    if (!showArchived && healthFilter !== 'all') {
      list = list.filter(item => {
        const h = healthMap.get(item.id);
        const e = expertMap.get(item.id);
        switch (healthFilter) {
          case 'strong':               return h?.status === 'strong';
          case 'needs-review':         return h?.status === 'needs-review';
          case 'weak':                 return h?.status === 'weak';
          case 'cleanup':              return h?.status === 'cleanup';
          case 'duplicates':           return (h?.duplicateOf.length ?? 0) > 0;
          case 'missing-source':       return !item.linkedResponseId && !item.sourceName;
          case 'not-reviewed': {
            const d = Math.floor((Date.now() - new Date(item.lastReviewed).getTime()) / 86400000);
            return d > 30;
          }
          // Expert filters
          case 'expert-ready':         return e?.expertStatus === 'expert-ready';
          case 'needs-conditions':     return e?.expertStatus === 'needs-conditions';
          case 'too-absolute':         return e?.expertStatus === 'too-absolute';
          case 'risky':                return e?.expertStatus === 'risky';
          case 'campaign-facts':       return e?.suggestedType === 'campaign-fact';
          case 'needs-verification':   return e?.suggestedType === 'needs-verification';
          case 'high-health-low-expert': {
            const hs = h?.score ?? 0;
            const es = e?.expertScore ?? 0;
            return hs >= 70 && es < 55;
          }
          default: return true;
        }
      });
    }

    // Sort
    const sorted = [...list];
    const getHealth  = (item: KnowledgeItem) => healthMap.get(item.id)?.score ?? 0;
    const getExpert  = (item: KnowledgeItem) => expertMap.get(item.id)?.expertScore ?? 0;
    const getGap     = (item: KnowledgeItem) => getHealth(item) - getExpert(item);

    switch (sortBy) {
      case 'health-asc':   sorted.sort((a, b) => getHealth(a) - getHealth(b)); break;
      case 'health-desc':  sorted.sort((a, b) => getHealth(b) - getHealth(a)); break;
      case 'expert-asc':   sorted.sort((a, b) => getExpert(a) - getExpert(b)); break;
      case 'expert-desc':  sorted.sort((a, b) => getExpert(b) - getExpert(a)); break;
      case 'expert-gap':   sorted.sort((a, b) => getGap(b) - getGap(a)); break;
      case 'recent':       sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); break;
      case 'reviewed':     sorted.sort((a, b) => b.lastReviewed.localeCompare(a.lastReviewed)); break;
      case 'confidence':   sorted.sort((a, b) => {
        const order = { High: 0, Medium: 1, Low: 2 };
        return (order[a.confidence] ?? 2) - (order[b.confidence] ?? 2);
      }); break;
      case 'status':       sorted.sort((a, b) => {
        const order: Record<VerifiedStatus, number> = { Verified: 0, 'User Playbook': 1, 'Needs Review': 2, Outdated: 3 };
        return (order[a.verifiedStatus] ?? 4) - (order[b.verifiedStatus] ?? 4);
      }); break;
    }

    return sorted;
  }, [items, showArchived, filterCategory, filterMode, filterStatus, filterConf, search, healthFilter, sortBy, healthMap, expertMap, active, archived]);

  // Summary stats
  const verified    = active.filter(x => x.verifiedStatus === 'Verified').length;
  const playbook    = active.filter(x => x.verifiedStatus === 'User Playbook').length;
  const needsReview = active.filter(x => x.verifiedStatus === 'Needs Review').length;
  const outdated    = active.filter(x => x.verifiedStatus === 'Outdated').length;

  if (!mounted) return (
    <div className="p-8"><span className="text-xs font-mono tracking-widest uppercase text-slate-700">Loading…</span></div>
  );

  return (
    <ErrorBoundary section="Knowledge Base">
      <div className="p-4 sm:p-8 space-y-6 max-w-5xl">

        {/* Header */}
        <div>
          <div className="card-label">Operating Brain</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Knowledge Base</h1>
          <p className="text-xs text-slate-600 mt-1 font-mono">Verified playbook · Source-aware rules · Expert guidance</p>
        </div>

        {/* Status stats */}
        <div className="grid grid-cols-5 gap-3">
          {[
            { label: 'Total',       value: active.length,  color: 'text-slate-300' },
            { label: 'Verified',    value: verified,       color: 'text-green-400' },
            { label: 'Playbook',    value: playbook,       color: 'text-cyan-400' },
            { label: 'Needs Review',value: needsReview,    color: needsReview > 0 ? 'text-yellow-400' : 'text-slate-600' },
            { label: 'Outdated',    value: outdated,       color: outdated > 0 ? 'text-red-400' : 'text-slate-600' },
          ].map(s => (
            <div key={s.label} className="card text-center py-3">
              <div className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</div>
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Health dashboard */}
        {!showArchived && (
          <HealthDashboard
            healthMap={healthMap}
            expertMap={expertMap}
            activeItems={active}
            onFilterChange={f => setHealthFilter(f as HealthFilter)}
            currentFilter={healthFilter}
          />
        )}

        {/* Filters + sort + add */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="form-input flex-1 min-w-[160px] text-sm"
              placeholder="Search title, rules, tags…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <select className="form-input text-sm w-auto" value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}>
              <option value="">All Categories</option>
              {KNOWLEDGE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="form-input text-sm w-auto" value={filterMode}
              onChange={e => setFilterMode(e.target.value)}>
              <option value="">All Modes</option>
              {KNOWLEDGE_EXPERT_MODES.map(m => <option key={m} value={m}>{EXPERT_MODE_LABELS[m]}</option>)}
            </select>
            <select className="form-input text-sm w-auto" value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              {VERIFIED_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select className="form-input text-sm w-auto" value={filterConf}
              onChange={e => setFilterConf(e.target.value)}>
              <option value="">All Confidence</option>
              {CONFIDENCE_LEVELS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <button onClick={() => { setShowForm(true); setEditItem(null); }}
              className="btn-primary btn-sm px-4 whitespace-nowrap">
              + Add Rule
            </button>
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono text-slate-700">Sort:</span>
            {([
              ['health-asc',  'Cleanup First'],
              ['health-desc', 'Strong First'],
              ['recent',      'Newest'],
              ['reviewed',    'Recently Reviewed'],
              ['confidence',  'Confidence'],
              ['status',      'Status'],
              ['expert-asc',  'Expert ↑'],
              ['expert-desc', 'Expert ↓'],
              ['expert-gap',  'H vs E Gap'],
            ] as [SortBy, string][]).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSortBy(key)}
                className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-all ${
                  sortBy === key
                    ? 'border-purple-700/50 bg-purple-500/10 text-purple-300'
                    : 'border-slate-800/40 text-slate-600 hover:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* New/Edit form */}
        {showForm && !editItem && (
          <KnowledgeForm initial={emptyForm()} onSave={handleSave} onCancel={() => setShowForm(false)} />
        )}
        {editItem && (
          <KnowledgeForm
            initial={editItem}
            onSave={item => { handleSave(item); setEditItem(null); }}
            onCancel={() => setEditItem(null)}
          />
        )}

        {/* Items list */}
        {filtered.length === 0 ? (
          <div className="py-14 text-center">
            <div className="text-2xl text-slate-800 mb-2">◎</div>
            <div className="text-sm text-slate-600 italic">
              {showArchived ? 'No archived items.' : 'No knowledge items match the current filters.'}
            </div>
            {!showArchived && active.length === 0 && (
              <button onClick={() => { setShowForm(true); setEditItem(null); }}
                className="btn-ghost btn-sm mt-3 text-xs">+ Add your first rule</button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(item => (
              editItem?.id === item.id ? null : (
                <KnowledgeCard
                  key={item.id}
                  item={item}
                  health={healthMap.get(item.id) ?? { score: 0, status: 'cleanup', reasons: [], positives: [], duplicateOf: [] }}
                  expert={expertMap.get(item.id)}
                  allItems={active}
                  onEdit={() => { setEditItem(item); setShowForm(false); }}
                  onArchive={() => handleArchive(item.id)}
                  onDelete={() => handleDelete(item.id)}
                  onMarkReviewed={() => handleMarkReviewed(item.id)}
                  onImprove={() => setImproveItem(item)}
                  onExpertCheck={() => setExpertCheckItem(item)}
                  onMergeWith={targetTitle => handleMergeWith(item.id, targetTitle)}
                />
              )
            ))}
          </div>
        )}

        {/* Archive toggle */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/40">
          <button onClick={() => setShowArchived(x => !x)}
            className="btn-ghost btn-sm text-xs text-slate-600">
            {showArchived ? '← Active items' : `Show archived (${archived.length})`}
          </button>
          {(filterCategory || filterMode || filterStatus || filterConf || search || healthFilter !== 'all') && (
            <button
              onClick={() => { setFilterCategory(''); setFilterMode(''); setFilterStatus(''); setFilterConf(''); setSearch(''); setHealthFilter('all'); setSortBy('health-asc'); }}
              className="btn-ghost btn-sm text-xs text-slate-600">
              Clear filters
            </button>
          )}
        </div>

        {/* Expert Playbook quick-view */}
        {!showArchived && !filterCategory && !filterMode && !filterStatus && !filterConf && !search && healthFilter === 'all' && (
          <div className="space-y-4 pt-4 border-t border-slate-800/40">
            <div className="card-label">Expert Playbooks</div>
            <p className="text-xs text-slate-600">Quick sections by expert mode. Items sorted by health score.</p>
            {KNOWLEDGE_EXPERT_MODES.filter(m => m !== 'all').map(mode => {
              const modeItems = active
                .filter(x => x.expertMode === mode || x.expertMode === 'all')
                .sort((a, b) => (healthMap.get(b.id)?.score ?? 0) - (healthMap.get(a.id)?.score ?? 0))
                .slice(0, 3);
              if (modeItems.length === 0) return null;
              return (
                <div key={mode} className="card" style={{ borderColor: 'rgba(6,182,212,0.08)' }}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-[10px] font-mono text-cyan-500/60 uppercase tracking-[0.18em]">{EXPERT_MODE_LABELS[mode]}</div>
                    <button onClick={() => setFilterMode(mode)} className="text-[9px] font-mono text-slate-700 hover:text-slate-400">View all →</button>
                  </div>
                  <div className="space-y-2">
                    {modeItems.map(item => {
                      const h = healthMap.get(item.id);
                      const hs = h ? HEALTH_STYLE[h.status] : null;
                      return (
                        <div key={item.id} className="flex items-start gap-2">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium border flex-shrink-0 ${VERIFIED_STATUS_STYLE[item.verifiedStatus]}`}>
                            {item.verifiedStatus === 'Verified' ? '✓' : item.verifiedStatus === 'User Playbook' ? '◈' : item.verifiedStatus === 'Outdated' ? '○' : '?'}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs text-slate-300">{item.title}</div>
                            {item.rules[0] && <div className="text-[10px] text-slate-600 mt-0.5 truncate">• {item.rules[0]}</div>}
                          </div>
                          {h && hs && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <div className={`w-1.5 h-1.5 rounded-full ${hs.dot}`} />
                              <span className={`text-[9px] font-mono ${hs.text}`}>{h.score}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Improve Modal */}
      {improveItem && (
        <KnowledgeImproveModal
          item={improveItem}
          allItems={active}
          onSave={item => { handleSave(item); setImproveItem(null); }}
          onClose={() => setImproveItem(null)}
        />
      )}

      {/* Expert Check Modal */}
      {expertCheckItem && (
        <ExpertCheckModal
          item={expertCheckItem}
          allItems={active}
          onSave={item => { handleSave(item); setExpertCheckItem(null); }}
          onClose={() => setExpertCheckItem(null)}
        />
      )}
    </ErrorBoundary>
  );
}
