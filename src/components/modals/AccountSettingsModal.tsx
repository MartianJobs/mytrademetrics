import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { AccountSettings } from '../../types/trading';

interface AccountSettingsModalProps {
  settings: AccountSettings;
  onSave: (next: AccountSettings) => void;
  onResetDemoData: () => void;
  onClose: () => void;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  settings,
  onSave,
  onResetDemoData,
  onClose,
}) => {
  const [accountName, setAccountName] = useState(settings.accountName);
  const [startingBalance, setStartingBalance] = useState(
    String(settings.startingBalance),
  );
  const [dailyMaxLoss, setDailyMaxLoss] = useState(String(settings.dailyMaxLoss));
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedStart = Number(startingBalance);
    const parsedMaxLoss = Number(dailyMaxLoss);
    onSave({
      accountName: accountName.trim() || 'Margin Desk · Main',
      startingBalance: Number.isFinite(parsedStart) ? Math.max(0, parsedStart) : 100000,
      dailyMaxLoss: Number.isFinite(parsedMaxLoss) ? Math.max(0, parsedMaxLoss) : 1500,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between">
          <h2 id="settings-modal-title" className="text-base font-bold text-[#F1F5F9] font-display">
            MyTradeMetrics Workspace Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 text-[#94A3B8] hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Account Label
            </label>
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Starting Capital ($)
            </label>
            <input
              type="number"
              step="any"
              value={startingBalance}
              onChange={(e) => setStartingBalance(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Daily Max Loss Limit ($)
            </label>
            <input
              type="number"
              step="any"
              value={dailyMaxLoss}
              onChange={(e) => setDailyMaxLoss(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="pt-4 border-t border-[#242D3D]">
            {confirmReset ? (
              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30">
                <span className="text-xs text-[#F1F5F9]">Restore sample journal data?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-[#EF4444] text-white cursor-pointer"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 text-xs rounded bg-[#1E293B] text-[#CBD5E1] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Default Sample Dataset</span>
              </button>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
