import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Database,
  Map,
  MapPin,
  ShieldCheck,
  CreditCard,
  Wallet,
  Mail,
  RefreshCw,
  Compass,
  Plug,
  Search,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CircleSlash,
  Clock,
  Lock,
  RotateCw,
  Trash2,
  Eye,
  EyeOff,
  X,
  Activity,
  SlidersHorizontal,
  Save,
  Zap,
  ShieldAlert,
  Info,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import { ADMIN_EASE, DiamondDotsSpinner } from '../components/AdminMotion';
import {
  fetchAdminIntegrations,
  fetchIntegrationAuditLogs,
  createCustomIntegration,
  updateAdminIntegration,
  revokeIntegrationCredentials,
  testAdminIntegration,
  deleteCustomIntegration,
  type IntegrationAdminView,
  type IntegrationsSummaryStats,
  type IntegrationAuditLogView,
  type IntegrationCategory,
  type IntegrationEnvironment,
  type IntegrationErrorCategory,
  type ConnectionTestResult,
} from '../../utils/apiIntegrationsClient';

const CATEGORY_TABS: Array<{ id: 'all' | IntegrationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'database_auth', label: 'Database & Auth' },
  { id: 'maps_places', label: 'Maps & Places' },
  { id: 'payments', label: 'Payments' },
  { id: 'email_currency', label: 'Email & Currency' },
  { id: 'affiliates', label: 'Affiliates' },
  { id: 'custom', label: 'Custom' },
];

const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  database_auth: 'Database & Auth',
  maps_places: 'Maps & Places',
  payments: 'Payments',
  email_currency: 'Email & Currency',
  affiliates: 'Affiliates',
  custom: 'Custom',
};

const ERROR_CATEGORY_LABELS: Record<IntegrationErrorCategory, string> = {
  none: 'Healthy',
  auth_failure: 'Authentication Failure',
  invalid_api_key: 'Invalid API Key',
  permission_error: 'Permission Error',
  endpoint_error: 'Endpoint Error',
  timeout: 'Connection Timeout',
  missing_credentials: 'Missing Credentials',
};

