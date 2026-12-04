import React, { useMemo, useState } from 'react';
import { HelpCircle, RotateCcw, X } from 'lucide-react';
import {
  EmotionalState,
  ExecutionPsychologyAssessment,
  MT5Account,
  MarketSession,
  PostTradeAssessment,
  PreTradeAssessment,
  PsychologyScoreOverrides,
  RuleViolationTag,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from '../../types/trading';
import {
  PRE_TRADE_EMOTIONS,
  RULE_VIOLATION_TAGS,
  SCORE_METHODOLOGIES,
  buildRecordMetadataFromTrade,
  computePsychologyScores,
} from '../../utils/psychologyAnalytics';
import { formatCurrency } from '../../utils/analytics';

interface ScaleRatingControlProps {
  label: string;
  hint?: string;
  value?: number;
  onChange: (val: number | undefined) => void;
  tone?: 'positive' | 'risk';
}

const ScaleRatingControl: React.FC<ScaleRatingControlProps> = ({
  label,
  hint,
  value,
  onChange,
  tone = 'positive',
}) => {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-medium text-[#CBD5E1]">{label}</span>
          {hint && <span className="text-[11px] text-[#64748B] ml-1.5">({hint})</span>}
        </div>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
          <span className="text-[#94A3B8]">
            {value !== undefined ? `${value}/10` : 'Unrated'}
          </span>
          {value !== undefined && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="text-[11px] font-sans text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-10 gap-1">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
          const active = value === n;
          let activeClass = 'bg-[#3B82F6] border-[#3B82F6] text-white';
          if (active && tone === 'risk') {
            activeClass =
              n >= 7
                ? 'bg-[#EF4444] border-[#EF4444] text-white'
                : n >= 4
                ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0A0D12]'
                : 'bg-[#10B981] border-[#10B981] text-[#052E16]';
          } else if (active && tone === 'positive') {
            activeClass =
              n >= 7
                ? 'bg-[#10B981] border-[#10B981] text-[#052E16]'
                : n >= 4
                ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                : 'bg-[#F59E0B] border-[#F59E0B] text-[#0A0D12]';
          }
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(active ? undefined : n)}
              className={`py-1.5 text-xs font-mono font-semibold rounded border transition-colors cursor-pointer ${
                active
                  ? activeClass
                  : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#334155]'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface TriBoolControlProps {
  label: string;
  value?: boolean;
  onChange: (val: boolean | undefined) => void;
  positiveIsYes?: boolean;
}

const TriBoolControl: React.FC<TriBoolControlProps> = ({
  label,
  value,
  onChange,
  positiveIsYes = true,
}) => {
  const yesActive = value === true;
  const noActive = value === false;

  const yesColor = positiveIsYes
    ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
    : 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]';
  const noColor = positiveIsYes
    ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
    : 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]';

  return (
    <div className="p-3 rounded-lg border border-[#1E2634] bg-[#0D1219] flex items-center justify-between gap-3">
      <span className="text-xs text-[#CBD5E1] leading-snug">{label}</span>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onChange(yesActive ? undefined : true)}
          className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer whitespace-nowrap ${
            yesActive
              ? yesColor
              : 'bg-[#0A0D12] border-[#242D3D] text-[#64748B] hover:text-[#CBD5E1]'
          }`}
        >
          Yes
        </button>
        <button
          type="button"
          onClick={() => onChange(noActive ? undefined : false)}
          className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer whitespace-nowrap ${
            noActive
              ? noColor
              : 'bg-[#0A0D12] border-[#242D3D] text-[#64748B] hover:text-[#CBD5E1]'
          }`}
        >
          No
        </button>
      </div>
    </div>
  );
};

export type AssessmentSectionTab = 'pre' | 'execution' | 'post' | 'scores';

export interface PsychologyAssessmentEditorProps {
  preTrade: PreTradeAssessment;
  execution: ExecutionPsychologyAssessment;
  postTrade: PostTradeAssessment;
  manualOverrides: PsychologyScoreOverrides;
  onChangePreTrade: (next: PreTradeAssessment) => void;
  onChangeExecution: (next: ExecutionPsychologyAssessment) => void;
  onChangePostTrade: (next: PostTradeAssessment) => void;
  onChangeOverrides: (next: PsychologyScoreOverrides) => void;
  activeTab: AssessmentSectionTab;
  onChangeTab: (tab: AssessmentSectionTab) => void;
}

export const PsychologyAssessmentEditor: React.FC<PsychologyAssessmentEditorProps> = ({
  preTrade,
  execution,
  postTrade,
  manualOverrides,
  onChangePreTrade,
  onChangeExecution,
  onChangePostTrade,
  onChangeOverrides,
  activeTab,
  onChangeTab,
}) => {
  const scores = useMemo(
    () =>
      computePsychologyScores({
        preTrade,
        execution,
        postTrade,
        manualOverrides,
      }),
    [preTrade, execution, postTrade, manualOverrides],
  );

  const toggleViolation = (tag: RuleViolationTag) => {
    const current = execution.ruleViolations ?? [];
    const exists = current.includes(tag);
    onChangeExecution({
      ...execution,
      ruleViolations: exists ? current.filter((t) => t !== tag) : [...current, tag],
    });
  };

  return (
    <div className="space-y-5">
      {/* Section Tabs + Live 4-Score Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#1E2634]">
        <div
          role="tablist"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D] self-start"
        >
          {(
            [
              { id: 'pre', label: '1. Pre-Trade' },
              { id: 'execution', label: '2. Execution' },
              { id: 'post', label: '3. Post-Trade' },
              { id: 'scores', label: '4. Scores & Overrides' },
            ] as { id: AssessmentSectionTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => onChangeTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
          {[
            { label: 'Control', val: scores.emotionalControl },
            { label: 'Rules', val: scores.ruleAdherence },
            { label: 'Patience', val: scores.patience },
            { label: 'Exec', val: scores.executionQuality },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-1.5">
              <span className="font-sans text-[#64748B]">{s.label}:</span>
              <span
                className={`font-semibold ${
                  s.val === null
                    ? 'text-[#64748B]'
                    : s.val >= 7.5
                    ? 'text-[#10B981]'
                    : s.val >= 5
                    ? 'text-[#F59E0B]'
                    : 'text-[#EF4444]'
                }`}
              >
                {s.val !== null ? s.val.toFixed(1) : '—'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* MODULE 1 — PRE-TRADE ASSESSMENT */}
      {activeTab === 'pre' && (
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#94A3B8]">
                Pre-Trade Emotional State
              </label>
              {preTrade.emotionalState && (
                <button
                  type="button"
                  onClick={() =>
                    onChangePreTrade({ ...preTrade, emotionalState: undefined })
                  }
                  className="text-[11px] text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Clear Emotion
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {PRE_TRADE_EMOTIONS.map((em) => {
                const active = preTrade.emotionalState === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() =>
                      onChangePreTrade({
                        ...preTrade,
                        emotionalState: active ? undefined : em,
                      })
                    }
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#F1F5F9]'
                        : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ScaleRatingControl
              label="Mental Clarity"
              hint="1=foggy, 10=sharp"
              value={preTrade.mentalClarity}
              onChange={(v) => onChangePreTrade({ ...preTrade, mentalClarity: v })}
              tone="positive"
            />
            <ScaleRatingControl
              label="Confidence"
              hint="1=doubtful, 10=calm conviction"
              value={preTrade.confidence}
              onChange={(v) => onChangePreTrade({ ...preTrade, confidence: v })}
              tone="positive"
            />
            <ScaleRatingControl
              label="Patience"
              hint="1=rushed, 10=waiting calmly"
              value={preTrade.patience}
              onChange={(v) => onChangePreTrade({ ...preTrade, patience: v })}
              tone="positive"
            />
            <ScaleRatingControl
              label="Stress Level"
              hint="1=relaxed, 10=high stress"
              value={preTrade.stressLevel}
              onChange={(v) => onChangePreTrade({ ...preTrade, stressLevel: v })}
              tone="risk"
            />
            <ScaleRatingControl
              label="FOMO Intensity"
              hint="1=none, 10=extreme urgency"
              value={preTrade.fomoIntensity}
              onChange={(v) => onChangePreTrade({ ...preTrade, fomoIntensity: v })}
              tone="risk"
            />
            <ScaleRatingControl
              label="Revenge-Trading Urge"
              hint="1=none, 10=strong urge"
              value={preTrade.revengeUrge}
              onChange={(v) => onChangePreTrade({ ...preTrade, revengeUrge: v })}
              tone="risk"
            />
            <ScaleRatingControl
              label="Fatigue Level"
              hint="1=rested, 10=exhausted"
              value={preTrade.fatigueLevel}
              onChange={(v) => onChangePreTrade({ ...preTrade, fatigueLevel: v })}
              tone="risk"
            />
            <ScaleRatingControl
              label="External Distraction Level"
              hint="1=quiet focus, 10=distracted"
              value={preTrade.distractionLevel}
              onChange={(v) => onChangePreTrade({ ...preTrade, distractionLevel: v })}
              tone="risk"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <TriBoolControl
              label="Is the setup part of the written trading plan?"
              value={preTrade.inWrittenPlan}
              positiveIsYes
              onChange={(v) => onChangePreTrade({ ...preTrade, inWrittenPlan: v })}
            />
            <TriBoolControl
              label="Taken to recover a previous loss?"
              value={preTrade.toRecoverLoss}
              positiveIsYes={false}
              onChange={(v) => onChangePreTrade({ ...preTrade, toRecoverLoss: v })}
            />
            <TriBoolControl
              label="Taken due to fear of missing an opportunity (FOMO)?"
              value={preTrade.becauseOfFomo}
              positiveIsYes={false}
              onChange={(v) => onChangePreTrade({ ...preTrade, becauseOfFomo: v })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Motivation to Trade
              </label>
              <input
                type="text"
                value={preTrade.motivation ?? ''}
                onChange={(e) =>
                  onChangePreTrade({ ...preTrade, motivation: e.target.value })
                }
                placeholder="e.g., A+ HTF PD array triggered during NY AM killzone"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Pre-Trade Assessment Notes
              </label>
              <textarea
                rows={2}
                value={preTrade.notes ?? ''}
                onChange={(e) =>
                  onChangePreTrade({ ...preTrade, notes: e.target.value })
                }
                placeholder="Observations on mental readiness, sleep, or session conditions..."
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODULE 2 — EXECUTION PSYCHOLOGY */}
      {activeTab === 'execution' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <TriBoolControl
              label="Was the entry planned?"
              value={execution.entryPlanned}
              positiveIsYes
              onChange={(v) => onChangeExecution({ ...execution, entryPlanned: v })}
            />
            <TriBoolControl
              label="Was the setup confirmation documented?"
              value={execution.confirmationDocumented}
              positiveIsYes
              onChange={(v) =>
                onChangeExecution({ ...execution, confirmationDocumented: v })
              }
            />
            <TriBoolControl
              label="Was the stop-loss respected?"
              value={execution.stopLossRespected}
              positiveIsYes
              onChange={(v) =>
                onChangeExecution({ ...execution, stopLossRespected: v })
              }
            />
            <TriBoolControl
              label="Was position sizing consistent with the plan?"
              value={execution.sizingConsistent}
              positiveIsYes
              onChange={(v) =>
                onChangeExecution({ ...execution, sizingConsistent: v })
              }
            />
            <TriBoolControl
              label="Was the exit consistent with the plan?"
              value={execution.exitConsistent}
              positiveIsYes
              onChange={(v) => onChangeExecution({ ...execution, exitConsistent: v })}
            />
            <TriBoolControl
              label="Was there an impulsive decision?"
              value={execution.impulsiveDecision}
              positiveIsYes={false}
              onChange={(v) =>
                onChangeExecution({ ...execution, impulsiveDecision: v })
              }
            />
            <TriBoolControl
              label="Was there an unplanned modification?"
              value={execution.unplannedModification}
              positiveIsYes={false}
              onChange={(v) =>
                onChangeExecution({ ...execution, unplannedModification: v })
              }
            />
            <TriBoolControl
              label="Did you interfere with the trade?"
              value={execution.interferedWithTrade}
              positiveIsYes={false}
              onChange={(v) =>
                onChangeExecution({ ...execution, interferedWithTrade: v })
              }
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#94A3B8]">
                Rule Violations Observed (Optional — leave unchecked if none)
              </label>
              {(execution.ruleViolations?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeExecution({ ...execution, ruleViolations: [] })}
                  className="text-[11px] text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Clear Violations
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {RULE_VIOLATION_TAGS.map((tag) => {
                const active = execution.ruleViolations?.includes(tag) ?? false;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleViolation(tag)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#FCA5A5]'
                        : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Execution Behavior Explanations & Notes
            </label>
            <textarea
              rows={3}
              value={execution.notes ?? ''}
              onChange={(e) =>
                onChangeExecution({ ...execution, notes: e.target.value })
              }
              placeholder="Explain why stops, targets, sizing, or entry timing matched or deviated from the plan..."
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
            />
          </div>
        </div>
      )}

      {/* MODULE 3 — POST-TRADE ASSESSMENT */}
      {activeTab === 'post' && (
        <div className="space-y-5">
          <div className="p-3 rounded-lg border border-[#242D3D] bg-[#0D1219] text-xs text-[#94A3B8]">
            Post-trade grading measures process adherence and composure rather than monetary P&amp;L. A well-executed stop-out still earns top process marks.
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#94A3B8]">
                Emotion After Closing Trade
              </label>
              {postTrade.emotionAfterClosing && (
                <button
                  type="button"
                  onClick={() =>
                    onChangePostTrade({ ...postTrade, emotionAfterClosing: undefined })
                  }
                  className="text-[11px] text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Clear Emotion
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {PRE_TRADE_EMOTIONS.map((em) => {
                const active = postTrade.emotionAfterClosing === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() =>
                      onChangePostTrade({
                        ...postTrade,
                        emotionAfterClosing: active ? undefined : em,
                      })
                    }
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#F1F5F9]'
                        : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ScaleRatingControl
              label="Satisfaction with Execution"
              hint="Process quality 1–10"
              value={postTrade.executionSatisfaction}
              onChange={(v) =>
                onChangePostTrade({ ...postTrade, executionSatisfaction: v })
              }
              tone="positive"
            />
            <ScaleRatingControl
              label="Regret Level"
              hint="1=none, 10=high regret"
              value={postTrade.regretLevel}
              onChange={(v) => onChangePostTrade({ ...postTrade, regretLevel: v })}
              tone="risk"
            />
            <ScaleRatingControl
              label="Frustration Level"
              hint="1=none, 10=very frustrated"
              value={postTrade.frustrationLevel}
              onChange={(v) => onChangePostTrade({ ...postTrade, frustrationLevel: v })}
              tone="risk"
            />
            <ScaleRatingControl
              label="Relief Level"
              hint="1=none, 10=strong relief"
              value={postTrade.reliefLevel}
              onChange={(v) => onChangePostTrade({ ...postTrade, reliefLevel: v })}
              tone="positive"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Emotional Response to Profit / Loss
              </label>
              <input
                type="text"
                value={postTrade.emotionalResponseToPnl ?? ''}
                onChange={(e) =>
                  onChangePostTrade({
                    ...postTrade,
                    emotionalResponseToPnl: e.target.value,
                  })
                }
                placeholder="e.g., Detached acceptance of -1R stop; no urge to re-enter"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>

            <TriBoolControl
              label="Did this trade affect your next decision?"
              value={postTrade.affectedNextDecision}
              positiveIsYes={false}
              onChange={(v) =>
                onChangePostTrade({ ...postTrade, affectedNextDecision: v })
              }
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                What Was Done Well?
              </label>
              <textarea
                rows={3}
                value={postTrade.whatDoneWell ?? ''}
                onChange={(e) =>
                  onChangePostTrade({ ...postTrade, whatDoneWell: e.target.value })
                }
                placeholder="Strengths in patience, sizing, or execution..."
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                What Could Be Improved?
              </label>
              <textarea
                rows={3}
                value={postTrade.whatToImprove ?? ''}
                onChange={(e) =>
                  onChangePostTrade({ ...postTrade, whatToImprove: e.target.value })
                }
                placeholder="Specific adjustment for next similar setup..."
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Lessons Learned
              </label>
              <textarea
                rows={3}
                value={postTrade.lessonsLearned ?? ''}
                onChange={(e) =>
                  onChangePostTrade({ ...postTrade, lessonsLearned: e.target.value })
                }
                placeholder="Key behavioral takeaway..."
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODULE 4 — 4 INDEPENDENT PSYCHOLOGY SCORES & MANUAL OVERRIDES */}
      {activeTab === 'scores' && (
        <div className="space-y-5">
          <div className="p-3.5 rounded-lg border border-[#242D3D] bg-[#0D1219] flex items-start gap-2.5 text-xs text-[#94A3B8]">
            <HelpCircle className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
            <div>
              Each score (0–10) is computed strictly from answered questions in that behavioral pillar. Unanswered questions are excluded rather than treated as 0, and profit/loss never modifies any score. You may manually correct a score below if context warrants adjustment.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SCORE_METHODOLOGIES.map((m) => {
              const activeVal = scores[m.key];
              const calcVal = scores.calculated[m.key];
              const answeredCount = scores.answeredCounts[m.key];
              const overrideVal = manualOverrides[m.key];

              return (
                <div
                  key={m.key}
                  className="p-4 rounded-lg border border-[#242D3D] bg-[#0D1219] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F1F5F9]">
                        {m.title}
                      </h4>
                      <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
                        {answeredCount} answered input{answeredCount === 1 ? '' : 's'} ·
                        Auto: {calcVal !== null ? calcVal.toFixed(2) : 'Unassessed'}
                      </div>
                    </div>
                    <div
                      className={`text-xl font-mono font-bold tabular-nums ${
                        activeVal === null
                          ? 'text-[#64748B]'
                          : activeVal >= 7.5
                          ? 'text-[#10B981]'
                          : activeVal >= 5
                          ? 'text-[#F59E0B]'
                          : 'text-[#EF4444]'
                      }`}
                    >
                      {activeVal !== null ? `${activeVal.toFixed(1)}/10` : '—'}
                    </div>
                  </div>

                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {m.formulaSummary}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Inputs: {m.inputsUsed}
                  </p>

                  <div className="pt-2 border-t border-[#1E2634] flex items-center justify-between gap-2">
                    <label className="text-[11px] font-medium text-[#CBD5E1]">
                      Manual Correction (0–10)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.1}
                        value={overrideVal !== undefined ? String(overrideVal) : ''}
                        placeholder="Auto"
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw.trim() === '') {
                            onChangeOverrides({
                              ...manualOverrides,
                              [m.key]: undefined,
                            });
                          } else {
                            const num = Math.max(0, Math.min(10, Number(raw)));
                            if (Number.isFinite(num)) {
                              onChangeOverrides({
                                ...manualOverrides,
                                [m.key]: num,
                              });
                            }
                          }
                        }}
                        className="w-20 px-2 py-1 text-xs font-mono rounded bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      />
                      {overrideVal !== undefined && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeOverrides({ ...manualOverrides, [m.key]: undefined })
                          }
                          title="Revert to calculated score"
                          className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Manual Score Adjustment Reason (Optional)
            </label>
            <input
              type="text"
              value={manualOverrides.overrideReason ?? ''}
              onChange={(e) =>
                onChangeOverrides({
                  ...manualOverrides,
                  overrideReason: e.target.value,
                })
              }
              placeholder="Document context for any manual score override..."
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
            />
          </div>
        </div>
      )}
    </div>
  );
};

interface TradePsychologyModalProps {
  accounts: MT5Account[];
  trades: Trade[];
  strategyLibrary: StrategyLibrary;
  existingRecords: TradePsychologyRecord[];
  initialRecord?: TradePsychologyRecord | null;
  initialTrade?: Trade | null;
  initialTab?: AssessmentSectionTab;
  defaultAccountId: string;
  onSave: (record: TradePsychologyRecord) => void;
  onClose: () => void;
}

export const TradePsychologyModal: React.FC<TradePsychologyModalProps> = ({
  accounts,
  trades,
  strategyLibrary,
  existingRecords,
  initialRecord,
  initialTrade,
  initialTab = 'pre',
  defaultAccountId,
  onSave,
  onClose,
}) => {
  const [selectedTradeId, setSelectedTradeId] = useState<string>(
    initialTrade?.id ?? initialRecord?.tradeId ?? '',
  );

  // If user selects a trade that already has an assessment, load its existing assessment safely to prevent duplicates!
  const matchedExistingForTrade = useMemo(() => {
    if (!selectedTradeId) return undefined;
    return existingRecords.find((r) => r.tradeId === selectedTradeId);
  }, [selectedTradeId, existingRecords]);

  const activeSource = initialRecord ?? matchedExistingForTrade;

  const [accountId, setAccountId] = useState<string>(
    initialTrade?.accountId ??
      activeSource?.accountId ??
      defaultAccountId ??
      accounts[0]?.id ??
      'acc-personal',
  );
  const [instrument, setInstrument] = useState<string>(
    initialTrade?.symbol ?? activeSource?.instrument ?? 'NQ',
  );
  const [session, setSession] = useState<MarketSession>(
    initialTrade?.session ?? activeSource?.tradingSession ?? 'NY Open',
  );
  const [tradeDate, setTradeDate] = useState<string>(
    initialTrade?.date ?? activeSource?.tradeDate ?? new Date().toISOString().slice(0, 10),
  );
  const [tradeTime, setTradeTime] = useState<string>(
    initialTrade?.time ?? activeSource?.tradeTime ?? '09:30',
  );
  const [strategyName, setStrategyName] = useState<string>(
    activeSource?.strategy ?? strategyLibrary.mainStrategies[0]?.name ?? 'ICT',
  );
  const [setupName, setSetupName] = useState<string>(
    initialTrade?.setup ?? activeSource?.setup ?? strategyLibrary.setups[0]?.name ?? '',
  );

  const [preTrade, setPreTrade] = useState<PreTradeAssessment>(
    activeSource?.preTrade ?? {},
  );
  const [execution, setExecution] = useState<ExecutionPsychologyAssessment>(
    activeSource?.execution ?? {},
  );
  const [postTrade, setPostTrade] = useState<PostTradeAssessment>(
    activeSource?.postTrade ?? {},
  );
  const [manualOverrides, setManualOverrides] = useState<PsychologyScoreOverrides>(
    activeSource?.manualOverrides ?? {},
  );
  const [activeTab, setActiveTab] = useState<AssessmentSectionTab>(initialTab);

  const linkedTrade = useMemo(
    () => trades.find((t) => t.id === selectedTradeId),
    [trades, selectedTradeId],
  );

  const handleTradeLinkChange = (nextTradeId: string) => {
    setSelectedTradeId(nextTradeId);
    if (!nextTradeId) {
      setPreTrade({});
      setExecution({});
      setPostTrade({});
      setManualOverrides({});
      return;
    }
    const t = trades.find((x) => x.id === nextTradeId);
    if (t) {
      setAccountId(t.accountId);
      setInstrument(t.symbol);
      setSession(t.session);
      setTradeDate(t.date);
      setTradeTime(t.time);
      const existing = existingRecords.find((r) => r.tradeId === t.id);
      if (existing) {
        setPreTrade(existing.preTrade ?? {});
        setExecution(existing.execution ?? {});
        setPostTrade(existing.postTrade ?? {});
        setManualOverrides(existing.manualOverrides ?? {});
      } else {
        setPreTrade({});
        setExecution({});
        setPostTrade({});
        setManualOverrides({});
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const account = accounts.find((a) => a.id === accountId);

    const recordId =
      initialRecord?.id ?? matchedExistingForTrade?.id ?? `tpsy-${Date.now()}`;

    if (linkedTrade) {
      const meta = buildRecordMetadataFromTrade(linkedTrade, accounts, strategyLibrary);
      onSave({
        id: recordId,
        ...meta,
        preTrade,
        execution,
        postTrade,
        manualOverrides,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    onSave({
      id: recordId,
      accountId,
      accountName: account?.label ?? accountId,
      broker: account?.brokerName ?? 'Manual / Local',
      strategy: strategyName || 'Unassigned',
      setupCategory: activeSource?.setupCategory ?? 'Session Check',
      setup: setupName || 'Standalone Session',
      setupVariant: activeSource?.setupVariant ?? 'Standard',
      instrument: instrument.trim().toUpperCase() || 'SESSION',
      tradingSession: session,
      tradeDate,
      tradeTime,
      preTrade,
      execution,
      postTrade,
      manualOverrides,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Trade Psychology Assessment"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#F1F5F9] font-display">
              {linkedTrade
                ? `Trade Psychology Assessment · ${linkedTrade.symbol} (${linkedTrade.date})`
                : activeSource
                ? 'Edit Behavioral Assessment'
                : 'New Trade Psychology Assessment'}
            </h2>
            {linkedTrade && (
              <p className="text-xs text-[#94A3B8] font-mono tabular-nums mt-0.5">
                {accounts.find((a) => a.id === linkedTrade.accountId)?.label ?? linkedTrade.accountId}{' '}
                · {linkedTrade.side} · {linkedTrade.setup}
                {linkedTrade.ticketId ? ` · #${linkedTrade.ticketId}` : ''} ·{' '}
                {formatCurrency(linkedTrade.netPnl, true)} ({linkedTrade.rMultiple.toFixed(2)}R)
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close psychology modal"
            className="p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Trade / Account Context Linking Bar */}
          <div className="p-4 rounded-lg border border-[#242D3D] bg-[#0A0D12] space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Link to Executed / Imported Trade
                </label>
                <select
                  value={selectedTradeId}
                  disabled={Boolean(initialTrade)}
                  onChange={(e) => handleTradeLinkChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#11161F] border border-[#242D3D] text-[#F1F5F9] disabled:opacity-70"
                >
                  <option value="">Standalone Pre-Trade / Session Assessment</option>
                  {trades.map((t) => {
                    const hasExisting = existingRecords.some((r) => r.tradeId === t.id);
                    const acc = accounts.find((a) => a.id === t.accountId);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.date} {t.time} · {t.symbol} ({t.side}) · {acc?.label ?? t.accountId} ·{' '}
                        {t.setup}
                        {hasExisting ? ' [Assessed]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  MT5 Account
                </label>
                <select
                  value={accountId}
                  disabled={Boolean(linkedTrade)}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#11161F] border border-[#242D3D] text-[#F1F5F9] disabled:opacity-70"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} ({a.brokerName} · {a.accountType})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!linkedTrade && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Strategy
                  </label>
                  <select
                    value={strategyName}
                    onChange={(e) => setStrategyName(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                  >
                    {strategyLibrary.mainStrategies.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">Setup</label>
                  <input
                    type="text"
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Instrument
                  </label>
                  <input
                    type="text"
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value.toUpperCase())}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Date / Session
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="date"
                      value={tradeDate}
                      onChange={(e) => setTradeDate(e.target.value)}
                      className="w-1/2 px-1.5 py-1.5 text-[11px] font-mono rounded bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                    />
                    <select
                      value={session}
                      onChange={(e) => setSession(e.target.value as MarketSession)}
                      className="w-1/2 px-1.5 py-1.5 text-[11px] rounded bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                    >
                      {(['NY Open', 'NY Midday', 'NY Close', 'London', 'Asia'] as MarketSession[]).map(
                        (s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          <PsychologyAssessmentEditor
            preTrade={preTrade}
            execution={execution}
            postTrade={postTrade}
            manualOverrides={manualOverrides}
            onChangePreTrade={setPreTrade}
            onChangeExecution={setExecution}
            onChangePostTrade={setPostTrade}
            onChangeOverrides={setManualOverrides}
            activeTab={activeTab}
            onChangeTab={setActiveTab}
          />

          <div className="pt-3 border-t border-[#242D3D] flex items-center justify-end gap-3">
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
              Save Psychology Assessment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
