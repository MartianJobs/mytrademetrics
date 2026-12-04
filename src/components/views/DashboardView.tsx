import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, ArrowDownRight, ShieldAlert } from 'lucide-react';
import {
  AccountSettings,
  MT5Account,
  NavView,
  PsychologyEntry,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from '../../types/trading';
import {
  DEFAULT_STRATEGY_LIBRARY,
  resolveTradeStrategyDisplay,
} from '../../data/strategyLibrary';
import {
  buildEquityCurve,
  computeAnalytics,
  formatCurrency,
  getSetupMetrics,
  getTradeOutcome,
  sortTradesNewestFirst,
} from '../../utils/analytics';
import { aggregateScores } from '../../utils/psychologyAnalytics';
import { EquityCurveChart } from '../charts/EquityCurveChart';
import { DailyPnlBarChart } from '../charts/DailyPnlBarChart';

interface DashboardViewProps {
  trades: Trade[];
  psychologyEntries: PsychologyEntry[];
  tradeRecords?: TradePsychologyRecord[];
  accounts: MT5Account[];
  accountSettings: AccountSettings;
  strategyLibrary?: StrategyLibrary;
  onSelectTrade: (trade: Trade) => void;
  onNavigate: (view: NavView) => void;
  onOpenNewTrade: () => void;
}

type TimeRange = '7D' | '30D' | '90D' | 'ALL';

export const DashboardView: React.FC<DashboardViewProps> = ({
  trades,
  psychologyEntries,
  tradeRecords = [],
  accounts,
  accountSettings,
  strategyLibrary = DEFAULT_STRATEGY_LIBRARY,
  onSelectTrade,
  onNavigate,
  onOpenNewTrade,
}) => {
  const [range, setRange] = useState<TimeRange>('ALL');

  const filteredTrades = useMemo(() => {
    if (range === 'ALL' || trades.length === 0) return trades;
    const latestDateStr = trades.reduce(
      (max, t) => (t.date > max ? t.date : max),
      trades[0].date,
    );
    const [y, m, d] = latestDateStr.split('-').map(Number);
    const anchor = new Date(y, m - 1, d);
    const days = range === '7D' ? 7 : range === '30D' ? 30 : 90;
    const cutoff = new Date(anchor);
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return trades.filter((t) => t.date >= cutoffStr);
  }, [trades, range]);

  const summary = useMemo(
    () => computeAnalytics(filteredTrades, accountSettings.startingBalance),
    [filteredTrades, accountSettings.startingBalance],
  );

  const equityData = useMemo(
    () => buildEquityCurve(filteredTrades, accountSettings.startingBalance),
    [filteredTrades, accountSettings.startingBalance],
  );

  const recentTrades = useMemo(
    () => sortTradesNewestFirst(filteredTrades).slice(0, 6),
    [filteredTrades],
  );

  const setupMetrics = useMemo(
    () => getSetupMetrics(filteredTrades, strategyLibrary).slice(0, 4),
    [filteredTrades, strategyLibrary],
  );

  const latestPsychology = useMemo(() => {
    if (psychologyEntries.length === 0) return null;
    return [...psychologyEntries].sort((a, b) =>
      `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`),
    )[0];
  }, [psychologyEntries]);

  const behaviorSummary = useMemo(
    () => aggregateScores(tradeRecords),
    [tradeRecords],
  );

  // Risk Management Snapshot for latest active trading day
  const riskSnapshot = useMemo(() => {
    const latestDate =
      trades.length > 0
        ? trades.reduce((m, t) => (t.date > m ? t.date : m), trades[0].date)
        : new Date().toISOString().slice(0, 10);
    const dayTrades = trades.filter((t) => t.date === latestDate);
    const dayPnl = dayTrades.reduce((acc, t) => acc + t.netPnl, 0);
    const avgRiskDollar =
      trades.length > 0
        ? trades.reduce((acc, t) => acc + t.riskAmount, 0) / trades.length
        : 0;
    const avgRiskPct =
      accountSettings.startingBalance > 0
        ? (avgRiskDollar / accountSettings.startingBalance) * 100
        : 0;
    const maxDailyLoss = accountSettings.dailyMaxLoss || 1500;
    const lossUsed = dayPnl < 0 ? Math.abs(dayPnl) : 0;
    const lossPct = Math.min(100, (lossUsed / maxDailyLoss) * 100);

    return {
      latestDate,
      dayPnl,
      dayTradesCount: dayTrades.length,
      avgRiskDollar,
      avgRiskPct,
      maxDailyLoss,
      lossUsed,
      lossPct,
    };
  }, [trades, accountSettings]);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const maxSetupAbsPnl = Math.max(
    ...setupMetrics.map((s) => Math.abs(s.netPnl)),
    1,
  );

  return (
    <div className="space-y-6">
      {/* Dashboard Welcome Header */}
      <section
        aria-label="Workspace Overview"
        className="rounded-lg border border-[#242D3D] bg-[#11161F] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <h2 className="text-lg font-bold text-[#F1F5F9] font-display tracking-tight">
            Welcome to MyTradeMetrics
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Track Your Trades. Understand Your Edge.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#94A3B8] shrink-0">
          <span>
            Workspace:{' '}
            <strong className="text-[#F1F5F9] font-medium">
              {accountSettings.accountName}
            </strong>
          </span>
          <span className="text-[#475569]">·</span>
          <span className="font-mono tabular-nums">
            {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>
      </section>

      {/* KPI Strip */}
      <section aria-label="Key Performance Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Net P&L ({range})</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {summary.totalTrades} trades
            </span>
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums tracking-tight ${
              summary.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {formatCurrency(summary.netPnl, true)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-[#64748B] font-mono tabular-nums">
            <span>Fees {formatCurrency(summary.totalFees)}</span>
            <span aria-hidden="true">·</span>
            <span>Expectancy {formatCurrency(summary.expectancyDollar, true)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Win Rate</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {summary.wins}W · {summary.losses}L · {summary.breakevens}BE
            </span>
          </div>
          <div className="mt-2 text-2xl font-mono font-bold text-[#F1F5F9] tabular-nums tracking-tight">
            {summary.winRate.toFixed(1)}%
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs font-mono tabular-nums">
            <span className="text-[#10B981]">Avg Win {formatCurrency(summary.avgWin)}</span>
            <span className="text-[#475569]">/</span>
            <span className="text-[#EF4444]">Avg Loss {formatCurrency(summary.avgLoss)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Profit Factor</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              Max DD {summary.maxDrawdownPercent.toFixed(2)}%
            </span>
          </div>
          <div className="mt-2 text-2xl font-mono font-bold text-[#F1F5F9] tabular-nums tracking-tight">
            {summary.profitFactor.toFixed(2)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-[#64748B] font-mono tabular-nums">
            <span>Max Streak {summary.maxConsecutiveWins}W / {summary.maxConsecutiveLosses}L</span>
          </div>
        </div>

        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Average R-Multiple</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {summary.currentStreak.type !== 'None'
                ? `${summary.currentStreak.count} ${summary.currentStreak.type} streak`
                : 'No streak'}
            </span>
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums tracking-tight ${
              summary.avgRMultiple >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {summary.avgRMultiple >= 0 ? '+' : ''}
            {summary.avgRMultiple.toFixed(2)}R
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-[#64748B] font-mono tabular-nums">
            <span>Best {formatCurrency(summary.largestWin, true)}</span>
            <span aria-hidden="true">·</span>
            <span>Worst {formatCurrency(summary.largestLoss)}</span>
          </div>
        </div>
      </section>

      {/* Risk Management Guardrail Strip */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-[#3B82F6] shrink-0" />
          <div>
            <div className="text-xs font-semibold text-[#F1F5F9]">
              Risk Management Guardrail · {riskSnapshot.latestDate}
            </div>
            <div className="text-xs text-[#94A3B8] font-mono tabular-nums mt-0.5">
              Latest Day P&L{' '}
              <span
                className={
                  riskSnapshot.dayPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }
              >
                {formatCurrency(riskSnapshot.dayPnl, true)}
              </span>{' '}
              · Avg Risk/Trade {formatCurrency(riskSnapshot.avgRiskDollar)} (
              {riskSnapshot.avgRiskPct.toFixed(2)}%)
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 lg:w-80">
          <div className="flex-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] mb-1">
              <span>Daily Max Loss Cap</span>
              <span className="tabular-nums">
                {formatCurrency(riskSnapshot.lossUsed)} / {formatCurrency(riskSnapshot.maxDailyLoss)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#0A0D12] border border-[#1E2634] overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  riskSnapshot.lossPct > 75
                    ? 'bg-[#EF4444]'
                    : riskSnapshot.lossPct > 40
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#10B981]'
                }`}
                style={{ width: `${Math.max(4, riskSnapshot.lossPct)}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
          >
            Full Report
          </button>
        </div>
      </section>

      {/* Primary Focal Anchor: Equity Curve */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
              Cumulative Equity Curve
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Starting balance {formatCurrency(accountSettings.startingBalance)} · Current equity{' '}
              <span className="font-mono text-[#F1F5F9] tabular-nums">
                {formatCurrency(accountSettings.startingBalance + summary.netPnl)}
              </span>
            </p>
          </div>
          <div
            role="group"
            aria-label="Equity Curve Timeframe"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D] self-start sm:self-auto"
          >
            {(['7D', '30D', '90D', 'ALL'] as TimeRange[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setRange(tf)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  range === tf
                    ? 'bg-[#1E293B] text-[#F1F5F9]'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <EquityCurveChart
          data={equityData}
          startingBalance={accountSettings.startingBalance}
          height={290}
        />
      </section>

      {/* Secondary Row: Daily P&L & Playbook Setups */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                Daily Net P&L
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Last 16 active trading sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Calendar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <DailyPnlBarChart data={equityData} height={220} />
        </section>

        <section className="lg:col-span-5 rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  Setup Performance
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Ranked by net profitability
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Full Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {setupMetrics.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#64748B]">
                No setup metrics yet.
              </div>
            ) : (
              <div className="space-y-4">
                {setupMetrics.map((s) => {
                  const pct = (Math.abs(s.netPnl) / maxSetupAbsPnl) * 100;
                  const isPos = s.netPnl >= 0;
                  return (
                    <div key={s.key}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-[#E2E8F0] truncate">
                          {s.key}
                        </span>
                        <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                          <span className="text-[#64748B]">
                            {s.winRate.toFixed(0)}% WR · {s.trades}T
                          </span>
                          <span
                            className={
                              isPos
                                ? 'text-[#10B981] font-semibold'
                                : 'text-[#EF4444] font-semibold'
                            }
                          >
                            {formatCurrency(s.netPnl, true)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#1A2230] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isPos ? 'bg-[#10B981]' : 'bg-[#EF4444]'
                          }`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-[#1E2634]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#94A3B8]">
                Behavioral Scores & Latest Check-In
              </span>
              <button
                type="button"
                onClick={() => onNavigate('psychology')}
                className="text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
              >
                Psychology Journal
              </button>
            </div>
            {tradeRecords.length > 0 && (
              <div className="grid grid-cols-4 gap-2 mb-3 text-[11px] font-mono tabular-nums">
                {[
                  { label: 'Control', val: behaviorSummary.emotionalControl },
                  { label: 'Rules', val: behaviorSummary.ruleAdherence },
                  { label: 'Patience', val: behaviorSummary.patience },
                  { label: 'Exec', val: behaviorSummary.executionQuality },
                ].map((b) => (
                  <div
                    key={b.label}
                    className="px-2 py-1.5 rounded border border-[#1E2634] bg-[#0D1219]"
                  >
                    <span className="font-sans text-[#64748B] block">{b.label}</span>
                    <span className="font-semibold text-[#F1F5F9]">
                      {b.val !== null ? b.val.toFixed(1) : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {latestPsychology ? (
              <div className="text-xs text-[#CBD5E1] space-y-1">
                <div className="flex items-center gap-2 text-[#94A3B8] font-mono tabular-nums">
                  <span>{latestPsychology.date}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F1F5F9] font-sans font-medium">
                    {latestPsychology.emotion}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Discipline {latestPsychology.disciplineScore}/5</span>
                </div>
                <p className="text-[#94A3B8] line-clamp-2 leading-relaxed">
                  {latestPsychology.reflection}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">
                No psychology entries recorded yet.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Recent Trades Table */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#242D3D] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
              Recent Executions
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Click any trade row to inspect ICT context, execution specs, or edit
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>View All ({trades.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentTrades.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-[#94A3B8] mb-4">
              No trades logged in this scope or period.
            </p>
            <button
              type="button"
              onClick={onOpenNewTrade}
              className="px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
            >
              Log Trade
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#242D3D] bg-[#151B26] text-xs font-medium text-[#94A3B8]">
                  <th className="py-3 px-5 whitespace-nowrap">Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Instrument</th>
                  <th className="py-3 px-4 whitespace-nowrap">Account</th>
                  <th className="py-3 px-4 whitespace-nowrap">Side</th>
                  <th className="py-3 px-4 whitespace-nowrap">Setup</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">R-Mult</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Net P&L</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2432] text-sm">
                {recentTrades.map((trade) => {
                  const outcome = getTradeOutcome(trade);
                  const isWin = outcome === 'Win';
                  const isLoss = outcome === 'Loss';
                  const acc = accountMap.get(trade.accountId);
                  return (
                    <tr
                      key={trade.id}
                      onClick={() => onSelectTrade(trade)}
                      className="hover:bg-[#161D2A] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5 font-mono text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {trade.date} · {trade.time}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-[#F1F5F9]">
                          {trade.symbol}
                        </span>
                        <span className="text-xs text-[#64748B] ml-2">
                          {trade.assetClass}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#94A3B8] whitespace-nowrap">
                        {acc?.label ?? 'Account'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            trade.side === 'Long' ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {trade.side === 'Long' ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {trade.side}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#CBD5E1] whitespace-nowrap">
                        {resolveTradeStrategyDisplay(trade, strategyLibrary).setupName}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap ${
                          trade.rMultiple >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {trade.rMultiple >= 0 ? '+' : ''}
                        {trade.rMultiple.toFixed(2)}R
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                          trade.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(trade.netPnl, true)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-mono font-semibold ${
                            isWin
                              ? 'text-[#10B981]'
                              : isLoss
                              ? 'text-[#EF4444]'
                              : 'text-[#F59E0B]'
                          }`}
                        >
                          {outcome.toUpperCase()} · {trade.grade}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
