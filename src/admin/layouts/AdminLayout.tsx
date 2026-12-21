import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  Ticket,
  BookOpen,
  Globe,
  LogOut,
  X,
  Search,
  Bell,
  ChevronRight,
  ChevronDown,
  PlaneTakeoff,
  Menu,
  Sparkles,
  CheckCircle2,
  ExternalLink,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { ADMIN_EASE } from '../components/AdminMotion';
import { getLiveSiteUrl } from '../../utils/appConfig';
import UserAvatar from '../../components/UserAvatar';
import { hasModulePermission, isSuperAdminEmail } from '../../shared/rbac';
import {
  ADMIN_NAV_ITEMS,
  AdminNavItem,
  filterNavItemsByRole,
  getActiveParentId,
  hasActiveChild,
  isNavItemMatch,
  resolveAdminBreadcrumbs,
  resolveEffectiveAdminRole,
} from '../config/navigationConfig';
import { prefetchAdminRoute } from '../config/routePrefetch';
import { dismissAdminBootSplash } from '../../utils/adminBootSplash';

const SIDEBAR_EXPANDED_STORAGE_KEY = 'tiqsey_admin_sidebar_expanded_v1';
const SIDEBAR_COLLAPSED_STORAGE_KEY = 'tiqsey_admin_sidebar_collapsed_v1';

const ROLE_DISPLAY_LABEL: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Super Admin',
  operations: 'Operations',
  content_editor: 'Content Editor',
  support: 'Support',
};

