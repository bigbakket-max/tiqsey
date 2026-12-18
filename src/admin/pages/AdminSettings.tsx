import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Save,
  RotateCcw,
  Download,
  Globe,
  Receipt,
  Bell,
  ShieldCheck,
  UserCog,
  UserPlus,
  Trash2,
  Lock,
  KeyRound,
  Check,
  Minus,
  Mail,
  Sliders,
  ArrowUpRight,
  RefreshCw,
  Search,
  Coins,
  CheckCircle2,
  AlertTriangle,
  Send,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { SkeletonBox } from '../components/AdminMotion';
import {
  PlatformSettingsConfig,
  AdminRoleKey,
  AdminDirectoryEntry,
  SecurityPolicyConfig,
  NotificationPreferencesConfig,
  CurrencySettingsConfig,
  ExchangeRatesPayload,
  DEFAULT_PLATFORM_SETTINGS,
  loadAdminConfig,
  saveAdminConfig,
  refreshExchangeRatesAdmin,
} from '../../utils/adminConfigClient';
import { CURRENCIES, LANGUAGES, POPULAR_CURRENCY_CODES } from '../../contexts/SettingsContext';
import { getCurrencyFlag } from '../../utils/currencyFlags';
import { fetchJsonSafely } from '../../utils/safeFetch';

export type AdminSettingsSection = 'general' | 'users' | 'security' | 'notifications';

interface AdminSettingsProps {
  section?: AdminSettingsSection;
}

interface ResendEmailSenderStatus {
  provider: 'Resend';
  senderName: string;
  senderEmail: string;
  fromHeader: string;
  configuredFromEnv: string;
  hasApiKey: boolean;
  keySource: 'env' | 'vault' | 'none';
  isVerified: boolean;
  verifiedAt: string | null;
  verifiedResendEmailId: string | null;
  verifiedFromHeader: string | null;
  configError: string | null;
}

interface ResendEmailDeliveryLog {
  id: string;
  provider: 'resend';
  resendEmailId: string;
  templateType: string;
  bookingId: string;
  fromHeader: string;
  verifiedFromHeader: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  deliveryStatus: 'sent' | 'failed' | 'unconfigured';
  httpStatus: number | null;
  errorMessage: string;
  senderVerified: boolean;
  createdAt: string;
}

const EMAIL_TEMPLATE_LABELS: Record<string, string> = {
  booking_confirmed: 'Booking Confirmed',
  booking_rejected: 'Booking Rejected',
  booking_cancelled: 'Booking Cancelled',
  voucher_delivery: 'Ticket Voucher',
  payment_notification: 'Payment Notice',
  refund_notification: 'Refund Notice',
  account_verification: 'Account Verification',
  password_reset: 'Password Reset',
  test_email: 'Sender Test',
};

const PROTECTED_SUPER_ADMIN_EMAILS = new Set([
  'admin@tiqsey.com',
  'superadmin@tiqsey.com',
  'bigbakket@gmail.com',
]);

const CORE_SELECTABLE_ROLE_KEYS: AdminRoleKey[] = [
  'super_admin',
  'admin_manager',
  'booking_manager',
  'booking_agent',
  'customer_support',
  'content_manager',
  'finance_manager',
];

const ROLE_LABELS: Record<AdminRoleKey, string> = {
  super_admin: 'Super Admin',
  admin_manager: 'Admin Manager',
  booking_manager: 'Booking Manager',
  booking_agent: 'Booking Agent',
  customer_support: 'Customer Support',
  content_manager: 'Content Manager',
  finance_manager: 'Finance Manager',
  operations: 'Booking Manager (Legacy Ops)',
  content_editor: 'Content Manager (Legacy Editor)',
  support: 'Customer Support (Legacy)',
};

const ROLE_DESCRIPTIONS: Record<AdminRoleKey, string> = {
  super_admin: 'Full system access across all modules, platform settings, billing, and API credentials',
  admin_manager: 'Manage employees and assigned permissions across staff accounts, roles, and audit logs',
  booking_manager: 'Manage bookings and agents: assign bookings, confirm/cancel orders, and oversee agents',
  booking_agent: 'View and process assigned bookings only, update traveler details, and issue vouchers',
  customer_support: 'Manage customer queries, resolve support tickets, and assist travelers',
  content_manager: 'Manage destinations and activities, pricing schedules, editorial blogs, and appearance',
  finance_manager: 'Manage payments and refunds, settlement captures, and financial reporting',
  operations: 'Manage bookings, activities, customers, payments, and reports',
  content_editor: 'Manage marketing banners, coupons, blog posts, media, and appearance',
  support: 'Handle customer support tickets and view bookings & customer records',
};

const MATRIX_COLUMNS: Array<{ key: AdminRoleKey; label: string }> = [
  { key: 'super_admin', label: 'Super Admin' },
  { key: 'admin_manager', label: 'Admin Mgr' },
  { key: 'booking_manager', label: 'Booking Mgr' },
  { key: 'booking_agent', label: 'Booking Agent' },
  { key: 'customer_support', label: 'Support' },
  { key: 'content_manager', label: 'Content Mgr' },
  { key: 'finance_manager', label: 'Finance Mgr' },
];

