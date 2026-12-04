import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderPlus,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  MainStrategy,
  SetupCategory,
  StrategyLibrary,
  StrategySetup,
  Trade,
} from '../../types/trading';
import {
  DEFAULT_STRATEGY_LIBRARY,
  getStrategiesForSetup,
  getVariantsForSetup,
} from '../../data/strategyLibrary';
import { formatCurrency, getTradeOutcome } from '../../utils/analytics';

interface SetupLibraryViewProps {
  library: StrategyLibrary;
  trades: Trade[];
  onUpdateLibrary: (updater: (prev: StrategyLibrary) => StrategyLibrary) => void;
  onResetLibrary: () => void;
}

export const SetupLibraryView: React.FC<SetupLibraryViewProps> = ({
  library,
  trades,
  onUpdateLibrary,
  onResetLibrary,
}) => {
  const [search, setSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [expandedStrategies, setExpandedStrategies] = useState<Set<string>>(
    () => new Set(library.mainStrategies.map((m) => m.id)),
  );
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    () => new Set(library.setupCategories.slice(0, 4).map((c) => c.id)),
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Strategy / Category Modal
  const [strategyModal, setStrategyModal] = useState<{
    mode: 'create_strategy' | 'edit_strategy' | 'create_category' | 'edit_category';
    id?: string;
    parentStrategyId?: string;
    name: string;
    description: string;
  } | null>(null);

  // Setup Create / Edit Modal (supports multi-strategy linking without duplicate records)
  const [setupModal, setSetupModal] = useState<{
    editingId?: string;
    name: string;
    description: string;
    categoryIds: string[];
    checklist: string[];
    newRule: string;
    variants: { id?: string; name: string; isCustom?: boolean }[];
    newVariant: string;
    isFavorite: boolean;
    isCustom: boolean;
  } | null>(null);

  // Live trade stats indexed by setupId/name and mainStrategyId
  const setupStatsMap = useMemo(() => {
    const bySetup = new Map<
      string,
      { count: number; wins: number; losses: number; netPnl: number }
    >();
    const byStrategy = new Map<
      string,
      { count: number; wins: number; losses: number; netPnl: number }
    >();

    for (const t of trades) {
      const outcome = getTradeOutcome(t);
      const isWin = outcome === 'Win' ? 1 : 0;
      const isLoss = outcome === 'Loss' ? 1 : 0;

      const sKey = t.setupId || t.setup.toLowerCase();
      const sPrev = bySetup.get(sKey) ?? { count: 0, wins: 0, losses: 0, netPnl: 0 };
      bySetup.set(sKey, {
        count: sPrev.count + 1,
        wins: sPrev.wins + isWin,
        losses: sPrev.losses + isLoss,
        netPnl: sPrev.netPnl + t.netPnl,
      });

      if (t.mainStrategyId) {
        const mPrev = byStrategy.get(t.mainStrategyId) ?? {
          count: 0,
          wins: 0,
          losses: 0,
          netPnl: 0,
        };
        byStrategy.set(t.mainStrategyId, {
          count: mPrev.count + 1,
          wins: mPrev.wins + isWin,
          losses: mPrev.losses + isLoss,
          netPnl: mPrev.netPnl + t.netPnl,
        });
      }
    }

    return { bySetup, byStrategy };
  }, [trades]);

  const getStatsForSetup = (setup: StrategySetup) => {
    return (
      setupStatsMap.bySetup.get(setup.id) ??
      setupStatsMap.bySetup.get(setup.name.toLowerCase()) ?? {
        count: 0,
        wins: 0,
        losses: 0,
        netPnl: 0,
      }
    );
  };

  const toggleStrategyExpand = (id: string) => {
    setExpandedStrategies((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCategoryExpand = (id: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleFavorite = (setupId: string) => {
    onUpdateLibrary((prev) => ({
      ...prev,
      setups: prev.setups.map((s) =>
        s.id === setupId ? { ...s, isFavorite: !s.isFavorite } : s,
      ),
    }));
  };

  const openCreateSetup = (defaultCategoryId?: string) => {
    setSetupModal({
      name: '',
      description: '',
      categoryIds: defaultCategoryId
        ? [defaultCategoryId]
        : library.setupCategories[0]
        ? [library.setupCategories[0].id]
        : [],
      checklist: [],
      newRule: '',
      variants: [],
      newVariant: '',
      isFavorite: false,
      isCustom: true,
    });
  };

  const openEditSetup = (setup: StrategySetup) => {
    const existingVars = getVariantsForSetup(library, setup.id);
    setSetupModal({
      editingId: setup.id,
      name: setup.name,
      description: setup.description ?? '',
      categoryIds: [...setup.categoryIds],
      checklist: [...(setup.checklist ?? [])],
      newRule: '',
      variants: existingVars.map((v) => ({
        id: v.id,
        name: v.name,
        isCustom: v.isCustom,
      })),
      newVariant: '',
      isFavorite: Boolean(setup.isFavorite),
      isCustom: Boolean(setup.isCustom),
    });
  };

  const handleSaveSetupModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupModal || !setupModal.name.trim() || setupModal.categoryIds.length === 0) {
      return;
    }

    const setupId = setupModal.editingId ?? `setup-custom-${Date.now()}`;
    const cleanName = setupModal.name.trim();

    onUpdateLibrary((prev) => {
      const nextSetups = setupModal.editingId
        ? prev.setups.map((s) =>
            s.id === setupId
              ? {
                  ...s,
                  name: cleanName,
                  description: setupModal.description.trim() || undefined,
                  categoryIds: setupModal.categoryIds,
                  checklist: setupModal.checklist,
                  isFavorite: setupModal.isFavorite,
                }
              : s,
          )
        : [
            ...prev.setups,
            {
              id: setupId,
              name: cleanName,
              description: setupModal.description.trim() || undefined,
              categoryIds: setupModal.categoryIds,
              checklist: setupModal.checklist,
              isFavorite: setupModal.isFavorite,
              isCustom: true,
            },
          ];

      const keptVariants = prev.setupVariants.filter((v) => v.setupId !== setupId);
      const updatedVariants = setupModal.variants.map((v, idx) => ({
        id: v.id ?? `var-custom-${Date.now()}-${idx}`,
        setupId,
        name: v.name,
        isCustom: v.isCustom ?? true,
      }));

      return {
        ...prev,
        setups: nextSetups,
        setupVariants: [...keptVariants, ...updatedVariants],
      };
    });

    setExpandedCategories((prev) => {
      const next = new Set(prev);
      setupModal.categoryIds.forEach((cid) => next.add(cid));
      return next;
    });
    setSetupModal(null);
  };

  const handleSaveStrategyModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!strategyModal || !strategyModal.name.trim()) return;
    const clean = strategyModal.name.trim();
    const desc = strategyModal.description.trim() || undefined;

    if (strategyModal.mode === 'create_strategy') {
      const newStratId = `strat-custom-${Date.now()}`;
      const defaultCatId = `cat-custom-${Date.now()}`;
      onUpdateLibrary((prev) => ({
        ...prev,
        mainStrategies: [
          ...prev.mainStrategies,
          { id: newStratId, name: clean, description: desc, isCustom: true },
        ],
        setupCategories: [
          ...prev.setupCategories,
          {
            id: defaultCatId,
            mainStrategyId: newStratId,
            name: 'Core Setups',
            isCustom: true,
          },
        ],
      }));
      setExpandedStrategies((prev) => new Set(prev).add(newStratId));
      setExpandedCategories((prev) => new Set(prev).add(defaultCatId));
    } else if (strategyModal.mode === 'edit_strategy' && strategyModal.id) {
      onUpdateLibrary((prev) => ({
        ...prev,
        mainStrategies: prev.mainStrategies.map((m) =>
          m.id === strategyModal.id ? { ...m, name: clean, description: desc } : m,
        ),
      }));
    } else if (
      strategyModal.mode === 'create_category' &&
      strategyModal.parentStrategyId
    ) {
      const newCatId = `cat-custom-${Date.now()}`;
      onUpdateLibrary((prev) => ({
        ...prev,
        setupCategories: [
          ...prev.setupCategories,
          {
            id: newCatId,
            mainStrategyId: strategyModal.parentStrategyId!,
            name: clean,
            description: desc,
            isCustom: true,
          },
        ],
      }));
      setExpandedStrategies((prev) =>
        new Set(prev).add(strategyModal.parentStrategyId!),
      );
      setExpandedCategories((prev) => new Set(prev).add(newCatId));
    } else if (strategyModal.mode === 'edit_category' && strategyModal.id) {
      onUpdateLibrary((prev) => ({
        ...prev,
        setupCategories: prev.setupCategories.map((c) =>
          c.id === strategyModal.id ? { ...c, name: clean, description: desc } : c,
        ),
      }));
    }

    setStrategyModal(null);
  };

  const handleDeleteSetup = (setupId: string) => {
    onUpdateLibrary((prev) => ({
      ...prev,
      setups: prev.setups.filter((s) => s.id !== setupId),
      setupVariants: prev.setupVariants.filter((v) => v.setupId !== setupId),
    }));
    setConfirmDeleteId(null);
  };

  const handleDeleteCategory = (catId: string) => {
    onUpdateLibrary((prev) => ({
      ...prev,
      setupCategories: prev.setupCategories.filter((c) => c.id !== catId),
      setups: prev.setups.map((s) => ({
        ...s,
        categoryIds: s.categoryIds.filter((cid) => cid !== catId),
      })),
    }));
    setConfirmDeleteId(null);
  };

  const handleDeleteStrategy = (stratId: string) => {
    const catIds = new Set(
      library.setupCategories
        .filter((c) => c.mainStrategyId === stratId)
        .map((c) => c.id),
    );
    onUpdateLibrary((prev) => ({
      ...prev,
      mainStrategies: prev.mainStrategies.filter((m) => m.id !== stratId),
      setupCategories: prev.setupCategories.filter((c) => c.mainStrategyId !== stratId),
      setups: prev.setups.map((s) => ({
        ...s,
        categoryIds: s.categoryIds.filter((cid) => !catIds.has(cid)),
      })),
    }));
    setConfirmDeleteId(null);
  };

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-lg border border-[#242D3D] bg-[#11161F] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#F1F5F9] font-display">
              Hierarchical Strategy & Setup Library
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1 max-w-2xl">
              Manage your normalized 4-level playbook taxonomy ({library.mainStrategies.length} strategies ·{' '}
              {library.setupCategories.length} categories · {library.setups.length} setups ·{' '}
              {library.setupVariants.length} variants). Assign shared setups across multiple strategies without duplicating records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setStrategyModal({
                  mode: 'create_strategy',
                  name: '',
                  description: '',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#242D3D] bg-[#171D28] hover:bg-[#1E293B] text-xs font-medium text-[#F1F5F9] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>New Main Strategy</span>
            </button>

            <button
              type="button"
              onClick={() => openCreateSetup()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Custom Setup</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="pt-3 border-t border-[#1E2634] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search strategies, categories, setups, or variants..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>

            <button
              type="button"
              onClick={() => setFavoritesOnly((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                favoritesOnly
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]'
                  : 'bg-[#0A0D12] border-[#242D3D] text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-[#F59E0B]' : ''}`}
              />
              <span>Favorites Only</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setExpandedStrategies(new Set(library.mainStrategies.map((m) => m.id)));
                setExpandedCategories(new Set(library.setupCategories.map((c) => c.id)));
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={() => {
                setExpandedCategories(new Set());
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Collapse Categories
            </button>
            {confirmReset ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetLibrary();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold rounded bg-[#EF4444] text-white cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 text-xs rounded bg-[#1E293B] text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restore Defaults</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Expandable Hierarchical Strategy Tree */}
      <section className="space-y-4">
        {library.mainStrategies.map((strat: MainStrategy) => {
          const categories = library.setupCategories.filter(
            (c) => c.mainStrategyId === strat.id,
          );
          const stratExpanded = expandedStrategies.has(strat.id) || Boolean(q) || favoritesOnly;
          const stratStats = setupStatsMap.byStrategy.get(strat.id) ?? {
            count: 0,
            wins: 0,
            netPnl: 0,
          };

          const matchingCats = categories.filter((cat) => {
            const catSetups = library.setups.filter((s) =>
              s.categoryIds.includes(cat.id),
            );
            const hasMatchingSetup = catSetups.some((s) => {
              if (favoritesOnly && !s.isFavorite) return false;
              if (!q) return true;
              const vars = getVariantsForSetup(library, s.id);
              return (
                s.name.toLowerCase().includes(q) ||
                (s.description?.toLowerCase().includes(q) ?? false) ||
                vars.some((v) => v.name.toLowerCase().includes(q))
              );
            });
            if (favoritesOnly) return hasMatchingSetup;
            if (!q) return true;
            return (
              strat.name.toLowerCase().includes(q) ||
              cat.name.toLowerCase().includes(q) ||
              hasMatchingSetup
            );
          });

          if ((q || favoritesOnly) && matchingCats.length === 0 && !strat.name.toLowerCase().includes(q)) {
            return null;
          }

          return (
            <article
              key={strat.id}
              className="rounded-lg border border-[#242D3D] bg-[#11161F] overflow-hidden"
            >
              {/* Level 1 Header */}
              <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#151B26] border-b border-[#242D3D]">
                <button
                  type="button"
                  onClick={() => toggleStrategyExpand(strat.id)}
                  className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                >
                  {stratExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  )}
                  <Layers className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-[#F1F5F9] font-display">
                        {strat.name}
                      </span>
                      {strat.isCustom && (
                        <span className="text-[11px] font-mono text-[#3B82F6]">
                          · Custom
                        </span>
                      )}
                      <span className="text-xs text-[#64748B] font-mono">
                        · {categories.length} categories
                      </span>
                    </div>
                    {strat.description && (
                      <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                        {strat.description}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right font-mono text-xs tabular-nums">
                    <span className="text-[#94A3B8]">{stratStats.count} trades</span>
                    {stratStats.count > 0 && (
                      <>
                        <span className="text-[#475569] mx-1.5">·</span>
                        <span
                          className={
                            stratStats.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }
                        >
                          {formatCurrency(stratStats.netPnl, true)}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setStrategyModal({
                          mode: 'create_category',
                          parentStrategyId: strat.id,
                          name: '',
                          description: '',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] hover:text-white cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Category</span>
                    </button>

                    {strat.isCustom && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setStrategyModal({
                              mode: 'edit_strategy',
                              id: strat.id,
                              name: strat.name,
                              description: strat.description ?? '',
                            })
                          }
                          aria-label={`Edit ${strat.name}`}
                          className="p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === strat.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteStrategy(strat.id)}
                            className="px-2 py-1 text-xs rounded bg-[#EF4444] text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(strat.id)}
                            aria-label={`Delete ${strat.name}`}
                            className="p-1.5 text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Level 2 Categories */}
              {stratExpanded && (
                <div className="divide-y divide-[#1E2634]">
                  {matchingCats.length === 0 ? (
                    <div className="px-6 py-4 text-xs text-[#64748B]">
                      No setup categories in this strategy yet.
                    </div>
                  ) : (
                    matchingCats.map((cat: SetupCategory) => {
                      const catExpanded =
                        expandedCategories.has(cat.id) || Boolean(q) || favoritesOnly;
                      const catSetups = library.setups
                        .filter((s) => s.categoryIds.includes(cat.id))
                        .filter((s) => {
                          if (favoritesOnly && !s.isFavorite) return false;
                          if (!q) return true;
                          const vars = getVariantsForSetup(library, s.id);
                          return (
                            s.name.toLowerCase().includes(q) ||
                            cat.name.toLowerCase().includes(q) ||
                            strat.name.toLowerCase().includes(q) ||
                            (s.description?.toLowerCase().includes(q) ?? false) ||
                            vars.some((v) => v.name.toLowerCase().includes(q))
                          );
                        });

                      return (
                        <div key={cat.id} className="bg-[#0F141C]">
                          <div className="px-6 py-3 flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => toggleCategoryExpand(cat.id)}
                              className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                            >
                              {catExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                              )}
                              <div>
                                <span className="text-sm font-semibold text-[#E2E8F0]">
                                  {cat.name}
                                </span>
                                <span className="text-xs font-mono text-[#64748B] ml-2">
                                  ({catSetups.length} setups)
                                </span>
                                {cat.description && (
                                  <span className="hidden md:inline text-xs text-[#64748B] ml-2">
                                    · {cat.description}
                                  </span>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openCreateSetup(cat.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[#242D3D] bg-[#11161F] text-[#CBD5E1] hover:text-white cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Setup</span>
                              </button>
                              {cat.isCustom && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStrategyModal({
                                        mode: 'edit_category',
                                        id: cat.id,
                                        name: cat.name,
                                        description: cat.description ?? '',
                                      })
                                    }
                                    className="p-1 text-[#94A3B8] hover:text-white cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {confirmDeleteId === cat.id ? (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCategory(cat.id)}
                                      className="px-2 py-0.5 text-xs rounded bg-[#EF4444] text-white cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(cat.id)}
                                      className="p-1 text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          {/* Level 3 Setups + Level 4 Variants */}
                          {catExpanded && (
                            <div className="px-6 pb-4 pt-1 space-y-2.5">
                              {catSetups.length === 0 ? (
                                <div className="text-xs text-[#64748B] pl-6">
                                  No setups match current filter in this category.
                                </div>
                              ) : (
                                catSetups.map((setup) => {
                                  const variants = getVariantsForSetup(library, setup.id);
                                  const linkedStrategies = getStrategiesForSetup(
                                    library,
                                    setup,
                                  );
                                  const stats = getStatsForSetup(setup);
                                  const decisive = stats.wins + stats.losses;
                                  const winRate =
                                    decisive > 0
                                      ? (stats.wins / decisive) * 100
                                      : 0;

                                  return (
                                    <div
                                      key={setup.id}
                                      className="ml-4 p-4 rounded-lg border border-[#242D3D] bg-[#11161F] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                    >
                                      <div className="min-w-0 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => toggleFavorite(setup.id)}
                                            title={
                                              setup.isFavorite
                                                ? 'Remove Favorite'
                                                : 'Add to Favorites'
                                            }
                                            className="cursor-pointer"
                                          >
                                            <Star
                                              className={`w-4 h-4 ${
                                                setup.isFavorite
                                                  ? 'text-[#F59E0B] fill-[#F59E0B]'
                                                  : 'text-[#64748B] hover:text-[#F59E0B]'
                                              }`}
                                            />
                                          </button>
                                          <span className="text-sm font-semibold text-[#F1F5F9]">
                                            {setup.name}
                                          </span>
                                          {setup.isCustom && (
                                            <span className="text-[11px] font-mono text-[#3B82F6]">
                                              Custom
                                            </span>
                                          )}
                                          {linkedStrategies.length > 1 && (
                                            <span className="text-[11px] font-mono text-[#94A3B8]">
                                              · Linked:{' '}
                                              {linkedStrategies.map((m) => m.name).join(' / ')}
                                            </span>
                                          )}
                                        </div>

                                        {setup.description && (
                                          <p className="text-xs text-[#94A3B8]">
                                            {setup.description}
                                          </p>
                                        )}

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                                          <span>
                                            Variants:{' '}
                                            <span className="text-[#CBD5E1]">
                                              {variants.length > 0
                                                ? variants.map((v) => v.name).join(' · ')
                                                : 'Standard only'}
                                            </span>
                                          </span>
                                          {setup.checklist && setup.checklist.length > 0 && (
                                            <span className="font-mono">
                                              · {setup.checklist.length} checklist rules
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between lg:justify-end gap-5 shrink-0">
                                        <div className="text-right font-mono text-xs tabular-nums">
                                          <div className="text-[#CBD5E1]">
                                            {stats.count} trades · {winRate.toFixed(0)}% WR
                                          </div>
                                          <div
                                            className={
                                              stats.netPnl >= 0
                                                ? 'text-[#10B981]'
                                                : 'text-[#EF4444]'
                                            }
                                          >
                                            {formatCurrency(stats.netPnl, true)}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => openEditSetup(setup)}
                                            aria-label={`Edit setup ${setup.name}`}
                                            className="px-2.5 py-1.5 text-xs rounded border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] hover:text-white cursor-pointer"
                                          >
                                            Edit
                                          </button>
                                          {setup.isCustom && (
                                            confirmDeleteId === setup.id ? (
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteSetup(setup.id)}
                                                className="px-2.5 py-1.5 text-xs font-semibold rounded bg-[#EF4444] text-white cursor-pointer"
                                              >
                                                Delete
                                              </button>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteId(setup.id)}
                                                aria-label={`Delete setup ${setup.name}`}
                                                className="p-1.5 text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                                              >
                                                <Trash2 className="w-4 h-4" />
                                              </button>
                                            )
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* Main Strategy / Category Modal */}
      {strategyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#242D3D] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F1F5F9] font-display">
                {strategyModal.mode === 'create_strategy'
                  ? 'New Main Strategy (Level 1)'
                  : strategyModal.mode === 'edit_strategy'
                  ? 'Edit Main Strategy'
                  : strategyModal.mode === 'create_category'
                  ? 'New Setup Category (Level 2)'
                  : 'Edit Setup Category'}
              </h3>
              <button
                type="button"
                onClick={() => setStrategyModal(null)}
                className="text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStrategyModal} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={strategyModal.name}
                  onChange={(e) =>
                    setStrategyModal({ ...strategyModal, name: e.target.value })
                  }
                  placeholder="Enter name..."
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={strategyModal.description}
                  onChange={(e) =>
                    setStrategyModal({
                      ...strategyModal,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStrategyModal(null)}
                  className="px-4 py-2 text-xs rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Setup Create / Edit Modal (Multi-Strategy Category Linking + Variants + Checklist) */}
      {setupModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-xl border border-[#242D3D] bg-[#11161F] shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-[#242D3D] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F1F5F9] font-display">
                {setupModal.editingId ? 'Edit Setup & Multi-Strategy Links' : 'Create Custom Setup'}
              </h3>
              <button
                type="button"
                onClick={() => setSetupModal(null)}
                className="text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSetupModal}
              className="p-6 space-y-5 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Canonical Setup Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupModal.name}
                    onChange={(e) =>
                      setSetupModal({ ...setupModal, name: e.target.value })
                    }
                    placeholder="e.g. Liquidity Sweep + 5m CISD"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#242D3D] bg-[#0A0D12] text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setupModal.isFavorite}
                    onChange={(e) =>
                      setSetupModal({
                        ...setupModal,
                        isFavorite: e.target.checked,
                      })
                    }
                    className="accent-[#F59E0B] w-4 h-4 rounded"
                  />
                  <span>Favorite Setup</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Playbook Description
                </label>
                <textarea
                  rows={2}
                  value={setupModal.description}
                  onChange={(e) =>
                    setSetupModal({ ...setupModal, description: e.target.value })
                  }
                  placeholder="Entry trigger, invalidation, and target rules..."
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                />
              </div>

              {/* Multi-Strategy Category Assignment (Zero Duplicate Records) */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  Categorize Under Strategies & Categories (check multiple without duplicating setup)
                </label>
                <div className="max-h-44 overflow-y-auto rounded-lg border border-[#242D3D] bg-[#0A0D12] p-3 space-y-3">
                  {library.mainStrategies.map((strat) => {
                    const cats = library.setupCategories.filter(
                      (c) => c.mainStrategyId === strat.id,
                    );
                    if (cats.length === 0) return null;
                    return (
                      <div key={strat.id} className="space-y-1.5">
                        <div className="text-xs font-semibold text-[#CBD5E1]">
                          {strat.name}
                        </div>
                        <div className="flex flex-wrap gap-2 pl-2">
                          {cats.map((c) => {
                            const checked = setupModal.categoryIds.includes(c.id);
                            return (
                              <label
                                key={c.id}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border cursor-pointer ${
                                  checked
                                    ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-[#F1F5F9]'
                                    : 'bg-[#11161F] border-[#242D3D] text-[#94A3B8]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const nextIds = checked
                                      ? setupModal.categoryIds.filter((id) => id !== c.id)
                                      : [...setupModal.categoryIds, c.id];
                                    setSetupModal({
                                      ...setupModal,
                                      categoryIds: nextIds,
                                    });
                                  }}
                                  className="accent-[#3B82F6]"
                                />
                                <span>{c.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {setupModal.categoryIds.length === 0 && (
                  <p className="text-xs text-[#EF4444]">
                    Select at least one category.
                  </p>
                )}
              </div>

              {/* Level 4 Setup Variants Editor */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  Level 4 · Setup Variants ({setupModal.variants.length})
                </label>
                <div className="space-y-1.5">
                  {setupModal.variants.map((v, idx) => (
                    <div
                      key={v.id ?? idx}
                      className="flex items-center justify-between px-3 py-1.5 rounded bg-[#0A0D12] border border-[#242D3D] text-xs text-[#F1F5F9]"
                    >
                      <span>{v.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSetupModal({
                            ...setupModal,
                            variants: setupModal.variants.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={setupModal.newVariant}
                    onChange={(e) =>
                      setSetupModal({ ...setupModal, newVariant: e.target.value })
                    }
                    placeholder="Add variant (e.g. M5 Entry + HTF Sweep)..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const vName = setupModal.newVariant.trim();
                      if (!vName) return;
                      setSetupModal({
                        ...setupModal,
                        variants: [
                          ...setupModal.variants,
                          { name: vName, isCustom: true },
                        ],
                        newVariant: '',
                      });
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#171D28] text-[#CBD5E1] hover:text-white cursor-pointer"
                  >
                    Add Variant
                  </button>
                </div>
              </div>

              {/* Checklist Rules Editor */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  Default Setup Checklist Rules ({setupModal.checklist.length})
                </label>
                <div className="space-y-1.5">
                  {setupModal.checklist.map((rule, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-1.5 rounded bg-[#0A0D12] border border-[#242D3D] text-xs text-[#CBD5E1]"
                    >
                      <span>{rule}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSetupModal({
                            ...setupModal,
                            checklist: setupModal.checklist.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={setupModal.newRule}
                    onChange={(e) =>
                      setSetupModal({ ...setupModal, newRule: e.target.value })
                    }
                    placeholder="Add checklist rule..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const rule = setupModal.newRule.trim();
                      if (!rule) return;
                      setSetupModal({
                        ...setupModal,
                        checklist: [...setupModal.checklist, rule],
                        newRule: '',
                      });
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#242D3D] bg-[#171D28] text-[#CBD5E1] hover:text-white cursor-pointer"
                  >
                    Add Rule
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#242D3D] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSetupModal(null)}
                  className="px-4 py-2 text-sm rounded-lg border border-[#242D3D] bg-[#0A0D12] text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!setupModal.name.trim() || setupModal.categoryIds.length === 0}
                  className="px-5 py-2 text-sm font-medium rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white cursor-pointer"
                >
                  Save Setup
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export { DEFAULT_STRATEGY_LIBRARY };
