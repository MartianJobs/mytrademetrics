import React, { useMemo } from 'react';
import { PlanId } from '../../types/billing';
import { NavView } from '../../types/trading';
import {
  BillingSessionController,
  FALLBACK_ENTITLEMENTS,
} from '../../hooks/useBillingSession';
import { PricingView } from '../views/PricingView';
import { CryptoCheckoutView } from '../views/CryptoCheckoutView';
import { BillingSubscriptionView } from '../views/BillingSubscriptionView';
import { AdminBillingView } from '../views/AdminBillingView';

interface BillingRouterViewProps {
  activeView: Extract<NavView, 'pricing' | 'checkout' | 'billing' | 'admin-billing'>;
  onNavigate: (view: NavView) => void;
  currentAccountCount: number;
  currentPsychologyCount: number;
  onToast: (message: string) => void;
  billing: BillingSessionController;
}

export const BillingRouterView: React.FC<BillingRouterViewProps> = ({
  activeView,
  onNavigate,
  currentAccountCount,
  currentPsychologyCount,
  onToast,
  billing,
}) => {
  const {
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
  } = billing;

  const activePlan = useMemo(() => {
    return (
      plans.find((p) => p.id === effectivePlanId) ??
      plans[0] ?? {
        id: 'free' as PlanId,
        name: 'Free',
        tagline: 'For new traders building a consistent daily log',
        monthlyUsd: 0,
        annualUsd: 0,
        annualSavingsUsd: 0,
        annualSavingsPct: 0,
        entitlements: FALLBACK_ENTITLEMENTS,
        highlights: [],
      }
    );
  }, [plans, effectivePlanId]);

  const activeOrderPlan = useMemo(() => {
    if (!activeOrder) return null;
    return plans.find((p) => p.id === activeOrder.planId) ?? null;
  }, [plans, activeOrder]);

  if (catalogError && plans.length === 0) {
    return (
      <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 p-6 text-xs text-[#FCA5A5] space-y-3">
        <div>Unable to connect to the billing service: {catalogError}</div>
        <button
          type="button"
          onClick={() => void loadCatalog()}
          className="px-3 py-1.5 rounded bg-[#3B82F6] text-white font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (activeView === 'pricing') {
    return (
      <PricingView
        plans={plans}
        paymentPolicy={paymentPolicy}
        user={user}
        subscription={subscription}
        effectivePlanId={effectivePlanId}
        loadingAuth={loadingAuth}
        onStartDemoSession={handleStartDemoSession}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onLogout={handleLogout}
        onSelectPaidPlan={handleSelectPaidPlan}
        onDowngradeToFree={handleDowngradeToFree}
        onOpenBillingDashboard={() => onNavigate('billing')}
      />
    );
  }

  if (activeView === 'checkout') {
    return (
      <CryptoCheckoutView
        order={activeOrder}
        plan={activeOrderPlan}
        subscription={subscription}
        paymentPolicy={paymentPolicy}
        onRefreshOrder={handleRefreshOrder}
        onCancelOrder={handleCancelOrder}
        onSimulateSandbox={handleSimulateSandbox}
        onReturnToPricing={() => onNavigate('pricing')}
        onGoToSubscriptionDashboard={() => onNavigate('billing')}
        onToast={onToast}
      />
    );
  }

  if (activeView === 'billing') {
    return (
      <BillingSubscriptionView
        plans={plans}
        paymentPolicy={paymentPolicy}
        user={user}
        subscription={subscription}
        effectivePlanId={effectivePlanId}
        activePlan={activePlan}
        entitlements={entitlements}
        orders={orders}
        currentAccountCount={currentAccountCount}
        currentPsychologyCount={currentPsychologyCount}
        loadingAuth={loadingAuth}
        onStartDemoSession={handleStartDemoSession}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onLogout={handleLogout}
        onCancelSubscription={handleCancelSubscription}
        onDowngradeToFree={handleDowngradeToFree}
        onOpenPricing={() => onNavigate('pricing')}
        onInspectOrderInCheckout={(ord) => {
          setActiveOrder(ord);
          onNavigate('checkout');
        }}
        onCheckEntitlement={handleCheckEntitlement}
      />
    );
  }

  return <AdminBillingView onToast={onToast} />;
};
