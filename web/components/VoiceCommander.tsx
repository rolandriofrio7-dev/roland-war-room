'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */

// Web Speech API types (not in all TS DOM lib versions)
declare global {
  interface Window {
    SpeechRecognition: new () => ISpeechRecognition;
    webkitSpeechRecognition: new () => ISpeechRecognition;
  }
}
interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: ISpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface ISpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: { readonly transcript: string };
}
interface ISpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: ISpeechRecognitionResult };
}

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Task, Section } from '@/lib/types';
import type { DailyLog } from '@/lib/dailyTypes';
import type { VoiceStatus, VoiceSettings, VoiceEntry, CommandType } from '@/lib/voiceTypes';
import { Z } from '@/lib/zLayers';
import {
  parseCommand,
  fuzzyMatchTask,
  buildVoiceContext,
  AGENT_LABELS,
} from '@/lib/commandParser';

interface Props {
  tasks: Task[];
  onAddTask: (section: Section, text: string) => void;
  onToggleTask: (id: string) => void;
  todayLog: DailyLog | null;
  onOpenStartDay: () => void;
  onOpenEndDay: () => void;
}

const SETTINGS_KEY = 'war-room-voice-settings-v1';
const HISTORY_KEY = 'war-room-voice-v1';

const DEFAULT_SETTINGS: VoiceSettings = {
  voiceEnabled: true,
  autoRead: true,
  jarvisMode: false,
};

const STATUS_STYLES: Record<VoiceStatus, string> = {
  idle: 'bg-[#0a1020] border-slate-700/40 text-slate-500 hover:text-slate-200 hover:border-slate-500/60',
  listening: 'bg-cyan-500/10 border-cyan-500/60 text-cyan-300',
  processing: 'bg-slate-800/60 border-slate-600/40 text-slate-400',
  responding: 'bg-purple-500/10 border-purple-500/50 text-purple-300',
  error: 'bg-red-500/10 border-red-500/50 text-red-400',
};

const STATUS_LABEL: Record<VoiceStatus, string> = {
  idle: 'Tap to speak',
  listening: 'Listening…',
  processing: 'Processing…',
  responding: 'Speaking…',
  error: 'Mic unavailable',
};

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

function MicOffIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="1" y1="1" x2="23" y2="23" />
      <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
      <path d="M15 9.34V4a3 3 0 0 0-5.94-.6" />
      <path d="M17 16.95A7 7 0 0 1 5 10v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function Toggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      onClick={onToggle}
      className="flex items-center gap-1.5 group"
      title={label}
    >
      <div
        className={`w-7 h-4 rounded-full transition-all relative flex-shrink-0 ${
          on ? 'bg-cyan-500/70' : 'bg-slate-700/60'
        }`}
      >
        <div
          className={`absolute top-0.5 w-3 h-3 rounded-full transition-all ${
            on ? 'left-3.5 bg-cyan-100' : 'left-0.5 bg-slate-500'
          }`}
        />
      </div>
      <span className={`text-[10px] font-mono transition-colors ${on ? 'text-slate-400' : 'text-slate-600'}`}>
        {label}
      </span>
    </button>
  );
}

