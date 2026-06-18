'use client';

/**
 * BRAIN ROOM — Neural Brain Map (production, Phase 3.12D)
 * Graduated from the approved Mythos Design Lab Variant 4.
 *
 * Interaction: core view → enter the brain → neural map → node detail.
 * Data is STRICTLY READ-ONLY via lib/brainMapData. The only write path is
 * the existing BrainUpdateModal, opened through onRunBrainUpdate — all of
 * its approval/safety rules apply unchanged.
 */

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import type { MythosSnapshot, BrainNode, BrainLayer, LaneState, Integrity } from '@/lib/brainMapData';
import { buildBrainNodes, INTEGRITY_LABEL, LANE_DOT, LANE_TEXT, RELIANCE_STYLE, LAYER_META } from '@/lib/brainMapData';
import { opportunitiesForNode, PROPOSED_ACTION_LABEL, type LearningOpportunity } from '@/lib/brainLearningLoop';
import { Z } from '@/lib/zLayers';

// ─── Colour maps ────────────────────────────────────────────────────────────

const NODE_RING: Record<LaneState, string> = {
  good: 'rgba(74,222,128,0.65)',
  warn: 'rgba(250,204,21,0.65)',
  alert: 'rgba(248,113,113,0.75)',
  info: 'rgba(34,211,238,0.65)',
  idle: 'rgba(100,116,139,0.4)',
};
const NODE_HEX: Record<LaneState, string> = {
  good: '#4ade80', warn: '#facc15', alert: '#f87171', info: '#22d3ee', idle: '#64748b',
};

const LAYER_ORDER: Record<BrainLayer, number> = { command: 0, mission: 1, trust: 2, revenue: 3, archive: 4 };

// Nodes whose detail pane offers the Brain Update action
const UPDATE_NODES = new Set(['brain-update', 'brain-health']);

// ─── Small presentational primitives (self-contained for production) ────────

const PILL_STYLE: Record<LaneState | Integrity, string> = {
  good: 'text-green-400 border-green-500/25 bg-green-500/[0.06]',
  warn: 'text-yellow-400 border-yellow-500/25 bg-yellow-500/[0.06]',
  alert: 'text-red-400 border-red-500/30 bg-red-500/[0.07]',
  info: 'text-cyan-300 border-cyan-600/30 bg-cyan-500/[0.06]',
  idle: 'text-slate-500 border-slate-700/40 bg-slate-800/30',
};
const PILL_DOT: Record<LaneState | Integrity, string> = {
  good: 'bg-green-400', warn: 'bg-yellow-400', alert: 'bg-red-400', info: 'bg-cyan-400', idle: 'bg-slate-600',
};

function StatePill({ state, children, pulse = false }: { state: LaneState | Integrity; children: ReactNode; pulse?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-mono tracking-wider border ${PILL_STYLE[state]}`}>
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${PILL_DOT[state]} ${pulse ? 'myth-pulse' : ''}`} />
      {children}
    </span>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-2.5">
      <div
        className="w-[3px] h-3 rounded-full flex-shrink-0"
        style={{ background: 'linear-gradient(180deg, rgba(34,211,238,0.9), rgba(34,211,238,0.25))', boxShadow: '0 0 8px rgba(34,211,238,0.35)' }}
      />
      <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-cyan-400/90">{children}</span>
    </div>
  );
}

function ConfidenceMeter({ confidence }: { confidence: 'high' | 'medium' | 'low' }) {
  const level = confidence === 'high' ? 3 : confidence === 'medium' ? 2 : 1;
  const color = confidence === 'high' ? 'bg-green-400' : confidence === 'medium' ? 'bg-yellow-400' : 'bg-slate-500';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex items-end gap-0.5 h-3">
        {[1, 2, 3].map(i => (
          <span key={i} className={`w-1 rounded-sm ${i <= level ? color : 'bg-slate-800'}`} style={{ height: `${i * 33}%` }} />
        ))}
      </span>
      <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider">{confidence} conf</span>
    </span>
  );
}

// ─── Geometry helper — quadratic curve between two percent points ───────────

function curvePath(x1: number, y1: number, x2: number, y2: number, bow = 5): string {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  return `M ${x1} ${y1} Q ${mx - (dy / len) * bow} ${my + (dx / len) * bow} ${x2} ${y2}`;
}

// ─── Organic brain orb (core view) ──────────────────────────────────────────

const SYNAPSES: { x: number; y: number; s: number; p?: boolean }[] = [
  { x: 30, y: 28, s: 3 }, { x: 62, y: 22, s: 2, p: true }, { x: 74, y: 44, s: 3 },
  { x: 68, y: 70, s: 2 }, { x: 44, y: 78, s: 3 }, { x: 26, y: 62, s: 2, p: true },
  { x: 20, y: 40, s: 3 }, { x: 50, y: 48, s: 3.5 }, { x: 58, y: 60, s: 2 },
  { x: 38, y: 44, s: 2.5 }, { x: 46, y: 18, s: 2 }, { x: 80, y: 32, s: 2.5, p: true },
  { x: 84, y: 56, s: 2 }, { x: 72, y: 82, s: 2.5 }, { x: 56, y: 88, s: 2 },
  { x: 32, y: 84, s: 2.5 }, { x: 16, y: 72, s: 2, p: true }, { x: 12, y: 52, s: 2.5 },
  { x: 22, y: 24, s: 2 }, { x: 40, y: 60, s: 2 }, { x: 64, y: 36, s: 2.5 }, { x: 52, y: 70, s: 2, p: true },
];

