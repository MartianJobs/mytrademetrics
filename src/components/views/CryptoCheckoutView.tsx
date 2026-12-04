import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Hourglass,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  PaymentOrder,
  PaymentPolicy,
  PaymentStatus,
  SubscriptionPlan,
  UserSubscription,
} from '../../types/billing';
import { SandboxAction } from '../../utils/billingClient';
import { DepositAddressCard } from '../billing/DepositAddressCard';

interface CryptoCheckoutViewProps {
  order: PaymentOrder | null;
  plan: SubscriptionPlan | null;
  subscription: UserSubscription | null;
  paymentPolicy: PaymentPolicy;
  onRefreshOrder: (orderId: string) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
  onSimulateSandbox: (orderId: string, action: SandboxAction) => Promise<void>;
  onReturnToPricing: () => void;
  onGoToSubscriptionDashboard: () => void;
  onToast: (message: string) => void;
}

const STATUS_META: Record<
  PaymentStatus,
  {
    colorClass: string;
    bgClass: string;
    borderClass: string;
    icon: React.ComponentType<{ className?: string }>;
    explanation: string;
  }
> = {
  'Awaiting Payment': {
    colorClass: 'text-[#60A5FA]',
    bgClass: 'bg-[#3B82F6]/10',
    borderClass: 'border-[#3B82F6]/30',
    icon: Clock,
    explanation:
      'Sandbox checkout order created. Click "Confirm Subscription" to simulate a verified payment or test a failed/expired sandbox state below.',
  },
  'Payment Pending': {
    colorClass: 'text-[#F59E0B]',
    bgClass: 'bg-[#F59E0B]/10',
    borderClass: 'border-[#F59E0B]/30',
    icon: Hourglass,
    explanation:
      'Simulated sandbox transfer submitted and awaiting confirmation.',
  },
  'Payment Confirmed': {
    colorClass: 'text-[#10B981]',
    bgClass: 'bg-[#10B981]/10',
    borderClass: 'border-[#10B981]/30',
    icon: CheckCircle2,
    explanation:
      'Sandbox transaction verified on the server. Subscription activated in sandbox mode.',
  },
  'Payment Failed': {
    colorClass: 'text-[#EF4444]',
    bgClass: 'bg-[#EF4444]/10',
    borderClass: 'border-[#EF4444]/30',
    icon: XCircle,
    explanation:
      'Simulated sandbox payment failed. No subscription change applied. Return to Plans & Pricing to generate a new checkout order.',
  },
  'Payment Expired': {
    colorClass: 'text-[#F59E0B]',
    bgClass: 'bg-[#F59E0B]/10',
    borderClass: 'border-[#F59E0B]/30',
    icon: AlertTriangle,
    explanation:
      'The 30-minute sandbox payment window elapsed before confirmation. Generate a new checkout order to retry.',
  },
  'Payment Cancelled': {
    colorClass: 'text-[#94A3B8]',
    bgClass: 'bg-[#1E293B]/60',
    borderClass: 'border-[#334155]',
    icon: Ban,
    explanation:
      'This sandbox checkout order was cancelled. No subscription change was applied.',
  },
  'Subscription Active': {
    colorClass: 'text-[#10B981]',
    bgClass: 'bg-[#10B981]/10',
    borderClass: 'border-[#10B981]/35',
    icon: ShieldCheck,
    explanation:
      'Simulated sandbox transaction verified on the server. Your subscription status is now Active (Sandbox).',
  },
};

