import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { AdminLoaderProvider } from './contexts/AdminLoaderContext';
import { AdminToastProvider } from './contexts/AdminToastContext';
import { DiamondDotsSpinner } from './components/AdminMotion';
import ErrorBoundary from '../components/ErrorBoundary';
import { getAdminBasePath } from '../utils/appConfig';
import { ensureEditorFontsLoaded } from '../utils/editorFonts';
import { lazyWithRetry } from '../utils/chunkRecovery';

// Route-level code splitting with automatic stale-chunk retry/recovery
const AdminLayout = lazyWithRetry(() => import('./layouts/AdminLayout'));
const AdminSignInPage = lazyWithRetry(() => import('./pages/AdminSignInPage'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Inventory = lazyWithRetry(() => {
  ensureEditorFontsLoaded();
  return import('./pages/Inventory');
});
const Bookings = lazyWithRetry(() => import('./pages/Bookings'));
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
    <div className="min-h-[100dvh] w-full bg-[#0f172a] flex flex-col items-center justify-center gap-3.5">
      <DiamondDotsSpinner size="lg" tone="amber" label={label} />
      <p className="text-xs font-medium text-slate-400 tracking-wide">{label}</p>
    </div>
  );
}

function AdminRouteFallback() {
  return (
    <div className="min-h-[55vh] w-full flex flex-col items-center justify-center gap-3">
      <DiamondDotsSpinner size="md" tone="amber" label="Loading view" />
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tracking-wide">Loading...</p>
    </div>
  );
}

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<AdminRouteFallback />}>{children}</Suspense>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, isAuthReady } = useAuth();

  if (!isAuthReady) {
    return <AdminFullScreenFallback label="Restoring admin session..." />;
  }

  const allowedRoles = new Set(['admin', 'super_admin', 'operations', 'content_editor', 'support']);
  const isAdmin =
    user &&
    (user.email.toLowerCase() === 'admin@tiqsey.com' ||
      user.email.toLowerCase() === 'superadmin@tiqsey.com' ||
      user.email.toLowerCase() === 'bigbakket@gmail.com' ||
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
                  <Route index element={<LazyPage><Dashboard /></LazyPage>} />
                  <Route path="bookings" element={<LazyPage><Bookings /></LazyPage>} />
                  <Route path="inventory" element={<LazyPage><Inventory /></LazyPage>} />
                  <Route path="inventory/edit/:id" element={<LazyPage><Inventory /></LazyPage>} />
                  <Route path="inventory/new" element={<LazyPage><Inventory /></LazyPage>} />
                  <Route path="customers" element={<LazyPage><Customers /></LazyPage>} />
                  <Route path="promotional-banners" element={<LazyPage><PromotionalBanners /></LazyPage>} />
                  <Route path="promotional-banners/new" element={<LazyPage><PromotionalBannerForm /></LazyPage>} />
                  <Route path="promotional-banners/edit/:id" element={<LazyPage><PromotionalBannerForm /></LazyPage>} />
                  <Route path="marketing/announcement-bar" element={<LazyPage><AnnouncementBarManager /></LazyPage>} />
                  <Route path="announcement-bar" element={<LazyPage><AnnouncementBarManager /></LazyPage>} />
                  <Route path="marketing/coupons" element={<LazyPage><CouponsManager /></LazyPage>} />
                  <Route path="blog" element={<LazyPage><Blog /></LazyPage>} />
                  <Route path="blog/new" element={<LazyPage><BlogPostForm /></LazyPage>} />
                  <Route path="blog/:id" element={<LazyPage><BlogPostForm /></LazyPage>} />
                  <Route path="storage" element={<LazyPage><StorageManager /></LazyPage>} />
                  <Route path="appearance/website" element={<LazyPage><WebsiteSettings /></LazyPage>} />
                  <Route path="favicon" element={<LazyPage><FaviconManagement /></LazyPage>} />
                  <Route path="appearance/theme" element={<LazyPage><ThemeSettings /></LazyPage>} />
                  <Route path="appearance/menus" element={<LazyPage><MenusManager /></LazyPage>} />
                  <Route path="payments" element={<LazyPage><Payments /></LazyPage>} />
                  <Route path="reports" element={<LazyPage><Reports /></LazyPage>} />
                  <Route path="analytics" element={<LazyPage><Analytics /></LazyPage>} />
                  <Route path="support" element={<LazyPage><Support /></LazyPage>} />
                  <Route path="integrations" element={<LazyPage><ApiIntegrations /></LazyPage>} />
                  <Route path="api-keys" element={<LazyPage><ApiIntegrations /></LazyPage>} />
                  <Route path="settings" element={<LazyPage><AdminSettings section="general" /></LazyPage>} />
                  <Route path="settings/general" element={<LazyPage><AdminSettings section="general" /></LazyPage>} />
                  <Route path="settings/users" element={<LazyPage><AdminSettings section="users" /></LazyPage>} />
                  <Route path="settings/security" element={<LazyPage><AdminSettings section="security" /></LazyPage>} />
                  <Route path="settings/notifications" element={<LazyPage><AdminSettings section="notifications" /></LazyPage>} />
                  <Route path="settings/integrations" element={<LazyPage><ApiIntegrations /></LazyPage>} />
                  <Route path="custom-domain" element={<Navigate to="/" replace />} />
                  <Route path="website/domain" element={<Navigate to="/" replace />} />
                  <Route path="gemini-logo" element={<LazyPage><GeminiLogoShowcase /></LazyPage>} />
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
