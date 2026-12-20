import { fetchJsonSafely, isSafeNavigationUrl } from './safeFetch';
import { POPULAR_ATTRACTIONS } from '../data/mockData';

export type AdminConfigSection =
  | 'website_settings'
  | 'theme_settings'
  | 'navigation_menus'
  | 'platform_settings'
  | 'marketing_coupons'
  | 'promotional_banners'
  | 'large_hero_banner'
  | 'announcement_bar'
  | 'blog_posts';

export type AnnouncementBarThemePreset =
  | 'tiqsey-brand'
  | 'tiqsey-navy'
  | 'festive-gold'
  | 'crimson-flash'
  | 'ocean-escape'
  | 'emerald-deal'
  | 'midnight-luxe'
  | 'royal-sunset'
  | 'custom';

export type AnnouncementBarCustomStyleType = 'solid' | 'gradient';

export interface AnnouncementBarCustomColors {
  mode: AnnouncementBarCustomStyleType;
  solidColor: string;
  gradientFrom: string;
  gradientVia: string;
  useMiddleStop: boolean;
  gradientTo: string;
  gradientAngle: number;
  textColor: string;
  timerBgColor: string;
  timerTextColor: string;
}

export type AnnouncementBarClockStyle =
  | 'digital-tiles'
  | 'flip-clock'
  | 'glass-capsule'
  | 'neon-pulse'
  | 'outline-minimal'
  | 'bold-inline';

export interface AnnouncementBarConfig {
  enabled: boolean;
  badgeText: string;
  prefixText: string;
  highlightText: string;
  suffixText: string;
  ctaLabel: string;
  linkUrl: string;
  openInNewTab: boolean;
  showCountdown: boolean;
  countdownEndAt: string;
  showSeconds: boolean;
  autoHideOnExpiry: boolean;
  clockStyle?: AnnouncementBarClockStyle;
  themePreset: AnnouncementBarThemePreset;
  customColors?: AnnouncementBarCustomColors;
  showDiagonalAccents: boolean;
  enableShimmer?: boolean;
  dismissible: boolean;
  stickyDesktop: boolean;
}

export interface WebsiteSettingsConfig {
  siteName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  officeAddress: string;
  seoTitle: string;
  seoDescription: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  socialLinks: {
    instagram: string;
    facebook: string;
    twitter: string;
    youtube: string;
  };
}

export interface ThemeSettingsConfig {
  defaultColorMode: 'light' | 'dark' | 'system';
  heroStyle: 'split-editorial' | 'immersive-search' | 'compact-catalog';
  cardDensity: 'comfortable' | 'compact';
  borderRadius: 'sharp' | 'rounded' | 'soft';
  showAnnouncementBar: boolean;
  announcementText: string;
  enableMotionEffects: boolean;
  showInstantConfirmationBadge: boolean;
}

export interface NavigationMenuItem {
  id: string;
  label: string;
  url: string;
  visible: boolean;
  openInNewTab: boolean;
}

export interface NavigationMenusConfig {
  headerItems: NavigationMenuItem[];
  footerItems: NavigationMenuItem[];
}

export type AdminRoleKey =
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

export interface AdminDirectoryEntry {
  id: string;
  name: string;
  email: string;
  role: AdminRoleKey;
  status: 'active' | 'invited' | 'suspended';
  lastActive?: string;
}

export interface SecurityPolicyConfig {
  sessionTimeoutMinutes: number;
  requireReauthForDestructive: boolean;
  enforceStrictHttps: boolean;
  enableAuditLog: boolean;
  allowedAdminDomains: string;
}

export interface NotificationPreferencesConfig {
  recipientEmail: string;
  ccSupportTeam: boolean;
  alertOnLowInventory: boolean;
  alertOnFailedPayments: boolean;
  alertOnSupportTickets: boolean;
}

export interface CurrencySettingsConfig {
  enabledCurrencies?: string[] | null;
  autoDetectCurrency: boolean;
  showLanguageBanner: boolean;
  refreshIntervalMinutes: number;
  manualRates?: Record<string, number>;
}

export interface PublicCurrencySettingsPayload {
  defaultCurrency: string;
  defaultLanguage: string;
  enabledCurrencies: string[] | null;
  autoDetectCurrency: boolean;
  showLanguageBanner: boolean;
  refreshIntervalMinutes: number;
}

export interface PlatformSettingsConfig {
  defaultCurrency: string;
  defaultLanguage: string;
  timezone: string;
  bookingPrefix: string;
  taxPercent: number;
  serviceFeePercent: number;
  autoConfirmBookings: boolean;
  emailNewBookingAlerts: boolean;
  emailCancellationAlerts: boolean;
  emailDailyDigest: boolean;
  currencySettings?: CurrencySettingsConfig;
  adminDirectory?: AdminDirectoryEntry[];
  securityPolicy?: SecurityPolicyConfig;
  notificationPreferences?: NotificationPreferencesConfig;
}

