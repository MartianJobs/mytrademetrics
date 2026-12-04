import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FlaskConical,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AccountLabelPreset,
  AccountTransaction,
  MT5Account,
  MT5AccountType,
  Trade,
  TradePsychologyRecord,
} from '../../types/trading';
import { formatCurrency } from '../../utils/analytics';
import { aggregateScores } from '../../utils/psychologyAnalytics';
import { buildReadOnlyMql5EA } from '../../utils/mql5Template';
import {
  buildSampleMT5HtmlReport,
  MT5ParseResult,
  parseBrokerStatementFile,
  parseMT5HtmlReport,
} from '../../utils/mt5Parser';

import type { BillingSessionUser } from '../../types/billing';

interface MT5AccountsViewProps {
  accounts: MT5Account[];
  trades: Trade[];
  transactions: AccountTransaction[];
  selectedAccountIds: string[];
  tradeRecords?: TradePsychologyRecord[];
  billingToken?: string | null;
  billingUser?: BillingSessionUser | null;
  onStartDemoSession?: () => Promise<void>;
  onOpenBillingAuth?: () => void;
  onSelectSingleAccount: (accountId: string) => void;
  onOpenAccountPsychology?: (accountId: string) => void;
  onSaveAccount: (account: MT5Account) => void;
  onDeleteAccount: (accountId: string) => void;
  onImportData: (
    accountId: string,
    newTrades: Trade[],
    newTransactions: AccountTransaction[],
    metaUpdate?: Partial<MT5Account>,
  ) => void;
}

const LABEL_PRESETS: AccountLabelPreset[] = [
  'Personal Account',
  'FundedNext Competition',
  'Demo Account',
  'Backtesting Account',
  'Funded Prop Account',
];

const ACCOUNT_TYPES: MT5AccountType[] = [
  'Live',
  'Demo',
  'Prop Challenge',
  'Funded',
  'Competition',
  'Backtesting',
];

