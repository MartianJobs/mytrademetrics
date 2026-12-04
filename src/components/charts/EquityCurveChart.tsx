import React, { useMemo, useState } from 'react';
import { EquityPoint, formatCompactCurrency, formatCurrency } from '../../utils/analytics';

interface EquityCurveChartProps {
  data: EquityPoint[];
  startingBalance: number;
  height?: number;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  data,
  startingBalance,
  height = 280,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 820;
  const padding = { top: 20, right: 20, bottom: 32, left: 68 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  const { minVal, maxVal, points, baselineY, isPositiveEnd } = useMemo(() => {
    if (data.length === 0) {
      return {
        minVal: startingBalance - 1000,
        maxVal: startingBalance + 1000,
        points: [],
        baselineY: padding.top + plotH / 2,
        isPositiveEnd: true,
      };
    }

    const values = [startingBalance, ...data.map((d) => d.equity)];
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = Math.max(rawMax - rawMin, 500);
    const min = rawMin - span * 0.12;
    const max = rawMax + span * 0.12;

    const scaleX = (i: number) => {
      if (data.length === 1) return padding.left + plotW / 2;
      return padding.left + (i / (data.length - 1)) * plotW;
    };
    const scaleY = (v: number) =>
      padding.top + plotH - ((v - min) / (max - min)) * plotH;

    const pts = data.map((d, idx) => ({
      ...d,
      x: scaleX(idx),
      y: scaleY(d.equity),
    }));

    const base = scaleY(startingBalance);
    const lastEq = data[data.length - 1].equity;

    return {
      minVal: min,
      maxVal: max,
      points: pts,
      baselineY: base,
      isPositiveEnd: lastEq >= startingBalance,
    };
  }, [data, startingBalance, plotW, plotH, padding.left, padding.top]);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-[#64748B] border border-dashed border-[#242D3D] rounded-lg"
        style={{ height }}
      >
        Log trades to generate your equity curve.
      </div>
    );
  }

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${(padding.top + plotH).toFixed(2)} L ${points[0].x.toFixed(2)} ${(padding.top + plotH).toFixed(2)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = minVal + (maxVal - minVal) * (1 - t);
    const y = padding.top + plotH * t;
    return { val, y };
  });

  const xLabelStep = Math.max(1, Math.ceil(points.length / 7));
  const strokeColor = isPositiveEnd ? '#10B981' : '#EF4444';
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="equityAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTicks.map((tick, i) => (
          <g key={i}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={tick.y}
              y2={tick.y}
              stroke="#1E2634"
              strokeWidth="1"
            />
            <text
              x={padding.left - 10}
              y={tick.y + 4}
              textAnchor="end"
              fill="#64748B"
              fontSize="11"
              className="font-mono tabular-nums"
            >
              {formatCompactCurrency(tick.val)}
            </text>
          </g>
        ))}

        {/* Starting balance baseline */}
        <line
          x1={padding.left}
          x2={width - padding.right}
          y1={baselineY}
          y2={baselineY}
          stroke="#475569"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* Area & Line */}
        {areaPath && <path d={areaPath} fill="url(#equityAreaGrad)" />}
        <path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* X-axis labels */}
        {points.map((p, idx) => {
          const isLast = idx === points.length - 1;
          if (idx % xLabelStep !== 0 && !isLast) return null;
          return (
            <text
              key={p.date}
              x={p.x}
              y={height - 8}
              textAnchor="middle"
              fill="#64748B"
              fontSize="11"
              className="font-mono tabular-nums"
            >
              {p.label}
            </text>
          );
        })}

        {/* Data points & hover hitboxes */}
        {points.map((p, idx) => {
          const isHovered = hoverIdx === idx;
          return (
            <g key={p.date}>
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 5 : 2.5}
                fill={isHovered ? '#F8FAFC' : strokeColor}
                stroke={strokeColor}
                strokeWidth={isHovered ? 2.5 : 0}
              />
              <rect
                x={p.x - plotW / Math.max(points.length * 2, 2)}
                y={padding.top}
                width={plotW / Math.max(points.length, 1)}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}

        {/* Hover vertical crosshair */}
        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padding.top}
            y2={padding.top + plotH}
            stroke="#64748B"
            strokeWidth="1"
            strokeDasharray="3 3"
            pointerEvents="none"
          />
        )}
      </svg>

      {/* Interactive Tooltip */}
      {activePoint && (
        <div
          className="pointer-events-none absolute top-2 z-20 rounded-lg border border-[#2D3748] bg-[#0F141C]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-sm"
          style={{
            left:
              activePoint.x > width * 0.62
                ? undefined
                : `${Math.min(82, Math.max(8, (activePoint.x / width) * 100))}%`,
            right:
              activePoint.x > width * 0.62
                ? `${Math.max(4, 100 - (activePoint.x / width) * 100)}%`
                : undefined,
          }}
        >
          <div className="text-xs text-[#94A3B8] font-mono tabular-nums mb-1">
            {activePoint.date} · {activePoint.tradeCount}{' '}
            {activePoint.tradeCount === 1 ? 'trade' : 'trades'}
          </div>
          <div className="flex items-center justify-between gap-5 text-xs">
            <span className="text-[#94A3B8]">Equity</span>
            <span className="font-mono font-semibold text-[#F1F5F9] tabular-nums">
              {formatCurrency(activePoint.equity)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-5 text-xs mt-0.5">
            <span className="text-[#94A3B8]">Day P&L</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                activePoint.dailyPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
              }`}
            >
              {formatCurrency(activePoint.dailyPnl, true)}
            </span>
          </div>
          {activePoint.drawdown > 0 && (
            <div className="flex items-center justify-between gap-5 text-xs mt-0.5">
              <span className="text-[#94A3B8]">Drawdown</span>
              <span className="font-mono text-[#F59E0B] tabular-nums">
                -{formatCurrency(activePoint.drawdown)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
