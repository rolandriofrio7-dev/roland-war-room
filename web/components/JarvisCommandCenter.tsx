'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */

// Web Speech API local declarations
declare global {
  interface Window {
    SpeechRecognition: new () => IRecognition;
    webkitSpeechRecognition: new () => IRecognition;
  }
}
interface IRecognition extends EventTarget {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: IRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onstart: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
interface IRecognitionResult {
  readonly isFinal: boolean; readonly length: number;
  [index: number]: { readonly transcript: string };
}
interface IRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: IRecognitionResult };
}

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Task, Section } from '@/lib/types';
import type { DailyLog } from '@/lib/dailyTypes';
import type { VoiceStatus, VoiceSettings, VoiceEntry, VoiceAudit, CommandType } from '@/lib/voiceTypes';
import type { AgentId, AgentResponse } from '@/lib/agentTypes';
import {
  parseCommand, fuzzyMatchTask, buildVoiceContext,
  AGENT_LABELS, CAPABILITY_GROUPS,
} from '@/lib/commandParser';
import { logActivity } from '@/lib/activityLog';
import {
  getResponseStyle, setResponseStyle, saveLastAiResponse, getLastAiResponse,
  stripMarkdownForSpeech, parseAgentResponse, STYLE_LABELS, REFORMAT_LABELS,
  getVoiceSpeechSettings, setVoiceSpeechSettings,
} from '@/lib/agentVoice';
import type { ResponseStyle, VoiceSpeechSettings } from '@/lib/agentVoice';
import { buildDailyInsights, buildLast3LogsSummary } from '@/lib/dailyMemory';
import { getFollowUpsDue, getOutreachReady, getHotProspects } from '@/lib/prospectsStore';
import type { Prospect } from '@/lib/prospectsStore';
import { getOpportunities } from '@/lib/opportunitiesStore';
import { getLatestSearchSession, getSearchSessions } from '@/lib/opportunitySearchStore';
import { computeReadOnlyResponse, extractBatchCommands, BATCH_COMMAND_LABELS } from '@/lib/commandResponses';
import type { ReadOnlyOptions } from '@/lib/commandResponses';
import { processResponse, formatBatchResponse, cleanRawText, buildSpokenSummary, type ResponseStyle as IntelResponseStyle } from '@/lib/jarvisResponseIntelligence';

interface Props {
  tasks: Task[];
  onAddTask: (section: Section, text: string) => void;
  onToggleTask: (id: string) => void;
  todayLog: DailyLog | null;
  onOpenStartDay: () => void;
  onOpenEndDay: () => void;
  onRolloverUnfinished: () => void;
  onUpdateLog: (id: string, patch: Partial<DailyLog>) => void;
  onReopenDay: (id: string) => void;
}

interface PendingConf {
  description: string;
  onConfirm: () => void;
}

// ─── Active response — single source of truth ─────────────────────────────────
interface ActiveJarvisResponse {
  id?: string;
  commandText: string;
  commandType: string;
  screenResponse: string;
  spokenResponse: string;
  agentId?: string;
  agentName?: string;
  timestamp: string;
  source: 'live' | 'history' | 'regenerated' | 'continued' | 'fallback';
  usedClaudeApi?: boolean;
  changedData?: boolean;
  success?: boolean;
}

const ACTIVE_RESPONSE_KEY = 'war-room-active-jarvis-response';

interface ResponseMeta {
  agentId?: string;
  agentName?: string;
  commandText: string;
  timestamp: string;
  isHistory: boolean;
  isRegenerated?: boolean;
}

const SETTINGS_KEY = 'war-room-voice-settings-v1';
const HISTORY_KEY = 'war-room-voice-v1';
const RESPONSES_KEY = 'war-room-responses-v1';
const DEFAULT_SETTINGS: VoiceSettings = { voiceEnabled: true, autoRead: true, jarvisMode: false };

const BATCH_DESTRUCTIVE: ReadonlySet<CommandType> = new Set<CommandType>([
  'add-task', 'mark-complete', 'move-unfinished-tomorrow',
  'add-note', 'mark-today-important', 'add-top3-to-board',
  'confirm-destructive', 'start-day', 'end-day',
]);

// ─── Mic icon ─────────────────────────────────────────────────────────────────
function MicIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  );
}

// ─── Toggle ───────────────────────────────────────────────────────────────────
function Toggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button onClick={onToggle} className="flex items-center gap-2">
      <div className={`w-8 h-4 rounded-full relative flex-shrink-0 transition-colors ${on ? 'bg-cyan-500/70' : 'bg-slate-700/60'}`}>
        <div className={`absolute top-0.5 w-3 h-3 rounded-full transition-all ${on ? 'left-4 bg-cyan-100' : 'left-0.5 bg-slate-500'}`} />
      </div>
      <span className={`text-[10px] font-mono transition-colors ${on ? 'text-slate-300' : 'text-slate-600'}`}>{label}</span>
    </button>
  );
}

// ─── Animated Orb ─────────────────────────────────────────────────────────────
function Orb({ status, onClick, compact = false }: { status: VoiceStatus; onClick: () => void; compact?: boolean }) {
  const isListening = status === 'listening';
  const isResponding = status === 'responding';
  const isProcessing = status === 'processing';
  const isError = status === 'error';

  const coreGlow = isListening
    ? '0 0 50px rgba(6,182,212,0.6), 0 0 100px rgba(6,182,212,0.25), inset 0 0 40px rgba(6,182,212,0.15)'
    : isResponding
    ? '0 0 40px rgba(168,85,247,0.5), 0 0 80px rgba(168,85,247,0.2), inset 0 0 30px rgba(168,85,247,0.1)'
    : isProcessing
    ? '0 0 30px rgba(234,179,8,0.4), inset 0 0 20px rgba(234,179,8,0.08)'
    : isError
    ? '0 0 20px rgba(239,68,68,0.3)'
    : '0 0 25px rgba(6,182,212,0.2), 0 0 50px rgba(6,182,212,0.08), inset 0 0 25px rgba(6,182,212,0.05)';

  const coreBorder = isListening ? 'rgba(6,182,212,0.7)'
    : isResponding ? 'rgba(168,85,247,0.6)'
    : isProcessing ? 'rgba(234,179,8,0.5)'
    : isError ? 'rgba(239,68,68,0.5)'
    : 'rgba(6,182,212,0.25)';

  const iconColor = isListening ? 'text-cyan-300'
    : isResponding ? 'text-purple-300'
    : isProcessing ? 'text-yellow-400'
    : isError ? 'text-red-400'
    : 'text-slate-400 hover:text-slate-200';

  const orbSize  = compact ? 'w-32 h-32' : 'w-48 h-48';
  const btnSize  = compact ? 'w-20 h-20' : 'w-28 h-28';
  const dotPos   = compact ? 'top-2.5 left-5' : 'top-4 left-7';
  const inset1   = compact ? '8px' : '12px';
  const inset2   = compact ? '16px' : '24px';

  return (
    <div className={`relative ${orbSize} flex items-center justify-center flex-shrink-0`}>
      <div className="absolute inset-0 rounded-full animate-spin" style={{ animationDuration: '28s', animationDirection: 'reverse', border: '1px solid transparent', borderTopColor: 'rgba(6,182,212,0.25)', borderRightColor: 'rgba(6,182,212,0.08)' }} />
      <div className="absolute rounded-full animate-spin" style={{ inset: inset1, animationDuration: '16s', border: '1px solid transparent', borderTopColor: `rgba(6,182,212,${isListening ? '0.7' : '0.4'})`, borderLeftColor: `rgba(6,182,212,${isListening ? '0.3' : '0.12'})` }} />
      <div className="absolute rounded-full animate-spin" style={{ inset: inset2, animationDuration: '9s', animationDirection: 'reverse', border: '1px solid transparent', borderTopColor: `rgba(6,182,212,${isListening ? '0.9' : '0.55'})`, borderRightColor: `rgba(6,182,212,${isListening ? '0.4' : '0.2'})` }} />
      {isListening && <div className="absolute inset-0 rounded-full animate-ping" style={{ border: '1px solid rgba(6,182,212,0.3)' }} />}
      {isResponding && <div className="absolute inset-0 rounded-full animate-ping" style={{ border: '1px solid rgba(168,85,247,0.25)', animationDuration: '1.5s' }} />}
      <button
        onClick={onClick}
        className={`relative ${btnSize} rounded-full flex items-center justify-center transition-all duration-300 focus:outline-none`}
        style={{ background: 'radial-gradient(circle at 35% 30%, rgba(6,182,212,0.12), rgba(4,8,20,0.96) 70%)', boxShadow: coreGlow, border: `2px solid ${coreBorder}` }}
        title={isListening ? 'Tap to stop' : 'Tap to speak'}
      >
        {isProcessing ? (
          <span className="w-6 h-6 border-2 border-yellow-400/60 border-t-yellow-400 rounded-full animate-spin" />
        ) : (
          <MicIcon className={`${compact ? 'w-5 h-5' : 'w-7 h-7'} transition-colors ${iconColor}`} />
        )}
        <div className={`absolute ${dotPos} w-2 h-2 rounded-full transition-all duration-300 ${isListening ? 'bg-cyan-300 opacity-80 animate-pulse' : 'bg-cyan-600/30'}`} />
      </button>
    </div>
  );
}

// ─── Section colour map ────────────────────────────────────────────────────────
const SECTION_COLOURS: Record<string, string> = {
  readout: 'text-slate-400',
  move: 'text-cyan-300',
  watch: 'text-yellow-400',
  next: 'text-green-400',
  plan: 'text-blue-400',
  'hot-lead': 'text-orange-400',
  data: 'text-slate-300',
  recommendation: 'text-cyan-300',
  client: 'text-purple-300',
  reality: 'text-orange-300',
  hook: 'text-pink-300',
  weak: 'text-red-400',
  tip: 'text-blue-300',
  message: 'text-green-300',
  'next-target': 'text-green-400',
  'next-move': 'text-cyan-300',
};

