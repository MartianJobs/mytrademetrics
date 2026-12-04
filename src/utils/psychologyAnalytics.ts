import {
  EmotionalState,
  ExecutionPsychologyAssessment,
  MT5Account,
  MarketSession,
  PostTradeAssessment,
  PreTradeAssessment,
  PsychologyEntry,
  PsychologyReviewNote,
  PsychologyScores,
  RuleViolationTag,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
} from '../types/trading';
import { resolveTradeStrategyDisplay } from '../data/strategyLibrary';
import { getTradeOutcome, sortTradesChronological } from './analytics';

export const TRADE_PSYCHOLOGY_STORAGE_KEY = 'tradeledger_trade_psych_v1';
export const PSYCHOLOGY_REVIEWS_STORAGE_KEY = 'tradeledger_psych_reviews_v1';

export const PRE_TRADE_EMOTIONS: EmotionalState[] = [
  'Calm',
  'Confident',
  'Focused',
  'Neutral',
  'Anxious',
  'Impatient',
  'Frustrated',
  'Fearful',
  'Overconfident',
  'Distracted',
  'Fatigued',
];

export const RULE_VIOLATION_TAGS: RuleViolationTag[] = [
  'Moved Stop',
  'Oversized',
  'Early Exit',
  'Chased Entry',
  'Unplanned Entry',
  'Revenge Trade',
  'Ignored Daily Bias',
  'Overtrading',
  'No Confirmation',
];

export const SCORE_METHODOLOGIES: {
  key: 'emotionalControl' | 'ruleAdherence' | 'patience' | 'executionQuality';
  title: string;
  formulaSummary: string;
  inputsUsed: string;
}[] = [
  {
    key: 'emotionalControl',
    title: 'Emotional Control Score',
    formulaSummary:
      'Mean of answered composure signals (0–10). Missing fields are omitted from the denominator—never penalized as zero—and profit/loss is excluded.',
    inputsUsed:
      'Pre-trade emotional state, mental clarity, inverted stress, inverted revenge urge, loss-recovery intent, plus post-trade frustration, regret, and next-decision spillover.',
  },
  {
    key: 'ruleAdherence',
    title: 'Rule Adherence Score',
    formulaSummary:
      'Mean of answered plan & risk compliance checks (0–10). A losing trade that obeyed every rule can still score 10.0/10.',
    inputsUsed:
      'Written trading plan alignment, planned entry, documented confirmation, stop-loss respected, consistent sizing, planned exit, and recorded rule violations.',
  },
  {
    key: 'patience',
    title: 'Patience Score',
    formulaSummary:
      'Mean of answered impulse-restraint inputs (0–10). Evaluates ability to wait for confirmation without FOMO or mid-trade meddling.',
    inputsUsed:
      'Pre-trade patience rating, inverted FOMO intensity, FOMO trigger flag, impulsive decision check, unplanned modification, and trade interference.',
  },
  {
    key: 'executionQuality',
    title: 'Execution Quality Score',
    formulaSummary:
      'Mean of answered execution mechanics & process satisfaction inputs (0–10). Independent of monetary profit or loss.',
    inputsUsed:
      'Planned entry, documented confirmation, stop-loss & exit consistency, sizing accuracy, zero interference/modification, inverted distraction, and execution satisfaction.',
  },
];

const EMOTION_CONTROL_WEIGHT: Record<EmotionalState, number> = {
  Calm: 10,
  Focused: 9.5,
  Confident: 9,
  Neutral: 8,
  Excited: 6.5,
  Overconfident: 5,
  Hesitant: 5,
  Impatient: 4,
  Distracted: 4,
  Fatigued: 4,
  Anxious: 3,
  Frustrated: 2.5,
  Fearful: 2.5,
};

function clamp10(n: number): number {
  return Math.max(0, Math.min(10, Number(n.toFixed(2))));
}

function invertScale10(val: number): number {
  // Maps 1 -> 10, 10 -> 1 so low stress/FOMO/frustration yields high control scores
  return clamp10(11 - val);
}

function meanOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((acc, v) => acc + v, 0);
  return clamp10(total / values.length);
}

/**
 * Calculates the 4 independent psychology scores (0-10).
 * CRITICAL INVARIANTS:
 * - Missing responses are NEVER treated as 0 (omitted from mean; all-missing returns null).
 * - Monetary P&L and R-multiple NEVER influence any score.
 * - Manual overrides are preserved alongside transparent calculated baselines.
 */
