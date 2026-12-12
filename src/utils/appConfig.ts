/**
 * Runtime host, mode, and URL configuration for separating
 * the customer storefront (https://tiqsey.com) and the dedicated
 * admin portal (https://admin.tiqsey.com).
 */

export type AppMode = 'admin' | 'public' | 'dual';

const rawAppMode = String(import.meta.env.VITE_APP_MODE || 'dual').trim().toLowerCase();
export const APP_MODE: AppMode =
  rawAppMode === 'admin' || rawAppMode === 'public' ? rawAppMode : 'dual';

export const PUBLIC_SITE_URL = (
  import.meta.env.VITE_PUBLIC_SITE_URL || 'https://tiqsey.com'
)
  .trim()
  .replace(/\/+$/, '');

export const ADMIN_SITE_URL = (
  import.meta.env.VITE_ADMIN_SITE_URL || 'https://admin.tiqsey.com'
)
  .trim()
  .replace(/\/+$/, '');

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

const CONFIGURED_ADMIN_HOSTS = String(
  import.meta.env.VITE_ADMIN_HOSTS || 'admin.tiqsey.com,admin.localhost'
)
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

const PUBLIC_PRODUCTION_HOSTS = new Set(['tiqsey.com', 'www.tiqsey.com']);

export function isAdminHost(hostname?: string): boolean {
  const host = (
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase();
  if (!host) return false;
  return CONFIGURED_ADMIN_HOSTS.includes(host) || host.startsWith('admin.tiqsey.');
}

export function isPublicProductionHost(hostname?: string): boolean {
  const host = (
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase();
  if (!host) return false;
  return PUBLIC_PRODUCTION_HOSTS.has(host);
}

/**
 * True when running as the standalone admin deployment (VITE_APP_MODE=admin)
 * OR when accessed directly via the dedicated admin subdomain (admin.tiqsey.com).
 */
export function isDedicatedAdminContext(): boolean {
  if (APP_MODE === 'admin') return true;
  if (typeof window === 'undefined') return false;
  return isAdminHost(window.location.hostname);
}

/**
 * Returns the router basename for AdminApp:
 * - '/' on https://admin.tiqsey.com or standalone admin builds
 * - '/secure-panel' in local/preview dual mode
 */
export function getAdminBasePath(): string {
  return isDedicatedAdminContext() ? '/' : '/secure-panel';
}

/**
 * Builds an internal link to a route inside the Admin Panel that works
 * seamlessly both on https://admin.tiqsey.com/* and in local /secure-panel/* preview.
 */
export function buildAdminUrl(routePath: string): string {
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  const base = getAdminBasePath();
  if (base === '/') return normalized;
  return `${base}${normalized}`;
}

/**
 * Returns the URL to open the public customer storefront from inside the Admin Panel.
 * On admin.tiqsey.com or standalone admin builds, opens https://tiqsey.com.
 * In local dual-mode preview, opens '/'.
 */
export function getLiveSiteUrl(): string {
  if (isDedicatedAdminContext()) {
    return PUBLIC_SITE_URL;
  }
  return '/';
}

/**
 * Builds an absolute or relative URL to a specific page on the live customer storefront
 * (e.g. '/blog', '/attraction/123') that resolves to https://tiqsey.com/... when inside
 * https://admin.tiqsey.com and same-origin during local dual-mode preview.
 */
export function buildLiveSiteUrl(routePath = '/'): string {
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  if (isDedicatedAdminContext()) {
    return normalized === '/' ? PUBLIC_SITE_URL : `${PUBLIC_SITE_URL}${normalized}`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${normalized}`;
  }
  return normalized;
}

/**
 * Builds the Secure Booking Portal URL for an activity/attraction card.
 * Uses the attraction's custom slug when configured (falling back to its ID),
 * safely URL-encoded for `/activities/<identifier>`. Resolves to the live
 * storefront domain when invoked from the dedicated Admin Panel.
 */
export function buildBookingPortalUrl(
  attraction: { id: string; customSlug?: string } | string
): string {
  const rawIdentifier =
    typeof attraction === 'string'
      ? attraction
      : attraction.customSlug?.trim() || attraction.id;
  const cleaned = (rawIdentifier || '').trim().replace(/^\/+|\/+$/g, '');
  const routePath = `/activities/${encodeURIComponent(cleaned)}`;
  if (isDedicatedAdminContext()) {
    return buildLiveSiteUrl(routePath);
  }
  return routePath;
}

const PUBLIC_STOREFRONT_API_PREFIXES = [
  '/api/auth/',
  '/api/site/',
  '/api/bookings',
  '/api/reviews',
  '/api/inventory/',
  '/api/payments/',
  '/api/health',
];

/**
 * Resolves an API path (e.g. '/api/auth/login') against VITE_API_BASE_URL when configured.
 * When running on the static public storefront (https://tiqsey.com) without an explicit
 * VITE_API_BASE_URL, public read/booking endpoints automatically target ADMIN_SITE_URL
 * (https://admin.tiqsey.com) so live changes made in the Admin Panel reflect on tiqsey.com.
 */
export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL) {
    return `${API_BASE_URL}${normalizedPath}`;
  }
  const onPublicStorefront =
    APP_MODE === 'public' ||
    (typeof window !== 'undefined' && isPublicProductionHost(window.location.hostname));
  if (
    onPublicStorefront &&
    PUBLIC_STOREFRONT_API_PREFIXES.some((prefix) => normalizedPath.startsWith(prefix))
  ) {
    return `${ADMIN_SITE_URL}${normalizedPath}`;
  }
  return normalizedPath;
}

/**
 * Persistent SSE streams (/api/site/events) are ideal in local/dev preview,
 * but Hostinger shared/hCDN proxies drop long-lived streams and rate-limit
 * reconnect loops with HTTP 429. On tiqsey.com / admin.tiqsey.com production
 * domains we rely on Supabase Realtime + ETag-cached API fallback instead.
 */
export function shouldUseRealtimeSse(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app') ||
    host.endsWith('.local')
  ) {
    return true;
  }
  if (host === 'tiqsey.com' || host === 'www.tiqsey.com' || host.endsWith('.tiqsey.com')) {
    return false;
  }
  return false;
}

