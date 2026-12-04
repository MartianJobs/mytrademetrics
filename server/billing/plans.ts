import type {
  BillingPeriod,
  FeatureKey,
  PlanId,
  SubscriptionPlan,
  SubscriptionStatus,
  UserSubscription,
} from './types.ts';

function roundUsd(n: number): number {
  return Number(n.toFixed(2));
}

function calcAnnualSavings(monthlyUsd: number, annualUsd: number): {
  savingsUsd: number;
  savingsPct: number;
} {
  if (monthlyUsd <= 0 || annualUsd <= 0) {
    return { savingsUsd: 0, savingsPct: 0 };
  }
  const twelveMonths = monthlyUsd * 12;
  const savingsUsd = roundUsd(Math.max(0, twelveMonths - annualUsd));
  const savingsPct = Math.round((savingsUsd / twelveMonths) * 100);
  return { savingsUsd, savingsPct };
}

const starterSavings = calcAnnualSavings(4.99, 49.99);
const proSavings = calcAnnualSavings(11.99, 119.99);
const eliteSavings = calcAnnualSavings(24.99, 249.99);

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'For new traders building a consistent daily log',
    monthlyUsd: 0,
    annualUsd: 0,
    annualSavingsUsd: 0,
    annualSavingsPct: 0,
    entitlements: {
      maxAccounts: 1,
      maxPsychologyEntries: 15,
      screenshotLimitMb: 0,
      features: ['basic_journaling', 'basic_mt5_import'],
    },
    highlights: [
      '1 trading account',
      'Basic trade journaling',
      'Basic MT5 report import',
      'Basic psychology journal (up to 15 entries)',
      'Basic statistics',
      'Limited strategy categories',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For active solo traders tracking setups & mindset',
    monthlyUsd: 4.99,
    annualUsd: 49.99,
    annualSavingsUsd: starterSavings.savingsUsd,
    annualSavingsPct: starterSavings.savingsPct,
    entitlements: {
      maxAccounts: 3,
      maxPsychologyEntries: null,
      screenshotLimitMb: 250,
      features: [
        'basic_journaling',
        'basic_mt5_import',
        'unlimited_psychology',
        'all_strategy_categories',
        'screenshots',
        'advanced_trade_filters',
        'monthly_reports',
        'psychology_scorecard',
        'csv_export',
      ],
    },
    highlights: [
      'Up to 3 accounts',
      'Unlimited psychology journal entries',
      'ICT, SMC, CRT, MSNR & Price Action categories',
      'Trade screenshots (250 MB)',
      'Advanced trade filters & monthly reports',
      'Psychology scorecard & CSV export',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For multi-account & prop-funded disciplined traders',
    monthlyUsd: 11.99,
    annualUsd: 119.99,
    annualSavingsUsd: proSavings.savingsUsd,
    annualSavingsPct: proSavings.savingsPct,
    recommended: true,
    entitlements: {
      maxAccounts: 10,
      maxPsychologyEntries: null,
      screenshotLimitMb: 2048,
      features: [
        'basic_journaling',
        'basic_mt5_import',
        'unlimited_psychology',
        'all_strategy_categories',
        'screenshots',
        'advanced_trade_filters',
        'monthly_reports',
        'psychology_scorecard',
        'csv_export',
        'advanced_mt5_reconciliation',
        'multi_account_analytics',
        'advanced_psychology_analytics',
        'rule_adherence_tracking',
        'custom_setup_labels',
        'advanced_calendar_filters',
        'pdf_excel_reporting',
        'backup_restore',
        'customizable_dashboard',
      ],
    },
    highlights: [
      'Up to 10 accounts',
      'Advanced MT5 import & reconciliation',
      'Multi-account & advanced psychology analytics',
      'Rule-adherence tracking & custom setup labels',
      'Advanced calendar filters & PDF/Excel reporting',
      'Backup/restore & customizable dashboard',
    ],
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline: 'For full-time desks, high-volume accounts & custom metrics',
    monthlyUsd: 24.99,
    annualUsd: 249.99,
    annualSavingsUsd: eliteSavings.savingsUsd,
    annualSavingsPct: eliteSavings.savingsPct,
    entitlements: {
      maxAccounts: 50,
      maxPsychologyEntries: null,
      screenshotLimitMb: 10240,
      features: [
        'basic_journaling',
        'basic_mt5_import',
        'unlimited_psychology',
        'all_strategy_categories',
        'screenshots',
        'advanced_trade_filters',
        'monthly_reports',
        'psychology_scorecard',
        'csv_export',
        'advanced_mt5_reconciliation',
        'multi_account_analytics',
        'advanced_psychology_analytics',
        'rule_adherence_tracking',
        'custom_setup_labels',
        'advanced_calendar_filters',
        'pdf_excel_reporting',
        'backup_restore',
        'customizable_dashboard',
        'advanced_custom_analytics',
        'custom_psychology_metrics',
        'advanced_report_templates',
        'cross_account_behavioral_comparisons',
        'priority_support',
        'early_access_features',
      ],
    },
    highlights: [
      'Higher account limits (up to 50 accounts)',
      'Advanced custom analytics & psychology metrics',
      'Advanced report templates',
      'Higher screenshot storage limits (10 GB)',
      'Cross-account behavioral comparisons',
      'Priority support & early access to new features',
    ],
  },
];