export function computePsychologyScores(
  record: Pick<
    TradePsychologyRecord,
    'preTrade' | 'execution' | 'postTrade' | 'manualOverrides'
  >,
): PsychologyScores {
  const pre: PreTradeAssessment = record.preTrade ?? {};
  const exec: ExecutionPsychologyAssessment = record.execution ?? {};
  const post: PostTradeAssessment = record.postTrade ?? {};
  const ov = record.manualOverrides;

  // 1. Emotional Control
  const ecInputs: number[] = [];
  if (pre.emotionalState !== undefined) {
    ecInputs.push(EMOTION_CONTROL_WEIGHT[pre.emotionalState] ?? 6);
  }
  const clarityVal =
    typeof pre.mentalClarity === 'number'
      ? pre.mentalClarity
      : typeof pre.focusLevel5 === 'number'
      ? pre.focusLevel5 * 2
      : undefined;
  if (typeof clarityVal === 'number') ecInputs.push(clamp10(clarityVal));
  const stressVal =
    typeof pre.stressLevel === 'number'
      ? pre.stressLevel
      : typeof pre.stressLevel5 === 'number'
      ? pre.stressLevel5 * 2 - 1
      : undefined;
  if (typeof stressVal === 'number') ecInputs.push(invertScale10(stressVal));
  if (typeof pre.revengeUrge === 'number') ecInputs.push(invertScale10(pre.revengeUrge));
  if (typeof pre.toRecoverLoss === 'boolean') ecInputs.push(pre.toRecoverLoss ? 1 : 10);
  if (typeof pre.feltPressureToTrade === 'boolean') {
    ecInputs.push(pre.feltPressureToTrade ? 3 : 10);
  }
  if (typeof post.frustrationLevel === 'number') {
    ecInputs.push(invertScale10(post.frustrationLevel));
  }
  if (typeof post.regretLevel === 'number') ecInputs.push(invertScale10(post.regretLevel));
  if (typeof post.affectedNextDecision === 'boolean') {
    ecInputs.push(post.affectedNextDecision ? 3 : 10);
  }

  // 2. Rule Adherence
  const raInputs: number[] = [];
  if (typeof pre.inWrittenPlan === 'boolean') raInputs.push(pre.inWrittenPlan ? 10 : 1);
  if (typeof exec.entryPlanned === 'boolean') raInputs.push(exec.entryPlanned ? 10 : 1);
  if (exec.followedPlannedRules !== undefined) {
    raInputs.push(
      exec.followedPlannedRules === 'Yes'
        ? 10
        : exec.followedPlannedRules === 'Partially'
        ? 5.5
        : 1,
    );
  }
  if (typeof exec.confirmationDocumented === 'boolean') {
    raInputs.push(exec.confirmationDocumented ? 10 : 2);
  }
  if (typeof exec.stopLossRespected === 'boolean') {
    raInputs.push(exec.stopLossRespected ? 10 : 0);
  }
  if (typeof exec.sizingConsistent === 'boolean') {
    raInputs.push(exec.sizingConsistent ? 10 : 1);
  }
  if (typeof exec.exitConsistent === 'boolean') {
    raInputs.push(exec.exitConsistent ? 10 : 2);
  }
  if (Array.isArray(exec.ruleViolations)) {
    const count = exec.ruleViolations.length;
    const violationScore = count === 0 ? 10 : count === 1 ? 6.5 : count === 2 ? 3.5 : 1;
    raInputs.push(violationScore);
  }

  // 3. Patience
  const patInputs: number[] = [];
  if (typeof pre.patience === 'number') patInputs.push(clamp10(pre.patience));
  if (typeof pre.fomoIntensity === 'number') {
    patInputs.push(invertScale10(pre.fomoIntensity));
  }
  if (typeof pre.becauseOfFomo === 'boolean') patInputs.push(pre.becauseOfFomo ? 1 : 10);
  if (typeof pre.feltPressureToTrade === 'boolean') {
    patInputs.push(pre.feltPressureToTrade ? 3 : 10);
  }
  if (typeof exec.impulsiveDecision === 'boolean') {
    patInputs.push(exec.impulsiveDecision ? 1 : 10);
  }
  if (typeof exec.interferedWithTrade === 'boolean') {
    patInputs.push(exec.interferedWithTrade ? 2.5 : 10);
  }
  if (typeof exec.unplannedModification === 'boolean') {
    patInputs.push(exec.unplannedModification ? 2 : 10);
  } else if (typeof exec.urgeToCloseOrChangePlan === 'boolean') {
    patInputs.push(exec.urgeToCloseOrChangePlan ? 3.5 : 10);
  }

  // 4. Execution Quality
  const eqInputs: number[] = [];
  if (typeof exec.entryPlanned === 'boolean') eqInputs.push(exec.entryPlanned ? 10 : 2);
  if (exec.followedPlannedRules !== undefined && typeof exec.entryPlanned !== 'boolean') {
    eqInputs.push(
      exec.followedPlannedRules === 'Yes'
        ? 10
        : exec.followedPlannedRules === 'Partially'
        ? 5.5
        : 1.5,
    );
  }
  if (typeof exec.confirmationDocumented === 'boolean') {
    eqInputs.push(exec.confirmationDocumented ? 10 : 2);
  }
  if (typeof exec.stopLossRespected === 'boolean') {
    eqInputs.push(exec.stopLossRespected ? 10 : 1);
  }
  if (typeof exec.sizingConsistent === 'boolean') {
    eqInputs.push(exec.sizingConsistent ? 10 : 2);
  }
  if (typeof exec.exitConsistent === 'boolean') {
    eqInputs.push(exec.exitConsistent ? 10 : 2);
  }
  if (typeof exec.interferedWithTrade === 'boolean') {
    eqInputs.push(exec.interferedWithTrade ? 2 : 10);
  }
  if (typeof exec.unplannedModification === 'boolean') {
    eqInputs.push(exec.unplannedModification ? 2 : 10);
  }
  if (typeof pre.distractionLevel === 'number') {
    eqInputs.push(invertScale10(pre.distractionLevel));
  }
  if (typeof post.executionSatisfaction === 'number') {
    eqInputs.push(clamp10(post.executionSatisfaction));
  }
  if (typeof post.disciplinedRegardlessOfOutcome === 'boolean') {
    eqInputs.push(post.disciplinedRegardlessOfOutcome ? 10 : 3);
  }

  const calcEC = meanOrNull(ecInputs);
  const calcRA = meanOrNull(raInputs);
  const calcPat = meanOrNull(patInputs);
  const calcEQ = meanOrNull(eqInputs);

  const ec =
    typeof ov?.emotionalControl === 'number' ? clamp10(ov.emotionalControl) : calcEC;
  const ra =
    typeof ov?.ruleAdherence === 'number' ? clamp10(ov.ruleAdherence) : calcRA;
  const pat = typeof ov?.patience === 'number' ? clamp10(ov.patience) : calcPat;
  const eq =
    typeof ov?.executionQuality === 'number' ? clamp10(ov.executionQuality) : calcEQ;

  const validFinal = [ec, ra, pat, eq].filter((v): v is number => v !== null);
  const overall = validFinal.length > 0 ? meanOrNull(validFinal) : null;

  const isManuallyOverridden = Boolean(
    typeof ov?.emotionalControl === 'number' ||
      typeof ov?.ruleAdherence === 'number' ||
      typeof ov?.patience === 'number' ||
      typeof ov?.executionQuality === 'number',
  );

  return {
    emotionalControl: ec,
    ruleAdherence: ra,
    patience: pat,
    executionQuality: eq,
    overall,
    calculated: {
      emotionalControl: calcEC,
      ruleAdherence: calcRA,
      patience: calcPat,
      executionQuality: calcEQ,
    },
    answeredCounts: {
      emotionalControl: ecInputs.length,
      ruleAdherence: raInputs.length,
      patience: patInputs.length,
      executionQuality: eqInputs.length,
    },
    isManuallyOverridden,
  };
}

