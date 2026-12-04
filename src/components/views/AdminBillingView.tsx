import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  AdminAuthStatus,
  AdminOverviewResponse,
  BillingSessionUser,
  PaymentOrder,
} from '../../types/billing';
import {
  BillingApiError,
  adminCancelSubscription,
  claimAdminCredential,
  fetchAdminOverview,
  fetchAdminStatus,
  loginAdminSession,
  logoutBillingAccount,
} from '../../utils/billingClient';

interface AdminBillingViewProps {
  onToast: (message: string) => void;
}

type AdminTab = 'subscriptions' | 'all-orders' | 'pending' | 'failed' | 'audit';

export const AdminBillingView: React.FC<AdminBillingViewProps> = ({ onToast }) => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<BillingSessionUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('subscriptions');
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [cancellingUserId, setCancellingUserId] = useState<string | null>(null);

  // Auth form states
  const [passcodeInput, setPasscodeInput] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    try {
      const st = await fetchAdminStatus();
      setAuthStatus(st);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query admin status.');
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const refreshOverview = async (token: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOverview(token);
      setOverview(data);
    } catch (err) {
      if (err instanceof BillingApiError && err.status === 401) {
        setAdminToken(null);
        setAdminUser(null);
        setOverview(null);
        setError('Admin session expired. Please unlock the console again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load admin billing data.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFirstRunClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await claimAdminCredential({
        password: claimPassword,
        email: claimEmail || undefined,
      });
      setAdminToken(res.token);
      setAdminUser(res.user);
      setClaimPassword('');
      await loadStatus();
      await refreshOverview(res.token);
      onToast('Administrator credential claimed and session unlocked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginAdminSession(passcodeInput);
      setAdminToken(res.token);
      setAdminUser(res.user);
      setPasscodeInput('');
      await refreshOverview(res.token);
      onToast('Signed in to Admin Billing Dashboard.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid administrator passcode.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await logoutBillingAccount(adminToken).catch(() => {});
    }
    setAdminToken(null);
    setAdminUser(null);
    setOverview(null);
    onToast('Signed out of Admin Billing Dashboard.');
  };

  const handleAdminCancelSub = async (userId: string, userEmail: string) => {
    if (!adminToken) return;
    setError(null);
    setCancellingUserId(userId);
    try {
      await adminCancelSubscription(adminToken, userId);
      await refreshOverview(adminToken);
      onToast(`Cancelled sandbox subscription for ${userEmail}.`);
    } catch (err) {
      if (err instanceof BillingApiError && err.status === 401) {
        setAdminToken(null);
        setAdminUser(null);
        setOverview(null);
        setError('Admin session expired. Please unlock the console again.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Unable to cancel user subscription.',
        );
      }
    } finally {
      setCancellingUserId(null);
    }
  };

  // Locked / Unauthenticated View
  if (!adminToken || !adminUser) {
    return (
      <div className="max-w-lg mx-auto py-8 space-y-5">
        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#3B82F6] shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg font-bold text-[#F1F5F9] font-display">
                MyTradeMetrics Admin Billing
              </h1>
              <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
                Restricted administrative view. Ordinary trader sessions cannot access
                cross-user subscriptions, payment references, or billing audit logs.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2.5 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          {authStatus?.isProduction && !authStatus.hasEnvPasscode ? (
            <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-xs text-[#FCA5A5] space-y-2">
              <div className="font-semibold text-[#F1F5F9] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
                <span>Administrator Secret Required in Production</span>
              </div>
              <p className="leading-relaxed">
                First-run browser claiming is disabled in production mode. Set the{' '}
                <span className="font-mono text-[#F1F5F9]">ADMIN_PASSCODE</span>{' '}
                environment variable on the server and restart the application to unlock
                Admin Billing.
              </p>
            </div>
          ) : authStatus?.requiresFirstRunClaim ? (
            <form onSubmit={handleFirstRunClaim} className="space-y-4">
              <div className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/10 p-3 text-xs text-[#CBD5E1] space-y-1">
                <div className="font-semibold text-[#93C5FD]">
                  First-Run Administrator Setup
                </div>
                <p>
                  No <span className="font-mono">ADMIN_PASSCODE</span> environment secret is
                  configured yet. Claim administrator access once below (or set{' '}
                  <span className="font-mono">ADMIN_PASSCODE</span> in Secrets before sharing).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Administrator Email (Optional)
                </label>
                <input
                  type="email"
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="admin@mytrademetrics.local"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Set Admin Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {loading ? 'Securing Admin Account...' : 'Claim Admin Access'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Administrator Passcode
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Enter administrator passcode"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {authStatus?.hasEnvPasscode
                    ? 'Verified against server ADMIN_PASSCODE secret.'
                    : 'Verified against server-side salted scrypt admin hash.'}
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {loading ? 'Verifying...' : 'Unlock Admin Billing Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const displayedOrders: PaymentOrder[] =
    activeTab === 'pending'
      ? overview?.pendingOrders ?? []
      : activeTab === 'failed'
      ? overview?.failedOrders ?? []
      : overview?.orders ?? [];

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#10B981] font-medium">
            <ShieldCheck className="w-4 h-4" />
            <span>Authenticated Admin Session · {adminUser.email}</span>
            <span className="text-[#475569]">·</span>
            <span className="text-[#F59E0B] font-mono">SANDBOX MODE ONLY</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F1F5F9] font-display mt-1">
            MyTradeMetrics Admin Billing &amp; Subscription Management
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshOverview(adminToken)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242D3D] bg-[#11161F] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handleAdminLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242D3D] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Console</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Billing Accounts</div>
          <div className="text-2xl font-mono font-bold text-[#F1F5F9] tabular-nums mt-1">
            {overview?.summary.totalUsers ?? 0}
          </div>
        </article>
        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Active Paid Subs</div>
          <div className="text-2xl font-mono font-bold text-[#10B981] tabular-nums mt-1">
            {overview?.summary.activePaidSubscriptions ?? 0}
          </div>
        </article>
        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Pending Orders</div>
          <div className="text-2xl font-mono font-bold text-[#F59E0B] tabular-nums mt-1">
            {overview?.summary.pendingTransactions ?? 0}
          </div>
        </article>
        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Failed / Expired</div>
          <div className="text-2xl font-mono font-bold text-[#EF4444] tabular-nums mt-1">
            {overview?.summary.failedOrExpiredTransactions ?? 0}
          </div>
        </article>
        <article className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4">
          <div className="text-xs text-[#94A3B8]">Sandbox Volume (USD)</div>
          <div className="text-2xl font-mono font-bold text-[#60A5FA] tabular-nums mt-1">
            ${(overview?.summary.confirmedSandboxVolumeUsd ?? 0).toFixed(2)}
          </div>
        </article>
      </section>

      {/* Section Tabs */}
      <nav
        aria-label="Admin Billing Sections"
        className="inline-flex items-center p-1 rounded-lg bg-[#11161F] border border-[#242D3D] overflow-x-auto"
      >
        {(
          [
            { id: 'subscriptions', label: 'User Subscriptions', icon: Users },
            { id: 'all-orders', label: 'All Payment Orders', icon: ScrollText },
            { id: 'pending', label: `Pending (${overview?.pendingOrders.length ?? 0})`, icon: AlertTriangle },
            { id: 'failed', label: `Failed / Expired (${overview?.failedOrders.length ?? 0})`, icon: ShieldAlert },
            { id: 'audit', label: `Audit Logs (${overview?.auditLogs.length ?? 0})`, icon: ShieldCheck },
          ] as { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Subscription Management Section */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-5">
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242D3D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#F1F5F9] font-display">
                  Subscription Management (Sandbox)
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Tracks user subscription status, selected plan, billing period, start date, cancellation status, and sandbox transaction history.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#64748B]">
                {(overview?.subscriptions ?? []).length} subscription record(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#242D3D] bg-[#0D1219] text-[#64748B] text-left">
                    <th className="py-3 px-5 font-medium">User Email</th>
                    <th className="py-3 px-4 font-medium">Selected Plan</th>
                    <th className="py-3 px-4 font-medium">Subscription Status</th>
                    <th className="py-3 px-4 font-medium">Billing Period</th>
                    <th className="py-3 px-4 font-medium">Start Date</th>
                    <th className="py-3 px-4 font-medium">Cancellation Status</th>
                    <th className="py-3 px-4 font-medium">Sandbox Tx History</th>
                    <th className="py-3 px-5 font-medium text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2634]">
                  {(overview?.subscriptions ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[#64748B]">
                        No user subscriptions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    (overview?.subscriptions ?? []).map((sub) => {
                      const userOrders = (overview?.orders ?? []).filter(
                        (o) => o.userId === sub.userId,
                      );
                      const isExpanded = expandedUserId === sub.userId;
                      const isActiveLike =
                        sub.status === 'Active' ||
                        sub.status === 'Active (Sandbox)' ||
                        sub.status === 'Trial';
                      const canAdminCancel =
                        sub.status !== 'Cancelled' &&
                        !(
                          sub.planId === 'free' &&
                          (sub.status === 'Free' || sub.status === 'Pending')
                        );

                      return (
                        <React.Fragment key={sub.id}>
                          <tr className="hover:bg-[#151B26]/50">
                            <td className="py-3 px-5 font-mono text-[#F1F5F9]">
                              {sub.userEmail}
                            </td>
                            <td className="py-3 px-4 uppercase font-mono font-semibold text-[#60A5FA]">
                              {sub.planId}
                            </td>
                            <td
                              className={`py-3 px-4 font-semibold ${
                                isActiveLike
                                  ? 'text-[#10B981]'
                                  : sub.status === 'Pending'
                                  ? 'text-[#F59E0B]'
                                  : sub.status === 'Cancelled' || sub.status === 'Expired'
                                  ? 'text-[#EF4444]'
                                  : 'text-[#94A3B8]'
                              }`}
                            >
                              {sub.status}
                            </td>
                            <td className="py-3 px-4 capitalize text-[#CBD5E1]">
                              {sub.billingPeriod}
                            </td>
                            <td className="py-3 px-4 font-mono text-[#94A3B8] tabular-nums">
                              <div>{sub.startedAt.slice(0, 10)}</div>
                              {sub.expiresAt && (
                                <div className="text-[10px] text-[#64748B]">
                                  Exp {sub.expiresAt.slice(0, 10)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums">
                              {sub.status === 'Cancelled' || sub.cancelledAt ? (
                                <span className="text-[#EF4444]">
                                  Cancelled{' '}
                                  {sub.cancelledAt ? `(${sub.cancelledAt.slice(0, 10)})` : ''}
                                </span>
                              ) : (
                                <span className="text-[#94A3B8]">Not Cancelled</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedUserId(isExpanded ? null : sub.userId)
                                }
                                className="px-2.5 py-1 rounded border border-[#242D3D] bg-[#0A0D12] hover:border-[#3B82F6]/50 text-[#CBD5E1] font-mono text-[11px] cursor-pointer whitespace-nowrap"
                              >
                                {isExpanded
                                  ? `Hide (${userOrders.length})`
                                  : `View (${userOrders.length})`}
                              </button>
                            </td>
                            <td className="py-3 px-5 text-right">
                              {canAdminCancel ? (
                                <button
                                  type="button"
                                  disabled={cancellingUserId === sub.userId}
                                  onClick={() =>
                                    void handleAdminCancelSub(sub.userId, sub.userEmail)
                                  }
                                  className="px-2.5 py-1 rounded border border-[#EF4444]/35 text-[#FCA5A5] hover:bg-[#EF4444]/10 text-[11px] font-medium cursor-pointer whitespace-nowrap disabled:opacity-50"
                                >
                                  {cancellingUserId === sub.userId
                                    ? 'Cancelling...'
                                    : 'Cancel Sub'}
                                </button>
                              ) : (
                                <span className="text-[11px] text-[#64748B]">—</span>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-[#0B0F17]">
                              <td colSpan={8} className="px-5 py-3.5">
                                <div className="text-[11px] font-semibold text-[#94A3B8] mb-2">
                                  Sandbox Transaction History · {sub.userEmail}
                                </div>
                                {userOrders.length === 0 ? (
                                  <div className="text-xs text-[#64748B]">
                                    No sandbox transactions recorded for this user yet.
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto rounded border border-[#1E2634]">
                                    <table className="w-full text-[11px]">
                                      <thead>
                                        <tr className="bg-[#11161F] border-b border-[#1E2634] text-[#64748B] text-left">
                                          <th className="py-2 px-3">Order ID</th>
                                          <th className="py-2 px-3">Plan &amp; Period</th>
                                          <th className="py-2 px-3 text-right">Amount (USD)</th>
                                          <th className="py-2 px-3">Status</th>
                                          <th className="py-2 px-3">Sandbox Ref</th>
                                          <th className="py-2 px-3">Created</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#1E2634]">
                                        {userOrders.map((ord) => (
                                          <tr key={ord.id}>
                                            <td className="py-2 px-3 font-mono text-[#F1F5F9]">
                                              {ord.id}
                                            </td>
                                            <td className="py-2 px-3 capitalize text-[#CBD5E1]">
                                              {ord.planId} · {ord.billingPeriod}
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F1F5F9]">
                                              ${ord.usdAmount.toFixed(2)}
                                            </td>
                                            <td className="py-2 px-3 font-semibold text-[#CBD5E1]">
                                              {ord.status}
                                            </td>
                                            <td className="py-2 px-3 font-mono text-[#94A3B8]">
                                              {ord.sandboxReference ?? '—'}
                                            </td>
                                            <td className="py-2 px-3 font-mono text-[#94A3B8] tabular-nums">
                                              {ord.createdAt.slice(0, 19).replace('T', ' ')}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Sandbox Transaction History Summary inside Subscription Management */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242D3D] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                Sandbox Transaction History (Latest Orders)
              </h3>
              <span className="text-[11px] font-mono text-[#64748B]">
                {(overview?.orders ?? []).length} total sandbox transaction(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#242D3D] bg-[#0D1219] text-[#64748B] text-left">
                    <th className="py-2.5 px-5 font-medium">Order ID</th>
                    <th className="py-2.5 px-4 font-medium">User</th>
                    <th className="py-2.5 px-4 font-medium">Plan &amp; Period</th>
                    <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Sandbox Ref</th>
                    <th className="py-2.5 px-5 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2634]">
                  {(overview?.orders ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[#64748B]">
                        No sandbox transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    (overview?.orders ?? []).slice(0, 12).map((ord) => (
                      <tr key={ord.id} className="hover:bg-[#151B26]/50">
                        <td className="py-2.5 px-5 font-mono text-[#F1F5F9]">{ord.id}</td>
                        <td className="py-2.5 px-4 font-mono text-[#CBD5E1]">{ord.userEmail}</td>
                        <td className="py-2.5 px-4 capitalize text-[#CBD5E1]">
                          {ord.planId} · {ord.billingPeriod}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#F1F5F9]">
                          ${ord.usdAmount.toFixed(2)} USD
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-[#CBD5E1]">{ord.status}</td>
                        <td className="py-2.5 px-4 font-mono text-[#94A3B8]">
                          {ord.sandboxReference ?? '—'}
                        </td>
                        <td className="py-2.5 px-5 font-mono text-[#94A3B8] tabular-nums">
                          {ord.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Orders Table (All / Pending / Failed) */}
      {(activeTab === 'all-orders' ||
        activeTab === 'pending' ||
        activeTab === 'failed') && (
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#242D3D] bg-[#0D1219] text-[#64748B] text-left">
                  <th className="py-3 px-5 font-medium">Order / Reference</th>
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Plan</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2634]">
                {displayedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#64748B]">
                      No transactions match this filter.
                    </td>
                  </tr>
                ) : (
                  displayedOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#151B26]/50">
                      <td className="py-3 px-5 font-mono">
                        <div className="text-[#F1F5F9]">{ord.id}</div>
                        {ord.sandboxReference && (
                          <div className="text-[11px] text-[#64748B]">
                            {ord.sandboxReference}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#CBD5E1]">
                        {ord.userEmail}
                      </td>
                      <td className="py-3 px-4 capitalize text-[#CBD5E1]">
                        {ord.planId} · {ord.billingPeriod}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F1F5F9]">
                        ${ord.usdAmount.toFixed(2)} USD
                      </td>
                      <td className="py-3 px-4 text-[#94A3B8]">
                        {ord.paymentMethodLabel}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#CBD5E1]">
                        {ord.status}
                      </td>
                      <td className="py-3 px-5 font-mono text-[#94A3B8] tabular-nums">
                        {ord.expiresAt.slice(0, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Audit Logs */}
      {activeTab === 'audit' && (
        <section className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#242D3D] bg-[#0D1219] text-[#64748B] text-left">
                  <th className="py-3 px-5 font-medium">Timestamp</th>
                  <th className="py-3 px-4 font-medium">Actor</th>
                  <th className="py-3 px-4 font-medium">Action</th>
                  <th className="py-3 px-5 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2634]">
                {(overview?.auditLogs ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#64748B]">
                      No billing audit log entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  (overview?.auditLogs ?? []).map((log) => (
                    <tr key={log.id} className="hover:bg-[#151B26]/50">
                      <td className="py-2.5 px-5 font-mono text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {log.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#CBD5E1]">
                        {log.actorEmail} ({log.actorRole})
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#60A5FA] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-5 text-[#CBD5E1]">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
