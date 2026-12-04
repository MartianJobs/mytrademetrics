import {
  EmotionalState,
  MT5Account,
  PlannedRulesCompliance,
  PostTradeReaction,
  PsychologyEntry,
  StrategyLibrary,
  Trade,
  TradeOutcome,
  TradePsychologyRecord,
} from '../types/trading';
import { getTradeOutcome } from './analytics';
import { computePsychologyScores } from './psychologyAnalytics';
import { resolveTradeStrategyDisplay } from '../data/strategyLibrary';

export type EmotionTone = 'positive' | 'neutral' | 'elevated' | 'friction';

export const PRE_TRADE_GUIDED_EMOTIONS: EmotionalState[] = [
  'Calm',
  'Confident',
  'Anxious',
  'Fearful',
  'Impatient',
  'Frustrated',
  'Excited',
  'Hesitant',
  'Neutral',
];

export const DURING_TRADE_EMOTIONS: EmotionalState[] = [
  'Calm',
  'Focused',
  'Confident',
  'Neutral',
  'Excited',
  'Hesitant',
  'Anxious',
  'Impatient',
  'Frustrated',
  'Fearful',
];

export const POST_TRADE_REACTIONS: PostTradeReaction[] = [
  'Satisfied',
  'Calm',
  'Disappointed',
  'Frustrated',
  'Regretful',
  'Relieved',
  'Neutral',
];

export function getEmotionTone(emotion?: string | null): EmotionTone {
  if (!emotion) return 'neutral';
  switch (emotion) {
    case 'Calm':
    case 'Confident':
    case 'Focused':
    case 'Satisfied':
    case 'Relieved':
      return 'positive';
    case 'Neutral':
      return 'neutral';
    case 'Excited':
    case 'Hesitant':
    case 'Overconfident':
    case 'Impatient':
    case 'Disappointed':
      return 'elevated';
    case 'Anxious':
    case 'Fearful':
    case 'Frustrated':
    case 'Regretful':
    case 'Distracted':
    case 'Fatigued':
    case 'FOMO':
      return 'friction';
    default:
      return 'neutral';
  }
}

export function getEmotionBadgeStyles(emotion?: string | null): {
  text: string;
  bg: string;
  border: string;
  dot: string;
} {
  const tone = getEmotionTone(emotion);
  switch (tone) {
    case 'positive':
      return {
        text: 'text-[#10B981]',
        bg: 'bg-[#10B981]/10',
        border: 'border-[#10B981]/25',
        dot: 'bg-[#10B981]',
      };
    case 'elevated':
      return {
        text: 'text-[#F59E0B]',
        bg: 'bg-[#F59E0B]/10',
        border: 'border-[#F59E0B]/25',
        dot: 'bg-[#F59E0B]',
      };
    case 'friction':
      return {
        text: 'text-[#EF4444]',
        bg: 'bg-[#EF4444]/10',
        border: 'border-[#EF4444]/25',
        dot: 'bg-[#EF4444]',
      };
    default:
      return {
        text: 'text-[#94A3B8]',
        bg: 'bg-[#1E293B]/60',
        border: 'border-[#334155]',
        dot: 'bg-[#94A3B8]',
      };
  }
}

export function scoreColorClass(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'text-[#64748B]';
  if (score >= 7.5) return 'text-[#10B981]';
  if (score >= 5) return 'text-[#F59E0B]';
  return 'text-[#EF4444]';
}

export interface UnifiedJournalItem {
  id: string;
  kind: 'trade-record' | 'session-entry';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  sortKey: string;
  accountId: string;
  accountLabel: string;
  brokerName: string;
  tradeId?: string;
  tradeSymbol?: string;
  tradeSide?: 'Long' | 'Short';
  tradeOutcome?: TradeOutcome;
  tradeRMultiple?: number;
  tradeNetPnl?: number;
  strategyLabel?: string;
  setupLabel?: string;
  sessionLabel?: string;
  phaseLabel?: string;
  preEmotion?: string;
  duringEmotion?: string;
  postReaction?: string;
  confidence1to5: number | null;
  stress1to5: number | null;
  focus1to5: number | null;
  plannedTrade: boolean | null;
  feltPressure: boolean | null;
  followedPlannedRules: PlannedRulesCompliance | null;
  interferedWithTrade: boolean | null;
  urgeToChangePlan: boolean | null;
  affectedNextDecision: boolean | null;
  disciplinedRegardlessOfOutcome: boolean | null;
  emotionalControlScore: number | null;
  ruleAdherenceScore: number | null;
  patienceScore: number | null;
  executionQualityScore: number | null;
  overallScore: number | null;
  mistakes: string[];
  motivation: string;
  notes: string;
  whatLearned: string;
  whatToImprove: string;
  shortReflection: string;
  hasPreSection: boolean;
  hasDuringSection: boolean;
  hasPostSection: boolean;
  originalRecord?: TradePsychologyRecord;
  originalEntry?: PsychologyEntry;
}

function clamp1to5(val: number): number {
  return Math.max(1, Math.min(5, Math.round(val)));
}

function resolve1to5(direct5?: number, scale10?: number): number | null {
  if (typeof direct5 === 'number' && !Number.isNaN(direct5)) {
    return clamp1to5(direct5);
  }
  if (typeof scale10 === 'number' && !Number.isNaN(scale10)) {
    return clamp1to5(scale10 / 2);
  }
  return null;
}

function resolveStress1to5(direct5?: number, scale10?: number): number | null {
  if (typeof direct5 === 'number' && !Number.isNaN(direct5)) {
    return clamp1to5(direct5);
  }
  if (typeof scale10 === 'number' && !Number.isNaN(scale10)) {
    return clamp1to5((scale10 + 1) / 2);
  }
  return null;
}