const GYRI = [
  'M 12 42 Q 22 30 34 38 T 47 32',
  'M 53 30 Q 64 24 72 34 T 88 42',
  'M 16 60 Q 28 52 38 60 T 47 64',
  'M 54 66 Q 64 58 74 64 T 86 56',
  'M 30 78 Q 42 72 52 80 T 70 76',
  'M 24 20 Q 36 13 47 20',
  'M 56 18 Q 67 12 78 21',
];
const HEMISPHERE_DIVIDE = 'M 50 8 Q 45 28 50 50 Q 55 72 50 92';

const ORB_LINKS: [number, number][] = [
  [0, 9], [9, 7], [7, 19], [19, 8], [8, 3], [1, 20], [20, 2], [2, 12],
  [0, 18], [18, 6], [6, 17], [5, 16], [4, 15], [3, 13], [10, 1], [11, 2],
  [7, 21], [21, 3], [17, 5], [13, 14],
];

const ORB_PULSES = [
  { d: GYRI[0], dur: '5s', begin: '0s' },
  { d: GYRI[3], dur: '6.5s', begin: '-2s' },
  { d: HEMISPHERE_DIVIDE, dur: '7.5s', begin: '-4s' },
  { d: GYRI[4], dur: '8s', begin: '-1s' },
];

function BrainOrb({ size, integrity, onClick }: { size: number; integrity: Integrity; onClick?: () => void }) {
  const ringColor = integrity === 'good' ? 'rgba(74,222,128,0.4)' : integrity === 'warn' ? 'rgba(250,204,21,0.4)' : 'rgba(248,113,113,0.5)';
  return (
    <button
      onClick={onClick}
      className="relative flex-shrink-0 group focus:outline-none"
      style={{ width: size, height: size }}
      aria-label="Enter the brain"
    >
      <div className="absolute inset-0 rounded-full myth-ring" style={{ border: '1px solid transparent', borderTopColor: ringColor, borderRightColor: 'rgba(34,211,238,0.1)' }} />
      <div className="absolute rounded-full myth-ring-r" style={{ inset: size * 0.07, border: '1px solid transparent', borderTopColor: 'rgba(34,211,238,0.4)', borderLeftColor: 'rgba(168,85,247,0.18)' }} />

      {/* organic orb — morphing lobed silhouette */}
      <div className="myth-brain-orb myth-brain-blob absolute" style={{ inset: size * 0.13 }}>
        <div className="myth-brain-lobe" style={{ width: '55%', height: '55%', left: '6%', top: '12%', background: 'rgba(34,211,238,0.5)' }} />
        <div className="myth-brain-lobe" style={{ width: '50%', height: '50%', right: '4%', top: '16%', background: 'rgba(168,85,247,0.45)' }} />
        <div className="myth-brain-lobe" style={{ width: '60%', height: '48%', left: '20%', bottom: '6%', background: 'rgba(34,211,238,0.4)' }} />
        <div className="myth-brain-lobe" style={{ width: '34%', height: '34%', left: '34%', top: '32%', background: 'rgba(165,243,252,0.35)' }} />
        <div className="myth-brain-lobe" style={{ width: '30%', height: '36%', right: '14%', bottom: '14%', background: 'rgba(168,85,247,0.3)' }} />

        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden>
          <path d={HEMISPHERE_DIVIDE} stroke="rgba(34,211,238,0.16)" strokeWidth={0.9} fill="none" strokeLinecap="round" />
          {GYRI.map((d, i) => (
            <path key={`g-${i}`} d={d} stroke="rgba(34,211,238,0.12)" strokeWidth={0.8} fill="none" strokeLinecap="round" />
          ))}
          {ORB_LINKS.map(([a, b], i) => (
            <line
              key={`l-${i}`}
              x1={SYNAPSES[a].x} y1={SYNAPSES[a].y} x2={SYNAPSES[b].x} y2={SYNAPSES[b].y}
              stroke="rgba(34,211,238,0.09)" strokeWidth={0.45}
            />
          ))}
          {ORB_PULSES.map((p, i) => (
            <circle key={`p-${i}`} r={1.1} fill="#67e8f9" opacity={0.8}>
              <animateMotion dur={p.dur} begin={p.begin} repeatCount="indefinite" path={p.d} />
            </circle>
          ))}
        </svg>

        {SYNAPSES.map((p, i) => (
          <span
            key={i}
            className="myth-synapse myth-pulse"
            style={{
              left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s,
              background: p.p ? 'rgba(192,132,252,0.8)' : undefined,
              boxShadow: p.p ? '0 0 6px rgba(192,132,252,0.8)' : undefined,
              animationDelay: `${i * 0.17}s`,
            }}
          />
        ))}

        <div className="myth-scanline" />
      </div>

      {/* core label — dark radial backing keeps it readable over bright tissue */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: size * 0.52, height: size * 0.42, background: 'radial-gradient(closest-side, rgba(4,8,16,0.78), transparent)' }} />
        <span className="relative text-[8px] font-mono text-cyan-400/80 uppercase tracking-[0.3em]">War Room</span>
        <span className="relative text-base font-bold text-white tracking-tight">BRAIN</span>
        <span className="myth-enter-chip relative mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-cyan-500/40 bg-cyan-950/70 text-[8px] font-mono text-cyan-300 uppercase tracking-[0.25em] group-hover:border-cyan-400/70 transition-colors">
          tap to enter
        </span>
      </div>
    </button>
  );
}