export interface MarketingCoupon {
  id: string;
  code: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  status: 'active' | 'inactive' | 'expired';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  customerName: string;
  customerEmail: string;
  bookingRef: string;
  subject: string;
  category: 'Booking' | 'Refund' | 'Tickets' | 'Account' | 'Technical' | 'General';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved';
  message: string;
  internalNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LiveBookingPassenger {
  name?: string;
  firstName?: string;
  lastName?: string;
  type?: string;
  email?: string;
  phone?: string;
  phoneCode?: string;
  gender?: string;
  dob?: string;
}

export interface LiveBookingRecord {
  id: string;
  bookingRef: string;
  orderId: string;
  orderNumber?: string;
  pnrNumber?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  createdAt: string;
  attractionId: string;
  attractionName: string;
  attractionImageUrl?: string;
  variant: string;
  totalPrice: number;
  collectedAmount: number;
  travelers: number;
  childCount?: number;
  bookingDate: string;
  timeslot?: string;
  status: string;
  city?: string;
  source?: string;
  passengers?: LiveBookingPassenger[];
  notes?: string;
  vendorName?: string;
  vendorPayable?: number | string;
  vendorCurrency?: string;
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentEmail?: string;
  paymentCurrency?: string;
  paymentPrice?: number;
  paymentSymbol?: string;
  paymentMethod?: string;
  paymentProvider?: string;
  paymentStatus?: string;
  paypalOrderId?: string;
  paypalCaptureId?: string;
  payerEmail?: string;
  refundId?: string;
  refundedAt?: string;
}

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettingsConfig = {
  siteName: 'Tiqsey',
  tagline: 'More Culture, More Experience',
  supportEmail: 'support@tiqsey.com',
  supportPhone: '+31 20 808 4210',
  officeAddress: 'Keizersgracht 482, 1017 EG Amsterdam, Netherlands',
  seoTitle: 'Tiqsey — Official Museum Tickets, Landmarks & Skip-the-Line Passes',
  seoDescription:
    'Book instant mobile tickets for top museums, attractions, and cultural experiences worldwide with verified availability and zero-queue entry.',
  maintenanceMode: false,
  maintenanceMessage: 'We are performing brief scheduled maintenance. Bookings will resume shortly.',
  socialLinks: {
    instagram: 'https://instagram.com/tiqsey_official',
    facebook: 'https://facebook.com/tiqsey',
    twitter: 'https://x.com/tiqsey',
    youtube: 'https://youtube.com/@tiqsey',
  },
};

export const DEFAULT_THEME_SETTINGS: ThemeSettingsConfig = {
  defaultColorMode: 'light',
  heroStyle: 'immersive-search',
  cardDensity: 'comfortable',
  borderRadius: 'rounded',
  showAnnouncementBar: true,
  announcementText: 'Instant mobile tickets & free cancellation up to 24h before your visit.',
  enableMotionEffects: true,
  showInstantConfirmationBadge: true,
};

export const DEFAULT_NAVIGATION_MENUS: NavigationMenusConfig = {
  headerItems: [
    { id: 'hdr-1', label: 'Explore Attractions', url: '/attractions-and-museums', visible: true, openInNewTab: false },
    { id: 'hdr-2', label: 'Hot Deals', url: '/hot-deals', visible: true, openInNewTab: false },
    { id: 'hdr-3', label: 'Travel Blog', url: '/blog', visible: true, openInNewTab: false },
    { id: 'hdr-4', label: 'My Bookings', url: '/my-bookings', visible: true, openInNewTab: false },
  ],
  footerItems: [
    { id: 'ftr-1', label: 'About Tiqsey', url: '/about', visible: true, openInNewTab: false },
    { id: 'ftr-2', label: 'Cookie Policy', url: '/cookie-policy', visible: true, openInNewTab: false },
    { id: 'ftr-3', label: 'Privacy Policy', url: '/privacy-policy', visible: true, openInNewTab: false },
    { id: 'ftr-4', label: 'Terms of Service', url: '/terms-and-conditions', visible: true, openInNewTab: false },
  ],
};

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsConfig = {
  defaultCurrency: 'EUR',
  defaultLanguage: 'en',
  timezone: 'Europe/Amsterdam',
  bookingPrefix: 'TIQ-',
  taxPercent: 9,
  serviceFeePercent: 2.5,
  autoConfirmBookings: true,
  emailNewBookingAlerts: true,
  emailCancellationAlerts: true,
  emailDailyDigest: false,
  currencySettings: {
    enabledCurrencies: null,
    autoDetectCurrency: true,
    showLanguageBanner: true,
    refreshIntervalMinutes: 30,
    manualRates: {},
  },
  adminDirectory: [
    {
      id: 'adm-primary',
      name: 'System Admin',
      email: 'admin@tiqsey.com',
      role: 'super_admin',
      status: 'active',
      lastActive: 'Active now',
    },
    {
      id: 'adm-super',
      name: 'Super Administrator',
      email: 'superadmin@tiqsey.com',
      role: 'super_admin',
      status: 'active',
      lastActive: 'Today',
    },
    {
      id: 'adm-owner',
      name: 'Platform Owner',
      email: 'bigbakket@gmail.com',
      role: 'super_admin',
      status: 'active',
      lastActive: 'Active now',
    },
  ],
  securityPolicy: {
    sessionTimeoutMinutes: 120,
    requireReauthForDestructive: true,
    enforceStrictHttps: true,
    enableAuditLog: true,
    allowedAdminDomains: 'tiqsey.com, gmail.com',
  },
  notificationPreferences: {
    recipientEmail: 'admin@tiqsey.com',
    ccSupportTeam: true,
    alertOnLowInventory: true,
    alertOnFailedPayments: true,
    alertOnSupportTickets: true,
  },
};

export const DEFAULT_COUPONS: MarketingCoupon[] = [
  {
    id: 'cpn-welcome10',
    code: 'WELCOME10',
    description: '10% off first cultural experience or museum booking',
    discountType: 'percent',
    discountValue: 10,
    minOrderValue: 40,
    maxUses: 500,
    usedCount: 124,
    expiresAt: '2026-12-31',
    status: 'active',
    createdAt: '2026-01-15T09:00:00.000Z',
  },
  {
    id: 'cpn-culture15',
    code: 'CULTURE15',
    description: '€15 instant savings on European museum bundles over €120',
    discountType: 'fixed',
    discountValue: 15,
    minOrderValue: 120,
    maxUses: 250,
    usedCount: 68,
    expiresAt: '2026-10-30',
    status: 'active',
    createdAt: '2026-03-10T11:30:00.000Z',
  },
];

const LOCAL_CONFIG_PREFIX = 'tiqsey_admin_config_v1_';
const LOCAL_TICKETS_KEY = 'tiqsey_admin_support_tickets_v1';
export const ANNOUNCEMENT_BAR_STORAGE_KEY = `${LOCAL_CONFIG_PREFIX}announcement_bar`;
export const ANNOUNCEMENT_BAR_UPDATED_EVENT = 'tiqsey_announcement_bar_updated';
export const PUBLIC_INTEGRATIONS_STORAGE_KEY = `${LOCAL_CONFIG_PREFIX}integrations_public`;
export const PUBLIC_INTEGRATIONS_UPDATED_EVENT = 'tiqsey_public_integrations_updated';
export const EXCHANGE_RATES_STORAGE_KEY = 'tiqsey_live_exchange_rates_v1';
export const EXCHANGE_RATES_UPDATED_EVENT = 'tiqsey_exchange_rates_updated';
export const CURRENCY_SETTINGS_STORAGE_KEY = `${LOCAL_CONFIG_PREFIX}currency_settings`;
export const CURRENCY_SETTINGS_UPDATED_EVENT = 'tiqsey_currency_settings_updated';

export interface ExchangeRatesPayload {
  enabled: boolean;
  base?: string;
  rates: Record<string, number> | null;
  timestamp: string | null;
  source?: string | null;
  cached?: boolean;
  stale?: boolean;
  currencyCount?: number;
  refreshIntervalMinutes?: number;
  cachedAt?: number;
}

export async function refreshExchangeRatesAdmin(adminEmail?: string): Promise<{
  ok: boolean;
  snapshot?: ExchangeRatesPayload;
  error?: string;
}> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (adminEmail) {
    headers['X-Admin-Email'] = adminEmail;
  }
  const res = await fetchJsonSafely<{
    success?: boolean;
    snapshot?: ExchangeRatesPayload;
    error?: string;
  }>('/api/admin/exchange-rates/refresh', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  if (!res.ok || !res.data?.success || !res.data.snapshot) {
    return {
      ok: false,
      error:
        res.data?.error ||
        (res.networkError ? 'Network error while refreshing exchange rates.' : 'Could not refresh live exchange rates.'),
    };
  }
  try {
    const payload: ExchangeRatesPayload = { ...res.data.snapshot, cachedAt: Date.now() };
    localStorage.setItem(EXCHANGE_RATES_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent(EXCHANGE_RATES_UPDATED_EVENT, { detail: payload }));
  } catch {
    // Ignore storage errors
  }
  return { ok: true, snapshot: res.data.snapshot };
}

// Strict allowlist of public site_settings keys safe for direct browser Supabase reads & Realtime.
// NEVER include private vault or admin-only keys (e.g. admin_api_integrations_vault).
const PUBLIC_SUPABASE_SETTINGS_KEYS = [
  'admin_website_settings',
  'admin_theme_settings',
  'admin_navigation_menus',
  'admin_promotional_banners',
  'admin_large_hero_banner',
  'admin_announcement_bar',
  'admin_blog_posts',
  'admin_integrations_public',
  'favicon',
  'admin_attractions_catalog',
] as const;

const PUBLIC_SUPABASE_SETTINGS_KEY_SET = new Set<string>(PUBLIC_SUPABASE_SETTINGS_KEYS);

export interface PublicStorefrontIntegration {
  slug: string;
  name: string;
  category: string;
  enabled: boolean;
  environment: 'development' | 'production';
  status: 'connected' | 'disconnected' | 'error';
  publicKey?: string;
  endpointUrl?: string;
  partnerId?: string;
  updatedAt: string;
}

export function readPublicIntegrationsConfig(): Record<string, PublicStorefrontIntegration> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PUBLIC_INTEGRATIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, PublicStorefrontIntegration>;
      }
    }
  } catch {
    // Ignore malformed local storage
  }
  return {};
}

export function getPublicIntegration(slug: string): PublicStorefrontIntegration | null {
  const all = readPublicIntegrationsConfig();
  return all[slug] || null;
}

export function buildDefaultAnnouncementEndIso(): string {
  // Default 6 days, 16 hours, 31 minutes from now to match the festive sale campaign window
  const offsetMs = ((6 * 24 + 16) * 60 + 31) * 60 * 1000;
  return new Date(Date.now() + offsetMs).toISOString();
}

