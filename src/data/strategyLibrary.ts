import {
  ExecutionType,
  MainStrategy,
  SetupCategory,
  SetupVariant,
  StrategyLibrary,
  StrategySetup,
  Trade,
} from '../types/trading';

export const STRATEGY_LIBRARY_STORAGE_KEY = 'tradeledger_strategy_library_v1';

export const EXECUTION_TYPES: {
  id: ExecutionType;
  label: string;
  description: string;
}[] = [
  {
    id: 'Preset',
    label: 'Preset',
    description: 'Standard playbook execution matching defined library rules',
  },
  {
    id: 'Manual',
    label: 'Manual',
    description: 'Discretionary execution with manual entry/management adjustments',
  },
  {
    id: 'Custom',
    label: 'Custom',
    description: 'Ad-hoc or bespoke setup tailored to live market conditions',
  },
];

export const DEFAULT_STRATEGY_LIBRARY: StrategyLibrary = {
  mainStrategies: [
    {
      id: 'strat-ict',
      name: 'ICT',
      description: 'Inner Circle Trader time, liquidity, and PD array models',
    },
    {
      id: 'strat-smc',
      name: 'SMC',
      description: 'Smart Money Concepts market structure, inducement, and order flow',
    },
    {
      id: 'strat-crt',
      name: 'CRT',
      description: 'Candle Range Theory high/low manipulation and CISD models',
    },
    {
      id: 'strat-msnr',
      name: 'MSNR',
      description: 'Major Support & Resistance storylines, flips, and Quasimodo patterns',
    },
    {
      id: 'strat-gpa',
      name: 'General Price Action',
      description: 'Classical breakout, VWAP, trend continuation, and mean reversion',
    },
  ],

  setupCategories: [
    // ICT Categories
    {
      id: 'cat-ict-killzone',
      mainStrategyId: 'strat-ict',
      name: 'Killzone & Time Models',
      description: 'Time-windowed algorithmic liquidity & displacement setups',
    },
    {
      id: 'cat-ict-pd',
      mainStrategyId: 'strat-ict',
      name: 'Liquidity & PD Arrays',
      description: 'BSL/SSL sweeps into institutional Premium/Discount arrays',
    },
    {
      id: 'cat-ict-amd',
      mainStrategyId: 'strat-ict',
      name: 'Power of Three (AMD)',
      description: 'Accumulation, Manipulation, Distribution & OTE retracements',
    },

    // SMC Categories
    {
      id: 'cat-smc-structure',
      mainStrategyId: 'strat-smc',
      name: 'Structure & Inducement',
      description: 'BOS, CHoCH, and IDM trap confirmations',
    },
    {
      id: 'cat-smc-ob',
      mainStrategyId: 'strat-smc',
      name: 'Order Blocks & Imbalance',
      description: 'Extreme/decisional Order Blocks and Fair Value Gaps',
    },
    {
      id: 'cat-smc-liq',
      mainStrategyId: 'strat-smc',
      name: 'Liquidity & Mitigation',
      description: 'Equal highs/lows sweeps and institutional mitigation',
    },

    // CRT Categories
    {
      id: 'cat-crt-htf',
      mainStrategyId: 'strat-crt',
      name: 'HTF Range Purges',
      description: 'Daily and 4H candle range high/low liquidity raids',
    },
    {
      id: 'cat-crt-session',
      mainStrategyId: 'strat-crt',
      name: 'Session CRT Reversals',
      description: '1H and Killzone CRT turtle soup and CISD shifts',
    },

    // MSNR Categories
    {
      id: 'cat-msnr-levels',
      mainStrategyId: 'strat-msnr',
      name: 'Key Levels & SNR Flips',
      description: 'Clean weekly/daily SNR levels, RBS/SBR flips, and storylines',
    },
    {
      id: 'cat-msnr-qm',
      mainStrategyId: 'strat-msnr',
      name: 'Quasimodo & Compression',
      description: 'QML structural traps and compressed liquidity approaches',
    },

    // General Price Action Categories
    {
      id: 'cat-gpa-breakout',
      mainStrategyId: 'strat-gpa',
      name: 'Breakout & Momentum',
      description: 'Opening range, VWAP reclaim, and trend continuation setups',
    },
    {
      id: 'cat-gpa-reversion',
      mainStrategyId: 'strat-gpa',
      name: 'Mean Reversion & S/R',
      description: 'Gap fills, range fades, and horizontal S/R retests',
    },
  ],

  // Normalized setups: one canonical record can link to multiple categoryIds across strategies
  setups: [
    {
      id: 'setup-ict-silver-bullet',
      name: 'ICT Silver Bullet',
      categoryIds: ['cat-ict-killzone'],
      description: '10:00-11:00 AM / 3:00-4:00 AM liquidity purge into displacement FVG',
      checklist: [
        'Prior session or swing liquidity (BSL/SSL) swept',
        'Energetic displacement creating Fair Value Gap',
        'Execution inside Silver Bullet 60-minute time window',
      ],
      isFavorite: true,
    },
    {
      id: 'setup-2022-model',
      name: '2022 ICT Model',
      categoryIds: ['cat-ict-killzone', 'cat-smc-structure'],
      description: 'HTF liquidity sweep followed by MSS/CHoCH and FVG retracement',
      checklist: [
        'HTF BSL or SSL raided',
        'Lower timeframe Market Structure Shift with displacement',
        'Limit entry inside Premium/Discount FVG',
      ],
    },
    {
      id: 'setup-liq-sweep',
      name: 'Liquidity Sweep',
      categoryIds: ['cat-ict-pd', 'cat-smc-liq', 'cat-crt-htf'],
      description: 'Stop run beyond equal highs/lows or session extremes with rejection',
      checklist: [
        'Clear resting liquidity pool identified',
        'Sweep followed by swift rejection / CISD close',
        'Target opposing liquidity draw',
      ],
      isFavorite: true,
    },
    {
      id: 'setup-fvg-entry',
      name: 'FVG / Imbalance Entry',
      categoryIds: ['cat-ict-pd', 'cat-smc-ob'],
      description: 'Retracement entry into unmitigated Fair Value Gap aligned with order flow',
      checklist: [
        'In-trend displacement leg verified',
        'Unmitigated FVG located in Discount (Long) or Premium (Short)',
      ],
    },
    {
      id: 'setup-order-block',
      name: 'Order Block Entry',
      categoryIds: ['cat-smc-ob', 'cat-ict-pd'],
      description: 'Institutional origin candle mitigation after liquidity sweep or BOS',
      checklist: [
        'Order Block caused structural break / FVG displacement',
        'Inducement swept ahead of OB mitigation',
      ],
    },
    {
      id: 'setup-breaker-block',
      name: 'Breaker Block Reversal',
      categoryIds: ['cat-ict-pd', 'cat-smc-structure'],
      description: 'Failed Order Block reclaimed as support/resistance after stop hunt',
      checklist: [
        'Swing high/low raided prior to structural break',
        'Failed OB body respected on retest',
      ],
    },
    {
      id: 'setup-ict-ote',
      name: 'ICT OTE Pullback',
      categoryIds: ['cat-ict-amd'],
      description: 'Optimal Trade Entry (61.8% - 78.6% retracement) aligned with daily bias',
      checklist: [
        'Daily bias confirmed with HTF PD array draw',
        'Impulse swing anchored accurately',
        'Entry inside 62%-79% Fib OTE zone',
      ],
    },
    {
      id: 'setup-judas-swing',
      name: 'Judas Swing AMD',
      categoryIds: ['cat-ict-amd', 'cat-crt-session'],
      description: 'False expansion at London or NY midnight open manipulating against true bias',
      checklist: [
        'True Midnight/Session Open price marked',
        'False move sweeps opposite side liquidity',
        'Reversal displacement confirms true distribution leg',
      ],
    },
    {
      id: 'setup-choch-idm',
      name: 'CHoCH + Inducement Flip',
      categoryIds: ['cat-smc-structure'],
      description: 'Change of Character after internal inducement sweep into extreme POI',
      checklist: [
        'HTF POI tapped cleanly',
        'Internal inducement liquidity taken before entry',
        'Confirmed CHoCH with candle body close',
      ],
    },
    {
      id: 'setup-sd-flip',
      name: 'Supply / Demand Flip',
      categoryIds: ['cat-smc-ob', 'cat-msnr-levels'],
      description: 'Failed opposing supply/demand zone flipped into continuation level',
      checklist: [
        'Initial reaction off opposing zone failed to make new extreme',
        'Engulfing break establishes flip zone',
      ],
    },
    {
      id: 'setup-crt-daily',
      name: 'Daily CRT Purge & CISD',
      categoryIds: ['cat-crt-htf'],
      description: 'Previous daily range high/low purged followed by lower-timeframe CISD',
      checklist: [
        'Previous Day High/Low marked as CRT Range',
        'Wick purge returns inside CRT range',
        'LTF Change in State of Delivery confirmed',
      ],
      isFavorite: true,
    },
    {
      id: 'setup-crt-4h',
      name: '4H CRT Wick Rejection',
      categoryIds: ['cat-crt-htf'],
      description: '4-Hour candle range manipulation at key HTF PD array',
      checklist: [
        '1-4-4 CRT sequence aligned with HTF bias',
        '4H candle closes back inside range',
      ],
    },
    {
      id: 'setup-crt-session',
      name: 'Session CRT Reversal',
      categoryIds: ['cat-crt-session'],
      description: '1H candle range purge timed with London or NY Open killzone',
      checklist: [
        '1H CRT range established prior to killzone',
        '5m / 15m CISD triggers entry',
      ],
    },
    {
      id: 'setup-msnr-storyline',
      name: 'MSNR Storyline Level',
      categoryIds: ['cat-msnr-levels'],
      description: 'Multi-timeframe SNR storyline alignment from Weekly/Daily to H1/M15',
      checklist: [
        'Clean V/A-shape Weekly or Daily SNR marked',
        'No opposing obstacle between entry and target SNR',
        'Fresh rejection engulfing on entry timeframe',
      ],
    },
    {
      id: 'setup-msnr-flip',
      name: 'Fresh SNR Flip (RBS / SBR)',
      categoryIds: ['cat-msnr-levels', 'cat-gpa-reversion'],
      description: 'Resistance-becomes-Support or Support-becomes-Resistance break and retest',
      checklist: [
        'Decisive close through fresh SNR level',
        'First retest of flipped body/wick level',
      ],
    },
    {
      id: 'setup-msnr-qml',
      name: 'Quasimodo (QML) Reversal',
      categoryIds: ['cat-msnr-qm'],
      description: 'Over-and-Under structural stop hunt returning to left shoulder QML',
      checklist: [
        'Clear Left Shoulder -> Higher High -> Lower Low sequence',
        'Return to QML level with clean risk-to-reward',
      ],
    },
    {
      id: 'setup-msnr-compression',
      name: 'Compression Liquidity Run',
      categoryIds: ['cat-msnr-qm'],
      description: 'Compressed price action clearing orders before sharp expansion from QML/SNR',
      checklist: [
        'Tight overlapping candles approaching key MSNR level',
        'Engulfing departure confirms liquidity cleared',
      ],
    },
    {
      id: 'setup-gpa-orb',
      name: 'Opening Range Breakout',
      categoryIds: ['cat-gpa-breakout'],
      description: '5m/15m opening range breakout with volume and delta confirmation',
      checklist: [
        'Opening range high/low clearly defined',
        'Breakout candle closes outside range with volume expansion',
      ],
      isFavorite: true,
    },
    {
      id: 'setup-gpa-vwap',
      name: 'VWAP Reclaim',
      categoryIds: ['cat-gpa-breakout'],
      description: 'Intraday reclaim and hold of session VWAP with higher low',
      checklist: [
        'Price reclaims session VWAP with strong momentum',
        'Pullback holds VWAP as support/resistance',
      ],
    },
    {
      id: 'setup-gpa-trend',
      name: 'Trend Pullback',
      categoryIds: ['cat-gpa-breakout'],
      description: 'Continuation entry on pullback to moving average or dynamic trend structure',
      checklist: [
        'Higher-high / higher-low (or inverse) trend intact',
        'Pullback volume contracts prior to continuation trigger',
      ],
    },
    {
      id: 'setup-gpa-gap',
      name: 'Gap Fill',
      categoryIds: ['cat-gpa-reversion'],
      description: 'Fade or continuation into prior session settlement / overnight gap',
      checklist: [
        'Unfilled RTH/ETH gap measured',
        'Opening drive stalls at key reference level',
      ],
    },
    {
      id: 'setup-gpa-range',
      name: 'Range Fade',
      categoryIds: ['cat-gpa-reversion'],
      description: 'Mean-reversion fade from rotational value area high/low back toward balance',
      checklist: [
        'Balanced rotational day context confirmed',
        'Failed breakout / rejection wick at range boundary',
      ],
    },
  ],

  setupVariants: [
    { id: 'var-sb-nyam', setupId: 'setup-ict-silver-bullet', name: 'NY AM (10:00–11:00 EST)' },
    { id: 'var-sb-london', setupId: 'setup-ict-silver-bullet', name: 'London Open (03:00–04:00 EST)' },
    { id: 'var-sb-nypm', setupId: 'setup-ict-silver-bullet', name: 'NY PM (14:00–15:00 EST)' },

    { id: 'var-2022-m1', setupId: 'setup-2022-model', name: '1m Execution + 15m Sweep' },
    { id: 'var-2022-m5', setupId: 'setup-2022-model', name: '5m Execution + 1H Sweep' },

    { id: 'var-liq-bsl', setupId: 'setup-liq-sweep', name: 'BSL / Asian High Sweep' },
    { id: 'var-liq-ssl', setupId: 'setup-liq-sweep', name: 'SSL / Asian Low Sweep' },
    { id: 'var-liq-pdhl', setupId: 'setup-liq-sweep', name: 'PDH / PDL Raid' },

    { id: 'var-fvg-inversion', setupId: 'setup-fvg-entry', name: 'Inversion FVG (IFVG)' },
    { id: 'var-fvg-bisi', setupId: 'setup-fvg-entry', name: 'Standard BISI / SIBI' },

    { id: 'var-ob-extreme', setupId: 'setup-order-block', name: 'Extreme OB + FVG' },
    { id: 'var-ob-decisional', setupId: 'setup-order-block', name: 'Decisional OB (Post-IDM)' },

    { id: 'var-brk-unicorn', setupId: 'setup-breaker-block', name: 'Unicorn Model (Breaker + FVG)' },
    { id: 'var-brk-std', setupId: 'setup-breaker-block', name: 'Standard Breaker Retest' },

    { id: 'var-ote-62', setupId: 'setup-ict-ote', name: '0.618–0.705 Sweet Spot' },
    { id: 'var-ote-79', setupId: 'setup-ict-ote', name: 'Deep 0.786 Retracement' },

    { id: 'var-judas-london', setupId: 'setup-judas-swing', name: 'London Midnight Judas' },
    { id: 'var-judas-ny', setupId: 'setup-judas-swing', name: 'NY 08:30 Macro Judas' },

    { id: 'var-choch-m5', setupId: 'setup-choch-idm', name: 'M5 CHoCH + Extreme POI' },
    { id: 'var-choch-m1', setupId: 'setup-choch-idm', name: 'M1 Micro Flip' },

    { id: 'var-sd-rbs', setupId: 'setup-sd-flip', name: 'Supply-to-Demand Flip' },
    { id: 'var-sd-sbr', setupId: 'setup-sd-flip', name: 'Demand-to-Supply Flip' },

    { id: 'var-crt-d1-5m', setupId: 'setup-crt-daily', name: 'D1 Purge + 5m CISD' },
    { id: 'var-crt-d1-15m', setupId: 'setup-crt-daily', name: 'D1 Purge + 15m CISD' },

    { id: 'var-crt-4h-ts', setupId: 'setup-crt-4h', name: '4H Turtle Soup + OB' },
    { id: 'var-crt-1h-kz', setupId: 'setup-crt-session', name: '1H Killzone CRT' },

    { id: 'var-msnr-w1d1', setupId: 'setup-msnr-storyline', name: 'Weekly/Daily Fresh SNR' },
    { id: 'var-msnr-h4h1', setupId: 'setup-msnr-storyline', name: 'H4/H1 Storyline Continuation' },

    { id: 'var-qml-clean', setupId: 'setup-msnr-qml', name: 'Clean QML + MPL' },
    { id: 'var-qml-fakeout', setupId: 'setup-msnr-qml', name: 'Diamond / Fakeout QML' },

    { id: 'var-orb-5m', setupId: 'setup-gpa-orb', name: '5-Min ORB Break & Retest' },
    { id: 'var-orb-15m', setupId: 'setup-gpa-orb', name: '15-Min ORB Momentum' },

    { id: 'var-vwap-reclaim', setupId: 'setup-gpa-vwap', name: 'Session VWAP Reclaim' },
    { id: 'var-vwap-band', setupId: 'setup-gpa-vwap', name: 'VWAP +1σ Band Hold' },

    { id: 'var-trend-ema', setupId: 'setup-gpa-trend', name: '9/20 EMA Pullback' },
    { id: 'var-trend-hl', setupId: 'setup-gpa-trend', name: 'Flag / Higher-Low Break' },

    { id: 'var-gap-rth', setupId: 'setup-gpa-gap', name: 'RTH Open Gap Fill' },
    { id: 'var-range-vah', setupId: 'setup-gpa-range', name: 'VAH / VAL Rejection Fade' },
  ],
};

