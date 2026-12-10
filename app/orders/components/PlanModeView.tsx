'use client';

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useLayoutEffect,
  useRef,
} from 'react';
import {
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  Trash2,
  Plus,
  AlertTriangle,
  Save,
  RotateCcw,
  Search,
  CheckCircle2,
  Calendar,
  Layers,
  CheckSquare,
  Square,
  X,
  SplitSquareHorizontal,
  ArrowRight,
  Minimize2,
  Maximize2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ordersApi } from '@/lib/api/endpoints/ordersApi';
import {
  Order,
  PriorityPlanEntry,
  PriorityLimits,
  PlanConflictDetails,
} from '../types';
import {
  readPriorityDraft,
  writePriorityDraft,
  clearPriorityDraft,
  PriorityDraft,
} from '../priorityDraftCache';

const ELIGIBLE_STATUSES = new Set(['Order Created', 'Approved for Production']);
type StatusFilter = 'all' | 'Order Created' | 'Approved for Production';

interface PlanModeViewProps {
  userId: string;
  orders: Order[];
  initialDate: string;
  onPlanSaved: () => void;
  onExitPlanMode?: () => void;
}

/**
 * FLIP (First, Last, Invert, Play) hook for smooth card displacement animations
 * when list items reorder, insert, or remove.
 */