export function normalizeHexColor(raw: string | undefined | null, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export const DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS: AnnouncementBarCustomColors = {
  mode: 'gradient',
  solidColor: '#e3000f',
  gradientFrom: '#b8000c',
  gradientVia: '#e3000f',
  useMiddleStop: true,
  gradientTo: '#0f172a',
  gradientAngle: 90,
  textColor: '#ffffff',
  timerBgColor: '#071124',
  timerTextColor: '#ffffff',
};

export function sanitizeAnnouncementCustomColors(
  raw?: Partial<AnnouncementBarCustomColors> | null
): AnnouncementBarCustomColors {
  const mode: AnnouncementBarCustomStyleType = raw?.mode === 'solid' ? 'solid' : 'gradient';
  const rawAngle = Number(raw?.gradientAngle);
  const gradientAngle = Number.isFinite(rawAngle)
    ? Math.max(0, Math.min(360, Math.round(rawAngle)))
    : DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientAngle;
  return {
    mode,
    solidColor: normalizeHexColor(raw?.solidColor, DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.solidColor),
    gradientFrom: normalizeHexColor(raw?.gradientFrom, DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientFrom),
    gradientVia: normalizeHexColor(raw?.gradientVia, DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientVia),
    useMiddleStop:
      typeof raw?.useMiddleStop === 'boolean'
        ? raw.useMiddleStop
        : DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.useMiddleStop,
    gradientTo: normalizeHexColor(raw?.gradientTo, DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientTo),
    gradientAngle,
    textColor: normalizeHexColor(raw?.textColor, DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.textColor),
    timerBgColor: normalizeHexColor(raw?.timerBgColor, DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.timerBgColor),
    timerTextColor: normalizeHexColor(
      raw?.timerTextColor,
      DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.timerTextColor
    ),
  };
}

export const DEFAULT_ANNOUNCEMENT_BAR_CONFIG: AnnouncementBarConfig = {
  enabled: true,
  badgeText: 'FESTIVE SALE',
  prefixText: 'Save Upto',
  highlightText: '40% off',
  suffixText: 'On your trip',
  ctaLabel: '',
  linkUrl: '/hot-deals',
  openInNewTab: false,
  showCountdown: true,
  countdownEndAt: buildDefaultAnnouncementEndIso(),
  showSeconds: true,
  autoHideOnExpiry: false,
  clockStyle: 'digital-tiles',
  themePreset: 'tiqsey-brand',
  customColors: DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS,
  showDiagonalAccents: true,
  enableShimmer: true,
  dismissible: false,
  stickyDesktop: false,
};

export function readLocalAnnouncementBarConfig(): AnnouncementBarConfig {
  if (typeof window === 'undefined') return DEFAULT_ANNOUNCEMENT_BAR_CONFIG;
  try {
    const raw = localStorage.getItem(ANNOUNCEMENT_BAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
          ...parsed,
          customColors: sanitizeAnnouncementCustomColors(parsed.customColors),
        };
      }
    }
  } catch {
    // Ignore malformed local storage
  }
  return DEFAULT_ANNOUNCEMENT_BAR_CONFIG;
}

export function readLocalWebsiteSettings(): WebsiteSettingsConfig {
  if (typeof window === 'undefined') return DEFAULT_WEBSITE_SETTINGS;
  try {
    const raw = localStorage.getItem(`${LOCAL_CONFIG_PREFIX}website_settings`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          ...DEFAULT_WEBSITE_SETTINGS,
          ...parsed,
          socialLinks: {
            ...DEFAULT_WEBSITE_SETTINGS.socialLinks,
            ...(parsed.socialLinks || {}),
          },
        };
      }
    }
  } catch {
    // Ignore malformed local storage
  }
  return DEFAULT_WEBSITE_SETTINGS;
}

function buildAdminHeaders(adminEmail?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (adminEmail) {
    headers['x-admin-email'] = adminEmail;
  }
  return headers;
}

async function loadAdminConfigFromSupabaseDirect<T>(
  section: AdminConfigSection
): Promise<{ data: T; updatedAt: string | null } | null> {
  try {
    const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
    if (!isSupabaseConfigured || !supabase) return null;
    const { data, error } = await supabase
      .from('site_settings')
      .select('value, updated_at')
      .eq('key', `admin_${section}`)
      .maybeSingle();

    if (error || !data || data.value === null || data.value === undefined) return null;
    const parsed =
      typeof data.value === 'string' ? (JSON.parse(data.value) as T) : (data.value as T);
    return {
      data: parsed,
      updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
    };
  } catch {
    return null;
  }
}

async function saveAdminConfigToSupabaseDirect<T>(
  section: AdminConfigSection,
  value: T
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  try {
    const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
    if (!isSupabaseConfigured || !supabase) {
      return { ok: false, error: 'Supabase client is not configured.' };
    }
    const updatedAt = new Date().toISOString();
    const { error } = await supabase
      .from('site_settings')
      .upsert(
        {
          key: `admin_${section}`,
          value: JSON.stringify(value),
          updated_at: updatedAt,
        },
        { onConflict: 'key' }
      );
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, updatedAt };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Direct Supabase save failed.' };
  }
}

export async function loadAdminConfig<T>(
  section: AdminConfigSection,
  adminEmail: string | undefined,
  fallback: T
): Promise<{ data: T; source: 'server' | 'local' | 'default'; updatedAt: string | null }> {
  // Prefer direct Supabase read first on Hostinger/static hosts to avoid tripping edge 429 rate limits
  const supabaseDirect = await loadAdminConfigFromSupabaseDirect<T>(section);
  if (supabaseDirect) {
    try {
      localStorage.setItem(`${LOCAL_CONFIG_PREFIX}${section}`, JSON.stringify(supabaseDirect.data));
    } catch {
      // Ignore storage quota error
    }
    return {
      data: supabaseDirect.data,
      source: 'server',
      updatedAt: supabaseDirect.updatedAt,
    };
  }

  const res = await fetchJsonSafely<{ success?: boolean; value?: T | null; updatedAt?: string | null }>(
    `/api/admin/config/${encodeURIComponent(section)}`,
    {
      method: 'GET',
      headers: buildAdminHeaders(adminEmail),
      credentials: 'include',
      cache: 'no-store',
    }
  );

  if (res.ok && res.data?.success && res.data.value !== null && res.data.value !== undefined) {
    try {
      localStorage.setItem(`${LOCAL_CONFIG_PREFIX}${section}`, JSON.stringify(res.data.value));
    } catch {
      // Ignore storage quota error
    }
    return {
      data: res.data.value,
      source: 'server',
      updatedAt: res.data.updatedAt || null,
    };
  }

  try {
    const raw = localStorage.getItem(`${LOCAL_CONFIG_PREFIX}${section}`);
    if (raw) {
      return {
        data: JSON.parse(raw) as T,
        source: 'local',
        updatedAt: null,
      };
    }
  } catch {
    // Ignore parse error
  }

  return { data: fallback, source: 'default', updatedAt: null };
}

export const LIVE_SYNC_CHANNEL_NAME = 'tiqsey_live_sync_v1';
export const PUBLIC_SITE_CONFIG_EVENT = 'tiqsey_public_site_config_updated';

export interface LiveSiteSyncMessage {
  type: 'config' | 'attractions' | 'favicon';
  section?: string;
  updatedAt?: string;
  version?: number;
  payload?: any;
}

export function broadcastLocalSiteUpdate(message: LiveSiteSyncMessage): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(LIVE_SYNC_CHANNEL_NAME);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

