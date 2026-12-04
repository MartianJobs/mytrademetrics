import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  EmotionalState,
  MT5Account,
  PlannedRulesCompliance,
  PostTradeReaction,
  RuleViolationTag,
  StrategyLibrary,
  Trade,
  TradePsychologyRecord,
  PsychologyEntry,
} from '../../types/trading';
import {
  DURING_TRADE_EMOTIONS,
  POST_TRADE_REACTIONS,
  PRE_TRADE_GUIDED_EMOTIONS,
  getEmotionBadgeStyles,
} from '../../utils/psychologyJournalHelpers';
import {
  RULE_VIOLATION_TAGS,
  buildRecordMetadataFromTrade,
  computePsychologyScores,
} from '../../utils/psychologyAnalytics';
import { getTradeOutcome } from '../../utils/analytics';

const DRAFT_STORAGE_KEY = 'tradeledger_psych_guided_draft_v1';

interface GuidedEntryFormState {
  recordId: string | null;
  sessionEntryId: string | null;
  accountId: string;
  tradeId: string;
  tradeDate: string;
  tradeTime: string;
  // Pre-trade
  preEmotion: EmotionalState | '';
  confidence1to5: number | null;
  stress1to5: number | null;
  focus1to5: number | null;
  motivation: string;
  plannedTrade: boolean | null;
  feltPressure: boolean | null;
  // During-trade
  followedPlannedRules: PlannedRulesCompliance | '';
  interferedWithTrade: boolean | null;
  duringEmotion: EmotionalState | '';
  urgeToCloseOrChangePlan: boolean | null;
  ruleViolations: RuleViolationTag[];
  duringNotes: string;
  // Post-trade
  postReaction: PostTradeReaction | '';
  affectedNextDecision: boolean | null;
  disciplinedRegardlessOfOutcome: boolean | null;
  whatLearned: string;
  whatToImprove: string;
}

