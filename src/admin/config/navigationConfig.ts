import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Calendar,
  Ticket,
  Users,
  UsersRound,
  Star,
  Megaphone,
  Sparkles,
  BellRing,
  Tag,
  FileText,
  BookOpen,
  HardDrive,
  Palette,
  Globe,
  Image as ImageIcon,
  SlidersHorizontal,
  ListTree,
  CreditCard,
  BarChart3,
  FileBarChart2,
  LineChart,
  Headphones,
  Settings,
  Sliders,
  UserCog,
  ShieldCheck,
  Bell,
  KeyRound,
  Package,
  BedDouble,
  ScrollText,
  Landmark,
  Receipt,
  Heart,
  BadgePercent,
  Flag,
  Siren,
  Type,
  ListChecks,
  Store,
  UserRound,
  Target,
  Briefcase,
  CheckCircle2,
  ArrowLeftRight,
  FileCheck2,
  Wallet,
  ClipboardList,
  Network,
  CalendarClock,
  Share2,
  Files,
  ClipboardCheck,
  ShoppingBag,
  ListTodo,
  RotateCcw,
  PieChart,
  PenTool,
  FerrisWheel,
  FolderKanban,
  MapPin,
  Map,
  LayoutTemplate,
  LayoutGrid,
  MessageSquareQuote,
  AlignLeft,
} from 'lucide-react';
import {
  hasModulePermission,
  isSuperAdminEmail,
  type PermissionMatrix,
  type RbacModuleId,
} from '../../shared/rbac';

export type AdminPermissionRole =
  | 'admin'
  | 'super_admin'
  | 'admin_manager'
  | 'booking_manager'
  | 'booking_agent'
  | 'customer_support'
  | 'content_manager'
  | 'finance_manager'
  | 'operations'
  | 'content_editor'
  | 'support';

export interface AdminNavChildItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  /** Exact paths that mark this subtab active (no sub-path matching). */
  exactPaths?: string[];
  /** Path prefixes that mark this subtab active (matches exact path or `prefix/...`). */
  prefixPaths?: string[];
  /** Path prefixes excluded from matching so sibling subtabs don't co-highlight. */
  excludePaths?: string[];
  /** Roles allowed to view this subtab. Omit to allow all authenticated admins. */
  allowedRoles?: AdminPermissionRole[];
  /** Granular RBAC module permission required to view this subtab. */
  moduleId?: RbacModuleId;
  /** Optional subtle icon tint for quick visual scanning. */
  iconAccentClass?: string;
}

export interface AdminNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Optional sidebar section group heading for clean visual hierarchy. */
  section?: 'Overview' | 'Operations' | 'CRM & Accounts' | 'Finance & Analytics' | 'Growth & Website' | 'System';
  /** Direct destination for standalone primary tabs (omitted for expandable parents). */
  path?: string;
  exactPaths?: string[];
  prefixPaths?: string[];
  excludePaths?: string[];
  allowedRoles?: AdminPermissionRole[];
  /** Granular RBAC module permission required to view this section. */
  moduleId?: RbacModuleId;
  children?: AdminNavChildItem[];
}

export interface AdminBreadcrumbItem {
  name: string;
  path: string;
  icon?: LucideIcon;
}