export function buildUnifiedJournalItems(params: {
  tradeRecords: TradePsychologyRecord[];
  sessionEntries: PsychologyEntry[];
  trades: Trade[];
  accounts: MT5Account[];
  strategyLibrary: StrategyLibrary;
}): UnifiedJournalItem[] {
  const { tradeRecords, sessionEntries, trades, accounts, strategyLibrary } = params;
  const tradeById = new Map<string, Trade>(trades.map((t) => [t.id, t]));
  const accountById = new Map<string, MT5Account>(accounts.map((a) => [a.id, a]));

  const items: UnifiedJournalItem[] = [];

  for (const rec of tradeRecords) {
    const linkedTrade = rec.tradeId ? tradeById.get(rec.tradeId) : undefined;
    const account = accountById.get(linkedTrade?.accountId ?? rec.accountId);
    const stratResolved = linkedTrade
      ? resolveTradeStrategyDisplay(linkedTrade, strategyLibrary)
      : null;

    const scores = computePsychologyScores(rec);
    const pre = rec.preTrade ?? {};
    const exec = rec.execution ?? {};
    const post = rec.postTrade ?? {};

    const mistakes: string[] = [...(exec.ruleViolations ?? [])];
    if (mistakes.length === 0 && linkedTrade?.mistake && linkedTrade.mistake !== 'None') {
      mistakes.push(linkedTrade.mistake);
    }
    if (mistakes.length === 0) {
      if (exec.stopLossRespected === false) mistakes.push('Moved Stop');
      if (exec.sizingConsistent === false) mistakes.push('Oversized');
      if (exec.exitConsistent === false) mistakes.push('Early Exit');
      if (exec.entryPlanned === false || pre.inWrittenPlan === false) {
        mistakes.push('Unplanned Entry');
      }
      if (pre.becauseOfFomo === true) mistakes.push('FOMO Entry');
      if (pre.toRecoverLoss === true) mistakes.push('Revenge Trade');
    }
    const dedupMistakes = Array.from(new Set(mistakes));

    const followedRules: PlannedRulesCompliance | null =
      exec.followedPlannedRules ??
      (exec.entryPlanned === true &&
      exec.stopLossRespected !== false &&
      exec.exitConsistent !== false
        ? 'Yes'
        : exec.entryPlanned === false || exec.stopLossRespected === false
        ? 'No'
        : exec.interferedWithTrade === true || exec.unplannedModification === true
        ? 'Partially'
        : null);

    const postReaction =
      post.postReaction ?? (post.emotionAfterClosing as string | undefined);

    const whatLearned =
      post.lessonsLearned?.trim() ||
      post.whatDoneWell?.trim() ||
      linkedTrade?.lessons?.trim() ||
      '';
    const whatToImprove = post.whatToImprove?.trim() || '';
    const notes =
      exec.notes?.trim() ||
      pre.notes?.trim() ||
      post.emotionalResponseToPnl?.trim() ||
      '';
    const shortReflection =
      whatLearned || whatToImprove || pre.motivation?.trim() || notes || '';

    const time = rec.tradeTime || linkedTrade?.time || '09:30';
    const date = rec.tradeDate || linkedTrade?.date || '';

    const hasPreSection = Boolean(
      pre.emotionalState ||
        typeof pre.confidenceLevel5 === 'number' ||
        typeof pre.confidence === 'number' ||
        typeof pre.stressLevel5 === 'number' ||
        typeof pre.stressLevel === 'number' ||
        typeof pre.focusLevel5 === 'number' ||
        typeof pre.mentalClarity === 'number' ||
        pre.motivation ||
        typeof pre.inWrittenPlan === 'boolean' ||
        typeof pre.feltPressureToTrade === 'boolean',
    );
    const hasDuringSection = Boolean(
      exec.followedPlannedRules ||
        typeof exec.entryPlanned === 'boolean' ||
        typeof exec.interferedWithTrade === 'boolean' ||
        exec.duringEmotionalState ||
        typeof exec.urgeToCloseOrChangePlan === 'boolean' ||
        (exec.ruleViolations && exec.ruleViolations.length > 0) ||
        exec.notes,
    );
    const hasPostSection = Boolean(
      post.postReaction ||
        post.emotionAfterClosing ||
        typeof post.affectedNextDecision === 'boolean' ||
        typeof post.disciplinedRegardlessOfOutcome === 'boolean' ||
        post.lessonsLearned ||
        post.whatToImprove ||
        post.whatDoneWell,
    );

    const outcome = linkedTrade ? getTradeOutcome(linkedTrade) : rec.tradeResult;

    items.push({
      id: rec.id,
      kind: 'trade-record',
      date,
      time,
      sortKey: `${date}T${time}`,
      accountId: linkedTrade?.accountId ?? rec.accountId,
      accountLabel: account?.label ?? rec.accountName ?? rec.accountId,
      brokerName: account?.brokerName ?? rec.broker ?? 'Local',
      tradeId: rec.tradeId,
      tradeSymbol: linkedTrade?.symbol ?? (rec.instrument !== 'Session / Unlinked' ? rec.instrument : undefined),
      tradeSide: linkedTrade?.side,
      tradeOutcome: outcome,
      tradeRMultiple: linkedTrade?.rMultiple ?? rec.rMultiple,
      tradeNetPnl: linkedTrade?.netPnl,
      strategyLabel: stratResolved?.mainStrategyName || rec.strategy || undefined,
      setupLabel: stratResolved?.setupName || rec.setup || undefined,
      sessionLabel: linkedTrade?.session ?? rec.tradingSession,
      preEmotion: pre.emotionalState,
      duringEmotion: exec.duringEmotionalState,
      postReaction,
      confidence1to5: resolve1to5(pre.confidenceLevel5, pre.confidence),
      stress1to5: resolveStress1to5(pre.stressLevel5, pre.stressLevel),
      focus1to5: resolve1to5(pre.focusLevel5, pre.mentalClarity),
      plannedTrade:
        typeof pre.inWrittenPlan === 'boolean'
          ? pre.inWrittenPlan
          : typeof exec.entryPlanned === 'boolean'
          ? exec.entryPlanned
          : null,
      feltPressure:
        typeof pre.feltPressureToTrade === 'boolean'
          ? pre.feltPressureToTrade
          : typeof pre.becauseOfFomo === 'boolean'
          ? pre.becauseOfFomo
          : null,
      followedPlannedRules: followedRules,
      interferedWithTrade:
        typeof exec.interferedWithTrade === 'boolean' ? exec.interferedWithTrade : null,
      urgeToChangePlan:
        typeof exec.urgeToCloseOrChangePlan === 'boolean'
          ? exec.urgeToCloseOrChangePlan
          : typeof exec.unplannedModification === 'boolean'
          ? exec.unplannedModification
          : null,
      affectedNextDecision:
        typeof post.affectedNextDecision === 'boolean' ? post.affectedNextDecision : null,
      disciplinedRegardlessOfOutcome:
        typeof post.disciplinedRegardlessOfOutcome === 'boolean'
          ? post.disciplinedRegardlessOfOutcome
          : null,
      emotionalControlScore: scores.emotionalControl,
      ruleAdherenceScore: scores.ruleAdherence,
      patienceScore: scores.patience,
      executionQualityScore: scores.executionQuality,
      overallScore: scores.overall,
      mistakes: dedupMistakes,
      motivation: pre.motivation?.trim() || '',
      notes,
      whatLearned,
      whatToImprove,
      shortReflection,
      hasPreSection,
      hasDuringSection,
      hasPostSection,
      originalRecord: rec,
    });
  }

  for (const entry of sessionEntries) {
    const linkedTrade = entry.tradeId ? tradeById.get(entry.tradeId) : undefined;
    const account = entry.accountId ? accountById.get(entry.accountId) : undefined;
    const ruleValues = [
      entry.rules.followedPlan,
      entry.rules.respectedMaxLoss,
      entry.rules.waitedConfirmation,
      entry.rules.properSizing,
    ];
    const passedRules = ruleValues.filter(Boolean).length;
    const ruleScore = Number(((passedRules / 4) * 10 * 0.7 + (entry.disciplineScore * 2) * 0.3).toFixed(2));

    const emotionControlMap: Record<string, number> = {
      Calm: 9.5,
      Focused: 9.0,
      Confident: 8.5,
      Neutral: 7.5,
      Excited: 6.5,
      Hesitant: 5.5,
      Overconfident: 5.0,
      Impatient: 4.0,
      Anxious: 3.5,
      Frustrated: 3.0,
      Fearful: 3.0,
      Distracted: 4.0,
      Fatigued: 4.0,
      FOMO: 2.5,
    };
    const ecScore = Number(
      (((emotionControlMap[entry.emotion] ?? 6) + entry.energyLevel * 2) / 2).toFixed(2),
    );
    const patScore = entry.rules.waitedConfirmation ? 9.0 : 3.5;

    const sessionMistakes: string[] = [];
    if (!entry.rules.followedPlan) sessionMistakes.push('Unplanned Entry');
    if (!entry.rules.respectedMaxLoss) sessionMistakes.push('Moved Stop');
    if (!entry.rules.waitedConfirmation) sessionMistakes.push('No Confirmation');
    if (!entry.rules.properSizing) sessionMistakes.push('Oversized');
    if (entry.emotion === 'FOMO') sessionMistakes.push('Chased Entry');

    const followedRules: PlannedRulesCompliance =
      passedRules === 4 ? 'Yes' : passedRules >= 2 ? 'Partially' : 'No';

    items.push({
      id: entry.id,
      kind: 'session-entry',
      date: entry.date,
      time: entry.time || '09:00',
      sortKey: `${entry.date}T${entry.time || '09:00'}`,
      accountId: entry.accountId ?? 'session-global',
      accountLabel: account?.label ?? 'Session Check-In',
      brokerName: account?.brokerName ?? 'Mindset Log',
      tradeId: entry.tradeId,
      tradeSymbol: linkedTrade?.symbol,
      tradeSide: linkedTrade?.side,
      tradeOutcome: linkedTrade ? getTradeOutcome(linkedTrade) : undefined,
      tradeRMultiple: linkedTrade?.rMultiple,
      tradeNetPnl: linkedTrade?.netPnl,
      strategyLabel: linkedTrade ? resolveTradeStrategyDisplay(linkedTrade, strategyLibrary).mainStrategyName : undefined,
      setupLabel: linkedTrade ? resolveTradeStrategyDisplay(linkedTrade, strategyLibrary).setupName : undefined,
      phaseLabel: entry.phase,
      preEmotion: entry.emotion,
      duringEmotion: undefined,
      postReaction: undefined,
      confidence1to5: clamp1to5(entry.disciplineScore),
      stress1to5:
        entry.emotion === 'Anxious' ||
        entry.emotion === 'Fearful' ||
        entry.emotion === 'Frustrated'
          ? 4
          : entry.emotion === 'Impatient' || entry.emotion === 'FOMO'
          ? 3
          : 2,
      focus1to5: clamp1to5(entry.energyLevel),
      plannedTrade: entry.rules.followedPlan,
      feltPressure: entry.emotion === 'FOMO' || entry.emotion === 'Impatient',
      followedPlannedRules: followedRules,
      interferedWithTrade: !entry.rules.followedPlan,
      urgeToChangePlan: null,
      affectedNextDecision: null,
      disciplinedRegardlessOfOutcome: passedRules >= 3,
      emotionalControlScore: ecScore,
      ruleAdherenceScore: ruleScore,
      patienceScore: patScore,
      executionQualityScore: ruleScore,
      overallScore: Number(((ecScore + ruleScore + patScore) / 3).toFixed(2)),
      mistakes: sessionMistakes,
      motivation: entry.triggers !== 'None noted' ? entry.triggers : '',
      notes: entry.triggers !== 'None noted' ? entry.triggers : '',
      whatLearned: entry.reflection || '',
      whatToImprove: entry.actionPlan || '',
      shortReflection: entry.reflection || entry.actionPlan || '',
      hasPreSection: true,
      hasDuringSection: true,
      hasPostSection: Boolean(entry.reflection || entry.actionPlan),
      originalEntry: entry,
    });
  }

  return items.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

export interface JournalOverviewKpis {
  totalEntries: number;
  avgEmotionalControl: number | null;
  avgRuleAdherence: number | null;
  mostFrequentEmotion: { label: string; count: number } | null;
  mostCommonMistake: { label: string; count: number } | null;
}

export function computeJournalOverviewKpis(
  items: UnifiedJournalItem[],
): JournalOverviewKpis {
  const ecValues = items
    .map((i) => i.emotionalControlScore)
    .filter((v): v is number => v !== null);
  const raValues = items
    .map((i) => i.ruleAdherenceScore)
    .filter((v): v is number => v !== null);

  const emotionCounts = new Map<string, number>();
  const mistakeCounts = new Map<string, number>();

  for (const item of items) {
    if (item.preEmotion) {
      emotionCounts.set(item.preEmotion, (emotionCounts.get(item.preEmotion) ?? 0) + 1);
    }
    for (const m of item.mistakes) {
      mistakeCounts.set(m, (mistakeCounts.get(m) ?? 0) + 1);
    }
  }

  const topEmotion = Array.from(emotionCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  const topMistake = Array.from(mistakeCounts.entries()).sort((a, b) => b[1] - a[1])[0];

  return {
    totalEntries: items.length,
    avgEmotionalControl:
      ecValues.length > 0
        ? Number((ecValues.reduce((s, v) => s + v, 0) / ecValues.length).toFixed(1))
        : null,
    avgRuleAdherence:
      raValues.length > 0
        ? Number((raValues.reduce((s, v) => s + v, 0) / raValues.length).toFixed(1))
        : null,
    mostFrequentEmotion: topEmotion
      ? { label: topEmotion[0], count: topEmotion[1] }
      : null,
    mostCommonMistake: topMistake
      ? { label: topMistake[0], count: topMistake[1] }
      : null,
  };
}

export interface ScorecardDimension {
  key:
    | 'emotionalAwareness'
    | 'emotionalRegulation'
    | 'ruleAdherence'
    | 'patience'
    | 'reflectionQuality';
  title: string;
  score: number | null;
  answeredInputs: number;
  entryCoverageCount: number;
  totalEntries: number;
  formula: string;
  inputsDescription: string;
}

export function computeFiveDimensionScorecard(
  items: UnifiedJournalItem[],
): ScorecardDimension[] {
  const meanOrNull = (arr: number[]): number | null =>
    arr.length > 0
      ? Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1))
      : null;

  // 1. Emotional Awareness (tracks depth of self-labeling pre, during/post, and triggers/motivation)
  const awarenessScores: number[] = [];
  let awarenessInputs = 0;
  for (const item of items) {
    const signals: number[] = [];
    signals.push(item.preEmotion ? 10 : 0);
    signals.push(item.duringEmotion || item.postReaction ? 10 : 2);
    signals.push(item.motivation.trim() || item.notes.trim() ? 10 : 2);
    awarenessInputs += [item.preEmotion, item.duringEmotion || item.postReaction, item.motivation || item.notes].filter(Boolean).length;
    awarenessScores.push(signals.reduce((a, b) => a + b, 0) / signals.length);
  }

  // 2. Emotional Regulation (outcome-agnostic composure & stress recovery)
  const regValues = items
    .map((i) => i.emotionalControlScore)
    .filter((v): v is number => v !== null);

  // 3. Rule Adherence (strictly plan/risk compliance)
  const ruleValues = items
    .map((i) => i.ruleAdherenceScore)
    .filter((v): v is number => v !== null);

  // 4. Patience (confirmation discipline & impulse restraint)
  const patValues = items
    .map((i) => i.patienceScore)
    .filter((v): v is number => v !== null);

  // 5. Reflection Quality (honest post-trade/session learning depth, independent of win/loss)
  const reflectionScores: number[] = [];
  let reflectionInputs = 0;
  for (const item of items) {
    const signals: number[] = [];
    const hasLearned = item.whatLearned.trim().length >= 8;
    const hasImprove = item.whatToImprove.trim().length >= 8;
    const hasOutcomeEval = item.disciplinedRegardlessOfOutcome !== null;
    if (item.hasPostSection || hasLearned || hasImprove || hasOutcomeEval) {
      signals.push(hasLearned ? 10 : 2);
      signals.push(hasImprove ? 10 : 2);
      if (hasOutcomeEval) signals.push(10);
      if (item.postReaction) signals.push(10);
      reflectionInputs += [hasLearned, hasImprove, hasOutcomeEval, Boolean(item.postReaction)].filter(Boolean).length;
      reflectionScores.push(signals.reduce((a, b) => a + b, 0) / signals.length);
    }
  }

  return [
    {
      key: 'emotionalAwareness',
      title: 'Emotional Awareness',
      score: meanOrNull(awarenessScores),
      answeredInputs: awarenessInputs,
      entryCoverageCount: items.length,
      totalEntries: items.length,
      formula:
        'Mean across entries of emotional labeling completeness: pre-trade emotion logged, execution/post emotion logged, and trigger or motivation context articulated. Independent of P&L.',
      inputsDescription:
        'Pre-trade emotion tag, execution or post-trade emotional state, motivation & trigger notes.',
    },
    {
      key: 'emotionalRegulation',
      title: 'Emotional Regulation',
      score: meanOrNull(regValues),
      answeredInputs: regValues.length,
      entryCoverageCount: regValues.length,
      totalEntries: items.length,
      formula:
        'Mean of answered composure signals (0–10): pre-trade emotional state weight, focus/clarity, inverted stress, zero loss-recovery/pressure urge, and absence of next-trade spillover.',
      inputsDescription:
        'Emotional state, stress level (1–5), focus level (1–5), pressure check, next-decision spillover.',
    },
    {
      key: 'ruleAdherence',
      title: 'Rule Adherence',
      score: meanOrNull(ruleValues),
      answeredInputs: ruleValues.length,
      entryCoverageCount: ruleValues.length,
      totalEntries: items.length,
      formula:
        'Mean of answered plan & risk compliance items (0–10): planned entry, rule-following (Yes/Partially/No), stop-loss & sizing discipline, and recorded rule violations. Never penalized for losing trades.',
      inputsDescription:
        'Trade planned (Yes/No), followed rules (Yes/Partially/No), stop-loss/sizing compliance, violation tags.',
    },
    {
      key: 'patience',
      title: 'Patience',
      score: meanOrNull(patValues),
      answeredInputs: patValues.length,
      entryCoverageCount: patValues.length,
      totalEntries: items.length,
      formula:
        'Mean of answered impulse-restraint inputs (0–10): waiting for confirmation, absence of pressure/FOMO, zero trade interference, and zero urge to exit early or alter the plan.',
      inputsDescription:
        'Pressure-to-trade flag, mid-trade interference, early-exit/plan-change urge, confirmation wait.',
    },
    {
      key: 'reflectionQuality',
      title: 'Reflection Quality',
      score: meanOrNull(reflectionScores),
      answeredInputs: reflectionInputs,
      entryCoverageCount: reflectionScores.length,
      totalEntries: items.length,
      formula:
        'Mean across post-trade/session reflections evaluating substantive takeaways ("What did I learn?"), actionable next-time improvements, post-trade reaction logging, and process-over-outcome self-review.',
      inputsDescription:
        'Post-trade emotional reaction, lessons learned, next-time improvement, process discipline self-check.',
    },
  ];
}