// ─── Node detail (shared content) ───────────────────────────────────────────

const LEARNING_RISK_DOT: Record<'low' | 'medium' | 'high', string> = {
  high: 'bg-red-400', medium: 'bg-yellow-400', low: 'bg-slate-500',
};

function NodeDetail({ node, pendingUpdates, learning = [], onClose, onBackToMap, onRunBrainUpdate }: {
  node: BrainNode;
  pendingUpdates: number;
  learning?: LearningOpportunity[];
  onClose: () => void;
  onBackToMap?: () => void;
  onRunBrainUpdate?: () => void;
}) {
  const layer = LAYER_META[node.layer];
  const hex = NODE_HEX[node.state];
  const showUpdate = !!onRunBrainUpdate && UPDATE_NODES.has(node.id);
  const nodeOpps = opportunitiesForNode(node.id, learning);
  return (
    <div className="flex flex-col h-full min-h-0">
      {/* mobile escape hatch — always visible at the top of the sheet */}
      {onBackToMap && (
        <button
          onClick={onBackToMap}
          className="self-start flex-shrink-0 mb-4 flex items-center gap-1.5 text-[11px] font-mono text-cyan-300 border border-cyan-700/40 bg-cyan-500/10 rounded-lg px-3 py-2 active:scale-95 transition-transform"
        >
          ← Back to Neural Map
        </button>
      )}

      {/* header — state accent bar + layer tag + close */}
      <div className="flex items-start justify-between gap-3 mb-4 flex-shrink-0">
        <div className="flex items-stretch gap-2.5 min-w-0">
          <div className="w-1 rounded-full flex-shrink-0" style={{ background: `linear-gradient(180deg, ${hex}, transparent)` }} />
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] mb-1.5" style={{ color: layer.hex }}>
              {layer.label} · System Node
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight leading-tight">{node.label}</h3>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close node detail"
          className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/50 transition-colors text-xl leading-none"
        >
          ×
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap mb-4 flex-shrink-0">
        <StatePill state={node.state} pulse={node.state === 'alert'}>{node.headline}</StatePill>
        {node.isPriority && <StatePill state="warn">Commander priority</StatePill>}
      </div>

      {/* reliance / trust state — prominent, right under the header */}
      <div className="flex items-center justify-between rounded-lg border px-3 py-2.5 mb-5 flex-shrink-0" style={{ borderColor: `${hex}33`, background: `${hex}0d` }}>
        <span className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.2em]">Jarvis can rely on it</span>
        <span className={`text-[11px] font-mono font-semibold uppercase ${RELIANCE_STYLE[node.jarvisReliance]}`}>{node.jarvisReliance}</span>
      </div>

      <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">
        <div>
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-[0.2em] mb-2.5">Why Jarvis cares</div>
          <p className="text-[13px] text-slate-300 leading-relaxed">{node.whyItMatters}</p>
        </div>

        <div>
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-[0.2em] mb-2.5">Top signals</div>
          <div className="space-y-2.5">
            {node.signals.map((sig, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${LANE_DOT[node.state]}`} />
                <span className="text-[13px] text-slate-400 leading-relaxed">{sig}</span>
              </div>
            ))}
          </div>
        </div>

        {/* learning loop — node-specific opportunities (read-only, approval-gated) */}
        {(nodeOpps.length > 0 || (node.id === 'brain-update' && pendingUpdates > 0)) && (
          <div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-[0.2em] mb-2.5">Learning loop</div>
            <div className="space-y-2.5">
              {node.id === 'brain-update' && pendingUpdates > 0 && (
                <div className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 bg-yellow-400" />
                  <span className="text-[13px] text-yellow-200/90 leading-relaxed">
                    {pendingUpdates} proposal{pendingUpdates !== 1 ? 's' : ''} waiting for your approval
                  </span>
                </div>
              )}
              {nodeOpps.slice(0, 3).map(o => (
                <div key={o.id} className="flex items-start gap-2.5">
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${LEARNING_RISK_DOT[o.riskLevel]}`} />
                  <span className="text-[13px] text-slate-400 leading-relaxed">
                    {o.title}
                    <span className="text-[10px] font-mono text-slate-600 ml-1.5">· {PROPOSED_ACTION_LABEL[o.proposedAction]}</span>
                  </span>
                </div>
              ))}
              {nodeOpps.length > 3 && (
                <div className="text-[11px] font-mono text-slate-600 pl-4">+ {nodeOpps.length - 3} more in the Learning Loop panel</div>
              )}
            </div>
          </div>
        )}

        <div>
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-[0.2em] mb-2.5">Next safe action</div>
          <p className="text-[13px] text-cyan-200 leading-relaxed">{node.nextAction}</p>
        </div>
      </div>

      <div className="mt-6 flex-shrink-0 space-y-2.5">
        {/* Brain Update — opens the existing modal; its approval rules apply */}
        {showUpdate && (
          <button
            onClick={onRunBrainUpdate}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-yellow-600/40 bg-yellow-500/10 text-[11px] font-mono text-yellow-300 hover:bg-yellow-500/20 hover:border-yellow-500/60 transition-colors"
          >
            ◈ Run Brain Update
            {pendingUpdates > 0 && (
              <span className="px-1.5 rounded text-[10px] font-mono text-yellow-400 bg-yellow-500/15">{pendingUpdates}</span>
            )}
          </button>
        )}
        <Link
          href={node.route}
          className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-cyan-700/40 bg-cyan-500/10 text-[11px] font-mono text-cyan-300 hover:bg-cyan-500/20 hover:border-cyan-600/60 transition-colors"
        >
          Open real page · {node.route} →
        </Link>
      </div>
    </div>
  );
}