export function applyPublicConfigSection(section: string, value: any): void {
  if (typeof window === 'undefined' || value === null || value === undefined) return;

  if (section === 'website_settings' && typeof value === 'object') {
    try {
      localStorage.setItem(`${LOCAL_CONFIG_PREFIX}website_settings`, JSON.stringify(value));
    } catch {
      // Ignore storage errors
    }
    if (value.seoTitle) {
      document.title = value.seoTitle;
    }
    if (value.seoDescription) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', value.seoDescription);
    }
  } else if (section === 'theme_settings' && typeof value === 'object') {
    try {
      localStorage.setItem(`${LOCAL_CONFIG_PREFIX}theme_settings`, JSON.stringify(value));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'navigation_menus' && typeof value === 'object') {
    try {
      localStorage.setItem(`${LOCAL_CONFIG_PREFIX}navigation_menus`, JSON.stringify(value));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'promotional_banners' && Array.isArray(value)) {
    try {
      localStorage.setItem('tiqsey_promotional_banners', JSON.stringify(value));
      localStorage.setItem('tiqsey_promotional_banners_version', 'v4_rich_travel_scenery_4grid');
      window.dispatchEvent(new Event('tiqsey_banners_updated'));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'large_hero_banner' && typeof value === 'object' && Array.isArray(value.slides)) {
    try {
      localStorage.setItem('tiqsey_large_hero_banner_config', JSON.stringify(value));
      window.dispatchEvent(new Event('tiqsey_large_banner_updated'));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'announcement_bar' && typeof value === 'object') {
    try {
      const normalized = {
        ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
        ...value,
        customColors: sanitizeAnnouncementCustomColors(value.customColors),
      };
      localStorage.setItem(ANNOUNCEMENT_BAR_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(ANNOUNCEMENT_BAR_UPDATED_EVENT, { detail: normalized }));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'blog_posts' && Array.isArray(value)) {
    try {
      localStorage.setItem('tiqsey_blog_posts', JSON.stringify(value));
      window.dispatchEvent(new Event('tiqsey_blog_updated'));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'integrations_public' && typeof value === 'object' && !Array.isArray(value)) {
    try {
      localStorage.setItem(PUBLIC_INTEGRATIONS_STORAGE_KEY, JSON.stringify(value));
      window.dispatchEvent(new CustomEvent(PUBLIC_INTEGRATIONS_UPDATED_EVENT, { detail: value }));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'exchange_rates' && typeof value === 'object' && !Array.isArray(value)) {
    try {
      const payload: ExchangeRatesPayload = {
        ...value,
        cachedAt: Date.now(),
      };
      localStorage.setItem(EXCHANGE_RATES_STORAGE_KEY, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent(EXCHANGE_RATES_UPDATED_EVENT, { detail: payload }));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'currency_settings' && typeof value === 'object' && !Array.isArray(value)) {
    try {
      localStorage.setItem(CURRENCY_SETTINGS_STORAGE_KEY, JSON.stringify(value));
      window.dispatchEvent(new CustomEvent(CURRENCY_SETTINGS_UPDATED_EVENT, { detail: value }));
    } catch {
      // Ignore storage errors
    }
  } else if (section === 'favicon' && typeof value === 'object' && typeof value.url === 'string') {
    void import('./faviconManager').then(({ applyFaviconToDocument }) => {
      applyFaviconToDocument(value);
    });
  }

  window.dispatchEvent(
    new CustomEvent(PUBLIC_SITE_CONFIG_EVENT, {
      detail: { [section]: value },
    })
  );
}

export interface SaveAdminConfigOptions {
  onRetryStatus?: (info: { attempt: number; maxAttempts: number; waitSeconds: number }) => void;
}

export async function saveAdminConfig<T>(
  section: AdminConfigSection,
  value: T,
  adminEmail: string | undefined,
  options?: SaveAdminConfigOptions
): Promise<{
  ok: boolean;
  source: 'server' | 'local';
  error?: string;
  updatedAt?: string;
  syncedToSupabase?: boolean;
}> {
  const commitLocallyAndBroadcast = (
    updatedAt: string,
    version?: number
  ) => {
    try {
      localStorage.setItem(`${LOCAL_CONFIG_PREFIX}${section}`, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
    applyPublicConfigSection(section, value);
    broadcastLocalSiteUpdate({
      type: 'config',
      section,
      updatedAt,
      version,
      payload: value,
    });
  };

  // Use POST (also accepted alongside PUT on the backend) because Hostinger hCDN/WAF
  // applies stricter rate-limiting to PUT requests than standard POST JSON payloads.
  const sendSave = () =>
    fetchJsonSafely<{
      success?: boolean;
      error?: string;
      updatedAt?: string;
      syncedToSupabase?: boolean;
      version?: number;
    }>(`/api/admin/config/${encodeURIComponent(section)}`, {
      method: 'POST',
      headers: buildAdminHeaders(adminEmail),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ value, adminEmail }),
    });

  const isTransientStatus = (status: number) =>
    status === 429 || status === 502 || status === 503 || status === 504;

  let res = await sendSave();

  if (res.ok && res.data?.success) {
    const updatedAt = res.data.updatedAt || new Date().toISOString();
    commitLocallyAndBroadcast(updatedAt, res.data.version);
    return {
      ok: true,
      source: 'server',
      updatedAt,
      syncedToSupabase: res.data.syncedToSupabase,
    };
  }

  // Surface authentication or validation errors immediately — never bypass auth
  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      source: 'local',
      error:
        res.data?.error ||
        'Your admin session has expired or is unauthorized. Please sign in again to publish changes.',
    };
  }

  if (res.status === 400 || res.status === 422) {
    return {
      ok: false,
      source: 'local',
      error: res.data?.error || `Invalid settings payload (HTTP ${res.status}).`,
    };
  }

  // If the backend returned 429/5xx/network/404, try direct Supabase persistence immediately (<200ms)
  // so Admin saves publish live via Supabase Realtime without waiting on Hostinger's rate-limit window.
  const directSupabase = await saveAdminConfigToSupabaseDirect(section, value);
  if (directSupabase.ok) {
    const updatedAt = directSupabase.updatedAt || new Date().toISOString();
    commitLocallyAndBroadcast(updatedAt);
    return {
      ok: true,
      source: 'server',
      updatedAt,
      syncedToSupabase: true,
    };
  }

  // If Supabase direct write wasn't permitted (e.g. RLS requires service_role on backend)
  // and Hostinger returned a transient 429/5xx, wait out the Hostinger edge burst window with 3 progressive retries.
  const retryDelaysMs = [2500, 5000, 8000];
  for (let i = 0; i < retryDelaysMs.length && isTransientStatus(res.status); i += 1) {
    const waitMs =
      res.retryAfterMs && res.retryAfterMs >= 1500 && res.retryAfterMs <= 10_000
        ? res.retryAfterMs
        : retryDelaysMs[i];
    options?.onRetryStatus?.({
      attempt: i + 1,
      maxAttempts: retryDelaysMs.length,
      waitSeconds: Math.max(1, Math.round(waitMs / 1000)),
    });
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    res = await sendSave();

    if (res.ok && res.data?.success) {
      const updatedAt = res.data.updatedAt || new Date().toISOString();
      commitLocallyAndBroadcast(updatedAt, res.data.version);
      return {
        ok: true,
        source: 'server',
        updatedAt,
        syncedToSupabase: res.data.syncedToSupabase,
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        source: 'local',
        error:
          res.data?.error ||
          'Your admin session has expired or is unauthorized. Please sign in again to publish changes.',
      };
    }
  }

  if (res.status === 429) {
    return {
      ok: false,
      source: 'local',
      error:
        'Hostinger edge rate-limited this save after 3 automatic retries (HTTP 429). Wait 20 seconds or check Hostinger hCDN / Supabase site_settings write policy.',
    };
  }

  if (res.status >= 400 && res.status !== 404) {
    return {
      ok: false,
      source: 'local',
      error: res.data?.error || `Failed to save changes on the server (HTTP ${res.status}).`,
    };
  }

  if (res.networkError) {
    return {
      ok: false,
      source: 'local',
      error: 'Could not connect to the backend server. Please check your connection and try again.',
    };
  }

  // Static-only hosting fallback (non-JSON 404 when no backend server is attached)
  const fallbackUpdatedAt = new Date().toISOString();
  commitLocallyAndBroadcast(fallbackUpdatedAt);
  return { ok: true, source: 'local', updatedAt: fallbackUpdatedAt };
}

export interface PublicSyncResult {
  ok: boolean;
  hydratedFavicon: boolean;
  hydratedExchangeRates: boolean;
  hydratedAttractions: boolean;
}

let inFlightSupabaseSync: Promise<PublicSyncResult> | null = null;
let lastSupabaseSyncAt = 0;

/**
 * Reads all public site settings directly from Supabase in a single lightweight query,
 * completely bypassing Hostinger's origin server and eliminating cross-origin rate limits.
 */
export async function syncPublicSiteConfigFromSupabase(force = false): Promise<PublicSyncResult> {
  if (typeof window === 'undefined') {
    return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
  }
  const now = Date.now();
  if (!force && now - lastSupabaseSyncAt < 10_000) {
    return { ok: true, hydratedFavicon: true, hydratedExchangeRates: false, hydratedAttractions: true };
  }
  if (inFlightSupabaseSync) return inFlightSupabaseSync;

  inFlightSupabaseSync = (async (): Promise<PublicSyncResult> => {
    try {
      const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
      if (!isSupabaseConfigured || !supabase) {
        return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
      }

      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .in('key', [...PUBLIC_SUPABASE_SETTINGS_KEYS]);

      if (error || !Array.isArray(data) || data.length === 0) {
        return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
      }

      lastSupabaseSyncAt = Date.now();
      let hydratedFavicon = false;
      let hydratedAttractions = false;
      const appliedConfig: Record<string, any> = {};

      for (const row of data) {
        const key = typeof row?.key === 'string' ? row.key : '';
        if (!key || !PUBLIC_SUPABASE_SETTINGS_KEY_SET.has(key)) continue;

        let parsed: any = row?.value;
        if (typeof parsed === 'string') {
          try {
            parsed = JSON.parse(parsed);
          } catch {
            continue;
          }
        }
        if (parsed === null || parsed === undefined) continue;

        if (key === 'favicon' && typeof parsed === 'object' && typeof parsed.url === 'string') {
          applyPublicConfigSection('favicon', parsed);
          appliedConfig.favicon = parsed;
          hydratedFavicon = true;
        } else if (key === 'admin_attractions_catalog' && Array.isArray(parsed) && parsed.length > 0) {
          const { applyRemoteAttractionsList } = await import('../data/mockData');
          hydratedAttractions = applyRemoteAttractionsList(parsed);
        } else if (key.startsWith('admin_')) {
          const section = key.slice('admin_'.length);
          if (section === 'promotional_banners' && (!Array.isArray(parsed) || parsed.length === 0)) continue;
          if (section === 'blog_posts' && (!Array.isArray(parsed) || parsed.length === 0)) continue;
          applyPublicConfigSection(section, parsed);
          appliedConfig[section] = parsed;
        }
      }

      window.dispatchEvent(new CustomEvent(PUBLIC_SITE_CONFIG_EVENT, { detail: appliedConfig }));
      return {
        ok: true,
        hydratedFavicon,
        hydratedExchangeRates: false,
        hydratedAttractions,
      };
    } catch {
      return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
    } finally {
      inFlightSupabaseSync = null;
    }
  })();

  return inFlightSupabaseSync;
}

let inFlightPublicSync: Promise<PublicSyncResult> | null = null;
let lastPublicSyncAt = 0;

export async function syncPublicSiteConfigFromServer(force = false): Promise<PublicSyncResult> {
  if (typeof window === 'undefined') {
    return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
  }
  const now = Date.now();
  if (!force && now - lastPublicSyncAt < 15_000) {
    return { ok: true, hydratedFavicon: true, hydratedExchangeRates: true, hydratedAttractions: false };
  }
  if (inFlightPublicSync) return inFlightPublicSync;

  inFlightPublicSync = (async (): Promise<PublicSyncResult> => {
    try {
      // Clean cacheable URL (no ?_t= cache-buster) so Hostinger hCDN/Cloudflare and ETag 304 work properly.
      const res = await fetchJsonSafely<{
        success?: boolean;
        version?: number;
        updatedAt?: string;
        config?: {
          website_settings?: WebsiteSettingsConfig | null;
          theme_settings?: ThemeSettingsConfig | null;
          navigation_menus?: NavigationMenusConfig | null;
          promotional_banners?: any[] | null;
          large_hero_banner?: any | null;
          announcement_bar?: AnnouncementBarConfig | null;
          blog_posts?: any[] | null;
          integrations_public?: Record<string, PublicStorefrontIntegration> | null;
          favicon?: any | null;
          exchange_rates?: ExchangeRatesPayload | null;
          currency_settings?: PublicCurrencySettingsPayload | null;
        };
      }>('/api/site/public-config', {
        method: 'GET',
      });

      if (res.rateLimited || !res.ok || !res.data?.success || !res.data.config) {
        return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
      }

      lastPublicSyncAt = Date.now();
      const cfg = res.data.config;
      let hydratedFavicon = false;
      let hydratedExchangeRates = false;

      if (cfg.website_settings) applyPublicConfigSection('website_settings', cfg.website_settings);
      if (cfg.theme_settings) applyPublicConfigSection('theme_settings', cfg.theme_settings);
      if (cfg.navigation_menus) applyPublicConfigSection('navigation_menus', cfg.navigation_menus);
      if (Array.isArray(cfg.promotional_banners) && cfg.promotional_banners.length > 0) {
        applyPublicConfigSection('promotional_banners', cfg.promotional_banners);
      }
      if (cfg.large_hero_banner && Array.isArray(cfg.large_hero_banner.slides)) {
        applyPublicConfigSection('large_hero_banner', cfg.large_hero_banner);
      }
      if (cfg.announcement_bar && typeof cfg.announcement_bar === 'object') {
        applyPublicConfigSection('announcement_bar', cfg.announcement_bar);
      }
      if (Array.isArray(cfg.blog_posts) && cfg.blog_posts.length > 0) {
        applyPublicConfigSection('blog_posts', cfg.blog_posts);
      }
      if (cfg.integrations_public && typeof cfg.integrations_public === 'object') {
        applyPublicConfigSection('integrations_public', cfg.integrations_public);
      }
      if (cfg.favicon && typeof cfg.favicon === 'object' && typeof cfg.favicon.url === 'string') {
        applyPublicConfigSection('favicon', cfg.favicon);
        hydratedFavicon = true;
      }
      if (cfg.currency_settings && typeof cfg.currency_settings === 'object') {
        applyPublicConfigSection('currency_settings', cfg.currency_settings);
      }
      if (cfg.exchange_rates && typeof cfg.exchange_rates === 'object') {
        applyPublicConfigSection('exchange_rates', cfg.exchange_rates);
        hydratedExchangeRates = true;
      }

      window.dispatchEvent(new CustomEvent(PUBLIC_SITE_CONFIG_EVENT, { detail: cfg }));
      return {
        ok: true,
        hydratedFavicon,
        hydratedExchangeRates,
        hydratedAttractions: false,
      };
    } catch {
      return { ok: false, hydratedFavicon: false, hydratedExchangeRates: false, hydratedAttractions: false };
    } finally {
      inFlightPublicSync = null;
    }
  })();

  return inFlightPublicSync;
}

/**
 * Establishes Hostinger-safe real-time synchronization between the Admin Panel and the live storefront:
 * 1. Startup hydration reads public site_settings directly from Supabase first (0 Hostinger hits),
 *    falling back to the consolidated, CDN-cached /api/site/public-config endpoint only when needed.
 * 2. Supabase Realtime postgres_changes subscription pushes instant updates from Admin saves across domains.
 * 3. Same-origin BroadcastChannel gives 0ms local cross-tab sync.
 * 4. SSE (/api/site/events) is enabled ONLY on local/dev/preview hosts — disabled on Hostinger production
 *    domains to prevent persistent connection drops and HTTP 429 rate-limit storms.
 * 5. Tab-focus/visibility fallback uses a 60-second cooldown and skips Hostinger polling while Realtime is active.
 */
export function startLiveSiteSync(): () => void {
  if (typeof window === 'undefined') return () => {};

  let disposed = false;
  let lastSeenVersion = 0;
  let lastFocusSyncAt = Date.now();
  let sseRetryCount = 0;
  let isSupabaseRealtimeSubscribed = false;
  let eventSource: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let broadcastChannel: BroadcastChannel | null = null;
  let supabaseChannel: any = null;
  let supabaseClientRef: any = null;

  const triggerFaviconSync = (payload?: any) => {
    void import('./faviconManager').then(({ applyFaviconToDocument, fetchActiveFavicon }) => {
      if (disposed) return;
      if (payload && typeof payload === 'object' && typeof payload.url === 'string') {
        applyFaviconToDocument(payload);
      } else {
        fetchActiveFavicon().then(applyFaviconToDocument).catch(() => {});
      }
    });
  };

  const triggerAttractionsSync = (payload?: any) => {
    void import('../data/mockData').then(
      ({ refreshAttractionsFromServer, removeAttractionLocally, applyRemoteAttractionsList }) => {
        if (disposed) return;
        if (Array.isArray(payload) && payload.length > 0) {
          applyRemoteAttractionsList(payload);
          return;
        }
        if (payload && typeof payload === 'object' && typeof payload.deletedId === 'string') {
          removeAttractionLocally(payload.deletedId);
        }
        void refreshAttractionsFromServer(true);
      }
    );
  };

  const handleLiveMessage = (msg: LiveSiteSyncMessage) => {
    if (disposed || !msg || typeof msg !== 'object') return;
    if (typeof msg.version === 'number' && msg.version > lastSeenVersion) {
      lastSeenVersion = msg.version;
    }
    if (msg.type === 'config' && msg.section) {
      if (msg.payload !== undefined && msg.payload !== null) {
        applyPublicConfigSection(msg.section, msg.payload);
      } else {
        void syncPublicSiteConfigFromSupabase(true).then((sb) => {
          if (!sb.ok && !disposed) void syncPublicSiteConfigFromServer(true);
        });
      }
    } else if (msg.type === 'attractions') {
      triggerAttractionsSync(msg.payload);
    } else if (msg.type === 'favicon') {
      triggerFaviconSync(msg.payload);
    }
  };

  // Initial startup sync: Supabase direct first (0 Hostinger API hits), fallback to consolidated /api/site/public-config
  void (async () => {
    const sbResult = await syncPublicSiteConfigFromSupabase(false);
    if (disposed) return;

    if (!sbResult.ok) {
      const srvResult = await syncPublicSiteConfigFromServer(false);
      if (disposed) return;
      if (!srvResult.hydratedFavicon) {
        triggerFaviconSync();
      }
      if (!srvResult.hydratedAttractions) {
        void import('../data/mockData').then(({ refreshAttractionsFromServer }) => {
          if (!disposed) void refreshAttractionsFromServer(false);
        });
      }
    } else {
      if (!sbResult.hydratedFavicon) {
        triggerFaviconSync();
      }
      if (!sbResult.hydratedAttractions) {
        void import('../data/mockData').then(({ refreshAttractionsFromServer }) => {
          if (!disposed) void refreshAttractionsFromServer(false);
        });
      }
    }
  })();

  // Layer 1: Same-origin BroadcastChannel (0ms cross-tab sync in dual/local preview)
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(LIVE_SYNC_CHANNEL_NAME);
      broadcastChannel.onmessage = (event) => {
        handleLiveMessage(event.data as LiveSiteSyncMessage);
      };
    } catch {
      // Ignore if blocked
    }
  }

  // Layer 2: Server-Sent Events (SSE) — strictly gated to local/dev/preview hosts only.
  // Never opened on Hostinger production domains (tiqsey.com / admin.tiqsey.com) where proxy drops cause 429 storms.
  const connectSse = () => {
    if (disposed || typeof EventSource === 'undefined') return;
    void import('./appConfig').then(({ resolveApiUrl, shouldUseRealtimeSse }) => {
      if (disposed || !shouldUseRealtimeSse()) return;
      if (sseRetryCount >= 4) return;
      try {
        const sseUrl = resolveApiUrl('/api/site/events');
        const es = new EventSource(sseUrl);
        eventSource = es;

        es.addEventListener('connected', (evt: MessageEvent) => {
          sseRetryCount = 0;
          try {
            const info = JSON.parse(evt.data);
            const serverVersion = Number(info?.version || 0);
            if (lastSeenVersion > 0 && serverVersion > lastSeenVersion) {
              void syncPublicSiteConfigFromServer(true);
              triggerAttractionsSync();
            }
            if (serverVersion > lastSeenVersion) {
              lastSeenVersion = serverVersion;
            }
          } catch {
            // Ignore malformed handshake
          }
        });

        es.addEventListener('site_update', (evt: MessageEvent) => {
          try {
            const payload = JSON.parse(evt.data) as LiveSiteSyncMessage;
            handleLiveMessage(payload);
          } catch {
            void syncPublicSiteConfigFromServer(true);
          }
        });

        es.onerror = () => {
          if (disposed) return;
          try {
            es.close();
          } catch {
            // Ignore
          }
          if (eventSource === es) {
            eventSource = null;
          }
          sseRetryCount += 1;
          if (sseRetryCount >= 4) return;
          const backoffMs = Math.min(60_000, 10_000 * Math.pow(2, sseRetryCount - 1));
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            if (!disposed && document.visibilityState !== 'hidden') {
              connectSse();
            }
          }, backoffMs);
        };
      } catch {
        // Fallback layers still active
      }
    });
  };

  connectSse();

  // Layer 3: Supabase Realtime postgres_changes subscription on site_settings (primary cross-domain live transport)
  void import('../lib/supabase').then(({ supabase, isSupabaseConfigured }) => {
    if (disposed || !isSupabaseConfigured || !supabase) return;
    try {
      supabaseClientRef = supabase;
      supabaseChannel = supabase
        .channel('tiqsey-live-site-settings')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'site_settings' },
          (payload: any) => {
            if (disposed) return;
            const row = payload?.new;
            const key = typeof row?.key === 'string' ? row.key : '';
            const rawVal = row?.value;
            if (!key || !PUBLIC_SUPABASE_SETTINGS_KEY_SET.has(key) || !rawVal) return;

            let parsed: any = rawVal;
            if (typeof rawVal === 'string') {
              try {
                parsed = JSON.parse(rawVal);
              } catch {
                parsed = null;
              }
            }

            if (key === 'favicon') {
              if (parsed && typeof parsed === 'object' && typeof parsed.url === 'string') {
                triggerFaviconSync(parsed);
              } else {
                triggerFaviconSync();
              }
            } else if (key === 'admin_attractions_catalog') {
              if (Array.isArray(parsed) && parsed.length > 0) {
                triggerAttractionsSync(parsed);
              } else {
                triggerAttractionsSync();
              }
            } else if (key.startsWith('admin_')) {
              const section = key.slice('admin_'.length);
              if (parsed !== null && parsed !== undefined) {
                applyPublicConfigSection(section, parsed);
              } else {
                void syncPublicSiteConfigFromSupabase(true);
              }
            }
          }
        )
        .subscribe((status: string) => {
          isSupabaseRealtimeSubscribed = status === 'SUBSCRIBED';
        });
    } catch {
      // Realtime optional when publication is disabled on project
    }
  });

  // Layer 4: Gentle tab-resume re-sync (60s cooldown, skipped when Supabase Realtime is actively connected)
  const handleResumeSync = () => {
    if (disposed || document.visibilityState === 'hidden') return;
    if (isSupabaseRealtimeSubscribed) return;

    const now = Date.now();
    if (now - lastFocusSyncAt < 60_000) return;
    lastFocusSyncAt = now;

    void syncPublicSiteConfigFromSupabase(false).then((sb) => {
      if (!sb.ok && !disposed) {
        void syncPublicSiteConfigFromServer(false);
      }
    });
  };

  document.addEventListener('visibilitychange', handleResumeSync);

  return () => {
    disposed = true;
    isSupabaseRealtimeSubscribed = false;
    document.removeEventListener('visibilitychange', handleResumeSync);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (eventSource) {
      try {
        eventSource.close();
      } catch {
        // Ignore
      }
      eventSource = null;
    }
    if (broadcastChannel) {
      try {
        broadcastChannel.close();
      } catch {
        // Ignore
      }
      broadcastChannel = null;
    }
    if (supabaseChannel && supabaseClientRef) {
      try {
        supabaseClientRef.removeChannel(supabaseChannel);
      } catch {
        // Ignore
      }
    }
  };
}

