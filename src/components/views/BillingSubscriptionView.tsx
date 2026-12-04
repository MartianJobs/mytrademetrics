import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Calendar,
  CheckCircle2,
  CreditCard,
  Eye,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  BillingSessionUser,
  EntitlementCheckResponse,
  PaymentOrder,
  PaymentPolicy,
  PlanEntitlements,
  PlanId,
  SubscriptionPlan,
  SubscriptionStatus,
  UserSubscription,
} from '../../types/billing';
import { BillingSessionBar } from '../billing/BillingSessionBar';

interface BillingSubscriptionViewProps {
  plans: SubscriptionPlan[];
  paymentPolicy: PaymentPolicy;
  user: BillingSessionUser | null;
  subscription: UserSubscription | null;
  effectivePlanId: PlanId;
  activePlan: SubscriptionPlan;
  entitlements: PlanEntitlements;
  orders: PaymentOrder[];
  currentAccountCount: number;
  currentPsychologyCount: number;
  loadingAuth: boolean;
  onStartDemoSession: () => Promise<void>;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string, displayName: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onCancelSubscription: () => Promise<void>;
  onDowngradeToFree: () => Promise<void>;
  onOpenPricing: () => void;
  onInspectOrderInCheckout: (order: PaymentOrder) => void;
  onCheckEntitlement: (payload: {
    feature?: string;
    requestedAccounts?: number;
    requestedPsychologyEntries?: number;
  }) => Promise<EntitlementCheckResponse>;
}

function subscriptionBadgeTone(status: SubscriptionStatus): string {
  switch (status) {
    case 'Active':
    case 'Active (Sandbox)':
      return 'text-[#10B981]';
    case 'Trial':
      return 'text-[#60A5FA]';
    case 'Pending':
      return 'text-[#F59E0B]';
    case 'Expired':
    case 'Cancelled':
      return 'text-[#EF4444]';
    default:
      return 'text-[#94A3B8]';
  }
}

function orderStatusTone(status: PaymentOrder['status']): string {
  switch (status) {
    case 'Subscription Active':
    case 'Payment Confirmed':
      return 'text-[#10B981]';
    case 'Awaiting Payment':
      return 'text-[#60A5FA]';
    case 'Payment Pending':
    case 'Payment Expired':
      return 'text-[#F59E0B]';
    case 'Payment Failed':
      return 'text-[#EF4444]';
    default:
      return 'text-[#94A3B8]';
  }
}