export function buildRecordMetadataFromTrade(
  trade: Trade,
  accounts: MT5Account[],
  library: StrategyLibrary,
): Omit<
  TradePsychologyRecord,
  'id' | 'preTrade' | 'execution' | 'postTrade' | 'manualOverrides' | 'updatedAt'
> {
  const account = accounts.find((a) => a.id === trade.accountId);
  const strat = resolveTradeStrategyDisplay(trade, library);
  return {
    tradeId: trade.id,
    positionId: trade.ticketId,
    accountId: trade.accountId,
    accountName: account?.label ?? trade.accountId,
    broker: account?.brokerName ?? 'Manual / Local',
    strategy: strat.mainStrategyName,
    setupCategory: strat.categoryName,
    setup: strat.setupName,
    setupVariant: strat.variantName,
    instrument: trade.symbol,
    tradingSession: trade.session,
    tradeDate: trade.date,
    tradeTime: trade.time,
    tradeResult: getTradeOutcome(trade),
    rMultiple: trade.rMultiple,
  };
}

export function enrichPsychologyRecord(
  record: TradePsychologyRecord,
  trades: Trade[],
  accounts: MT5Account[],
  library: StrategyLibrary,
): TradePsychologyRecord {
  const linkedTrade = record.tradeId
    ? trades.find((t) => t.id === record.tradeId)
    : undefined;
  const account = accounts.find((a) => a.id === (linkedTrade?.accountId ?? record.accountId));
  if (linkedTrade) {
    return {
      ...record,
      ...buildRecordMetadataFromTrade(linkedTrade, accounts, library),
    };
  }
  return {
    ...record,
    accountName: account?.label ?? record.accountName,
    broker: account?.brokerName ?? record.broker,
  };
}

export function hasAnyPreTrade(r?: PreTradeAssessment): boolean {
  if (!r) return false;
  return Boolean(
    r.emotionalState ||
      r.mentalClarity !== undefined ||
      r.confidence !== undefined ||
      r.confidenceLevel5 !== undefined ||
      r.patience !== undefined ||
      r.stressLevel !== undefined ||
      r.stressLevel5 !== undefined ||
      r.focusLevel5 !== undefined ||
      r.fomoIntensity !== undefined ||
      r.revengeUrge !== undefined ||
      r.fatigueLevel !== undefined ||
      r.distractionLevel !== undefined ||
      r.motivation?.trim() ||
      r.inWrittenPlan !== undefined ||
      r.toRecoverLoss !== undefined ||
      r.becauseOfFomo !== undefined ||
      r.feltPressureToTrade !== undefined ||
      r.notes?.trim(),
  );
}

export function hasAnyExecution(r?: ExecutionPsychologyAssessment): boolean {
  if (!r) return false;
  return Boolean(
    r.entryPlanned !== undefined ||
      r.followedPlannedRules !== undefined ||
      r.duringEmotionalState !== undefined ||
      r.urgeToCloseOrChangePlan !== undefined ||
      r.confirmationDocumented !== undefined ||
      r.stopLossRespected !== undefined ||
      r.sizingConsistent !== undefined ||
      r.exitConsistent !== undefined ||
      r.impulsiveDecision !== undefined ||
      r.unplannedModification !== undefined ||
      r.interferedWithTrade !== undefined ||
      (r.ruleViolations && r.ruleViolations.length > 0) ||
      r.notes?.trim(),
  );
}

export function hasAnyPostTrade(r?: PostTradeAssessment): boolean {
  if (!r) return false;
  return Boolean(
    r.emotionAfterClosing ||
      r.postReaction !== undefined ||
      r.disciplinedRegardlessOfOutcome !== undefined ||
      r.executionSatisfaction !== undefined ||
      r.regretLevel !== undefined ||
      r.frustrationLevel !== undefined ||
      r.reliefLevel !== undefined ||
      r.emotionalResponseToPnl?.trim() ||
      r.affectedNextDecision !== undefined ||
      r.whatDoneWell?.trim() ||
      r.whatToImprove?.trim() ||
      r.lessonsLearned?.trim(),
  );
}

export function isFomoTriggered(r: TradePsychologyRecord): boolean {
  return Boolean(
    r.preTrade?.becauseOfFomo === true ||
      (typeof r.preTrade?.fomoIntensity === 'number' && r.preTrade.fomoIntensity >= 6),
  );
}