export const MT5AccountsView: React.FC<MT5AccountsViewProps> = ({
  accounts,
  trades,
  transactions,
  selectedAccountIds,
  tradeRecords = [],
  billingToken = null,
  billingUser = null,
  onStartDemoSession,
  onOpenBillingAuth,
  onSelectSingleAccount,
  onOpenAccountPsychology,
  onSaveAccount,
  onDeleteAccount,
  onImportData,
}) => {
  // Journal Create/Edit Form State (no manual broker/account/balance/equity inputs)
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<MT5Account | null>(null);
  const [label, setLabel] = useState('Personal Account');
  const [accountType, setAccountType] = useState<MT5AccountType>('Live');
  const [formFromDate, setFormFromDate] = useState('');
  const [formToDate, setFormToDate] = useState('');
  const [formParsedResult, setFormParsedResult] = useState<MT5ParseResult | null>(null);
  const [formFileName, setFormFileName] = useState('');
  const [formParsing, setFormParsing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Statement Importer Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importAccountId, setImportAccountId] = useState<string>(accounts[0]?.id ?? '');
  const [importFromDate, setImportFromDate] = useState('');
  const [importToDate, setImportToDate] = useState('');
  const [parsedResult, setParsedResult] = useState<MT5ParseResult | null>(null);
  const [parsedFileName, setParsedFileName] = useState<string>('');
  const [importParsing, setImportParsing] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importDragging, setImportDragging] = useState(false);
  const [updateBalanceFromMeta, setUpdateBalanceFromMeta] = useState(true);

  // EA Bridge Modal
  const [bridgeAccount, setBridgeAccount] = useState<MT5Account | null>(null);
  const [bridgeStatusMsg, setBridgeStatusMsg] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Keep importAccountId valid if accounts change or are deleted
  useEffect(() => {
    if (accounts.length === 0) {
      if (importAccountId !== '') setImportAccountId('');
      return;
    }
    if (!accounts.some((a) => a.id === importAccountId)) {
      setImportAccountId(accounts[0].id);
    }
  }, [accounts, importAccountId]);

  const formDateRangeError = Boolean(
    formFromDate && formToDate && formFromDate > formToDate,
  );
  const importDateRangeError = Boolean(
    importFromDate && importToDate && importFromDate > importToDate,
  );

  const openCreateAccount = () => {
    setEditingAccount(null);
    setLabel('Personal Account');
    setAccountType('Live');
    setFormFromDate('');
    setFormToDate('');
    setFormParsedResult(null);
    setFormFileName('');
    setFormError(null);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: MT5Account) => {
    setEditingAccount(acc);
    setLabel(acc.label);
    setAccountType(acc.accountType);
    setFormFromDate('');
    setFormToDate('');
    setFormParsedResult(null);
    setFormFileName('');
    setFormError(null);
    setAccountModalOpen(true);
  };

  const handleFormStatementUpload = async (file: File) => {
    setFormParsing(true);
    setFormError(null);
    try {
      const targetId = editingAccount?.id ?? 'pending-journal';
      const result = await parseBrokerStatementFile(file, targetId);
      setFormParsedResult(result);
      setFormFileName(file.name);
      if (result.errors.length > 0) {
        setFormError(result.errors[0]);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected error reading statement file.';
      setFormError(msg);
      setFormParsedResult(null);
      setFormFileName(file.name);
    } finally {
      setFormParsing(false);
    }
  };

  const handleFormLoadSample = () => {
    setFormError(null);
    const targetId = editingAccount?.id ?? 'pending-journal';
    const html = buildSampleMT5HtmlReport();
    const result = parseMT5HtmlReport(html, targetId);
    setFormParsedResult(result);
    setFormFileName('Synthetic_MT5_Detailed_Report.html');
    if (result.errors.length > 0) {
      setFormError(result.errors[0]);
    }
  };

  const handleSaveAccountForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (formDateRangeError) {
      setFormError('Import From Date must be on or before Import To Date.');
      return;
    }
    if (formError || (formParsedResult && formParsedResult.errors.length > 0)) {
      setFormError(
        formError ??
          formParsedResult?.errors[0] ??
          'Fix or clear the invalid statement before saving.',
      );
      return;
    }

    const id = editingAccount?.id ?? `acc-${Date.now()}`;
    const meta = formParsedResult?.meta;

    // Filter parsed trades/transactions by optional date range and deduplicate
    const existingTradeTickets = new Set(
      trades
        .filter((t) => t.accountId === id && t.ticketId)
        .map((t) => `${id}:${t.ticketId}`),
    );
    const existingTxTickets = new Set(
      transactions
        .filter((tx) => tx.accountId === id && tx.ticketId)
        .map((tx) => `${id}:${tx.ticketId}`),
    );

    const parsedTrades = (formParsedResult?.trades ?? [])
      .map((t) => ({
        ...t,
        accountId: id,
        id: `trd-${id}-${t.ticketId ?? t.id}`,
      }))
      .filter((t) => {
        if (formFromDate && t.date < formFromDate) return false;
        if (formToDate && t.date > formToDate) return false;
        const key = `${id}:${t.ticketId ?? t.id}`;
        if (existingTradeTickets.has(key)) return false;
        existingTradeTickets.add(key);
        return true;
      });

    const parsedTx = (formParsedResult?.transactions ?? [])
      .map((tx) => ({
        ...tx,
        accountId: id,
        id: `txn-${id}-${tx.ticketId}`,
      }))
      .filter((tx) => {
        if (formFromDate && tx.date < formFromDate) return false;
        if (formToDate && tx.date > formToDate) return false;
        const key = `${id}:${tx.ticketId}`;
        if (existingTxTickets.has(key)) return false;
        existingTxTickets.add(key);
        return true;
      });

    const computedTradesPnl = parsedTrades.reduce((sum, t) => sum + t.netPnl, 0);
    const extractedInitDeposit =
      meta?.initialDeposit ??
      parsedTx.find((tx) => tx.type === 'Deposit')?.amount ??
      editingAccount?.initialBalance ??
      0;
    const extractedBalance =
      meta?.balance ??
      (editingAccount ? editingAccount.currentBalance + computedTradesPnl : computedTradesPnl);
    const extractedEquity = meta?.equity ?? extractedBalance;

    const detectedSource =
      formParsedResult?.formatDetected === 'Broker PDF Statement'
        ? 'MT5 PDF Import'
        : formParsedResult?.formatDetected === 'MT5 CSV Export'
        ? 'MT5 CSV Import'
        : formParsedResult?.formatDetected === 'MT5 HTML Report'
        ? 'MT5 HTML Import'
        : editingAccount?.dataSourceSummary ?? 'MT5 HTML Import';

    const next: MT5Account = {
      id,
      label: label.trim() || 'Trading Journal',
      brokerName: meta?.brokerName ?? editingAccount?.brokerName ?? 'Broker Statement',
      accountNumberMasked:
        meta?.accountNumberMasked ?? editingAccount?.accountNumberMasked ?? '••••',
      currency: meta?.currency ?? editingAccount?.currency ?? 'USD',
      accountType,
      initialBalance: extractedInitDeposit,
      currentBalance: extractedBalance,
      equity: extractedEquity,
      leverage: meta?.leverage ?? editingAccount?.leverage ?? '1:100',
      dailyMaxLoss: editingAccount?.dailyMaxLoss ?? 1500,
      connectionStatus: editingAccount?.connectionStatus ?? 'Import Only',
      lastSyncAt: formParsedResult ? new Date().toISOString() : editingAccount?.lastSyncAt ?? null,
      bridgeToken: editingAccount?.bridgeToken,
      dataSourceSummary: detectedSource,
    };

    onSaveAccount(next);
    if (parsedTrades.length > 0 || parsedTx.length > 0) {
      onImportData(id, parsedTrades, parsedTx);
    }
    setAccountModalOpen(false);
  };

  const openImporter = (targetAccountId: string) => {
    setImportAccountId(targetAccountId || accounts[0]?.id || '');
    setParsedResult(null);
    setParsedFileName('');
    setImportFromDate('');
    setImportToDate('');
    setImportError(null);
    setImportModalOpen(true);
  };

  const handleFileUpload = async (file: File) => {
    setImportParsing(true);
    setImportError(null);
    try {
      const targetId = importAccountId || accounts[0]?.id || '';
      if (!targetId) {
        setImportError(
          'No target MT5 journal exists. Create or link a journal account before importing statements.',
        );
        setParsedResult(null);
        setParsedFileName(file.name);
        return;
      }
      const result = await parseBrokerStatementFile(file, targetId);
      setParsedResult(result);
      setParsedFileName(file.name);
      if (result.errors.length > 0) {
        setImportError(result.errors[0]);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to read or parse the uploaded statement file.';
      setImportError(msg);
      setParsedResult(null);
      setParsedFileName(file.name);
    } finally {
      setImportParsing(false);
    }
  };

  const handleLoadSampleReport = () => {
    setImportError(null);
    const targetId = importAccountId || accounts[0]?.id || '';
    if (!targetId) {
      setImportError(
        'No target MT5 journal exists. Create or link a journal account before testing the demo report.',
      );
      return;
    }
    const html = buildSampleMT5HtmlReport();
    const result = parseMT5HtmlReport(html, targetId);
    setParsedResult(result);
    setParsedFileName('Synthetic_MT5_Detailed_Report.html');
    if (result.errors.length > 0) {
      setImportError(result.errors[0]);
    }
  };

  // Deduplication + date-range filtering + summary calculation preview
  const importPreview = useMemo(() => {
    if (!parsedResult) return null;
    const effectiveAccountId = importAccountId || accounts[0]?.id || '';
    const existingTicketKeys = new Set(
      trades
        .filter((t) => t.accountId === effectiveAccountId && t.ticketId)
        .map((t) => `${t.accountId}:${t.ticketId}`),
    );
    const existingTxKeys = new Set(
      transactions
        .filter((tx) => tx.accountId === effectiveAccountId && tx.ticketId)
        .map((tx) => `${tx.accountId}:${tx.ticketId}`),
    );

    const dateFilteredTrades = parsedResult.trades
      .map((t) => ({
        ...t,
        accountId: effectiveAccountId,
        id: `trd-${effectiveAccountId}-${t.ticketId ?? t.id}`,
      }))
      .filter((t) => {
        if (importFromDate && t.date < importFromDate) return false;
        if (importToDate && t.date > importToDate) return false;
        return true;
      });

    const uniqueTrades: Trade[] = [];
    const previewTrades: { trade: Trade; isDuplicate: boolean }[] = [];
    let duplicateTrades = 0;

    for (const t of dateFilteredTrades) {
      const key = `${t.accountId}:${t.ticketId ?? t.id}`;
      if (existingTicketKeys.has(key)) {
        duplicateTrades++;
        previewTrades.push({ trade: t, isDuplicate: true });
      } else {
        existingTicketKeys.add(key);
        uniqueTrades.push(t);
        previewTrades.push({ trade: t, isDuplicate: false });
      }
    }

    const dateFilteredTx = parsedResult.transactions
      .map((tx) => ({
        ...tx,
        accountId: effectiveAccountId,
        id: `txn-${effectiveAccountId}-${tx.ticketId}`,
      }))
      .filter((tx) => {
        if (importFromDate && tx.date < importFromDate) return false;
        if (importToDate && tx.date > importToDate) return false;
        return true;
      });

    const uniqueTx: AccountTransaction[] = [];
    let duplicateTx = 0;
    for (const tx of dateFilteredTx) {
      const key = `${tx.accountId}:${tx.ticketId}`;
      if (existingTxKeys.has(key)) {
        duplicateTx++;
      } else {
        existingTxKeys.add(key);
        uniqueTx.push(tx);
      }
    }

    const summaryBase = uniqueTrades.length > 0 ? uniqueTrades : dateFilteredTrades;
    const wins = summaryBase.filter((t) => t.netPnl > 0).length;
    const losses = summaryBase.filter((t) => t.netPnl < 0).length;
    const winRate = summaryBase.length > 0 ? (wins / summaryBase.length) * 100 : 0;
    const totalGross = summaryBase.reduce((s, t) => s + t.grossPnl, 0);
    const totalFees = summaryBase.reduce((s, t) => s + t.fees, 0);
    const totalNet = summaryBase.reduce((s, t) => s + t.netPnl, 0);

    return {
      totalParsedTrades: dateFilteredTrades.length,
      uniqueTrades,
      duplicateTrades,
      previewTrades,
      uniqueTx,
      duplicateTx,
      wins,
      losses,
      winRate,
      totalGross,
      totalFees,
      totalNet,
    };
  }, [
    parsedResult,
    importAccountId,
    accounts,
    importFromDate,
    importToDate,
    trades,
    transactions,
  ]);

  const handleConfirmImport = () => {
    if (!importPreview || !parsedResult) return;
    if (importDateRangeError) {
      setImportError('Filter From Date must be on or before Filter To Date.');
      return;
    }
    if (parsedResult.errors.length > 0) {
      setImportError(parsedResult.errors[0]);
      return;
    }
    const effectiveAccountId = importAccountId || accounts[0]?.id || '';
    if (!effectiveAccountId) {
      setImportError('Select a valid target journal account before saving.');
      return;
    }

    const metaUpdate: Partial<MT5Account> = {
      lastSyncAt: new Date().toISOString(),
      dataSourceSummary:
        parsedResult.formatDetected === 'Broker PDF Statement'
          ? 'MT5 PDF Import'
          : parsedResult.formatDetected === 'MT5 CSV Export'
          ? 'MT5 CSV Import'
          : 'MT5 HTML Import',
    };
    if (updateBalanceFromMeta && parsedResult.meta) {
      if (parsedResult.meta.balance !== undefined) {
        metaUpdate.currentBalance = parsedResult.meta.balance;
      }
      if (parsedResult.meta.equity !== undefined) {
        metaUpdate.equity = parsedResult.meta.equity;
      }
      if (parsedResult.meta.leverage) {
        metaUpdate.leverage = parsedResult.meta.leverage;
      }
      if (parsedResult.meta.currency) {
        metaUpdate.currency = parsedResult.meta.currency;
      }
      if (parsedResult.meta.brokerName) {
        metaUpdate.brokerName = parsedResult.meta.brokerName;
      }
    }
    onImportData(
      effectiveAccountId,
      importPreview.uniqueTrades,
      importPreview.uniqueTx,
      metaUpdate,
    );
    setImportModalOpen(false);
    setParsedResult(null);
    setImportError(null);
  };

  const handleProvisionBridgeToken = async (acc: MT5Account) => {
    setBridgeStatusMsg(null);
    if (!billingToken) {
      setBridgeStatusMsg(
        'Sign in to your MyTradeMetrics account (or start a Sandbox session) before provisioning a read-only MT5 bridge token.',
      );
      return;
    }

    try {
      const res = await fetch('/api/mt5/bridge/create-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${billingToken}`,
        },
        body: JSON.stringify({ accountId: acc.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBridgeStatusMsg(
          typeof data?.error === 'string'
            ? data.error
            : 'Failed to provision bridge token on server.',
        );
        return;
      }
      const updated: MT5Account = {
        ...acc,
        bridgeToken: data.bridgeToken,
        connectionStatus: 'EA Bridge Ready',
      };
      onSaveAccount(updated);
      setBridgeAccount(updated);
      setBridgeStatusMsg(
        'Read-only bridge token provisioned. Download the .mq5 Expert Advisor and attach it to any chart in MetaTrader 5.',
      );
    } catch {
      setBridgeStatusMsg('Server unreachable while provisioning bridge token.');
    }
  };

  const handleManualSync = async (acc: MT5Account) => {
    if (acc.connectionStatus === 'Import Only' || acc.connectionStatus === 'Manual') {
      openImporter(acc.id);
      return;
    }

    if (!acc.bridgeToken) {
      setBridgeAccount(acc);
      setBridgeStatusMsg(
        'Provision a read-only EA bridge token first so your MT5 terminal can authenticate securely.',
      );
      return;
    }

    setSyncingId(acc.id);
    setBridgeStatusMsg(null);
    try {
      const res = await fetch(`/api/mt5/ea/pull/${encodeURIComponent(acc.id)}`, {
        headers: { Authorization: `Bearer ${acc.bridgeToken}` },
      });
      if (!res.ok) {
        setBridgeAccount(acc);
        setBridgeStatusMsg(
          'Token not active on server yet (server may have restarted). Re-provision your read-only bridge token below.',
        );
        setSyncingId(null);
        return;
      }
      const payload = await res.json();
      if (!payload.connected || !payload.snapshot) {
        setBridgeAccount(acc);
        setBridgeStatusMsg(
          'Bridge is armed and waiting: no live MT5 Expert Advisor payload has been received yet. Never share your master password—attach the read-only .mq5 script in MT5 to stream live data.',
        );
        setSyncingId(null);
        return;
      }

      // Apply verified EA snapshot and deduplicated closed deals
      const existingTickets = new Set(
        trades
          .filter((t) => t.accountId === acc.id && t.ticketId)
          .map((t) => t.ticketId!),
      );

      const newDeals: Trade[] = [];
      for (const d of payload.deals ?? []) {
        if (!d.ticket || existingTickets.has(d.ticket) || d.type === 2) continue;
        const dtParts = String(d.time ?? '').replace(/\./g, '-').split(' ');
        const date = /^\d{4}-\d{2}-\d{2}$/.test(dtParts[0])
          ? dtParts[0]
          : new Date().toISOString().slice(0, 10);
        const time = (dtParts[1] ?? '09:30').slice(0, 5);
        const comm = Math.abs(Number(d.commission) || 0);
        const swap = Number(d.swap) || 0;
        const gross = Number(d.profit) || 0;
        const net = Number((gross - comm + swap).toFixed(2));

        newDeals.push({
          id: `trd-${acc.id}-${d.ticket}`,
          accountId: acc.id,
          ticketId: d.ticket,
          dataSource: 'MT5 EA Bridge',
          date,
          time,
          symbol: String(d.symbol || 'UNKNOWN').toUpperCase(),
          assetClass: 'Forex',
          side: d.type === 0 ? 'Long' : 'Short',
          session: 'NY Open',
          setup: 'Opening Range Breakout',
          entryPrice: Number(d.price) || 0,
          exitPrice: Number(d.price) || 0,
          stopLoss: Number(d.price) || 0,
          quantity: Number(d.volume) || 1,
          multiplier: 1,
          commission: comm,
          swap,
          fees: Number((comm + Math.abs(swap)).toFixed(2)),
          grossPnl: gross,
          netPnl: net,
          riskAmount: Math.max(Math.abs(net), 100),
          rMultiple: net >= 0 ? 1 : -1,
          grade: net >= 0 ? 'A' : 'B',
          mistake: 'None',
          notes: `Synced via Read-Only MT5 EA Bridge (Ticket #${d.ticket}).`,
          lessons: '',
        });
      }

      onImportData(acc.id, newDeals, [], {
        connectionStatus: 'Live Synced',
        lastSyncAt: payload.lastSyncAt,
        currentBalance: payload.snapshot.balance,
        equity: payload.snapshot.equity,
        currency: payload.snapshot.currency,
        leverage: payload.snapshot.leverage,
        dataSourceSummary: 'MT5 EA Bridge',
      });
    } catch {
      setBridgeStatusMsg('Unable to reach MT5 EA bridge endpoint.');
    } finally {
      setSyncingId(null);
    }
  };

  const handleDownloadMql5 = (acc: MT5Account) => {
    const endpointUrl = `${window.location.origin}/api/mt5/ea/push`;
    const code = buildReadOnlyMql5EA(
      endpointUrl,
      acc.id,
      acc.bridgeToken ?? 'PROVISION_TOKEN_FIRST',
    );
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MyTradeMetrics_ReadOnly_${acc.id}.mq5`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#10B981] font-medium mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Read-Only Architecture · Master Passwords Never Requested</span>
          </div>
          <h2 className="text-lg font-bold text-[#F1F5F9] font-display">
            MT5 Broker Accounts & Statement Importer
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1 max-w-2xl">
            Manage multiple live, prop competition, demo, or backtesting accounts. Import MetaTrader 5 HTML Detailed Reports or CSV exports with automatic ticket deduplication, or configure the optional read-only MQL5 Expert Advisor bridge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => openImporter(accounts[0]?.id ?? '')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-[#F1F5F9] text-sm font-medium whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#3B82F6]" />
            <span>Import MT5 Report</span>
          </button>
          <button
            type="button"
            onClick={openCreateAccount}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Link MT5 Account</span>
          </button>
        </div>
      </section>

      {/* Accounts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        {accounts.length === 0 ? (
          <div className="col-span-full rounded-lg border border-dashed border-[#242D3D] bg-[#11161F] p-10 text-center">
            <p className="text-sm text-[#94A3B8] mb-4">
              No MT5 accounts linked. Add an account to track balances, import statements, or configure the read-only EA bridge.
            </p>
            <button
              type="button"
              onClick={openCreateAccount}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Link MT5 Account</span>
            </button>
          </div>
        ) : (
          accounts.map((acc) => {
            const accTrades = trades.filter((t) => t.accountId === acc.id);
            const accRecords = tradeRecords.filter((r) => r.accountId === acc.id);
            const accPsyAgg = aggregateScores(accRecords);
            const accPnl = accTrades.reduce((sum, t) => sum + t.netPnl, 0);
            const isInScope = selectedAccountIds.includes(acc.id);
            const isLive = acc.connectionStatus === 'Live Synced';
            const isBridgeReady = acc.connectionStatus === 'EA Bridge Ready';
            const isConfirmingDelete = confirmDeleteId === acc.id;

            return (
              <article
                key={acc.id}
                className={`rounded-lg border bg-[#11161F] p-5 flex flex-col justify-between transition-colors ${
                  isInScope ? 'border-[#3B82F6]/60' : 'border-[#242D3D]'
                }`}
              >
                <div>
                  {/* Account Header */}
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#1E2634]">
                    <div className="min-w-0">
                      <div className="text-xs text-[#94A3B8] truncate">
                        {acc.brokerName} · {acc.accountType} · {acc.leverage}
                      </div>
                      <h3 className="text-base font-bold text-[#F1F5F9] font-display truncate mt-0.5">
                        {acc.label}
                      </h3>
                      <div className="text-xs font-mono text-[#64748B] tabular-nums mt-0.5">
                        Acct {acc.accountNumberMasked} · {acc.currency}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAccount(acc)}
                        aria-label={`Edit ${acc.label}`}
                        className="p-1.5 text-[#64748B] hover:text-[#F1F5F9] rounded cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(isConfirmingDelete ? null : acc.id)
                        }
                        aria-label={`Delete ${acc.label}`}
                        className={`p-1.5 rounded cursor-pointer transition-colors ${
                          isConfirmingDelete
                            ? 'text-[#EF4444] bg-[#EF4444]/10'
                            : 'text-[#64748B] hover:text-[#EF4444]'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isConfirmingDelete && (
                    <div className="mt-3 p-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#F1F5F9]">
                        Delete account & {accTrades.length} trades?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteAccount(acc.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1 font-semibold rounded bg-[#EF4444] hover:bg-[#DC2626] text-white cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded bg-[#1E293B] text-[#CBD5E1] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                {/* Financials */}
                <div className="grid grid-cols-2 gap-4 py-4 border-b border-[#1E2634]">
                  <div>
                    <div className="text-xs text-[#64748B]">Current Balance</div>
                    <div className="text-lg font-mono font-bold text-[#F1F5F9] tabular-nums mt-0.5">
                      {formatCurrency(acc.currentBalance, false, acc.currency)}
                    </div>
                    <div className="text-[11px] font-mono text-[#64748B] tabular-nums mt-0.5">
                      Init {formatCurrency(acc.initialBalance, false, acc.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#64748B]">Equity · Trades</div>
                    <div className="text-lg font-mono font-bold text-[#F1F5F9] tabular-nums mt-0.5">
                      {formatCurrency(acc.equity, false, acc.currency)}
                    </div>
                    <div
                      className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                        accPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {formatCurrency(accPnl, true, acc.currency)} ({accTrades.length}T)
                    </div>
                  </div>
                </div>

                {/* Honest Connection & Provenance Status */}
                <div className="py-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Connection Mode</span>
                    <span
                      className={`font-semibold ${
                        isLive
                          ? 'text-[#10B981]'
                          : isBridgeReady
                          ? 'text-[#F59E0B]'
                          : 'text-[#CBD5E1]'
                      }`}
                    >
                      {acc.connectionStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Data Provenance</span>
                    <span className="text-[#CBD5E1]">{acc.dataSourceSummary}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Last Sync</span>
                    <span className="font-mono text-[#94A3B8] tabular-nums">
                      {acc.lastSyncAt
                        ? new Date(acc.lastSyncAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Never synced'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Psychology</span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="text-[#CBD5E1]">
                        {accRecords.length} assessed
                        {accPsyAgg.overall !== null
                          ? ` (${accPsyAgg.overall.toFixed(1)}/10)`
                          : ''}
                      </span>
                      {onOpenAccountPsychology && (
                        <button
                          type="button"
                          onClick={() => onOpenAccountPsychology(acc.id)}
                          className="font-sans text-[#3B82F6] hover:text-[#60A5FA] cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="pt-3 border-t border-[#1E2634] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSingleAccount(acc.id)}
                  className={`flex-1 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    isInScope && selectedAccountIds.length === 1
                      ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                      : 'bg-[#0A0D12] border-[#242D3D] text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  {isInScope && selectedAccountIds.length === 1
                    ? 'Active Scope'
                    : 'Focus Account'}
                </button>

                <button
                  type="button"
                  onClick={() => openImporter(acc.id)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-[#F1F5F9] whitespace-nowrap cursor-pointer"
                >
                  Import HTML/PDF
                </button>

                <button
                  type="button"
                  onClick={() => handleManualSync(acc)}
                  disabled={syncingId === acc.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-[#CBD5E1] whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingId === acc.id ? 'animate-spin' : ''}`}
                  />
                  <span>Sync</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBridgeAccount(acc);
                    setBridgeStatusMsg(null);
                  }}
                  title="Configure Read-Only MT5 Expert Advisor Bridge"
                  className="p-2 text-xs rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#3B82F6] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })
        )}
      </section>

      {/* Journal Add / Statement Integration Modal */}
      {accountModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F1F5F9] font-display">
                {editingAccount
                  ? 'Update Journal & Statement'
                  : 'Integrate Broker Statement into Journal'}
              </h3>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAccountForm}
              className="p-6 space-y-5 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Journal Name
                  </label>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Personal Account, FundedNext Competition..."
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Journal Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as MT5AccountType)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLabel(preset)}
                    className={`px-2.5 py-1 text-xs rounded border cursor-pointer ${
                      label === preset
                        ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#F1F5F9]'
                        : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {/* Broker HTML / PDF Statement Dropzone */}
              <div className="rounded-lg border border-dashed border-[#334155] bg-[#0A0D12] p-5 text-center space-y-3">
                <div className="text-sm font-medium text-[#F1F5F9]">
                  Upload Broker HTML or PDF Statement
                </div>
                <p className="text-xs text-[#94A3B8]">
                  Broker details, account balance, equity, closed trades, commissions, swaps, and deposits are extracted automatically from your statement.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {formParsing ? 'Parsing Statement...' : 'Select HTML or PDF File'}
                    </span>
                    <input
                      type="file"
                      accept=".html,.htm,.pdf,.csv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = '';
                        if (file) void handleFormStatementUpload(file);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleFormLoadSample}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-xs font-medium text-[#CBD5E1] cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-[#3B82F6]" />
                    <span>Test Demo HTML Report</span>
                  </button>
                </div>

                {formFileName && (
                  <div
                    className={`text-xs font-mono ${
                      formError ? 'text-[#EF4444]' : 'text-[#10B981]'
                    }`}
                  >
                    {formFileName} · {formParsedResult?.formatDetected ?? 'Validation Failed'}
                  </div>
                )}
              </div>

              {/* Optional Date Range Filter for Statement Integration */}
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Import From Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={formFromDate}
                    onChange={(e) => setFormFromDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Import To Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={formToDate}
                    onChange={(e) => setFormToDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
              </div>

              {formDateRangeError && (
                <div className="p-2.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-xs text-[#F59E0B]">
                  Import From Date cannot be after Import To Date.
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 flex items-start gap-2.5 text-xs text-[#FCA5A5]"
                >
                  <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-1">
                    <div className="font-semibold text-[#F1F5F9]">Statement Validation Failed</div>
                    <div>{formError}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setFormParsedResult(null);
                      setFormFileName('');
                    }}
                    className="text-[#CBD5E1] hover:text-white underline shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Extracted Statement Preview */}
              {formParsedResult && !formError && (
                <div className="space-y-3">
                  {formParsedResult.warnings.length > 0 && (
                    <div className="p-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-xs text-[#F59E0B]">
                      {formParsedResult.warnings.join(' ')}
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-xs">
                    <div>
                      <span className="text-[#64748B] block">Trades Detected</span>
                      <span className="font-mono text-sm font-bold text-[#10B981] tabular-nums">
                        {formParsedResult.trades.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block">Balance Ops</span>
                      <span className="font-mono text-sm font-bold text-[#F1F5F9] tabular-nums">
                        {formParsedResult.transactions.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block">Net Trades P&L</span>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          formParsedResult.trades.reduce((s, t) => s + t.netPnl, 0) >= 0
                            ? 'text-[#10B981]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(
                          formParsedResult.trades.reduce((s, t) => s + t.netPnl, 0),
                          true,
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block">Statement Balance</span>
                      <span className="font-mono text-sm font-bold text-[#F1F5F9] tabular-nums">
                        {formParsedResult.meta.balance !== undefined
                          ? formatCurrency(formParsedResult.meta.balance)
                          : 'Auto'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[#242D3D] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(formError) || formDateRangeError}
                  className="px-5 py-2 text-sm font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white cursor-pointer"
                >
                  {formParsedResult
                    ? 'Integrate Statement & Save Journal'
                    : editingAccount
                    ? 'Save Journal'
                    : 'Create Journal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MT5 HTML / PDF Statement Importer Modal */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="MT5 Statement Importer"
        >
          <div className="w-full max-w-4xl rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[#3B82F6]" />
                <h3 className="text-base font-bold text-[#F1F5F9] font-display">
                  Import MT5 HTML / Broker PDF Statement
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                aria-label="Close importer"
                className="p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[84vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Target Journal
                  </label>
                  <select
                    value={importAccountId}
                    onChange={(e) => setImportAccountId(e.target.value)}
                    disabled={accounts.length === 0}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  >
                    {accounts.length === 0 ? (
                      <option value="">No accounts linked</option>
                    ) : (
                      accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label} ({a.accountNumberMasked})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Filter From Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={importFromDate}
                    onChange={(e) => setImportFromDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Filter To Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={importToDate}
                    onChange={(e) => setImportToDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
              </div>

              {importDateRangeError && (
                <div className="p-2.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-xs text-[#F59E0B]">
                  Filter From Date cannot be after Filter To Date. Adjust the date range before importing.
                </div>
              )}

              {/* Upload Dropzone + Demo Test Trigger */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setImportDragging(true);
                }}
                onDragLeave={() => setImportDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setImportDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileUpload(file);
                }}
                className={`rounded-lg border border-dashed p-6 text-center space-y-3 transition-colors ${
                  importDragging
                    ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                    : 'border-[#334155] bg-[#0A0D12]'
                }`}
              >
                <p className="text-sm text-[#CBD5E1]">
                  Drag & drop or select an MT5{' '}
                  <span className="font-mono text-[#F1F5F9]">.html / .htm</span> report or{' '}
                  <span className="font-mono text-[#F1F5F9]">.pdf</span> broker statement
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{importParsing ? 'Validating & Parsing...' : 'Choose HTML or PDF File'}</span>
                    <input
                      type="file"
                      accept=".html,.htm,.pdf,.csv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = '';
                        if (file) void handleFileUpload(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSampleReport}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#3B82F6]/50 bg-[#171D28] hover:bg-[#1E293B] text-xs font-medium text-[#F1F5F9] cursor-pointer"
                  >
                    <FlaskConical className="w-4 h-4 text-[#3B82F6]" />
                    <span>Run Demo MT5 HTML Report</span>
                  </button>
                </div>
                {parsedFileName && (
                  <div
                    className={`text-xs font-mono ${
                      importError ? 'text-[#EF4444]' : 'text-[#10B981]'
                    }`}
                  >
                    File: {parsedFileName} ·{' '}
                    {parsedResult ? parsedResult.formatDetected : 'Parse Error'}
                  </div>
                )}
              </div>

              {/* Error Banner for Malformed HTML / Invalid Files */}
              {(importError || (parsedResult && parsedResult.errors.length > 0)) && (
                <div
                  role="alert"
                  className="p-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 space-y-2 text-xs"
                >
                  <div className="flex items-center gap-2 font-semibold text-[#F1F5F9]">
                    <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
                    <span>HTML Statement Validation Error</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-[#FCA5A5]">
                    {(parsedResult?.errors.length
                      ? parsedResult.errors
                      : [importError!]
                    ).map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Validation Checks Panel */}
              {parsedResult && parsedResult.validation.checks.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {parsedResult.validation.checks.map((chk) => (
                    <div
                      key={chk.label}
                      className={`p-3 rounded-lg border text-xs ${
                        chk.passed
                          ? 'border-[#10B981]/30 bg-[#10B981]/5'
                          : 'border-[#EF4444]/30 bg-[#EF4444]/5'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-[#F1F5F9]">
                        {chk.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                        )}
                        <span className="truncate">{chk.label}</span>
                      </div>
                      <div className="text-[11px] text-[#94A3B8] mt-1 truncate">
                        {chk.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Warnings Banner (e.g. skipped malformed rows) */}
              {parsedResult && parsedResult.warnings.length > 0 && (
                <div className="p-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 flex items-start gap-2.5 text-xs text-[#F59E0B]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>{parsedResult.warnings.join(' ')}</div>
                </div>
              )}

              {/* Trade Count, Account Metadata & Summary Preview */}
              {parsedResult &&
                importPreview &&
                parsedResult.errors.length === 0 && (
                  <div className="space-y-4">
                    {/* Account Meta Strip */}
                    {(parsedResult.meta.brokerName ||
                      parsedResult.meta.accountNumberMasked ||
                      parsedResult.meta.balance !== undefined) && (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-xs text-[#CBD5E1]">
                        <div className="flex flex-wrap items-center gap-4">
                          {parsedResult.meta.brokerName && (
                            <span>
                              Broker:{' '}
                              <strong className="text-[#F1F5F9]">
                                {parsedResult.meta.brokerName}
                              </strong>
                            </span>
                          )}
                          {parsedResult.meta.accountNumberMasked && (
                            <span className="font-mono">
                              Acct: {parsedResult.meta.accountNumberMasked}
                              {parsedResult.meta.currency ? ` (${parsedResult.meta.currency})` : ''}
                            </span>
                          )}
                          {parsedResult.meta.leverage && (
                            <span className="font-mono">
                              Lev: {parsedResult.meta.leverage}
                            </span>
                          )}
                        </div>
                        {parsedResult.meta.initialDeposit !== undefined && (
                          <span className="font-mono text-[#94A3B8]">
                            Initial Deposit:{' '}
                            {formatCurrency(
                              parsedResult.meta.initialDeposit,
                              false,
                              parsedResult.meta.currency ?? 'USD',
                            )}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Primary Import Summary Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 p-4 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-xs">
                      <div>
                        <span className="text-[#64748B] block">New Trades</span>
                        <span className="text-base font-mono font-bold text-[#10B981] tabular-nums">
                          {importPreview.uniqueTrades.length}
                        </span>
                        <span className="text-[11px] text-[#64748B] block">
                          of {importPreview.totalParsedTrades} parsed
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Duplicates Skipped</span>
                        <span className="text-base font-mono font-bold text-[#F59E0B] tabular-nums">
                          {importPreview.duplicateTrades + importPreview.duplicateTx}
                        </span>
                        <span className="text-[11px] text-[#64748B] block">
                          ticket matched
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Win / Loss</span>
                        <span className="text-base font-mono font-bold text-[#F1F5F9] tabular-nums">
                          {importPreview.wins}W / {importPreview.losses}L
                        </span>
                        <span className="text-[11px] text-[#64748B] font-mono tabular-nums block">
                          {importPreview.winRate.toFixed(1)}% WR
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Fees & Swap</span>
                        <span className="text-base font-mono font-bold text-[#F1F5F9] tabular-nums">
                          {formatCurrency(importPreview.totalFees)}
                        </span>
                        <span className="text-[11px] text-[#64748B] block">
                          {importPreview.uniqueTx.length} balance ops
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Preview Net P&L</span>
                        <span
                          className={`text-base font-mono font-bold tabular-nums ${
                            importPreview.totalNet >= 0
                              ? 'text-[#10B981]'
                              : 'text-[#EF4444]'
                          }`}
                        >
                          {formatCurrency(importPreview.totalNet, true)}
                        </span>
                        <span className="text-[11px] text-[#64748B] font-mono tabular-nums block">
                          Gross {formatCurrency(importPreview.totalGross, true)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Statement Balance</span>
                        <span className="text-base font-mono font-bold text-[#F1F5F9] tabular-nums">
                          {parsedResult.meta.balance !== undefined
                            ? formatCurrency(parsedResult.meta.balance)
                            : '—'}
                        </span>
                        <span className="text-[11px] text-[#64748B] font-mono tabular-nums block">
                          {parsedResult.meta.equity !== undefined
                            ? `Eq ${formatCurrency(parsedResult.meta.equity)}`
                            : 'Equity auto'}
                        </span>
                      </div>
                    </div>

                    {importPreview.uniqueTrades.length === 0 &&
                      importPreview.uniqueTx.length === 0 &&
                      (importPreview.duplicateTrades > 0 ||
                        importPreview.duplicateTx > 0) && (
                        <div className="p-3 rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/10 text-xs text-[#CBD5E1]">
                          All {importPreview.duplicateTrades} trades and{' '}
                          {importPreview.duplicateTx} balance operations in this report already
                          exist in the selected journal (matched by broker ticket ID). No
                          duplicate records will be added.
                        </div>
                      )}

                    {parsedResult.meta.balance !== undefined && (
                      <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={updateBalanceFromMeta}
                          onChange={(e) => setUpdateBalanceFromMeta(e.target.checked)}
                          className="accent-[#3B82F6] w-4 h-4 rounded"
                        />
                        <span>
                          Update account balance & equity from statement header (
                          {formatCurrency(parsedResult.meta.balance)})
                        </span>
                      </label>
                    )}

                    {/* Import Preview Table before Saving */}
                    {importPreview.previewTrades.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                          <span className="font-medium text-[#CBD5E1]">
                            Import Preview ({importPreview.previewTrades.length} trades)
                          </span>
                          {importPreview.previewTrades.length > 15 && (
                            <span>Showing first 15 rows</span>
                          )}
                        </div>
                        <div className="overflow-x-auto rounded-lg border border-[#242D3D]">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-[#242D3D] bg-[#151B26] text-[#94A3B8]">
                                <th className="py-2 px-3">Status</th>
                                <th className="py-2 px-3">Ticket</th>
                                <th className="py-2 px-3">Close Time</th>
                                <th className="py-2 px-3">Symbol</th>
                                <th className="py-2 px-3">Side</th>
                                <th className="py-2 px-3 text-right">Vol</th>
                                <th className="py-2 px-3 text-right">Entry → Exit</th>
                                <th className="py-2 px-3 text-right">Comm/Swap</th>
                                <th className="py-2 px-3 text-right">Net P&L</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1D2432]">
                              {importPreview.previewTrades
                                .slice(0, 15)
                                .map(({ trade: t, isDuplicate }) => (
                                  <tr
                                    key={t.id}
                                    className={isDuplicate ? 'opacity-50 bg-[#0A0D12]' : ''}
                                  >
                                    <td className="py-2 px-3 font-mono text-[11px] font-semibold">
                                      {isDuplicate ? (
                                        <span className="text-[#F59E0B]">DUPLICATE</span>
                                      ) : (
                                        <span className="text-[#10B981]">NEW</span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-[#94A3B8]">
                                      #{t.ticketId}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-[#CBD5E1] whitespace-nowrap">
                                      {t.date} {t.time}
                                    </td>
                                    <td className="py-2 px-3 font-semibold text-[#F1F5F9]">
                                      {t.symbol}
                                    </td>
                                    <td
                                      className={`py-2 px-3 font-medium ${
                                        t.side === 'Long'
                                          ? 'text-[#10B981]'
                                          : 'text-[#EF4444]'
                                      }`}
                                    >
                                      {t.side}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-[#CBD5E1] tabular-nums">
                                      {t.quantity}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-[#94A3B8] tabular-nums whitespace-nowrap">
                                      {t.entryPrice} → {t.exitPrice}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-[#94A3B8] tabular-nums">
                                      {formatCurrency(t.fees)}
                                    </td>
                                    <td
                                      className={`py-2 px-3 text-right font-mono font-semibold tabular-nums ${
                                        t.netPnl >= 0
                                          ? 'text-[#10B981]'
                                          : 'text-[#EF4444]'
                                      }`}
                                    >
                                      {formatCurrency(t.netPnl, true)}
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Balance Operations Preview */}
                    {importPreview.uniqueTx.length > 0 && (
                      <div className="p-3 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-xs space-y-1.5">
                        <div className="font-medium text-[#CBD5E1]">
                          New Balance Operations ({importPreview.uniqueTx.length})
                        </div>
                        {importPreview.uniqueTx.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between font-mono text-[#94A3B8]"
                          >
                            <span>
                              #{tx.ticketId} · {tx.date} {tx.time} · {tx.type} ({tx.comment})
                            </span>
                            <span
                              className={
                                tx.amount >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                              }
                            >
                              {formatCurrency(tx.amount, true)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              <div className="pt-3 border-t border-[#242D3D] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    Boolean(importError) ||
                    importDateRangeError ||
                    !parsedResult ||
                    parsedResult.errors.length > 0 ||
                    !importPreview ||
                    (importPreview.uniqueTrades.length === 0 &&
                      importPreview.uniqueTx.length === 0)
                  }
                  onClick={handleConfirmImport}
                  className="px-5 py-2 text-sm font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white cursor-pointer"
                >
                  Import {importPreview?.uniqueTrades.length ?? 0} Verified Trades
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Read-Only EA Bridge Setup Modal */}
      {bridgeAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F1F5F9] font-display">
                Read-Only MT5 Expert Advisor Bridge · {bridgeAccount.label}
              </h3>
              <button
                type="button"
                onClick={() => setBridgeAccount(null)}
                className="p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                This optional read-only bridge pushes closed MT5 deal history and account equity from your local MetaTrader 5 terminal to MyTradeMetrics without ever exposing or storing your broker master password.
              </p>

              <div className="p-3.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Bridge Endpoint URL</span>
                  <span className="font-mono text-[#CBD5E1] truncate max-w-[300px]">
                    {window.location.origin}/api/mt5/ea/push
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B]">Read-Only Bearer Token</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[#F1F5F9]">
                      {bridgeAccount.bridgeToken
                        ? `${bridgeAccount.bridgeToken.slice(0, 12)}••••`
                        : 'Not provisioned'}
                    </span>
                    {bridgeAccount.bridgeToken && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(bridgeAccount.bridgeToken!);
                          setCopiedToken(true);
                          window.setTimeout(() => setCopiedToken(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#242D3D] text-[#CBD5E1] hover:text-white cursor-pointer"
                      >
                        {copiedToken ? (
                          <CheckCircle2 className="w-3 h-3 text-[#10B981]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedToken ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {!billingToken && (
                <div className="p-3.5 rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/10 space-y-2.5 text-xs">
                  <div className="font-semibold text-[#93C5FD]">
                    Authentication Required for Bridge Token Provisioning
                  </div>
                  <p className="text-[#CBD5E1] leading-relaxed">
                    Sign in to your MyTradeMetrics account (or open a Sandbox session) to bind this MT5 bridge account to your session before generating a token.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {onStartDemoSession && (
                      <button
                        type="button"
                        onClick={() => void onStartDemoSession()}
                        className="px-3 py-1.5 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white font-medium cursor-pointer"
                      >
                        Start Sandbox Session
                      </button>
                    )}
                    {onOpenBillingAuth && (
                      <button
                        type="button"
                        onClick={() => {
                          setBridgeAccount(null);
                          onOpenBillingAuth();
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-[#F1F5F9] font-medium cursor-pointer"
                      >
                        Sign In / Register
                      </button>
                    )}
                  </div>
                </div>
              )}

              {billingToken && billingUser && (
                <div className="text-[11px] text-[#64748B]">
                  Authenticated owner: <span className="font-mono text-[#CBD5E1]">{billingUser.email}</span>
                </div>
              )}

              {bridgeStatusMsg && (
                <div className="p-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-xs text-[#F1F5F9] leading-relaxed">
                  {bridgeStatusMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={!billingToken}
                  onClick={() => void handleProvisionBridgeToken(bridgeAccount)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-medium cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {bridgeAccount.bridgeToken
                      ? 'Regenerate Bridge Token'
                      : 'Provision Bridge Token'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadMql5(bridgeAccount)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-[#F1F5F9] text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Read-Only .mq5 Script</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
