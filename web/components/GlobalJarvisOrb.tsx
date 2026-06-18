'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Z } from '@/lib/zLayers';

const PAGE_LABELS: Record<string, string> = {
  '/': 'dashboard',
  '/clients': 'clients',
  '/ads': 'ads analytics',
  '/intake': 'analytics intake',
  '/daily': 'daily logs',
  '/agents': 'agent team',
  '/responses': 'AI responses',
  '/teas': 'ATI TEAS',
  '/jobs': 'job search',
  '/stranded': 'stranded brand',
  '/creative': 'creative',
  '/health': 'system health',
};

const PAGE_QUICK_COMMANDS: Record<string, Array<{ label: string; text: string }>> = {
  '/clients':  [{ label: 'Follow-ups', text: 'what client follow-ups are due' }, { label: 'Ad review', text: 'open analytics intake' }],
  '/ads':      [{ label: 'Campaigns', text: 'what campaigns need review' }, { label: 'Intake', text: 'open analytics intake' }],
  '/intake':   [{ label: 'Ad tasks', text: 'what ad tasks should I do' }, { label: 'Media buyer', text: 'give me the media buyer readout' }],
  '/daily':    [{ label: 'Missed', text: 'what did I miss today' }, { label: 'Blockers', text: 'read my blockers' }],
  '/teas':     [{ label: 'Status', text: 'read my TEAS progress' }, { label: 'Next', text: 'what should I study' }],
  '/jobs':     [{ label: 'Follow-ups', text: 'read my blockers' }, { label: 'Next', text: 'what should I do next' }],
  '/':         [{ label: 'Briefing', text: 'give me my briefing' }, { label: "What's next", text: 'what should I do next' }],
};

function buildPageContext(pathname: string): string {
  const label = PAGE_LABELS[pathname] ?? pathname.replace('/', '');
  const lines = [`Current page: ${label}`];
  // Read relevant localStorage for the current page
  try {
    if (pathname === '/clients') {
      const clients = JSON.parse(localStorage.getItem('war-room-clients-v1') ?? '[]') as Array<{ brand: string; name: string; status: string; nextAction?: string }>;
      const active = clients.filter(c => c.status === 'Active');
      if (active.length > 0) lines.push(`Active clients: ${active.slice(0, 3).map(c => c.brand).join(', ')}`);
    }
    if (pathname === '/ads' || pathname === '/intake') {
      const sessions = JSON.parse(localStorage.getItem('war-room-analytics-intake-v1') ?? '[]') as Array<{ parsedMetrics: { campaignName?: string; cpl?: number }; diagnoses: Array<{ label: string }> }>;
      if (sessions[0]) {
        lines.push(`Latest intake: ${sessions[0].parsedMetrics.campaignName ?? 'unnamed'} — ${sessions[0].diagnoses[0]?.label ?? 'no diagnosis'}`);
      }
    }
  } catch {}
  return lines.join('\n');
}

