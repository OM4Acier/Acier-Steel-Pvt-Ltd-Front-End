/**
 * app/sheets-api-test/sheetsTestClient.ts
 *
 * Thin, browser-only API client for the Sheets API test harness.
 * Deliberately does NOT use the shared apiClient: this page needs raw status
 * codes, latency and bodies (including 404/410/429 variants), no toasts and
 * no implicit retries. A fresh Clerk session token is fetched immediately
 * before every call and is never stored, rendered or logged.
 *
 * Contract: backend/docs/SERVER_ROUTES.md → `src/modules/sheets-api/`
 * (mounted at /api/sheets-data).
 */

export type SheetFieldType = string;

export interface SheetField {
  field: string;
  header?: string;
  type?: SheetFieldType;
  required?: boolean;
  searchable?: boolean;
  sortable?: boolean;
  filterable?: boolean;
}

export interface SheetInfo {
  sheetKey: string;
  keyField: string;
  writable?: boolean;
  fields: SheetField[];
  limits?: Record<string, number>;
}

export interface SheetsListBody {
  success?: boolean;
  sheets?: SheetInfo[];
  error?: string;
}

export interface ConfigBody {
  success?: boolean;
  config?: Record<string, any>;
  sheets?: SheetInfo[];
  options?: Record<string, Record<string, string[]>>;
  error?: string;
}

export interface HealthBody {
  status?: string;
  sheets?: Record<string, any>;
}

export interface RowsMetadata {
  sheetKey?: string;
  asOf?: string;
  ageSeconds?: number;
  stale?: boolean;
  scope?: string;
  segmentsLoaded?: number;
  segmentsTotal?: number;
  complete?: boolean;
  dataQuality?: Record<string, any>;
  nextCursor?: string;
}

export interface RowsBody {
  success?: boolean;
  rows?: Record<string, unknown>[];
  metadata?: RowsMetadata;
  error?: string;
}

export interface RowByKeyBody {
  success?: boolean;
  row?: Record<string, unknown>;
  status?: string;
  metadata?: RowsMetadata;
  error?: string;
}

export interface AppendBody {
  success?: boolean;
  sheetKey?: string;
  updatedRows?: number;
  updatedRange?: string;
  row?: Record<string, unknown>;
  error?: string;
}

export interface RefreshBody {
  success?: boolean;
  sheetKey?: string;
  status?: string;
  durationMs?: number;
  segmentsLoaded?: number;
  asOf?: string;
  error?: string;
  retryAfterSeconds?: number;
}

export type FilterOp = 'eq' | 'contains' | 'startsWith' | 'gt' | 'lt' | 'between' | 'in';

export const FILTER_OPS: FilterOp[] = [
  'eq', 'contains', 'startsWith', 'gt', 'lt', 'between', 'in',
];

export interface ReadFilter {
  field: string;
  op: FilterOp;
  value: string;
  toValue?: string;
}

export interface ReadRowsParams {
  sheetKey: string;
  scope?: 'recent' | 'all';
  filters?: ReadFilter[];
  fields?: string;
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
  search?: string;
  cursor?: string;
  pageSize?: number;
}

export type ErrorKind = 'config' | 'auth' | 'network' | 'http';

export interface CallResult<T = unknown> {
  ok: boolean;
  status: number;
  durationMs: number;
  /** Full request URL, never contains the token. */
  url: string;
  /** Path + query only, used for the in-page log. */
  route: string;
  body: T | null;
  /** Present when the response was not JSON. */
  raw?: string;
  errorKind?: ErrorKind;
  code?: string;
  notFoundStatus?: 'not_found' | 'not_in_loaded_segments';
  retryAfterSeconds?: number;
}

export interface HarnessEnv {
  /** Backend base INCLUDING /api, e.g. http://localhost:5000/api */
  base: string;
  hosts: string[];
  hostname: string;
  configured: boolean;
  /** True only when the configured base host is in the explicit local allowlist. */
  localWritesAllowed: boolean;
}

