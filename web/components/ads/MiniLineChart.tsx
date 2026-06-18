'use client';

// Dot-line chart for snapshot trends (CPL over time, Spend over time, etc.)
// Uses SVG viewBox — no overflow possible.

interface Point {
  label: string; // x-axis label (date or snapshot #)
  value: number;
}

interface MiniLineChartProps {
  data: Point[];
  prefix?: string;
  suffix?: string;
  target?: [number, number]; // green target band [min, max]
  height?: number;
  color?: string;
  emptyLabel?: string;
}

function fmtVal(v: number, prefix: string, suffix: string): string {
  if (!isFinite(v) || v === 0) return '';
  if (prefix === '$') {
    if (v >= 100) return `$${Math.round(v)}`;
    if (v >= 10) return `$${v.toFixed(1)}`;
    return `$${v.toFixed(2)}`;
  }
  if (suffix === '%') return `${v.toFixed(1)}%`;
  const n = v >= 1000 ? `${(v / 1000).toFixed(1)}k`
    : v >= 100 ? String(Math.round(v))
    : v >= 10 ? v.toFixed(1)
    : v.toFixed(2);
  return `${prefix}${n}${suffix}`;
}

export default function MiniLineChart({
  data,
  prefix = '',
  suffix = '',
  target,
  height = 80,
  color = '#22d3ee',
  emptyLabel = 'Need 2+ snapshots to show trend.',
}: MiniLineChartProps) {
  // Need at least 2 points for a line
  if (!data || data.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-center px-3"
        style={{ height, color: 'rgba(100,116,139,0.5)', fontSize: 9, fontFamily: 'JetBrains Mono, monospace' }}
      >
        {emptyLabel}
      </div>
    );
  }

  // Virtual coordinate space — 200 wide × height tall
  const VW = 200;
  const VH = height;
  const PAD_X = 12;       // left/right padding so dots are not clipped
  const LABEL_TOP = 12;   // space for value labels above dots
  const LABEL_BOTTOM = 12; // space for date labels below
  const CHART_TOP = LABEL_TOP;
  const CHART_BOTTOM = VH - LABEL_BOTTOM;
  const CHART_H = CHART_BOTTOM - CHART_TOP;

  const validValues = data.map(d => d.value).filter(v => isFinite(v) && v > 0);
  if (validValues.length < 2) {
    return (
      <div className="flex items-center justify-center text-center px-3"
        style={{ height, color: 'rgba(100,116,139,0.5)', fontSize: 9, fontFamily: 'JetBrains Mono, monospace' }}>
        {emptyLabel}
      </div>
    );
  }

  const rawMax = Math.max(...validValues);
  const rawMin = Math.min(...validValues);
  // Add some margin so dots don't touch top/bottom of chart area
  const margin = (rawMax - rawMin) * 0.15 || rawMax * 0.1;
  const maxV = rawMax + margin;
  const minV = Math.max(0, rawMin - margin);
  const rangeV = maxV - minV || 1;

  const pts = data.map((d, i) => {
    const x = PAD_X + (i / (data.length - 1)) * (VW - PAD_X * 2);
    const y = isFinite(d.value) && d.value > 0
      ? CHART_BOTTOM - ((d.value - minV) / rangeV) * CHART_H
      : CHART_BOTTOM;
    return { x, y, value: d.value, label: d.label };
  });

  const polyPts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // Target band
  let targetY1 = 0, targetY2 = 0, showTarget = false;
  if (target) {
    const ty1 = CHART_BOTTOM - ((target[1] - minV) / rangeV) * CHART_H;
    const ty2 = CHART_BOTTOM - ((target[0] - minV) / rangeV) * CHART_H;
    targetY1 = Math.min(ty1, ty2);
    targetY2 = Math.max(ty1, ty2);
    showTarget = targetY2 > CHART_TOP && targetY1 < CHART_BOTTOM;
  }

  return (
    <div style={{ height }} className="relative w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${VW} ${VH}`}
        width="100%"
        height={VH}
        preserveAspectRatio="none"
      >
        {/* Target band */}
        {showTarget && (
          <rect
            x={0}
            y={Math.max(CHART_TOP, targetY1)}
            width={VW}
            height={Math.min(CHART_H, targetY2 - targetY1)}
            fill="rgba(74,222,128,0.08)"
          />
        )}

        {/* Subtle baseline */}
        <line
          x1={PAD_X} y1={CHART_BOTTOM}
          x2={VW - PAD_X} y2={CHART_BOTTOM}
          stroke="rgba(51,65,85,0.3)" strokeWidth={0.5}
        />

        {/* Connecting line */}
        <polyline
          points={polyPts}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.6}
        />

        {/* Gradient fill under line */}
        <defs>
          <linearGradient id={`line-fill-${color.replace('#','')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.15} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <polygon
          points={`${pts[0].x},${CHART_BOTTOM} ${polyPts} ${pts[pts.length-1].x},${CHART_BOTTOM}`}
          fill={`url(#line-fill-${color.replace('#','')})`}
        />

        {/* Dots, value labels, date labels */}
        {pts.map((p, i) => {
          const isLatest = i === pts.length - 1;
          const valLabel = fmtVal(p.value, prefix, suffix);
          // Value label: above dot, clamped to chart top
          const labelY = Math.max(p.y - 4, LABEL_TOP - 1);

          return (
            <g key={i}>
              {/* Value label above dot */}
              {valLabel && (
                <text
                  x={p.x} y={labelY}
                  textAnchor="middle"
                  fontSize={isLatest ? 7.5 : 6}
                  fontWeight={isLatest ? 'bold' : 'normal'}
                  fill={isLatest ? 'rgba(226,232,240,0.95)' : 'rgba(148,163,184,0.65)'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {valLabel}
                </text>
              )}

              {/* Dot */}
              <circle
                cx={p.x} cy={p.y}
                r={isLatest ? 3.5 : 2.5}
                fill={isLatest ? color : '#0a0e17'}
                stroke={color}
                strokeWidth={1.5}
                opacity={isLatest ? 1 : 0.7}
              />

              {/* Date label below */}
              <text
                x={p.x} y={VH - 2}
                textAnchor="middle"
                fontSize={6}
                fill="rgba(100,116,139,0.7)"
                fontFamily="JetBrains Mono, monospace"
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
