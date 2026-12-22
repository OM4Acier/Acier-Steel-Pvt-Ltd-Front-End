import { apiClient } from '../client';

/**
 * lib/api/endpoints/cache.ts
 *
 * Cache administration (super-admin only).
 * Consumes the backend cache admin routes documented in the attached spec:
 *   GET    /api/admin/cache   -> list cache keys with age/TTL
 *   DELETE /api/admin/cache   -> delete keys / by prefix / all
 */

/** A single cached entry as returned by GET /api/admin/cache. */
export interface CacheKeyInfo {
  key:           string;      // API key secrets masked to first 8 chars + '…'
  ageMs:         number;      // -1 = unknown
  remainingTtlMs:number | null;
  expired:       boolean;
}

export interface CacheInfo {
  name: string;
  keys: CacheKeyInfo[];
}

export interface CacheListResponse {
  success:   boolean;
  caches:    CacheInfo[];
  timestamp: string;
}

export interface CacheDeleteBody {
  cacheName?: string; // target one cache; omit to target all
  keys?:      string[]; // exact keys to delete
  prefix?:    string; // delete all keys starting with this prefix
  all?:       boolean;  // delete all keys in targeted cache(s)
}

export interface CacheDeleteDetail {
  cache:   string;
  key:     string;
  deleted: boolean;
}

export interface CacheDeleteResponse {
  success:      boolean;
  totalDeleted: number;
  details:      CacheDeleteDetail[];
}

export const cacheApi = {
  /**
   * List all in-memory cache keys with age and remaining TTL.
   * GET /api/admin/cache
   * Never returns cached values.
   */
  getCache: async (): Promise<CacheListResponse> => {
    const res = await apiClient.get<CacheListResponse>('/admin/cache');
    return res;
  },

  /**
   * Delete selected cache keys, by prefix, or all keys in one/all caches.
   * Exactly one of keys / prefix / all should be provided.
   * DELETE /api/admin/cache
   */
  deleteCache: async (body: CacheDeleteBody): Promise<CacheDeleteResponse> => {
    const res = await apiClient.delete<CacheDeleteResponse>('/admin/cache', { data: body });
    if (!res) throw new Error('Request cancelled');
    return res;
  },
};
