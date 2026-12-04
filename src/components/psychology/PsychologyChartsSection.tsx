import React, { useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import {
  BehavioralChartsData,
  getEmotionBadgeStyles,
  scoreColorClass,
} from '../../utils/psychologyJournalHelpers';

interface PsychologyChartsSectionProps {
  charts: BehavioralChartsData;
}

const toneHex = (tone: 'positive' | 'neutral' | 'elevated' | 'friction'): string => {
  switch (tone) {
    case 'positive':
      return '#10B981';
    case 'elevated':
      return '#F59E0B';
    case 'friction':
      return '#EF4444';
    default:
      return '#64748B';
  }
};

export const PsychologyChartsSection: React.FC<PsychologyChartsSectionProps> = ({
  charts,
}) => {
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [hoveredRuleIdx, setHoveredRuleIdx] = useState<number | null>(null);
  const [hoveredStressIdx, setHoveredStressIdx] = useState<number | null>(null);
  const [hoveredConfIdx, setHoveredConfIdx] = useState<number | null>(null);

  const maxEmotionCount = Math.max(
    1,
    ...charts.emotionDistribution.map((d) => d.count),
  );
  const maxMistakeCount = Math.max(
    1,
    ...charts.frequentMistakes.map((m) => m.count),
  );

  return (
    <div className="space-y-5">
      {/* Association-Only Notice */}
      <div className="rounded-lg border border-[#242D3D] bg-[#11161F] px-4 py-3 flex items-start gap-2.5 text-xs text-[#94A3B8]">
        <Info className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="text-[#F1F5F9] font-medium">Association Analytics Only:</span>{' '}
          Charts summarize observed correlations across your logged entries. They describe behavioral
          patterns and never infer causation or penalize process scores for losing outcomes.
        </p>
      </div>

      {/* Row 1: Emotion Distribution + Frequent Behavioral Mistakes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Emotional State Distribution */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Emotional State Distribution
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Share of pre-trade emotional tags across filtered entries
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {charts.emotionDistribution.reduce((s, d) => s + d.count, 0)} tagged
            </span>
          </div>

          {charts.emotionDistribution.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              No emotional states logged in this scope yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {charts.emotionDistribution.slice(0, 8).map((row) => {
                const widthPct = (row.count / maxEmotionCount) * 100;
                const styles = getEmotionBadgeStyles(row.emotion);
                return (
                  <div
                    key={row.emotion}
                    className="group space-y-1"
                    title={`${row.emotion}: ${row.count} entries (${row.pct}%)`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-medium ${styles.text}`}>{row.emotion}</span>
                      <span className="font-mono text-[#CBD5E1] tabular-nums">
                        {row.count} · {row.pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-sm bg-[#0A0D12] overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{
                          width: `${Math.max(4, widthPct)}%`,
                          backgroundColor: toneHex(row.tone),
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Most Frequent Behavioral Mistakes */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Most Frequent Behavioral Mistakes
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Rule violations and friction tags recorded during execution
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {charts.frequentMistakes.reduce((s, m) => s + m.count, 0)} flags
            </span>
          </div>

          {charts.frequentMistakes.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#10B981]">
              Zero behavioral mistakes recorded in this scope.
            </div>
          ) : (
            <div className="space-y-2.5">
              {charts.frequentMistakes.slice(0, 8).map((m) => (
                <div
                  key={m.label}
                  className="space-y-1"
                  title={`${m.label}: ${m.count} occurrences (${m.pct}% of entries)`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#F1F5F9] font-medium">{m.label}</span>
                    <span className="font-mono text-[#FCA5A5] tabular-nums">
                      {m.count}× ({m.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-sm bg-[#0A0D12] overflow-hidden">
                    <div
                      className="h-full rounded-sm bg-[#EF4444]/80"
                      style={{
                        width: `${Math.max(5, (m.count / maxMistakeCount) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Emotional State Trends Over Time + Rule Adherence Over Time (Interactive SVG Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 3. Emotional State Trends Over Time */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Emotional State Trends Over Time
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Daily emotional tone mix (steady vs. elevated vs. high-friction)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#94A3B8] shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-[#10B981]" /> Steady
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-[#F59E0B]" /> Alert
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-[#EF4444]" /> Friction
              </span>
            </div>
          </div>

          {charts.emotionTrendsOverTime.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              Not enough dated entries yet.
            </div>
          ) : (
            <div className="relative">
              {hoveredTrendIdx !== null && charts.emotionTrendsOverTime[hoveredTrendIdx] && (
                <div className="mb-2 px-3 py-1.5 rounded border border-[#334155] bg-[#0A0D12] text-xs font-mono flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#F1F5F9]">
                    {charts.emotionTrendsOverTime[hoveredTrendIdx].date} · Top:{' '}
                    {charts.emotionTrendsOverTime[hoveredTrendIdx].topEmotion}
                  </span>
                  <span className="text-[#94A3B8] tabular-nums">
                    Steady {charts.emotionTrendsOverTime[hoveredTrendIdx].positiveCount} · Alert{' '}
                    {charts.emotionTrendsOverTime[hoveredTrendIdx].elevatedCount} · Friction{' '}
                    {charts.emotionTrendsOverTime[hoveredTrendIdx].frictionCount}
                  </span>
                </div>
              )}

              <svg
                viewBox="0 0 420 150"
                className="w-full h-40 overflow-visible"
                role="img"
                aria-label="Emotional state trends over time"
              >
                {[0, 0.5, 1].map((g) => (
                  <line
                    key={g}
                    x1={24}
                    x2={410}
                    y1={120 - g * 96}
                    y2={120 - g * 96}
                    stroke="#1E293B"
                    strokeDasharray="3 3"
                  />
                ))}
                {(() => {
                  const pts = charts.emotionTrendsOverTime.slice(-14);
                  const maxTot = Math.max(1, ...pts.map((p) => p.total));
                  const slotW = 380 / Math.max(1, pts.length);
                  const barW = Math.min(22, Math.max(8, slotW * 0.6));
                  return pts.map((pt, idx) => {
                    const x = 28 + idx * slotW + (slotW - barW) / 2;
                    const hPos = (pt.positiveCount / maxTot) * 96;
                    const hElev = (pt.elevatedCount / maxTot) * 96;
                    const hFric = (pt.frictionCount / maxTot) * 96;
                    const other = Math.max(
                      0,
                      pt.total - pt.positiveCount - pt.elevatedCount - pt.frictionCount,
                    );
                    const hOther = (other / maxTot) * 96;
                    let yCursor = 120;
                    const rects: React.ReactNode[] = [];
                    if (hPos > 0) {
                      yCursor -= hPos;
                      rects.push(
                        <rect
                          key="pos"
                          x={x}
                          y={yCursor}
                          width={barW}
                          height={hPos}
                          fill="#10B981"
                          rx={1}
                        />,
                      );
                    }
                    if (hOther > 0) {
                      yCursor -= hOther;
                      rects.push(
                        <rect
                          key="oth"
                          x={x}
                          y={yCursor}
                          width={barW}
                          height={hOther}
                          fill="#64748B"
                          rx={1}
                        />,
                      );
                    }
                    if (hElev > 0) {
                      yCursor -= hElev;
                      rects.push(
                        <rect
                          key="elev"
                          x={x}
                          y={yCursor}
                          width={barW}
                          height={hElev}
                          fill="#F59E0B"
                          rx={1}
                        />,
                      );
                    }
                    if (hFric > 0) {
                      yCursor -= hFric;
                      rects.push(
                        <rect
                          key="fric"
                          x={x}
                          y={yCursor}
                          width={barW}
                          height={hFric}
                          fill="#EF4444"
                          rx={1}
                        />,
                      );
                    }
                    return (
                      <g
                        key={pt.date}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredTrendIdx(idx)}
                        onMouseLeave={() => setHoveredTrendIdx(null)}
                        onFocus={() => setHoveredTrendIdx(idx)}
                        tabIndex={0}
                      >
                        <rect
                          x={28 + idx * slotW}
                          y={16}
                          width={slotW}
                          height={112}
                          fill="transparent"
                        />
                        {rects}
                        {(idx === 0 || idx === pts.length - 1 || idx % 3 === 0) && (
                          <text
                            x={x + barW / 2}
                            y={138}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#64748B"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {pt.date.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  });
                })()}
              </svg>
            </div>
          )}
        </section>

        {/* 4. Rule Adherence Over Time */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Rule Adherence Over Time
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Daily average rule adherence score (0–10 scale)
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {charts.ruleAdherenceOverTime.length} session dates
            </span>
          </div>

          {charts.ruleAdherenceOverTime.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              No rule-compliance checks recorded yet.
            </div>
          ) : (
            <div>
              {hoveredRuleIdx !== null && charts.ruleAdherenceOverTime[hoveredRuleIdx] && (
                <div className="mb-2 px-3 py-1.5 rounded border border-[#334155] bg-[#0A0D12] text-xs font-mono flex items-center justify-between">
                  <span className="text-[#F1F5F9]">
                    {charts.ruleAdherenceOverTime[hoveredRuleIdx].date}
                  </span>
                  <span className="text-[#10B981] tabular-nums">
                    Rule Score {charts.ruleAdherenceOverTime[hoveredRuleIdx].avgRuleAdherence}/10 ·{' '}
                    {charts.ruleAdherenceOverTime[hoveredRuleIdx].entryCount} entry(s)
                  </span>
                </div>
              )}

              <svg
                viewBox="0 0 420 150"
                className="w-full h-40 overflow-visible"
                role="img"
                aria-label="Rule adherence trend over time"
              >
                {[0, 5, 10].map((v) => {
                  const y = 120 - (v / 10) * 96;
                  return (
                    <g key={v}>
                      <line
                        x1={28}
                        x2={410}
                        y1={y}
                        y2={y}
                        stroke="#1E293B"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={20}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="9"
                        fill="#64748B"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {v}
                      </text>
                    </g>
                  );
                })}
                {(() => {
                  const pts = charts.ruleAdherenceOverTime.slice(-14);
                  const step = pts.length > 1 ? 370 / (pts.length - 1) : 0;
                  const coords = pts.map((p, idx) => ({
                    x: pts.length === 1 ? 210 : 34 + idx * step,
                    y: 120 - (p.avgRuleAdherence / 10) * 96,
                    p,
                    idx,
                  }));
                  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
                  return (
                    <>
                      {coords.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#3B82F6"
                          strokeWidth="2"
                          points={polyline}
                        />
                      )}
                      {coords.map((c) => (
                        <g
                          key={c.p.date}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredRuleIdx(c.idx)}
                          onMouseLeave={() => setHoveredRuleIdx(null)}
                          onFocus={() => setHoveredRuleIdx(c.idx)}
                          tabIndex={0}
                        >
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={hoveredRuleIdx === c.idx ? 5.5 : 4}
                            fill={
                              c.p.avgRuleAdherence >= 7.5
                                ? '#10B981'
                                : c.p.avgRuleAdherence >= 5
                                ? '#F59E0B'
                                : '#EF4444'
                            }
                            stroke="#0A0D12"
                            strokeWidth="1.5"
                          />
                          {(c.idx === 0 || c.idx === coords.length - 1 || c.idx % 3 === 0) && (
                            <text
                              x={c.x}
                              y={138}
                              textAnchor="middle"
                              fontSize="9"
                              fill="#64748B"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {c.p.date.slice(5)}
                            </text>
                          )}
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Stress (1-5) vs Execution Quality + Confidence (1-5) vs Execution Quality */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 5. Stress vs Execution Quality */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Stress Level vs. Execution Quality
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Mean execution quality (0–10) grouped by pre-trade stress (1–5)
              </p>
            </div>
          </div>

          {hoveredStressIdx !== null && charts.stressVsExecution[hoveredStressIdx] && (
            <div className="px-3 py-1.5 rounded border border-[#334155] bg-[#0A0D12] text-xs font-mono flex items-center justify-between">
              <span className="text-[#F1F5F9]">
                Stress {charts.stressVsExecution[hoveredStressIdx].label}
              </span>
              <span className="text-[#CBD5E1] tabular-nums">
                Exec {charts.stressVsExecution[hoveredStressIdx].avgExecutionQuality ?? '—'}/10 ·
                n={charts.stressVsExecution[hoveredStressIdx].count}
              </span>
            </div>
          )}

          <div className="grid grid-cols-5 gap-2 items-end h-36 pt-4">
            {charts.stressVsExecution.map((bucket, idx) => {
              const score = bucket.avgExecutionQuality;
              const barH = score !== null ? Math.max(8, (score / 10) * 88) : 4;
              return (
                <div
                  key={bucket.level}
                  onMouseEnter={() => setHoveredStressIdx(idx)}
                  onMouseLeave={() => setHoveredStressIdx(null)}
                  className="flex flex-col items-center justify-end h-full cursor-pointer group"
                >
                  <span className="text-[11px] font-mono tabular-nums text-[#CBD5E1] mb-1">
                    {score !== null ? score.toFixed(1) : '—'}
                  </span>
                  <div className="w-full max-w-[40px] rounded-t-sm bg-[#0A0D12] flex items-end justify-center h-[88px] border-b border-[#242D3D]">
                    <div
                      className="w-full rounded-t-sm transition-all"
                      style={{
                        height: `${barH}px`,
                        backgroundColor:
                          score === null
                            ? '#1E293B'
                            : score >= 7.5
                            ? '#10B981'
                            : score >= 5
                            ? '#F59E0B'
                            : '#EF4444',
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-[#94A3B8] mt-1.5">
                    S{bucket.level}
                  </span>
                  <span className="text-[10px] font-mono text-[#64748B]">
                    n={bucket.count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. Confidence vs Execution Quality */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Confidence Level vs. Execution Quality
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Mean execution quality (0–10) grouped by pre-trade confidence (1–5)
              </p>
            </div>
          </div>

          {hoveredConfIdx !== null && charts.confidenceVsExecution[hoveredConfIdx] && (
            <div className="px-3 py-1.5 rounded border border-[#334155] bg-[#0A0D12] text-xs font-mono flex items-center justify-between">
              <span className="text-[#F1F5F9]">
                Confidence {charts.confidenceVsExecution[hoveredConfIdx].label}
              </span>
              <span className="text-[#CBD5E1] tabular-nums">
                Exec {charts.confidenceVsExecution[hoveredConfIdx].avgExecutionQuality ?? '—'}/10 ·
                n={charts.confidenceVsExecution[hoveredConfIdx].count}
              </span>
            </div>
          )}

          <div className="grid grid-cols-5 gap-2 items-end h-36 pt-4">
            {charts.confidenceVsExecution.map((bucket, idx) => {
              const score = bucket.avgExecutionQuality;
              const barH = score !== null ? Math.max(8, (score / 10) * 88) : 4;
              return (
                <div
                  key={bucket.level}
                  onMouseEnter={() => setHoveredConfIdx(idx)}
                  onMouseLeave={() => setHoveredConfIdx(null)}
                  className="flex flex-col items-center justify-end h-full cursor-pointer group"
                >
                  <span className="text-[11px] font-mono tabular-nums text-[#CBD5E1] mb-1">
                    {score !== null ? score.toFixed(1) : '—'}
                  </span>
                  <div className="w-full max-w-[40px] rounded-t-sm bg-[#0A0D12] flex items-end justify-center h-[88px] border-b border-[#242D3D]">
                    <div
                      className="w-full rounded-t-sm transition-all"
                      style={{
                        height: `${barH}px`,
                        backgroundColor:
                          score === null
                            ? '#1E293B'
                            : score >= 7.5
                            ? '#3B82F6'
                            : score >= 5
                            ? '#F59E0B'
                            : '#EF4444',
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-[#94A3B8] mt-1.5">
                    C{bucket.level}
                  </span>
                  <span className="text-[10px] font-mono text-[#64748B]">
                    n={bucket.count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 4: Account Comparison + Before vs After Emotional Changes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 7. Psychology Comparison Between Accounts */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
              Account Psychology Comparison
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Discipline &amp; emotional control isolated per trading account
            </p>
          </div>

          {charts.accountComparison.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              No account-linked entries in this range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#242D3D] text-[#64748B] text-left">
                    <th className="py-2 font-medium">Account</th>
                    <th className="py-2 font-medium text-right">Entries</th>
                    <th className="py-2 font-medium text-right">Control</th>
                    <th className="py-2 font-medium text-right">Rules</th>
                    <th className="py-2 font-medium text-right">Top State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2634] font-mono tabular-nums">
                  {charts.accountComparison.map((acc) => (
                    <tr key={acc.accountId}>
                      <td className="py-2.5 pr-2 font-sans">
                        <div className="text-[#F1F5F9] font-medium truncate max-w-[160px]">
                          {acc.accountLabel}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate max-w-[160px]">
                          {acc.brokerName}
                        </div>
                      </td>
                      <td className="py-2.5 text-right text-[#CBD5E1]">{acc.entryCount}</td>
                      <td
                        className={`py-2.5 text-right font-semibold ${scoreColorClass(
                          acc.avgEmotionalControl,
                        )}`}
                      >
                        {acc.avgEmotionalControl?.toFixed(1) ?? '—'}
                      </td>
                      <td
                        className={`py-2.5 text-right font-semibold ${scoreColorClass(
                          acc.avgRuleAdherence,
                        )}`}
                      >
                        {acc.avgRuleAdherence?.toFixed(1) ?? '—'}
                      </td>
                      <td className="py-2.5 text-right font-sans text-[#CBD5E1]">
                        {acc.topEmotion}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 8. Before-Trade vs. After-Trade Emotional Changes */}
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Before-Trade vs. After-Trade Emotional Shifts
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Paired transitions between entry mindset and post-trade reaction
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {charts.transitionSummary.totalPaired} paired
            </span>
          </div>

          {charts.transitionSummary.totalPaired === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              Log both a Pre-Trade emotional state and a Post-Trade reaction to view transitions.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div className="px-3 py-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[11px] font-sans text-[#94A3B8] block">Steady</span>
                  <span className="text-base font-bold text-[#F1F5F9]">
                    {charts.transitionSummary.steadyCount}
                  </span>
                </div>
                <div className="px-3 py-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[11px] font-sans text-[#94A3B8] block">Improved</span>
                  <span className="text-base font-bold text-[#10B981]">
                    {charts.transitionSummary.improvedCount}
                  </span>
                </div>
                <div className="px-3 py-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[11px] font-sans text-[#94A3B8] block">Strained</span>
                  <span className="text-base font-bold text-[#F59E0B]">
                    {charts.transitionSummary.strainedCount}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[#1E2634]">
                {charts.beforeAfterTransitions.slice(0, 6).map((tr) => {
                  const fromS = getEmotionBadgeStyles(tr.fromEmotion);
                  const toS = getEmotionBadgeStyles(tr.toReaction);
                  return (
                    <div
                      key={`${tr.fromEmotion}-${tr.toReaction}`}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${fromS.text}`}>{tr.fromEmotion}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                        <span className={`font-medium ${toS.text}`}>{tr.toReaction}</span>
                      </div>
                      <span className="font-mono text-[#CBD5E1] tabular-nums">
                        {tr.count}×
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
