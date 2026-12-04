import {
  AccountTransaction,
  AssetClass,
  EmotionalState,
  MT5Account,
  MarketSession,
  PsychologyEntry,
  SetupStrategy,
  StrategyLibrary,
  Trade,
  TradeOutcome,
} from '../types/trading';
import { resolveTradeStrategyDisplay } from '../data/strategyLibrary';

export interface EquityPoint {
  date: string;
  label: string;
  equity: number;
  dailyPnl: number;
  cumulativePnl: number;
  drawdown: number;
  tradeCount: number;
}

export interface GroupMetric {
  key: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  commissions: number;
  swaps: number;
  profitFactor: number;
  avgR: number;
}

export interface AnalyticsSummary {
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  grossProfit: number;
  grossLoss: number;
  totalCommissions: number;
  totalSwaps: number;
  totalFees: number;
  netPnl: number;
  profitFactor: number;
  expectancyDollar: number;
  expectancyR: number;
  avgWin: number;
  avgLoss: number;
  largestWin: number;
  largestLoss: number;
  maxDrawdownDollar: number;
  maxDrawdownPercent: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  currentStreak: { type: 'Win' | 'Loss' | 'None'; count: number };
  avgRMultiple: number;
  longCount: number;
  shortCount: number;
  longPnl: number;
  shortPnl: number;
  longWinRate: number;
  shortWinRate: number;
  longAvgR: number;
  shortAvgR: number;
}

export interface DetailedReport {
  initialDeposit: number;
  totalDeposits: number;
  totalWithdrawals: number;
  startingBalance: number;
  endingBalance: number;
  currentEquity: number;
  summary: AnalyticsSummary;
  monthlyMetrics: GroupMetric[];
  dailyMetrics: GroupMetric[];
  instrumentMetrics: GroupMetric[];
}

export function getTradeOutcome(trade: Trade): TradeOutcome {
  if (trade.netPnl > 25) return 'Win';
  if (trade.netPnl < -25) return 'Loss';
  return 'Breakeven';
}

export function formatCurrency(value: number, showSign = false, currency = 'USD'): string {
  const abs = Math.abs(value);
  const symbol =
    currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'JPY' ? '¥' : '$';
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value < 0) return `-${symbol}${formatted}`;
  if (showSign && value > 0) return `+${symbol}${formatted}`;
  return `${symbol}${formatted}`;
}

