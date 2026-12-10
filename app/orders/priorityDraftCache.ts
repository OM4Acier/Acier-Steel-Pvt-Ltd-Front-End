/**
 * localStorage crash cache for unsaved priority plan drafts.
 * Keyed by userId + planDate with a sliding TTL.
 */

export interface PriorityDraft {
  deoNos: string[];
  baseVersion: number;
  updatedAt: number;
}

const KEY_PREFIX = 'priority_draft';

const getTtlMs = (): number => {
  const raw = process.env.NEXT_PUBLIC_PRIORITY_DRAFT_TTL_MINUTES;
  const minutes = raw ? Number(raw) : 5;
  const validMinutes = Number.isFinite(minutes) && minutes > 0 ? minutes : 5;
  return validMinutes * 60 * 1000;
};

const buildKey = (userId: string, date: string): string =>
  `${KEY_PREFIX}:${userId}:${date}`;

export const readPriorityDraft = (
  userId: string,
  date: string,
  now: number = Date.now()
): PriorityDraft | null => {
  if (typeof window === 'undefined' || !userId || !date) return null;
  try {
    const key = buildKey(userId, date);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<PriorityDraft>;
    if (
      !Array.isArray(parsed.deoNos) ||
      typeof parsed.baseVersion !== 'number' ||
      typeof parsed.updatedAt !== 'number'
    ) {
      window.localStorage.removeItem(key);
      return null;
    }

    if (now - parsed.updatedAt > getTtlMs()) {
      window.localStorage.removeItem(key);
      return null;
    }

    return {
      deoNos: parsed.deoNos.filter((d): d is string => typeof d === 'string'),
      baseVersion: parsed.baseVersion,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
};

export const writePriorityDraft = (
  userId: string,
  date: string,
  deoNos: string[],
  baseVersion: number,
  now: number = Date.now()
): void => {
  if (typeof window === 'undefined' || !userId || !date) return;
  try {
    const payload: PriorityDraft = {
      deoNos,
      baseVersion,
      updatedAt: now,
    };
    window.localStorage.setItem(buildKey(userId, date), JSON.stringify(payload));
  } catch {
    // Degrade gracefully if storage is disabled or full
  }
};

export const clearPriorityDraft = (userId: string, date: string): void => {
  if (typeof window === 'undefined' || !userId || !date) return;
  try {
    window.localStorage.removeItem(buildKey(userId, date));
  } catch {
    // Ignore storage errors
  }
};

export const clearAllPriorityDraftsForUser = (userId: string): void => {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const prefix = `${KEY_PREFIX}:${userId}:`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
};
