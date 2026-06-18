'use client';

import { useState, useCallback } from 'react';
import { useAgents, generateByID } from '@/lib/agentStore';
import { useResponses } from '@/lib/responseStore';
import { generateClaudePrompt, EXAMPLE_QUESTIONS } from '@/lib/promptGen';
import { askClaude } from '@/lib/askClaude';
import { extractActionItems, uid } from '@/lib/responseStore';
import type {
  AgentId, AgentPanel, AgentConfidence, AgentDataQuality,
  PromptEntry, ActionItem, AgentResponse,
} from '@/lib/agentTypes';
import CaptureTab from './CaptureTab';
import ErrorBoundary from '@/components/ErrorBoundary';

// ─── Agent metadata ────────────────────────────────────────────────────────────

interface FieldDef {
  key: string;
  label: string;
  placeholder: string;
  rows?: number;
}

interface AgentMeta {
  id: AgentId;
  name: string;
  role: string;
  purpose: string;
  color: string;
  border: string;
  glow: string;
  badge: string;
  dot: string;
  fields: FieldDef[];
}

const AGENTS: AgentMeta[] = [
  {
    id: 'chief-of-staff',
    name: 'Chief of Staff',
    role: 'Command & Coordination',
    purpose: 'Synthesizes all active projects into today\'s highest-leverage actions. Tells you what to do first, what to ignore, and where the blockers are.',
    color: 'text-cyan-400',
    border: 'border-cyan-900/40',
    glow: 'hover:border-cyan-700/50',
    badge: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
    dot: 'bg-cyan-400',
    fields: [
      { key: 'currentRead', label: 'Current Read of the Day', placeholder: 'Your personal assessment of where you stand today…', rows: 2 },
      { key: 'top3Override', label: 'Top 3 Override (manual)', placeholder: 'Your own top 3 if different from the generated list…', rows: 3 },
      { key: 'doNotTouch', label: 'What Not to Touch Today', placeholder: 'Distractions, low-priority work to avoid…', rows: 2 },
      { key: 'blockers', label: 'Blockers', placeholder: 'What\'s blocking your highest priority right now?', rows: 2 },
    ],
  },
  {
    id: 'teas-coach',
    name: 'ATI TEAS Coach',
    role: 'Academic Performance',
    purpose: 'Tracks lesson completion, weak areas, flashcard mastery, and study planning across all 4 TEAS units. Tells you exactly what to study next.',
    color: 'text-blue-400',
    border: 'border-blue-900/40',
    glow: 'hover:border-blue-700/50',
    badge: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
    dot: 'bg-blue-400',
    fields: [
      { key: 'currentStatus', label: 'Current TEAS Status', placeholder: 'Where you are in the ATI platform right now…', rows: 2 },
      { key: 'weakAreas', label: 'Weak Areas (personal notes)', placeholder: 'Specific topics you\'re struggling with beyond what\'s auto-tracked…', rows: 2 },
      { key: 'nextStudyBlock', label: 'Next Study Block', placeholder: 'When and what to study in your next session…' },
      { key: 'recommendedReview', label: 'Recommended Review', placeholder: 'What to re-read, re-watch, or re-do…', rows: 2 },
      { key: 'assessmentStatus', label: 'Assessment Status', placeholder: 'Which ATI assessments have been taken, passed, or scheduled…', rows: 2 },
    ],
  },
  {
    id: 'job-operator',
    name: 'Job Search Operator',
    role: 'Career & Placement',
    purpose: 'Manages the full job search pipeline — applications, hot leads, follow-ups, and interview prep — so no opportunity goes cold.',
    color: 'text-green-400',
    border: 'border-green-900/40',
    glow: 'hover:border-green-700/50',
    badge: 'bg-green-500/10 text-green-400 border border-green-500/20',
    dot: 'bg-green-400',
    fields: [
      { key: 'currentStatus', label: 'Current Job Search Status', placeholder: 'Where you stand in the search right now…', rows: 2 },
      { key: 'hotLeads', label: 'Hot Leads (manual)', placeholder: 'Specific employers you\'re most excited about…', rows: 2 },
      { key: 'pendingResponses', label: 'Pending Responses', placeholder: 'Applications you\'re actively waiting to hear from…', rows: 2 },
      { key: 'followUpsDue', label: 'Follow-Ups Due', placeholder: 'Who you need to contact and by when…', rows: 2 },
      { key: 'recommendedApps', label: 'Recommended Next Applications', placeholder: 'Target roles and companies to apply to next…', rows: 2 },
    ],
  },
  {
    id: 'ads-strategist',
    name: 'Meta Ads Strategist',
    role: 'Paid Media & Client Revenue',
    purpose: 'Reads campaign objectives, KPI data, funnel health, and creative performance. Generates clear next actions and client-ready updates.',
    color: 'text-purple-400',
    border: 'border-purple-900/40',
    glow: 'hover:border-purple-700/50',
    badge: 'bg-purple-500/10 text-purple-400 border border-purple-500/20',
    dot: 'bg-purple-400',
    fields: [
      { key: 'currentFocus', label: 'Current Client / Campaign Focus', placeholder: 'Which client and campaign you\'re actively managing…', rows: 2 },
      { key: 'objectiveDiagnosis', label: 'Objective Diagnosis', placeholder: 'Is the campaign objective right for the business goal?', rows: 2 },
      { key: 'kpiRead', label: 'KPI Read', placeholder: 'CPL, CPC, CTR, ROAS, conversion rate notes…', rows: 2 },
      { key: 'funnelIssue', label: 'Funnel Issue', placeholder: 'Where the funnel is breaking down…', rows: 2 },
      { key: 'nextTest', label: 'Next Test (24–48hr)', placeholder: 'What to test in the next window…', rows: 2 },
      { key: 'clientMessage', label: 'Client Message Draft', placeholder: 'Message to send the client…', rows: 3 },
    ],
  },
  {
    id: 'creative-director',
    name: 'Creative Director',
    role: 'Stranded · AE · Blender · Content',
    purpose: 'Guides creative execution across Stranded brand, AE exports, Blender work, and content hooks. Keeps creative momentum without letting it derail the priority work.',
    color: 'text-orange-400',
    border: 'border-orange-900/40',
    glow: 'hover:border-orange-700/50',
    badge: 'bg-orange-500/10 text-orange-400 border border-orange-500/20',
    dot: 'bg-orange-400',
    fields: [
      { key: 'currentProject', label: 'Current Creative Project', placeholder: 'What you\'re actively working on…', rows: 2 },
      { key: 'visualDirection', label: 'Visual Direction', placeholder: 'Style, mood, color grading, edit style…', rows: 2 },
      { key: 'nextEditStep', label: 'Next Edit Step', placeholder: 'The specific next action in AE / Blender / Premiere…', rows: 2 },
      { key: 'hookScript', label: 'Hook / Script Notes', placeholder: 'Opening hook, script ideas, dialogue…', rows: 2 },
      { key: 'exportRecommendation', label: 'Export / Posting Recommendation', placeholder: 'When to post, format, platform…', rows: 2 },
    ],
  },
];

