import React, { useState } from 'react';
import { LogIn, LogOut, ShieldCheck, UserCheck, UserPlus, X } from 'lucide-react';
import { BillingSessionUser, PlanId } from '../../types/billing';

interface BillingSessionBarProps {
  user: BillingSessionUser | null;
  activePlanId: PlanId;
  subscriptionStatus?: string;
  loading: boolean;
  onStartDemoSession: () => Promise<void>;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string, displayName: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const BillingSessionBar: React.FC<BillingSessionBarProps> = ({
  user,
  activePlanId,
  subscriptionStatus,
  loading,
  onStartDemoSession,
  onLogin,
  onRegister,
  onLogout,
}) => {
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (authModalMode === 'login') {
        await onLogin(email, password);
      } else if (authModalMode === 'register') {
        await onRegister(email, password, displayName);
      }
      setAuthModalMode(null);
      setEmail('');
      setPassword('');
      setDisplayName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user ? (
            <>
              <UserCheck className="w-4 h-4 text-[#10B981] shrink-0" />
              <div className="min-w-0 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[#F1F5F9] font-medium">
                  <span className="truncate">{user.displayName}</span>
                  <span className="text-[#475569]">·</span>
                  <span className="font-mono text-[#94A3B8] truncate">{user.email}</span>
                  <span className="text-[#475569]">·</span>
                  <span className="uppercase font-mono text-[11px] text-[#60A5FA]">
                    {activePlanId} plan
                  </span>
                  {subscriptionStatus && (
                    <>
                      <span className="text-[#475569]">·</span>
                      <span
                        className={`font-mono text-[11px] ${
                          subscriptionStatus === 'Active (Sandbox)' ||
                          subscriptionStatus === 'Active'
                            ? 'text-[#10B981]'
                            : subscriptionStatus === 'Cancelled' ||
                              subscriptionStatus === 'Expired'
                            ? 'text-[#EF4444]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {subscriptionStatus}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Session verified via server-side Bearer token · Sandbox billing mode
                </p>
              </div>
            </>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4 text-[#3B82F6] shrink-0" />
              <div className="text-xs">
                <div className="text-[#F1F5F9] font-medium">
                  MyTradeMetrics Account Session Required for Checkout &amp; Plan Management
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                  Start a MyTradeMetrics Sandbox Trader workspace or sign in to isolate orders and entitlements per user.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!user ? (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onStartDemoSession()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Start Sandbox Session</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAuthModalMode('login');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAuthModalMode('register');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAuthModalMode('login');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Switch User</span>
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242D3D] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          )}
        </div>
      </section>

      {authModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            authModalMode === 'login'
              ? 'Sign in to MyTradeMetrics'
              : 'Create MyTradeMetrics Account'
          }
        >
          <div className="w-full max-w-md rounded-xl border border-[#242D3D] bg-[#11161F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
                {authModalMode === 'login'
                  ? 'Sign In to MyTradeMetrics'
                  : 'Create MyTradeMetrics Account'}
              </h3>
              <button
                type="button"
                onClick={() => setAuthModalMode(null)}
                className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {authModalMode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Trader Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Alex Morgan"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@example.com"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Password {authModalMode === 'register' ? '(min 6 characters)' : ''}
                </label>
                <input
                  type="password"
                  required
                  minLength={authModalMode === 'register' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthModalMode(authModalMode === 'login' ? 'register' : 'login');
                  }}
                  className="text-xs text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
                >
                  {authModalMode === 'login'
                    ? 'Need an account? Register'
                    : 'Already registered? Sign in'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting
                    ? 'Verifying...'
                    : authModalMode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
