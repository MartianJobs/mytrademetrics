import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Plus,
  Square,
  Star,
  X,
} from 'lucide-react';
import {
  AssetClass,
  DealingRangeZone,
  ExecutionGrade,
  ExecutionPsychologyAssessment,
  ExecutionType,
  ICTBias,
  ICTContext,
  ICTKillzone,
  ICTStructure,
  MT5Account,
  MarketSession,
  MistakeTag,
  PostTradeAssessment,
  PreTradeAssessment,
  PsychologyScoreOverrides,
  SetupChecklistItem,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
  TradeSide,
} from '../../types/trading';
import { formatCurrency } from '../../utils/analytics';
import {
  buildRecordMetadataFromTrade,
  computePsychologyScores,
  hasAnyExecution,
  hasAnyPostTrade,
  hasAnyPreTrade,
} from '../../utils/psychologyAnalytics';
import {
  AssessmentSectionTab,
  PsychologyAssessmentEditor,
} from '../psychology/TradePsychologyModal';
import {
  EXECUTION_TYPES,
  getCategoriesForStrategy,
  getSetupsForCategory,
  getVariantsForSetup,
  suggestHierarchyForLegacyTrade,
} from '../../data/strategyLibrary';
import { SearchableOption, SearchableSelect } from '../common/SearchableSelect';

interface TradeFormModalProps {
  accounts: MT5Account[];
  defaultAccountId: string;
  strategyLibrary: StrategyLibrary;
  onUpdateLibrary: (updater: (prev: StrategyLibrary) => StrategyLibrary) => void;
  initialTrade?: Trade | null;
  initialPsychology?: TradePsychologyRecord | null;
  defaultDate?: string;
  onClose: () => void;
  onSave: (trade: Trade) => void;
  onSavePsychologyRecord?: (record: TradePsychologyRecord) => void;
}

const ASSET_CLASSES: AssetClass[] = ['Futures', 'Equities', 'Options', 'Forex', 'Crypto'];
const SESSIONS: MarketSession[] = ['NY Open', 'NY Midday', 'NY Close', 'London', 'Asia'];
const GRADES: ExecutionGrade[] = ['A+', 'A', 'B', 'C'];
const MISTAKES: MistakeTag[] = [
  'None',
  'Chased Entry',
  'Early Exit',
  'Oversized',
  'Moved Stop',
  'Counter-Trend',
  'Fought Daily Bias',
];

const ICT_BIASES: ICTBias[] = ['Bullish', 'Bearish', 'Neutral'];
const ICT_STRUCTURES: ICTStructure[] = [
  'BOS (Break of Structure)',
  'CHoCH (Change of Character)',
  'MSS (Market Structure Shift)',
  'Consolidation',
];
const ICT_ZONES: DealingRangeZone[] = ['Discount', 'Equilibrium', 'Premium'];
const ICT_KILLZONES: ICTKillzone[] = [
  'Asian Killzone',
  'London Open',
  'NY AM Killzone',
  'London Close',
  'NY PM Session',
  'Other',
];
const PD_ARRAYS = [
  'FVG',
  'Order Block',
  'Breaker Block',
  'Liquidity Sweep (BSL/SSL)',
  'Mitigation Block',
  'NWOG/NDOG',
];

const CUSTOM_SETUP_VALUE = '__custom__';

function suggestMultiplier(symbol: string, assetClass: AssetClass): number {
  const s = symbol.trim().toUpperCase();
  if (assetClass === 'Futures') {
    if (s === 'NQ') return 20;
    if (s === 'ES') return 50;
    if (s === 'MNQ') return 2;
    if (s === 'MES') return 5;
    if (s === 'CL') return 1000;
    if (s === 'GC') return 100;
    return 20;
  }
  if (assetClass === 'Options') return 100;
  if (assetClass === 'Forex') return 100000;
  return 1;
}

function buildChecklistFromRules(rules?: string[]): SetupChecklistItem[] {
  if (!rules || rules.length === 0) return [];
  return rules.map((label, idx) => ({
    id: `chk-${idx}-${label.slice(0, 12).replace(/\s+/g, '-')}`,
    label,
    checked: false,
  }));
}