// ─── Map node (circle + chip labels) ────────────────────────────────────────

function MapNode({ node, selected, onClick }: { node: BrainNode; selected: boolean; onClick: () => void }) {
  const size = 50 + node.urgency * 9; // 50..77
  const hex = NODE_HEX[node.state];
  return (
    <div className="absolute z-10" style={{ left: `${node.x}%`, top: `${node.y}%`, transform: 'translate(-50%,-50%)' }}>
      <div className="flex flex-col items-center" style={{ width: 118 }}>
        <div className="relative">
          {node.isPriority && <div className="myth-halo" />}
          <button
            onClick={onClick}
            aria-label={node.label}
            className="rounded-full flex items-center justify-center transition-all duration-150 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
            style={{
              width: size, height: size,
              background: 'radial-gradient(circle at 38% 32%, rgba(15,22,38,0.95), rgba(5,9,16,0.98))',
              border: `1.5px solid ${NODE_RING[node.state]}`,
              boxShadow: selected
                ? `0 0 0 2px ${hex}, 0 0 26px ${hex}66`
                : node.isPriority
                ? `0 0 22px ${hex}55`
                : `0 0 14px ${hex}22`,
            }}
          >
            <span className="flex flex-col items-center leading-none">
              <span className="w-2 h-2 rounded-full mb-1" style={{ background: hex, boxShadow: `0 0 8px ${hex}` }} />
              <span className="text-[10px] font-mono font-bold" style={{ color: hex }}>
                {node.headline.match(/^\d+/)?.[0] ?? '·'}
              </span>
            </span>
          </button>
        </div>
        <span className="relative z-20 myth-node-chip min-w-[64px] text-center text-[10px] font-mono text-slate-200 mt-3">{node.short}</span>
        <span className={`relative z-20 myth-node-chip min-w-[64px] text-center text-[9px] font-mono mt-1.5 ${LANE_TEXT[node.state]}`}>{node.headline}</span>
      </div>
    </div>
  );
}

// ─── Map decorations — organic web + cluster regions ────────────────────────

const WEB_POINTS: [number, number][] = [
  [8, 10], [24, 5], [42, 16], [58, 5], [76, 10], [93, 24], [95, 62], [80, 90], [60, 95],
  [34, 95], [12, 88], [4, 62], [4, 28], [28, 42], [72, 42], [28, 66], [72, 66], [50, 26], [50, 74], [38, 55], [62, 55],
];
const WEB_LINKS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 0],
  [13, 17], [17, 14], [13, 19], [19, 18], [18, 20], [20, 14], [15, 19], [16, 20], [2, 13], [4, 14], [10, 15], [7, 16], [12, 13], [5, 14],
];

const CLUSTERS: { layer: BrainLayer; blob: { cx: number; cy: number; rx: number; ry: number } }[] = [
  { layer: 'trust',   blob: { cx: 50, cy: 15, rx: 25, ry: 11 } },
  { layer: 'mission', blob: { cx: 12, cy: 54, rx: 11, ry: 28 } },
  { layer: 'revenue', blob: { cx: 88, cy: 54, rx: 11, ry: 28 } },
  { layer: 'archive', blob: { cx: 46, cy: 89, rx: 13, ry: 7 } },
];

/** Desktop layer labels — small horizontal corner tags in reserved corner
 *  zones, fully outside the node field. Each corner is the one nearest its
 *  region, so the tag still reads as a map-region key:
 *    top-left → Mission (left hemisphere)   top-right → Trust (top cluster)
 *    bottom-left → Archive (base)           bottom-right → Revenue (right hemisphere)
 *  Nearest node clearance at 620px canvas height: ≥40px on every corner. */
const LAYER_LABELS: { layer: BrainLayer; style: CSSProperties }[] = [
  { layer: 'mission', style: { left: 14, top: 12 } },
  { layer: 'trust',   style: { right: 14, top: 12 } },
  { layer: 'archive', style: { left: 14, bottom: 12 } },
  { layer: 'revenue', style: { right: 14, bottom: 12 } },
];

function LayerLabel({ layer }: { layer: BrainLayer }) {
  const meta = LAYER_META[layer];
  return (
    <span
      className="myth-layer-label text-[8px] font-mono uppercase tracking-[0.28em]"
      style={{ color: `${meta.hex}cc`, borderColor: `${meta.hex}33` }}
    >
      <span className="rounded-full flex-shrink-0" style={{ width: 5, height: 5, background: meta.hex, boxShadow: `0 0 6px ${meta.hex}` }} />
      {meta.label}
    </span>
  );
}

// ─── Desktop map ────────────────────────────────────────────────────────────

