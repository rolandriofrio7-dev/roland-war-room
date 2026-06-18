'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import type {
  AgentId,
  AgentPanel,
  ActionItem,
  ActionItemCategory,
  AgentResponse,
  ResponseStatus,
} from '@/lib/agentTypes';
import { extractActionItems, uid } from '@/lib/responseStore';

const ALL_CATEGORIES: ActionItemCategory[] = [
  'Today', 'TEAS', 'Job Search', 'Client', 'Ads', 'Stranded', 'Creative', 'Blocker', 'Waiting On',
];

const STATUS_STYLES: Record<ResponseStatus, string> = {
  New: 'text-cyan-400 border-cyan-800/40 bg-cyan-500/5',
  'In Progress': 'text-yellow-400 border-yellow-800/40 bg-yellow-500/5',
  Actioned: 'text-green-400 border-green-800/40 bg-green-500/5',
  Archived: 'text-slate-600 border-slate-700/40',
};

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

interface CaptureTabProps {
  agentId: AgentId;
  agentName: string;
  agentColor: string;
  panel: AgentPanel;
  agentResponses: AgentResponse[];
  onSaveResponse: (r: AgentResponse) => void;
  onUpdateResponse: (id: string, patch: Partial<AgentResponse>) => void;
  onDeleteResponse: (id: string) => void;
  onAddToTaskBoard: (items: ActionItem[]) => number;
}

