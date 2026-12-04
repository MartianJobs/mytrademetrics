import {
  AdminAuthStatus,
  AdminOverviewResponse,
  BillingPeriod,
  BillingSessionUser,
  EntitlementCheckResponse,
  PaymentOrder,
  PaymentPolicy,
  PlanId,
  SubscriptionOverviewResponse,
  SubscriptionPlan,
  UserSubscription,
} from '../types/billing';

export type SandboxAction = 'pending' | 'confirm' | 'fail' | 'expire' | 'cancel';

export class BillingApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'BillingApiError';
    this.status = status;
  }
}

async function apiJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new BillingApiError(msg, res.status);
  }
  return data as T;
}

export async function fetchPlansCatalog(): Promise<{
  plans: SubscriptionPlan[];
  paymentPolicy: PaymentPolicy;
  adminAuthStatus: AdminAuthStatus;
}> {
  return apiJson('/api/billing/plans');
}

export async function startDemoTraderSession(): Promise<{
  token: string;
  user: BillingSessionUser;
}> {
  return apiJson('/api/billing/auth/demo-session', { method: 'POST' });
}

export async function registerBillingAccount(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<{ token: string; user: BillingSessionUser }> {
  return apiJson('/api/billing/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function loginBillingAccount(params: {
  email: string;
  password: string;
}): Promise<{ token: string; user: BillingSessionUser }> {
  return apiJson('/api/billing/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function logoutBillingAccount(token: string): Promise<void> {
  await apiJson('/api/billing/auth/logout', { method: 'POST' }, token);
}

export async function fetchMySubscription(
  token: string,
): Promise<SubscriptionOverviewResponse> {
  return apiJson('/api/billing/subscription', { method: 'GET' }, token);
}

export async function checkServerEntitlement(
  token: string,
  payload: {
    feature?: string;
    requestedAccounts?: number;
    requestedPsychologyEntries?: number;
  },
): Promise<EntitlementCheckResponse> {
  return apiJson(
    '/api/billing/entitlements/check',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token,
  );
}

export async function downgradeToFreePlan(
  token: string,
): Promise<{ subscription: UserSubscription }> {
  return apiJson(
    '/api/billing/subscription/downgrade',
    {
      method: 'POST',
      body: JSON.stringify({ targetPlanId: 'free' }),
    },
    token,
  );
}

export async function cancelPaidSubscription(
  token: string,
): Promise<{ subscription: UserSubscription }> {
  return apiJson('/api/billing/subscription/cancel', { method: 'POST' }, token);
}

export async function createCheckoutOrder(
  token: string,
  planId: PlanId,
  billingPeriod: BillingPeriod,
): Promise<{ order: PaymentOrder }> {
  return apiJson(
    '/api/billing/orders',
    {
      method: 'POST',
      body: JSON.stringify({ planId, billingPeriod }),
    },
    token,
  );
}

export async function fetchPaymentOrder(
  token: string,
  orderId: string,
): Promise<{ order: PaymentOrder }> {
  return apiJson(`/api/billing/orders/${encodeURIComponent(orderId)}`, {}, token);
}

export async function cancelPaymentOrder(
  token: string,
  orderId: string,
): Promise<{ order: PaymentOrder }> {
  return apiJson(
    `/api/billing/orders/${encodeURIComponent(orderId)}/cancel`,
    { method: 'POST' },
    token,
  );
}

export async function simulateSandboxPayment(
  token: string,
  orderId: string,
  action: SandboxAction,
): Promise<{ order: PaymentOrder; subscription: UserSubscription | null }> {
  return apiJson(
    '/api/billing/sandbox/simulate',
    {
      method: 'POST',
      body: JSON.stringify({ orderId, action }),
    },
    token,
  );
}

export async function fetchAdminStatus(): Promise<AdminAuthStatus> {
  return apiJson('/api/billing/admin/status');
}

export async function claimAdminCredential(params: {
  password: string;
  email?: string;
}): Promise<{ token: string; user: BillingSessionUser }> {
  return apiJson('/api/billing/admin/claim', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function loginAdminSession(
  passcode: string,
): Promise<{ token: string; user: BillingSessionUser }> {
  return apiJson('/api/billing/admin/login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function fetchAdminOverview(
  adminToken: string,
): Promise<AdminOverviewResponse> {
  return apiJson('/api/billing/admin/overview', { method: 'GET' }, adminToken);
}

export async function adminCancelSubscription(
  adminToken: string,
  userId: string,
): Promise<{ subscription: UserSubscription }> {
  return apiJson(
    `/api/billing/admin/subscriptions/${encodeURIComponent(userId)}/cancel`,
    { method: 'POST' },
    adminToken,
  );
}
