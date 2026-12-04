export type PlanId = 'free' | 'starter' | 'pro' | 'elite';

export type BillingPeriod = 'monthly' | 'annual';

export type SubscriptionStatus =
  | 'Free'
  | 'Trial'
  | 'Active'
  | 'Active (Sandbox)'
  | 'Pending'
  | 'Expired'
  | 'Cancelled';

export type PaymentStatus =
  | 'Awaiting Payment'
  | 'Payment Pending'
  | 'Payment Confirmed'
  | 'Payment Failed'
  | 'Payment Expired'
  | 'Payment Cancelled'
  | 'Subscription Active';

export type FeatureKey =
  | 'basic_journaling'
  | 'basic_mt5_import'
  | 'unlimited_psychology'
  | 'all_strategy_categories'
  | 'screenshots'
  | 'advanced_trade_filters'
  | 'monthly_reports'
  | 'psychology_scorecard'
  | 'csv_export'
  | 'advanced_mt5_reconciliation'
  | 'multi_account_analytics'
  | 'advanced_psychology_analytics'
  | 'rule_adherence_tracking'
  | 'custom_setup_labels'
  | 'advanced_calendar_filters'
  | 'pdf_excel_reporting'
  | 'backup_restore'
  | 'customizable_dashboard'
  | 'advanced_custom_analytics'
  | 'custom_psychology_metrics'
  | 'advanced_report_templates'
  | 'cross_account_behavioral_comparisons'
  | 'priority_support'
  | 'early_access_features';

export interface PlanEntitlements {
  maxAccounts: number;
  maxPsychologyEntries: number | null; // null = unlimited
  screenshotLimitMb: number;
  features: FeatureKey[];
}

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyUsd: number;
  annualUsd: number;
  annualSavingsUsd: number;
  annualSavingsPct: number;
  recommended?: boolean;
  entitlements: PlanEntitlements;
  highlights: string[];
}

export interface BillingUser {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  passwordHash?: string;
  passwordSalt?: string;
  createdAt: string;
}

export interface UserSubscription {
  id: string;
  userId: string;
  userEmail: string;
  planId: PlanId;
  status: SubscriptionStatus;
  billingPeriod: BillingPeriod;
  startedAt: string;
  expiresAt: string | null;
  cancelledAt: string | null;
  updatedAt: string;
}

export interface PaymentOrder {
  id: string; // e.g. MTM-ORD-20261203-...
  userId: string;
  userEmail: string;
  planId: PlanId;
  billingPeriod: BillingPeriod;
  usdAmount: number;
  usdtAmount: number;
  currency: 'USD';
  asset: 'USDT';
  network: 'BNB Smart Chain';
  networkStandard: 'BEP-20';
  paymentMethodLabel: 'USDT — BNB Smart Chain (BEP-20)';
  mode: 'sandbox';
  depositAddressLabel: 'TEST DEPOSIT ADDRESS — SANDBOX ONLY';
  depositAddressPlaceholder: string;
  status: PaymentStatus;
  statusReason: string;
  sandboxReference: string | null;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  confirmedAt: string | null;
}

export interface BillingAuditLog {
  id: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: 'user' | 'admin' | 'system';
  action: string;
  targetOrderId?: string;
  targetUserId?: string;
  details: string;
  mode: 'sandbox';
  createdAt: string;
}

export interface BillingDatabaseState {
  users: BillingUser[];
  subscriptions: UserSubscription[];
  orders: PaymentOrder[];
  auditLogs: BillingAuditLog[];
  adminCredential: {
    passwordHash: string;
    passwordSalt: string;
    claimedAt: string;
    claimedByEmail: string;
  } | null;
}