function buildInitialState(
  initialRecord: TradePsychologyRecord | null,
  initialSessionEntry: PsychologyEntry | null,
  initialTrade: Trade | null,
  defaultAccountId: string,
): GuidedEntryFormState {
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);

  if (initialRecord) {
    const pre = initialRecord.preTrade ?? {};
    const exec = initialRecord.execution ?? {};
    const post = initialRecord.postTrade ?? {};
    return {
      recordId: initialRecord.id,
      sessionEntryId: null,
      accountId: initialRecord.accountId,
      tradeId: initialRecord.tradeId ?? '',
      tradeDate: initialRecord.tradeDate || today,
      tradeTime: initialRecord.tradeTime || '09:30',
      preEmotion: pre.emotionalState ?? '',
      confidence1to5:
        typeof pre.confidenceLevel5 === 'number'
          ? pre.confidenceLevel5
          : typeof pre.confidence === 'number'
          ? Math.max(1, Math.min(5, Math.round(pre.confidence / 2)))
          : null,
      stress1to5:
        typeof pre.stressLevel5 === 'number'
          ? pre.stressLevel5
          : typeof pre.stressLevel === 'number'
          ? Math.max(1, Math.min(5, Math.round((pre.stressLevel + 1) / 2)))
          : null,
      focus1to5:
        typeof pre.focusLevel5 === 'number'
          ? pre.focusLevel5
          : typeof pre.mentalClarity === 'number'
          ? Math.max(1, Math.min(5, Math.round(pre.mentalClarity / 2)))
          : null,
      motivation: pre.motivation ?? '',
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
      followedPlannedRules:
        exec.followedPlannedRules ??
        (exec.entryPlanned === true && exec.stopLossRespected !== false
          ? 'Yes'
          : exec.entryPlanned === false
          ? 'No'
          : ''),
      interferedWithTrade:
        typeof exec.interferedWithTrade === 'boolean' ? exec.interferedWithTrade : null,
      duringEmotion: exec.duringEmotionalState ?? '',
      urgeToCloseOrChangePlan:
        typeof exec.urgeToCloseOrChangePlan === 'boolean'
          ? exec.urgeToCloseOrChangePlan
          : typeof exec.unplannedModification === 'boolean'
          ? exec.unplannedModification
          : null,
      ruleViolations: exec.ruleViolations ?? [],
      duringNotes: exec.notes ?? pre.notes ?? '',
      postReaction: post.postReaction ?? '',
      affectedNextDecision:
        typeof post.affectedNextDecision === 'boolean' ? post.affectedNextDecision : null,
      disciplinedRegardlessOfOutcome:
        typeof post.disciplinedRegardlessOfOutcome === 'boolean'
          ? post.disciplinedRegardlessOfOutcome
          : null,
      whatLearned: post.lessonsLearned ?? post.whatDoneWell ?? '',
      whatToImprove: post.whatToImprove ?? '',
    };
  }

  if (initialSessionEntry) {
    const passedRules = [
      initialSessionEntry.rules.followedPlan,
      initialSessionEntry.rules.respectedMaxLoss,
      initialSessionEntry.rules.waitedConfirmation,
      initialSessionEntry.rules.properSizing,
    ].filter(Boolean).length;
    return {
      recordId: null,
      sessionEntryId: initialSessionEntry.id,
      accountId: initialSessionEntry.accountId ?? defaultAccountId,
      tradeId: initialSessionEntry.tradeId ?? '',
      tradeDate: initialSessionEntry.date || today,
      tradeTime: initialSessionEntry.time || '09:00',
      preEmotion:
        initialSessionEntry.emotion === 'FOMO'
          ? 'Impatient'
          : initialSessionEntry.emotion,
      confidence1to5: initialSessionEntry.disciplineScore,
      stress1to5: null,
      focus1to5: initialSessionEntry.energyLevel,
      motivation:
        initialSessionEntry.triggers && initialSessionEntry.triggers !== 'None noted'
          ? initialSessionEntry.triggers
          : '',
      plannedTrade: initialSessionEntry.rules.followedPlan,
      feltPressure: initialSessionEntry.emotion === 'FOMO',
      followedPlannedRules:
        passedRules === 4 ? 'Yes' : passedRules >= 2 ? 'Partially' : 'No',
      interferedWithTrade: !initialSessionEntry.rules.followedPlan,
      duringEmotion: '',
      urgeToCloseOrChangePlan: null,
      ruleViolations: [],
      duringNotes:
        initialSessionEntry.triggers && initialSessionEntry.triggers !== 'None noted'
          ? initialSessionEntry.triggers
          : '',
      postReaction: '',
      affectedNextDecision: null,
      disciplinedRegardlessOfOutcome: passedRules >= 3,
      whatLearned: initialSessionEntry.reflection ?? '',
      whatToImprove: initialSessionEntry.actionPlan ?? '',
    };
  }

  return {
    recordId: null,
    sessionEntryId: null,
    accountId: initialTrade?.accountId ?? defaultAccountId,
    tradeId: initialTrade?.id ?? '',
    tradeDate: initialTrade?.date ?? today,
    tradeTime: initialTrade?.time ?? nowTime,
    preEmotion: '',
    confidence1to5: null,
    stress1to5: null,
    focus1to5: null,
    motivation: '',
    plannedTrade: null,
    feltPressure: null,
    followedPlannedRules: '',
    interferedWithTrade: null,
    duringEmotion: '',
    urgeToCloseOrChangePlan: null,
    ruleViolations: [],
    duringNotes: '',
    postReaction: '',
    affectedNextDecision: null,
    disciplinedRegardlessOfOutcome: null,
    whatLearned: '',
    whatToImprove: '',
  };
}

interface PsychologyEntryDrawerProps {
  accounts: MT5Account[];
  trades: Trade[];
  strategyLibrary: StrategyLibrary;
  existingRecords: TradePsychologyRecord[];
  initialRecord?: TradePsychologyRecord | null;
  initialSessionEntry?: PsychologyEntry | null;
  initialTrade?: Trade | null;
  defaultAccountId: string;
  onSave: (record: TradePsychologyRecord) => void;
  onSaveSessionEntry?: (entry: PsychologyEntry) => void;
  onClose: () => void;
}

const SCALE_POINTS = [
  { val: 1, hint: '1' },
  { val: 2, hint: '2' },
  { val: 3, hint: '3' },
  { val: 4, hint: '4' },
  { val: 5, hint: '5' },
];