function getProviderIcon(slug: string, category: IntegrationCategory) {
  switch (slug) {
    case 'supabase':
      return Database;
    case 'google-maps':
      return Map;
    case 'google-places':
      return MapPin;
    case 'google-oauth':
      return ShieldCheck;
    case 'stripe':
      return CreditCard;
    case 'paypal':
      return Wallet;
    case 'email-smtp':
      return Mail;
    case 'currency-exchange':
      return RefreshCw;
    case 'getyourguide':
      return Compass;
    default:
      if (category === 'payments') return CreditCard;
      if (category === 'database_auth') return Database;
      if (category === 'maps_places') return MapPin;
      if (category === 'email_currency') return Mail;
      if (category === 'affiliates') return Compass;
      return Plug;
  }
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never tested';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Never tested';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 14) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function formatAuditTimestamp(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatActionLabel(action: string): string {
  switch (action) {
    case 'created':
      return 'Created';
    case 'updated':
      return 'Updated';
    case 'rotated_key':
      return 'Rotated Key';
    case 'revoked_secret':
      return 'Revoked Secret';
    case 'toggled':
      return 'Toggled Status';
    case 'tested':
      return 'Tested';
    case 'deleted':
      return 'Deleted';
    default:
      return action;
  }
}

interface EnvDraftState {
  endpointUrl: string;
  publicKey: string;
  apiKeyReplacement: string;
  apiSecretReplacement: string;
  rotatingApiKey: boolean;
  rotatingApiSecret: boolean;
  showApiKeyText: boolean;
  showApiSecretText: boolean;
  extraConfig: Record<string, string>;
}

function buildEnvDraftFromProfile(
  profile: IntegrationAdminView['environments']['production']
): EnvDraftState {
  return {
    endpointUrl: profile.endpointUrl || '',
    publicKey: profile.publicKey || '',
    apiKeyReplacement: '',
    apiSecretReplacement: '',
    rotatingApiKey: false,
    rotatingApiSecret: false,
    showApiKeyText: false,
    showApiSecretText: false,
    extraConfig: { ...(profile.extraConfig || {}) },
  };
}

interface CustomIntegrationFormState {
  name: string;
  category: IntegrationCategory;
  description: string;
  activeEnvironment: IntegrationEnvironment;
  enabled: boolean;
  endpointUrl: string;
  authScheme: 'bearer' | 'api_key_header' | 'basic' | 'none';
  headerName: string;
  apiKey: string;
  apiSecret: string;
  showApiKey: boolean;
  showApiSecret: boolean;
}

const INITIAL_CUSTOM_FORM: CustomIntegrationFormState = {
  name: '',
  category: 'custom',
  description: '',
  activeEnvironment: 'production',
  enabled: true,
  endpointUrl: '',
  authScheme: 'bearer',
  headerName: 'X-API-Key',
  apiKey: '',
  apiSecret: '',
  showApiKey: false,
  showApiSecret: false,
};

export default function ApiIntegrations() {
  const { user } = useAuth();
  const toast = useAdminToast();

  // Main dataset state
  const [integrations, setIntegrations] = useState<IntegrationAdminView[]>([]);
  const [summary, setSummary] = useState<IntegrationsSummaryStats>({
    total: 0,
    connected: 0,
    errors: 0,
    disabled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Active view & filters
  const [activeView, setActiveView] = useState<'integrations' | 'logs'>('integrations');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | IntegrationCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'connected' | 'disconnected' | 'error'>('all');

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<IntegrationAuditLogView[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logsProviderFilter, setLogsProviderFilter] = useState('');

  // Quick action busy tracking
  const [testingId, setTestingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [testingAllProgress, setTestingAllProgress] = useState<{ done: number; total: number } | null>(null);

  // Slide-over drawer state
  const [drawerMode, setDrawerMode] = useState<'closed' | 'edit' | 'create'>('closed');
  const [selectedIntegrationId, setSelectedIntegrationId] = useState<string | null>(null);
  const [editingEnvTab, setEditingEnvTab] = useState<IntegrationEnvironment>('production');
  const [drawerEnabled, setDrawerEnabled] = useState(false);
  const [drawerActiveEnv, setDrawerActiveEnv] = useState<IntegrationEnvironment>('production');
  const [drawerCustomName, setDrawerCustomName] = useState('');
  const [drawerDescription, setDrawerDescription] = useState('');
  const [envDrafts, setEnvDrafts] = useState<Record<IntegrationEnvironment, EnvDraftState> | null>(null);
  const [savingDrawer, setSavingDrawer] = useState(false);
  const [testingDrawer, setTestingDrawer] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [latestTestResult, setLatestTestResult] = useState<ConnectionTestResult | null>(null);
  const [confirmRevokeField, setConfirmRevokeField] = useState<'apiKey' | 'apiSecret' | null>(null);
  const [revokingField, setRevokingField] = useState<string | null>(null);
  const [confirmDeleteCustom, setConfirmDeleteCustom] = useState(false);
  const [deletingCustom, setDeletingCustom] = useState(false);

  // Create custom integration form
  const [customForm, setCustomForm] = useState<CustomIntegrationFormState>(INITIAL_CUSTOM_FORM);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const selectedIntegration = useMemo(
    () => integrations.find((i) => i.id === selectedIntegrationId) || null,
    [integrations, selectedIntegrationId]
  );

  const recomputeSummary = useCallback((list: IntegrationAdminView[]): IntegrationsSummaryStats => {
    return {
      total: list.length,
      connected: list.filter((i) => i.enabled && i.lastStatus === 'connected').length,
      errors: list.filter((i) => i.enabled && i.lastStatus === 'error').length,
      disabled: list.filter((i) => !i.enabled).length,
    };
  }, []);

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchAdminIntegrations(user?.email);
    if (res.ok) {
      setIntegrations(res.integrations);
      setSummary(res.summary);
    } else {
      setLoadError(res.error || 'Failed to load API integrations.');
    }
    setLoading(false);
  }, [user?.email]);

  const loadAuditLogs = useCallback(
    async (slugOverride?: string) => {
      setLogsLoading(true);
      setLogsError(null);
      const slug = slugOverride !== undefined ? slugOverride : logsProviderFilter;
      const res = await fetchIntegrationAuditLogs(user?.email, {
        slug: slug || undefined,
        limit: 120,
      });
      if (res.ok) {
        setAuditLogs(res.logs);
      } else {
        setLogsError(res.error || 'Unable to load activity logs.');
      }
      setLogsLoading(false);
    },
    [user?.email, logsProviderFilter]
  );

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  useEffect(() => {
    if (activeView === 'logs') {
      void loadAuditLogs();
    }
  }, [activeView, loadAuditLogs]);

  // Close drawer on Escape
  useEffect(() => {
    if (drawerMode === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerMode('closed');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerMode]);

  const applyUpdatedIntegration = useCallback(
    (updated: IntegrationAdminView) => {
      setIntegrations((prev) => {
        const exists = prev.some((item) => item.id === updated.id);
        const next = exists
          ? prev.map((item) => (item.id === updated.id ? updated : item))
          : [...prev, updated];
        setSummary(recomputeSummary(next));
        return next;
      });
    },
    [recomputeSummary]
  );

  const openEditDrawer = (item: IntegrationAdminView) => {
    setSelectedIntegrationId(item.id);
    setDrawerEnabled(item.enabled);
    setDrawerActiveEnv(item.activeEnvironment);
    setEditingEnvTab(item.activeEnvironment);
    setDrawerCustomName(item.name);
    setDrawerDescription(item.description);
    setEnvDrafts({
      development: buildEnvDraftFromProfile(item.environments.development),
      production: buildEnvDraftFromProfile(item.environments.production),
    });
    setDrawerError(null);
    setLatestTestResult(null);
    setConfirmRevokeField(null);
    setConfirmDeleteCustom(false);
    setDrawerMode('edit');
  };

  const openCreateDrawer = () => {
    setCustomForm(INITIAL_CUSTOM_FORM);
    setCreateError(null);
    setDrawerMode('create');
  };

  const closeDrawer = () => {
    setDrawerMode('closed');
    setDrawerError(null);
    setCreateError(null);
    setConfirmRevokeField(null);
    setConfirmDeleteCustom(false);
  };

  const updateCurrentEnvDraft = (patch: Partial<EnvDraftState>) => {
    setEnvDrafts((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [editingEnvTab]: {
          ...prev[editingEnvTab],
          ...patch,
        },
      };
    });
  };

  const updateCurrentExtraConfig = (key: string, value: string) => {
    setEnvDrafts((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [editingEnvTab]: {
          ...prev[editingEnvTab],
          extraConfig: {
            ...prev[editingEnvTab].extraConfig,
            [key]: value,
          },
        },
      };
    });
  };

  const handleQuickToggle = async (item: IntegrationAdminView) => {
    setTogglingId(item.id);
    const nextEnabled = !item.enabled;
    const res = await updateAdminIntegration(
      item.id,
      { enabled: nextEnabled },
      user?.email
    );
    setTogglingId(null);
    if (res.ok && res.integration) {
      applyUpdatedIntegration(res.integration);
      toast.success(
        `${item.name} ${nextEnabled ? 'enabled' : 'disabled'} and synced across Tiqsey.`
      );
    } else {
      toast.error(res.error || `Failed to update ${item.name}.`);
    }
  };

  const handleQuickTest = async (item: IntegrationAdminView) => {
    setTestingId(item.id);
    const res = await testAdminIntegration(item.id, item.activeEnvironment, user?.email);
    setTestingId(null);
    if (res.ok && res.testResult && res.integration) {
      applyUpdatedIntegration(res.integration);
      if (res.testResult.ok) {
        toast.success(
          `${item.name} (${item.activeEnvironment}) connected in ${res.testResult.latencyMs} ms.`
        );
      } else {
        toast.warning(
          `${item.name}: ${ERROR_CATEGORY_LABELS[res.testResult.errorCategory]} — ${res.testResult.message}`
        );
      }
    } else {
      toast.error(res.error || `Connection test failed for ${item.name}.`);
    }
  };

  const handleTestAllActive = async () => {
    const activeItems = integrations.filter((i) => i.enabled);
    if (activeItems.length === 0) {
      toast.info('No enabled integrations to test. Enable an integration first.');
      return;
    }
    setTestingAllProgress({ done: 0, total: activeItems.length });
    let passed = 0;
    let failed = 0;

    for (let idx = 0; idx < activeItems.length; idx += 1) {
      const item = activeItems[idx];
      const res = await testAdminIntegration(item.id, item.activeEnvironment, user?.email);
      if (res.ok && res.integration && res.testResult) {
        applyUpdatedIntegration(res.integration);
        if (res.testResult.ok) passed += 1;
        else failed += 1;
      } else {
        failed += 1;
      }
      setTestingAllProgress({ done: idx + 1, total: activeItems.length });
    }

    setTestingAllProgress(null);
    if (failed === 0) {
      toast.success(`All ${passed} active integrations verified successfully.`);
    } else {
      toast.warning(`Verification complete: ${passed} connected, ${failed} need attention.`);
    }
  };

  const handleSaveDrawer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedIntegration || !envDrafts) return;

    const draft = envDrafts[editingEnvTab];
    setSavingDrawer(true);
    setDrawerError(null);

    const payload: Parameters<typeof updateAdminIntegration>[1] = {
      enabled: drawerEnabled,
      activeEnvironment: drawerActiveEnv,
      environment: editingEnvTab,
      description: drawerDescription.trim(),
      config: {
        endpointUrl: draft.endpointUrl.trim(),
        extraConfig: draft.extraConfig,
      },
    };

    if (!selectedIntegration.isBuiltIn && drawerCustomName.trim().length >= 2) {
      payload.name = drawerCustomName.trim();
    }
    if (selectedIntegration.supportsPublicKey) {
      payload.config!.publicKey = draft.publicKey.trim();
    }
    if (draft.apiKeyReplacement.trim().length > 0) {
      payload.config!.apiKey = draft.apiKeyReplacement.trim();
    }
    if (draft.apiSecretReplacement.trim().length > 0) {
      payload.config!.apiSecret = draft.apiSecretReplacement.trim();
    }

    const res = await updateAdminIntegration(selectedIntegration.id, payload, user?.email);
    setSavingDrawer(false);

    if (res.ok && res.integration) {
      applyUpdatedIntegration(res.integration);
      // Reset write-only secret inputs so plaintext never lingers in memory
      setEnvDrafts({
        development: buildEnvDraftFromProfile(res.integration.environments.development),
        production: buildEnvDraftFromProfile(res.integration.environments.production),
      });
      setDrawerEnabled(res.integration.enabled);
      setDrawerActiveEnv(res.integration.activeEnvironment);
      toast.success(
        `${res.integration.name} (${editingEnvTab}) saved securely & synced live.`
      );
      if (activeView === 'logs') {
        void loadAuditLogs();
      }
    } else {
      setDrawerError(res.error || 'Failed to save configuration changes.');
    }
  };

  const handleTestInDrawer = async () => {
    if (!selectedIntegration) return;
    setTestingDrawer(true);
    setDrawerError(null);

    const res = await testAdminIntegration(selectedIntegration.id, editingEnvTab, user?.email);
    setTestingDrawer(false);

    if (res.ok && res.testResult && res.integration) {
      applyUpdatedIntegration(res.integration);
      setLatestTestResult(res.testResult);
      if (res.testResult.ok) {
        toast.success(
          `${res.integration.name} (${editingEnvTab}) verified in ${res.testResult.latencyMs} ms.`
        );
      } else {
        toast.warning(
          `${res.integration.name}: ${ERROR_CATEGORY_LABELS[res.testResult.errorCategory]}`
        );
      }
      if (activeView === 'logs') {
        void loadAuditLogs();
      }
    } else {
      setDrawerError(res.error || 'Connection test failed.');
    }
  };

  const handleRevokeField = async (field: 'apiKey' | 'apiSecret') => {
    if (!selectedIntegration) return;
    setRevokingField(field);
    setDrawerError(null);
    const res = await revokeIntegrationCredentials(
      selectedIntegration.id,
      editingEnvTab,
      field,
      user?.email
    );
    setRevokingField(null);
    setConfirmRevokeField(null);

    if (res.ok && res.integration) {
      applyUpdatedIntegration(res.integration);
      setEnvDrafts({
        development: buildEnvDraftFromProfile(res.integration.environments.development),
        production: buildEnvDraftFromProfile(res.integration.environments.production),
      });
      setLatestTestResult(null);
      toast.warning(
        `Revoked ${field === 'apiKey' ? selectedIntegration.apiKeyLabel : selectedIntegration.apiSecretLabel} for ${editingEnvTab}.`
      );
    } else {
      setDrawerError(res.error || 'Failed to revoke credential.');
    }
  };

  const handleDeleteCustom = async () => {
    if (!selectedIntegration || selectedIntegration.isBuiltIn) return;
    setDeletingCustom(true);
    const res = await deleteCustomIntegration(selectedIntegration.id, user?.email);
    setDeletingCustom(false);

    if (res.ok) {
      setIntegrations((prev) => {
        const next = prev.filter((item) => item.id !== selectedIntegration.id);
        setSummary(recomputeSummary(next));
        return next;
      });
      toast.warning(`Deleted custom integration "${selectedIntegration.name}".`);
      closeDrawer();
    } else {
      setDrawerError(res.error || 'Failed to delete integration.');
      setConfirmDeleteCustom(false);
    }
  };

  const handleCreateCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (customForm.name.trim().length < 2) {
      setCreateError('Provider name must be at least 2 characters.');
      return;
    }

    setCreatingCustom(true);
    const envBlock = {
      endpointUrl: customForm.endpointUrl.trim(),
      apiKey: customForm.apiKey.trim(),
      apiSecret: customForm.apiSecret.trim(),
      extraConfig: {
        authScheme: customForm.authScheme,
        headerName: customForm.headerName.trim() || 'X-API-Key',
      },
    };
    const emptyBlock = {
      endpointUrl: '',
      apiKey: '',
      apiSecret: '',
      extraConfig: {
        authScheme: customForm.authScheme,
        headerName: customForm.headerName.trim() || 'X-API-Key',
      },
    };

    const res = await createCustomIntegration(
      {
        name: customForm.name.trim(),
        category: customForm.category,
        description: customForm.description.trim() || 'Custom third-party API integration.',
        activeEnvironment: customForm.activeEnvironment,
        enabled: customForm.enabled,
        development: customForm.activeEnvironment === 'development' ? envBlock : emptyBlock,
        production: customForm.activeEnvironment === 'production' ? envBlock : emptyBlock,
      },
      user?.email
    );
    setCreatingCustom(false);

    if (res.ok && res.integration) {
      applyUpdatedIntegration(res.integration);
      toast.success(`Added custom integration "${res.integration.name}".`);
      openEditDrawer(res.integration);
    } else {
      setCreateError(res.error || 'Could not create custom integration.');
    }
  };

  const filteredIntegrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return integrations.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (statusFilter !== 'all') {
        if (statusFilter === 'connected' && !(item.enabled && item.lastStatus === 'connected')) {
          return false;
        }
        if (statusFilter === 'error' && !(item.enabled && item.lastStatus === 'error')) {
          return false;
        }
        if (statusFilter === 'disconnected' && (item.enabled && item.lastStatus !== 'disconnected')) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(q)
      );
    });
  }, [integrations, searchQuery, selectedCategory, statusFilter]);

  const currentProfile =
    selectedIntegration && editingEnvTab
      ? selectedIntegration.environments[editingEnvTab]
      : null;
  const currentDraft = envDrafts ? envDrafts[editingEnvTab] : null;

  const diagnosticToShow = useMemo(() => {
    if (latestTestResult && latestTestResult.environment === editingEnvTab) {
      return {
        ok: latestTestResult.ok,
        status: latestTestResult.status,
        errorCategory: latestTestResult.errorCategory,
        message: latestTestResult.message,
        troubleshooting: latestTestResult.troubleshooting,
        httpStatus: latestTestResult.httpStatus,
        latencyMs: latestTestResult.latencyMs,
        testedAt: latestTestResult.testedAt,
        environment: latestTestResult.environment,
      };
    }
    if (selectedIntegration?.lastTestedAt) {
      return {
        ok: selectedIntegration.lastStatus === 'connected',
        status: selectedIntegration.lastStatus,
        errorCategory: selectedIntegration.lastErrorCategory,
        message:
          selectedIntegration.lastErrorMessage ||
          (selectedIntegration.lastStatus === 'connected'
            ? 'Last verification succeeded without errors.'
            : 'Not yet verified for this environment.'),
        troubleshooting: selectedIntegration.lastTroubleshooting || '',
        httpStatus: null as number | null,
        latencyMs: selectedIntegration.lastLatencyMs,
        testedAt: selectedIntegration.lastTestedAt,
        environment: selectedIntegration.lastTestedEnv || selectedIntegration.activeEnvironment,
      };
    }
    return null;
  }, [latestTestResult, editingEnvTab, selectedIntegration]);

  return (
    <div className="space-y-6 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            API Keys &amp; Integrations
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage encrypted credentials, separate Development and Production profiles, and live connection diagnostics across Tiqsey.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleTestAllActive}
            disabled={loading || testingAllProgress !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {testingAllProgress ? (
              <>
                <DiamondDotsSpinner size="xs" tone="blue" label="Testing active integrations" />
                <span className="font-mono tabular-nums">
                  Testing {testingAllProgress.done}/{testingAllProgress.total}
                </span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Test All Active</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Custom Integration</span>
          </button>
        </div>
      </div>

      {/* Single-Elevation 4-KPI Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Integrations
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {loading ? '—' : summary.total}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                9 built-in{summary.total > 9 ? ` · ${summary.total - 9} custom` : ''}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Connected
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {loading ? '—' : summary.connected}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Verified live
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Connection Errors
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`text-2xl font-bold font-mono tabular-nums ${
                  summary.errors > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {loading ? '—' : summary.errors}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {summary.errors > 0 ? 'Action required' : 'No active faults'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Disabled
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {loading ? '—' : summary.disabled}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Inactive providers
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* View Switcher & Security Posture Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 w-fit">
          <button
            type="button"
            onClick={() => setActiveView('integrations')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'integrations'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Integrations</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('logs')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'logs'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Activity Logs</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Secrets encrypted at rest (AES-256-GCM) · Write-only masked storage · Server-only execution</span>
        </div>
      </div>

      {activeView === 'integrations' ? (
        <>
          {/* Filter & Search Toolbar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_TABS.map((tab) => {
                const isActive = selectedCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedCategory(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search providers..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>

              <select
                aria-label="Filter by connection status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
              >
                <option value="all">All Statuses</option>
                <option value="connected">Connected</option>
                <option value="error">Error</option>
                <option value="disconnected">Disconnected / Disabled</option>
              </select>
            </div>
          </div>

          {/* Integrations Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 animate-pulse space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-800" />
                      <div className="space-y-1.5">
                        <div className="w-32 h-4 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="w-24 h-3 rounded bg-slate-100 dark:bg-slate-800/70" />
                      </div>
                    </div>
                    <div className="w-9 h-5 rounded-full bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="h-8 rounded bg-slate-100 dark:bg-slate-800/70" />
                  <div className="h-9 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-8 text-center">
              <ShieldAlert className="w-9 h-9 text-rose-500 mx-auto" />
              <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                Could not load API integrations
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void loadIntegrations()}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>
            </div>
          ) : filteredIntegrations.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <Plug className="w-9 h-9 text-slate-400 mx-auto" />
              <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                No matching integrations
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Try clearing your search or filters, or register a new custom third-party API.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                    setStatusFilter('all');
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={openCreateDrawer}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Add Custom Integration
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredIntegrations.map((item) => {
                const Icon = getProviderIcon(item.slug, item.category);
                const activeProf = item.environments[item.activeEnvironment];
                const isTesting = testingId === item.id;
                const isToggling = togglingId === item.id;

                const statusMeta = !item.enabled
                  ? {
                      label: 'Disabled',
                      textClass: 'text-slate-500 dark:text-slate-400',
                      IconComp: CircleSlash,
                    }
                  : item.lastStatus === 'connected'
                  ? {
                      label: 'Connected',
                      textClass: 'text-emerald-600 dark:text-emerald-400',
                      IconComp: CheckCircle2,
                    }
                  : item.lastStatus === 'error'
                  ? {
                      label: 'Error',
                      textClass: 'text-rose-600 dark:text-rose-400',
                      IconComp: XCircle,
                    }
                  : {
                      label: 'Disconnected',
                      textClass: 'text-amber-600 dark:text-amber-400',
                      IconComp: AlertTriangle,
                    };

                const StatusIcon = statusMeta.IconComp;
                const credentialSummary = activeProf.hasApiSecret
                  ? activeProf.apiSecretMasked
                  : activeProf.hasApiKey
                  ? activeProf.apiKeyMasked
                  : activeProf.publicKey
                  ? `${activeProf.publicKey.slice(0, 12)}…`
                  : activeProf.managedByEnv
                  ? 'Server environment'
                  : 'Not configured';

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div className="space-y-3">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              {CATEGORY_LABELS[item.category]} ·{' '}
                              <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                                {item.activeEnvironment}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Enable / Disable Switch */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          aria-label={`Toggle ${item.name}`}
                          disabled={isToggling}
                          onClick={() => void handleQuickToggle(item)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40 disabled:opacity-50 ${
                            item.enabled
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              item.enabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Description */}
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
                        {item.description}
                      </p>

                      {/* Key-Value Hairline Details */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/90 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Status</span>
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{statusMeta.label}</span>
                            {item.enabled && item.lastLatencyMs !== null && item.lastStatus === 'connected' && (
                              <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                                · {item.lastLatencyMs}ms
                              </span>
                            )}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Credentials</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 truncate max-w-[170px]">
                            {credentialSummary}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Last Tested</span>
                          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 tabular-nums">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{formatRelativeTime(item.lastTestedAt)}</span>
                          </span>
                        </div>
                      </div>

                      {/* Compact Error Notice when faulted */}
                      {item.enabled && item.lastStatus === 'error' && item.lastErrorMessage && (
                        <div className="pt-2 border-t border-rose-100 dark:border-rose-900/40 flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <p className="line-clamp-2 leading-snug">
                            <span className="font-semibold">
                              {ERROR_CATEGORY_LABELS[item.lastErrorCategory]}:
                            </span>{' '}
                            {item.lastErrorMessage}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800/90 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isTesting}
                        onClick={() => void handleQuickTest(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {isTesting ? (
                          <>
                            <DiamondDotsSpinner size="xs" tone="blue" label="Testing connection" />
                            <span>Testing…</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            <span>Test Connection</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditDrawer(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Configure</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Activity & Audit Logs View */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                API Configuration &amp; Connection Audit Trail
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Every save, key rotation, revocation, status change, and connection test is recorded with sanitized summaries.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Filter audit logs by provider"
                value={logsProviderFilter}
                onChange={(e) => {
                  setLogsProviderFilter(e.target.value);
                  void loadAuditLogs(e.target.value);
                }}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 font-medium"
              >
                <option value="">All Providers</option>
                {integrations.map((i) => (
                  <option key={i.slug} value={i.slug}>
                    {i.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void loadAuditLogs()}
                disabled={logsLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {logsLoading ? (
            <div className="p-8 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-500">
              <DiamondDotsSpinner size="md" tone="blue" label="Loading audit logs" />
              <span>Loading audit logs…</span>
            </div>
          ) : logsError ? (
            <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">
              {logsError}
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-10 text-center">
              <Activity className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                No activity recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Save an integration configuration or run a connection test to see audit records here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 whitespace-nowrap">Timestamp</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Provider</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Env</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Action</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Admin</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Outcome</th>
                    <th className="py-2.5 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {auditLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatAuditTimestamp(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {log.integrationName}
                      </td>
                      <td className="py-2.5 px-4 capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {log.environment}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatActionLabel(log.action)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {log.actorEmail}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {log.status === 'success' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Success
                          </span>
                        ) : log.status === 'warning' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Warning
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                            <XCircle className="w-3.5 h-3.5" />
                            Error
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-md truncate">
                        {log.summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Configuration & Custom Creation Drawer */}
      <AnimatePresence>
        {drawerMode !== 'closed' && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={closeDrawer}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            />

            {/* Drawer Panel */}
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: ADMIN_EASE }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl h-full flex flex-col"
            >
              {drawerMode === 'edit' && selectedIntegration && currentProfile && currentDraft ? (
                <>
                  {/* Drawer Header */}
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      {(() => {
                        const Icon = getProviderIcon(
                          selectedIntegration.slug,
                          selectedIntegration.category
                        );
                        return (
                          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                        );
                      })()}
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                          {selectedIntegration.name}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {CATEGORY_LABELS[selectedIntegration.category]} ·{' '}
                          <span className="font-mono">{selectedIntegration.slug}</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closeDrawer}
                      aria-label="Close drawer"
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Drawer Scrollable Form Body */}
                  <form
                    id="edit-integration-form"
                    onSubmit={handleSaveDrawer}
                    className="flex-1 overflow-y-auto px-6 py-5 space-y-6"
                  >
                    {drawerError && (
                      <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{drawerError}</span>
                      </div>
                    )}

                    {/* Global Integration Activation & Active Environment */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Integration Status
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {drawerEnabled ? 'Active on live services' : 'Disabled globally'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={drawerEnabled}
                          onClick={() => setDrawerEnabled((v) => !v)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            drawerEnabled
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              drawerEnabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                        <p className="text-xs font-bold text-slate-900 dark:text-white mb-2">
                          Active Environment
                        </p>
                        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800">
                          {(['development', 'production'] as const).map((env) => (
                            <button
                              key={env}
                              type="button"
                              onClick={() => setDrawerActiveEnv(env)}
                              className={`py-1 rounded text-xs font-semibold capitalize transition-colors cursor-pointer ${
                                drawerActiveEnv === env
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {env}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Custom Integration Name / Description */}
                    {!selectedIntegration.isBuiltIn && (
                      <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            API Provider Name
                          </label>
                          <input
                            type="text"
                            value={drawerCustomName}
                            onChange={(e) => setDrawerCustomName(e.target.value)}
                            required
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Description
                          </label>
                          <input
                            type="text"
                            value={drawerDescription}
                            onChange={(e) => setDrawerDescription(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Separate Development / Production Profile Editor Tabs */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                          {(['development', 'production'] as const).map((env) => {
                            const isSelected = editingEnvTab === env;
                            const isLiveEnv = drawerActiveEnv === env;
                            return (
                              <button
                                key={env}
                                type="button"
                                onClick={() => {
                                  setEditingEnvTab(env);
                                  setConfirmRevokeField(null);
                                }}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer flex items-center gap-1.5 ${
                                  isSelected
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                <span>{env} Config</span>
                                {isLiveEnv && (
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                    Active
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {currentProfile.keyVersion > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            Key v{currentProfile.keyVersion}
                          </span>
                        )}
                      </div>

                      {currentProfile.managedByEnv && currentProfile.envSourceHint && (
                        <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 text-xs text-sky-800 dark:text-sky-200 flex items-start gap-2">
                          <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
                          <span>
                            Currently inheriting server environment variable{' '}
                            <code className="font-mono font-semibold">
                              {currentProfile.envSourceHint}
                            </code>
                            . Saving new credentials here securely overrides it in the encrypted vault.
                          </span>
                        </div>
                      )}

                      {/* Endpoint URL / SMTP Host */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          {selectedIntegration.endpointLabel}
                        </label>
                        <input
                          type="text"
                          value={currentDraft.endpointUrl}
                          onChange={(e) =>
                            updateCurrentEnvDraft({ endpointUrl: e.target.value })
                          }
                          placeholder={
                            editingEnvTab === 'development'
                              ? selectedIntegration.defaultDevEndpoint || 'https://api.example.com/v1'
                              : selectedIntegration.defaultProdEndpoint || 'https://api.example.com/v1'
                          }
                          className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                        />
                      </div>

                      {/* Restricted Public Browser-Safe Key (only for supported providers) */}
                      {selectedIntegration.supportsPublicKey && (
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {selectedIntegration.publicKeyLabel}
                            </label>
                            <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                              Public · Browser Safe
                            </span>
                          </div>
                          <input
                            type="text"
                            value={currentDraft.publicKey}
                            onChange={(e) =>
                              updateCurrentEnvDraft({ publicKey: e.target.value })
                            }
                            placeholder={`Enter restricted public ${selectedIntegration.publicKeyLabel.toLowerCase()}`}
                            className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Only restricted publishable/client keys supported by the provider should be placed here.
                          </p>
                        </div>
                      )}

                      {/* Write-Only Masked API Key */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {selectedIntegration.apiKeyLabel}
                          </label>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Server-Only · Encrypted
                          </span>
                        </div>

                        {currentProfile.hasApiKey && !currentDraft.rotatingApiKey ? (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70">
                            <div className="flex items-center gap-2 min-w-0">
                              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 truncate">
                                {currentProfile.apiKeyMasked}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCurrentEnvDraft({
                                    rotatingApiKey: true,
                                    apiKeyReplacement: '',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <RotateCw className="w-3 h-3" />
                                <span>Rotate</span>
                              </button>
                              {confirmRevokeField === 'apiKey' ? (
                                <button
                                  type="button"
                                  disabled={revokingField === 'apiKey'}
                                  onClick={() => void handleRevokeField('apiKey')}
                                  className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                                >
                                  {revokingField === 'apiKey' ? 'Revoking…' : 'Confirm Revoke'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeField('apiKey')}
                                  className="px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  Revoke
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="relative">
                              <input
                                type={currentDraft.showApiKeyText ? 'text' : 'password'}
                                value={currentDraft.apiKeyReplacement}
                                onChange={(e) =>
                                  updateCurrentEnvDraft({ apiKeyReplacement: e.target.value })
                                }
                                autoComplete="new-password"
                                placeholder={
                                  currentDraft.rotatingApiKey
                                    ? 'Paste new replacement key (never shown again after save)'
                                    : `Enter ${selectedIntegration.apiKeyLabel.toLowerCase()}`
                                }
                                className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateCurrentEnvDraft({
                                    showApiKeyText: !currentDraft.showApiKeyText,
                                  })
                                }
                                aria-label={
                                  currentDraft.showApiKeyText ? 'Hide key' : 'Show key while typing'
                                }
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {currentDraft.showApiKeyText ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                            {currentDraft.rotatingApiKey && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateCurrentEnvDraft({
                                    rotatingApiKey: false,
                                    apiKeyReplacement: '',
                                  })
                                }
                                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Cancel rotation (keep existing saved key)
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Write-Only Masked API Secret */}
                      {(selectedIntegration.requiresSecret || !selectedIntegration.isBuiltIn) && (
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {selectedIntegration.apiSecretLabel}
                            </label>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Write-Only · Never Exposed
                            </span>
                          </div>

                          {currentProfile.hasApiSecret && !currentDraft.rotatingApiSecret ? (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70">
                              <div className="flex items-center gap-2 min-w-0">
                                <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 truncate">
                                  {currentProfile.apiSecretMasked}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCurrentEnvDraft({
                                      rotatingApiSecret: true,
                                      apiSecretReplacement: '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <RotateCw className="w-3 h-3" />
                                  <span>Rotate</span>
                                </button>
                                {confirmRevokeField === 'apiSecret' ? (
                                  <button
                                    type="button"
                                    disabled={revokingField === 'apiSecret'}
                                    onClick={() => void handleRevokeField('apiSecret')}
                                    className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                                  >
                                    {revokingField === 'apiSecret' ? 'Revoking…' : 'Confirm Revoke'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRevokeField('apiSecret')}
                                    className="px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    Revoke
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="relative">
                                <input
                                  type={currentDraft.showApiSecretText ? 'text' : 'password'}
                                  value={currentDraft.apiSecretReplacement}
                                  onChange={(e) =>
                                    updateCurrentEnvDraft({
                                      apiSecretReplacement: e.target.value,
                                    })
                                  }
                                  autoComplete="new-password"
                                  placeholder={
                                    currentDraft.rotatingApiSecret
                                      ? 'Paste new replacement secret (masked permanently on save)'
                                      : `Enter ${selectedIntegration.apiSecretLabel.toLowerCase()}`
                                  }
                                  className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCurrentEnvDraft({
                                      showApiSecretText: !currentDraft.showApiSecretText,
                                    })
                                  }
                                  aria-label={
                                    currentDraft.showApiSecretText
                                      ? 'Hide secret'
                                      : 'Show secret while typing'
                                  }
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  {currentDraft.showApiSecretText ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                              {currentDraft.rotatingApiSecret && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCurrentEnvDraft({
                                      rotatingApiSecret: false,
                                      apiSecretReplacement: '',
                                    })
                                  }
                                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  Cancel rotation (keep existing saved secret)
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Provider-Specific Extra Fields */}
                      {selectedIntegration.slug === 'email-smtp' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              SMTP Port
                            </label>
                            <input
                              type="text"
                              value={currentDraft.extraConfig.port || '587'}
                              onChange={(e) => updateCurrentExtraConfig('port', e.target.value)}
                              placeholder="587"
                              className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Security
                            </label>
                            <select
                              value={currentDraft.extraConfig.secure || 'starttls'}
                              onChange={(e) => updateCurrentExtraConfig('secure', e.target.value)}
                              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            >
                              <option value="starttls">STARTTLS (587)</option>
                              <option value="tls">Implicit TLS (465)</option>
                              <option value="none">Plain TCP</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              From Email
                            </label>
                            <input
                              type="email"
                              value={currentDraft.extraConfig.fromEmail || ''}
                              onChange={(e) => updateCurrentExtraConfig('fromEmail', e.target.value)}
                              placeholder="no-reply@tiqsey.com"
                              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      )}

                      {selectedIntegration.slug === 'getyourguide' && (
                        <div className="pt-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Partner Tracking ID (Public)
                          </label>
                          <input
                            type="text"
                            value={currentDraft.extraConfig.partnerId || ''}
                            onChange={(e) => updateCurrentExtraConfig('partnerId', e.target.value)}
                            placeholder="e.g. TIQSEY_GYG_01"
                            className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Automatically synced to outbound GetYourGuide affiliate links on the live storefront.
                          </p>
                        </div>
                      )}

                      {!selectedIntegration.isBuiltIn && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Authentication Scheme
                            </label>
                            <select
                              value={currentDraft.extraConfig.authScheme || 'bearer'}
                              onChange={(e) => updateCurrentExtraConfig('authScheme', e.target.value)}
                              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            >
                              <option value="bearer">Bearer Token</option>
                              <option value="api_key_header">Custom Header (X-API-Key)</option>
                              <option value="basic">HTTP Basic Auth</option>
                              <option value="none">No Auth Header</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Header Name
                            </label>
                            <input
                              type="text"
                              value={currentDraft.extraConfig.headerName || 'X-API-Key'}
                              onChange={(e) => updateCurrentExtraConfig('headerName', e.target.value)}
                              disabled={(currentDraft.extraConfig.authScheme || 'bearer') !== 'api_key_header'}
                              className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white disabled:opacity-50"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Live Connection Diagnostics Box */}
                    <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Connection Diagnostics
                        </h3>
                        {diagnosticToShow?.testedAt && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {formatAuditTimestamp(diagnosticToShow.testedAt)}
                          </span>
                        )}
                      </div>

                      {diagnosticToShow ? (
                        <div
                          className={`p-4 rounded-lg border text-xs space-y-2 ${
                            diagnosticToShow.ok
                              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30'
                              : diagnosticToShow.status === 'error'
                              ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 font-bold ${
                                diagnosticToShow.ok
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : diagnosticToShow.status === 'error'
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {diagnosticToShow.ok ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 shrink-0" />
                              )}
                              <span>
                                {diagnosticToShow.ok
                                  ? 'Connected'
                                  : ERROR_CATEGORY_LABELS[diagnosticToShow.errorCategory]}
                              </span>
                            </span>

                            <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                              {diagnosticToShow.environment}
                              {diagnosticToShow.httpStatus ? ` · HTTP ${diagnosticToShow.httpStatus}` : ''}
                              {diagnosticToShow.latencyMs !== null ? ` · ${diagnosticToShow.latencyMs}ms` : ''}
                            </span>
                          </div>

                          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                            {diagnosticToShow.message}
                          </p>

                          {diagnosticToShow.troubleshooting && (
                            <p className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 leading-relaxed">
                              <span className="font-semibold">Troubleshooting:</span>{' '}
                              {diagnosticToShow.troubleshooting}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                          Click <strong>Test Connection</strong> below to verify endpoint reachability, authentication, and permissions for the{' '}
                          <span className="capitalize font-semibold">{editingEnvTab}</span> profile.
                        </div>
                      )}
                    </div>

                    {/* Delete Custom Integration Danger Zone */}
                    {!selectedIntegration.isBuiltIn && (
                      <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Remove Custom Integration
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Permanently deletes stored credentials for both environments.
                          </p>
                        </div>

                        {confirmDeleteCustom ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCustom(false)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingCustom}
                              onClick={() => void handleDeleteCustom()}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              {deletingCustom ? 'Deleting…' : 'Confirm Delete'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCustom(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    )}
                  </form>

                  {/* Sticky Drawer Footer */}
                  <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
                    <button
                      type="button"
                      disabled={testingDrawer || savingDrawer}
                      onClick={() => void handleTestInDrawer()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {testingDrawer ? (
                        <>
                          <DiamondDotsSpinner size="xs" tone="blue" label="Testing connection" />
                          <span>Testing…</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          <span>Test Connection</span>
                        </>
                      )}
                    </button>

                    <button
                      type="submit"
                      form="edit-integration-form"
                      disabled={savingDrawer || testingDrawer}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {savingDrawer ? (
                        <>
                          <DiamondDotsSpinner size="xs" tone="white" label="Saving changes" />
                          <span>Saving…</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          <span>Save Changes</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                /* Create Custom Integration Drawer */
                <>
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200">
                        <Plug className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          Add Custom Integration
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Register an additional third-party API with encrypted credential storage.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closeDrawer}
                      aria-label="Close drawer"
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <form
                    id="create-custom-integration-form"
                    onSubmit={handleCreateCustomSubmit}
                    className="flex-1 overflow-y-auto px-6 py-5 space-y-4"
                  >
                    {createError && (
                      <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{createError}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        API Provider Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={customForm.name}
                        onChange={(e) =>
                          setCustomForm((f) => ({ ...f, name: e.target.value }))
                        }
                        placeholder="e.g. Viator Partner API or Twilio SMS"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Category
                        </label>
                        <select
                          value={customForm.category}
                          onChange={(e) =>
                            setCustomForm((f) => ({
                              ...f,
                              category: e.target.value as IntegrationCategory,
                            }))
                          }
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                        >
                          <option value="custom">Custom</option>
                          <option value="affiliates">Affiliates</option>
                          <option value="payments">Payments</option>
                          <option value="email_currency">Email &amp; Currency</option>
                          <option value="maps_places">Maps &amp; Places</option>
                          <option value="database_auth">Database &amp; Auth</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Initial Environment
                        </label>
                        <select
                          value={customForm.activeEnvironment}
                          onChange={(e) =>
                            setCustomForm((f) => ({
                              ...f,
                              activeEnvironment: e.target.value as IntegrationEnvironment,
                            }))
                          }
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                        >
                          <option value="production">Production</option>
                          <option value="development">Development</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Description
                      </label>
                      <input
                        type="text"
                        value={customForm.description}
                        onChange={(e) =>
                          setCustomForm((f) => ({ ...f, description: e.target.value }))
                        }
                        placeholder="Brief note on how Tiqsey uses this API"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        API URL / Endpoint
                      </label>
                      <input
                        type="url"
                        value={customForm.endpointUrl}
                        onChange={(e) =>
                          setCustomForm((f) => ({ ...f, endpointUrl: e.target.value }))
                        }
                        placeholder="https://api.provider.com/v1/health"
                        className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Authentication Scheme
                        </label>
                        <select
                          value={customForm.authScheme}
                          onChange={(e) =>
                            setCustomForm((f) => ({
                              ...f,
                              authScheme: e.target.value as CustomIntegrationFormState['authScheme'],
                            }))
                          }
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                        >
                          <option value="bearer">Bearer Token</option>
                          <option value="api_key_header">Custom Header (X-API-Key)</option>
                          <option value="basic">HTTP Basic Auth</option>
                          <option value="none">No Auth Header</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Header Name
                        </label>
                        <input
                          type="text"
                          value={customForm.headerName}
                          disabled={customForm.authScheme !== 'api_key_header'}
                          onChange={(e) =>
                            setCustomForm((f) => ({ ...f, headerName: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white disabled:opacity-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        API Key (Encrypted at Rest)
                      </label>
                      <div className="relative">
                        <input
                          type={customForm.showApiKey ? 'text' : 'password'}
                          value={customForm.apiKey}
                          autoComplete="new-password"
                          onChange={(e) =>
                            setCustomForm((f) => ({ ...f, apiKey: e.target.value }))
                          }
                          placeholder="Optional initial API key"
                          className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCustomForm((f) => ({ ...f, showApiKey: !f.showApiKey }))
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {customForm.showApiKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        API Secret (Write-Only, Never Exposed)
                      </label>
                      <div className="relative">
                        <input
                          type={customForm.showApiSecret ? 'text' : 'password'}
                          value={customForm.apiSecret}
                          autoComplete="new-password"
                          onChange={(e) =>
                            setCustomForm((f) => ({ ...f, apiSecret: e.target.value }))
                          }
                          placeholder="Optional initial API secret"
                          className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCustomForm((f) => ({ ...f, showApiSecret: !f.showApiSecret }))
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {customForm.showApiSecret ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Enable immediately after creation
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          You can configure both Development and Production profiles right after saving.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={customForm.enabled}
                        onClick={() =>
                          setCustomForm((f) => ({ ...f, enabled: !f.enabled }))
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          customForm.enabled
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            customForm.enabled ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </form>

                  <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={closeDrawer}
                      className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      form="create-custom-integration-form"
                      disabled={creatingCustom}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {creatingCustom ? (
                        <>
                          <DiamondDotsSpinner size="xs" tone="white" label="Creating integration" />
                          <span>Creating…</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          <span>Create Integration</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
