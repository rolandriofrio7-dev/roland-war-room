'use client';

/**
 * VARIANT 1 — NEURAL CORE
 * Jarvis is the living center of the War Room brain. System modules orbit a
 * glowing core; the Commander recommendation is the core readout.
 * Read-only — consumes a MythosSnapshot, never writes.
 */

import type { MythosSnapshot, LaneState } from './mythosData';
import { LANE_DOT, LANE_TEXT, INTEGRITY_LABEL } from './mythosData';
import { ConfidenceMeter, MythPill } from './MythosTokens';

interface NodeData {
  key: string;
  label: string;
  value: string;
  state: LaneState;
  hot?: boolean;
}

function buildNodes(s: MythosSnapshot): NodeData[] {
  const integrityState: LaneState = s.brain.integrity === 'good' ? 'good' : s.brain.integrity === 'warn' ? 'warn' : 'alert';
  return [
    { key: 'brain',   label: 'Brain Health',  value: s.brain.needsAction > 0 ? `${s.brain.needsAction} review` : 'current', state: integrityState },
    { key: 'update',  label: 'Brain Update',  value: s.update.pending > 0 ? `${s.update.pending} pending` : 'clear', state: s.update.critical > 0 ? 'alert' : s.update.pending > 0 ? 'warn' : 'good', hot: s.update.critical > 0 },
    { key: 'tasks',   label: 'Objectives',    value: `${s.objectivesDone}/${s.objectivesTotal}`, state: s.objectivesTotal > 0 && s.objectivesDone === s.objectivesTotal ? 'good' : 'info' },
    { key: 'blockers',label: 'Blockers',      value: s.blockers > 0 ? `${s.blockers} active` : 'clear', state: s.blockers > 0 ? 'alert' : 'good', hot: s.blockers > 0 },
    { key: 'ads',     label: 'Acme / Ads',  value: s.lanes.find(l => l.key === 'ads')?.value ?? 'no data', state: s.lanes.find(l => l.key === 'ads')?.state ?? 'idle' },
    { key: 'teas',    label: 'ATI TEAS',      value: s.lanes.find(l => l.key === 'teas')?.value ?? 'no data', state: s.lanes.find(l => l.key === 'teas')?.state ?? 'idle' },
  ];
}

// ─── The glowing core ───────────────────────────────────────────────────────

function Core({ snapshot, size }: { snapshot: MythosSnapshot; size: number }) {
  const dayLabel = snapshot.dayStatus === 'active' ? 'MISSION ACTIVE' : snapshot.dayStatus === 'reviewed' ? 'DAY REVIEWED' : 'STANDBY';
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      {/* rotating rings */}
      <div className="absolute inset-0 rounded-full myth-ring" style={{ border: '1px solid transparent', borderTopColor: 'rgba(34,211,238,0.35)', borderRightColor: 'rgba(34,211,238,0.08)' }} />
      <div className="absolute rounded-full myth-ring-r" style={{ inset: size * 0.08, border: '1px solid transparent', borderTopColor: 'rgba(34,211,238,0.5)', borderLeftColor: 'rgba(34,211,238,0.12)' }} />
      <div className="absolute rounded-full" style={{ inset: size * 0.16, background: 'radial-gradient(circle at 38% 32%, rgba(34,211,238,0.12), rgba(4,8,16,0.96) 70%)', border: '1px solid rgba(34,211,238,0.3)', boxShadow: '0 0 50px rgba(34,211,238,0.18), inset 0 0 40px rgba(34,211,238,0.06)' }} />
      {/* core content */}
      <div className="relative z-10 flex flex-col items-center text-center px-6" style={{ maxWidth: size * 0.82 }}>
        <span className="text-[8px] font-mono text-cyan-400/70 uppercase tracking-[0.3em]">{dayLabel}</span>
        <span className="text-[9px] font-mono text-slate-600 uppercase tracking-[0.2em] mt-2 mb-1">Commander · next move</span>
        <p className="text-[13px] leading-snug text-slate-100 font-medium line-clamp-4">{snapshot.commander.nextMove}</p>
        <div className="mt-2.5">
          <ConfidenceMeter confidence={snapshot.commander.confidence} />
        </div>
      </div>
    </div>
  );
}

function NodeCard({ node }: { node: NodeData }) {
  return (
    <div className={`myth-glass-soft px-3 py-2.5 w-[160px] ${node.hot ? 'myth-glow-red' : ''}`}>
      <div className="flex items-center gap-1.5 mb-1">
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${LANE_DOT[node.state]} ${node.hot ? 'myth-pulse' : ''}`} />
        <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider truncate">{node.label}</span>
      </div>
      <div className={`text-sm font-mono font-semibold ${LANE_TEXT[node.state]}`}>{node.value}</div>
    </div>
  );
}

export default function NeuralCorePrototype({ snapshot, compact }: { snapshot: MythosSnapshot; compact: boolean }) {
  const nodes = buildNodes(snapshot);

  // ── Mobile: core on top, nodes as a chained grid ──
  if (compact) {
    return (
      <div className="p-4 space-y-4">
        <div className="flex justify-center">
          <Core snapshot={snapshot} size={240} />
        </div>
        <div className="flex items-center justify-center gap-2">
          <MythPill state={snapshot.brain.integrity} pulse={snapshot.brain.integrity === 'alert'}>
            {INTEGRITY_LABEL[snapshot.brain.integrity]}
          </MythPill>
        </div>
        <div className="relative">
          {/* spine */}
          <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2" style={{ background: 'linear-gradient(180deg, rgba(34,211,238,0.3), rgba(34,211,238,0.02))' }} />
          <div className="relative grid grid-cols-2 gap-2.5">
            {nodes.map(n => (
              <div key={n.key} className="flex justify-center">
                <div className="w-full max-w-[160px]"><NodeCard node={n} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Desktop: radial ring of nodes around the core ──
  const R = 250;
  const angles = [-90, -30, 30, 90, 150, 210];
  return (
    <div className="relative w-full" style={{ height: 660 }}>
      {/* ambient glow */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: 520, height: 520, background: 'radial-gradient(circle, rgba(34,211,238,0.06), transparent 65%)' }} />

      {/* connector spokes */}
      {angles.map((a, i) => (
        <div
          key={`spoke-${i}`}
          className="myth-connector"
          style={{ left: '50%', top: '50%', width: R, transform: `rotate(${a}deg)` }}
        />
      ))}

      {/* nodes */}
      {nodes.map((n, i) => {
        const rad = (angles[i] * Math.PI) / 180;
        const x = Math.cos(rad) * R;
        const y = Math.sin(rad) * R;
        return (
          <div key={n.key} className="absolute z-10" style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, transform: 'translate(-50%,-50%)' }}>
            <NodeCard node={n} />
          </div>
        );
      })}

      {/* core */}
      <div className="absolute left-1/2 top-1/2 z-20" style={{ transform: 'translate(-50%,-50%)' }}>
        <Core snapshot={snapshot} size={300} />
      </div>
    </div>
  );
}
