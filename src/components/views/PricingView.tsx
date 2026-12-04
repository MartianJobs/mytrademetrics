import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Minus,
  ShieldCheck,
} from 'lucide-react';
import {
  BillingPeriod,
  BillingSessionUser,
  PaymentPolicy,
  PlanId,
  SubscriptionPlan,
  UserSubscription,
} from '../../types/billing';
import { BillingSessionBar } from '../billing/BillingSessionBar';

interface PricingViewProps {
  plans: SubscriptionPlan[];
  paymentPolicy: PaymentPolicy;
  user: BillingSessionUser | null;
  subscription: UserSubscription | null;
  effectivePlanId: PlanId;
  loadingAuth: boolean;
  onStartDemoSession: () => Promise<void>;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string, displayName: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onSelectPaidPlan: (planId: PlanId, period: BillingPeriod) => Promise<void>;
  onDowngradeToFree: () => Promise<void>;
  onOpenBillingDashboard: () => void;
}

const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  starter: 1,
  pro: 2,
  elite: 3,
};

const COMPARISON_ROWS: Array<{
  label: string;
  values: Record<PlanId, string | boolean>;
}> = [
  {
    label: 'Trading Accounts',
    values: { free: '1 account', starter: 'Up to 3', pro: 'Up to 10', elite: 'Up to 50' },
  },
  {
    label: 'Trade Journaling & Basic Statistics',
    values: { free: true, starter: true, pro: true, elite: true },
  },
  {
    label: 'MT5 Report Import',
    values: {
      free: 'Basic HTML/CSV',
      starter: 'Standard HTML/CSV',
      pro: 'Advanced Reconciliation',
      elite: 'Advanced Reconciliation',
    },
  },
  {
    label: 'Psychology Journal Entries',
    values: { free: 'Up to 15 entries', starter: 'Unlimited', pro: 'Unlimited', elite: 'Unlimited' },
  },
  {
    label: 'Strategy Categories (ICT, SMC, CRT, MSNR, PA)',
    values: { free: 'Limited', starter: true, pro: true, elite: true },
  },
  {
    label: 'Trade Screenshots Storage',
    values: { free: false, starter: '250 MB', pro: '2 GB', elite: '10 GB' },
  },
  {
    label: 'Advanced Trade Filters & Monthly Reports',
    values: { free: false, starter: true, pro: true, elite: true },
  },
  {
    label: 'Psychology Scorecard & CSV Export',
    values: { free: false, starter: true, pro: true, elite: true },
  },
  {
    label: 'Multi-Account & Advanced Psychology Analytics',
    values: { free: false, starter: false, pro: true, elite: true },
  },
  {
    label: 'Rule-Adherence Tracking & Custom Setup Labels',
    values: { free: false, starter: false, pro: true, elite: true },
  },
  {
    label: 'Advanced Calendar Filters & PDF / Excel Reporting',
    values: { free: false, starter: false, pro: true, elite: true },
  },
  {
    label: 'Backup & Restore + Customizable Dashboard',
    values: { free: false, starter: false, pro: true, elite: true },
  },
  {
    label: 'Custom Analytics & Custom Psychology Metrics',
    values: { free: false, starter: false, pro: false, elite: true },
  },
  {
    label: 'Advanced Report Templates & Cross-Account Behavioral Comparisons',
    values: { free: false, starter: false, pro: false, elite: true },
  },
  {
    label: 'Priority Support & Early Access Features',
    values: { free: false, starter: false, pro: false, elite: true },
  },
];

const FAQ_ITEMS = [
  {
    q: 'Which currency and crypto network does MyTradeMetrics accept?',
    a: 'All subscription pricing is denominated in USD. On-chain settlements are accepted exclusively in USDT on BNB Smart Chain (BEP-20). Fiat cards, bank transfers, Telebirr, ETB, and other blockchains or tokens are not supported.',
  },
  {
    q: 'How does the annual billing discount work?',
    a: 'Choosing annual billing reduces the effective 12-month cost by roughly 17% across Starter ($49.99/yr vs $59.88), Pro ($119.99/yr vs $143.88), and Elite ($249.99/yr vs $299.88).',
  },
  {
    q: 'Are real cryptocurrency transfers active in this preview?',
    a: 'No. Billing runs in Sandbox Demo mode. Deposit cards display a clearly marked sandbox placeholder and simulated status transitions never move real funds on-chain.',
  },
  {
    q: 'How are plan limits enforced?',
    a: 'Entitlement checks—including account limits, psychology entry quotas, and feature flags—are evaluated and enforced server-side against your verified subscription status.',
  },
];

