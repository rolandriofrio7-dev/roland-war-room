'use client';

// KPI heatmap table: Metric | Current | Target | Δ Since Last | Status | Read
// Readout-driven: current values come ONLY from the canonical campaign readout
// (latest non-excluded snapshot, or stored fields when no snapshot exists).
// A field the latest snapshot is missing renders '—' with a "missing" read —
// it is NEVER silently filled from stale stored campaign fields.
// On mobile: stacked cards layout.

import type { MetricUpdate } from '@/lib/adsCampaignTypes';
import type { CampaignReadout, MetricKey } from '@/lib/adsReadout';
import { knownValue } from '@/lib/adsReadout';
import { scoreCpl, scoreCtr, scoreCpc, scoreCpm, scoreLpvRatio, kpiStatusColor, kpiStatusBg } from '@/lib/adsKpiScoring';
import type { KpiScore } from '@/lib/adsCampaignTypes';

interface Props {
  readout: CampaignReadout;
  /** Previous non-excluded snapshot — comparison truth for deltas. */
  prevSnap: MetricUpdate | null;
  targetCpl?: number;
}

function fmt$(v: number | null): string {
  if (v === null || v === 0) return '—';
  if (v >= 100) return `$${Math.round(v)}`;
  if (v >= 10) return `$${v.toFixed(1)}`;
  return `$${v.toFixed(2)}`;
}
function fmtPct(v: number | null): string {
  if (v === null || v === 0) return '—';
  return `${v.toFixed(2)}%`;
}

function deltaStr(v: number | undefined, prefix = '', suffix = '', decimals = 2): string {
  if (v === undefined || v === 0) return '—';
  const sign = v > 0 ? '+' : '';
  const abs = Math.abs(v);
  const num = decimals === 0 ? String(Math.round(abs)) : abs.toFixed(decimals);
  return `${sign}${v < 0 ? '-' : ''}${prefix}${num}${suffix}`;
}

function deltaColor(v: number | undefined, higherIsBetter: boolean): string {
  if (v === undefined || v === 0) return 'text-slate-600';
  if (higherIsBetter) return v > 0 ? 'text-green-400' : 'text-red-400';
  return v < 0 ? 'text-green-400' : 'text-red-400';
}

const MISSING_SCORE: KpiScore = { status: 'gray', label: 'No data', reason: 'Missing from latest snapshot' };

