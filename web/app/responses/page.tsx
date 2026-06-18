'use client';

import { useState } from 'react';
import { useResponses, suggestCategory, extractResponseTasks, addResponseTasksToBoard, ALL_CATEGORIES } from '@/lib/responseStore';
import type { AgentId, AgentResponse, ResponseStatus, ActionItemCategory } from '@/lib/agentTypes';
import ErrorBoundary from '@/components/ErrorBoundary';
import SaveToKnowledgeModal from '@/components/SaveToKnowledgeModal';
import GenerateKnowledgeModal from '@/components/GenerateKnowledgeModal';

const AGENT_LABELS: Record<AgentId, string> = {
  'chief-of-staff': 'Chief of Staff',
  'teas-coach': 'TEAS Coach',
  'job-operator': 'Job Operator',
  'ads-strategist': 'Ads Strategist',
  'creative-director': 'Creative Director',
  'rio-operator': 'Rio Operator',
};

const AGENT_COLORS: Record<AgentId, string> = {
  'chief-of-staff': 'text-cyan-400 border-cyan-800/40 bg-cyan-500/5',
  'teas-coach': 'text-blue-400 border-blue-800/40 bg-blue-500/5',
  'job-operator': 'text-green-400 border-green-800/40 bg-green-500/5',
  'ads-strategist': 'text-purple-400 border-purple-800/40 bg-purple-500/5',
  'creative-director': 'text-orange-400 border-orange-800/40 bg-orange-500/5',
  'rio-operator': 'text-yellow-400 border-yellow-800/40 bg-yellow-500/5',
};

const STATUS_STYLES: Record<ResponseStatus, string> = {
  New: 'text-cyan-400 border-cyan-800/40 bg-cyan-500/5',
  'In Progress': 'text-yellow-400 border-yellow-800/40 bg-yellow-500/5',
  Actioned: 'text-green-400 border-green-800/40 bg-green-500/5',
  Archived: 'text-slate-500 border-slate-700/40',
};

const STATUS_NEXT: Record<ResponseStatus, ResponseStatus> = {
  New: 'In Progress',
  'In Progress': 'Actioned',
  Actioned: 'Archived',
  Archived: 'New',
};

const ALL_STATUSES: ResponseStatus[] = ['New', 'In Progress', 'Actioned', 'Archived'];

const PRIORITY_STYLES = {
  high:   'text-red-400 border-red-900/40',
  medium: 'text-yellow-400/80 border-yellow-900/40',
  low:    'text-slate-600 border-slate-700/40',
};