export function parseSafeTimestamp(val?: string | null): number {
  if (!val) return 0;
  const parsed = Date.parse(val);
  if (!Number.isNaN(parsed)) return parsed;
  // Normalize formats like "17 Jul 2026 09:12 PM" for Safari compatibility
  const match = String(val).trim().match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?$/i);
  if (match) {
    const [, dayStr, monStr, yearStr, hourStr, minStr, ampm] = match;
    const months: Record<string, number> = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
    };
    const m = months[monStr.slice(0, 3).toLowerCase()];
    if (m !== undefined) {
      let hours = hourStr ? Number(hourStr) : 0;
      const mins = minStr ? Number(minStr) : 0;
      if (ampm) {
        const up = ampm.toUpperCase();
        if (up === 'PM' && hours < 12) hours += 12;
        if (up === 'AM' && hours === 12) hours = 0;
      }
      const d = new Date(Number(yearStr), m, Number(dayStr), hours, mins);
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }
  }
  return 0;
}

export function formatSafeDate(val?: string | null): string {
  const ts = parseSafeTimestamp(val);
  if (!ts) return val ? String(val) : '—';
  return new Date(ts).toLocaleDateString();
}

export function formatSafeDateTime(val?: string | null): string {
  const ts = parseSafeTimestamp(val);
  if (!ts) return val ? String(val) : '—';
  return new Date(ts).toLocaleString();
}

