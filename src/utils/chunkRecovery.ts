import { lazy, type ComponentType } from 'react';

const RELOAD_GUARD_KEY = 'tiqsey_chunk_reload_ts_v1';
const RELOAD_COOLDOWN_MS = 20_000;
const CACHE_BUST_PARAM = '_v';

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? `${error.name}: ${error.message}`
        : String((error as { message?: unknown })?.message ?? error);

  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('chunkloaderror') ||
    lower.includes('unable to preload css') ||
    lower.includes('expected a javascript-or-wasm module script')
  );
}

/**
 * Triggers a single safe cache-busting reload when a stale deployment chunk fails to load.
 * Returns true if a reload was initiated, or false if recently reloaded (prevents loops).
 */
export function tryRecoverFromChunkError(error: unknown): boolean {
  if (typeof window === 'undefined' || !isChunkLoadError(error)) return false;

  try {
    const now = Date.now();
    const lastReloadRaw = sessionStorage.getItem(RELOAD_GUARD_KEY);
    const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
    if (Number.isFinite(lastReload) && now - lastReload < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
  } catch {
    // Proceed even if sessionStorage is restricted
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set(CACHE_BUST_PARAM, String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
  return true;
}

/**
 * Removes any temporary cache-bust query parameter once the fresh bundle has booted.
 */
function stripCacheBustParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has(CACHE_BUST_PARAM)) {
      url.searchParams.delete(CACHE_BUST_PARAM);
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', cleanUrl || '/');
    }
  } catch {
    // Ignore history API errors
  }
}

let recoveryInstalled = false;

/**
 * Installs global Vite preload & unhandled rejection listeners so stale CDN/browser HTML
 * referencing replaced hashed chunks self-heals automatically without showing an error screen.
 */
export function installChunkErrorRecovery(): void {
  if (typeof window === 'undefined' || recoveryInstalled) return;
  recoveryInstalled = true;

  stripCacheBustParam();

  window.addEventListener('vite:preloadError', (event) => {
    const payload = (event as Event & { payload?: unknown }).payload ?? event;
    if (tryRecoverFromChunkError(payload)) {
      event.preventDefault();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (isChunkLoadError(event.reason) && tryRecoverFromChunkError(event.reason)) {
      event.preventDefault();
    }
  });
}

/**
 * Wraps React.lazy with an automatic transient retry and one-shot stale-chunk recovery
 * when a hashed module chunk is missing after a new deployment.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      if (isChunkLoadError(firstErr)) {
        // Brief retry handles momentary edge propagation or network blips before forcing a reload
        await new Promise((resolve) => setTimeout(resolve, 350));
        try {
          return await importer();
        } catch (secondErr) {
          if (isChunkLoadError(secondErr)) {
            tryRecoverFromChunkError(secondErr);
          }
          throw secondErr;
        }
      }
      throw firstErr;
    }
  });
}