function useFlipList<T extends string>(
  keys: T[],
  highlightedKey: T | null,
  durationMs = 260
) {
 const itemRefs = useRef<Map<T, HTMLElement>>(new Map());
      const prevRectsRef = useRef<Map<T, DOMRect>>(new Map());

  const setItemRef = useCallback((key: T) => (el: HTMLElement | null) => {
    if (el) {
      itemRefs.current.set(key, el);
    } else {
      itemRefs.current.delete(key);
    }
  }, []);

  const capturePositions = useCallback(() => {
    const rects = new Map<T, DOMRect>();
    itemRefs.current.forEach((el, key) => {
      rects.set(key, el.getBoundingClientRect());
    });
    prevRectsRef.current = rects;
  }, []);

  useLayoutEffect(() => {
    const prevRects = prevRectsRef.current;
    if (!prevRects.size) return;

    const cleanups: Array<() => void> = [];

    keys.forEach((key) => {
      const el = itemRefs.current.get(key);
      const prevRect = prevRects.get(key);
      if (!el || !prevRect) return;

      const nextRect = el.getBoundingClientRect();
      const deltaY = prevRect.top - nextRect.top;

      if (Math.abs(deltaY) > 1) {
        el.style.transition = 'none';
        el.style.transform = `translateY(${deltaY}px)`;
        el.style.willChange = 'transform';

        const raf = requestAnimationFrame(() => {
          el.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          el.style.transform = 'translateY(0)';
        });

        const onEnd = () => {
          el.style.transition = '';
          el.style.transform = '';
          el.style.willChange = '';
        };

        el.addEventListener('transitionend', onEnd, { once: true });
        cleanups.push(() => {
          cancelAnimationFrame(raf);
          el.removeEventListener('transitionend', onEnd);
        });
      }
    });

    prevRectsRef.current = new Map();
    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [keys, durationMs]);

  return {
    setItemRef,
    capturePositions,
    highlightedKey,
  };
}

export const PlanModeView: React.FC<PlanModeViewProps> = ({
  userId,
  orders,
  initialDate,
  onPlanSaved,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [entries, setEntries] = useState<PriorityPlanEntry[]>([]);
  const [serverVersion, setServerVersion] = useState<number>(0);
  const [isReadOnly, setIsReadOnly] = useState<boolean>(false);
  const [limits, setLimits] = useState<PriorityLimits | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  // Single search + filter state & selection order queue
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedOrderQueue, setSelectedOrderQueue] = useState<string[]>([]);
  const [compactRows, setCompactRows] = useState<boolean>(true);

  // 2-Day Plan Breakpoint: index in `entries` *after* which Day 2 begins (null = none)
  const [dayBreakpointIndex, setDayBreakpointIndex] = useState<number | null>(null);

  const [recentlyMovedDeo, setRecentlyMovedDeo] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PriorityDraft | null>(null);
  const [conflict, setConflict] = useState<PlanConflictDetails | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const sequenceScrollRef = useRef<HTMLDivElement | null>(null);

  const entryKeys = useMemo(() => entries.map((e) => e.deoNo), [entries]);
  const { setItemRef, capturePositions } = useFlipList(
    entryKeys,
    recentlyMovedDeo,
    260
  );

  useEffect(() => {
    if (!recentlyMovedDeo) return;
    const timer = setTimeout(() => setRecentlyMovedDeo(null), 650);
    return () => clearTimeout(timer);
  }, [recentlyMovedDeo]);

  const orderByDeo = useMemo(() => {
    const map = new Map<string, Order>();
    for (const o of orders) {
      map.set(o.deoNo, o);
    }
    return map;
  }, [orders]);

  const eligibleOrdersToAdd = useMemo(() => {
    const plannedSet = new Set((entries ?? []).map((e) => e.deoNo));
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (!o.status || !ELIGIBLE_STATUSES.has(o.status)) return false;
      if (plannedSet.has(o.deoNo)) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.deoNo.toLowerCase().includes(q) ||
        (o.client ?? '').toLowerCase().includes(q) ||
        (o.products ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, entries, searchQuery, statusFilter]);

  const selectedSet = useMemo(
    () => new Set(selectedOrderQueue),
    [selectedOrderQueue]
  );

  useEffect(() => {
    const availableSet = new Set(eligibleOrdersToAdd.map((o) => o.deoNo));
    setSelectedOrderQueue((prev) => {
      const next = prev.filter((deo) => availableSet.has(deo));
      return next.length === prev.length ? prev : next;
    });
  }, [eligibleOrdersToAdd]);

  useEffect(() => {
    if (dayBreakpointIndex === null) return;
    if (entries.length < 2) {
      setDayBreakpointIndex(null);
      return;
    }
    if (dayBreakpointIndex >= entries.length) {
      setDayBreakpointIndex(entries.length - 1);
    }
  }, [entries.length, dayBreakpointIndex]);

  const loadPlanForDate = useCallback(
    async (date: string) => {
      setIsLoading(true);
      setLoadError(null);
      setConflict(null);
      setSelectedOrderQueue([]);
      setDayBreakpointIndex(null);
      try {
        const res = await ordersApi.getEditablePlan(date);
        setEntries(Array.isArray(res?.entries) ? res.entries : []);
        setServerVersion(res.version);
        setIsReadOnly(res.isReadOnly);
        setLimits(res.limits);
        setIsDirty(false);

        const cached = readPriorityDraft(userId, date);
        setPendingDraft(cached ?? null);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to load priority plan';
        setLoadError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    void loadPlanForDate(selectedDate);
  }, [selectedDate, loadPlanForDate]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const updateEntriesWithCache = useCallback(
    (nextEntries: PriorityPlanEntry[], animate = true) => {
      if (animate) {
        capturePositions();
      }
      setEntries(nextEntries);
      setIsDirty(true);
      writePriorityDraft(
        userId,
        selectedDate,
        nextEntries.map((e) => e.deoNo),
        serverVersion
      );
    },
    [userId, selectedDate, serverVersion, capturePositions]
  );

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    capturePositions();
    const carriedSet = new Set(
      entries.filter((e) => e.isCarriedOver).map((e) => e.deoNo)
    );
    const restored: PriorityPlanEntry[] = pendingDraft.deoNos.map((deoNo) => ({
      deoNo,
      isCarriedOver: carriedSet.has(deoNo),
    }));
    setEntries(restored);
    setIsDirty(true);
    setPendingDraft(null);
  };

  const handleDiscardCachedDraft = () => {
    clearPriorityDraft(userId, selectedDate);
    setPendingDraft(null);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (isReadOnly) return;
    const target = index + direction;
    if (target < 0 || target >= entries.length) return;
    const next = [...entries];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setRecentlyMovedDeo(moved.deoNo);
    updateEntriesWithCache(next, true);
  };

  const handleMoveToExtreme = (index: number, edge: 'top' | 'bottom') => {
    if (isReadOnly) return;
    if (edge === 'top' && index === 0) return;
    if (edge === 'bottom' && index === entries.length - 1) return;
    const next = [...entries];
    const [moved] = next.splice(index, 1);
    if (edge === 'top') {
      next.unshift(moved);
    } else {
      next.push(moved);
    }
    setRecentlyMovedDeo(moved.deoNo);
    updateEntriesWithCache(next, true);
  };

  const handleRemove = (deoNo: string) => {
    if (isReadOnly) return;
    updateEntriesWithCache(
      entries.filter((e) => e.deoNo !== deoNo),
      true
    );
  };

  const handleClearAll = () => {
    if (isReadOnly || entries.length === 0) return;
    const previous = [...entries];
    const prevBreakpoint = dayBreakpointIndex;
    setDayBreakpointIndex(null);
    updateEntriesWithCache([], false);
    toast('Cleared all planned orders.', {
      action: {
        label: 'Undo',
        onClick: () => {
          setDayBreakpointIndex(prevBreakpoint);
          updateEntriesWithCache(previous, false);
        },
      },
    });
  };

  // Preserves exact selection order in `selectedOrderQueue`
  const toggleSelectDeo = (deoNo: string) => {
    setSelectedOrderQueue((prev) => {
      if (prev.includes(deoNo)) {
        return prev.filter((item) => item !== deoNo);
      }
      return [...prev, deoNo];
    });
  };

  const handleToggleSelectAllVisible = () => {
    const visibleDeos = eligibleOrdersToAdd.map((o) => o.deoNo);
    const allVisibleSelected =
      visibleDeos.length > 0 && visibleDeos.every((d) => selectedSet.has(d));

    if (allVisibleSelected) {
      const visibleSet = new Set(visibleDeos);
      setSelectedOrderQueue((prev) => prev.filter((d) => !visibleSet.has(d)));
    } else {
      setSelectedOrderQueue((prev) => {
        const existing = new Set(prev);
        const additions = visibleDeos.filter((d) => !existing.has(d));
        return [...prev, ...additions];
      });
    }
  };

  const handleAddSelectedInPriority = () => {
    if (isReadOnly || selectedOrderQueue.length === 0) return;
    const existingSet = new Set(entries.map((e) => e.deoNo));
    const orderedToAdd = selectedOrderQueue.filter((d) => !existingSet.has(d));

    if (limits) {
      const remaining = Math.max(0, limits.maxItems - entries.length);
      if (remaining === 0) {
        toast.error(`Maximum ${limits.maxItems} items allowed per plan.`);
        return;
      }
      if (orderedToAdd.length > remaining) {
        toast.warning(
          `Only ${remaining} slot${remaining === 1 ? '' : 's'} left. Added first ${remaining} in selected order.`
        );
        const sliced = orderedToAdd.slice(0, remaining);
        const newEntries = sliced.map((deoNo) => ({
          deoNo,
          isCarriedOver: false,
        }));
        setRecentlyMovedDeo(sliced[0] ?? null);
        updateEntriesWithCache([...entries, ...newEntries], true);
        setSelectedOrderQueue((prev) => prev.slice(remaining));
        return;
      }
    }

    const newEntries = orderedToAdd.map((deoNo) => ({
      deoNo,
      isCarriedOver: false,
    }));
    setRecentlyMovedDeo(orderedToAdd[0] ?? null);
    updateEntriesWithCache([...entries, ...newEntries], true);
    setSelectedOrderQueue([]);
    toast.success(
      `Added ${newEntries.length} order${newEntries.length === 1 ? '' : 's'} to Priority Sequence.`
    );
  };

  const handleToggleBreakpointAt = (afterIndex: number) => {
    if (isReadOnly) return;
    setDayBreakpointIndex((prev) => (prev === afterIndex ? null : afterIndex));
    setIsDirty(true);
  };

  const scrollSequenceTo = (pos: 'top' | 'bottom') => {
    const el = sequenceScrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: pos === 'top' ? 0 : el.scrollHeight,
      behavior: 'smooth',
    });
  };

  const getNextDateStr = (dateStr: string): string => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    return next.toISOString().slice(0, 10);
  };

  const handleSave = async (overrideVersion?: number) => {
    if (isReadOnly) return;
    setIsSaving(true);
    setConflict(null);
    try {
      const hasBreakpointSplit =
        dayBreakpointIndex !== null && dayBreakpointIndex < entries.length - 1;

      if (hasBreakpointSplit) {
        const day1Entries = entries.slice(0, dayBreakpointIndex + 1);
        const day2Entries = entries.slice(dayBreakpointIndex + 1);
        const nextDate = getNextDateStr(selectedDate);

        const res = await ordersApi.savePriorityPlan(selectedDate, {
          baseVersion: overrideVersion ?? serverVersion,
          deoNos: day1Entries.map((e) => e.deoNo),
        });

        const nextPlan = await ordersApi.getEditablePlan(nextDate);
        await ordersApi.savePriorityPlan(nextDate, {
          baseVersion: nextPlan.version,
          deoNos: day2Entries.map((e) => e.deoNo),
        });

        setEntries(day1Entries);
        setDayBreakpointIndex(null);
        setServerVersion(res.version);
        setIsDirty(false);
        clearPriorityDraft(userId, selectedDate);
        setPendingDraft(null);
        toast.success(
          `Saved ${day1Entries.length} orders to ${selectedDate} and ${day2Entries.length} orders to ${nextDate}.`
        );
        onPlanSaved();
      } else {
        const res = await ordersApi.savePriorityPlan(selectedDate, {
          baseVersion: overrideVersion ?? serverVersion,
          deoNos: entries.map((e) => e.deoNo),
        });
        setServerVersion(res.version);
        setIsDirty(false);
        clearPriorityDraft(userId, selectedDate);
        setPendingDraft(null);
        toast.success('Priority plan saved.');
        onPlanSaved();
      }
    } catch (err: unknown) {
      const apiErr = err as {
        status?: number;
        data?: PlanConflictDetails;
        message?: string;
      };
      if (apiErr?.status === 409 && apiErr.data) {
        setConflict(apiErr.data);
      } else {
        toast.error(apiErr?.message || 'Failed to save priority plan.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    clearPriorityDraft(userId, selectedDate);
    setPendingDraft(null);
    setSelectedOrderQueue([]);
    setDayBreakpointIndex(null);
    void loadPlanForDate(selectedDate);
  };

  const handleOverwrite = async () => {
    const latest = await ordersApi.getEditablePlan(selectedDate);
    setServerVersion(latest.version);
    await handleSave(latest.version);
  };

  const capacityPercent = limits?.maxItems
    ? Math.min(100, Math.round((entries.length / limits.maxItems) * 100))
    : null;

  const allVisibleSelected =
    eligibleOrdersToAdd.length > 0 &&
    eligibleOrdersToAdd.every((o) => selectedSet.has(o.deoNo));

  const day1Count =
    dayBreakpointIndex !== null ? dayBreakpointIndex + 1 : entries.length;
  const day2Count =
    dayBreakpointIndex !== null
      ? Math.max(0, entries.length - (dayBreakpointIndex + 1))
      : 0;

  return (
    <div className="space-y-3 max-w-6xl mx-auto">
      <style jsx global>{`
        @keyframes priorityCardPulse {
          0% {
            box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.5);
            background-color: rgba(238, 242, 255, 0.85);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(79, 70, 229, 0);
            background-color: transparent;
          }
        }
        .priority-card-highlight {
          animation: priorityCardPulse 650ms ease-out;
        }
      `}</style>

      <Card className="rounded-2xl shadow-md border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Compact Title Header */}
        <CardHeader className="px-4 py-3 sm:px-5 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 shrink-0" />
            <h2 className="text-base font-bold tracking-tight">Priority Plan</h2>
            {dayBreakpointIndex !== null && (
              <Badge className="bg-white/20 text-white border-white/25 text-[11px] font-medium">
                2-Day ({day1Count} / {day2Count})
              </Badge>
            )}
            {isReadOnly && (
              <Badge className="bg-amber-200 text-amber-950 text-[11px] font-semibold border-0">
                Read-Only
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-xs rounded-lg bg-white/15 hover:bg-white/25 text-white border-0"
              onClick={() => setCompactRows((c) => !c)}
              title="Toggle row density"
            >
              {compactRows ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5 mr-1" /> Spacious
                </>
              ) : (
                <>
                  <Minimize2 className="w-3.5 h-3.5 mr-1" /> Compact
                </>
              )}
            </Button>

            <Badge
              variant="outline"
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                isReadOnly
                  ? 'border-amber-200/80 bg-amber-100/90 text-amber-950'
                  : isDirty
                    ? 'border-sky-200/80 bg-sky-100/90 text-sky-950'
                    : 'border-emerald-200/80 bg-emerald-100/90 text-emerald-950'
              }`}
            >
              {isReadOnly ? 'Read-Only' : isDirty ? 'Unsaved' : 'Synced'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-3.5">
          {pendingDraft && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-950 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  Draft found from{' '}
                  <strong>{new Date(pendingDraft.updatedAt).toLocaleTimeString()}</strong>.
                  {pendingDraft.baseVersion !== serverVersion &&
                    ' Newer version exists on server.'}
                </span>
              </div>
              <div className="flex gap-2">
                <Button size="sm" className="h-7 text-xs rounded-lg" onClick={handleRestoreDraft}>
                  Restore
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs rounded-lg"
                  onClick={handleDiscardCachedDraft}
                >
                  Discard
                </Button>
              </div>
            </div>
          )}

          {conflict && (
            <div className="p-3 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm text-red-950 dark:text-red-200">
                Conflict: {conflict.updatedBy?.name || 'Another user'} saved v
                {conflict.currentVersion}.
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs rounded-lg"
                  onClick={handleDiscard}
                >
                  Reload
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-7 text-xs rounded-lg"
                  onClick={handleOverwrite}
                >
                  Overwrite
                </Button>
              </div>
            </div>
          )}

          {loadError && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs">
              Could not load plan ({loadError}). Showing local state.
            </div>
          )}

          {/* Two-Column Bounded Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Single Search + Filter Eligible Orders */}
            {!isReadOnly && (
              <div className="lg:col-span-5 flex flex-col border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-950/40 overflow-hidden">
                <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Eligible Orders ({eligibleOrdersToAdd.length})
                    </span>

                    {eligibleOrdersToAdd.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleSelectAllVisible}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {allVisibleSelected ? (
                          <>
                            <CheckSquare className="w-3.5 h-3.5" /> Deselect all
                          </>
                        ) : (
                          <>
                            <Square className="w-3.5 h-3.5" /> Select all
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Always-visible Single Search + Filter Bar */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                    <input
                      type="text"
                      aria-label="Search eligible orders"
                      placeholder="Search DEO, client, product..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-7 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          'all',
                          'Order Created',
                          'Approved for Production',
                        ] as StatusFilter[]
                      ).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setStatusFilter(status)}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition ${
                            statusFilter === status
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {status === 'all'
                            ? 'All'
                            : status === 'Order Created'
                              ? 'Created'
                              : 'Approved'}
                        </button>
                      ))}
                    </div>

                    {selectedOrderQueue.length > 0 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedOrderQueue([])}
                          className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-1"
                        >
                          Clear ({selectedOrderQueue.length})
                        </button>
                        <Button
                          size="sm"
                          className="h-6 px-2 text-[11px] rounded-md bg-indigo-600 hover:bg-indigo-700 text-white"
                          onClick={handleAddSelectedInPriority}
                        >
                          <Plus className="w-3 h-3 mr-0.5" /> Add ({selectedOrderQueue.length})
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Fixed-height Scrollable List (prevents outer page growth for 20+ orders) */}
                <div
                  aria-label="Eligible orders list"
                  className="h-[380px] sm:h-[420px] overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80"
                >
                  {eligibleOrdersToAdd.length === 0 ? (
                    <div className="h-full flex items-center justify-center p-6 text-center text-xs text-slate-500">
                      No matching eligible orders.
                    </div>
                  ) : (
                    eligibleOrdersToAdd.map((o) => {
                      const rank = selectedOrderQueue.indexOf(o.deoNo);
                      const isChecked = rank !== -1;

                      return (
                        <div
                          key={o.deoNo}
                          className={`flex items-center justify-between gap-2 ${
                            compactRows ? 'px-2.5 py-1.5' : 'px-3 py-2.5'
                          } transition-colors ${
                            isChecked
                              ? 'bg-indigo-50/80 dark:bg-indigo-950/35'
                              : 'hover:bg-white dark:hover:bg-slate-900/80'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              aria-label={`Select ${o.deoNo}`}
                              checked={isChecked}
                              onChange={() => toggleSelectDeo(o.deoNo)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                            />
                            {isChecked && (
                              <span
                                title={`Selected #${rank + 1} in priority`}
                                className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold shrink-0"
                              >
                                {rank + 1}
                              </span>
                            )}
                            <div
                              className="min-w-0 cursor-pointer"
                              onClick={() => toggleSelectDeo(o.deoNo)}
                            >
                              <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {o.deoNo}{' '}
                                <span className="font-normal text-slate-600 dark:text-slate-400">
                                  — {o.client}
                                </span>
                              </div>
                              {!compactRows && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {o.status}
                                  {o.products ? ` • ${o.products}` : ''}
                                </div>
                              )}
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant="outline"
                            className="shrink-0 h-6 px-2 text-[11px] rounded-md border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                            onClick={() => {
                              setRecentlyMovedDeo(o.deoNo);
                              updateEntriesWithCache(
                                [...entries, { deoNo: o.deoNo, isCarriedOver: false }],
                                true
                              );
                            }}
                          >
                            <ArrowRight className="w-3 h-3 mr-0.5" /> Add
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Right: Priority Sequence Preview (with FLIP animation + 2-Day Breakpoint) */}
            <div
              className={`${
                isReadOnly ? 'lg:col-span-12' : 'lg:col-span-7'
              } flex flex-col border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden`}
            >
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Priority Sequence ({entries.length})
                  </h3>
                  {!isReadOnly && entries.length >= 2 && (
                    <Button
                      size="sm"
                      variant={dayBreakpointIndex !== null ? 'secondary' : 'outline'}
                      className="h-7 px-2 text-xs rounded-lg"
                      onClick={() => {
                        if (dayBreakpointIndex !== null) {
                          setDayBreakpointIndex(null);
                          setIsDirty(true);
                        } else {
                          const mid = Math.max(0, Math.floor(entries.length / 2) - 1);
                          setDayBreakpointIndex(mid);
                          setIsDirty(true);
                        }
                      }}
                    >
                      <SplitSquareHorizontal className="w-3.5 h-3.5 mr-1 text-indigo-600 dark:text-indigo-400" />
                      {dayBreakpointIndex !== null ? 'Remove Breakpoint' : '2-Day Breakpoint'}
                    </Button>
                  )}
                </div>

                {!isReadOnly && (
                  <div className="flex items-center gap-1.5">
                    {entries.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs rounded-lg text-slate-600 dark:text-slate-400 hover:text-red-600"
                        onClick={handleClearAll}
                        disabled={isSaving}
                      >
                        Clear
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs rounded-lg"
                      onClick={handleDiscard}
                      disabled={isSaving || (!isDirty && !pendingDraft)}
                    >
                      <RotateCcw className="w-3 h-3 mr-1" /> Discard
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 px-3 text-xs rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                      onClick={() => handleSave()}
                      disabled={isSaving || !isDirty}
                    >
                      <Save className="w-3 h-3 mr-1" />
                      {isSaving ? 'Saving...' : 'Save'}
                    </Button>
                  </div>
                )}
              </div>

              {/* Quick jump bar when list grows long (e.g. 20+ orders) */}
              {entries.length > 10 && (
                <div className="px-3 py-1 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Scrollable sequence ({entries.length} orders)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollSequenceTo('top')}
                      className="hover:text-indigo-600 font-medium"
                    >
                      Top ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollSequenceTo('bottom')}
                      className="hover:text-indigo-600 font-medium"
                    >
                      Bottom ↓
                    </button>
                  </div>
                </div>
              )}

              {isLoading ? (
                <div className="h-[380px] sm:h-[420px] flex items-center justify-center text-sm text-slate-500">
                  Loading plan...
                </div>
              ) : entries.length === 0 ? (
                <div className="h-[380px] sm:h-[420px] flex flex-col items-center justify-center p-6 text-center text-sm text-slate-500 space-y-1">
                  <CheckCircle2 className="w-6 h-6 text-slate-400" />
                  <p className="font-medium text-slate-700 dark:text-slate-200">
                    No prioritized orders yet.
                  </p>
                  {!isReadOnly && (
                    <p className="text-xs text-slate-400">
                      Select orders on the left to preview and build your sequence.
                    </p>
                  )}
                </div>
              ) : (
                <div
                  ref={sequenceScrollRef}
                  className="h-[380px] sm:h-[420px] overflow-y-auto"
                >
                  {dayBreakpointIndex !== null && (
                    <div className="px-3 py-1 bg-indigo-50/80 dark:bg-indigo-950/35 border-b border-indigo-100 dark:border-indigo-900/60 text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Day 1 ({day1Count})
                    </div>
                  )}

                  <ul
                    aria-label="Prioritized orders sequence"
                    className="divide-y divide-slate-200/70 dark:divide-slate-800/80"
                  >
                    {entries.map((entry, idx) => {
                      const order = orderByDeo.get(entry.deoNo);
                      const isHighlighted = recentlyMovedDeo === entry.deoNo;
                      const isDay2 =
                        dayBreakpointIndex !== null && idx > dayBreakpointIndex;
                      const showBreakpointAfter =
                        dayBreakpointIndex === idx && idx < entries.length - 1;

                      const rowAccentClass = isDay2
                        ? 'border-l-2 border-l-sky-400 bg-sky-50/30 dark:bg-sky-950/15'
                        : entry.isCarriedOver
                          ? 'border-l-2 border-l-amber-400 bg-amber-50/30 dark:bg-amber-950/10'
                          : '';

                      return (
                        <React.Fragment key={entry.deoNo}>
                          <li
                            ref={setItemRef(entry.deoNo)}
                            tabIndex={isReadOnly ? undefined : 0}
                            onKeyDown={(e) => {
                              if (isReadOnly || !e.altKey) return;
                              if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                handleMove(idx, -1);
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                handleMove(idx, 1);
                              }
                            }}
                            className={`flex items-center justify-between gap-2 ${
                              compactRows ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
                            } transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 focus-within:ring-2 focus-within:ring-inset focus-within:ring-indigo-500/70 focus-within:bg-indigo-50/40 dark:focus-within:bg-indigo-950/25 hover:bg-slate-50/90 dark:hover:bg-slate-800/40 ${rowAccentClass} ${
                              isHighlighted ? 'priority-card-highlight' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`inline-flex items-center justify-center ${
                                  compactRows ? 'w-6 h-6 text-[11px]' : 'w-7 h-7 text-xs'
                                } rounded-full font-bold shrink-0 ${
                                  idx === 0
                                    ? 'bg-indigo-600 text-white'
                                    : isDay2
                                      ? 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                                      : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                                  <span className="truncate">
                                    {entry.deoNo}
                                    {order ? ` — ${order.client}` : ''}
                                  </span>
                                  {compactRows && entry.isCarriedOver && (
                                    <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 text-[10px] px-1.5 py-0 border-0 shrink-0">
                                      Carry-over
                                    </Badge>
                                  )}
                                  {compactRows && isDay2 && (
                                    <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200 text-[10px] px-1.5 py-0 border-0 shrink-0">
                                      Next Day
                                    </Badge>
                                  )}
                                </div>
                                {!compactRows && (
                                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                    {order && (
                                      <span className="text-[11px] text-slate-500">
                                        {order.status}
                                      </span>
                                    )}
                                    {entry.isCarriedOver && (
                                      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 text-[10px] px-1.5 py-0 border-0">
                                        Carried Over
                                      </Badge>
                                    )}
                                    {isDay2 && (
                                      <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200 text-[10px] px-1.5 py-0 border-0">
                                        Next Day
                                      </Badge>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {!isReadOnly && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                {idx < entries.length - 1 && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className={`h-7 w-7 rounded-md ${
                                      dayBreakpointIndex === idx
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/70 dark:text-amber-200'
                                        : 'text-slate-400 hover:text-indigo-600'
                                    }`}
                                    aria-label={`Set 2-day breakpoint after ${entry.deoNo}`}
                                    title="Toggle 2-day breakpoint after this order"
                                    onClick={() => handleToggleBreakpointAt(idx)}
                                  >
                                    <SplitSquareHorizontal className="w-3.5 h-3.5" />
                                  </Button>
                                )}
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 rounded-md text-slate-500 hover:text-indigo-600"
                                  aria-label={`Move ${entry.deoNo} to top`}
                                  disabled={idx === 0}
                                  onClick={() => handleMoveToExtreme(idx, 'top')}
                                >
                                  <ChevronsUp className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 rounded-md text-slate-500 hover:text-indigo-600"
                                  aria-label={`Move ${entry.deoNo} up`}
                                  disabled={idx === 0}
                                  onClick={() => handleMove(idx, -1)}
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 rounded-md text-slate-500 hover:text-indigo-600"
                                  aria-label={`Move ${entry.deoNo} down`}
                                  disabled={idx === entries.length - 1}
                                  onClick={() => handleMove(idx, 1)}
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 rounded-md text-slate-500 hover:text-indigo-600"
                                  aria-label={`Move ${entry.deoNo} to bottom`}
                                  disabled={idx === entries.length - 1}
                                  onClick={() => handleMoveToExtreme(idx, 'bottom')}
                                >
                                  <ChevronsDown className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50"
                                  aria-label={`Remove ${entry.deoNo}`}
                                  onClick={() => handleRemove(entry.deoNo)}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                </Button>
                              </div>
                            )}
                          </li>

                          {showBreakpointAfter && (
                            <li
                              role="separator"
                              aria-label="Day 1 and Day 2 plan breakpoint"
                              className="bg-amber-50/95 dark:bg-amber-950/40 border-y border-dashed border-amber-400 dark:border-amber-700 px-3 py-1.5 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                                <SplitSquareHorizontal className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>
                                  Day 1 ends (#{idx + 1}) • Day 2 ({day2Count})
                                </span>
                              </div>
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDayBreakpointIndex(null);
                                    setIsDirty(true);
                                  }}
                                  className="text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:underline"
                                >
                                  Remove
                                </button>
                              )}
                            </li>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Info & Date Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <label
                htmlFor="plan-date-picker"
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200"
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Plan Date:
              </label>
              <input
                id="plan-date-picker"
                aria-label="Plan date"
                type="date"
                value={selectedDate}
                min={limits?.minDate}
                max={limits?.maxDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <span>
                <strong>Version:</strong> v{serverVersion}
              </span>
              <div className="flex items-center gap-2">
                <span>
                  <strong>Planned:</strong> {entries.length}
                  {limits ? ` / ${limits.maxItems}` : ''}
                </span>
                {capacityPercent !== null && (
                  <div
                    className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        capacityPercent >= 90 ? 'bg-amber-500' : 'bg-indigo-600'
                      }`}
                      style={{ width: `${capacityPercent}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};