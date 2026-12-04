import { useCallback, useEffect, useState } from 'react';
import {
  BillingPeriod,
  BillingSessionUser,
  EntitlementCheckResponse,
  PaymentOrder,
  PaymentPolicy,
  PlanEntitlements,
  PlanId,
  SubscriptionPlan,
  UserSubscription,
} from '../types/billing';
import { NavView } from '../types/trading';
import {
  BillingApiError,
  SandboxAction,
  cancelPaidSubscription,
  cancelPaymentOrder,
  checkServerEntitlement,
  createCheckoutOrder,
  downgradeToFreePlan,
  fetchMySubscription,
  fetchPaymentOrder,
  fetchPlansCatalog,
  loginBillingAccount,
  logoutBillingAccount,
  registerBillingAccount,
  simulateSandboxPayment,
  startDemoTraderSession,
} from '../utils/billingClient';

export const FALLBACK_POLICY: PaymentPolicy = {
  currency: 'USD',
  asset: 'USDT',
  network: 'BNB Smart Chain',
  networkStandard: 'BEP-20',
  paymentType: 'On-chain cryptocurrency deposits only',
  paymentMethodLabel: 'USDT — BNB Smart Chain (BEP-20)',
  billingMode: 'sandbox',
  sandboxNotice: 'DEMO PAYMENT — NO REAL CRYPTO TRANSFER',
};

export const FALLBACK_ENTITLEMENTS: PlanEntitlements = {
  maxAccounts: 1,
  maxPsychologyEntries: 15,
  screenshotLimitMb: 0,
  features: ['basic_journaling', 'basic_mt5_import'],
};

export interface BillingSessionController {
  billingToken: string | null;
  user: BillingSessionUser | null;
  loadingAuth: boolean;
  plans: SubscriptionPlan[];
  paymentPolicy: PaymentPolicy;
  subscription: UserSubscription | null;
  effectivePlanId: PlanId;
  entitlements: PlanEntitlements;
  orders: PaymentOrder[];
  activeOrder: PaymentOrder | null;
  setActiveOrder: (order: PaymentOrder | null) => void;
  catalogError: string | null;
  loadCatalog: () => Promise<void>;
  handleStartDemoSession: () => Promise<void>;
  handleLogin: (email: string, password: string) => Promise<void>;
  handleRegister: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<void>;
  handleLogout: () => Promise<void>;
  handleSelectPaidPlan: (planId: PlanId, period: BillingPeriod) => Promise<void>;
  handleDowngradeToFree: () => Promise<void>;
  handleCancelSubscription: () => Promise<void>;
  handleRefreshOrder: (orderId: string) => Promise<void>;
  handleCancelOrder: (orderId: string) => Promise<void>;
  handleSimulateSandbox: (orderId: string, action: SandboxAction) => Promise<void>;
  handleCheckEntitlement: (payload: {
    feature?: string;
    requestedAccounts?: number;
    requestedPsychologyEntries?: number;
  }) => Promise<EntitlementCheckResponse>;
}

