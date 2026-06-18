'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface AgentData {
  id: string;
  name: string;
  color: string;
  rec: string;
  confidence: string;
  actioned: boolean;
}

const AGENT_META: Record<string, { name: string; color: string }> = {
  'chief-of-staff': { name: 'Chief of Staff', color: 'text-cyan-400' },
  'teas-coach': { name: 'TEAS Coach', color: 'text-blue-400' },
  'job-operator': { name: 'Job Operator', color: 'text-green-400' },
  'ads-strategist': { name: 'Ads Strategist', color: 'text-orange-400' },
  'creative-director': { name: 'Creative Director', color: 'text-purple-400' },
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

export default function AgentReadStrip() {
  const [agents, setAgents] = useState<AgentData[]>([]);

  useEffect(() => {
    const stored = readLS<any[]>('war-room-agents-v1') ?? [];
    const parsed: AgentData[] = stored
      .map((p: any) => {
        const meta = AGENT_META[p.id];
        if (!meta) return null;
        return {
          id: p.id,
          name: meta.name,
          color: meta.color,
          rec: p.recommendation ?? '',
          confidence: p.confidence ?? 'Low',
          actioned: p.actioned ?? false,
        };
      })
      .filter(Boolean) as AgentData[];
    setAgents(parsed);
  }, []);

  const active = agents.filter((a) => a.rec.trim());
  if (active.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">
          Agent Reads
        </div>
        <Link
          href="/agents"
          className="text-[10px] text-slate-600 hover:text-slate-400 transition-colors"
        >
          Open Agent Team →
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2">
        {active.map((a) => (
          <div
            key={a.id}
            className={`border rounded-lg px-3 py-2.5 transition-colors ${
              a.actioned
                ? 'border-slate-800/30 bg-slate-900/10 opacity-50'
                : 'border-slate-800/50 bg-slate-900/30 hover:border-slate-700/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className={`text-[10px] font-semibold ${a.color}`}>{a.name}</span>
              <span
                className={`text-[9px] font-mono px-1 rounded border ${
                  a.confidence === 'High'
                    ? 'text-green-500 border-green-900/40'
                    : a.confidence === 'Medium'
                    ? 'text-yellow-500 border-yellow-900/40'
                    : 'text-slate-600 border-slate-800/40'
                }`}
              >
                {a.confidence}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
              {a.rec}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