/**
 * Single source of truth for the organized Tiqsey Admin navigation hierarchy.
 * All routes and aliases are preserved with zero duplicate standalone entries.
 */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    section: 'Overview',
    path: '/',
    icon: LayoutDashboard,
    exactPaths: ['/', '/dashboard', ''],
    moduleId: 'dashboard',
  },
  {
    id: 'bookings',
    label: 'Bookings',
    section: 'Operations',
    icon: Calendar,
    allowedRoles: ['super_admin', 'admin', 'operations', 'support'],
    moduleId: 'bookings',
    children: [
      {
        id: 'bookings-orders',
        label: 'Orders',
        path: '/bookings',
        icon: ShoppingBag,
        prefixPaths: ['/bookings', '/orders'],
        excludePaths: [
          '/bookings/tasks',
          '/bookings/escalation-requests',
          '/bookings/refund-requests',
          '/bookings/reviews',
          '/bookings/attribution',
        ],
        moduleId: 'bookings',
      },
      {
        id: 'bookings-tasks',
        label: 'Tasks',
        path: '/bookings/tasks',
        icon: ListTodo,
        prefixPaths: ['/bookings/tasks'],
        moduleId: 'bookings',
      },
      {
        id: 'bookings-escalation-requests',
        label: 'Escalation Requests',
        path: '/bookings/escalation-requests',
        icon: Siren,
        prefixPaths: ['/bookings/escalation-requests'],
        moduleId: 'bookings',
      },
      {
        id: 'bookings-refund-requests',
        label: 'Refund Requests',
        path: '/bookings/refund-requests',
        icon: RotateCcw,
        prefixPaths: ['/bookings/refund-requests'],
        moduleId: 'bookings',
      },
      {
        id: 'bookings-reviews',
        label: 'Reviews',
        path: '/reviews',
        icon: Star,
        prefixPaths: ['/reviews', '/bookings/reviews'],
        moduleId: 'bookings',
      },
      {
        id: 'bookings-attribution',
        label: 'Attribution',
        path: '/bookings/attribution',
        icon: PieChart,
        prefixPaths: ['/bookings/attribution'],
        moduleId: 'bookings',
      },
    ],
  },
  {
    id: 'activities',
    label: 'Activities',
    section: 'Operations',
    icon: Ticket,
    allowedRoles: ['super_admin', 'admin', 'operations', 'content_editor'],
    moduleId: 'activities',
    children: [
      {
        id: 'activities-products',
        label: 'Products',
        path: '/inventory',
        icon: Package,
        prefixPaths: ['/inventory', '/activities/products', '/products'],
        moduleId: 'activities',
      },
      {
        id: 'activities-hotel',
        label: 'Hotel',
        path: '/activities/hotels',
        icon: BedDouble,
        prefixPaths: ['/activities/hotels', '/activities/hotel'],
        moduleId: 'activities',
      },
      {
        id: 'activities-rentals',
        label: 'Rentals',
        path: '/activities/rentals',
        icon: KeyRound,
        prefixPaths: ['/activities/rentals'],
        moduleId: 'activities',
      },
      {
        id: 'activities-policies',
        label: 'Policies',
        path: '/activities/policies',
        icon: ScrollText,
        prefixPaths: ['/activities/policies'],
        moduleId: 'activities',
      },
      {
        id: 'activities-taxes',
        label: 'Taxes',
        path: '/activities/taxes',
        icon: Landmark,
        prefixPaths: ['/activities/taxes'],
        moduleId: 'activities',
      },
      {
        id: 'activities-fees',
        label: 'Fees',
        path: '/activities/fees',
        icon: Receipt,
        prefixPaths: ['/activities/fees'],
        moduleId: 'activities',
      },
      {
        id: 'activities-stories',
        label: 'Stories',
        path: '/activities/stories',
        icon: Heart,
        prefixPaths: ['/activities/stories'],
        moduleId: 'activities',
      },
      {
        id: 'activities-discounts',
        label: 'Discounts',
        path: '/activities/discounts',
        icon: BadgePercent,
        prefixPaths: ['/activities/discounts'],
        moduleId: 'activities',
      },
      {
        id: 'activities-flags',
        label: 'Flags',
        path: '/activities/flags',
        icon: Flag,
        prefixPaths: ['/activities/flags'],
        moduleId: 'activities',
      },
      {
        id: 'activities-alerts',
        label: 'Alerts',
        path: '/activities/alerts',
        icon: Siren,
        prefixPaths: ['/activities/alerts'],
        moduleId: 'activities',
      },
      {
        id: 'activities-custom-fields',
        label: 'Custom Fields',
        path: '/activities/custom-fields',
        icon: Type,
        prefixPaths: ['/activities/custom-fields'],
        moduleId: 'activities',
      },
      {
        id: 'activities-custom-forms',
        label: 'Custom Forms',
        path: '/activities/custom-forms',
        icon: ListChecks,
        prefixPaths: ['/activities/custom-forms'],
        moduleId: 'activities',
      },
      {
        id: 'activities-deals',
        label: 'Deals',
        path: '/activities/deals',
        icon: Tag,
        prefixPaths: ['/activities/deals'],
        moduleId: 'activities',
      },
    ],
  },
  {
    id: 'support',
    label: 'Support',
    section: 'Operations',
    path: '/support',
    icon: Headphones,
    prefixPaths: ['/support'],
    allowedRoles: ['super_admin', 'admin', 'operations', 'support'],
    moduleId: 'support',
  },
  {
    id: 'orbit-crm',
    label: 'Orbit CRM',
    section: 'CRM & Accounts',
    icon: Network,
    allowedRoles: ['super_admin', 'admin', 'operations', 'support'],
    moduleId: 'customers',
    children: [
      {
        id: 'orbit-crm-customers',
        label: 'Customers',
        path: '/customers',
        icon: Users,
        prefixPaths: ['/customers'],
        moduleId: 'customers',
      },
      {
        id: 'orbit-crm-enquiries',
        label: 'Enquiries',
        path: '/orbit-crm/enquiries',
        icon: CalendarClock,
        prefixPaths: ['/orbit-crm/enquiries'],
        moduleId: 'customers',
      },
      {
        id: 'orbit-crm-shared-items',
        label: 'Shared Items',
        path: '/orbit-crm/shared-items',
        icon: Share2,
        prefixPaths: ['/orbit-crm/shared-items'],
        moduleId: 'customers',
      },
      {
        id: 'orbit-crm-templates',
        label: 'Templates',
        path: '/orbit-crm/templates',
        icon: Files,
        prefixPaths: ['/orbit-crm/templates'],
        moduleId: 'customers',
      },
      {
        id: 'orbit-crm-feasibility',
        label: 'Feasibility',
        path: '/orbit-crm/feasibility',
        icon: CheckCircle2,
        prefixPaths: ['/orbit-crm/feasibility'],
        moduleId: 'customers',
      },
      {
        id: 'orbit-crm-feasibility-template',
        label: 'Feasibility Template',
        path: '/orbit-crm/feasibility-template',
        icon: ClipboardCheck,
        prefixPaths: ['/orbit-crm/feasibility-template'],
        moduleId: 'customers',
      },
    ],
  },
  {
    id: 'accounts',
    label: 'Accounts',
    section: 'CRM & Accounts',
    icon: UsersRound,
    allowedRoles: ['super_admin', 'admin'],
    moduleId: 'agents',
    children: [
      {
        id: 'accounts-vendors',
        label: 'Vendors',
        path: '/accounts/vendors',
        icon: Store,
        prefixPaths: ['/accounts/vendors'],
        moduleId: 'agents',
      },
      {
        id: 'accounts-users',
        label: 'Users',
        path: '/accounts/users',
        icon: UserRound,
        prefixPaths: ['/accounts/users'],
        moduleId: 'agents',
      },
      {
        id: 'accounts-access',
        label: 'Access',
        path: '/accounts/access',
        icon: ShieldCheck,
        prefixPaths: ['/accounts/access'],
        moduleId: 'agents',
      },
      {
        id: 'accounts-seller-monthly-goals',
        label: 'Seller Monthly Goals',
        path: '/accounts/seller-monthly-goals',
        icon: Target,
        prefixPaths: ['/accounts/seller-monthly-goals'],
        moduleId: 'agents',
      },
      {
        id: 'accounts-agents',
        label: 'Agents',
        path: '/agents',
        icon: Briefcase,
        prefixPaths: ['/agents', '/accounts/agents'],
        moduleId: 'agents',
      },
      {
        id: 'accounts-feasibility-agents',
        label: 'Feasibility Agents',
        path: '/accounts/feasibility-agents',
        icon: CheckCircle2,
        prefixPaths: ['/accounts/feasibility-agents'],
        moduleId: 'agents',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    section: 'Finance & Analytics',
    icon: Landmark,
    allowedRoles: ['super_admin', 'admin', 'operations'],
    moduleId: 'payments',
    children: [
      {
        id: 'finance-payments',
        label: 'Payments',
        path: '/payments',
        icon: CreditCard,
        prefixPaths: ['/payments'],
        moduleId: 'payments',
      },
      {
        id: 'finance-settlements',
        label: 'Settlements',
        path: '/finance/settlements',
        icon: ArrowLeftRight,
        prefixPaths: ['/finance/settlements'],
        moduleId: 'payments',
      },
      {
        id: 'finance-invoices',
        label: 'Invoices',
        path: '/finance/invoices',
        icon: FileCheck2,
        prefixPaths: ['/finance/invoices'],
        moduleId: 'payments',
      },
      {
        id: 'finance-wallet-requests',
        label: 'Wallet Requests',
        path: '/finance/wallet-requests',
        icon: Wallet,
        prefixPaths: ['/finance/wallet-requests'],
        moduleId: 'payments',
      },
      {
        id: 'finance-offline-payment-requests',
        label: 'Offline Payment Requests',
        path: '/finance/offline-payment-requests',
        icon: ClipboardList,
        prefixPaths: ['/finance/offline-payment-requests'],
        moduleId: 'payments',
      },
      {
        id: 'finance-vendor-disputes',
        label: 'Vendor Disputes',
        path: '/finance/vendor-disputes',
        icon: Flag,
        prefixPaths: ['/finance/vendor-disputes'],
        moduleId: 'payments',
      },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    section: 'Finance & Analytics',
    icon: BarChart3,
    moduleId: 'reports',
    children: [
      {
        id: 'business-reports',
        label: 'Business Reports',
        path: '/reports',
        icon: FileBarChart2,
        prefixPaths: ['/reports'],
        moduleId: 'reports',
      },
      {
        id: 'agents-analytics',
        label: 'Agents & Analytics',
        path: '/analytics',
        icon: LineChart,
        prefixPaths: ['/analytics'],
        moduleId: 'reports',
      },
    ],
  },
  {
    id: 'website',
    label: 'Website',
    section: 'Growth & Website',
    icon: PenTool,
    allowedRoles: ['super_admin', 'admin', 'content_editor'],
    moduleId: 'appearance',
    children: [
      {
        id: 'website-builder',
        label: 'Builder',
        path: '/website/builder',
        icon: PenTool,
        prefixPaths: ['/website/builder'],
        moduleId: 'appearance',
      },
      {
        id: 'website-attractions',
        label: 'Attractions',
        path: '/website/attractions',
        icon: FerrisWheel,
        prefixPaths: ['/website/attractions'],
        moduleId: 'appearance',
      },
      {
        id: 'website-attractions-page',
        label: 'Attractions Page',
        path: '/website/attractions-page',
        icon: FileText,
        prefixPaths: ['/website/attractions-page'],
        moduleId: 'appearance',
      },
      {
        id: 'website-collections',
        label: 'Collections',
        path: '/website/collections',
        icon: FolderKanban,
        prefixPaths: ['/website/collections'],
        moduleId: 'appearance',
      },
      {
        id: 'website-destinations',
        label: 'Destinations',
        path: '/website/destinations',
        icon: MapPin,
        prefixPaths: ['/website/destinations'],
        moduleId: 'appearance',
      },
      {
        id: 'website-destination-pages',
        label: 'Destination Pages',
        path: '/website/destination-pages',
        icon: Map,
        prefixPaths: ['/website/destination-pages'],
        moduleId: 'appearance',
      },
      {
        id: 'website-dynamic-landing-pages',
        label: 'Dynamic Landing Pages',
        path: '/website/dynamic-landing-pages',
        icon: LayoutTemplate,
        prefixPaths: ['/website/dynamic-landing-pages'],
        moduleId: 'appearance',
      },
      {
        id: 'website-category',
        label: 'Category',
        path: '/website/categories',
        icon: LayoutGrid,
        prefixPaths: ['/website/categories', '/website/category'],
        moduleId: 'appearance',
      },
      {
        id: 'website-review-pages',
        label: 'Review Pages',
        path: '/website/review-pages',
        icon: MessageSquareQuote,
        prefixPaths: ['/website/review-pages'],
        moduleId: 'appearance',
      },
      {
        id: 'website-facebook-enquiries',
        label: 'Facebook Enquiries',
        path: '/website/facebook-enquiries',
        icon: AlignLeft,
        prefixPaths: ['/website/facebook-enquiries'],
        moduleId: 'appearance',
      },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    section: 'Growth & Website',
    icon: Megaphone,
    allowedRoles: ['super_admin', 'admin', 'content_editor'],
    moduleId: 'marketing',
    children: [
      {
        id: 'promotional-banners',
        label: 'Promotional Banners',
        path: '/promotional-banners',
        icon: Sparkles,
        prefixPaths: ['/promotional-banners'],
        moduleId: 'marketing',
      },
      {
        id: 'announcement-bar',
        label: 'Announcement Bar',
        path: '/marketing/announcement-bar',
        icon: BellRing,
        prefixPaths: ['/marketing/announcement-bar', '/announcement-bar'],
        moduleId: 'marketing',
      },
      {
        id: 'coupons-promotions',
        label: 'Coupons & Promotions',
        path: '/marketing/coupons',
        icon: Tag,
        prefixPaths: ['/marketing/coupons'],
        moduleId: 'marketing',
      },
    ],
  },
  {
    id: 'content',
    label: 'Content',
    section: 'Growth & Website',
    icon: FileText,
    allowedRoles: ['super_admin', 'admin', 'content_editor'],
    moduleId: 'content',
    children: [
      {
        id: 'blog',
        label: 'Blog',
        path: '/blog',
        icon: BookOpen,
        prefixPaths: ['/blog'],
        moduleId: 'content',
      },
      {
        id: 'media-storage',
        label: 'Media Storage',
        path: '/storage',
        icon: HardDrive,
        prefixPaths: ['/storage'],
        moduleId: 'content',
      },
    ],
  },
  {
    id: 'appearance',
    label: 'Appearance',
    section: 'Growth & Website',
    icon: Palette,
    allowedRoles: ['super_admin', 'admin', 'content_editor'],
    moduleId: 'appearance',
    children: [
      {
        id: 'website-settings',
        label: 'Website Settings',
        path: '/appearance/website',
        icon: Globe,
        prefixPaths: ['/appearance/website'],
        moduleId: 'appearance',
      },
      {
        id: 'logo-favicon',
        label: 'Logo & Favicon',
        path: '/favicon',
        icon: ImageIcon,
        prefixPaths: ['/favicon', '/gemini-logo'],
        moduleId: 'appearance',
      },
      {
        id: 'theme-settings',
        label: 'Theme Settings',
        path: '/appearance/theme',
        icon: SlidersHorizontal,
        prefixPaths: ['/appearance/theme'],
        moduleId: 'appearance',
      },
      {
        id: 'navigation-menus',
        label: 'Navigation Menus',
        path: '/appearance/menus',
        icon: ListTree,
        prefixPaths: ['/appearance/menus'],
        moduleId: 'appearance',
      },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    section: 'System',
    icon: Settings,
    allowedRoles: ['super_admin', 'admin'],
    moduleId: 'settings',
    children: [
      {
        id: 'general-settings',
        label: 'General Settings',
        path: '/settings/general',
        icon: Sliders,
        exactPaths: ['/settings', '/settings/'],
        prefixPaths: ['/settings/general'],
        moduleId: 'settings',
      },
      {
        id: 'admin-users-roles',
        label: 'Admin Users & Roles',
        path: '/settings/users',
        icon: UserCog,
        prefixPaths: ['/settings/users'],
        moduleId: 'settings',
      },
      {
        id: 'security',
        label: 'Security',
        path: '/settings/security',
        icon: ShieldCheck,
        prefixPaths: ['/settings/security'],
        moduleId: 'settings',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        path: '/settings/notifications',
        icon: Bell,
        prefixPaths: ['/settings/notifications'],
        moduleId: 'settings',
      },
      {
        id: 'api-keys-integrations',
        label: 'API Keys & Integrations',
        path: '/integrations',
        icon: KeyRound,
        prefixPaths: ['/integrations', '/settings/integrations', '/api-keys'],
        moduleId: 'settings',
      },
    ],
  },
];

const normalizePath = (raw: string): string => {
  if (!raw || raw === '/') return '/';
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
};

export function isNavItemMatch(
  pathname: string,
  target: {
    path?: string;
    exactPaths?: string[];
    prefixPaths?: string[];
    excludePaths?: string[];
  }
): boolean {
  const normalized = normalizePath(pathname);

  if (target.excludePaths && target.excludePaths.length > 0) {
    for (const excluded of target.excludePaths) {
      const normEx = normalizePath(excluded);
      if (normalized === normEx || normalized.startsWith(`${normEx}/`)) {
        return false;
      }
    }
  }

  if (target.exactPaths && target.exactPaths.length > 0) {
    for (const exact of target.exactPaths) {
      if (normalized === normalizePath(exact)) return true;
    }
  }

  if (target.prefixPaths && target.prefixPaths.length > 0) {
    for (const prefix of target.prefixPaths) {
      const normPrefix = normalizePath(prefix);
      if (normalized === normPrefix || normalized.startsWith(`${normPrefix}/`)) {
        return true;
      }
    }
  }

  if (!target.exactPaths && !target.prefixPaths && target.path) {
    const normTarget = normalizePath(target.path);
    if (normTarget === '/') return normalized === '/';
    return normalized === normTarget || normalized.startsWith(`${normTarget}/`);
  }

  return false;
}

export function hasActiveChild(pathname: string, item: AdminNavItem): boolean {
  if (!item.children || item.children.length === 0) return false;
  return item.children.some((child) => isNavItemMatch(pathname, child));
}

export function getActiveParentId(pathname: string, items: AdminNavItem[] = ADMIN_NAV_ITEMS): string | null {
  for (const item of items) {
    if (hasActiveChild(pathname, item)) {
      return item.id;
    }
  }
  return null;
}

const SUPER_ADMIN_EMAILS = new Set([
  'admin@tiqsey.com',
  'superadmin@tiqsey.com',
  'bigbakket@gmail.com',
]);

export function resolveEffectiveAdminRole(
  userRole?: string | null,
  userEmail?: string | null
): AdminPermissionRole {
  const email = (userEmail || '').trim().toLowerCase();
  if (SUPER_ADMIN_EMAILS.has(email)) return 'super_admin';
  if (
    userRole === 'super_admin' ||
    userRole === 'admin_manager' ||
    userRole === 'booking_manager' ||
    userRole === 'booking_agent' ||
    userRole === 'customer_support' ||
    userRole === 'content_manager' ||
    userRole === 'finance_manager' ||
    userRole === 'operations' ||
    userRole === 'content_editor' ||
    userRole === 'support' ||
    userRole === 'admin'
  ) {
    return userRole;
  }
  return 'admin';
}

export function filterNavItemsByRole(
  items: AdminNavItem[],
  userRole?: string | null,
  userEmail?: string | null,
  permissions?: PermissionMatrix | null,
  isSuperAdminFlag?: boolean
): AdminNavItem[] {
  const isSuper = Boolean(isSuperAdminFlag) || isSuperAdminEmail(userEmail);

  if (isSuper) {
    return items;
  }

  if (permissions) {
    return items
      .filter((item) => {
        if (!item.moduleId) return true;
        if (item.children && item.children.length > 0) {
          return item.children.some((child) =>
            hasModulePermission(permissions, child.moduleId || item.moduleId!, 'view', false)
          );
        }
        return hasModulePermission(permissions, item.moduleId, 'view', false);
      })
      .map((item) => {
        if (!item.children) return item;
        const visibleChildren = item.children.filter((child) => {
          const targetModule = child.moduleId || item.moduleId;
          return targetModule ? hasModulePermission(permissions, targetModule, 'view', false) : true;
        });
        return { ...item, children: visibleChildren };
      })
      .filter((item) => !item.children || item.children.length > 0);
  }

  const effectiveRole = resolveEffectiveAdminRole(userRole, userEmail);
  const isLegacySuper = effectiveRole === 'super_admin' || effectiveRole === 'admin';

  return items
    .filter((item) => isLegacySuper || !item.allowedRoles || item.allowedRoles.includes(effectiveRole))
    .map((item) => {
      if (!item.children) return item;
      const visibleChildren = item.children.filter(
        (child) => isLegacySuper || !child.allowedRoles || child.allowedRoles.includes(effectiveRole)
      );
      return { ...item, children: visibleChildren };
    })
    .filter((item) => !item.children || item.children.length > 0);
}

/**
 * Generates contextual breadcrumb trails strictly aligned with the 11-section sidebar hierarchy.
 */
export function resolveAdminBreadcrumbs(
  pathname: string,
  search: string,
  items: AdminNavItem[] = ADMIN_NAV_ITEMS
): AdminBreadcrumbItem[] {
  const normalized = normalizePath(pathname);

  if (normalized === '/' || normalized === '/dashboard') {
    return [{ name: 'Dashboard', path: '/', icon: LayoutDashboard }];
  }

  const crumbs: AdminBreadcrumbItem[] = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  ];

  for (const item of items) {
    if (item.children && item.children.length > 0) {
      const matchedChild = item.children.find((child) => isNavItemMatch(normalized, child));
      if (matchedChild) {
        const parentLandingPath = item.children[0]?.path || '/';
        crumbs.push({ name: item.label, path: parentLandingPath });
        crumbs.push({ name: matchedChild.label, path: matchedChild.path });

        // Append detail-level breadcrumbs for nested edit/create views
        if (matchedChild.id === 'promotional-banners') {
          if (normalized.endsWith('/new')) {
            crumbs.push({ name: 'New Banner', path: normalized });
          } else if (normalized.includes('/edit/')) {
            crumbs.push({ name: 'Edit Banner', path: normalized });
          }
        } else if (matchedChild.id === 'blog') {
          if (normalized.endsWith('/new')) {
            crumbs.push({ name: 'New Post', path: normalized });
          } else if (normalized !== '/blog') {
            crumbs.push({ name: 'Edit Post', path: normalized });
          }
        } else if (matchedChild.id === 'activities-products') {
          if (normalized.includes('/edit/')) {
            crumbs.push({ name: 'Edit Activity', path: normalized });
          } else if (normalized.endsWith('/new')) {
            crumbs.push({ name: 'New Activity', path: normalized });
          }
        } else if (matchedChild.id === 'accounts-vendors') {
          if (normalized.endsWith('/new')) {
            crumbs.push({ name: 'New Vendor', path: normalized });
          } else if (normalized.endsWith('/edit')) {
            crumbs.push({ name: 'Edit Vendor', path: normalized });
          } else if (normalized !== '/accounts/vendors') {
            crumbs.push({ name: 'Vendor Details', path: normalized });
          }
        } else if (matchedChild.id === 'bookings-orders') {
          if (normalized.endsWith('/new-offline')) {
            crumbs.push({ name: 'New Offline Booking', path: normalized });
          } else if (normalized.endsWith('/new-custom')) {
            crumbs.push({ name: 'New Custom Booking', path: normalized });
          } else if (normalized.endsWith('/allotment')) {
            crumbs.push({ name: 'Manage Allotment', path: normalized });
          } else {
            const params = new URLSearchParams(search);
            const orderId = params.get('orderId');
            if (orderId) {
              crumbs.push({ name: orderId, path: `/bookings?orderId=${encodeURIComponent(orderId)}` });
            }
          }
        } else if (matchedChild.id === 'accounts-agents') {
          const params = new URLSearchParams(search);
          const tab = params.get('tab');
          if (tab === 'roles') {
            crumbs.push({ name: 'Roles & Permissions', path: '/agents?tab=roles' });
          } else if (tab === 'logs') {
            crumbs.push({ name: 'Activity Logs', path: '/agents?tab=logs' });
          }
        } else if (normalized.includes('/gemini-logo')) {
          crumbs.push({ name: 'Brand Assets', path: normalized });
        }
        return crumbs;
      }
    } else if (isNavItemMatch(normalized, item)) {
      crumbs.push({ name: item.label, path: item.path || '/' });

      if (item.id === 'bookings') {
        if (normalized.endsWith('/new-offline')) {
          crumbs.push({ name: 'New Offline Booking', path: normalized });
        } else if (normalized.endsWith('/new-custom')) {
          crumbs.push({ name: 'New Custom Booking', path: normalized });
        } else {
          const params = new URLSearchParams(search);
          const orderId = params.get('orderId');
          if (orderId) {
            crumbs.push({ name: orderId, path: `/bookings?orderId=${encodeURIComponent(orderId)}` });
          }
        }
      } else if (item.id === 'agents') {
        const params = new URLSearchParams(search);
        const tab = params.get('tab');
        if (tab === 'roles') {
          crumbs.push({ name: 'Roles & Permissions', path: '/agents?tab=roles' });
        } else if (tab === 'logs') {
          crumbs.push({ name: 'Activity Logs', path: '/agents?tab=logs' });
        }
      } else if (item.id === 'activities') {
        if (normalized.includes('/edit/')) {
          crumbs.push({ name: 'Edit Activity', path: normalized });
        } else if (normalized.endsWith('/new')) {
          crumbs.push({ name: 'New Activity', path: normalized });
        }
      }
      return crumbs;
    }
  }

  return crumbs;
}
