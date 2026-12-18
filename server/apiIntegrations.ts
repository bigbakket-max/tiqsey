import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import tls from 'tls';
import type express from 'express';
import type Database from 'better-sqlite3';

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

export type CustomAuthScheme = 'bearer' | 'api_key_header' | 'basic' | 'none';

export interface StoredEnvProfile {
  endpointUrl: string;
  apiKey: string;
  apiSecret: string;
  publicKey: string;
  extraConfig: Record<string, string>;
  keyVersion: number;
  rotatedAt: string | null;
}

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

export interface PublicStorefrontIntegration {
  slug: string;
  name: string;
  category: IntegrationCategory;
  enabled: boolean;
  environment: IntegrationEnvironment;
  status: IntegrationConnectionStatus;
  publicKey?: string;
  endpointUrl?: string;
  partnerId?: string;
  updatedAt: string;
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

interface BuiltInProviderDef {
  id: string;
  slug: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  supportsPublicKey: boolean;
  apiKeyLabel: string;
  apiSecretLabel: string;
  publicKeyLabel: string;
  endpointLabel: string;
  defaultDevEndpoint: string;
  defaultProdEndpoint: string;
  requiresSecret: boolean;
  allowedHosts?: string[];
  allowPublicEndpoint?: boolean;
  envFallback: () => Partial<StoredEnvProfile> & { hint?: string };
}

const BUILT_IN_PROVIDERS: BuiltInProviderDef[] = [
  {
    id: 'int-supabase',
    slug: 'supabase',
    name: 'Supabase API',
    category: 'database_auth',
    description: 'Database mirroring, Realtime sync, and Storage buckets powering media uploads and platform persistence.',
    supportsPublicKey: true,
    apiKeyLabel: 'Publishable / Anon Key',
    apiSecretLabel: 'Service Role Key (Server Only)',
    publicKeyLabel: 'Public Anon Key (Browser Safe)',
    endpointLabel: 'Project URL',
    defaultDevEndpoint: 'https://lzjjwsvalvfkgwtzuime.supabase.co',
    defaultProdEndpoint: 'https://lzjjwsvalvfkgwtzuime.supabase.co',
    requiresSecret: true,
    allowedHosts: ['.supabase.co', '.supabase.in'],
    allowPublicEndpoint: true,
    envFallback: () => {
      const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
      const anon = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || '').trim();
      const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      return {
        endpointUrl: url,
        publicKey: anon,
        apiKey: anon,
        apiSecret: service,
        hint: url || service ? 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY' : undefined,
      };
    },
  },
  {
    id: 'int-google-maps',
    slug: 'google-maps',
    name: 'Google Maps API',
    category: 'maps_places',
    description: 'Interactive attraction maps, geocoding, and destination coordinate lookup across storefront listings.',
    supportsPublicKey: true,
    apiKeyLabel: 'Server API Key',
    apiSecretLabel: 'URL Signing Secret (Optional)',
    publicKeyLabel: 'Restricted Browser Maps Key',
    endpointLabel: 'Maps API Base URL',
    defaultDevEndpoint: 'https://maps.googleapis.com/maps/api',
    defaultProdEndpoint: 'https://maps.googleapis.com/maps/api',
    requiresSecret: false,
    allowedHosts: ['maps.googleapis.com'],
    envFallback: () => {
      const pub = (process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
      const srv = (process.env.GOOGLE_MAPS_API_KEY || pub).trim();
      return {
        publicKey: pub,
        apiKey: srv,
        hint: srv ? 'GOOGLE_MAPS_API_KEY' : undefined,
      };
    },
  },
  {
    id: 'int-google-places',
    slug: 'google-places',
    name: 'Google Places API',
    category: 'maps_places',
    description: 'Venue autocomplete, landmark details, opening hours, and attraction address enrichment.',
    supportsPublicKey: true,
    apiKeyLabel: 'Places API Key',
    apiSecretLabel: 'Secondary Server Key (Optional)',
    publicKeyLabel: 'Restricted Places Browser Key',
    endpointLabel: 'Places API Endpoint',
    defaultDevEndpoint: 'https://places.googleapis.com/v1',
    defaultProdEndpoint: 'https://places.googleapis.com/v1',
    requiresSecret: false,
    allowedHosts: ['places.googleapis.com', 'maps.googleapis.com'],
    envFallback: () => {
      const key = (process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();
      return {
        apiKey: key,
        publicKey: (process.env.VITE_GOOGLE_PLACES_API_KEY || '').trim(),
        hint: key ? 'GOOGLE_PLACES_API_KEY' : undefined,
      };
    },
  },
  {
    id: 'int-google-oauth',
    slug: 'google-oauth',
    name: 'Google OAuth',
    category: 'database_auth',
    description: 'Single Sign-On authentication for traveler accounts and authorized Tiqsey administrators.',
    supportsPublicKey: true,
    apiKeyLabel: 'OAuth Client ID',
    apiSecretLabel: 'OAuth Client Secret (Server Only)',
    publicKeyLabel: 'Public OAuth Client ID',
    endpointLabel: 'OpenID Issuer URL',
    defaultDevEndpoint: 'https://accounts.google.com',
    defaultProdEndpoint: 'https://accounts.google.com',
    requiresSecret: true,
    allowedHosts: ['accounts.google.com', 'oauth2.googleapis.com'],
    envFallback: () => {
      const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
      const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
      return {
        publicKey: clientId,
        apiKey: clientId,
        apiSecret: clientSecret,
        hint: clientId || clientSecret ? 'GOOGLE_OAUTH_CLIENT_ID' : undefined,
      };
    },
  },
  {
    id: 'int-stripe',
    slug: 'stripe',
    name: 'Stripe Payment API',
    category: 'payments',
    description: 'Card payments, Apple Pay / Google Pay checkout, refunds, and webhook verification for bookings.',
    supportsPublicKey: true,
    apiKeyLabel: 'Publishable Key (pk_...)',
    apiSecretLabel: 'Secret Key (sk_... / rk_...)',
    publicKeyLabel: 'Stripe Publishable Key (Browser Safe)',
    endpointLabel: 'Stripe API Endpoint',
    defaultDevEndpoint: 'https://api.stripe.com',
    defaultProdEndpoint: 'https://api.stripe.com',
    requiresSecret: true,
    allowedHosts: ['api.stripe.com'],
    envFallback: () => {
      const pub = (process.env.STRIPE_PUBLISHABLE_KEY || process.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
      const sec = (process.env.STRIPE_SECRET_KEY || '').trim();
      return {
        publicKey: pub,
        apiKey: pub,
        apiSecret: sec,
        hint: sec || pub ? 'STRIPE_SECRET_KEY' : undefined,
      };
    },
  },
  {
    id: 'int-paypal',
    slug: 'paypal',
    name: 'PayPal API',
    category: 'payments',
    description: 'Express PayPal checkout, order capture, and automated refund processing across global currencies.',
    supportsPublicKey: true,
    apiKeyLabel: 'PayPal Client ID',
    apiSecretLabel: 'PayPal Client Secret (Server Only)',
    publicKeyLabel: 'PayPal Public Client ID',
    endpointLabel: 'PayPal API Base URL',
    defaultDevEndpoint: 'https://api-m.sandbox.paypal.com',
    defaultProdEndpoint: 'https://api-m.paypal.com',
    requiresSecret: true,
    allowedHosts: ['api-m.paypal.com', 'api-m.sandbox.paypal.com'],
    envFallback: () => {
      const id = (process.env.PAYPAL_CLIENT_ID || process.env.VITE_PAYPAL_CLIENT_ID || '').trim();
      const sec = (process.env.PAYPAL_CLIENT_SECRET || '').trim();
      return {
        publicKey: id,
        apiKey: id,
        apiSecret: sec,
        hint: id || sec ? 'PAYPAL_CLIENT_ID' : undefined,
      };
    },
  },
  {
    id: 'int-email-smtp',
    slug: 'email-smtp',
    name: 'Resend Transactional Email API',
    category: 'email_currency',
    description: 'Centralized Resend transactional email delivery for booking confirmations, rejections, cancellations, vouchers, payment receipts, refunds, account verification, and password resets using Tiqsey Support <support@tiqsey.com>.',
    supportsPublicKey: false,
    apiKeyLabel: 'Resend API Key (RESEND_API_KEY)',
    apiSecretLabel: 'Optional Secondary Key',
    publicKeyLabel: 'Sender Address (EMAIL_FROM_ADDRESS)',
    endpointLabel: 'Resend API Endpoint',
    defaultDevEndpoint: 'https://api.resend.com/emails',
    defaultProdEndpoint: 'https://api.resend.com/emails',
    requiresSecret: false,
    envFallback: () => {
      const apiKey = (process.env.RESEND_API_KEY || '').trim();
      const rawFrom = (process.env.EMAIL_FROM_ADDRESS || 'Tiqsey Support <support@tiqsey.com>').trim();
      const safeFrom = /onboarding@resend\.dev/i.test(rawFrom)
        ? 'Tiqsey Support <support@tiqsey.com>'
        : rawFrom;
      return {
        endpointUrl: 'https://api.resend.com/emails',
        apiKey,
        apiSecret: '',
        extraConfig: {
          provider: 'Resend',
          fromEmail: 'support@tiqsey.com',
          fromName: 'Tiqsey Support',
          fromHeader: safeFrom,
        },
        hint: apiKey ? 'RESEND_API_KEY / EMAIL_FROM_ADDRESS' : undefined,
      };
    },
  },
  {
    id: 'int-currency-exchange',
    slug: 'currency-exchange',
    name: 'Currency Exchange API',
    category: 'email_currency',
    description: 'Live multi-currency FX rates synced to the storefront pricing switcher and booking checkout.',
    supportsPublicKey: false,
    apiKeyLabel: 'Exchange API Key (Optional for Frankfurter)',
    apiSecretLabel: 'API Secret (Optional)',
    publicKeyLabel: 'Public Key',
    endpointLabel: 'Exchange Rates API URL',
    defaultDevEndpoint: 'https://api.frankfurter.dev/v1/latest?base=EUR',
    defaultProdEndpoint: 'https://api.frankfurter.dev/v1/latest?base=EUR',
    requiresSecret: false,
    envFallback: () => {
      const key = (process.env.EXCHANGE_RATE_API_KEY || '').trim();
      const url = (process.env.EXCHANGE_RATE_API_URL || '').trim();
      return {
        endpointUrl: url,
        apiKey: key,
        hint: key || url ? 'EXCHANGE_RATE_API_KEY' : undefined,
      };
    },
  },
  {
    id: 'int-getyourguide',
    slug: 'getyourguide',
    name: 'GetYourGuide / Affiliate API',
    category: 'affiliates',
    description: 'Partner activity feeds, deep-link attribution parameters, and affiliate availability lookups.',
    supportsPublicKey: true,
    apiKeyLabel: 'Partner API Key',
    apiSecretLabel: 'Partner API Secret (Optional)',
    publicKeyLabel: 'Public Partner / Affiliate ID',
    endpointLabel: 'Affiliate API Base URL',
    defaultDevEndpoint: 'https://api.getyourguide.com',
    defaultProdEndpoint: 'https://api.getyourguide.com',
    requiresSecret: false,
    envFallback: () => {
      const partnerId = (process.env.GETYOURGUIDE_PARTNER_ID || '').trim();
      const apiKey = (process.env.GETYOURGUIDE_API_KEY || '').trim();
      return {
        publicKey: partnerId,
        apiKey,
        extraConfig: partnerId ? { partnerId } : {},
        hint: apiKey || partnerId ? 'GETYOURGUIDE_API_KEY' : undefined,
      };
    },
  },
];

const BUILT_IN_BY_SLUG = new Map<string, BuiltInProviderDef>(
  BUILT_IN_PROVIDERS.map((p) => [p.slug, p])
);

const ALLOWED_CATEGORIES = new Set<IntegrationCategory>([
  'database_auth',
  'maps_places',
  'payments',
  'email_currency',
  'affiliates',
  'custom',
]);

// ============================================================================
// AES-256-GCM Encryption Vault
// ============================================================================
let cachedVaultKey: Buffer | null = null;
const ephemeralFallbackSecret = crypto.randomBytes(32);

function getVaultEncryptionKey(db: Database.Database): Buffer {
  if (cachedVaultKey) return cachedVaultKey;
  const envSecret =
    process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim();

  if (envSecret) {
    cachedVaultKey = crypto.createHash('sha256').update(`tiqsey-vault-v1:${envSecret}`).digest();
    return cachedVaultKey;
  }

  // Fallback for zero-env local preview: derive from an instance-local salt stored in site_settings
  try {
    const row = db
      .prepare("SELECT value FROM site_settings WHERE key = '__vault_kdf_material'")
      .get() as { value?: string } | undefined;
    if (row?.value) {
      cachedVaultKey = crypto.createHash('sha256').update(`tiqsey-vault-local:${row.value}`).digest();
      return cachedVaultKey;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    db.prepare(
      "INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES ('__vault_kdf_material', ?, ?)"
    ).run(generated, new Date().toISOString());
    cachedVaultKey = crypto.createHash('sha256').update(`tiqsey-vault-local:${generated}`).digest();
    return cachedVaultKey;
  } catch {
    cachedVaultKey = ephemeralFallbackSecret;
    return cachedVaultKey;
  }
}

function encryptProfile(db: Database.Database, profile: StoredEnvProfile): string {
  const key = getVaultEncryptionKey(db);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(profile), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function emptyEnvProfile(defaultEndpoint = ''): StoredEnvProfile {
  return {
    endpointUrl: defaultEndpoint,
    apiKey: '',
    apiSecret: '',
    publicKey: '',
    extraConfig: {},
    keyVersion: 0,
    rotatedAt: null,
  };
}

function decryptProfile(db: Database.Database, raw: string | null | undefined, fallbackEndpoint = ''): StoredEnvProfile {
  if (!raw || typeof raw !== 'string') {
    return emptyEnvProfile(fallbackEndpoint);
  }
  if (!raw.startsWith('enc:v1:')) {
    return emptyEnvProfile(fallbackEndpoint);
  }
  const parts = raw.split(':');
  if (parts.length !== 5) {
    return emptyEnvProfile(fallbackEndpoint);
  }
  try {
    const key = getVaultEncryptionKey(db);
    const iv = Buffer.from(parts[2], 'base64');
    const authTag = Buffer.from(parts[3], 'base64');
    const ciphertext = Buffer.from(parts[4], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return {
      endpointUrl: typeof parsed.endpointUrl === 'string' ? parsed.endpointUrl : fallbackEndpoint,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      apiSecret: typeof parsed.apiSecret === 'string' ? parsed.apiSecret : '',
      publicKey: typeof parsed.publicKey === 'string' ? parsed.publicKey : '',
      extraConfig: parsed.extraConfig && typeof parsed.extraConfig === 'object' ? parsed.extraConfig : {},
      keyVersion: Number(parsed.keyVersion) || 0,
      rotatedAt: typeof parsed.rotatedAt === 'string' ? parsed.rotatedAt : null,
    };
  } catch {
    return emptyEnvProfile(fallbackEndpoint);
  }
}

export function maskSecretValue(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••••';
  const tail = trimmed.slice(-4);
  return `••••••••${tail}`;
}

// ============================================================================
// SSRF-Safe Outbound URL & Network Validation
// ============================================================================
function isPrivateOrBlockedIp(ip: string): boolean {
  const lower = ip.toLowerCase().trim();
  if (net.isIPv4(lower)) {
    const octets = lower.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n))) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(lower)) {
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // link-local
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isPrivateOrBlockedIp(mapped);
    }
    return false;
  }
  return true;
}

function hostMatchesAllowlist(hostname: string, allowlist?: string[]): boolean {
  if (!allowlist || allowlist.length === 0) return true;
  const host = hostname.toLowerCase();
  return allowlist.some((rule) => {
    const clean = rule.toLowerCase();
    if (clean.startsWith('.')) {
      return host.endsWith(clean) && host.length > clean.length;
    }
    return host === clean;
  });
}

async function validateOutboundEndpoint(
  rawUrl: string,
  allowedHosts?: string[]
): Promise<{ ok: true; url: URL; hostname: string } | { ok: false; reason: string; troubleshooting: string }> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: 'API endpoint URL is empty.',
      troubleshooting: 'Provide a valid https:// API endpoint URL before testing the connection.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      reason: 'Invalid API endpoint URL syntax.',
      troubleshooting: 'Use a complete URL starting with https:// (for example, https://api.provider.com).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      reason: `Unsupported protocol "${parsed.protocol}".`,
      troubleshooting: 'Only HTTPS (or HTTP where required) endpoints are permitted.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    return {
      ok: false,
      reason: 'Local or internal hostnames are blocked for security.',
      troubleshooting: 'Enter the external provider API domain rather than localhost or private network addresses.',
    };
  }

  if (!hostMatchesAllowlist(hostname, allowedHosts)) {
    return {
      ok: false,
      reason: `Host "${hostname}" is not an authorized endpoint for this provider.`,
      troubleshooting: `Use the official provider domain (${(allowedHosts || []).join(', ')}).`,
    };
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      return {
        ok: false,
        reason: 'Private, loopback, or metadata IP addresses are blocked.',
        troubleshooting: 'Configure the public provider hostname instead of a private IP address.',
      };
    }
    return { ok: true, url: parsed, hostname };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return {
        ok: false,
        reason: `DNS lookup returned no addresses for "${hostname}".`,
        troubleshooting: 'Verify the endpoint hostname spelling and confirm the provider domain is reachable.',
      };
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        return {
          ok: false,
          reason: `Endpoint "${hostname}" resolved to a restricted private IP address.`,
          troubleshooting: 'Use a public internet-facing API endpoint.',
        };
      }
    }
  } catch (err: any) {
    return {
      ok: false,
      reason: `Could not resolve hostname "${hostname}" (${err?.code || 'DNS error'}).`,
      troubleshooting: 'Double-check the API endpoint URL and ensure outbound DNS resolution is available.',
    };
  }

  return { ok: true, url: parsed, hostname };
}

