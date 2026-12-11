import crypto from 'crypto';
import type { ApiIntegrationsRuntimeService } from './apiIntegrations';

export type PayPalMode = 'sandbox' | 'live';

const SANDBOX_BASE_URL = 'https://api-m.sandbox.paypal.com';
const LIVE_BASE_URL = 'https://api-m.paypal.com';
const ALLOWED_PAYPAL_BASE_URLS = new Set<string>([SANDBOX_BASE_URL, LIVE_BASE_URL]);
const PAYPAL_ORDER_ID_REGEX = /^[A-Z0-9-]{8,40}$/i;
const PAYPAL_CAPTURE_ID_REGEX = /^[A-Z0-9-]{8,45}$/i;

export interface PayPalPublicConfig {
  configured: boolean;
  enabled: boolean;
  clientId: string | null;
  mode: PayPalMode;
  currency: 'EUR';
  source: 'admin_vault' | 'env' | 'none';
}

interface ResolvedPayPalCredentials {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  mode: PayPalMode;
  baseUrl: string;
  source: 'admin_vault' | 'env' | 'none';
}

interface CachedAccessToken {
  token: string;
  expiresAtMs: number;
  cacheKey: string;
}

interface PendingPayPalOrder {
  orderId: string;
  expectedAmountEur: number;
  currency: 'EUR';
  attractionId: string;
  attractionName: string;
  createdAtMs: number;
  captured: boolean;
  captureId?: string;
}

export interface VerifiedPayPalCapture {
  orderId: string;
  captureId: string;
  status: 'COMPLETED';
  amountEur: number;
  currency: 'EUR';
  payerEmail: string;
  payerName: string;
  capturedAt: string;
}

export interface PayPalRefundResult {
  refundId: string;
  status: string;
  amountEur: number;
  currency: 'EUR';
  refundedAt: string;
}

export interface CreatePayPalOrderInput {
  amountEur: number;
  attractionId: string;
  attractionName: string;
  bookingDate?: string;
  ticketsCount?: number;
  referenceId?: string;
}

export interface RefundPayPalCaptureInput {
  captureId: string;
  amountEur?: number;
  reason?: string;
  bookingRef?: string;
}

function resolveAllowedBaseUrl(mode: PayPalMode, configuredEndpoint?: string): string {
  const cleaned = String(configuredEndpoint || '').trim().replace(/\/+$/, '');
  if (cleaned && ALLOWED_PAYPAL_BASE_URLS.has(cleaned)) {
    return cleaned;
  }
  return mode === 'live' ? LIVE_BASE_URL : SANDBOX_BASE_URL;
}