// ─── Agent Response Panel ─────────────────────────────────────────────────────
function AgentResponsePanel({ response, isProcessing, supported }: {
  response: string; isProcessing: boolean; supported: boolean;
}) {
  if (isProcessing) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
        <span className="w-3 h-3 border border-slate-500 border-t-transparent rounded-full animate-spin flex-shrink-0" />
        Processing…
      </div>
    );
  }
  if (!response) {
    return (
      <p className="text-xs text-slate-700 italic font-mono">
        {supported ? 'Tap the orb or use a quick command…' : 'Type a command below.'}
      </p>
    );
  }
  const parsed = parseAgentResponse(response);
  if (!parsed.hasStructure) {
    return <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{parsed.raw}</p>;
  }
  return (
    <div className="space-y-2">
      {parsed.sections.map((section, i) => (
        <div key={i} className="text-xs leading-relaxed">
          {section.label && (
            <span className={`font-mono text-[10px] uppercase tracking-wider mr-2 ${SECTION_COLOURS[section.key] ?? 'text-slate-500'}`}>
              {section.label}
            </span>
          )}
          <span className="text-slate-300 whitespace-pre-wrap">{section.content}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Response Controls strip ──────────────────────────────────────────────────
interface ResponseControlsProps {
  hasResponse: boolean;
  isSpeaking: boolean;
  isAgentResponse: boolean;
  isHistoryView: boolean;
  isRegenerated?: boolean;
  agentName?: string;
  commandText?: string;
  timestamp?: string;
  onReplay: () => void;
  onStop: () => void;
  onCopy: () => void;
  onCopySpoken: () => void;
  onSave: () => void;
  onRegenerate: () => void;
  onContinue: () => void;
}

function ResponseControls({
  hasResponse, isSpeaking, isAgentResponse, isHistoryView, isRegenerated,
  agentName, commandText, timestamp,
  onReplay, onStop, onCopy, onCopySpoken, onSave, onRegenerate, onContinue,
}: ResponseControlsProps) {
  if (!hasResponse && !isSpeaking) return null;
  const ts = timestamp ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  return (
    <div className="mt-2 space-y-2">
      {/* Meta bar */}
      {(agentName || isHistoryView || isRegenerated) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {agentName && (
            <span className="text-[9px] font-mono text-purple-600 border border-purple-900/30 px-1.5 py-0.5 rounded">
              {agentName}
            </span>
          )}
          {isHistoryView && (
            <span className="text-[9px] font-mono text-slate-600 border border-slate-800/40 px-1.5 py-0.5 rounded">
              archived {ts}
            </span>
          )}
          {isRegenerated && (
            <span className="text-[9px] font-mono text-cyan-700 border border-cyan-900/30 px-1.5 py-0.5 rounded">
              regenerated
            </span>
          )}
          {commandText && !isHistoryView && (
            <span className="text-[9px] font-mono text-slate-700 truncate max-w-[180px]">{commandText}</span>
          )}
        </div>
      )}
      {/* Action buttons */}
      <div className="flex flex-wrap gap-1.5">
        {isSpeaking ? (
          <button onClick={onStop}
            className="px-2 py-1 rounded border border-purple-900/40 bg-purple-500/10 text-[9px] font-mono text-purple-400 hover:text-purple-200 transition-colors animate-pulse">
            ✕ Stop
          </button>
        ) : (
          <button onClick={onReplay}
            className="px-2 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-[9px] font-mono text-cyan-600 hover:text-cyan-300 transition-colors">
            ▶ Replay
          </button>
        )}
        <button onClick={onCopy}
          className="px-2 py-1 rounded border border-slate-800/40 text-[9px] font-mono text-slate-600 hover:text-slate-300 transition-colors">
          ⎘ Copy
        </button>
        <button onClick={onCopySpoken}
          className="px-2 py-1 rounded border border-slate-800/40 text-[9px] font-mono text-slate-600 hover:text-slate-300 transition-colors">
          ⎘ Spoken
        </button>
        <button onClick={onSave}
          className="px-2 py-1 rounded border border-slate-800/40 text-[9px] font-mono text-slate-600 hover:text-green-400 transition-colors">
          ★ Save
        </button>
        {isAgentResponse && (
          <>
            <button onClick={onRegenerate}
              className="px-2 py-1 rounded border border-slate-800/40 text-[9px] font-mono text-slate-600 hover:text-yellow-400 transition-colors">
              ↺ Regen
            </button>
            <button onClick={onContinue}
              className="px-2 py-1 rounded border border-slate-800/40 text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors">
              → Continue
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ─── uid ──────────────────────────────────────────────────────────────────────
function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ─── Save to AI Responses archive ─────────────────────────────────────────────
function saveToResponsesArchive(agentId: AgentId, question: string, response: string) {
  saveEntryToArchive(question, response, { agentId, agentName: AGENT_LABELS[agentId] });
}

function saveEntryToArchive(
  question: string,
  response: string,
  opts?: { agentId?: string; agentName?: string; commandType?: string; createdAt?: string }
) {
  try {
    const entry: AgentResponse = {
      id: uid(),
      agentId: (opts?.agentId as AgentId) ?? 'chief-of-staff',
      agentName: opts?.agentName ?? (opts?.commandType ? `Jarvis — ${opts.commandType}` : 'Jarvis'),
      question,
      response,
      actionItems: [],
      status: 'New',
      commandType: opts?.commandType,
      createdAt: opts?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const existing: AgentResponse[] = JSON.parse(localStorage.getItem(RESPONSES_KEY) ?? '[]');
    localStorage.setItem(RESPONSES_KEY, JSON.stringify([entry, ...existing]));
  } catch {}
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function JarvisCommandCenter({
  tasks, onAddTask, onToggleTask, todayLog,
  onOpenStartDay, onOpenEndDay, onRolloverUnfinished, onUpdateLog, onReopenDay,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [lastResponse, setLastResponse] = useState('');
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<VoiceEntry[]>([]);
  const [textInput, setTextInput] = useState('');
  const [showCapabilities, setShowCapabilities] = useState(false);
  const [responseStyle, setResponseStyleState] = useState<ResponseStyle>('operator');
  const [speechSettings, setSpeechSettingsState] = useState<VoiceSpeechSettings>({ voiceName: '', voiceURI: '', rate: 1.1, pitch: 1.0, volume: 1.0 });
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [noCaptureFeedback, setNoCaptureFeedback] = useState(false);
  const [lastSpokenResponse, setLastSpokenResponse] = useState('');
  const [responseMeta, setResponseMeta] = useState<ResponseMeta | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [loadedHistoryId, setLoadedHistoryId] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'agent' | 'actions' | 'failed'>('all');
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [isSpeaking, setIsSpeakingState] = useState(false);
  const [batchTagCount, setBatchTagCount] = useState<number | null>(null);

  // Track last read-only command so "show all" can re-run it with showAll:true
  const lastReadOnlyCmdRef = useRef<{ type: CommandType; utterance: string } | null>(null);

  // Active response — single source of truth for Save / Reformat / Copy / Replay
  const [activeJarvisResponse, setActiveJarvisResponseState] = useState<ActiveJarvisResponse | null>(null);

  // Stale-closure-safe refs (same pattern as pendingConfRef)
  const lastResponseRef = useRef('');
  const lastSpokenRef = useRef('');
  const responseMetaRef = useRef<ResponseMeta | null>(null);
  const activeResponseRef = useRef<ActiveJarvisResponse | null>(null);
  const historyRef = useRef<VoiceEntry[]>([]);
  const isSpeakingRef = useRef(false);
  const speakingIdRef = useRef<string | null>(null);
  const statusRef = useRef<VoiceStatus>('idle');

  // Pending destructive confirmation (ref+state pair for stale-closure safety)
  const [pendingConf, setPendingConfState] = useState<PendingConf | null>(null);
  const pendingConfRef = useRef<PendingConf | null>(null);
  const setPendingConf = (p: PendingConf | null) => { pendingConfRef.current = p; setPendingConfState(p); };

  const handleStyleChange = useCallback((style: ResponseStyle) => {
    setResponseStyleState(style);
    setResponseStyle(style);
  }, []);

  const updateSpeechSettings = useCallback((patch: Partial<VoiceSpeechSettings>) => {
    setSpeechSettingsState(prev => {
      const updated = { ...prev, ...patch };
      setVoiceSpeechSettings(updated);
      return updated;
    });
  }, []);

  // setActiveResponse — updates state, ref, and persists to localStorage
  const setActiveResponse = useCallback((active: ActiveJarvisResponse) => {
    activeResponseRef.current = active;
    setActiveJarvisResponseState(active);
    try { localStorage.setItem(ACTIVE_RESPONSE_KEY, JSON.stringify(active)); } catch {}
    // Keep the plain-text key current so reformat's getLastAiResponse() still works
    saveLastAiResponse(active.screenResponse);
  }, []);

  // stopSpeaking — single cancellation path (stable, no deps needed)
  const stopSpeaking = useCallback(() => {
    speakingIdRef.current = null;  // invalidate current utterance so stale onend/onerror are ignored
    window.speechSynthesis.cancel();
    isSpeakingRef.current = false;
    setIsSpeakingState(false);
    setStatus(prev => (prev === 'responding' ? 'idle' : prev));
  }, []);

  // Keep historyRef current for handleCommand (avoids adding history to its dep array)
  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => { statusRef.current = status; }, [status]);

  const recognitionRef = useRef<IRecognition | null>(null);
  const shouldAutoRestartRef = useRef(false);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  // ── Init ──
  useEffect(() => {
    setMounted(true);
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    setSupported(!!SR);
    try { const s = localStorage.getItem(SETTINGS_KEY); if (s) setSettings(JSON.parse(s)); } catch {}
    try { const h = localStorage.getItem(HISTORY_KEY); if (h) { const parsed = JSON.parse(h); setHistory(parsed); historyRef.current = parsed; } } catch {}
    // Restore last active response so the panel shows it on refresh
    try {
      const ar = localStorage.getItem(ACTIVE_RESPONSE_KEY);
      if (ar) {
        const active = JSON.parse(ar) as ActiveJarvisResponse;
        activeResponseRef.current = active;
        setActiveJarvisResponseState(active);
        lastResponseRef.current = active.screenResponse;
        setLastResponse(active.screenResponse);
        lastSpokenRef.current = active.spokenResponse;
        setLastSpokenResponse(active.spokenResponse);
        if (active.agentId || active.agentName) {
          const m: ResponseMeta = { agentId: active.agentId, agentName: active.agentName, commandText: active.commandText, timestamp: active.timestamp, isHistory: true };
          responseMetaRef.current = m;
          setResponseMeta(m);
        }
      }
    } catch {}
    setResponseStyleState(getResponseStyle());
    setSpeechSettingsState(getVoiceSpeechSettings());
    // Load available voices (may be async)
    const loadVoices = () => {
      const vs = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      if (vs.length > 0) setAvailableVoices(vs);
    };
    loadVoices();
    if ('onvoiceschanged' in window.speechSynthesis) {
      (window.speechSynthesis as SpeechSynthesis & { onvoiceschanged: (() => void) | null }).onvoiceschanged = loadVoices;
    }
  }, []);

  useEffect(() => { if (mounted) localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }, [settings, mounted]);
  useEffect(() => { if (mounted) localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50))); }, [history, mounted]);

  // Jarvis auto-restart
  useEffect(() => {
    if (!settings.jarvisMode || status !== 'idle' || !shouldAutoRestartRef.current) return;
    shouldAutoRestartRef.current = false;
    const t = setTimeout(() => startListening(), 1400);
    return () => clearTimeout(t);
  });

  // Polling fallback — catches browsers that don't reliably fire onend
  useEffect(() => {
    if (!isSpeaking) return;
    const interval = setInterval(() => {
      if (!window.speechSynthesis.speaking && isSpeakingRef.current) {
        isSpeakingRef.current = false;
        setIsSpeakingState(false);
        if (statusRef.current === 'responding') setStatus('idle');
      }
    }, 500);
    return () => clearInterval(interval);
  }, [isSpeaking]);

  // ── TTS ──
  const speakText = useCallback((text: string) => {
    if (!settings.autoRead) return;
    const clean = stripMarkdownForSpeech(text);
    if (!clean.trim()) return;
    // Cancel current speech and invalidate its utterance ID
    speakingIdRef.current = null;
    window.speechSynthesis.cancel();
    // Truncate for safety (spokenResponse should already be short, but guard anyway)
    const words = clean.split(/\s+/);
    const truncated = words.length > 200 ? words.slice(0, 200).join(' ') + '…' : clean;
    const utt = new SpeechSynthesisUtterance(truncated);
    utt.rate = speechSettings.rate;
    utt.pitch = settings.jarvisMode ? Math.max(0.5, speechSettings.pitch - 0.15) : speechSettings.pitch;
    utt.volume = speechSettings.volume;
    const voices = window.speechSynthesis.getVoices();
    const preferred = speechSettings.voiceURI
      ? voices.find(v => v.voiceURI === speechSettings.voiceURI)
      : (voices.find(v => v.name.includes('Google') && v.lang.startsWith('en')) ?? voices.find(v => v.lang.startsWith('en-US')));
    if (preferred) utt.voice = preferred;
    else if (voices[0]) utt.voice = voices[0];
    // Assign a unique ID to this utterance — stale onend/onerror from cancelled speech are ignored
    const speakId = uid();
    speakingIdRef.current = speakId;
    utt.onend = () => {
      if (speakingIdRef.current !== speakId) return;
      isSpeakingRef.current = false;
      setIsSpeakingState(false);
      setStatus('idle');
      if (settings.jarvisMode) shouldAutoRestartRef.current = true;
    };
    utt.onerror = () => {
      if (speakingIdRef.current !== speakId) return;
      isSpeakingRef.current = false;
      setIsSpeakingState(false);
      setStatus('idle');
    };
    // Set isSpeaking true BEFORE speak() so Stop button appears immediately
    isSpeakingRef.current = true;
    setIsSpeakingState(true);
    window.speechSynthesis.speak(utt);
    setStatus('responding');
  }, [settings, speechSettings]);

  const addEntry = useCallback((
    utterance: string, commandType: CommandType, response: string,
    success: boolean, audit?: VoiceAudit,
    extras?: {
      screenResponse?: string; spokenResponse?: string;
      agentId?: string; agentName?: string;
      usedContext?: boolean; isRegenerated?: boolean; continuedFrom?: string;
    }
  ) => {
    const entry: VoiceEntry = {
      id: uid(), utterance, commandType, response,
      timestamp: new Date().toISOString(), success,
      ...audit, ...extras,
    };
    setHistory(prev => [entry, ...prev.slice(0, 49)]);
    if (audit?.changedData || audit?.usedApi) {
      const atype = audit.usedApi ? 'jarvis-api' : 'jarvis-data-change';
      logActivity(atype, `[Jarvis] ${utterance.slice(0, 80)} → ${response.slice(0, 80)}`, 'jarvis', {
        commandType, success, changedData: audit.changedData, usedApi: audit.usedApi,
      });
    }
  }, []);

  const loadHistoryItem = useCallback((entry: VoiceEntry) => {
    const screen = entry.screenResponse ?? entry.response;
    const spoken = entry.spokenResponse
      || stripMarkdownForSpeech(screen).split(/\s+/).slice(0, 60).join(' ');
    const meta: ResponseMeta = {
      agentId: entry.agentId, agentName: entry.agentName,
      commandText: entry.utterance, timestamp: entry.timestamp,
      isHistory: true, isRegenerated: entry.isRegenerated,
    };
    const active: ActiveJarvisResponse = {
      id: entry.id, commandText: entry.utterance, commandType: entry.commandType,
      screenResponse: screen, spokenResponse: spoken,
      agentId: entry.agentId, agentName: entry.agentName,
      timestamp: entry.timestamp, source: 'history',
      changedData: entry.changedData, success: entry.success,
    };
    lastResponseRef.current = screen;
    setLastResponse(screen);
    lastSpokenRef.current = spoken;
    setLastSpokenResponse(spoken);
    responseMetaRef.current = meta;
    setResponseMeta(meta);
    setLoadedHistoryId(entry.id);
    setActiveResponse(active);
  }, [setActiveResponse]);

  const finishWithResponse = useCallback((
    utterance: string, commandType: CommandType, response: string,
    success: boolean, audit?: VoiceAudit, spokenOverride?: string
  ) => {
    // Use provided spoken override, then intelligence layer, then raw fallback
    const intelligenceSpoken = buildSpokenSummary(cleanRawText(response));
    const spoken = spokenOverride
      ?? (intelligenceSpoken || stripMarkdownForSpeech(response).split(/\s+/).slice(0, 60).join(' '));
    const active: ActiveJarvisResponse = {
      commandText: utterance, commandType,
      screenResponse: response, spokenResponse: spoken,
      timestamp: new Date().toISOString(), source: 'live',
      changedData: audit?.changedData, success,
    };
    lastResponseRef.current = response;
    setLastResponse(response);
    lastSpokenRef.current = spoken;
    setLastSpokenResponse(spoken);
    responseMetaRef.current = null;
    setResponseMeta(null);
    setLoadedHistoryId(null);
    setActiveResponse(active);
    addEntry(utterance, commandType, response, success, audit, {
      screenResponse: response, spokenResponse: spoken,
    });
    if (settings.autoRead && response) speakText(spoken);
    else setStatus('idle');
  }, [settings, speakText, addEntry, setActiveResponse]);

  // ── Main command handler ──
  const handleCommand = useCallback(async (utterance: string) => {
    // Check for confirmation reply first (stale-closure-safe via ref)
    if (pendingConfRef.current) {
      const isYes = /^(confirm|yes|do it|execute|proceed)$/i.test(utterance.trim());
      const isNo = /^(cancel|no|stop|abort|never mind)$/i.test(utterance.trim());
      if (isYes) {
        const conf = pendingConfRef.current;
        setPendingConf(null);
        conf.onConfirm();
        finishWithResponse(utterance, 'confirm-destructive', 'Done.', true, { changedData: true, requiredConfirmation: true });
        return;
      }
      if (isNo) {
        setPendingConf(null);
        finishWithResponse(utterance, 'confirm-destructive', 'Cancelled.', true, { requiredConfirmation: true });
        return;
      }
    }

    setStatus('processing');
    setTranscript('');
    const command = parseCommand(utterance);
    let response = '';
    const audit: VoiceAudit = {};

    try {
      switch (command.type) {

        // ── Day workflow ──
        case 'start-day':
          onOpenStartDay();
          response = 'Opening start day check-in.';
          break;

        case 'end-day':
          onOpenEndDay();
          response = 'Opening end of day review.';
          break;

        case 'generate-briefing':
          if (!todayLog?.dayStarted) {
            onOpenStartDay();
            response = 'Opening start day to generate your briefing.';
          } else if (todayLog?.briefing) {
            const sb = (todayLog.briefing.scoreboard ?? '').split('\n')[0];
            response = `Briefing already generated. ${sb ? 'Scoreboard: ' + sb + '.' : ''} Top 3: ${todayLog.briefing.top3 || 'none'}.`;
          } else {
            response = 'Day started but no briefing found. Try reopening start day.';
          }
          break;

        case 'add-top3-to-board': {
          const top3Text = todayLog?.briefing?.top3 ?? '';
          if (!top3Text.trim()) {
            response = 'No top 3 in today\'s briefing yet. Start your day first.';
            break;
          }
          const lines = top3Text.split('\n')
            .map(l => l.replace(/^[\d\.\-\*\s]+/, '').trim())
            .filter(Boolean)
            .slice(0, 3);
          if (lines.length === 0) { response = 'Could not parse top 3 from briefing.'; break; }
          lines.forEach(text => onAddTask('top3', text));
          response = `Added ${lines.length} task${lines.length > 1 ? 's' : ''} to your top 3: ${lines.join(' / ')}`;
          audit.changedData = true;
          break;
        }

        case 'open-today-log':
          router.push('/daily');
          response = 'Opening daily logs.';
          break;

        case 'reopen-today':
          if (!todayLog) {
            response = 'No log for today. Start your day first.';
          } else if (!todayLog.dayEnded) {
            response = 'Today\'s log is not ended yet — nothing to reopen.';
          } else {
            onReopenDay(todayLog.id);
            response = 'Day reopened. End Day is available again on the dashboard.';
            audit.changedData = true;
          }
          break;

        // ── Reading ──
        case 'read-briefing': {
          const b = todayLog?.briefing;
          if (b) {
            const sb = (b.scoreboard ?? '').split('\n')[0];
            response = `${sb ? 'Scoreboard: ' + sb + '. ' : ''}Top 3: ${b.top3 || 'none'}. Target: ${(b.endOfDayTarget || '').split('\n')[0] || 'not set'}.`;
          } else { response = 'No briefing for today. Start your day first.'; }
          break;
        }

        case 'read-top3': {
          const t3 = tasks.filter(t => t.section === 'top3' && !t.done);
          response = t3.length === 0 ? 'Top 3 is empty.' : t3.map((t, i) => `${i + 1}: ${t.text}`).join('. ');
          break;
        }

        case 'read-blockers': {
          const bl = tasks.filter(t => t.section === 'blockers');
          response = bl.length === 0 ? 'No blockers right now.' : 'Blockers: ' + bl.map(t => t.text).join('. ');
          break;
        }

        case 'show-tasks': {
          const t3all = tasks.filter(t => t.section === 'top3');
          const done = t3all.filter(t => t.done).length;
          const undone = t3all.filter(t => !t.done);
          if (t3all.length === 0) { response = 'No tasks in your top 3.'; break; }
          const lines = undone.length > 0
            ? undone.map((t, i) => `${i + 1}: ${t.text}`).join('. ')
            : 'All done!';
          response = `Top 3: ${done}/${t3all.length} complete. ${undone.length > 0 ? 'Remaining: ' + lines : 'All tasks done.'}`;
          break;
        }

        case 'show-unfinished': {
          const undone = tasks.filter(t => !t.done && t.section !== 'finished');
          if (undone.length === 0) { response = 'No unfinished tasks. You\'re clear.'; break; }
          const sections = Array.from(new Set(undone.map(t => t.section)));
          const summary = sections.map(s => {
            const sectionTasks = undone.filter(t => t.section === s);
            return `${s}: ${sectionTasks.length}`;
          }).join(', ');
          response = `${undone.length} unfinished tasks across ${sections.length} sections. ${summary}.`;
          break;
        }

        case 'show-tomorrow-top3': {
          const tomorrow = tasks.filter(t => t.dueDate === 'tomorrow' && !t.done);
          if (tomorrow.length === 0) { response = 'Nothing scheduled for tomorrow yet.'; break; }
          response = `Tomorrow (${tomorrow.length}): ` + tomorrow.slice(0, 5).map((t, i) => `${i + 1}: ${t.text}`).join('. ');
          break;
        }

        // ── Task operations ──
        case 'add-task':
          if (command.taskText) {
            onAddTask('top3', command.taskText);
            response = `Added to Top 3: ${command.taskText}`;
            audit.changedData = true;
          } else {
            response = 'Include the task name. Example: add task study ATI chapter 5.';
          }
          break;

        case 'mark-complete': {
          const undone = tasks.filter(t => !t.done);
          const matched = fuzzyMatchTask(command.taskText ?? utterance, undone);
          if (matched) {
            onToggleTask(matched.id);
            response = `Done: ${matched.text}`;
            audit.changedData = true;
          } else {
            response = command.taskText
              ? `Couldn't find a task matching "${command.taskText}". Try "show tasks" to see what's there.`
              : 'Include the task name. Example: mark ATI chapter done.';
          }
          break;
        }

        case 'move-unfinished-tomorrow': {
          const undoneCount = tasks.filter(t => !t.done && t.section !== 'finished').length;
          if (undoneCount === 0) { response = 'No unfinished tasks to move.'; break; }
          setPendingConf({
            description: `Move ${undoneCount} unfinished tasks to tomorrow?`,
            onConfirm: () => {
              onRolloverUnfinished();
              setLastResponse(`Moved ${undoneCount} tasks to tomorrow.`);
              addEntry(utterance, 'move-unfinished-tomorrow', `Moved ${undoneCount} tasks to tomorrow.`, true, { changedData: true, requiredConfirmation: true });
            },
          });
          response = `⚠ This will move ${undoneCount} unfinished tasks to tomorrow. Confirm to proceed.`;
          setLastResponse(response);
          addEntry(utterance, 'move-unfinished-tomorrow', response, true, { requiredConfirmation: true });
          setStatus('idle');
          return;
        }

        // ── Log operations ──
        case 'add-note': {
          if (!todayLog) { response = 'No log for today. Start your day first.'; break; }
          if (!command.noteText?.trim()) {
            response = 'Include the note. Example: add note to log finished ATI chapter 5.';
            break;
          }
          const existing = todayLog.notes ?? '';
          const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const newNotes = existing ? `${existing}\n[${timestamp}] ${command.noteText}` : `[${timestamp}] ${command.noteText}`;
          onUpdateLog(todayLog.id, { notes: newNotes });
          response = `Note added: ${command.noteText}`;
          audit.changedData = true;
          break;
        }

        case 'mark-today-important': {
          if (!todayLog) { response = 'No log for today. Start your day first.'; break; }
          onUpdateLog(todayLog.id, { isImportant: true });
          response = 'Today\'s log marked as important.';
          audit.changedData = true;
          break;
        }

        // ── Reformat last response ──
        case 'reformat-last': {
          const reformatTarget = command.reformatTarget;
          if (!reformatTarget) {
            response = 'Reformat command not recognized. Try: "give me the short version" or "turn that into a client reply".';
            break;
          }
          // Use active response ref first, fall back to plain-text localStorage key
          const textToReformat = activeResponseRef.current?.screenResponse || getLastAiResponse();
          if (!textToReformat.trim()) {
            response = 'No response to reformat yet. Ask Jarvis something first.';
            break;
          }
          setLastResponse(`Reformatting as ${REFORMAT_LABELS[reformatTarget]}…`);
          const reformatRes = await fetch('/api/agents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agentId: 'reformat', lastResponse: textToReformat, reformatTarget, responseStyle }),
          });
          const reformatFull = reformatRes.ok
            ? ((await reformatRes.json()).response as string ?? 'No response.')
            : 'Reformat failed. Check API connection.';
          const ttsReformat = stripMarkdownForSpeech(reformatFull).split(/\s+/).slice(0, 60).join(' ');
          const reformatActive: ActiveJarvisResponse = {
            commandText: `${utterance} (reformat: ${reformatTarget})`,
            commandType: 'reformat-last',
            screenResponse: reformatFull, spokenResponse: ttsReformat,
            agentId: activeResponseRef.current?.agentId,
            agentName: activeResponseRef.current?.agentName,
            timestamp: new Date().toISOString(), source: 'live',
            usedClaudeApi: true, success: reformatRes.ok,
          };
          lastResponseRef.current = reformatFull;
          setLastResponse(reformatFull);
          lastSpokenRef.current = ttsReformat;
          setLastSpokenResponse(ttsReformat);
          const newMeta = responseMetaRef.current ? { ...responseMetaRef.current, isHistory: false } : null;
          responseMetaRef.current = newMeta;
          setResponseMeta(newMeta);
          setLoadedHistoryId(null);
          setActiveResponse(reformatActive);
          addEntry(utterance, 'reformat-last', reformatFull, reformatRes.ok, { usedApi: true }, {
            screenResponse: reformatFull, spokenResponse: ttsReformat,
          });
          speakText(ttsReformat);
          return;
        }

        // ── Agent queries ──
        case 'what-next':
        case 'ask-agent': {
          const agentId = command.type === 'what-next' ? 'chief-of-staff' : command.agentId;
          const question = command.type === 'what-next'
            ? 'What single highest-leverage action should Roland do right now based on his current tasks, daily log state, and TEAS/job priorities?'
            : command.question;

          if (!agentId || !question) {
            response = "Couldn't identify agent or question. Try: ask the meta strategist about Acme.";
            break;
          }

          setLastResponse(`Asking ${AGENT_LABELS[agentId as AgentId] ?? agentId}…`);
          const ctx = buildVoiceContext();
          const res = await fetch('/api/agents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentId, question, warRoomContext: ctx,
              verifiedData: '', assumptions: '', unknowns: '',
              dataQuality: 'Limited', confidence: 'Medium',
              responseStyle,
            }),
          });

          const fullResponse = res.ok ? ((await res.json()).response as string ?? 'No response text.') : 'Agent unavailable. Check API connection.';

          if (res.ok) {
            saveToResponsesArchive(agentId as AgentId, question, fullResponse);
            saveLastAiResponse(fullResponse);
          }

          // Use spokenResponse (short, natural) for TTS; full response for screen
          const parsed = parseAgentResponse(fullResponse);
          const ttsText = parsed.hasStructure ? parsed.spokenResponse : stripMarkdownForSpeech(fullResponse).split(/\s+/).slice(0, 60).join(' ');
          const agentMeta: ResponseMeta = { agentId, agentName: AGENT_LABELS[agentId as AgentId] ?? agentId, commandText: question, timestamp: new Date().toISOString(), isHistory: false };
          const agentActive: ActiveJarvisResponse = {
            commandText: question, commandType: command.type,
            screenResponse: fullResponse, spokenResponse: ttsText,
            agentId, agentName: AGENT_LABELS[agentId as AgentId] ?? agentId,
            timestamp: agentMeta.timestamp!, source: 'live',
            usedClaudeApi: true, success: res.ok,
          };
          lastResponseRef.current = fullResponse;
          setLastResponse(fullResponse);
          lastSpokenRef.current = ttsText;
          setLastSpokenResponse(ttsText);
          responseMetaRef.current = agentMeta;
          setResponseMeta(agentMeta);
          setLoadedHistoryId(null);
          setActiveResponse(agentActive);
          addEntry(utterance, command.type, fullResponse, res.ok, { usedApi: true, changedData: res.ok }, {
            screenResponse: fullResponse, spokenResponse: ttsText,
            agentId, agentName: AGENT_LABELS[agentId as AgentId] ?? agentId,
            usedContext: true,
          });
          speakText(ttsText);
          return;
        }

        // ── Navigation ──
        case 'navigate':
          if (command.navPath) { router.push(command.navPath); response = 'Navigating.'; }
          else { response = 'Couldn\'t identify the page. Try: open jobs, open agents, open teas.'; }
          break;

        // ── Destructive (needs confirmation) ──
        case 'confirm-destructive': {
          const action = command.destructiveAction ?? 'unknown-action';
          const descriptions: Record<string, string> = {
            'delete-task': `Delete task: ${command.taskText ?? '(unnamed)'}?`,
            'delete-log': 'Delete today\'s log permanently?',
            'reset-data': 'Reset ALL War Room data? This cannot be undone.',
            'clear-history': 'Clear all voice command history?',
          };
          const desc = descriptions[action] ?? `Confirm destructive action: ${action}?`;
          const confirmActions: Record<string, () => void> = {
            'clear-history': () => {
              setHistory([]);
              localStorage.removeItem(HISTORY_KEY);
              setLastResponse('Command history cleared.');
            },
          };
          const confirmFn = confirmActions[action] ?? (() => setLastResponse('Action confirmed — no handler defined for this yet.'));
          setPendingConf({ description: desc, onConfirm: confirmFn });
          response = `⚠ ${desc} Say "confirm" or click Confirm to proceed.`;
          setLastResponse(response);
          addEntry(utterance, 'confirm-destructive', response, true, { requiredConfirmation: true });
          setStatus('idle');
          return;
        }

        // ── Response controls ──
        case 'replay-voice': {
          const spoken = lastSpokenRef.current || (lastResponseRef.current ? stripMarkdownForSpeech(lastResponseRef.current).split(/\s+/).slice(0, 60).join(' ') : '');
          if (!spoken.trim()) { response = 'No response to replay.'; break; }
          speakText(spoken);
          setStatus('responding');
          return;
        }

        case 'stop-speaking': {
          stopSpeaking();
          response = 'Stopped.';
          break;
        }

        case 'copy-last': {
          const copyText = lastResponseRef.current;
          if (!copyText.trim()) { response = 'Nothing to copy.'; break; }
          try {
            await navigator.clipboard.writeText(copyText);
            response = 'Copied to clipboard.';
            setCopyFeedback(true);
            setTimeout(() => setCopyFeedback(false), 2000);
          } catch {
            response = 'Clipboard blocked — use the copy button in the response panel.';
          }
          break;
        }

        case 'save-to-responses': {
          // Priority: activeResponseRef → localStorage active → history
          let saveActive = activeResponseRef.current;
          if (!saveActive?.screenResponse) {
            try {
              const stored = localStorage.getItem(ACTIVE_RESPONSE_KEY);
              if (stored) saveActive = JSON.parse(stored) as ActiveJarvisResponse;
            } catch {}
          }
          if (!saveActive?.screenResponse) {
            const latest = historyRef.current.find(h => h.screenResponse || h.response);
            if (latest) saveActive = {
              commandText: latest.utterance, commandType: latest.commandType,
              screenResponse: latest.screenResponse ?? latest.response,
              spokenResponse: latest.spokenResponse ?? '',
              agentId: latest.agentId, agentName: latest.agentName,
              timestamp: latest.timestamp, source: 'history',
            };
          }
          if (!saveActive?.screenResponse) {
            response = 'Nothing to save. Run a command first.';
            break;
          }
          saveEntryToArchive(
            saveActive.commandText,
            saveActive.screenResponse,
            { agentId: saveActive.agentId, agentName: saveActive.agentName, commandType: saveActive.commandType },
          );
          response = 'Saved to AI Responses.';
          audit.changedData = true;
          break;
        }

        case 'what-was-last': {
          // Priority: activeResponseRef → ACTIVE_RESPONSE_KEY → history
          let foundActive = activeResponseRef.current;
          if (!foundActive?.screenResponse) {
            try {
              const stored = localStorage.getItem(ACTIVE_RESPONSE_KEY);
              if (stored) foundActive = JSON.parse(stored) as ActiveJarvisResponse;
            } catch {}
          }
          if (!foundActive?.screenResponse) {
            const latest = historyRef.current.find(h => h.screenResponse || h.spokenResponse || h.response);
            if (latest) foundActive = {
              id: latest.id, commandText: latest.utterance, commandType: latest.commandType,
              screenResponse: latest.screenResponse ?? latest.response,
              spokenResponse: latest.spokenResponse ?? '',
              agentId: latest.agentId, agentName: latest.agentName,
              timestamp: latest.timestamp, source: 'history',
            };
          }
          if (!foundActive?.screenResponse) {
            response = 'No previous response found in history or memory.';
            break;
          }
          const foundScreen = foundActive.screenResponse;
          const foundSpoken = foundActive.spokenResponse || stripMarkdownForSpeech(foundScreen).split(/\s+/).slice(0, 60).join(' ');
          const foundMeta: ResponseMeta = {
            agentId: foundActive.agentId, agentName: foundActive.agentName,
            commandText: foundActive.commandText, timestamp: foundActive.timestamp,
            isHistory: true,
          };
          // Show original response in panel (not a meta label)
          lastResponseRef.current = foundScreen;
          setLastResponse(foundScreen);
          lastSpokenRef.current = foundSpoken;
          setLastSpokenResponse(foundSpoken);
          responseMetaRef.current = foundMeta;
          setResponseMeta(foundMeta);
          setLoadedHistoryId(foundActive.id ?? null);
          setActiveResponse({ ...foundActive, source: 'history' });
          // Record a brief history note (not overwriting display)
          const tsLabel = new Date(foundActive.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const histNote = foundActive.agentName
            ? `Loaded last response from ${foundActive.agentName} (${tsLabel}).`
            : `Loaded last Jarvis response (${tsLabel}).`;
          addEntry(utterance, 'what-was-last', histNote, true, {});
          if (settings.autoRead) speakText(foundSpoken);
          else setStatus('idle');
          return;
        }

        case 'open-last-response': {
          if (!lastResponseRef.current.trim() && !activeResponseRef.current?.screenResponse) { response = 'No previous response to open.'; break; }
          response = 'Last response loaded.';
          break;
        }

        case 'regenerate-last': {
          // Use activeResponseRef first, then fall back to historyRef scan
          const activeForRegen = activeResponseRef.current?.agentId ? activeResponseRef.current : null;
          const regenSource = activeForRegen ?? (() => {
            const e = historyRef.current.find(h => h.agentId && (h.commandType === 'ask-agent' || h.commandType === 'what-next') && !h.isRegenerated)
              ?? historyRef.current.find(h => h.agentId);
            return e ? { agentId: e.agentId!, agentName: e.agentName, commandText: e.utterance, screenResponse: e.screenResponse } : null;
          })();
          if (!regenSource?.agentId) {
            response = 'No previous agent response to regenerate. Ask an agent first.';
            break;
          }
          setLastResponse(`Regenerating ${regenSource.agentName ?? 'agent response'}…`);
          const regenCtx = buildVoiceContext();
          const regenRes = await fetch('/api/agents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentId: regenSource.agentId, question: regenSource.commandText,
              warRoomContext: regenCtx, verifiedData: '', assumptions: '', unknowns: '',
              dataQuality: 'Limited', confidence: 'Medium', responseStyle,
            }),
          });
          const regenFull = regenRes.ok
            ? ((await regenRes.json()).response as string ?? 'No response.')
            : 'Regenerate failed. Check API connection.';
          if (regenRes.ok) saveToResponsesArchive(regenSource.agentId as AgentId, regenSource.commandText, regenFull);
          const regenParsed = parseAgentResponse(regenFull);
          const regenTTS = regenParsed.hasStructure ? regenParsed.spokenResponse : stripMarkdownForSpeech(regenFull).split(/\s+/).slice(0, 60).join(' ');
          const regenMeta: ResponseMeta = { agentId: regenSource.agentId, agentName: regenSource.agentName, commandText: regenSource.commandText, timestamp: new Date().toISOString(), isHistory: false, isRegenerated: true };
          const regenActive: ActiveJarvisResponse = {
            commandText: regenSource.commandText, commandType: 'regenerate-last',
            screenResponse: regenFull, spokenResponse: regenTTS,
            agentId: regenSource.agentId, agentName: regenSource.agentName,
            timestamp: regenMeta.timestamp!, source: 'regenerated',
            usedClaudeApi: true, success: regenRes.ok,
          };
          lastResponseRef.current = regenFull;
          setLastResponse(regenFull);
          lastSpokenRef.current = regenTTS;
          setLastSpokenResponse(regenTTS);
          responseMetaRef.current = regenMeta;
          setResponseMeta(regenMeta);
          setLoadedHistoryId(null);
          setActiveResponse(regenActive);
          addEntry(utterance, 'regenerate-last', regenFull, regenRes.ok, { usedApi: true }, {
            screenResponse: regenFull, spokenResponse: regenTTS,
            agentId: regenSource.agentId, agentName: regenSource.agentName,
            usedContext: true, isRegenerated: true,
          });
          speakText(regenTTS);
          return;
        }

        case 'continue-last': {
          const activeForCont = activeResponseRef.current?.agentId && activeResponseRef.current.screenResponse ? activeResponseRef.current : null;
          const contSource = activeForCont ?? (() => {
            const e = historyRef.current.find(h => h.agentId && h.screenResponse);
            return e ? { agentId: e.agentId!, agentName: e.agentName, commandText: e.utterance, screenResponse: e.screenResponse!, id: e.id } : null;
          })();
          if (!contSource?.agentId || !contSource.screenResponse) {
            response = 'No previous agent response to continue. Ask an agent first.';
            break;
          }
          setLastResponse(`Continuing with ${contSource.agentName ?? 'agent'}…`);
          const continueCtx = buildVoiceContext();
          const continueQ = `Continue from where you left off — do not repeat what was already said.\n\nPrevious response:\n${contSource.screenResponse.slice(0, 1500)}\n\nContinue only. Add the next logical step or additional relevant information.`;
          const contRes = await fetch('/api/agents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentId: contSource.agentId, question: continueQ, warRoomContext: continueCtx,
              verifiedData: '', assumptions: '', unknowns: '',
              dataQuality: 'Limited', confidence: 'Medium', responseStyle,
            }),
          });
          const contFull = contRes.ok ? ((await contRes.json()).response as string ?? 'No response.') : 'Continue failed. Check API connection.';
          const contParsed = parseAgentResponse(contFull);
          const contTTS = contParsed.hasStructure ? contParsed.spokenResponse : stripMarkdownForSpeech(contFull).split(/\s+/).slice(0, 60).join(' ');
          const contMeta: ResponseMeta = { agentId: contSource.agentId, agentName: contSource.agentName, commandText: 'continue response', timestamp: new Date().toISOString(), isHistory: false };
          const contActive: ActiveJarvisResponse = {
            commandText: 'continue response', commandType: 'continue-last',
            screenResponse: contFull, spokenResponse: contTTS,
            agentId: contSource.agentId, agentName: contSource.agentName,
            timestamp: contMeta.timestamp!, source: 'continued',
            usedClaudeApi: true, success: contRes.ok,
          };
          lastResponseRef.current = contFull;
          setLastResponse(contFull);
          lastSpokenRef.current = contTTS;
          setLastSpokenResponse(contTTS);
          responseMetaRef.current = contMeta;
          setResponseMeta(contMeta);
          setLoadedHistoryId(null);
          setActiveResponse(contActive);
          addEntry(utterance, 'continue-last', contFull, contRes.ok, { usedApi: true }, {
            screenResponse: contFull, spokenResponse: contTTS,
            agentId: contSource.agentId, agentName: contSource.agentName,
            usedContext: true, continuedFrom: (contSource as { id?: string }).id,
          });
          speakText(contTTS);
          return;
        }

        case 'help':
          response = 'Commands: start my day, end my day, add task [name], mark [task] done, show tasks, move unfinished to tomorrow, ask meta strategist about Acme, open jobs, mark today important, add note to log [text]. Click "Capabilities" below for the full list.';
          break;

        // ── Memory loop commands ──
        case 'what-agent-last': {
          // Priority: activeResponseRef (if agent) → historyRef scan → AI responses archive
          const active = activeResponseRef.current;
          let foundEntry: ActiveJarvisResponse | null = active?.agentId ? { ...active } : null;
          if (!foundEntry) {
            const last = historyRef.current.find(h => h.agentId && (h.screenResponse || h.response));
            if (last) foundEntry = { id: last.id, commandText: last.utterance, commandType: last.commandType, screenResponse: last.screenResponse ?? last.response, spokenResponse: last.spokenResponse ?? '', agentId: last.agentId, agentName: last.agentName, timestamp: last.timestamp, source: 'history' };
          }
          if (!foundEntry) {
            try {
              const saved = JSON.parse(localStorage.getItem('war-room-responses-v1') ?? '[]') as Array<{agentId: string; agentName: string; question: string; response: string; createdAt: string}>;
              if (saved[0]) foundEntry = { commandText: saved[0].question, commandType: 'ask-agent', screenResponse: saved[0].response, spokenResponse: '', agentId: saved[0].agentId, agentName: saved[0].agentName, timestamp: saved[0].createdAt, source: 'history' };
            } catch {}
          }
          if (!foundEntry?.screenResponse) { response = 'No agent responses found. Ask an agent first.'; break; }
          const agScreen = foundEntry.screenResponse;
          const agSpoken = foundEntry.spokenResponse || stripMarkdownForSpeech(agScreen).split(/\s+/).slice(0, 60).join(' ');
          const agMeta: ResponseMeta = { agentId: foundEntry.agentId, agentName: foundEntry.agentName, commandText: foundEntry.commandText, timestamp: foundEntry.timestamp, isHistory: true };
          lastResponseRef.current = agScreen; setLastResponse(agScreen);
          lastSpokenRef.current = agSpoken; setLastSpokenResponse(agSpoken);
          responseMetaRef.current = agMeta; setResponseMeta(agMeta);
          setLoadedHistoryId(foundEntry.id ?? null);
          setActiveResponse({ ...foundEntry, source: 'history' });
          addEntry(utterance, 'what-agent-last', `Loaded last agent response from ${foundEntry.agentName ?? 'agent'}.`, true, {});
          if (settings.autoRead) speakText(agSpoken); else setStatus('idle');
          return;
        }

        case 'show-ai-action-items': {
          try {
            const saved = JSON.parse(localStorage.getItem('war-room-responses-v1') ?? '[]') as Array<{
              agentName: string; status: string;
              actionItems?: Array<{ text: string; done: boolean; category?: string }>;
            }>;
            const open = saved.filter(r => r.status !== 'Archived')
              .flatMap(r => (r.actionItems ?? []).filter(a => !a.done).map(a => ({ agent: r.agentName, text: a.text, cat: a.category ?? 'General' })));
            if (open.length === 0) {
              response = 'Readout: No open AI action items.\nMove: Ask an agent and add action items from the AI Responses page.\nNext: Open AI Responses to review saved responses.';
              break;
            }
            const byAgent = open.reduce((acc, i) => { (acc[i.agent] = acc[i.agent] ?? []).push(`${i.cat}: ${i.text}`); return acc; }, {} as Record<string, string[]>);
            const lines = [`Readout: ${open.length} open AI action item${open.length === 1 ? '' : 's'}.`];
            Object.entries(byAgent).slice(0, 4).forEach(([agent, items]) => lines.push(`${agent}: ${items.slice(0, 3).join('. ')}`));
            lines.push('Move: Open AI Responses to mark items complete.');
            response = lines.join('\n');
          } catch { response = 'Could not read AI action items.'; }
          break;
        }

        case 'show-ignored': {
          try {
            const insights = buildDailyInsights();
            const ignored = insights.filter(i => i.type === 'ignored-project');
            const stale = insights.filter(i => i.type === 'stale-task');
            if (ignored.length === 0 && stale.length === 0) { response = 'No repeated ignored items detected in recent logs. Keep your end-of-day reviews current to track patterns.'; break; }
            const lines: string[] = [];
            if (ignored.length > 0) lines.push(`Readout: ${ignored.map(i => i.message).join(' ')}`);
            if (stale.length > 0) lines.push(`Watch: ${stale.map(i => i.message).join(' ')}`);
            lines.push('Move: Decide today — schedule it, drop it, or delegate it. Stop rolling it over.');
            response = lines.join('\n');
          } catch { response = 'Could not analyze ignored items.'; }
          break;
        }

        case 'show-pushed': {
          try {
            const insights = buildDailyInsights();
            const pushed = insights.filter(i => i.type === 'stale-task');
            const summary = buildLast3LogsSummary();
            if (pushed.length === 0 && !summary) { response = 'No repeated task rollovers detected. Good discipline.'; break; }
            const lines: string[] = [];
            if (pushed.length > 0) { lines.push(`Readout: ${pushed.length} task${pushed.length === 1 ? '' : 's'} repeatedly pushed.`); pushed.forEach(p => lines.push(p.message)); }
            if (summary) lines.push(`\n${summary}`);
            lines.push('Move: Address the root cause — time, clarity, or motivation. Not another rollover.');
            response = lines.join('\n');
          } catch { response = 'Could not analyze task history.'; }
          break;
        }

        case 'show-decided': {
          const topic = command.question?.trim() ?? '';
          try {
            const saved = JSON.parse(localStorage.getItem('war-room-responses-v1') ?? '[]') as Array<{agentName: string; question: string; response: string; createdAt: string; status: string}>;
            const lower = topic.toLowerCase();
            const matches = (topic
              ? saved.filter(r => r.question.toLowerCase().includes(lower) || r.response.toLowerCase().includes(lower))
              : saved
            ).slice(0, 3);
            if (matches.length === 0) { response = topic ? `No saved decisions about "${topic}" in AI Responses. Save agent responses to build this memory.` : 'No saved AI responses found. Decisions are logged when you save responses.'; break; }
            const lines = [`Readout: ${matches.length} saved response${matches.length === 1 ? '' : 's'}${topic ? ` matching "${topic}"` : ''}.`];
            matches.forEach((r, i) => lines.push(`${i + 1}. [${r.agentName}] "${r.question.slice(0, 60)}" — ${r.response.slice(0, 150)}…`));
            lines.push('Move: Open AI Responses for full context.');
            response = lines.join('\n');
          } catch { response = 'Could not search decision history.'; }
          break;
        }

        case 'show-failed-commands': {
          const failed = historyRef.current.filter(h => !h.success);
          if (failed.length === 0) {
            response = 'No failed commands in history.';
            break;
          }
          const lines = failed.slice(0, 5).map((h, i) => `${i + 1}. "${h.utterance.slice(0, 50)}" — ${h.commandType}`);
          response = `${failed.length} failed command${failed.length === 1 ? '' : 's'} in history.\n\nMove: Filter history to "failed" to see them all.\n\n${lines.join('\n')}`;
          break;
        }

        case 'open-rio-agency': {
          router.push('/rio');
          response = 'Opening RIO Agency.';
          break;
        }

        case 'add-prospect': {
          router.push('/rio');
          response = 'Opening RIO Agency — use the Prospects tab to add a new prospect, or Lead Intake to paste and qualify a lead.';
          break;
        }

        case 'what-prospects-to-contact': {
          try {
            const ready   = getOutreachReady();
            const due     = getFollowUpsDue();
            const session = getLatestSearchSession();
            const parts: string[] = [];
            if (ready.length > 0)
              parts.push(`${ready.length} outreach-ready: ${ready.slice(0, 4).map(p => `${p.businessName} (${p.serviceFit})`).join(', ')}.`);
            if (due.length > 0)
              parts.push(`${due.length} follow-up${due.length > 1 ? 's' : ''} due: ${due.slice(0, 3).map(p => `${p.businessName} — due ${p.nextFollowUp}`).join(', ')}.`);
            if (parts.length === 0 && session && session.results.length > 0) {
              const unimported = session.results.filter(r => !session.importedResultIds.includes(r.id));
              const highQ = unimported.filter(r => r.leadQuality === 'high');
              parts.push(`No prospects at outreach stage yet.`);
              parts.push(`Latest search "${session.query}" has ${session.results.length} results — ${highQ.length} high quality, ${unimported.length} not yet imported.`);
              parts.push(`Next: import top results in /rio → Local Search, run website/IG research, then move them to Outreach Ready.`);
            }
            if (parts.length === 0) {
              response = 'No prospects or search results to act on. Run a Local Search in /rio first, or add prospects manually.';
              break;
            }
            parts.push('Open /rio to take action.');
            response = parts.join(' ');
          } catch { response = 'Could not read prospect data.'; }
          break;
        }

        case 'follow-ups-due': {
          try {
            const due = getFollowUpsDue();
            if (due.length === 0) { response = 'No follow-ups due today. All clear on the prospect follow-up front.'; break; }
            const list = due.slice(0, 6).map((p, i) => `${i + 1}. ${p.businessName} (${p.status}) — due ${p.nextFollowUp}`).join('\n');
            response = `${due.length} follow-up${due.length > 1 ? 's' : ''} due:\n\n${list}\n\nOpen /rio → Prospects to action these.`;
          } catch { response = 'Could not read follow-up data.'; }
          break;
        }

        case 'show-hot-prospects': {
          try {
            const hot = getHotProspects();
            if (hot.length === 0) { response = 'No high-priority prospects right now. Go to /rio to add prospects or bump priority.'; break; }
            const list = hot.slice(0, 6).map((p, i) =>
              `${i + 1}. ${p.businessName} — ${p.serviceFit} | ${p.status}${p.painPoint ? ` | ${p.painPoint.slice(0, 60)}` : ''}`
            ).join('\n');
            response = `${hot.length} hot prospect${hot.length > 1 ? 's' : ''}:\n\n${list}`;
          } catch { response = 'Could not read prospect data.'; }
          break;
        }

        case 'show-outreach-ready': {
          try {
            const ready = getOutreachReady();
            if (ready.length === 0) {
              response = 'No prospects at Outreach Ready status. Open /rio → Prospects to update statuses.';
              break;
            }
            const list = ready.slice(0, 6).map((p, i) =>
              `${i + 1}. ${p.businessName} — ${p.serviceFit}${p.painPoint ? ` | ${p.painPoint.slice(0, 60)}` : ''}`
            ).join('\n');
            response = `${ready.length} prospect${ready.length > 1 ? 's' : ''} ready for outreach:\n\n${list}\n\nOpen /rio → Outreach Queue to take action.`;
          } catch { response = 'Could not read prospect data.'; }
          break;
        }

        case 'show-local-opportunities': {
          try {
            const opps = getOpportunities();
            if (opps.length === 0) {
              response = 'No opportunities tracked. Open /rio → Opportunities to add some.';
              break;
            }
            const active = opps.filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status));
            const hot = active.filter(o => o.urgency === 'hot');
            const parts: string[] = [];
            parts.push(`${opps.length} total opportunities | ${active.length} active | ${hot.length} hot.`);
            if (hot.length > 0) parts.push(`Hot: ${hot.slice(0, 4).map(o => `${o.business} — ${o.serviceNeeded}`).join(', ')}.`);
            const ready = active.filter(o => o.status === 'Outreach Ready' || o.status === 'Qualified');
            if (ready.length > 0) parts.push(`Ready to contact: ${ready.slice(0, 4).map(o => o.business).join(', ')}.`);
            parts.push('Open /rio → Opportunities to manage the board.');
            response = parts.join(' ');
          } catch { response = 'Could not read opportunities data.'; }
          break;
        }

        case 'build-search-brief': {
          router.push('/rio');
          response = 'Opening RIO Agency — go to the Search Brief tab to build your local prospecting checklist.';
          break;
        }

        case 'open-local-search': {
          router.push('/rio');
          response = 'Opening RIO Agency — go to the Local Search tab to run a live Google Places search.';
          break;
        }

        case 'show-latest-search': {
          try {
            const session = getLatestSearchSession();
            if (!session) {
              response = 'No saved local search session yet. Run a Local Search in /rio → Local Search and the session saves automatically.';
              break;
            }
            const total    = session.results.length;
            const highQ    = session.results.filter(r => r.leadQuality === 'high');
            const medQ     = session.results.filter(r => r.leadQuality === 'medium');
            const imported = session.importedResultIds.length;
            const unimportedHigh = highQ.filter(r => !session.importedResultIds.includes(r.id));
            const topNames = unimportedHigh.slice(0, 4).map(r =>
              `${r.businessName}${r.rating ? ` (★${r.rating}, ${r.reviewCount} reviews)` : ''}`
            );
            const parts: string[] = [
              `Latest search: "${session.query}" — ${new Date(session.timestamp).toLocaleDateString()}.`,
              `Results: ${total} total | ${highQ.length} high quality | ${medQ.length} medium | ${imported} imported.`,
            ];
            if (unimportedHigh.length > 0)
              parts.push(`Top unimported leads:\n${topNames.map(n => `• ${n}`).join('\n')}`);
            parts.push(`Move: Review top results in /rio → Local Search. Import strongest 1–3 as Prospects, create Research Tasks for the rest.`);
            parts.push(`Watch: Google data only — Instagram/content quality unknown until you research manually.`);
            response = parts.join('\n\n');
          } catch { response = 'Could not load search sessions.'; }
          break;
        }

        case 'show-search-high-quality': {
          try {
            const session  = getLatestSearchSession();
            const ready    = getOutreachReady();
            const opps     = getOpportunities().filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status) && o.urgency === 'hot');
            const parts: string[] = [];

            if (ready.length > 0)
              parts.push(`Prospects ready for outreach (${ready.length}): ${ready.slice(0, 4).map(p => `${p.businessName} — ${p.serviceFit}`).join(', ')}.`);

            if (opps.length > 0)
              parts.push(`Hot opportunities (${opps.length}): ${opps.slice(0, 4).map(o => `${o.business} — ${o.serviceNeeded}`).join(', ')}.`);

            if (session && session.results.length > 0) {
              const unimported = session.results.filter(r => !session.importedResultIds.includes(r.id));
              const highQ = unimported.filter(r => r.leadQuality === 'high');
              const medQ  = unimported.filter(r => r.leadQuality === 'medium');
              if (highQ.length > 0) {
                const list = highQ.slice(0, 5).map(r =>
                  `• ${r.businessName}${r.rating ? ` ★${r.rating} (${r.reviewCount} reviews)` : ''} — Research needed: Instagram/content quality unknown.`
                ).join('\n');
                parts.push(`High-quality search results not yet imported (${highQ.length}):\n${list}`);
              }
              if (medQ.length > 0 && highQ.length < 3)
                parts.push(`Medium quality also available (${medQ.length}): ${medQ.slice(0, 3).map(r => r.businessName).join(', ')}.`);
            }

            if (parts.length === 0)
              response = 'No high-quality leads found anywhere. Run a Local Search in /rio → Local Search or add prospects manually.';
            else
              response = parts.join('\n\n');
          } catch { response = 'Could not read lead data.'; }
          break;
        }

        case 'what-leads-to-contact-today': {
          try {
            const ready   = getOutreachReady();
            const due     = getFollowUpsDue();
            const hot     = getHotProspects();
            const opps    = getOpportunities().filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status) && o.urgency === 'hot');
            const session = getLatestSearchSession();
            const parts: string[] = [];

            if (ready.length > 0) {
              parts.push(`1. Outreach Ready (${ready.length}) — contact now:\n${ready.slice(0, 4).map(p => `   • ${p.businessName} — ${p.serviceFit}`).join('\n')}`);
            }
            if (due.length > 0) {
              parts.push(`2. Follow-ups Due (${due.length}):\n${due.slice(0, 3).map(p => `   • ${p.businessName} — due ${p.nextFollowUp}`).join('\n')}`);
            }
            if (opps.length > 0) {
              parts.push(`3. Hot Opportunities (${opps.length}):\n${opps.slice(0, 3).map(o => `   • ${o.business} — ${o.serviceNeeded}`).join('\n')}`);
            }
            if (hot.length > 0 && ready.length === 0) {
              parts.push(`4. High-priority prospects not yet at outreach (${hot.length}): ${hot.slice(0, 3).map(p => p.businessName).join(', ')}. Update status in /rio.`);
            }

            if (session && session.results.length > 0) {
              const unimported = session.results.filter(r => !session.importedResultIds.includes(r.id));
              const highQ = unimported.filter(r => r.leadQuality === 'high');
              if (highQ.length > 0) {
                const label = parts.length === 0 ? '1.' : `${parts.length + 1}.`;
                parts.push(`${label} Unimported search leads — research before outreach (${highQ.length}):\n${highQ.slice(0, 4).map(r => `   • ${r.businessName}${r.rating ? ` ★${r.rating}` : ''} — check IG/website, then import`).join('\n')}`);
              }
            }

            if (parts.length === 0) {
              response = 'Nothing actionable yet. Run a Local Search in /rio → Local Search, add prospects, or update existing prospect statuses to Outreach Ready.';
              break;
            }
            response = `Today's lead priorities:\n\n${parts.join('\n\n')}`;
          } catch { response = 'Could not read lead data.'; }
          break;
        }

        case 'summarize-agency-pipeline': {
          try {
            const allProspects  = (() => { try { return JSON.parse(localStorage.getItem('war-room-prospects-v1') ?? '[]') as Prospect[]; } catch { return []; } })();
            const ready         = getOutreachReady();
            const due           = getFollowUpsDue();
            const won           = allProspects.filter(p => p.status === 'Won');
            const active        = allProspects.filter(p => !['Won', 'Lost', 'Not Fit'].includes(p.status));
            const opps          = getOpportunities();
            const activeOpps    = opps.filter(o => !['Won', 'Lost', 'Not Fit'].includes(o.status));
            const session       = getLatestSearchSession();
            const clients       = (() => { try { return JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{ brand: string; status: string }>; } catch { return []; } })();
            const activeClients = clients.filter(c => c.status === 'Active');
            const parts: string[] = [
              `Agency Pipeline — ${new Date().toLocaleDateString()}`,
              `Prospects: ${allProspects.length} total | ${active.length} active | ${ready.length} outreach-ready | ${due.length} follow-ups due | ${won.length} won`,
              `Opportunities: ${opps.length} total | ${activeOpps.length} active | ${activeOpps.filter(o => o.urgency === 'hot').length} hot`,
              `Clients: ${clients.length} total | ${activeClients.length} active`,
            ];
            if (ready.length > 0)
              parts.push(`Ready to contact: ${ready.slice(0, 4).map(p => p.businessName).join(', ')}.`);
            if (due.length > 0)
              parts.push(`Follow-ups due: ${due.slice(0, 3).map(p => `${p.businessName} (${p.nextFollowUp})`).join(', ')}.`);
            if (session)
              parts.push(`Latest search: "${session.query}" — ${session.results.length} results, ${session.results.filter(r => r.leadQuality === 'high').length} high-quality, ${session.importedResultIds.length} imported.`);
            if (won.length > 0)
              parts.push(`Won this pipeline: ${won.slice(0, 4).map(p => p.businessName).join(', ')}.`);
            response = parts.join('\n\n');
          } catch { response = 'Could not build pipeline summary.'; }
          break;
        }

        case 'show-prospects-no-followup': {
          try {
            const all = (() => { try { return JSON.parse(localStorage.getItem('war-room-prospects-v1') ?? '[]') as Prospect[]; } catch { return []; } })();
            const noAction = all.filter(p =>
              !['Won', 'Lost', 'Not Fit'].includes(p.status) && !p.nextFollowUp && p.status !== 'Outreach Ready'
            );
            if (noAction.length === 0) {
              response = 'All active prospects have a follow-up date set. Pipeline looks organized.';
              break;
            }
            const list = noAction.slice(0, 8).map((p, i) =>
              `${i + 1}. ${p.businessName} — ${p.status} | ${p.serviceFit}`
            ).join('\n');
            response = `${noAction.length} prospect${noAction.length > 1 ? 's' : ''} with no follow-up date:\n\n${list}\n\nOpen /rio → Prospects to set follow-up dates.`;
          } catch { response = 'Could not read prospects.'; }
          break;
        }

        case 'show-clients-from-rio': {
          try {
            const prospects = (() => { try { return JSON.parse(localStorage.getItem('war-room-prospects-v1') ?? '[]') as Prospect[]; } catch { return []; } })();
            const converted = prospects.filter(p => p.status === 'Won' && p.linkedClientId);
            const clients   = (() => { try { return JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{ id: string; brand: string; status: string }>; } catch { return []; } })();
            if (converted.length === 0) {
              response = 'No prospects have been converted to clients yet. Open a prospect in /rio and click "Convert to Client".';
              break;
            }
            const lines = converted.slice(0, 8).map(p => {
              const client = clients.find(c => c.id === p.linkedClientId);
              return `• ${p.businessName} → ${client ? `${client.brand} (${client.status})` : 'client created'}`;
            });
            response = `${converted.length} prospect${converted.length > 1 ? 's' : ''} converted to clients:\n\n${lines.join('\n')}`;
          } catch { response = 'Could not read conversion data.'; }
          break;
        }

        case 'what-rio-tasks-blocking': {
          try {
            const tasks = (() => { try { return JSON.parse(localStorage.getItem('war-room-v1') ?? '[]') as Array<{ text: string; done: boolean; section: string; dueDate: string; sourceLabel?: string }>; } catch { return []; } })();
            const rioTasks = tasks.filter(t =>
              !t.done && (t.section === 'clients' || t.section === 'ads') &&
              (t.dueDate === 'today' || t.dueDate === 'tomorrow')
            );
            const blocking = rioTasks.filter(t =>
              /research|follow.?up|outreach|contact|draft|send|call|proposal/i.test(t.text)
            );
            if (blocking.length === 0 && rioTasks.length === 0) {
              response = 'No active RIO/client tasks found. Add tasks from /rio → Prospects or Analytics Intake.';
              break;
            }
            const list = (blocking.length > 0 ? blocking : rioTasks).slice(0, 8).map((t, i) =>
              `${i + 1}. ${t.text}${t.sourceLabel ? ` [${t.sourceLabel}]` : ''}`
            ).join('\n');
            response = `${blocking.length > 0 ? blocking.length : rioTasks.length} revenue-adjacent task${blocking.length !== 1 ? 's' : ''} pending:\n\n${list}\n\nOpen Dashboard to action these.`;
          } catch { response = 'Could not read task data.'; }
          break;
        }

        case 'open-analytics-intake': {
          router.push('/intake');
          response = 'Opening Analytics Intake.';
          break;
        }

        case 'what-changed-ad-check': {
          try {
            const sessions = JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{
              id: string; clientName?: string; platform: string; parsedMetrics: Record<string, unknown>;
              diagnoses: Array<{ verdict: string; message: string }>; createdAt: string;
            }>;
            if (sessions.length === 0) { response = 'No analytics intake sessions found. Go to Intake and paste your ad data first.'; break; }
            const latest = sessions[sessions.length - 1];
            const m = latest.parsedMetrics as Record<string, number | string | null>;
            const verdict = latest.diagnoses?.[0]?.verdict ?? 'unknown';
            const msg = latest.diagnoses?.[0]?.message ?? '';
            const parts = [
              `Latest intake: ${latest.clientName ?? 'Unknown'} on ${latest.platform} (${new Date(latest.createdAt).toLocaleDateString()}).`,
              m.spend != null ? `Spend: $${(m.spend as number).toFixed(0)}.` : '',
              m.leads != null ? `Leads: ${m.leads}.` : '',
              m.costPerLead != null ? `CPL: $${(m.costPerLead as number).toFixed(2)}.` : '',
              `Verdict: ${verdict.replace(/-/g, ' ')}.`,
              msg,
            ].filter(Boolean);
            response = parts.join(' ');
          } catch { response = 'Could not read analytics intake data.'; }
          break;
        }

        case 'what-ad-tasks': {
          try {
            const sessions = JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{
              suggestedTasks: Array<{ text: string; done: boolean; priority: string }>; clientName?: string;
            }>;
            const pending = sessions.flatMap(s =>
              (s.suggestedTasks ?? []).filter(t => !t.done).map(t => `[${t.priority.toUpperCase()}] ${t.text} (${s.clientName ?? 'Unknown'})`)
            );
            if (pending.length === 0) { response = 'No pending ad tasks from intake sessions. Run an intake first.'; break; }
            response = `${pending.length} pending ad task${pending.length === 1 ? '' : 's'}:\n\n${pending.slice(0, 6).join('\n')}`;
          } catch { response = 'Could not read ad tasks from intake data.'; }
          break;
        }

        case 'generate-client-update': {
          try {
            const sessions = JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{
              clientName?: string; platform: string; clientUpdate?: string;
              parsedMetrics: Record<string, unknown>; diagnoses: Array<{ verdict: string; message: string }>; createdAt: string;
            }>;
            if (sessions.length === 0) { response = 'No intake sessions found. Run an intake first to generate a client update.'; break; }
            const latest = sessions[sessions.length - 1];
            if (latest.clientUpdate) {
              response = `Client update for ${latest.clientName ?? 'client'}:\n\n${latest.clientUpdate}`;
            } else {
              const m = latest.parsedMetrics as Record<string, number | string | null>;
              const verdict = latest.diagnoses?.[0]?.verdict ?? 'unknown';
              const spendPart = m.spend != null ? ` We spent $${(m.spend as number).toFixed(0)}` : '';
              const leadsPart = m.leads != null ? ` and generated ${m.leads} leads` : '';
              const cplPart = m.costPerLead != null ? ` at $${(m.costPerLead as number).toFixed(2)} per lead` : '';
              response = `Client update for ${latest.clientName ?? 'your client'}:\n\nWe reviewed the latest data from the ${latest.platform} campaign.${spendPart}${leadsPart}${cplPart}. Recommendation: ${verdict.replace(/-/g, ' ')}. Go to Intake for the full breakdown and AI-enhanced message.`;
            }
          } catch { response = 'Could not generate client update from intake data.'; }
          break;
        }

        case 'what-should-i-tell-client': {
          const clientQuery = (command.question ?? '').trim();
          try {
            const clients = JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{
              id: string; name: string; brand?: string; status: string; goal?: string;
              currentBlocker?: string; lastRecommendation?: string;
            }>;
            const sessions = JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{
              clientName?: string; clientId?: string; platform: string; clientUpdate?: string;
              parsedMetrics: Record<string, unknown>; diagnoses: Array<{ verdict: string; message: string }>;
            }>;
            const lower = clientQuery.toLowerCase();
            const matchedClient = clients.find(c =>
              (c.brand ?? '').toLowerCase().includes(lower) || c.name.toLowerCase().includes(lower)
            );
            const matchedSession = sessions.filter(s =>
              (s.clientName ?? '').toLowerCase().includes(lower) ||
              (matchedClient != null && s.clientId === matchedClient.id)
            ).pop();

            if (!matchedClient && !matchedSession) {
              response = clientQuery
                ? `No client or intake session found matching "${clientQuery}". Check /clients or run an intake first.`
                : 'Specify a client name. Example: "what should I tell Acme?"';
              break;
            }

            if (matchedSession?.clientUpdate) {
              response = `Tell ${matchedClient?.brand ?? matchedSession.clientName ?? clientQuery}:\n\n${matchedSession.clientUpdate}`;
            } else if (matchedSession) {
              const m = matchedSession.parsedMetrics as Record<string, number | string | null>;
              const verdict = matchedSession.diagnoses?.[0]?.verdict ?? 'reviewing';
              const spendStr = m.spend != null ? `$${(m.spend as number).toFixed(0)} spent` : '';
              const leadsStr = m.leads != null ? `${m.leads} leads` : '';
              response = `For ${matchedClient?.brand ?? matchedSession.clientName ?? clientQuery}: ${matchedSession.platform} campaign. ${[spendStr, leadsStr].filter(Boolean).join(', ')}. Verdict: ${verdict.replace(/-/g, ' ')}. Go to Intake to generate a full client message.`;
            } else if (matchedClient) {
              const rec = matchedClient.lastRecommendation ?? 'No intake data — run an analytics intake for this client first.';
              response = `For ${matchedClient.brand ?? matchedClient.name}: ${matchedClient.goal ? `Goal is ${matchedClient.goal}. ` : ''}${matchedClient.currentBlocker ? `Blocker: ${matchedClient.currentBlocker}. ` : ''}${rec}`;
            }
          } catch { response = 'Could not look up client data.'; }
          break;
        }

        case 'campaigns-need-review': {
          try {
            const ads = JSON.parse(localStorage.getItem('war-room-ads-v1') ?? '[]') as Array<{
              campaignName?: string; clientName?: string; recommendation?: string; dataQuality?: string; status?: string;
            }>;
            const sessions = JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{
              clientName?: string; diagnoses: Array<{ verdict: string; message: string }>;
            }>;
            const needReview = ads.filter(a =>
              !a.recommendation || a.recommendation === 'Needs more data' || a.dataQuality === 'low' || a.status === 'Active'
            );
            const pendingIntakes = sessions.filter(s => s.diagnoses?.[0]?.verdict === 'insufficient-data');
            const parts: string[] = [];
            if (needReview.length > 0) {
              parts.push(`${needReview.length} campaign${needReview.length === 1 ? '' : 's'} needing review: ${needReview.slice(0, 4).map(a => a.campaignName ?? a.clientName ?? 'Unknown').join(', ')}.`);
            }
            if (pendingIntakes.length > 0) {
              parts.push(`${pendingIntakes.length} intake session${pendingIntakes.length === 1 ? '' : 's'} with insufficient data.`);
            }
            if (parts.length === 0) { response = 'No campaigns flagged for review. All ad data looks current.'; break; }
            parts.push('Go to /ads or /intake to review.');
            response = parts.join(' ');
          } catch { response = 'Could not read campaign data.'; }
          break;
        }

        case 'show-all': {
          // Re-run the last read-only command with showAll:true
          const lastCmd = lastReadOnlyCmdRef.current;
          if (!lastCmd) {
            response = 'No previous command to expand. Run a command first, then say "show all" to see the full list.';
            break;
          }
          const fullResult = computeReadOnlyResponse(lastCmd.type, lastCmd.utterance, { showAll: true });
          if (fullResult !== null) {
            const intel = processResponse(fullResult, {
              commandType: lastCmd.type,
              style: responseStyle as IntelResponseStyle,
              showAll: true,
            });
            response = intel.displayText;
            finishWithResponse(utterance, 'show-all', response, true, {}, intel.spokenSummary);
            return;
          }
          response = 'Could not expand that command.';
          break;
        }

        case 'wake-ready': {
          // User spoke only a wake word — Jarvis is ready, waiting for a command
          const wakeReadyPhrases = [
            "Ready. Ask about tasks, Acme, calendar, RIO leads, knowledge, or today's plan.",
            "I'm here. What do you want me to handle?",
            "Listening. Tasks, calendar, ads, knowledge, or leads — what's the move?",
          ];
          const idx = Math.floor(Date.now() / 60000) % wakeReadyPhrases.length;
          response = wakeReadyPhrases[idx];
          break;
        }

        default: {
          // Try computeReadOnlyResponse for all read-only commands (ads, RIO, knowledge, etc.)
          // that aren't individually cased above
          const readOnlyResult = computeReadOnlyResponse(command.type, utterance);
          if (readOnlyResult !== null) {
            // Track for "show all" expansion
            lastReadOnlyCmdRef.current = { type: command.type, utterance };
            // Apply intelligence layer: clean labels, truncate, spoken summary
            const intel = processResponse(readOnlyResult, {
              commandType: command.type,
              style: responseStyle as IntelResponseStyle,
            });
            response = intel.displayText;
            finishWithResponse(utterance, command.type, response, true, audit, intel.spokenSummary);
            return;
          } else if (command.type !== 'unknown') {
            response = `Command recognized but no handler is wired for "${command.type}". Try running it from the relevant page or use a batch command.`;
          } else {
            // Entity-aware "not recognized" response
            const entities = command.detectedEntities ?? [];
            if (entities.includes('acme')) {
              response = 'I heard Acme. Try: "show Acme performance", "diagnose Acme", "compare creatives", or "compare ad sets".';
            } else if (entities.includes('knowledge')) {
              response = 'I heard knowledge. Try: "audit knowledge base", "show weak knowledge", "expert check knowledge", or "what knowledge is unsafe for jarvis".';
            } else if (entities.includes('leads') || entities.includes('prospects')) {
              response = 'I heard leads. Try: "rank RIO leads", "hot leads", "warm leads", "follow-ups due", or "outreach ready".';
            } else if (entities.includes('campaign') || entities.includes('ads')) {
              response = 'I heard campaign or ads. Try: "show Acme performance", "diagnose Acme", "compare creatives", or "summarize campaign performance".';
            } else if (entities.includes('calendar')) {
              response = 'I heard calendar. Try: "due today", "overdue", "tomorrow", "this week", or "open calendar".';
            } else if (entities.includes('teas')) {
              response = 'I heard TEAS. Try: "ask the TEAS coach what to study" or "open TEAS".';
            } else if (entities.includes('rio')) {
              response = 'I heard RIO. Try: "rank RIO leads", "hot leads", "follow-ups due", or "summarize agency pipeline".';
            } else {
              response = 'Command not recognized. Try: tasks, calendar, Acme, RIO leads, knowledge, or say "help" for the full list.';
            }
          }
          break;
        }
      }
    } catch (err) {
      console.error('[Jarvis]', err);
      response = 'Something went wrong processing that command.';
    }

    finishWithResponse(utterance, command.type, response, command.type !== 'unknown', audit);
  }, [tasks, todayLog, settings, responseStyle, router, onAddTask, onToggleTask, onOpenStartDay, onOpenEndDay, onRolloverUnfinished, onUpdateLog, onReopenDay, speakText, addEntry, finishWithResponse, setActiveResponse, stopSpeaking]);

  // ── Speech recognition ──
  const startListening = useCallback(() => {
    if (status !== 'idle') return;
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SR) { setSupported(false); return; }
    const recognition = new SR();
    recognition.continuous = false; recognition.interimResults = true; recognition.lang = 'en-US';
    let final = '';
    recognition.onresult = (e: IRecognitionEvent) => {
      let interim = '', f = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) f += r[0].transcript; else interim += r[0].transcript;
      }
      if (f) final = f;
      setTranscript(f || interim);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      if (final.trim()) {
        handleCommand(final.trim());
      } else {
        setStatus('idle');
        setTranscript('');
        setNoCaptureFeedback(true);
        setTimeout(() => setNoCaptureFeedback(false), 2500);
      }
    };
    recognition.onerror = (e: { error: string }) => {
      recognitionRef.current = null;
      setStatus(e.error === 'not-allowed' ? 'error' : 'idle');
      setTranscript('');
      if (e.error === 'not-allowed') setSupported(false);
    };
    recognitionRef.current = recognition;
    recognition.start();
    setStatus('listening');
    setTranscript('');
  }, [status, handleCommand]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop(); recognitionRef.current = null;
    setStatus('idle'); setTranscript('');
  }, []);

  const handleMicClick = useCallback(() => {
    if (status === 'listening') return stopListening();
    if (isSpeakingRef.current || status === 'responding') { stopSpeaking(); return; }
    if (status === 'idle') return startListening();
  }, [status, startListening, stopListening, stopSpeaking]);

  const handleBatchCommand = useCallback(async (lines: string[]) => {
    setStatus('processing');
    setTranscript(`Batch — ${lines.length} commands`);
    setBatchTagCount(lines.length);

    type BatchSectionType = { label: string; commandType: string; raw: string };
    const batchSections: BatchSectionType[] = [];
    const skipped: string[] = [];

    for (const line of lines) {
      const cmd = parseCommand(line);
      if (BATCH_DESTRUCTIVE.has(cmd.type)) {
        skipped.push(`${line} (data-changing — run individually)`);
        continue;
      }
      const result = computeReadOnlyResponse(cmd.type, line);
      if (result !== null) {
        const label = BATCH_COMMAND_LABELS[cmd.type] ?? line;
        batchSections.push({ label, commandType: cmd.type, raw: result });
      } else {
        skipped.push(`${line} (not supported in batch — run individually)`);
      }
    }

    const formatted = formatBatchResponse(batchSections, skipped, responseStyle as IntelResponseStyle);

    finishWithResponse(
      `Batch: ${lines.join(' | ')}`,
      'batch',
      formatted.displayText,
      batchSections.length > 0,
      { changedData: false },
      formatted.spokenSummary,
    );
  }, [finishWithResponse, responseStyle]);

  const doTextSubmit = () => {
    const t = textInput.trim();
    if (!t || status === 'processing') return;
    setTextInput('');
    setBatchTagCount(null);
    const commands = extractBatchCommands(t);
    if (commands.length >= 2) {
      handleBatchCommand(commands);
    } else {
      handleCommand(t);
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doTextSubmit();
  };

  const handleCapabilityClick = (utterance: string, prefill?: boolean) => {
    if (prefill) {
      setTextInput(utterance);
      setTimeout(() => textInputRef.current?.focus(), 50);
      return;
    }
    handleCommand(utterance);
  };

  useEffect(() => { return () => { recognitionRef.current?.abort(); window.speechSynthesis?.cancel(); speakingIdRef.current = null; }; }, []);

  if (!mounted) return null;

  // System status
  const top3Tasks = tasks.filter(t => t.section === 'top3');
  const top3Done = top3Tasks.filter(t => t.done).length;
  const blockerCount = tasks.filter(t => t.section === 'blockers').length;
  const unfinishedCount = tasks.filter(t => !t.done && t.section !== 'finished').length;
  const dayStatus = !todayLog?.dayStarted ? 'Not started' : todayLog?.dayEnded ? 'Reviewed' : 'Active';
  const dayStatusColor = !todayLog?.dayStarted ? 'text-slate-600' : todayLog?.dayEnded ? 'text-cyan-400' : 'text-green-400';

  const statusLabel: Record<VoiceStatus, string> = {
    idle: supported ? 'Tap orb to speak' : 'Use text input',
    listening: 'Listening…', processing: 'Processing…', responding: 'Speaking…', error: 'Mic access denied',
  };

  return (
    <div className="border border-cyan-900/30 bg-[#040b16] rounded-2xl overflow-hidden glow-module">

      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-2.5 border-b border-cyan-900/20 bg-[#030a13]">
        <div className="flex items-center gap-3">
          <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${status === 'listening' ? 'bg-cyan-400 animate-pulse' : (isSpeaking || status === 'responding') ? 'bg-purple-400 animate-pulse' : status === 'processing' ? 'bg-yellow-400 animate-pulse' : status === 'error' ? 'bg-red-500' : 'bg-cyan-600 animate-pulse'}`} />
          <span className="text-[10px] font-mono text-cyan-600/80 uppercase tracking-[0.2em]">Jarvis AI Command Center</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[9px] font-mono text-slate-700 uppercase tracking-widest hidden sm:block">{settings.jarvisMode ? '◈ Jarvis Mode' : 'Standard'}</span>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
            <span className="text-[9px] font-mono text-green-600">ONLINE</span>
          </div>
        </div>
      </div>

      {/* 3-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-cyan-900/20">

        {/* LEFT — Orb + status + settings */}
        <div className="flex flex-col items-center justify-center py-5 lg:py-10 px-6 gap-4 lg:gap-5">
          {/* Desktop: full orb. Mobile: compact orb */}
          <span className="hidden lg:contents"><Orb status={status} onClick={handleMicClick} /></span>
          <span className="lg:hidden"><Orb status={status} onClick={handleMicClick} compact /></span>
          <div className="text-center">
            <div className={`text-xs font-mono transition-colors ${isSpeaking ? 'text-purple-400' : status === 'listening' ? 'text-cyan-400' : status === 'processing' ? 'text-yellow-400' : status === 'error' ? 'text-red-400' : 'text-slate-600'}`}>
              {isSpeaking ? 'Speaking…' : statusLabel[status]}
            </div>
            {transcript && (
              <p className="text-xs text-cyan-300 font-mono mt-2 max-w-[200px] text-center leading-relaxed">&ldquo;{transcript}&rdquo;</p>
            )}
            {noCaptureFeedback && !transcript && status === 'idle' && (
              <p className="text-[10px] text-orange-500/70 font-mono mt-1.5">Nothing heard — tap again</p>
            )}
          </div>
          {/* Stop button — visible whenever TTS is active */}
          {isSpeaking && (
            <button
              onClick={stopSpeaking}
              className="px-4 py-2 rounded-lg border border-purple-900/50 bg-purple-500/10 text-[11px] font-mono text-purple-400 hover:text-purple-100 hover:bg-purple-500/20 hover:border-purple-700/60 transition-all"
            >
              ✕ Stop Speaking
            </button>
          )}
          <div className="flex flex-col gap-2.5 w-full max-w-[180px]">
            <Toggle on={settings.autoRead} onToggle={() => setSettings(s => ({ ...s, autoRead: !s.autoRead }))} label="Auto-read responses" />
            <Toggle on={settings.jarvisMode} onToggle={() => setSettings(s => ({ ...s, jarvisMode: !s.jarvisMode }))} label="Jarvis mode" />
          </div>

          {/* Response Style selector */}
          <div className="w-full max-w-[180px]">
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest mb-1.5">Response Style</div>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(STYLE_LABELS) as ResponseStyle[]).map(style => (
                <button
                  key={style}
                  onClick={() => handleStyleChange(style)}
                  className={`text-[9px] font-mono px-2 py-1 rounded border transition-all ${
                    responseStyle === style
                      ? 'text-cyan-300 border-cyan-700/60 bg-cyan-900/25'
                      : 'text-slate-600 border-slate-800/40 hover:text-slate-400 hover:border-slate-700/50'
                  }`}
                >
                  {STYLE_LABELS[style]}
                </button>
              ))}
            </div>
          </div>

          {/* Voice Settings */}
          <div className="w-full max-w-[180px]">
            <button onClick={() => setShowVoiceSettings(v => !v)} className="flex items-center justify-between w-full mb-1.5">
              <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">Voice Settings</div>
              <span className="text-[9px] text-slate-700">{showVoiceSettings ? '▾' : '▸'}</span>
            </button>
            {showVoiceSettings && (
              <div className="space-y-2.5">
                {availableVoices.length > 0 && (
                  <div>
                    <div className="text-[8px] font-mono text-slate-700 mb-1">Voice</div>
                    <select
                      value={speechSettings.voiceURI}
                      onChange={e => {
                        const v = availableVoices.find(vv => vv.voiceURI === e.target.value);
                        updateSpeechSettings({ voiceName: v?.name ?? '', voiceURI: e.target.value });
                      }}
                      className="w-full bg-slate-800/60 border border-slate-700/30 rounded text-[9px] text-slate-400 px-1.5 py-1 font-mono"
                    >
                      <option value="">Auto</option>
                      {availableVoices.map(v => (
                        <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                {([
                  { label: `Rate ${speechSettings.rate.toFixed(1)}×`, key: 'rate' as const, min: 0.5, max: 2.0, step: 0.1 },
                  { label: `Pitch ${speechSettings.pitch.toFixed(1)}`, key: 'pitch' as const, min: 0.5, max: 2.0, step: 0.1 },
                  { label: `Vol ${Math.round(speechSettings.volume * 100)}%`, key: 'volume' as const, min: 0.2, max: 1.0, step: 0.05 },
                ] as Array<{ label: string; key: keyof VoiceSpeechSettings; min: number; max: number; step: number }>).map(slider => (
                  <div key={slider.key}>
                    <div className="text-[8px] font-mono text-slate-700 mb-0.5">{slider.label}</div>
                    <input
                      type="range" min={slider.min} max={slider.max} step={slider.step}
                      value={speechSettings[slider.key] as number}
                      onChange={e => updateSpeechSettings({ [slider.key]: parseFloat(e.target.value) })}
                      className="w-full accent-cyan-600 h-1"
                    />
                  </div>
                ))}
                <button
                  onClick={() => speakText('War Room ready. Standing by.')}
                  className="w-full py-1 rounded border border-slate-700/40 text-[9px] font-mono text-slate-500 hover:text-slate-300 transition-colors"
                >
                  Test voice
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CENTER — Commands + Response area */}
        <div className="p-6 flex flex-col gap-5">

          {/* ── Floating stop bar — visible whenever speech is active ── */}
          {isSpeaking && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg"
              style={{ background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.35)' }}>
              <div className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse flex-shrink-0" />
              <span className="text-[10px] font-mono text-purple-400">Jarvis is speaking…</span>
              <button
                onClick={stopSpeaking}
                className="ml-auto px-3 py-1 rounded border border-purple-700/60 bg-purple-500/15 text-[10px] font-mono text-purple-300 hover:text-white hover:bg-purple-500/25 transition-colors"
              >
                ✕ Stop Speaking
              </button>
            </div>
          )}

          {/* Quick chips */}
          <div>
            <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest mb-2.5">Quick Commands</div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '▷ Start my day', utterance: 'start my day' },
                { label: '◈ My briefing', utterance: 'give me my briefing' },
                { label: '→ What\'s next?', utterance: 'what should I do next' },
                { label: '❶ Read top 3', utterance: 'read my top 3' },
                { label: '◎ Ask Meta', utterance: 'ask the meta strategist about Acme' },
                { label: '◻ End my day', utterance: 'end my day' },
              ].map(cmd => (
                <button key={cmd.utterance} onClick={() => handleCommand(cmd.utterance)} disabled={status === 'processing'}
                  className="px-2.5 py-1.5 rounded-lg border border-cyan-900/40 bg-cyan-500/5 text-[11px] text-cyan-500/80 hover:bg-cyan-500/15 hover:text-cyan-300 hover:border-cyan-700/60 transition-all disabled:opacity-40 font-mono">
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reformat chips */}
          <div>
            <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest mb-2">Reformat Last Response</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Short', utterance: 'give me the short version' },
                { label: 'Direct', utterance: 'make it more direct' },
                { label: 'Client reply', utterance: 'turn that into a client reply' },
                { label: 'Next move', utterance: 'give me the next move only' },
                { label: 'Media buyer', utterance: 'give me the media buyer readout' },
                { label: 'Less AI', utterance: 'make it sound less AI' },
              ].map(cmd => (
                <button key={cmd.utterance} onClick={() => handleCommand(cmd.utterance)} disabled={status === 'processing'}
                  className="px-2 py-1 rounded border border-orange-900/30 bg-orange-500/5 text-[10px] text-orange-600/80 hover:bg-orange-500/10 hover:text-orange-400 hover:border-orange-700/50 transition-all disabled:opacity-40 font-mono">
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>

          {/* Response / confirmation area */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-[3px] h-3 rounded-full bg-cyan-500/50 flex-shrink-0" />
              <div className="text-[10px] font-mono text-cyan-500/50 uppercase tracking-widest">Response</div>
            </div>
            <div className="bg-[#060c16] border border-cyan-900/25 rounded-xl p-4 min-h-[100px] max-h-[40vh] overflow-y-auto transition-all"
              style={{ borderColor: status === 'responding' ? 'rgba(168,85,247,0.3)' : status === 'listening' ? 'rgba(6,182,212,0.2)' : pendingConf ? 'rgba(234,179,8,0.3)' : undefined }}>
              {pendingConf ? (
                <div>
                  <p className="text-xs text-yellow-400 font-mono mb-3">⚠ {pendingConf.description}</p>
                  <p className="text-[10px] text-slate-600 mb-3 font-mono">Say &ldquo;confirm&rdquo; or click below:</p>
                  <div className="flex gap-2">
                    <button onClick={() => { pendingConf.onConfirm(); setPendingConf(null); }}
                      className="px-3 py-1.5 rounded border border-yellow-700/50 bg-yellow-500/10 text-xs text-yellow-400 hover:bg-yellow-500/20 transition-colors">
                      ✓ Confirm
                    </button>
                    <button onClick={() => { setPendingConf(null); setLastResponse('Cancelled.'); }}
                      className="px-3 py-1.5 rounded border border-slate-700/40 text-xs text-slate-500 hover:text-slate-300 transition-colors">
                      ✕ Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <AgentResponsePanel
                  response={lastResponse}
                  isProcessing={status === 'processing'}
                  supported={supported}
                />
              )}
            </div>
            {/* Response controls */}
            <ResponseControls
              hasResponse={!!lastResponse && !pendingConf}
              isSpeaking={isSpeaking}
              isAgentResponse={!!responseMeta?.agentId}
              isHistoryView={responseMeta?.isHistory ?? false}
              isRegenerated={responseMeta?.isRegenerated}
              agentName={responseMeta?.agentName}
              commandText={responseMeta?.commandText}
              timestamp={responseMeta?.timestamp}
              onReplay={() => {
                const spoken = lastSpokenResponse || activeResponseRef.current?.spokenResponse || stripMarkdownForSpeech(lastResponse).split(/\s+/).slice(0, 60).join(' ');
                if (spoken.trim()) speakText(spoken);
              }}
              onStop={stopSpeaking}
              onCopy={async () => {
                try { await navigator.clipboard.writeText(lastResponse); setCopyFeedback(true); setTimeout(() => setCopyFeedback(false), 2000); } catch {}
              }}
              onCopySpoken={async () => {
                const spoken = lastSpokenResponse || stripMarkdownForSpeech(lastResponse).split(/\s+/).slice(0, 60).join(' ');
                try { await navigator.clipboard.writeText(spoken); setCopyFeedback(true); setTimeout(() => setCopyFeedback(false), 2000); } catch {}
              }}
              onSave={() => {
                const active = activeResponseRef.current;
                if (active?.screenResponse) {
                  saveEntryToArchive(
                    active.commandText,
                    active.screenResponse,
                    { agentId: active.agentId, agentName: active.agentName, commandType: active.commandType },
                  );
                } else if (lastResponse) {
                  saveEntryToArchive(responseMeta?.commandText ?? 'Jarvis response', lastResponse,
                    { agentId: responseMeta?.agentId, agentName: responseMeta?.agentName });
                }
              }}
              onRegenerate={() => handleCommand('regenerate that')}
              onContinue={() => handleCommand('continue that')}
            />
            {copyFeedback && (
              <p className="text-[9px] font-mono text-green-500 mt-1">Copied!</p>
            )}
          </div>

          {/* Text input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest">
                {!supported ? 'Text Input (mic unavailable)' : 'Type Command'}
              </div>
              {batchTagCount !== null && (
                <span className="text-[9px] font-mono px-2 py-0.5 rounded border border-cyan-900/50 bg-cyan-900/20 text-cyan-500">
                  Batch: {batchTagCount} commands
                </span>
              )}
            </div>
            <form onSubmit={handleTextSubmit} className="flex gap-2 items-end">
              <textarea
                ref={textInputRef}
                data-jarvis-input
                value={textInput}
                onChange={e => setTextInput(e.target.value)}
                onKeyDown={e => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    doTextSubmit();
                  }
                }}
                rows={Math.min(Math.max(textInput.split('\n').length, 1), 5)}
                placeholder={status === 'error' ? 'Mic denied — type command here… (Cmd+Enter to submit)' : 'e.g. add task study Chapter 5… (paste multiple lines for batch)'}
                disabled={status === 'processing'}
                className="flex-1 bg-slate-800/40 border border-slate-700/30 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 outline-none focus:border-cyan-900/60 focus:bg-slate-800/60 transition-all disabled:opacity-50 font-mono resize-none leading-relaxed"
              />
              <button type="submit" disabled={!textInput.trim() || status === 'processing'}
                className="px-3 py-2 rounded-lg bg-cyan-900/30 border border-cyan-800/40 text-xs text-cyan-500 hover:bg-cyan-900/50 hover:text-cyan-300 transition-all disabled:opacity-40 flex-shrink-0">
                ↵
              </button>
            </form>
            <p className="text-[9px] font-mono text-slate-700 mt-1">Enter = newline · Cmd+Enter or ↵ = submit</p>
          </div>
        </div>

        {/* RIGHT — System status + history */}
        <div className="p-6 flex flex-col gap-5">
          {/* System status */}
          <div>
            <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest mb-3">System Status</div>
            <div className="space-y-2.5">
              {[
                { label: 'Top 3', value: `${top3Done}/${top3Tasks.length} done`, color: top3Done === top3Tasks.length && top3Tasks.length > 0 ? 'text-green-400' : 'text-slate-400' },
                { label: 'Unfinished', value: unfinishedCount > 0 ? `${unfinishedCount} tasks` : 'clear', color: unfinishedCount > 0 ? 'text-yellow-400' : 'text-slate-600' },
                { label: 'Blockers', value: blockerCount > 0 ? `${blockerCount} active` : 'clear', color: blockerCount > 0 ? 'text-red-400' : 'text-slate-600' },
                { label: 'Day', value: dayStatus, color: dayStatusColor },
                ...(todayLog?.checkIn ? [{ label: 'Energy', value: todayLog.checkIn.energyLevel, color: todayLog.checkIn.energyLevel === 'High' ? 'text-green-400' : todayLog.checkIn.energyLevel === 'Medium' ? 'text-yellow-400' : 'text-red-400' }] : []),
                { label: 'Mic', value: supported ? 'ready' : 'unavailable', color: supported ? 'text-green-600' : 'text-red-500' },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-600 font-mono">{label}</span>
                  <span className={`text-[11px] font-mono ${color}`}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800/40" />

          {/* Command history */}
          <div className="flex-1">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[10px] font-mono text-slate-700 uppercase tracking-widest">
                History {history.length > 0 && <span className="ml-1 text-slate-700">({history.length})</span>}
              </div>
              {history.length > 0 && (
                <button onClick={() => setPendingConf({ description: 'Clear all command history?', onConfirm: () => { setHistory([]); localStorage.removeItem(HISTORY_KEY); setLastResponse('History cleared.'); } })}
                  className="text-[9px] font-mono text-slate-700 hover:text-red-500 transition-colors">
                  clear
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-[11px] text-slate-700 italic font-mono">No commands yet.</p>
            ) : (
              <>
                {/* Filter tabs */}
                <div className="flex gap-1 mb-2">
                  {(['all', 'agent', 'actions', 'failed'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setHistoryFilter(f)}
                      className={`text-[8px] font-mono px-1.5 py-0.5 rounded border transition-colors ${
                        historyFilter === f
                          ? 'text-cyan-400 border-cyan-900/40 bg-cyan-900/20'
                          : 'text-slate-700 border-slate-800/30 hover:text-slate-500'
                      }`}
                    >{f}</button>
                  ))}
                </div>
                <div className="space-y-2">
                  {history.filter(entry => {
                    if (historyFilter === 'agent') return !!entry.agentId;
                    if (historyFilter === 'actions') return !!entry.changedData;
                    if (historyFilter === 'failed') return !entry.success;
                    return true;
                  }).slice(0, 10).map(entry => {
                    const isExpanded = expandedHistoryId === entry.id;
                    const isLoaded = loadedHistoryId === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className={`border rounded-lg overflow-hidden transition-all cursor-pointer select-none ${
                          isLoaded
                            ? 'border-cyan-700/50'
                            : isExpanded
                              ? 'border-cyan-900/40'
                              : 'border-slate-800/30 hover:border-slate-700/50'
                        }`}
                        style={{ background: isLoaded ? 'rgba(8,47,73,0.3)' : '#040c18' }}
                        onClick={() => loadHistoryItem(entry)}
                      >
                        {/* Header row */}
                        <div className="px-2.5 py-2">
                          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                            <span className={`text-[9px] ${entry.success ? 'text-green-600' : 'text-red-600'}`}>{entry.success ? '✓' : '✕'}</span>
                            <span className="text-[9px] font-mono text-slate-700 border border-slate-800/60 px-1 rounded">{entry.commandType}</span>
                            {entry.agentName && <span className="text-[8px] font-mono text-purple-700 border border-purple-900/30 px-1 rounded">{entry.agentName}</span>}
                            {entry.usedApi && !entry.agentName && <span className="text-[8px] font-mono text-purple-700 border border-purple-900/40 px-1 rounded">api</span>}
                            {entry.changedData && <span className="text-[8px] font-mono text-cyan-800 border border-cyan-900/30 px-1 rounded">data</span>}
                            {entry.isRegenerated && <span className="text-[8px] font-mono text-cyan-700 border border-cyan-900/30 px-1 rounded">regen</span>}
                            {isLoaded && <span className="text-[8px] font-mono text-cyan-600 border border-cyan-900/30 px-1 rounded">loaded</span>}
                            <div className="ml-auto">
                              <button
                                onClick={(e) => { e.stopPropagation(); setExpandedHistoryId(isExpanded ? null : entry.id); }}
                                className="text-[8px] font-mono text-slate-600 hover:text-slate-300 border border-slate-800/30 px-1 rounded transition-colors"
                              >{isExpanded ? '▴' : '▾'}</button>
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono truncate mb-1 pointer-events-none">{entry.utterance}</p>
                          {!isExpanded && (
                            <p className="text-[10px] text-slate-600 leading-relaxed line-clamp-2 pointer-events-none">
                              {entry.spokenResponse || entry.response}
                            </p>
                          )}
                        </div>
                        {/* Expanded detail */}
                        {isExpanded && (
                          <div
                            className="border-t border-slate-800/30 px-2.5 py-2.5 space-y-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="text-[9px] font-mono text-slate-700">{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                            {entry.spokenResponse && (
                              <div>
                                <div className="text-[8px] font-mono text-cyan-800 uppercase tracking-wider mb-1">Spoken</div>
                                <p className="text-[10px] text-slate-400 leading-relaxed">{entry.spokenResponse}</p>
                              </div>
                            )}
                            {(entry.screenResponse || entry.response) && (
                              <div>
                                <div className="text-[8px] font-mono text-slate-700 uppercase tracking-wider mb-1">Full Response</div>
                                <div className="max-h-40 overflow-y-auto">
                                  <AgentResponsePanel
                                    response={entry.screenResponse ?? entry.response}
                                    isProcessing={false}
                                    supported={true}
                                  />
                                </div>
                              </div>
                            )}
                            {/* Quick controls */}
                            <div className="flex flex-wrap gap-1 pt-1">
                              <button
                                onClick={() => speakText(entry.spokenResponse || stripMarkdownForSpeech(entry.screenResponse ?? entry.response).split(/\s+/).slice(0, 60).join(' '))}
                                className="px-1.5 py-0.5 rounded border border-cyan-900/30 text-[8px] font-mono text-cyan-700 hover:text-cyan-400 transition-colors"
                              >▶ Replay</button>
                              <button
                                onClick={async () => {
                                  try { await navigator.clipboard.writeText(entry.screenResponse ?? entry.response); setCopyFeedback(true); setTimeout(() => setCopyFeedback(false), 2000); } catch {}
                                }}
                                className="px-1.5 py-0.5 rounded border border-slate-800/30 text-[8px] font-mono text-slate-600 hover:text-slate-300 transition-colors"
                              >⎘ Copy</button>
                              <button
                                onClick={() => saveEntryToArchive(
                                  entry.utterance,
                                  entry.screenResponse ?? entry.response,
                                  { agentId: entry.agentId, agentName: entry.agentName, commandType: entry.commandType, createdAt: entry.timestamp }
                                )}
                                className="px-1.5 py-0.5 rounded border border-slate-800/30 text-[8px] font-mono text-slate-600 hover:text-green-400 transition-colors"
                              >★ Save</button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Capabilities section */}
      <div className="border-t border-cyan-900/20">
        <button
          onClick={() => setShowCapabilities(c => !c)}
          className="w-full flex items-center justify-between px-6 py-3 text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors hover:bg-slate-900/20"
        >
          <span className="uppercase tracking-widest">Command Capabilities</span>
          <span>{showCapabilities ? '▾' : '▸'}</span>
        </button>

        {showCapabilities && (
          <div className="px-6 pb-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 border-t border-slate-800/20">
            {CAPABILITY_GROUPS.map(group => (
              <div key={group.label}>
                <div className={`text-[10px] font-mono uppercase tracking-widest mb-2.5 ${group.color}`}>{group.label}</div>
                <div className="flex flex-col gap-1.5">
                  {group.commands.map(cmd => (
                    <button
                      key={cmd.utterance}
                      onClick={() => handleCapabilityClick(cmd.utterance, cmd.prefill)}
                      disabled={status === 'processing'}
                      className="text-left text-[10px] text-slate-500 hover:text-slate-200 font-mono transition-colors disabled:opacity-40 leading-relaxed"
                      title={cmd.prefill ? 'Pre-fills text input' : cmd.utterance}
                    >
                      {cmd.label}{cmd.prefill ? ' →' : ''}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
