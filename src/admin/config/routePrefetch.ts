const prefetchedPaths = new Set<string>();

const ROUTE_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  '/': () => import('../pages/Dashboard'),
  '/bookings': () => import('../pages/Bookings'),
  '/bookings/new-offline': () => import('../pages/NewOfflineBooking'),
  '/bookings/new-custom': () => import('../pages/NewCustomBooking'),
  '/inventory': () => import('../pages/Inventory'),
  '/customers': () => import('../pages/Customers'),
  '/reviews': () => import('../pages/Reviews'),
  '/agents': () => import('../pages/Agents'),
  '/promotional-banners': () => import('../pages/PromotionalBanners'),
  '/marketing/announcement-bar': () => import('../pages/AnnouncementBarManager'),
  '/announcement-bar': () => import('../pages/AnnouncementBarManager'),
  '/marketing/coupons': () => import('../pages/CouponsManager'),
  '/blog': () => import('../pages/Blog'),
  '/storage': () => import('../pages/StorageManager'),
  '/appearance/website': () => import('../pages/WebsiteSettings'),
  '/favicon': () => import('../pages/FaviconManagement'),
  '/appearance/theme': () => import('../pages/ThemeSettings'),
  '/appearance/menus': () => import('../pages/MenusManager'),
  '/payments': () => import('../pages/Payments'),
  '/reports': () => import('../pages/Reports'),
  '/analytics': () => import('../pages/Analytics'),
  '/support': () => import('../pages/Support'),
  '/integrations': () => import('../pages/ApiIntegrations'),
  '/api-keys': () => import('../pages/ApiIntegrations'),
  '/settings': () => import('../pages/AdminSettings'),
  '/settings/general': () => import('../pages/AdminSettings'),
  '/settings/users': () => import('../pages/AdminSettings'),
  '/settings/security': () => import('../pages/AdminSettings'),
  '/settings/notifications': () => import('../pages/AdminSettings'),
  '/settings/integrations': () => import('../pages/ApiIntegrations'),
  '/gemini-logo': () => import('../pages/GeminiLogoShowcase'),
};

/**
 * Quietly preloads the JS chunk for a sidebar route on hover, focus, or touch
 * so navigating to it feels instant without flashing a loading skeleton.
 */
export function prefetchAdminRoute(path?: string): void {
  if (!path) return;
  const cleanPath = path.split('?')[0].split('#')[0] || '/';
  if (prefetchedPaths.has(cleanPath)) return;
  const loader = ROUTE_PREFETCHERS[cleanPath];
  if (!loader) return;
  prefetchedPaths.add(cleanPath);
  loader().catch(() => {
    // Allow retry if a transient network error prevented prefetching
    prefetchedPaths.delete(cleanPath);
  });
}
