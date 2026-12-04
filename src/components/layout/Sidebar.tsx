import React from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  CreditCard,
  FileText,
  History,
  Landmark,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import { MT5Account, NavView } from '../../types/trading';
import { formatCurrency } from '../../utils/analytics';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  accounts: MT5Account[];
  selectedAccountIds: string[];
  onToggleAccountScope: (accountId: string) => void;
  onSelectAllAccounts: () => void;
  scopedEquity: number;
  scopedNetPnl: number;
  onOpenAccountSettings: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'history', label: 'Trade History', icon: History },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'calendar', label: 'Trading Calendar', icon: CalendarDays },
  { id: 'psychology', label: 'Psychology Journal', icon: BookOpen },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'library', label: 'Setup Library', icon: Layers },
  { id: 'accounts', label: 'MT5 Accounts', icon: Landmark },
  { id: 'pricing', label: 'Plans & Pricing', icon: Tag },
  { id: 'billing', label: 'Billing & Plan', icon: CreditCard },
  { id: 'admin-billing', label: 'Admin Billing', icon: ShieldCheck },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  accounts,
  selectedAccountIds,
  onToggleAccountScope,
  onSelectAllAccounts,
  scopedEquity,
  scopedNetPnl,
  onOpenAccountSettings,
  mobileOpen,
  onCloseMobile,
}) => {
  const allSelected =
    accounts.length > 0 && selectedAccountIds.length === accounts.length;

  const content = (
    <div className="flex h-full flex-col bg-[#0E131B] border-r border-[#242D3D] w-[256px] select-none">
      {/* Brand Wordmark */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-[#242D3D] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('dashboard');
            onCloseMobile();
          }}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] rounded cursor-pointer min-w-0"
        >
          <span className="block text-lg font-bold tracking-tight text-[#F1F5F9] font-display whitespace-nowrap leading-tight">
            MyTradeMetrics
          </span>
          <span className="block text-[10px] font-medium text-[#64748B] truncate leading-tight mt-0.5">
            Track Your Trades. Understand Your Edge.
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
        aria-label="Primary Navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                isActive
                  ? 'bg-[#1A2332] text-[#F1F5F9] border border-[#2D3B52]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#141A24] border border-transparent'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-[#3B82F6]' : 'text-[#64748B]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {/* Multi-Account Scope Selector */}
        <div className="pt-4 mt-4 border-t border-[#1E2634] px-1">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-xs font-medium text-[#64748B]">
              Account Scope
            </span>
            <button
              type="button"
              onClick={onSelectAllAccounts}
              className={`text-[11px] font-medium cursor-pointer ${
                allSelected ? 'text-[#3B82F6]' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {allSelected ? 'All Active' : 'Select All'}
            </button>
          </div>
          <div className="space-y-1">
            {accounts.map((acc) => {
              const checked = selectedAccountIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onToggleAccountScope(acc.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#151D2B] text-[#F1F5F9]'
                      : 'text-[#64748B] hover:text-[#CBD5E1] hover:bg-[#141A24]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                        checked
                          ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                          : 'border-[#334155] bg-[#0A0D12]'
                      }`}
                    >
                      {checked && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span className="truncate">{acc.label}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                    {acc.accountNumberMasked.replace('•••• ', '')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Scoped Account Summary Footer */}
      <div className="p-4 border-t border-[#242D3D] shrink-0">
        <div className="rounded-lg border border-[#242D3D] bg-[#11161F] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-medium text-[#94A3B8] truncate">
              {selectedAccountIds.length === accounts.length
                ? `Combined (${accounts.length} Accts)`
                : accounts
                    .filter((a) => selectedAccountIds.includes(a.id))
                    .map((a) => a.label)
                    .join(', ') || 'No Account'}
            </span>
            <button
              type="button"
              onClick={onOpenAccountSettings}
              title="Workspace Settings"
              aria-label="Edit workspace settings"
              className="p-1 text-[#64748B] hover:text-[#F1F5F9] rounded transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-base font-mono font-semibold text-[#F1F5F9] tabular-nums">
            {formatCurrency(scopedEquity)}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-[#64748B]">Scoped Net P&L</span>
            <span
              className={`font-mono font-medium tabular-nums ${
                scopedNetPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
              }`}
            >
              {formatCurrency(scopedNetPnl, true)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