export const BillingSubscriptionView: React.FC<BillingSubscriptionViewProps> = ({
  paymentPolicy,
  user,
  subscription,
  effectivePlanId,
  activePlan,
  entitlements,
  orders,
  currentAccountCount,
  currentPsychologyCount,
  loadingAuth,
  onStartDemoSession,
  onLogin,
  onRegister,
  onLogout,
  onCancelSubscription,
  onDowngradeToFree,
  onOpenPricing,
  onInspectOrderInCheckout,
  onCheckEntitlement,
}) => {
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entitlementCheckResult, setEntitlementCheckResult] =
    useState<EntitlementCheckResponse | null>(null);

  const subStatus: SubscriptionStatus = subscription?.status ?? 'Free';
  const canCancelPaid =
    Boolean(user) &&
    subscription !== null &&
    subscription.planId !== 'free' &&
    (subscription.status === 'Active' ||
      subscription.status === 'Active (Sandbox)' ||
      subscription.status === 'Trial' ||
      subscription.status === 'Pending');

  const handleConfirmCancel = async () => {
    setError(null);
    setBusy(true);
    try {
      await onCancelSubscription();
      setConfirmCancelOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel subscription.');
    } finally {
      setBusy(false);
    }
  };

  const handleDowngrade = async () => {
    setError(null);
    setBusy(true);
    try {
      await onDowngradeToFree();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to downgrade.');
    } finally {
      setBusy(false);
    }
  };

  const runLiveQuotaCheck = async (
    payload: Parameters<typeof onCheckEntitlement>[0],
  ) => {
    setError(null);
    try {
      const res = await onCheckEntitlement(payload);
      setEntitlementCheckResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Entitlement check failed.');
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <BillingSessionBar
        user={user}
        activePlanId={effectivePlanId}
        subscriptionStatus={subscription?.status}
        loading={loadingAuth}
        onStartDemoSession={onStartDemoSession}
        onLogin={onLogin}
        onRegister={onRegister}
        onLogout={onLogout}
      />

      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F1F5F9] font-display tracking-tight">
            MyTradeMetrics Billing &amp; Subscription
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            Manage your MyTradeMetrics plan status, server-enforced entitlements, and USDT (BEP-20) payment history.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono text-[#F59E0B] mr-2">
            {paymentPolicy.sandboxNotice}
          </span>
          <button
            type="button"
            onClick={onOpenPricing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Compare &amp; Upgrade Plans</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Current Subscription Summary Card */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#1E2634]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span>Current Plan</span>
              <span className="text-[#475569]">·</span>
              <span className={`font-semibold ${subscriptionBadgeTone(subStatus)}`}>
                Status: {subStatus}
              </span>
            </div>
            <div className="text-2xl font-bold text-[#F1F5F9] font-display flex items-baseline gap-2.5">
              <span>{activePlan.name}</span>
              <span className="text-xs font-mono font-normal text-[#94A3B8] tabular-nums">
                {subscription?.billingPeriod === 'annual'
                  ? `$${activePlan.annualUsd.toFixed(2)} USD / year`
                  : `$${activePlan.monthlyUsd.toFixed(2)} USD / month`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPricing}
              className="px-3.5 py-2 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
            >
              Change Plan / Period
            </button>

            {user &&
              subscription !== null &&
              (subscription.planId !== 'free' || subscription.status !== 'Free') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDowngrade()}
                className="px-3.5 py-2 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                Downgrade to Free
              </button>
            )}

            {canCancelPaid && !confirmCancelOpen && (
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#EF4444]/35 text-xs font-medium text-[#FCA5A5] hover:bg-[#EF4444]/10 cursor-pointer whitespace-nowrap"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Cancel Subscription</span>
              </button>
            )}
          </div>
        </div>

        {confirmCancelOpen && (
          <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2 text-[#FCA5A5]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Confirm cancelling your {activePlan.name} subscription? Paid entitlements will
                immediately revert to Free on the server.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmCancel()}
                className="px-3 py-1.5 rounded bg-[#EF4444] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                {busy ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="px-3 py-1.5 rounded border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] cursor-pointer whitespace-nowrap"
              >
                Keep Plan
              </button>
            </div>
          </div>
        )}

        {/* Subscription Key Metadata Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          <div>
            <span className="text-[#64748B] block">Billing Period</span>
            <span className="font-medium text-[#F1F5F9] capitalize mt-1 inline-block">
              {subscription?.billingPeriod ?? 'monthly'}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Start Date</span>
            <span className="font-mono text-[#CBD5E1] tabular-nums mt-1 inline-block">
              {subscription?.startedAt ? subscription.startedAt.slice(0, 10) : '—'}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Expiration Date</span>
            <span className="font-mono text-[#CBD5E1] tabular-nums mt-1 inline-block">
              {subscription?.expiresAt ? subscription.expiresAt.slice(0, 10) : 'No expiration'}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Payment Method</span>
            <span className="text-[#CBD5E1] mt-1 inline-block">
              {paymentPolicy.paymentMethodLabel}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Account Limit</span>
            <span className="font-mono text-[#F1F5F9] tabular-nums mt-1 inline-block">
              {currentAccountCount} / {entitlements.maxAccounts} accounts
            </span>
          </div>
        </div>
      </section>

      {/* Server-Enforced Entitlement Verification Panel */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9] font-display flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#3B82F6]" />
              <span>Backend Entitlement Enforcement</span>
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Workspace limits are verified server-side against your active subscription ({effectivePlanId.toUpperCase()}).
            </p>
          </div>
          {!user && (
            <span className="text-[11px] text-[#64748B]">
              Start a session above to run live server quota checks
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-[#1E2634] bg-[#0D1219] p-3.5 space-y-2">
            <div className="text-[#94A3B8]">Trading Account Quota</div>
            <div className="font-mono text-base font-bold text-[#F1F5F9] tabular-nums">
              {currentAccountCount} / {entitlements.maxAccounts} used
            </div>
            {user && (
              <button
                type="button"
                onClick={() =>
                  void runLiveQuotaCheck({ requestedAccounts: currentAccountCount + 1 })
                }
                className="text-[11px] text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                Verify adding +1 account on server
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[#1E2634] bg-[#0D1219] p-3.5 space-y-2">
            <div className="text-[#94A3B8]">Psychology Entry Limit</div>
            <div className="font-mono text-base font-bold text-[#F1F5F9] tabular-nums">
              {currentPsychologyCount} /{' '}
              {entitlements.maxPsychologyEntries === null
                ? 'Unlimited'
                : entitlements.maxPsychologyEntries}
            </div>
            {user && (
              <button
                type="button"
                onClick={() =>
                  void runLiveQuotaCheck({
                    requestedPsychologyEntries: currentPsychologyCount + 1,
                  })
                }
                className="text-[11px] text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                Verify psychology quota on server
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[#1E2634] bg-[#0D1219] p-3.5 space-y-2">
            <div className="text-[#94A3B8]">PDF &amp; Excel Reporting</div>
            <div className="font-semibold text-base text-[#F1F5F9] flex items-center gap-1.5">
              {entitlements.features.includes('pdf_excel_reporting') ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  <span>Unlocked</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-[#94A3B8]" />
                  <span className="text-[#94A3B8]">Requires Pro+</span>
                </>
              )}
            </div>
            {user && (
              <button
                type="button"
                onClick={() =>
                  void runLiveQuotaCheck({ feature: 'pdf_excel_reporting' })
                }
                className="text-[11px] text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                Verify feature access on server
              </button>
            )}
          </div>
        </div>

        {entitlementCheckResult && (
          <div
            className={`rounded-lg border px-4 py-2.5 text-xs flex items-center justify-between gap-3 ${
              entitlementCheckResult.allowed
                ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#6EE7B7]'
                : 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FCD34D]'
            }`}
          >
            <span>
              Server Verdict ({entitlementCheckResult.effectivePlanId.toUpperCase()}):{' '}
              {entitlementCheckResult.allowed
                ? 'Allowed within active plan limits.'
                : entitlementCheckResult.reason}
            </span>
            <button
              type="button"
              onClick={() => setEntitlementCheckResult(null)}
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Payment History Table */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#242D3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
              Payment History (Sandbox Orders)
            </h2>
          </div>
          <span className="text-xs font-mono text-[#64748B] tabular-nums">
            {orders.length} order(s)
          </span>
        </div>

        {!user ? (
          <div className="p-8 text-center text-xs text-[#94A3B8]">
            Sign in or start a Sandbox Session above to view your account’s payment orders.
          </div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs text-[#94A3B8]">
              No payment orders created for this account yet.
            </p>
            <button
              type="button"
              onClick={onOpenPricing}
              className="px-3.5 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
            >
              View Plans &amp; Checkout
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#242D3D] bg-[#0D1219] text-[#64748B] text-left">
                  <th className="py-2.5 px-5 font-medium">Order / Reference</th>
                  <th className="py-2.5 px-4 font-medium">Plan &amp; Cycle</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount (USD)</th>
                  <th className="py-2.5 px-4 font-medium">Payment Method</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Created</th>
                  <th className="py-2.5 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2634]">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#151B26]/50">
                    <td className="py-3 px-5 font-mono">
                      <div className="text-[#F1F5F9]">{ord.id}</div>
                      {ord.sandboxReference && (
                        <div className="text-[11px] text-[#64748B]">
                          {ord.sandboxReference}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 capitalize text-[#CBD5E1]">
                      {ord.planId} · {ord.billingPeriod}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <div className="text-[#F1F5F9] font-semibold">
                        ${ord.usdAmount.toFixed(2)} USD
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {ord.usdtAmount.toFixed(2)} USDT (Demo)
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#CBD5E1]">
                      {ord.paymentMethodLabel}
                    </td>
                    <td className={`py-3 px-4 font-semibold ${orderStatusTone(ord.status)}`}>
                      {ord.status}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#94A3B8] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {ord.createdAt.slice(0, 10)}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectOrderInCheckout(ord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#242D3D] bg-[#0A0D12] hover:border-[#3B82F6]/50 text-[#CBD5E1] cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Open</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