export const PsychologyEntryDrawer: React.FC<PsychologyEntryDrawerProps> = ({
  accounts,
  trades,
  strategyLibrary,
  existingRecords,
  initialRecord = null,
  initialSessionEntry = null,
  initialTrade = null,
  defaultAccountId,
  onSave,
  onSaveSessionEntry,
  onClose,
}) => {
  const [compactMode, setCompactMode] = useState(false);
  const [form, setForm] = useState<GuidedEntryFormState>(() =>
    buildInitialState(initialRecord, initialSessionEntry, initialTrade, defaultAccountId),
  );
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<string | null>(null);
  const [availableDraft, setAvailableDraft] = useState<GuidedEntryFormState | null>(null);

  // Check for saved draft on standalone new entries
  useEffect(() => {
    if (initialRecord || initialSessionEntry || initialTrade) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GuidedEntryFormState;
        if (parsed && typeof parsed === 'object' && parsed.tradeDate) {
          setAvailableDraft(parsed);
        }
      }
    } catch {
      // Ignore malformed draft
    }
  }, [initialRecord, initialSessionEntry, initialTrade]);

  // Autosave draft whenever user edits a standalone new entry
  useEffect(() => {
    if (initialRecord || initialSessionEntry || initialTrade) return;
    const hasMeaningfulInput = Boolean(
      form.preEmotion ||
        form.confidence1to5 ||
        form.stress1to5 ||
        form.focus1to5 ||
        form.motivation.trim() ||
        form.followedPlannedRules ||
        form.duringEmotion ||
        form.duringNotes.trim() ||
        form.postReaction ||
        form.whatLearned.trim() ||
        form.whatToImprove.trim(),
    );
    if (!hasMeaningfulInput) return;

    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
        setDraftStatus('Draft autosaved locally');
      } catch {
        // Ignore storage quota issues
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [form, initialRecord, initialSessionEntry, initialTrade]);

  const accountTrades = useMemo(() => {
    return trades
      .filter((t) => !form.accountId || t.accountId === form.accountId)
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }, [trades, form.accountId]);

  const linkedTrade = useMemo(
    () => trades.find((t) => t.id === form.tradeId) ?? null,
    [trades, form.tradeId],
  );

  // Duplicate tradeId prevention: if selected trade already has a psychology record, load it cleanly
  const handleSelectTrade = (nextTradeId: string) => {
    if (!nextTradeId) {
      setDuplicateNotice(null);
      setForm((prev) => ({ ...prev, tradeId: '' }));
      return;
    }

    const existing = existingRecords.find(
      (r) => r.tradeId === nextTradeId && r.id !== form.recordId,
    );
    const pickedTrade = trades.find((t) => t.id === nextTradeId);

    if (existing) {
      setDuplicateNotice(
        `This trade already has a psychology entry (${existing.tradeDate}). Loaded existing entry to prevent duplicates.`,
      );
      setForm(buildInitialState(existing, null, pickedTrade ?? null, form.accountId));
      return;
    }

    setDuplicateNotice(null);
    setForm((prev) => ({
      ...prev,
      tradeId: nextTradeId,
      accountId: pickedTrade?.accountId ?? prev.accountId,
      tradeDate: pickedTrade?.date ?? prev.tradeDate,
      tradeTime: pickedTrade?.time ?? prev.tradeTime,
    }));
  };

  const handleRestoreDraft = () => {
    if (!availableDraft) return;
    setForm(availableDraft);
    setAvailableDraft(null);
    setDraftStatus('Saved draft restored');
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setAvailableDraft(null);
    setDraftStatus('Draft discarded');
  };

  const handleManualSaveDraft = () => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
      setDraftStatus(`Draft saved at ${new Date().toTimeString().slice(0, 5)}`);
    } catch {
      setDraftStatus('Unable to save draft locally');
    }
  };

  const toggleViolation = (tag: RuleViolationTag) => {
    setForm((prev) => ({
      ...prev,
      ruleViolations: prev.ruleViolations.includes(tag)
        ? prev.ruleViolations.filter((t) => t !== tag)
        : [...prev.ruleViolations, tag],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!form.accountId) {
      setValidationError('Please select a trading account reference.');
      return;
    }
    if (!form.tradeDate) {
      setValidationError('Please provide an entry date.');
      return;
    }

    const hasAnyContent = Boolean(
      form.preEmotion ||
        form.confidence1to5 ||
        form.stress1to5 ||
        form.focus1to5 ||
        form.motivation.trim() ||
        form.plannedTrade !== null ||
        form.feltPressure !== null ||
        form.followedPlannedRules ||
        form.interferedWithTrade !== null ||
        form.duringEmotion ||
        form.urgeToCloseOrChangePlan !== null ||
        form.ruleViolations.length > 0 ||
        form.duringNotes.trim() ||
        form.postReaction ||
        form.affectedNextDecision !== null ||
        form.disciplinedRegardlessOfOutcome !== null ||
        form.whatLearned.trim() ||
        form.whatToImprove.trim(),
    );

    if (!hasAnyContent) {
      setValidationError(
        'Fill in at least one psychology field across Pre-Trade, During-Trade, or Post-Trade before saving.',
      );
      return;
    }

    const selectedAccount = accounts.find((a) => a.id === form.accountId);
    const meta = linkedTrade
      ? buildRecordMetadataFromTrade(linkedTrade, accounts, strategyLibrary)
      : {
          accountId: form.accountId,
          accountName: selectedAccount?.label ?? form.accountId,
          broker: selectedAccount?.brokerName ?? 'Manual / Local',
          strategy: 'General Price Action',
          setupCategory: 'Session Mindset',
          setup: 'Psychology Check-In',
          setupVariant: 'Standard',
          instrument: 'Session / Unlinked',
          tradingSession: 'NY Open' as const,
          tradeDate: form.tradeDate,
          tradeTime: form.tradeTime,
        };

    // Preserve any existing legacy/1-10 fields if updating an older detailed record
    const baseRec =
      form.recordId
        ? existingRecords.find((r) => r.id === form.recordId) ?? initialRecord
        : null;
    const baseDerived = baseRec
      ? buildInitialState(baseRec, null, linkedTrade, form.accountId)
      : null;

    const nextPre = {
      ...(baseRec?.preTrade ?? {}),
      emotionalState: form.preEmotion || undefined,
      confidenceLevel5: form.confidence1to5 ?? undefined,
      confidence:
        baseDerived &&
        form.confidence1to5 === baseDerived.confidence1to5 &&
        baseRec?.preTrade?.confidence !== undefined
          ? baseRec.preTrade.confidence
          : form.confidence1to5
          ? form.confidence1to5 * 2
          : undefined,
      stressLevel5: form.stress1to5 ?? undefined,
      stressLevel:
        baseDerived &&
        form.stress1to5 === baseDerived.stress1to5 &&
        baseRec?.preTrade?.stressLevel !== undefined
          ? baseRec.preTrade.stressLevel
          : form.stress1to5
          ? form.stress1to5 * 2 - 1
          : undefined,
      focusLevel5: form.focus1to5 ?? undefined,
      mentalClarity:
        baseDerived &&
        form.focus1to5 === baseDerived.focus1to5 &&
        baseRec?.preTrade?.mentalClarity !== undefined
          ? baseRec.preTrade.mentalClarity
          : form.focus1to5
          ? form.focus1to5 * 2
          : undefined,
      motivation: form.motivation.trim() || undefined,
      inWrittenPlan: form.plannedTrade !== null ? form.plannedTrade : undefined,
      feltPressureToTrade: form.feltPressure !== null ? form.feltPressure : undefined,
      becauseOfFomo:
        baseDerived &&
        form.feltPressure === baseDerived.feltPressure &&
        baseRec?.preTrade?.becauseOfFomo !== undefined
          ? baseRec.preTrade.becauseOfFomo
          : form.feltPressure !== null
          ? form.feltPressure
          : undefined,
    };

    const nextExec = {
      ...(baseRec?.execution ?? {}),
      followedPlannedRules: form.followedPlannedRules || undefined,
      entryPlanned:
        baseDerived &&
        form.followedPlannedRules === baseDerived.followedPlannedRules &&
        form.plannedTrade === baseDerived.plannedTrade &&
        baseRec?.execution?.entryPlanned !== undefined
          ? baseRec.execution.entryPlanned
          : form.followedPlannedRules === 'Yes'
          ? true
          : form.followedPlannedRules === 'No'
          ? false
          : form.plannedTrade !== null
          ? form.plannedTrade
          : undefined,
      interferedWithTrade:
        form.interferedWithTrade !== null ? form.interferedWithTrade : undefined,
      duringEmotionalState: form.duringEmotion || undefined,
      urgeToCloseOrChangePlan:
        form.urgeToCloseOrChangePlan !== null ? form.urgeToCloseOrChangePlan : undefined,
      unplannedModification:
        baseDerived &&
        form.urgeToCloseOrChangePlan === baseDerived.urgeToCloseOrChangePlan &&
        baseRec?.execution?.unplannedModification !== undefined
          ? baseRec.execution.unplannedModification
          : form.urgeToCloseOrChangePlan !== null
          ? form.urgeToCloseOrChangePlan
          : undefined,
      ruleViolations: form.ruleViolations.length > 0 ? form.ruleViolations : undefined,
      notes: form.duringNotes.trim() || undefined,
    };

    const nextPost = {
      ...(baseRec?.postTrade ?? {}),
      postReaction: form.postReaction || undefined,
      affectedNextDecision:
        form.affectedNextDecision !== null ? form.affectedNextDecision : undefined,
      disciplinedRegardlessOfOutcome:
        form.disciplinedRegardlessOfOutcome !== null
          ? form.disciplinedRegardlessOfOutcome
          : undefined,
      lessonsLearned: form.whatLearned.trim() || undefined,
      whatToImprove: form.whatToImprove.trim() || undefined,
    };

    const record: TradePsychologyRecord = {
      id: form.recordId ?? `tpsy-${Date.now()}`,
      ...meta,
      tradeDate: form.tradeDate,
      tradeTime: form.tradeTime,
      preTrade: nextPre,
      execution: nextExec,
      postTrade: nextPost,
      manualOverrides: baseRec?.manualOverrides,
      updatedAt: new Date().toISOString(),
    };

    if (form.sessionEntryId && initialSessionEntry && onSaveSessionEntry) {
      const updatedSessionEntry: PsychologyEntry = {
        ...initialSessionEntry,
        accountId: form.accountId || undefined,
        tradeId: form.tradeId || undefined,
        date: form.tradeDate,
        time: form.tradeTime,
        emotion: (form.preEmotion || initialSessionEntry.emotion) as PsychologyEntry['emotion'],
        disciplineScore: form.confidence1to5 ?? initialSessionEntry.disciplineScore,
        energyLevel: form.focus1to5 ?? initialSessionEntry.energyLevel,
        rules: {
          followedPlan:
            form.followedPlannedRules === 'Yes'
              ? true
              : form.followedPlannedRules === 'No'
              ? false
              : initialSessionEntry.rules.followedPlan,
          respectedMaxLoss: !form.ruleViolations.includes('Moved Stop'),
          waitedConfirmation: !form.ruleViolations.includes('No Confirmation'),
          properSizing: !form.ruleViolations.includes('Oversized'),
        },
        triggers: form.motivation.trim() || form.duringNotes.trim() || 'None noted',
        reflection: form.whatLearned.trim(),
        actionPlan: form.whatToImprove.trim(),
      };
      onSaveSessionEntry(updatedSessionEntry);
      return;
    }

    try {
      if (!initialRecord && !initialSessionEntry && !initialTrade) {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
    onSave(record);
  };

  // Live preview of outcome-agnostic score
  const liveScores = useMemo(() => {
    return computePsychologyScores({
      preTrade: {
        emotionalState: form.preEmotion || undefined,
        confidenceLevel5: form.confidence1to5 ?? undefined,
        stressLevel5: form.stress1to5 ?? undefined,
        focusLevel5: form.focus1to5 ?? undefined,
        inWrittenPlan: form.plannedTrade ?? undefined,
        feltPressureToTrade: form.feltPressure ?? undefined,
      },
      execution: {
        followedPlannedRules: form.followedPlannedRules || undefined,
        interferedWithTrade: form.interferedWithTrade ?? undefined,
        urgeToCloseOrChangePlan: form.urgeToCloseOrChangePlan ?? undefined,
        ruleViolations: form.ruleViolations.length > 0 ? form.ruleViolations : undefined,
      },
      postTrade: {
        affectedNextDecision: form.affectedNextDecision ?? undefined,
        disciplinedRegardlessOfOutcome:
          form.disciplinedRegardlessOfOutcome ?? undefined,
      },
    });
  }, [form]);

  const linkedOutcome = linkedTrade ? getTradeOutcome(linkedTrade) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={
        form.recordId || form.sessionEntryId
          ? 'Edit Psychology Entry'
          : 'New Psychology Entry'
      }
    >
      <div className="w-full max-w-2xl bg-[#0D1117] border-l border-[#242D3D] h-full flex flex-col shadow-2xl">
        {/* Sticky Header */}
        <header className="px-5 py-4 border-b border-[#242D3D] bg-[#11161F] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#F1F5F9] font-display truncate">
              {form.recordId || form.sessionEntryId
                ? 'Edit Psychology Entry'
                : 'New Psychology Entry'}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Skip any section to save a partial check-in · Scores ignore trade P&amp;L
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompactMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                compactMode
                  ? 'bg-[#3B82F6]/15 border-[#3B82F6]/40 text-[#93C5FD]'
                  : 'bg-[#0A0D12] border-[#242D3D] text-[#CBD5E1] hover:border-[#334155]'
              }`}
            >
              {compactMode ? <Layers className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
              <span>{compactMode ? 'Full Guided' : 'Quick Mode'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] cursor-pointer"
              aria-label="Close entry form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Form Body */}
        <form
          id="psychology-drawer-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-5 space-y-6"
        >
          {/* Saved draft banner */}
          {availableDraft && !initialRecord && !initialSessionEntry && !initialTrade && (
            <div className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <BookmarkCheck className="w-4 h-4 text-[#60A5FA] shrink-0" />
                <span>
                  Unsaved draft found from <span className="font-mono">{availableDraft.tradeDate}</span>.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRestoreDraft}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#3B82F6] text-white font-medium cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore</span>
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#242D3D] bg-[#0A0D12] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Discard</span>
                </button>
              </div>
            </div>
          )}

          {Boolean(form.sessionEntryId) && (
            <div className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-4 py-2.5 flex items-start gap-2 text-xs text-[#BFDBFE]">
              <FileText className="w-4 h-4 shrink-0 mt-0.5 text-[#60A5FA]" />
              <span>
                Editing a legacy session check-in saves pre-trade emotion, confidence, focus, rule compliance, triggers, reflection, and action plan. Extended during/post reaction tags are stored on new or trade-linked entries.
              </span>
            </div>
          )}

          {duplicateNotice && (
            <div className="rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2.5 flex items-start gap-2 text-xs text-[#FCD34D]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{duplicateNotice}</span>
            </div>
          )}

          {validationError && (
            <div className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-2.5 flex items-start gap-2 text-xs text-[#FCA5A5]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Reference Context: Account, Linked Trade, Date & Time */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#F1F5F9] uppercase tracking-wider">
                Session &amp; Trade Reference
              </h3>
              <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                Est. Process: Ctrl {liveScores.emotionalControl?.toFixed(1) ?? '—'} · Rules{' '}
                {liveScores.ruleAdherence?.toFixed(1) ?? '—'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Account
                </label>
                <select
                  value={form.accountId}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      accountId: e.target.value,
                      tradeId: '',
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.label} ({acc.brokerName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Linked Trade (Optional)
                </label>
                <select
                  value={form.tradeId}
                  onChange={(e) => handleSelectTrade(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                >
                  <option value="">Standalone Session Entry (No Trade)</option>
                  {accountTrades.map((t) => {
                    const hasExisting = existingRecords.some(
                      (r) => r.tradeId === t.id && r.id !== form.recordId,
                    );
                    return (
                      <option key={t.id} value={t.id}>
                        {t.date} · {t.symbol} ({t.side}) · {t.rMultiple >= 0 ? '+' : ''}
                        {t.rMultiple.toFixed(1)}R{hasExisting ? ' [Assessed]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={form.tradeDate}
                  onChange={(e) => setForm((p) => ({ ...p, tradeDate: e.target.value }))}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Time
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-2.5" />
                  <input
                    type="time"
                    value={form.tradeTime}
                    onChange={(e) => setForm((p) => ({ ...p, tradeTime: e.target.value }))}
                    className="w-full pl-8 pr-3 py-2 text-xs font-mono rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 1: PRE-TRADE PSYCHOLOGY */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                1. Pre-Trade Psychology
              </h3>
              <span className="text-[11px] text-[#64748B]">Optional · 1–5 scales</span>
            </div>

            {/* Emotional State */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">
                  Emotional State
                </label>
                {form.preEmotion && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, preEmotion: '' }))}
                    className="text-[11px] text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRE_TRADE_GUIDED_EMOTIONS.map((emo) => {
                  const active = form.preEmotion === emo;
                  const tone = getEmotionBadgeStyles(emo);
                  return (
                    <button
                      key={emo}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          preEmotion: p.preEmotion === emo ? '' : emo,
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? `${tone.bg} ${tone.border} ${tone.text}`
                          : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#334155]'
                      }`}
                    >
                      {emo}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1-5 Scales: Confidence, Stress, Focus */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  label: 'Confidence Level (1–5)',
                  value: form.confidence1to5,
                  onChange: (v: number | null) => setForm((p) => ({ ...p, confidence1to5: v })),
                  activeColor: 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]',
                },
                {
                  label: 'Stress Level (1–5)',
                  value: form.stress1to5,
                  onChange: (v: number | null) => setForm((p) => ({ ...p, stress1to5: v })),
                  activeColor: 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]',
                },
                {
                  label: 'Focus Level (1–5)',
                  value: form.focus1to5,
                  onChange: (v: number | null) => setForm((p) => ({ ...p, focus1to5: v })),
                  activeColor: 'bg-[#3B82F6]/15 border-[#3B82F6]/40 text-[#60A5FA]',
                },
              ].map((scale) => (
                <div key={scale.label}>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    {scale.label}
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {SCALE_POINTS.map((pt) => {
                      const active = scale.value === pt.val;
                      return (
                        <button
                          key={pt.val}
                          type="button"
                          onClick={() => scale.onChange(active ? null : pt.val)}
                          className={`py-1.5 rounded-md border text-xs font-mono font-semibold cursor-pointer transition-colors ${
                            active
                              ? scale.activeColor
                              : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {pt.hint}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Planned & Pressure toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Was the trade planned?
                </label>
                <div className="flex gap-1.5">
                  {[
                    { label: 'Yes', val: true },
                    { label: 'No', val: false },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          plannedTrade: p.plannedTrade === opt.val ? null : opt.val,
                        }))
                      }
                      className={`flex-1 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                        form.plannedTrade === opt.val
                          ? opt.val
                            ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                            : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
                          : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Did I feel pressure to trade?
                </label>
                <div className="flex gap-1.5">
                  {[
                    { label: 'No', val: false },
                    { label: 'Yes', val: true },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          feltPressure: p.feltPressure === opt.val ? null : opt.val,
                        }))
                      }
                      className={`flex-1 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                        form.feltPressure === opt.val
                          ? opt.val
                            ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
                            : 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                          : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {!compactMode && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Motivation for taking the trade
                </label>
                <input
                  type="text"
                  value={form.motivation}
                  onChange={(e) => setForm((p) => ({ ...p, motivation: e.target.value }))}
                  placeholder="e.g., Clean HTF liquidity sweep into NY Killzone FVG..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                />
              </div>
            )}
          </section>

          {/* SECTION 2: DURING-TRADE PSYCHOLOGY */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                2. During-Trade Psychology
              </h3>
              <span className="text-[11px] text-[#64748B]">Execution behavior</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Did I follow my planned rules?
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Yes', 'Partially', 'No'] as PlannedRulesCompliance[]).map((opt) => {
                  const active = form.followedPlannedRules === opt;
                  const tone =
                    opt === 'Yes'
                      ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                      : opt === 'Partially'
                      ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                      : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]';
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          followedPlannedRules: p.followedPlannedRules === opt ? '' : opt,
                        }))
                      }
                      className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                        active
                          ? tone
                          : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {!compactMode && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                      Did I interfere with the trade?
                    </label>
                    <div className="flex gap-1.5">
                      {[
                        { label: 'No', val: false },
                        { label: 'Yes', val: true },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              interferedWithTrade:
                                p.interferedWithTrade === opt.val ? null : opt.val,
                            }))
                          }
                          className={`flex-1 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                            form.interferedWithTrade === opt.val
                              ? opt.val
                                ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
                                : 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                              : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                      Urge to close early or change plan?
                    </label>
                    <div className="flex gap-1.5">
                      {[
                        { label: 'No', val: false },
                        { label: 'Yes', val: true },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              urgeToCloseOrChangePlan:
                                p.urgeToCloseOrChangePlan === opt.val ? null : opt.val,
                            }))
                          }
                          className={`flex-1 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                            form.urgeToCloseOrChangePlan === opt.val
                              ? opt.val
                                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                                : 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                              : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Emotional state during execution
                  </label>
                  <select
                    value={form.duringEmotion}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        duringEmotion: e.target.value as EmotionalState | '',
                      }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  >
                    <option value="">Select execution state (optional)</option>
                    {DURING_TRADE_EMOTIONS.map((emo) => (
                      <option key={emo} value={emo}>
                        {emo}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Behavioral Mistakes / Rule Violations (Optional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {RULE_VIOLATION_TAGS.map((tag) => {
                      const active = form.ruleViolations.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleViolation(tag)}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#FCA5A5]'
                              : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Execution Notes
              </label>
              <textarea
                rows={compactMode ? 2 : 3}
                value={form.duringNotes}
                onChange={(e) => setForm((p) => ({ ...p, duringNotes: e.target.value }))}
                placeholder="Observations while managing the position or waiting for confirmation..."
                className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
          </section>

          {/* SECTION 3: POST-TRADE PSYCHOLOGY */}
          <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F1F5F9] font-display">
                3. Post-Trade Psychology
              </h3>
              {linkedTrade && linkedOutcome ? (
                <span className="text-xs font-mono tabular-nums text-[#94A3B8]">
                  Outcome:{' '}
                  <span
                    className={
                      linkedOutcome === 'Win'
                        ? 'text-[#10B981]'
                        : linkedOutcome === 'Loss'
                        ? 'text-[#EF4444]'
                        : 'text-[#94A3B8]'
                    }
                  >
                    {linkedOutcome} ({linkedTrade.rMultiple >= 0 ? '+' : ''}
                    {linkedTrade.rMultiple.toFixed(2)}R)
                  </span>
                </span>
              ) : (
                <span className="text-[11px] text-[#64748B]">Reflection &amp; learning</span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Emotional Reaction
              </label>
              <div className="flex flex-wrap gap-1.5">
                {POST_TRADE_REACTIONS.map((react) => {
                  const active = form.postReaction === react;
                  const tone = getEmotionBadgeStyles(react);
                  return (
                    <button
                      key={react}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          postReaction: p.postReaction === react ? '' : react,
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
                        active
                          ? `${tone.bg} ${tone.border} ${tone.text}`
                          : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {react}
                    </button>
                  );
                })}
              </div>
            </div>

            {!compactMode && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Did outcome affect my next decision?
                  </label>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'No', val: false },
                      { label: 'Yes', val: true },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            affectedNextDecision:
                              p.affectedNextDecision === opt.val ? null : opt.val,
                          }))
                        }
                        className={`flex-1 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                          form.affectedNextDecision === opt.val
                            ? opt.val
                              ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
                              : 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                            : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Disciplined regardless of outcome?
                  </label>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'Yes', val: true },
                      { label: 'No', val: false },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            disciplinedRegardlessOfOutcome:
                              p.disciplinedRegardlessOfOutcome === opt.val ? null : opt.val,
                          }))
                        }
                        className={`flex-1 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                          form.disciplinedRegardlessOfOutcome === opt.val
                            ? opt.val
                              ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                              : 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                            : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  What did I learn?
                </label>
                <textarea
                  rows={2}
                  value={form.whatLearned}
                  onChange={(e) => setForm((p) => ({ ...p, whatLearned: e.target.value }))}
                  placeholder="Key behavioral insight or market observation..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                />
              </div>

              {!compactMode && (
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    What will I improve next time?
                  </label>
                  <textarea
                    rows={2}
                    value={form.whatToImprove}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, whatToImprove: e.target.value }))
                    }
                    placeholder="Specific adjustment for the next session..."
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
                  />
                </div>
              )}
            </div>
          </section>
        </form>

        {/* Sticky Footer */}
        <footer className="px-5 py-3.5 border-t border-[#242D3D] bg-[#11161F] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
            {draftStatus ? (
              <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                {draftStatus}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
                Partial saves allowed
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!initialRecord && !initialSessionEntry && !initialTrade && (
              <button
                type="button"
                onClick={handleManualSaveDraft}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#242D3D] bg-[#0A0D12] hover:border-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg border border-[#242D3D] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="psychology-drawer-form"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {form.recordId || form.sessionEntryId
                  ? 'Save Changes'
                  : 'Save Journal Entry'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
