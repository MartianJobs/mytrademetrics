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

export interface PlanEntitlements {
  maxAccounts: number;
  maxPsychologyEntries: number | null;
  screenshotLimitMb: number;
  features: string[];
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

export interface PaymentPolicy {
  currency: 'USD';
  asset: 'USDT';
  network: 'BNB Smart Chain';
  networkStandard: 'BEP-20';
  paymentType: string;
  paymentMethodLabel: 'USDT — BNB Smart Chain (BEP-20)';
  billingMode: 'sandbox' | 'production';
  sandboxNotice: 'DEMO PAYMENT — NO REAL CRYPTO TRANSFER';
}

export interface BillingSessionUser {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
}

export interface AdminAuthStatus {
  hasEnvPasscode: boolean;
  isClaimed: boolean;
  requiresFirstRunClaim: boolean;
  isProduction?: boolean;
  adminConfigured?: boolean;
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
  id: string;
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

export interface SubscriptionOverviewResponse {
  subscription: UserSubscription;
  effectivePlanId: PlanId;
  plan: SubscriptionPlan;
  entitlements: PlanEntitlements;
  orders: PaymentOrder[];
}

export interface EntitlementCheckResponse {
  allowed: boolean;
  effectivePlanId: PlanId;
  subscriptionStatus: SubscriptionStatus;
  reason?: string;
  limit?: number | null;
  currentUsage?: number;
}

export interface AdminOverviewResponse {
  users: Array<{
    id: string;
    email: string;
    displayName: string;
    role: 'user' | 'admin';
    createdAt: string;
  }>;
  subscriptions: UserSubscription[];
  orders: PaymentOrder[];
  pendingOrders: PaymentOrder[];
  failedOrders: PaymentOrder[];
  auditLogs: BillingAuditLog[];
  summary: {
    totalUsers: number;
    activePaidSubscriptions: number;
    pendingTransactions: number;
    failedOrExpiredTransactions: number;
    confirmedSandboxVolumeUsd: number;
  };
}
