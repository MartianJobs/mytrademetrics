import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Brain, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { PsychologyEntry, Trade, TradePsychologyRecord } from '../../types/trading';
import { formatCompactCurrency, formatCurrency, getTradeOutcome } from '../../utils/analytics';
import { computePsychologyScores } from '../../utils/psychologyAnalytics';

interface TradingCalendarViewProps {
  trades: Trade[];
  psychologyEntries: PsychologyEntry[];
  tradeRecords?: TradePsychologyRecord[];
  onSelectTrade: (trade: Trade) => void;
  onLogTradeOnDate: (date: string) => void;
  onAssessTradePsychology?: (trade: Trade) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TradingCalendarView: React.FC<TradingCalendarViewProps> = ({
  trades,
  psychologyEntries,
  tradeRecords = [],
  onSelectTrade,
  onLogTradeOnDate,
  onAssessTradePsychology,
}) => {
  // Default to the month of the most recent trade, or the current real calendar month
  const initialMonth = useMemo(() => {
    if (trades.length > 0) {
      const latest = trades.reduce((m, t) => (t.date > m ? t.date : m), trades[0].date);
      const [y, mo] = latest.split('-').map(Number);
      return { year: y, month: mo - 1, date: latest };
    }
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      date: now.toISOString().slice(0, 10),
    };
  }, [trades]);

  const [year, setYear] = useState(initialMonth.year);
  const [month, setMonth] = useState(initialMonth.month);
  const [selectedDate, setSelectedDate] = useState<string>(initialMonth.date);

  const scopeKey = useMemo(
    () => Array.from(new Set(trades.map((t) => t.accountId))).sort().join('|'),
    [trades],
  );
  const prevScopeKeyRef = useRef(scopeKey);
  useEffect(() => {
    if (prevScopeKeyRef.current !== scopeKey) {
      prevScopeKeyRef.current = scopeKey;
      setYear(initialMonth.year);
      setMonth(initialMonth.month);
      setSelectedDate(initialMonth.date);
    }
  }, [scopeKey, initialMonth]);

  const tradesByDate = useMemo(() => {
    const map = new Map<string, Trade[]>();
    for (const t of trades) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return map;
  }, [trades]);

  const psychByDate = useMemo(() => {
    const map = new Map<string, PsychologyEntry[]>();
    for (const p of psychologyEntries) {
      const list = map.get(p.date) ?? [];
      list.push(p);
      map.set(p.date, list);
    }
    return map;
  }, [psychologyEntries]);

  const recordByTradeId = useMemo(() => {
    const map = new Map<string, TradePsychologyRecord>();
    for (const r of tradeRecords) {
      if (r.tradeId) map.set(r.tradeId, r);
    }
    return map;
  }, [tradeRecords]);

  const tradeRecordsByDate = useMemo(() => {
    const map = new Map<string, TradePsychologyRecord[]>();
    for (const r of tradeRecords) {
      const list = map.get(r.tradeDate) ?? [];
      list.push(r);
      map.set(r.tradeDate, list);
    }
    return map;
  }, [tradeRecords]);