export function loadStrategyLibrary(): StrategyLibrary {
  try {
    const raw = localStorage.getItem(STRATEGY_LIBRARY_STORAGE_KEY);
    if (!raw) return DEFAULT_STRATEGY_LIBRARY;
    const parsed = JSON.parse(raw) as Partial<StrategyLibrary>;
    if (
      Array.isArray(parsed.mainStrategies) &&
      Array.isArray(parsed.setupCategories) &&
      Array.isArray(parsed.setups) &&
      Array.isArray(parsed.setupVariants)
    ) {
      return {
        mainStrategies: parsed.mainStrategies,
        setupCategories: parsed.setupCategories,
        setups: parsed.setups,
        setupVariants: parsed.setupVariants,
      };
    }
    return DEFAULT_STRATEGY_LIBRARY;
  } catch {
    return DEFAULT_STRATEGY_LIBRARY;
  }
}

export function getCategoriesForStrategy(
  library: StrategyLibrary,
  mainStrategyId: string,
): SetupCategory[] {
  return library.setupCategories.filter((c) => c.mainStrategyId === mainStrategyId);
}

export function getSetupsForCategory(
  library: StrategyLibrary,
  setupCategoryId: string,
): StrategySetup[] {
  return library.setups
    .filter((s) => s.categoryIds.includes(setupCategoryId))
    .sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)));
}

