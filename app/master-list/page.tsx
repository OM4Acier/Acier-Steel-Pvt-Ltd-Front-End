'use client';

/**
 * app/master-list/page.tsx
 *
 * Minimal Master_List screen: one free-text input with no search button (a
 * debounced backend `search` runs as the user types), plus a small append form
 * on the same page. Appended rows are shown in the same result list.
 * Field labels and the sort column come from GET /sheets-data.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Search } from 'lucide-react';

const SHEET_KEY = 'Master_List';
const SEARCH_DEBOUNCE_MS = 500;
const PAGE_SIZE = 100;

/** Key is generated server-side; these legacy columns are not entered here. */
const HIDDEN_APPEND_FIELDS = new Set(['masterId', 'oldClientNo', 'oldSheetType', 'inInterakt']);

interface SheetField {
  field: string;
  header?: string;
  required?: boolean;
  searchable?: boolean;
  sortable?: boolean;
}

type SheetRow = Record<string, unknown>;

interface SheetsListResponse {
  success?: boolean;
  sheets?: Array<{
    sheetKey: string;
    keyField: string;
    writable?: boolean;
    fields: SheetField[];
  }>;
}

interface RowsResponse {
  success?: boolean;
  rows?: SheetRow[];
  metadata?: Record<string, unknown>;
}

interface AppendResponse {
  success?: boolean;
  sheetKey?: string;
  row?: SheetRow;
  error?: string;
}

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
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [addedRows, setAddedRows] = useState<SheetRow[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addStatus, setAddStatus] = useState<string | null>(null);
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
          setWritable(Boolean(sheet?.writable));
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

  const appendFields = fields.filter((f) => !HIDDEN_APPEND_FIELDS.has(f.field));
  const hasFormData = Object.values(formValues).some((value) => value.trim() !== '');

  const appendRow = async () => {
    const payload = Object.fromEntries(
      Object.entries(formValues).filter(([, value]) => value.trim() !== ''),
    );
    if (!hasFormData) return;

    setAdding(true);
    setAddStatus(null);
    try {
      const res = await apiClient.post<AppendResponse>(`/sheets-data/${SHEET_KEY}/rows`, { row: payload });
      const row = res?.row ?? payload;
      setAddedRows((prev) => [row, ...prev.filter((existing) => rowKey(existing) !== rowKey(row))]);
      setFormValues({});
      setAddStatus('Record added.');
    } catch {
      setAddStatus('Could not add the record.');
    } finally {
      setAdding(false);
    }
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
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Master List</h1>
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

      {writable && appendFields.length > 0 && (
        <div className="space-y-3 rounded-lg border border-border p-4">
          <p className="text-sm font-medium">Add record</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {appendFields.map((field) => (
              <div key={field.field}>
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  {field.header || field.field}{field.required ? ' *' : ''}
                </label>
                <Input
                  className="h-10"
                  value={formValues[field.field] ?? ''}
                  onChange={(event) => setFormValues((prev) => ({
                    ...prev,
                    [field.field]: event.target.value,
                  }))}
                  placeholder={field.required ? 'required' : 'optional'}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Button size="sm" onClick={appendRow} disabled={adding || !hasFormData}>
              {adding ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              Add to list
            </Button>
            {addStatus && <span className="text-xs text-muted-foreground">{addStatus}</span>}
          </div>
        </div>
      )}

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
    </div>
  );
}
