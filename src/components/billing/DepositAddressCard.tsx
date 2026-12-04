import React, { useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Shield } from 'lucide-react';

interface DepositAddressCardProps {
  depositAddressLabel: string;
  depositAddressPlaceholder: string;
  networkLabel: string;
  onCopied: (message: string) => void;
}

export const DepositAddressCard: React.FC<DepositAddressCardProps> = ({
  depositAddressLabel,
  depositAddressPlaceholder,
  networkLabel,
  onCopied,
}) => {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(depositAddressPlaceholder);
      } else if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
        document.execCommand('copy');
      }
      setCopied(true);
      onCopied('Sandbox deposit address placeholder copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
      onCopied('Selected address field—press Ctrl+C / Cmd+C to copy.');
    }
  };

  return (
    <section
      aria-label="Sandbox Deposit Address"
      className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-[#F59E0B] tracking-wide">
            {depositAddressLabel}
          </div>
          <p className="text-xs text-[#94A3B8]">
            Supported Network: <span className="text-[#F1F5F9] font-medium">{networkLabel}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Address Copied' : 'Copy Address'}</span>
        </button>
      </div>

      {/* Single non-truncated selectable address display */}
      <div className="rounded-lg border border-[#242D3D] bg-[#0A0D12] p-3.5">
        <div className="font-mono text-xs sm:text-sm text-[#F1F5F9] break-all select-all leading-relaxed">
          {depositAddressPlaceholder}
        </div>
      </div>

      {/* Fallback selectable read-only input */}
      <div>
        <label
          htmlFor="sandbox-deposit-address-input"
          className="block text-[11px] text-[#64748B] mb-1"
        >
          Selectable fallback field (click to highlight full placeholder)
        </label>
        <input
          id="sandbox-deposit-address-input"
          ref={inputRef}
          type="text"
          readOnly
          value={depositAddressPlaceholder}
          onClick={(e) => e.currentTarget.select()}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="TEST DEPOSIT ADDRESS — SANDBOX ONLY"
          className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#CBD5E1] focus:outline-none focus:border-[#3B82F6]"
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#1E2634] text-xs text-[#94A3B8]">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Sandbox mode active: never send real USDT or on-chain assets to a sandbox placeholder.
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] shrink-0">
          <Shield className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>BEP-20 Only</span>
        </div>
      </div>
    </section>
  );
};
