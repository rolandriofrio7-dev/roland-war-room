'use client';

// Horizontal bar comparison chart — use for creative/ad-set ranked comparisons.
// For time-series snapshots, use MiniLineChart instead.

interface MiniBarChartProps {
  data: Array<{ label: string; value: number }>;
  height?: number;
  color?: string;
  prefix?: string;
  suffix?: string;
  goodRange?: [number, number];
  badAbove?: number;
}

function fmtBarVal(v: number, prefix: string, suffix: string): string {
  if (v <= 0) return '';
  if (prefix === '$') {
    if (v >= 100) return `$${Math.round(v)}`;
    if (v >= 10) return `$${v.toFixed(1)}`;
    return `$${v.toFixed(2)}`;
  }
  const n = v >= 1000 ? `${(v / 1000).toFixed(1)}k`
    : v >= 100 ? String(Math.round(v))
    : v >= 10 ? v.toFixed(1)
    : v.toFixed(2);
  return `${prefix}${n}${suffix}`;
}

export default function MiniBarChart({
  data,
  height = 70,
  color = '#22d3ee',
  prefix = '',
  suffix = '',
  goodRange,
  badAbove,
}: MiniBarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-[10px] font-mono text-slate-700 uppercase tracking-widest"
        style={{ height }}
      >
        No data
      </div>
    );
  }

  const values = data.map(d => d.value).filter(v => isFinite(v) && v >= 0);
  if (values.length === 0) return null;

  // Virtual coordinate space — all math stays inside, no overflow possible.
  const VW = 200;
  const LABEL_TOP = 13;   // space above bars for value labels
  const LABEL_BOTTOM = 13; // space below bars for date labels
  const BAR_AREA_H = height - LABEL_TOP - LABEL_BOTTOM;
  const max = Math.max(...values, 0.001);
  const slotW = VW / data.length;
  const barW = slotW * 0.65;
  const barOffset = slotW * 0.175; // center bar in slot

  return (
    // overflow-hidden: viewBox clips everything to container bounds
    <div style={{ height }} className="relative w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${VW} ${height}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
      >
        {data.map((d, i) => {
          const bh = Math.max((d.value / max) * BAR_AREA_H, 2);
          const barX = i * slotW + barOffset;
          const barY = height - LABEL_BOTTOM - bh;
          const cx = (i + 0.5) * slotW;

          let fill = color;
          if (goodRange && d.value >= goodRange[0] && d.value <= goodRange[1]) fill = '#4ade80';
          else if (badAbove && d.value > badAbove) fill = '#f87171';

          const valLabel = fmtBarVal(d.value, prefix, suffix);

          return (
            <g key={i}>
              {/* Bar */}
              <rect
                x={barX} y={barY}
                width={barW} height={bh}
                rx={1.5}
                fill={fill}
                fillOpacity={0.7}
              />
              {/* Value label above bar — clamped to stay inside */}
              {valLabel && (
                <text
                  x={cx}
                  y={Math.max(barY - 2, LABEL_TOP - 2)}
                  textAnchor="middle"
                  fontSize={7}
                  fill="rgba(226,232,240,0.75)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {valLabel}
                </text>
              )}
              {/* Date / x-axis label */}
              <text
                x={cx}
                y={height - 2}
                textAnchor="middle"
                fontSize={7}
                fill="rgba(100,116,139,0.8)"
                fontFamily="JetBrains Mono, monospace"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