export function formatCompactCurrency(value: number, showSign = false): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : showSign && value > 0 ? '+' : '';
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(2)}k`;
  }
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatPrice(price: number, assetClass: AssetClass): string {
  if (assetClass === 'Forex') return price.toFixed(4);
  if (price >= 1000) {
    return price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return price.toFixed(2);
}

export function sortTradesChronological(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => {
    const dtA = `${a.date}T${a.time}`;
    const dtB = `${b.date}T${b.time}`;
    return dtA.localeCompare(dtB);
  });
}

export function sortTradesNewestFirst(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => {
    const dtA = `${a.date}T${a.time}`;
    const dtB = `${b.date}T${b.time}`;
    return dtB.localeCompare(dtA);
  });
}

export function computeAnalytics(trades: Trade[], startingBalance: number): AnalyticsSummary {
  const ordered = sortTradesChronological(trades);
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalCommissions = 0;
  let totalSwaps = 0;
  let totalFees = 0;
  let netPnl = 0;
  let largestWin = 0;
  let largestLoss = 0;
  let totalR = 0;
  let longCount = 0;
  let shortCount = 0;
  let longWins = 0;
  let longLosses = 0;
  let shortWins = 0;
  let shortLosses = 0;
  let longPnl = 0;
  let shortPnl = 0;
  let longTotalR = 0;
  let shortTotalR = 0;

  let peakEquity = startingBalance;
  let currentEquity = startingBalance;
  let maxDrawdownDollar = 0;
  let maxDrawdownPercent = 0;

  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let runningWinStreak = 0;
  let runningLossStreak = 0;

  for (const t of ordered) {
    const outcome = getTradeOutcome(t);
    if (outcome === 'Win') {
      wins++;
      grossProfit += t.netPnl;
      if (t.netPnl > largestWin) largestWin = t.netPnl;
      runningWinStreak++;
      runningLossStreak = 0;
      if (runningWinStreak > maxConsecutiveWins) maxConsecutiveWins = runningWinStreak;
    } else if (outcome === 'Loss') {
      losses++;
      grossLoss += Math.abs(t.netPnl);
      if (t.netPnl < largestLoss) largestLoss = t.netPnl;
      runningLossStreak++;
      runningWinStreak = 0;
      if (runningLossStreak > maxConsecutiveLosses) maxConsecutiveLosses = runningLossStreak;
    } else {
      breakevens++;
    }

    totalCommissions += t.commission ?? t.fees ?? 0;
    totalSwaps += t.swap ?? 0;
    totalFees += t.fees ?? 0;
    netPnl += t.netPnl;
    totalR += t.rMultiple;

    if (t.side === 'Long') {
      longCount++;
      longPnl += t.netPnl;
      longTotalR += t.rMultiple;
      if (outcome === 'Win') longWins++;
      else if (outcome === 'Loss') longLosses++;
    } else {
      shortCount++;
      shortPnl += t.netPnl;
      shortTotalR += t.rMultiple;
      if (outcome === 'Win') shortWins++;
      else if (outcome === 'Loss') shortLosses++;
    }

    currentEquity += t.netPnl;
    if (currentEquity > peakEquity) {
      peakEquity = currentEquity;
    }
    const dd = peakEquity - currentEquity;
    if (dd > maxDrawdownDollar) {
      maxDrawdownDollar = dd;
    }
    const ddPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPercent) {
      maxDrawdownPercent = ddPct;
    }
  }

  let streakType: 'Win' | 'Loss' | 'None' = 'None';
  let streakCount = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    const outcome = getTradeOutcome(ordered[i]);
    if (outcome === 'Breakeven') continue;
    if (streakType === 'None') {
      streakType = outcome;
      streakCount = 1;
    } else if (streakType === outcome) {
      streakCount++;
    } else {
      break;
    }
  }

  const totalTrades = ordered.length;
  const decisiveTrades = wins + losses;
  const winRate = decisiveTrades > 0 ? (wins / decisiveTrades) * 100 : 0;
  const avgWin = wins > 0 ? grossProfit / wins : 0;
  const avgLoss = losses > 0 ? grossLoss / losses : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;
  const expectancyDollar = totalTrades > 0 ? netPnl / totalTrades : 0;
  const expectancyR = totalTrades > 0 ? totalR / totalTrades : 0;

  const longDecisive = longWins + longLosses;
  const shortDecisive = shortWins + shortLosses;

  return {
    totalTrades,
    wins,
    losses,
    breakevens,
    winRate,
    grossProfit,
    grossLoss,
    totalCommissions,
    totalSwaps,
    totalFees,
    netPnl,
    profitFactor,
    expectancyDollar,
    expectancyR,
    avgWin,
    avgLoss,
    largestWin,
    largestLoss,
    maxDrawdownDollar,
    maxDrawdownPercent,
    maxConsecutiveWins,
    maxConsecutiveLosses,
    currentStreak: { type: streakType, count: streakCount },
    avgRMultiple: totalTrades > 0 ? totalR / totalTrades : 0,
    longCount,
    shortCount,
    longPnl,
    shortPnl,
    longWinRate: longDecisive > 0 ? (longWins / longDecisive) * 100 : 0,
    shortWinRate: shortDecisive > 0 ? (shortWins / shortDecisive) * 100 : 0,
    longAvgR: longCount > 0 ? longTotalR / longCount : 0,
    shortAvgR: shortCount > 0 ? shortTotalR / shortCount : 0,
  };
}

export function buildEquityCurve(trades: Trade[], startingBalance: number): EquityPoint[] {
  const ordered = sortTradesChronological(trades);
  const byDay = new Map<string, { pnl: number; count: number }>();

  for (const t of ordered) {
    const existing = byDay.get(t.date) ?? { pnl: 0, count: 0 };
    existing.pnl += t.netPnl;
    existing.count += 1;
    byDay.set(t.date, existing);
  }

  const sortedDates = Array.from(byDay.keys()).sort();
  if (sortedDates.length === 0) return [];

  let equity = startingBalance;
  let cumulativePnl = 0;
  let peak = startingBalance;

  return sortedDates.map((date) => {
    const day = byDay.get(date)!;
    equity += day.pnl;
    cumulativePnl += day.pnl;
    if (equity > peak) peak = equity;
    const drawdown = peak - equity;
    const [, m, d] = date.split('-');
    return {
      date,
      label: `${m}/${d}`,
      equity,
      dailyPnl: day.pnl,
      cumulativePnl,
      drawdown,
      tradeCount: day.count,
    };
  });
}

function groupByField(
  trades: Trade[],
  getKey: (t: Trade) => string,
  sortMode: 'pnl' | 'keyDesc' = 'pnl',
): GroupMetric[] {
  const map = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = getKey(t);
    const list = map.get(k) ?? [];
    list.push(t);
    map.set(k, list);
  }

  const results: GroupMetric[] = [];
  for (const [key, group] of map.entries()) {
    let wins = 0;
    let losses = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let commissions = 0;
    let swaps = 0;
    let netPnl = 0;
    let totalR = 0;

    for (const t of group) {
      const outcome = getTradeOutcome(t);
      if (outcome === 'Win') {
        wins++;
        grossProfit += t.netPnl;
      } else if (outcome === 'Loss') {
        losses++;
        grossLoss += Math.abs(t.netPnl);
      }
      commissions += t.commission ?? t.fees ?? 0;
      swaps += t.swap ?? 0;
      netPnl += t.netPnl;
      totalR += t.rMultiple;
    }

    const decisive = wins + losses;
    results.push({
      key,
      trades: group.length,
      wins,
      losses,
      winRate: decisive > 0 ? (wins / decisive) * 100 : 0,
      netPnl,
      grossProfit,
      grossLoss,
      commissions,
      swaps,
      profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0,
      avgR: group.length > 0 ? totalR / group.length : 0,
    });
  }

  if (sortMode === 'keyDesc') {
    return results.sort((a, b) => b.key.localeCompare(a.key));
  }
  return results.sort((a, b) => b.netPnl - a.netPnl);
}

export function getSetupMetrics(
  trades: Trade[],
  library?: StrategyLibrary,
): GroupMetric[] {
  return groupByField(trades, (t) =>
    library ? resolveTradeStrategyDisplay(t, library).setupName : (t.setup as SetupStrategy),
  );
}

export function getMainStrategyMetrics(
  trades: Trade[],
  library: StrategyLibrary,
): GroupMetric[] {
  return groupByField(
    trades,
    (t) => resolveTradeStrategyDisplay(t, library).mainStrategyName,
  );
}

export function getSetupCategoryMetrics(
  trades: Trade[],
  library: StrategyLibrary,
): GroupMetric[] {
  return groupByField(
    trades,
    (t) => resolveTradeStrategyDisplay(t, library).categoryName,
  );
}

export function getSetupVariantMetrics(
  trades: Trade[],
  library: StrategyLibrary,
): GroupMetric[] {
  return groupByField(
    trades,
    (t) => resolveTradeStrategyDisplay(t, library).variantName,
  );
}

export function getExecutionTypeMetrics(
  trades: Trade[],
  library: StrategyLibrary,
): GroupMetric[] {
  return groupByField(
    trades,
    (t) => resolveTradeStrategyDisplay(t, library).executionType,
  );
}

export function getSetupGradeMetrics(trades: Trade[]): GroupMetric[] {
  return groupByField(trades, (t) => `Grade ${t.setupGrade ?? t.grade}`);
}

export function getAssetClassMetrics(trades: Trade[]): GroupMetric[] {
  return groupByField(trades, (t) => t.assetClass);
}

export function getSessionMetrics(trades: Trade[]): GroupMetric[] {
  return groupByField(trades, (t) => t.session as MarketSession);
}

export function getInstrumentMetrics(trades: Trade[]): GroupMetric[] {
  return groupByField(trades, (t) => t.symbol);
}

export function getMonthlyMetrics(trades: Trade[]): GroupMetric[] {
  return groupByField(trades, (t) => t.date.slice(0, 7), 'keyDesc');
}

export function getDailyMetrics(trades: Trade[]): GroupMetric[] {
  return groupByField(trades, (t) => t.date, 'keyDesc');
}

export function getDayOfWeekMetrics(trades: Trade[]): GroupMetric[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const grouped = groupByField(trades, (t) => {
    const [y, m, d] = t.date.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return days[dt.getDay()];
  });
  return order
    .map(
      (dayName) =>
        grouped.find((g) => g.key === dayName) ?? {
          key: dayName,
          trades: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          netPnl: 0,
          grossProfit: 0,
          grossLoss: 0,
          commissions: 0,
          swaps: 0,
          profitFactor: 0,
          avgR: 0,
        },
    )
    .filter((g) => g.trades > 0 || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(g.key));
}

export interface ICTAnalyticsBreakdown {
  ictTaggedCount: number;
  withBiasTrades: GroupMetric;
  againstBiasTrades: GroupMetric;
  zoneMetrics: GroupMetric[];
  structureMetrics: GroupMetric[];
  killzoneMetrics: GroupMetric[];
}

export function getICTAnalytics(trades: Trade[]): ICTAnalyticsBreakdown {
  const ictTrades = trades.filter((t) => Boolean(t.ictContext));

  const isWithBias = (t: Trade): string => {
    const bias = t.ictContext?.dailyBias;
    if (!bias || bias === 'Neutral') return 'Neutral Bias';
    const aligned =
      (bias === 'Bullish' && t.side === 'Long') ||
      (bias === 'Bearish' && t.side === 'Short');
    return aligned ? 'Aligned With Daily Bias' : 'Counter Daily Bias';
  };

  const biasGroups = groupByField(ictTrades, isWithBias);
  const emptyGroup = (key: string): GroupMetric => ({
    key,
    trades: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    netPnl: 0,
    grossProfit: 0,
    grossLoss: 0,
    commissions: 0,
    swaps: 0,
    profitFactor: 0,
    avgR: 0,
  });

  return {
    ictTaggedCount: ictTrades.length,
    withBiasTrades:
      biasGroups.find((g) => g.key === 'Aligned With Daily Bias') ??
      emptyGroup('Aligned With Daily Bias'),
    againstBiasTrades:
      biasGroups.find((g) => g.key === 'Counter Daily Bias') ??
      emptyGroup('Counter Daily Bias'),
    zoneMetrics: groupByField(
      ictTrades,
      (t) => t.ictContext?.dealingRangeZone ?? 'Equilibrium',
    ),
    structureMetrics: groupByField(
      ictTrades,
      (t) => t.ictContext?.marketStructure ?? 'BOS (Break of Structure)',
    ),
    killzoneMetrics: groupByField(
      ictTrades,
      (t) => t.ictContext?.killzone ?? 'Other',
    ),
  };
}

export function computeDetailedReport(
  accounts: MT5Account[],
  filteredTrades: Trade[],
  filteredTransactions: AccountTransaction[],
): DetailedReport {
  const initialDeposit = accounts.reduce((acc, a) => acc + a.initialBalance, 0);
  const totalDeposits = filteredTransactions
    .filter((tx) => tx.type === 'Deposit' || tx.type === 'Credit')
    .reduce((acc, tx) => acc + Math.max(0, tx.amount), 0);
  const totalWithdrawals = filteredTransactions
    .filter((tx) => tx.type === 'Withdrawal' || tx.amount < 0)
    .reduce((acc, tx) => acc + Math.abs(tx.amount), 0);

  const startingBalance = initialDeposit;
  const summary = computeAnalytics(filteredTrades, startingBalance);
  const netCashflowAdjustments = totalDeposits > initialDeposit
    ? totalDeposits - initialDeposit - totalWithdrawals
    : -totalWithdrawals;
  const endingBalance = startingBalance + summary.netPnl + netCashflowAdjustments;

  const currentEquityFromAccounts = accounts.reduce((acc, a) => acc + a.equity, 0);
  const currentEquity =
    accounts.length > 0 ? currentEquityFromAccounts : endingBalance;

  return {
    initialDeposit,
    totalDeposits: Math.max(totalDeposits, initialDeposit),
    totalWithdrawals,
    startingBalance,
    endingBalance,
    currentEquity,
    summary,
    monthlyMetrics: getMonthlyMetrics(filteredTrades),
    dailyMetrics: getDailyMetrics(filteredTrades),
    instrumentMetrics: getInstrumentMetrics(filteredTrades),
  };
}

export interface RDistributionBucket {
  label: string;
  count: number;
  isPositive: boolean;
}

export function getRDistribution(trades: Trade[]): RDistributionBucket[] {
  const buckets = [
    { label: '≤ -1.5R', min: -Infinity, max: -1.5, isPositive: false },
    { label: '-1.5 to -0.5R', min: -1.5, max: -0.5, isPositive: false },
    { label: '-0.5 to 0.5R', min: -0.5, max: 0.5, isPositive: true },
    { label: '0.5 to 1.5R', min: 0.5, max: 1.5, isPositive: true },
    { label: '1.5 to 2.5R', min: 1.5, max: 2.5, isPositive: true },
    { label: '> 2.5R', min: 2.5, max: Infinity, isPositive: true },
  ];

  return buckets.map((b) => ({
    label: b.label,
    isPositive: b.isPositive,
    count: trades.filter((t) => t.rMultiple > b.min && t.rMultiple <= b.max).length,
  }));
}

export interface EmotionCorrelation {
  emotion: EmotionalState | 'FOMO';
  entryCount: number;
  linkedTrades: number;
  netPnl: number;
  avgDiscipline: number;
}

export function getEmotionCorrelations(
  entries: PsychologyEntry[],
  trades: Trade[],
): EmotionCorrelation[] {
  const map = new Map<EmotionalState | 'FOMO', PsychologyEntry[]>();
  for (const e of entries) {
    const list = map.get(e.emotion) ?? [];
    list.push(e);
    map.set(e.emotion, list);
  }

  const tradesByDate = new Map<string, Trade[]>();
  for (const t of trades) {
    const list = tradesByDate.get(t.date) ?? [];
    list.push(t);
    tradesByDate.set(t.date, list);
  }

  const results: EmotionCorrelation[] = [];
  for (const [emotion, list] of map.entries()) {
    const uniqueDates = Array.from(new Set(list.map((e) => e.date)));
    let netPnl = 0;
    let linkedTrades = 0;
    for (const dt of uniqueDates) {
      const dayTrades = tradesByDate.get(dt) ?? [];
      linkedTrades += dayTrades.length;
      netPnl += dayTrades.reduce((acc, t) => acc + t.netPnl, 0);
    }
    const avgDiscipline =
      list.reduce((acc, e) => acc + e.disciplineScore, 0) / list.length;

    results.push({
      emotion,
      entryCount: list.length,
      linkedTrades,
      netPnl,
      avgDiscipline,
    });
  }

  return results.sort((a, b) => b.netPnl - a.netPnl);
}

export function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  const isSafeNegativeNumber = /^-\d+(\.\d+)?%?$/.test(str);
  const neutralized =
    typeof val !== 'number' && !isSafeNegativeNumber && /^[=+\-@\t\r]/.test(str)
      ? `'${str}`
      : str;
  if (
    neutralized.includes(',') ||
    neutralized.includes('"') ||
    neutralized.includes('\n') ||
    neutralized.includes('\r')
  ) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function exportTradesToCSV(trades: Trade[]): void {
  const headers = [
    'Date',
    'Time',
    'AccountId',
    'TicketId',
    'DataSource',
    'Symbol',
    'AssetClass',
    'Side',
    'Session',
    'Setup',
    'EntryPrice',
    'ExitPrice',
    'StopLoss',
    'Quantity',
    'Multiplier',
    'Commission',
    'Swap',
    'TotalFees',
    'GrossPnL',
    'NetPnL',
    'RiskAmount',
    'RMultiple',
    'Grade',
    'Mistake',
    'DailyBias',
    'MarketStructure',
    'Zone',
    'Notes',
  ];

  const escapeCsv = escapeCsvCell;

  const rows = sortTradesNewestFirst(trades).map((t) =>
    [
      t.date,
      t.time,
      t.accountId,
      t.ticketId ?? '',
      t.dataSource,
      t.symbol,
      t.assetClass,
      t.side,
      t.session,
      t.setup,
      t.entryPrice,
      t.exitPrice,
      t.stopLoss,
      t.quantity,
      t.multiplier,
      t.commission.toFixed(2),
      t.swap.toFixed(2),
      t.fees.toFixed(2),
      t.grossPnl.toFixed(2),
      t.netPnl.toFixed(2),
      t.riskAmount.toFixed(2),
      t.rMultiple.toFixed(2),
      t.grade,
      t.mistake,
      t.ictContext?.dailyBias ?? '',
      t.ictContext?.marketStructure ?? '',
      t.ictContext?.dealingRangeZone ?? '',
      t.notes,
    ]
      .map(escapeCsv)
      .join(','),
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `mytrademetrics-export-${new Date().toISOString().slice(0, 10)}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportToCSV(report: DetailedReport, scopeLabel: string): void {
  const s = report.summary;
  const lines: string[] = [
    'MyTradeMetrics — MT5 Detailed Summary Report',
    `Scope,${escapeCsvCell(scopeLabel)}`,
    `Generated,${escapeCsvCell(new Date().toISOString())}`,
    '',
    'Capital & Cashflow,Value',
    `Initial Deposit,${report.initialDeposit.toFixed(2)}`,
    `Total Deposits,${report.totalDeposits.toFixed(2)}`,
    `Total Withdrawals,${report.totalWithdrawals.toFixed(2)}`,
    `Starting Balance,${report.startingBalance.toFixed(2)}`,
    `Ending Balance,${report.endingBalance.toFixed(2)}`,
    `Current Equity,${report.currentEquity.toFixed(2)}`,
    '',
    'Profitability & Costs,Value',
    `Gross Profit,${s.grossProfit.toFixed(2)}`,
    `Gross Loss,-${s.grossLoss.toFixed(2)}`,
    `Net Profit,${s.netPnl.toFixed(2)}`,
    `Total Commissions,${s.totalCommissions.toFixed(2)}`,
    `Total Swaps,${s.totalSwaps.toFixed(2)}`,
    `Total Trading Fees,${s.totalFees.toFixed(2)}`,
    '',
    'Trade Statistics,Value',
    `Total Trades,${s.totalTrades}`,
    `Winning Trades,${s.wins}`,
    `Losing Trades,${s.losses}`,
    `Breakeven Trades,${s.breakevens}`,
    `Win Rate,${s.winRate.toFixed(2)}%`,
    `Profit Factor,${s.profitFactor.toFixed(2)}`,
    `Average Profit Per Trade,${s.avgWin.toFixed(2)}`,
    `Average Loss Per Trade,-${s.avgLoss.toFixed(2)}`,
    `Average R-Multiple,${s.avgRMultiple.toFixed(2)}R`,
    `Largest Winning Trade,${s.largestWin.toFixed(2)}`,
    `Largest Losing Trade,${s.largestLoss.toFixed(2)}`,
    `Maximum Drawdown ($),-${s.maxDrawdownDollar.toFixed(2)}`,
    `Maximum Drawdown (%),${s.maxDrawdownPercent.toFixed(2)}%`,
    `Max Consecutive Wins,${s.maxConsecutiveWins}`,
    `Max Consecutive Losses,${s.maxConsecutiveLosses}`,
    `Long Trades / Win Rate / Net PnL,${s.longCount} / ${s.longWinRate.toFixed(1)}% / ${s.longPnl.toFixed(2)}`,
    `Short Trades / Win Rate / Net PnL,${s.shortCount} / ${s.shortWinRate.toFixed(1)}% / ${s.shortPnl.toFixed(2)}`,
    '',
    'Instrument Performance,Trades,Wins,Losses,WinRate%,AvgR,NetPnL',
    ...report.instrumentMetrics.map(
      (m) =>
        `${escapeCsvCell(m.key)},${m.trades},${m.wins},${m.losses},${m.winRate.toFixed(1)}%,${m.avgR.toFixed(2)},${m.netPnl.toFixed(2)}`,
    ),
    '',
    'Monthly Performance,Trades,Wins,Losses,WinRate%,NetPnL',
    ...report.monthlyMetrics.map(
      (m) =>
        `${escapeCsvCell(m.key)},${m.trades},${m.wins},${m.losses},${m.winRate.toFixed(1)}%,${m.netPnl.toFixed(2)}`,
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `mt5-summary-report-${new Date().toISOString().slice(0, 10)}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