const PERMISSION_MATRIX: Array<{
  capability: string;
  super_admin: boolean;
  admin_manager: boolean;
  booking_manager: boolean;
  booking_agent: boolean;
  customer_support: boolean;
  content_manager: boolean;
  finance_manager: boolean;
}> = [
  {
    capability: 'Dashboard & Reports',
    super_admin: true,
    admin_manager: true,
    booking_manager: true,
    booking_agent: true,
    customer_support: false,
    content_manager: false,
    finance_manager: true,
  },
  {
    capability: 'Employees & Permissions',
    super_admin: true,
    admin_manager: true,
    booking_manager: true,
    booking_agent: false,
    customer_support: false,
    content_manager: false,
    finance_manager: false,
  },
  {
    capability: 'All Bookings & Assignment',
    super_admin: true,
    admin_manager: false,
    booking_manager: true,
    booking_agent: false,
    customer_support: true,
    content_manager: false,
    finance_manager: true,
  },
  {
    capability: 'Assigned Bookings Only',
    super_admin: true,
    admin_manager: false,
    booking_manager: true,
    booking_agent: true,
    customer_support: false,
    content_manager: false,
    finance_manager: false,
  },
  {
    capability: 'Destinations & Activities',
    super_admin: true,
    admin_manager: false,
    booking_manager: false,
    booking_agent: false,
    customer_support: false,
    content_manager: true,
    finance_manager: false,
  },
  {
    capability: 'Payments & Refunds',
    super_admin: true,
    admin_manager: false,
    booking_manager: false,
    booking_agent: false,
    customer_support: false,
    content_manager: false,
    finance_manager: true,
  },
  {
    capability: 'Customer Support Queries',
    super_admin: true,
    admin_manager: false,
    booking_manager: true,
    booking_agent: false,
    customer_support: true,
    content_manager: false,
    finance_manager: false,
  },
  {
    capability: 'System Settings & API Keys',
    super_admin: true,
    admin_manager: false,
    booking_manager: false,
    booking_agent: false,
    customer_support: false,
    content_manager: false,
    finance_manager: false,
  },
];

const SECTION_META: Record<
  AdminSettingsSection,
  { title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }
> = {
  general: {
    title: 'General Settings',
    subtitle: 'Configure regional localization defaults, order reference prefixes, and checkout fee rules.',
    icon: Sliders,
  },
  users: {
    title: 'Admin Users & Roles',
    subtitle: 'Manage authorized administrator accounts, role assignments, and capability permissions.',
    icon: UserCog,
  },
  security: {
    title: 'Security',
    subtitle: 'Enforce session timeouts, HTTPS transport rules, audit logging, and allowed admin domains.',
    icon: ShieldCheck,
  },
  notifications: {
    title: 'Notifications',
    subtitle: 'Configure operational alert recipients and automated email triggers across bookings and payments.',
    icon: Bell,
  },
};

