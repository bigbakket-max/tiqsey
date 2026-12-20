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
const Bookings = lazyWithRetry(() => import('./pages/Bookings'));
const NewOfflineBooking = lazyWithRetry(() => import('./pages/NewOfflineBooking'));
const NewCustomBooking = lazyWithRetry(() => import('./pages/NewCustomBooking'));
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
const Agents = lazyWithRetry(() => import('./pages/Agents'));
const CouponsManager = lazyWithRetry(() => import('./pages/CouponsManager'));
const WebsiteSettings = lazyWithRetry(() => import('./pages/WebsiteSettings'));
const ThemeSettings = lazyWithRetry(() => import('./pages/ThemeSettings'));
const MenusManager = lazyWithRetry(() => import('./pages/MenusManager'));
const Payments = lazyWithRetry(() => import('./pages/Payments'));
const Reports = lazyWithRetry(() => import('./pages/Reports'));
const Support = lazyWithRetry(() => import('./pages/Support'));
const ApiIntegrations = lazyWithRetry(() => import('./pages/ApiIntegrations'));
const AdminSettings = lazyWithRetry(() => import('./pages/AdminSettings'));

function AdminFullScreenFallback({ label = 'Loading Tiqsey Admin...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="min-h-[100dvh] w-full bg-slate-50 dark:bg-[#0f172a] flex flex-col items-center justify-center px-6"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="w-11 h-11 rounded-2xl bg-[#0b66f5] text-white flex items-center justify-center shadow-sm">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
            <path d="M12 12l8-4.5" />
            <path d="M12 12v9" />
            <path d="M12 12L4 7.5" />
          </svg>
        </div>

        <div className="text-center space-y-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
            Tiqsey Admin
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
        </div>

        <div className="relative w-36 h-[3px] rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="absolute inset-0 bg-[#0b66f5] dark:bg-blue-400 rounded-full tiqsey-bar-primary" />
          <div className="absolute inset-0 bg-[#0b66f5] dark:bg-blue-400 rounded-full tiqsey-bar-secondary" />
        </div>
      </div>
    </div>
  );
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
    return <AdminFullScreenFallback label="Restoring admin session..." />;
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
      <Suspense fallback={<AdminFullScreenFallback label="Loading sign in..." />}>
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
                  <Route path="bookings/new-offline" element={<RequirePermission moduleId="bookings"><LazyPage variant="form"><NewOfflineBooking /></LazyPage></RequirePermission>} />
                  <Route path="bookings/new-custom" element={<RequirePermission moduleId="bookings"><LazyPage variant="form"><NewCustomBooking /></LazyPage></RequirePermission>} />
                  <Route path="inventory" element={<RequirePermission moduleId="activities"><LazyPage variant="table"><Inventory /></LazyPage></RequirePermission>} />
                  <Route path="inventory/edit/:id" element={<RequirePermission moduleId="activities"><LazyPage variant="form"><Inventory /></LazyPage></RequirePermission>} />
                  <Route path="inventory/new" element={<RequirePermission moduleId="activities"><LazyPage variant="form"><Inventory /></LazyPage></RequirePermission>} />
                  <Route path="customers" element={<RequirePermission moduleId="customers"><LazyPage variant="table"><Customers /></LazyPage></RequirePermission>} />
                  <Route path="reviews" element={<RequirePermission moduleId="bookings"><LazyPage variant="cards"><Reviews /></LazyPage></RequirePermission>} />
                  <Route path="agents" element={<RequirePermission moduleId="agents"><LazyPage variant="table"><Agents /></LazyPage></RequirePermission>} />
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
                  <Route path="appearance/website" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><WebsiteSettings /></LazyPage></RequirePermission>} />
                  <Route path="favicon" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><FaviconManagement /></LazyPage></RequirePermission>} />
                  <Route path="appearance/theme" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><ThemeSettings /></LazyPage></RequirePermission>} />
                  <Route path="appearance/menus" element={<RequirePermission moduleId="appearance"><LazyPage variant="form"><MenusManager /></LazyPage></RequirePermission>} />
                  <Route path="payments" element={<RequirePermission moduleId="payments"><LazyPage variant="table"><Payments /></LazyPage></RequirePermission>} />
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