export default function GlobalJarvisOrb() {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [response, setResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // All hooks must be declared before any conditional return
  const stopSpeaking = useCallback(() => {
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
  }, []);

  const speakResponse = useCallback((text: string) => {
    if (!text.trim()) return;
    window.speechSynthesis?.cancel();
    const utt = new SpeechSynthesisUtterance(text.split(/\s+/).slice(0, 80).join(' '));
    utt.rate = 1.1;
    utt.onend = () => setIsSpeaking(false);
    utt.onerror = () => setIsSpeaking(false);
    utteranceRef.current = utt;
    window.speechSynthesis?.speak(utt);
    setIsSpeaking(true);
  }, []);

  const submit = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;
    setInput('');
    setIsLoading(true);
    stopSpeaking();

    // Handle navigation shortcuts
    const nav = text.trim().toLowerCase();
    if (/\bopen\s+(full\s+)?jarvis\b/.test(nav) || nav === 'go to dashboard') {
      router.push('/'); setIsLoading(false); setIsOpen(false); return;
    }
    if (/\bopen\s+intake\b/.test(nav)) { router.push('/intake'); setIsLoading(false); setIsOpen(false); return; }
    if (/\bopen\s+(ads|ads analytics)\b/.test(nav)) { router.push('/ads'); setIsLoading(false); setIsOpen(false); return; }
    if (/\bopen\s+(clients?|crm)\b/.test(nav)) { router.push('/clients'); setIsLoading(false); setIsOpen(false); return; }

    const pageCtx = buildPageContext(pathname);
    const question = `You are Jarvis, Roland's War Room assistant. Current page: ${PAGE_LABELS[pathname] ?? pathname}.\n\nContext:\n${pageCtx}\n\nQuestion: ${text}\n\nRespond in 3–4 short lines max. Be direct, no filler.`;

    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'chief-of-staff',
          question,
          warRoomContext: pageCtx,
          verifiedData: '', assumptions: '', unknowns: '',
          dataQuality: 'Limited', confidence: 'Medium',
          responseStyle: 'operator',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const resp = (data.response as string) ?? 'No response.';
        setResponse(resp);
        speakResponse(resp);
      } else {
        setResponse('API unavailable. Go to Dashboard for full Jarvis.');
      }
    } catch {
      setResponse('Connection error. Try the full Jarvis on the Dashboard.');
    }
    setIsLoading(false);
  }, [isLoading, pathname, router, stopSpeaking, speakResponse]);

  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 100);
  }, [isOpen]);

  // Close drawer when navigating
  useEffect(() => { setIsOpen(false); }, [pathname]);

  // Cleanup speech on unmount
  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);

  // Don't show the orb on the dashboard — full Jarvis lives there
  if (pathname === '/') return null;

  const quickCmds = PAGE_QUICK_COMMANDS[pathname] ?? PAGE_QUICK_COMMANDS['/'];

  return (
    <>
      {/* ── Floating orb ── */}
      <div className="fixed bottom-6 right-6" style={{ pointerEvents: 'auto', zIndex: Z.floating }}>
        {/* Mini drawer */}
        {isOpen && (
          <div
            className="absolute bottom-14 right-0 rounded-2xl overflow-hidden"
            style={{
              width: 'min(320px, calc(100vw - 1.5rem))',
              background: '#040b16',
              border: '1px solid rgba(6,182,212,0.2)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.6), 0 0 40px rgba(6,182,212,0.08)',
            }}
          >
            {/* Drawer header */}
            <div className="flex items-center justify-between px-4 py-2.5"
              style={{ background: '#030a13', borderBottom: '1px solid rgba(6,182,212,0.1)' }}>
              <div className="flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full ${isLoading ? 'bg-yellow-400 animate-pulse' : isSpeaking ? 'bg-purple-400 animate-pulse' : 'bg-cyan-600 animate-pulse'}`} />
                <span className="text-[10px] font-mono text-cyan-600/80 uppercase tracking-widest">Jarvis</span>
                <span className="text-[9px] font-mono text-slate-700">· {PAGE_LABELS[pathname] ?? 'page'}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { router.push('/'); setIsOpen(false); }}
                  className="text-[9px] font-mono text-slate-600 hover:text-cyan-400 transition-colors"
                >
                  Open Full Jarvis →
                </button>
                <button onClick={() => setIsOpen(false)} className="text-slate-600 hover:text-slate-300 text-xs">✕</button>
              </div>
            </div>

            {/* Response area */}
            <div className="px-4 py-3 min-h-[80px]">
              {isLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                  <span className="w-3 h-3 border border-slate-500 border-t-transparent rounded-full animate-spin flex-shrink-0" />
                  Processing…
                </div>
              ) : response ? (
                <div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{response}</p>
                  <div className="flex items-center gap-2 mt-2">
                    {isSpeaking ? (
                      <button onClick={stopSpeaking} className="text-[9px] font-mono text-purple-400 hover:text-purple-200 border border-purple-900/40 px-2 py-0.5 rounded transition-colors animate-pulse">
                        ✕ Stop
                      </button>
                    ) : (
                      <button onClick={() => speakResponse(response)} className="text-[9px] font-mono text-cyan-700 hover:text-cyan-400 border border-cyan-900/30 px-2 py-0.5 rounded transition-colors">
                        ▶ Replay
                      </button>
                    )}
                    <button onClick={async () => { try { await navigator.clipboard.writeText(response); } catch {} }}
                      className="text-[9px] font-mono text-slate-600 hover:text-slate-300 border border-slate-800/40 px-2 py-0.5 rounded transition-colors">
                      ⎘ Copy
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[10px] text-slate-700 italic font-mono">Ask anything — or use a quick command below.</p>
              )}
            </div>

            {/* Quick commands */}
            <div className="grid grid-cols-2 gap-1.5 px-4 pb-2">
              {quickCmds.map(cmd => (
                <button key={cmd.text} onClick={() => submit(cmd.text)}
                  disabled={isLoading}
                  className="text-[9px] font-mono px-2 py-1 rounded border border-cyan-900/30 bg-cyan-500/5 text-cyan-700 hover:text-cyan-300 hover:bg-cyan-500/10 transition-all disabled:opacity-40">
                  {cmd.label}
                </button>
              ))}
            </div>

            {/* Text input */}
            <div className="px-4 pb-4">
              <form onSubmit={e => { e.preventDefault(); submit(input); }} className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Type a command…"
                  disabled={isLoading}
                  className="flex-1 bg-slate-800/40 border border-slate-700/30 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 outline-none focus:border-cyan-900/60 transition-all disabled:opacity-50 font-mono"
                />
                <button type="submit" disabled={!input.trim() || isLoading}
                  className="px-3 py-2 rounded-lg bg-cyan-900/30 border border-cyan-800/40 text-xs text-cyan-500 hover:bg-cyan-900/50 hover:text-cyan-300 transition-all disabled:opacity-40">
                  ↵
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Orb button */}
        <button
          onClick={() => setIsOpen(o => !o)}
          className="relative w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 focus:outline-none"
          style={{
            background: 'radial-gradient(circle at 35% 30%, rgba(6,182,212,0.15), rgba(4,8,20,0.97) 70%)',
            boxShadow: isOpen
              ? '0 0 30px rgba(6,182,212,0.5), 0 0 60px rgba(6,182,212,0.2), inset 0 0 20px rgba(6,182,212,0.1)'
              : '0 0 20px rgba(6,182,212,0.25), 0 0 40px rgba(6,182,212,0.1)',
            border: `1.5px solid ${isOpen ? 'rgba(34,211,238,0.6)' : 'rgba(6,182,212,0.25)'}`,
          }}
          title="Jarvis mini command"
        >
          {/* Spinning ring */}
          <div className="absolute inset-0 rounded-full" style={{
            border: '1px solid transparent',
            borderTopColor: 'rgba(6,182,212,0.4)',
            animation: 'spin 8s linear infinite',
          }} />
          {/* Icon */}
          <span className={`text-sm transition-colors ${isLoading ? 'text-yellow-400' : isSpeaking ? 'text-purple-300' : 'text-cyan-400'}`}>
            {isLoading ? '…' : '⊛'}
          </span>
          {/* Active dot */}
          {(isLoading || isSpeaking) && (
            <div className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
          )}
        </button>
      </div>
    </>
  );
}
