import { StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { SettingsProvider } from './contexts/SettingsContext';
import { AuthProvider } from './contexts/AuthContext';
import { WishlistProvider } from './contexts/WishlistContext';
import { BlogProvider } from './contexts/BlogContext';
import { HelmetProvider } from 'react-helmet-async';
import { fetchActiveFavicon, applyFaviconToDocument, FAVICON_STORAGE_KEY } from './utils/faviconManager';
import { startLiveSiteSync } from './utils/adminConfigClient';
import ErrorBoundary from './components/ErrorBoundary';
import TiqseyAdminSplash from './components/TiqseyAdminSplash';
import { dismissAdminBootSplash } from './utils/adminBootSplash';
import { installChunkErrorRecovery, lazyWithRetry } from './utils/chunkRecovery';
import {
  APP_MODE,
  isAdminHost,
  isPublicProductionHost,
  getAdminBasePath,
} from './utils/appConfig';

installChunkErrorRecovery();

// Lazy-load AdminApp only on admin routes so public visitors never download admin code
const AdminApp = lazyWithRetry(() => import('./admin/AdminApp.tsx'));

function Root() {
  const hostname = window.location.hostname;
  const pathname = window.location.pathname;

  const isDedicatedAdmin = APP_MODE === 'admin' || isAdminHost(hostname);
  const isStrictPublic = APP_MODE === 'public' || isPublicProductionHost(hostname);

  const isBlockedAdminPath = isDedicatedAdmin
    ? false
    : isStrictPublic
      ? /^\/(admin|secure-panel)(\/|$)/i.test(pathname)
      : /^\/admin(\/|$)/i.test(pathname);

  const isAdminRoute = isDedicatedAdmin
    ? true
    : !isStrictPublic && /^\/secure-panel(\/|$)/i.test(pathname);

  // Set page title to 404 Not Found when accessing blocked admin paths on public host
  useEffect(() => {
    if (isBlockedAdminPath) {
      document.title = '404 Not Found';
    }
  }, [isBlockedAdminPath]);

  // Immediately clear the admin boot splash if runtime resolves to a non-admin or blocked path
  useEffect(() => {
    if (!isAdminRoute || isBlockedAdminPath) {
      dismissAdminBootSplash(true);
    }
  }, [isAdminRoute, isBlockedAdminPath]);

  // Synchronize live site config, banners, announcement bar, attractions, and favicon in real time
  useEffect(() => {
    if (isBlockedAdminPath) return;

    let stopLiveSync: (() => void) | null = null;
    if (!isAdminRoute) {
      stopLiveSync = startLiveSiteSync();
    } else {
      fetchActiveFavicon().then(applyFaviconToDocument).catch(() => {});
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === FAVICON_STORAGE_KEY && e.newValue) {
        try {
          applyFaviconToDocument(JSON.parse(e.newValue));
        } catch {
          // Ignore malformed storage updates
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      stopLiveSync?.();
    };
  }, [isBlockedAdminPath, isAdminRoute]);

  if (isBlockedAdminPath) {
    return (
      <div className="min-h-screen w-full bg-white text-[#444444] flex flex-col items-center justify-center text-center px-6 font-sans">
        <h1 className="text-[120px] sm:text-[150px] leading-none font-bold tracking-tight text-[#444444]">
          404
        </h1>
        <h2 className="mt-5 mb-3 text-[26px] sm:text-[30px] font-bold text-[#444444]">
          Not Found
        </h2>
        <p className="text-sm text-[#555555]">
          The resource requested could not be found on this server!
        </p>
      </div>
    );
  }

  return (
    <HelmetProvider>
      <SettingsProvider>
        <AuthProvider>
          <WishlistProvider>
            <BlogProvider>
              {isAdminRoute ? (
                <Suspense fallback={<TiqseyAdminSplash label="Loading Tiqsey Admin..." />}>
                  <AdminApp basename={getAdminBasePath()} />
                </Suspense>
              ) : (
                <ErrorBoundary>
                  <App />
                </ErrorBoundary>
              )}
            </BlogProvider>
          </WishlistProvider>
        </AuthProvider>
      </SettingsProvider>
    </HelmetProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
