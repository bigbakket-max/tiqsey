import { fetchJsonSafely } from './safeFetch';
import { broadcastLocalSiteUpdate, syncPublicSiteConfigFromServer } from './adminConfigClient';

export type IntegrationEnvironment = 'development' | 'production';
export type IntegrationCategory =
  | 'database_auth'
  | 'maps_places'
  | 'payments'
  | 'email_currency'
  | 'affiliates'
  | 'custom';

export type IntegrationConnectionStatus = 'connected' | 'disconnected' | 'error';

export type IntegrationErrorCategory =
  | 'none'
  | 'auth_failure'
  | 'invalid_api_key'
  | 'permission_error'
  | 'endpoint_error'
  | 'timeout'
  | 'missing_credentials';

export interface PublicSafeEnvProfile {
  endpointUrl: string;
  publicKey: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  hasApiSecret: boolean;
  apiSecretMasked: string;
  extraConfig: Record<string, string>;
  keyVersion: number;
  rotatedAt: string | null;
  managedByEnv: boolean;
  envSourceHint: string | null;
}

export interface IntegrationAdminView {
  id: string;
  slug: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  isBuiltIn: boolean;
  enabled: boolean;
  activeEnvironment: IntegrationEnvironment;
  supportsPublicKey: boolean;
  apiKeyLabel: string;
  apiSecretLabel: string;
  publicKeyLabel: string;
  endpointLabel: string;
  defaultDevEndpoint: string;
  defaultProdEndpoint: string;
  requiresSecret: boolean;
  environments: {
    development: PublicSafeEnvProfile;
    production: PublicSafeEnvProfile;
  };
  lastStatus: IntegrationConnectionStatus;
  lastErrorCategory: IntegrationErrorCategory;
  lastErrorMessage: string | null;
  lastTroubleshooting: string | null;
  lastLatencyMs: number | null;
  lastTestedAt: string | null;
  lastTestedEnv: IntegrationEnvironment | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface IntegrationsSummaryStats {
  total: number;
  connected: number;
  errors: number;
  disabled: number;
}

export interface IntegrationAuditLogView {
  id: string;
  integrationId: string;
  integrationSlug: string;
  integrationName: string;
  environment: string;
  action: string;
  actorEmail: string;
  status: 'success' | 'warning' | 'error';
  summary: string;
  createdAt: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  status: IntegrationConnectionStatus;
  errorCategory: IntegrationErrorCategory;
  message: string;
  troubleshooting: string;
  httpStatus: number | null;
  latencyMs: number;
  testedAt: string;
  environment: IntegrationEnvironment;
}

export interface UpdateIntegrationPayload {
  name?: string;
  description?: string;
  enabled?: boolean;
  activeEnvironment?: IntegrationEnvironment;
  environment?: IntegrationEnvironment;
  config?: {
    endpointUrl?: string;
    publicKey?: string;
    apiKey?: string;
    apiSecret?: string;
    extraConfig?: Record<string, string>;
  };
}

export interface CreateCustomIntegrationPayload {
  name: string;
  description: string;
  category: IntegrationCategory;
  activeEnvironment: IntegrationEnvironment;
  enabled: boolean;
  development: {
    endpointUrl: string;
    apiKey: string;
    apiSecret: string;
    extraConfig: Record<string, string>;
  };
  production: {
    endpointUrl: string;
    apiKey: string;
    apiSecret: string;
    extraConfig: Record<string, string>;
  };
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

function notifyPublicSync(version?: number): void {
  void syncPublicSiteConfigFromServer(true);
  broadcastLocalSiteUpdate({
    type: 'config',
    section: 'integrations_public',
    updatedAt: new Date().toISOString(),
    version,
  });
}

export async function fetchAdminIntegrations(adminEmail?: string): Promise<{
  ok: boolean;
  integrations: IntegrationAdminView[];
  summary: IntegrationsSummaryStats;
  error?: string;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    integrations?: IntegrationAdminView[];
    summary?: IntegrationsSummaryStats;
    error?: string;
  }>(`/api/admin/integrations?_t=${Date.now()}`, {
    method: 'GET',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
  });

  if (res.ok && res.data?.success && Array.isArray(res.data.integrations)) {
    return {
      ok: true,
      integrations: res.data.integrations,
      summary: res.data.summary || {
        total: res.data.integrations.length,
        connected: res.data.integrations.filter((i) => i.enabled && i.lastStatus === 'connected').length,
        errors: res.data.integrations.filter((i) => i.enabled && i.lastStatus === 'error').length,
        disabled: res.data.integrations.filter((i) => !i.enabled).length,
      },
    };
  }

