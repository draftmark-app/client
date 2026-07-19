// Low-level HTTP transport for the Draftmark API.
//
// Ported from the dm CLI's src/api.ts, with one deliberate change: the base URL
// and fetch implementation are passed IN rather than resolved from a module-level
// global / process.env. That decoupling is what lets the same code run inside a
// VS Code extension (which has no CLI config/env) as well as the CLI.

export interface ApiError {
  error: string;
  code: string;
  details?: unknown;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
}

/** Thrown by the typed DraftmarkClient methods when a request fails. */
export class DraftmarkApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(apiError: ApiError, status: number) {
    super(apiError.error);
    this.name = "DraftmarkApiError";
    this.status = status;
    this.code = apiError.code;
    this.details = apiError.details;
  }
}

const STATUS_CODES: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  422: "unprocessable_entity",
  429: "rate_limited",
  500: "internal_error",
};

export function normalizeError(status: number, data: unknown): ApiError {
  const code = STATUS_CODES[status] || `http_${status}`;

  if (data && typeof data === "object" && "error" in data) {
    const raw = data as Record<string, unknown>;
    return {
      error: String(raw.error),
      code: typeof raw.code === "string" ? raw.code : code,
      details: raw.details,
    };
  }

  if (typeof data === "string" && data.length > 0) {
    return { error: data, code };
  }

  return { error: `Request failed with status ${status}`, code };
}

/** A subset of the global `fetch` signature, so a custom fetch can be injected. */
export type FetchLike = typeof fetch;

export interface RequestAuth {
  /** Bearer token: a doc `api_key`, or an account `acct_...` key. */
  apiKey?: string;
  /** Per-doc magic token (sent as X-Magic-Token). */
  magicToken?: string;
}

export interface RequestOptions extends RequestAuth {
  method?: string;
  /** Request body; JSON-serialized. Accepts typed inputs (interfaces without index signatures). */
  body?: unknown;
  /** Query params; `undefined` values are skipped. */
  params?: Record<string, string | undefined>;
}

/**
 * Perform a single request. Non-throwing: failures come back as
 * `{ ok: false, data: ApiError }` so callers that want result-style handling
 * (the CLI) can branch on `ok`. The typed client methods convert `!ok` into a
 * thrown DraftmarkApiError.
 */
export async function request<T = unknown>(
  fetchImpl: FetchLike,
  baseUrl: string,
  path: string,
  opts: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const url = new URL(`${baseUrl}${path}`);

  if (opts.params) {
    for (const [key, value] of Object.entries(opts.params)) {
      if (value !== undefined) url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (opts.apiKey) headers["Authorization"] = `Bearer ${opts.apiKey}`;
  if (opts.magicToken) headers["X-Magic-Token"] = opts.magicToken;

  const response = await fetchImpl(url.toString(), {
    method: opts.method || "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      data: normalizeError(response.status, data) as T,
    };
  }

  return { ok: true, status: response.status, data: data as T };
}
