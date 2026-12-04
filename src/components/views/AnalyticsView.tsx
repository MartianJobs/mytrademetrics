import React, { useMemo, useState } from 'react';
import { Brain, Filter, RotateCcw } from 'lucide-react';
import {
  AccountSettings,
  ExecutionGrade,
  ExecutionType,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from '../../types/trading';
import {
  EXECUTION_TYPES,
  getCategoriesForStrategy,
  getVariantsForSetup,
} from '../../data/strategyLibrary';
import {
  computeAnalytics,
  formatCurrency,
  getAssetClassMetrics,
  getDayOfWeekMetrics,
  getExecutionTypeMetrics,
  getICTAnalytics,
  getMainStrategyMetrics,
  getRDistribution,
  getSessionMetrics,
  getSetupCategoryMetrics,
  getSetupGradeMetrics,
  getSetupMetrics,
  getSetupVariantMetrics,
  GroupMetric,
} from '../../utils/analytics';
import {
  aggregateScores,
  isFomoTriggered,
  isImpulsiveTriggered,
} from '../../utils/psychologyAnalytics';
import { SearchableOption, SearchableSelect } from '../common/SearchableSelect';

interface AnalyticsViewProps {
  trades: Trade[];
  accountSettings: AccountSettings;
  strategyLibrary: StrategyLibrary;
  tradeRecords?: TradePsychologyRecord[];
  onOpenNewTrade: () => void;
}

type BreakdownTab =
  | 'main_strategy'
  | 'category'
  | 'setup'
  | 'variant'
  | 'execution_type'
  | 'setup_grade'
  | 'session'
  | 'asset'
  | 'ict_zone'
  | 'ict_structure'
  | 'ict_killzone';

const SETUP_GRADES: ExecutionGrade[] = ['A+', 'A', 'B', 'C'];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  trades,
  accountSettings,
  strategyLibrary,
  tradeRecords = [],
  onOpenNewTrade,
}) => {
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('setup');

  // 5-Level Hierarchy + Grade Filters
  const [mainStrategyFilter, setMainStrategyFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [setupFilter, setSetupFilter] = useState<string>('');
  const [variantFilter, setVariantFilter] = useState<string>('');
  const [executionTypeFilter, setExecutionTypeFilter] = useState<string>('');
  const [gradeFilter, setGradeFilter] = useState<string>('');

  // Cascading Filter Options
  const mainStrategyOptions = useMemo<SearchableOption[]>(() => {
    const opts: SearchableOption[] = [
      { value: '', label: 'All Main Strategies' },
      ...strategyLibrary.mainStrategies.map((m) => ({
        value: m.id,
        label: m.name,
        subtitle: m.description,
      })),
      {
        value: '__unassigned__',
        label: 'Unassigned / Legacy Trades',
        subtitle: 'Trades logged before strategy hierarchy assignment',
      },
    ];
    return opts;
  }, [strategyLibrary.mainStrategies]);

  const categoryOptions = useMemo<SearchableOption[]>(() => {
    const cats =
      mainStrategyFilter && mainStrategyFilter !== '__unassigned__'
        ? getCategoriesForStrategy(strategyLibrary, mainStrategyFilter)
        : strategyLibrary.setupCategories;

    const stratNameMap = new Map(
      strategyLibrary.mainStrategies.map((m) => [m.id, m.name]),
    );

    return [
      { value: '', label: 'All Setup Categories' },
      ...cats.map((c) => ({
        value: c.id,
        label: c.name,
        metaText: !mainStrategyFilter ? stratNameMap.get(c.mainStrategyId) : undefined,
        subtitle: c.description,
      })),
    ];
  }, [strategyLibrary, mainStrategyFilter]);

  const setupOptions = useMemo<SearchableOption[]>(() => {
    let setups = strategyLibrary.setups;
    if (categoryFilter) {
      setups = setups.filter((s) => s.categoryIds.includes(categoryFilter));
    } else if (mainStrategyFilter && mainStrategyFilter !== '__unassigned__') {
      const catIds = new Set(
        getCategoriesForStrategy(strategyLibrary, mainStrategyFilter).map((c) => c.id),
      );
      setups = setups.filter((s) => s.categoryIds.some((cid) => catIds.has(cid)));
    }

    return [
      { value: '', label: 'All Setups' },
      ...setups.map((s) => ({
        value: s.id,
        label: s.name,
        isFavorite: s.isFavorite,
        subtitle: s.description,
      })),
      {
        value: '__custom__',
        label: 'Custom / Manual Setups',
        subtitle: 'Ad-hoc custom setup names',
      },
    ];
  }, [strategyLibrary, categoryFilter, mainStrategyFilter]);

  const variantOptions = useMemo<SearchableOption[]>(() => {
    let variants = strategyLibrary.setupVariants;
    if (setupFilter && setupFilter !== '__custom__') {
      variants = getVariantsForSetup(strategyLibrary, setupFilter);
    } else if (setupFilter === '__custom__') {
      variants = [];
    }

    const setupNameMap = new Map(
      strategyLibrary.setups.map((s) => [s.id, s.name]),
    );

    return [
      { value: '', label: 'All Variants' },
      ...variants.map((v) => ({
        value: v.id,
        label: v.name,
        metaText: !setupFilter ? setupNameMap.get(v.setupId) : undefined,
      })),
    ];
  }, [strategyLibrary, setupFilter]);

  const executionOptions = useMemo<SearchableOption[]>(
    () => [
      { value: '', label: 'All Execution Types' },
      ...EXECUTION_TYPES.map((e) => ({
        value: e.id,
        label: e.label,
        subtitle: e.description,
      })),
    ],
    [],
  );

  const gradeOptions = useMemo<SearchableOption[]>(
    () => [
      { value: '', label: 'All Grades' },
      ...SETUP_GRADES.map((g) => ({
        value: g,
        label: `Grade ${g}`,
      })),
    ],
    [],
  );

  // Handlers that cascade-clear incompatible child selections
  const handleMainStrategyFilterChange = (val: string) => {
    setMainStrategyFilter(val);
    if (val === '__unassigned__') {
      setCategoryFilter('');
      setSetupFilter('');
      setVariantFilter('');
      return;
    }
    if (val && categoryFilter) {
      const validCat = strategyLibrary.setupCategories.some(
        (c) => c.id === categoryFilter && c.mainStrategyId === val,
      );
      if (!validCat) {
        setCategoryFilter('');
        setSetupFilter('');
        setVariantFilter('');
      }
    }
  };

  const handleCategoryFilterChange = (val: string) => {
    setCategoryFilter(val);
    if (val && setupFilter && setupFilter !== '__custom__') {
      const setup = strategyLibrary.setups.find((s) => s.id === setupFilter);
      if (!setup || !setup.categoryIds.includes(val)) {
        setSetupFilter('');
        setVariantFilter('');
      }
    }
  };

  const handleSetupFilterChange = (val: string) => {
    setSetupFilter(val);
    if (variantFilter) {
      const validVar =
        val && val !== '__custom__'
          ? getVariantsForSetup(strategyLibrary, val).some(
              (v) => v.id === variantFilter,
            )
          : false;
      if (!validVar) setVariantFilter('');
    }
  };

  const resetHierarchyFilters = () => {
    setMainStrategyFilter('');
    setCategoryFilter('');
    setSetupFilter('');
    setVariantFilter('');
    setExecutionTypeFilter('');
    setGradeFilter('');
  };

  const hasActiveFilters = Boolean(
    mainStrategyFilter ||
      categoryFilter ||
      setupFilter ||
      variantFilter ||
      executionTypeFilter ||
      gradeFilter,
  );

  const filteredTrades = useMemo(() => {
    return trades.filter((t) => {
      if (mainStrategyFilter) {
        if (mainStrategyFilter === '__unassigned__') {
          if (t.mainStrategyId || t.setupId || t.customSetupName) return false;
        } else if (t.mainStrategyId !== mainStrategyFilter) {
          return false;
        }
      }

      if (categoryFilter && t.setupCategoryId !== categoryFilter) {
        return false;
      }

      if (setupFilter) {
        if (setupFilter === '__custom__') {
          const isCustomTrade =
            t.executionType === 'Custom' ||
            t.setupId === '__custom__' ||
            Boolean(t.customSetupName && !t.setupId);
          if (!isCustomTrade) return false;
        } else if (t.setupId !== setupFilter) {
          return false;
        }
      }

      if (variantFilter && t.setupVariantId !== variantFilter) {
        return false;
      }

      if (executionTypeFilter) {
        const exec: ExecutionType = t.executionType ?? 'Preset';
        if (exec !== executionTypeFilter) return false;
      }

      if (gradeFilter) {
        const g = t.setupGrade ?? t.grade;
        if (g !== gradeFilter) return false;
      }

      return true;
    });
  }, [
    trades,
    mainStrategyFilter,
    categoryFilter,
    setupFilter,
    variantFilter,
    executionTypeFilter,
    gradeFilter,
  ]);

  const summary = useMemo(
    () => computeAnalytics(filteredTrades, accountSettings.startingBalance),
    [filteredTrades, accountSettings.startingBalance],
  );

  const mainStrategyMetrics = useMemo(
    () => getMainStrategyMetrics(filteredTrades, strategyLibrary),
    [filteredTrades, strategyLibrary],
  );
  const categoryMetrics = useMemo(
    () => getSetupCategoryMetrics(filteredTrades, strategyLibrary),
    [filteredTrades, strategyLibrary],
  );
  const setupMetrics = useMemo(
    () => getSetupMetrics(filteredTrades, strategyLibrary),
    [filteredTrades, strategyLibrary],
  );
  const variantMetrics = useMemo(
    () => getSetupVariantMetrics(filteredTrades, strategyLibrary),
    [filteredTrades, strategyLibrary],
  );
  const executionTypeMetrics = useMemo(
    () => getExecutionTypeMetrics(filteredTrades, strategyLibrary),
    [filteredTrades, strategyLibrary],
  );
  const setupGradeMetrics = useMemo(
    () => getSetupGradeMetrics(filteredTrades),
    [filteredTrades],
  );
  const sessionMetrics = useMemo(
    () => getSessionMetrics(filteredTrades),
    [filteredTrades],
  );
  const assetMetrics = useMemo(
    () => getAssetClassMetrics(filteredTrades),
    [filteredTrades],
  );
  const dayMetrics = useMemo(
    () => getDayOfWeekMetrics(filteredTrades),
    [filteredTrades],
  );
  const rDist = useMemo(() => getRDistribution(filteredTrades), [filteredTrades]);
  const ictAnalytics = useMemo(
    () => getICTAnalytics(filteredTrades),
    [filteredTrades],
  );

  const behavioralSnapshot = useMemo(() => {
    const filteredIds = new Set(filteredTrades.map((t) => t.id));
    const matched = tradeRecords.filter(
      (r) => r.tradeId && filteredIds.has(r.tradeId),
    );
    if (matched.length === 0) return null;
    const agg = aggregateScores(matched);
    const fomoCount = matched.filter(isFomoTriggered).length;
    const impCount = matched.filter(isImpulsiveTriggered).length;
    return {
      count: matched.length,
      scores: agg,
      fomoPct: (fomoCount / matched.length) * 100,
      impulsivePct: (impCount / matched.length) * 100,
    };
  }, [filteredTrades, tradeRecords]);

  const activeGroupMetrics: GroupMetric[] =
    breakdownTab === 'main_strategy'
      ? mainStrategyMetrics
      : breakdownTab === 'category'
      ? categoryMetrics
      : breakdownTab === 'setup'
      ? setupMetrics
      : breakdownTab === 'variant'
      ? variantMetrics
      : breakdownTab === 'execution_type'
      ? executionTypeMetrics
      : breakdownTab === 'setup_grade'
      ? setupGradeMetrics
      : breakdownTab === 'session'
      ? sessionMetrics
      : breakdownTab === 'asset'
      ? assetMetrics
      : breakdownTab === 'ict_zone'
      ? ictAnalytics.zoneMetrics
      : breakdownTab === 'ict_structure'
      ? ictAnalytics.structureMetrics
      : ictAnalytics.killzoneMetrics;

  if (trades.length === 0) {
    return (
      <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-12 text-center">
        <h2 className="text-base font-semibold text-[#F1F5F9] font-display mb-2">
          No Analytics Available Yet
        </h2>
        <p className="text-sm text-[#94A3B8] mb-5 max-w-md mx-auto">
          Log your first executed trade or import an MT5 statement to generate setup breakdowns, R-multiple distributions, and ICT/SMC bias analytics.
        </p>
        <button
          type="button"
          onClick={onOpenNewTrade}
          className="px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
        >
          Log First Trade
        </button>
      </div>
    );
  }

  const maxDayAbs = Math.max(...dayMetrics.map((d) => Math.abs(d.netPnl)), 100);
  const maxRBucket = Math.max(...rDist.map((b) => b.count), 1);
  const avgWinLossRatio =
    summary.avgLoss > 0 ? summary.avgWin / summary.avgLoss : summary.avgWin > 0 ? 9.99 : 0;

  return (
    <div className="space-y-6">
      {/* 5-Level Strategy Hierarchy & Setup Grade Filter Bar */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#3B82F6] shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Strategy Hierarchy & Execution Filters
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Slice performance across all 5 strategy levels and setup grade
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-[#94A3B8] tabular-nums whitespace-nowrap">
              <strong className="text-[#F1F5F9]">{filteredTrades.length}</strong> of{' '}
              {trades.length} trades
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetHierarchyFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] hover:text-white hover:border-[#334155] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <SearchableSelect
            label="L1 · Main Strategy"
            value={mainStrategyFilter}
            options={mainStrategyOptions}
            placeholder="All Strategies"
            searchPlaceholder="Search strategy..."
            allowClear
            onChange={handleMainStrategyFilterChange}
          />

          <SearchableSelect
            label="L2 · Setup Category"
            value={categoryFilter}
            options={categoryOptions}
            placeholder="All Categories"
            searchPlaceholder="Search category..."
            disabled={mainStrategyFilter === '__unassigned__'}
            allowClear
            onChange={handleCategoryFilterChange}
          />

          <SearchableSelect
            label="L3 · Setup"
            value={setupFilter}
            options={setupOptions}
            placeholder="All Setups"
            searchPlaceholder="Search setup..."
            showFavoritesFilter
            disabled={mainStrategyFilter === '__unassigned__'}
            allowClear
            onChange={handleSetupFilterChange}
          />

          <SearchableSelect
            label="L4 · Setup Variant"
            value={variantFilter}
            options={variantOptions}
            placeholder="All Variants"
            searchPlaceholder="Search variant..."
            disabled={
              mainStrategyFilter === '__unassigned__' || setupFilter === '__custom__'
            }
            allowClear
            onChange={setVariantFilter}
          />

          <SearchableSelect
            label="L5 · Execution Type"
            value={executionTypeFilter}
            options={executionOptions}
            placeholder="All Execution"
            searchPlaceholder="Search execution..."
            allowClear
            onChange={setExecutionTypeFilter}
          />

          <SearchableSelect
            label="Setup Grade"
            value={gradeFilter}
            options={gradeOptions}
            placeholder="All Grades"
            searchPlaceholder="Filter grade..."
            allowClear
            onChange={setGradeFilter}
          />
        </div>
      </section>

      {filteredTrades.length === 0 ? (
        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-12 text-center">
          <h3 className="text-base font-semibold text-[#F1F5F9] font-display mb-1.5">
            No Trades Match Selected Strategy Filters
          </h3>
          <p className="text-sm text-[#94A3B8] mb-5 max-w-md mx-auto">
            No executions match the active hierarchy combination. Adjust a filter or reset to inspect all {trades.length} scoped trades.
          </p>
          <button
            type="button"
            onClick={resetHierarchyFilters}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset All Filters</span>
          </button>
        </div>
      ) : (
        <>
          {/* Core Statistical Metrics Grid */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5">
              <div className="text-xs text-[#94A3B8]">Trade Expectancy</div>
              <div
                className={`mt-1.5 text-xl font-mono font-bold tabular-nums ${
                  summary.expectancyDollar >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {formatCurrency(summary.expectancyDollar, true)}
              </div>
              <div className="mt-1 text-xs font-mono text-[#64748B] tabular-nums">
                {summary.expectancyR >= 0 ? '+' : ''}
                {summary.expectancyR.toFixed(2)}R per trade
              </div>
            </div>

            <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5">
              <div className="text-xs text-[#94A3B8]">Payoff Ratio (Win / Loss)</div>
              <div className="mt-1.5 text-xl font-mono font-bold text-[#F1F5F9] tabular-nums">
                {avgWinLossRatio.toFixed(2)} : 1
              </div>
              <div className="mt-1 text-xs font-mono text-[#64748B] tabular-nums">
                +{formatCurrency(summary.avgWin)} / -{formatCurrency(summary.avgLoss)}
              </div>
            </div>

            <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5">
              <div className="text-xs text-[#94A3B8]">Peak-to-Valley Drawdown</div>
              <div className="mt-1.5 text-xl font-mono font-bold text-[#F59E0B] tabular-nums">
                -{formatCurrency(summary.maxDrawdownDollar)}
              </div>
              <div className="mt-1 text-xs font-mono text-[#64748B] tabular-nums">
                {summary.maxDrawdownPercent.toFixed(2)}% · Max {summary.maxConsecutiveLosses}L streak
              </div>
            </div>

            <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 sm:p-5">
              <div className="text-xs text-[#94A3B8]">Directional Edge</div>
              <div className="mt-1.5 flex items-baseline gap-3 font-mono text-sm tabular-nums">
                <span className="text-[#10B981] font-bold">
                  L: {formatCurrency(summary.longPnl, true)}
                </span>
                <span className="text-[#475569]">/</span>
                <span
                  className={
                    summary.shortPnl >= 0
                      ? 'text-[#10B981] font-bold'
                      : 'text-[#EF4444] font-bold'
                  }
                >
                  S: {formatCurrency(summary.shortPnl, true)}
                </span>
              </div>
              <div className="mt-1.5 text-xs font-mono text-[#64748B] tabular-nums">
                Long {summary.longWinRate.toFixed(0)}% WR ({summary.longCount}) · Short{' '}
                {summary.shortWinRate.toFixed(0)}% WR ({summary.shortCount})
              </div>
            </div>
          </section>

          {/* ICT / SMC Bias Alignment Spotlight */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  ICT / SMC Daily Bias Alignment
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Compares trades taken in direction of Daily Bias vs. counter-bias ({ictAnalytics.ictTaggedCount} ICT-tagged executions)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[ictAnalytics.withBiasTrades, ictAnalytics.againstBiasTrades].map((grp) => (
                <div
                  key={grp.key}
                  className="p-4 rounded-lg border border-[#1E2634] bg-[#0D1219] flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#F1F5F9]">{grp.key}</div>
                    <div className="text-xs font-mono text-[#94A3B8] tabular-nums mt-1">
                      {grp.trades} trades · {grp.winRate.toFixed(1)}% Win Rate ·{' '}
                      {grp.avgR >= 0 ? '+' : ''}
                      {grp.avgR.toFixed(2)}R avg
                    </div>
                  </div>
                  <div
                    className={`text-lg font-mono font-bold tabular-nums ${
                      grp.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatCurrency(grp.netPnl, true)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {behavioralSnapshot && (
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Brain className="w-5 h-5 text-[#3B82F6] shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
                    Behavioral Process Snapshot (Filtered Trades)
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Based on {behavioralSnapshot.count} trade-linked psychology assessments · Observed correlation only
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-xs font-mono tabular-nums">
                {[
                  { label: 'Control', val: behavioralSnapshot.scores.emotionalControl },
                  { label: 'Rules', val: behavioralSnapshot.scores.ruleAdherence },
                  { label: 'Patience', val: behavioralSnapshot.scores.patience },
                  { label: 'Exec Qual', val: behavioralSnapshot.scores.executionQuality },
                ].map((item) => (
                  <div key={item.label} className="px-3 py-2 rounded border border-[#1E2634] bg-[#0D1219]">
                    <span className="font-sans text-[11px] text-[#64748B] block">
                      {item.label}
                    </span>
                    <span className="font-bold text-[#F1F5F9]">
                      {item.val !== null ? `${item.val.toFixed(1)}/10` : '—'}
                    </span>
                  </div>
                ))}
                <div className="px-3 py-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="font-sans text-[11px] text-[#64748B] block">FOMO Rate</span>
                  <span className="font-bold text-[#F59E0B]">
                    {behavioralSnapshot.fomoPct.toFixed(0)}%
                  </span>
                </div>
                <div className="px-3 py-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="font-sans text-[11px] text-[#64748B] block">Impulsive</span>
                  <span className="font-bold text-[#EF4444]">
                    {behavioralSnapshot.impulsivePct.toFixed(0)}%
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Two-Column Distribution Charts: Day of Week & R-Multiple */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  P&L by Day of Week
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Identify which weekday sessions drive or erode your edge
                </p>
              </div>
              <div className="space-y-3.5">
                {dayMetrics.map((d) => {
                  const pct = (Math.abs(d.netPnl) / maxDayAbs) * 100;
                  const isPos = d.netPnl >= 0;
                  return (
                    <div key={d.key} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <div className="col-span-2 font-mono font-medium text-[#CBD5E1]">
                        {d.key}
                      </div>
                      <div className="col-span-6 h-5 bg-[#0A0D12] rounded border border-[#1E2634] overflow-hidden flex items-center px-1">
                        {d.trades > 0 && (
                          <div
                            className={`h-3 rounded-xs ${
                              isPos ? 'bg-[#10B981]' : 'bg-[#EF4444]'
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        )}
                      </div>
                      <div className="col-span-4 text-right font-mono tabular-nums">
                        <span
                          className={
                            isPos
                              ? 'text-[#10B981] font-semibold'
                              : 'text-[#EF4444] font-semibold'
                          }
                        >
                          {formatCurrency(d.netPnl, true)}
                        </span>
                        <span className="text-[#64748B] ml-2">({d.trades})</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  R-Multiple Distribution
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Frequency of trades across risk-reward outcome buckets
                </p>
              </div>
              <div className="space-y-3.5">
                {rDist.map((bucket) => {
                  const pct = (bucket.count / maxRBucket) * 100;
                  return (
                    <div key={bucket.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <div className="col-span-4 font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                        {bucket.label}
                      </div>
                      <div className="col-span-6 h-5 bg-[#0A0D12] rounded border border-[#1E2634] overflow-hidden flex items-center px-1">
                        {bucket.count > 0 && (
                          <div
                            className={`h-3 rounded-xs ${
                              bucket.isPositive ? 'bg-[#3B82F6]' : 'bg-[#EF4444]'
                            }`}
                            style={{ width: `${Math.max(6, pct)}%` }}
                          />
                        )}
                      </div>
                      <div className="col-span-2 text-right font-mono font-semibold text-[#F1F5F9] tabular-nums">
                        {bucket.count}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Playbook Hierarchy, Session, Asset & ICT Attribution Table */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[#242D3D] flex flex-col gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  Strategy Hierarchy, Session & ICT/SMC Attribution
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Compare win rate, profit factor, and expectancy across all 5 strategy levels, setup grades, and market context
                </p>
              </div>
              <div
                role="tablist"
                className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D] self-start"
              >
                {(
                  [
                    { id: 'main_strategy', label: 'Main Strategy' },
                    { id: 'category', label: 'Category' },
                    { id: 'setup', label: 'Setup' },
                    { id: 'variant', label: 'Variant' },
                    { id: 'execution_type', label: 'Execution' },
                    { id: 'setup_grade', label: 'Setup Grade' },
                    { id: 'session', label: 'Session' },
                    { id: 'asset', label: 'Asset' },
                    { id: 'ict_zone', label: 'ICT Zone' },
                    { id: 'ict_structure', label: 'Structure' },
                    { id: 'ict_killzone', label: 'Killzone' },
                  ] as { id: BreakdownTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={breakdownTab === tab.id}
                    onClick={() => setBreakdownTab(tab.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      breakdownTab === tab.id
                        ? 'bg-[#1E293B] text-[#F1F5F9]'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#242D3D] bg-[#151B26] text-xs font-medium text-[#94A3B8]">
                    <th className="py-3 px-6 whitespace-nowrap">Classification</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Trades</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">W / L</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Win Rate</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Profit Factor</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Avg R</th>
                    <th className="py-3 px-6 text-right whitespace-nowrap">Net P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2432] text-sm">
                  {activeGroupMetrics.map((row) => (
                    <tr key={row.key} className="hover:bg-[#161D2A] transition-colors">
                      <td className="py-3.5 px-6 font-medium text-[#F1F5F9] whitespace-nowrap">
                        {row.key}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                        {row.trades}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#94A3B8] tabular-nums">
                        {row.wins}W · {row.losses}L
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F1F5F9] tabular-nums">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F1F5F9] tabular-nums">
                        {row.profitFactor.toFixed(2)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono text-xs font-medium tabular-nums ${
                          row.avgR >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {row.avgR >= 0 ? '+' : ''}
                        {row.avgR.toFixed(2)}R
                      </td>
                      <td
                        className={`py-3.5 px-6 text-right font-mono text-sm font-semibold tabular-nums ${
                          row.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(row.netPnl, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
