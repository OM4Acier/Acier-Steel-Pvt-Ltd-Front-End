import { SortMode, ORDER_SORT_MODE, OrderGroupKey, ORDER_GROUPS } from "@/app/orders/constants";
import { EffectivePriorityBuckets, Order } from "@/app/orders/types";
import { useMemo } from "react";


export interface ParsedDeoNumber {
    prefix: string;
    numeric: number;
    suffix: string;
    raw: string;
}

export const parseDeoNumber = (deoNo: string | null | undefined): ParsedDeoNumber => {
    const raw = (deoNo ?? '').trim();
    const match = raw.match(/^([A-Za-z]+)[-\s]*(\d+)(.*)$/);

    if (!match) return { prefix: raw, numeric: 0, suffix: '', raw };

    return {
        prefix: match[1].toUpperCase(),
        numeric: parseInt(match[2], 10),
        suffix: match[3] ?? '',
        raw,
    };
};

export const byDeoThenUpdatedAt = (a: Order, b: Order): number => {
    const ap = parseDeoNumber(a.deoNo);
    const bp = parseDeoNumber(b.deoNo);

    const prefixCmp = ap.prefix.localeCompare(bp.prefix);
    if (prefixCmp !== 0) return prefixCmp;

    const numericCmp = bp.numeric - ap.numeric;
    if (numericCmp !== 0) return numericCmp;

    const suffixCmp = ap.suffix.localeCompare(bp.suffix);
    if (suffixCmp !== 0) return suffixCmp;

    return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
};

export const byUpdatedAtThenDeo = (a: Order, b: Order): number => {
    const timeCmp = (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    return timeCmp !== 0 ? timeCmp : byDeoThenUpdatedAt(a, b);
};

export const getSortComparator = (
    sortMode: SortMode
): ((a: Order, b: Order) => number) => {
    switch (sortMode) {
        case ORDER_SORT_MODE.BY_UPDATED_AT: return byUpdatedAtThenDeo;
        case ORDER_SORT_MODE.BY_DEO:
        default: return byDeoThenUpdatedAt;
    }
};

export type GroupedOrders = Record<OrderGroupKey, Order[]>;

export interface UseGroupedOrdersParams {
    orders: Order[];
    sortMode: SortMode;
    effectivePriority?: EffectivePriorityBuckets;
}

const applyPriorityOrder = (
    bucketOrders: Order[],
    priorityDeoNos: string[] | undefined,
    fallbackComparator: (a: Order, b: Order) => number
): Order[] => {
    if (!priorityDeoNos || priorityDeoNos.length === 0) {
        return [...bucketOrders].sort(fallbackComparator);
    }
    const rankMap = new Map<string, number>();
    priorityDeoNos.forEach((deoNo, idx) => rankMap.set(deoNo, idx));

    const ranked: Order[] = [];
    const unranked: Order[] = [];
    for (const order of bucketOrders) {
        if (rankMap.has(order.deoNo)) {
            ranked.push(order);
        } else {
            unranked.push(order);
        }
    }
    ranked.sort((a, b) => rankMap.get(a.deoNo)! - rankMap.get(b.deoNo)!);
    unranked.sort(fallbackComparator);
    return [...ranked, ...unranked];
};

export const useGroupedOrders = ({
    orders,
    sortMode,
    effectivePriority,
}: UseGroupedOrdersParams): GroupedOrders => {
    return useMemo(() => {
        const filtered = orders;
        const comparator = getSortComparator(sortMode);

        return ORDER_GROUPS.reduce<GroupedOrders>((acc, group) => {
            const bucketOrders = filtered.filter((o) =>
                group.statuses.includes(o.status as never)
            );
            const priorityList =
                group.key === 'created'
                    ? effectivePriority?.created
                    : group.key === 'approved'
                        ? effectivePriority?.approved
                        : undefined;

            acc[group.key] = applyPriorityOrder(bucketOrders, priorityList, comparator);
            return acc;
        }, {} as GroupedOrders);
    }, [orders, sortMode, effectivePriority]);
};