export interface EmotionDistributionPoint {
  emotion: string;
  count: number;
  pct: number;
  tone: EmotionTone;
}

export interface EmotionTrendPoint {
  date: string;
  total: number;
  positiveCount: number;
  elevatedCount: number;
  frictionCount: number;
  topEmotion: string;
}

export interface RuleAdherenceTrendPoint {
  date: string;
  avgRuleAdherence: number;
  entryCount: number;
  adherencePct: number;
}

export interface ScaleVsExecutionPoint {
  level: number; // 1..5
  label: string;
  count: number;
  avgExecutionQuality: number | null;
  avgRuleAdherence: number | null;
}

export interface AccountComparisonPoint {
  accountId: string;
  accountLabel: string;
  brokerName: string;
  entryCount: number;
  avgEmotionalControl: number | null;
  avgRuleAdherence: number | null;
  avgExecutionQuality: number | null;
  topEmotion: string;
}

export interface EmotionTransitionPoint {
  fromEmotion: string;
  toReaction: string;
  count: number;
  shift: 'improved' | 'steady' | 'strained';
}

export interface BehavioralChartsData {
  emotionDistribution: EmotionDistributionPoint[];
  emotionTrendsOverTime: EmotionTrendPoint[];
  ruleAdherenceOverTime: RuleAdherenceTrendPoint[];
  stressVsExecution: ScaleVsExecutionPoint[];
  confidenceVsExecution: ScaleVsExecutionPoint[];
  frequentMistakes: { label: string; count: number; pct: number }[];
  accountComparison: AccountComparisonPoint[];
  beforeAfterTransitions: EmotionTransitionPoint[];
  transitionSummary: {
    totalPaired: number;
    improvedCount: number;
    steadyCount: number;
    strainedCount: number;
  };
}

