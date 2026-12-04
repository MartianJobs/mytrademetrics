import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  Filter,
  HelpCircle,
  Info,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  MT5Account,
  PsychologyEntry,
  PsychologyReviewNote,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from '../../types/trading';
import {
  buildDailyReviewSummary,
  buildMonthlyReviewSummary,
  buildPsychologyBackup,
  buildWeeklyReviewSummary,
  getIsoWeekKey,
  parsePsychologyBackup,
} from '../../utils/psychologyAnalytics';
import {
  UnifiedJournalItem,
  buildUnifiedJournalItems,
  computeBehavioralChartsData,
  computeBehavioralPatternInsights,
  computeFiveDimensionScorecard,
  computeJournalOverviewKpis,
  getEmotionBadgeStyles,
  getEmotionTone,
  scoreColorClass,
} from '../../utils/psychologyJournalHelpers';
import { PsychologyEntryDrawer } from '../psychology/PsychologyEntryDrawer';
import { PsychologyDetailPanel } from '../psychology/PsychologyDetailPanel';
import { PsychologyChartsSection } from '../psychology/PsychologyChartsSection';

export interface PsychologyJournalViewProps {
  entries: PsychologyEntry[];
  tradeRecords: TradePsychologyRecord[];
  reviews: PsychologyReviewNote[];
  trades: Trade[];
  allTrades: Trade[];
  accounts: MT5Account[];
  selectedAccountIds: string[];
  strategyLibrary: StrategyLibrary;
  onSaveEntry: (entry: PsychologyEntry) => void;
  onDeleteEntry: (id: string) => void;
  onSaveTradeRecord: (record: TradePsychologyRecord) => void;
  onDeleteTradeRecord: (id: string) => void;
  onSaveReview: (review: PsychologyReviewNote) => void;
  onRestoreBackup: (payload: {
    tradePsychologyRecords: TradePsychologyRecord[];
    psychologyEntries: PsychologyEntry[];
    psychologyReviews: PsychologyReviewNote[];
  }) => void;
}

type JournalSubView = 'timeline' | 'analytics' | 'scorecard' | 'reviews';
type ToneFilter = 'all' | 'positive' | 'elevated' | 'friction' | 'rule-breaks';
type ReviewMode = 'daily' | 'weekly' | 'monthly';