function mergePlatformSettings(raw?: Partial<PlatformSettingsConfig> | null): PlatformSettingsConfig {
  const defaultDirectory = DEFAULT_PLATFORM_SETTINGS.adminDirectory || [];
  const defaultSecurity: SecurityPolicyConfig = DEFAULT_PLATFORM_SETTINGS.securityPolicy || {
    sessionTimeoutMinutes: 120,
    requireReauthForDestructive: true,
    enforceStrictHttps: true,
    enableAuditLog: true,
    allowedAdminDomains: 'tiqsey.com, gmail.com',
  };
  const defaultNotifPrefs: NotificationPreferencesConfig = DEFAULT_PLATFORM_SETTINGS.notificationPreferences || {
    recipientEmail: 'admin@tiqsey.com',
    ccSupportTeam: true,
    alertOnLowInventory: true,
    alertOnFailedPayments: true,
    alertOnSupportTickets: true,
  };

  const defaultCurrencySettings: CurrencySettingsConfig = DEFAULT_PLATFORM_SETTINGS.currencySettings || {
    enabledCurrencies: null,
    autoDetectCurrency: true,
    showLanguageBanner: true,
    refreshIntervalMinutes: 30,
    manualRates: {},
  };

  const incomingDir = Array.isArray(raw?.adminDirectory) && raw.adminDirectory.length > 0
    ? raw.adminDirectory
    : defaultDirectory;

  return {
    ...DEFAULT_PLATFORM_SETTINGS,
    ...(raw || {}),
    currencySettings: {
      ...defaultCurrencySettings,
      ...(raw?.currencySettings || {}),
    },
    adminDirectory: incomingDir,
    securityPolicy: {
      ...defaultSecurity,
      ...(raw?.securityPolicy || {}),
    },
    notificationPreferences: {
      ...defaultNotifPrefs,
      ...(raw?.notificationPreferences || {}),
    },
  };
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
        checked ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export default function AdminSettings({ section = 'general' }: AdminSettingsProps) {
  const { user } = useAuth();
  const { notify } = useAdminToast();
  const {
    isSuperAdmin,
    canEdit: canEditSettings,
    canManagePermissions,
  } = useAdminPermission('settings');
  const canMutateUsers = isSuperAdmin || canManagePermissions;
  const canMutateCurrentSection = section === 'users' ? canMutateUsers : canEditSettings;
  const allowedRoleKeysForForm = useMemo(
    () =>
      CORE_SELECTABLE_ROLE_KEYS.filter(
        (key) => isSuperAdmin || (key !== 'super_admin' && key !== 'admin_manager')
      ),
    [isSuperAdmin]
  );

  const [config, setConfig] = useState<PlatformSettingsConfig>(() => mergePlatformSettings(null));
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Local form state for adding an admin user in Users & Roles
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRoleKey>('booking_manager');

  // Live Exchange Rates status & currency search in General Settings
  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRatesPayload | null>(null);
  const [fxRefreshing, setFxRefreshing] = useState(false);
  const [currencySearch, setCurrencySearch] = useState('');

  // Centralized Resend Transactional Email status & delivery logs in Notifications
  const [emailStatus, setEmailStatus] = useState<ResendEmailSenderStatus | null>(null);
  const [emailLogs, setEmailLogs] = useState<ResendEmailDeliveryLog[]>([]);
  const [emailStatusLoading, setEmailStatusLoading] = useState(false);
  const [testEmailRecipient, setTestEmailRecipient] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [lastTestFeedback, setLastTestFeedback] = useState<{
    ok: boolean;
    message: string;
    verifiedFrom?: string;
    resendEmailId?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await loadAdminConfig<PlatformSettingsConfig>(
        'platform_settings',
        user?.email,
        DEFAULT_PLATFORM_SETTINGS
      );
      if (active) {
        const merged = mergePlatformSettings(res.data);
        setConfig(merged);
        setSavedSnapshot(JSON.stringify(merged));
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.email]);

  useEffect(() => {
    if (section !== 'general') return;
    let active = true;
    (async () => {
      const res = await fetchJsonSafely<ExchangeRatesPayload & { success?: boolean }>(
        '/api/site/exchange-rates',
        { method: 'GET' }
      );
      if (active && res.ok && res.data?.success) {
        setFxSnapshot(res.data);
      }
    })();
    return () => {
      active = false;
    };
  }, [section]);

  const loadEmailSenderStatus = async () => {
    setEmailStatusLoading(true);
    const headers: Record<string, string> = {};
    if (user?.email) headers['x-admin-email'] = user.email;
    const res = await fetchJsonSafely<{
      success?: boolean;
      status?: ResendEmailSenderStatus;
      recentLogs?: ResendEmailDeliveryLog[];
    }>('/api/admin/email/status', { method: 'GET', headers });
    setEmailStatusLoading(false);
    if (res.ok && res.data?.success) {
      if (res.data.status) setEmailStatus(res.data.status);
      if (Array.isArray(res.data.recentLogs)) setEmailLogs(res.data.recentLogs);
    }
  };

  useEffect(() => {
    if (section !== 'notifications') return;
    void loadEmailSenderStatus();
    setTestEmailRecipient((prev) => prev || user?.email || '');
  }, [section, user?.email]);

  const handleSendResendTestEmail = async () => {
    const target = testEmailRecipient.trim();
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      notify('warning', 'Enter a valid recipient email address to run the Resend sender verification test.');
      return;
    }
    setTestEmailSending(true);
    setLastTestFeedback(null);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (user?.email) headers['x-admin-email'] = user.email;

    const res = await fetchJsonSafely<{
      success?: boolean;
      delivery?: ResendEmailDeliveryLog;
      status?: ResendEmailSenderStatus;
      recentLogs?: ResendEmailDeliveryLog[];
      error?: string;
    }>('/api/admin/email/test', {
      method: 'POST',
      headers,
      body: JSON.stringify({ to: target }),
    });
    setTestEmailSending(false);

    if (res.data?.status) setEmailStatus(res.data.status);
    if (Array.isArray(res.data?.recentLogs)) setEmailLogs(res.data.recentLogs);

    if (res.ok && res.data?.success && res.data.delivery?.senderVerified) {
      const verifiedFrom = res.data.delivery.verifiedFromHeader || res.data.delivery.fromHeader;
      setLastTestFeedback({
        ok: true,
        message: `Test email sent and verified via Resend.`,
        verifiedFrom,
        resendEmailId: res.data.delivery.resendEmailId,
      });
      notify('success', `Resend confirmed sender ${verifiedFrom}.`);
    } else {
      const errMsg =
        res.data?.error ||
        res.data?.delivery?.errorMessage ||
        'Test email did not confirm support@tiqsey.com in Resend.';
      setLastTestFeedback({
        ok: false,
        message: errMsg,
        verifiedFrom: res.data?.delivery?.verifiedFromHeader || undefined,
        resendEmailId: res.data?.delivery?.resendEmailId || undefined,
      });
      notify('error', errMsg);
    }
  };

  const isDirty = savedSnapshot !== '' && JSON.stringify(config) !== savedSnapshot;
  const adminDirectory = config.adminDirectory || [];
  const securityPolicy = config.securityPolicy || DEFAULT_PLATFORM_SETTINGS.securityPolicy!;
  const notificationPreferences =
    config.notificationPreferences || DEFAULT_PLATFORM_SETTINGS.notificationPreferences!;
  const currencySettings: CurrencySettingsConfig = config.currencySettings || {
    enabledCurrencies: null,
    autoDetectCurrency: true,
    showLanguageBanner: true,
    refreshIntervalMinutes: 30,
    manualRates: {},
  };

  const enabledCurrencySet = useMemo(() => {
    if (!Array.isArray(currencySettings.enabledCurrencies) || currencySettings.enabledCurrencies.length === 0) {
      return new Set(CURRENCIES.map((c) => c.code));
    }
    return new Set(['EUR', ...currencySettings.enabledCurrencies.map((c) => c.toUpperCase())]);
  }, [currencySettings.enabledCurrencies]);

  const filteredAdminCurrencies = useMemo(() => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return CURRENCIES;
    return CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [currencySearch]);

  const updateCurrencySettings = (patch: Partial<CurrencySettingsConfig>) => {
    setConfig((prev) => ({
      ...prev,
      currencySettings: {
        ...(prev.currencySettings || {
          enabledCurrencies: null,
          autoDetectCurrency: true,
          showLanguageBanner: true,
          refreshIntervalMinutes: 30,
          manualRates: {},
        }),
        ...patch,
      },
    }));
  };

  const toggleSupportedCurrency = (code: string) => {
    if (code === 'EUR') return; // EUR is always required as base settlement currency
    const next = new Set(enabledCurrencySet);
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    const list = CURRENCIES.map((c) => c.code).filter((c) => next.has(c));
    const isAllEnabled = list.length === CURRENCIES.length;
    updateCurrencySettings({ enabledCurrencies: isAllEnabled ? null : list });
  };

  const handleRefreshFxNow = async () => {
    setFxRefreshing(true);
    const res = await refreshExchangeRatesAdmin(user?.email);
    setFxRefreshing(false);
    if (res.ok && res.snapshot) {
      setFxSnapshot(res.snapshot);
      notify(
        'success',
        `Live rates refreshed (${res.snapshot.currencyCount || Object.keys(res.snapshot.rates || {}).length} currencies via ${res.snapshot.source || 'FX Feed'}).`
      );
    } else {
      notify('error', res.error || 'Could not refresh live exchange rates.');
    }
  };

  const sectionInfo = SECTION_META[section];
  const SectionIcon = sectionInfo.icon;

  const parsedDomains = useMemo(
    () =>
      securityPolicy.allowedAdminDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    [securityPolicy.allowedAdminDomains]
  );

  const enabledAlertsCount = useMemo(() => {
    const flags = [
      config.emailNewBookingAlerts,
      config.emailCancellationAlerts,
      config.emailDailyDigest,
      notificationPreferences.alertOnLowInventory,
      notificationPreferences.alertOnFailedPayments,
      notificationPreferences.alertOnSupportTickets,
    ];
    return flags.filter(Boolean).length;
  }, [config, notificationPreferences]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutateCurrentSection) {
      notify(
        'error',
        section === 'users'
          ? 'Only Super Admin or Admin Manager can modify staff accounts and role assignments.'
          : 'You do not have permission to edit platform settings.'
      );
      return;
    }
    if (
      config.taxPercent < 0 ||
      config.taxPercent > 50 ||
      config.serviceFeePercent < 0 ||
      config.serviceFeePercent > 50
    ) {
      notify('warning', 'Tax and service fee percentages must be between 0% and 50%.');
      return;
    }

    if (
      section === 'notifications' &&
      notificationPreferences.recipientEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notificationPreferences.recipientEmail.trim())
    ) {
      notify('warning', 'Please enter a valid primary alert recipient email address.');
      return;
    }

    setSaving(true);
    const res = await saveAdminConfig('platform_settings', config, user?.email);
    setSaving(false);
    if (!res.ok) {
      notify('error', res.error || 'Could not save platform settings.');
      return;
    }
    setSavedSnapshot(JSON.stringify(config));
    notify('success', `${sectionInfo.title} saved successfully.`);
  };

  const handleResetSection = () => {
    if (!canMutateCurrentSection) {
      notify('error', 'You do not have permission to modify this section.');
      return;
    }
    const defaults = mergePlatformSettings(null);
    if (section === 'general') {
      setConfig((prev) => ({
        ...prev,
        defaultCurrency: defaults.defaultCurrency,
        defaultLanguage: defaults.defaultLanguage,
        timezone: defaults.timezone,
        bookingPrefix: defaults.bookingPrefix,
        taxPercent: defaults.taxPercent,
        serviceFeePercent: defaults.serviceFeePercent,
        autoConfirmBookings: defaults.autoConfirmBookings,
        currencySettings: defaults.currencySettings,
      }));
    } else if (section === 'users') {
      setConfig((prev) => ({
        ...prev,
        adminDirectory: defaults.adminDirectory,
      }));
    } else if (section === 'security') {
      setConfig((prev) => ({
        ...prev,
        securityPolicy: defaults.securityPolicy,
      }));
    } else if (section === 'notifications') {
      setConfig((prev) => ({
        ...prev,
        emailNewBookingAlerts: defaults.emailNewBookingAlerts,
        emailCancellationAlerts: defaults.emailCancellationAlerts,
        emailDailyDigest: defaults.emailDailyDigest,
        notificationPreferences: defaults.notificationPreferences,
      }));
    }
    notify('info', `Restored default ${sectionInfo.title.toLowerCase()}. Click Save Changes to persist.`);
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: user?.email || 'admin',
      platformSettings: config,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tiqsey-settings-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('success', 'Downloaded platform configuration backup JSON.');
  };

  const handleAddAdminUser = () => {
    if (!canMutateUsers) {
      notify('error', 'Only Super Admin or Admin Manager can add staff accounts.');
      return;
    }
    if (!isSuperAdmin && (newAdminRole === 'super_admin' || newAdminRole === 'admin_manager')) {
      notify('error', 'Only the Super Admin can assign Super Admin or Admin Manager roles.');
      return;
    }
    const email = newAdminEmail.trim().toLowerCase();
    const name = newAdminName.trim() || email.split('@')[0] || 'Admin Member';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify('warning', 'Enter a valid email address for the administrator.');
      return;
    }
    if (adminDirectory.some((entry) => entry.email.toLowerCase() === email)) {
      notify('warning', 'That administrator email is already in the directory.');
      return;
    }

    const newEntry: AdminDirectoryEntry = {
      id: `adm-${Date.now()}`,
      name,
      email,
      role: newAdminRole,
      status: 'invited',
      lastActive: 'Pending first login',
    };

    setConfig((prev) => ({
      ...prev,
      adminDirectory: [...(prev.adminDirectory || []), newEntry],
    }));
    setNewAdminName('');
    setNewAdminEmail('');
    setNewAdminRole('booking_manager');
    notify('info', `Added ${email} to the directory. Click Save Changes to sync with Agents Management.`);
  };

  const handleUpdateAdminEntry = (id: string, patch: Partial<AdminDirectoryEntry>) => {
    if (!canMutateUsers) {
      notify('error', 'Only Super Admin or Admin Manager can change roles or account status.');
      return;
    }
    const target = adminDirectory.find((item) => item.id === id);
    if (!target) return;
    if (
      !isSuperAdmin &&
      (target.role === 'super_admin' ||
        target.role === 'admin_manager' ||
        patch.role === 'super_admin' ||
        patch.role === 'admin_manager')
    ) {
      notify('error', 'Only the Super Admin can modify Super Admin or Admin Manager accounts.');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      adminDirectory: (prev.adminDirectory || []).map((entry) =>
        entry.id === id ? { ...entry, ...patch } : entry
      ),
    }));
  };

  const handleRemoveAdminEntry = (entry: AdminDirectoryEntry) => {
    if (!canMutateUsers) {
      notify('error', 'Only Super Admin or Admin Manager can remove staff accounts.');
      return;
    }
    const lowerEmail = entry.email.toLowerCase();
    if (
      PROTECTED_SUPER_ADMIN_EMAILS.has(lowerEmail) ||
      lowerEmail === (user?.email || '').toLowerCase() ||
      (!isSuperAdmin && (entry.role === 'super_admin' || entry.role === 'admin_manager'))
    ) {
      notify('warning', 'Protected administrator accounts cannot be removed.');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      adminDirectory: (prev.adminDirectory || []).filter((item) => item.id !== entry.id),
    }));
    notify('info', `Removed ${entry.email}. Click Save Changes to confirm.`);
  };

  const updateSecurityPolicy = (patch: Partial<SecurityPolicyConfig>) => {
    setConfig((prev) => ({
      ...prev,
      securityPolicy: {
        ...(prev.securityPolicy || DEFAULT_PLATFORM_SETTINGS.securityPolicy!),
        ...patch,
      },
    }));
  };

  const updateNotificationPrefs = (patch: Partial<NotificationPreferencesConfig>) => {
    setConfig((prev) => ({
      ...prev,
      notificationPreferences: {
        ...(prev.notificationPreferences || DEFAULT_PLATFORM_SETTINGS.notificationPreferences!),
        ...patch,
      },
    }));
  };

  const currencySymbol =
    CURRENCIES.find((c) => c.code === config.defaultCurrency)?.symbol || '€';

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBox className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <SkeletonBox className="h-80 lg:col-span-2 rounded-2xl" />
          <SkeletonBox className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-sky-500/10 border border-blue-200/70 dark:border-sky-500/20 flex items-center justify-center text-blue-600 dark:text-sky-400 shrink-0">
              <SectionIcon className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {sectionInfo.title}
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {sectionInfo.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {section === 'general' && (
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          )}
          {canMutateCurrentSection && (
            <>
              {(isSuperAdmin || section !== 'users') && (
                <button
                  type="button"
                  onClick={handleResetSection}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Defaults
                </button>
              )}
              <button
                type="submit"
                disabled={saving || !isDirty}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Section 1: General Settings */}
      {section === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Globe className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Regional & Localization Defaults
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Display Currency
                  </label>
                  <select
                    value={config.defaultCurrency}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        defaultCurrency: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                  >
                    {CURRENCIES.filter((c) => enabledCurrencySet.has(c.code)).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Storefront Language
                  </label>
                  <select
                    value={config.defaultLanguage}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        defaultLanguage: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.nativeName} ({lang.name} · {lang.code.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Operations Timezone
                  </label>
                  <select
                    value={config.timezone}
                    onChange={(e) => setConfig({ ...config, timezone: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                  >
                    <option value="Europe/Amsterdam">Europe/Amsterdam (CET)</option>
                    <option value="Europe/London">Europe/London (GMT)</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  </select>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2 text-xs">
                <div className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Auto-Suggest Currency by Visitor Country
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Automatically display local currency estimates on first visit without overriding manual selections.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={currencySettings.autoDetectCurrency !== false}
                    onChange={() =>
                      updateCurrencySettings({
                        autoDetectCurrency: !(currencySettings.autoDetectCurrency !== false),
                      })
                    }
                    label="Auto-Suggest Currency by Visitor Country"
                  />
                </div>
                <div className="py-3 last:pb-0 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Show Browser Language Suggestion Banner
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Offer a non-intrusive banner when a visitor&apos;s browser language differs from the active storefront language.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={currencySettings.showLanguageBanner !== false}
                    onChange={() =>
                      updateCurrencySettings({
                        showLanguageBanner: !(currencySettings.showLanguageBanner !== false),
                      })
                    }
                    label="Show Browser Language Suggestion Banner"
                  />
                </div>
              </div>
            </section>

            {/* Supported Currencies & Live Exchange Rate Settings */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Supported Currencies &amp; Live Exchange Rates
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Base payment settlement currency is EUR (€). Enable display currencies and configure live FX sync.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRefreshFxNow()}
                  disabled={fxRefreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${fxRefreshing ? 'animate-spin' : ''}`} />
                  {fxRefreshing ? 'Refreshing...' : 'Refresh Rates Now'}
                </button>
              </div>

              {/* Live FX Feed Status & Cache Interval */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">Live FX Feed Status</span>
                    {fxSnapshot?.rates && !fxSnapshot.stale ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {fxSnapshot?.rates ? 'Cached' : 'Pending Sync'}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    Source: <span className="font-medium text-slate-900 dark:text-white">{fxSnapshot?.source || 'Open ExchangeRate API + ECB'}</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px]">
                    {fxSnapshot?.timestamp
                      ? `Updated ${new Date(fxSnapshot.timestamp).toLocaleString()} · ${fxSnapshot.currencyCount || Object.keys(fxSnapshot.rates || {}).length} rates`
                      : 'Click Refresh Rates Now to fetch latest live rates'}
                  </p>
                  <Link
                    to="/integrations"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-sky-400 hover:underline pt-1"
                  >
                    Configure optional paid FX API key in Integrations
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    Exchange Rate Cache Interval
                  </label>
                  <select
                    value={currencySettings.refreshIntervalMinutes || 30}
                    onChange={(e) =>
                      updateCurrencySettings({ refreshIntervalMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono tabular-nums"
                  >
                    <option value={15}>Every 15 minutes</option>
                    <option value={30}>Every 30 minutes (Recommended)</option>
                    <option value={60}>Every 1 hour</option>
                    <option value={180}>Every 3 hours</option>
                    <option value={360}>Every 6 hours</option>
                    <option value={1440}>Every 24 hours</option>
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Rates are cached server-side in SQLite and synced to storefronts with zero API secrets exposed.
                  </p>
                </div>
              </div>

              {/* Search & Quick Presets for Enabled Currencies */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={currencySearch}
                      onChange={(e) => setCurrencySearch(e.target.value)}
                      placeholder="Filter 65 currencies..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {enabledCurrencySet.size}/{CURRENCIES.length} enabled
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCurrencySettings({ enabledCurrencies: null })}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                    >
                      Enable All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrencySettings({ enabledCurrencies: [...POPULAR_CURRENCY_CODES] })
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                    >
                      Popular 10 Only
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                  {filteredAdminCurrencies.map((c) => {
                    const isEnabled = enabledCurrencySet.has(c.code);
                    const isBase = c.code === 'EUR';
                    const liveRate = fxSnapshot?.rates?.[c.code];
                    return (
                      <button
                        key={c.code}
                        type="button"
                        disabled={isBase}
                        onClick={() => toggleSupportedCurrency(c.code)}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition-colors ${
                          isBase
                            ? 'border-blue-300 dark:border-sky-700 bg-blue-50/70 dark:bg-sky-500/10 cursor-default'
                            : isEnabled
                            ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 cursor-pointer'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-60 hover:opacity-90 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm leading-none">{getCurrencyFlag(c.code)}</span>
                            <span className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                              {c.code}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {c.symbol}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono tabular-nums">
                            {isBase
                              ? 'Base (1.00)'
                              : liveRate
                              ? `1€ = ${liveRate >= 100 ? liveRate.toFixed(0) : liveRate.toFixed(2)}`
                              : c.name}
                          </p>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            isEnabled
                              ? 'bg-emerald-600 text-white'
                              : 'border border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isEnabled && <Check className="w-2.5 h-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Receipt className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Booking References & Checkout Fees
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Order Reference Prefix
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={config.bookingPrefix}
                    onChange={(e) => setConfig({ ...config, bookingPrefix: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-mono font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Default VAT / Tax (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={config.taxPercent}
                    onChange={(e) => setConfig({ ...config, taxPercent: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-mono text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Service Fee (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={config.serviceFeePercent}
                    onChange={(e) => setConfig({ ...config, serviceFeePercent: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-mono text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Auto-Confirm Instant Tickets</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Automatically mark eligible bookings as confirmed upon successful checkout.
                  </p>
                </div>
                <ToggleSwitch
                  checked={config.autoConfirmBookings}
                  onChange={() => setConfig({ ...config, autoConfirmBookings: !config.autoConfirmBookings })}
                  label="Auto-Confirm Instant Tickets"
                />
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Receipt className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Live Checkout Preview</h2>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Sample Booking Ref</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {(config.bookingPrefix || 'TIQ-').trim()}2026-0482
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500 dark:text-slate-400">Sample Base Ticket</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {currencySymbol}100.00
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500 dark:text-slate-400">
                    VAT / Tax ({config.taxPercent}%)
                  </span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {currencySymbol}{config.taxPercent.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500 dark:text-slate-400">
                    Service Fee ({config.serviceFeePercent}%)
                  </span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {currencySymbol}{config.serviceFeePercent.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-slate-200 dark:border-slate-800 font-bold text-slate-900 dark:text-white">
                  <span>Estimated Total</span>
                  <span className="font-mono tabular-nums">
                    {currencySymbol}{(100 + config.taxPercent + config.serviceFeePercent).toFixed(2)}
                  </span>
                </div>
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Related Settings</h2>
              <div className="space-y-1.5 text-xs">
                {[
                  { label: 'Admin Users & Roles', path: '/settings/users', icon: UserCog },
                  { label: 'Security Policy', path: '/settings/security', icon: ShieldCheck },
                  { label: 'Notification Alerts', path: '/settings/notifications', icon: Bell },
                  { label: 'API Keys & Integrations', path: '/integrations', icon: KeyRound },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                        {item.label}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                    </Link>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Section 2: Admin Users & Roles */}
      {section === 'users' && (
        <div className="space-y-6">
          {/* Bidirectional Sync Banner */}
          <div className="bg-blue-50/70 dark:bg-sky-500/10 border border-blue-200/80 dark:border-sky-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                Live Bidirectional Sync with Agents Management & Granular RBAC
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Changes saved here automatically synchronize with employee profiles in Agents Management. Use the Agents workspace for employee IDs, invite links, temporary passwords, custom roles, per-module permissions, and activity audit logs.
              </p>
            </div>
            <Link
              to="/agents"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0 whitespace-nowrap shadow-xs"
            >
              Open Agents Management
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {!canMutateUsers && (
            <div className="bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              Only Super Admin or Admin Manager can create employee accounts, change assigned roles, or modify permissions.
            </div>
          )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <UserCog className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Authorized Admin Directory
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {adminDirectory.length} accounts
                </span>
              </div>

              {/* Add new administrator row */}
              {canMutateUsers && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 text-xs">
                  <input
                    type="text"
                    placeholder="Full name"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <input
                    type="email"
                    placeholder="agent@tiqsey.com"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value as AdminRoleKey)}
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    {allowedRoleKeysForForm.map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {ROLE_LABELS[roleKey]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddAdminUser}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-500 hover:bg-slate-800 dark:hover:bg-sky-400 text-white font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              )}

              {/* Directory Table */}
              <div className="overflow-x-auto -mx-6 px-6">
                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 pr-3 font-semibold">Administrator</th>
                      <th className="py-2.5 px-3 font-semibold">Role</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 pl-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adminDirectory.map((entry) => {
                      const isProtected =
                        PROTECTED_SUPER_ADMIN_EMAILS.has(entry.email.toLowerCase()) ||
                        entry.email.toLowerCase() === (user?.email || '').toLowerCase() ||
                        (!isSuperAdmin && (entry.role === 'super_admin' || entry.role === 'admin_manager'));
                      const controlsDisabled = isProtected || !canMutateUsers;
                      const entryOptions = allowedRoleKeysForForm.includes(entry.role)
                        ? allowedRoleKeysForForm
                        : [entry.role, ...allowedRoleKeysForForm];
                      return (
                        <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-900 dark:text-white">{entry.name}</p>
                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.email}
                            </p>
                          </td>
                          <td className="py-3 px-3">
                            <select
                              value={entry.role}
                              disabled={controlsDisabled}
                              onChange={(e) =>
                                handleUpdateAdminEntry(entry.id, { role: e.target.value as AdminRoleKey })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 disabled:opacity-60"
                            >
                              {entryOptions.map((roleKey) => (
                                <option key={roleKey} value={roleKey}>
                                  {ROLE_LABELS[roleKey] || roleKey}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-3">
                            <select
                              value={entry.status}
                              disabled={controlsDisabled}
                              onChange={(e) =>
                                handleUpdateAdminEntry(entry.id, {
                                  status: e.target.value as AdminDirectoryEntry['status'],
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-70 ${
                                entry.status === 'active'
                                  ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : entry.status === 'invited'
                                  ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  : 'border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              <option value="active">Active</option>
                              <option value="invited">Invited</option>
                              <option value="suspended">Suspended</option>
                            </select>
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {controlsDisabled ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                <Lock className="w-3 h-3" />
                                {isProtected ? 'Protected' : 'Locked'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRemoveAdminEntry(entry)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                                title="Remove administrator"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Role Capabilities Matrix */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Role Permission Matrix
                </h2>
              </div>

              <div className="overflow-x-auto -mx-6 px-6">
                <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 pr-3 font-semibold">Module / Area</th>
                      {MATRIX_COLUMNS.map((col) => (
                        <th key={col.key} className="py-2 px-2 text-center font-semibold">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {PERMISSION_MATRIX.map((row) => (
                      <tr key={row.capability}>
                        <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                          {row.capability}
                        </td>
                        {MATRIX_COLUMNS.map((col) => {
                          const enabled = Boolean((row as Record<string, unknown>)[col.key]);
                          return (
                            <td key={col.key} className="py-2.5 px-2 text-center">
                              {enabled ? (
                                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                              ) : (
                                <Minus className="w-4 h-4 text-slate-300 dark:text-slate-700 mx-auto" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Admin Session</h2>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 text-xs">
                <p className="text-[11px] text-slate-400">Signed in as</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {user?.name || 'System Admin'}
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {user?.email || 'admin@tiqsey.com'}
                </p>
              </div>
              <div className="space-y-2.5 text-xs">
                {CORE_SELECTABLE_ROLE_KEYS.map((roleKey) => (
                  <div key={roleKey} className="border-l-2 border-slate-200 dark:border-slate-700 pl-3">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{ROLE_LABELS[roleKey]}</p>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                      {ROLE_DESCRIPTIONS[roleKey]}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
        </div>
      )}

      {/* Section 3: Security */}
      {section === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Lock className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Session & Transport Safeguards
                </h2>
              </div>

              <div className="text-xs space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Idle Session Timeout
                    </label>
                    <select
                      value={securityPolicy.sessionTimeoutMinutes}
                      onChange={(e) =>
                        updateSecurityPolicy({ sessionTimeoutMinutes: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                    >
                      <option value={30}>30 minutes</option>
                      <option value={60}>60 minutes</option>
                      <option value={120}>2 hours (Recommended)</option>
                      <option value={480}>8 hours</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Allowed Admin Email Domains
                    </label>
                    <input
                      type="text"
                      value={securityPolicy.allowedAdminDomains}
                      onChange={(e) => updateSecurityPolicy({ allowedAdminDomains: e.target.value })}
                      placeholder="tiqsey.com, gmail.com"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Confirm Destructive Actions
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        Require explicit confirmation before deleting activities, revoking API keys, or resetting configs.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={securityPolicy.requireReauthForDestructive}
                      onChange={() =>
                        updateSecurityPolicy({
                          requireReauthForDestructive: !securityPolicy.requireReauthForDestructive,
                        })
                      }
                      label="Confirm Destructive Actions"
                    />
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Enforce Strict HTTPS
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        Restrict admin API sessions and cookies to encrypted TLS connections on production domains.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={securityPolicy.enforceStrictHttps}
                      onChange={() =>
                        updateSecurityPolicy({ enforceStrictHttps: !securityPolicy.enforceStrictHttps })
                      }
                      label="Enforce Strict HTTPS"
                    />
                  </div>
                  <div className="py-3 last:pb-0 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Administrator Audit Logging
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        Record configuration edits, role updates, and integration key changes for operational review.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={securityPolicy.enableAuditLog}
                      onChange={() =>
                        updateSecurityPolicy({ enableAuditLog: !securityPolicy.enableAuditLog })
                      }
                      label="Administrator Audit Logging"
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Security Posture</h2>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Connection Protocol</span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'HTTPS / TLS' : 'Local Dev'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Session Timeout</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {securityPolicy.sessionTimeoutMinutes} min
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Audit Trail</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {securityPolicy.enableAuditLog ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="pt-1">
                  <p className="text-slate-500 dark:text-slate-400 mb-1.5">Verified Admin Domains</p>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedDomains.length > 0 ? (
                      parsedDomains.map((domain) => (
                        <span
                          key={domain}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                        >
                          @{domain}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400 italic">No domain restriction configured</span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Section 4: Notifications */}
      {section === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Centralized Resend Transactional Email Provider & Verification */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Resend Transactional Email Provider
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Backend-only sender identity enforced via EMAIL_FROM_ADDRESS across all customer and admin emails.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  {emailStatus?.isVerified ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified via Resend
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Pending Resend Verification
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadEmailSenderStatus()}
                    disabled={emailStatusLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${emailStatusLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Mandatory From Header
                  </span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white break-all">
                    {emailStatus?.fromHeader || 'Tiqsey Support <support@tiqsey.com>'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Provider: Resend · No sandbox fallback allowed
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Backend Resend API Key
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    {emailStatus?.hasApiKey ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          Configured ({emailStatus.keySource === 'env' ? 'RESEND_API_KEY env' : 'Encrypted Vault'})
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className="text-rose-600 dark:text-rose-400">Not Configured on Server</span>
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {emailStatus?.hasApiKey
                      ? 'Key is kept strictly on the backend and never exposed to the browser.'
                      : 'Add RESEND_API_KEY in server secrets or configure Resend in API Integrations.'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1">
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  Covered Transactional Flows
                </p>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  Booking confirmations, booking rejections, cancellations, digital vouchers, payment receipts, refund notices, account verification, and password resets.
                </p>
              </div>

              {/* Live Test Email & Resend From-Header Verification */}
              <div className="space-y-2.5 pt-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Send Live Test Email &amp; Verify From Header in Resend
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="email"
                    value={testEmailRecipient}
                    onChange={(e) => setTestEmailRecipient(e.target.value)}
                    placeholder="recipient@tiqsey.com"
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSendResendTestEmail()}
                    disabled={testEmailSending}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testEmailSending ? 'Sending & Verifying...' : 'Send & Verify Test Email'}
                  </button>
                </div>

                {lastTestFeedback && (
                  <div
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      lastTestFeedback.ok
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    <p className="font-semibold">{lastTestFeedback.message}</p>
                    {lastTestFeedback.verifiedFrom && (
                      <p className="font-mono text-[11px]">
                        Verified Resend From Header: {lastTestFeedback.verifiedFrom}
                      </p>
                    )}
                    {lastTestFeedback.resendEmailId && (
                      <p className="font-mono text-[11px] opacity-80">
                        Resend Email ID: {lastTestFeedback.resendEmailId}
                      </p>
                    )}
                  </div>
                )}

                {emailStatus?.verifiedFromHeader && !lastTestFeedback && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                    Last verified in Resend: {emailStatus.verifiedFromHeader}
                    {emailStatus.verifiedAt ? ` (${new Date(emailStatus.verifiedAt).toLocaleString()})` : ''}
                  </p>
                )}
              </div>

              {/* Recent Transactional Delivery Logs */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Recent Email Delivery Logs
                  </h3>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {emailLogs.length} recent
                  </span>
                </div>
                {emailLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                    No transactional emails have been dispatched yet. Send a test email above to verify delivery.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Type</th>
                          <th className="px-3 py-2 font-semibold">Recipient</th>
                          <th className="px-3 py-2 font-semibold">From</th>
                          <th className="px-3 py-2 font-semibold">Status</th>
                          <th className="px-3 py-2 font-semibold text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {emailLogs.slice(0, 10).map((log) => (
                          <tr key={log.id} className="align-top">
                            <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {EMAIL_TEMPLATE_LABELS[log.templateType] || log.templateType}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              <div className="truncate max-w-[160px]">{log.recipientEmail}</div>
                              {log.errorMessage && (
                                <div className="text-[10px] font-sans text-rose-600 dark:text-rose-400 mt-0.5 max-w-[220px]">
                                  {log.errorMessage}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {log.verifiedFromHeader || log.fromHeader}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                  log.deliveryStatus === 'sent'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                    : log.deliveryStatus === 'unconfigured'
                                    ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400'
                                    : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {log.deliveryStatus === 'sent'
                                  ? log.senderVerified
                                    ? 'Sent & Verified'
                                    : 'Sent'
                                  : log.deliveryStatus === 'unconfigured'
                                  ? 'Key Needed'
                                  : 'Failed'}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                              {new Date(log.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Mail className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Alert Routing & Recipients
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs items-end">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Primary Alert Recipient Email
                  </label>
                  <input
                    type="email"
                    value={notificationPreferences.recipientEmail}
                    onChange={(e) => updateNotificationPrefs({ recipientEmail: e.target.value })}
                    placeholder="admin@tiqsey.com"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">CC Support Inbox</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Copy support@tiqsey.com on booking & refund notices
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={notificationPreferences.ccSupportTeam}
                    onChange={() =>
                      updateNotificationPrefs({ ccSupportTeam: !notificationPreferences.ccSupportTeam })
                    }
                    label="CC Support Inbox"
                  />
                </div>
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Bell className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Operational Email Triggers
                </h2>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {[
                  {
                    id: 'emailNewBookingAlerts',
                    title: 'New Booking Alerts',
                    desc: 'Send instant email alerts when a customer completes an order.',
                    checked: config.emailNewBookingAlerts,
                    toggle: () => setConfig({ ...config, emailNewBookingAlerts: !config.emailNewBookingAlerts }),
                  },
                  {
                    id: 'emailCancellationAlerts',
                    title: 'Cancellation & Refund Notices',
                    desc: 'Notify operations immediately when an order is cancelled or refunded.',
                    checked: config.emailCancellationAlerts,
                    toggle: () =>
                      setConfig({ ...config, emailCancellationAlerts: !config.emailCancellationAlerts }),
                  },
                  {
                    id: 'emailDailyDigest',
                    title: 'Daily Performance Summary',
                    desc: 'Deliver an automated end-of-day revenue and ticket volume recap.',
                    checked: config.emailDailyDigest,
                    toggle: () => setConfig({ ...config, emailDailyDigest: !config.emailDailyDigest }),
                  },
                  {
                    id: 'alertOnLowInventory',
                    title: 'Low Activity Availability Alerts',
                    desc: 'Warn operations when featured attraction time slots drop below threshold.',
                    checked: notificationPreferences.alertOnLowInventory,
                    toggle: () =>
                      updateNotificationPrefs({
                        alertOnLowInventory: !notificationPreferences.alertOnLowInventory,
                      }),
                  },
                  {
                    id: 'alertOnFailedPayments',
                    title: 'Failed Payment & Dispute Alerts',
                    desc: 'Send high-priority alerts on declined transactions or gateway webhooks.',
                    checked: notificationPreferences.alertOnFailedPayments,
                    toggle: () =>
                      updateNotificationPrefs({
                        alertOnFailedPayments: !notificationPreferences.alertOnFailedPayments,
                      }),
                  },
                  {
                    id: 'alertOnSupportTickets',
                    title: 'New Support Ticket Notifications',
                    desc: 'Alert the support queue whenever a customer submits a new help request.',
                    checked: notificationPreferences.alertOnSupportTickets,
                    toggle: () =>
                      updateNotificationPrefs({
                        alertOnSupportTickets: !notificationPreferences.alertOnSupportTickets,
                      }),
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                      <p className="text-slate-500 dark:text-slate-400">{item.desc}</p>
                    </div>
                    <ToggleSwitch checked={item.checked} onChange={item.toggle} label={item.title} />
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Bell className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Delivery Summary</h2>
              </div>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Email Provider</span>
                  <span className="font-semibold text-slate-900 dark:text-white">Resend</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Sender Address</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200">support@tiqsey.com</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Resend Verification</span>
                  <span
                    className={`font-semibold ${
                      emailStatus?.isVerified
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {emailStatus?.isVerified ? 'Verified' : 'Pending Test'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Active Triggers</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {enabledAlertsCount} / 6
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Primary Inbox</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200 truncate max-w-[160px]">
                    {notificationPreferences.recipientEmail || 'Unset'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-500 dark:text-slate-400">Support CC</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {notificationPreferences.ccSupportTeam ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>
              <Link
                to="/integrations"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-sky-400 hover:underline pt-1"
              >
                Manage Resend credentials in API Integrations
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </section>
          </div>
        </div>
      )}
    </form>
  );
}
