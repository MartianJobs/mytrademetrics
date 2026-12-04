import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Brain,
  Download,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AssetClass,
  DataSource,
  MT5Account,
  StrategyLibrary,
  Trade,
  TradeOutcome,
  TradePsychologyRecord,
  TradeSide,
} from '../../types/trading';
import {
  DEFAULT_STRATEGY_LIBRARY,
  resolveTradeStrategyDisplay,
} from '../../data/strategyLibrary';
import {
  computeAnalytics,
  exportTradesToCSV,
  formatCurrency,
  formatPrice,
  getTradeOutcome,
} from '../../utils/analytics';
import { computePsychologyScores } from '../../utils/psychologyAnalytics';

interface TradeHistoryViewProps {
  trades: Trade[];
  accounts: MT5Account[];
  startingBalance: number;
  strategyLibrary?: StrategyLibrary;
  tradeRecords?: TradePsychologyRecord[];
  onSelectTrade: (trade: Trade) => void;
  onDeleteTrade: (id: string) => void;
  onOpenNewTrade: () => void;
  onAssessTradePsychology?: (trade: Trade) => void;
}

type SortField = 'date' | 'symbol' | 'netPnl' | 'rMultiple' | 'grade';

export const TradeHistoryView: React.FC<TradeHistoryViewProps> = ({
  trades,
  accounts,
  startingBalance,
  strategyLibrary = DEFAULT_STRATEGY_LIBRARY,
  tradeRecords = [],
  onSelectTrade,
  onDeleteTrade,
  onOpenNewTrade,
  onAssessTradePsychology,
}) => {
  const [search, setSearch] = useState('');
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetClass>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | DataSource>('ALL');
  const [sideFilter, setSideFilter] = useState<'ALL' | TradeSide>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | TradeOutcome>('ALL');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const recordByTradeId = useMemo(() => {
    const map = new Map<string, TradePsychologyRecord>();
    for (const r of tradeRecords) {
      if (r.tradeId) map.set(r.tradeId, r);
    }
    return map;
  }, [tradeRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trades
      .filter((t) => {
        if (assetFilter !== 'ALL' && t.assetClass !== assetFilter) return false;
        if (sourceFilter !== 'ALL' && t.dataSource !== sourceFilter) return false;
        if (sideFilter !== 'ALL' && t.side !== sideFilter) return false;
        if (outcomeFilter !== 'ALL' && getTradeOutcome(t) !== outcomeFilter) return false;
        if (q) {
          const accLabel = accountMap.get(t.accountId)?.label ?? '';
          const stratDisplay = resolveTradeStrategyDisplay(t, strategyLibrary);
          const hay = `${t.symbol} ${t.setup} ${stratDisplay.mainStrategyName} ${stratDisplay.categoryName} ${stratDisplay.setupName} ${stratDisplay.variantName} ${t.customSetupName ?? ''} ${t.setupNotes ?? ''} ${t.notes} ${t.mistake} ${t.session} ${t.ticketId ?? ''} ${accLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'date') {
          cmp = `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
        } else if (sortField === 'symbol') {
          cmp = a.symbol.localeCompare(b.symbol);
        } else if (sortField === 'netPnl') {
          cmp = a.netPnl - b.netPnl;
        } else if (sortField === 'rMultiple') {
          cmp = a.rMultiple - b.rMultiple;
        } else if (sortField === 'grade') {
          cmp = (a.setupGrade ?? a.grade).localeCompare(b.setupGrade ?? b.grade);
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [
    trades,
    search,
    assetFilter,
    sourceFilter,
    sideFilter,
    outcomeFilter,
    sortField,
    sortAsc,
    accountMap,
    strategyLibrary,
  ]);

  const filteredSummary = useMemo(
    () => computeAnalytics(filtered, startingBalance),
    [filtered, startingBalance],
  );

  const hasFilters =
    search !== '' ||
    assetFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    sideFilter !== 'ALL' ||
    outcomeFilter !== 'ALL';

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setAssetFilter('ALL');
    setSourceFilter('ALL');
    setSideFilter('ALL');
    setOutcomeFilter('ALL');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search symbol, ticket #, setup, account, or notes..."
              aria-label="Search trades"
              className="w-full pl-10 pr-4 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={assetFilter}
              onChange={(e) => setAssetFilter(e.target.value as 'ALL' | AssetClass)}
              aria-label="Filter by asset class"
              className="px-3 py-2 text-xs font-medium rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#CBD5E1] cursor-pointer"
            >
              <option value="ALL">All Assets</option>
              <option value="Futures">Futures</option>
              <option value="Equities">Equities</option>
              <option value="Options">Options</option>
              <option value="Forex">Forex</option>
              <option value="Crypto">Crypto</option>
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'ALL' | DataSource)}
              aria-label="Filter by data source"
              className="px-3 py-2 text-xs font-medium rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#CBD5E1] cursor-pointer"
            >
              <option value="ALL">All Sources</option>
              <option value="Manual">Manual</option>
              <option value="MT5 HTML Import">MT5 HTML Import</option>
              <option value="MT5 PDF Import">MT5 PDF Import</option>
              <option value="MT5 CSV Import">MT5 CSV Import</option>
              <option value="MT5 EA Bridge">MT5 EA Bridge</option>
            </select>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0A0D12] border border-[#242D3D]">
              {(['ALL', 'Long', 'Short'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSideFilter(s)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    sideFilter === s
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#64748B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {s === 'ALL' ? 'All Sides' : s}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0A0D12] border border-[#242D3D]">
              {(['ALL', 'Win', 'Loss', 'Breakeven'] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setOutcomeFilter(o)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    outcomeFilter === o
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#64748B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {o === 'ALL' ? 'All Outcomes' : o === 'Breakeven' ? 'BE' : o}
                </button>
              ))}
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] rounded-lg border border-[#242D3D] bg-[#0A0D12] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => exportTradesToCSV(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white rounded-lg border border-[#242D3D] hover:border-[#334155] bg-[#171D28] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-[#1E2634] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#94A3B8]">
          <div>
            Showing{' '}
            <span className="font-mono font-semibold text-[#F1F5F9] tabular-nums">
              {filtered.length}
            </span>{' '}
            of {trades.length} scoped trades
          </div>
          <div>
            Net P&L:{' '}
            <span
              className={`font-mono font-semibold tabular-nums ${
                filteredSummary.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
              }`}
            >
              {formatCurrency(filteredSummary.netPnl, true)}
            </span>
          </div>
          <div>
            Win Rate:{' '}
            <span className="font-mono font-semibold text-[#F1F5F9] tabular-nums">
              {filteredSummary.winRate.toFixed(1)}%
            </span>
          </div>
          <div>
            Comm & Swaps:{' '}
            <span className="font-mono text-[#CBD5E1] tabular-nums">
              {formatCurrency(filteredSummary.totalFees)}
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-[#94A3B8] mb-4">
              {trades.length === 0
                ? 'Your MyTradeMetrics journal is empty for the active account selection.'
                : 'No trades match your active search or filter criteria.'}
            </p>
            {trades.length === 0 ? (
              <button
                type="button"
                onClick={onOpenNewTrade}
                className="px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
              >
                Log First Trade
              </button>
            ) : (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-[#F1F5F9] text-sm font-medium cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#242D3D] bg-[#151B26] text-xs font-medium text-[#94A3B8]">
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer"
                    >
                      <span>Date / Account</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('symbol')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer"
                    >
                      <span>Symbol</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Side</th>
                  <th className="py-3 px-4 whitespace-nowrap">Setup / ICT Context</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Entry / Exit</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('rMultiple')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F5F9] ml-auto cursor-pointer"
                    >
                      <span>R-Mult</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('netPnl')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F5F9] ml-auto cursor-pointer"
                    >
                      <span>Net P&L</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('grade')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F5F9] ml-auto cursor-pointer"
                    >
                      <span>Grade</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2432] text-sm">
                {filtered.map((trade) => {
                  const outcome = getTradeOutcome(trade);
                  const isConfirming = confirmDeleteId === trade.id;
                  const acc = accountMap.get(trade.accountId);
                  const strat = resolveTradeStrategyDisplay(trade, strategyLibrary);
                  const psyRec = recordByTradeId.get(trade.id);
                  const psyScores = psyRec ? computePsychologyScores(psyRec) : null;
                  return (
                    <tr
                      key={trade.id}
                      onClick={() => onSelectTrade(trade)}
                      className="hover:bg-[#161D2A] transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs text-[#F1F5F9] tabular-nums">
                          {trade.date} · {trade.time}
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          {acc?.label ?? 'Account'} · {trade.dataSource}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#F1F5F9]">{trade.symbol}</div>
                        <div className="text-xs text-[#64748B]">
                          {trade.assetClass}
                          {trade.ticketId ? ` · #${trade.ticketId}` : ''}
                        </div>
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
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs text-[#E2E8F0]">
                          {!strat.isLegacyUnassigned && (
                            <span className="text-[#3B82F6] font-medium mr-1.5">
                              {strat.mainStrategyName} ·
                            </span>
                          )}
                          {strat.setupName}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] mt-0.5">
                          {trade.ictContext
                            ? `${trade.ictContext.dailyBias} Bias · ${trade.ictContext.dealingRangeZone}`
                            : strat.isLegacyUnassigned
                            ? `${trade.session} · Unassigned hierarchy`
                            : `${strat.executionType} · ${trade.session}`}
                          {trade.mistake !== 'None' && (
                            <span className="text-[#F59E0B] ml-2">
                              · {trade.mistake}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#CBD5E1] tabular-nums whitespace-nowrap">
                        <div>{formatPrice(trade.entryPrice, trade.assetClass)}</div>
                        <div className="text-[#64748B]">
                          → {formatPrice(trade.exitPrice, trade.assetClass)}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap ${
                          trade.rMultiple >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {trade.rMultiple >= 0 ? '+' : ''}
                        {trade.rMultiple.toFixed(2)}R
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            trade.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {formatCurrency(trade.netPnl, true)}
                        </div>
                        <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                          {outcome} · Fee {formatCurrency(trade.fees)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-[#CBD5E1]">
                          {strat.setupGrade}
                        </div>
                        {psyScores && (
                          <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                            Psy {psyScores.overall !== null ? psyScores.overall.toFixed(1) : '—'}
                          </div>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTrade(trade.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-xs font-medium rounded bg-[#EF4444] text-white hover:bg-[#DC2626] cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs font-medium rounded bg-[#1E293B] text-[#CBD5E1] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {onAssessTradePsychology && (
                              <button
                                type="button"
                                onClick={() => onAssessTradePsychology(trade)}
                                title={
                                  psyRec
                                    ? 'Review Trade Psychology'
                                    : 'Assess Trade Psychology'
                                }
                                aria-label={`Assess psychology for ${trade.symbol} trade`}
                                className={`p-1.5 rounded transition-colors cursor-pointer ${
                                  psyRec
                                    ? 'text-[#3B82F6] hover:text-[#60A5FA]'
                                    : 'text-[#64748B] hover:text-[#3B82F6]'
                                }`}
                              >
                                <Brain className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(trade.id)}
                              aria-label={`Delete ${trade.symbol} trade`}
                              className="p-1.5 text-[#64748B] hover:text-[#EF4444] rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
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