export function useBillingSession(
  onNavigate: (view: NavView) => void,
  onToast: (message: string) => void,
): BillingSessionController {
  // Auth token stored strictly in React memory (never persisted to localStorage/sessionStorage)
  const [billingToken, setBillingToken] = useState<string | null>(null);
  const [user, setUser] = useState<BillingSessionUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(false);

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [paymentPolicy, setPaymentPolicy] = useState<PaymentPolicy>(FALLBACK_POLICY);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [effectivePlanId, setEffectivePlanId] = useState<PlanId>('free');
  const [entitlements, setEntitlements] =
    useState<PlanEntitlements>(FALLBACK_ENTITLEMENTS);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await fetchPlansCatalog();
      setPlans(data.plans);
      setPaymentPolicy(data.paymentPolicy);
      setCatalogError(null);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to load subscription plans.',
      );
    }
  }, []);

  const clearStaleSession = useCallback(() => {
    setBillingToken(null);
    setUser(null);
    setSubscription(null);
    setEffectivePlanId('free');
    setEntitlements(FALLBACK_ENTITLEMENTS);
    setOrders([]);
    setActiveOrder(null);
  }, []);

  const handleAuthErrorIfExpired = useCallback(
    (err: unknown) => {
      if (err instanceof BillingApiError && err.status === 401) {
        clearStaleSession();
        onToast('Billing session expired. Please sign in again.');
      }
    },
    [clearStaleSession, onToast],
  );

  const syncUserSubscription = useCallback(
    async (token: string) => {
      try {
        const overview = await fetchMySubscription(token);
        setSubscription(overview.subscription);
        setEffectivePlanId(overview.effectivePlanId);
        setEntitlements(overview.entitlements);
        setOrders(overview.orders);
      } catch (err) {
        handleAuthErrorIfExpired(err);
        throw err;
      }
    },
    [handleAuthErrorIfExpired],
  );

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const ensureAuthenticatedToken = async (): Promise<string> => {
    if (billingToken) return billingToken;
    setLoadingAuth(true);
    try {
      const res = await startDemoTraderSession();
      setBillingToken(res.token);
      setUser(res.user);
      await syncUserSubscription(res.token);
      return res.token;
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleStartDemoSession = async () => {
    setLoadingAuth(true);
    try {
      const res = await startDemoTraderSession();
      setBillingToken(res.token);
      setUser(res.user);
      await syncUserSubscription(res.token);
      onToast(`Signed in as ${res.user.displayName}.`);
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleLogin = async (email: string, password: string) => {
    setLoadingAuth(true);
    try {
      const res = await loginBillingAccount({ email, password });
      setBillingToken(res.token);
      setUser(res.user);
      setActiveOrder(null);
      await syncUserSubscription(res.token);
      onToast(`Signed in as ${res.user.email}.`);
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleRegister = async (
    email: string,
    password: string,
    displayName: string,
  ) => {
    setLoadingAuth(true);
    try {
      const res = await registerBillingAccount({ email, password, displayName });
      setBillingToken(res.token);
      setUser(res.user);
      setActiveOrder(null);
      await syncUserSubscription(res.token);
      onToast(`Created billing account for ${res.user.email}.`);
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleLogout = async () => {
    if (billingToken) {
      await logoutBillingAccount(billingToken).catch(() => {});
    }
    clearStaleSession();
    onToast('Signed out of billing session.');
  };

  const handleSelectPaidPlan = async (planId: PlanId, period: BillingPeriod) => {
    try {
      const token = await ensureAuthenticatedToken();
      const { order } = await createCheckoutOrder(token, planId, period);
      setActiveOrder(order);
      await syncUserSubscription(token);
      onNavigate('checkout');
      onToast(`Created sandbox USDT (BEP-20) checkout order ${order.id}.`);
    } catch (err) {
      handleAuthErrorIfExpired(err);
      throw err;
    }
  };

  const handleDowngradeToFree = async () => {
    try {
      const token = await ensureAuthenticatedToken();
      await downgradeToFreePlan(token);
      await syncUserSubscription(token);
      onToast('Subscription downgraded to Free plan.');
    } catch (err) {
      handleAuthErrorIfExpired(err);
      throw err;
    }
  };

  const handleCancelSubscription = async () => {
    if (!billingToken) return;
    try {
      await cancelPaidSubscription(billingToken);
      await syncUserSubscription(billingToken);
      onToast('Subscription cancelled.');
    } catch (err) {
      handleAuthErrorIfExpired(err);
      throw err;
    }
  };

  const handleRefreshOrder = async (orderId: string) => {
    if (!billingToken) return;
    try {
      const { order } = await fetchPaymentOrder(billingToken, orderId);
      setActiveOrder(order);
      await syncUserSubscription(billingToken);
    } catch (err) {
      handleAuthErrorIfExpired(err);
      throw err;
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!billingToken) return;
    try {
      const { order } = await cancelPaymentOrder(billingToken, orderId);
      setActiveOrder(order);
      await syncUserSubscription(billingToken);
      onToast(`Order ${order.id} cancelled.`);
    } catch (err) {
      handleAuthErrorIfExpired(err);
      throw err;
    }
  };

  const handleSimulateSandbox = async (orderId: string, action: SandboxAction) => {
    if (!billingToken) return;
    try {
      const res = await simulateSandboxPayment(billingToken, orderId, action);
      setActiveOrder(res.order);
      await syncUserSubscription(billingToken);
      if (action === 'confirm') {
        onToast('Sandbox payment confirmed — subscription status is now Active (Sandbox).');
      } else {
        onToast(`Sandbox order status updated to "${res.order.status}".`);
      }
    } catch (err) {
      handleAuthErrorIfExpired(err);
      throw err;
    }
  };

  const handleCheckEntitlement = (payload: {
    feature?: string;
    requestedAccounts?: number;
    requestedPsychologyEntries?: number;
  }): Promise<EntitlementCheckResponse> => {
    if (!billingToken) {
      return Promise.reject(
        new Error('Sign in or start a Sandbox Session to run entitlement checks.'),
      );
    }
    return checkServerEntitlement(billingToken, payload).catch((err) => {
      handleAuthErrorIfExpired(err);
      throw err;
    });
  };

  return {
    billingToken,
    user,
    loadingAuth,
    plans,
    paymentPolicy,
    subscription,
    effectivePlanId,
    entitlements,
    orders,
    activeOrder,
    setActiveOrder,
    catalogError,
    loadCatalog,
    handleStartDemoSession,
    handleLogin,
    handleRegister,
    handleLogout,
    handleSelectPaidPlan,
    handleDowngradeToFree,
    handleCancelSubscription,
    handleRefreshOrder,
    handleCancelOrder,
    handleSimulateSandbox,
    handleCheckEntitlement,
  };
}
