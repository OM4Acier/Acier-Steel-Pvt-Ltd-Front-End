'use client';

/**
 * app/sheets-api-test/page.tsx
 *
 * Dev-only harness for the backend /api/sheets-data routes.
 * Everything metadata-driven: sheet keys, fields, filterable/sortable columns
 * and option lists come from GET / and GET /config — nothing is hardcoded here.
 * Mutating calls need (a) a base host in the local allowlist and (b) an
 * explicit confirmation showing the exact target and payload.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Loader2, RotateCw, ShieldAlert, Trash2 } from 'lucide-react';
import {
  createSheetsTestClient, FILTER_OPS,
  type CallResult, type ConfigBody, type FilterOp, type ReadFilter,
  type ReadRowsParams, type SheetInfo,
} from './sheetsTestClient';

type PanelId = 'health' | 'list' | 'config' | 'rows' | 'rowByKey' | 'append' | 'refresh';

interface LogEntry {
  id: string;
  at: string;
  route: string;
  status: number;
  ms: number;
}

interface FilterRow {
  id: number;
  field: string;
  op: FilterOp;
  value: string;
  toValue: string;
}

interface ConfirmState {
  kind: 'append' | 'refresh';
  url: string;
  payload: Record<string, string>;
}

function verdict(result: CallResult<any>): { label: string; tone: string } {
  if (result.errorKind === 'config') return { label: 'Configuration', tone: 'border-destructive/40 text-destructive' };
  if (result.errorKind === 'auth') return { label: 'No session token', tone: 'border-destructive/40 text-destructive' };
  if (result.errorKind === 'network') return { label: 'Network error', tone: 'border-destructive/40 text-destructive' };
  if (result.ok) return { label: `${result.status} OK`, tone: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400' };
  if (result.status === 401) return { label: '401 Unauthorized', tone: 'border-destructive/40 text-destructive' };
  if (result.status === 403) return { label: '403 Forbidden', tone: 'border-destructive/40 text-destructive' };
  if (result.status === 404) {
    return {
      label: result.notFoundStatus ? `404 ${result.notFoundStatus}` : '404 Not found',
      tone: 'border-amber-500/40 text-amber-600 dark:text-amber-400',
    };
  }
  if (result.status === 410) {
    return {
      label: result.code === 'cursor_expired' ? '410 Cursor expired' : '410 Gone',
      tone: 'border-amber-500/40 text-amber-600 dark:text-amber-400',
    };
  }
  if (result.status === 429) return { label: '429 Cooldown', tone: 'border-amber-500/40 text-amber-600 dark:text-amber-400' };
  if (result.status >= 500) return { label: `${result.status} Server error`, tone: 'border-destructive/40 text-destructive' };
  return { label: `${result.status || 400} Bad request`, tone: 'border-amber-500/40 text-amber-600 dark:text-amber-400' };
}

function errorDetail(result: CallResult<any>): string {
  const body = result.body as { error?: unknown; message?: unknown } | null;
  const part = body?.error ?? body?.message ?? result.raw;
  const text = typeof part === 'string' ? part : part ? JSON.stringify(part) : '';
  return text || `HTTP ${result.status || '—'}`;
}

function ResponseView({ result, empty = 'No request sent yet.' }: { result?: CallResult<any>; empty?: string }) {
  if (!result) return <p className="py-3 text-xs text-muted-foreground">{empty}</p>;
  const v = verdict(result);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${v.tone}`}>{v.label}</span>
        <span className="text-muted-foreground">{result.durationMs} ms</span>
        <span className="break-all font-mono text-[11px] text-muted-foreground">{result.route}</span>
      </div>
      {!result.ok && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
          {errorDetail(result)}
        </p>
      )}
      {result.body !== null && result.body !== undefined ? (
        <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-[11px] leading-relaxed">
          {JSON.stringify(result.body, null, 2)}
        </pre>
      ) : result.raw ? (
        <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-[11px] leading-relaxed">
          {result.raw}
        </pre>
      ) : null}
    </div>
  );
}

function Panel({
  title, description, children, className = '',
}: {
  title: string; description?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-[11px] font-medium text-muted-foreground">{children}</span>;
}

export default function SheetsApiTestPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const client = useMemo(() => createSheetsTestClient(getToken), [getToken]);
  const env = client.env;

  const [results, setResults] = useState<Partial<Record<PanelId, CallResult<any>>>>({});
  const [busy, setBusy] = useState<Partial<Record<PanelId, boolean>>>({});
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [sheets, setSheets] = useState<SheetInfo[]>([]);
  const [configBody, setConfigBody] = useState<ConfigBody | null>(null);

  const [sheetKey, setSheetKey] = useState('');
  const [scope, setScope] = useState<'recent' | 'all'>('recent');
  const [search, setSearch] = useState('');
  const [fieldsCsv, setFieldsCsv] = useState('');
  const [sortField, setSortField] = useState('');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState('');
  const [cursor, setCursor] = useState('');
  const [filters, setFilters] = useState<FilterRow[]>([]);
  const [rowKey, setRowKey] = useState('');
  const [rowValues, setRowValues] = useState<Record<string, string>>({});

  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (retryAt <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);

  const run = useCallback(
    async <T,>(id: PanelId, fn: () => Promise<CallResult<T>>): Promise<CallResult<T>> => {
      setBusy((prev) => ({ ...prev, [id]: true }));
      const result = await fn();
      setResults((prev) => ({ ...prev, [id]: result }));
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          at: new Date().toLocaleTimeString(),
          route: result.route,
          status: result.status,
          ms: result.durationMs,
        },
        ...prev,
      ].slice(0, 50));
      if (id === 'refresh') {
        setRetryAt(result.status === 429 && result.retryAfterSeconds
          ? Date.now() + result.retryAfterSeconds * 1000
          : 0);
      }
      setBusy((prev) => ({ ...prev, [id]: false }));
      return result;
    },
    [],
  );

  const loadMetadata = useCallback(async () => {
    const [listResult, configResult] = await Promise.all([
      run('list', client.list),
      run('config', client.config),
    ]);
    if (listResult.ok && Array.isArray(listResult.body?.sheets)) {
      const next = listResult.body!.sheets!;
      setSheets(next);
      setSheetKey((current) => current || next[0]?.sheetKey || '');
    }
    if (configResult.ok && configResult.body) setConfigBody(configResult.body);
  }, [client, run]);

  const selectedSheet = sheets.find((s) => s.sheetKey === sheetKey) ?? null;
  const writableSheet = selectedSheet?.writable ? selectedSheet : null;

  const sheetOptions = sheets.map((s) => ({ value: s.sheetKey, label: s.sheetKey }));
  const filterFields = selectedSheet?.fields.filter((f) => f.filterable) ?? [];
  const sortFields = selectedSheet?.fields.filter((f) => f.sortable) ?? [];
  const filterFieldOptions = (filterFields.length ? filterFields : selectedSheet?.fields ?? [])
    .map((f) => ({ value: f.field, label: f.header || f.field }));

  const changeSheet = (value: string) => {
    setSheetKey(value);
    setFilters([]);
    setRowValues({});
    setSortField('');
    setCursor('');
  };

  const buildRowsParams = (cursorOverride?: string): ReadRowsParams => ({
    sheetKey,
    scope,
    filters: filters.map((f): ReadFilter => ({
      field: f.field,
      op: f.op,
      value: f.value,
      toValue: f.op === 'between' ? f.toValue : undefined,
    })),
    fields: fieldsCsv.trim() || undefined,
    sortField: sortField || undefined,
    sortDirection,
    search: search.trim() || undefined,
    cursor: cursorOverride ?? (cursor.trim() || undefined),
    pageSize: pageSize.trim() ? Number(pageSize) : undefined,
  });

  const sendRows = () => run('rows', () => client.rows(buildRowsParams()));
  const nextPage = () => {
    const next = results.rows?.body?.metadata?.nextCursor;
    if (!next) return;
    setCursor(next);
    run('rows', () => client.rows(buildRowsParams(next)));
  };

  const appendPayload = Object.fromEntries(
    Object.entries(rowValues).filter(([, value]) => value.trim() !== ''),
  );

  const openConfirm = (kind: ConfirmState['kind']) => {
    if (!env.localWritesAllowed || !writableSheet || !sheetKey) return;
    const target = `${env.base}/sheets-data/${encodeURIComponent(sheetKey)}/${kind === 'append' ? 'rows' : 'refresh'}`;
    setConfirm({ kind, url: target, payload: kind === 'append' ? appendPayload : {} });
  };

  const executeConfirm = async () => {
    const pending = confirm;
    setConfirm(null);
    if (!pending || !sheetKey) return;
    if (pending.kind === 'append') {
      await run('append', () => client.appendRow(sheetKey, pending.payload));
    } else {
      await run('refresh', () => client.refresh(sheetKey));
    }
  };

  const refreshedSeconds = retryAt > now ? Math.ceil((retryAt - now) / 1000) : 0;
  const cursorExpired = results.rows?.status === 410 && results.rows.code === 'cursor_expired';

  if (!isLoaded) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking session…
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-md p-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Sign in required</CardTitle>
            <CardDescription className="text-xs">
              This harness sends requests with your Clerk session token. No request is sent while signed out.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link href="/login">Sign in</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Sheets API test harness</h1>
        <p className="text-xs text-muted-foreground">
          Dev-only page for the 7 <code className="font-mono">/api/sheets-data</code> routes.
          Sheet keys, fields and options are loaded from the backend — never hardcoded here.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-4 text-xs">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-muted-foreground">Target base (from env):</p>
            <p className="break-all font-mono">{env.base || '(not configured)'}</p>
          </div>
          <span className={`inline-flex rounded-md border px-2 py-1 text-[11px] ${
            env.localWritesAllowed
              ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
              : 'border-border text-muted-foreground'
          }`}>
            {env.localWritesAllowed ? `Local writes allowed (${env.hostname})` : 'Writes disabled — host not allowlisted'}
          </span>
          <Button size="sm" variant="outline" onClick={loadMetadata} disabled={busy.list || busy.config}>
            {(busy.list || busy.config) ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
            Load sheets &amp; config
          </Button>
        </CardContent>
      </Card>

      {!env.configured && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Set <code className="font-mono">NEXT_PUBLIC_SHEETS_TEST_API_BASE</code> to the backend base
            (including <code className="font-mono">/api</code>, e.g. <code className="font-mono">http://localhost:5000/api</code>)
            and rebuild. Requests are blocked until it is set.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="1 · GET /health" description="Per-sheet snapshot state and data-quality block.">
          <Button size="sm" onClick={() => run('health', client.health)} disabled={busy.health}>
            {busy.health ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Send
          </Button>
          <ResponseView result={results.health} />
        </Panel>

        <Panel title="2 · GET /" description="Sheets the signed-in user may view; populates every sheet selector.">
          <Button size="sm" onClick={() => run('list', client.list)} disabled={busy.list}>
            {busy.list ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Send
          </Button>
          <ResponseView result={results.list} />
        </Panel>

        <Panel title="3 · GET /config" description="Shared metadata and option lists. Backend caches this response for 5 hours.">
          <Button size="sm" onClick={() => run('config', client.config)} disabled={busy.config}>
            {busy.config ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Send
          </Button>
          {configBody?.config && (
            <p className="text-[11px] text-muted-foreground">
              pageSize default {String(configBody.config.pageSizeDefault ?? '—')} ·
              max {String(configBody.config.pageSizeMax ?? '—')} ·
              refresh cooldown {String(configBody.config.refreshCooldownSec ?? '—')}s
            </p>
          )}
          <ResponseView result={results.config} />
        </Panel>

        <Panel title="Sheet selector" description="Shared by the rows, key, append and refresh panels.">
          {sheets.length === 0 ? (
            <p className="text-xs text-muted-foreground">No sheets loaded — use “Load sheets &amp; config”.</p>
          ) : (
            <div className="space-y-3">
              <div>
                <FieldLabel>Sheet</FieldLabel>
                <SelectDropdown
                  options={sheetOptions}
                  value={sheetKey}
                  onValueChange={changeSheet}
                  placeholder="Select sheet"
                  triggerClassName="h-10 w-full"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Key field: <code className="font-mono">{selectedSheet?.keyField ?? '—'}</code>
                {' · '}Fields: {selectedSheet?.fields.length ?? 0}
                {' · '}Write: {selectedSheet?.writable ? 'yes' : 'no'}
              </p>
            </div>
          )}
        </Panel>

        <Panel
          title="4 · GET /:sheetKey/rows"
          description="Filters, search, sort, projection and cursor paging."
          className="xl:col-span-2"
        >
          {!sheetKey ? (
            <p className="text-xs text-muted-foreground">Load metadata and pick a sheet first.</p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <FieldLabel>Scope</FieldLabel>
                  <SelectDropdown
                    options={[{ value: 'recent', label: 'recent' }, { value: 'all', label: 'all' }]}
                    value={scope}
                    onValueChange={(v) => setScope(v as 'recent' | 'all')}
                    triggerClassName="h-10 w-full"
                  />
                </div>
                <div>
                  <FieldLabel>Search</FieldLabel>
                  <Input className="h-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="substring" />
                </div>
                <div>
                  <FieldLabel>Fields (comma-separated)</FieldLabel>
                  <Input className="h-10" value={fieldsCsv} onChange={(e) => setFieldsCsv(e.target.value)} placeholder="all fields" />
                </div>
                <div>
                  <FieldLabel>Page size</FieldLabel>
                  <Input
                    className="h-10" type="number" min={1} value={pageSize}
                    onChange={(e) => setPageSize(e.target.value)}
                    placeholder={String(configBody?.config?.pageSizeDefault ?? 50)}
                  />
                </div>
                <div>
                  <FieldLabel>Sort field</FieldLabel>
                  <SelectDropdown
                    options={[
                      { value: '', label: 'none' },
                      ...sortFields.map((f) => ({ value: f.field, label: f.header || f.field })),
                    ]}
                    value={sortField}
                    onValueChange={setSortField}
                    triggerClassName="h-10 w-full"
                  />
                </div>
                <div>
                  <FieldLabel>Sort direction</FieldLabel>
                  <SelectDropdown
                    options={[{ value: 'asc', label: 'asc' }, { value: 'desc', label: 'desc' }]}
                    value={sortDirection}
                    onValueChange={(v) => setSortDirection(v as 'asc' | 'desc')}
                    triggerClassName="h-10 w-full"
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel>Cursor (opaque, from metadata.nextCursor)</FieldLabel>
                  <div className="flex gap-2">
                    <Input className="h-10 font-mono text-[11px]" value={cursor} onChange={(e) => setCursor(e.target.value)} placeholder="optional" />
                    <Button
                      size="sm" variant="outline" type="button"
                      onClick={() => setCursor(results.rows?.body?.metadata?.nextCursor ?? '')}
                      disabled={!results.rows?.body?.metadata?.nextCursor}
                    >
                      Use next
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-md border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">Filters (AND-combined)</span>
                  <Button
                    size="sm" variant="outline" type="button"
                    onClick={() => setFilters((prev) => [
                      ...prev,
                      { id: Date.now() + Math.random(), field: filterFieldOptions[0]?.value ?? '', op: 'eq', value: '', toValue: '' },
                    ])}
                    disabled={filterFieldOptions.length === 0}
                  >
                    Add filter
                  </Button>
                </div>
                {filters.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">No filters.</p>
                ) : filters.map((filter, index) => (
                  <div key={filter.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px_1fr_1fr_auto]">
                    <SelectDropdown
                      options={filterFieldOptions}
                      value={filter.field}
                      onValueChange={(v) => setFilters((prev) => prev.map((f) => f.id === filter.id ? { ...f, field: v } : f))}
                      triggerClassName="h-9 w-full"
                    />
                    <SelectDropdown
                      options={FILTER_OPS.map((op) => ({ value: op, label: op }))}
                      value={filter.op}
                      onValueChange={(v) => setFilters((prev) => prev.map((f) => f.id === filter.id ? { ...f, op: v as FilterOp } : f))}
                      triggerClassName="h-9 w-full"
                    />
                    <Input
                      className="h-9" value={filter.value} placeholder="value"
                      onChange={(e) => setFilters((prev) => prev.map((f) => f.id === filter.id ? { ...f, value: e.target.value } : f))}
                    />
                    <Input
                      className="h-9" value={filter.toValue} placeholder={filter.op === 'between' ? 'to value' : '—'}
                      disabled={filter.op !== 'between'}
                      onChange={(e) => setFilters((prev) => prev.map((f) => f.id === filter.id ? { ...f, toValue: e.target.value } : f))}
                    />
                    <Button
                      size="sm" variant="ghost" type="button" aria-label={`Remove filter ${index + 1}`}
                      onClick={() => setFilters((prev) => prev.filter((f) => f.id !== filter.id))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={sendRows} disabled={busy.rows}>
                  {busy.rows ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Send query
                </Button>
                <Button
                  size="sm" variant="outline" onClick={nextPage}
                  disabled={busy.rows || !results.rows?.body?.metadata?.nextCursor}
                >
                  Next page
                </Button>
              </div>

              {cursorExpired && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-amber-600 dark:text-amber-400">
                  <span>The snapshot generation changed. Clear the cursor and re-run the query.</span>
                  <Button size="sm" variant="outline" type="button" onClick={() => setCursor('')}>Clear cursor</Button>
                </div>
              )}
              {results.rows?.body?.metadata?.nextCursor && (
                <p className="text-[11px] text-muted-foreground">
                  Returned {results.rows.body.rows?.length ?? 0} rows · nextCursor available.
                </p>
              )}
              <ResponseView result={results.rows} />
            </>
          )}
        </Panel>

        <Panel title="5 · GET /:sheetKey/rows/:key" description="404 distinguishes not_found from not_in_loaded_segments.">
          {!sheetKey ? (
            <p className="text-xs text-muted-foreground">Load metadata and pick a sheet first.</p>
          ) : (
            <>
              <div>
                <FieldLabel>Business key ({selectedSheet?.keyField ?? 'key'})</FieldLabel>
                <Input className="h-10" value={rowKey} onChange={(e) => setRowKey(e.target.value)} placeholder="key value" />
              </div>
              <Button size="sm" onClick={() => run('rowByKey', () => client.rowByKey(sheetKey, rowKey))} disabled={busy.rowByKey || !rowKey.trim()}>
                {busy.rowByKey ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Send
              </Button>
              <ResponseView result={results.rowByKey} />
            </>
          )}
        </Panel>

        <Panel
          title="6 · POST /:sheetKey/rows"
          description="Appends one row. Requires confirmation and an allowlisted local base URL."
        >
          {!writableSheet ? (
            <p className="text-xs text-muted-foreground">
              {sheets.length === 0 ? 'Load metadata first.' : 'The selected sheet is not writable for this user.'}
            </p>
          ) : (
            <>
              {!env.localWritesAllowed && (
                <p className="text-xs text-muted-foreground">
                  Writes are disabled: add this host to NEXT_PUBLIC_SHEETS_TEST_LOCAL_HOSTS and rebuild.
                </p>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {writableSheet.fields.map((field) => {
                  const options = configBody?.options?.[writableSheet.sheetKey]?.[field.field];
                  return (
                    <div key={field.field}>
                      <FieldLabel>
                        {field.header || field.field}{field.required ? ' *' : ''}
                        <span className="ml-1 font-mono text-[10px] opacity-70">{field.type ?? 'string'}</span>
                      </FieldLabel>
                      {options && options.length > 0 ? (
                        <SelectDropdown
                          options={[{ value: '', label: '—' }, ...options.map((v) => ({ value: v, label: v }))]}
                          value={rowValues[field.field] ?? ''}
                          onValueChange={(v) => setRowValues((prev) => ({ ...prev, [field.field]: v }))}
                          triggerClassName="h-10 w-full"
                        />
                      ) : (
                        <Input
                          className="h-10"
                          value={rowValues[field.field] ?? ''}
                          onChange={(e) => setRowValues((prev) => ({ ...prev, [field.field]: e.target.value }))}
                          placeholder={field.required ? 'required' : 'optional'}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <Button
                size="sm" variant="destructive"
                onClick={() => openConfirm('append')}
                disabled={busy.append || !env.localWritesAllowed}
              >
                Review &amp; append row
              </Button>
              <ResponseView result={results.append} />
            </>
          )}
        </Panel>

        <Panel
          title="7 · POST /:sheetKey/refresh"
          description="Forces a full snapshot refresh. Super-admin / sheets:cache:refresh only; 60s cooldown."
        >
          {!writableSheet ? (
            <p className="text-xs text-muted-foreground">Load metadata and select a writable sheet first.</p>
          ) : (
            <>
              {!env.localWritesAllowed && (
                <p className="text-xs text-muted-foreground">
                  Refresh is disabled: add this host to NEXT_PUBLIC_SHEETS_TEST_LOCAL_HOSTS and rebuild.
                </p>
              )}
              <Button
                size="sm" variant="destructive"
                onClick={() => openConfirm('refresh')}
                disabled={busy.refresh || !env.localWritesAllowed}
              >
                {busy.refresh ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Review &amp; refresh
              </Button>
              {refreshedSeconds > 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400">Cooldown — retry in {refreshedSeconds}s.</p>
              )}
              <ResponseView result={results.refresh} />
            </>
          )}
        </Panel>
      </div>

      <Panel title="Request log" description="Timestamp, route, status and duration. Tokens are never logged.">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">{logs.length} most recent requests</span>
          <Button size="sm" variant="outline" onClick={() => setLogs([])} disabled={logs.length === 0}>Clear</Button>
        </div>
        {logs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No requests yet.</p>
        ) : (
          <div className="max-h-64 space-y-1 overflow-auto">
            {logs.map((entry) => (
              <div key={entry.id} className="flex gap-3 rounded-md bg-muted/40 px-2 py-1 font-mono text-[11px]">
                <span className="shrink-0 text-muted-foreground">{entry.at}</span>
                <span className="shrink-0">{entry.status || 'ERR'}</span>
                <span className="shrink-0 text-muted-foreground">{entry.ms} ms</span>
                <span className="truncate">{entry.route}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Dialog open={Boolean(confirm)} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-sm">
              Confirm {confirm?.kind === 'append' ? 'row append' : 'cache refresh'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              This writes to the configured backend. Check the exact target and payload before continuing.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            <p className="break-all font-mono">{confirm?.url}</p>
            <p className="text-muted-foreground">Sheet: <span className="font-mono">{sheetKey}</span></p>
            {confirm?.kind === 'append' && (
              <pre className="max-h-64 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-[11px]">
                {JSON.stringify(confirm.payload, null, 2)}
              </pre>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="destructive" size="sm" onClick={executeConfirm}>
              <RotateCw className="mr-1 h-3.5 w-3.5" />Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