export function toSafeIsoString(val?: string | null): string {
  const ts = parseSafeTimestamp(val);
  if (!ts) return val ? String(val) : '';
  return new Date(ts).toISOString();
}

function normalizeBookingRecord(raw: any): LiveBookingRecord {
  const totalPrice = Number(raw?.totalPrice ?? raw?.total_price ?? raw?.price ?? 0) || 0;
  const collectedAmount = Number(raw?.collectedAmount ?? raw?.collected_amount ?? totalPrice) || 0;
  const guest = raw?.guestInfo && typeof raw.guestInfo === 'object' ? raw.guestInfo : {};
  const customerName = String(
    raw?.customerName ||
      raw?.customer_name ||
      guest?.name ||
      raw?.guest_name ||
      raw?.userName ||
      'Guest Customer'
  ).trim() || 'Guest Customer';
  const customerEmail = String(
    raw?.customerEmail ||
      raw?.customer_email ||
      guest?.email ||
      raw?.guest_email ||
      raw?.userEmail ||
      ''
  ).trim();
  const customerPhone = String(
    raw?.customerPhone ||
      raw?.customer_phone ||
      guest?.phone ||
      raw?.guest_phone ||
      ''
  ).trim();
  const travelers =
    Number(raw?.ticketsCount ?? raw?.tickets_count ?? raw?.travelers ?? raw?.guests ?? 1) || 1;
  const childCountRaw = Number(raw?.childCount ?? raw?.child_count ?? raw?.children ?? 0);
  const childCount = Number.isFinite(childCountRaw) && childCountRaw > 0 ? childCountRaw : 0;

  let passengers: LiveBookingPassenger[] | undefined;
  try {
    const rawPax = raw?.passengers ?? raw?.passengers_json ?? guest?.passengers;
    const parsedPax = typeof rawPax === 'string' ? JSON.parse(rawPax) : rawPax;
    if (Array.isArray(parsedPax) && parsedPax.length > 0) {
      passengers = parsedPax.map((p: any) => ({
        name: p?.name ? String(p.name) : undefined,
        firstName: p?.firstName || p?.first_name ? String(p.firstName || p.first_name) : undefined,
        lastName: p?.lastName || p?.last_name ? String(p.lastName || p.last_name) : undefined,
        type: p?.type ? String(p.type) : undefined,
        email: p?.email ? String(p.email) : undefined,
        phone: p?.phone ? String(p.phone) : undefined,
        phoneCode: p?.phoneCode || p?.phone_code ? String(p.phoneCode || p.phone_code) : undefined,
        gender: p?.gender ? String(p.gender) : undefined,
        dob: p?.dob ? String(p.dob) : undefined,
      }));
    }
  } catch {
    // Ignore malformed passengers JSON
  }

  const orderNumber = raw?.order_number || raw?.orderId ? String(raw.order_number || raw.orderId) : undefined;
  const pnrNumber = raw?.pnr_number || raw?.bookingRef || raw?.booking_ref ? String(raw.pnr_number || raw.bookingRef || raw.booking_ref) : undefined;
  const vendorPayableRaw = raw?.vendorPayable ?? raw?.vendor_payable;

  return {
    id: String(raw?.id || raw?.bookingRef || raw?.booking_ref || Math.random().toString(36).slice(2)),
    bookingRef: String(raw?.bookingRef || raw?.booking_ref || raw?.pnr_number || raw?.orderId || 'N/A'),
    orderId: String(raw?.orderId || raw?.order_number || raw?.bookingRef || raw?.id || 'N/A'),
    orderNumber,
    pnrNumber,
    customerName,
    customerEmail,
    customerPhone,
    createdAt: String(raw?.createdAt || raw?.created_at || new Date().toISOString()),
    attractionId: String(raw?.attractionId || raw?.attraction_id || ''),
    attractionName: String(raw?.attractionName || raw?.attraction_name || raw?.title || 'Tiqsey Experience'),
    attractionImageUrl: raw?.attractionImageUrl || raw?.attraction_image_url ? String(raw.attractionImageUrl || raw.attraction_image_url) : undefined,
    variant: String(raw?.variant || raw?.optionName || 'Standard Admission'),
    totalPrice,
    collectedAmount,
    travelers,
    childCount,
    bookingDate: String(raw?.bookingDate || raw?.booking_date || raw?.date || ''),
    timeslot: raw?.timeslot ? String(raw.timeslot) : undefined,
    status: String(raw?.status || 'confirmed').toLowerCase(),
    city: raw?.city ? String(raw.city) : undefined,
    source: raw?.source ? String(raw.source) : 'Direct Website',
    passengers,
    notes: raw?.notes ? String(raw.notes) : undefined,
    vendorName: raw?.vendorName || raw?.vendor_name ? String(raw.vendorName || raw.vendor_name) : undefined,
    vendorPayable: vendorPayableRaw !== null && vendorPayableRaw !== undefined && vendorPayableRaw !== '' ? vendorPayableRaw : undefined,
    vendorCurrency: raw?.vendorCurrency || raw?.vendor_currency ? String(raw.vendorCurrency || raw.vendor_currency) : undefined,
    assignedAgentId: raw?.assignedAgentId || raw?.assigned_agent_id ? String(raw.assignedAgentId || raw.assigned_agent_id) : undefined,
    assignedAgentName: raw?.assignedAgentName || raw?.assigned_agent_name ? String(raw.assignedAgentName || raw.assigned_agent_name) : undefined,
    assignedAgentEmail: raw?.assignedAgentEmail || raw?.assigned_agent_email ? String(raw.assignedAgentEmail || raw.assigned_agent_email) : undefined,
    paymentCurrency: raw?.paymentCurrency || raw?.payment_currency || 'EUR',
    paymentPrice: Number(raw?.paymentPrice ?? raw?.payment_price ?? totalPrice) || totalPrice,
    paymentSymbol: raw?.paymentSymbol || raw?.payment_symbol || '€',
    paymentMethod: raw?.paymentMethod || raw?.payment_method || undefined,
    paymentProvider: raw?.paymentProvider || raw?.payment_provider || undefined,
    paymentStatus: raw?.paymentStatus || raw?.payment_status || undefined,
    paypalOrderId: raw?.paypalOrderId || raw?.paypal_order_id || undefined,
    paypalCaptureId: raw?.paypalCaptureId || raw?.paypal_capture_id || undefined,
    payerEmail: raw?.payerEmail || raw?.payer_email || undefined,
    refundId: raw?.refundId || raw?.refund_id || undefined,
    refundedAt: raw?.refundedAt || raw?.refunded_at || undefined,
  };
}