  const { weeks, monthlyStats } = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: {
      dateStr: string | null;
      dayNum: number | null;
      trades: Trade[];
      netPnl: number;
      wins: number;
      losses: number;
    }[] = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null, trades: [], netPnl: 0, wins: 0, losses: 0 });
    }

    let monthPnl = 0;
    let greenDays = 0;
    let redDays = 0;
    let monthTrades = 0;
    let bestDay: number | null = null;

    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      const dateStr = `${year}-${mStr}-${dStr}`;
      const dayTrades = tradesByDate.get(dateStr) ?? [];
      const netPnl = dayTrades.reduce((acc, t) => acc + t.netPnl, 0);
      let wins = 0;
      let losses = 0;
      for (const t of dayTrades) {
        const o = getTradeOutcome(t);
        if (o === 'Win') wins++;
        else if (o === 'Loss') losses++;
      }

      if (dayTrades.length > 0) {
        monthPnl += netPnl;
        monthTrades += dayTrades.length;
        if (netPnl > 0) greenDays++;
        else if (netPnl < 0) redDays++;
        if (bestDay === null || netPnl > bestDay) bestDay = netPnl;
      }

      cells.push({ dateStr, dayNum: d, trades: dayTrades, netPnl, wins, losses });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null, trades: [], netPnl: 0, wins: 0, losses: 0 });
    }

    const weekRows = [];
    for (let i = 0; i < cells.length; i += 7) {
      const slice = cells.slice(i, i + 7);
      const weekPnl = slice.reduce((acc, c) => acc + c.netPnl, 0);
      const weekTrades = slice.reduce((acc, c) => acc + c.trades.length, 0);
      weekRows.push({
        weekIndex: i / 7 + 1,
        days: slice,
        weekPnl,
        weekTrades,
      });
    }

    return {
      weeks: weekRows,
      monthlyStats: { monthPnl, greenDays, redDays, monthTrades, bestDay },
    };
  }, [year, month, tradesByDate]);

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const jumpToday = () => {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelectedDate(now.toISOString().slice(0, 10));
  };

  const selectedTrades = tradesByDate.get(selectedDate) ?? [];
  const selectedPsych = psychByDate.get(selectedDate) ?? [];
  const selectedTradeRecords = tradeRecordsByDate.get(selectedDate) ?? [];
  const selectedDayPnl = selectedTrades.reduce((acc, t) => acc + t.netPnl, 0);

  return (
    <div className="space-y-6">
      {/* Monthly Header & Summary */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Previous month"
            className="p-2 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] hover:text-white hover:border-[#334155] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h2 className="text-lg font-bold text-[#F1F5F9] font-display min-w-[168px] text-center">
            {MONTH_NAMES[month]} {year}
          </h2>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Next month"
            className="p-2 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] hover:text-white hover:border-[#334155] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={jumpToday}
            className="ml-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#94A3B8] hover:text-[#F1F5F9] whitespace-nowrap cursor-pointer"
          >
            Current Month
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-[#64748B] block">Monthly Net P&L</span>
            <span
              className={`font-mono text-base font-bold tabular-nums ${
                monthlyStats.monthPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
              }`}
            >
              {formatCurrency(monthlyStats.monthPnl, true)}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Active Days</span>
            <span className="font-mono text-base font-semibold text-[#F1F5F9] tabular-nums">
              <span className="text-[#10B981]">{monthlyStats.greenDays}G</span>
              <span className="text-[#475569] mx-1">/</span>
              <span className="text-[#EF4444]">{monthlyStats.redDays}R</span>
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Executions</span>
            <span className="font-mono text-base font-semibold text-[#F1F5F9] tabular-nums">
              {monthlyStats.monthTrades}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Best Session</span>
            <span
              className={`font-mono text-base font-semibold tabular-nums ${
                monthlyStats.bestDay === null
                  ? 'text-[#64748B]'
                  : monthlyStats.bestDay >= 0
                  ? 'text-[#10B981]'
                  : 'text-[#EF4444]'
              }`}
            >
              {monthlyStats.bestDay !== null
                ? formatCurrency(monthlyStats.bestDay, true)
                : '—'}
            </span>
          </div>
        </div>
      </section>

      {/* Calendar Grid + Day Inspector Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-8 rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5 overflow-x-auto">
          <div className="min-w-[640px]">
            {/* Header Row */}
            <div className="grid grid-cols-8 gap-2 mb-2 text-xs font-medium text-[#64748B]">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="px-2 py-1 text-center">
                  {wd}
                </div>
              ))}
              <div className="px-2 py-1 text-right">Week Total</div>
            </div>

            {/* Weeks */}
            <div className="space-y-2">
              {weeks.map((week) => (
                <div key={week.weekIndex} className="grid grid-cols-8 gap-2">
                  {week.days.map((cell, idx) => {
                    if (!cell.dateStr || cell.dayNum === null) {
                      return (
                        <div
                          key={`empty-${week.weekIndex}-${idx}`}
                          className="h-24 rounded-lg bg-[#0A0D12]/40 border border-[#1A212E]"
                        />
                      );
                    }

                    const hasTrades = cell.trades.length > 0;
                    const isGreen = hasTrades && cell.netPnl > 0;
                    const isRed = hasTrades && cell.netPnl < 0;
                    const isSelected = selectedDate === cell.dateStr;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr!)}
                        className={`h-24 p-2 rounded-lg border text-left flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                          isSelected
                            ? 'ring-2 ring-[#3B82F6] border-[#3B82F6]'
                            : isGreen
                            ? 'bg-[#10B981]/10 border-[#10B981]/30 hover:border-[#10B981]/60'
                            : isRed
                            ? 'bg-[#EF4444]/10 border-[#EF4444]/30 hover:border-[#EF4444]/60'
                            : 'bg-[#0D1219] border-[#1E2634] hover:border-[#334155]'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-xs font-mono text-[#94A3B8] tabular-nums">
                            {cell.dayNum}
                          </span>
                          {hasTrades && (
                            <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                              {cell.trades.length}T
                            </span>
                          )}
                        </div>

                        {hasTrades ? (
                          <div>
                            <div
                              className={`text-xs font-mono font-bold tabular-nums truncate ${
                                isGreen
                                  ? 'text-[#10B981]'
                                  : isRed
                                  ? 'text-[#EF4444]'
                                  : 'text-[#F59E0B]'
                              }`}
                            >
                              {formatCompactCurrency(cell.netPnl, true)}
                            </div>
                            <div className="text-[11px] font-mono text-[#94A3B8] tabular-nums mt-0.5">
                              {cell.wins}W · {cell.losses}L
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#334155]">—</div>
                        )}
                      </button>
                    );
                  })}

                  {/* Weekly Summary Cell */}
                  <div className="h-24 p-2.5 rounded-lg border border-[#242D3D] bg-[#151B26] flex flex-col justify-between text-right">
                    <span className="text-[11px] text-[#64748B] font-mono">
                      W{week.weekIndex}
                    </span>
                    {week.weekTrades > 0 ? (
                      <div>
                        <div
                          className={`text-xs font-mono font-bold tabular-nums ${
                            week.weekPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {formatCompactCurrency(week.weekPnl, true)}
                        </div>
                        <div className="text-[11px] font-mono text-[#94A3B8] tabular-nums mt-0.5">
                          {week.weekTrades} {week.weekTrades === 1 ? 'trade' : 'trades'}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#475569] font-mono">$0</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Selected Day Breakdown Panel */}
        <aside className="xl:col-span-4 rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-5">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#242D3D]">
            <div>
              <div className="text-xs text-[#94A3B8]">Selected Session</div>
              <h3 className="text-base font-bold font-mono text-[#F1F5F9] tabular-nums mt-0.5">
                {selectedDate}
              </h3>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#94A3B8]">Day Net P&L</div>
              <div
                className={`text-base font-mono font-bold tabular-nums mt-0.5 ${
                  selectedTrades.length === 0
                    ? 'text-[#64748B]'
                    : selectedDayPnl >= 0
                    ? 'text-[#10B981]'
                    : 'text-[#EF4444]'
                }`}
              >
                {selectedTrades.length === 0 ? '$0.00' : formatCurrency(selectedDayPnl, true)}
              </div>
            </div>
          </div>

          {/* Executions on selected date */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-[#CBD5E1]">
                Executions ({selectedTrades.length})
              </span>
              <button
                type="button"
                onClick={() => onLogTradeOnDate(selectedDate)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log on Date</span>
              </button>
            </div>

            {selectedTrades.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#242D3D] p-5 text-center text-xs text-[#64748B]">
                No trades executed on {selectedDate}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedTrades.map((t) => {
                  const rec = recordByTradeId.get(t.id);
                  const scores = rec ? computePsychologyScores(rec) : null;
                  return (
                    <div
                      key={t.id}
                      onClick={() => onSelectTrade(t)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTrade(t);
                        }
                      }}
                      className="w-full text-left p-3 rounded-lg border border-[#242D3D] bg-[#0D1219] hover:border-[#3B82F6]/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F1F5F9]">
                          {t.symbol} ·{' '}
                          <span className={t.side === 'Long' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                            {t.side}
                          </span>
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            t.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {formatCurrency(t.netPnl, true)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#94A3B8] mt-1 font-mono tabular-nums">
                        <span className="font-sans truncate">{t.setup}</span>
                        <span>
                          {t.rMultiple >= 0 ? '+' : ''}
                          {t.rMultiple.toFixed(2)}R · {t.setupGrade ?? t.grade}
                        </span>
                      </div>

                      <div
                        className="mt-2 pt-2 border-t border-[#1A212E] flex items-center justify-between gap-2 text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {scores ? (
                          <span className="font-mono text-[#94A3B8] tabular-nums">
                            Ctrl {scores.emotionalControl !== null ? scores.emotionalControl.toFixed(1) : '—'} · Rules{' '}
                            {scores.ruleAdherence !== null ? scores.ruleAdherence.toFixed(1) : '—'}
                          </span>
                        ) : (
                          <span className="text-[#64748B]">Psych: Pending</span>
                        )}

                        {onAssessTradePsychology && (
                          <button
                            type="button"
                            onClick={() => onAssessTradePsychology(t)}
                            className="inline-flex items-center gap-1 text-[#3B82F6] hover:text-[#60A5FA] font-medium whitespace-nowrap cursor-pointer"
                          >
                            <Brain className="w-3 h-3" />
                            <span>{rec ? 'Review' : 'Assess'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Psychology notes on selected date */}
          <div className="pt-4 border-t border-[#242D3D]">
            <div className="text-xs font-medium text-[#CBD5E1] mb-2.5">
              Mindset & Trade Assessments ({selectedPsych.length + selectedTradeRecords.length})
            </div>
            {selectedPsych.length === 0 && selectedTradeRecords.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No psychology assessments or check-ins recorded on this date.
              </p>
            ) : (
              <div className="space-y-2.5">
                {selectedTradeRecords.map((r) => {
                  const s = computePsychologyScores(r);
                  return (
                    <div
                      key={r.id}
                      className="p-3 rounded-lg border border-[#242D3D] bg-[#0D1219] text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[#94A3B8]">
                        <span className="font-medium text-[#F1F5F9]">
                          {r.instrument} · {r.preTrade?.emotionalState ?? 'Unrated State'}
                        </span>
                        <span className="font-mono tabular-nums">
                          {s.overall !== null ? `${s.overall.toFixed(1)}/10` : '—'}
                        </span>
                      </div>
                      {(r.postTrade?.lessonsLearned || r.preTrade?.notes || r.execution?.notes) && (
                        <p className="text-[#CBD5E1] leading-relaxed">
                          {r.postTrade?.lessonsLearned || r.preTrade?.notes || r.execution?.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
                {selectedPsych.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-lg border border-[#242D3D] bg-[#0D1219] text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[#94A3B8]">
                      <span className="font-medium text-[#F1F5F9]">
                        {p.phase} · {p.emotion}
                      </span>
                      <span className="font-mono tabular-nums">
                        Discipline {p.disciplineScore}/5
                      </span>
                    </div>
                    <p className="text-[#CBD5E1] leading-relaxed">{p.reflection}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
