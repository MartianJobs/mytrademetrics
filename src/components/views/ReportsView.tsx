import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, RotateCcw } from 'lucide-react';
import {
  AccountTransaction,
  ExecutionGrade,
  MT5Account,
  MarketSession,
  SetupStrategy,
  Trade,
} from '../../types/trading';
import {
  computeDetailedReport,
  exportReportToCSV,
  formatCurrency,
} from '../../utils/analytics';

interface ReportsViewProps {
  accounts: MT5Account[];
  selectedAccountIds: string[];
  trades: Trade[];
  transactions: AccountTransaction[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  accounts,
  selectedAccountIds,
  trades,
  transactions,
}) => {
  const [accountScope, setAccountScope] = useState<'WORKSPACE' | string>('WORKSPACE');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('ALL');
  const [sessionFilter, setSessionFilter] = useState<'ALL' | MarketSession>('ALL');
  const [strategyFilter, setStrategyFilter] = useState<'ALL' | SetupStrategy>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | ExecutionGrade>('ALL');

  useEffect(() => {
    if (
      accountScope !== 'WORKSPACE' &&
      !accounts.some((a) => a.id === accountScope)
    ) {
      setAccountScope('WORKSPACE');
    }
  }, [accounts, accountScope]);

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  const uniqueSymbols = useMemo(
    () => Array.from(new Set(trades.map((t) => t.symbol))).sort(),
    [trades],
  );
  const uniqueStrategies = useMemo(
    () => Array.from(new Set(trades.map((t) => t.setup))).sort(),
    [trades],
  );

  const activeAccountIds = useMemo(() => {
    if (accountScope === 'WORKSPACE') {
      return selectedAccountIds.length > 0
        ? selectedAccountIds
        : accounts.map((a) => a.id);
    }
    return [accountScope];
  }, [accountScope, selectedAccountIds, accounts]);

  const scopedAccounts = useMemo(
    () => accounts.filter((a) => activeAccountIds.includes(a.id)),
    [accounts, activeAccountIds],
  );

  const scopedTrades = useMemo(() => {
    return trades.filter((t) => {
      if (!activeAccountIds.includes(t.accountId)) return false;
      if (fromDate && t.date < fromDate) return false;
      if (toDate && t.date > toDate) return false;
      if (symbolFilter !== 'ALL' && t.symbol !== symbolFilter) return false;
      if (sessionFilter !== 'ALL' && t.session !== sessionFilter) return false;
      if (strategyFilter !== 'ALL' && t.setup !== strategyFilter) return false;
      if (gradeFilter !== 'ALL' && t.grade !== gradeFilter) return false;
      return true;
    });
  }, [
    trades,
    activeAccountIds,
    fromDate,
    toDate,
    symbolFilter,
    sessionFilter,
    strategyFilter,
    gradeFilter,
  ]);

  const scopedTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (!activeAccountIds.includes(tx.accountId)) return false;
      if (fromDate && tx.date < fromDate) return false;
      if (toDate && tx.date > toDate) return false;
      return true;
    });
  }, [transactions, activeAccountIds, fromDate, toDate]);

  const report = useMemo(
    () => computeDetailedReport(scopedAccounts, scopedTrades, scopedTransactions),
    [scopedAccounts, scopedTrades, scopedTransactions],
  );

  const scopeLabel = useMemo(() => {
    if (scopedAccounts.length === accounts.length) return 'All Linked Accounts';
    return scopedAccounts.map((a) => a.label).join(' + ') || 'Selected Accounts';
  }, [scopedAccounts, accounts.length]);

  const resetFilters = () => {
    setAccountScope('WORKSPACE');
    setFromDate('');
    setToDate('');
    setSymbolFilter('ALL');
    setSessionFilter('ALL');
    setStrategyFilter('ALL');
    setGradeFilter('ALL');
  };

  const s = report.summary;

  return (
    <div className="space-y-6">
      {/* Filter & Export Bar */}
      <section className="no-print rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#F1F5F9] font-display">
              MT5 Trade Summary Report
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Scope: {scopeLabel} · {scopedTrades.length} matching executions
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => exportReportToCSV(report, scopeLabel)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-[#F1F5F9] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 pt-3 border-t border-[#1E2634]">
          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Account</label>
            <select
              value={accountScope}
              onChange={(e) => setAccountScope(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            >
              <option value="WORKSPACE">Workspace Selection</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Instrument</label>
            <select
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            >
              <option value="ALL">All Symbols</option>
              {uniqueSymbols.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Session</label>
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value as 'ALL' | MarketSession)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            >
              <option value="ALL">All Sessions</option>
              {(['NY Open', 'NY Midday', 'NY Close', 'London', 'Asia'] as MarketSession[]).map(
                (se) => (
                  <option key={se} value={se}>
                    {se}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Strategy</label>
            <select
              value={strategyFilter}
              onChange={(e) => setStrategyFilter(e.target.value as 'ALL' | SetupStrategy)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            >
              <option value="ALL">All Strategies</option>
              {uniqueStrategies.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Setup Grade</label>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value as 'ALL' | ExecutionGrade)}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            >
              <option value="ALL">All Grades</option>
              {(['A+', 'A', 'B', 'C'] as ExecutionGrade[]).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        {invalidDateRange && (
          <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#F59E0B]">
            From Date is later than To Date — 0 trades match this inverted range.
          </div>
        )}
      </section>

      {/* Printable Report Header */}
      <div className="print-surface rounded-lg border border-[#242D3D] bg-[#11161F] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#242D3D]">
          <div>
            <div className="text-xs text-[#64748B] font-mono">
              MYTRADEMETRICS · PERFORMANCE STATEMENT
            </div>
            <h3 className="text-xl font-bold font-display mt-1">{scopeLabel}</h3>
          </div>
          <div className="text-xs font-mono text-[#94A3B8] tabular-nums">
            Period: {fromDate || 'Inception'} → {toDate || 'Present'}
          </div>
        </div>

        {/* Section 1: Capital, Cashflow & Costs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[#94A3B8] pb-1.5 border-b border-[#1E2634]">
              Capital & Cashflow
            </h4>
            {[
              { label: 'Initial Deposit', val: formatCurrency(report.initialDeposit) },
              { label: 'Total Deposits', val: formatCurrency(report.totalDeposits) },
              {
                label: 'Total Withdrawals',
                val: formatCurrency(-report.totalWithdrawals),
                cls: report.totalWithdrawals > 0 ? 'text-[#F59E0B]' : '',
              },
              { label: 'Starting Balance', val: formatCurrency(report.startingBalance) },
              { label: 'Ending Balance', val: formatCurrency(report.endingBalance) },
              { label: 'Current Equity', val: formatCurrency(report.currentEquity) },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between text-xs">
                <span className="text-[#94A3B8]">{row.label}</span>
                <span className={`font-mono font-semibold tabular-nums ${row.cls ?? ''}`}>
                  {row.val}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[#94A3B8] pb-1.5 border-b border-[#1E2634]">
              Profitability & Trading Costs
            </h4>
            {[
              {
                label: 'Gross Profit',
                val: formatCurrency(s.grossProfit, true),
                cls: 'text-[#10B981]',
              },
              {
                label: 'Gross Loss',
                val: formatCurrency(-s.grossLoss),
                cls: 'text-[#EF4444]',
              },
              {
                label: 'Net Profit',
                val: formatCurrency(s.netPnl, true),
                cls: s.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]',
              },
              { label: 'Total Commissions', val: formatCurrency(s.totalCommissions) },
              { label: 'Total Swaps', val: formatCurrency(s.totalSwaps, true) },
              { label: 'Total Trading Fees', val: formatCurrency(s.totalFees) },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between text-xs">
                <span className="text-[#94A3B8]">{row.label}</span>
                <span className={`font-mono font-semibold tabular-nums ${row.cls ?? ''}`}>
                  {row.val}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[#94A3B8] pb-1.5 border-b border-[#1E2634]">
              Execution & Risk Metrics
            </h4>
            {[
              {
                label: 'Trades (W / L / BE)',
                val: `${s.totalTrades} (${s.wins} / ${s.losses} / ${s.breakevens})`,
              },
              { label: 'Win Rate', val: `${s.winRate.toFixed(1)}%` },
              { label: 'Profit Factor', val: s.profitFactor.toFixed(2) },
              {
                label: 'Avg Win / Avg Loss',
                val: `${formatCurrency(s.avgWin)} / -${formatCurrency(s.avgLoss)}`,
              },
              {
                label: 'Average R-Multiple',
                val: `${s.avgRMultiple >= 0 ? '+' : ''}${s.avgRMultiple.toFixed(2)}R`,
                cls: s.avgRMultiple >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]',
              },
              {
                label: 'Largest Win / Loss',
                val: `${formatCurrency(s.largestWin, true)} / ${formatCurrency(s.largestLoss)}`,
              },
              {
                label: 'Max Drawdown',
                val: `-${formatCurrency(s.maxDrawdownDollar)} (${s.maxDrawdownPercent.toFixed(2)}%)`,
                cls: 'text-[#F59E0B]',
              },
              {
                label: 'Max Consecutive W / L',
                val: `${s.maxConsecutiveWins}W / ${s.maxConsecutiveLosses}L`,
              },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between text-xs">
                <span className="text-[#94A3B8]">{row.label}</span>
                <span className={`font-mono font-semibold tabular-nums ${row.cls ?? ''}`}>
                  {row.val}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Long vs Short Summary */}
        <div className="pt-4 border-t border-[#242D3D]">
          <h4 className="text-xs font-semibold text-[#94A3B8] mb-3">
            Long vs. Short Performance
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#242D3D] text-[#94A3B8]">
                  <th className="py-2 pr-4">Direction</th>
                  <th className="py-2 px-4 text-right">Trades</th>
                  <th className="py-2 px-4 text-right">Win Rate</th>
                  <th className="py-2 px-4 text-right">Average R</th>
                  <th className="py-2 pl-4 text-right">Net P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2432]">
                <tr>
                  <td className="py-2.5 pr-4 font-semibold text-[#10B981]">Long</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{s.longCount}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {s.longWinRate.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {s.longAvgR >= 0 ? '+' : ''}
                    {s.longAvgR.toFixed(2)}R
                  </td>
                  <td
                    className={`py-2.5 pl-4 text-right font-mono font-semibold tabular-nums ${
                      s.longPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatCurrency(s.longPnl, true)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold text-[#EF4444]">Short</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{s.shortCount}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {s.shortWinRate.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {s.shortAvgR >= 0 ? '+' : ''}
                    {s.shortAvgR.toFixed(2)}R
                  </td>
                  <td
                    className={`py-2.5 pl-4 text-right font-mono font-semibold tabular-nums ${
                      s.shortPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatCurrency(s.shortPnl, true)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Monthly & Instrument Breakdowns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-[#242D3D]">
          <div>
            <h4 className="text-xs font-semibold text-[#94A3B8] mb-3">
              Monthly Performance
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#242D3D] text-[#94A3B8]">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 px-3 text-right">Trades</th>
                    <th className="py-2 px-3 text-right">Win Rate</th>
                    <th className="py-2 px-3 text-right">Fees</th>
                    <th className="py-2 pl-3 text-right">Net P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2432]">
                  {report.monthlyMetrics.map((m) => (
                    <tr key={m.key}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{m.key}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {m.trades}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {m.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#94A3B8] tabular-nums">
                        {formatCurrency(m.commissions + Math.abs(m.swaps))}
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-mono font-semibold tabular-nums ${
                          m.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(m.netPnl, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#94A3B8] mb-3">
              Instrument Performance
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#242D3D] text-[#94A3B8]">
                    <th className="py-2 pr-3">Symbol</th>
                    <th className="py-2 px-3 text-right">Trades</th>
                    <th className="py-2 px-3 text-right">Win Rate</th>
                    <th className="py-2 px-3 text-right">Avg R</th>
                    <th className="py-2 pl-3 text-right">Net P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2432]">
                  {report.instrumentMetrics.map((m) => (
                    <tr key={m.key}>
                      <td className="py-2.5 pr-3 font-semibold">{m.key}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {m.trades}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {m.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {m.avgR >= 0 ? '+' : ''}
                        {m.avgR.toFixed(2)}R
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-mono font-semibold tabular-nums ${
                          m.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(m.netPnl, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Daily Performance Table */}
        <div className="pt-4 border-t border-[#242D3D]">
          <h4 className="text-xs font-semibold text-[#94A3B8] mb-3">
            Daily Session Performance ({report.dailyMetrics.length} days)
          </h4>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#242D3D] text-[#94A3B8]">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 px-4 text-right">Trades</th>
                  <th className="py-2 px-4 text-right">W / L</th>
                  <th className="py-2 px-4 text-right">Win Rate</th>
                  <th className="py-2 px-4 text-right">Avg R</th>
                  <th className="py-2 pl-4 text-right">Net P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2432]">
                {report.dailyMetrics.map((d) => (
                  <tr key={d.key}>
                    <td className="py-2 pr-4 font-mono tabular-nums">{d.key}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">{d.trades}</td>
                    <td className="py-2 px-4 text-right font-mono text-[#94A3B8] tabular-nums">
                      {d.wins}W · {d.losses}L
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {d.winRate.toFixed(1)}%
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {d.avgR >= 0 ? '+' : ''}
                      {d.avgR.toFixed(2)}R
                    </td>
                    <td
                      className={`py-2 pl-4 text-right font-mono font-semibold tabular-nums ${
                        d.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {formatCurrency(d.netPnl, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Balance Operations */}
        {scopedTransactions.length > 0 && (
          <div className="pt-4 border-t border-[#242D3D]">
            <h4 className="text-xs font-semibold text-[#94A3B8] mb-3">
              Balance Operations (Deposits & Withdrawals)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#242D3D] text-[#94A3B8]">
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 px-4">Ticket</th>
                    <th className="py-2 px-4">Type</th>
                    <th className="py-2 px-4">Comment</th>
                    <th className="py-2 px-4">Source</th>
                    <th className="py-2 pl-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2432]">
                  {scopedTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 pr-4 font-mono tabular-nums">
                        {tx.date} · {tx.time}
                      </td>
                      <td className="py-2 px-4 font-mono text-[#94A3B8]">{tx.ticketId}</td>
                      <td className="py-2 px-4 font-medium">{tx.type}</td>
                      <td className="py-2 px-4 text-[#CBD5E1]">{tx.comment}</td>
                      <td className="py-2 px-4 text-[#94A3B8]">{tx.dataSource}</td>
                      <td
                        className={`py-2 pl-4 text-right font-mono font-semibold tabular-nums ${
                          tx.amount >= 0 ? 'text-[#10B981]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {formatCurrency(tx.amount, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
