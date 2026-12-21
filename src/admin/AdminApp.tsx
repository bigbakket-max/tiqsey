import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { ShieldAlert } from 'lucide-react';
import { useAuth, ADMIN_EMAILS } from '../contexts/AuthContext';
import { AdminLoaderProvider } from './contexts/AdminLoaderContext';
import { AdminToastProvider } from './contexts/AdminToastContext';
import { AdminPageSkeleton, type AdminSkeletonVariant } from './components/AdminMotion';
import { AdminRouteErrorBoundary } from './components/AdminRouteErrorBoundary';
import ErrorBoundary from '../components/ErrorBoundary';
import TiqseyAdminSplash from '../components/TiqseyAdminSplash';
import { getAdminBasePath } from '../utils/appConfig';
import { ensureEditorFontsLoaded } from '../utils/editorFonts';
import { lazyWithRetry } from '../utils/chunkRecovery';
import { hasModulePermission, type RbacModuleId } from '../shared/rbac';
import { ADMIN_NAV_ITEMS, filterNavItemsByRole } from './config/navigationConfig';

// Route-level code splitting with automatic stale-chunk retry/recovery
const AdminLayout = lazyWithRetry(() => import('./layouts/AdminLayout'));
const AdminSignInPage = lazyWithRetry(() => import('./pages/AdminSignInPage'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Inventory = lazyWithRetry(() => {
  ensureEditorFontsLoaded();
  return import('./pages/Inventory');
});
const ActivitiesModulePage = lazyWithRetry(() => import('./pages/ActivitiesModulePage'));
const Bookings = lazyWithRetry(() => import('./pages/Bookings'));
const BookingsModulePage = lazyWithRetry(() => import('./pages/BookingsModulePage'));
const NewOfflineBooking = lazyWithRetry(() => import('./pages/NewOfflineBooking'));
const NewCustomBooking = lazyWithRetry(() => import('./pages/NewCustomBooking'));
const ManageAllotmentPage = lazyWithRetry(() => import('./pages/ManageAllotmentPage'));
const Reviews = lazyWithRetry(() => import('./pages/Reviews'));
const Analytics = lazyWithRetry(() => import('./pages/Analytics'));
const Blog = lazyWithRetry(() => import('./pages/Blog'));
const BlogPostForm = lazyWithRetry(() => {
  ensureEditorFontsLoaded();
  return import('./pages/BlogPostForm');
});
const PromotionalBanners = lazyWithRetry(() => import('./pages/PromotionalBanners'));
const PromotionalBannerForm = lazyWithRetry(() => import('./pages/PromotionalBannerForm'));
const AnnouncementBarManager = lazyWithRetry(() => import('./pages/AnnouncementBarManager'));
const GeminiLogoShowcase = lazyWithRetry(() => import('./pages/GeminiLogoShowcase'));
const FaviconManagement = lazyWithRetry(() => import('./pages/FaviconManagement'));
const StorageManager = lazyWithRetry(() => import('./pages/StorageManager'));
const Customers = lazyWithRetry(() => import('./pages/Customers'));
const OrbitCrmModulePage = lazyWithRetry(() => import('./pages/OrbitCrmModulePage'));
const Agents = lazyWithRetry(() => import('./pages/Agents'));
const AccountsModulePage = lazyWithRetry(() => import('./pages/AccountsModulePage'));
const VendorsPage = lazyWithRetry(() => import('./pages/VendorsPage'));
const VendorDetailPage = lazyWithRetry(() => import('./pages/VendorDetailPage'));
const VendorFormPage = lazyWithRetry(() => import('./pages/VendorFormPage'));
const CouponsManager = lazyWithRetry(() => import('./pages/CouponsManager'));
const WebsiteSettings = lazyWithRetry(() => import('./pages/WebsiteSettings'));
const WebsiteModulePage = lazyWithRetry(() => import('./pages/WebsiteModulePage'));
const ThemeSettings = lazyWithRetry(() => import('./pages/ThemeSettings'));
const MenusManager = lazyWithRetry(() => import('./pages/MenusManager'));
const Payments = lazyWithRetry(() => import('./pages/Payments'));
const FinanceModulePage = lazyWithRetry(() => import('./pages/FinanceModulePage'));
const Reports = lazyWithRetry(() => import('./pages/Reports'));
const Support = lazyWithRetry(() => import('./pages/Support'));
const ApiIntegrations = lazyWithRetry(() => import('./pages/ApiIntegrations'));
const AdminSettings = lazyWithRetry(() => import('./pages/AdminSettings'));

function AdminFullScreenFallback({ label = 'Loading...' }: { label?: string }) {
  return <TiqseyAdminSplash label={label} />;
}

function AdminRouteFallback({ variant = 'table' }: { variant?: AdminSkeletonVariant }) {
  return <AdminPageSkeleton variant={variant} />;
}

function LazyPage({
  children,
  variant = 'table',
}: {
  children: React.ReactNode;
  variant?: AdminSkeletonVariant;
}) {
  const location = useLocation();
  return (
    <AdminRouteErrorBoundary resetKey={location.pathname} skeletonVariant={variant}>
      <Suspense fallback={<AdminRouteFallback variant={variant} />}>{children}</Suspense>
    </AdminRouteErrorBoundary>
  );
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, isAuthReady } = useAuth();

  if (!isAuthReady) {
    return <AdminFullScreenFallback label="Loading..." />;
  }

  const allowedRoles = new Set(['admin', 'super_admin', 'operations', 'content_editor', 'support']);
  const normalizedEmail = String(user?.email || '').trim().toLowerCase();
  const isAdmin =
    user &&
    (ADMIN_EMAILS.includes(normalizedEmail) ||
      Boolean(user.isSuperAdmin) ||
      Boolean(user.agentId) ||
      allowedRoles.has(String(user.role || '').toLowerCase()));

  if (!isAdmin) {
    return (
      <Suspense fallback={<AdminFullScreenFallback label="Loading..." />}>
        <AdminSignInPage />
      </Suspense>
    );
  }

  return <>{children}</>;
}

function getFirstAllowedAdminPath(user: ReturnType<typeof useAuth>['user']): string {
  const isSuper = Boolean(user?.isSuperAdmin) || ADMIN_EMAILS.includes(String(user?.email || '').trim().toLowerCase());
  const visible = filterNavItemsByRole(ADMIN_NAV_ITEMS, user?.role, user?.email, user?.permissions, isSuper);
  for (const item of visible) {
    if (item.path) return item.path;
    if (item.children && item.children.length > 0) return item.children[0].path;
  }
  return '/';
}

function RequirePermission({
  moduleId,
  children,
}: {
  moduleId: RbacModuleId;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const normalizedEmail = String(user?.email || '').trim().toLowerCase();
  const isSuperAdmin =
    Boolean(user?.isSuperAdmin) ||
    ADMIN_EMAILS.includes(normalizedEmail) ||
    (user?.role === 'admin' && !user?.agentId && !user?.permissions);

  const allowed = hasModulePermission(user?.permissions, moduleId, 'view', isSuperAdmin);

  if (!allowed) {
    const fallbackPath = getFirstAllowedAdminPath(user);
    if (moduleId === 'dashboard' && fallbackPath !== '/') {
      return <Navigate to={fallbackPath} replace />;
    }
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center">
          <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Access Restricted
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Your assigned role does not include view permission for this module. Contact your Super Admin if you need access.
          </p>
          {fallbackPath && (
            <button
              type="button"
              onClick={() => navigate(fallbackPath, { replace: true })}
              className="mt-5 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Go to Available Workspace
            </button>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

interface AdminAppProps {
  basename?: string;
}

export default function AdminApp({ basename }: AdminAppProps = {}) {
  const resolvedBase = basename ?? getAdminBasePath();
  const routerBasename = resolvedBase === '/' ? undefined : resolvedBase;

  return (
    <MotionConfig reducedMotion="user">
      <AdminLoaderProvider>
        <AdminToastProvider>
          <BrowserRouter basename={routerBasename}>
            <ErrorBoundary>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <RequireAdmin>
                      <Navigate to="/" replace />
                    </RequireAdmin>
                  }
                />
                <Route path="/admin/*" element={<Navigate to="/" replace />} />
                <Route path="/secure-panel/*" element={<Navigate to="/" replace />} />
                <Route
                  path="/"
                  element={
                    <RequireAdmin>
                      <Suspense fallback={<AdminFullScreenFallback />}>
                        <AdminLayout />
                      </Suspense>
                    </RequireAdmin>
                  }
                >
                  <Route index element={<RequirePermission moduleId="dashboard"><LazyPage variant="dashboard"><Dashboard /></LazyPage></RequirePermission>} />
                  <Route path="bookings" element={<RequirePermission moduleId="bookings"><LazyPage variant="table"><Bookings /></LazyPage></RequirePermission>} />
                  <Route path="bookings/tasks" element={<RequirePermission moduleId="bookings"><LazyPage variant="table"><BookingsModulePage moduleKey="tasks" /></LazyPage></RequirePermission>} />
                  <Route path="bookings/escalation-requests" element={<RequirePermission moduleId="bookings"><LazyPage variant="table"><BookingsModulePage moduleKey="escalation-requests" /></LazyPage></RequirePermission>} />
                  <Route path="bookings/refund-requests" element={<RequirePermission moduleId="bookings"><LazyPage variant="table"><BookingsModulePage moduleKey="refund-requests" /></LazyPage></RequirePermission>} />
                  <Route path="bookings/reviews" element={<Navigate to="/reviews" replace />} />
                  <Route path="bookings/attribution" element={<RequirePermission moduleId="bookings"><LazyPage variant="table"><BookingsModulePage moduleKey="attribution" /></LazyPage></RequirePermission>} />
                  <Route path="bookings/new-offline" element={<RequirePermission moduleId="bookings"><LazyPage variant="form"><NewOfflineBooking /></LazyPage></RequirePermission>} />
                  <Route path="bookings/new-custom" element={<RequirePermission moduleId="bookings"><LazyPage variant="form"><NewCustomBooking /></LazyPage></RequirePermission>} />
                  <Route path="bookings/:orderId/allotment" element={<RequirePermission moduleId="bookings"><LazyPage variant="detail"><ManageAllotmentPage /></LazyPage></RequirePermission>} />
                  <Route path="inventory" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><Inventory /></LazyPage></RequirePermission>} />
                  <Route path="inventory/edit/:id" element={<RequirePermission moduleId="activities"><LazyPage variant="form"><Inventory /></LazyPage></RequirePermission>} />
                  <Route path="inventory/new" element={<RequirePermission moduleId="activities"><LazyPage variant="form"><Inventory /></LazyPage></RequirePermission>} />
                  <Route path="activities/products" element={<Navigate to="/inventory" replace />} />
                  <Route path="activities/hotels" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="hotels" /></LazyPage></RequirePermission>} />
                  <Route path="activities/hotel" element={<Navigate to="/activities/hotels" replace />} />
                  <Route path="activities/rentals" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="rentals" /></LazyPage></RequirePermission>} />
                  <Route path="activities/policies" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="policies" /></LazyPage></RequirePermission>} />
                  <Route path="activities/taxes" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="taxes" /></LazyPage></RequirePermission>} />
                  <Route path="activities/fees" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="fees" /></LazyPage></RequirePermission>} />
                  <Route path="activities/stories" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="stories" /></LazyPage></RequirePermission>} />
                  <Route path="activities/discounts" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="discounts" /></LazyPage></RequirePermission>} />
                  <Route path="activities/flags" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="flags" /></LazyPage></RequirePermission>} />
                  <Route path="activities/alerts" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="alerts" /></LazyPage></RequirePermission>} />
                  <Route path="activities/custom-fields" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="custom-fields" /></LazyPage></RequirePermission>} />
                  <Route path="activities/custom-forms" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="custom-forms" /></LazyPage></RequirePermission>} />
                  <Route path="activities/deals" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><ActivitiesModulePage moduleKey="deals" /></LazyPage></RequirePermission>} />
                  <Route path="customers" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><Customers /></LazyPage></RequirePermission>} />
                  <Route path="orbit-crm/enquiries" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><OrbitCrmModulePage moduleKey="enquiries" /></LazyPage></RequirePermission>} />
                  <Route path="orbit-crm/shared-items" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><OrbitCrmModulePage moduleKey="shared-items" /></LazyPage></RequirePermission>} />
                  <Route path="orbit-crm/templates" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><OrbitCrmModulePage moduleKey="templates" /></LazyPage></RequirePermission>} />
                  <Route path="orbit-crm/feasibility" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><OrbitCrmModulePage moduleKey="feasibility" /></LazyPage></RequirePermission>} />
                  <Route path="orbit-crm/feasibility-template" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><OrbitCrmModulePage moduleKey="feasibility-template" /></LazyPage></RequirePermission>} />
                  <Route path="reviews" element={<RequirePermission moduleId="bookings"><LazyPage variant="cards"><Reviews /></LazyPage></RequirePermission>} />
                  <Route path="agents" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><Agents /></LazyPage></RequirePermission>} />
                  <Route path="accounts/agents" element={<Navigate to="/agents" replace />} />
                  <Route path="accounts/vendors" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><VendorsPage /></LazyPage></RequirePermission>} />
                  <Route path="accounts/vendors/new" element={<RequirePermission moduleId="agents"><LazyPage variant="form"><VendorFormPage /></LazyPage></RequirePermission>} />
                  <Route path="accounts/vendors/:id/edit" element={<RequirePermission moduleId="agents"><LazyPage variant="form"><VendorFormPage /></LazyPage></RequirePermission>} />
                  <Route path="accounts/vendors/:id" element={<RequirePermission moduleId="agents"><LazyPage variant="detail"><VendorDetailPage /></LazyPage></RequirePermission>} />
                  <Route path="accounts/users" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><AccountsModulePage moduleKey="users" /></LazyPage></RequirePermission>} />
                  <Route path="accounts/access" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><AccountsModulePage moduleKey="access" /></LazyPage></RequirePermission>} />
                  <Route path="accounts/seller-monthly-goals" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><AccountsModulePage moduleKey="seller-monthly-goals" /></LazyPage></RequirePermission>} />
                  <Route path="accounts/feasibility-agents" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><AccountsModulePage moduleKey="feasibility-agents" /></LazyPage></RequirePermission>} />
                  <Route path="promotional-banners" element={<RequirePermission moduleId="marketing"><LazyPage variant="cards"><PromotionalBanners /></LazyPage></RequirePermission>} />
                  <Route path="promotional-banners/new" element={<RequirePermission moduleId="marketing"><LazyPage variant="form"><PromotionalBannerForm /></LazyPage></RequirePermission>} />
                  <Route path="promotional-banners/edit/:id" element={<RequirePermission moduleId="marketing"><LazyPage variant="form"><PromotionalBannerForm /></LazyPage></RequirePermission>} />
                  <Route path="marketing/announcement-bar" element={<RequirePermission moduleId="marketing"><LazyPage variant="form"><AnnouncementBarManager /></LazyPage></RequirePermission>} />
                  <Route path="announcement-bar" element={<RequirePermission moduleId="marketing"><LazyPage variant="form"><AnnouncementBarManager /></LazyPage></RequirePermission>} />
                  <Route path="marketing/coupons" element={<RequirePermission moduleId="marketing"><LazyPage variant="table"><CouponsManager /></LazyPage></RequirePermission>} />
                  <Route path="blog" element={<RequirePermission moduleId="content"><LazyPage variant="cards"><Blog /></LazyPage></RequirePermission>} />
                  <Route path="blog/new" element={<RequirePermission moduleId="content"><LazyPage variant="form"><BlogPostForm /></LazyPage></RequirePermission>} />
                  <Route path="blog/:id" element={<RequirePermission moduleId="content"><LazyPage variant="form"><BlogPostForm /></LazyPage></RequirePermission>} />
                  <Route path="storage" element={<RequirePermission moduleId="content"><LazyPage variant="media"><StorageManager /></LazyPage></RequirePermission>} />
                  <Route path="website/builder" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="builder" /></LazyPage></RequirePermission>} />
                  <Route path="website/attractions" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="attractions" /></LazyPage></RequirePermission>} />
                  <Route path="website/attractions-page" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="attractions-page" /></LazyPage></RequirePermission>} />
                  <Route path="website/collections" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="collections" /></LazyPage></RequirePermission>} />
                  <Route path="website/destinations" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="destinations" /></LazyPage></RequirePermission>} />
                  <Route path="website/destination-pages" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="destination-pages" /></LazyPage></RequirePermission>} />
                  <Route path="website/dynamic-landing-pages" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="dynamic-landing-pages" /></LazyPage></RequirePermission>} />
                  <Route path="website/categories" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="category" /></LazyPage></RequirePermission>} />
                  <Route path="website/category" element={<Navigate to="/website/categories" replace />} />
                  <Route path="website/review-pages" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="review-pages" /></LazyPage></RequirePermission>} />
                  <Route path="website/facebook-enquiries" element={<RequirePermission moduleId="appearance"><LazyPage variant="table"><WebsiteModulePage moduleKey="facebook-enquiries" /></LazyPage></RequirePermission>} />
                  <Route path="appearance/website" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><WebsiteSettings /></LazyPage></RequirePermission>} />
                  <Route path="favicon" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><FaviconManagement /></LazyPage></RequirePermission>} />
                  <Route path="appearance/theme" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><ThemeSettings /></LazyPage></RequirePermission>} />
                  <Route path="appearance/menus" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><MenusManager /></LazyPage></RequirePermission>} />
                  <Route path="payments" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><Payments /></LazyPage></RequirePermission>} />
                  <Route path="finance/settlements" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><FinanceModulePage moduleKey="settlements" /></LazyPage></RequirePermission>} />
                  <Route path="finance/invoices" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><FinanceModulePage moduleKey="invoices" /></LazyPage></RequirePermission>} />
                  <Route path="finance/wallet-requests" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><FinanceModulePage moduleKey="wallet-requests" /></LazyPage></RequirePermission>} />
                  <Route path="finance/offline-payment-requests" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><FinanceModulePage moduleKey="offline-payment-requests" /></LazyPage></RequirePermission>} />
                  <Route path="finance/vendor-disputes" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><FinanceModulePage moduleKey="vendor-disputes" /></LazyPage></RequirePermission>} />
                  <Route path="reports" element={<RequirePermission moduleId="reports"><LazyPage variant="dashboard"><Reports /></LazyPage></RequirePermission>} />
                  <Route path="analytics" element={<RequirePermission moduleId="reports"><LazyPage variant="dashboard"><Analytics /></LazyPage></RequirePermission>} />
                  <Route path="support" element={<RequirePermission moduleId="support"><LazyPage variant="table"><Support /></LazyPage></RequirePermission>} />
                  <Route path="integrations" element={<RequirePermission moduleId="settings"><LazyPage variant="cards"><ApiIntegrations /></LazyPage></RequirePermission>} />
                  <Route path="api-keys" element={<RequirePermission moduleId="settings"><LazyPage variant="cards"><ApiIntegrations /></LazyPage></RequirePermission>} />
                  <Route path="settings" element={<RequirePermission moduleId="settings"><LazyPage variant="form"><AdminSettings section="general" /></LazyPage></RequirePermission>} />
                  <Route path="settings/general" element={<RequirePermission moduleId="settings"><LazyPage variant="form"><AdminSettings section="general" /></LazyPage></RequirePermission>} />
                  <Route path="settings/users" element={<RequirePermission moduleId="settings"><LazyPage variant="form"><AdminSettings section="users" /></LazyPage></RequirePermission>} />
                  <Route path="settings/security" element={<RequirePermission moduleId="settings"><LazyPage variant="form"><AdminSettings section="security" /></LazyPage></RequirePermission>} />
                  <Route path="settings/notifications" element={<RequirePermission moduleId="settings"><LazyPage variant="form"><AdminSettings section="notifications" /></LazyPage></RequirePermission>} />
                  <Route path="settings/integrations" element={<RequirePermission moduleId="settings"><LazyPage variant="cards"><ApiIntegrations /></LazyPage></RequirePermission>} />
                  <Route path="custom-domain" element={<Navigate to="/" replace />} />
                  <Route path="website/domain" element={<Navigate to="/" replace />} />
                  <Route path="gemini-logo" element={<RequirePermission moduleId="appearance"><LazyPage variant="cards"><GeminiLogoShowcase /></LazyPage></RequirePermission>} />
                  {/* Catch-all redirect to dashboard */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </ErrorBoundary>
          </BrowserRouter>
        </AdminToastProvider>
      </AdminLoaderProvider>
    </MotionConfig>
  );
}
