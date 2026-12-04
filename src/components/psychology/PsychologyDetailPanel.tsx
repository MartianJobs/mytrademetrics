import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Edit3,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  UnifiedJournalItem,
  getEmotionBadgeStyles,
  scoreColorClass,
} from '../../utils/psychologyJournalHelpers';

interface PsychologyDetailPanelProps {
  item: UnifiedJournalItem;
  onEdit: (item: UnifiedJournalItem) => void;
  onDelete: (item: UnifiedJournalItem) => void;
  onClose: () => void;
}

const YesNoLabel: React.FC<{ val: boolean | null; invertGood?: boolean }> = ({
  val,
  invertGood = false,
}) => {
  if (val === null) return <span className="text-[#64748B]">Not recorded</span>;
  const good = invertGood ? !val : val;
  return (
    <span className={good ? 'text-[#10B981] font-medium' : 'text-[#F59E0B] font-medium'}>
      {val ? 'Yes' : 'No'}
    </span>
  );
};

export const PsychologyDetailPanel: React.FC<PsychologyDetailPanelProps> = ({
  item,
  onEdit,
  onDelete,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const preStyle = getEmotionBadgeStyles(item.preEmotion);
  const postStyle = getEmotionBadgeStyles(item.postReaction);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Psychology Entry Details"
    >
      <div className="w-full max-w-xl bg-[#0D1117] border-l border-[#242D3D] h-full flex flex-col shadow-2xl">
        {/* Header */}
        <header className="px-5 py-4 border-b border-[#242D3D] bg-[#11161F] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#94A3B8] font-mono tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>
                {item.date} · {item.time}
              </span>
              <span>·</span>
              <span className="truncate">{item.accountLabel}</span>
            </div>
            <h2 className="text-base font-semibold text-[#F1F5F9] font-display mt-1 truncate">
              {item.tradeSymbol
                ? `${item.tradeSymbol}${item.tradeSide ? ` (${item.tradeSide})` : ''}`
                : item.phaseLabel || 'Session Mindset Entry'}
            </h2>
            {(item.strategyLabel || item.setupLabel) && (
              <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                {[item.strategyLabel, item.setupLabel].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
            aria-label="Close detail panel"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Score Strip */}
          <section className="grid grid-cols-4 gap-2.5">
            {[
              { label: 'Control', val: item.emotionalControlScore },
              { label: 'Rules', val: item.ruleAdherenceScore },
              { label: 'Patience', val: item.patienceScore },
              { label: 'Execution', val: item.executionQualityScore },
            ].map((sc) => (
              <div
                key={sc.label}
                className="rounded-lg border border-[#242D3D] bg-[#11161F] px-3 py-2.5"
              >
                <div className="text-[11px] text-[#94A3B8]">{sc.label}</div>
                <div
                  className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${scoreColorClass(
                    sc.val,
                  )}`}
                >
                  {sc.val !== null ? sc.val.toFixed(1) : '—'}
                </div>
              </div>
            ))}
          </section>

          {/* Linked Trade Context (if present) */}
          {item.tradeId && (
            <section className="rounded-lg border border-[#242D3D] bg-[#11161F] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <ShieldCheck className="w-4 h-4 text-[#3B82F6]" />
                <span>Linked Trade Outcome (Contextual Only)</span>
              </div>
              <div className="font-mono tabular-nums flex items-center gap-3">
                {item.tradeOutcome && (
                  <span
                    className={
                      item.tradeOutcome === 'Win'
                        ? 'text-[#10B981] font-semibold'
                        : item.tradeOutcome === 'Loss'
                        ? 'text-[#EF4444] font-semibold'
                        : 'text-[#94A3B8]'
                    }
                  >
                    {item.tradeOutcome}
                  </span>
                )}
                {typeof item.tradeRMultiple === 'number' && (
                  <span className="text-[#CBD5E1]">
                    {item.tradeRMultiple >= 0 ? '+' : ''}
                    {item.tradeRMultiple.toFixed(2)}R
                  </span>
                )}
                {typeof item.tradeNetPnl === 'number' && (
                  <span
                    className={item.tradeNetPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}
                  >
                    {item.tradeNetPnl >= 0 ? '+' : ''}${item.tradeNetPnl.toFixed(2)}
                  </span>
                )}
              </div>
            </section>
          )}

          {/* Pre-Trade Details */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#F1F5F9] uppercase tracking-wider">
              Pre-Trade Psychology
            </h3>

            <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
              <div>
                <span className="text-[#64748B] block">Emotional State</span>
                <span className={`font-medium mt-0.5 inline-block ${preStyle.text}`}>
                  {item.preEmotion ?? 'Not recorded'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block">Planned Trade</span>
                <div className="mt-0.5">
                  <YesNoLabel val={item.plannedTrade} />
                </div>
              </div>
              <div>
                <span className="text-[#64748B] block">Confidence / Stress / Focus</span>
                <span className="font-mono text-[#CBD5E1] tabular-nums mt-0.5 inline-block">
                  {item.confidence1to5 ?? '—'}/5 · {item.stress1to5 ?? '—'}/5 ·{' '}
                  {item.focus1to5 ?? '—'}/5
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block">Felt Pressure to Trade</span>
                <div className="mt-0.5">
                  <YesNoLabel val={item.feltPressure} invertGood />
                </div>
              </div>
            </div>

            {item.motivation && (
              <div className="pt-2 border-t border-[#1E2634] text-xs">
                <span className="text-[#64748B] block mb-1">Motivation</span>
                <p className="text-[#CBD5E1] leading-relaxed">{item.motivation}</p>
              </div>
            )}
          </section>

          {/* During-Trade Details */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#F1F5F9] uppercase tracking-wider">
              During-Trade Execution
            </h3>

            <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
              <div>
                <span className="text-[#64748B] block">Followed Planned Rules</span>
                <span
                  className={`font-medium mt-0.5 inline-block ${
                    item.followedPlannedRules === 'Yes'
                      ? 'text-[#10B981]'
                      : item.followedPlannedRules === 'Partially'
                      ? 'text-[#F59E0B]'
                      : item.followedPlannedRules === 'No'
                      ? 'text-[#EF4444]'
                      : 'text-[#64748B]'
                  }`}
                >
                  {item.followedPlannedRules ?? 'Not recorded'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block">Interfered With Trade</span>
                <div className="mt-0.5">
                  <YesNoLabel val={item.interferedWithTrade} invertGood />
                </div>
              </div>
              <div>
                <span className="text-[#64748B] block">Execution Emotion</span>
                <span className="text-[#CBD5E1] mt-0.5 inline-block">
                  {item.duringEmotion ?? 'Not recorded'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block">Urge to Change / Close Early</span>
                <div className="mt-0.5">
                  <YesNoLabel val={item.urgeToChangePlan} invertGood />
                </div>
              </div>
            </div>

            {item.mistakes.length > 0 && (
              <div className="pt-2 border-t border-[#1E2634] text-xs">
                <span className="text-[#64748B] block mb-1">Behavioral Mistakes</span>
                <p className="text-[#FCA5A5] font-medium">{item.mistakes.join(' · ')}</p>
              </div>
            )}

            {item.notes && (
              <div className="pt-2 border-t border-[#1E2634] text-xs">
                <span className="text-[#64748B] block mb-1">Execution Notes</span>
                <p className="text-[#CBD5E1] leading-relaxed">{item.notes}</p>
              </div>
            )}
          </section>

          {/* Post-Trade Details */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#F1F5F9] uppercase tracking-wider">
              Post-Trade Reflection
            </h3>

            <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
              <div>
                <span className="text-[#64748B] block">Emotional Reaction</span>
                <span className={`font-medium mt-0.5 inline-block ${postStyle.text}`}>
                  {item.postReaction ?? 'Not recorded'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B] block">Affected Next Decision</span>
                <div className="mt-0.5">
                  <YesNoLabel val={item.affectedNextDecision} invertGood />
                </div>
              </div>
              <div className="col-span-2">
                <span className="text-[#64748B] block">
                  Execution Disciplined Regardless of Outcome
                </span>
                <div className="mt-0.5 flex items-center gap-1.5">
                  {item.disciplinedRegardlessOfOutcome === true && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                  )}
                  <YesNoLabel val={item.disciplinedRegardlessOfOutcome} />
                </div>
              </div>
            </div>

            {item.whatLearned && (
              <div className="pt-2 border-t border-[#1E2634] text-xs">
                <span className="text-[#64748B] block mb-1">What I Learned</span>
                <p className="text-[#CBD5E1] leading-relaxed">{item.whatLearned}</p>
              </div>
            )}

            {item.whatToImprove && (
              <div className="pt-2 border-t border-[#1E2634] text-xs">
                <span className="text-[#64748B] block mb-1">Next-Time Improvement</span>
                <p className="text-[#CBD5E1] leading-relaxed">{item.whatToImprove}</p>
              </div>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        <footer className="px-5 py-3.5 border-t border-[#242D3D] bg-[#11161F] flex items-center justify-between gap-3 shrink-0">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EF4444]/30 text-xs font-medium text-[#FCA5A5] hover:bg-[#EF4444]/10 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Entry</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                <AlertTriangle className="w-3.5 h-3.5" />
                Confirm delete?
              </span>
              <button
                type="button"
                onClick={() => onDelete(item)}
                className="px-2.5 py-1.5 rounded bg-[#EF4444] text-white font-medium cursor-pointer whitespace-nowrap"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1.5 rounded border border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Entry</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