export function isRevengeTriggered(r: TradePsychologyRecord): boolean {
  return Boolean(
    r.preTrade?.toRecoverLoss === true ||
      (typeof r.preTrade?.revengeUrge === 'number' && r.preTrade.revengeUrge >= 6),
  );
}

export function isImpulsiveTriggered(r: TradePsychologyRecord): boolean {
  return Boolean(
    r.execution?.impulsiveDecision === true || r.execution?.unplannedModification === true,
  );
}

export interface ScoreAggregation {
  emotionalControl: number | null;
  ruleAdherence: number | null;
  patience: number | null;
  executionQuality: number | null;
  overall: number | null;
}

export function aggregateScores(records: TradePsychologyRecord[]): ScoreAggregation {
  const ec: number[] = [];
  const ra: number[] = [];
  const pat: number[] = [];
  const eq: number[] = [];

  for (const r of records) {
    const s = computePsychologyScores(r);
    if (s.emotionalControl !== null) ec.push(s.emotionalControl);
    if (s.ruleAdherence !== null) ra.push(s.ruleAdherence);
    if (s.patience !== null) pat.push(s.patience);
    if (s.executionQuality !== null) eq.push(s.executionQuality);
  }

  const mEC = meanOrNull(ec);
  const mRA = meanOrNull(ra);
  const mPat = meanOrNull(pat);
  const mEQ = meanOrNull(eq);
  const valid = [mEC, mRA, mPat, mEQ].filter((v): v is number => v !== null);

  return {
    emotionalControl: mEC,
    ruleAdherence: mRA,
    patience: mPat,
    executionQuality: mEQ,
    overall: valid.length > 0 ? meanOrNull(valid) : null,
  };
}

export interface EmotionOutcomeRow {
  emotion: EmotionalState;
  assessments: number;
  linkedTrades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  avgR: number | null;
  netPnl: number;
  scores: ScoreAggregation;
}

export interface DimensionScoreRow {
  key: string;
  subLabel?: string;
  assessments: number;
  linkedTrades: number;
  scores: ScoreAggregation;
  impulsiveRate: number | null;
  fomoRate: number | null;
}

export interface StreakPerformanceRow {
  bucket: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  avgR: number | null;
  netPnl: number;
  assessedCount: number;
  revengeRate: number | null;
  impulsiveRate: number | null;
}

export interface ViolationFrequencyRow {
  tag: RuleViolationTag;
  count: number;
  pctOfExecutionAssessed: number;
}

export interface MonthlyBehavioralTrendRow {
  month: string; // YYYY-MM
  assessments: number;
  scores: ScoreAggregation;
  fomoRate: number | null;
  impulsiveRate: number | null;
  revengeRate: number | null;
}

export interface BehavioralAnalyticsReport {
  totalAssessments: number;
  linkedTradeCount: number;
  byEmotionalState: EmotionOutcomeRow[];
  ruleAdherenceByStrategy: DimensionScoreRow[];
  executionQualityBySetup: DimensionScoreRow[];
  scoresByAccount: DimensionScoreRow[];
  scoresBySession: DimensionScoreRow[];
  afterConsecutiveWins: StreakPerformanceRow[];
  afterConsecutiveLosses: StreakPerformanceRow[];
  impulsiveStats: { count: number; denominator: number; rate: number | null };
  fomoStats: { count: number; denominator: number; rate: number | null };
  revengeStats: { count: number; denominator: number; rate: number | null };
  commonRuleViolations: ViolationFrequencyRow[];
  monthlyTrends: MonthlyBehavioralTrendRow[];
}

