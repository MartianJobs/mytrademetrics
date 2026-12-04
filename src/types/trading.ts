export type NavView =
  | 'dashboard'
  | 'history'
  | 'analytics'
  | 'calendar'
  | 'psychology'
  | 'library'
  | 'reports'
  | 'accounts'
  | 'pricing'
  | 'checkout'
  | 'billing'
  | 'admin-billing';

export type AssetClass = 'Futures' | 'Equities' | 'Options' | 'Forex' | 'Crypto';
export type TradeSide = 'Long' | 'Short';
export type MarketSession = 'NY Open' | 'NY Midday' | 'NY Close' | 'London' | 'Asia';
export type SetupStrategy = string;
export type ExecutionGrade = 'A+' | 'A' | 'B' | 'C';
export type ExecutionType = 'Manual' | 'Preset' | 'Custom';
export type TradeOutcome = 'Win' | 'Loss' | 'Breakeven';

export interface MainStrategy {
  id: string;
  name: string;
  description?: string;
  isCustom?: boolean;
}

export interface SetupCategory {
  id: string;
  mainStrategyId: string;
  name: string;
  description?: string;
  isCustom?: boolean;
}

export interface StrategySetup {
  id: string;
  name: string;
  categoryIds: string[]; // Normalized many-to-many links across categories/strategies
  description?: string;
  checklist?: string[];
  isFavorite?: boolean;
  isCustom?: boolean;
}

export interface SetupVariant {
  id: string;
  setupId: string;
  name: string;
  description?: string;
  isCustom?: boolean;
}

export interface StrategyLibrary {
  mainStrategies: MainStrategy[];
  setupCategories: SetupCategory[];
  setups: StrategySetup[];
  setupVariants: SetupVariant[];
}

export interface SetupChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export type MistakeTag =
  | 'None'
  | 'Chased Entry'
  | 'Early Exit'
  | 'Oversized'
  | 'Moved Stop'
  | 'Counter-Trend'
  | 'Fought Daily Bias';

export type EmotionalState =
  | 'Calm'
  | 'Confident'
  | 'Focused'
  | 'Neutral'
  | 'Excited'
  | 'Anxious'
  | 'Impatient'
  | 'Frustrated'
  | 'Fearful'
  | 'Overconfident'
  | 'Distracted'
  | 'Fatigued'
  | 'Hesitant';

export type PlannedRulesCompliance = 'Yes' | 'Partially' | 'No';

export type PostTradeReaction =
  | 'Satisfied'
  | 'Calm'
  | 'Disappointed'
  | 'Frustrated'
  | 'Regretful'
  | 'Relieved'
  | 'Neutral';

export type DataSource =
  | 'Manual'
  | 'MT5 HTML Import'
  | 'MT5 PDF Import'
  | 'MT5 CSV Import'
  | 'MT5 EA Bridge';

export type MT5AccountType =
  | 'Live'
  | 'Demo'
  | 'Prop Challenge'
  | 'Funded'
  | 'Competition'
  | 'Backtesting';

export type AccountLabelPreset =
  | 'Personal Account'
  | 'FundedNext Competition'
  | 'Demo Account'
  | 'Backtesting Account'
  | 'Funded Prop Account';

export type ConnectionStatus =
  | 'Import Only'
  | 'EA Bridge Ready'
  | 'Live Synced'
  | 'Manual';

export type ICTBias = 'Bullish' | 'Bearish' | 'Neutral';
export type ICTStructure =
  | 'BOS (Break of Structure)'
  | 'CHoCH (Change of Character)'
  | 'MSS (Market Structure Shift)'
  | 'Consolidation';
export type DealingRangeZone = 'Discount' | 'Premium' | 'Equilibrium';
export type ICTKillzone =
  | 'Asian Killzone'
  | 'London Open'
  | 'NY AM Killzone'
  | 'London Close'
  | 'NY PM Session'
  | 'Other';

export interface ICTSessionRange {
  high?: number;
  low?: number;
}

export interface ICTContext {
  htfBias: ICTBias;
  dailyBias: ICTBias;
  marketStructure: ICTStructure;
  dealingRangeZone: DealingRangeZone;
  killzone: ICTKillzone;
  pdArrays: string[];
  asianRange: ICTSessionRange;
  londonRange: ICTSessionRange;
  nyRange: ICTSessionRange;
}

export interface MT5Account {
  id: string;
  label: string;
  brokerName: string;
  accountNumberMasked: string; // e.g. "•••• 4829"
  currency: string;
  accountType: MT5AccountType;
  initialBalance: number;
  currentBalance: number;
  equity: number;
  leverage: string; // e.g. "1:100"
  dailyMaxLoss: number;
  connectionStatus: ConnectionStatus;
  lastSyncAt: string | null; // ISO timestamp or null
  bridgeToken?: string;
  dataSourceSummary: DataSource;
}

export interface AccountTransaction {
  id: string;
  accountId: string;
  ticketId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  type: 'Deposit' | 'Withdrawal' | 'Credit' | 'Fee';
  amount: number; // positive for deposit/credit, negative for withdrawal/fee
  comment: string;
  dataSource: DataSource;
}

