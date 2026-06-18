'use client';

import { useState } from 'react';
import {
  createKnowledgeItem, saveKnowledgeItem,
  KNOWLEDGE_CATEGORIES, KNOWLEDGE_EXPERT_MODES, EXPERT_MODE_LABELS,
  VERIFIED_STATUSES, CONFIDENCE_LEVELS, SOURCE_TYPES,
} from '@/lib/knowledgeStore';
import type {
  KnowledgeCategory, KnowledgeExpertMode,
  VerifiedStatus, KnowledgeConfidence,
} from '@/lib/knowledgeStore';

interface Props {
  responseId: string;
  responseText: string;
  agentId?: string;
  onSaved: () => void;
  onClose: () => void;
}

// Map agentId → expertMode
const AGENT_TO_MODE: Record<string, KnowledgeExpertMode> = {
  'ads-strategist':    'ads-strategist',
  'rio-operator':      'rio-operator',
  'teas-coach':        'teas-coach',
  'job-operator':      'job-operator',
  'creative-director': 'creative-director',
  'chief-of-staff':    'chief-of-staff',
};

// Map agentId → default category
const AGENT_TO_CATEGORY: Record<string, KnowledgeCategory> = {
  'ads-strategist':    'Meta Ads',
  'rio-operator':      'RIO Agency',
  'teas-coach':        'TEAS',
  'job-operator':      'Healthcare Jobs',
  'creative-director': 'Creative Production',
  'chief-of-staff':    'General War Room',
};

export default function SaveToKnowledgeModal({ responseId, responseText, agentId, onSaved, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KnowledgeCategory>(
    agentId ? (AGENT_TO_CATEGORY[agentId] ?? 'General War Room') : 'General War Room'
  );
  const [expertMode, setExpertMode] = useState<KnowledgeExpertMode>(
    agentId ? (AGENT_TO_MODE[agentId] ?? 'all') : 'all'
  );
  const [verifiedStatus, setVerifiedStatus] = useState<VerifiedStatus>('User Playbook');
  const [confidence, setConfidence] = useState<KnowledgeConfidence>('Medium');
  const [summary, setSummary] = useState(responseText.slice(0, 200));
  const [rulesText, setRulesText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const handleSave = () => {
    if (!title.trim()) { setError('Title is required.'); return; }
    setError('');

    const rules = rulesText.split('\n').map(l => l.trim()).filter(Boolean);
    const tags  = tagsText.split(',').map(t => t.trim()).filter(Boolean);

    const item = createKnowledgeItem({
      title: title.trim(),
      category,
      expertMode,
      summary: summary.trim(),
      sourceType: 'AI Response',
      sourceName: agentId ? EXPERT_MODE_LABELS[AGENT_TO_MODE[agentId] ?? 'all'] : 'Jarvis',
      verifiedStatus,
      confidence,
      appliesTo: '',
      rules,
      examples: [],
      warnings: [],
      lastReviewed: new Date().toISOString().slice(0, 10),
      tags,
      linkedResponseId: responseId,
    });

    saveKnowledgeItem(item);
    setSaved(true);
    setTimeout(() => { onSaved(); onClose(); }, 1200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(4,11,22,0.88)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="card w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto"
        style={{ background: '#0d1320', borderColor: 'rgba(34,211,238,0.25)' }}>

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="card-label">Save to Knowledge Base</div>
            <p className="text-xs text-slate-600 mt-0.5">Turn this AI response into a reusable playbook rule.</p>
          </div>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-400 text-lg">✕</button>
        </div>

        {/* Source preview */}
        <div className="bg-slate-900/60 border border-slate-800/60 rounded-lg p-3">
          <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest mb-1">Source AI Response</div>
          <p className="text-xs text-slate-500 line-clamp-3">{responseText.slice(0, 300)}{responseText.length > 300 ? '…' : ''}</p>
        </div>

        {/* Title */}
        <div>
          <div className="form-label">Title *</div>
          <input
            className="form-input"
            placeholder="Short, specific rule or principle title"
            value={title}
            onChange={e => setTitle(e.target.value)}
            autoFocus
          />
          {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
        </div>

        {/* Category + Mode */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="form-label">Category</div>
            <select className="form-input" value={category}
              onChange={e => setCategory(e.target.value as KnowledgeCategory)}>
              {KNOWLEDGE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <div className="form-label">Expert Mode</div>
            <select className="form-input" value={expertMode}
              onChange={e => setExpertMode(e.target.value as KnowledgeExpertMode)}>
              {KNOWLEDGE_EXPERT_MODES.map(m => (
                <option key={m} value={m}>{EXPERT_MODE_LABELS[m]}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Status + Confidence */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="form-label">Status</div>
            <select className="form-input" value={verifiedStatus}
              onChange={e => setVerifiedStatus(e.target.value as VerifiedStatus)}>
              {VERIFIED_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <div className="form-label">Confidence</div>
            <select className="form-input" value={confidence}
              onChange={e => setConfidence(e.target.value as KnowledgeConfidence)}>
              {CONFIDENCE_LEVELS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Summary */}
        <div>
          <div className="form-label">Summary (auto-filled from response — edit as needed)</div>
          <textarea
            className="form-input min-h-[64px] text-sm"
            value={summary}
            onChange={e => setSummary(e.target.value)}
          />
        </div>

        {/* Rules */}
        <div>
          <div className="form-label">Key Rules (one per line)</div>
          <textarea
            className="form-input min-h-[80px] text-sm font-mono"
            placeholder="Paste or type the key rules from this response&#10;One rule per line"
            value={rulesText}
            onChange={e => setRulesText(e.target.value)}
          />
        </div>

        {/* Tags */}
        <div>
          <div className="form-label">Tags (comma-separated, optional)</div>
          <input
            className="form-input text-sm"
            placeholder="e.g. creative, hook, outreach"
            value={tagsText}
            onChange={e => setTagsText(e.target.value)}
          />
        </div>

        {/* Source note */}
        <div className="bg-slate-900/40 rounded-lg px-3 py-2 text-[10px] font-mono text-slate-700">
          Source type will be saved as: AI Response · Linked to response ID {responseId.slice(-8)}
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button onClick={handleSave}
            className="btn-primary btn-sm px-4">
            {saved ? '✓ Saved to Knowledge Base' : 'Save to Knowledge'}
          </button>
          <button onClick={onClose} className="btn-ghost btn-sm px-4">Cancel</button>
        </div>
      </div>
    </div>
  );
}