export function computeBehavioralAnalytics(
  records: TradePsychologyRecord[],
  trades: Trade[],
  accounts: MT5Account[],
  library: StrategyLibrary,
): BehavioralAnalyticsReport {
  const enriched = records.map((r) => enrichPsychologyRecord(r, trades, accounts, library));
  const tradeMap = new Map(trades.map((t) => [t.id, t]));
  const recordByTradeId = new Map<string, TradePsychologyRecord>();
  for (const r of enriched) {
    if (r.tradeId) recordByTradeId.set(r.tradeId, r);
  }

  // 1 & 4. Win rate & Avg R by recorded Pre-Trade emotional state
  const emotionMap = new Map<EmotionalState, TradePsychologyRecord[]>();
  for (const r of enriched) {
    const em = r.preTrade?.emotionalState;
    if (!em) continue;
    const list = emotionMap.get(em) ?? [];
    list.push(r);
    emotionMap.set(em, list);
  }

  const byEmotionalState: EmotionOutcomeRow[] = Array.from(emotionMap.entries())
    .map(([emotion, list]) => {
      let linked = 0;
      let wins = 0;
      let losses = 0;
      let totalR = 0;
      let netPnl = 0;
      for (const r of list) {
        const tr = r.tradeId ? tradeMap.get(r.tradeId) : undefined;
        const result = tr ? getTradeOutcome(tr) : r.tradeResult;
        const rVal = tr ? tr.rMultiple : r.rMultiple;
        if (result) {
          linked++;
          if (result === 'Win') wins++;
          else if (result === 'Loss') losses++;
          if (typeof rVal === 'number') totalR += rVal;
          if (tr) netPnl += tr.netPnl;
        }
      }
      const decisive = wins + losses;
      return {
        emotion,
        assessments: list.length,
        linkedTrades: linked,
        wins,
        losses,
        winRate: decisive > 0 ? (wins / decisive) * 100 : null,
        avgR: linked > 0 ? totalR / linked : null,
        netPnl,
        scores: aggregateScores(list),
      };
    })
    .sort((a, b) => b.assessments - a.assessments);

  const buildDimensionRows = (
    getKey: (r: TradePsychologyRecord) => string,
    getSub?: (r: TradePsychologyRecord) => string | undefined,
  ): DimensionScoreRow[] => {
    const groups = new Map<
      string,
      { sub?: string; rows: TradePsychologyRecord[] }
    >();
    for (const r of enriched) {
      const k = getKey(r);
      const existing = groups.get(k) ?? { sub: getSub?.(r), rows: [] };
      existing.rows.push(r);
      groups.set(k, existing);
    }

    return Array.from(groups.entries())
      .map(([key, { sub, rows }]) => {
        const execAssessed = rows.filter((x) => hasAnyExecution(x.execution));
        const preAssessed = rows.filter((x) => hasAnyPreTrade(x.preTrade));
        const impCount = execAssessed.filter(isImpulsiveTriggered).length;
        const fomoCount = preAssessed.filter(isFomoTriggered).length;
        return {
          key,
          subLabel: sub,
          assessments: rows.length,
          linkedTrades: rows.filter((x) => Boolean(x.tradeId)).length,
          scores: aggregateScores(rows),
          impulsiveRate:
            execAssessed.length > 0 ? (impCount / execAssessed.length) * 100 : null,
          fomoRate:
            preAssessed.length > 0 ? (fomoCount / preAssessed.length) * 100 : null,
        };
      })
      .sort((a, b) => b.assessments - a.assessments);
  };

  // 2. Rule adherence by strategy
  const ruleAdherenceByStrategy = buildDimensionRows((r) => r.strategy || 'Unassigned');

  // 3. Execution quality by setup
  const executionQualityBySetup = buildDimensionRows((r) => r.setup || 'Unassigned');

  // 5. Psychology scores by account (strictly grouped by accountId)
  const scoresByAccountMap = buildDimensionRows(
    (r) => r.accountId,
    (r) => `${r.accountName} · ${r.broker}`,
  ).map((row) => {
    const acc = accounts.find((a) => a.id === row.key);
    return {
      ...row,
      key: acc?.label ?? row.subLabel?.split(' · ')[0] ?? row.key,
      subLabel: acc ? `${acc.brokerName} · ${acc.accountType}` : row.subLabel,
    };
  });

  // 6. Psychology scores by trading session
  const scoresBySession = buildDimensionRows((r) => r.tradingSession);

  // 7 & 8. Performance after consecutive wins / losses (strictly tracked per account chronologically)
  const tradesByAccount = new Map<string, Trade[]>();
  for (const t of sortTradesChronological(trades)) {
    const list = tradesByAccount.get(t.accountId) ?? [];
    list.push(t);
    tradesByAccount.set(t.accountId, list);
  }

  const winStreakBuckets: Record<string, Trade[]> = {
    'After 1 Win': [],
    'After 2+ Wins': [],
    'After 3+ Wins': [],
  };
  const lossStreakBuckets: Record<string, Trade[]> = {
    'After 1 Loss': [],
    'After 2+ Losses': [],
    'After 3+ Losses': [],
  };

  for (const [, accTrades] of tradesByAccount.entries()) {
    let winStreak = 0;
    let lossStreak = 0;
    for (const t of accTrades) {
      if (winStreak === 1) winStreakBuckets['After 1 Win'].push(t);
      if (winStreak >= 2) winStreakBuckets['After 2+ Wins'].push(t);
      if (winStreak >= 3) winStreakBuckets['After 3+ Wins'].push(t);

      if (lossStreak === 1) lossStreakBuckets['After 1 Loss'].push(t);
      if (lossStreak >= 2) lossStreakBuckets['After 2+ Losses'].push(t);
      if (lossStreak >= 3) lossStreakBuckets['After 3+ Losses'].push(t);

      const outcome = getTradeOutcome(t);
      if (outcome === 'Win') {
        winStreak++;
        lossStreak = 0;
      } else if (outcome === 'Loss') {
        lossStreak++;
        winStreak = 0;
      }
      // Breakeven leaves running streak unchanged
    }
  }

  const summarizeStreakBucket = (
    bucket: string,
    bucketTrades: Trade[],
  ): StreakPerformanceRow => {
    let wins = 0;
    let losses = 0;
    let totalR = 0;
    let netPnl = 0;
    let assessedCount = 0;
    let preCount = 0;
    let execCount = 0;
    let revengeCount = 0;
    let impCount = 0;

    for (const t of bucketTrades) {
      const outcome = getTradeOutcome(t);
      if (outcome === 'Win') wins++;
      else if (outcome === 'Loss') losses++;
      totalR += t.rMultiple;
      netPnl += t.netPnl;

      const psy = recordByTradeId.get(t.id);
      if (psy) {
        assessedCount++;
        if (hasAnyPreTrade(psy.preTrade)) {
          preCount++;
          if (isRevengeTriggered(psy)) revengeCount++;
        }
        if (hasAnyExecution(psy.execution)) {
          execCount++;
          if (isImpulsiveTriggered(psy)) impCount++;
        }
      }
    }

    const decisive = wins + losses;
    return {
      bucket,
      trades: bucketTrades.length,
      wins,
      losses,
      winRate: decisive > 0 ? (wins / decisive) * 100 : null,
      avgR: bucketTrades.length > 0 ? totalR / bucketTrades.length : null,
      netPnl,
      assessedCount,
      revengeRate: preCount > 0 ? (revengeCount / preCount) * 100 : null,
      impulsiveRate: execCount > 0 ? (impCount / execCount) * 100 : null,
    };
  };

  const afterConsecutiveWins = Object.entries(winStreakBuckets).map(([b, list]) =>
    summarizeStreakBucket(b, list),
  );
  const afterConsecutiveLosses = Object.entries(lossStreakBuckets).map(([b, list]) =>
    summarizeStreakBucket(b, list),
  );

  // 9, 10, 11. Impulsive, FOMO, Revenge frequencies
  const execAssessedAll = enriched.filter((r) => hasAnyExecution(r.execution));
  const preAssessedAll = enriched.filter((r) => hasAnyPreTrade(r.preTrade));

  const impulsiveCount = execAssessedAll.filter(isImpulsiveTriggered).length;
  const fomoCount = preAssessedAll.filter(isFomoTriggered).length;
  const revengeCount = preAssessedAll.filter(isRevengeTriggered).length;

  // 12. Most common rule violations
  const violationCounts = new Map<RuleViolationTag, number>();
  for (const r of execAssessedAll) {
    for (const tag of r.execution?.ruleViolations ?? []) {
      violationCounts.set(tag, (violationCounts.get(tag) ?? 0) + 1);
    }
  }
  const commonRuleViolations: ViolationFrequencyRow[] = Array.from(
    violationCounts.entries(),
  )
    .map(([tag, count]) => ({
      tag,
      count,
      pctOfExecutionAssessed:
        execAssessedAll.length > 0 ? (count / execAssessedAll.length) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 13. Monthly behavioral trends
  const byMonth = new Map<string, TradePsychologyRecord[]>();
  for (const r of enriched) {
    const m = r.tradeDate.slice(0, 7);
    const list = byMonth.get(m) ?? [];
    list.push(r);
    byMonth.set(m, list);
  }
  const monthlyTrends: MonthlyBehavioralTrendRow[] = Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, rows]) => {
      const pre = rows.filter((x) => hasAnyPreTrade(x.preTrade));
      const exec = rows.filter((x) => hasAnyExecution(x.execution));
      return {
        month,
        assessments: rows.length,
        scores: aggregateScores(rows),
        fomoRate:
          pre.length > 0 ? (pre.filter(isFomoTriggered).length / pre.length) * 100 : null,
        impulsiveRate:
          exec.length > 0
            ? (exec.filter(isImpulsiveTriggered).length / exec.length) * 100
            : null,
        revengeRate:
          pre.length > 0
            ? (pre.filter(isRevengeTriggered).length / pre.length) * 100
            : null,
      };
    });

  return {
    totalAssessments: enriched.length,
    linkedTradeCount: enriched.filter((r) => Boolean(r.tradeId)).length,
    byEmotionalState,
    ruleAdherenceByStrategy,
    executionQualityBySetup,
    scoresByAccount: scoresByAccountMap,
    scoresBySession,
    afterConsecutiveWins,
    afterConsecutiveLosses,
    impulsiveStats: {
      count: impulsiveCount,
      denominator: execAssessedAll.length,
      rate:
        execAssessedAll.length > 0
          ? (impulsiveCount / execAssessedAll.length) * 100
          : null,
    },
    fomoStats: {
      count: fomoCount,
      denominator: preAssessedAll.length,
      rate:
        preAssessedAll.length > 0 ? (fomoCount / preAssessedAll.length) * 100 : null,
    },
    revengeStats: {
      count: revengeCount,
      denominator: preAssessedAll.length,
      rate:
        preAssessedAll.length > 0
          ? (revengeCount / preAssessedAll.length) * 100
          : null,
    },
    commonRuleViolations,
    monthlyTrends,
  };
}

