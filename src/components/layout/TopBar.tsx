import React from 'react';
import { Menu, Plus } from 'lucide-react';
import { NavView } from '../../types/trading';
import { formatCurrency } from '../../utils/analytics';

interface TopBarProps {
  activeView: NavView;
  onOpenMobileNav: () => void;
  onOpenNewTrade: () => void;
  currentEquity: number;
  tradeCount: number;
  scopeSummary: string;
}

const VIEW_TITLES: Record<NavView, string> = {
  dashboard: 'Dashboard',
  history: 'Trade History',
  analytics: 'Performance Analytics',
  calendar: 'Trading Calendar',
  psychology: 'Psychology Journal',
  reports: 'MT5 Summary Reports',
  library: 'Setup Library',
  accounts: 'MT5 Broker Accounts',
  pricing: 'Plans & Pricing',
  checkout: 'Crypto Checkout',
  billing: 'Billing & Subscription',
  'admin-billing': 'Admin Billing Console',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onOpenMobileNav,
  onOpenNewTrade,
  currentEquity,
  tradeCount,
  scopeSummary,
}) => {
  return (
    <header className="sticky top-0 z-30 h-16 bg-[#0A0D12]/90 backdrop-blur-md border-b border-[#242D3D] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 text-[#94A3B8] hover:text-[#F1F5F9] rounded-lg hover:bg-[#141A24] transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-[#64748B] hidden sm:inline whitespace-nowrap">
            MyTradeMetrics
          </span>
          <span className="text-[#475569] hidden sm:inline">/</span>
          <h1 className="text-base font-semibold text-[#F1F5F9] truncate font-display">
            {VIEW_TITLES[activeView]}
          </h1>
          <span className="hidden md:inline text-[#475569]">·</span>
          <span className="hidden md:inline text-xs text-[#94A3B8] truncate max-w-[200px]">
            {scopeSummary}
          </span>
          <span className="hidden lg:inline text-[#475569]">·</span>
          <span className="hidden lg:inline text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap">
            {tradeCount} trades
          </span>
        </div>
      </div>

      <div className="flex items-center gap-5 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-xs text-[#94A3B8]">
          <span>Equity</span>
          <span className="font-mono font-semibold text-[#F1F5F9] tabular-nums">
            {formatCurrency(currentEquity)}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenNewTrade}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] active:bg-[#1D4ED8] text-white text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Log Trade</span>
        </button>
      </div>
    </header>
  );
};