export function getVariantsForSetup(
  library: StrategyLibrary,
  setupId: string,
): SetupVariant[] {
  return library.setupVariants.filter((v) => v.setupId === setupId);
}

export function getStrategiesForSetup(
  library: StrategyLibrary,
  setup: StrategySetup,
): MainStrategy[] {
  const stratIds = new Set(
    library.setupCategories
      .filter((c) => setup.categoryIds.includes(c.id))
      .map((c) => c.mainStrategyId),
  );
  return library.mainStrategies.filter((m) => stratIds.has(m.id));
}

export interface ResolvedTradeStrategy {
  mainStrategyName: string;
  categoryName: string;
  setupName: string;
  variantName: string;
  executionType: ExecutionType;
  setupGrade: string;
  isLegacyUnassigned: boolean;
}

export function resolveTradeStrategyDisplay(
  trade: Trade,
  library: StrategyLibrary,
): ResolvedTradeStrategy {
  const mainStrat = trade.mainStrategyId
    ? library.mainStrategies.find((m) => m.id === trade.mainStrategyId)
    : undefined;
  const category = trade.setupCategoryId
    ? library.setupCategories.find((c) => c.id === trade.setupCategoryId)
    : undefined;
  const libSetup = trade.setupId
    ? library.setups.find((s) => s.id === trade.setupId)
    : undefined;
  const variant = trade.setupVariantId
    ? library.setupVariants.find((v) => v.id === trade.setupVariantId)
    : undefined;

  const isCustom =
    trade.executionType === 'Custom' || trade.setupId === '__custom__';
  const setupName = isCustom
    ? trade.customSetupName?.trim() || trade.setup || 'Custom Setup'
    : libSetup?.name || trade.customSetupName?.trim() || trade.setup || 'Unassigned';

  return {
    mainStrategyName: mainStrat?.name ?? 'Unassigned',
    categoryName: category?.name ?? 'Unassigned',
    setupName,
    variantName: variant?.name ?? 'Standard',
    executionType: trade.executionType ?? 'Preset',
    setupGrade: trade.setupGrade ?? trade.grade,
    isLegacyUnassigned: !trade.mainStrategyId && !trade.setupId && !trade.customSetupName,
  };
}

/**
 * Matches an existing/legacy trade's flat `trade.setup` string to a library path
 * so users can assign strategy hierarchy to old or imported trades cleanly.
 */
export function suggestHierarchyForLegacyTrade(
  trade: Trade,
  library: StrategyLibrary,
): {
  mainStrategyId: string;
  setupCategoryId: string;
  setupId: string;
} | null {
  const clean = (trade.setup || '').trim().toLowerCase();
  if (!clean) return null;

  const matchedSetup = library.setups.find(
    (s) => s.name.toLowerCase() === clean,
  );
  if (!matchedSetup || matchedSetup.categoryIds.length === 0) return null;

  // If ICT context is present and setup belongs to an ICT category, prefer ICT
  const preferIct = Boolean(trade.ictContext);
  const candidateCats = library.setupCategories.filter((c) =>
    matchedSetup.categoryIds.includes(c.id),
  );
  const pickedCat =
    (preferIct
      ? candidateCats.find((c) => c.mainStrategyId === 'strat-ict')
      : undefined) ?? candidateCats[0];

  if (!pickedCat) return null;
  return {
    mainStrategyId: pickedCat.mainStrategyId,
    setupCategoryId: pickedCat.id,
    setupId: matchedSetup.id,
  };
}
