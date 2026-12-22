'use client';

/**
 * app/users/components/CacheAdmin.tsx
 *
 * Cache administration panel rendered at the end of the user list.
 * Super-admin only: lists in-memory cache keys (age / TTL / expired) and
 * supports deleting individual keys or bulk-deleting by cache / keys /
 * prefix / all via DELETE /api/admin/cache.
 * Never displays cached values — only key metadata.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { usePermissionStore } from '@/stores/permission-store';
import { cacheApi, type CacheInfo } from '@/lib/api/endpoints/cache';
import { toast } from 'sonner';

interface CacheAdminProps {
  className?: string;
}

export function CacheAdmin({ className }: CacheAdminProps = {}) {
  const role = usePermissionStore((s) => s.role);
  const isSuperAdmin = role === 'super-admin';

  const [caches, setCaches] = useState<CacheInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string>('');

  // Bulk-delete form state
  const [bulkCacheName, setBulkCacheName] = useState('');
  const [bulkKeys, setBulkKeys] = useState('');
  const [bulkPrefix, setBulkPrefix] = useState('');
  const [bulkAll, setBulkAll] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await cacheApi.getCache();
      setCaches(res.caches ?? []);
    } catch (err: any) {
      console.error('Failed to load cache:', err);
      toast.error(err.message || 'Failed to load cache');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!isSuperAdmin) return null;

  const handleDeleteKey = async (cacheName: string, key: string) => {
    setDeletingKey(key);
    try {
      const res = await cacheApi.deleteCache({ cacheName, keys: [key] });
      toast.success(`Deleted ${res.totalDeleted} key(s)`);
      setCaches((prev) =>
        prev.map((c) =>
          c.name === cacheName ? { ...c, keys: c.keys.filter((k) => k.key !== key) } : c,
        ),
      );
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setDeletingKey('');
    }
  };

  const handleBulkDelete = async () => {
    const body: Record<string, unknown> = {};
    if (bulkCacheName) body.cacheName = bulkCacheName;
    if (bulkKeys) body.keys = bulkKeys.split(',').map((s) => s.trim()).filter(Boolean);
    if (bulkPrefix) body.prefix = bulkPrefix;
    if (bulkAll) body.all = true;

    if (!body.keys && !body.prefix && !body.all && !body.cacheName) {
      toast.error('Provide a cache name, keys, prefix, or "all" to delete.');
      return;
    }

    try {
      const res = await cacheApi.deleteCache(body as Parameters<typeof cacheApi.deleteCache>[0]);
      toast.success(`Deleted ${res.totalDeleted} key(s)`);
      await load();
    } catch (err: any) {
      toast.error(err.message || 'Bulk delete failed');
    }
  };

  const formatMs = (ms: number | null) => {
    if (ms === null || ms === undefined) return '—';
    if (ms < 0) return 'unknown';
    return `${ms} ms`;
  };

  if (isLoading) {
    return (
      <div className={`mt-8 ${className ?? ''}`}>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading cache…
        </div>
      </div>
    );
  }

  const totalKeys = caches.reduce((sum, c) => sum + c.keys.length, 0);

  return (
    <section className={`mt-12 border-t pt-8 ${className ?? ''}`}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white uppercase tracking-wider">
            Cache Administration
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Super-admin only. Key metadata only — values are never exposed.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={load}
          disabled={isLoading}
          className="h-8 px-3 text-xs"
        >
          <RefreshCw className={`w-3 h-3 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow border border-gray-200 dark:border-gray-700 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[20%]">Cache</TableHead>
              <TableHead className="w-[44%]">Key</TableHead>
              <TableHead className="w-[14%] text-right">Age</TableHead>
              <TableHead className="w-[14%] text-right">Remaining TTL</TableHead>
              <TableHead className="w-[8%] text-center">Status</TableHead>
              <TableHead className="w-[12%] text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {caches.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-gray-500">
                  No cache keys found.
                </TableCell>
              </TableRow>
            ) : (
              caches.map((cache) =>
                cache.keys.map((key) => (
                  <TableRow
                    key={`${cache.name}:${key.key}`}
                    className="hover:bg-gray-50/50 dark:hover:bg-gray-700/30 transition-colors border-b border-gray-100 dark:border-gray-700/50 last:border-0"
                  >
                    <TableCell className="font-mono text-xs text-gray-600 dark:text-gray-400">
                      {cache.name}
                    </TableCell>
                    <TableCell className="font-mono text-xs truncate max-w-[200px]">
                      {key.key}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-right text-gray-600 dark:text-gray-400">
                      {formatMs(key.ageMs)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-right text-gray-600 dark:text-gray-400">
                      {formatMs(key.remainingTtlMs)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant={key.expired ? 'destructive' : 'secondary'}
                        className="text-[10px] px-2 py-1"
                      >
                        {key.expired ? 'Expired' : 'Valid'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                        disabled={deletingKey === key.key}
                        onClick={() => handleDeleteKey(cache.name, key.key)}
                      >
                        {deletingKey === key.key ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                )),
              )
            )}
          </TableBody>
        </Table>
        <p className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400 border-t border-gray-100 dark:border-gray-700">
          {totalKeys} key{totalKeys !== 1 ? 's' : ''} across {caches.length} cache{caches.length !== 1 ? 's' : ''}.
        </p>
      </div>

      {/* Bulk delete form */}
      <div className="mt-6 bg-white dark:bg-gray-800 rounded-xl shadow border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h3 className="text-xs font-semibold text-gray-900 dark:text-white uppercase tracking-wider">
          Bulk delete
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label className="text-[10px]">Cache name</Label>
            <Input
              placeholder="e.g. permissionCache"
              value={bulkCacheName}
              onChange={(e) => setBulkCacheName(e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px]">Keys (comma-separated)</Label>
            <Input
              placeholder="user_abc, user_def"
              value={bulkKeys}
              onChange={(e) => setBulkKeys(e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px]">Prefix</Label>
            <Input
              placeholder="user_"
              value={bulkPrefix}
              onChange={(e) => setBulkPrefix(e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-1 flex items-end">
            <Label className="text-[10px] flex items-center gap-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={bulkAll}
                onChange={(e) => setBulkAll(e.target.checked)}
                className="rounded border-gray-300"
              />
              All keys in target cache(es)
            </Label>
          </div>
        </div>
        <Button
          onClick={handleBulkDelete}
          className="bg-red-600 hover:bg-red-700 text-white text-xs px-4 py-2"
        >
          Delete keys
        </Button>
        <p className="text-[10px] text-gray-500 dark:text-gray-400">
          Provide exactly one of: cache name + keys, prefix, or &quot;all&quot;. Omitting cache name targets all caches.
        </p>
      </div>
    </section>
  );
}