// ─── Local types ──────────────────────────────────────────────────────────────
interface SuggestedTask {
  id: string;
  text: string;
  category: ActionItemCategory;
  priority: 'high' | 'medium' | 'low';
  selected: boolean;
  alreadyAdded: boolean;
}

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ─── ResponseCard ──────────────────────────────────────────────────────────────
function ResponseCard({
  r,
  onUpdate,
  onDelete,
}: {
  r: AgentResponse;
  onUpdate: (id: string, patch: Partial<AgentResponse>) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showSaveToKnowledge, setShowSaveToKnowledge] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [knowledgeSavedFeedback, setKnowledgeSavedFeedback] = useState<string | null>(null);

  // Extract tasks state
  const [suggestedTasks, setSuggestedTasks] = useState<SuggestedTask[] | null>(null);
  const [addFeedback, setAddFeedback] = useState<string | null>(null);

  // Custom task add
  const [customText, setCustomText] = useState('');
  const [customCategory, setCustomCategory] = useState<ActionItemCategory>('Today');
  const [customPriority, setCustomPriority] = useState<'high' | 'medium' | 'low'>('medium');

  const isBatch = r.commandType === 'batch' || /^readout:\s+processed/i.test(r.response);
  const addedCount = r.addedTaskIds?.length ?? 0;

  const handleCopy = () => {
    navigator.clipboard.writeText(r.response).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete(r.id);
    } else {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
    }
  };

  const handleExtract = () => {
    // Check which tasks are already added from this response
    let existingTaskTexts: Set<string> = new Set();
    try {
      const tasks: Array<{ sourceId?: string; text?: string }> =
        JSON.parse(localStorage.getItem('war-room-v1') ?? '[]');
      existingTaskTexts = new Set(
        tasks.filter(t => t.sourceId === r.id).map(t => t.text?.trim() ?? '')
      );
    } catch {}

    const extracted = extractResponseTasks(r.response, r.commandType);
    const suggested: SuggestedTask[] = extracted.map(e => ({
      id: uid(),
      text: e.text,
      category: e.category,
      priority: suggestCategory(e.text) === 'Blocker' ? 'high' : 'medium',
      selected: !existingTaskTexts.has(e.text.trim()),
      alreadyAdded: existingTaskTexts.has(e.text.trim()),
    }));
    setSuggestedTasks(suggested);
    setAddFeedback(null);
  };

  const handleAddSelected = () => {
    if (!suggestedTasks) return;
    const toAdd = suggestedTasks.filter(t => t.selected && !t.alreadyAdded);
    if (toAdd.length === 0) { setAddFeedback('No tasks selected.'); return; }

    const responseLabel = isBatch ? 'AI Response — Jarvis Batch' : `AI Response — ${r.agentName}`;
    const result = addResponseTasksToBoard(
      toAdd.map(t => ({ text: t.text, category: t.category, priority: t.priority })),
      r.id,
      responseLabel,
      r.linkedClientId,
      r.linkedProspectId
    );

    if (result.added > 0) {
      const newIds = [...(r.addedTaskIds ?? []), ...result.taskIds];
      onUpdate(r.id, { addedTaskIds: newIds, status: r.status === 'New' ? 'In Progress' : r.status });
      setSuggestedTasks(prev => prev?.map(t =>
        toAdd.some(a => a.id === t.id)
          ? { ...t, alreadyAdded: true, selected: false }
          : t
      ) ?? null);
    }
    const parts = [`Added ${result.added} task${result.added !== 1 ? 's' : ''} to Dashboard.`];
    if (result.duplicateCount > 0) parts.push(`${result.duplicateCount} duplicate${result.duplicateCount !== 1 ? 's' : ''} skipped.`);
    setAddFeedback(parts.join(' '));
    setTimeout(() => setAddFeedback(null), 4000);
  };

  const handleAddCustom = () => {
    if (!customText.trim()) return;
    const responseLabel = isBatch ? 'AI Response — Jarvis Batch' : `AI Response — ${r.agentName}`;
    const result = addResponseTasksToBoard(
      [{ text: customText.trim(), category: customCategory, priority: customPriority }],
      r.id,
      responseLabel,
      r.linkedClientId,
      r.linkedProspectId
    );
    if (result.added > 0) {
      onUpdate(r.id, { addedTaskIds: [...(r.addedTaskIds ?? []), ...result.taskIds] });
      setCustomText('');
      setAddFeedback(`Added "${customText.trim().slice(0, 40)}" to Dashboard.`);
    } else {
      setAddFeedback('Task already added from this response.');
    }
    setTimeout(() => setAddFeedback(null), 3000);
  };

  const toggleTask = (id: string) => {
    setSuggestedTasks(prev => prev?.map(t => t.id === id ? { ...t, selected: !t.selected } : t) ?? null);
  };

  const updateTaskField = (id: string, field: 'category' | 'priority', value: string) => {
    setSuggestedTasks(prev => prev?.map(t => t.id === id ? { ...t, [field]: value } : t) ?? null);
  };

  const selectedCount = suggestedTasks?.filter(t => t.selected && !t.alreadyAdded).length ?? 0;

  return (
    <div className="bg-[#0d1320] border border-slate-800/60 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            {/* Badges */}
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className={`text-[10px] px-2 py-0.5 rounded border font-mono ${AGENT_COLORS[r.agentId]}`}>
                {r.agentName}
              </span>
              {isBatch && (
                <span className="text-[10px] px-2 py-0.5 rounded border font-mono text-cyan-500 border-cyan-800/40 bg-cyan-900/20">
                  Batch
                </span>
              )}
              <button
                onClick={() => onUpdate(r.id, { status: STATUS_NEXT[r.status] })}
                className={`text-[10px] px-2 py-0.5 rounded border font-mono transition-opacity hover:opacity-70 ${STATUS_STYLES[r.status]}`}
                title="Click to advance status"
              >
                {r.status}
              </button>
              {addedCount > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded border font-mono text-green-600 border-green-900/40 bg-green-900/10">
                  {addedCount} task{addedCount !== 1 ? 's' : ''} added
                </span>
              )}
              <span className="text-[10px] font-mono text-slate-700">
                {new Date(r.createdAt).toLocaleString([], {
                  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                })}
              </span>
            </div>

            {/* Question */}
            <p className="text-sm text-white font-medium leading-snug">{r.question}</p>

            {/* Response preview */}
            {!expanded && (
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed line-clamp-2">
                {r.response.slice(0, 200)}{r.response.length > 200 ? '…' : ''}
              </p>
            )}

            {/* Linked badges */}
            {(r.linkedClientId || r.linkedJobId || r.linkedTEASUnit || r.linkedCreativeProject || r.linkedProspectId) && (
              <div className="flex gap-1.5 mt-2 flex-wrap">
                {r.linkedClientId && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-800/30">client</span>
                )}
                {r.linkedProspectId && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-800/30">prospect</span>
                )}
                {r.linkedJobId && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-800/30">job</span>
                )}
                {r.linkedTEASUnit && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-800/30">TEAS</span>
                )}
                {r.linkedCreativeProject && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-400 border border-orange-800/30">
                    {r.linkedCreativeProject}
                  </span>
                )}
              </div>
            )}

            {/* Action items count */}
            {r.actionItems.length > 0 && (
              <div className="mt-2 text-[10px] text-slate-600 font-mono">
                {r.actionItems.filter(i => i.done).length}/{r.actionItems.length} action items done
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button onClick={handleCopy} className="text-[11px] text-slate-600 hover:text-cyan-400 p-1 transition-colors" title="Copy response">
              {copied ? '✓' : '⎘'}
            </button>
            <button onClick={() => setExpanded(!expanded)} className="text-[11px] text-slate-600 hover:text-slate-300 p-1 transition-colors">
              {expanded ? '▲' : '▼'}
            </button>
            <button
              onClick={handleDelete}
              className={`text-[11px] p-1 transition-colors ${confirmDelete ? 'text-red-400' : 'text-slate-700 hover:text-red-400'}`}
              title={confirmDelete ? 'Click again to confirm' : 'Delete'}
            >
              {confirmDelete ? '?' : '×'}
            </button>
          </div>
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="border-t border-slate-800/40 px-5 py-4 space-y-5">

          {/* Full response */}
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Full Response</div>
            <pre className="text-[11px] font-mono text-slate-400 whitespace-pre-wrap leading-relaxed bg-[#060a10] rounded-lg p-4 max-h-72 overflow-y-auto">
              {r.response}
            </pre>
          </div>

          {/* ── Extract Tasks ───────────────────────────────────────────── */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Extract Tasks</div>
              <button
                onClick={handleExtract}
                className="text-[10px] font-mono px-3 py-1.5 rounded-lg border border-cyan-800/50 bg-cyan-900/20 text-cyan-400 hover:bg-cyan-900/40 hover:text-cyan-200 transition-all"
              >
                {suggestedTasks === null ? '⊕ Extract Tasks' : '↺ Re-extract'}
              </button>
            </div>

            {suggestedTasks !== null && (
              <div className="space-y-3">
                {suggestedTasks.length === 0 ? (
                  <p className="text-[11px] font-mono text-slate-600 italic">No extractable tasks found. Use the custom add below.</p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {suggestedTasks.map(task => (
                        <div
                          key={task.id}
                          className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                            task.alreadyAdded
                              ? 'border-slate-800/30 bg-transparent opacity-40'
                              : task.selected
                                ? 'border-cyan-900/50 bg-cyan-900/10'
                                : 'border-slate-800/30 bg-transparent'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={task.selected && !task.alreadyAdded}
                            disabled={task.alreadyAdded}
                            onChange={() => toggleTask(task.id)}
                            className="flex-shrink-0 accent-cyan-500"
                          />
                          <span className="flex-1 text-[11px] text-slate-300 font-mono min-w-0 truncate" title={task.text}>
                            {task.text}
                          </span>
                          {task.alreadyAdded ? (
                            <span className="text-[9px] font-mono text-green-600 flex-shrink-0">✓ added</span>
                          ) : (
                            <>
                              <select
                                value={task.category}
                                onChange={e => updateTaskField(task.id, 'category', e.target.value)}
                                className="text-[9px] font-mono bg-slate-800/60 border border-slate-700/30 rounded px-1.5 py-0.5 text-slate-400 outline-none flex-shrink-0 cursor-pointer"
                              >
                                {ALL_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                              </select>
                              <select
                                value={task.priority}
                                onChange={e => updateTaskField(task.id, 'priority', e.target.value as 'high'|'medium'|'low')}
                                className={`text-[9px] font-mono bg-slate-800/60 border rounded px-1.5 py-0.5 outline-none flex-shrink-0 cursor-pointer ${PRIORITY_STYLES[task.priority]}`}
                              >
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                              </select>
                            </>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={handleAddSelected}
                        disabled={selectedCount === 0}
                        className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-cyan-800/50 bg-cyan-900/20 text-cyan-400 hover:bg-cyan-900/40 disabled:opacity-40 transition-all"
                      >
                        Add Selected ({selectedCount})
                      </button>
                      <button
                        onClick={() => setSuggestedTasks(prev => prev?.map(t => ({ ...t, selected: !t.alreadyAdded })) ?? null)}
                        className="text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
                      >
                        Select All
                      </button>
                      <button
                        onClick={() => setSuggestedTasks(prev => prev?.map(t => ({ ...t, selected: false })) ?? null)}
                        className="text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
                      >
                        Clear
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Add custom task */}
            <div className="mt-3 pt-3 border-t border-slate-800/30">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1.5">Add custom task from this response</div>
              <div className="flex gap-2 flex-wrap items-center">
                <input
                  type="text"
                  value={customText}
                  onChange={e => setCustomText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddCustom(); }}
                  placeholder="Task text…"
                  className="flex-1 min-w-[160px] bg-slate-800/40 border border-slate-700/30 rounded px-2.5 py-1.5 text-[11px] text-slate-300 placeholder-slate-600 outline-none focus:border-cyan-900/60 font-mono"
                />
                <select
                  value={customCategory}
                  onChange={e => setCustomCategory(e.target.value as ActionItemCategory)}
                  className="text-[10px] font-mono bg-slate-800/60 border border-slate-700/30 rounded px-2 py-1.5 text-slate-400 outline-none cursor-pointer"
                >
                  {ALL_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select
                  value={customPriority}
                  onChange={e => setCustomPriority(e.target.value as 'high'|'medium'|'low')}
                  className="text-[10px] font-mono bg-slate-800/60 border border-slate-700/30 rounded px-2 py-1.5 text-slate-400 outline-none cursor-pointer"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <button
                  onClick={handleAddCustom}
                  disabled={!customText.trim()}
                  className="text-[10px] font-mono px-3 py-1.5 rounded border border-slate-700/40 text-slate-400 hover:text-cyan-300 hover:border-cyan-800/50 disabled:opacity-40 transition-all"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Feedback */}
            {addFeedback && (
              <div className="mt-2 flex items-center gap-2 text-[10px] font-mono text-green-400">
                <span className="w-1 h-1 rounded-full bg-green-400 flex-shrink-0" />
                {addFeedback}
              </div>
            )}
          </div>

          {/* Existing action items */}
          {r.actionItems.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">
                Saved Action Items ({r.actionItems.length})
              </div>
              <div className="space-y-1.5">
                {r.actionItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 text-xs">
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800/60 text-slate-500 font-mono flex-shrink-0">
                      {item.category}
                    </span>
                    <span className={item.done ? 'line-through text-slate-600' : 'text-slate-300'}>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Status controls */}
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-2">Status</div>
            <div className="flex gap-1.5 flex-wrap">
              {ALL_STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => onUpdate(r.id, { status: s })}
                  className={`text-[10px] px-2.5 py-1 rounded border font-mono transition-all ${
                    r.status === s ? STATUS_STYLES[s] : 'border-slate-800 text-slate-600 hover:border-slate-700 hover:text-slate-400'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Generate Knowledge + Tasks */}
          <div className="pt-2 border-t border-slate-800/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Generate Knowledge + Tasks</div>
                <p className="text-[10px] text-slate-700 mt-0.5">Extract reusable rules and actionable tasks from this response.</p>
              </div>
              <div className="flex items-center gap-2">
                {knowledgeSavedFeedback && (
                  <span className="text-[10px] font-mono text-green-400">{knowledgeSavedFeedback}</span>
                )}
                <button
                  onClick={() => { setShowGenerateModal(true); setKnowledgeSavedFeedback(null); }}
                  className="text-[10px] font-mono px-3 py-1.5 rounded-lg border border-purple-800/40 bg-purple-500/5 text-purple-400 hover:text-purple-300 hover:bg-purple-900/20 hover:border-purple-700/50 transition-all"
                >
                  ◈ Generate Knowledge + Tasks
                </button>
              </div>
            </div>
          </div>

          {/* Save to Knowledge (single-item) */}
          <div className="pt-2 border-t border-slate-800/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Save to Knowledge Base</div>
                <p className="text-[10px] text-slate-700 mt-0.5">Manually save a single reusable playbook rule.</p>
              </div>
              <button
                onClick={() => setShowSaveToKnowledge(true)}
                className="text-[10px] font-mono px-3 py-1.5 rounded-lg border border-cyan-900/40 bg-cyan-500/5 text-cyan-600 hover:text-cyan-300 hover:bg-cyan-900/20 hover:border-cyan-700/50 transition-all"
              >
                ◈ Save to Knowledge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save to Knowledge Modal (single-item) */}
      {showSaveToKnowledge && (
        <SaveToKnowledgeModal
          responseId={r.id}
          responseText={r.response}
          agentId={r.agentId}
          onSaved={() => {}}
          onClose={() => setShowSaveToKnowledge(false)}
        />
      )}

      {/* Generate Knowledge + Tasks Modal */}
      {showGenerateModal && (
        <GenerateKnowledgeModal
          responseId={r.id}
          responseText={r.response}
          responseQuestion={r.question}
          agentId={r.agentId}
          onClose={() => setShowGenerateModal(false)}
          onSaved={(kCount, tCount) => {
            const parts: string[] = [];
            if (kCount > 0) parts.push(`${kCount} knowledge item${kCount !== 1 ? 's' : ''}`);
            if (tCount > 0) parts.push(`${tCount} task${tCount !== 1 ? 's' : ''}`);
            if (parts.length > 0) {
              setKnowledgeSavedFeedback(`✓ Saved ${parts.join(' + ')}`);
              setTimeout(() => setKnowledgeSavedFeedback(null), 5000);
            }
          }}
        />
      )}
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────
type AgentFilter = AgentId | 'all';
type StatusFilter = ResponseStatus | 'all';

export default function ResponsesPage() {
  const { responses, loaded, updateResponse, deleteResponse } = useResponses();
  const [filterAgent, setFilterAgent] = useState<AgentFilter>('all');
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all');

  if (!loaded) {
    return (
      <div className="p-4 sm:p-8 flex items-center gap-2 text-slate-600">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-sm font-mono">Loading responses…</span>
      </div>
    );
  }

  const filtered = responses.filter((r) => {
    if (filterAgent !== 'all' && r.agentId !== filterAgent) return false;
    if (filterStatus !== 'all' && r.status !== filterStatus) return false;
    return true;
  });

  const countByStatus = (s: ResponseStatus) => responses.filter(r => r.status === s).length;
  const unactionedCount = responses.filter(r => r.status === 'New' || r.status === 'In Progress').length;
  const totalAddedTasks = responses.reduce((sum, r) => sum + (r.addedTaskIds?.length ?? 0), 0);

  return (
    <ErrorBoundary section="AI Responses">
      <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
        {/* Header */}
        <div>
          <div className="card-label">Agent Team</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">AI Response Archive</h1>
          <p className="text-slate-500 text-sm mt-1">
            {responses.length} saved response{responses.length !== 1 ? 's' : ''}.
            {unactionedCount > 0 && <span className="text-cyan-400"> {unactionedCount} need action.</span>}
            {totalAddedTasks > 0 && <span className="text-green-600"> {totalAddedTasks} tasks extracted.</span>}
          </p>
        </div>

        {responses.length === 0 ? (
          <div className="empty-state py-20">
            <div className="empty-state-icon">⊙</div>
            <p className="empty-state-label">No intel archived yet.</p>
            <p className="text-[11px] text-slate-700 mt-1 font-mono">
              In Jarvis, click ⎘ Save on any response to archive it.
            </p>
          </div>
        ) : (
          <>
            {/* Filters */}
            <div className="space-y-2">
              <div className="flex gap-1.5 flex-wrap">
                <button
                  onClick={() => setFilterAgent('all')}
                  className={`text-[11px] px-2.5 py-1 rounded border font-mono transition-all ${
                    filterAgent === 'all' ? 'border-slate-600 text-slate-300 bg-white/[0.03]' : 'border-slate-800 text-slate-600 hover:border-slate-700'
                  }`}
                >
                  All agents
                </button>
                {(Object.keys(AGENT_LABELS) as AgentId[]).map((id) => {
                  const count = responses.filter(r => r.agentId === id).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={id}
                      onClick={() => setFilterAgent(id)}
                      className={`text-[11px] px-2.5 py-1 rounded border font-mono transition-all ${
                        filterAgent === id ? AGENT_COLORS[id] : 'border-slate-800 text-slate-600 hover:border-slate-700'
                      }`}
                    >
                      {AGENT_LABELS[id].split(' ')[0]} ({count})
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5 flex-wrap">
                <button
                  onClick={() => setFilterStatus('all')}
                  className={`text-[11px] px-2.5 py-1 rounded border font-mono transition-all ${
                    filterStatus === 'all' ? 'border-slate-600 text-slate-300 bg-white/[0.03]' : 'border-slate-800 text-slate-600 hover:border-slate-700'
                  }`}
                >
                  All status
                </button>
                {ALL_STATUSES.map((s) => {
                  const count = responses.filter(r => r.status === s).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={s}
                      onClick={() => setFilterStatus(s)}
                      className={`text-[11px] px-2.5 py-1 rounded border font-mono transition-all ${
                        filterStatus === s ? STATUS_STYLES[s] : 'border-slate-800 text-slate-600 hover:border-slate-700'
                      }`}
                    >
                      {s} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Results */}
            {filtered.length === 0 ? (
              <div className="text-slate-600 text-sm py-4">No responses match the current filters.</div>
            ) : (
              <div className="space-y-4">
                {filtered.map((r) => (
                  <ResponseCard key={r.id} r={r} onUpdate={updateResponse} onDelete={deleteResponse} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}
