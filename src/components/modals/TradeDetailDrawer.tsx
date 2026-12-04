import React, { useState } from 'react';
import { Brain, CheckSquare, Edit3, Layers, Square, Trash2, X } from 'lucide-react';
import {
  MT5Account,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from '../../types/trading';
import {
  DEFAULT_STRATEGY_LIBRARY,
  resolveTradeStrategyDisplay,
} from '../../data/strategyLibrary';
import { formatCurrency, formatPrice, getTradeOutcome } from '../../utils/analytics';
import { computePsychologyScores } from '../../utils/psychologyAnalytics';

interface TradeDetailDrawerProps {
  trade: Trade;
  account?: MT5Account;
  strategyLibrary?: StrategyLibrary;
  psychologyRecord?: TradePsychologyRecord;
  onAssessPsychology?: (trade: Trade) => void;
  onClose: () => void;
  onEdit: (trade: Trade) => void;
  onDelete: (id: string) => void;
}

export const TradeDetailDrawer: React.FC<TradeDetailDrawerProps> = ({
  trade,
  account,
  strategyLibrary = DEFAULT_STRATEGY_LIBRARY,
  psychologyRecord,
  onAssessPsychology,
  onClose,
  onEdit,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const outcome = getTradeOutcome(trade);
  const ict = trade.ictContext;
  const strategyDisplay = resolveTradeStrategyDisplay(trade, strategyLibrary);
  const psyScores = psychologyRecord
    ? computePsychologyScores(psychologyRecord)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Trade Details"
    >
      <div
        className="w-full max-w-lg h-full bg-[#11161F] border-l border-[#242D3D] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#F1F5F9] font-display">
                {trade.symbol}
              </h2>
              <span className="text-xs text-[#64748B]">·</span>
              <span
                className={`text-xs font-semibold ${
                  trade.side === 'Long' ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {trade.side.toUpperCase()}
              </span>
              <span className="text-xs text-[#64748B]">·</span>
              <span className="text-xs text-[#94A3B8]">{trade.assetClass}</span>
            </div>
            <div className="text-xs font-mono text-[#64748B] tabular-nums mt-0.5">
              {trade.date} · {trade.time} · {trade.session}
            </div>
            <div className="text-[11px] text-[#94A3B8] mt-0.5">
              {account?.label ?? trade.accountId} · {trade.dataSource}
              {trade.ticketId ? ` · #${trade.ticketId}` : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade detail"
            className="p-1.5 text-[#94A3B8] hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {/* P&L Hero Block */}
          <div className="p-5 rounded-lg border border-[#242D3D] bg-[#0A0D12] flex items-center justify-between">
            <div>
              <div className="text-xs text-[#94A3B8]">Net Realized P&L</div>
              <div
                className={`text-2xl font-mono font-bold tabular-nums mt-1 ${
                  trade.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {formatCurrency(trade.netPnl, true)}
              </div>
              <div className="text-xs font-mono text-[#64748B] tabular-nums mt-1">
                Gross {formatCurrency(trade.grossPnl, true)} · Comm{' '}
                {formatCurrency(trade.commission)} · Swap {formatCurrency(trade.swap, true)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#94A3B8]">Outcome</div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                  trade.rMultiple >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {trade.rMultiple >= 0 ? '+' : ''}
                {trade.rMultiple.toFixed(2)}R
              </div>
              <div className="text-xs font-mono text-[#CBD5E1] mt-1">
                {outcome.toUpperCase()} · Grade {strategyDisplay.setupGrade}
              </div>
            </div>
          </div>

          {/* 5-Level Strategy & Setup Classification */}
          <div className="pt-1 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-[#3B82F6]" />
                <h3 className="text-xs font-semibold text-[#94A3B8]">
                  Strategy & Setup Hierarchy
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#CBD5E1]">
                Grade {strategyDisplay.setupGrade} · {strategyDisplay.executionType}
              </span>
            </div>

            {strategyDisplay.isLegacyUnassigned ? (
              <div className="p-3.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#FDE68A]">
                    Legacy Setup Label: {trade.setup || 'Unassigned'}
                  </div>
                  <p className="text-[11px] text-[#FDE68A]/80 mt-0.5">
                    This record does not have a 5-level strategy hierarchy assigned yet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEdit(trade)}
                  className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0A0D12] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Assign Strategy Hierarchy
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">L1 · Main Strategy</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {strategyDisplay.mainStrategyName}
                  </span>
                </div>
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">L2 · Setup Category</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {strategyDisplay.categoryName}
                  </span>
                </div>
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">L3 · Setup</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {strategyDisplay.setupName}
                  </span>
                </div>
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">L4 · Setup Variant</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {strategyDisplay.variantName}
                  </span>
                </div>
              </div>
            )}

            {trade.setupNotes && (
              <div className="p-3 rounded border border-[#1E2634] bg-[#0D1219] text-xs">
                <span className="text-[#64748B] block mb-1">Setup Execution Notes</span>
                <p className="text-[#E2E8F0] leading-relaxed">{trade.setupNotes}</p>
              </div>
            )}

            {trade.setupChecklist && trade.setupChecklist.length > 0 && (
              <div className="p-3 rounded border border-[#1E2634] bg-[#0D1219] space-y-1.5">
                <span className="text-xs text-[#64748B] block">
                  Setup Rules Checklist (
                  {trade.setupChecklist.filter((c) => c.checked).length}/
                  {trade.setupChecklist.length})
                </span>
                {trade.setupChecklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2 text-xs text-[#CBD5E1]"
                  >
                    {item.checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-[#475569] shrink-0 mt-0.5" />
                    )}
                    <span className={item.checked ? 'text-[#F1F5F9]' : 'text-[#64748B]'}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Execution Specs */}
          <div>
            <h3 className="text-xs font-semibold text-[#94A3B8] mb-3">
              Execution Specifications
            </h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                { label: 'Entry Price', value: formatPrice(trade.entryPrice, trade.assetClass) },
                { label: 'Exit Price', value: formatPrice(trade.exitPrice, trade.assetClass) },
                { label: 'Stop Loss', value: formatPrice(trade.stopLoss, trade.assetClass) },
                { label: 'Position Size', value: `${trade.quantity} (×${trade.multiplier})` },
                { label: 'Initial Risk', value: formatCurrency(trade.riskAmount) },
                { label: 'Playbook Setup', value: strategyDisplay.setupName },
                { label: 'Mistake Flag', value: trade.mistake },
                { label: 'Setup Grade', value: strategyDisplay.setupGrade },
              ].map((row) => (
                <div
                  key={row.label}
                  className="p-3 rounded-lg border border-[#1E2634] bg-[#0D1219]"
                >
                  <div className="text-xs text-[#64748B]">{row.label}</div>
                  <div className="font-mono text-sm font-medium text-[#F1F5F9] tabular-nums mt-0.5 truncate">
                    {row.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ICT / SMC Strategy Context */}
          {ict && (
            <div className="pt-4 border-t border-[#242D3D] space-y-3">
              <h3 className="text-xs font-semibold text-[#94A3B8]">
                ICT / SMC Market Context
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">HTF / Daily Bias</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {ict.htfBias} / {ict.dailyBias}
                  </span>
                </div>
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">Dealing Range Zone</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {ict.dealingRangeZone}
                  </span>
                </div>
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">Market Structure</span>
                  <span className="font-medium text-[#F1F5F9]">
                    {ict.marketStructure}
                  </span>
                </div>
                <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] block">Killzone</span>
                  <span className="font-medium text-[#F1F5F9]">{ict.killzone}</span>
                </div>
              </div>

              {ict.pdArrays.length > 0 && (
                <div className="text-xs text-[#CBD5E1]">
                  <span className="text-[#64748B]">Confluences: </span>
                  {ict.pdArrays.join(' · ')}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                <div className="p-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] font-sans block">Asian H / L</span>
                  <span className="text-[#CBD5E1]">
                    {ict.asianRange.high ?? '—'} / {ict.asianRange.low ?? '—'}
                  </span>
                </div>
                <div className="p-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] font-sans block">London H / L</span>
                  <span className="text-[#CBD5E1]">
                    {ict.londonRange.high ?? '—'} / {ict.londonRange.low ?? '—'}
                  </span>
                </div>
                <div className="p-2 rounded border border-[#1E2634] bg-[#0D1219]">
                  <span className="text-[#64748B] font-sans block">NY Range</span>
                  <span className="text-[#CBD5E1]">
                    {ict.nyRange.high ?? '—'} / {ict.nyRange.low ?? '—'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Trade Psychology & Behavioral Process Scores */}
          <div className="pt-4 border-t border-[#242D3D] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="w-3.5 h-3.5 text-[#3B82F6]" />
                <h3 className="text-xs font-semibold text-[#94A3B8]">
                  Trade Psychology & Process Scores
                </h3>
              </div>
              {onAssessPsychology && (
                <button
                  type="button"
                  onClick={() => onAssessPsychology(trade)}
                  className="text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
                >
                  {psychologyRecord ? 'Edit Assessment' : 'Assess Psychology'}
                </button>
              )}
            </div>

            {psychologyRecord && psyScores ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    { label: 'Control', val: psyScores.emotionalControl },
                    { label: 'Rules', val: psyScores.ruleAdherence },
                    { label: 'Patience', val: psyScores.patience },
                    { label: 'Exec Quality', val: psyScores.executionQuality },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219]"
                    >
                      <span className="text-[11px] text-[#64748B] block">{item.label}</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          item.val === null
                            ? 'text-[#64748B]'
                            : item.val >= 7.5
                            ? 'text-[#10B981]'
                            : item.val >= 5
                            ? 'text-[#F59E0B]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {item.val !== null ? `${item.val.toFixed(1)}/10` : '—'}
                      </span>
                    </div>
                  ))}
                </div>

                {(psychologyRecord.preTrade?.emotionalState ||
                  psychologyRecord.postTrade?.emotionAfterClosing) && (
                  <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219] text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#94A3B8]">
                      Pre-Trade:{' '}
                      <strong className="text-[#F1F5F9]">
                        {psychologyRecord.preTrade?.emotionalState ?? '—'}
                      </strong>
                    </span>
                    <span className="text-[#94A3B8]">
                      Post-Close:{' '}
                      <strong className="text-[#F1F5F9]">
                        {psychologyRecord.postTrade?.emotionAfterClosing ?? '—'}
                      </strong>
                    </span>
                  </div>
                )}

                {psychologyRecord.execution?.ruleViolations &&
                  psychologyRecord.execution.ruleViolations.length > 0 && (
                    <div className="p-2.5 rounded border border-[#F59E0B]/30 bg-[#F59E0B]/5 text-xs text-[#FDE68A]">
                      Rule Violations: {psychologyRecord.execution.ruleViolations.join(', ')}
                    </div>
                  )}

                {psychologyRecord.postTrade?.lessonsLearned && (
                  <div className="p-2.5 rounded border border-[#1E2634] bg-[#0D1219] text-xs">
                    <span className="text-[#64748B] block mb-1">Post-Trade Lesson</span>
                    <p className="text-[#CBD5E1] leading-relaxed">
                      {psychologyRecord.postTrade.lessonsLearned}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-lg border border-dashed border-[#242D3D] bg-[#0D1219] flex items-center justify-between gap-3">
                <span className="text-xs text-[#64748B]">
                  No behavioral assessment recorded for this execution yet.
                </span>
                {onAssessPsychology && (
                  <button
                    type="button"
                    onClick={() => onAssessPsychology(trade)}
                    className="px-3 py-1.5 rounded-md bg-[#171D28] border border-[#242D3D] hover:border-[#3B82F6] text-xs font-medium text-[#F1F5F9] whitespace-nowrap cursor-pointer"
                  >
                    Assess Trade
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-4 pt-4 border-t border-[#242D3D]">
            <div>
              <h3 className="text-xs font-semibold text-[#94A3B8] mb-1.5">
                Trade Thesis & Execution Notes
              </h3>
              <p className="text-sm text-[#E2E8F0] leading-relaxed">
                {trade.notes || 'No execution notes recorded for this trade.'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#94A3B8] mb-1.5">
                Lessons & Review
              </h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">
                {trade.lessons || 'No post-trade takeaway recorded.'}
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#242D3D] bg-[#0E131B] flex items-center justify-between gap-3">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDelete(trade.id)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[#242D3D] text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#242D3D] text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Trade</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(trade)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Edit Execution</span>
          </button>
        </div>
      </div>
    </div>
  );
};