const TONE_RANK: Record<EmotionTone, number> = {
  positive: 3,
  neutral: 2,
  elevated: 1,
  friction: 0,
};

export function computeBehavioralChartsData(
  items: UnifiedJournalItem[],
): BehavioralChartsData {
  // 1. Emotional state distribution
  const emotionCounts = new Map<string, number>();
  let totalWithEmotion = 0;
  for (const item of items) {
    if (item.preEmotion) {
      totalWithEmotion++;
      emotionCounts.set(item.preEmotion, (emotionCounts.get(item.preEmotion) ?? 0) + 1);
    }
  }
  const emotionDistribution: EmotionDistributionPoint[] = Array.from(
    emotionCounts.entries(),
  )
    .map(([emotion, count]) => ({
      emotion,
      count,
      pct: totalWithEmotion > 0 ? Number(((count / totalWithEmotion) * 100).toFixed(1)) : 0,
      tone: getEmotionTone(emotion),
    }))
    .sort((a, b) => b.count - a.count);

  // 2. Emotional state trends over time (chronological by date)
  const byDate = new Map<string, UnifiedJournalItem[]>();
  for (const item of items) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }
  const sortedDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));

  const emotionTrendsOverTime: EmotionTrendPoint[] = sortedDates.map((date) => {
    const rows = byDate.get(date) ?? [];
    let positiveCount = 0;
    let elevatedCount = 0;
    let frictionCount = 0;
    const dayCounts = new Map<string, number>();
    for (const r of rows) {
      if (!r.preEmotion) continue;
      dayCounts.set(r.preEmotion, (dayCounts.get(r.preEmotion) ?? 0) + 1);
      const tone = getEmotionTone(r.preEmotion);
      if (tone === 'positive') positiveCount++;
      else if (tone === 'elevated') elevatedCount++;
      else if (tone === 'friction') frictionCount++;
    }
    const topEmotion =
      Array.from(dayCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Neutral';
    return {
      date,
      total: rows.length,
      positiveCount,
      elevatedCount,
      frictionCount,
      topEmotion,
    };
  });

  // 3. Rule adherence over time
  const ruleAdherenceOverTime: RuleAdherenceTrendPoint[] = sortedDates
    .map((date) => {
      const rows = (byDate.get(date) ?? []).filter((r) => r.ruleAdherenceScore !== null);
      if (rows.length === 0) return null;
      const avg =
        rows.reduce((s, r) => s + (r.ruleAdherenceScore ?? 0), 0) / rows.length;
      const yesCount = rows.filter((r) => r.followedPlannedRules === 'Yes').length;
      return {
        date,
        avgRuleAdherence: Number(avg.toFixed(1)),
        entryCount: rows.length,
        adherencePct: Number(((yesCount / rows.length) * 100).toFixed(0)),
      };
    })
    .filter((pt): pt is RuleAdherenceTrendPoint => pt !== null);

  // 4. Stress (1-5) vs Execution Quality
  const stressLabels = ['1 · Very Low', '2 · Low', '3 · Moderate', '4 · High', '5 · Elevated'];
  const stressVsExecution: ScaleVsExecutionPoint[] = [1, 2, 3, 4, 5].map((level) => {
    const bucket = items.filter((i) => i.stress1to5 === level);
    const eqVals = bucket
      .map((i) => i.executionQualityScore)
      .filter((v): v is number => v !== null);
    const raVals = bucket
      .map((i) => i.ruleAdherenceScore)
      .filter((v): v is number => v !== null);
    return {
      level,
      label: stressLabels[level - 1],
      count: bucket.length,
      avgExecutionQuality:
        eqVals.length > 0
          ? Number((eqVals.reduce((a, b) => a + b, 0) / eqVals.length).toFixed(1))
          : null,
      avgRuleAdherence:
        raVals.length > 0
          ? Number((raVals.reduce((a, b) => a + b, 0) / raVals.length).toFixed(1))
          : null,
    };
  });

  // 5. Confidence (1-5) vs Execution Quality
  const confLabels = ['1 · Very Low', '2 · Low', '3 · Steady', '4 · Strong', '5 · High'];
  const confidenceVsExecution: ScaleVsExecutionPoint[] = [1, 2, 3, 4, 5].map((level) => {
    const bucket = items.filter((i) => i.confidence1to5 === level);
    const eqVals = bucket
      .map((i) => i.executionQualityScore)
      .filter((v): v is number => v !== null);
    const raVals = bucket
      .map((i) => i.ruleAdherenceScore)
      .filter((v): v is number => v !== null);
    return {
      level,
      label: confLabels[level - 1],
      count: bucket.length,
      avgExecutionQuality:
        eqVals.length > 0
          ? Number((eqVals.reduce((a, b) => a + b, 0) / eqVals.length).toFixed(1))
          : null,
      avgRuleAdherence:
        raVals.length > 0
          ? Number((raVals.reduce((a, b) => a + b, 0) / raVals.length).toFixed(1))
          : null,
    };
  });

  // 6. Most frequent behavioral mistakes
  const mistakeCounts = new Map<string, number>();
  for (const item of items) {
    for (const m of item.mistakes) {
      mistakeCounts.set(m, (mistakeCounts.get(m) ?? 0) + 1);
    }
  }
  const frequentMistakes = Array.from(mistakeCounts.entries())
    .map(([label, count]) => ({
      label,
      count,
      pct: items.length > 0 ? Number(((count / items.length) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 7. Psychology comparison between accounts
  const byAcc = new Map<string, UnifiedJournalItem[]>();
  for (const item of items) {
    const list = byAcc.get(item.accountId) ?? [];
    list.push(item);
    byAcc.set(item.accountId, list);
  }
  const accountComparison: AccountComparisonPoint[] = Array.from(byAcc.entries())
    .map(([accountId, rows]) => {
      const ecVals = rows
        .map((r) => r.emotionalControlScore)
        .filter((v): v is number => v !== null);
      const raVals = rows
        .map((r) => r.ruleAdherenceScore)
        .filter((v): v is number => v !== null);
      const eqVals = rows
        .map((r) => r.executionQualityScore)
        .filter((v): v is number => v !== null);
      const emCounts = new Map<string, number>();
      for (const r of rows) {
        if (r.preEmotion) emCounts.set(r.preEmotion, (emCounts.get(r.preEmotion) ?? 0) + 1);
      }
      const topEmotion =
        Array.from(emCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';
      const avg = (arr: number[]) =>
        arr.length > 0
          ? Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1))
          : null;
      return {
        accountId,
        accountLabel: rows[0]?.accountLabel ?? accountId,
        brokerName: rows[0]?.brokerName ?? '',
        entryCount: rows.length,
        avgEmotionalControl: avg(ecVals),
        avgRuleAdherence: avg(raVals),
        avgExecutionQuality: avg(eqVals),
        topEmotion,
      };
    })
    .sort((a, b) => b.entryCount - a.entryCount);

  // 8. Before-trade vs after-trade emotional changes
  const pairCounts = new Map<string, number>();
  let improvedCount = 0;
  let steadyCount = 0;
  let strainedCount = 0;
  let totalPaired = 0;

  for (const item of items) {
    if (item.preEmotion && item.postReaction) {
      totalPaired++;
      const key = `${item.preEmotion}|||${item.postReaction}`;
      pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
      const beforeRank = TONE_RANK[getEmotionTone(item.preEmotion)];
      const afterRank = TONE_RANK[getEmotionTone(item.postReaction)];
      if (afterRank > beforeRank) improvedCount++;
      else if (afterRank < beforeRank) strainedCount++;
      else steadyCount++;
    }
  }

  const beforeAfterTransitions: EmotionTransitionPoint[] = Array.from(pairCounts.entries())
    .map(([key, count]) => {
      const [fromEmotion, toReaction] = key.split('|||');
      const beforeRank = TONE_RANK[getEmotionTone(fromEmotion)];
      const afterRank = TONE_RANK[getEmotionTone(toReaction)];
      const shift: EmotionTransitionPoint['shift'] =
        afterRank > beforeRank ? 'improved' : afterRank < beforeRank ? 'strained' : 'steady';
      return { fromEmotion, toReaction, count, shift };
    })
    .sort((a, b) => b.count - a.count);

  return {
    emotionDistribution,
    emotionTrendsOverTime,
    ruleAdherenceOverTime,
    stressVsExecution,
    confidenceVsExecution,
    frequentMistakes,
    accountComparison,
    beforeAfterTransitions,
    transitionSummary: {
      totalPaired,
      improvedCount,
      steadyCount,
      strainedCount,
    },
  };
}

export interface BehavioralPatternInsight {
  id: string;
  category:
    | 'Frequent Emotions'
    | 'Rule-Breaking Patterns'
    | 'Stress Sources'
    | 'Before vs. After Shifts'
    | 'Journaling Consistency';
  status: 'ready' | 'insufficient';
  headline: string;
  detail: string;
  sampleLabel: string;
  tone: 'positive' | 'warning' | 'neutral';
}

export function computeBehavioralPatternInsights(
  items: UnifiedJournalItem[],
): BehavioralPatternInsight[] {
  const insights: BehavioralPatternInsight[] = [];

  // 1. Frequently recorded emotions
  const emotionItems = items.filter((i) => Boolean(i.preEmotion));
  if (emotionItems.length < 3) {
    insights.push({
      id: 'pat-emotions',
      category: 'Frequent Emotions',
      status: 'insufficient',
      headline: 'Not enough entries yet.',
      detail: `Log at least 3 entries with a pre-trade emotional state (${emotionItems.length}/3 recorded).`,
      sampleLabel: `${emotionItems.length} entries`,
      tone: 'neutral',
    });
  } else {
    const counts = new Map<string, number>();
    for (const i of emotionItems) {
      if (i.preEmotion) counts.set(i.preEmotion, (counts.get(i.preEmotion) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const [topEm, topCnt] = sorted[0];
    const second = sorted[1];
    const pct = Math.round((topCnt / emotionItems.length) * 100);
    const tone =
      getEmotionTone(topEm) === 'positive'
        ? 'positive'
        : getEmotionTone(topEm) === 'friction'
        ? 'warning'
        : 'neutral';
    insights.push({
      id: 'pat-emotions',
      category: 'Frequent Emotions',
      status: 'ready',
      headline: `${topEm} appears in ${pct}% of logged entries (${topCnt}/${emotionItems.length}).`,
      detail: second
        ? `Second most frequent state: ${second[0]} (${second[1]}×). Association reflects your recorded tags only.`
        : `All ${emotionItems.length} logged emotions show ${topEm}.`,
      sampleLabel: `${emotionItems.length} entries`,
      tone,
    });
  }

  // 2. Common rule-breaking patterns
  const ruleItems = items.filter(
    (i) => i.followedPlannedRules !== null || i.mistakes.length > 0,
  );
  if (ruleItems.length < 3) {
    insights.push({
      id: 'pat-rules',
      category: 'Rule-Breaking Patterns',
      status: 'insufficient',
      headline: 'Not enough entries yet.',
      detail: `Log at least 3 entries with rule-compliance checks (${ruleItems.length}/3 recorded).`,
      sampleLabel: `${ruleItems.length} checks`,
      tone: 'neutral',
    });
  } else {
    const mCounts = new Map<string, number>();
    let nonFullCount = 0;
    for (const i of ruleItems) {
      if (i.followedPlannedRules && i.followedPlannedRules !== 'Yes') nonFullCount++;
      for (const m of i.mistakes) {
        mCounts.set(m, (mCounts.get(m) ?? 0) + 1);
      }
    }
    const topViolation = Array.from(mCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topViolation) {
      insights.push({
        id: 'pat-rules',
        category: 'Rule-Breaking Patterns',
        status: 'ready',
        headline: `Most repeated violation: ${topViolation[0]} (${topViolation[1]}×).`,
        detail: `${nonFullCount} of ${ruleItems.length} rule checks reported partial or broken adherence.`,
        sampleLabel: `${ruleItems.length} checks`,
        tone: 'warning',
      });
    } else {
      insights.push({
        id: 'pat-rules',
        category: 'Rule-Breaking Patterns',
        status: 'ready',
        headline: `Zero rule violations flagged across ${ruleItems.length} assessed entries.`,
        detail: `Plan adherence was marked full or intact across your recorded sample.`,
        sampleLabel: `${ruleItems.length} checks`,
        tone: 'positive',
      });
    }
  }

  // 3. Repeated sources of stress
  const stressItems = items.filter(
    (i) => i.stress1to5 !== null || i.feltPressure !== null || i.motivation.trim().length > 0,
  );
  if (stressItems.length < 3) {
    insights.push({
      id: 'pat-stress',
      category: 'Stress Sources',
      status: 'insufficient',
      headline: 'Not enough entries yet.',
      detail: `Log at least 3 entries with stress ratings or pressure checks (${stressItems.length}/3 recorded).`,
      sampleLabel: `${stressItems.length} entries`,
      tone: 'neutral',
    });
  } else {
    const highStress = stressItems.filter((i) => (i.stress1to5 ?? 0) >= 4);
    const pressured = stressItems.filter((i) => i.feltPressure === true);
    const stressSessions = new Map<string, number>();
    for (const i of highStress) {
      const key = i.sessionLabel || i.phaseLabel || 'General Session';
      stressSessions.set(key, (stressSessions.get(key) ?? 0) + 1);
    }
    const topStressCtx = Array.from(stressSessions.entries()).sort((a, b) => b[1] - a[1])[0];
    if (highStress.length === 0 && pressured.length === 0) {
      insights.push({
        id: 'pat-stress',
        category: 'Stress Sources',
        status: 'ready',
        headline: `Low reported stress across ${stressItems.length} logged sessions.`,
        detail: 'No entries reached stress level 4–5 or flagged external pressure to trade.',
        sampleLabel: `${stressItems.length} entries`,
        tone: 'positive',
      });
    } else {
      insights.push({
        id: 'pat-stress',
        category: 'Stress Sources',
        status: 'ready',
        headline: `${highStress.length} high-stress (4–5/5) & ${pressured.length} pressured entries logged.`,
        detail: topStressCtx
          ? `Highest concentration appears during ${topStressCtx[0]} (${topStressCtx[1]}×).`
          : 'Pressure-to-trade entries are associated with elevated pre-trade stress.',
        sampleLabel: `${stressItems.length} entries`,
        tone: 'warning',
      });
    }
  }

  // 4. Before- vs. after-trade emotional state shifts
  const pairedItems = items.filter((i) => Boolean(i.preEmotion && i.postReaction));
  if (pairedItems.length < 2) {
    insights.push({
      id: 'pat-shifts',
      category: 'Before vs. After Shifts',
      status: 'insufficient',
      headline: 'Not enough entries yet.',
      detail: `Log at least 2 entries with both Pre-Trade emotion and Post-Trade reaction (${pairedItems.length}/2 paired).`,
      sampleLabel: `${pairedItems.length} paired`,
      tone: 'neutral',
    });
  } else {
    let improved = 0;
    let steady = 0;
    let strained = 0;
    const pairMap = new Map<string, number>();
    for (const i of pairedItems) {
      const beforeRank = TONE_RANK[getEmotionTone(i.preEmotion)];
      const afterRank = TONE_RANK[getEmotionTone(i.postReaction)];
      if (afterRank > beforeRank) improved++;
      else if (afterRank < beforeRank) strained++;
      else steady++;
      const k = `${i.preEmotion} → ${i.postReaction}`;
      pairMap.set(k, (pairMap.get(k) ?? 0) + 1);
    }
    const topShift = Array.from(pairMap.entries()).sort((a, b) => b[1] - a[1])[0];
    insights.push({
      id: 'pat-shifts',
      category: 'Before vs. After Shifts',
      status: 'ready',
      headline: `${steady} steady, ${improved} improved, ${strained} strained post-trade shifts.`,
      detail: topShift
        ? `Most common shift: ${topShift[0]} (${topShift[1]}× across ${pairedItems.length} paired logs).`
        : '',
      sampleLabel: `${pairedItems.length} paired`,
      tone: strained > improved + steady ? 'warning' : 'positive',
    });
  }

  // 5. Journaling consistency trend
  const distinctDates = Array.from(new Set(items.map((i) => i.date))).sort();
  if (items.length < 4 || distinctDates.length < 2) {
    insights.push({
      id: 'pat-consistency',
      category: 'Journaling Consistency',
      status: 'insufficient',
      headline: 'Not enough entries yet.',
      detail: `Log at least 4 entries across 2+ trading days to evaluate consistency (${items.length} entries, ${distinctDates.length} day${distinctDates.length === 1 ? '' : 's'}).`,
      sampleLabel: `${items.length} entries`,
      tone: 'neutral',
    });
  } else {
    const mid = Math.floor(distinctDates.length / 2);
    const priorDates = new Set(distinctDates.slice(0, mid));
    const recentDates = new Set(distinctDates.slice(mid));
    const priorItems = items.filter((i) => priorDates.has(i.date));
    const recentItems = items.filter((i) => recentDates.has(i.date));
    const priorRate = priorItems.length / Math.max(1, priorDates.size);
    const recentRate = recentItems.length / Math.max(1, recentDates.size);
    const delta = recentRate - priorRate;

    const trendWord =
      delta > 0.15
        ? 'Improving cadence'
        : delta < -0.15
        ? 'Declining cadence'
        : 'Steady cadence';

    insights.push({
      id: 'pat-consistency',
      category: 'Journaling Consistency',
      status: 'ready',
      headline: `${trendWord}: ${recentRate.toFixed(1)} vs ${priorRate.toFixed(1)} entries/active day.`,
      detail: `${recentItems.length} entries in your latest ${recentDates.size} active day(s) vs ${priorItems.length} across the prior ${priorDates.size} day(s).`,
      sampleLabel: `${distinctDates.length} active days`,
      tone: delta < -0.15 ? 'warning' : 'positive',
    });
  }

  return insights;
}