export default function VoiceCommander({
  tasks,
  onAddTask,
  onToggleTask,
  todayLog,
  onOpenStartDay,
  onOpenEndDay,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [lastResponse, setLastResponse] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<VoiceEntry[]>([]);
  const [textInput, setTextInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const recognitionRef = useRef<ISpeechRecognition | null>(null);
  const shouldAutoRestartRef = useRef(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    setSupported(!!SR);
    try {
      const s = localStorage.getItem(SETTINGS_KEY);
      if (s) setSettings(JSON.parse(s));
    } catch {}
    try {
      const h = localStorage.getItem(HISTORY_KEY);
      if (h) setHistory(JSON.parse(h));
    } catch {}
  }, []);

  useEffect(() => {
    if (mounted) localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings, mounted]);

  useEffect(() => {
    if (mounted) localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
  }, [history, mounted]);

  // Jarvis mode: auto-restart after responding
  useEffect(() => {
    if (!settings.jarvisMode || status !== 'idle' || !shouldAutoRestartRef.current || !expanded) return;
    shouldAutoRestartRef.current = false;
    const t = setTimeout(() => startListening(), 1400);
    return () => clearTimeout(t);
  });

  const speakText = useCallback(
    (text: string) => {
      if (!settings.autoRead) return;
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 1.1;
      utt.pitch = settings.jarvisMode ? 0.85 : 1.0;
      const voices = window.speechSynthesis.getVoices();
      const voice =
        voices.find((v) => v.name.includes('Google') && v.lang.startsWith('en')) ??
        voices.find((v) => v.lang.startsWith('en-US')) ??
        voices[0];
      if (voice) utt.voice = voice;
      utt.onend = () => {
        setStatus('idle');
        if (settings.jarvisMode) shouldAutoRestartRef.current = true;
      };
      utt.onerror = () => setStatus('idle');
      window.speechSynthesis.speak(utt);
      setStatus('responding');
    },
    [settings]
  );

  const addEntry = useCallback(
    (utterance: string, commandType: CommandType, response: string, success: boolean) => {
      const entry: VoiceEntry = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2),
        utterance,
        commandType,
        response,
        timestamp: new Date().toISOString(),
        success,
      };
      setHistory((prev) => [entry, ...prev.slice(0, 49)]);
    },
    []
  );

  const finishWithResponse = useCallback(
    (utterance: string, commandType: CommandType, response: string, success: boolean) => {
      setLastResponse(response);
      addEntry(utterance, commandType, response, success);
      if (settings.autoRead && response) {
        speakText(response);
      } else {
        setStatus('idle');
      }
    },
    [settings, speakText, addEntry]
  );

  const handleCommand = useCallback(
    async (utterance: string) => {
      setStatus('processing');
      setTranscript('');
      const command = parseCommand(utterance);
      let response = '';

      try {
        switch (command.type) {
          case 'start-day':
            onOpenStartDay();
            response = 'Opening start day.';
            break;

          case 'end-day':
            onOpenEndDay();
            response = 'Opening end of day review.';
            break;

          case 'read-briefing': {
            const b = todayLog?.briefing;
            if (b) {
              const sb = (b.scoreboard ?? '').split('\n')[0];
              const t3 = b.top3 ?? '';
              const target = (b.endOfDayTarget ?? '').split('\n')[0];
              response = `${sb ? 'Scoreboard: ' + sb + '. ' : ''}Top 3: ${t3 || 'none'}. ${target ? 'Target: ' + target + '.' : ''}`;
            } else {
              response = 'No briefing today. Start your day first.';
            }
            break;
          }

          case 'read-top3': {
            const top3 = tasks.filter((t) => t.section === 'top3' && !t.done);
            response =
              top3.length === 0
                ? 'Your top 3 is empty.'
                : top3.map((t, i) => `${i + 1}: ${t.text}`).join('. ');
            break;
          }

          case 'read-blockers': {
            const bl = tasks.filter((t) => t.section === 'blockers');
            response =
              bl.length === 0
                ? 'No active blockers.'
                : 'Blockers: ' + bl.map((t) => t.text).join('. ');
            break;
          }

          case 'what-next':
          case 'ask-agent': {
            const agentId =
              command.type === 'what-next' ? 'chief-of-staff' : command.agentId;
            const question =
              command.type === 'what-next'
                ? 'What single highest-leverage action should Roland do right now?'
                : command.question;

            if (!agentId || !question) {
              response = "Couldn't identify agent or question.";
              break;
            }

            setLastResponse(`Asking ${AGENT_LABELS[agentId as keyof typeof AGENT_LABELS] ?? agentId}…`);
            const ctx = buildVoiceContext();
            const res = await fetch('/api/agents', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                agentId,
                question,
                warRoomContext: ctx,
                verifiedData: '',
                assumptions: '',
                unknowns: '',
                dataQuality: 'Limited',
                confidence: 'Medium',
              }),
            });

            if (res.ok) {
              const data = await res.json();
              response = (data.response as string) ?? 'No response text returned.';
            } else {
              response = 'Agent unavailable. Check API connection.';
            }

            // For TTS, limit to ~80 words
            const ttsText = response.split(/\s+/).slice(0, 80).join(' ');
            setLastResponse(response);
            addEntry(utterance, command.type, response, res.ok);
            speakText(ttsText);
            return;
          }

          case 'add-task':
            if (command.taskText) {
              onAddTask('top3', command.taskText);
              response = `Added: ${command.taskText}`;
            } else {
              response = "Didn't catch the task text.";
            }
            break;

          case 'mark-complete': {
            const undone = tasks.filter((t) => !t.done);
            const matched = fuzzyMatchTask(command.taskText ?? utterance, undone);
            if (matched) {
              onToggleTask(matched.id);
              response = `Done: ${matched.text}`;
            } else {
              response = "Couldn't find a matching task.";
            }
            break;
          }

          case 'navigate':
            if (command.navPath) {
              router.push(command.navPath);
              response = 'Navigating.';
            } else {
              response = "Couldn't identify the page.";
            }
            break;

          case 'help':
            response =
              'Say: start my day, end my day, read my top 3, what should I do next, ask the meta strategist about Acme, add task, mark done, or go to jobs.';
            break;

          default:
            response = "Didn't catch that. Say help for commands.";
        }
      } catch (err) {
        console.error('[VoiceCommander]', err);
        response = 'Something went wrong.';
      }

      finishWithResponse(utterance, command.type, response, command.type !== 'unknown');
    },
    [tasks, todayLog, settings, router, onAddTask, onToggleTask, onOpenStartDay, onOpenEndDay, speakText, addEntry, finishWithResponse]
  );

  const startListening = useCallback(() => {
    if (status !== 'idle') return;
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SR) { setSupported(false); return; }

    const recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let final = '';

    recognition.onresult = (e: ISpeechRecognitionEvent) => {
      let interim = '';
      let f = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) f += r[0].transcript;
        else interim += r[0].transcript;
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
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setStatus('idle');
    setTranscript('');
  }, []);

  const handleMicClick = useCallback(() => {
    if (status === 'listening') return stopListening();
    if (status === 'responding') { window.speechSynthesis.cancel(); setStatus('idle'); return; }
    if (status === 'idle') return startListening();
  }, [status, startListening, stopListening]);

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = textInput.trim();
    if (!t || status === 'processing') return;
    setTextInput('');
    handleCommand(t);
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  if (!mounted) return null;

  const recentHistory = history.slice(0, 3);

  return (
    <>
      {/* Panel */}
      {expanded && (
        <div className="fixed bottom-24 right-6 w-[300px] bg-[#060e1c] border border-slate-700/50 rounded-2xl shadow-2xl shadow-black/70 overflow-hidden flex flex-col" style={{ zIndex: Z.floating }}>
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/60">
            <div className="flex items-center gap-2">
              <div
                className={`w-1.5 h-1.5 rounded-full flex-shrink-0 transition-colors ${
                  status === 'listening'
                    ? 'bg-cyan-400 animate-pulse'
                    : status === 'responding'
                    ? 'bg-purple-400 animate-pulse'
                    : status === 'processing'
                    ? 'bg-yellow-400 animate-pulse'
                    : status === 'error'
                    ? 'bg-red-400'
                    : 'bg-slate-600'
                }`}
              />
              <span className="text-xs font-semibold text-slate-200">
                {settings.jarvisMode ? 'Jarvis' : 'Voice'}
              </span>
              <span className="text-[10px] font-mono text-slate-600">{STATUS_LABEL[status]}</span>
            </div>
            <button
              onClick={() => setExpanded(false)}
              className="text-slate-600 hover:text-slate-400 text-sm leading-none p-1"
            >
              ×
            </button>
          </div>

          {/* Transcript / response area */}
          <div className="px-4 py-3 min-h-[64px]">
            {status === 'listening' && (
              <p className="text-xs text-cyan-300 font-mono leading-relaxed">
                {transcript || <span className="text-slate-600 italic">Say a command…</span>}
              </p>
            )}
            {status === 'processing' && (
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span className="w-3 h-3 border border-slate-500 border-t-transparent rounded-full animate-spin flex-shrink-0" />
                Processing…
              </div>
            )}
            {(status === 'responding' || status === 'idle') && lastResponse && (
              <p className="text-xs text-slate-300 leading-relaxed">{lastResponse}</p>
            )}
            {status === 'idle' && !lastResponse && (
              <p className="text-xs text-slate-700 italic font-mono">
                {supported ? 'Tap the mic or type a command.' : 'Mic unavailable — use text input.'}
              </p>
            )}
            {status === 'error' && (
              <p className="text-xs text-red-400 font-mono">
                Microphone access denied. Use text input below.
              </p>
            )}
          </div>

          {/* Text input fallback */}
          <div className="px-3 pb-3">
            <form onSubmit={handleTextSubmit} className="flex gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a command…"
                disabled={status === 'processing'}
                className="flex-1 bg-slate-800/40 border border-slate-700/40 rounded-lg px-3 py-1.5 text-xs text-slate-300 placeholder-slate-600 outline-none focus:border-slate-600 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!textInput.trim() || status === 'processing'}
                className="px-3 py-1.5 rounded-lg bg-slate-700/40 border border-slate-700/40 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-colors disabled:opacity-40"
              >
                ↵
              </button>
            </form>
          </div>

          {/* Settings */}
          <div className="border-t border-slate-800/40 px-4 py-2.5 flex items-center gap-4 flex-wrap">
            <Toggle
              on={settings.autoRead}
              onToggle={() => setSettings((s) => ({ ...s, autoRead: !s.autoRead }))}
              label="Auto-read"
            />
            <Toggle
              on={settings.jarvisMode}
              onToggle={() => setSettings((s) => ({ ...s, jarvisMode: !s.jarvisMode }))}
              label="Jarvis"
            />
          </div>

          {/* History */}
          {recentHistory.length > 0 && (
            <div className="border-t border-slate-800/40">
              <button
                onClick={() => setShowHistory((h) => !h)}
                className="w-full flex items-center justify-between px-4 py-2 text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
              >
                <span>History ({history.length})</span>
                <span>{showHistory ? '▾' : '▸'}</span>
              </button>
              {showHistory && (
                <div className="px-4 pb-3 space-y-2 max-h-[160px] overflow-y-auto">
                  {recentHistory.map((entry) => (
                    <div key={entry.id} className="text-[10px] font-mono border border-slate-800/30 rounded-lg px-2.5 py-2">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className={entry.success ? 'text-green-600' : 'text-red-600'}>
                          {entry.success ? '✓' : '✕'}
                        </span>
                        <span className="text-slate-500 truncate">{entry.utterance}</span>
                      </div>
                      <p className="text-slate-600 leading-relaxed line-clamp-2">{entry.response}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mic button */}
      <div className="fixed bottom-6 right-6 flex flex-col items-center gap-2" style={{ zIndex: Z.floating }}>
        {!expanded && status === 'idle' && (
          <div className="text-[9px] font-mono text-slate-600 bg-[#060e1c] border border-slate-800/40 rounded-md px-2 py-1">
            Jarvis
          </div>
        )}
        <button
          onClick={() => {
            if (!expanded) {
              setExpanded(true);
            }
            handleMicClick();
          }}
          title={STATUS_LABEL[status]}
          className={`relative w-14 h-14 rounded-full border-2 transition-all duration-200 flex items-center justify-center ${STATUS_STYLES[status]} ${
            status === 'listening' ? 'shadow-[0_0_20px_rgba(6,182,212,0.3)]' : ''
          } ${status === 'responding' ? 'shadow-[0_0_20px_rgba(168,85,247,0.25)]' : ''}`}
        >
          {status === 'processing' ? (
            <span className="w-5 h-5 border-2 border-slate-500 border-t-transparent rounded-full animate-spin" />
          ) : status === 'error' ? (
            <MicOffIcon className="w-5 h-5" />
          ) : (
            <MicIcon className="w-5 h-5" />
          )}

          {/* Listening pulse ring */}
          {status === 'listening' && (
            <span className="absolute inset-0 rounded-full border-2 border-cyan-400/40 animate-ping" />
          )}
        </button>

        {/* Expand/collapse toggle when mic button is collapsed */}
        {expanded && (
          <button
            onClick={() => setExpanded(false)}
            className="text-[9px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
          >
            hide
          </button>
        )}
      </div>
    </>
  );
}