export const PricingView: React.FC<PricingViewProps> = ({
  plans,
  paymentPolicy,
  user,
  subscription,
  effectivePlanId,
  loadingAuth,
  onStartDemoSession,
  onLogin,
  onRegister,
  onLogout,
  onSelectPaidPlan,
  onDowngradeToFree,
  onOpenBillingDashboard,
}) => {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly');
  const [busyPlanId, setBusyPlanId] = useState<PlanId | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [actionError, setActionError] = useState<string | null>(null);

  const handlePlanAction = async (plan: SubscriptionPlan) => {
    setActionError(null);
    setBusyPlanId(plan.id);
    try {
      if (plan.id === 'free') {
        if (!user) {
          await onStartDemoSession();
        } else if (
          subscription !== null &&
          (subscription.planId !== 'free' || subscription.status !== 'Free')
        ) {
          await onDowngradeToFree();
        }
        return;
      }
      await onSelectPaidPlan(plan.id, billingPeriod);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to open sandbox checkout.',
      );
    } finally {
      setBusyPlanId(null);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Auth Session Bar */}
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

      {/* Header + Billing Period Toggle */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F1F5F9] font-display tracking-tight">
            MyTradeMetrics Plans &amp; Crypto Billing
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1.5 leading-relaxed">
            Track Your Trades. Understand Your Edge. Transparent USD plans settled exclusively via{' '}
            <span className="text-[#F1F5F9] font-medium">
              {paymentPolicy.paymentMethodLabel}
            </span>
            . Start free and upgrade when your desk scales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Billing period"
            className="inline-flex items-center p-1 rounded-lg bg-[#11161F] border border-[#242D3D]"
          >
            <button
              type="button"
              onClick={() => setBillingPeriod('monthly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                billingPeriod === 'monthly'
                  ? 'bg-[#3B82F6] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingPeriod('annual')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                billingPeriod === 'annual'
                  ? 'bg-[#3B82F6] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              Annual Billing · Save ~17%
            </button>
          </div>

          {user && (
            <button
              type="button"
              onClick={onOpenBillingDashboard}
              className="px-3.5 py-2 rounded-lg border border-[#242D3D] bg-[#11161F] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
            >
              Manage Current Plan
            </button>
          )}
        </div>
      </section>

      {/* Payment Policy Strip */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 text-[#CBD5E1]">
          <Coins className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <span>
            Accepted Settlement:{' '}
            <strong className="text-[#F1F5F9]">USDT — BNB Smart Chain (BEP-20)</strong> ·
            On-chain cryptocurrency deposits only · Priced in USD
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#F59E0B] shrink-0">
          {paymentPolicy.sandboxNotice}
        </span>
      </section>

      {actionError && (
        <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
          {actionError}
        </div>
      )}

      {/* 4 Tier Pricing Cards */}
      <section
        aria-label="Subscription Tier Cards"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        {plans.map((plan) => {
          const price =
            billingPeriod === 'annual' ? plan.annualUsd : plan.monthlyUsd;
          const isSubActiveStatus =
            subscription?.status === 'Free' ||
            subscription?.status === 'Active' ||
            subscription?.status === 'Active (Sandbox)' ||
            subscription?.status === 'Trial';
          const isCurrent =
            user !== null &&
            effectivePlanId === plan.id &&
            isSubActiveStatus &&
            (plan.id === 'free'
              ? subscription?.planId === 'free' && subscription?.status === 'Free'
              : subscription?.billingPeriod === billingPeriod);
          const isUpgrade = PLAN_RANK[plan.id] > PLAN_RANK[effectivePlanId];
          const isDowngrade = PLAN_RANK[plan.id] < PLAN_RANK[effectivePlanId];
          const isRecommended = Boolean(plan.recommended);

          return (
            <article
              key={plan.id}
              className={`rounded-lg border p-5 flex flex-col justify-between bg-[#11161F] transition-colors ${
                isRecommended
                  ? 'border-[#3B82F6] ring-1 ring-[#3B82F6]/30'
                  : 'border-[#242D3D]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#F1F5F9] font-display">
                    {plan.name}
                  </h2>
                  {isRecommended && (
                    <span className="text-[11px] font-semibold text-[#60A5FA]">
                      Recommended
                    </span>
                  )}
                  {!isRecommended && isCurrent && (
                    <span className="text-[11px] font-semibold text-[#10B981]">
                      Current Plan
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#94A3B8] mt-1 min-h-[32px]">
                  {plan.tagline}
                </p>

                <div className="mt-4 pb-4 border-b border-[#1E2634]">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-mono font-bold text-[#F1F5F9] tabular-nums">
                      ${price === 0 ? '0' : price.toFixed(2)}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      USD / {billingPeriod === 'annual' ? 'year' : 'month'}
                    </span>
                  </div>

                  {plan.monthlyUsd > 0 ? (
                    billingPeriod === 'annual' ? (
                      <div className="text-xs font-mono text-[#10B981] mt-1 tabular-nums">
                        Save ${plan.annualSavingsUsd.toFixed(2)}/yr ({plan.annualSavingsPct}% off) ·{' '}
                        {plan.annualUsd.toFixed(2)} USDT
                      </div>
                    ) : (
                      <div className="text-xs font-mono text-[#94A3B8] mt-1 tabular-nums">
                        Or ${plan.annualUsd.toFixed(2)}/yr (save ${plan.annualSavingsUsd.toFixed(2)})
                      </div>
                    )
                  ) : (
                    <div className="text-xs text-[#64748B] mt-1">
                      No deposit required
                    </div>
                  )}
                </div>

                <ul className="mt-4 space-y-2 text-xs text-[#CBD5E1]">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-3 border-t border-[#1E2634] space-y-2">
                {isCurrent && (
                  <div className="text-center text-[11px] font-mono text-[#10B981]">
                    Current Plan · {subscription?.status ?? 'Active (Sandbox)'}
                  </div>
                )}
                <button
                  type="button"
                  disabled={busyPlanId !== null || (plan.id === 'free' && isCurrent)}
                  onClick={() => void handlePlanAction(plan)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                    isCurrent
                      ? 'border border-[#10B981]/40 bg-[#10B981]/10 hover:bg-[#10B981]/20 text-[#6EE7B7]'
                      : isRecommended
                      ? 'bg-[#3B82F6] hover:bg-[#2563EB] text-white'
                      : isDowngrade
                      ? 'border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-[#CBD5E1]'
                      : 'bg-[#1E293B] hover:bg-[#334155] text-[#F1F5F9]'
                  }`}
                >
                  {isDowngrade ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {busyPlanId === plan.id
                      ? plan.id === 'free'
                        ? 'Switching to Free...'
                        : 'Opening Checkout...'
                      : plan.id === 'free'
                      ? !user
                        ? 'Start Free Plan'
                        : isCurrent
                        ? 'Current Plan'
                        : 'Switch to Free'
                      : isCurrent
                      ? 'Subscribe (Renew / Switch)'
                      : isUpgrade || isDowngrade
                      ? 'Subscribe'
                      : 'Subscribe'}
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Feature Comparison Table */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#242D3D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
              Plan Entitlements &amp; Feature Matrix
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              All limits and module permissions are verified server-side against your active subscription.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <ShieldCheck className="w-4 h-4 text-[#3B82F6]" />
            <span>Server-Enforced Quotas</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#242D3D] bg-[#0D1219] text-[#94A3B8]">
                <th className="py-3 px-5 text-left font-medium">Capability</th>
                <th className="py-3 px-4 text-center font-semibold text-[#F1F5F9]">Free</th>
                <th className="py-3 px-4 text-center font-semibold text-[#F1F5F9]">Starter</th>
                <th className="py-3 px-4 text-center font-semibold text-[#60A5FA]">Pro</th>
                <th className="py-3 px-4 text-center font-semibold text-[#F1F5F9]">Elite</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2634]">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.label} className="hover:bg-[#151B26]/50">
                  <td className="py-3 px-5 text-[#CBD5E1] font-medium">{row.label}</td>
                  {(['free', 'starter', 'pro', 'elite'] as PlanId[]).map((pid) => {
                    const val = row.values[pid];
                    return (
                      <td key={pid} className="py-3 px-4 text-center">
                        {typeof val === 'boolean' ? (
                          val ? (
                            <Check className="w-4 h-4 text-[#10B981] mx-auto" />
                          ) : (
                            <Minus className="w-4 h-4 text-[#475569] mx-auto" />
                          )
                        ) : (
                          <span className="font-mono text-[#F1F5F9] tabular-nums">
                            {val}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#F1F5F9] font-display">
          Billing &amp; USDT (BEP-20) Frequently Asked Questions
        </h2>
        <div className="divide-y divide-[#1E2634]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={item.q} className="py-3 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left text-xs sm:text-sm font-medium text-[#F1F5F9] cursor-pointer"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-2 text-xs text-[#94A3B8] leading-relaxed pr-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