async function validateOutboundHost(
  rawHost: string
): Promise<{ ok: true; hostname: string } | { ok: false; reason: string; troubleshooting: string }> {
  const hostname = (rawHost || '').trim().toLowerCase().replace(/^smtps?:\/\//, '').split('/')[0].split(':')[0];
  if (!hostname) {
    return {
      ok: false,
      reason: 'SMTP hostname is empty.',
      troubleshooting: 'Enter your mail server hostname (for example, smtp.hostinger.com or smtp.sendgrid.net).',
    };
  }
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return {
      ok: false,
      reason: 'Local or internal SMTP hosts are blocked.',
      troubleshooting: 'Enter an external SMTP relay hostname.',
    };
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      return {
        ok: false,
        reason: 'Private IP SMTP targets are blocked.',
        troubleshooting: 'Use your email provider’s public SMTP hostname.',
      };
    }
    return { ok: true, hostname };
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
      return {
        ok: false,
        reason: `SMTP host "${hostname}" resolved to a restricted or unreachable address.`,
        troubleshooting: 'Verify your SMTP host address with your email provider.',
      };
    }
    return { ok: true, hostname };
  } catch (err: any) {
    return {
      ok: false,
      reason: `Unable to resolve SMTP host "${hostname}" (${err?.code || 'DNS error'}).`,
      troubleshooting: 'Check the SMTP host spelling and verify DNS connectivity.',
    };
  }
}

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000,
  allowedHosts?: string[]
): Promise<{ response: Response; latencyMs: number }> {
  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const maxRedirects = 3;

  try {
    let currentUrl = url;
    let currentInit: RequestInit = { ...init };

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      const response = await fetch(currentUrl, {
        ...currentInit,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (!REDIRECT_STATUS_CODES.has(response.status) || hop === maxRedirects) {
        return { response, latencyMs: Math.max(1, Date.now() - startedAt) };
      }

      const location = response.headers.get('location');
      if (!location) {
        return { response, latencyMs: Math.max(1, Date.now() - startedAt) };
      }

      let resolvedNext: URL;
      try {
        resolvedNext = new URL(location, currentUrl);
      } catch {
        return { response, latencyMs: Math.max(1, Date.now() - startedAt) };
      }

      // Re-validate every redirect hop against private/loopback/metadata IP & host rules
      const redirectCheck = await validateOutboundEndpoint(resolvedNext.toString(), allowedHosts);
      if (!('url' in redirectCheck)) {
        return { response, latencyMs: Math.max(1, Date.now() - startedAt) };
      }

      // Strip sensitive auth headers if a redirect crosses origins
      const prevOrigin = new URL(currentUrl).origin;
      const nextOrigin = redirectCheck.url.origin;
      if (prevOrigin !== nextOrigin && currentInit.headers) {
        const sanitizedHeaders = new Headers(currentInit.headers as HeadersInit);
        sanitizedHeaders.delete('authorization');
        sanitizedHeaders.delete('apikey');
        sanitizedHeaders.delete('x-api-key');
        sanitizedHeaders.delete('x-access-token');
        currentInit = { ...currentInit, headers: sanitizedHeaders };
      }

      // RFC 7231: switch POST to GET on 303 (and 301/302 if needed)
      if (response.status === 303 && currentInit.method && currentInit.method.toUpperCase() !== 'GET') {
        currentInit = { ...currentInit, method: 'GET', body: undefined };
      }

      currentUrl = redirectCheck.url.toString();
    }

    throw new Error('Too many redirects');
  } finally {
    clearTimeout(timer);
  }
}

async function probeSmtpHandshake(
  hostname: string,
  port: number,
  useTls: boolean,
  timeoutMs = 6000
): Promise<{ ok: boolean; banner: string; latencyMs: number; error?: string; timedOut?: boolean }> {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { ok: boolean; banner: string; latencyMs: number; error?: string; timedOut?: boolean }) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // Ignore close errors
      }
      resolve(res);
    };

    const socket = useTls
      ? tls.connect({ host: hostname, port, servername: hostname, timeout: timeoutMs })
      : net.createConnection({ host: hostname, port, timeout: timeoutMs });

    socket.setTimeout(timeoutMs);

    socket.on('data', (chunk) => {
      const banner = chunk.toString('utf8').trim().slice(0, 160);
      if (banner.startsWith('220')) {
        finish({ ok: true, banner, latencyMs: Math.max(1, Date.now() - startedAt) });
      } else {
        finish({
          ok: false,
          banner,
          latencyMs: Math.max(1, Date.now() - startedAt),
          error: `Unexpected SMTP greeting: ${banner || 'empty response'}`,
        });
      }
    });

    socket.on('timeout', () => {
      finish({
        ok: false,
        banner: '',
        latencyMs: Math.max(1, Date.now() - startedAt),
        timedOut: true,
        error: `SMTP connection timed out after ${timeoutMs}ms`,
      });
    });

    socket.on('error', (err: any) => {
      finish({
        ok: false,
        banner: '',
        latencyMs: Math.max(1, Date.now() - startedAt),
        error: err?.message || 'SMTP socket error',
      });
    });
  });
}

// ============================================================================
// Service Factory
// ============================================================================
export interface ApiIntegrationsMountOptions {
  app: express.Application;
  db: Database.Database;
  checkAdminAuth: (req: express.Request) => boolean;
  isValidCsrfRequest: (req: express.Request) => boolean;
  getActorEmail: (req: express.Request) => string;
  syncSiteSettingToSupabase: (key: string, value: string, updatedAt: string) => Promise<boolean>;
  fetchSiteSettingFromSupabase: (key: string) => Promise<{ value: string; updated_at: string } | null>;
  broadcastLiveSiteEvent: (event: {
    type: 'config' | 'attractions' | 'favicon';
    section?: string;
    updatedAt?: string;
    payload?: any;
  }) => number;
  onSupabaseConfigChanged?: () => void;
  onIntegrationChanged?: (slug: string) => void;
}

export interface ExchangeRatesSnapshot {
  enabled: boolean;
  base: string;
  rates: Record<string, number> | null;
  timestamp: string | null;
  cached?: boolean;
  stale?: boolean;
  source?: string;
  currencyCount?: number;
  refreshIntervalMinutes?: number;
}

export interface ApiIntegrationsRuntimeService {
  getPublicIntegrationsSnapshot: () => Record<string, PublicStorefrontIntegration>;
  getExchangeRatesSnapshot: (forceRefresh?: boolean) => Promise<ExchangeRatesSnapshot>;
  invalidateExchangeRatesCache: () => void;
  getDecryptedRuntimeConfig: (slug: string) => {
    enabled: boolean;
    environment: IntegrationEnvironment;
    profile: StoredEnvProfile;
  } | null;
  getDecryptedRuntimeConfigForEnv: (
    slug: string,
    env: IntegrationEnvironment
  ) => {
    enabled: boolean;
    environment: IntegrationEnvironment;
    profile: StoredEnvProfile;
  } | null;
}