/** Read env at module load — static export inlines NEXT_PUBLIC_* at build time. */
export function getHarnessEnv(): HarnessEnv {
  const base = (process.env.NEXT_PUBLIC_SHEETS_TEST_API_BASE ?? '').trim().replace(/\/+$/, '');
  const hosts = (process.env.NEXT_PUBLIC_SHEETS_TEST_LOCAL_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  let hostname = '';
  try {
    if (base) hostname = new URL(base).hostname.toLowerCase();
  } catch {
    // Invalid URL is reported by `configured` below.
  }

  const configured = /^https?:\/\//.test(base);
  return {
    base,
    hosts,
    hostname,
    configured,
    localWritesAllowed: configured && hosts.includes(hostname),
  };
}

export type TokenGetter = () => Promise<string | null>;

interface CallOptions {
  method: 'GET' | 'POST';
  path: string;
  query?: Record<string, string | number | undefined | null>;
  body?: unknown;
}

export function createSheetsTestClient(getToken: TokenGetter) {
  const env = getHarnessEnv();
  const endpoint = `${env.base}/sheets-data`;

  async function call<T>(opts: CallOptions): Promise<CallResult<T>> {
    const query = new URLSearchParams();
    Object.entries(opts.query ?? {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
    });
    const qs = query.toString();
    const route = `/sheets-data${opts.path}${qs ? `?${qs}` : ''}`;

    // Config guard: never send a request to an unconfigured/unknown target.
    if (!env.configured) {
      return {
        ok: false, status: 0, durationMs: 0, url: route, route, body: null,
        errorKind: 'config',
        raw: 'Set NEXT_PUBLIC_SHEETS_TEST_API_BASE in .env.local (backend base INCLUDING /api), then rebuild.',
      };
    }

    // Fresh token for EVERY call; no token → no request.
    let token: string | null = null;
    try {
      token = await getToken();
    } catch {
      token = null;
    }
    if (!token) {
      return {
        ok: false, status: 0, durationMs: 0, url: `${endpoint}${opts.path}`, route, body: null,
        errorKind: 'auth', raw: 'No Clerk session token available. Sign in again before sending.',
      };
    }

    const url = `${endpoint}${opts.path}${qs ? `?${qs}` : ''}`;
    const started = performance.now();
    let response: Response;
    try {
      response = await fetch(url, {
        method: opts.method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(opts.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        cache: 'no-store',
      });
    } catch (err) {
      return {
        ok: false, status: 0, durationMs: Math.round(performance.now() - started),
        url, route, body: null, errorKind: 'network',
        raw: err instanceof Error ? err.message : String(err),
      };
    }

    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      // Keep the raw text so non-JSON error bodies are still visible.
    }
    const durationMs = Math.round(performance.now() - started);
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : null;

    const result: CallResult<T> = {
      ok: response.ok,
      status: response.status,
      durationMs,
      url,
      route,
      body: (obj ?? parsed) as T | null,
      errorKind: response.ok ? undefined : 'http',
      raw: obj ? undefined : text || undefined,
      code: typeof obj?.code === 'string' ? obj.code : undefined,
      notFoundStatus:
        response.status === 404 &&
        (obj?.status === 'not_found' || obj?.status === 'not_in_loaded_segments')
          ? obj.status
          : undefined,
      retryAfterSeconds:
        response.status === 429 && typeof obj?.retryAfterSeconds === 'number'
          ? obj.retryAfterSeconds
          : undefined,
    };
    if (!response.ok && !obj?.error && !obj?.message) {
      result.raw = text || `HTTP ${response.status}`;
    }
    return result;
  }

  const keyPath = (sheetKey: string) => `/${encodeURIComponent(sheetKey)}`;

  return {
    env,
    health: () => call<HealthBody>({ method: 'GET', path: '/health' }),
    list: () => call<SheetsListBody>({ method: 'GET', path: '' }),
    config: () => call<ConfigBody>({ method: 'GET', path: '/config' }),
    rows: (params: ReadRowsParams) => {
      const filters = params.filters?.filter((f) => f.field && f.value !== '');
      return call<RowsBody>({
        method: 'GET',
        path: `${keyPath(params.sheetKey)}/rows`,
        query: {
          scope: params.scope,
          filters: filters && filters.length ? JSON.stringify(filters) : undefined,
          fields: params.fields,
          sortField: params.sortField,
          sortDirection: params.sortDirection,
          search: params.search,
          cursor: params.cursor,
          pageSize: params.pageSize,
        },
      });
    },
    rowByKey: (sheetKey: string, key: string) =>
      call<RowByKeyBody>({
        method: 'GET',
        path: `${keyPath(sheetKey)}/rows/${encodeURIComponent(key)}`,
      }),
    appendRow: (sheetKey: string, row: Record<string, string>) =>
      call<AppendBody>({
        method: 'POST',
        path: `${keyPath(sheetKey)}/rows`,
        body: { row },
      }),
    refresh: (sheetKey: string) =>
      call<RefreshBody>({ method: 'POST', path: `${keyPath(sheetKey)}/refresh` }),
  };
}