  return {
    ok: false,
    integrations: [],
    summary: { total: 0, connected: 0, errors: 0, disabled: 0 },
    error:
      res.data?.error ||
      (res.status === 401 || res.status === 403
        ? 'Your admin session is unauthorized or expired. Please sign in again.'
        : 'Unable to load API integrations from the server.'),
  };
}

export async function fetchIntegrationAuditLogs(
  adminEmail?: string,
  options?: { slug?: string; limit?: number }
): Promise<{
  ok: boolean;
  logs: IntegrationAuditLogView[];
  error?: string;
}> {
  const params = new URLSearchParams();
  params.set('_t', String(Date.now()));
  if (options?.slug) params.set('slug', options.slug);
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetchJsonSafely<{
    success?: boolean;
    logs?: IntegrationAuditLogView[];
    error?: string;
  }>(`/api/admin/integrations/audit-logs?${params.toString()}`, {
    method: 'GET',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
  });

  if (res.ok && res.data?.success && Array.isArray(res.data.logs)) {
    return { ok: true, logs: res.data.logs };
  }

  return {
    ok: false,
    logs: [],
    error: res.data?.error || 'Failed to load integration audit logs.',
  };
}

export async function createCustomIntegration(
  payload: CreateCustomIntegrationPayload,
  adminEmail?: string
): Promise<{
  ok: boolean;
  integration?: IntegrationAdminView;
  error?: string;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    integration?: IntegrationAdminView;
    version?: number;
    error?: string;
  }>('/api/admin/integrations', {
    method: 'POST',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(payload),
  });

  if (res.ok && res.data?.success && res.data.integration) {
    notifyPublicSync(res.data.version);
    return { ok: true, integration: res.data.integration };
  }

  return {
    ok: false,
    error: res.data?.error || `Failed to create integration (HTTP ${res.status || 'network'}).`,
  };
}

export async function updateAdminIntegration(
  idOrSlug: string,
  payload: UpdateIntegrationPayload,
  adminEmail?: string
): Promise<{
  ok: boolean;
  integration?: IntegrationAdminView;
  error?: string;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    integration?: IntegrationAdminView;
    version?: number;
    error?: string;
  }>(`/api/admin/integrations/${encodeURIComponent(idOrSlug)}`, {
    method: 'PUT',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(payload),
  });

  if (res.ok && res.data?.success && res.data.integration) {
    notifyPublicSync(res.data.version);
    return { ok: true, integration: res.data.integration };
  }

  return {
    ok: false,
    error: res.data?.error || `Failed to save integration changes (HTTP ${res.status || 'network'}).`,
  };
}

export async function revokeIntegrationCredentials(
  idOrSlug: string,
  environment: IntegrationEnvironment,
  field: 'apiKey' | 'apiSecret' | 'both',
  adminEmail?: string
): Promise<{
  ok: boolean;
  integration?: IntegrationAdminView;
  error?: string;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    integration?: IntegrationAdminView;
    version?: number;
    error?: string;
  }>(`/api/admin/integrations/${encodeURIComponent(idOrSlug)}/revoke`, {
    method: 'POST',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify({ environment, field }),
  });

  if (res.ok && res.data?.success && res.data.integration) {
    notifyPublicSync(res.data.version);
    return { ok: true, integration: res.data.integration };
  }

  return {
    ok: false,
    error: res.data?.error || 'Failed to revoke stored credentials.',
  };
}

export async function testAdminIntegration(
  idOrSlug: string,
  environment: IntegrationEnvironment,
  adminEmail?: string
): Promise<{
  ok: boolean;
  testResult?: ConnectionTestResult;
  integration?: IntegrationAdminView;
  error?: string;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    testResult?: ConnectionTestResult;
    integration?: IntegrationAdminView;
    error?: string;
  }>(`/api/admin/integrations/${encodeURIComponent(idOrSlug)}/test`, {
    method: 'POST',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify({ environment }),
  });

  if (res.ok && res.data?.success && res.data.testResult) {
    notifyPublicSync();
    return {
      ok: true,
      testResult: res.data.testResult,
      integration: res.data.integration,
    };
  }

  return {
    ok: false,
    error: res.data?.error || 'Connection test request failed.',
  };
}

export async function deleteCustomIntegration(
  idOrSlug: string,
  adminEmail?: string
): Promise<{
  ok: boolean;
  error?: string;
}> {
  const res = await fetchJsonSafely<{
    success?: boolean;
    version?: number;
    error?: string;
  }>(`/api/admin/integrations/${encodeURIComponent(idOrSlug)}`, {
    method: 'DELETE',
    headers: buildAdminHeaders(adminEmail),
    credentials: 'include',
    cache: 'no-store',
  });

  if (res.ok && res.data?.success) {
    notifyPublicSync(res.data.version);
    return { ok: true };
  }

  return {
    ok: false,
    error: res.data?.error || 'Failed to delete custom integration.',
  };
}