function DesktopMap({ snapshot, nodes, pendingUpdates, learning, selected, onSelect, onBack, onRunBrainUpdate }: {
  snapshot: MythosSnapshot; nodes: BrainNode[]; pendingUpdates: number;
  learning?: LearningOpportunity[];
  selected: string | null; onSelect: (id: string) => void; onBack: () => void;
  onRunBrainUpdate?: () => void;
}) {
  const ring = nodes.filter(n => !n.isCore);
  const selectedNode = selected ? nodes.find(n => n.id === selected) ?? null : null;
  const priority = ring.find(n => n.isPriority) ?? ring.find(n => n.id === 'teas') ?? null;
  const priorityPath = priority ? curvePath(50, 50, priority.x!, priority.y!, 6) : null;

  const relLines: { a: BrainNode; b: BrainNode }[] = [];
  const seen = new Set<string>();
  ring.forEach(n => (n.related ?? []).forEach(rid => {
    const b = ring.find(r => r.id === rid);
    if (!b || b.id === n.id) return;
    const key = [n.id, b.id].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    relLines.push({ a: n, b });
  }));

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400 hover:text-cyan-300 border border-slate-700/50 hover:border-cyan-700/50 rounded-lg px-3 py-1.5 transition-colors">
          ← Brain Core
        </button>
        <div className="flex items-center gap-2">
          <StatePill state={snapshot.brain.integrity} pulse={snapshot.brain.integrity === 'alert'}>{INTEGRITY_LABEL[snapshot.brain.integrity]}</StatePill>
          <span className="text-[10px] font-mono text-slate-600">{ring.length} systems · inside the brain</span>
        </div>
      </div>

      <div className="flex gap-4">
        {/* map canvas */}
        <div className="relative flex-1 myth-glass myth-neural-bg overflow-hidden" style={{ height: 620, minWidth: 0 }}>
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none" style={{ width: 380, height: 380, background: 'radial-gradient(circle, rgba(34,211,238,0.09), transparent 65%)' }} />

          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
            {CLUSTERS.map(c => (
              <ellipse
                key={`blob-${c.layer}`}
                cx={c.blob.cx} cy={c.blob.cy} rx={c.blob.rx} ry={c.blob.ry}
                fill={LAYER_META[c.layer].hex} opacity={0.05} style={{ filter: 'blur(10px)' }}
              />
            ))}
            {WEB_LINKS.map(([a, b], i) => (
              <path
                key={`web-${i}`}
                d={curvePath(WEB_POINTS[a][0], WEB_POINTS[a][1], WEB_POINTS[b][0], WEB_POINTS[b][1], i % 2 ? 3.5 : -3.5)}
                stroke={i % 4 === 0 ? 'rgba(34,211,238,0.06)' : 'rgba(148,163,184,0.045)'}
                strokeWidth={1} fill="none" vectorEffect="non-scaling-stroke"
              />
            ))}
            {WEB_POINTS.map(([x, y], i) => (
              <circle key={`wp-${i}`} cx={x} cy={y} r={0.35} fill="rgba(34,211,238,0.18)" />
            ))}
            {relLines.map(({ a, b }, i) => (
              <path
                key={`rel-${i}`}
                d={curvePath(a.x!, a.y!, b.x!, b.y!, i % 2 ? 5 : -5)}
                stroke="rgba(148,163,184,0.09)" strokeWidth={1} fill="none" vectorEffect="non-scaling-stroke"
              />
            ))}
            {ring.map((n, i) => (
              <path
                key={`spoke-${n.id}`}
                d={curvePath(50, 50, n.x!, n.y!, i % 2 ? 4 : -4)}
                stroke="rgba(34,211,238,0.11)" strokeWidth={1} fill="none" vectorEffect="non-scaling-stroke"
              />
            ))}
            {priorityPath && (
              <>
                <path d={priorityPath} stroke="#22d3ee" strokeWidth={5} opacity={0.12} fill="none" vectorEffect="non-scaling-stroke" />
                <path d={priorityPath} stroke="#22d3ee" strokeWidth={1.6} fill="none" className="myth-path-active" vectorEffect="non-scaling-stroke" />
                <circle r={0.7} fill="#a5f3fc" opacity={0.95}>
                  <animateMotion dur="2.8s" repeatCount="indefinite" path={priorityPath} />
                </circle>
              </>
            )}
          </svg>

          {LAYER_LABELS.map(l => (
            <div key={`cl-${l.layer}`} className="absolute pointer-events-none z-20" style={l.style}>
              <LayerLabel layer={l.layer} />
            </div>
          ))}

          {priority && (
            <div className="absolute pointer-events-none" style={{ left: `${(50 + priority.x!) / 2}%`, top: `${(50 + priority.y!) / 2 - 5.5}%`, transform: 'translate(-50%,-50%)' }}>
              <span className="myth-node-chip text-[8px] font-mono text-cyan-300 uppercase tracking-[0.2em]" style={{ borderColor: 'rgba(34,211,238,0.35)' }}>
                priority path
              </span>
            </div>
          )}

          {ring.map(n => (
            <MapNode key={n.id} node={n} selected={selected === n.id} onClick={() => onSelect(n.id)} />
          ))}

          {/* Commander core */}
          <div className="absolute left-1/2 top-1/2 z-20" style={{ transform: 'translate(-50%,-50%)' }}>
            <button
              onClick={() => onSelect('commander')}
              className="rounded-full flex flex-col items-center justify-center text-center transition-all hover:scale-105 focus:outline-none"
              style={{
                width: 150, height: 150,
                background: 'radial-gradient(circle at 40% 34%, rgba(34,211,238,0.14), rgba(4,8,16,0.97) 70%)',
                border: '1.5px solid rgba(34,211,238,0.4)',
                boxShadow: selected === 'commander' ? '0 0 0 2px #22d3ee, 0 0 40px rgba(34,211,238,0.3)' : '0 0 40px rgba(34,211,238,0.18), inset 0 0 30px rgba(34,211,238,0.06)',
              }}
            >
              <span className="text-[8px] font-mono text-cyan-400/70 uppercase tracking-[0.25em]">Commander</span>
              <span className="text-[11px] text-slate-100 font-medium leading-snug px-4 mt-1 line-clamp-3">{snapshot.commander.nextMove}</span>
              <div className="mt-1.5"><ConfidenceMeter confidence={snapshot.commander.confidence} /></div>
            </button>
          </div>
        </div>

        {/* desktop detail panel */}
        {selectedNode && (
          <div className="myth-glass myth-glow-cyan myth-slide-in p-5 flex-shrink-0" style={{ width: 336, height: 620 }}>
            <NodeDetail
              node={selectedNode}
              pendingUpdates={pendingUpdates}
              learning={learning}
              onClose={() => onSelect('')}
              onRunBrainUpdate={onRunBrainUpdate}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Desktop core view — living brain + flanking signal panels ──────────────

function DesktopCore({ snapshot, nodes, onEnter }: { snapshot: MythosSnapshot; nodes: BrainNode[]; onEnter: () => void }) {
  const ring = nodes.filter(n => !n.isCore);
  const alerts = ring.filter(n => n.state === 'alert').length;
  const topSignals = [...ring].sort((a, b) => b.urgency - a.urgency).slice(0, 6);

  return (
    <div className="myth-glass myth-neural-bg relative overflow-hidden p-8" style={{ minHeight: 620 }}>
      <div className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none" style={{ width: 560, height: 560, background: 'radial-gradient(circle, rgba(34,211,238,0.07), transparent 65%)' }} />

      <div className="relative flex flex-wrap items-center justify-center gap-5">
        <div className="myth-glass-soft p-4 w-60">
          <SectionLabel>Priority Signal</SectionLabel>
          <p className="text-[12px] text-slate-200 leading-relaxed line-clamp-4">{snapshot.commander.nextMove}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <ConfidenceMeter confidence={snapshot.commander.confidence} />
            <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-wider truncate">→ {snapshot.commander.primarySystem}</span>
          </div>
        </div>
        <div className="hidden xl:block h-px w-12" style={{ background: 'linear-gradient(90deg, rgba(34,211,238,0.5), rgba(34,211,238,0.04))' }} />

        <BrainOrb size={330} integrity={snapshot.brain.integrity} onClick={onEnter} />

        <div className="hidden xl:block h-px w-12" style={{ background: 'linear-gradient(270deg, rgba(34,211,238,0.5), rgba(34,211,238,0.04))' }} />
        <div className="myth-glass-soft p-4 w-60">
          <SectionLabel>System Signals</SectionLabel>
          <div className="space-y-2">
            {topSignals.map(n => (
              <div key={n.id} className="flex items-center gap-2 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: NODE_HEX[n.state], boxShadow: `0 0 6px ${NODE_HEX[n.state]}` }} />
                <span className="text-[10px] font-mono text-slate-400 flex-1 truncate">{n.short}</span>
                <span className={`text-[10px] font-mono truncate max-w-[90px] ${LANE_TEXT[n.state]}`}>{n.headline}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative mt-7 flex flex-col items-center text-center">
        <div className="flex items-center gap-3 flex-wrap justify-center">
          <StatePill state={snapshot.brain.integrity} pulse={snapshot.brain.integrity === 'alert'}>{INTEGRITY_LABEL[snapshot.brain.integrity]}</StatePill>
          <span className="text-[11px] font-mono text-slate-600">{ring.length} systems online</span>
          {alerts > 0 && <span className="text-[11px] font-mono text-red-400/90">{alerts} alert{alerts !== 1 ? 's' : ''}</span>}
          {snapshot.update.pending > 0 && <span className="text-[11px] font-mono text-yellow-400/90">{snapshot.update.pending} updates pending</span>}
        </div>
        <button onClick={onEnter} className="mt-5 px-7 py-3 rounded-xl border border-cyan-600/40 bg-cyan-500/10 text-[12px] font-mono text-cyan-200 hover:bg-cyan-500/20 hover:border-cyan-500/60 transition-colors">
          Enter the Brain →
        </button>
        <p className="text-[10px] font-mono text-slate-700 mt-4">Click the brain to open the neural map</p>
      </div>
    </div>
  );
}

// ─── Phone brain (mini web + node rail + bottom sheet) ──────────────────────

function MiniNeuralWeb({ ring, priority, selected, onSelect }: {
  ring: BrainNode[]; priority: BrainNode | null;
  selected: string | null; onSelect: (id: string) => void;
}) {
  const priorityPath = priority ? curvePath(50, 50, priority.x!, priority.y!, 6) : null;
  return (
    <div className="relative h-44 myth-glass-soft myth-neural-bg rounded-xl overflow-hidden mb-3">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        {CLUSTERS.map(c => (
          <ellipse key={c.layer} cx={c.blob.cx} cy={c.blob.cy} rx={c.blob.rx} ry={c.blob.ry} fill={LAYER_META[c.layer].hex} opacity={0.06} style={{ filter: 'blur(8px)' }} />
        ))}
        {ring.map((n, i) => (
          <path key={n.id} d={curvePath(50, 50, n.x!, n.y!, i % 2 ? 4 : -4)} stroke="rgba(34,211,238,0.13)" strokeWidth={1} fill="none" vectorEffect="non-scaling-stroke" />
        ))}
        {priorityPath && (
          <>
            <path d={priorityPath} stroke="#22d3ee" strokeWidth={1.4} fill="none" className="myth-path-active" vectorEffect="non-scaling-stroke" />
            <circle r={1} fill="#a5f3fc" opacity={0.95}>
              <animateMotion dur="2.6s" repeatCount="indefinite" path={priorityPath} />
            </circle>
          </>
        )}
      </svg>

      <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[7px] font-mono uppercase tracking-[0.2em] pointer-events-none" style={{ color: `${LAYER_META.trust.hex}99` }}>Trust</span>
      <span className="absolute top-[19%] left-1.5 text-[7px] font-mono uppercase tracking-[0.2em] pointer-events-none" style={{ color: `${LAYER_META.mission.hex}99` }}>Mission</span>
      <span className="absolute top-[19%] right-1.5 text-[7px] font-mono uppercase tracking-[0.2em] pointer-events-none" style={{ color: `${LAYER_META.revenue.hex}99` }}>Revenue</span>
      <span className="absolute bottom-1.5 left-[62%] text-[7px] font-mono uppercase tracking-[0.2em] pointer-events-none" style={{ color: `${LAYER_META.archive.hex}cc` }}>Archive</span>

      <button
        onClick={() => onSelect('commander')}
        aria-label="Jarvis / Commander core"
        className="absolute z-10 w-11 h-11 -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center"
        style={{ left: '50%', top: '50%' }}
      >
        <span
          className="w-5 h-5 rounded-full myth-pulse"
          style={{
            background: 'radial-gradient(circle at 35% 30%, rgba(165,243,252,0.9), rgba(34,211,238,0.4))',
            boxShadow: selected === 'commander' ? '0 0 0 3px rgba(34,211,238,0.4), 0 0 16px rgba(34,211,238,0.9)' : '0 0 14px rgba(34,211,238,0.8)',
          }}
        />
      </button>

      {ring.map(n => {
        const hex = NODE_HEX[n.state];
        const dot = n.isPriority ? 13 : 10;
        return (
          <button
            key={n.id}
            onClick={() => onSelect(n.id)}
            aria-label={n.label}
            className="absolute z-10 w-9 h-9 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
          >
            <span
              className="rounded-full"
              style={{
                width: dot, height: dot, background: hex,
                boxShadow: selected === n.id ? `0 0 0 3px ${hex}55, 0 0 12px ${hex}` : `0 0 8px ${hex}aa`,
              }}
            />
          </button>
        );
      })}
    </div>
  );
}

function PhoneBrain({ snapshot, nodes, pendingUpdates, learning, view, onEnter, onBack, selected, onSelect, onRunBrainUpdate }: {
  snapshot: MythosSnapshot; nodes: BrainNode[]; pendingUpdates: number; view: 'core' | 'map';
  learning?: LearningOpportunity[];
  onEnter: () => void; onBack: () => void; selected: string | null; onSelect: (id: string) => void;
  onRunBrainUpdate?: () => void;
}) {
  const ring = nodes.filter(n => !n.isCore);
  const selectedNode = selected ? nodes.find(n => n.id === selected) ?? null : null;
  const priority = ring.find(n => n.isPriority) ?? ring.find(n => n.id === 'teas') ?? null;

  if (view === 'core') {
    return (
      <div className="myth-glass myth-neural-bg p-5 pb-6 flex flex-col items-center text-center">
        <BrainOrb size={230} integrity={snapshot.brain.integrity} onClick={onEnter} />
        <div className="mt-4"><StatePill state={snapshot.brain.integrity} pulse={snapshot.brain.integrity === 'alert'}>{INTEGRITY_LABEL[snapshot.brain.integrity]}</StatePill></div>

        <div className="w-px h-5 my-1.5" style={{ background: 'linear-gradient(180deg, rgba(34,211,238,0.5), rgba(34,211,238,0.05))' }} />
        <div className="myth-glass-soft w-full p-3.5 text-left">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 myth-pulse flex-shrink-0" />
              <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.2em] truncate">Priority Signal</span>
            </div>
            <ConfidenceMeter confidence={snapshot.commander.confidence} />
          </div>
          <p className="text-[12px] text-slate-200 leading-relaxed line-clamp-3">{snapshot.commander.nextMove}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 w-full mt-2.5">
          {[
            { v: ring.length, l: 'systems', tone: 'text-cyan-300' },
            { v: snapshot.brain.needsAction, l: 'flagged', tone: snapshot.brain.needsAction > 0 ? 'text-yellow-400' : 'text-slate-500' },
            { v: snapshot.update.pending, l: 'pending', tone: snapshot.update.pending > 0 ? 'text-yellow-400' : 'text-slate-500' },
          ].map((s, i) => (
            <div key={i} className="myth-glass-soft py-2 px-1">
              <div className={`text-base font-bold leading-none ${s.tone}`}>{s.v}</div>
              <div className="text-[8px] font-mono text-slate-600 uppercase tracking-widest mt-1">{s.l}</div>
            </div>
          ))}
        </div>

        <button onClick={onEnter} className="mt-4 w-full py-3 rounded-xl border border-cyan-600/40 bg-cyan-500/10 text-[12px] font-mono text-cyan-200 active:bg-cyan-500/20 transition-colors">
          Enter the Brain →
        </button>
      </div>
    );
  }

  // map view (phone): mini neural web + node rail + bottom sheet.
  // The sheet lives OUTSIDE the .myth-glass card — its backdrop-filter would
  // otherwise become the containing block for position:fixed and clip the sheet.
  return (
    <>
    <div className="myth-glass myth-neural-bg relative overflow-hidden">
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <button onClick={onBack} className="text-[11px] font-mono text-slate-400 border border-slate-700/50 rounded-lg px-2.5 py-1.5 active:scale-95 transition-transform">← Brain Core</button>
          <StatePill state={snapshot.brain.integrity} pulse={snapshot.brain.integrity === 'alert'}>{INTEGRITY_LABEL[snapshot.brain.integrity]}</StatePill>
        </div>

        <MiniNeuralWeb ring={ring} priority={priority} selected={selected} onSelect={onSelect} />

        <button onClick={() => onSelect('commander')} className="myth-glass myth-glow-cyan rounded-2xl p-4 w-full text-left mb-3">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400 myth-pulse flex-shrink-0" />
            <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-[0.2em] truncate">Command Layer · next move</span>
          </div>
          <p className="text-[12px] text-slate-100 leading-snug line-clamp-2">{snapshot.commander.nextMove}</p>
        </button>

        <div className="text-[9px] font-mono text-slate-600 uppercase tracking-[0.2em] mb-2">Neural systems · swipe →</div>
        <div className="myth-rail pb-2">
          {[...ring]
            .sort((a, b) =>
              (Number(b.isPriority) - Number(a.isPriority)) ||
              (LAYER_ORDER[a.layer] - LAYER_ORDER[b.layer]) ||
              (b.urgency - a.urgency))
            .map(n => {
              const hex = NODE_HEX[n.state];
              return (
                <button
                  key={n.id}
                  onClick={() => onSelect(n.id)}
                  className="myth-glass-soft w-[176px] p-4 text-left active:scale-95 transition-transform"
                  style={{ borderColor: selected === n.id ? hex : undefined, boxShadow: selected === n.id ? `0 0 16px ${hex}44` : undefined }}
                >
                  <div className="flex items-center gap-2 mb-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: hex, boxShadow: `0 0 6px ${hex}` }} />
                    <span className="text-[10px] font-mono text-slate-200 uppercase tracking-wider truncate">{n.short}</span>
                  </div>
                  <div className={`text-[13px] font-mono font-semibold truncate leading-snug ${LANE_TEXT[n.state]}`}>{n.headline}</div>
                  <div className="text-[8px] font-mono uppercase tracking-[0.15em] mt-2 truncate" style={{ color: `${LAYER_META[n.layer].hex}cc` }}>
                    {LAYER_META[n.layer].label}{n.isPriority ? ' · priority' : ''}
                  </div>
                </button>
              );
            })}
        </div>

        <p className="text-[9px] font-mono text-slate-700 text-center mt-3">Tap a node to inspect that system</p>
      </div>
    </div>

    {/* bottom sheet — fixed to the viewport (production page, no lab frame).
        Z.sheet: above page chrome and the floating orb, below true modals (Z.modal). */}
    {selectedNode && (
      <>
        <div className="fixed inset-0" style={{ background: 'rgba(4,8,16,0.55)', zIndex: Z.sheetBackdrop }} onClick={() => onSelect('')} />
        <div className="myth-sheet fixed bottom-0 left-0 right-0 myth-glass rounded-t-2xl px-5 pt-3 pb-5 max-h-[85vh] overflow-hidden flex flex-col" style={{ boxShadow: '0 -10px 40px rgba(0,0,0,0.6)', zIndex: Z.sheet }}>
          <div className="flex justify-center mb-2 flex-shrink-0"><div className="w-10 h-1 rounded-full bg-slate-700" /></div>
          <NodeDetail
            node={selectedNode}
            pendingUpdates={pendingUpdates}
            learning={learning}
            onClose={() => onSelect('')}
            onBackToMap={() => onSelect('')}
            onRunBrainUpdate={onRunBrainUpdate}
          />
        </div>
      </>
    )}
    </>
  );
}

// ─── Main ───────────────────────────────────────────────────────────────────

export default function BrainRoomMap({ snapshot, compact, learning, onRunBrainUpdate }: {
  snapshot: MythosSnapshot;
  compact: boolean;
  learning?: LearningOpportunity[];
  onRunBrainUpdate?: () => void;
}) {
  const [view, setView] = useState<'core' | 'map'>('core');
  const [selected, setSelected] = useState<string | null>(null);

  const nodes = useMemo(() => buildBrainNodes(snapshot), [snapshot]);

  const select = (id: string) => setSelected(id === '' ? null : id);

  // Close any node detail before opening the Brain Update modal so the
  // modal (Z.modal) is never fighting the phone bottom sheet for the screen.
  const runBrainUpdate = onRunBrainUpdate
    ? () => { setSelected(null); onRunBrainUpdate(); }
    : undefined;

  if (compact) {
    return (
      <PhoneBrain
        snapshot={snapshot}
        nodes={nodes}
        pendingUpdates={snapshot.update.pending}
        learning={learning}
        view={view}
        onEnter={() => setView('map')}
        onBack={() => { setSelected(null); setView('core'); }}
        selected={selected}
        onSelect={select}
        onRunBrainUpdate={runBrainUpdate}
      />
    );
  }

  if (view === 'core') {
    return <DesktopCore snapshot={snapshot} nodes={nodes} onEnter={() => setView('map')} />;
  }

  return (
    <DesktopMap
      snapshot={snapshot}
      nodes={nodes}
      pendingUpdates={snapshot.update.pending}
      learning={learning}
      selected={selected}
      onSelect={select}
      onBack={() => { setSelected(null); setView('core'); }}
      onRunBrainUpdate={runBrainUpdate}
    />
  );
}