// ---------- Module 7: Daily, Weekly & Monthly Review Builders ----------

export function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export interface DailyReviewSummary {
  date: string;
  tradeCount: number;
  assessedCount: number;
  scores: ScoreAggregation;
  bestExecution: {
    symbol: string;
    setup: string;
    executionQuality: number | null;
    ruleAdherence: number | null;
    source: 'psychology' | 'grade';
  } | null;
  mostCommonMistake: string;
  emotionalTriggers: string[];
  lessonsLearned: string[];
}

export function buildDailyReviewSummary(
  date: string,
  trades: Trade[],
  records: TradePsychologyRecord[],
  legacyEntries: PsychologyEntry[],
): DailyReviewSummary {
  const dayTrades = trades.filter((t) => t.date === date);
  const dayRecords = records.filter((r) => r.tradeDate === date);
  const dayLegacy = legacyEntries.filter((e) => e.date === date);
  const scores = aggregateScores(dayRecords);

  // Best execution by process quality (Execution Quality + Rule Adherence), NOT monetary P&L
  let bestExecution: DailyReviewSummary['bestExecution'] = null;
  if (dayRecords.length > 0) {
    let topRec: TradePsychologyRecord | null = null;
    let topVal = -1;
    for (const r of dayRecords) {
      const s = computePsychologyScores(r);
      const val = s.executionQuality ?? s.ruleAdherence ?? s.overall ?? -1;
      if (val > topVal) {
        topVal = val;
        topRec = r;
      }
    }
    if (topRec && topVal >= 0) {
      const s = computePsychologyScores(topRec);
      bestExecution = {
        symbol: topRec.instrument,
        setup: topRec.setup,
        executionQuality: s.executionQuality,
        ruleAdherence: s.ruleAdherence,
        source: 'psychology',
      };
    }
  }
  if (!bestExecution && dayTrades.length > 0) {
    const gradeRank: Record<string, number> = { 'A+': 4, A: 3, B: 2, C: 1 };
    const topTrade = [...dayTrades].sort(
      (a, b) =>
        (gradeRank[b.setupGrade ?? b.grade] ?? 0) -
        (gradeRank[a.setupGrade ?? a.grade] ?? 0),
    )[0];
    bestExecution = {
      symbol: topTrade.symbol,
      setup: topTrade.setup,
      executionQuality: null,
      ruleAdherence: null,
      source: 'grade',
    };
  }

  // Most common mistake / violation
  const mistakeCounts = new Map<string, number>();
  for (const r of dayRecords) {
    for (const v of r.execution?.ruleViolations ?? []) {
      mistakeCounts.set(v, (mistakeCounts.get(v) ?? 0) + 1);
    }
  }
  for (const t of dayTrades) {
    if (t.mistake && t.mistake !== 'None') {
      mistakeCounts.set(t.mistake, (mistakeCounts.get(t.mistake) ?? 0) + 1);
    }
  }
  const topMistake = Array.from(mistakeCounts.entries()).sort((a, b) => b[1] - a[1])[0];

  // Emotional triggers
  const triggers = new Set<string>();
  for (const r of dayRecords) {
    if (r.preTrade?.emotionalState) {
      triggers.add(`Pre-trade: ${r.preTrade.emotionalState}`);
    }
    if (isFomoTriggered(r)) triggers.add('FOMO trigger active');
    if (isRevengeTriggered(r)) triggers.add('Loss-recovery / revenge urge');
    if (r.postTrade?.emotionalResponseToPnl?.trim()) {
      triggers.add(r.postTrade.emotionalResponseToPnl.trim());
    }
  }
  for (const e of dayLegacy) {
    if (e.triggers && e.triggers !== 'None noted') triggers.add(e.triggers);
  }

  // Lessons learned
  const lessons = new Set<string>();
  for (const r of dayRecords) {
    if (r.postTrade?.lessonsLearned?.trim()) lessons.add(r.postTrade.lessonsLearned.trim());
  }
  for (const t of dayTrades) {
    if (t.lessons?.trim()) lessons.add(t.lessons.trim());
  }
  for (const e of dayLegacy) {
    if (e.actionPlan?.trim()) lessons.add(e.actionPlan.trim());
  }

  return {
    date,
    tradeCount: dayTrades.length,
    assessedCount: dayRecords.length,
    scores,
    bestExecution,
    mostCommonMistake: topMistake ? `${topMistake[0]} (${topMistake[1]}×)` : 'None recorded',
    emotionalTriggers: Array.from(triggers),
    lessonsLearned: Array.from(lessons),
  };
}