export async function refundPayPalBooking(
  bookingId: string,
  reason: string,
  adminEmail?: string
): Promise<{
  success: boolean;
  refund?: { refundId: string; status: string; amountEur: number; currency: string; refundedAt: string };
  error?: string;
}> {
  const res = await fetchJsonSafely<any>('/api/admin/payments/paypal/refund', {
    method: 'POST',
    headers: {
      ...buildAdminHeaders(adminEmail),
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ bookingId, reason }),
  });

  if (res.ok && res.data?.success) {
    return {
      success: true,
      refund: res.data.refund,
    };
  }

  return {
    success: false,
    error: res.data?.error || 'Unable to process PayPal refund.',
  };
}

export async function fetchAdminLiveBookings(adminEmail?: string): Promise<LiveBookingRecord[]> {
  const res = await fetchJsonSafely<any>('/api/bookings', {
    method: 'GET',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
  });

  let rows: any[] = [];
  if (res.ok && res.data) {
    if (Array.isArray(res.data)) {
      rows = res.data;
    } else if (Array.isArray(res.data.bookings)) {
      rows = res.data.bookings;
    } else if (Array.isArray(res.data.data)) {
      rows = res.data.data;
    }
  }

  if (rows.length === 0) {
    for (const key of ['tiqsey_bookings', 'tiqsey_admin_bookings', 'bookings']) {
      try {
        const stored = localStorage.getItem(key);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            rows = parsed;
            break;
          }
        }
      } catch {
        // Ignore parse error
      }
    }
  }

  return rows.map(normalizeBookingRecord).sort((a, b) => {
    return parseSafeTimestamp(b.createdAt) - parseSafeTimestamp(a.createdAt);
  });
}