function readInitialExpandedMenus(pathname: string): Record<string, boolean> {
  const defaults: Record<string, boolean> = {
    bookings: false,
    activities: false,
    'orbit-crm': false,
    accounts: false,
    finance: false,
    reports: false,
    marketing: false,
    content: false,
    appearance: false,
    settings: false,
  };

  const activeParent = getActiveParentId(pathname, ADMIN_NAV_ITEMS);
  if (activeParent) {
    defaults[activeParent] = true;
    return defaults;
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(SIDEBAR_EXPANDED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const firstOpenKey = Object.keys(defaults).find((key) => parsed[key] === true);
          if (firstOpenKey) {
            defaults[firstOpenKey] = true;
          }
        }
      }
    } catch {
      // Ignore malformed localStorage state
    }
  }

  return defaults;
}

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage read errors
  }
  // Default to compact icon rail on tablet widths (768px - 1023px), full 260px on desktop
  return window.innerWidth >= 768 && window.innerWidth < 1024;
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialSidebarCollapsed);
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>(() =>
    readInitialExpandedMenus(location.pathname)
  );
  const [globalSearch, setGlobalSearch] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const isSuperAdmin = useMemo(
    () => Boolean(user?.isSuperAdmin) || isSuperAdminEmail(user?.email),
    [user?.isSuperAdmin, user?.email]
  );

  const effectiveRole = useMemo(
    () => resolveEffectiveAdminRole(user?.role, user?.email),
    [user?.role, user?.email]
  );

  const visibleNavItems = useMemo(
    () => filterNavItemsByRole(ADMIN_NAV_ITEMS, user?.role, user?.email, user?.permissions, isSuperAdmin),
    [user?.role, user?.email, user?.permissions, isSuperAdmin]
  );

  const breadcrumbs = useMemo(
    () => resolveAdminBreadcrumbs(location.pathname, location.search, visibleNavItems),
    [location.pathname, location.search, visibleNavItems]
  );

  const canViewSettings = hasModulePermission(user?.permissions, 'settings', 'view', isSuperAdmin);

  const isCollapsed = sidebarCollapsed;
  const roleLabel = isSuperAdmin
    ? 'Super Admin'
    : user?.agentRoleName || ROLE_DISPLAY_LABEL[effectiveRole] || 'Team Agent';

  // Fade out pre-React boot splash smoothly once the admin shell has painted
  useEffect(() => {
    dismissAdminBootSplash();
  }, []);

  // Persist expanded parent sections across reloads (supports multiple open sections)
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_EXPANDED_STORAGE_KEY, JSON.stringify(expandedMenus));
    } catch {
      // Ignore storage quota errors
    }
  }, [expandedMenus]);

  // Auto-expand the active parent group on direct navigation, refresh, or browser back/forward
  useEffect(() => {
    const activeParent = getActiveParentId(location.pathname, visibleNavItems);
    if (activeParent) {
      setExpandedMenus((prev) => {
        if (prev[activeParent] && Object.values(prev).filter(Boolean).length === 1) {
          return prev;
        }
        const next: Record<string, boolean> = {};
        for (const key of Object.keys(prev)) {
          next[key] = key === activeParent;
        }
        next[activeParent] = true;
        return next;
      });
    }
    setMobileMenuOpen(false);
  }, [location.pathname, visibleNavItems]);

  const handleToggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Global keyboard shortcut for search (Cmd+K or Ctrl+K) & Escape to close popovers/drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowNotifications(false);
        setShowUserMenu(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Click outside to close header popovers
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    if (showNotifications || showUserMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifications, showUserMenu]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = globalSearch.trim();
    if (!query) return;

    const lower = query.toLowerCase();
    if (
      lower.startsWith('tiq-') ||
      lower.startsWith('ord-') ||
      lower.startsWith('od') ||
      lower.startsWith('bk') ||
      lower.startsWith('pnr') ||
      lower.startsWith('tqx-')
    ) {
      navigate(`/bookings?search=${encodeURIComponent(query)}`);
    } else if (lower.includes('announcement') || lower.includes('sale bar') || lower.includes('top bar')) {
      navigate('/marketing/announcement-bar');
    } else if (lower.includes('coupon') || lower.includes('discount') || lower.includes('code')) {
      navigate('/marketing/coupons');
    } else if (lower.includes('banner') || lower.includes('promo')) {
      navigate('/promotional-banners');
    } else if (lower.includes('customer') || lower.includes('guest')) {
      navigate('/customers');
    } else if (lower.includes('favicon') || lower.includes('logo') || lower.includes('icon')) {
      navigate('/favicon');
    } else if (lower.includes('theme')) {
      navigate('/appearance/theme');
    } else if (lower.includes('menu') || lower.includes('nav')) {
      navigate('/appearance/menus');
    } else if (lower.includes('website') || lower.includes('seo')) {
      navigate('/appearance/website');
    } else if (lower.includes('payment') || lower.includes('receipt') || lower.includes('payout')) {
      navigate('/payments');
    } else if (lower.includes('report') || lower.includes('revenue')) {
      navigate('/reports');
    } else if (lower.includes('analytic')) {
      navigate('/analytics');
    } else if (lower.includes('audit') || lower.includes('activity log')) {
      navigate('/agents?tab=logs');
    } else if (lower.includes('agent') || lower.includes('employee') || lower.includes('staff')) {
      navigate('/agents');
    } else if (lower.includes('role') || lower.includes('permission')) {
      navigate('/agents?tab=roles');
    } else if (lower.includes('support') || lower.includes('ticket') || lower.includes('help')) {
      navigate('/support');
    } else if (
      lower.includes('api') ||
      lower.includes('key') ||
      lower.includes('integration') ||
      lower.includes('stripe') ||
      lower.includes('paypal') ||
      lower.includes('smtp') ||
      lower.includes('oauth') ||
      lower.includes('maps') ||
      lower.includes('getyourguide') ||
      lower.includes('supabase')
    ) {
      navigate('/integrations');
    } else if (lower.includes('admin user')) {
      navigate('/settings/users');
    } else if (lower.includes('security') || lower.includes('https') || lower.includes('session')) {
      navigate('/settings/security');
    } else if (lower.includes('notification') || lower.includes('alert') || lower.includes('digest')) {
      navigate('/settings/notifications');
    } else if (lower.includes('setting') || lower.includes('currency') || lower.includes('tax') || lower.includes('general')) {
      navigate('/settings/general');
    } else if (lower.includes('storage') || lower.includes('bucket') || lower.includes('media')) {
      navigate('/storage');
    } else if (lower.includes('blog') || lower.includes('post')) {
      navigate('/blog');
    } else {
      navigate(`/inventory?search=${encodeURIComponent(query)}`);
    }
  };

  const toggleMenu = (key: string) => {
    setExpandedMenus((prev) => {
      const willOpen = !prev[key];
      const next: Record<string, boolean> = {};
      for (const k of Object.keys(prev)) {
        next[k] = false;
      }
      next[key] = willOpen;
      return next;
    });
  };

  const liveSiteUrl = getLiveSiteUrl();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const renderPrimaryNavItem = (item: AdminNavItem, collapsed: boolean, isMobile: boolean) => {
    const Icon = item.icon;
    const layoutScope = isMobile ? 'admin-mobile-active-nav' : 'admin-desktop-active-nav';

    // Standalone primary tab (no subtabs)
    if (!item.children || item.children.length === 0) {
      const isActive = isNavItemMatch(location.pathname, item);
      return (
        <NavLink
          key={item.id}
          to={item.path || '/'}
          end={item.path === '/'}
          onMouseEnter={() => prefetchAdminRoute(item.path)}
          onFocus={() => prefetchAdminRoute(item.path)}
          onTouchStart={() => prefetchAdminRoute(item.path)}
          onClick={() => setMobileMenuOpen(false)}
          title={collapsed ? item.label : undefined}
          aria-current={isActive ? 'page' : undefined}
          className={`relative flex items-center text-[13.5px] transition-all duration-150 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
            collapsed
              ? 'justify-center mx-auto w-10 h-10 rounded-xl'
              : `w-full gap-3 px-3 ${isMobile ? 'min-h-[44px]' : 'h-10'} rounded-xl`
          } ${
            isActive
              ? 'text-white font-semibold'
              : 'text-slate-300 hover:bg-white/[0.08] hover:text-white font-medium active:scale-[0.99]'
          }`}
        >
          {isActive && (
            <motion.span
              layoutId={layoutScope}
              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
              className="absolute inset-0 rounded-xl bg-sky-500/20 border border-sky-400/40 shadow-xs shadow-sky-500/10 pointer-events-none"
            />
          )}
          {isActive && !collapsed && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-sky-400 z-10"
            />
          )}
          <Icon
            className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
              isActive ? 'text-sky-300' : 'text-slate-400 group-hover:text-white'
            }`}
            strokeWidth={1.9}
          />
          {!collapsed && (
            <span className="relative z-10 whitespace-nowrap leading-none">{item.label}</span>
          )}
        </NavLink>
      );
    }

    // Expandable parent tab with subtabs
    const isExpanded = Boolean(expandedMenus[item.id]);
    const isParentActive = hasActiveChild(location.pathname, item);
    const submenuId = `${isMobile ? 'mobile' : 'desktop'}-submenu-${item.id}`;

    return (
      <div key={item.id} className="space-y-0.5">
        <button
          type="button"
          onClick={() => {
            if (collapsed) {
              setSidebarCollapsed(false);
              try {
                localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, 'false');
              } catch {
                // Ignore storage errors
              }
              setExpandedMenus((prev) => {
                const next: Record<string, boolean> = {};
                for (const k of Object.keys(prev)) {
                  next[k] = false;
                }
                next[item.id] = true;
                return next;
              });
            } else {
              toggleMenu(item.id);
            }
          }}
          aria-expanded={!collapsed && isExpanded}
          aria-controls={submenuId}
          title={collapsed ? item.label : undefined}
          className={`relative flex items-center text-[13.5px] transition-all duration-150 cursor-pointer w-full group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
            collapsed
              ? 'justify-center mx-auto w-10 h-10 rounded-xl'
              : `justify-between px-3 ${isMobile ? 'min-h-[44px]' : 'h-10'} rounded-xl`
          } ${
            isParentActive
              ? 'bg-white/[0.09] text-white font-semibold border border-white/[0.10]'
              : isExpanded && !collapsed
              ? 'bg-white/[0.04] text-slate-100 font-medium hover:bg-white/[0.08]'
              : 'text-slate-300 hover:bg-white/[0.08] hover:text-white font-medium active:scale-[0.99]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Icon
              className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                isParentActive
                  ? 'text-sky-400'
                  : isExpanded && !collapsed
                  ? 'text-slate-200'
                  : 'text-slate-400 group-hover:text-white'
              }`}
              strokeWidth={1.9}
            />
            {!collapsed && (
              <span className="whitespace-nowrap leading-none">{item.label}</span>
            )}
          </div>

          {collapsed && isParentActive && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-sky-400"
            />
          )}

          {!collapsed && (
            <div className="flex items-center gap-1.5 shrink-0">
              {isParentActive && !isExpanded && (
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              )}
              <ChevronRight
                className={`w-4 h-4 transition-transform duration-200 shrink-0 ${
                  isExpanded ? 'rotate-90 text-slate-200' : 'rotate-0 text-slate-400 group-hover:text-white'
                }`}
              />
            </div>
          )}
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && !collapsed && (
            <motion.div
              id={submenuId}
              role="region"
              aria-label={`${item.label} submenu`}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="ml-4 pl-2.5 pr-0.5 py-1 border-l border-slate-700/75 space-y-0.5">
                {item.children.map((child) => {
                  const ChildIcon = child.icon;
                  const isChildActive = isNavItemMatch(location.pathname, child);
                  return (
                    <NavLink
                      key={child.id}
                      to={child.path}
                      onMouseEnter={() => prefetchAdminRoute(child.path)}
                      onFocus={() => prefetchAdminRoute(child.path)}
                      onTouchStart={() => prefetchAdminRoute(child.path)}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isChildActive ? 'page' : undefined}
                      className={`relative flex items-center gap-2.5 px-2.5 ${
                        isMobile ? 'min-h-[40px]' : 'h-9'
                      } rounded-lg text-[13px] transition-all duration-150 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                        isChildActive
                          ? 'text-white font-semibold'
                          : 'text-slate-300/90 hover:text-white hover:bg-white/[0.06] font-medium'
                      }`}
                    >
                      {isChildActive && (
                        <motion.span
                          layoutId={layoutScope}
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg bg-sky-500/20 border border-sky-400/40 shadow-xs shadow-sky-500/10 pointer-events-none"
                        />
                      )}
                      {isChildActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-sky-400 z-10"
                        />
                      )}
                      <ChildIcon
                        className={`relative z-10 w-[15px] h-[15px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                          isChildActive
                            ? child.iconAccentClass || 'text-sky-300'
                            : child.iconAccentClass
                            ? `${child.iconAccentClass} opacity-80 group-hover:opacity-100`
                            : 'text-slate-400 group-hover:text-slate-200'
                        }`}
                        strokeWidth={1.85}
                      />
                      <span
                        title={child.label}
                        className="relative z-10 min-w-0 truncate whitespace-nowrap leading-none"
                      >
                        {child.label}
                      </span>
                    </NavLink>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const renderSidebarContent = (collapsed: boolean, isMobile: boolean) => {
    const groupedSections: Array<{ label: string | null; items: AdminNavItem[] }> = [];
    for (const item of visibleNavItems) {
      const sec = item.section || null;
      const lastGroup = groupedSections[groupedSections.length - 1];
      if (lastGroup && lastGroup.label === sec) {
        lastGroup.items.push(item);
      } else {
        groupedSections.push({ label: sec, items: [item] });
      }
    }

    return (
      <div className="flex-1 flex flex-col min-h-0 select-none">
        <nav
          aria-label={isMobile ? 'Mobile admin navigation' : 'Primary admin navigation'}
          className="flex-1 px-2.5 py-3 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#0b1120]/40 via-transparent to-[#020617]/50 [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.28)_transparent]"
        >
          {groupedSections.map((group, groupIndex) => (
            <div
              key={group.label || `group-${groupIndex}`}
              className={groupIndex > 0 ? 'mt-3.5 pt-3 border-t border-slate-800/70' : ''}
            >
              {!collapsed && group.label && group.label !== 'Overview' && (
                <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  {group.label}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => renderPrimaryNavItem(item, collapsed, isMobile))}
              </div>
            </div>
          ))}
        </nav>
      </div>
    );
  };

  return (
    <div className="tiqsey-admin-shell flex flex-col h-[100dvh] bg-[#F8F9FC] dark:bg-slate-950 font-sans antialiased text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top Header */}
      <header className="h-14 md:h-13 bg-gradient-to-r from-[#1e40af] via-[#2563eb] to-[#0284c7] dark:from-[#0f172a] dark:via-[#1e3a5f] dark:to-[#0284c7] border-b border-white/20 dark:border-slate-800 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 lg:px-5 z-30 shrink-0 relative shadow-sm">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          {/* Mobile Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="w-10 h-10 flex items-center justify-center text-blue-100 hover:text-white md:hidden hover:bg-white/10 rounded-xl shrink-0 cursor-pointer active:scale-95"
          >
            <Menu className="w-5 h-5" strokeWidth={2.2} />
          </button>

          {/* Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-white shrink-0 flex items-center justify-center w-8 h-8 rounded-lg bg-white/15 backdrop-blur-xs shadow-inner">
              <PlaneTakeoff className="w-4.5 h-4.5 sm:w-5 sm:h-5" strokeWidth={2.5} />
            </div>
            <span className="text-base sm:text-lg font-black tracking-wider text-white">TIQSEY</span>
          </div>

          {/* Desktop & Tablet Sidebar Collapse Toggle */}
          <button
            type="button"
            onClick={handleToggleSidebarCollapsed}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-blue-100 hover:text-white hidden md:flex items-center justify-center hover:bg-white/10 rounded-lg transition-all duration-150 shrink-0 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-5 h-5" strokeWidth={2} />
            ) : (
              <PanelLeftClose className="w-5 h-5" strokeWidth={2} />
            )}
          </button>
        </div>

        {/* Global Search Bar (Tablet & Desktop) */}
        <div className="hidden md:block flex-1 max-w-md mx-2 lg:mx-6 min-w-0">
          <form onSubmit={handleGlobalSearch} className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-3.5 w-3.5 text-slate-400 group-focus-within:text-sky-600 transition-colors" />
            </div>
            <input
              ref={searchInputRef}
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              className="block w-full pl-9 pr-14 py-1.5 border border-white/25 rounded-xl leading-5 bg-white/95 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 focus:bg-white text-xs transition-all duration-150 shadow-xs group-hover:bg-white"
              placeholder="Search PNR, order ID, activities, settings..."
            />
            <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none">
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-slate-100 border border-slate-200 rounded">
                ⌘K
              </kbd>
            </div>
          </form>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 relative shrink-0">
          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !mobileSearchOpen;
              setMobileSearchOpen(next);
              if (next) {
                setTimeout(() => mobileSearchInputRef.current?.focus(), 60);
              }
            }}
            aria-label="Toggle search"
            className="md:hidden w-10 h-10 flex items-center justify-center text-blue-100 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer active:scale-95"
          >
            {mobileSearchOpen ? <X className="w-4.5 h-4.5" /> : <Search className="w-4.5 h-4.5" />}
          </button>

          <a
            href={liveSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-xl text-xs font-bold text-white bg-white/15 hover:bg-white/25 transition-all duration-150 border border-white/25 shadow-xs hover:shadow-sm active:scale-95"
            title="Open Live Public Website in New Tab"
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Live Site</span>
            <ExternalLink className="w-3 h-3 opacity-70 hidden sm:inline" />
          </a>

          {/* Notifications Dropdown */}
          <div className="relative" ref={notificationRef}>
            <button
              type="button"
              onClick={() => {
                setShowUserMenu(false);
                setShowNotifications(!showNotifications);
              }}
              aria-label="Notifications"
              className="relative w-10 h-10 flex items-center justify-center text-blue-100 hover:text-white hover:bg-white/10 rounded-xl transition-all duration-150 cursor-pointer active:scale-95"
              title="Notifications"
            >
              <span className="absolute top-2 right-2 block h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#2563eb]" />
              <Bell className="w-4.5 h-4.5" />
            </button>

            <AnimatePresence>
              {showNotifications && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -8 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[calc(100vw-24px)] max-w-[340px] sm:w-84 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xl z-50 p-4"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      System Updates & Alerts
                    </span>
                    {canViewSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotifications(false);
                          navigate('/settings/notifications');
                        }}
                        className="text-[11px] font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        Preferences
                      </button>
                    )}
                  </div>
                  <div className="py-2.5 space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 transition-colors">
                      <p className="font-bold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        Promotional Banners Live
                      </p>
                      <p className="text-[11px] text-sky-700 dark:text-sky-400 mt-1">
                        Ready-made graphics and interactive coupons are active on the storefront.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 transition-colors">
                      <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        Inventory Catalog Synced
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        All tour products, variants, and pricing tiers synchronized with storage.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Admin Account & Logout Dropdown */}
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowNotifications(false);
                setShowUserMenu(!showUserMenu);
              }}
              aria-label="Admin account menu"
              aria-expanded={showUserMenu}
              className="inline-flex items-center gap-2 pl-1.5 pr-2 sm:pr-2.5 min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-all duration-150 shadow-xs hover:shadow-sm cursor-pointer active:scale-95"
              title={`${user?.name || 'System Admin'} (${roleLabel})`}
            >
              <div className="w-7 h-7 rounded-full shrink-0 overflow-hidden">
                <UserAvatar
                  src={user?.avatarUrl}
                  name={user?.name || 'Team Member'}
                  imgClassName="w-7 h-7 rounded-full object-cover ring-1 ring-white/30"
                  fallbackClassName="w-7 h-7 rounded-full bg-gradient-to-tr from-sky-400 to-blue-700 text-white flex items-center justify-center ring-1 ring-white/30 shadow-xs"
                  iconClassName="w-3.5 h-3.5"
                />
              </div>
              <div className="hidden lg:flex flex-col items-start leading-tight text-left max-w-[140px]">
                <span className="text-xs font-bold text-white truncate w-full">
                  {user?.name || 'Team Member'}
                </span>
                <span className="text-[10px] text-blue-100/90 flex items-center gap-1 font-mono truncate w-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block shrink-0" />
                  <span className="truncate">{roleLabel}</span>
                </span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-white/80 transition-transform duration-150 shrink-0 ${
                  showUserMenu ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>

            <AnimatePresence>
              {showUserMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -8 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[calc(100vw-24px)] max-w-[260px] sm:w-60 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden"
                >
                  <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5 bg-slate-50/70 dark:bg-slate-800/40">
                    <div className="w-9 h-9 rounded-full shrink-0 overflow-hidden">
                      <UserAvatar
                        src={user?.avatarUrl}
                        name={user?.name || 'Team Member'}
                        imgClassName="w-9 h-9 rounded-full object-cover shadow-xs"
                        fallbackClassName="w-9 h-9 rounded-full bg-gradient-to-tr from-sky-500 to-blue-600 text-white flex items-center justify-center shadow-xs"
                        iconClassName="w-4 h-4"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {user?.name || 'Team Member'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user?.email || 'admin@tiqsey.com'}
                      </p>
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-1 mt-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block shrink-0" />
                        <span className="truncate">{roleLabel}</span>
                      </p>
                    </div>
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    {canViewSettings && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            navigate('/settings/general');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>General Settings</span>
                        </button>

                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>Logout</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Expandable Mobile Global Search Bar */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2.5 z-20 overflow-hidden shrink-0"
          >
            <form
              onSubmit={(e) => {
                handleGlobalSearch(e);
                setMobileSearchOpen(false);
              }}
              className="relative flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={mobileSearchInputRef}
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  className="block w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  placeholder="Search PNR, order, activities, settings..."
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-4 bg-blue-600 text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer"
              >
                Go
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Shell Viewport */}
      <div className="flex flex-1 overflow-hidden">
        {/* Desktop & Tablet Collapsible Sidebar (260px expanded / 72px collapsed) */}
        <aside
          className={`bg-gradient-to-b from-[#0b1120] via-[#0f172a] to-[#020617] dark:from-[#020617] dark:via-[#0b1120] dark:to-[#020617] hidden md:flex flex-col h-full shrink-0 shadow-lg border-r border-slate-800/60 transition-[width] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
            isCollapsed ? 'w-[72px]' : 'w-[260px]'
          }`}
        >
          {renderSidebarContent(isCollapsed, false)}
        </aside>

        {/* Mobile Slide-out Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 md:hidden flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-[280px] max-w-[85vw] h-full bg-gradient-to-b from-[#0b1120] via-[#0f172a] to-[#020617] flex flex-col shadow-2xl z-10 pb-safe overflow-hidden"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80 shrink-0">
                  <div className="flex items-center gap-2">
                    <PlaneTakeoff className="w-5 h-5 text-sky-400" />
                    <span className="font-extrabold text-white text-base tracking-wide">
                      TIQSEY ADMIN
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {renderSidebarContent(false, true)}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <div className="relative flex-1 flex flex-col h-full overflow-hidden min-w-0 bg-[#F8F9FC] dark:bg-slate-950">
          {/* Breadcrumbs Bar */}
          <div className="min-h-[36px] py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 px-3 sm:px-4 lg:px-5 shrink-0 shadow-xs">
            <nav
              className="flex text-xs font-medium text-slate-500 overflow-x-auto no-scrollbar min-w-0"
              aria-label="Breadcrumb"
            >
              <ol className="inline-flex items-center space-x-1 md:space-x-1.5 whitespace-nowrap">
                {breadcrumbs.map((crumb, index) => (
                  <li key={`${crumb.name}-${index}`} className="inline-flex items-center">
                    {index > 0 && <ChevronRight className="w-3 h-3 mx-1 text-slate-400 shrink-0" />}
                    <NavLink
                      to={crumb.path}
                      className={`flex items-center gap-1 transition-colors duration-150 ${
                        index === breadcrumbs.length - 1
                          ? 'text-slate-900 dark:text-white font-semibold pointer-events-none'
                          : 'hover:text-blue-600 dark:hover:text-sky-400 cursor-pointer'
                      }`}
                    >
                      {crumb.icon && <crumb.icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      <span>{crumb.name}</span>
                    </NavLink>
                  </li>
                ))}
              </ol>
            </nav>
          </div>

          {/* Page Content with Smooth Instant Route Transitions (No Blank Exit Gap) */}
          <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 pb-24 md:pb-8 lg:pt-4 lg:px-5">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0.92, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: ADMIN_EASE }}
              className="w-full min-w-0 min-h-full flex flex-col"
            >
              <Outlet />
            </motion.div>
          </main>

          {/* Admin Mobile Bottom Quick-Nav Bar (permission-filtered) */}
          <nav
            aria-label="Admin mobile quick navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
          >
            <div className="flex items-center justify-around h-16 px-1">
              {hasModulePermission(user?.permissions, 'dashboard', 'view', isSuperAdmin) && (
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) =>
                    `flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-blue-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <LayoutDashboard className="w-5 h-5" />
                  <span>Dashboard</span>
                </NavLink>
              )}
              {hasModulePermission(user?.permissions, 'bookings', 'view', isSuperAdmin) && (
                <NavLink
                  to="/bookings"
                  className={({ isActive }) =>
                    `flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-blue-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <Calendar className="w-5 h-5" />
                  <span>Bookings</span>
                </NavLink>
              )}
              {hasModulePermission(user?.permissions, 'activities', 'view', isSuperAdmin) && (
                <NavLink
                  to="/inventory"
                  className={({ isActive }) =>
                    `flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-blue-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <Ticket className="w-5 h-5" />
                  <span>Activities</span>
                </NavLink>
              )}
              {hasModulePermission(user?.permissions, 'content', 'view', isSuperAdmin) && (
                <NavLink
                  to="/blog"
                  className={({ isActive }) =>
                    `flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[10px] font-bold transition-colors ${
                      isActive ? 'text-blue-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <BookOpen className="w-5 h-5" />
                  <span>Blog</span>
                </NavLink>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Menu className="w-5 h-5" />
                <span>Menu</span>
              </button>
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
}