function formatCountdown(expiresAtIso: string): string {
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (diffMs <= 0) return '00:00 (Expired)';
  const totalSec = Math.floor(diffMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CryptoCheckoutView: React.FC<CryptoCheckoutViewProps> = ({
  order,
  plan,
  subscription,
  paymentPolicy,
  onRefreshOrder,
  onCancelOrder,
  onSimulateSandbox,
  onReturnToPricing,
  onGoToSubscriptionDashboard,
  onToast,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [countdown, setCountdown] = useState<string>(() =>
    order ? formatCountdown(order.expiresAt) : '00:00',
  );
  const autoExpiredOrderIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!order) return;
    const nextCountdown = formatCountdown(order.expiresAt);
    setCountdown(nextCountdown);

    const isOpenOrder =
      order.status === 'Awaiting Payment' || order.status === 'Payment Pending';

    if (
      isOpenOrder &&
      nextCountdown === '00:00 (Expired)' &&
      autoExpiredOrderIdRef.current !== order.id
    ) {
      autoExpiredOrderIdRef.current = order.id;
      void onRefreshOrder(order.id).catch(() => {});
    }

    const timer = window.setInterval(() => {
      const val = formatCountdown(order.expiresAt);
      setCountdown(val);
      if (
        isOpenOrder &&
        val === '00:00 (Expired)' &&
        autoExpiredOrderIdRef.current !== order.id
      ) {
        autoExpiredOrderIdRef.current = order.id;
        void onRefreshOrder(order.id).catch(() => {});
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [order, onRefreshOrder]);

  if (!order) {
    return (
      <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-8 text-center space-y-4">
        <h1 className="text-lg font-semibold text-[#F1F5F9] font-display">
          No Active MyTradeMetrics Checkout Order
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8] max-w-md mx-auto">
          Select any MyTradeMetrics plan on the Plans &amp; Pricing page to open a
          sandbox checkout session.
        </p>
        <button
          type="button"
          onClick={onReturnToPricing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Plans &amp; Pricing</span>
        </button>
      </div>
    );
  }

  const statusInfo = STATUS_META[order.status];
  const StatusIcon = statusInfo.icon;
  const isSuccess =
    order.status === 'Subscription Active' || order.status === 'Payment Confirmed';
  const isExpiredByClock = countdown === '00:00 (Expired)';
  const isFinalized =
    isSuccess ||
    order.status === 'Payment Cancelled' ||
    order.status === 'Payment Expired' ||
    order.status === 'Payment Failed' ||
    isExpiredByClock;

  const handleCopyOrderRef = async () => {
    try {
      await navigator.clipboard?.writeText(order.id);
      setCopiedRef(true);
      onToast(`Order reference ${order.id} copied.`);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      onToast(`Order reference: ${order.id}`);
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>, withBriefProcessingDelay = false) => {
    setActionError(null);
    setBusyAction(key);
    try {
      if (withBriefProcessingDelay) {
        await new Promise((resolve) => window.setTimeout(resolve, 450));
      }
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operation failed.');
      if (key !== 'refresh') {
        void onRefreshOrder(order.id).catch(() => {});
      }
    } finally {
      setBusyAction(null);
    }
  };

  // Dedicated Sandbox Checkout Success Page
  if (isSuccess) {
    return (
      <div className="space-y-6 pb-10">
        <div
          role="note"
          className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2.5 text-[#FCD34D] font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{paymentPolicy.sandboxNotice}</span>
          </div>
          <span className="text-[#CBD5E1]">
            Sandbox test transaction only · Not a real payment or blockchain settlement
          </span>
        </div>

        <section
          aria-label="Sandbox Subscription Success"
          className="rounded-xl border border-[#10B981]/40 bg-[#11161F] p-6 sm:p-8 max-w-3xl mx-auto space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-[#1E2634]">
            <div className="w-12 h-12 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-[#10B981]" />
            </div>
            <div>
              <div className="text-xs font-mono text-[#10B981] font-semibold uppercase tracking-wide">
                Simulated Sandbox Payment Confirmed
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#F1F5F9] font-display mt-0.5">
                Subscription Activated (Sandbox Mode)
              </h1>
              <p className="text-xs text-[#94A3B8] mt-1">
                Your server-verified MyTradeMetrics test subscription is now saved and active.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="rounded-lg border border-[#1E2634] bg-[#0A0D12] p-3.5">
              <div className="text-[#64748B]">Selected Plan</div>
              <div className="text-sm font-bold text-[#F1F5F9] mt-1 font-display">
                {plan?.name ?? order.planId.toUpperCase()}
              </div>
            </div>

            <div className="rounded-lg border border-[#1E2634] bg-[#0A0D12] p-3.5">
              <div className="text-[#64748B]">Billing Period</div>
              <div className="text-sm font-semibold text-[#F1F5F9] capitalize mt-1">
                {order.billingPeriod}
              </div>
            </div>

            <div className="rounded-lg border border-[#1E2634] bg-[#0A0D12] p-3.5">
              <div className="text-[#64748B]">Subscription Price</div>
              <div className="text-sm font-mono font-bold text-[#F1F5F9] tabular-nums mt-1">
                ${order.usdAmount.toFixed(2)} USD
              </div>
            </div>

            <div className="rounded-lg border border-[#1E2634] bg-[#0A0D12] p-3.5">
              <div className="text-[#64748B]">Subscription Status</div>
              <div className="text-sm font-semibold text-[#10B981] mt-1">
                {subscription?.status ?? 'Active (Sandbox)'}
              </div>
            </div>

            <div className="rounded-lg border border-[#1E2634] bg-[#0A0D12] p-3.5">
              <div className="text-[#64748B]">Sandbox Transaction Reference</div>
              <div className="text-xs font-mono text-[#CBD5E1] mt-1 break-all">
                {order.sandboxReference ?? order.id}
              </div>
            </div>

            <div className="rounded-lg border border-[#1E2634] bg-[#0A0D12] p-3.5">
              <div className="text-[#64748B]">Order ID</div>
              <div className="text-xs font-mono text-[#CBD5E1] mt-1 break-all">
                {order.id}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#242D3D] bg-[#0D1219] px-4 py-3 text-xs text-[#94A3B8] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
            <span>
              Sandbox Mode Notice: This confirmation reflects a simulated test transaction saved
              to the application database. No real funds were charged and no live blockchain
              transfer took place. You can change or cancel this test subscription anytime.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToSubscriptionDashboard}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Manage Subscription</span>
            </button>

            <button
              type="button"
              onClick={onReturnToPricing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-semibold text-[#CBD5E1] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Change Plan</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Persistent Sandbox Mode Banner */}
      <div
        role="note"
        className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2.5 text-[#FCD34D] font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{paymentPolicy.sandboxNotice}</span>
        </div>
        <span className="text-[#CBD5E1]">
          Sandbox mode only · Simulated test transactions do not process real funds
        </span>
      </div>

      {/* Top Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={onReturnToPricing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242D3D] bg-[#11161F] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Plans &amp; Pricing</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('refresh', () => onRefreshOrder(order.id))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242D3D] bg-[#11161F] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
            <span>Sync Status</span>
          </button>
        </div>
      </div>

      {busyAction !== null && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/10 px-4 py-3 flex items-center gap-3 text-xs text-[#93C5FD]"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>
            Processing sandbox checkout request on server… Validating plan price and updating
            subscription status.
          </span>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
          {actionError}
        </div>
      )}

      {/* Main Checkout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Payment Status + Checkout Actions + Sandbox Simulator */}
        <div className="lg:col-span-7 space-y-5">
          {/* Payment Status Card */}
          <section
            aria-label="Payment Status"
            className={`rounded-lg border p-5 space-y-3 ${statusInfo.borderClass} ${statusInfo.bgClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <StatusIcon className={`w-5 h-5 ${statusInfo.colorClass}`} />
                <div>
                  <div className="text-[11px] text-[#94A3B8]">Payment Status</div>
                  <div className={`text-base font-bold font-display ${statusInfo.colorClass}`}>
                    {order.status}
                  </div>
                </div>
              </div>

              {order.sandboxReference && (
                <div className="text-right">
                  <div className="text-[11px] text-[#94A3B8]">Sandbox Reference</div>
                  <div className="text-xs font-mono text-[#F1F5F9] tabular-nums">
                    {order.sandboxReference}
                  </div>
                </div>
              )}
            </div>

            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              {order.statusReason || statusInfo.explanation}
            </p>

            {(order.status === 'Payment Failed' ||
              order.status === 'Payment Expired' ||
              order.status === 'Payment Cancelled') && (
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onReturnToPricing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Select Plan &amp; Create New Order</span>
                </button>
              </div>
            )}
          </section>

          {/* Primary Sandbox Checkout Controls */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Sandbox Checkout Actions
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Confirm to simulate a verified sandbox payment and activate{' '}
                <span className="text-[#F1F5F9] font-medium">
                  {plan?.name ?? order.planId} ({order.billingPeriod})
                </span>
                , or cancel this checkout order.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyAction !== null || isFinalized}
                onClick={() =>
                  runAction(
                    'confirm',
                    () => onSimulateSandbox(order.id, 'confirm'),
                    true,
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 disabled:cursor-not-allowed text-[#052E16] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
              >
                {busyAction === 'confirm' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {busyAction === 'confirm'
                    ? 'Confirming Sandbox Subscription...'
                    : 'Confirm Subscription'}
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null || isFinalized}
                onClick={() => runAction('cancel', () => onCancelOrder(order.id))}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#EF4444]/40 bg-[#0A0D12] hover:bg-[#EF4444]/10 disabled:opacity-45 disabled:cursor-not-allowed text-[#FCA5A5] text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{busyAction === 'cancel' ? 'Cancelling...' : 'Cancel'}</span>
              </button>
            </div>

            {/* Secondary Sandbox Outcome Simulation Controls */}
            <div className="pt-3 border-t border-[#1E2634] space-y-2">
              <div className="text-[11px] font-medium text-[#94A3B8]">
                Test Additional Sandbox Transaction Outcomes (Server-Validated)
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {
                      action: 'pending',
                      label: 'Simulate Pending Payment',
                      style:
                        'border-[#F59E0B]/35 text-[#FCD34D] hover:bg-[#F59E0B]/10',
                    },
                    {
                      action: 'fail',
                      label: 'Simulate Failed Transaction',
                      style:
                        'border-[#EF4444]/35 text-[#FCA5A5] hover:bg-[#EF4444]/10',
                    },
                    {
                      action: 'expire',
                      label: 'Simulate Expired Order',
                      style:
                        'border-[#F59E0B]/35 text-[#FDBA74] hover:bg-[#F59E0B]/10',
                    },
                  ] as { action: SandboxAction; label: string; style: string }[]
                ).map((btn) => (
                  <button
                    key={btn.action}
                    type="button"
                    disabled={busyAction !== null || isFinalized}
                    onClick={() =>
                      runAction(
                        btn.action,
                        () => onSimulateSandbox(order.id, btn.action),
                        true,
                      )
                    }
                    className={`px-3 py-1.5 rounded-md border bg-[#0A0D12] text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors ${btn.style}`}
                  >
                    {busyAction === btn.action ? 'Processing...' : btn.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Sandbox Deposit Reference Card (clearly labeled test-only) */}
          <DepositAddressCard
            depositAddressLabel={order.depositAddressLabel}
            depositAddressPlaceholder={order.depositAddressPlaceholder}
            networkLabel={order.paymentMethodLabel}
            onCopied={onToast}
          />
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
          <div className="pb-3 border-b border-[#1E2634]">
            <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
              Order Summary
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Server-validated USD subscription pricing · Sandbox Mode
            </p>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">Selected Plan</dt>
              <dd className="font-semibold text-[#F1F5F9]">
                {plan?.name ?? order.planId.toUpperCase()}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">Billing Period</dt>
              <dd className="font-medium text-[#CBD5E1] capitalize">
                {order.billingPeriod}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">Subscription Price</dt>
              <dd className="font-mono font-bold text-[#F1F5F9] tabular-nums">
                ${order.usdAmount.toFixed(2)} USD
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">USDT Reference (Sandbox)</dt>
              <dd className="font-mono font-semibold text-[#10B981] tabular-nums">
                {order.usdtAmount.toFixed(2)} USDT
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E2634]">
              <dt className="text-[#94A3B8]">Settlement Mode</dt>
              <dd className="font-medium text-[#F59E0B] text-right">
                Sandbox Test Only
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">Order Reference</dt>
              <dd className="flex items-center gap-1.5">
                <span className="font-mono text-[#F1F5F9] tabular-nums">{order.id}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyOrderRef()}
                  className="p-1 rounded text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                  aria-label="Copy order reference"
                >
                  {copiedRef ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">Window Expiration</dt>
              <dd className="font-mono text-[#F59E0B] tabular-nums">{countdown}</dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#94A3B8]">Payment Status</dt>
              <dd className={`font-semibold ${statusInfo.colorClass}`}>{order.status}</dd>
            </div>
          </dl>

          {plan && plan.highlights.length > 0 && (
            <div className="pt-3 border-t border-[#1E2634] space-y-2">
              <div className="text-[11px] font-medium text-[#94A3B8]">
                Included in {plan.name}
              </div>
              <ul className="space-y-1.5 text-[11px] text-[#CBD5E1]">
                {plan.highlights.slice(0, 4).map((h) => (
                  <li key={h} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