export const PsychologyJournalView: React.FC<PsychologyJournalViewProps> = ({
  entries,
  tradeRecords,
  reviews,
  trades,
  allTrades,
  accounts,
  selectedAccountIds,
  strategyLibrary,
  onSaveEntry,
  onDeleteEntry,
  onSaveTradeRecord,
  onDeleteTradeRecord,
  onSaveReview,
  onRestoreBackup,
}) => {
  const [subView, setSubView] = useState<JournalSubView>('timeline');

  // Top scope filters
  const [accountFilter, setAccountFilter] = useState<string>('SELECTED');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [toneFilter, setToneFilter] = useState<ToneFilter>('all');

  useEffect(() => {
    if (
      accountFilter !== 'SELECTED' &&
      accountFilter !== 'ALL' &&
      !accounts.some((a) => a.id === accountFilter)
    ) {
      setAccountFilter('SELECTED');
    }
  }, [accounts, accountFilter]);

  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  // Timeline expand & detail slide-over
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedDetailItem, setSelectedDetailItem] =
    useState<UnifiedJournalItem | null>(null);

  // Entry drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TradePsychologyRecord | null>(null);
  const [editingSessionEntry, setEditingSessionEntry] =
    useState<PsychologyEntry | null>(null);
  const [drawerInitialTrade, setDrawerInitialTrade] = useState<Trade | null>(null);

  // Scorecard formula inspector
  const [inspectedDimKey, setInspectedDimKey] = useState<string | null>(null);

  // Feedback banner & JSON backup ref
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reviews tab state
  const latestTradeDate = useMemo(() => {
    const sorted = [...allTrades].sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0]?.date ?? new Date().toISOString().slice(0, 10);
  }, [allTrades]);

  const [reviewMode, setReviewMode] = useState<ReviewMode>('daily');
  const [reviewDate, setReviewDate] = useState<string>(latestTradeDate);
  const [reviewWeek, setReviewWeek] = useState<string>(() => getIsoWeekKey(latestTradeDate));
  const [reviewMonth, setReviewMonth] = useState<string>(() => latestTradeDate.slice(0, 7));

  const currentReviewKey =
    reviewMode === 'daily'
      ? reviewDate
      : reviewMode === 'weekly'
      ? reviewWeek
      : reviewMonth;

  const existingReviewNote = useMemo(
    () =>
      reviews.find(
        (rv) =>
          rv.periodType === reviewMode &&
          rv.periodKey === currentReviewKey &&
          (rv.accountId ?? 'ALL') === accountFilter,
      ),
    [reviews, reviewMode, currentReviewKey, accountFilter],
  );

  const [reviewSummaryDraft, setReviewSummaryDraft] = useState('');
  const [reviewCommitmentDraft, setReviewCommitmentDraft] = useState('');

  useEffect(() => {
    setReviewSummaryDraft(existingReviewNote?.summaryNotes ?? '');
    setReviewCommitmentDraft(existingReviewNote?.commitmentsOrReflection ?? '');
  }, [existingReviewNote]);

  // Unified items normalized from both TradePsychologyRecord[] and legacy PsychologyEntry[]
  const allUnifiedItems = useMemo(
    () =>
      buildUnifiedJournalItems({
        tradeRecords,
        sessionEntries: entries,
        trades: allTrades,
        accounts,
        strategyLibrary,
      }),
    [tradeRecords, entries, allTrades, accounts, strategyLibrary],
  );

  // Scoped items after Account Selector & Date-Range Filters (drives KPIs, Charts, Scorecard, Insights)
  const scopedItems = useMemo(() => {
    return allUnifiedItems.filter((item) => {
      if (accountFilter === 'SELECTED') {
        if (
          selectedAccountIds.length > 0 &&
          item.accountId !== 'session-global' &&
          !selectedAccountIds.includes(item.accountId)
        ) {
          return false;
        }
      } else if (accountFilter !== 'ALL') {
        if (item.accountId !== accountFilter) return false;
      }

      if (dateFrom && item.date < dateFrom) return false;
      if (dateTo && item.date > dateTo) return false;

      return true;
    });
  }, [allUnifiedItems, accountFilter, selectedAccountIds, dateFrom, dateTo]);

  // Further filtered timeline items (Search + Quick Tone filter)
  const timelineItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (toneFilter === 'rule-breaks') {
        if (
          item.mistakes.length === 0 &&
          item.followedPlannedRules !== 'No' &&
          item.followedPlannedRules !== 'Partially'
        ) {
          return false;
        }
      } else if (toneFilter !== 'all') {
        if (getEmotionTone(item.preEmotion) !== toneFilter) return false;
      }

      if (q) {
        const hay = [
          item.date,
          item.accountLabel,
          item.tradeSymbol ?? '',
          item.strategyLabel ?? '',
          item.setupLabel ?? '',
          item.preEmotion ?? '',
          item.duringEmotion ?? '',
          item.postReaction ?? '',
          item.shortReflection,
          item.motivation,
          item.whatLearned,
          item.whatToImprove,
          item.mistakes.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedItems, toneFilter, searchQuery]);

  // Analytics & Scorecard calculations
  const kpis = useMemo(() => computeJournalOverviewKpis(scopedItems), [scopedItems]);
  const scorecard = useMemo(
    () => computeFiveDimensionScorecard(scopedItems),
    [scopedItems],
  );
  const chartsData = useMemo(
    () => computeBehavioralChartsData(scopedItems),
    [scopedItems],
  );
  const patternInsights = useMemo(
    () => computeBehavioralPatternInsights(scopedItems),
    [scopedItems],
  );

  // Recent unassessed trades (for convenient 1-click logging)
  const unassessedTrades = useMemo(() => {
    const assessedIds = new Set(
      tradeRecords.map((r) => r.tradeId).filter((id): id is string => Boolean(id)),
    );
    const pool =
      accountFilter === 'ALL'
        ? allTrades
        : accountFilter === 'SELECTED'
        ? trades
        : allTrades.filter((t) => t.accountId === accountFilter);
    return pool
      .filter((t) => !assessedIds.has(t.id))
      .filter((t) => (!dateFrom || t.date >= dateFrom) && (!dateTo || t.date <= dateTo))
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))
      .slice(0, 4);
  }, [tradeRecords, allTrades, trades, accountFilter, dateFrom, dateTo]);

  // Review summaries
  const scopedReviewTrades = useMemo(() => {
    const pool =
      accountFilter === 'ALL'
        ? allTrades
        : accountFilter === 'SELECTED'
        ? trades
        : allTrades.filter((t) => t.accountId === accountFilter);
    return pool;
  }, [allTrades, trades, accountFilter]);

  const scopedReviewRecords = useMemo(() => {
    return tradeRecords.filter((r) => {
      if (accountFilter === 'SELECTED') {
        return selectedAccountIds.length === 0 || selectedAccountIds.includes(r.accountId);
      }
      if (accountFilter === 'ALL') return true;
      return r.accountId === accountFilter;
    });
  }, [tradeRecords, accountFilter, selectedAccountIds]);

  const scopedReviewEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (accountFilter === 'SELECTED') {
        return (
          selectedAccountIds.length === 0 ||
          !entry.accountId ||
          selectedAccountIds.includes(entry.accountId)
        );
      }
      if (accountFilter === 'ALL') return true;
      return entry.accountId === accountFilter;
    });
  }, [entries, accountFilter, selectedAccountIds]);

  const dailyReview = useMemo(
    () =>
      buildDailyReviewSummary(
        reviewDate,
        scopedReviewTrades,
        scopedReviewRecords,
        scopedReviewEntries,
      ),
    [reviewDate, scopedReviewTrades, scopedReviewRecords, scopedReviewEntries],
  );
  const weeklyReview = useMemo(
    () => buildWeeklyReviewSummary(reviewWeek, scopedReviewTrades, scopedReviewRecords),
    [reviewWeek, scopedReviewTrades, scopedReviewRecords],
  );
  const monthlyReview = useMemo(
    () => buildMonthlyReviewSummary(reviewMonth, scopedReviewTrades, scopedReviewRecords),
    [reviewMonth, scopedReviewTrades, scopedReviewRecords],
  );

  // Handlers
  const defaultAccountForEntry = useMemo(() => {
    if (accountFilter !== 'SELECTED' && accountFilter !== 'ALL') return accountFilter;
    return selectedAccountIds[0] ?? accounts[0]?.id ?? 'acc-personal';
  }, [accountFilter, selectedAccountIds, accounts]);

  const openNewEntry = (trade: Trade | null = null) => {
    if (trade) {
      const existing = tradeRecords.find((r) => r.tradeId === trade.id) ?? null;
      setEditingRecord(existing);
      setEditingSessionEntry(null);
      setDrawerInitialTrade(trade);
    } else {
      setEditingRecord(null);
      setEditingSessionEntry(null);
      setDrawerInitialTrade(null);
    }
    setDrawerOpen(true);
  };

  const handleEditUnifiedItem = (item: UnifiedJournalItem) => {
    setSelectedDetailItem(null);
    if (item.kind === 'trade-record' && item.originalRecord) {
      setEditingRecord(item.originalRecord);
      setEditingSessionEntry(null);
      setDrawerInitialTrade(
        item.tradeId ? allTrades.find((t) => t.id === item.tradeId) ?? null : null,
      );
      setDrawerOpen(true);
    } else if (item.kind === 'session-entry' && item.originalEntry) {
      setEditingRecord(null);
      setEditingSessionEntry(item.originalEntry);
      setDrawerInitialTrade(null);
      setDrawerOpen(true);
    }
  };

  const handleDeleteUnifiedItem = (item: UnifiedJournalItem) => {
    if (item.kind === 'trade-record') {
      onDeleteTradeRecord(item.id);
    } else {
      onDeleteEntry(item.id);
    }
    setSelectedDetailItem(null);
    setFeedbackBanner({
      type: 'success',
      text: `Deleted psychology entry (${item.date}).`,
    });
  };

  const handleExportJson = () => {
    const payload = buildPsychologyBackup(tradeRecords, entries, reviews);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mytrademetrics-psychology-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedbackBanner({
      type: 'success',
      text: `Exported ${tradeRecords.length + entries.length} journal entries and ${reviews.length} reviews.`,
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = parsePsychologyBackup(text);
      if (result.ok === false) {
        setFeedbackBanner({ type: 'error', text: result.error });
        return;
      }
      onRestoreBackup({
        tradePsychologyRecords: result.payload.tradePsychologyRecords,
        psychologyEntries: result.payload.psychologyEntries,
        psychologyReviews: result.payload.psychologyReviews,
      });
      setFeedbackBanner({
        type: 'success',
        text: `Restored ${
          result.payload.tradePsychologyRecords.length +
          result.payload.psychologyEntries.length
        } psychology entries cleanly.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Unable to read backup file. Please verify it is valid JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveCurrentReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentReviewKey) return;
    onSaveReview({
      id: `${reviewMode}:${currentReviewKey}:${accountFilter}`,
      periodType: reviewMode,
      periodKey: currentReviewKey,
      accountId: accountFilter,
      summaryNotes: reviewSummaryDraft,
      commitmentsOrReflection: reviewCommitmentDraft,
      updatedAt: new Date().toISOString(),
    });
    setFeedbackBanner({
      type: 'success',
      text: `Saved ${reviewMode} review for ${currentReviewKey}.`,
    });
  };

  const toggleExpandRow = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const hasActiveFilters = Boolean(
    dateFrom || dateTo || searchQuery.trim() || toneFilter !== 'all',
  );

  return (
    <div className="space-y-6 pb-8">
      {/* 1. Header & Primary Action */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F1F5F9] font-display tracking-tight">
            Psychology Journal
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            Structured behavioral check-ins, process-first discipline scoring, and emotional pattern tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242D3D] bg-[#11161F] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242D3D] bg-[#11161F] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => openNewEntry(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>New Psychology Entry</span>
          </button>
        </div>
      </header>

      {/* Feedback Notification */}
      {feedbackBanner && (
        <div
          className={`rounded-lg border px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
            feedbackBanner.type === 'success'
              ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#6EE7B7]'
              : 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 2. Scope Controls (Account Selector & Date Range) + Sub-View Tabs */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] mr-1">
            <Filter className="w-3.5 h-3.5 text-[#3B82F6]" />
            <span className="font-medium">Scope</span>
          </div>

          <select
            aria-label="Account selector"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
          >
            <option value="SELECTED">
              Active Workspace Accounts ({selectedAccountIds.length || accounts.length})
            </option>
            <option value="ALL">All Accounts &amp; Session Logs</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.label} · {acc.brokerName}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 font-mono text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            />
            <span className="text-[#64748B]">to</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 font-mono text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setSearchQuery('');
                setToneFilter('all');
              }}
              className="text-xs text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer whitespace-nowrap px-1.5"
            >
              Reset
            </button>
          )}

          {invalidDateRange && (
            <span className="text-[11px] text-[#F59E0B] font-medium">
              From date is after To date
            </span>
          )}
        </div>

        {/* Sub-view Switcher */}
        <nav
          aria-label="Psychology Journal Sections"
          className="inline-flex items-center p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D] overflow-x-auto"
        >
          {(
            [
              { id: 'timeline', label: 'Journal & Timeline', icon: Layers },
              { id: 'analytics', label: 'Behavioral Analytics', icon: BarChart3 },
              { id: 'scorecard', label: 'Scorecard & Insights', icon: Compass },
              { id: 'reviews', label: 'Reviews', icon: BookOpen },
            ] as { id: JournalSubView; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#1E293B] text-[#F1F5F9]'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {/* 3. Top 5 Overview KPI Cards */}
      <section
        aria-label="Psychology Journal Overview KPIs"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5"
      >
        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Total Journal Entries</div>
          <div className="text-2xl font-mono font-bold text-[#F1F5F9] tabular-nums mt-1.5">
            {kpis.totalEntries}
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-1 tabular-nums">
            {scopedItems.filter((i) => i.tradeId).length} trade-linked ·{' '}
            {scopedItems.filter((i) => !i.tradeId).length} session
          </div>
        </article>

        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Average Emotional Control</div>
          <div
            className={`text-2xl font-mono font-bold tabular-nums mt-1.5 ${scoreColorClass(
              kpis.avgEmotionalControl,
            )}`}
          >
            {kpis.avgEmotionalControl !== null ? `${kpis.avgEmotionalControl.toFixed(1)}` : '—'}
            {kpis.avgEmotionalControl !== null && (
              <span className="text-xs font-normal text-[#64748B] ml-1">/10</span>
            )}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            Process composure baseline
          </div>
        </article>

        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Rule Adherence Score</div>
          <div
            className={`text-2xl font-mono font-bold tabular-nums mt-1.5 ${scoreColorClass(
              kpis.avgRuleAdherence,
            )}`}
          >
            {kpis.avgRuleAdherence !== null ? `${kpis.avgRuleAdherence.toFixed(1)}` : '—'}
            {kpis.avgRuleAdherence !== null && (
              <span className="text-xs font-normal text-[#64748B] ml-1">/10</span>
            )}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            Independent of P&amp;L outcome
          </div>
        </article>

        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Most Frequent Emotional State</div>
          {kpis.mostFrequentEmotion ? (
            <>
              <div
                className={`text-lg font-semibold mt-1.5 flex items-center gap-2 truncate ${
                  getEmotionBadgeStyles(kpis.mostFrequentEmotion.label).text
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    getEmotionBadgeStyles(kpis.mostFrequentEmotion.label).dot
                  }`}
                />
                <span className="truncate">{kpis.mostFrequentEmotion.label}</span>
              </div>
              <div className="text-[11px] font-mono text-[#64748B] mt-1 tabular-nums">
                Logged {kpis.mostFrequentEmotion.count}× in scope
              </div>
            </>
          ) : (
            <>
              <div className="text-2xl font-mono font-bold text-[#64748B] mt-1.5">—</div>
              <div className="text-[11px] text-[#64748B] mt-1">No emotion logged</div>
            </>
          )}
        </article>

        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Most Common Behavioral Mistake</div>
          {kpis.mostCommonMistake ? (
            <>
              <div className="text-lg font-semibold text-[#F59E0B] mt-1.5 truncate">
                {kpis.mostCommonMistake.label}
              </div>
              <div className="text-[11px] font-mono text-[#64748B] mt-1 tabular-nums">
                Flagged {kpis.mostCommonMistake.count}× in scope
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-semibold text-[#10B981] mt-1.5">
                None recorded
              </div>
              <div className="text-[11px] text-[#64748B] mt-1">Zero violations logged</div>
            </>
          )}
        </article>
      </section>

      {/* ==================== TAB 1: JOURNAL & TIMELINE ==================== */}
      {subView === 'timeline' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Main Column: Searchable Timeline */}
          <div className="xl:col-span-8 space-y-4">
            {/* Quick-log unassessed trades strip */}
            {unassessedTrades.length > 0 && (
              <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-[#CBD5E1]">
                    Recent Trades Missing Psychology Notes
                  </div>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    Click to pre-link entry
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {unassessedTrades.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openNewEntry(t)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[#242D3D] bg-[#0A0D12] hover:border-[#3B82F6]/50 text-xs text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 text-[#3B82F6]" />
                      <span className="font-mono">{t.date.slice(5)}</span>
                      <span className="font-semibold">{t.symbol}</span>
                      <span className="text-[#94A3B8]">{t.side}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Timeline Container */}
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
              {/* Search & Tone Filter Bar */}
              <div className="p-4 border-b border-[#242D3D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search symbol, emotion, reflection, or mistake..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'positive', label: 'Steady' },
                      { id: 'elevated', label: 'Alert' },
                      { id: 'friction', label: 'Friction' },
                      { id: 'rule-breaks', label: 'Rule Breaks' },
                    ] as { id: ToneFilter; label: string }[]
                  ).map((tf) => (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => setToneFilter(tf.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                        toneFilter === tf.id
                          ? 'bg-[#1E293B] text-[#F1F5F9]'
                          : 'text-[#64748B] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Entry List */}
              {timelineItems.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-3">
                  <p className="text-sm font-medium text-[#CBD5E1]">
                    No psychology entries match your current filter.
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Log a structured Pre/During/Post trade reflection or clear your active filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => openNewEntry(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Psychology Entry</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#1E2634]">
                  {timelineItems.map((item) => {
                    const emoStyle = getEmotionBadgeStyles(item.preEmotion);
                    const isExpanded = Boolean(expandedIds[item.id]);
                    return (
                      <article
                        key={item.id}
                        className="p-4 hover:bg-[#151B26]/60 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          {/* Clickable summary body opens slide-over detail panel */}
                          <button
                            type="button"
                            onClick={() => setSelectedDetailItem(item)}
                            className="flex-1 text-left min-w-0 cursor-pointer group"
                          >
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                              <span className="font-mono text-[#94A3B8] tabular-nums">
                                {item.date} · {item.time}
                              </span>
                              <span className="text-[#475569]">·</span>
                              <span className="text-[#CBD5E1] font-medium truncate">
                                {item.accountLabel}
                              </span>
                              <span className="text-[#475569]">·</span>
                              <span className="font-semibold text-[#F1F5F9] group-hover:text-[#60A5FA] transition-colors">
                                {item.tradeSymbol
                                  ? `${item.tradeSymbol}${item.tradeSide ? ` ${item.tradeSide}` : ''}`
                                  : item.phaseLabel || 'Session Entry'}
                              </span>
                              {(item.strategyLabel || item.setupLabel) && (
                                <>
                                  <span className="text-[#475569]">·</span>
                                  <span className="text-[#94A3B8] truncate">
                                    {[item.strategyLabel, item.setupLabel]
                                      .filter(Boolean)
                                      .join(' / ')}
                                  </span>
                                </>
                              )}
                            </div>

                            {/* Emotion + Rule Adherence + Mistakes Row */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs">
                              <span className={`inline-flex items-center gap-1.5 font-medium ${emoStyle.text}`}>
                                <span className={`w-2 h-2 rounded-full ${emoStyle.dot}`} />
                                <span>{item.preEmotion ?? 'Emotion not logged'}</span>
                              </span>

                              <span className="font-mono text-[#94A3B8] tabular-nums">
                                Rules:{' '}
                                <span
                                  className={
                                    item.followedPlannedRules === 'Yes'
                                      ? 'text-[#10B981]'
                                      : item.followedPlannedRules === 'Partially'
                                      ? 'text-[#F59E0B]'
                                      : item.followedPlannedRules === 'No'
                                      ? 'text-[#EF4444]'
                                      : 'text-[#64748B]'
                                  }
                                >
                                  {item.followedPlannedRules ?? '—'}
                                </span>
                                {item.ruleAdherenceScore !== null &&
                                  ` (${item.ruleAdherenceScore.toFixed(1)}/10)`}
                              </span>

                              {item.mistakes.length > 0 && (
                                <span className="text-[#FCA5A5]">
                                  Mistakes: {item.mistakes.join(', ')}
                                </span>
                              )}
                            </div>

                            {item.shortReflection && (
                              <p className="text-xs text-[#94A3B8] mt-2 line-clamp-2 leading-relaxed">
                                {item.shortReflection}
                              </p>
                            )}
                          </button>

                          {/* Right Actions: Scores & Inline Expand */}
                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                              <span>
                                <span className="text-[#64748B]">Ctrl </span>
                                <span className={scoreColorClass(item.emotionalControlScore)}>
                                  {item.emotionalControlScore?.toFixed(1) ?? '—'}
                                </span>
                              </span>
                              <span>
                                <span className="text-[#64748B]">Rules </span>
                                <span className={scoreColorClass(item.ruleAdherenceScore)}>
                                  {item.ruleAdherenceScore?.toFixed(1) ?? '—'}
                                </span>
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleExpandRow(item.id)}
                                className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                              >
                                <span>{isExpanded ? 'Hide' : 'Quick View'}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Expandable Inline Details */}
                        {isExpanded && (
                          <div className="mt-3 pt-3 border-t border-[#1E2634] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                            <div>
                              <div className="text-[11px] text-[#64748B] font-medium">
                                Pre-Trade Scales
                              </div>
                              <div className="font-mono text-[#CBD5E1] tabular-nums mt-1">
                                Conf {item.confidence1to5 ?? '—'}/5 · Stress{' '}
                                {item.stress1to5 ?? '—'}/5 · Focus {item.focus1to5 ?? '—'}/5
                              </div>
                              {item.motivation && (
                                <div className="text-[#94A3B8] mt-1">{item.motivation}</div>
                              )}
                            </div>

                            <div>
                              <div className="text-[11px] text-[#64748B] font-medium">
                                During Execution
                              </div>
                              <div className="text-[#CBD5E1] mt-1">
                                State: {item.duringEmotion ?? '—'} · Interfered:{' '}
                                {item.interferedWithTrade === null
                                  ? '—'
                                  : item.interferedWithTrade
                                  ? 'Yes'
                                  : 'No'}
                              </div>
                              {item.notes && (
                                <div className="text-[#94A3B8] mt-1">{item.notes}</div>
                              )}
                            </div>

                            <div>
                              <div className="text-[11px] text-[#64748B] font-medium">
                                Post-Trade Takeaway
                              </div>
                              <div className="text-[#CBD5E1] mt-1">
                                Reaction: {item.postReaction ?? '—'}
                              </div>
                              {item.whatToImprove && (
                                <div className="text-[#94A3B8] mt-1">
                                  Next: {item.whatToImprove}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Sidebar: Compact Scorecard Snapshot + Pattern Insights */}
          <aside className="xl:col-span-4 space-y-5">
            {/* Compact 5-Dimension Scorecard */}
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
                    Psychology Scorecard
                  </h2>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Outcome-agnostic process dimensions (0–10)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('scorecard')}
                  className="text-xs text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer whitespace-nowrap"
                >
                  Details
                </button>
              </div>

              <div className="space-y-3">
                {scorecard.map((dim) => (
                  <div key={dim.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#CBD5E1]">{dim.title}</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${scoreColorClass(
                          dim.score,
                        )}`}
                      >
                        {dim.score !== null ? dim.score.toFixed(1) : '—'}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-sm bg-[#0A0D12] overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all"
                        style={{
                          width: `${dim.score !== null ? (dim.score / 10) * 100 : 0}%`,
                          backgroundColor:
                            dim.score === null
                              ? '#1E293B'
                              : dim.score >= 7.5
                              ? '#10B981'
                              : dim.score >= 5
                              ? '#F59E0B'
                              : '#EF4444',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Behavioral Pattern Insights Preview */}
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#3B82F6]" />
                  <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
                    Behavioral Pattern Insights
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('scorecard')}
                  className="text-xs text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer whitespace-nowrap"
                >
                  View all
                </button>
              </div>

              <div className="divide-y divide-[#1E2634]">
                {patternInsights.map((ins) => (
                  <div key={ins.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8] font-medium">{ins.category}</span>
                      <span className="font-mono text-[#64748B] tabular-nums">
                        {ins.sampleLabel}
                      </span>
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        ins.status === 'insufficient'
                          ? 'text-[#64748B]'
                          : ins.tone === 'warning'
                          ? 'text-[#FCD34D]'
                          : ins.tone === 'positive'
                          ? 'text-[#6EE7B7]'
                          : 'text-[#F1F5F9]'
                      }`}
                    >
                      {ins.headline}
                    </div>
                    <p className="text-[11px] text-[#94A3B8] leading-relaxed">{ins.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* ==================== TAB 2: BEHAVIORAL ANALYTICS ==================== */}
      {subView === 'analytics' && <PsychologyChartsSection charts={chartsData} />}

      {/* ==================== TAB 3: SCORECARD & PATTERN INSIGHTS ==================== */}
      {subView === 'scorecard' && (
        <div className="space-y-6">
          {/* Transparent Outcome-Agnostic Scorecard */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  5-Dimension Psychology Scorecard
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Calculated strictly from process discipline and self-observation—never penalized for losing trades.
                </p>
              </div>
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                Based on {scopedItems.length} logged entry(s)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              {scorecard.map((dim) => {
                const isInspected = inspectedDimKey === dim.key;
                return (
                  <article
                    key={dim.key}
                    className="rounded-lg border border-[#1E2634] bg-[#0D1219] p-4 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="text-xs font-medium text-[#94A3B8]">{dim.title}</div>
                      <div
                        className={`text-2xl font-mono font-bold tabular-nums mt-1.5 ${scoreColorClass(
                          dim.score,
                        )}`}
                      >
                        {dim.score !== null ? dim.score.toFixed(1) : '—'}
                        {dim.score !== null && (
                          <span className="text-xs font-normal text-[#64748B] ml-1">/10</span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B] mt-1 tabular-nums">
                        {dim.entryCoverageCount}/{dim.totalEntries} entries ·{' '}
                        {dim.answeredInputs} inputs
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setInspectedDimKey((prev) =>
                            prev === dim.key ? null : dim.key,
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
                      >
                        <HelpCircle className="w-3 h-3" />
                        <span>{isInspected ? 'Hide formula' : "How it's calculated"}</span>
                      </button>

                      {isInspected && (
                        <div className="mt-2 pt-2 border-t border-[#1E2634] text-[11px] text-[#94A3B8] space-y-1.5 leading-relaxed">
                          <p className="text-[#CBD5E1]">{dim.formula}</p>
                          <p>
                            <span className="text-[#64748B]">Inputs: </span>
                            {dim.inputsDescription}
                          </p>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Behavioral Pattern Insights Grid */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
                  Behavioral Pattern Insights
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Derived directly from your logged entries—patterns require minimum sample counts before surfacing.
                </p>
              </div>
              <Info className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {patternInsights.map((ins) => (
                <article
                  key={ins.id}
                  className="rounded-lg border border-[#1E2634] bg-[#0D1219] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#94A3B8]">{ins.category}</span>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {ins.sampleLabel}
                    </span>
                  </div>
                  <h3
                    className={`text-sm font-semibold leading-snug ${
                      ins.status === 'insufficient'
                        ? 'text-[#94A3B8]'
                        : ins.tone === 'warning'
                        ? 'text-[#FCD34D]'
                        : ins.tone === 'positive'
                        ? 'text-[#6EE7B7]'
                        : 'text-[#F1F5F9]'
                    }`}
                  >
                    {ins.headline}
                  </h3>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{ins.detail}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: PERIODIC REVIEWS ==================== */}
      {subView === 'reviews' && (
        <div className="space-y-5">
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D] self-start">
              {(
                [
                  { id: 'daily', label: 'Daily Reflection' },
                  { id: 'weekly', label: 'Weekly Review' },
                  { id: 'monthly', label: 'Monthly Review' },
                ] as { id: ReviewMode; label: string }[]
              ).map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setReviewMode(rm.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    reviewMode === rm.id
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#64748B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {rm.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Calendar className="w-4 h-4 text-[#3B82F6]" />
              {reviewMode === 'daily' && (
                <input
                  type="date"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="px-3 py-1.5 font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              )}
              {reviewMode === 'weekly' && (
                <input
                  type="week"
                  value={reviewWeek}
                  onChange={(e) => setReviewWeek(e.target.value)}
                  className="px-3 py-1.5 font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              )}
              {reviewMode === 'monthly' && (
                <input
                  type="month"
                  value={reviewMonth}
                  onChange={(e) => setReviewMonth(e.target.value)}
                  className="px-3 py-1.5 font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              )}
            </div>
          </section>

          {reviewMode === 'daily' && (
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-[#94A3B8] block">Trades / Assessed</span>
                  <span className="text-xl font-mono font-bold text-[#F1F5F9] tabular-nums mt-1 inline-block">
                    {dailyReview.tradeCount} / {dailyReview.assessedCount}
                  </span>
                </div>
                <div>
                  <span className="text-[#94A3B8] block">Best Process Execution</span>
                  <span className="text-sm font-semibold text-[#F1F5F9] mt-1 inline-block">
                    {dailyReview.bestExecution
                      ? `${dailyReview.bestExecution.symbol} · ${dailyReview.bestExecution.setup}`
                      : 'No trades on date'}
                  </span>
                </div>
                <div>
                  <span className="text-[#94A3B8] block">Most Common Mistake</span>
                  <span className="text-sm font-semibold text-[#F59E0B] mt-1 inline-block">
                    {dailyReview.mostCommonMistake}
                  </span>
                </div>
                <div>
                  <span className="text-[#94A3B8] block">Control / Rules / Exec</span>
                  <span className="text-sm font-mono text-[#CBD5E1] tabular-nums mt-1 inline-block">
                    {dailyReview.scores.emotionalControl?.toFixed(1) ?? '—'} ·{' '}
                    {dailyReview.scores.ruleAdherence?.toFixed(1) ?? '—'} ·{' '}
                    {dailyReview.scores.executionQuality?.toFixed(1) ?? '—'}
                  </span>
                </div>
              </div>
            </section>
          )}

          {reviewMode === 'weekly' && (
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 grid grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
              <div>
                <span className="text-[#94A3B8] block">Week Volume</span>
                <span className="text-xl font-mono font-bold text-[#F1F5F9] tabular-nums mt-1 inline-block">
                  {weeklyReview.tradeCount}T / {weeklyReview.assessedCount}A
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Emotional Control</span>
                <span
                  className={`text-xl font-mono font-bold tabular-nums mt-1 inline-block ${scoreColorClass(
                    weeklyReview.scores.emotionalControl,
                  )}`}
                >
                  {weeklyReview.scores.emotionalControl?.toFixed(1) ?? '—'}
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Rule Adherence</span>
                <span
                  className={`text-xl font-mono font-bold tabular-nums mt-1 inline-block ${scoreColorClass(
                    weeklyReview.scores.ruleAdherence,
                  )}`}
                >
                  {weeklyReview.scores.ruleAdherence?.toFixed(1) ?? '—'}
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Patience</span>
                <span
                  className={`text-xl font-mono font-bold tabular-nums mt-1 inline-block ${scoreColorClass(
                    weeklyReview.scores.patience,
                  )}`}
                >
                  {weeklyReview.scores.patience?.toFixed(1) ?? '—'}
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Execution Quality</span>
                <span
                  className={`text-xl font-mono font-bold tabular-nums mt-1 inline-block ${scoreColorClass(
                    weeklyReview.scores.executionQuality,
                  )}`}
                >
                  {weeklyReview.scores.executionQuality?.toFixed(1) ?? '—'}
                </span>
              </div>
            </section>
          )}

          {reviewMode === 'monthly' && (
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-[#94A3B8] block">Monthly Assessment Volume</span>
                <span className="text-xl font-mono font-bold text-[#F1F5F9] tabular-nums mt-1 inline-block">
                  {monthlyReview.assessedCount} / {monthlyReview.tradeCount} trades
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Most Improved Category</span>
                <span className="text-sm font-semibold text-[#F1F5F9] mt-1 inline-block">
                  {monthlyReview.mostImprovedCategory
                    ? `${monthlyReview.mostImprovedCategory.label} (${
                        monthlyReview.mostImprovedCategory.delta >= 0 ? '+' : ''
                      }${monthlyReview.mostImprovedCategory.delta.toFixed(2)})`
                    : 'Need 2+ assessed months'}
                </span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Overall Score</span>
                <span
                  className={`text-xl font-mono font-bold tabular-nums mt-1 inline-block ${scoreColorClass(
                    monthlyReview.scores.overall,
                  )}`}
                >
                  {monthlyReview.scores.overall?.toFixed(1) ?? '—'}
                </span>
              </div>
            </section>
          )}

          <form
            onSubmit={handleSaveCurrentReview}
            className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#3B82F6]" />
                <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                  {reviewMode === 'daily'
                    ? `Daily Reflection (${reviewDate})`
                    : reviewMode === 'weekly'
                    ? `Weekly Commitments (${reviewWeek})`
                    : `Monthly Reflection (${reviewMonth})`}
                </h3>
              </div>
              {existingReviewNote && (
                <span className="text-[11px] font-mono text-[#10B981]">
                  Saved {existingReviewNote.updatedAt.slice(0, 10)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Behavioral Observations &amp; Triggers
                </label>
                <textarea
                  rows={3}
                  value={reviewSummaryDraft}
                  onChange={(e) => setReviewSummaryDraft(e.target.value)}
                  placeholder="Summarize emotional patterns, focus shifts, and triggers observed..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Action Commitments for Next Period
                </label>
                <textarea
                  rows={3}
                  value={reviewCommitmentDraft}
                  onChange={(e) => setReviewCommitmentDraft(e.target.value)}
                  placeholder="Specific, measurable behavioral rules for the next session..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  Save {reviewMode.charAt(0).toUpperCase() + reviewMode.slice(1)} Review
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Slide-Over Detail Panel */}
      {selectedDetailItem && (
        <PsychologyDetailPanel
          item={selectedDetailItem}
          onEdit={handleEditUnifiedItem}
          onDelete={handleDeleteUnifiedItem}
          onClose={() => setSelectedDetailItem(null)}
        />
      )}

      {/* Guided / Compact Entry Drawer */}
      {drawerOpen && (
        <PsychologyEntryDrawer
          accounts={accounts}
          trades={allTrades}
          strategyLibrary={strategyLibrary}
          existingRecords={tradeRecords}
          initialRecord={editingRecord}
          initialSessionEntry={editingSessionEntry}
          initialTrade={drawerInitialTrade}
          defaultAccountId={defaultAccountForEntry}
          onSave={(rec) => {
            onSaveTradeRecord(rec);
            setDrawerOpen(false);
            setEditingRecord(null);
            setEditingSessionEntry(null);
            setDrawerInitialTrade(null);
            setFeedbackBanner({
              type: 'success',
              text: `Saved psychology entry for ${rec.tradeDate} (${rec.instrument}).`,
            });
          }}
          onSaveSessionEntry={(entry) => {
            onSaveEntry(entry);
            setDrawerOpen(false);
            setEditingRecord(null);
            setEditingSessionEntry(null);
            setDrawerInitialTrade(null);
            setFeedbackBanner({
              type: 'success',
              text: `Updated session entry for ${entry.date}.`,
            });
          }}
          onClose={() => {
            setDrawerOpen(false);
            setEditingRecord(null);
            setEditingSessionEntry(null);
            setDrawerInitialTrade(null);
          }}
        />
      )}
    </div>
  );
};