const CONF_COLOR: Record<AgentConfidence, string> = {
  High: 'text-green-400 border-green-800/40',
  Medium: 'text-yellow-400 border-yellow-800/40',
  Low: 'text-red-400 border-red-800/40',
};
const DQ_COLOR: Record<AgentDataQuality, string> = {
  Strong: 'text-green-400 border-green-800/40',
  Limited: 'text-yellow-400 border-yellow-800/40',
  Unknown: 'text-slate-500 border-slate-700/40',
};

// ─── Prompt History Row ─────────────────────────────────────────────────────────

function PromptHistoryRow({ entry, onDelete }: { entry: PromptEntry; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(entry.prompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="border border-slate-800/50 rounded-lg overflow-hidden">
      <div
        className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-white/[0.02] transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-[10px] font-mono text-slate-700 flex-shrink-0 whitespace-nowrap">
          {new Date(entry.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </span>
        <span className="text-xs text-slate-500 flex-1 truncate min-w-0">{entry.question}</span>
        <button onClick={handleCopy} className="text-[10px] text-slate-600 hover:text-cyan-400 px-1.5 flex-shrink-0 transition-colors">
          {copied ? '✓' : 'copy'}
        </button>
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-[10px] text-slate-700 hover:text-red-400 px-1 flex-shrink-0 transition-colors">×</button>
        <span className="text-slate-700 text-[10px] flex-shrink-0">{expanded ? '▲' : '▼'}</span>
      </div>
      {expanded && (
        <div className="border-t border-slate-800/50 px-3 py-3">
          <pre className="text-[10px] font-mono text-slate-400 whitespace-pre-wrap bg-[#060a10] rounded-lg p-3 max-h-52 overflow-y-auto leading-relaxed">
            {entry.prompt}
          </pre>
        </div>
      )}
    </div>
  );
}

// ─── AgentCard ─────────────────────────────────────────────────────────────────

type Tab = 'brief' | 'fields' | 'intel' | 'prompt' | 'capture';

function AgentCard({
  meta,
  panel,
  onUpdate,
  onRefresh,
  onToggleActioned,
  onSavePrompt,
  onDeletePrompt,
  agentResponses,
  onSaveResponse,
  onUpdateResponse,
  onDeleteResponse,
  onAddToTaskBoard,
}: {
  meta: AgentMeta;
  panel: AgentPanel;
  onUpdate: (patch: Partial<AgentPanel>) => void;
  onRefresh: () => void;
  onToggleActioned: () => void;
  onSavePrompt: (entry: PromptEntry) => void;
  onDeletePrompt: (promptId: string) => void;
  agentResponses: AgentResponse[];
  onSaveResponse: (r: AgentResponse) => void;
  onUpdateResponse: (id: string, patch: Partial<AgentResponse>) => void;
  onDeleteResponse: (id: string) => void;
  onAddToTaskBoard: (items: ActionItem[]) => number;
}) {
  const [tab, setTab] = useState<Tab>('brief');
  const [copied, setCopied] = useState(false);
  const [question, setQuestion] = useState('');
  const [generatedPrompt, setGeneratedPrompt] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  // AI direct call state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSaved, setAiSaved] = useState(false);
  const [aiCopied, setAiCopied] = useState(false);
  const [apiKeyMissing, setApiKeyMissing] = useState(false);

  const copyRec = useCallback(() => {
    navigator.clipboard.writeText(panel.recommendation).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [panel.recommendation]);

  const handleGenerate = useCallback(() => {
    if (!question.trim()) return;
    const prompt = generateClaudePrompt(meta.id, question.trim(), panel);
    setGeneratedPrompt(prompt);
    const entry: PromptEntry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2),
      question: question.trim(),
      prompt,
      createdAt: new Date().toISOString(),
    };
    onSavePrompt(entry);
  }, [question, meta.id, panel, onSavePrompt]);

  const copyGeneratedPrompt = useCallback(() => {
    navigator.clipboard.writeText(generatedPrompt).then(() => {
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2000);
    });
  }, [generatedPrompt]);

  const handleAskClaude = useCallback(async () => {
    if (!question.trim()) return;
    setAiLoading(true);
    setAiError(null);
    setAiResponse('');
    setAiSaved(false);
    setApiKeyMissing(false);

    const result = await askClaude(meta.id, question.trim(), panel);

    setAiLoading(false);
    if (result.error) {
      if (result.error.includes('not configured') || result.error.includes('API key')) {
        setApiKeyMissing(true);
      }
      setAiError(result.error);
    } else {
      setAiResponse(result.response ?? '');
      // Also save question as prompt history entry
      const entry: PromptEntry = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2),
        question: question.trim(),
        prompt: `[Direct API call — ${new Date().toLocaleString()}]`,
        createdAt: new Date().toISOString(),
      };
      onSavePrompt(entry);
    }
  }, [question, meta.id, panel, onSavePrompt]);

  const handleSaveAiResponse = useCallback(() => {
    if (!aiResponse.trim()) return;
    const items = extractActionItems(aiResponse).map((text) => ({
      id: uid(),
      text,
      category: 'Today' as const,
      done: false,
    }));
    const response: AgentResponse = {
      id: uid(),
      agentId: meta.id,
      agentName: meta.name,
      question: question.trim() || 'Direct AI call',
      response: aiResponse.trim(),
      actionItems: items,
      status: 'New',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onSaveResponse(response);
    setAiSaved(true);
    setTimeout(() => setAiSaved(false), 3000);
  }, [aiResponse, question, meta.id, meta.name, onSaveResponse]);

  const handleCopyAiResponse = useCallback(() => {
    navigator.clipboard.writeText(aiResponse).then(() => {
      setAiCopied(true);
      setTimeout(() => setAiCopied(false), 2000);
    });
  }, [aiResponse]);

  const fieldVal = (key: string) => panel.fields[key] ?? '';
  const setField = (key: string, val: string) => onUpdate({ fields: { ...panel.fields, [key]: val } });

  const showDataWarning = panel.dataQuality === 'Limited' || panel.dataQuality === 'Unknown';
  const promptCount = panel.promptHistory?.length ?? 0;
  const responseCount = agentResponses.length;

  const TAB_LABELS: Record<Tab, React.ReactNode> = {
    brief: 'Briefing',
    fields: 'My Notes',
    intel: 'Intel',
    prompt: (
      <span className="flex items-center gap-1">
        Ask Claude{promptCount > 0 && <span className="text-[9px] font-mono text-slate-600">({promptCount})</span>}
      </span>
    ),
    capture: (
      <span className="flex items-center gap-1">
        Capture{responseCount > 0 && <span className="text-[9px] font-mono text-slate-600">({responseCount})</span>}
      </span>
    ),
  };

  return (
    <div className={`bg-[#0d1320] border rounded-xl transition-all ${meta.border} ${meta.glow} ${panel.actioned ? 'opacity-60' : ''}`}>
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-slate-800/60">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className={`text-[10px] font-mono uppercase tracking-[0.2em] mb-0.5 ${meta.color}`}>{meta.role}</div>
            <h2 className="text-base font-bold text-white leading-tight">{meta.name}</h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">{meta.purpose}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
            {panel.actioned && (
              <span className="text-[10px] px-2 py-0.5 rounded border bg-green-500/10 text-green-400 border-green-500/20 font-mono">ACTIONED</span>
            )}
            <div className="flex gap-1.5">
              <span className={`text-[10px] px-2 py-0.5 rounded border font-mono ${CONF_COLOR[panel.confidence]}`}>{panel.confidence}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded border font-mono ${DQ_COLOR[panel.dataQuality]}`}>{panel.dataQuality}</span>
            </div>
          </div>
        </div>

        {showDataWarning && (
          <div className="mt-3 flex items-center gap-2 text-[11px] text-yellow-400/80 bg-yellow-500/5 border border-yellow-800/30 rounded-lg px-3 py-2">
            <span>⚠</span>
            <span>Data is {panel.dataQuality.toLowerCase()} — do not overjudge yet.</span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex mt-4 border-b border-slate-800/60 -mb-4 overflow-x-auto">
          {(['brief', 'fields', 'intel', 'prompt', 'capture'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-all -mb-px whitespace-nowrap flex-shrink-0 ${
                tab === t ? `border-current ${meta.color}` : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="px-5 py-5 space-y-4">
        {/* ── BRIEFING ── */}
        {tab === 'brief' && (
          <>
            <div>
              <div className="form-label">Agent Recommendation</div>
              <textarea
                value={panel.recommendation}
                onChange={(e) => onUpdate({ recommendation: e.target.value })}
                className="form-input w-full text-xs font-mono leading-relaxed"
                rows={14}
                spellCheck={false}
              />
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <button onClick={onRefresh} className="btn-primary btn-sm flex items-center gap-1.5">↻ Update</button>
              <button onClick={copyRec} className="btn-ghost btn-sm flex items-center gap-1.5">{copied ? '✓ Copied' : '⎘ Copy'}</button>
              <button
                onClick={onToggleActioned}
                className={`btn-sm flex items-center gap-1.5 border rounded-lg text-xs font-medium transition-all px-2.5 py-1 ${
                  panel.actioned ? 'border-slate-700/60 text-slate-500 hover:text-slate-300' : 'border-green-800/40 text-green-400 hover:bg-green-950/20'
                }`}
              >
                {panel.actioned ? '↩ Unmark' : '✓ Mark Actioned'}
              </button>
              <span className="text-[10px] text-slate-700 font-mono ml-auto">Updated {new Date(panel.lastUpdated).toLocaleString()}</span>
            </div>
            {panel.actioned && panel.actionedAt && (
              <p className="text-[10px] text-green-400/60 font-mono">Actioned: {new Date(panel.actionedAt).toLocaleString()}</p>
            )}
            <div>
              <div className="form-label">Notes</div>
              <textarea
                value={panel.notes}
                onChange={(e) => onUpdate({ notes: e.target.value })}
                className="form-input w-full text-sm"
                rows={3}
                placeholder="Personal notes, reminders, context…"
              />
            </div>
          </>
        )}

        {/* ── MY NOTES ── */}
        {tab === 'fields' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 italic">
              These fields are for your own notes. They persist to localStorage and are included in Claude prompts automatically.
            </p>
            {meta.fields.map((f) => (
              <div key={f.key}>
                <div className="form-label">{f.label}</div>
                {(f.rows ?? 1) > 1 ? (
                  <textarea value={fieldVal(f.key)} onChange={(e) => setField(f.key, e.target.value)} className="form-input w-full text-sm" rows={f.rows ?? 2} placeholder={f.placeholder} />
                ) : (
                  <input type="text" value={fieldVal(f.key)} onChange={(e) => setField(f.key, e.target.value)} className="form-input w-full text-sm" placeholder={f.placeholder} />
                )}
              </div>
            ))}
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-800/60">
              <div>
                <div className="form-label">Confidence Level</div>
                <select value={panel.confidence} onChange={(e) => onUpdate({ confidence: e.target.value as AgentConfidence })} className={`form-input w-full text-sm ${CONF_COLOR[panel.confidence]}`}>
                  {(['High', 'Medium', 'Low'] as AgentConfidence[]).map((c) => (<option key={c} value={c} className="bg-[#0d1320] text-slate-300">{c}</option>))}
                </select>
              </div>
              <div>
                <div className="form-label">Data Quality</div>
                <select value={panel.dataQuality} onChange={(e) => onUpdate({ dataQuality: e.target.value as AgentDataQuality })} className={`form-input w-full text-sm ${DQ_COLOR[panel.dataQuality]}`}>
                  {(['Strong', 'Limited', 'Unknown'] as AgentDataQuality[]).map((d) => (<option key={d} value={d} className="bg-[#0d1320] text-slate-300">{d}</option>))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* ── INTEL ── */}
        {tab === 'intel' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 italic">Auto-generated from your War Room data. Edit manually to add context.</p>
            {[
              { label: 'Verified Data', field: 'verifiedData' as const, dot: 'bg-green-400', placeholder: 'Facts confirmed from app data…' },
              { label: 'Assumptions', field: 'assumptions' as const, dot: 'bg-yellow-400', placeholder: 'What you\'re assuming without verified data…' },
              { label: 'Unknowns', field: 'unknowns' as const, dot: 'bg-slate-500', placeholder: 'What you don\'t know yet that matters…' },
            ].map(({ label, field, dot, placeholder }) => (
              <div key={field}>
                <div className="form-label flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dot}`} />
                  {label}
                </div>
                <textarea value={panel[field]} onChange={(e) => onUpdate({ [field]: e.target.value })} className="form-input w-full text-xs font-mono" rows={4} placeholder={placeholder} spellCheck={false} />
              </div>
            ))}
          </div>
        )}

        {/* ── ASK CLAUDE ── */}
        {tab === 'prompt' && (
          <div className="space-y-5">
            {/* API key warning */}
            {apiKeyMissing && (
              <div className="flex items-start gap-2 text-[11px] text-yellow-400 bg-yellow-500/5 border border-yellow-800/40 rounded-lg px-3 py-2.5 leading-relaxed">
                <span className="flex-shrink-0 mt-px">⚠</span>
                <span>
                  Claude API key not configured.{' '}
                  <span className="text-yellow-300 font-mono">Add ANTHROPIC_API_KEY to .env.local</span> and restart the dev server.
                  The copy/paste workflow below still works.
                </span>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-600 bg-slate-900/30 border border-slate-800/40 rounded-lg px-3 py-2.5 leading-relaxed">
              <span className="flex-shrink-0 mt-px">⊛</span>
              <span>
                <strong className="text-slate-400">Ask Claude</strong> — calls Claude directly with your War Room data.{' '}
                <strong className="text-slate-500">Generate Prompt</strong> — builds a context-loaded prompt to paste into Claude Code.
              </span>
            </div>

            {/* Question input */}
            <div>
              <div className="form-label">Ask This Agent</div>
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleAskClaude();
                }}
                className="form-input w-full text-sm"
                rows={3}
                placeholder="Type a specific question or request… (⌘+Enter to ask)"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {EXAMPLE_QUESTIONS[meta.id].map((ex) => (
                  <button
                    key={ex}
                    onClick={() => setQuestion(ex)}
                    className="text-[10px] border border-slate-800/60 text-slate-600 hover:text-slate-300 hover:border-slate-600 rounded px-2 py-0.5 transition-all"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleAskClaude}
                disabled={!question.trim() || aiLoading}
                className={`btn-primary flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed ${meta.color.replace('text-', 'border-').replace('400', '700/40')}`}
              >
                {aiLoading ? (
                  <>
                    <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin flex-shrink-0" />
                    Asking Claude…
                  </>
                ) : (
                  '⚡ Ask Claude →'
                )}
              </button>
              <button
                onClick={handleGenerate}
                disabled={!question.trim()}
                className="btn-ghost btn-sm flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Generate Prompt (copy/paste)
              </button>
            </div>

            {/* Error state */}
            {aiError && !apiKeyMissing && (
              <div className="flex items-start gap-2 text-[11px] text-red-400 bg-red-500/5 border border-red-800/40 rounded-lg px-3 py-2.5">
                <span className="flex-shrink-0 mt-px">✕</span>
                <span>{aiError}</span>
              </div>
            )}

            {/* AI Response */}
            {aiResponse && (
              <div className="border border-slate-700/40 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/40 bg-slate-900/30">
                  <div className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                    <span className="text-[11px] font-medium text-slate-300">{meta.name} response</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyAiResponse}
                      className="text-[10px] text-slate-600 hover:text-slate-300 transition-colors"
                    >
                      {aiCopied ? '✓ Copied' : 'Copy'}
                    </button>
                    <button
                      onClick={handleSaveAiResponse}
                      className={`text-[10px] transition-colors ${
                        aiSaved ? 'text-green-400' : 'text-slate-600 hover:text-cyan-400'
                      }`}
                    >
                      {aiSaved ? '✓ Saved to Archive' : '⊙ Save to Archive'}
                    </button>
                    <button
                      onClick={() => { setAiResponse(''); setAiError(null); }}
                      className="text-[10px] text-slate-700 hover:text-slate-500 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div className="px-4 py-4">
                  <pre className="text-sm text-slate-300 font-sans leading-relaxed whitespace-pre-wrap break-words">
                    {aiResponse}
                  </pre>
                </div>
                {!aiSaved && (
                  <div className="px-4 pb-3 flex gap-2">
                    <button
                      onClick={handleSaveAiResponse}
                      className="btn-primary btn-sm flex items-center gap-1.5"
                    >
                      ⊙ Save to Archive
                    </button>
                    <button
                      onClick={() => { onAddToTaskBoard(extractActionItems(aiResponse).map(text => ({ id: uid(), text, category: 'Today' as const, done: false }))); }}
                      className="btn-ghost btn-sm text-slate-600"
                    >
                      → Push Action Items to Board
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Generated prompt (copy/paste fallback) */}
            {generatedPrompt && (
              <div>
                <div className="form-label flex items-center gap-2">
                  Generated Prompt
                  <span className="text-[10px] text-slate-700 font-normal normal-case tracking-normal">— paste into Claude Code</span>
                </div>
                <textarea
                  value={generatedPrompt}
                  onChange={(e) => setGeneratedPrompt(e.target.value)}
                  className="form-input w-full text-[11px] font-mono leading-relaxed"
                  rows={18}
                  spellCheck={false}
                />
                <div className="flex gap-2 mt-2.5">
                  <button onClick={copyGeneratedPrompt} className="btn-primary btn-sm flex items-center gap-1.5">
                    {promptCopied ? '✓ Copied!' : '⎘ Copy Claude Prompt'}
                  </button>
                  <button onClick={() => setGeneratedPrompt('')} className="btn-ghost btn-sm text-slate-600 hover:text-slate-400">
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Prompt history */}
            {promptCount > 0 && (
              <div>
                <div className="form-label">History <span className="text-slate-700 font-normal">({promptCount})</span></div>
                <div className="space-y-1.5">
                  {[...(panel.promptHistory ?? [])].reverse().map((entry) => (
                    <PromptHistoryRow key={entry.id} entry={entry} onDelete={() => onDeletePrompt(entry.id)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── CAPTURE ── */}
        {tab === 'capture' && (
          <CaptureTab
            agentId={meta.id}
            agentName={meta.name}
            agentColor={meta.color}
            panel={panel}
            agentResponses={agentResponses}
            onSaveResponse={onSaveResponse}
            onUpdateResponse={onUpdateResponse}
            onDeleteResponse={onDeleteResponse}
            onAddToTaskBoard={onAddToTaskBoard}
          />
        )}
      </div>
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function AgentsPage() {
  const { panels, loaded, updatePanel, refreshPanel, toggleActioned, savePrompt, deletePrompt } = useAgents();
  const { responses, saveResponse, updateResponse, deleteResponse, addToTaskBoard } = useResponses();

  if (!loaded) {
    return (
      <div className="p-8 flex items-center gap-2 text-slate-600">
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-sm font-mono">Loading agent team…</span>
      </div>
    );
  }

  const handleRefreshAll = () => {
    AGENTS.forEach((a) => {
      const gen = generateByID(a.id);
      updatePanel(a.id, {
        recommendation: gen.recommendation,
        confidence: gen.confidence,
        dataQuality: gen.dataQuality,
        verifiedData: gen.verifiedData,
        assumptions: gen.assumptions,
        unknowns: gen.unknowns,
      });
    });
  };

  const actioned = panels.filter((p) => p.actioned).length;

  const cardProps = (a: AgentMeta) => {
    const p = panels.find((x) => x.id === a.id)!;
    return {
      key: a.id,
      meta: a,
      panel: p,
      onUpdate: (patch: Partial<typeof p>) => updatePanel(a.id, patch),
      onRefresh: () => refreshPanel(a.id),
      onToggleActioned: () => toggleActioned(a.id),
      onSavePrompt: (entry: PromptEntry) => savePrompt(a.id, entry),
      onDeletePrompt: (id: string) => deletePrompt(a.id, id),
      agentResponses: responses.filter((r) => r.agentId === a.id),
      onSaveResponse: saveResponse,
      onUpdateResponse: updateResponse,
      onDeleteResponse: deleteResponse,
      onAddToTaskBoard: addToTaskBoard,
    };
  };

  return (
    <ErrorBoundary section="Agent Team">
    <div className="p-8 space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="card-label">Command Center</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Agent Team</h1>
          <p className="text-slate-500 text-sm mt-1">
            5 expert operators. Use <span className="text-slate-400">Ask Claude</span> to generate prompts,{' '}
            <span className="text-slate-400">Capture</span> to save responses and push action items to your board.
          </p>
        </div>
        <div className="text-right space-y-2">
          <button onClick={handleRefreshAll} className="btn-primary text-sm">↻ Update All</button>
          {actioned > 0 && <div className="text-[10px] font-mono text-green-400/70">{actioned}/{panels.length} actioned today</div>}
        </div>
      </div>

      {/* Operator status row */}
      <div className="flex gap-2 flex-wrap">
        {AGENTS.map((a) => {
          const p = panels.find((x) => x.id === a.id);
          return (
            <div key={a.id}
              className="flex items-center gap-2 rounded-lg px-3 py-2"
              style={{ background: 'rgba(13,19,32,0.8)', border: '1px solid rgba(30,41,59,0.6)' }}
            >
              <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${a.dot} ${p?.actioned ? 'opacity-30' : 'animate-pulse'}`} />
              <span className={`text-[12px] font-medium ${p?.actioned ? 'line-through text-slate-700' : 'text-slate-400'}`}>{a.name}</span>
              {p && <span className={`text-[10px] font-mono ${CONF_COLOR[p.confidence]}`}>{p.confidence}</span>}
            </div>
          );
        })}
      </div>

      {/* Agent grid */}
      <div className="space-y-6">
        {AGENTS.filter((a) => a.id === 'chief-of-staff').map((a) => <AgentCard {...cardProps(a)} />)}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {AGENTS.filter((a) => a.id === 'teas-coach' || a.id === 'job-operator').map((a) => <AgentCard {...cardProps(a)} />)}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {AGENTS.filter((a) => a.id === 'ads-strategist' || a.id === 'creative-director').map((a) => <AgentCard {...cardProps(a)} />)}
        </div>
      </div>

      {/* How it works */}
      <div className="border border-slate-800/60 bg-[#0a0e17] rounded-xl px-5 py-4 space-y-2">
        <div className="card-label">How It Works</div>
        <p className="text-xs text-slate-500 leading-relaxed">
          <span className="text-slate-400">Briefing</span> — rule-based analysis from your War Room data.{' '}
          <span className="text-slate-400">Ask Claude →</span> — calls Claude directly (requires ANTHROPIC_API_KEY in .env.local).{' '}
          <span className="text-slate-400">Generate Prompt</span> — builds a context-loaded prompt to paste into Claude Code (no API key needed).{' '}
          <span className="text-slate-400">Capture</span> — save any Claude response, extract action items, push to task board.
        </p>
        <div className="flex flex-wrap gap-3 mt-1 text-[11px] font-mono">
          <span className="text-slate-600">Keys:</span>
          {['war-room-v1', 'war-room-teas-v1', 'war-room-jobs-v1', 'war-room-ads-v1', 'war-room-clients-v1', 'war-room-responses-v1'].map((k) => (
            <span key={k} className="text-slate-700">{k}</span>
          ))}
        </div>
      </div>
    </div>
    </ErrorBoundary>
  );
}
