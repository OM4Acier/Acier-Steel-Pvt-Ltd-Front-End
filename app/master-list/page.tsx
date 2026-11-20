'use client';

/**
 * app/master-list/page.tsx
 *
 * Minimal Master_List lookup: one free-text input, no submit button.
 * Typing runs a debounced backend `search` across the sheet's searchable
 * columns. Results are sorted by a sortable column from the sheet metadata
 * and rendered as a list. Field labels also come from GET /sheets-data.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { Input } from '@/components/ui/input';
import { Loader2, Search } from 'lucide-react';

const SHEET_KEY = 'Master_List';
const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 100;

interface SheetField {
  field: string;
  header?: string;
  searchable?: boolean;
  sortable?: boolean;
}

interface SheetsListResponse {
  success?: boolean;
  sheets?: Array<{
    sheetKey: string;
    keyField: string;
    fields: SheetField[];
  }>;
}

interface RowsResponse {
  success?: boolean;
  rows?: Array<Record<string, unknown>>;
  metadata?: Record<string, unknown>;
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

export default function MasterListPage() {
  const [fields, setFields] = useState<SheetField[]>([]);
  const [sortField, setSortField] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    // Defer past the effect body so no state update happens synchronously here.
    queueMicrotask(() => {
      apiClient.get<SheetsListResponse>('/sheets-data', { silent: true, retries: 0 })
        .then((res) => {
          if (cancelled) return;
          const sheet = res?.sheets?.find((s) => s.sheetKey === SHEET_KEY);
          const list = Array.isArray(sheet?.fields) ? sheet!.fields : [];
          setFields(list);
          const sortable = list.filter((f) => f.sortable);
          setSortField(
            sortable.find((f) => f.field === 'masterId')?.field ?? sortable[0]?.field ?? '',
          );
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

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { search(value); }, SEARCH_DEBOUNCE_MS);
  };

  const displayFields = fields.length
    ? fields.map((f) => f.field)
    : Object.keys(rows[0] ?? {});
  const headerFor = (field: string) =>
    fields.find((f) => f.field === field)?.header || field;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Master List search</h1>
        <p className="text-xs text-muted-foreground">
          Type any text to find matching records. Results update as you type.
        </p>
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

      {!query.trim() ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Enter text to search.</p>
      ) : searched && !loading && !error && rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No result was found.</p>
      ) : rows.length > 0 ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((row, index) => {
            const primary = row.masterId ?? row.company ?? Object.values(row).find(hasValue);
            return (
              <li key={String(primary ?? index)} className="space-y-2 p-4">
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
      ) : null}
    </div>
  );
}
