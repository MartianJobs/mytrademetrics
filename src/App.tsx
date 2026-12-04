/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_ACCOUNT_SETTINGS,
  SEED_MT5_ACCOUNTS,
  SEED_PSYCHOLOGY,
  SEED_TRADES,
  SEED_TRANSACTIONS,
} from './data/seedData';
import {
  DEFAULT_STRATEGY_LIBRARY,
  STRATEGY_LIBRARY_STORAGE_KEY,
  loadStrategyLibrary,
} from './data/strategyLibrary';
import {
  AccountSettings,
  AccountTransaction,
  MT5Account,
  NavView,
  PsychologyEntry,
  PsychologyReviewNote,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from './types/trading';
import {
  PSYCHOLOGY_REVIEWS_STORAGE_KEY,
  TRADE_PSYCHOLOGY_STORAGE_KEY,
  buildRecordMetadataFromTrade,
} from './utils/psychologyAnalytics';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { DashboardView } from './components/views/DashboardView';
import { TradeHistoryView } from './components/views/TradeHistoryView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { TradingCalendarView } from './components/views/TradingCalendarView';
import { PsychologyJournalView } from './components/views/PsychologyJournalView';
import { ReportsView } from './components/views/ReportsView';
import { SetupLibraryView } from './components/views/SetupLibraryView';
import { MT5AccountsView } from './components/views/MT5AccountsView';
import { TradeFormModal } from './components/modals/TradeFormModal';
import { TradeDetailDrawer } from './components/modals/TradeDetailDrawer';
import { AccountSettingsModal } from './components/modals/AccountSettingsModal';
import { TradePsychologyModal } from './components/psychology/TradePsychologyModal';
import { BillingRouterView } from './components/billing/BillingRouterView';
import { useBillingSession } from './hooks/useBillingSession';

const TRADES_STORAGE_KEY = 'tradeledger_trades_v1';
const PSYCH_STORAGE_KEY = 'tradeledger_psych_v1';
const ACCOUNT_STORAGE_KEY = 'tradeledger_account_v1';
const MT5_ACCOUNTS_KEY = 'tradeledger_mt5_accounts_v2';
const MT5_TX_KEY = 'tradeledger_mt5_tx_v2';
const SELECTED_ACCOUNTS_KEY = 'tradeledger_selected_accounts_v2';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeTrades(rawTrades: Trade[]): Trade[] {
  return rawTrades.map((t) => ({
    ...t,
    accountId: t.accountId || 'acc-personal',
    dataSource: t.dataSource || 'Manual',
    commission: t.commission ?? t.fees ?? 0,
    swap: t.swap ?? 0,
    fees: t.fees ?? 0,
  }));
}

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [mt5Accounts, setMt5Accounts] = useState<MT5Account[]>(() =>
    loadStored<MT5Account[]>(MT5_ACCOUNTS_KEY, SEED_MT5_ACCOUNTS),
  );
  const [transactions, setTransactions] = useState<AccountTransaction[]>(() =>
    loadStored<AccountTransaction[]>(MT5_TX_KEY, SEED_TRANSACTIONS),
  );
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(() =>
    loadStored<string[]>(
      SELECTED_ACCOUNTS_KEY,
      SEED_MT5_ACCOUNTS.map((a) => a.id),
    ),
  );
  const [trades, setTrades] = useState<Trade[]>(() =>
    normalizeTrades(loadStored<Trade[]>(TRADES_STORAGE_KEY, SEED_TRADES)),
  );
  const [psychologyEntries, setPsychologyEntries] = useState<PsychologyEntry[]>(
    () => loadStored<PsychologyEntry[]>(PSYCH_STORAGE_KEY, SEED_PSYCHOLOGY),
  );
  const [tradePsychologyRecords, setTradePsychologyRecords] = useState<
    TradePsychologyRecord[]
  >(() => loadStored<TradePsychologyRecord[]>(TRADE_PSYCHOLOGY_STORAGE_KEY, []));
  const [psychologyReviews, setPsychologyReviews] = useState<
    PsychologyReviewNote[]
  >(() => loadStored<PsychologyReviewNote[]>(PSYCHOLOGY_REVIEWS_STORAGE_KEY, []));
  const [accountSettings, setAccountSettings] = useState<AccountSettings>(() =>
    loadStored<AccountSettings>(ACCOUNT_STORAGE_KEY, DEFAULT_ACCOUNT_SETTINGS),
  );
  const [strategyLibrary, setStrategyLibrary] = useState<StrategyLibrary>(() =>
    loadStrategyLibrary(),
  );

  // Modal & Drawer state
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [psychAssessmentTarget, setPsychAssessmentTarget] = useState<{
    trade: Trade;
    record?: TradePsychologyRecord | null;
  } | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(TRADES_STORAGE_KEY, JSON.stringify(trades));
    } catch {
      // Ignore quota errors
    }
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem(PSYCH_STORAGE_KEY, JSON.stringify(psychologyEntries));
    } catch {
      // Ignore quota errors
    }
  }, [psychologyEntries]);

  useEffect(() => {
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(accountSettings));
    } catch {
      // Ignore quota errors
    }
  }, [accountSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(MT5_ACCOUNTS_KEY, JSON.stringify(mt5Accounts));
    } catch {
      // Ignore quota errors
    }
  }, [mt5Accounts]);

  useEffect(() => {
    try {
      localStorage.setItem(MT5_TX_KEY, JSON.stringify(transactions));
    } catch {
      // Ignore quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SELECTED_ACCOUNTS_KEY,
        JSON.stringify(selectedAccountIds),
      );
    } catch {
      // Ignore quota errors
    }
  }, [selectedAccountIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STRATEGY_LIBRARY_STORAGE_KEY,
        JSON.stringify(strategyLibrary),
      );
    } catch {
      // Ignore quota errors
    }
  }, [strategyLibrary]);

  useEffect(() => {
    try {
      localStorage.setItem(
        TRADE_PSYCHOLOGY_STORAGE_KEY,
        JSON.stringify(tradePsychologyRecords),
      );
    } catch {
      // Ignore quota errors
    }
  }, [tradePsychologyRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PSYCHOLOGY_REVIEWS_STORAGE_KEY,
        JSON.stringify(psychologyReviews),
      );
    } catch {
      // Ignore quota errors
    }
  }, [psychologyReviews]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const billingSession = useBillingSession(setActiveView, showToast);

  // Account Scope Filtering
  const activeAccountIds = useMemo(() => {
    const valid = selectedAccountIds.filter((id) =>
      mt5Accounts.some((a) => a.id === id),
    );
    return valid.length > 0 ? valid : mt5Accounts.map((a) => a.id);
  }, [selectedAccountIds, mt5Accounts]);

  const scopedAccounts = useMemo(
    () => mt5Accounts.filter((a) => activeAccountIds.includes(a.id)),
    [mt5Accounts, activeAccountIds],
  );

  const scopedTrades = useMemo(
    () => trades.filter((t) => activeAccountIds.includes(t.accountId)),
    [trades, activeAccountIds],
  );

  const scopedTradePsychologyRecords = useMemo(
    () =>
      tradePsychologyRecords.filter((r) =>
        activeAccountIds.includes(r.accountId),
      ),
    [tradePsychologyRecords, activeAccountIds],
  );

  const scopedSettings: AccountSettings = useMemo(() => {
    if (scopedAccounts.length === 0) return accountSettings;
    const hasCustomWorkspaceLabel =
      accountSettings.accountName.trim().length > 0 &&
      accountSettings.accountName !== DEFAULT_ACCOUNT_SETTINGS.accountName;
    return {
      accountName:
        scopedAccounts.length === 1
          ? scopedAccounts[0].label
          : scopedAccounts.length === mt5Accounts.length
          ? hasCustomWorkspaceLabel
            ? accountSettings.accountName
            : `All Accounts (${scopedAccounts.length})`
          : scopedAccounts.map((a) => a.label).join(' + '),
      startingBalance: scopedAccounts.reduce((acc, a) => acc + a.initialBalance, 0),
      dailyMaxLoss: scopedAccounts.reduce((acc, a) => acc + a.dailyMaxLoss, 0),
    };
  }, [scopedAccounts, mt5Accounts.length, accountSettings]);

  const scopedNetPnl = useMemo(
    () => scopedTrades.reduce((acc, t) => acc + t.netPnl, 0),
    [scopedTrades],
  );
  const scopedEquity = scopedSettings.startingBalance + scopedNetPnl;

  const handleToggleAccountScope = (accountId: string) => {
    setSelectedAccountIds((prev) => {
      if (prev.includes(accountId)) {
        if (prev.length === 1) return prev; // Keep at least one account selected
        return prev.filter((id) => id !== accountId);
      }
      return [...prev, accountId];
    });
  };

  const handleSelectAllAccounts = () => {
    setSelectedAccountIds(mt5Accounts.map((a) => a.id));
  };

  const handleSelectSingleAccount = (accountId: string) => {
    setSelectedAccountIds([accountId]);
    setActiveView('dashboard');
    const acc = mt5Accounts.find((a) => a.id === accountId);
    if (acc) showToast(`Focused on ${acc.label}.`);
  };

  const handleOpenNewTrade = (date?: string) => {
    if (mt5Accounts.length === 0) {
      showToast('Link an MT5 trading account first before logging a trade.');
      setActiveView('accounts');
      return;
    }
    setEditingTrade(null);
    setPrefillDate(date);
    setTradeModalOpen(true);
  };

  const handleSaveTrade = (trade: Trade) => {
    setTrades((prev) => {
      const exists = prev.some((t) => t.id === trade.id);
      if (exists) {
        return prev.map((t) => (t.id === trade.id ? trade : t));
      }
      return [trade, ...prev];
    });
    // Keep linked psychology record metadata synchronized with any trade edits
    setTradePsychologyRecords((prev) =>
      prev.map((r) =>
        r.tradeId === trade.id
          ? {
              ...r,
              ...buildRecordMetadataFromTrade(trade, mt5Accounts, strategyLibrary),
              updatedAt: new Date().toISOString(),
            }
          : r,
      ),
    );
    if (selectedTrade?.id === trade.id) {
      setSelectedTrade(trade);
    }
    setTradeModalOpen(false);
    setEditingTrade(null);
    setPrefillDate(undefined);
    showToast(
      editingTrade
        ? `Updated ${trade.symbol} execution.`
        : `Logged ${trade.symbol} trade.`,
    );
  };

  const handleDeleteTrade = (id: string) => {
    setTrades((prev) => prev.filter((t) => t.id !== id));
    setTradePsychologyRecords((prev) => prev.filter((r) => r.tradeId !== id));
    if (selectedTrade?.id === id) {
      setSelectedTrade(null);
    }
    showToast('Trade removed from ledger.');
  };

  const handleSaveAccount = (account: MT5Account) => {
    setMt5Accounts((prev) => {
      const exists = prev.some((a) => a.id === account.id);
      if (exists) return prev.map((a) => (a.id === account.id ? account : a));
      return [...prev, account];
    });
    setSelectedAccountIds((prev) =>
      prev.includes(account.id) ? prev : [...prev, account.id],
    );
    showToast(`Saved MT5 account "${account.label}".`);
  };

  const handleDeleteAccount = (accountId: string) => {
    setMt5Accounts((prev) => prev.filter((a) => a.id !== accountId));
    setSelectedAccountIds((prev) => prev.filter((id) => id !== accountId));
    setTrades((prev) => prev.filter((t) => t.accountId !== accountId));
    setTransactions((prev) => prev.filter((tx) => tx.accountId !== accountId));
    setTradePsychologyRecords((prev) =>
      prev.filter((r) => r.accountId !== accountId),
    );
    setPsychologyEntries((prev) => prev.filter((e) => e.accountId !== accountId));
    setPsychologyReviews((prev) => prev.filter((r) => r.accountId !== accountId));
    if (selectedTrade?.accountId === accountId) {
      setSelectedTrade(null);
    }
    showToast('MT5 account and linked records deleted.');
  };

  const handleImportMT5Data = (
    accountId: string,
    newTrades: Trade[],
    newTransactions: AccountTransaction[],
    metaUpdate?: Partial<MT5Account>,
  ) => {
    const existingTradeKeys = new Set(
      trades
        .filter((t) => t.accountId === accountId)
        .map((t) => `${accountId}:${t.ticketId ?? t.id}`),
    );
    const dedupedTrades = newTrades.filter((t) => {
      const key = `${accountId}:${t.ticketId ?? t.id}`;
      if (existingTradeKeys.has(key)) return false;
      existingTradeKeys.add(key);
      return true;
    });

    const existingTxKeys = new Set(
      transactions
        .filter((tx) => tx.accountId === accountId)
        .map((tx) => `${accountId}:${tx.ticketId ?? tx.id}`),
    );
    const dedupedTx = newTransactions.filter((tx) => {
      const key = `${accountId}:${tx.ticketId ?? tx.id}`;
      if (existingTxKeys.has(key)) return false;
      existingTxKeys.add(key);
      return true;
    });

    if (dedupedTrades.length > 0) {
      setTrades((prev) => {
        const prevKeys = new Set(
          prev
            .filter((t) => t.accountId === accountId)
            .map((t) => `${accountId}:${t.ticketId ?? t.id}`),
        );
        const safeBatch = dedupedTrades.filter((t) => {
          const key = `${accountId}:${t.ticketId ?? t.id}`;
          if (prevKeys.has(key)) return false;
          prevKeys.add(key);
          return true;
        });
        return safeBatch.length > 0 ? [...safeBatch, ...prev] : prev;
      });
    }
    if (dedupedTx.length > 0) {
      setTransactions((prev) => {
        const prevTxKeys = new Set(
          prev
            .filter((tx) => tx.accountId === accountId)
            .map((tx) => `${accountId}:${tx.ticketId ?? tx.id}`),
        );
        const safeTxBatch = dedupedTx.filter((tx) => {
          const key = `${accountId}:${tx.ticketId ?? tx.id}`;
          if (prevTxKeys.has(key)) return false;
          prevTxKeys.add(key);
          return true;
        });
        return safeTxBatch.length > 0 ? [...safeTxBatch, ...prev] : prev;
      });
    }
    if (metaUpdate) {
      setMt5Accounts((prev) =>
        prev.map((a) => (a.id === accountId ? { ...a, ...metaUpdate } : a)),
      );
    }
    if (dedupedTrades.length === 0 && dedupedTx.length === 0 && metaUpdate) {
      showToast('Synced account balance snapshot (no new closed deals).');
    } else {
      showToast(
        `Imported ${dedupedTrades.length} trades and ${dedupedTx.length} balance operations.`,
      );
    }
  };

  const handleSavePsychology = (entry: PsychologyEntry) => {
    setPsychologyEntries((prev) => {
      const exists = prev.some((e) => e.id === entry.id);
      if (exists) {
        return prev.map((e) => (e.id === entry.id ? entry : e));
      }
      return [entry, ...prev];
    });
    showToast('Psychology journal check-in saved.');
  };

  const handleDeletePsychology = (id: string) => {
    setPsychologyEntries((prev) => prev.filter((e) => e.id !== id));
    showToast('Psychology entry deleted.');
  };

  const handleSaveTradePsychologyRecord = (record: TradePsychologyRecord) => {
    setTradePsychologyRecords((prev) => {
      // Strictly prevent duplicate assessments per tradeId
      if (record.tradeId) {
        const existingByTrade = prev.find((r) => r.tradeId === record.tradeId);
        if (existingByTrade) {
          return prev.map((r) =>
            r.tradeId === record.tradeId
              ? { ...record, id: existingByTrade.id }
              : r,
          );
        }
      }
      const existingById = prev.some((r) => r.id === record.id);
      if (existingById) {
        return prev.map((r) => (r.id === record.id ? record : r));
      }
      return [record, ...prev];
    });
    showToast('Trade psychology assessment saved.');
  };

  const handleDeleteTradePsychologyRecord = (id: string) => {
    setTradePsychologyRecords((prev) => prev.filter((r) => r.id !== id));
    showToast('Psychology assessment deleted.');
  };

  const handleSavePsychologyReview = (review: PsychologyReviewNote) => {
    setPsychologyReviews((prev) => {
      const idx = prev.findIndex(
        (r) =>
          r.id === review.id ||
          (r.periodType === review.periodType &&
            r.periodKey === review.periodKey &&
            (r.accountId ?? 'ALL') === (review.accountId ?? 'ALL')),
      );
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...review, id: r.id } : r));
      }
      return [review, ...prev];
    });
    showToast('Behavioral review note saved.');
  };

  const handleRestorePsychologyBackup = (payload: {
    tradePsychologyRecords: TradePsychologyRecord[];
    psychologyEntries: PsychologyEntry[];
    psychologyReviews: PsychologyReviewNote[];
  }) => {
    setTradePsychologyRecords(payload.tradePsychologyRecords);
    setPsychologyEntries(payload.psychologyEntries);
    setPsychologyReviews(payload.psychologyReviews);
    showToast(
      `Restored ${payload.tradePsychologyRecords.length} psychology records and ${payload.psychologyReviews.length} review notes.`,
    );
  };

  const handleOpenTradePsychology = (trade: Trade) => {
    const existing = tradePsychologyRecords.find((r) => r.tradeId === trade.id) ?? null;
    setPsychAssessmentTarget({ trade, record: existing });
  };

  const handleResetDemoData = () => {
    setMt5Accounts(SEED_MT5_ACCOUNTS);
    setTransactions(SEED_TRANSACTIONS);
    setSelectedAccountIds(SEED_MT5_ACCOUNTS.map((a) => a.id));
    setTrades(SEED_TRADES);
    setPsychologyEntries(SEED_PSYCHOLOGY);
    setTradePsychologyRecords([]);
    setPsychologyReviews([]);
    setAccountSettings(DEFAULT_ACCOUNT_SETTINGS);
    showToast('Default MT5 accounts and trading dataset restored.');
  };

  const accountMap = useMemo(
    () => new Map(mt5Accounts.map((a) => [a.id, a])),
    [mt5Accounts],
  );

  return (
    <div className="min-h-screen flex bg-[#0A0D12] text-[#F1F5F9]">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        accounts={mt5Accounts}
        selectedAccountIds={activeAccountIds}
        onToggleAccountScope={handleToggleAccountScope}
        onSelectAllAccounts={handleSelectAllAccounts}
        scopedEquity={scopedEquity}
        scopedNetPnl={scopedNetPnl}
        onOpenAccountSettings={() => setSettingsModalOpen(true)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={activeView}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenNewTrade={() => handleOpenNewTrade()}
          currentEquity={scopedEquity}
          tradeCount={scopedTrades.length}
          scopeSummary={scopedSettings.accountName}
        />

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeView === 'dashboard' && (
            <DashboardView
              trades={scopedTrades}
              psychologyEntries={psychologyEntries}
              tradeRecords={scopedTradePsychologyRecords}
              accounts={mt5Accounts}
              accountSettings={scopedSettings}
              strategyLibrary={strategyLibrary}
              onSelectTrade={setSelectedTrade}
              onNavigate={setActiveView}
              onOpenNewTrade={() => handleOpenNewTrade()}
            />
          )}

          {activeView === 'history' && (
            <TradeHistoryView
              trades={scopedTrades}
              accounts={mt5Accounts}
              startingBalance={scopedSettings.startingBalance}
              strategyLibrary={strategyLibrary}
              tradeRecords={scopedTradePsychologyRecords}
              onSelectTrade={setSelectedTrade}
              onDeleteTrade={handleDeleteTrade}
              onOpenNewTrade={() => handleOpenNewTrade()}
              onAssessTradePsychology={handleOpenTradePsychology}
            />
          )}

          {activeView === 'analytics' && (
            <AnalyticsView
              trades={scopedTrades}
              accountSettings={scopedSettings}
              strategyLibrary={strategyLibrary}
              tradeRecords={scopedTradePsychologyRecords}
              onOpenNewTrade={() => handleOpenNewTrade()}
            />
          )}

          {activeView === 'calendar' && (
            <TradingCalendarView
              trades={scopedTrades}
              psychologyEntries={psychologyEntries}
              tradeRecords={scopedTradePsychologyRecords}
              onSelectTrade={setSelectedTrade}
              onLogTradeOnDate={(date) => handleOpenNewTrade(date)}
              onAssessTradePsychology={handleOpenTradePsychology}
            />
          )}

          {activeView === 'psychology' && (
            <PsychologyJournalView
              entries={psychologyEntries}
              tradeRecords={tradePsychologyRecords}
              reviews={psychologyReviews}
              trades={scopedTrades}
              allTrades={trades}
              accounts={mt5Accounts}
              selectedAccountIds={activeAccountIds}
              strategyLibrary={strategyLibrary}
              onSaveEntry={handleSavePsychology}
              onDeleteEntry={handleDeletePsychology}
              onSaveTradeRecord={handleSaveTradePsychologyRecord}
              onDeleteTradeRecord={handleDeleteTradePsychologyRecord}
              onSaveReview={handleSavePsychologyReview}
              onRestoreBackup={handleRestorePsychologyBackup}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              accounts={mt5Accounts}
              selectedAccountIds={activeAccountIds}
              trades={trades}
              transactions={transactions}
            />
          )}

          {activeView === 'library' && (
            <SetupLibraryView
              library={strategyLibrary}
              trades={trades}
              onUpdateLibrary={setStrategyLibrary}
              onResetLibrary={() => {
                setStrategyLibrary(DEFAULT_STRATEGY_LIBRARY);
                showToast('Strategy library restored to defaults.');
              }}
            />
          )}

          {activeView === 'accounts' && (
            <MT5AccountsView
              accounts={mt5Accounts}
              trades={trades}
              transactions={transactions}
              selectedAccountIds={activeAccountIds}
              tradeRecords={tradePsychologyRecords}
              billingToken={billingSession.billingToken}
              billingUser={billingSession.user}
              onStartDemoSession={billingSession.handleStartDemoSession}
              onOpenBillingAuth={() => setActiveView('billing')}
              onSelectSingleAccount={handleSelectSingleAccount}
              onOpenAccountPsychology={(accId) => {
                setSelectedAccountIds([accId]);
                setActiveView('psychology');
              }}
              onSaveAccount={handleSaveAccount}
              onDeleteAccount={handleDeleteAccount}
              onImportData={handleImportMT5Data}
            />
          )}

          {(activeView === 'pricing' ||
            activeView === 'checkout' ||
            activeView === 'billing' ||
            activeView === 'admin-billing') && (
            <BillingRouterView
              activeView={activeView}
              onNavigate={setActiveView}
              currentAccountCount={mt5Accounts.length}
              currentPsychologyCount={
                psychologyEntries.length + tradePsychologyRecords.length
              }
              onToast={showToast}
              billing={billingSession}
            />
          )}

          <footer className="no-print mt-10 pt-5 border-t border-[#1E2634] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#64748B]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#CBD5E1] font-display">
                MyTradeMetrics
              </span>
              <span aria-hidden="true">·</span>
              <span>Track Your Trades. Understand Your Edge.</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveView('pricing')}
                className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
              >
                Plans &amp; Pricing
              </button>
              <button
                type="button"
                onClick={() => setActiveView('billing')}
                className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
              >
                Billing
              </button>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(true)}
                className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
              >
                Settings
              </button>
            </div>
          </footer>
        </main>
      </div>

      {tradeModalOpen && (
        <TradeFormModal
          accounts={mt5Accounts}
          defaultAccountId={activeAccountIds[0] ?? 'acc-personal'}
          initialTrade={editingTrade}
          initialPsychology={
            editingTrade
              ? tradePsychologyRecords.find((r) => r.tradeId === editingTrade.id) ?? null
              : null
          }
          defaultDate={prefillDate}
          strategyLibrary={strategyLibrary}
          onUpdateLibrary={setStrategyLibrary}
          onClose={() => {
            setTradeModalOpen(false);
            setEditingTrade(null);
            setPrefillDate(undefined);
          }}
          onSave={handleSaveTrade}
          onSavePsychologyRecord={handleSaveTradePsychologyRecord}
        />
      )}

      {selectedTrade && (
        <TradeDetailDrawer
          trade={selectedTrade}
          account={accountMap.get(selectedTrade.accountId)}
          strategyLibrary={strategyLibrary}
          psychologyRecord={tradePsychologyRecords.find(
            (r) => r.tradeId === selectedTrade.id,
          )}
          onAssessPsychology={(t) => {
            handleOpenTradePsychology(t);
          }}
          onClose={() => setSelectedTrade(null)}
          onEdit={(t) => {
            setSelectedTrade(null);
            setEditingTrade(t);
            setTradeModalOpen(true);
          }}
          onDelete={handleDeleteTrade}
        />
      )}

      {psychAssessmentTarget && (
        <TradePsychologyModal
          accounts={mt5Accounts}
          trades={trades}
          strategyLibrary={strategyLibrary}
          existingRecords={tradePsychologyRecords}
          initialTrade={psychAssessmentTarget.trade}
          initialRecord={psychAssessmentTarget.record ?? null}
          defaultAccountId={psychAssessmentTarget.trade.accountId}
          onSave={(rec) => {
            handleSaveTradePsychologyRecord(rec);
            setPsychAssessmentTarget(null);
          }}
          onClose={() => setPsychAssessmentTarget(null)}
        />
      )}

      {settingsModalOpen && (
        <AccountSettingsModal
          settings={scopedSettings}
          onSave={(next) => {
            if (scopedAccounts.length !== 1) {
              setAccountSettings(next);
            }
            if (scopedAccounts.length === 1) {
              const targetId = scopedAccounts[0].id;
              setMt5Accounts((prev) =>
                prev.map((a) => {
                  if (a.id !== targetId) return a;
                  const balDelta = next.startingBalance - a.initialBalance;
                  return {
                    ...a,
                    label: next.accountName,
                    initialBalance: next.startingBalance,
                    currentBalance: Number((a.currentBalance + balDelta).toFixed(2)),
                    equity: Number((a.equity + balDelta).toFixed(2)),
                    dailyMaxLoss: next.dailyMaxLoss,
                  };
                }),
              );
            } else if (scopedAccounts.length > 1) {
              const activeSet = new Set(scopedAccounts.map((a) => a.id));
              const prevStartSum = scopedSettings.startingBalance;
              const prevMaxLossSum = scopedSettings.dailyMaxLoss;
              const startChanged =
                Math.abs(next.startingBalance - prevStartSum) > 0.01;
              const maxLossChanged =
                Math.abs(next.dailyMaxLoss - prevMaxLossSum) > 0.01;

              if (startChanged || maxLossChanged) {
                setMt5Accounts((prev) =>
                  prev.map((a) => {
                    if (!activeSet.has(a.id)) return a;
                    const nextInit = startChanged
                      ? prevStartSum > 0
                        ? Number(
                            ((a.initialBalance / prevStartSum) * next.startingBalance).toFixed(2),
                          )
                        : Number((next.startingBalance / scopedAccounts.length).toFixed(2))
                      : a.initialBalance;
                    const balDelta = nextInit - a.initialBalance;
                    const nextMaxLoss = maxLossChanged
                      ? prevMaxLossSum > 0
                        ? Number(
                            ((a.dailyMaxLoss / prevMaxLossSum) * next.dailyMaxLoss).toFixed(2),
                          )
                        : Number((next.dailyMaxLoss / scopedAccounts.length).toFixed(2))
                      : a.dailyMaxLoss;
                    return {
                      ...a,
                      initialBalance: nextInit,
                      currentBalance: Number((a.currentBalance + balDelta).toFixed(2)),
                      equity: Number((a.equity + balDelta).toFixed(2)),
                      dailyMaxLoss: nextMaxLoss,
                    };
                  }),
                );
              }
            }
            showToast('Workspace preferences updated.');
          }}
          onResetDemoData={handleResetDemoData}
          onClose={() => setSettingsModalOpen(false)}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg border border-[#2D3B52] bg-[#151C28] text-sm font-medium text-[#F1F5F9] shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