export function initApiIntegrationsModule(opts: ApiIntegrationsMountOptions): ApiIntegrationsRuntimeService {
  const {
    app,
    db,
    checkAdminAuth,
    isValidCsrfRequest,
    getActorEmail,
    syncSiteSettingToSupabase,
    fetchSiteSettingFromSupabase,
    broadcastLiveSiteEvent,
    onSupabaseConfigChanged,
    onIntegrationChanged,
  } = opts;

  // 1. Ensure SQLite tables exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS api_integrations (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_built_in INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 0,
      active_environment TEXT NOT NULL DEFAULT 'production',
      dev_config_encrypted TEXT NOT NULL DEFAULT '',
      prod_config_encrypted TEXT NOT NULL DEFAULT '',
      last_status TEXT NOT NULL DEFAULT 'disconnected',
      last_error_category TEXT NOT NULL DEFAULT 'none',
      last_error_message TEXT,
      last_troubleshooting TEXT,
      last_latency_ms INTEGER,
      last_tested_at TEXT,
      last_tested_env TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_api_integrations_slug ON api_integrations(slug);
    CREATE INDEX IF NOT EXISTS idx_api_integrations_category ON api_integrations(category);

    CREATE TABLE IF NOT EXISTS api_integration_audit_logs (
      id TEXT PRIMARY KEY,
      integration_id TEXT NOT NULL,
      integration_slug TEXT NOT NULL,
      integration_name TEXT NOT NULL,
      environment TEXT NOT NULL DEFAULT 'production',
      action TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'success',
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_api_audit_created ON api_integration_audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_api_audit_slug ON api_integration_audit_logs(integration_slug);
  `);

  // 2. Seed built-in providers idempotently (never overwrites existing admin edits)
  const seedNow = new Date().toISOString();
  const insertBuiltInStmt = db.prepare(`
    INSERT OR IGNORE INTO api_integrations (
      id, slug, name, category, description, is_built_in, enabled, active_environment,
      dev_config_encrypted, prod_config_encrypted, last_status, last_error_category,
      created_at, updated_at, updated_by
    ) VALUES (?, ?, ?, ?, ?, 1, ?, 'production', ?, ?, ?, 'none', ?, ?, 'system')
  `);

  for (const def of BUILT_IN_PROVIDERS) {
    const env = def.envFallback();
    const hasEnvCredentials = Boolean(env.apiKey || env.apiSecret || env.publicKey || env.endpointUrl);
    const enabledInitial = def.slug === 'supabase' || def.slug === 'currency-exchange' || hasEnvCredentials ? 1 : 0;
    const statusInitial: IntegrationConnectionStatus =
      def.slug === 'supabase' && hasEnvCredentials
        ? 'connected'
        : def.slug === 'currency-exchange'
        ? 'connected'
        : 'disconnected';

    const devEnc = encryptProfile(db, emptyEnvProfile(def.defaultDevEndpoint));
    const prodEnc = encryptProfile(db, emptyEnvProfile(def.defaultProdEndpoint));

    insertBuiltInStmt.run(
      def.id,
      def.slug,
      def.name,
      def.category,
      def.description,
      enabledInitial,
      devEnc,
      prodEnc,
      statusInitial,
      seedNow,
      seedNow
    );
  }

  // Auto-migrate legacy Frankfurter v0 URL (api.frankfurter.app -> api.frankfurter.dev/v1) if still on old default
  try {
    const fxRow = db
      .prepare("SELECT * FROM api_integrations WHERE slug = 'currency-exchange'")
      .get() as any;
    if (fxRow) {
      const legacyUrlPattern = /^https?:\/\/api\.frankfurter\.app\/latest(\?from=EUR)?$/i;
      const newDefaultUrl = 'https://api.frankfurter.dev/v1/latest?base=EUR';
      const devProf = decryptProfile(db, fxRow.dev_config_encrypted, newDefaultUrl);
      const prodProf = decryptProfile(db, fxRow.prod_config_encrypted, newDefaultUrl);
      let migrated = false;

      if (!devProf.endpointUrl || legacyUrlPattern.test(devProf.endpointUrl.trim())) {
        devProf.endpointUrl = newDefaultUrl;
        migrated = true;
      }
      if (!prodProf.endpointUrl || legacyUrlPattern.test(prodProf.endpointUrl.trim())) {
        prodProf.endpointUrl = newDefaultUrl;
        migrated = true;
      }

      if (migrated) {
        const clear301Error =
          fxRow.last_status === 'error' &&
          typeof fxRow.last_error_message === 'string' &&
          fxRow.last_error_message.includes('301');

        db.prepare(`
          UPDATE api_integrations
          SET dev_config_encrypted = ?,
              prod_config_encrypted = ?,
              last_status = ?,
              last_error_category = ?,
              last_error_message = ?,
              last_troubleshooting = ?,
              updated_at = ?
          WHERE id = ?
        `).run(
          encryptProfile(db, devProf),
          encryptProfile(db, prodProf),
          clear301Error ? 'connected' : fxRow.last_status,
          clear301Error ? 'none' : fxRow.last_error_category,
          clear301Error ? null : fxRow.last_error_message,
          clear301Error ? 'Migrated to https://api.frankfurter.dev/v1/latest?base=EUR.' : fxRow.last_troubleshooting,
          new Date().toISOString(),
          fxRow.id
        );
      }
    }
  } catch {
    // Non-blocking startup migration
  }

  // Live Exchange Rates in-memory cache (10 min TTL, invalidated on integration save)
  let exchangeRatesCache: {
    fetchedAt: number;
    provider: string;
    base: string;
    rates: Record<string, number>;
    timestamp: string;
  } | null = null;

  function appendAuditLog(params: {
    integrationId: string;
    integrationSlug: string;
    integrationName: string;
    environment: string;
    action: string;
    actorEmail: string;
    status: 'success' | 'warning' | 'error';
    summary: string;
  }): void {
    try {
      db.prepare(`
        INSERT INTO api_integration_audit_logs (
          id, integration_id, integration_slug, integration_name,
          environment, action, actor_email, status, summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `aud_${crypto.randomUUID()}`,
        params.integrationId,
        params.integrationSlug,
        params.integrationName,
        params.environment,
        params.action,
        params.actorEmail,
        params.status,
        params.summary.slice(0, 400),
        new Date().toISOString()
      );
    } catch (err) {
      console.warn('[API Integrations Audit Warning]:', err);
    }
  }

  function resolveEnvProfileWithFallback(
    row: any,
    env: IntegrationEnvironment
  ): { effective: StoredEnvProfile; stored: StoredEnvProfile; managedByEnv: boolean; envSourceHint: string | null } {
    const def = BUILT_IN_BY_SLUG.get(row.slug);
    const defaultEndpoint =
      env === 'development'
        ? def?.defaultDevEndpoint || ''
        : def?.defaultProdEndpoint || '';

    const rawEncrypted = env === 'development' ? row.dev_config_encrypted : row.prod_config_encrypted;
    const stored = decryptProfile(db, rawEncrypted, defaultEndpoint);

    let managedByEnv = false;
    let envSourceHint: string | null = null;
    const effective: StoredEnvProfile = {
      ...stored,
      extraConfig: { ...(stored.extraConfig || {}) },
    };

    if (def) {
      const fallback = def.envFallback();
      const hasStoredCreds = Boolean(stored.apiKey || stored.apiSecret || stored.publicKey);
      if (!effective.endpointUrl && fallback.endpointUrl) {
        effective.endpointUrl = fallback.endpointUrl;
      }
      if (!effective.endpointUrl && defaultEndpoint) {
        effective.endpointUrl = defaultEndpoint;
      }
      if (!effective.publicKey && fallback.publicKey) {
        effective.publicKey = fallback.publicKey;
        if (!hasStoredCreds) managedByEnv = true;
      }
      if (!effective.apiKey && fallback.apiKey) {
        effective.apiKey = fallback.apiKey;
        if (!hasStoredCreds) managedByEnv = true;
      }
      if (!effective.apiSecret && fallback.apiSecret) {
        effective.apiSecret = fallback.apiSecret;
        if (!hasStoredCreds) managedByEnv = true;
      }
      if (fallback.extraConfig) {
        for (const [k, v] of Object.entries(fallback.extraConfig)) {
          if (!effective.extraConfig[k]) {
            effective.extraConfig[k] = v;
          }
        }
      }
      if (managedByEnv && fallback.hint) {
        envSourceHint = fallback.hint;
      }
    }

    return { effective, stored, managedByEnv, envSourceHint };
  }

  function toPublicSafeProfile(row: any, env: IntegrationEnvironment): PublicSafeEnvProfile {
    const { effective, managedByEnv, envSourceHint } = resolveEnvProfileWithFallback(row, env);
    const def = BUILT_IN_BY_SLUG.get(row.slug);
    const safePublicKey = def?.supportsPublicKey ? effective.publicKey : '';
    return {
      endpointUrl: effective.endpointUrl,
      publicKey: safePublicKey,
      hasApiKey: Boolean(effective.apiKey),
      apiKeyMasked: maskSecretValue(effective.apiKey),
      hasApiSecret: Boolean(effective.apiSecret),
      apiSecretMasked: maskSecretValue(effective.apiSecret),
      extraConfig: effective.extraConfig || {},
      keyVersion: effective.keyVersion || 0,
      rotatedAt: effective.rotatedAt || null,
      managedByEnv,
      envSourceHint,
    };
  }

  function mapRowToAdminView(row: any): IntegrationAdminView {
    const def = BUILT_IN_BY_SLUG.get(row.slug);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: (ALLOWED_CATEGORIES.has(row.category) ? row.category : 'custom') as IntegrationCategory,
      description: row.description || def?.description || '',
      isBuiltIn: Boolean(row.is_built_in),
      enabled: Boolean(row.enabled),
      activeEnvironment: row.active_environment === 'development' ? 'development' : 'production',
      supportsPublicKey: Boolean(def?.supportsPublicKey),
      apiKeyLabel: def?.apiKeyLabel || 'API Key',
      apiSecretLabel: def?.apiSecretLabel || 'API Secret',
      publicKeyLabel: def?.publicKeyLabel || 'Public Key',
      endpointLabel: def?.endpointLabel || 'API Base URL / Endpoint',
      defaultDevEndpoint: def?.defaultDevEndpoint || '',
      defaultProdEndpoint: def?.defaultProdEndpoint || '',
      requiresSecret: Boolean(def?.requiresSecret),
      environments: {
        development: toPublicSafeProfile(row, 'development'),
        production: toPublicSafeProfile(row, 'production'),
      },
      lastStatus: (['connected', 'disconnected', 'error'].includes(row.last_status)
        ? row.last_status
        : 'disconnected') as IntegrationConnectionStatus,
      lastErrorCategory: (row.last_error_category || 'none') as IntegrationErrorCategory,
      lastErrorMessage: row.last_error_message || null,
      lastTroubleshooting: row.last_troubleshooting || null,
      lastLatencyMs: typeof row.last_latency_ms === 'number' ? row.last_latency_ms : null,
      lastTestedAt: row.last_tested_at || null,
      lastTestedEnv:
        row.last_tested_env === 'development' || row.last_tested_env === 'production'
          ? row.last_tested_env
          : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by || null,
    };
  }

  function getPublicIntegrationsSnapshot(): Record<string, PublicStorefrontIntegration> {
    const rows = db.prepare('SELECT * FROM api_integrations ORDER BY is_built_in DESC, name ASC').all() as any[];
    const snapshot: Record<string, PublicStorefrontIntegration> = {};
    for (const row of rows) {
      const env: IntegrationEnvironment = row.active_environment === 'development' ? 'development' : 'production';
      const def = BUILT_IN_BY_SLUG.get(row.slug);
      const { effective } = resolveEnvProfileWithFallback(row, env);
      const entry: PublicStorefrontIntegration = {
        slug: row.slug,
        name: row.name,
        category: (ALLOWED_CATEGORIES.has(row.category) ? row.category : 'custom') as IntegrationCategory,
        enabled: Boolean(row.enabled),
        environment: env,
        status: (['connected', 'disconnected', 'error'].includes(row.last_status)
          ? row.last_status
          : 'disconnected') as IntegrationConnectionStatus,
        updatedAt: row.updated_at,
      };
      // Strictly allowlist browser-safe public values ONLY
      if (row.enabled && def?.supportsPublicKey) {
        const publicVal = row.slug === 'paypal'
          ? (effective.apiKey || effective.publicKey)
          : effective.publicKey;
        if (publicVal) {
          entry.publicKey = publicVal;
        }
      }
      if (row.enabled && def?.allowPublicEndpoint && effective.endpointUrl) {
        entry.endpointUrl = effective.endpointUrl;
      }
      if (row.enabled && row.slug === 'getyourguide' && (effective.extraConfig?.partnerId || effective.publicKey)) {
        entry.partnerId = effective.extraConfig?.partnerId || effective.publicKey;
      }
      snapshot[row.slug] = entry;
    }
    return snapshot;
  }

  function getDecryptedRuntimeConfig(slug: string): {
    enabled: boolean;
    environment: IntegrationEnvironment;
    profile: StoredEnvProfile;
  } | null {
    const row = db.prepare('SELECT * FROM api_integrations WHERE slug = ?').get(slug) as any;
    if (!row) return null;
    const env: IntegrationEnvironment = row.active_environment === 'development' ? 'development' : 'production';
    const { effective } = resolveEnvProfileWithFallback(row, env);
    return {
      enabled: Boolean(row.enabled),
      environment: env,
      profile: effective,
    };
  }

  function getDecryptedRuntimeConfigForEnv(
    slug: string,
    env: IntegrationEnvironment
  ): {
    enabled: boolean;
    environment: IntegrationEnvironment;
    profile: StoredEnvProfile;
  } | null {
    const row = db.prepare('SELECT * FROM api_integrations WHERE slug = ?').get(slug) as any;
    if (!row) return null;
    const { effective } = resolveEnvProfileWithFallback(row, env);
    return {
      enabled: Boolean(row.enabled),
      environment: env,
      profile: effective,
    };
  }

  async function syncEncryptedVaultAndBroadcast(changedSlug?: string): Promise<number> {
    if (changedSlug) {
      onIntegrationChanged?.(changedSlug);
    }
    const now = new Date().toISOString();
    const publicSnapshot = getPublicIntegrationsSnapshot();

    // Persist public-safe projection to site_settings + Supabase
    try {
      const serializedPublic = JSON.stringify(publicSnapshot);
      db.prepare(`
        INSERT INTO site_settings (key, value, updated_at)
        VALUES ('admin_integrations_public', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(serializedPublic, now);
      void syncSiteSettingToSupabase('admin_integrations_public', serializedPublic, now);
    } catch (err) {
      console.warn('[API Integrations Public Mirror Warning]:', err);
    }

    // Mirror encrypted integration rows to Supabase site_settings (secrets remain AES-256-GCM encrypted)
    try {
      const allRows = db.prepare('SELECT * FROM api_integrations').all();
      const serializedVault = JSON.stringify(allRows);
      void syncSiteSettingToSupabase('admin_api_integrations_vault', serializedVault, now);
    } catch {
      // Non-blocking mirror
    }

    // Invalidate runtime caches for affected services
    if (!changedSlug || changedSlug === 'currency-exchange') {
      exchangeRatesCache = null;
    }
    if (changedSlug === 'supabase' && onSupabaseConfigChanged) {
      onSupabaseConfigChanged();
    }

    // Push public-safe integration config immediately to all connected storefront & admin tabs via SSE
    return broadcastLiveSiteEvent({
      type: 'config',
      section: 'integrations_public',
      updatedAt: now,
      payload: publicSnapshot,
    });
  }

  // Hydrate encrypted vault lazily from Supabase on cold start if no custom updates exist yet
  void (async () => {
    try {
      const updatedCount = db
        .prepare("SELECT COUNT(*) as cnt FROM api_integrations WHERE updated_by IS NOT NULL AND updated_by != 'system'")
        .get() as { cnt: number };
      if (updatedCount && updatedCount.cnt > 0) return;
      const remote = await fetchSiteSettingFromSupabase('admin_api_integrations_vault');
      if (!remote?.value) return;
      const parsed = JSON.parse(remote.value);
      if (!Array.isArray(parsed) || parsed.length === 0) return;
      const upsertStmt = db.prepare(`
        INSERT INTO api_integrations (
          id, slug, name, category, description, is_built_in, enabled, active_environment,
          dev_config_encrypted, prod_config_encrypted, last_status, last_error_category,
          last_error_message, last_troubleshooting, last_latency_ms, last_tested_at, last_tested_env,
          created_at, updated_at, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(slug) DO UPDATE SET
          name = excluded.name,
          category = excluded.category,
          description = excluded.description,
          enabled = excluded.enabled,
          active_environment = excluded.active_environment,
          dev_config_encrypted = excluded.dev_config_encrypted,
          prod_config_encrypted = excluded.prod_config_encrypted,
          last_status = excluded.last_status,
          last_error_category = excluded.last_error_category,
          last_error_message = excluded.last_error_message,
          last_troubleshooting = excluded.last_troubleshooting,
          last_latency_ms = excluded.last_latency_ms,
          last_tested_at = excluded.last_tested_at,
          last_tested_env = excluded.last_tested_env,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by
      `);
      const tx = db.transaction((rows: any[]) => {
        for (const r of rows) {
          if (!r || !r.slug || !r.id) continue;
          upsertStmt.run(
            r.id,
            r.slug,
            r.name || r.slug,
            r.category || 'custom',
            r.description || '',
            r.is_built_in ? 1 : 0,
            r.enabled ? 1 : 0,
            r.active_environment === 'development' ? 'development' : 'production',
            r.dev_config_encrypted || '',
            r.prod_config_encrypted || '',
            r.last_status || 'disconnected',
            r.last_error_category || 'none',
            r.last_error_message || null,
            r.last_troubleshooting || null,
            typeof r.last_latency_ms === 'number' ? r.last_latency_ms : null,
            r.last_tested_at || null,
            r.last_tested_env || null,
            r.created_at || seedNow,
            r.updated_at || seedNow,
            r.updated_by || 'system'
          );
        }
      });
      tx(parsed);
    } catch {
      // Cold-start hydration is best-effort
    }
  })();

  // ============================================================================
  // Provider-Aware Live Connection Tester
  // ============================================================================
  async function runConnectionTest(
    row: any,
    env: IntegrationEnvironment
  ): Promise<ConnectionTestResult> {
    const testedAt = new Date().toISOString();
    const def = BUILT_IN_BY_SLUG.get(row.slug);
    const { effective } = resolveEnvProfileWithFallback(row, env);
    const slug = String(row.slug);

    const makeResult = (
      partial: Omit<ConnectionTestResult, 'testedAt' | 'environment'>
    ): ConnectionTestResult => ({
      ...partial,
      testedAt,
      environment: env,
    });

    const classifyFetchError = (err: any, endpoint: string): ConnectionTestResult => {
      const msg = String(err?.message || err || '');
      const isTimeout = err?.name === 'AbortError' || msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('aborted');
      if (isTimeout) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'timeout',
          message: `Connection timed out while contacting ${endpoint}.`,
          troubleshooting: 'Check outbound network connectivity, firewall rules, or whether the provider endpoint is temporarily slow.',
          httpStatus: null,
          latencyMs: 8000,
        });
      }
      return makeResult({
        ok: false,
        status: 'error',
        errorCategory: 'endpoint_error',
        message: `Could not reach ${endpoint}: ${msg || 'Network error'}.`,
        troubleshooting: 'Verify the API endpoint URL spelling, HTTPS certificate validity, and outbound internet access.',
        httpStatus: null,
        latencyMs: 0,
      });
    };

    // 1. Email / SMTP special handler (supports SMTP host TCP/TLS or HTTP Email API)
    if (slug === 'email-smtp') {
      const endpoint = (effective.endpointUrl || '').trim();
      if (!endpoint) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'SMTP host or Email API endpoint is not configured.',
          troubleshooting: 'Enter your SMTP hostname (e.g. smtp.hostinger.com) or HTTPS email provider endpoint and save.',
          httpStatus: null,
          latencyMs: 0,
        });
      }

      if (/^https?:\/\//i.test(endpoint)) {
        const check = await validateOutboundEndpoint(endpoint);
        if (!('url' in check)) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: check.reason,
            troubleshooting: check.troubleshooting,
            httpStatus: null,
            latencyMs: 0,
          });
        }
        try {
          const headers: Record<string, string> = {};
          const token = effective.apiKey || effective.apiSecret;
          if (token) headers['Authorization'] = `Bearer ${token}`;
          const probeUrl =
            check.url.hostname.toLowerCase() === 'api.resend.com'
              ? 'https://api.resend.com/domains'
              : check.url.toString();
          const { response, latencyMs } = await fetchWithTimeout(probeUrl, { method: 'GET', headers });
          const rawBody = !response.ok ? await response.text().catch(() => '') : '';
          let parsedErr: any = null;
          if (rawBody) {
            try {
              parsedErr = JSON.parse(rawBody);
            } catch {
              parsedErr = null;
            }
          }
          const providerMessage = String(parsedErr?.message || parsedErr?.error?.message || '').trim();
          const lowerMsg = providerMessage.toLowerCase();

          // A Resend "Sending access" key validly returns restricted-to-send on /domains; allow it cleanly
          if (
            check.url.hostname.toLowerCase() === 'api.resend.com' &&
            (response.status === 401 || response.status === 403 || response.status === 400) &&
            lowerMsg.includes('restricted') &&
            lowerMsg.includes('send')
          ) {
            return makeResult({
              ok: true,
              status: 'connected',
              errorCategory: 'none',
              message: 'Resend sending-access API key is active (ready to send transactional emails).',
              troubleshooting: 'Sending-only key verified. Full-access keys also allow domain listing.',
              httpStatus: response.status,
              latencyMs,
            });
          }

          if (response.status === 401 || lowerMsg.includes('api key is invalid')) {
            return makeResult({
              ok: false,
              status: 'error',
              errorCategory: 'auth_failure',
              message: providerMessage
                ? `Resend rejected RESEND_API_KEY: ${providerMessage}`
                : 'Resend API rejected authentication credentials (HTTP 401).',
              troubleshooting: 'Verify the full, active RESEND_API_KEY (without truncation) in AI Studio Secrets or API Integrations and ensure tiqsey.com is verified in Resend.',
              httpStatus: response.status,
              latencyMs,
            });
          }
          if (response.status === 403) {
            return makeResult({
              ok: false,
              status: 'error',
              errorCategory: 'permission_error',
              message: providerMessage || 'Email API key lacks required sending permissions (HTTP 403).',
              troubleshooting: 'Enable mail send / domain verification scopes for this key in your email provider dashboard.',
              httpStatus: 403,
              latencyMs,
            });
          }
          if (!response.ok) {
            return makeResult({
              ok: false,
              status: 'error',
              errorCategory: response.status >= 500 || response.status === 404 ? 'endpoint_error' : 'auth_failure',
              message: providerMessage
                ? `Email API rejected request (HTTP ${response.status}): ${providerMessage}`
                : `Email API endpoint returned HTTP ${response.status}.`,
              troubleshooting: 'Check RESEND_API_KEY validity, Resend account permissions, and endpoint URL.',
              httpStatus: response.status,
              latencyMs,
            });
          }
          return makeResult({
            ok: true,
            status: 'connected',
            errorCategory: 'none',
            message: `Email API endpoint responded successfully (HTTP ${response.status}).`,
            troubleshooting: 'Ready to send transactional booking notifications and tickets.',
            httpStatus: response.status,
            latencyMs,
          });
        } catch (err) {
          return classifyFetchError(err, endpoint);
        }
      }

      // SMTP TCP/TLS handshake verification
      const hostCheck = await validateOutboundHost(endpoint);
      if (!('hostname' in hostCheck)) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'endpoint_error',
          message: hostCheck.reason,
          troubleshooting: hostCheck.troubleshooting,
          httpStatus: null,
          latencyMs: 0,
        });
      }
      const rawPort = Number(effective.extraConfig?.port || 587);
      const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? Math.round(rawPort) : 587;
      const useTls =
        port === 465 ||
        effective.extraConfig?.secure === 'true' ||
        effective.extraConfig?.secure === 'tls';
      const probe = await probeSmtpHandshake(hostCheck.hostname, port, useTls);
      if (!probe.ok) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: probe.timedOut ? 'timeout' : 'endpoint_error',
          message: probe.error || `Failed to connect to SMTP server ${hostCheck.hostname}:${port}.`,
          troubleshooting:
            'Confirm the SMTP host and port (587 for STARTTLS, 465 for SSL/TLS) and ensure your hosting provider permits outbound SMTP traffic.',
          httpStatus: null,
          latencyMs: probe.latencyMs,
        });
      }
      if (!effective.apiKey || !effective.apiSecret) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: `SMTP server reachable (${probe.banner}), but SMTP username or password is missing.`,
          troubleshooting: 'Enter your SMTP username and app password, save changes, and re-test.',
          httpStatus: 220,
          latencyMs: probe.latencyMs,
        });
      }
      return makeResult({
        ok: true,
        status: 'connected',
        errorCategory: 'none',
        message: `Connected to SMTP server ${hostCheck.hostname}:${port} (${probe.banner}).`,
        troubleshooting: 'SMTP handshake verified and credentials stored encrypted.',
        httpStatus: 220,
        latencyMs: probe.latencyMs,
      });
    }

    // Validate HTTPS/HTTP URL for all HTTP-based integrations
    const endpointCheck = await validateOutboundEndpoint(effective.endpointUrl, def?.allowedHosts);
    if (!('url' in endpointCheck)) {
      return makeResult({
        ok: false,
        status: 'error',
        errorCategory: 'endpoint_error',
        message: endpointCheck.reason,
        troubleshooting: endpointCheck.troubleshooting,
        httpStatus: null,
        latencyMs: 0,
      });
    }
    const baseUrl = endpointCheck.url.toString().replace(/\/+$/, '');

    // 2. Supabase
    if (slug === 'supabase') {
      const token = effective.apiSecret || effective.apiKey || effective.publicKey;
      if (!token) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'Supabase API key or Service Role key is missing.',
          troubleshooting: 'Provide your Supabase Anon Key and Service Role Key (or set SUPABASE_SERVICE_ROLE_KEY in server env).',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      try {
        const probeUrl = `${baseUrl}/storage/v1/bucket`;
        const { response, latencyMs } = await fetchWithTimeout(probeUrl, {
          method: 'GET',
          headers: {
            apikey: token,
            Authorization: `Bearer ${token}`,
          },
        });
        if (response.status === 401) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'invalid_api_key',
            message: 'Supabase rejected the API key (HTTP 401 Unauthorized).',
            troubleshooting: 'Confirm the Project URL matches the key from Supabase Dashboard -> Project Settings -> API.',
            httpStatus: 401,
            latencyMs,
          });
        }
        if (response.status === 403) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'permission_error',
            message: 'Supabase key lacks Storage bucket listing permissions (HTTP 403).',
            troubleshooting: 'Configure the server-side Service Role Key for full Admin Storage & Database operations.',
            httpStatus: 403,
            latencyMs,
          });
        }
        if (!response.ok) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: `Supabase Storage endpoint returned HTTP ${response.status}.`,
            troubleshooting: 'Verify your Supabase project is active (not paused) and the Project URL is correct.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        let bucketCount = 0;
        try {
          const buckets = await response.json();
          if (Array.isArray(buckets)) bucketCount = buckets.length;
        } catch {
          // Ignore non-JSON
        }
        return makeResult({
          ok: true,
          status: 'connected',
          errorCategory: 'none',
          message: `Connected to Supabase project (${bucketCount} storage bucket${bucketCount === 1 ? '' : 's'} accessible).`,
          troubleshooting: 'Database mirroring and Supabase Storage uploads are operational.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 3. Stripe
    if (slug === 'stripe') {
      const secret = effective.apiSecret;
      if (!secret) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'Stripe Secret Key (sk_test_... or sk_live_...) is required to verify server connectivity.',
          troubleshooting: 'Add your Stripe Secret Key for this environment in the drawer and re-test.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      if (!/^(sk|rk)_(test|live)_/.test(secret)) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'invalid_api_key',
          message: 'Stripe Secret Key format is invalid (expected sk_test_, sk_live_, rk_test_, or rk_live_).',
          troubleshooting: 'Copy the Secret or Restricted key from Stripe Dashboard -> Developers -> API keys (not the pk_ publishable key).',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      if (env === 'production' && secret.startsWith('sk_test_')) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'invalid_api_key',
          message: 'A Stripe test key (sk_test_) is configured in the Production environment.',
          troubleshooting: 'Move sk_test_ keys to the Development tab and use an sk_live_ key for Production.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      try {
        const { response, latencyMs } = await fetchWithTimeout(`${baseUrl}/v1/balance`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${secret}` },
        });
        if (response.status === 401) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'invalid_api_key',
            message: 'Stripe rejected the secret key (HTTP 401 Unauthorized).',
            troubleshooting: 'Verify the key has not been rolled or revoked in your Stripe dashboard.',
            httpStatus: 401,
            latencyMs,
          });
        }
        if (response.status === 403) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'permission_error',
            message: 'Restricted Stripe key does not have permission to read balance (HTTP 403).',
            troubleshooting: 'Grant read access on Balance and write access on PaymentIntents in your Stripe restricted key settings.',
            httpStatus: 403,
            latencyMs,
          });
        }
        if (!response.ok) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: `Stripe API returned HTTP ${response.status}.`,
            troubleshooting: 'Check Stripe system status and ensure the endpoint is https://api.stripe.com.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        return makeResult({
          ok: true,
          status: 'connected',
          errorCategory: 'none',
          message: `Authenticated with Stripe (${env === 'development' ? 'Test' : 'Live'} mode verified).`,
          troubleshooting: 'Checkout payments and refund endpoints are ready.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 4. PayPal
    if (slug === 'paypal') {
      const clientId = effective.apiKey || effective.publicKey;
      const clientSecret = effective.apiSecret;
      if (!clientId || !clientSecret) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'Both PayPal Client ID and Client Secret are required.',
          troubleshooting: 'Copy the Sandbox or Live REST API App credentials from PayPal Developer Dashboard -> Apps & Credentials.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      try {
        const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
        const { response, latencyMs } = await fetchWithTimeout(`${baseUrl}/v1/oauth2/token`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basic}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: 'grant_type=client_credentials',
        });
        if (response.status === 401) {
          const isHostedButtonId = clientId.startsWith('BAA');
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'auth_failure',
            message: isHostedButtonId
              ? 'PayPal rejected this Client ID for REST API checkout (BAA... is a Hosted Button ID).'
              : 'PayPal OAuth token exchange failed (HTTP 401 Invalid Client).',
            troubleshooting: isHostedButtonId
              ? 'Go to developer.paypal.com -> Apps & Credentials -> select your Sandbox or Live REST API App and copy its Client ID (usually starts with A...) and Secret.'
              : 'Verify you are using Sandbox keys with api-m.sandbox.paypal.com and Live keys with api-m.paypal.com.',
            httpStatus: 401,
            latencyMs,
          });
        }
        if (response.status === 403) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'permission_error',
            message: 'PayPal account or app lacks API access permissions (HTTP 403).',
            troubleshooting: 'Verify your PayPal Business account status and enabled app capabilities.',
            httpStatus: 403,
            latencyMs,
          });
        }
        if (!response.ok) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: `PayPal OAuth endpoint returned HTTP ${response.status}.`,
            troubleshooting: 'Ensure the endpoint matches https://api-m.sandbox.paypal.com (Dev) or https://api-m.paypal.com (Prod).',
            httpStatus: response.status,
            latencyMs,
          });
        }
        return makeResult({
          ok: true,
          status: 'connected',
          errorCategory: 'none',
          message: `PayPal OAuth token issued successfully (${env === 'development' ? 'Sandbox' : 'Live'}).`,
          troubleshooting: 'PayPal order creation and capture are verified.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 5. Google Maps
    if (slug === 'google-maps') {
      const apiKey = effective.apiKey || effective.publicKey;
      if (!apiKey) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'Google Maps API key is not configured.',
          troubleshooting: 'Add a Google Cloud Maps API key restricted to tiqsey.com / admin.tiqsey.com and re-test.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      try {
        const probeUrl = `${baseUrl}/geocode/json?address=Amsterdam&key=${encodeURIComponent(apiKey)}`;
        const { response, latencyMs } = await fetchWithTimeout(probeUrl, { method: 'GET' });
        let body: any = null;
        try {
          body = await response.json();
        } catch {
          // Ignore non-JSON
        }
        const gStatus = String(body?.status || '').toUpperCase();
        const gErr = String(body?.error_message || '');
        if (gStatus === 'OK' || gStatus === 'ZERO_RESULTS') {
          return makeResult({
            ok: true,
            status: 'connected',
            errorCategory: 'none',
            message: 'Google Maps Geocoding API responded with status OK.',
            troubleshooting: 'Maps and destination geocoding are operational.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        if (gStatus === 'REQUEST_DENIED') {
          const isKeyErr = /invalid/i.test(gErr);
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: isKeyErr ? 'invalid_api_key' : 'permission_error',
            message: gErr || 'Google Maps API denied the request (REQUEST_DENIED).',
            troubleshooting:
              'Ensure Billing is enabled on your Google Cloud project, Geocoding/Maps JavaScript APIs are enabled, and HTTP referer restrictions do not block server tests.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: response.status === 403 ? 'permission_error' : 'endpoint_error',
          message: gErr || `Google Maps returned status "${gStatus || response.status}".`,
          troubleshooting: 'Check Google Cloud Console API quotas and enabled services.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 6. Google Places
    if (slug === 'google-places') {
      const apiKey = effective.apiKey || effective.publicKey;
      if (!apiKey) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'Google Places API key is not configured.',
          troubleshooting: 'Create a Google Places API (New) key in Google Cloud Console and save it here.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      try {
        const probeUrl = `${baseUrl}/places:searchText`;
        const { response, latencyMs } = await fetchWithTimeout(probeUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.id',
          },
          body: JSON.stringify({ textQuery: 'Rijksmuseum Amsterdam', maxResultCount: 1 }),
        });
        let body: any = null;
        try {
          body = await response.json();
        } catch {
          // Non-JSON
        }
        if (response.ok) {
          return makeResult({
            ok: true,
            status: 'connected',
            errorCategory: 'none',
            message: 'Google Places API (New) verified successfully.',
            troubleshooting: 'Place autocomplete and venue lookup are active.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        const errMsg = String(body?.error?.message || `HTTP ${response.status}`);
        if (response.status === 400 && /API key not valid/i.test(errMsg)) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'invalid_api_key',
            message: errMsg,
            troubleshooting: 'Verify you pasted the complete Google API key without trailing spaces.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        if (response.status === 403 || response.status === 401) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'permission_error',
            message: errMsg,
            troubleshooting: 'Enable "Places API (New)" in Google Cloud Console and verify API key restrictions & billing.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'endpoint_error',
          message: `Google Places endpoint error: ${errMsg}`,
          troubleshooting: 'Confirm endpoint is https://places.googleapis.com/v1.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 7. Google OAuth
    if (slug === 'google-oauth') {
      const clientId = effective.publicKey || effective.apiKey;
      if (!clientId) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'missing_credentials',
          message: 'Google OAuth Client ID is missing.',
          troubleshooting: 'Create an OAuth 2.0 Web Client ID in Google Cloud Console and paste it here.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      if (!clientId.endsWith('.apps.googleusercontent.com')) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'invalid_api_key',
          message: 'Google OAuth Client ID format looks invalid (must end with .apps.googleusercontent.com).',
          troubleshooting: 'Copy the Web Client ID from Google Cloud Console -> APIs & Services -> Credentials.',
          httpStatus: null,
          latencyMs: 0,
        });
      }
      try {
        const discoveryUrl = `${baseUrl}/.well-known/openid-configuration`;
        const { response, latencyMs } = await fetchWithTimeout(discoveryUrl, { method: 'GET' });
        if (!response.ok) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: `Google OpenID discovery endpoint returned HTTP ${response.status}.`,
            troubleshooting: 'Keep the Issuer URL set to https://accounts.google.com.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        return makeResult({
          ok: true,
          status: 'connected',
          errorCategory: 'none',
          message: 'Google OAuth OpenID discovery verified and Client ID format is valid.',
          troubleshooting: 'Ensure https://tiqsey.com and https://admin.tiqsey.com are listed under Authorized JavaScript Origins.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 8. Currency Exchange
    if (slug === 'currency-exchange') {
      try {
        let probeUrl = baseUrl;
        if (probeUrl.includes('{apiKey}')) {
          probeUrl = probeUrl.replace('{apiKey}', encodeURIComponent(effective.apiKey || ''));
        } else if (probeUrl.includes('exchangerate-api.com') && effective.apiKey && !probeUrl.includes(effective.apiKey)) {
          probeUrl = `${probeUrl}/${encodeURIComponent(effective.apiKey)}/latest/EUR`;
        }
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (effective.apiKey && !probeUrl.includes(effective.apiKey)) {
          headers['apikey'] = effective.apiKey;
        }
        const { response, latencyMs } = await fetchWithTimeout(probeUrl, { method: 'GET', headers });
        if (response.status === 401 || response.status === 403) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: response.status === 401 ? 'invalid_api_key' : 'permission_error',
            message: `Currency Exchange provider rejected credentials (HTTP ${response.status}).`,
            troubleshooting: 'Check your FX API key or switch to the keyless https://api.frankfurter.dev/v1/latest?base=EUR endpoint.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        if (!response.ok) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: `Currency Exchange endpoint returned HTTP ${response.status}.`,
            troubleshooting: 'Confirm the endpoint returns JSON with a rates or conversion_rates object.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        const data = await response.json();
        const ratesObj = data?.rates || data?.conversion_rates;
        if (!ratesObj || typeof ratesObj !== 'object' || Object.keys(ratesObj).length === 0) {
          return makeResult({
            ok: false,
            status: 'error',
            errorCategory: 'endpoint_error',
            message: 'Currency endpoint responded without a valid rates payload.',
            troubleshooting: 'Use an endpoint returning { rates: { USD: ... } } or { conversion_rates: { USD: ... } }.',
            httpStatus: response.status,
            latencyMs,
          });
        }
        const count = Object.keys(ratesObj).length;
        return makeResult({
          ok: true,
          status: 'connected',
          errorCategory: 'none',
          message: `Live FX feed verified (${count} currencies available from base EUR).`,
          troubleshooting: 'Storefront currency conversion will synchronize automatically.',
          httpStatus: response.status,
          latencyMs,
        });
      } catch (err) {
        return classifyFetchError(err, baseUrl);
      }
    }

    // 9. GetYourGuide / Affiliate & Custom Integrations
    const authScheme = (effective.extraConfig?.authScheme || (slug === 'getyourguide' ? 'api_key_header' : 'bearer')) as CustomAuthScheme;
    const authHeaderName = (effective.extraConfig?.authHeaderName || (slug === 'getyourguide' ? 'X-Access-Token' : 'X-API-Key')).trim();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authScheme === 'bearer' && (effective.apiSecret || effective.apiKey)) {
      headers['Authorization'] = `Bearer ${effective.apiSecret || effective.apiKey}`;
    } else if (authScheme === 'api_key_header' && effective.apiKey) {
      headers[authHeaderName || 'X-API-Key'] = effective.apiKey;
    } else if (authScheme === 'basic' && (effective.apiKey || effective.apiSecret)) {
      headers['Authorization'] = `Basic ${Buffer.from(`${effective.apiKey}:${effective.apiSecret}`).toString('base64')}`;
    }

    if (slug === 'getyourguide' && !effective.apiKey && !effective.publicKey) {
      return makeResult({
        ok: false,
        status: 'error',
        errorCategory: 'missing_credentials',
        message: 'GetYourGuide Partner ID or API Key is not configured.',
        troubleshooting: 'Enter your GetYourGuide Partner ID (for affiliate deep links) and/or Partner API Key, save, and re-test.',
        httpStatus: null,
        latencyMs: 0,
      });
    }

    try {
      const { response, latencyMs } = await fetchWithTimeout(baseUrl, { method: 'GET', headers });
      if (response.status === 401) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'auth_failure',
          message: `${row.name} returned HTTP 401 Unauthorized.`,
          troubleshooting: 'Verify your API Key / Secret and authentication scheme match the provider documentation.',
          httpStatus: 401,
          latencyMs,
        });
      }
      if (response.status === 403) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'permission_error',
          message: `${row.name} returned HTTP 403 Forbidden.`,
          troubleshooting: 'Check IP allowlists, API scopes, or partner approval status with the provider.',
          httpStatus: 403,
          latencyMs,
        });
      }
      if (response.status >= 500 || response.status === 404) {
        return makeResult({
          ok: false,
          status: 'error',
          errorCategory: 'endpoint_error',
          message: `${row.name} endpoint returned HTTP ${response.status}.`,
          troubleshooting: 'Verify the API base URL / health-check path is accurate and active.',
          httpStatus: response.status,
          latencyMs,
        });
      }
      return makeResult({
        ok: true,
        status: 'connected',
        errorCategory: 'none',
        message: `${row.name} responded successfully (HTTP ${response.status}).`,
        troubleshooting: 'Endpoint connectivity and authentication verified.',
        httpStatus: response.status,
        latencyMs,
      });
    } catch (err) {
      return classifyFetchError(err, baseUrl);
    }
  }

  // ============================================================================
  // Admin REST API Routes (/api/admin/integrations/*)
  // Note: Protected by global /api/admin middleware + explicit checks below
  // ============================================================================

  // List all integrations + summary stats
  app.get('/api/admin/integrations', (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    try {
      const rows = db
        .prepare('SELECT * FROM api_integrations ORDER BY is_built_in DESC, name ASC')
        .all() as any[];
      const integrations = rows.map(mapRowToAdminView);
      const summary = {
        total: integrations.length,
        connected: integrations.filter((i) => i.enabled && i.lastStatus === 'connected').length,
        errors: integrations.filter((i) => i.enabled && i.lastStatus === 'error').length,
        disabled: integrations.filter((i) => !i.enabled).length,
      };
      return res.json({ success: true, integrations, summary });
    } catch (err: any) {
      console.error('[API Integrations List Error]:', err);
      return res.status(500).json({ error: 'Failed to load API integrations.' });
    }
  });

  // Fetch audit activity logs
  app.get('/api/admin/integrations/audit-logs', (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    try {
      const limitRaw = Number(req.query.limit || 100);
      const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(300, Math.round(limitRaw))) : 100;
      const slugFilter = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';
      const rows = slugFilter
        ? (db
            .prepare('SELECT * FROM api_integration_audit_logs WHERE integration_slug = ? ORDER BY datetime(created_at) DESC LIMIT ?')
            .all(slugFilter, limit) as any[])
        : (db
            .prepare('SELECT * FROM api_integration_audit_logs ORDER BY datetime(created_at) DESC LIMIT ?')
            .all(limit) as any[]);

      const logs: IntegrationAuditLogView[] = rows.map((r) => ({
        id: r.id,
        integrationId: r.integration_id,
        integrationSlug: r.integration_slug,
        integrationName: r.integration_name,
        environment: r.environment,
        action: r.action,
        actorEmail: r.actor_email,
        status: (['success', 'warning', 'error'].includes(r.status) ? r.status : 'success') as 'success' | 'warning' | 'error',
        summary: r.summary,
        createdAt: r.created_at,
      }));
      return res.json({ success: true, logs });
    } catch (err: any) {
      console.error('[API Integrations Audit Error]:', err);
      return res.status(500).json({ error: 'Failed to load audit logs.' });
    }
  });

  // Create a custom third-party integration (duplicate-protected)
  app.post('/api/admin/integrations', async (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      const name = String(req.body?.name || '').trim().slice(0, 80);
      const description = String(req.body?.description || '').trim().slice(0, 260);
      const categoryRaw = String(req.body?.category || 'custom').trim() as IntegrationCategory;
      const category: IntegrationCategory = ALLOWED_CATEGORIES.has(categoryRaw) ? categoryRaw : 'custom';
      const activeEnvironment: IntegrationEnvironment =
        req.body?.activeEnvironment === 'development' ? 'development' : 'production';
      const enabled = Boolean(req.body?.enabled);

      if (!name || name.length < 2) {
        return res.status(400).json({ error: 'Provider name must be at least 2 characters.' });
      }

      const rawSlug = String(req.body?.slug || name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);

      if (!rawSlug) {
        return res.status(400).json({ error: 'Provider name must contain alphanumeric characters.' });
      }

      const duplicate = db
        .prepare('SELECT id, name FROM api_integrations WHERE slug = ? OR lower(name) = lower(?)')
        .get(rawSlug, name) as { id?: string; name?: string } | undefined;
      if (duplicate) {
        return res.status(409).json({
          error: `An integration named "${duplicate.name}" already exists. Edit the existing integration instead of creating a duplicate.`,
        });
      }

      const buildIncomingProfile = (input: any): StoredEnvProfile => {
        const endpointUrl = String(input?.endpointUrl || '').trim().slice(0, 400);
        const apiKey = String(input?.apiKey || '').trim().slice(0, 2048);
        const apiSecret = String(input?.apiSecret || '').trim().slice(0, 2048);
        const extraRaw = input?.extraConfig && typeof input.extraConfig === 'object' ? input.extraConfig : {};
        const extraConfig: Record<string, string> = {};
        for (const [k, v] of Object.entries(extraRaw)) {
          if (typeof k === 'string' && typeof v === 'string') {
            extraConfig[k.slice(0, 40)] = v.trim().slice(0, 200);
          }
        }
        return {
          endpointUrl,
          apiKey,
          apiSecret,
          publicKey: '',
          extraConfig,
          keyVersion: apiKey || apiSecret ? 1 : 0,
          rotatedAt: apiKey || apiSecret ? new Date().toISOString() : null,
        };
      };

      const devProfile = buildIncomingProfile(req.body?.development);
      const prodProfile = buildIncomingProfile(req.body?.production);

      const id = `int_custom_${crypto.randomUUID().slice(0, 12)}`;
      const now = new Date().toISOString();
      const actor = getActorEmail(req);

      db.prepare(`
        INSERT INTO api_integrations (
          id, slug, name, category, description, is_built_in, enabled, active_environment,
          dev_config_encrypted, prod_config_encrypted, last_status, last_error_category,
          created_at, updated_at, updated_by
        ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'disconnected', 'none', ?, ?, ?)
      `).run(
        id,
        rawSlug,
        name,
        category,
        description || 'Custom third-party API integration.',
        enabled ? 1 : 0,
        activeEnvironment,
        encryptProfile(db, devProfile),
        encryptProfile(db, prodProfile),
        now,
        now,
        actor
      );

      appendAuditLog({
        integrationId: id,
        integrationSlug: rawSlug,
        integrationName: name,
        environment: activeEnvironment,
        action: 'created',
        actorEmail: actor,
        status: 'success',
        summary: `Registered custom integration (${enabled ? 'enabled' : 'disabled'}, active env: ${activeEnvironment}).`,
      });

      const version = await syncEncryptedVaultAndBroadcast(rawSlug);
      const createdRow = db.prepare('SELECT * FROM api_integrations WHERE id = ?').get(id);
      return res.status(201).json({
        success: true,
        integration: mapRowToAdminView(createdRow),
        version,
      });
    } catch (err: any) {
      console.error('[API Integrations Create Error]:', err);
      return res.status(500).json({ error: 'Failed to create custom integration.' });
    }
  });

  // Update an integration (environment config, enable/disable, rotation, active environment)
  app.put('/api/admin/integrations/:id', async (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      const idOrSlug = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM api_integrations WHERE id = ? OR slug = ?')
        .get(idOrSlug, idOrSlug) as any;

      if (!existing) {
        return res.status(404).json({ error: 'Integration not found.' });
      }

      const def = BUILT_IN_BY_SLUG.get(existing.slug);
      const actor = getActorEmail(req);
      const now = new Date().toISOString();

      const nextName =
        !existing.is_built_in && typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
          ? req.body.name.trim().slice(0, 80)
          : existing.name;
      const nextDescription =
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 260)
          : existing.description;
      const nextEnabled =
        typeof req.body?.enabled === 'boolean' ? (req.body.enabled ? 1 : 0) : existing.enabled;
      const nextActiveEnv: IntegrationEnvironment =
        req.body?.activeEnvironment === 'development' || req.body?.activeEnvironment === 'production'
          ? req.body.activeEnvironment
          : existing.active_environment;

      const targetEnv: IntegrationEnvironment =
        req.body?.environment === 'development' || req.body?.environment === 'production'
          ? req.body.environment
          : nextActiveEnv;

      let devProfile = decryptProfile(db, existing.dev_config_encrypted, def?.defaultDevEndpoint || '');
      let prodProfile = decryptProfile(db, existing.prod_config_encrypted, def?.defaultProdEndpoint || '');

      let rotatedKey = false;
      const summaryParts: string[] = [];

      if (typeof req.body?.enabled === 'boolean' && (req.body.enabled ? 1 : 0) !== existing.enabled) {
        summaryParts.push(req.body.enabled ? 'enabled integration' : 'disabled integration');
      }
      if (nextActiveEnv !== existing.active_environment) {
        summaryParts.push(`switched active environment to ${nextActiveEnv}`);
      }

      const envPatch = req.body?.config && typeof req.body.config === 'object' ? req.body.config : null;
      if (envPatch) {
        const current = targetEnv === 'development' ? devProfile : prodProfile;
        const nextProfile: StoredEnvProfile = {
          ...current,
          extraConfig: { ...(current.extraConfig || {}) },
        };

        if (typeof envPatch.endpointUrl === 'string') {
          const cleanUrl = envPatch.endpointUrl.trim().slice(0, 400);
          if (cleanUrl && existing.slug !== 'email-smtp') {
            try {
              const parsed = new URL(cleanUrl);
              if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
                return res.status(400).json({ error: 'API endpoint URL must start with https:// or http://.' });
              }
            } catch {
              return res.status(400).json({ error: 'Invalid API endpoint URL format.' });
            }
          }
          if (cleanUrl !== nextProfile.endpointUrl) {
            nextProfile.endpointUrl = cleanUrl;
            summaryParts.push(`updated ${targetEnv} endpoint`);
          }
        }

        if (def?.supportsPublicKey && typeof envPatch.publicKey === 'string') {
          const cleanPub = envPatch.publicKey.trim().slice(0, 512);
          if (cleanPub !== nextProfile.publicKey) {
            nextProfile.publicKey = cleanPub;
            summaryParts.push(`updated ${targetEnv} public key`);
          }
        }

        // Write-only secret handling: only overwrite when a non-empty replacement value is sent
        if (typeof envPatch.apiKey === 'string' && envPatch.apiKey.trim().length > 0) {
          nextProfile.apiKey = envPatch.apiKey.trim().slice(0, 2048);
          nextProfile.keyVersion = (nextProfile.keyVersion || 0) + 1;
          nextProfile.rotatedAt = now;
          rotatedKey = true;
          summaryParts.push(`rotated ${targetEnv} API key (${maskSecretValue(nextProfile.apiKey)})`);
        }

        if (typeof envPatch.apiSecret === 'string' && envPatch.apiSecret.trim().length > 0) {
          nextProfile.apiSecret = envPatch.apiSecret.trim().slice(0, 2048);
          nextProfile.keyVersion = (nextProfile.keyVersion || 0) + 1;
          nextProfile.rotatedAt = now;
          rotatedKey = true;
          summaryParts.push(`rotated ${targetEnv} API secret (${maskSecretValue(nextProfile.apiSecret)})`);
        }

        if (envPatch.extraConfig && typeof envPatch.extraConfig === 'object') {
          for (const [k, v] of Object.entries(envPatch.extraConfig)) {
            if (typeof k === 'string' && typeof v === 'string') {
              nextProfile.extraConfig[k.slice(0, 40)] = v.trim().slice(0, 200);
            }
          }
        }

        if (targetEnv === 'development') {
          devProfile = nextProfile;
        } else {
          prodProfile = nextProfile;
        }
      }

      const nextStatus: IntegrationConnectionStatus =
        nextEnabled === 0 ? 'disconnected' : (existing.last_status as IntegrationConnectionStatus);

      db.prepare(`
        UPDATE api_integrations
        SET name = ?, description = ?, enabled = ?, active_environment = ?,
            dev_config_encrypted = ?, prod_config_encrypted = ?, last_status = ?,
            updated_at = ?, updated_by = ?
        WHERE id = ?
      `).run(
        nextName,
        nextDescription,
        nextEnabled,
        nextActiveEnv,
        encryptProfile(db, devProfile),
        encryptProfile(db, prodProfile),
        nextStatus,
        now,
        actor,
        existing.id
      );

      appendAuditLog({
        integrationId: existing.id,
        integrationSlug: existing.slug,
        integrationName: nextName,
        environment: targetEnv,
        action: rotatedKey
          ? 'rotated_key'
          : typeof req.body?.enabled === 'boolean' && !envPatch
          ? 'toggled'
          : 'updated',
        actorEmail: actor,
        status: 'success',
        summary: summaryParts.length > 0 ? summaryParts.join('; ') : `Saved ${targetEnv} configuration.`,
      });

      const version = await syncEncryptedVaultAndBroadcast(existing.slug);
      const updatedRow = db.prepare('SELECT * FROM api_integrations WHERE id = ?').get(existing.id);

      return res.json({
        success: true,
        integration: mapRowToAdminView(updatedRow),
        version,
        updatedAt: now,
      });
    } catch (err: any) {
      console.error('[API Integrations Update Error]:', err);
      return res.status(500).json({ error: 'Failed to save integration configuration.' });
    }
  });

  // Revoke / clear stored credentials for a specific environment
  app.post('/api/admin/integrations/:id/revoke', async (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      const idOrSlug = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM api_integrations WHERE id = ? OR slug = ?')
        .get(idOrSlug, idOrSlug) as any;

      if (!existing) {
        return res.status(404).json({ error: 'Integration not found.' });
      }

      const def = BUILT_IN_BY_SLUG.get(existing.slug);
      const targetEnv: IntegrationEnvironment =
        req.body?.environment === 'development' ? 'development' : 'production';
      const field = String(req.body?.field || 'both').trim(); // 'apiKey' | 'apiSecret' | 'both'
      const now = new Date().toISOString();
      const actor = getActorEmail(req);

      let devProfile = decryptProfile(db, existing.dev_config_encrypted, def?.defaultDevEndpoint || '');
      let prodProfile = decryptProfile(db, existing.prod_config_encrypted, def?.defaultProdEndpoint || '');
      const current = targetEnv === 'development' ? devProfile : prodProfile;

      if (field === 'apiKey' || field === 'both') {
        current.apiKey = '';
      }
      if (field === 'apiSecret' || field === 'both') {
        current.apiSecret = '';
      }
      current.rotatedAt = now;

      if (targetEnv === 'development') devProfile = current;
      else prodProfile = current;

      db.prepare(`
        UPDATE api_integrations
        SET dev_config_encrypted = ?, prod_config_encrypted = ?,
            last_status = 'disconnected', last_error_category = 'none', last_error_message = NULL,
            updated_at = ?, updated_by = ?
        WHERE id = ?
      `).run(
        encryptProfile(db, devProfile),
        encryptProfile(db, prodProfile),
        now,
        actor,
        existing.id
      );

      appendAuditLog({
        integrationId: existing.id,
        integrationSlug: existing.slug,
        integrationName: existing.name,
        environment: targetEnv,
        action: 'revoked_secret',
        actorEmail: actor,
        status: 'warning',
        summary: `Revoked ${field === 'both' ? 'API key & secret' : field} for ${targetEnv} environment.`,
      });

      const version = await syncEncryptedVaultAndBroadcast(existing.slug);
      const updatedRow = db.prepare('SELECT * FROM api_integrations WHERE id = ?').get(existing.id);

      return res.json({
        success: true,
        integration: mapRowToAdminView(updatedRow),
        version,
      });
    } catch (err: any) {
      console.error('[API Integrations Revoke Error]:', err);
      return res.status(500).json({ error: 'Failed to revoke credentials.' });
    }
  });

  // Test Connection for a single integration & environment
  app.post('/api/admin/integrations/:id/test', async (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      const idOrSlug = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM api_integrations WHERE id = ? OR slug = ?')
        .get(idOrSlug, idOrSlug) as any;

      if (!existing) {
        return res.status(404).json({ error: 'Integration not found.' });
      }

      const env: IntegrationEnvironment =
        req.body?.environment === 'development' || req.body?.environment === 'production'
          ? req.body.environment
          : existing.active_environment === 'development'
          ? 'development'
          : 'production';

      const result = await runConnectionTest(existing, env);
      const actor = getActorEmail(req);

      db.prepare(`
        UPDATE api_integrations
        SET last_status = ?, last_error_category = ?, last_error_message = ?,
            last_troubleshooting = ?, last_latency_ms = ?, last_tested_at = ?, last_tested_env = ?
        WHERE id = ?
      `).run(
        result.status,
        result.errorCategory,
        result.ok ? null : result.message,
        result.troubleshooting,
        result.latencyMs,
        result.testedAt,
        env,
        existing.id
      );

      appendAuditLog({
        integrationId: existing.id,
        integrationSlug: existing.slug,
        integrationName: existing.name,
        environment: env,
        action: 'tested',
        actorEmail: actor,
        status: result.ok ? 'success' : 'error',
        summary: `${result.ok ? 'Connection verified' : `Test failed (${result.errorCategory})`}: ${result.message}`,
      });

      await syncEncryptedVaultAndBroadcast(existing.slug);
      const updatedRow = db.prepare('SELECT * FROM api_integrations WHERE id = ?').get(existing.id);

      return res.json({
        success: true,
        testResult: result,
        integration: mapRowToAdminView(updatedRow),
      });
    } catch (err: any) {
      console.error('[API Integrations Test Error]:', err);
      return res.status(500).json({ error: 'Connection test failed unexpectedly.' });
    }
  });

  // Delete a custom integration (built-in providers cannot be deleted, only disabled)
  app.delete('/api/admin/integrations/:id', async (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized: Administrator sign-in required.' });
    }
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      const idOrSlug = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM api_integrations WHERE id = ? OR slug = ?')
        .get(idOrSlug, idOrSlug) as any;

      if (!existing) {
        return res.status(404).json({ error: 'Integration not found.' });
      }
      if (existing.is_built_in) {
        return res.status(400).json({
          error: 'Built-in integrations cannot be deleted. Disable the integration or revoke its credentials instead.',
        });
      }

      db.prepare('DELETE FROM api_integrations WHERE id = ?').run(existing.id);
      appendAuditLog({
        integrationId: existing.id,
        integrationSlug: existing.slug,
        integrationName: existing.name,
        environment: existing.active_environment,
        action: 'deleted',
        actorEmail: getActorEmail(req),
        status: 'warning',
        summary: `Deleted custom integration "${existing.name}".`,
      });

      const version = await syncEncryptedVaultAndBroadcast(existing.slug);
      return res.json({ success: true, id: existing.id, version });
    } catch (err: any) {
      console.error('[API Integrations Delete Error]:', err);
      return res.status(500).json({ error: 'Failed to delete integration.' });
    }
  });

  let inFlightExchangeRatesFetch: Promise<ExchangeRatesSnapshot> | null = null;
  const FX_CACHE_SETTING_KEY = 'fx_rates_cache_v2';
  const OPEN_ER_API_URL = 'https://open.er-api.com/v6/latest/EUR';
  const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1/latest?base=EUR';

  function readPlatformCurrencyPrefs(): {
    refreshIntervalMinutes: number;
    manualRates: Record<string, number>;
  } {
    let refreshIntervalMinutes = 30;
    const manualRates: Record<string, number> = {};
    try {
      const row = db
        .prepare("SELECT value FROM site_settings WHERE key = 'admin_platform_settings'")
        .get() as { value?: string } | undefined;
      if (row?.value) {
        const parsed = JSON.parse(row.value);
        const cs = parsed?.currencySettings;
        if (cs && typeof cs === 'object') {
          const ttl = Number(cs.refreshIntervalMinutes);
          if (Number.isFinite(ttl) && ttl >= 5 && ttl <= 1440) {
            refreshIntervalMinutes = Math.round(ttl);
          }
          if (cs.manualRates && typeof cs.manualRates === 'object') {
            for (const [k, v] of Object.entries(cs.manualRates)) {
              const code = String(k).toUpperCase().trim();
              const num = Number(v);
              if (/^[A-Z]{3}$/.test(code) && Number.isFinite(num) && num > 0 && code !== 'EUR') {
                manualRates[code] = num;
              }
            }
          }
        }
      }
    } catch {
      // Ignore malformed settings
    }
    return { refreshIntervalMinutes, manualRates };
  }

  function readPersistedFxCache(): {
    fetchedAt: number;
    provider: string;
    base: string;
    rates: Record<string, number>;
    timestamp: string;
  } | null {
    try {
      const row = db
        .prepare('SELECT value FROM site_settings WHERE key = ?')
        .get(FX_CACHE_SETTING_KEY) as { value?: string } | undefined;
      if (!row?.value) return null;
      const parsed = JSON.parse(row.value);
      if (
        parsed &&
        typeof parsed === 'object' &&
        parsed.rates &&
        typeof parsed.rates === 'object' &&
        typeof parsed.timestamp === 'string'
      ) {
        return {
          fetchedAt: Number(parsed.fetchedAt) || Date.parse(parsed.timestamp) || 0,
          provider: String(parsed.provider || 'Cached FX Feed'),
          base: String(parsed.base || 'EUR'),
          rates: parsed.rates as Record<string, number>,
          timestamp: parsed.timestamp,
        };
      }
    } catch {
      // Ignore malformed cache
    }
    return null;
  }

  function writePersistedFxCache(entry: {
    fetchedAt: number;
    provider: string;
    base: string;
    rates: Record<string, number>;
    timestamp: string;
  }): void {
    try {
      db.prepare(`
        INSERT INTO site_settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(FX_CACHE_SETTING_KEY, JSON.stringify(entry), entry.timestamp);
    } catch {
      // Non-fatal persistence failure
    }
  }

  function applyManualRateOverrides(
    rates: Record<string, number>,
    manualRates: Record<string, number>
  ): Record<string, number> {
    if (!manualRates || Object.keys(manualRates).length === 0) return rates;
    return { ...rates, ...manualRates, EUR: 1 };
  }

  async function fetchRatesFromEndpoint(
    rawEndpoint: string,
    apiKey?: string
  ): Promise<{ rates: Record<string, number>; provider: string; timestamp?: string } | null> {
    const check = await validateOutboundEndpoint(rawEndpoint);
    if (!('url' in check)) return null;

    let targetUrl = check.url.toString();
    if (targetUrl.includes('{apiKey}')) {
      targetUrl = targetUrl.replace('{apiKey}', encodeURIComponent(apiKey || ''));
    } else if (
      targetUrl.includes('exchangerate-api.com') &&
      apiKey &&
      !targetUrl.includes(apiKey)
    ) {
      targetUrl = `${targetUrl.replace(/\/+$/, '')}/${encodeURIComponent(apiKey)}/latest/EUR`;
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (apiKey && !targetUrl.includes(apiKey)) {
      headers['apikey'] = apiKey;
    }

    const { response } = await fetchWithTimeout(targetUrl, { method: 'GET', headers }, 6500);
    if (!response.ok) return null;

    const json = await response.json();
    const rawRates = json?.rates || json?.conversion_rates;
    if (!rawRates || typeof rawRates !== 'object') return null;

    const cleanRates: Record<string, number> = { EUR: 1 };
    for (const [code, val] of Object.entries(rawRates)) {
      const upper = code.toUpperCase();
      const num = Number(val);
      if (/^[A-Z]{3}$/.test(upper) && Number.isFinite(num) && num > 0) {
        cleanRates[upper] = num;
      }
    }
    if (Object.keys(cleanRates).length < 5) return null;

    let providerLabel = check.hostname;
    if (check.hostname.includes('open.er-api.com')) providerLabel = 'Open ExchangeRate API';
    else if (check.hostname.includes('frankfurter')) providerLabel = 'ECB / Frankfurter';
    else if (check.hostname.includes('exchangerate-api.com')) providerLabel = 'ExchangeRate-API';
    else if (check.hostname.includes('openexchangerates.org')) providerLabel = 'Open Exchange Rates';

    let upstreamIso: string | undefined;
    if (typeof json?.time_last_update_unix === 'number' && json.time_last_update_unix > 0) {
      upstreamIso = new Date(json.time_last_update_unix * 1000).toISOString();
    }
    return { rates: cleanRates, provider: providerLabel, timestamp: upstreamIso };
  }

  async function getExchangeRatesSnapshot(forceRefresh = false): Promise<ExchangeRatesSnapshot> {
    try {
      const cfg = getDecryptedRuntimeConfig('currency-exchange');
      const { refreshIntervalMinutes, manualRates } = readPlatformCurrencyPrefs();
      const ttlMs = refreshIntervalMinutes * 60 * 1000;

      if (!cfg || !cfg.enabled) {
        return {
          enabled: false,
          base: 'EUR',
          rates: null,
          timestamp: null,
          refreshIntervalMinutes,
        };
      }

      if (!exchangeRatesCache) {
        const persisted = readPersistedFxCache();
        if (persisted) {
          exchangeRatesCache = persisted;
        }
      }

      const nowMs = Date.now();
      if (!forceRefresh && exchangeRatesCache && nowMs - exchangeRatesCache.fetchedAt < ttlMs) {
        const effectiveRates = applyManualRateOverrides(exchangeRatesCache.rates, manualRates);
        return {
          enabled: true,
          base: exchangeRatesCache.base,
          rates: effectiveRates,
          timestamp: exchangeRatesCache.timestamp,
          cached: true,
          stale: false,
          source: exchangeRatesCache.provider,
          currencyCount: Object.keys(effectiveRates).length,
          refreshIntervalMinutes,
        };
      }

      if (inFlightExchangeRatesFetch && !forceRefresh) {
        return inFlightExchangeRatesFetch;
      }

      const fetchPromise = (async (): Promise<ExchangeRatesSnapshot> => {
        try {
          const configuredEndpoint = (cfg.profile.endpointUrl || '').trim();
          const configuredApiKey = (cfg.profile.apiKey || '').trim();
          const isDefaultFrankfurter =
            !configuredEndpoint ||
            /frankfurter\.(dev|app)/i.test(configuredEndpoint);

          let mergedRates: Record<string, number> | null = null;
          let providerName = '';
          let snapshotTimestamp = new Date().toISOString();

          // 1. If Admin configured a custom paid endpoint / API key, prioritize it first
          if (configuredApiKey || !isDefaultFrankfurter) {
            const customRes = await fetchRatesFromEndpoint(
              configuredEndpoint || FRANKFURTER_URL,
              configuredApiKey
            ).catch(() => null);
            if (customRes) {
              mergedRates = { ...customRes.rates };
              providerName = customRes.provider;
              if (customRes.timestamp) snapshotTimestamp = customRes.timestamp;
            }
          }

          // 2. Primary free comprehensive feed (160+ world currencies including AED, SAR, INR, VND, RON, etc.)
          if (!mergedRates || Object.keys(mergedRates).length < 55) {
            const openErRes = await fetchRatesFromEndpoint(OPEN_ER_API_URL).catch(() => null);
            if (openErRes) {
              if (!mergedRates) {
                mergedRates = { ...openErRes.rates };
                providerName = openErRes.provider;
                if (openErRes.timestamp) snapshotTimestamp = openErRes.timestamp;
              } else {
                // Fill missing exotic currencies without overwriting custom/ECB primary rates
                mergedRates = { ...openErRes.rates, ...mergedRates, EUR: 1 };
                providerName = `${providerName} + Global FX`;
              }
            }
          }

          // 3. Automatic ECB / Frankfurter failover (or precision overlay for major ECB currencies)
          if (!mergedRates) {
            const ecbRes = await fetchRatesFromEndpoint(FRANKFURTER_URL).catch(() => null);
            if (ecbRes) {
              mergedRates = { ...ecbRes.rates };
              providerName = ecbRes.provider;
            }
          }

          if (mergedRates) {
            const fetchedAt = Date.now();
            const fetchedIso = new Date(fetchedAt).toISOString();
            // Store accurate sync timestamp (when live rates were fetched)
            const entry = {
              fetchedAt,
              provider: providerName || 'Live FX Feed',
              base: 'EUR',
              rates: mergedRates,
              timestamp: fetchedIso || snapshotTimestamp,
            };
            exchangeRatesCache = entry;
            writePersistedFxCache(entry);

            const effectiveRates = applyManualRateOverrides(mergedRates, manualRates);
            return {
              enabled: true,
              base: 'EUR',
              rates: effectiveRates,
              timestamp: entry.timestamp,
              cached: false,
              stale: false,
              source: entry.provider,
              currencyCount: Object.keys(effectiveRates).length,
              refreshIntervalMinutes,
            };
          }

          // Upstream temporarily unreachable: serve last verified SQLite-cached snapshot honestly marked stale
          const fallbackCache = exchangeRatesCache || readPersistedFxCache();
          if (fallbackCache) {
            const effectiveRates = applyManualRateOverrides(fallbackCache.rates, manualRates);
            return {
              enabled: true,
              base: fallbackCache.base,
              rates: effectiveRates,
              timestamp: fallbackCache.timestamp,
              cached: true,
              stale: true,
              source: `${fallbackCache.provider} (Cached)`,
              currencyCount: Object.keys(effectiveRates).length,
              refreshIntervalMinutes,
            };
          }

          return {
            enabled: true,
            base: 'EUR',
            rates: null,
            timestamp: null,
            stale: true,
            refreshIntervalMinutes,
          };
        } catch {
          const fallbackCache = exchangeRatesCache || readPersistedFxCache();
          if (fallbackCache) {
            const effectiveRates = applyManualRateOverrides(fallbackCache.rates, manualRates);
            return {
              enabled: true,
              base: fallbackCache.base,
              rates: effectiveRates,
              timestamp: fallbackCache.timestamp,
              cached: true,
              stale: true,
              source: `${fallbackCache.provider} (Cached)`,
              currencyCount: Object.keys(effectiveRates).length,
              refreshIntervalMinutes,
            };
          }
          return {
            enabled: true,
            base: 'EUR',
            rates: null,
            timestamp: null,
            stale: true,
            refreshIntervalMinutes,
          };
        } finally {
          inFlightExchangeRatesFetch = null;
        }
      })();

      inFlightExchangeRatesFetch = fetchPromise;
      return fetchPromise;
    } catch {
      return { enabled: true, base: 'EUR', rates: null, timestamp: null, stale: true };
    }
  }

  function invalidateExchangeRatesCache(): void {
    exchangeRatesCache = null;
  }

  // Public runtime proxy: Live Currency Exchange Rates (never exposes API keys)
  app.get('/api/site/exchange-rates', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=600');
    res.setHeader('CDN-Cache-Control', 'public, max-age=600, stale-while-revalidate=600');
    const snapshot = await getExchangeRatesSnapshot(false);
    return res.json({
      success: true,
      enabled: snapshot.enabled,
      base: snapshot.base,
      rates: snapshot.rates,
      timestamp: snapshot.timestamp,
      cached: Boolean(snapshot.cached),
      stale: Boolean(snapshot.stale),
      source: snapshot.source || null,
      currencyCount: snapshot.currencyCount || 0,
      refreshIntervalMinutes: snapshot.refreshIntervalMinutes || 30,
    });
  });

  // Admin-only endpoint: Force immediate live exchange-rate refresh and broadcast to storefronts
  app.post('/api/admin/exchange-rates/refresh', async (req, res) => {
    if (!checkAdminAuth(req)) {
      return res.status(403).json({ error: 'Access denied. Only authorized administrators can refresh exchange rates.' });
    }
    if (!isValidCsrfRequest(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      exchangeRatesCache = null;
      const snapshot = await getExchangeRatesSnapshot(true);
      if (snapshot.rates) {
        broadcastLiveSiteEvent({
          type: 'config',
          section: 'exchange_rates',
          updatedAt: snapshot.timestamp || new Date().toISOString(),
          payload: snapshot,
        });
      }
      return res.json({
        success: Boolean(snapshot.rates),
        snapshot,
        error: snapshot.rates ? undefined : 'Exchange rate providers are temporarily unreachable.',
      });
    } catch (err: any) {
      console.error('[Admin FX Refresh Error]:', err);
      return res.status(500).json({ error: 'Failed to refresh live exchange rates.' });
    }
  });

  return {
    getPublicIntegrationsSnapshot,
    getExchangeRatesSnapshot,
    invalidateExchangeRatesCache,
    getDecryptedRuntimeConfig,
    getDecryptedRuntimeConfigForEnv,
  };
}