export const TradeFormModal: React.FC<TradeFormModalProps> = ({
  accounts,
  defaultAccountId,
  strategyLibrary,
  onUpdateLibrary,
  initialTrade,
  initialPsychology,
  defaultDate,
  onClose,
  onSave,
  onSavePsychologyRecord,
}) => {
  const [activeTab, setActiveTab] = useState<'execution' | 'ict' | 'psychology'>('execution');

  const [accountId, setAccountId] = useState(
    initialTrade?.accountId ?? defaultAccountId ?? accounts[0]?.id ?? 'acc-personal',
  );
  const [ticketId, setTicketId] = useState(initialTrade?.ticketId ?? '');
  const [date, setDate] = useState(
    initialTrade?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10),
  );
  const [time, setTime] = useState(initialTrade?.time ?? '09:45');
  const [symbol, setSymbol] = useState(initialTrade?.symbol ?? 'NQ');
  const [assetClass, setAssetClass] = useState<AssetClass>(
    initialTrade?.assetClass ?? 'Futures',
  );
  const [side, setSide] = useState<TradeSide>(initialTrade?.side ?? 'Long');
  const [session, setSession] = useState<MarketSession>(
    initialTrade?.session ?? 'NY Open',
  );

  // Determine initial 5-level strategy selection (preserving backward compatibility)
  const initialHierarchy = useMemo(() => {
    if (initialTrade) {
      if (initialTrade.mainStrategyId || initialTrade.setupId || initialTrade.customSetupName) {
        return {
          mainStrategyId: initialTrade.mainStrategyId ?? strategyLibrary.mainStrategies[0]?.id ?? '',
          setupCategoryId: initialTrade.setupCategoryId ?? '',
          setupId:
            initialTrade.executionType === 'Custom' && !initialTrade.setupId
              ? CUSTOM_SETUP_VALUE
              : initialTrade.setupId ?? '',
          setupVariantId: initialTrade.setupVariantId ?? '',
          executionType: (initialTrade.executionType ?? 'Preset') as ExecutionType,
          customSetupName: initialTrade.customSetupName ?? '',
          legacySuggested: false,
        };
      }
      const matched = suggestHierarchyForLegacyTrade(initialTrade, strategyLibrary);
      if (matched) {
        return {
          ...matched,
          setupVariantId: '',
          executionType: 'Preset' as ExecutionType,
          customSetupName: '',
          legacySuggested: true,
        };
      }
      return {
        mainStrategyId: strategyLibrary.mainStrategies[0]?.id ?? '',
        setupCategoryId:
          getCategoriesForStrategy(
            strategyLibrary,
            strategyLibrary.mainStrategies[0]?.id ?? '',
          )[0]?.id ?? '',
        setupId: CUSTOM_SETUP_VALUE,
        setupVariantId: '',
        executionType: 'Custom' as ExecutionType,
        customSetupName: initialTrade.setup || '',
        legacySuggested: true,
      };
    }

    const favSetup =
      strategyLibrary.setups.find((s) => s.isFavorite) ?? strategyLibrary.setups[0];
    const firstCat = favSetup
      ? strategyLibrary.setupCategories.find((c) => favSetup.categoryIds.includes(c.id))
      : strategyLibrary.setupCategories[0];
    const firstStratId =
      firstCat?.mainStrategyId ?? strategyLibrary.mainStrategies[0]?.id ?? '';
    const firstVariant = favSetup
      ? getVariantsForSetup(strategyLibrary, favSetup.id)[0]
      : undefined;

    return {
      mainStrategyId: firstStratId,
      setupCategoryId: firstCat?.id ?? '',
      setupId: favSetup?.id ?? CUSTOM_SETUP_VALUE,
      setupVariantId: firstVariant?.id ?? '',
      executionType: 'Preset' as ExecutionType,
      customSetupName: '',
      legacySuggested: false,
    };
  }, [initialTrade, strategyLibrary]);

  const [mainStrategyId, setMainStrategyId] = useState(initialHierarchy.mainStrategyId);
  const [setupCategoryId, setSetupCategoryId] = useState(initialHierarchy.setupCategoryId);
  const [setupId, setSetupId] = useState(initialHierarchy.setupId);
  const [setupVariantId, setSetupVariantId] = useState(initialHierarchy.setupVariantId);
  const [executionType, setExecutionType] = useState<ExecutionType>(
    initialHierarchy.executionType,
  );
  const [customSetupName, setCustomSetupName] = useState(initialHierarchy.customSetupName);
  const [saveCustomToLibrary, setSaveCustomToLibrary] = useState(false);
  const [setupNotes, setSetupNotes] = useState(initialTrade?.setupNotes ?? '');
  const [setupGrade, setSetupGrade] = useState<ExecutionGrade>(
    initialTrade?.setupGrade ?? initialTrade?.grade ?? 'A',
  );

  // Optional Setup Checklist
  const initialSetupObj = strategyLibrary.setups.find(
    (s) => s.id === initialHierarchy.setupId,
  );
  const [checklistOpen, setChecklistOpen] = useState<boolean>(
    Boolean(initialTrade?.setupChecklist && initialTrade.setupChecklist.length > 0),
  );
  const [setupChecklist, setSetupChecklist] = useState<SetupChecklistItem[]>(
    initialTrade?.setupChecklist ?? buildChecklistFromRules(initialSetupObj?.checklist),
  );
  const [newChecklistRule, setNewChecklistRule] = useState('');

  // Quick inline custom creator state inside modal
  const [quickCreator, setQuickCreator] = useState<
    null | 'strategy' | 'category' | 'setup' | 'variant'
  >(null);
  const [quickName, setQuickName] = useState('');
  const [quickDesc, setQuickDesc] = useState('');

  // Trade financials
  const [entryPrice, setEntryPrice] = useState(
    initialTrade ? String(initialTrade.entryPrice) : '21050.00',
  );
  const [exitPrice, setExitPrice] = useState(
    initialTrade ? String(initialTrade.exitPrice) : '21105.00',
  );
  const [stopLoss, setStopLoss] = useState(
    initialTrade ? String(initialTrade.stopLoss) : '21022.00',
  );
  const [quantity, setQuantity] = useState(
    initialTrade ? String(initialTrade.quantity) : '1',
  );
  const [multiplier, setMultiplier] = useState(
    initialTrade ? String(initialTrade.multiplier) : '20',
  );
  const [commission, setCommission] = useState(
    initialTrade ? String(initialTrade.commission ?? initialTrade.fees) : '4.80',
  );
  const [swap, setSwap] = useState(initialTrade ? String(initialTrade.swap ?? 0) : '0.00');
  const [manualPnlEnabled, setManualPnlEnabled] = useState(() => {
    if (!initialTrade) return false;
    const diff =
      initialTrade.side === 'Long'
        ? initialTrade.exitPrice - initialTrade.entryPrice
        : initialTrade.entryPrice - initialTrade.exitPrice;
    const commVal = Math.abs(initialTrade.commission ?? initialTrade.fees ?? 0);
    const swapVal = initialTrade.swap ?? 0;
    const formulaNet =
      diff * initialTrade.quantity * (initialTrade.multiplier || 1) - commVal + swapVal;
    return Math.abs(formulaNet - initialTrade.netPnl) > 0.05;
  });
  const [manualNetPnl, setManualNetPnl] = useState(
    initialTrade ? String(initialTrade.netPnl) : '',
  );
  const [mistake, setMistake] = useState<MistakeTag>(initialTrade?.mistake ?? 'None');
  const [notes, setNotes] = useState(initialTrade?.notes ?? '');
  const [lessons, setLessons] = useState(initialTrade?.lessons ?? '');

  // ICT / SMC Strategy Fields
  const [includeIct, setIncludeIct] = useState<boolean>(
    Boolean(initialTrade?.ictContext ?? true),
  );
  const [htfBias, setHtfBias] = useState<ICTBias>(
    initialTrade?.ictContext?.htfBias ?? 'Bullish',
  );
  const [dailyBias, setDailyBias] = useState<ICTBias>(
    initialTrade?.ictContext?.dailyBias ?? 'Bullish',
  );
  const [marketStructure, setMarketStructure] = useState<ICTStructure>(
    initialTrade?.ictContext?.marketStructure ?? 'BOS (Break of Structure)',
  );
  const [dealingRangeZone, setDealingRangeZone] = useState<DealingRangeZone>(
    initialTrade?.ictContext?.dealingRangeZone ?? 'Discount',
  );
  const [killzone, setKillzone] = useState<ICTKillzone>(
    initialTrade?.ictContext?.killzone ?? 'NY AM Killzone',
  );
  const [pdArrays, setPdArrays] = useState<string[]>(
    initialTrade?.ictContext?.pdArrays ?? ['FVG'],
  );
  const [asianHigh, setAsianHigh] = useState(
    initialTrade?.ictContext?.asianRange.high !== undefined
      ? String(initialTrade.ictContext.asianRange.high)
      : '',
  );
  const [asianLow, setAsianLow] = useState(
    initialTrade?.ictContext?.asianRange.low !== undefined
      ? String(initialTrade.ictContext.asianRange.low)
      : '',
  );
  const [londonHigh, setLondonHigh] = useState(
    initialTrade?.ictContext?.londonRange.high !== undefined
      ? String(initialTrade.ictContext.londonRange.high)
      : '',
  );
  const [londonLow, setLondonLow] = useState(
    initialTrade?.ictContext?.londonRange.low !== undefined
      ? String(initialTrade.ictContext.londonRange.low)
      : '',
  );
  const [nyHigh, setNyHigh] = useState(
    initialTrade?.ictContext?.nyRange.high !== undefined
      ? String(initialTrade.ictContext.nyRange.high)
      : '',
  );
  const [nyLow, setNyLow] = useState(
    initialTrade?.ictContext?.nyRange.low !== undefined
      ? String(initialTrade.ictContext.nyRange.low)
      : '',
  );

  // Linked Trade Psychology State (Pre-Trade, Execution, Post-Trade & Overrides)
  const [psySubTab, setPsySubTab] = useState<AssessmentSectionTab>('pre');
  const [psyPreTrade, setPsyPreTrade] = useState<PreTradeAssessment>(
    initialPsychology?.preTrade ?? {},
  );
  const [psyExecution, setPsyExecution] = useState<ExecutionPsychologyAssessment>(
    initialPsychology?.execution ?? {},
  );
  const [psyPostTrade, setPsyPostTrade] = useState<PostTradeAssessment>(
    initialPsychology?.postTrade ?? {},
  );
  const [psyOverrides, setPsyOverrides] = useState<PsychologyScoreOverrides>(
    initialPsychology?.manualOverrides ?? {},
  );

  const [error, setError] = useState('');

  const targetAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) ?? accounts[0],
    [accounts, accountId],
  );

  // Derived Configuration-Driven Options for Levels 1-5
  const favoriteSetups = useMemo(
    () => strategyLibrary.setups.filter((s) => s.isFavorite),
    [strategyLibrary.setups],
  );

  const categoriesForSelectedStrategy = useMemo(
    () => getCategoriesForStrategy(strategyLibrary, mainStrategyId),
    [strategyLibrary, mainStrategyId],
  );

  const setupsForSelectedCategory = useMemo(
    () => getSetupsForCategory(strategyLibrary, setupCategoryId),
    [strategyLibrary, setupCategoryId],
  );

  const variantsForSelectedSetup = useMemo(
    () =>
      setupId && setupId !== CUSTOM_SETUP_VALUE
        ? getVariantsForSetup(strategyLibrary, setupId)
        : [],
    [strategyLibrary, setupId],
  );

  const selectedSetupObj = useMemo(
    () => strategyLibrary.setups.find((s) => s.id === setupId),
    [strategyLibrary.setups, setupId],
  );

  const mainStrategyOptions: SearchableOption[] = useMemo(
    () =>
      strategyLibrary.mainStrategies.map((m) => ({
        value: m.id,
        label: m.name,
        subtitle: m.description,
        metaText: m.isCustom ? 'Custom' : undefined,
      })),
    [strategyLibrary.mainStrategies],
  );

  const categoryOptions: SearchableOption[] = useMemo(
    () =>
      categoriesForSelectedStrategy.map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: c.description,
        metaText: c.isCustom ? 'Custom' : undefined,
      })),
    [categoriesForSelectedStrategy],
  );

  const setupOptions: SearchableOption[] = useMemo(() => {
    const items: SearchableOption[] = setupsForSelectedCategory.map((s) => ({
      value: s.id,
      label: s.name,
      subtitle: s.description,
      isFavorite: s.isFavorite,
      metaText: s.categoryIds.length > 1 ? `Shared (${s.categoryIds.length})` : s.isCustom ? 'Custom' : undefined,
    }));
    items.push({
      value: CUSTOM_SETUP_VALUE,
      label: 'Manual / Custom Setup',
      subtitle: 'Enter a bespoke setup name for this execution',
      metaText: 'Manual',
    });
    return items;
  }, [setupsForSelectedCategory]);

  const variantOptions: SearchableOption[] = useMemo(() => {
    const items: SearchableOption[] = [
      {
        value: '',
        label: 'Standard / Default (No Variant)',
        subtitle: 'Base setup execution without sub-variant filter',
      },
      ...variantsForSelectedSetup.map((v) => ({
        value: v.id,
        label: v.name,
        subtitle: v.description,
        metaText: v.isCustom ? 'Custom' : undefined,
      })),
    ];
    return items;
  }, [variantsForSelectedSetup]);

  const executionTypeOptions: SearchableOption[] = useMemo(
    () =>
      EXECUTION_TYPES.map((et) => ({
        value: et.id,
        label: et.label,
        subtitle: et.description,
      })),
    [],
  );

  // Cascading Handlers
  const handleSelectMainStrategy = (nextStrategyId: string) => {
    setMainStrategyId(nextStrategyId);
    const nextCats = getCategoriesForStrategy(strategyLibrary, nextStrategyId);
    const nextCatId = nextCats[0]?.id ?? '';
    setSetupCategoryId(nextCatId);

    const nextSetups = nextCatId ? getSetupsForCategory(strategyLibrary, nextCatId) : [];
    const nextSetup = nextSetups[0];
    if (nextSetup) {
      setSetupId(nextSetup.id);
      const nextVars = getVariantsForSetup(strategyLibrary, nextSetup.id);
      setSetupVariantId(nextVars[0]?.id ?? '');
      if (executionType === 'Custom') setExecutionType('Preset');
      setSetupChecklist(buildChecklistFromRules(nextSetup.checklist));
    } else {
      setSetupId(CUSTOM_SETUP_VALUE);
      setSetupVariantId('');
      setSetupChecklist([]);
    }
  };

  const handleSelectCategory = (nextCatId: string) => {
    setSetupCategoryId(nextCatId);
    const nextSetups = getSetupsForCategory(strategyLibrary, nextCatId);
    const nextSetup = nextSetups[0];
    if (nextSetup) {
      setSetupId(nextSetup.id);
      const nextVars = getVariantsForSetup(strategyLibrary, nextSetup.id);
      setSetupVariantId(nextVars[0]?.id ?? '');
      if (executionType === 'Custom') setExecutionType('Preset');
      setSetupChecklist(buildChecklistFromRules(nextSetup.checklist));
    } else {
      setSetupId(CUSTOM_SETUP_VALUE);
      setSetupVariantId('');
      setSetupChecklist([]);
    }
  };

  const handleSelectSetup = (nextSetupId: string) => {
    setSetupId(nextSetupId);
    if (nextSetupId === CUSTOM_SETUP_VALUE) {
      setSetupVariantId('');
      setExecutionType('Custom');
      setSetupChecklist([]);
      return;
    }
    const found = strategyLibrary.setups.find((s) => s.id === nextSetupId);
    const nextVars = getVariantsForSetup(strategyLibrary, nextSetupId);
    setSetupVariantId(nextVars[0]?.id ?? '');
    if (executionType === 'Custom') {
      setExecutionType('Preset');
    }
    setSetupChecklist(buildChecklistFromRules(found?.checklist));
  };

  const handleSelectFavoriteShortcut = (favSetupId: string) => {
    const found = strategyLibrary.setups.find((s) => s.id === favSetupId);
    if (!found) return;
    const matchedCat =
      strategyLibrary.setupCategories.find((c) => found.categoryIds.includes(c.id)) ??
      strategyLibrary.setupCategories[0];
    if (matchedCat) {
      setMainStrategyId(matchedCat.mainStrategyId);
      setSetupCategoryId(matchedCat.id);
    }
    setSetupId(found.id);
    const nextVars = getVariantsForSetup(strategyLibrary, found.id);
    setSetupVariantId(nextVars[0]?.id ?? '');
    setExecutionType('Preset');
    setSetupChecklist(buildChecklistFromRules(found.checklist));
  };

  const handleToggleFavorite = (targetSetupId: string) => {
    if (targetSetupId === CUSTOM_SETUP_VALUE) return;
    onUpdateLibrary((prev) => ({
      ...prev,
      setups: prev.setups.map((s) =>
        s.id === targetSetupId ? { ...s, isFavorite: !s.isFavorite } : s,
      ),
    }));
  };

  const handleSaveQuickCreation = () => {
    const clean = quickName.trim();
    if (!clean || !quickCreator) return;

    if (quickCreator === 'strategy') {
      const newId = `strat-custom-${Date.now()}`;
      const catId = `cat-custom-${Date.now()}`;
      onUpdateLibrary((prev) => ({
        ...prev,
        mainStrategies: [
          ...prev.mainStrategies,
          { id: newId, name: clean, description: quickDesc.trim() || undefined, isCustom: true },
        ],
        setupCategories: [
          ...prev.setupCategories,
          { id: catId, mainStrategyId: newId, name: 'Core Setups', isCustom: true },
        ],
      }));
      setMainStrategyId(newId);
      setSetupCategoryId(catId);
      setSetupId(CUSTOM_SETUP_VALUE);
      setSetupVariantId('');
    } else if (quickCreator === 'category' && mainStrategyId) {
      const catId = `cat-custom-${Date.now()}`;
      onUpdateLibrary((prev) => ({
        ...prev,
        setupCategories: [
          ...prev.setupCategories,
          {
            id: catId,
            mainStrategyId,
            name: clean,
            description: quickDesc.trim() || undefined,
            isCustom: true,
          },
        ],
      }));
      setSetupCategoryId(catId);
      setSetupId(CUSTOM_SETUP_VALUE);
      setSetupVariantId('');
    } else if (quickCreator === 'setup' && setupCategoryId) {
      const newSetupId = `setup-custom-${Date.now()}`;
      onUpdateLibrary((prev) => ({
        ...prev,
        setups: [
          ...prev.setups,
          {
            id: newSetupId,
            name: clean,
            categoryIds: [setupCategoryId],
            description: quickDesc.trim() || undefined,
            isCustom: true,
          },
        ],
      }));
      setSetupId(newSetupId);
      setSetupVariantId('');
      setExecutionType('Preset');
    } else if (quickCreator === 'variant' && setupId && setupId !== CUSTOM_SETUP_VALUE) {
      const newVarId = `var-custom-${Date.now()}`;
      onUpdateLibrary((prev) => ({
        ...prev,
        setupVariants: [
          ...prev.setupVariants,
          {
            id: newVarId,
            setupId,
            name: clean,
            description: quickDesc.trim() || undefined,
            isCustom: true,
          },
        ],
      }));
      setSetupVariantId(newVarId);
    }

    setQuickCreator(null);
    setQuickName('');
    setQuickDesc('');
  };

  const handleSymbolOrAssetChange = (nextSym: string, nextAsset: AssetClass) => {
    setSymbol(nextSym.toUpperCase());
    setAssetClass(nextAsset);
    if (!initialTrade) {
      setMultiplier(String(suggestMultiplier(nextSym, nextAsset)));
    }
  };

  const togglePdArray = (arr: string) => {
    setPdArrays((prev) =>
      prev.includes(arr) ? prev.filter((x) => x !== arr) : [...prev, arr],
    );
  };

  const calculated = useMemo(() => {
    const entry = Number(entryPrice) || 0;
    const exit = Number(exitPrice) || 0;
    const stop = Number(stopLoss) || 0;
    const qty = Number(quantity) || 0;
    const mult = Number(multiplier) || 1;
    const commVal = Math.abs(Number(commission) || 0);
    const swapVal = Number(swap) || 0;
    const totalFees = commVal + Math.abs(swapVal);

    const priceDiff = side === 'Long' ? exit - entry : entry - exit;
    const computedGross = priceDiff * qty * mult;
    const computedNet = manualPnlEnabled
      ? Number(manualNetPnl) || 0
      : computedGross - commVal + swapVal;
    const grossPnl = manualPnlEnabled ? computedNet + commVal - swapVal : computedGross;

    const riskPerUnit = Math.abs(entry - stop);
    const riskAmount =
      riskPerUnit > 0 ? riskPerUnit * qty * mult : Math.abs(computedNet) || 100;
    const rMultiple = riskAmount > 0 ? computedNet / riskAmount : 0;
    const acctBal = targetAccount?.currentBalance || 100000;
    const riskPercent = acctBal > 0 ? (riskAmount / acctBal) * 100 : 0;

    return {
      grossPnl,
      netPnl: computedNet,
      riskAmount,
      rMultiple,
      totalFees,
      riskPercent,
    };
  }, [
    entryPrice,
    exitPrice,
    stopLoss,
    quantity,
    multiplier,
    commission,
    swap,
    side,
    manualPnlEnabled,
    manualNetPnl,
    targetAccount,
  ]);

  const isCustomMode =
    setupId === CUSTOM_SETUP_VALUE || executionType === 'Custom';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSymbol = symbol.trim().toUpperCase();
    if (!cleanSymbol) {
      setError('Symbol is required.');
      return;
    }

    if (isCustomMode && !customSetupName.trim() && !selectedSetupObj) {
      setError('Enter a Custom Setup Name or select a setup from the library.');
      return;
    }

    const entry = Number(entryPrice);
    const exit = Number(exitPrice);
    const stop = stopLoss.trim() === '' ? entry : Number(stopLoss);
    const qty = Number(quantity);
    const mult = Number(multiplier);
    const rawComm = commission.trim() === '' ? 0 : Number(commission);
    const rawSwap = swap.trim() === '' ? 0 : Number(swap);

    if (
      !Number.isFinite(entry) ||
      !Number.isFinite(exit) ||
      !Number.isFinite(qty) ||
      !Number.isFinite(mult) ||
      !(entry > 0) ||
      !(exit > 0) ||
      !(qty > 0) ||
      !(mult > 0)
    ) {
      setError('Entry, Exit, Quantity, and Multiplier must be positive numbers.');
      return;
    }

    if (!Number.isFinite(stop) || stop < 0) {
      setError('Stop Loss must be a valid non-negative price.');
      return;
    }

    if (!Number.isFinite(rawComm) || !Number.isFinite(rawSwap)) {
      setError('Commission and Swap must be valid numbers.');
      return;
    }

    if (
      manualPnlEnabled &&
      (manualNetPnl.trim() === '' || !Number.isFinite(Number(manualNetPnl)))
    ) {
      setError('Enter a valid numeric Net P&L or disable Manual Net P&L Override.');
      return;
    }

    const commVal = Math.abs(rawComm);
    const swapVal = rawSwap;

    let finalSetupId = setupId === CUSTOM_SETUP_VALUE ? undefined : setupId;
    let finalSetupName = selectedSetupObj?.name ?? 'Custom Setup';
    let effectiveLibrary = strategyLibrary;

    if (isCustomMode && customSetupName.trim()) {
      finalSetupName = customSetupName.trim();
      if (saveCustomToLibrary && setupCategoryId) {
        const createdId = `setup-custom-${Date.now()}`;
        const newSetupEntry = {
          id: createdId,
          name: finalSetupName,
          categoryIds: [setupCategoryId],
          checklist: setupChecklist.map((c) => c.label),
          isCustom: true,
        };
        effectiveLibrary = {
          ...strategyLibrary,
          setups: [...strategyLibrary.setups, newSetupEntry],
        };
        onUpdateLibrary((prev) => ({
          ...prev,
          setups: [...prev.setups, newSetupEntry],
        }));
        finalSetupId = createdId;
      }
    }

    const optNum = (s: string) =>
      s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : undefined;

    const ictContext: ICTContext | undefined = includeIct
      ? {
          htfBias,
          dailyBias,
          marketStructure,
          dealingRangeZone,
          killzone,
          pdArrays,
          asianRange: { high: optNum(asianHigh), low: optNum(asianLow) },
          londonRange: { high: optNum(londonHigh), low: optNum(londonLow) },
          nyRange: { high: optNum(nyHigh), low: optNum(nyLow) },
        }
      : undefined;

    const trade: Trade = {
      id: initialTrade?.id ?? `trd-${Date.now()}`,
      accountId,
      ticketId: ticketId.trim() || initialTrade?.ticketId,
      dataSource: initialTrade?.dataSource ?? 'Manual',
      date,
      time,
      symbol: cleanSymbol,
      assetClass,
      side,
      session,
      setup: finalSetupName,
      mainStrategyId: mainStrategyId || undefined,
      setupCategoryId: setupCategoryId || undefined,
      setupId: finalSetupId,
      setupVariantId: setupVariantId || undefined,
      executionType,
      setupGrade,
      customSetupName: isCustomMode && customSetupName.trim() ? customSetupName.trim() : undefined,
      setupNotes: setupNotes.trim() || undefined,
      setupChecklist: setupChecklist.length > 0 ? setupChecklist : undefined,
      entryPrice: entry,
      exitPrice: exit,
      stopLoss: stop > 0 ? stop : entry,
      quantity: qty,
      multiplier: mult,
      commission: Number(commVal.toFixed(2)),
      swap: Number(swapVal.toFixed(2)),
      fees: Number(calculated.totalFees.toFixed(2)),
      grossPnl: Number(calculated.grossPnl.toFixed(2)),
      netPnl: Number(calculated.netPnl.toFixed(2)),
      riskAmount: Number(calculated.riskAmount.toFixed(2)),
      rMultiple: Number(calculated.rMultiple.toFixed(2)),
      grade: setupGrade,
      mistake,
      notes: notes.trim(),
      lessons: lessons.trim(),
      ictContext,
    };

    onSave(trade);

    if (onSavePsychologyRecord) {
      const psyScores = computePsychologyScores({
        preTrade: psyPreTrade,
        execution: psyExecution,
        postTrade: psyPostTrade,
        manualOverrides: psyOverrides,
      });
      const hasAnyPsyInput =
        hasAnyPreTrade(psyPreTrade) ||
        hasAnyExecution(psyExecution) ||
        hasAnyPostTrade(psyPostTrade) ||
        psyScores.isManuallyOverridden;

      if (hasAnyPsyInput || initialPsychology) {
        const meta = buildRecordMetadataFromTrade(trade, accounts, effectiveLibrary);
        onSavePsychologyRecord({
          id: initialPsychology?.id ?? `tpsy-${Date.now()}`,
          ...meta,
          preTrade: psyPreTrade,
          execution: psyExecution,
          postTrade: psyPostTrade,
          manualOverrides: psyOverrides,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-modal-title"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h2 id="trade-modal-title" className="text-base font-bold text-[#F1F5F9] font-display">
              {initialTrade ? `Edit Trade · ${initialTrade.symbol}` : 'Log Executed Trade'}
            </h2>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0A0D12] border border-[#242D3D]">
              <button
                type="button"
                onClick={() => setActiveTab('execution')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  activeTab === 'execution'
                    ? 'bg-[#1E293B] text-[#F1F5F9]'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                Execution & Strategy
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ict')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  activeTab === 'ict'
                    ? 'bg-[#1E293B] text-[#F1F5F9]'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                ICT / SMC Context
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('psychology')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  activeTab === 'psychology'
                    ? 'bg-[#1E293B] text-[#F1F5F9]'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                Psychology
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[84vh] overflow-y-auto">
          {/* Live Calculation Preview Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg border border-[#242D3D] bg-[#0A0D12]">
            <div>
              <div className="text-xs text-[#64748B]">Estimated Net P&L</div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
                  calculated.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {formatCurrency(calculated.netPnl, true)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">R-Multiple</div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
                  calculated.rMultiple >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {calculated.rMultiple >= 0 ? '+' : ''}
                {calculated.rMultiple.toFixed(2)}R
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">Risk ($) / % Capital</div>
              <div className="text-base font-mono font-semibold text-[#F1F5F9] tabular-nums mt-0.5">
                {formatCurrency(calculated.riskAmount)}{' '}
                <span
                  className={`text-xs ${
                    calculated.riskPercent > 2 ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
                  }`}
                >
                  ({calculated.riskPercent.toFixed(2)}%)
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">Gross P&L / Costs</div>
              <div className="text-base font-mono font-semibold text-[#CBD5E1] tabular-nums mt-0.5">
                {formatCurrency(calculated.grossPnl, true)}{' '}
                <span className="text-xs text-[#64748B]">
                  (-{formatCurrency(calculated.totalFees)})
                </span>
              </div>
            </div>
          </div>

          {activeTab === 'execution' ? (
            <>
              {/* Account & Ticket Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    MT5 Trading Account
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label} ({a.brokerName} · {a.accountNumberMasked})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Broker Ticket ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={ticketId}
                    onChange={(e) => setTicketId(e.target.value)}
                    placeholder="e.g. 50193450"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
              </div>

              {/* Date, Time, Symbol, Asset Class, Side */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Symbol
                  </label>
                  <input
                    type="text"
                    value={symbol}
                    onChange={(e) => handleSymbolOrAssetChange(e.target.value, assetClass)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Asset Class
                  </label>
                  <select
                    value={assetClass}
                    onChange={(e) =>
                      handleSymbolOrAssetChange(symbol, e.target.value as AssetClass)
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  >
                    {ASSET_CLASSES.map((ac) => (
                      <option key={ac} value={ac}>
                        {ac}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Side
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D]">
                    {(['Long', 'Short'] as TradeSide[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSide(s)}
                        className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                          side === s
                            ? s === 'Long'
                              ? 'bg-[#10B981] text-[#052E16]'
                              : 'bg-[#EF4444] text-white'
                            : 'text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Execution Prices & Costs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Entry Price
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={entryPrice}
                    onChange={(e) => setEntryPrice(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Exit Price
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={exitPrice}
                    onChange={(e) => setExitPrice(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Stop Loss
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={stopLoss}
                    onChange={(e) => setStopLoss(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Volume / Qty
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Multiplier
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={multiplier}
                    onChange={(e) => setMultiplier(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Comm ($)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={commission}
                    onChange={(e) => setCommission(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Swap ($)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={swap}
                    onChange={(e) => setSwap(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={manualPnlEnabled}
                    onChange={(e) => {
                      setManualPnlEnabled(e.target.checked);
                      if (e.target.checked && !manualNetPnl) {
                        setManualNetPnl(calculated.netPnl.toFixed(2));
                      }
                    }}
                    className="accent-[#3B82F6] w-4 h-4 rounded"
                  />
                  <span>Override Net P&L directly</span>
                </label>
                {manualPnlEnabled && (
                  <input
                    type="number"
                    step="any"
                    value={manualNetPnl}
                    onChange={(e) => setManualNetPnl(e.target.value)}
                    className="sm:w-44 px-3 py-1.5 text-sm font-mono rounded-lg bg-[#0A0D12] border border-[#3B82F6] text-[#F1F5F9]"
                  />
                )}
              </div>

              {/* HIERARCHICAL STRATEGY & SETUP SELECTION SYSTEM (Levels 1-5) */}
              <div className="pt-4 border-t border-[#242D3D] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#F1F5F9]">
                      Strategy & Setup Hierarchy
                    </h3>
                    {initialHierarchy.legacySuggested && (
                      <p className="text-[11px] text-[#3B82F6] mt-0.5">
                        Legacy setup "{initialTrade?.setup}" mapped for assignment — adjust or save to attach hierarchy.
                      </p>
                    )}
                  </div>

                  {/* Favorite Setups Quick-Pick */}
                  {favoriteSetups.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#64748B]">Favorites:</span>
                      {favoriteSetups.slice(0, 5).map((fav) => {
                        const active = setupId === fav.id;
                        return (
                          <button
                            key={fav.id}
                            type="button"
                            onClick={() => handleSelectFavoriteShortcut(fav.id)}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F1F5F9]'
                                : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                            }`}
                          >
                            <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                            <span>{fav.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Cascading Searchable Dropdowns (Levels 1-5) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <SearchableSelect
                    label="Level 1 · Main Strategy"
                    value={mainStrategyId}
                    options={mainStrategyOptions}
                    placeholder="Select Main Strategy..."
                    searchPlaceholder="Search ICT, SMC, CRT..."
                    onChange={handleSelectMainStrategy}
                    actionLabel="Create Custom Strategy"
                    onAction={() => {
                      setQuickCreator('strategy');
                      setQuickName('');
                      setQuickDesc('');
                    }}
                  />

                  <SearchableSelect
                    label="Level 2 · Setup Category"
                    value={setupCategoryId}
                    options={categoryOptions}
                    disabled={!mainStrategyId}
                    placeholder="Select Category..."
                    searchPlaceholder="Search categories..."
                    emptyText="No categories in this strategy"
                    onChange={handleSelectCategory}
                    actionLabel="Add Custom Category"
                    onAction={() => {
                      setQuickCreator('category');
                      setQuickName('');
                      setQuickDesc('');
                    }}
                  />

                  <div className="flex items-end gap-1.5">
                    <div className="flex-1 min-w-0">
                      <SearchableSelect
                        label="Level 3 · Setup"
                        value={setupId}
                        options={setupOptions}
                        disabled={!setupCategoryId}
                        placeholder="Select Setup..."
                        searchPlaceholder="Search setups..."
                        showFavoritesFilter
                        onChange={handleSelectSetup}
                        onToggleFavorite={handleToggleFavorite}
                        actionLabel="Create & Save New Setup"
                        onAction={() => {
                          setQuickCreator('setup');
                          setQuickName('');
                          setQuickDesc('');
                        }}
                      />
                    </div>
                    {selectedSetupObj && (
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(selectedSetupObj.id)}
                        title={
                          selectedSetupObj.isFavorite
                            ? 'Remove from Favorites'
                            : 'Mark as Favorite Setup'
                        }
                        aria-label="Toggle favorite setup"
                        className="p-2.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] cursor-pointer shrink-0"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            selectedSetupObj.isFavorite
                              ? 'text-[#F59E0B] fill-[#F59E0B]'
                              : 'text-[#64748B]'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  <SearchableSelect
                    label="Level 4 · Setup Variant"
                    value={setupVariantId}
                    options={variantOptions}
                    disabled={!setupId || setupId === CUSTOM_SETUP_VALUE}
                    placeholder="Standard / Default"
                    searchPlaceholder="Search variants..."
                    onChange={setSetupVariantId}
                    actionLabel={
                      setupId && setupId !== CUSTOM_SETUP_VALUE
                        ? 'Add Custom Variant'
                        : undefined
                    }
                    onAction={() => {
                      setQuickCreator('variant');
                      setQuickName('');
                      setQuickDesc('');
                    }}
                  />

                  <SearchableSelect
                    label="Level 5 · Execution Type"
                    value={executionType}
                    options={executionTypeOptions}
                    placeholder="Select Execution Type..."
                    searchPlaceholder="Search Preset / Manual / Custom..."
                    onChange={(val) => setExecutionType(val as ExecutionType)}
                  />

                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                      Setup Grade (A+ / A / B / C)
                    </label>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0A0D12] border border-[#242D3D]">
                      {GRADES.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSetupGrade(g)}
                          className={`py-1.5 text-xs font-mono font-semibold rounded-md cursor-pointer transition-colors ${
                            setupGrade === g
                              ? g === 'A+' || g === 'A'
                                ? 'bg-[#10B981]/20 text-[#10B981]'
                                : g === 'B'
                                ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
                                : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                              : 'text-[#64748B] hover:text-[#CBD5E1]'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Inline Quick Custom Strategy/Category/Setup/Variant Creator */}
                {quickCreator && (
                  <div className="p-3.5 rounded-lg border border-[#3B82F6]/50 bg-[#0D131D] space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#F1F5F9]">
                      <span>
                        Create Custom{' '}
                        {quickCreator === 'strategy'
                          ? 'Main Strategy'
                          : quickCreator === 'category'
                          ? 'Setup Category'
                          : quickCreator === 'setup'
                          ? 'Setup'
                          : 'Setup Variant'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuickCreator(null)}
                        className="text-[#94A3B8] hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={quickName}
                        onChange={(e) => setQuickName(e.target.value)}
                        placeholder={`New ${quickCreator} name...`}
                        className="px-3 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      />
                      <input
                        type="text"
                        value={quickDesc}
                        onChange={(e) => setQuickDesc(e.target.value)}
                        placeholder="Short description (optional)..."
                        className="px-3 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickCreator(null)}
                        className="px-3 py-1.5 text-xs rounded-lg border border-[#242D3D] text-[#CBD5E1] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveQuickCreation}
                        disabled={!quickName.trim()}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white cursor-pointer"
                      >
                        Save & Select
                      </button>
                    </div>
                  </div>
                )}

                {/* Manual / Custom Setup Name Input */}
                {isCustomMode && (
                  <div className="p-3.5 rounded-lg border border-[#242D3D] bg-[#0A0D12] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div>
                        <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                          Custom / Manual Setup Name
                        </label>
                        <input
                          type="text"
                          value={customSetupName}
                          onChange={(e) => setCustomSetupName(e.target.value)}
                          placeholder="e.g. London Open Stop Hunt + 1m IFVG"
                          className="w-full px-3 py-1.5 text-sm rounded-lg bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer sm:mt-5">
                        <input
                          type="checkbox"
                          checked={saveCustomToLibrary}
                          onChange={(e) => setSaveCustomToLibrary(e.target.checked)}
                          className="accent-[#3B82F6] w-4 h-4 rounded"
                        />
                        <span>Persist this custom setup to Strategy Library</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Setup Notes + Session + Mistake */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                      Session
                    </label>
                    <select
                      value={session}
                      onChange={(e) => setSession(e.target.value as MarketSession)}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                    >
                      {SESSIONS.map((se) => (
                        <option key={se} value={se}>
                          {se}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                      Mistake Tag
                    </label>
                    <select
                      value={mistake}
                      onChange={(e) => setMistake(e.target.value as MistakeTag)}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                    >
                      {MISTAKES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                      Setup Execution Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={setupNotes}
                      onChange={(e) => setSetupNotes(e.target.value)}
                      placeholder="Trigger quality, confluence details..."
                      className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                    />
                  </div>
                </div>

                {/* Optional Setup Checklist */}
                <div className="rounded-lg border border-[#242D3D] bg-[#0A0D12] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setChecklistOpen((p) => !p)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[#CBD5E1] hover:text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {checklistOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
                      )}
                      <span>Optional Setup Checklist</span>
                      {setupChecklist.length > 0 && (
                        <span className="font-mono text-[11px] text-[#64748B]">
                          ({setupChecklist.filter((c) => c.checked).length}/{setupChecklist.length} checked)
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {checklistOpen ? 'Hide' : 'Expand'}
                    </span>
                  </button>

                  {checklistOpen && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-[#1E2634] space-y-2">
                      {setupChecklist.length === 0 ? (
                        <p className="text-xs text-[#64748B] py-1">
                          No rules defined yet for this setup. Add a checklist rule below.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {setupChecklist.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                setSetupChecklist((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, checked: !x.checked } : x,
                                  ),
                                )
                              }
                              className="w-full flex items-center gap-2 text-left text-xs text-[#CBD5E1] hover:text-white py-1 cursor-pointer"
                            >
                              {item.checked ? (
                                <CheckSquare className="w-4 h-4 text-[#10B981] shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-[#64748B] shrink-0" />
                              )}
                              <span className={item.checked ? 'text-[#F1F5F9]' : 'text-[#94A3B8]'}>
                                {item.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newChecklistRule}
                          onChange={(e) => setNewChecklistRule(e.target.value)}
                          placeholder="Add checklist rule..."
                          className="flex-1 px-2.5 py-1.5 text-xs rounded bg-[#11161F] border border-[#242D3D] text-[#F1F5F9]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const lbl = newChecklistRule.trim();
                            if (!lbl) return;
                            setSetupChecklist((prev) => [
                              ...prev,
                              { id: `chk-${Date.now()}`, label: lbl, checked: true },
                            ]);
                            setNewChecklistRule('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#171D28] border border-[#242D3D] text-[#CBD5E1] hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Trade Thesis & Execution Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Context, key levels, confirmation..."
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Key Takeaway / Lesson
                  </label>
                  <textarea
                    rows={3}
                    value={lessons}
                    onChange={(e) => setLessons(e.target.value)}
                    placeholder="What would you repeat or adjust?"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                  />
                </div>
              </div>
            </>
          ) : activeTab === 'ict' ? (
            /* ICT / SMC Strategy Context Tab */
            <div className="space-y-5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeIct}
                  onChange={(e) => setIncludeIct(e.target.checked)}
                  className="accent-[#3B82F6] w-4 h-4 rounded"
                />
                <span>Attach ICT / SMC Market Context to this trade</span>
              </label>

              {includeIct && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        Higher Timeframe Bias (W / 4H)
                      </label>
                      <select
                        value={htfBias}
                        onChange={(e) => setHtfBias(e.target.value as ICTBias)}
                        className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      >
                        {ICT_BIASES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        Daily Bias
                      </label>
                      <select
                        value={dailyBias}
                        onChange={(e) => setDailyBias(e.target.value as ICTBias)}
                        className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      >
                        {ICT_BIASES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        Premium or Discount
                      </label>
                      <select
                        value={dealingRangeZone}
                        onChange={(e) =>
                          setDealingRangeZone(e.target.value as DealingRangeZone)
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      >
                        {ICT_ZONES.map((z) => (
                          <option key={z} value={z}>
                            {z}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        Market Structure
                      </label>
                      <select
                        value={marketStructure}
                        onChange={(e) =>
                          setMarketStructure(e.target.value as ICTStructure)
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      >
                        {ICT_STRUCTURES.map((ms) => (
                          <option key={ms} value={ms}>
                            {ms}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        ICT Killzone
                      </label>
                      <select
                        value={killzone}
                        onChange={(e) => setKillzone(e.target.value as ICTKillzone)}
                        className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                      >
                        {ICT_KILLZONES.map((kz) => (
                          <option key={kz} value={kz}>
                            {kz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-2">
                      PD Arrays & Liquidity Confluences
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {PD_ARRAYS.map((arr) => {
                        const active = pdArrays.includes(arr);
                        return (
                          <button
                            key={arr}
                            type="button"
                            onClick={() => togglePdArray(arr)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                              active
                                ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#F1F5F9]'
                                : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8]'
                            }`}
                          >
                            {arr}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Session High / Low Liquidity Levels */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#1E2634]">
                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-[#CBD5E1]">
                        Asian Session High / Low
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={asianHigh}
                          onChange={(e) => setAsianHigh(e.target.value)}
                          placeholder="High"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                        />
                        <input
                          type="number"
                          step="any"
                          value={asianLow}
                          onChange={(e) => setAsianLow(e.target.value)}
                          placeholder="Low"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-[#CBD5E1]">
                        London Session High / Low
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={londonHigh}
                          onChange={(e) => setLondonHigh(e.target.value)}
                          placeholder="High"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                        />
                        <input
                          type="number"
                          step="any"
                          value={londonLow}
                          onChange={(e) => setLondonLow(e.target.value)}
                          placeholder="Low"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-[#CBD5E1]">
                        New York Session Range
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={nyHigh}
                          onChange={(e) => setNyHigh(e.target.value)}
                          placeholder="High"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                        />
                        <input
                          type="number"
                          step="any"
                          value={nyLow}
                          onChange={(e) => setNyLow(e.target.value)}
                          placeholder="Low"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg border border-[#1E2634] bg-[#0D1219] text-xs text-[#94A3B8]">
                Optional pre-trade, execution discipline, and post-trade reflection linked directly to this trade. Unanswered fields are never penalized as zero.
              </div>
              <PsychologyAssessmentEditor
                preTrade={psyPreTrade}
                execution={psyExecution}
                postTrade={psyPostTrade}
                manualOverrides={psyOverrides}
                onChangePreTrade={setPsyPreTrade}
                onChangeExecution={setPsyExecution}
                onChangePostTrade={setPsyPostTrade}
                onChangeOverrides={setPsyOverrides}
                activeTab={psySubTab}
                onChangeTab={setPsySubTab}
              />
            </div>
          )}

          {error && <p className="text-xs font-medium text-[#EF4444]">{error}</p>}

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
              {initialTrade ? 'Update Trade' : 'Save Trade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
