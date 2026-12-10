import { resolveApiUrl } from './appConfig';

/**
 * Safe JSON response helpers for dual-hosting (Node.js server + Hostinger hCDN/static hosting).
 * Includes:
 * 1. In-flight GET request deduplication (prevents parallel request bursts on page boot)
 * 2. Per-origin HTTP 429 circuit breaker with Retry-After & exponential backoff
 * 3. Safe non-JSON/HTML error handling so static or rate-limited edge pages never crash JSON parsing
 */

export interface SafeJsonResult<T = any> {
  ok: boolean;
  isJson: boolean;
  status: number;
  data: T | null;
  networkError?: boolean;
  rateLimited?: boolean;
  retryAfterMs?: number;
}

interface RateLimitState {
  until: number;
  consecutive429: number;
}

const originRateLimits = new Map<string, RateLimitState>();
const inFlightGetRequests = new Map<string, Promise<SafeJsonResult<any>>>();

function extractOriginKey(urlInput: RequestInfo | URL): string {
  try {
    const raw = typeof urlInput === 'string' ? urlInput : urlInput instanceof URL ? urlInput.toString() : urlInput.url;
    if (typeof window !== 'undefined') {
      return new URL(raw, window.location.origin).origin;
    }
    return new URL(raw).origin;
  } catch {
    return 'default';
  }
}

function parseRetryAfterMs(headerVal: string | null, consecutive429: number): number {
  const defaultBackoff = Math.min(120_000, 15_000 * Math.pow(2, Math.max(0, consecutive429 - 1)));
  if (!headerVal) return defaultBackoff;
  const trimmed = headerVal.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(180_000, Math.max(5_000, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) {
      return Math.min(180_000, Math.max(5_000, diff));
    }
  }
  return defaultBackoff;
}

export function getOriginRateLimitRemainingMs(urlInput: RequestInfo | URL): number {
  const key = extractOriginKey(urlInput);
  const state = originRateLimits.get(key);
  if (!state) return 0;
  const remaining = state.until - Date.now();
  if (remaining <= 0) {
    return 0;
  }
  return remaining;
}

export function recordOriginRateLimit(urlInput: RequestInfo | URL, retryAfterHeader: string | null = null): number {
  const key = extractOriginKey(urlInput);
  const prev = originRateLimits.get(key);
  const consecutive429 = (prev?.consecutive429 || 0) + 1;
  const waitMs = parseRetryAfterMs(retryAfterHeader, consecutive429);
  originRateLimits.set(key, {
    until: Date.now() + waitMs,
    consecutive429,
  });
  return waitMs;
}

export function clearOriginRateLimit(urlInput: RequestInfo | URL): void {
  const key = extractOriginKey(urlInput);
  originRateLimits.delete(key);
}

export function isJsonResponse(resp: Response): boolean {
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  return contentType.includes('application/json') || contentType.includes('+json');
}

export async function parseJsonSafely<T = any>(resp: Response): Promise<SafeJsonResult<T>> {
  if (resp.status === 429) {
    return {
      ok: false,
      isJson: false,
      status: 429,
      data: null,
      rateLimited: true,
    };
  }

  const isJson = isJsonResponse(resp);
  if (!isJson) {
    return {
      ok: false,
      isJson: false,
      status: resp.status,
      data: null,
    };
  }

  try {
    const data = (await resp.json()) as T;
    return {
      ok: resp.ok,
      isJson: true,
      status: resp.status,
      data,
    };
  } catch {
    return {
      ok: false,
      isJson: false,
      status: resp.status,
      data: null,
    };
  }
}

export async function fetchJsonSafely<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  let resolvedInput: RequestInfo | URL = input;
  let isApiRequest = false;
  if (typeof input === 'string' && input.startsWith('/api/')) {
    resolvedInput = resolveApiUrl(input);
    isApiRequest = true;
  }

  const method = String(init?.method || 'GET').toUpperCase();
  const isReadGet = method === 'GET' || method === 'HEAD';

  // Honor active 429 cooldown for background GETs so we never hammer Hostinger into a prolonged lockout
  if (isApiRequest && isReadGet) {
    const remainingMs = getOriginRateLimitRemainingMs(resolvedInput);
    if (remainingMs > 0) {
      return {
        ok: false,
        isJson: false,
        status: 429,
        data: null,
        rateLimited: true,
        retryAfterMs: remainingMs,
      };
    }
  }

  let finalInit = init;
  if (isApiRequest) {
    const headers = new Headers(init?.headers || {});
    if (!headers.has('X-Requested-With')) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }
    // Public read endpoints do not need cross-origin cookies; omitting credentials on public GETs
    // lets Hostinger hCDN/Cloudflare serve edge-cached responses reliably.
    const isPublicReadPath =
      typeof input === 'string' &&
      isReadGet &&
      (input.startsWith('/api/site/') ||
        input.startsWith('/api/inventory/attractions') ||
        input.startsWith('/api/health'));
    finalInit = {
      ...init,
      credentials: init?.credentials ?? (isPublicReadPath ? 'omit' : 'include'),
      headers,
    };
  }

  const dedupeKey =
    isApiRequest && isReadGet && typeof resolvedInput === 'string'
      ? `${method}:${resolvedInput}`
      : null;

  if (dedupeKey && inFlightGetRequests.has(dedupeKey)) {
    return inFlightGetRequests.get(dedupeKey) as Promise<SafeJsonResult<T>>;
  }

  const execute = async (): Promise<SafeJsonResult<T>> => {
    try {
      const resp = await fetch(resolvedInput, finalInit);
      if (resp.status === 429) {
        const retryAfterMs = recordOriginRateLimit(resolvedInput, resp.headers.get('retry-after'));
        return {
          ok: false,
          isJson: false,
          status: 429,
          data: { error: 'Server temporarily rate-limited this request (HTTP 429). Please wait a few seconds and try again.' } as any,
          rateLimited: true,
          retryAfterMs,
        };
      }

      if (resp.ok || (resp.status >= 200 && resp.status < 400)) {
        clearOriginRateLimit(resolvedInput);
      }

      return await parseJsonSafely<T>(resp);
    } catch {
      return {
        ok: false,
        isJson: false,
        status: 0,
        data: null,
        networkError: true,
      };
    }
  };

  if (!dedupeKey) {
    return execute();
  }

  const promise = execute().finally(() => {
    inFlightGetRequests.delete(dedupeKey);
  });
  inFlightGetRequests.set(dedupeKey, promise);
  return promise;
}

/**
 * Validates that a navigation URL uses a safe http/https or relative path scheme.
 */
export function isSafeNavigationUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