export interface WeeklyReviewSummary {
  weekKey: string;
  tradeCount: number;
  assessedCount: number;
  scores: ScoreAggregation;
  byAccount: { accountName: string; broker: string; assessments: number; scores: ScoreAggregation }[];
  byStrategy: { strategy: string; assessments: number; ruleAdherence: number | null }[];
  recurringMistakes: { label: string; count: number }[];
}

export function buildWeeklyReviewSummary(
  weekKey: string,
  trades: Trade[],
  records: TradePsychologyRecord[],
): WeeklyReviewSummary {
  const weekTrades = trades.filter((t) => getIsoWeekKey(t.date) === weekKey);
  const weekRecords = records.filter((r) => getIsoWeekKey(r.tradeDate) === weekKey);

  const accGroups = new Map<string, { name: string; broker: string; rows: TradePsychologyRecord[] }>();
  const stratGroups = new Map<string, TradePsychologyRecord[]>();
  const mistakeCounts = new Map<string, number>();

  for (const r of weekRecords) {
    const acc = accGroups.get(r.accountId) ?? {
      name: r.accountName,
      broker: r.broker,
      rows: [],
    };
    acc.rows.push(r);
    accGroups.set(r.accountId, acc);

    const sRows = stratGroups.get(r.strategy) ?? [];
    sRows.push(r);
    stratGroups.set(r.strategy, sRows);

    for (const v of r.execution?.ruleViolations ?? []) {
      mistakeCounts.set(v, (mistakeCounts.get(v) ?? 0) + 1);
    }
  }
  for (const t of weekTrades) {
    if (t.mistake && t.mistake !== 'None') {
      mistakeCounts.set(t.mistake, (mistakeCounts.get(t.mistake) ?? 0) + 1);
    }
  }

  return {
    weekKey,
    tradeCount: weekTrades.length,
    assessedCount: weekRecords.length,
    scores: aggregateScores(weekRecords),
    byAccount: Array.from(accGroups.values()).map((g) => ({
      accountName: g.name,
      broker: g.broker,
      assessments: g.rows.length,
      scores: aggregateScores(g.rows),
    })),
    byStrategy: Array.from(stratGroups.entries()).map(([strategy, rows]) => ({
      strategy,
      assessments: rows.length,
      ruleAdherence: aggregateScores(rows).ruleAdherence,
    })),
    recurringMistakes: Array.from(mistakeCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export interface MonthlyReviewSummary {
  monthKey: string;
  tradeCount: number;
  assessedCount: number;
  scores: ScoreAggregation;
  previousMonthScores: ScoreAggregation | null;
  mostImprovedCategory: { label: string; delta: number } | null;
  ruleAdherenceTrend: { label: string; score: number | null; count: number }[];
  recurringIssues: { label: string; count: number }[];
}

export function buildMonthlyReviewSummary(
  monthKey: string,
  trades: Trade[],
  records: TradePsychologyRecord[],
): MonthlyReviewSummary {
  const monthTrades = trades.filter((t) => t.date.slice(0, 7) === monthKey);
  const monthRecords = records.filter((r) => r.tradeDate.slice(0, 7) === monthKey);
  const scores = aggregateScores(monthRecords);

  // Previous month comparison
  const [y, m] = monthKey.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevRecords = records.filter((r) => r.tradeDate.slice(0, 7) === prevKey);
  const previousMonthScores = prevRecords.length > 0 ? aggregateScores(prevRecords) : null;

  let mostImprovedCategory: { label: string; delta: number } | null = null;
  if (previousMonthScores) {
    const candidates: { label: string; cur: number | null; prev: number | null }[] = [
      {
        label: 'Emotional Control',
        cur: scores.emotionalControl,
        prev: previousMonthScores.emotionalControl,
      },
      {
        label: 'Rule Adherence',
        cur: scores.ruleAdherence,
        prev: previousMonthScores.ruleAdherence,
      },
      { label: 'Patience', cur: scores.patience, prev: previousMonthScores.patience },
      {
        label: 'Execution Quality',
        cur: scores.executionQuality,
        prev: previousMonthScores.executionQuality,
      },
    ];
    for (const c of candidates) {
      if (c.cur !== null && c.prev !== null) {
        const delta = Number((c.cur - c.prev).toFixed(2));
        if (!mostImprovedCategory || delta > mostImprovedCategory.delta) {
          mostImprovedCategory = { label: c.label, delta };
        }
      }
    }
  }

  // Week-by-week rule adherence inside this month
  const weekBuckets = new Map<string, TradePsychologyRecord[]>();
  const issueCounts = new Map<string, number>();

  for (const r of monthRecords) {
    const wk = getIsoWeekKey(r.tradeDate);
    const list = weekBuckets.get(wk) ?? [];
    list.push(r);
    weekBuckets.set(wk, list);

    for (const v of r.execution?.ruleViolations ?? []) {
      issueCounts.set(v, (issueCounts.get(v) ?? 0) + 1);
    }
  }
  for (const t of monthTrades) {
    if (t.mistake && t.mistake !== 'None') {
      issueCounts.set(t.mistake, (issueCounts.get(t.mistake) ?? 0) + 1);
    }
  }

  const ruleAdherenceTrend = Array.from(weekBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([wk, rows]) => ({
      label: wk,
      score: aggregateScores(rows).ruleAdherence,
      count: rows.length,
    }));

  return {
    monthKey,
    tradeCount: monthTrades.length,
    assessedCount: monthRecords.length,
    scores,
    previousMonthScores,
    mostImprovedCategory,
    ruleAdherenceTrend,
    recurringIssues: Array.from(issueCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
  };
}

// ---------- Module 10: Backup & Restore Helpers ----------

export interface PsychologyBackupPayload {
  version: 1;
  exportedAt: string;
  tradePsychologyRecords: TradePsychologyRecord[];
  psychologyEntries: PsychologyEntry[];
  psychologyReviews: PsychologyReviewNote[];
}

export function buildPsychologyBackup(
  tradePsychologyRecords: TradePsychologyRecord[],
  psychologyEntries: PsychologyEntry[],
  psychologyReviews: PsychologyReviewNote[],
): PsychologyBackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tradePsychologyRecords,
    psychologyEntries,
    psychologyReviews,
  };
}

export function parsePsychologyBackup(
  rawJson: string,
): { ok: true; payload: PsychologyBackupPayload } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<PsychologyBackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid backup file: expected a JSON object.' };
    }
    if (!Array.isArray(parsed.tradePsychologyRecords) && !Array.isArray(parsed.psychologyEntries)) {
      return {
        ok: false,
        error:
          'Backup file does not contain recognized psychology record arrays (tradePsychologyRecords or psychologyEntries).',
      };
    }

    const rawRecords = Array.isArray(parsed.tradePsychologyRecords)
      ? parsed.tradePsychologyRecords
      : [];
    // Deduplicate trade-linked records by tradeId and standalone records by id
    const seenTradeIds = new Set<string>();
    const seenIds = new Set<string>();
    const dedupedRecords: TradePsychologyRecord[] = [];
    for (const rec of rawRecords) {
      if (!rec || typeof rec !== 'object' || !rec.id || !rec.accountId || !rec.tradeDate) {
        continue;
      }
      if (rec.tradeId) {
        if (seenTradeIds.has(rec.tradeId)) continue;
        seenTradeIds.add(rec.tradeId);
      }
      if (seenIds.has(rec.id)) continue;
      seenIds.add(rec.id);
      dedupedRecords.push(rec);
    }

    const rawLegacy = Array.isArray(parsed.psychologyEntries)
      ? parsed.psychologyEntries.filter(
          (e): e is PsychologyEntry =>
            Boolean(e && typeof e === 'object' && e.id && e.date && e.reflection !== undefined),
        )
      : [];

    const rawReviews = Array.isArray(parsed.psychologyReviews)
      ? parsed.psychologyReviews.filter(
          (rv): rv is PsychologyReviewNote =>
            Boolean(rv && typeof rv === 'object' && rv.id && rv.periodType && rv.periodKey),
        )
      : [];

    return {
      ok: true,
      payload: {
        version: 1,
        exportedAt: parsed.exportedAt ?? new Date().toISOString(),
        tradePsychologyRecords: dedupedRecords,
        psychologyEntries: rawLegacy,
        psychologyReviews: rawReviews,
      },
    };
  } catch {
    return { ok: false, error: 'Malformed JSON file. Unable to parse backup.' };
  }
}