export async function fetchAdminLiveAttractions(): Promise<
  Array<{ id: string; name: string; city: string; category: string; price: number }>
> {
  const res = await fetchJsonSafely<any>('/api/inventory/attractions', {
    method: 'GET',
  });
  let list: any[] = [];
  if (res.ok && res.data) {
    if (Array.isArray(res.data)) list = res.data;
    else if (Array.isArray(res.data.attractions)) list = res.data.attractions;
  }
  if (list.length === 0) {
    list = POPULAR_ATTRACTIONS as any[];
  }
  return list.map((a) => ({
    id: String(a.id || ''),
    name: String(a.name || a.title || 'Untitled Activity'),
    city: String(a.city || a.destination || 'Global'),
    category: String(a.category || 'Experience'),
    price: Number(a.price ?? a.startingPrice ?? 0) || 0,
  }));
}

export async function loadSupportTickets(adminEmail?: string): Promise<{
  tickets: SupportTicket[];
  source: 'server' | 'local';
}> {
  const res = await fetchJsonSafely<{ success?: boolean; tickets?: SupportTicket[] }>(
    '/api/admin/support/tickets',
    {
      method: 'GET',
      headers: buildAdminHeaders(adminEmail),
      credentials: 'include',
    }
  );
  if (res.ok && res.data?.success && Array.isArray(res.data.tickets)) {
    try {
      localStorage.setItem(LOCAL_TICKETS_KEY, JSON.stringify(res.data.tickets));
    } catch {
      // Ignore
    }
    return { tickets: res.data.tickets, source: 'server' };
  }

  try {
    const raw = localStorage.getItem(LOCAL_TICKETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return { tickets: parsed as SupportTicket[], source: 'local' };
      }
    }
  } catch {
    // Ignore
  }
  return { tickets: [], source: 'local' };
}

export async function createSupportTicket(
  input: Omit<SupportTicket, 'id' | 'ticketNumber' | 'createdAt' | 'updatedAt'>,
  adminEmail?: string
): Promise<{ ok: boolean; ticket?: SupportTicket; error?: string }> {
  const res = await fetchJsonSafely<{ success?: boolean; ticket?: SupportTicket; error?: string }>(
    '/api/admin/support/tickets',
    {
      method: 'POST',
      headers: buildAdminHeaders(adminEmail),
      credentials: 'include',
      body: JSON.stringify({ ...input, adminEmail }),
    }
  );

  if (res.ok && res.data?.success && res.data.ticket) {
    return { ok: true, ticket: res.data.ticket };
  }
  if (res.isJson && res.status >= 400 && res.status < 500 && res.data?.error) {
    return { ok: false, error: res.data.error };
  }

  // Local fallback
  const now = new Date().toISOString();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const localTicket: SupportTicket = {
    ...input,
    id: `tkt_local_${Date.now()}`,
    ticketNumber: `SUP-${new Date().getFullYear().toString().slice(-2)}${String(new Date().getMonth() + 1).padStart(2, '0')}-${suffix}`,
    createdAt: now,
    updatedAt: now,
  };
  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_TICKETS_KEY) || '[]');
    const updated = [localTicket, ...(Array.isArray(existing) ? existing : [])];
    localStorage.setItem(LOCAL_TICKETS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return { ok: true, ticket: localTicket };
}

export async function updateSupportTicket(
  id: string,
  patch: Partial<Pick<SupportTicket, 'status' | 'priority' | 'category' | 'subject' | 'internalNotes'>>,
  adminEmail?: string
): Promise<{ ok: boolean; ticket?: SupportTicket; error?: string }> {
  const res = await fetchJsonSafely<{ success?: boolean; ticket?: SupportTicket; error?: string }>(
    `/api/admin/support/tickets/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: buildAdminHeaders(adminEmail),
      credentials: 'include',
      body: JSON.stringify({ ...patch, adminEmail }),
    }
  );
  if (res.ok && res.data?.success && res.data.ticket) {
    return { ok: true, ticket: res.data.ticket };
  }
  if (res.isJson && res.status >= 400 && res.status < 500 && res.data?.error) {
    return { ok: false, error: res.data.error };
  }

  // Local fallback
  try {
    const existing: SupportTicket[] = JSON.parse(localStorage.getItem(LOCAL_TICKETS_KEY) || '[]');
    let found: SupportTicket | undefined;
    const next = existing.map((t) => {
      if (t.id === id) {
        found = { ...t, ...patch, updatedAt: new Date().toISOString() };
        return found;
      }
      return t;
    });
    localStorage.setItem(LOCAL_TICKETS_KEY, JSON.stringify(next));
    if (found) return { ok: true, ticket: found };
  } catch {
    // Ignore
  }
  return { ok: false, error: 'Unable to update ticket.' };
}

export async function deleteSupportTicket(
  id: string,
  adminEmail?: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetchJsonSafely<{ success?: boolean; error?: string }>(
    `/api/admin/support/tickets/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: buildAdminHeaders(adminEmail),
      credentials: 'include',
    }
  );
  if (res.ok && res.data?.success) {
    return { ok: true };
  }
  if (res.isJson && res.status >= 400 && res.status < 500 && res.data?.error) {
    return { ok: false, error: res.data.error };
  }

  try {
    const existing: SupportTicket[] = JSON.parse(localStorage.getItem(LOCAL_TICKETS_KEY) || '[]');
    localStorage.setItem(
      LOCAL_TICKETS_KEY,
      JSON.stringify(existing.filter((t) => t.id !== id))
    );
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to delete ticket.' };
  }
}

export function sanitizeUrlOrEmpty(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  return isSafeNavigationUrl(trimmed) ? trimmed : '';
}

/**
 * Exports tabular data to CSV while neutralizing leading formula characters
 * (=, +, -, @, tab, CR) to prevent spreadsheet formula injection.
 */
export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escapeCell = (raw: string | number | boolean | null | undefined): string => {
    let str = raw === null || raw === undefined ? '' : String(raw);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
