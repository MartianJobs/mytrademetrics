import React, { useMemo, useState } from 'react';
import { EquityPoint, formatCompactCurrency, formatCurrency } from '../../utils/analytics';

interface DailyPnlBarChartProps {
  data: EquityPoint[];
  height?: number;
}

export const DailyPnlBarChart: React.FC<DailyPnlBarChartProps> = ({
  data,
  height = 220,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 540;
  const padding = { top: 18, right: 16, bottom: 28, left: 58 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  const recentData = useMemo(() => data.slice(-16), [data]);

  const { maxAbs, zeroY, bars } = useMemo(() => {
    if (recentData.length === 0) {
      return { maxAbs: 1000, zeroY: padding.top + plotH / 2, bars: [] };
    }
    const maxVal = Math.max(
      ...recentData.map((d) => Math.abs(d.dailyPnl)),
      500,
    );
    const paddedMax = maxVal * 1.15;
    const zY = padding.top + plotH / 2;
    const slotW = plotW / recentData.length;
    const barW = Math.min(24, Math.max(6, slotW * 0.62));

    const items = recentData.map((d, idx) => {
      const barH = (Math.abs(d.dailyPnl) / paddedMax) * (plotH / 2);
      const x = padding.left + idx * slotW + (slotW - barW) / 2;
      const y = d.dailyPnl >= 0 ? zY - barH : zY;
      return {
        ...d,
        x,
        y,
        w: barW,
        h: Math.max(2, barH),
        centerX: x + barW / 2,
      };
    });

    return { maxAbs: paddedMax, zeroY: zY, bars: items };
  }, [recentData, plotW, plotH, padding.left, padding.top]);

  if (recentData.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-[#64748B] border border-dashed border-[#242D3D] rounded-lg"
        style={{ height }}
      >
        No daily P&L records yet.
      </div>
    );
  }

  const activeBar = hoverIdx !== null ? bars[hoverIdx] : null;
  const step = Math.max(1, Math.ceil(bars.length / 6));

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Top / Zero / Bottom lines */}
        {[
          { y: padding.top, val: maxAbs },
          { y: zeroY, val: 0 },
          { y: padding.top + plotH, val: -maxAbs },
        ].map((line, idx) => (
          <g key={idx}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={line.y}
              y2={line.y}
              stroke={line.val === 0 ? '#334155' : '#1E2634'}
              strokeWidth="1"
            />
            <text
              x={padding.left - 8}
              y={line.y + 4}
              textAnchor="end"
              fill="#64748B"
              fontSize="10.5"
              className="font-mono tabular-nums"
            >
              {line.val === 0 ? '$0' : formatCompactCurrency(line.val, true)}
            </text>
          </g>
        ))}

        {bars.map((b, idx) => {
          const isPos = b.dailyPnl >= 0;
          const isHovered = hoverIdx === idx;
          return (
            <g
              key={b.date}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
            >
              <rect
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                rx={2}
                fill={isPos ? '#10B981' : '#EF4444'}
                fillOpacity={isHovered ? 1 : 0.85}
              />
              {(idx % step === 0 || idx === bars.length - 1) && (
                <text
                  x={b.centerX}
                  y={height - 6}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="10"
                  className="font-mono tabular-nums"
                >
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {activeBar && (
        <div
          className="pointer-events-none absolute top-2 z-20 rounded-lg border border-[#2D3748] bg-[#0F141C]/95 px-3 py-2 shadow-xl"
          style={{
            left: activeBar.centerX > width * 0.6 ? undefined : `${(activeBar.centerX / width) * 100}%`,
            right: activeBar.centerX > width * 0.6 ? `${100 - (activeBar.centerX / width) * 100}%` : undefined,
          }}
        >
          <div className="text-xs font-mono text-[#94A3B8] tabular-nums">
            {activeBar.date} · {activeBar.tradeCount} {activeBar.tradeCount === 1 ? 'trade' : 'trades'}
          </div>
          <div
            className={`text-sm font-mono font-semibold tabular-nums mt-0.5 ${
              activeBar.dailyPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {formatCurrency(activeBar.dailyPnl, true)}
          </div>
        </div>
      )}
    </div>
  );
};