export function getPlanById(planId: unknown): SubscriptionPlan | null {
  if (typeof planId !== 'string') return null;
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) ?? null;
}

export function getPlanPriceUsd(plan: SubscriptionPlan, period: BillingPeriod): number {
  return period === 'annual' ? plan.annualUsd : plan.monthlyUsd;
}

export function getPlanRank(planId: PlanId): number {
  const ranks: Record<PlanId, number> = {
    free: 0,
    starter: 1,
    pro: 2,
    elite: 3,
  };
  return ranks[planId];
}

export function resolveEffectivePlanId(sub: UserSubscription | null): PlanId {
  if (!sub) return 'free';
  const activeStatuses: SubscriptionStatus[] = [
    'Active',
    'Active (Sandbox)',
    'Trial',
  ];
  if (!activeStatuses.includes(sub.status)) {
    return 'free';
  }
  if (sub.expiresAt && new Date(sub.expiresAt).getTime() <= Date.now()) {
    return 'free';
  }
  return sub.planId;
}

export interface EntitlementEnforcementResult {
  allowed: boolean;
  effectivePlanId: PlanId;
  subscriptionStatus: SubscriptionStatus;
  reason?: string;
  limit?: number | null;
  currentUsage?: number;
}

export function evaluateFeatureEntitlement(
  subscription: UserSubscription | null,
  feature: FeatureKey,
): EntitlementEnforcementResult {
  const effectivePlanId = resolveEffectivePlanId(subscription);
  const plan = getPlanById(effectivePlanId) ?? SUBSCRIPTION_PLANS[0];
  const allowed = plan.entitlements.features.includes(feature);
  return {
    allowed,
    effectivePlanId,
    subscriptionStatus: subscription?.status ?? 'Free',
    reason: allowed
      ? undefined
      : `Feature "${feature}" requires a higher subscription plan (currently on ${plan.name}).`,
  };
}

export function evaluateAccountLimitEntitlement(
  subscription: UserSubscription | null,
  requestedAccountCount: number,
): EntitlementEnforcementResult {
  const effectivePlanId = resolveEffectivePlanId(subscription);
  const plan = getPlanById(effectivePlanId) ?? SUBSCRIPTION_PLANS[0];
  const allowed = requestedAccountCount <= plan.entitlements.maxAccounts;
  return {
    allowed,
    effectivePlanId,
    subscriptionStatus: subscription?.status ?? 'Free',
    limit: plan.entitlements.maxAccounts,
    currentUsage: requestedAccountCount,
    reason: allowed
      ? undefined
      : `${plan.name} plan allows up to ${plan.entitlements.maxAccounts} trading account(s).`,
  };
}

export function evaluatePsychologyLimitEntitlement(
  subscription: UserSubscription | null,
  requestedEntryCount: number,
): EntitlementEnforcementResult {
  const effectivePlanId = resolveEffectivePlanId(subscription);
  const plan = getPlanById(effectivePlanId) ?? SUBSCRIPTION_PLANS[0];
  const maxEntries = plan.entitlements.maxPsychologyEntries;
  const allowed = maxEntries === null || requestedEntryCount <= maxEntries;
  return {
    allowed,
    effectivePlanId,
    subscriptionStatus: subscription?.status ?? 'Free',
    limit: maxEntries,
    currentUsage: requestedEntryCount,
    reason: allowed
      ? undefined
      : `${plan.name} plan limits psychology journal entries to ${maxEntries}. Upgrade for unlimited entries.`,
  };
}
