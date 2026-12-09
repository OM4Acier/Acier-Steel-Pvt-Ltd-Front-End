'use client';

/**
 * app/master-list/page.tsx
 *
 * Master List module page: debounced free-text search with a sorted result
 * list, plus a labelled button that opens the AddMasterListDialog module.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { usePermissionStore } from '@/stores/permission-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import AddMasterListDialog from './components/AddMasterListDialog';
import {
  type ConfigResponse,
  type RowsResponse,
  type SheetField,
  type SheetsListResponse,
  type SheetRow,
} from './types';

const SHEET_KEY = 'Master_List';
const SEARCH_DEBOUNCE_MS = 500;
const PAGE_SIZE = 100;

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

function rowKey(row: SheetRow): string {
  return String(row.masterId ?? JSON.stringify(row));
}

export default function MasterListPage() {
  const [fields, setFields] = useState<SheetField[]>([]);
  const [sortField, setSortField] = useState('');
  const [writable, setWritable] = useState(false);
  const [typeOptions, setTypeOptions] = useState<string[]>([]);
  const [levelOptions, setLevelOptions] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [addedRows, setAddedRows] = useState<SheetRow[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const role = usePermissionStore((s) => s.role);
  const isSuperAdmin = role === 'super-admin';

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    // Defer past the effect body so no state update happens synchronously here.
    queueMicrotask(() => {
      Promise.all([
        apiClient.get<SheetsListResponse>('/sheets-data', { silent: true, retries: 0 }),
        apiClient.get<ConfigResponse>('/sheets-data/config', { silent: true, retries: 0 }),
      ])
        .then(([listRes, configRes]) => {
          if (cancelled) return;
          const sheet = listRes?.sheets?.find((s) => s.sheetKey === SHEET_KEY);
          const list = Array.isArray(sheet?.fields) ? sheet!.fields : [];
          setFields(list);
          setWritable(Boolean(sheet?.writable));
          const sortable = list.filter((f) => f.sortable);
          setSortField(
            sortable.find((f) => f.field === 'masterId')?.field ?? sortable[0]?.field ?? '',
          );
          setTypeOptions(configRes?.options?.[SHEET_KEY]?.type ?? []);
          setLevelOptions(configRes?.options?.[SHEET_KEY]?.level ?? []);
        })
        .catch(() => {
          if (!cancelled) setError('Could not load Master_List metadata.');
        });
    });
    return () => {
      cancelled = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const search = useCallback(async (text: string) => {
    const requestId = ++requestIdRef.current;
    const term = text.trim();

    if (!term) {
      setRows([]);
      setSearched(false);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<RowsResponse>(`/sheets-data/${SHEET_KEY}/rows`, {
        params: {
          scope: 'all',
          search: term,
          ...(sortField ? { sortField, sortDirection: 'asc' } : {}),
          pageSize: PAGE_SIZE,
        },
        silent: true,
        retries: 0,
      });
      if (requestId !== requestIdRef.current) return;
      setRows(Array.isArray(res?.rows) ? res.rows : []);
      setSearched(true);
    } catch {
      if (requestId !== requestIdRef.current) return;
      setRows([]);
      setError('Search could not be completed. Please try again.');
      setSearched(true);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [sortField]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await apiClient.post<void>(`/sheets-data/${SHEET_KEY}/refresh`);
      await search(query);
    } catch {
      setError('Refresh failed. Please try again.');
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, query, search]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { search(value); }, SEARCH_DEBOUNCE_MS);
  };

  const handleCreated = (row: SheetRow) => {
    setAddedRows((prev) => [row, ...prev.filter((existing) => rowKey(existing) !== rowKey(row))]);
  };

  const mergedRows = [...addedRows, ...rows].filter(
    (row, index, all) => index === all.findIndex((other) => rowKey(other) === rowKey(row)),
  );
  const displayFields = fields.length
    ? fields.map((f) => f.field)
    : Object.keys(mergedRows[0] ?? {});
  const headerFor = (field: string) =>
    fields.find((f) => f.field === field)?.header || field;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">Master List</h1>
          <p className="text-xs text-muted-foreground">
            Type any text to find matching records. Results update as you type.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {writable && (
            <Button onClick={() => setAddOpen(true)} className="h-11 rounded-2xl font-black text-xs px-6">
              <Plus className="w-4 h-4 mr-2" />
              Add Record
            </Button>
          )}
          {isSuperAdmin && (
            <Button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="h-11 rounded-2xl font-black text-xs px-6"
            >
              {isRefreshing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              Refresh
            </Button>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-12 pl-9 pr-10"
          value={query}
          onChange={handleChange}
          placeholder="Search Master List"
          aria-label="Search Master List"
          autoComplete="off"
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>

      {error && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          {error}
        </p>
      )}

      {mergedRows.length > 0 ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {mergedRows.map((row, index) => {
            const primary = row.masterId ?? row.company ?? Object.values(row).find(hasValue);
            return (
              <li key={rowKey(row) !== 'undefined' ? rowKey(row) : index} className="space-y-2 p-4">
                <p className="text-sm font-medium">{String(primary ?? '')}</p>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                  {displayFields
                    .filter((field) => hasValue(row[field]))
                    .map((field) => (
                      <div key={field} className="flex gap-2 text-xs">
                        <dt className="shrink-0 text-muted-foreground">{headerFor(field)}:</dt>
                        <dd className="break-all">{String(row[field])}</dd>
                      </div>
                    ))}
                </dl>
              </li>
            );
          })}
        </ul>
      ) : !query.trim() ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Enter text to search.</p>
      ) : searched && !loading && !error ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No result was found.</p>
      ) : null}

      <AddMasterListDialog
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={handleCreated}
        fields={fields}
        typeOptions={typeOptions}
        levelOptions={levelOptions}
      />
    </div>
  );
}