function normalizeModeFromEnv(): PayPalMode {
  const raw = String(process.env.PAYPAL_MODE || process.env.PAYPAL_ENV || '').trim().toLowerCase();
  return raw === 'live' || raw === 'production' || raw === 'prod' ? 'live' : 'sandbox';
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function createPayPalService(getRuntime: () => ApiIntegrationsRuntimeService | null) {
  let tokenCache: CachedAccessToken | null = null;
  const pendingOrders = new Map<string, PendingPayPalOrder>();
  const verifiedCaptures = new Map<string, VerifiedPayPalCapture & { recordedAtMs: number }>();

  const ORDER_TTL_MS = 60 * 60 * 1000; // 1 hour
  const MAX_TRACKED_ORDERS = 5000;

  function pruneStaleEntries(): void {
    const cutoff = Date.now() - ORDER_TTL_MS;
    if (pendingOrders.size > MAX_TRACKED_ORDERS) {
      for (const [key, item] of pendingOrders.entries()) {
        if (item.createdAtMs < cutoff || pendingOrders.size > MAX_TRACKED_ORDERS) {
          pendingOrders.delete(key);
        }
      }
    } else {
      for (const [key, item] of pendingOrders.entries()) {
        if (item.createdAtMs < cutoff) {
          pendingOrders.delete(key);
        }
      }
    }
    for (const [key, item] of verifiedCaptures.entries()) {
      if (item.recordedAtMs < cutoff) {
        verifiedCaptures.delete(key);
      }
    }
  }

  function resolveCredentials(): ResolvedPayPalCredentials {
    const runtime = getRuntime();
    const vaultCfg = runtime?.getDecryptedRuntimeConfig('paypal') || null;

    if (vaultCfg) {
      const pickClientId = (prof: { apiKey?: string; publicKey?: string }) =>
        String(prof.apiKey || prof.publicKey || '').trim();
      const pickSecret = (prof: { apiSecret?: string }) => String(prof.apiSecret || '').trim();

      const activeClientId = pickClientId(vaultCfg.profile);
      const activeSecret = pickSecret(vaultCfg.profile);
      const activeMode: PayPalMode = vaultCfg.environment === 'production' ? 'live' : 'sandbox';
      const activeBaseUrl = resolveAllowedBaseUrl(activeMode, vaultCfg.profile.endpointUrl);

      if (activeClientId && activeSecret) {
        return {
          enabled: Boolean(vaultCfg.enabled),
          clientId: activeClientId,
          clientSecret: activeSecret,
          mode: activeBaseUrl === LIVE_BASE_URL ? 'live' : 'sandbox',
          baseUrl: activeBaseUrl,
          source: 'admin_vault',
        };
      }

      // If the active environment doesn't have a complete key pair yet, fall back to the other environment
      const altEnv = vaultCfg.environment === 'production' ? 'development' : 'production';
      const altCfg = runtime?.getDecryptedRuntimeConfigForEnv?.('paypal', altEnv) || null;
      if (altCfg) {
        const altClientId = pickClientId(altCfg.profile);
        const altSecret = pickSecret(altCfg.profile);
        const altMode: PayPalMode = altEnv === 'production' ? 'live' : 'sandbox';
        const altBaseUrl = resolveAllowedBaseUrl(altMode, altCfg.profile.endpointUrl);
        if (altClientId && altSecret) {
          return {
            enabled: Boolean(vaultCfg.enabled),
            clientId: altClientId,
            clientSecret: altSecret,
            mode: altBaseUrl === LIVE_BASE_URL ? 'live' : 'sandbox',
            baseUrl: altBaseUrl,
            source: 'admin_vault',
          };
        }
      }
    }

    // Fallback to server environment variables (never exposed to browser)
    const envClientId = String(process.env.PAYPAL_CLIENT_ID || '').trim();
    const envClientSecret = String(process.env.PAYPAL_CLIENT_SECRET || '').trim();
    const envMode = normalizeModeFromEnv();
    if (envClientId && envClientSecret) {
      const enabledByVault = vaultCfg ? Boolean(vaultCfg.enabled) : true;
      return {
        enabled: enabledByVault,
        clientId: envClientId,
        clientSecret: envClientSecret,
        mode: envMode,
        baseUrl: resolveAllowedBaseUrl(envMode),
        source: 'env',
      };
    }

    return {
      enabled: false,
      clientId: '',
      clientSecret: '',
      mode: vaultCfg?.environment === 'production' ? 'live' : normalizeModeFromEnv(),
      baseUrl: SANDBOX_BASE_URL,
      source: 'none',
    };
  }

  function getPublicConfig(): PayPalPublicConfig {
    const creds = resolveCredentials();
    const configured = Boolean(creds.clientId && creds.clientSecret);
    return {
      configured,
      enabled: configured && creds.enabled,
      clientId: configured && creds.enabled ? creds.clientId : null,
      mode: creds.mode,
      currency: 'EUR',
      source: creds.source,
    };
  }

  async function getAccessToken(): Promise<{ accessToken: string; baseUrl: string; mode: PayPalMode }> {
    const creds = resolveCredentials();
    if (!creds.clientId || !creds.clientSecret) {
      throw new Error('PayPal is not configured yet. Add PayPal Client ID and Client Secret in Admin Settings -> API Keys & Integrations.');
    }
    if (!creds.enabled) {
      throw new Error('PayPal checkout is currently disabled in Admin API Integrations.');
    }
    if (!ALLOWED_PAYPAL_BASE_URLS.has(creds.baseUrl)) {
      throw new Error('Invalid PayPal API endpoint configuration.');
    }

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${creds.baseUrl}:${creds.clientId}:${creds.clientSecret}`)
      .digest('hex')
      .slice(0, 24);

    if (tokenCache && tokenCache.cacheKey === cacheKey && tokenCache.expiresAtMs > Date.now() + 60_000) {
      return { accessToken: tokenCache.token, baseUrl: creds.baseUrl, mode: creds.mode };
    }

    const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64');
    const response = await fetchWithTimeout(`${creds.baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.access_token) {
      tokenCache = null;
      if (response.status === 401 && creds.clientId.startsWith('BAA')) {
        throw new Error(
          'PayPal credentials mismatch: BAA... is a Hosted Button ID. Please use your REST API App Client ID & Secret from developer.paypal.com -> Apps & Credentials.'
        );
      }
      const reason = data?.error_description || data?.error || `HTTP ${response.status}`;
      throw new Error(`PayPal authentication failed: ${reason}`);
    }

    const expiresInSec = Number(data.expires_in) || 300;
    tokenCache = {
      token: String(data.access_token),
      expiresAtMs: Date.now() + expiresInSec * 1000,
      cacheKey,
    };

    return { accessToken: tokenCache.token, baseUrl: creds.baseUrl, mode: creds.mode };
  }

  async function createOrder(input: CreatePayPalOrderInput): Promise<{ orderId: string; status: string; amountEur: number; mode: PayPalMode }> {
    pruneStaleEntries();

    const parsedAmount = Number(input.amountEur);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0.5 || parsedAmount > 50_000) {
      throw new Error('Invalid booking total amount for PayPal checkout.');
    }
    const normalizedAmount = Number(parsedAmount.toFixed(2));
    const amountValue = normalizedAmount.toFixed(2);

    const safeAttractionId = String(input.attractionId || 'tiqsey-exp').trim().slice(0, 64);
    const safeAttractionName = String(input.attractionName || 'Tiqsey Experience Ticket')
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 120);
    const safeRef = String(input.referenceId || `${safeAttractionId}-${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);

    const { accessToken, baseUrl, mode } = await getAccessToken();

    const orderPayload = {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: safeRef || 'TIQSEY_BOOKING',
          description: safeAttractionName || 'Tiqsey Ticket Booking',
          custom_id: safeAttractionId,
          amount: {
            currency_code: 'EUR',
            value: amountValue,
          },
        },
      ],
      application_context: {
        brand_name: 'Tiqsey',
        shipping_preference: 'NO_SHIPPING',
        user_action: 'PAY_NOW',
      },
    };

    const requestId = `tiqsey-ord-${crypto.randomUUID()}`;
    const response = await fetchWithTimeout(`${baseUrl}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'PayPal-Request-Id': requestId,
      },
      body: JSON.stringify(orderPayload),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.id) {
      const detail = data?.details?.[0]?.description || data?.message || `HTTP ${response.status}`;
      throw new Error(`Could not create PayPal order: ${detail}`);
    }

    const orderId = String(data.id).trim();
    pendingOrders.set(orderId, {
      orderId,
      expectedAmountEur: normalizedAmount,
      currency: 'EUR',
      attractionId: safeAttractionId,
      attractionName: safeAttractionName,
      createdAtMs: Date.now(),
      captured: false,
    });

    return {
      orderId,
      status: String(data.status || 'CREATED'),
      amountEur: normalizedAmount,
      mode,
    };
  }

  async function captureOrder(orderIdRaw: string): Promise<VerifiedPayPalCapture> {
    pruneStaleEntries();
    const orderId = String(orderIdRaw || '').trim();
    if (!PAYPAL_ORDER_ID_REGEX.test(orderId)) {
      throw new Error('Invalid PayPal order ID format.');
    }

    const pending = pendingOrders.get(orderId);
    if (pending?.captured) {
      throw new Error('This PayPal order has already been captured.');
    }

    const { accessToken, baseUrl } = await getAccessToken();
    const requestId = `tiqsey-cap-${orderId}`;
    const response = await fetchWithTimeout(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'PayPal-Request-Id': requestId,
      },
      body: JSON.stringify({}),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      const issue = data?.details?.[0]?.issue || '';
      const detail = data?.details?.[0]?.description || data?.message || `HTTP ${response.status}`;
      if (issue === 'INSTRUMENT_DECLINED') {
        throw new Error('Your payment method was declined by PayPal. Please try another card or funding source.');
      }
      throw new Error(`PayPal payment capture failed: ${detail}`);
    }

    const orderStatus = String(data?.status || '').toUpperCase();
    const captureObj = data?.purchase_units?.[0]?.payments?.captures?.[0];
    const captureStatus = String(captureObj?.status || '').toUpperCase();
    const captureId = String(captureObj?.id || '').trim();
    const capturedCurrency = String(captureObj?.amount?.currency_code || '').toUpperCase();
    const capturedValue = Number(captureObj?.amount?.value);

    if (orderStatus !== 'COMPLETED' || captureStatus !== 'COMPLETED' || !captureId) {
      throw new Error(`PayPal payment was not completed (status: ${captureStatus || orderStatus || 'UNKNOWN'}).`);
    }

    if (capturedCurrency !== 'EUR' || !Number.isFinite(capturedValue) || capturedValue <= 0) {
      throw new Error('PayPal capture returned an unexpected settlement currency or amount.');
    }

    // Verify captured EUR amount against server-recorded expected order amount (prevents client tampering)
    if (pending && Math.abs(capturedValue - pending.expectedAmountEur) > 0.02) {
      throw new Error('Captured PayPal amount did not match the expected booking total.');
    }

    const payerEmail = String(data?.payer?.email_address || '').trim();
    const givenName = String(data?.payer?.name?.given_name || '').trim();
    const surname = String(data?.payer?.name?.surname || '').trim();
    const payerName = [givenName, surname].filter(Boolean).join(' ').trim();
    const capturedAt = String(captureObj?.create_time || new Date().toISOString());

    if (pending) {
      pending.captured = true;
      pending.captureId = captureId;
    }

    const verified: VerifiedPayPalCapture = {
      orderId,
      captureId,
      status: 'COMPLETED',
      amountEur: Number(capturedValue.toFixed(2)),
      currency: 'EUR',
      payerEmail,
      payerName,
      capturedAt,
    };

    verifiedCaptures.set(captureId, { ...verified, recordedAtMs: Date.now() });
    return verified;
  }

  async function refundCapture(input: RefundPayPalCaptureInput): Promise<PayPalRefundResult> {
    const captureId = String(input.captureId || '').trim();
    if (!PAYPAL_CAPTURE_ID_REGEX.test(captureId)) {
      throw new Error('Invalid PayPal capture ID for refund.');
    }

    const { accessToken, baseUrl } = await getAccessToken();

    const body: Record<string, any> = {};
    if (input.amountEur !== undefined && input.amountEur !== null) {
      const parsed = Number(input.amountEur);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 50_000) {
        throw new Error('Invalid refund amount.');
      }
      body.amount = {
        value: parsed.toFixed(2),
        currency_code: 'EUR',
      };
    }
    if (input.reason && input.reason.trim()) {
      body.note_to_payer = input.reason.trim().slice(0, 250);
    }
    if (input.bookingRef && input.bookingRef.trim()) {
      body.invoice_id = input.bookingRef.trim().slice(0, 120);
    }

    const idempotencyKey = `tiqsey-ref-${captureId}-${body.amount?.value || 'full'}`.slice(0, 100);
    const response = await fetchWithTimeout(`${baseUrl}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'PayPal-Request-Id': idempotencyKey,
      },
      body: JSON.stringify(body),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.id) {
      const detail = data?.details?.[0]?.description || data?.message || `HTTP ${response.status}`;
      throw new Error(`PayPal refund failed: ${detail}`);
    }

    const refundedVal = Number(data?.amount?.value ?? input.amountEur ?? 0);
    return {
      refundId: String(data.id).trim(),
      status: String(data.status || 'COMPLETED').toUpperCase(),
      amountEur: Number.isFinite(refundedVal) ? Number(refundedVal.toFixed(2)) : 0,
      currency: 'EUR',
      refundedAt: String(data.create_time || new Date().toISOString()),
    };
  }

  function getVerifiedCapture(captureId: string): VerifiedPayPalCapture | null {
    const found = verifiedCaptures.get(String(captureId || '').trim());
    if (!found) return null;
    return {
      orderId: found.orderId,
      captureId: found.captureId,
      status: found.status,
      amountEur: found.amountEur,
      currency: found.currency,
      payerEmail: found.payerEmail,
      payerName: found.payerName,
      capturedAt: found.capturedAt,
    };
  }

  function clearTokenCache(): void {
    tokenCache = null;
  }

  return {
    getPublicConfig,
    createOrder,
    captureOrder,
    refundCapture,
    getVerifiedCapture,
    clearTokenCache,
  };
}

export type PayPalService = ReturnType<typeof createPayPalService>;