export default function CaptureTab({
  agentId,
  agentName,
  agentColor,
  panel,
  agentResponses,
  onSaveResponse,
  onUpdateResponse,
  onDeleteResponse,
  onAddToTaskBoard,
}: CaptureTabProps) {
  const [pastedResponse, setPastedResponse] = useState('');
  const [question, setQuestion] = useState('');
  const [linkPromptId, setLinkPromptId] = useState('');
  const [editingItems, setEditingItems] = useState<ActionItem[]>([]);
  const [hasExtracted, setHasExtracted] = useState(false);
  const [linkedClientId, setLinkedClientId] = useState('');
  const [linkedJobId, setLinkedJobId] = useState('');
  const [linkedTEASUnit, setLinkedTEASUnit] = useState('');
  const [linkedCreativeProject, setLinkedCreativeProject] = useState('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'added'>('idle');
  const [addedCount, setAddedCount] = useState(0);
  const [clients, setClients] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [teasUnits, setTeasUnits] = useState<any[]>([]);

  useEffect(() => {
    setClients(readLS<any[]>('war-room-clients-v1') ?? []);
    const allJobs = readLS<any[]>('war-room-jobs-v1') ?? [];
    setJobs(
      allJobs
        .filter(j => j.isHotLead || j.status === 'Interview scheduled' || j.status === 'Follow-up needed')
        .slice(0, 20)
    );
    const teasData = readLS<any>('war-room-teas-v1');
    setTeasUnits(teasData?.units ?? []);
  }, []);

  const handleExtract = useCallback(() => {
    if (!pastedResponse.trim()) return;
    const raw = extractActionItems(pastedResponse);
    const items: ActionItem[] = raw.map(text => ({
      id: uid(),
      text,
      category: 'Today' as ActionItemCategory,
      done: false,
    }));
    setEditingItems(items);
    setHasExtracted(true);
  }, [pastedResponse]);

  const updateItem = (id: string, patch: Partial<ActionItem>) =>
    setEditingItems(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item));

  const deleteItem = (id: string) =>
    setEditingItems(prev => prev.filter(item => item.id !== id));

  const addBlankItem = () =>
    setEditingItems(prev => [...prev, { id: uid(), text: '', category: 'Today', done: false }]);

  const handleSave = useCallback(() => {
    if (!pastedResponse.trim()) return;
    const response: AgentResponse = {
      id: uid(),
      agentId: agentId,
      agentName: agentName,
      question: question.trim() || 'No question recorded',
      promptId: linkPromptId || undefined,
      response: pastedResponse.trim(),
      actionItems: editingItems.filter(i => i.text.trim()),
      status: 'New',
      linkedClientId: linkedClientId || undefined,
      linkedJobId: linkedJobId || undefined,
      linkedTEASUnit: linkedTEASUnit || undefined,
      linkedCreativeProject: linkedCreativeProject.trim() || undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onSaveResponse(response);
    // reset form
    setPastedResponse('');
    setQuestion('');
    setLinkPromptId('');
    setEditingItems([]);
    setHasExtracted(false);
    setLinkedClientId('');
    setLinkedJobId('');
    setLinkedTEASUnit('');
    setLinkedCreativeProject('');
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus('idle'), 3000);
  }, [
    pastedResponse, question, linkPromptId, editingItems,
    linkedClientId, linkedJobId, linkedTEASUnit, linkedCreativeProject,
    agentId, agentName, onSaveResponse,
  ]);

  const handleAddToBoard = useCallback(() => {
    const toAdd = editingItems.filter(i => i.text.trim());
    if (!toAdd.length) return;
    const count = onAddToTaskBoard(toAdd);
    setAddedCount(count);
    setSaveStatus('added');
    setTimeout(() => setSaveStatus('idle'), 3000);
  }, [editingItems, onAddToTaskBoard]);

  const recentResponses = agentResponses.slice(0, 3);
  const filledItems = editingItems.filter(i => i.text.trim());
  const promptHistory = panel.promptHistory ?? [];

  return (
    <div className="space-y-5">
      {/* Info */}
      <div className="flex items-start gap-2 text-[11px] text-slate-600 bg-slate-900/30 border border-slate-800/40 rounded-lg px-3 py-2.5 leading-relaxed">
        <span className="flex-shrink-0 mt-px">⊙</span>
        <span>
          Paste Claude's response to save it, extract action items, and push them to your task board.
        </span>
      </div>

      {/* Link to prompt */}
      {promptHistory.length > 0 && (
        <div>
          <div className="form-label">Link to Prompt (optional)</div>
          <select
            value={linkPromptId}
            onChange={(e) => {
              setLinkPromptId(e.target.value);
              const entry = promptHistory.find(p => p.id === e.target.value);
              if (entry) setQuestion(entry.question);
            }}
            className="form-input w-full text-sm text-slate-400"
          >
            <option value="">— none —</option>
            {promptHistory.slice(0, 10).map(p => (
              <option key={p.id} value={p.id} className="bg-[#0d1320]">
                {new Date(p.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} — {p.question.slice(0, 55)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Question */}
      <div>
        <div className="form-label">Question / Context</div>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="What did you ask Claude? (auto-fills if prompt linked above)"
          className="form-input w-full text-sm"
        />
      </div>

      {/* Paste area */}
      <div>
        <div className="form-label">Paste Claude's Response</div>
        <textarea
          value={pastedResponse}
          onChange={(e) => {
            setPastedResponse(e.target.value);
            if (hasExtracted) setHasExtracted(false);
          }}
          className="form-input w-full text-xs font-mono leading-relaxed"
          rows={13}
          placeholder="Paste Claude's full response here…"
          spellCheck={false}
        />
      </div>

      {/* Extract button */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleExtract}
          disabled={!pastedResponse.trim()}
          className="btn-ghost btn-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          ⚡ Extract Action Items
        </button>
        {hasExtracted && (
          <span className={`text-[10px] font-mono ${filledItems.length > 0 ? agentColor : 'text-slate-600'}`}>
            {filledItems.length > 0 ? `${filledItems.length} items found` : 'no items found'}
          </span>
        )}
      </div>

      {/* Action items editor */}
      {hasExtracted && (
        <div className="space-y-2 border border-slate-800/40 rounded-lg p-3">
          <div className="form-label flex items-center gap-2">
            Action Items
            <span className="text-[10px] text-slate-600 font-normal">— edit category before adding to board</span>
          </div>
          {editingItems.length === 0 ? (
            <p className="text-xs text-slate-600 italic">Nothing extracted. Add items manually below.</p>
          ) : (
            <div className="space-y-1.5">
              {editingItems.map((item) => (
                <div key={item.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => updateItem(item.id, { text: e.target.value })}
                    className="form-input flex-1 text-xs min-w-0"
                    placeholder="Action item…"
                  />
                  <select
                    value={item.category}
                    onChange={(e) => updateItem(item.id, { category: e.target.value as ActionItemCategory })}
                    className="form-input text-xs w-28 flex-shrink-0"
                  >
                    {ALL_CATEGORIES.map(c => (
                      <option key={c} value={c} className="bg-[#0d1320]">{c}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => deleteItem(item.id)}
                    className="text-slate-700 hover:text-red-400 text-xs px-1 flex-shrink-0 transition-colors"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            onClick={addBlankItem}
            className="text-[11px] text-slate-600 hover:text-slate-400 transition-colors mt-1"
          >
            + Add item
          </button>
        </div>
      )}

      {/* Link this response */}
      <div className="border-t border-slate-800/40 pt-4 space-y-2">
        <div className="form-label">Link This Response (optional)</div>
        <div className="grid grid-cols-2 gap-2">
          {clients.length > 0 && (
            <div>
              <div className="text-[10px] text-slate-600 mb-1">Client</div>
              <select value={linkedClientId} onChange={(e) => setLinkedClientId(e.target.value)} className="form-input w-full text-xs">
                <option value="">— none —</option>
                {clients.map((c: any) => (
                  <option key={c.id} value={c.id} className="bg-[#0d1320]">{c.brand ?? c.name}</option>
                ))}
              </select>
            </div>
          )}
          {jobs.length > 0 && (
            <div>
              <div className="text-[10px] text-slate-600 mb-1">Job / Lead</div>
              <select value={linkedJobId} onChange={(e) => setLinkedJobId(e.target.value)} className="form-input w-full text-xs">
                <option value="">— none —</option>
                {jobs.map((j: any) => (
                  <option key={j.id} value={j.id} className="bg-[#0d1320]">{j.role} – {j.company}</option>
                ))}
              </select>
            </div>
          )}
          {teasUnits.length > 0 && (
            <div>
              <div className="text-[10px] text-slate-600 mb-1">TEAS Unit</div>
              <select value={linkedTEASUnit} onChange={(e) => setLinkedTEASUnit(e.target.value)} className="form-input w-full text-xs">
                <option value="">— none —</option>
                {teasUnits.map((u: any) => (
                  <option key={u.id} value={u.id} className="bg-[#0d1320]">{u.title}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <div className="text-[10px] text-slate-600 mb-1">Creative Project</div>
            <input
              type="text"
              value={linkedCreativeProject}
              onChange={(e) => setLinkedCreativeProject(e.target.value)}
              placeholder="e.g. Backrooms AE"
              className="form-input w-full text-xs"
            />
          </div>
        </div>
      </div>

      {/* Save / Add buttons */}
      <div className="flex flex-wrap gap-2 items-center">
        <button
          onClick={handleSave}
          disabled={!pastedResponse.trim()}
          className="btn-primary flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saveStatus === 'saved' ? '✓ Saved!' : '⊙ Save Response'}
        </button>
        {filledItems.length > 0 && (
          <button
            onClick={handleAddToBoard}
            className="btn-ghost btn-sm flex items-center gap-1.5"
          >
            {saveStatus === 'added'
              ? `✓ Added ${addedCount} to board`
              : `→ Add to Task Board (${filledItems.length})`}
          </button>
        )}
      </div>

      {/* Recent responses for this agent */}
      {recentResponses.length > 0 && (
        <div className="border-t border-slate-800/40 pt-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="form-label">
              Recent Responses
              <span className="text-slate-700 font-normal ml-1">({agentResponses.length})</span>
            </div>
            <Link href="/responses" className={`text-[10px] ${agentColor} hover:underline`}>
              View all →
            </Link>
          </div>
          <div className="space-y-1.5">
            {recentResponses.map((r) => (
              <div
                key={r.id}
                className="border border-slate-800/40 rounded-lg px-3 py-2.5 flex items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-400 truncate">{r.question}</div>
                  <div className="text-[10px] text-slate-700 font-mono mt-0.5">
                    {new Date(r.createdAt).toLocaleString([], {
                      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                    })}
                    {r.actionItems.length > 0 && ` · ${r.actionItems.length} items`}
                  </div>
                </div>
                <button
                  onClick={() =>
                    onUpdateResponse(r.id, {
                      status: r.status === 'Actioned' ? 'New' : 'Actioned',
                    })
                  }
                  className={`text-[10px] px-1.5 py-0.5 rounded border font-mono flex-shrink-0 transition-all ${STATUS_STYLES[r.status]} hover:opacity-70 cursor-pointer`}
                >
                  {r.status}
                </button>
                <button
                  onClick={() => onDeleteResponse(r.id)}
                  className="text-slate-700 hover:text-red-400 text-xs flex-shrink-0 transition-colors"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