export interface Trade {
  id: string;
  accountId: string;
  ticketId?: string;
  dataSource: DataSource;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  symbol: string;
  assetClass: AssetClass;
  side: TradeSide;
  session: MarketSession;
  setup: SetupStrategy;
  mainStrategyId?: string;
  setupCategoryId?: string;
  setupId?: string;
  setupVariantId?: string;
  executionType?: ExecutionType;
  setupGrade?: ExecutionGrade;
  customSetupName?: string;
  setupNotes?: string;
  setupChecklist?: SetupChecklistItem[];
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit?: number;
  quantity: number;
  multiplier: number;
  commission: number;
  swap: number;
  fees: number; // total trading costs (commission + abs(swap) + extra fees)
  grossPnl: number;
  netPnl: number;
  riskAmount: number;
  rMultiple: number;
  grade: ExecutionGrade;
  mistake: MistakeTag;
  notes: string;
  lessons: string;
  ictContext?: ICTContext;
}

export interface PsychologyRuleCheck {
  followedPlan: boolean;
  respectedMaxLoss: boolean;
  waitedConfirmation: boolean;
  properSizing: boolean;
}

export interface PsychologyEntry {
  id: string;
  accountId?: string;
  tradeId?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  phase: 'Pre-Market' | 'Intraday Check' | 'Post-Market';
  emotion: EmotionalState | 'FOMO';
  disciplineScore: number; // 1 to 5
  energyLevel: number; // 1 to 5
  rules: PsychologyRuleCheck;
  triggers: string;
  reflection: string;
  actionPlan: string;
}

export interface PreTradeAssessment {
  emotionalState?: EmotionalState;
  mentalClarity?: number; // 1-10
  confidence?: number; // 1-10
  confidenceLevel5?: number; // 1-5 visual scale
  patience?: number; // 1-10
  stressLevel?: number; // 1-10
  stressLevel5?: number; // 1-5 visual scale
  focusLevel5?: number; // 1-5 visual scale
  fomoIntensity?: number; // 1-10
  revengeUrge?: number; // 1-10
  fatigueLevel?: number; // 1-10
  distractionLevel?: number; // 1-10
  motivation?: string;
  inWrittenPlan?: boolean;
  feltPressureToTrade?: boolean;
  toRecoverLoss?: boolean;
  becauseOfFomo?: boolean;
  notes?: string;
}

export type RuleViolationTag =
  | 'Moved Stop'
  | 'Oversized'
  | 'Early Exit'
  | 'Chased Entry'
  | 'Unplanned Entry'
  | 'Revenge Trade'
  | 'Ignored Daily Bias'
  | 'Overtrading'
  | 'No Confirmation';

export interface ExecutionPsychologyAssessment {
  entryPlanned?: boolean;
  followedPlannedRules?: PlannedRulesCompliance;
  confirmationDocumented?: boolean;
  stopLossRespected?: boolean;
  sizingConsistent?: boolean;
  exitConsistent?: boolean;
  impulsiveDecision?: boolean;
  unplannedModification?: boolean;
  interferedWithTrade?: boolean;
  duringEmotionalState?: EmotionalState;
  urgeToCloseOrChangePlan?: boolean;
  ruleViolations?: RuleViolationTag[];
  notes?: string;
}

export interface PostTradeAssessment {
  emotionAfterClosing?: EmotionalState;
  postReaction?: PostTradeReaction;
  executionSatisfaction?: number; // 1-10
  regretLevel?: number; // 1-10
  frustrationLevel?: number; // 1-10
  reliefLevel?: number; // 1-10
  emotionalResponseToPnl?: string;
  affectedNextDecision?: boolean;
  disciplinedRegardlessOfOutcome?: boolean;
  whatDoneWell?: string;
  whatToImprove?: string;
  lessonsLearned?: string;
}

export interface PsychologyScoreOverrides {
  emotionalControl?: number;
  ruleAdherence?: number;
  patience?: number;
  executionQuality?: number;
  overrideReason?: string;
}

export interface PsychologyScores {
  emotionalControl: number | null; // 0-10, null if unassessed
  ruleAdherence: number | null; // 0-10, null if unassessed
  patience: number | null; // 0-10, null if unassessed
  executionQuality: number | null; // 0-10, null if unassessed
  overall: number | null; // average of available scores
  calculated: {
    emotionalControl: number | null;
    ruleAdherence: number | null;
    patience: number | null;
    executionQuality: number | null;
  };
  answeredCounts: {
    emotionalControl: number;
    ruleAdherence: number;
    patience: number;
    executionQuality: number;
  };
  isManuallyOverridden: boolean;
}

export interface TradePsychologyRecord {
  id: string;
  tradeId?: string; // Unique link to Trade.id when trade-linked
  positionId?: string; // Ticket / position identifier when available
  accountId: string;
  accountName: string;
  broker: string;
  strategy: string;
  setupCategory: string;
  setup: string;
  setupVariant: string;
  instrument: string;
  tradingSession: MarketSession;
  tradeDate: string; // YYYY-MM-DD
  tradeTime?: string; // HH:mm
  tradeResult?: TradeOutcome;
  rMultiple?: number;
  preTrade?: PreTradeAssessment;
  execution?: ExecutionPsychologyAssessment;
  postTrade?: PostTradeAssessment;
  manualOverrides?: PsychologyScoreOverrides;
  updatedAt: string;
}

export interface PsychologyReviewNote {
  id: string; // e.g., "daily:2026-12-03" | "weekly:2026-W49" | "monthly:2026-12"
  periodType: 'daily' | 'weekly' | 'monthly';
  periodKey: string;
  accountId?: string; // 'ALL' or specific accountId
  summaryNotes: string;
  commitmentsOrReflection: string;
  updatedAt: string;
}

export interface AccountSettings {
  startingBalance: number;
  accountName: string;
  dailyMaxLoss: number;
}