export default function KpiHeatmapTable({ readout, prevSnap, targetCpl }: Props) {
  const k = (key: MetricKey) => knownValue(readout, key);
  const isMissing = (key: MetricKey) => {
    const st = readout.metrics[key]?.state;
    return st === 'missing' || st === 'stale-fallback';
  };

  const curCpl = k('cpl');
  const curCtr = k('ctr');
  const curCpc = k('cpc');
  const curCpm = k('cpm');
  const curClicks = k('clicks');
  const curLpv = k('lpViews');
  const curLeads = k('leads');
  const curSpend = k('spend');
  const curImpressions = k('impressions');

  // Deltas: only between the current KNOWN value and the previous snapshot's
  // own value — never against stored fields.
  const p = prevSnap;
  const cplDelta = curCpl !== null && p?.cpl !== undefined ? +((curCpl - p.cpl).toFixed(2)) : undefined;
  const ctrDelta = curCtr !== null && p?.ctr !== undefined ? +((curCtr - p.ctr).toFixed(2)) : undefined;
  const cpcDelta = curCpc !== null && p?.cpc !== undefined ? +((curCpc - p.cpc).toFixed(2)) : undefined;
  const cpmDelta = curCpm !== null && p?.cpm !== undefined ? +((curCpm - p.cpm).toFixed(2)) : undefined;
  const lpvDelta = curLpv !== null && p?.landingPageViews !== undefined ? curLpv - p.landingPageViews : undefined;

  // Scores: gray "missing" when the latest snapshot lacks the field
  const cplScore = isMissing('cpl') || curCpl === null
    ? MISSING_SCORE
    : scoreCpl(curCpl, targetCpl, curLeads ?? 0, curSpend ?? 0);
  const ctrScore = isMissing('ctr') || curCtr === null ? MISSING_SCORE : scoreCtr(curCtr, curImpressions ?? 0);
  const cpcScore = isMissing('cpc') || curCpc === null ? MISSING_SCORE : scoreCpc(curCpc);
  const cpmScore = isMissing('cpm') || curCpm === null ? MISSING_SCORE : scoreCpm(curCpm);
  const lpvScore = curClicks !== null && curLpv !== null ? scoreLpvRatio(curClicks, curLpv) : MISSING_SCORE;

  const rows = [
    {
      metric: 'CPL',
      current: fmt$(curCpl),
      target: targetCpl ? `< $${targetCpl.toFixed(2)}` : '< $4 (default)',
      delta: deltaStr(cplDelta, '$', '', 2),
      deltaColor: deltaColor(cplDelta, false),
      score: cplScore,
    },
    {
      metric: 'CTR',
      current: fmtPct(curCtr),
      target: '> 2%',
      delta: deltaStr(ctrDelta, '', '%', 2),
      deltaColor: deltaColor(ctrDelta, true),
      score: ctrScore,
    },
    {
      metric: 'CPC',
      current: fmt$(curCpc),
      target: '< $2',
      delta: deltaStr(cpcDelta, '$', '', 2),
      deltaColor: deltaColor(cpcDelta, false),
      score: cpcScore,
    },
    {
      metric: 'CPM',
      current: fmt$(curCpm),
      target: '< $12',
      delta: deltaStr(cpmDelta, '$', '', 2),
      deltaColor: deltaColor(cpmDelta, false),
      score: cpmScore,
    },
    {
      metric: 'LP→Page',
      current: curClicks !== null && curLpv !== null && curClicks > 0 && curLpv > 0
        ? `${Math.round((curLpv / curClicks) * 100)}%` : '—',
      target: '> 80%',
      delta: lpvDelta !== undefined ? `${lpvDelta > 0 ? '+' : ''}${lpvDelta} views` : '—',
      deltaColor: lpvDelta !== undefined ? deltaColor(lpvDelta, true) : 'text-slate-600',
      score: lpvScore,
    },
  ];

  const hasAnyData = rows.some(r => r.current !== '—');
  if (!hasAnyData) return null;

  return (
    <div>
      {/* Desktop table */}
      <div className="hidden sm:block w-full">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-800/60">
              {['Metric', 'Current', 'Target', 'Δ Since Last', 'Status', 'Read'].map(h => (
                <th key={h} className="text-left py-1.5 pr-3 text-[9px] font-mono text-slate-700 uppercase tracking-widest font-normal whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.metric} className="border-b border-slate-800/30 hover:bg-white/[0.01] transition-colors">
                <td className="py-2 pr-3 font-mono font-semibold text-slate-400 text-[11px]">{row.metric}</td>
                <td className={`py-2 pr-3 font-mono font-bold text-[11px] ${kpiStatusColor(row.score.status)}`}>{row.current}</td>
                <td className="py-2 pr-3 font-mono text-[10px] text-slate-600">{row.target}</td>
                <td className={`py-2 pr-3 font-mono font-medium text-[10px] ${row.deltaColor}`}>{row.delta}</td>
                <td className="py-2 pr-3">
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-medium border ${kpiStatusBg(row.score.status)} ${kpiStatusColor(row.score.status)}`}>
                    {row.score.status}
                  </span>
                </td>
                <td className="py-2 text-[10px] text-slate-500 leading-tight" title={row.score.reason}>
                  {row.score.reason.length > 60 ? row.score.reason.slice(0, 58) + '…' : row.score.reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <div className="sm:hidden space-y-2">
        {rows.filter(r => r.current !== '—').map(row => (
          <div
            key={row.metric}
            className={`rounded-lg px-3 py-2.5 border ${kpiStatusBg(row.score.status)}`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-mono font-bold text-slate-300">{row.metric}</span>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono border ${kpiStatusBg(row.score.status)} ${kpiStatusColor(row.score.status)}`}>
                {row.score.status}
              </span>
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className={`text-sm font-mono font-bold ${kpiStatusColor(row.score.status)}`}>{row.current}</span>
              {row.delta !== '—' && (
                <span className={`text-[10px] font-mono ${row.deltaColor}`}>{row.delta}</span>
              )}
              <span className="text-[9px] font-mono text-slate-700 ml-auto">target: {row.target}</span>
            </div>
            <p className="text-[10px] text-slate-600 mt-1 leading-tight">{row.score.reason}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
