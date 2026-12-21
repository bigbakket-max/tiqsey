const prefetchedPaths = new Set<string>();

const ROUTE_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  '/': () => import('../pages/Dashboard'),
  '/bookings': () => import('../pages/Bookings'),
  '/bookings/tasks': () => import('../pages/BookingsModulePage'),
  '/bookings/escalation-requests': () => import('../pages/BookingsModulePage'),
  '/bookings/refund-requests': () => import('../pages/BookingsModulePage'),
  '/bookings/attribution': () => import('../pages/BookingsModulePage'),
  '/bookings/new-offline': () => import('../pages/NewOfflineBooking'),
  '/bookings/new-custom': () => import('../pages/NewCustomBooking'),
  '/inventory': () => import('../pages/Inventory'),
  '/activities/hotels': () => import('../pages/ActivitiesModulePage'),
  '/activities/rentals': () => import('../pages/ActivitiesModulePage'),
  '/activities/policies': () => import('../pages/ActivitiesModulePage'),
  '/activities/taxes': () => import('../pages/ActivitiesModulePage'),
  '/activities/fees': () => import('../pages/ActivitiesModulePage'),
  '/activities/stories': () => import('../pages/ActivitiesModulePage'),
  '/activities/discounts': () => import('../pages/ActivitiesModulePage'),
  '/activities/flags': () => import('../pages/ActivitiesModulePage'),
  '/activities/alerts': () => import('../pages/ActivitiesModulePage'),
  '/activities/custom-fields': () => import('../pages/ActivitiesModulePage'),
  '/activities/custom-forms': () => import('../pages/ActivitiesModulePage'),
  '/activities/deals': () => import('../pages/ActivitiesModulePage'),
  '/customers': () => import('../pages/Customers'),
  '/orbit-crm/enquiries': () => import('../pages/OrbitCrmModulePage'),
  '/orbit-crm/shared-items': () => import('../pages/OrbitCrmModulePage'),
  '/orbit-crm/templates': () => import('../pages/OrbitCrmModulePage'),
  '/orbit-crm/feasibility': () => import('../pages/OrbitCrmModulePage'),
  '/orbit-crm/feasibility-template': () => import('../pages/OrbitCrmModulePage'),
  '/reviews': () => import('../pages/Reviews'),
  '/agents': () => import('../pages/Agents'),
  '/accounts/vendors': () => import('../pages/VendorsPage'),
  '/accounts/vendors/new': () => import('../pages/VendorFormPage'),
  '/accounts/users': () => import('../pages/AccountsModulePage'),
  '/accounts/access': () => import('../pages/AccountsModulePage'),
  '/accounts/seller-monthly-goals': () => import('../pages/AccountsModulePage'),
  '/accounts/feasibility-agents': () => import('../pages/AccountsModulePage'),
  '/promotional-banners': () => import('../pages/PromotionalBanners'),
  '/marketing/announcement-bar': () => import('../pages/AnnouncementBarManager'),
  '/announcement-bar': () => import('../pages/AnnouncementBarManager'),
  '/marketing/coupons': () => import('../pages/CouponsManager'),
  '/blog': () => import('../pages/Blog'),
  '/storage': () => import('../pages/StorageManager'),
  '/website/builder': () => import('../pages/WebsiteModulePage'),
  '/website/attractions': () => import('../pages/WebsiteModulePage'),
  '/website/attractions-page': () => import('../pages/WebsiteModulePage'),
  '/website/collections': () => import('../pages/WebsiteModulePage'),
  '/website/destinations': () => import('../pages/WebsiteModulePage'),
  '/website/destination-pages': () => import('../pages/WebsiteModulePage'),
  '/website/dynamic-landing-pages': () => import('../pages/WebsiteModulePage'),
  '/website/categories': () => import('../pages/WebsiteModulePage'),
  '/website/review-pages': () => import('../pages/WebsiteModulePage'),
  '/website/facebook-enquiries': () => import('../pages/WebsiteModulePage'),
  '/appearance/website': () => import('../pages/WebsiteSettings'),
  '/favicon': () => import('../pages/FaviconManagement'),
  '/appearance/theme': () => import('../pages/ThemeSettings'),
  '/appearance/menus': () => import('../pages/MenusManager'),
  '/payments': () => import('../pages/Payments'),
  '/finance/settlements': () => import('../pages/FinanceModulePage'),
  '/finance/invoices': () => import('../pages/FinanceModulePage'),
  '/finance/wallet-requests': () => import('../pages/FinanceModulePage'),
  '/finance/offline-payment-requests': () => import('../pages/FinanceModulePage'),
  '/finance/vendor-disputes': () => import('../pages/FinanceModulePage'),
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
