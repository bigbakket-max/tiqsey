import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { resolveApiUrl } from '../utils/appConfig';
import { PUBLIC_INTEGRATIONS_STORAGE_KEY } from '../utils/adminConfigClient';

export interface PayPalPublicConfigResponse {
  success?: boolean;
  configured: boolean;
  enabled: boolean;
  clientId: string | null;
  mode: 'sandbox' | 'live';
  currency: 'EUR';
  source?: 'admin_vault' | 'env' | 'public_sync' | 'none';
}

export interface PayPalCaptureResult {
  orderId: string;
  captureId: string;
  status: string;
  amountEur: number;
  currency: 'EUR';
  payerEmail: string;
  payerName: string;
  capturedAt: string;
}

interface PayPalCheckoutButtonProps {
  amountEur: number;
  attractionId: string;
  attractionName: string;
  bookingDate: string;
  ticketsCount: number;
  disabled?: boolean;
  onValidateBeforeOrder: () => boolean;
  onPaymentSuccess: (capture: PayPalCaptureResult) => Promise<void> | void;
  onPaymentError: (message: string) => void;
  onConfigLoaded?: (config: PayPalPublicConfigResponse) => void;
}

declare global {
  interface Window {
    paypal?: {
      Buttons: (options: Record<string, any>) => {
        isEligible?: () => boolean;
        render: (selectorOrElement: HTMLElement) => Promise<void>;
        close?: () => Promise<void>;
      };
    };
  }
}

const PAYPAL_SDK_SCRIPT_ATTR = 'data-tiqsey-paypal-sdk';

let sdkLoadPromise: Promise<void> | null = null;
let loadedSdkKey = '';

function readSyncedPublicPayPalConfig(): PayPalPublicConfigResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUBLIC_INTEGRATIONS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const entry = parsed?.paypal;
    if (entry && entry.enabled && typeof entry.publicKey === 'string' && entry.publicKey.trim()) {
      return {
        configured: true,
        enabled: true,
        clientId: entry.publicKey.trim(),
        mode: entry.environment === 'development' ? 'sandbox' : 'live',
        currency: 'EUR',
        source: 'public_sync',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function loadPayPalSdk(clientId: string): Promise<void> {
  const sdkKey = `${clientId}:EUR:capture`;
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('PayPal SDK requires a browser environment.'));
  }

  if (window.paypal?.Buttons && loadedSdkKey === sdkKey) {
    return Promise.resolve();
  }

  if (sdkLoadPromise && loadedSdkKey === sdkKey) {
    return sdkLoadPromise;
  }

  // Remove any previously loaded script with a different client ID
  const existingScripts = document.querySelectorAll(`script[${PAYPAL_SDK_SCRIPT_ATTR}]`);
  existingScripts.forEach((node) => node.parentNode?.removeChild(node));
  if (loadedSdkKey !== sdkKey) {
    delete window.paypal;
  }

  loadedSdkKey = sdkKey;
  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    // Strictly pinned to official PayPal JS SDK origin
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=EUR&intent=capture&components=buttons`;
    script.async = true;
    script.setAttribute(PAYPAL_SDK_SCRIPT_ATTR, sdkKey);

    script.onload = () => {
      if (window.paypal?.Buttons) {
        resolve();
      } else {
        sdkLoadPromise = null;
        reject(new Error('PayPal checkout buttons failed to initialize.'));
      }
    };

    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error('Unable to load PayPal checkout right now. Please try again or use Instant Booking.'));
    };

    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export const PayPalCheckoutButton: React.FC<PayPalCheckoutButtonProps> = ({
  amountEur,
  attractionId,
  attractionName,
  bookingDate,
  ticketsCount,
  disabled = false,
  onValidateBeforeOrder,
  onPaymentSuccess,
  onPaymentError,
  onConfigLoaded,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const latestPropsRef = useRef({
    amountEur,
    attractionId,
    attractionName,
    bookingDate,
    ticketsCount,
    disabled,
    onValidateBeforeOrder,
    onPaymentSuccess,
    onPaymentError,
    onConfigLoaded,
  });

  latestPropsRef.current = {
    amountEur,
    attractionId,
    attractionName,
    bookingDate,
    ticketsCount,
    disabled,
    onValidateBeforeOrder,
    onPaymentSuccess,
    onPaymentError,
    onConfigLoaded,
  };

  const [config, setConfig] = useState<PayPalPublicConfigResponse | null>(() => readSyncedPublicPayPalConfig());
  const [loadingConfig, setLoadingConfig] = useState<boolean>(() => !readSyncedPublicPayPalConfig());
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const fetchPayPalConfig = useCallback(async (isInitial = false) => {
    if (isInitial) setLoadingConfig(true);
    try {
      const res = await fetch(resolveApiUrl('/api/payments/paypal/config'), {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        throw new Error('PayPal configuration endpoint unavailable');
      }
      const data = (await res.json()) as PayPalPublicConfigResponse;
      const normalized: PayPalPublicConfigResponse = {
        configured: Boolean(data?.configured),
        enabled: Boolean(data?.enabled && data?.clientId),
        clientId: data?.clientId || null,
        mode: data?.mode === 'live' ? 'live' : 'sandbox',
        currency: 'EUR',
        source: data?.source || 'none',
      };
      setConfig(normalized);
      latestPropsRef.current.onConfigLoaded?.(normalized);
    } catch {
      const syncedFallback = readSyncedPublicPayPalConfig();
      const resolved: PayPalPublicConfigResponse = syncedFallback || {
        configured: false,
        enabled: false,
        clientId: null,
        mode: 'sandbox',
        currency: 'EUR',
        source: 'none',
      };
      setConfig(resolved);
      latestPropsRef.current.onConfigLoaded?.(resolved);
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  // Fetch public PayPal config on mount & re-sync whenever Admin updates integrations
  useEffect(() => {
    void fetchPayPalConfig(true);

    const handleLiveSync = () => {
      void fetchPayPalConfig(false);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === PUBLIC_INTEGRATIONS_STORAGE_KEY) {
        void fetchPayPalConfig(false);
      }
    };

    window.addEventListener('tiqsey:site-config-updated', handleLiveSync);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleLiveSync);
    return () => {
      window.removeEventListener('tiqsey:site-config-updated', handleLiveSync);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleLiveSync);
    };
  }, [fetchPayPalConfig]);

  // Load PayPal SDK & render Smart Payment Buttons when configured
  useEffect(() => {
    if (!config?.enabled || !config.clientId) {
      setSdkReady(false);
      return;
    }

    let cancelled = false;
    let buttonsInstance: { close?: () => Promise<void> } | null = null;
    setSdkError(null);
    setSdkReady(false);

    loadPayPalSdk(config.clientId)
      .then(async () => {
        if (cancelled || !containerRef.current || !window.paypal?.Buttons) return;

        containerRef.current.innerHTML = '';

        const buttons = window.paypal.Buttons({
          style: {
            layout: 'vertical',
            color: 'gold',
            shape: 'rect',
            label: 'paypal',
            height: 44,
            tagline: false,
          },
          onClick: (_data: any, actions: any) => {
            setStatusNotice(null);
            if (latestPropsRef.current.disabled) {
              return actions.reject();
            }
            const valid = latestPropsRef.current.onValidateBeforeOrder();
            if (!valid) {
              return actions.reject();
            }
            return actions.resolve();
          },
          createOrder: async () => {
            const p = latestPropsRef.current;
            const res = await fetch(resolveApiUrl('/api/payments/paypal/create-order'), {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
              },
              body: JSON.stringify({
                amountEur: Number(p.amountEur.toFixed(2)),
                attractionId: p.attractionId,
                attractionName: p.attractionName,
                bookingDate: p.bookingDate,
                ticketsCount: p.ticketsCount,
              }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.orderId) {
              const msg = data?.error || 'Could not start PayPal checkout. Please try again.';
              p.onPaymentError(msg);
              throw new Error(msg);
            }
            return data.orderId as string;
          },
          onApprove: async (data: { orderID?: string }) => {
            const p = latestPropsRef.current;
            const orderId = String(data?.orderID || '').trim();
            if (!orderId) {
              p.onPaymentError('Missing PayPal order reference.');
              return;
            }
            setIsCapturing(true);
            setStatusNotice('Verifying your PayPal payment...');
            try {
              const res = await fetch(resolveApiUrl('/api/payments/paypal/capture-order'), {
                method: 'POST',
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ orderId }),
              });
              const captureData = await res.json().catch(() => ({}));
              if (!res.ok || !captureData?.success || !captureData?.captureId) {
                throw new Error(captureData?.error || 'PayPal payment capture could not be confirmed.');
              }

              setStatusNotice('Payment confirmed! Issuing your tickets...');
              await p.onPaymentSuccess({
                orderId: captureData.orderId,
                captureId: captureData.captureId,
                status: captureData.status,
                amountEur: Number(captureData.amountEur ?? p.amountEur),
                currency: 'EUR',
                payerEmail: captureData.payerEmail || '',
                payerName: captureData.payerName || '',
                capturedAt: captureData.capturedAt || new Date().toISOString(),
              });
            } catch (err: any) {
              setStatusNotice(null);
              p.onPaymentError(err?.message || 'PayPal payment capture failed. No tickets were issued.');
            } finally {
              if (!cancelled) {
                setIsCapturing(false);
              }
            }
          },
          onCancel: () => {
            setIsCapturing(false);
            setStatusNotice('PayPal checkout was cancelled. You have not been charged.');
          },
          onError: (err: any) => {
            setIsCapturing(false);
            setStatusNotice(null);
            const rawMsg = typeof err?.message === 'string' ? err.message : '';
            latestPropsRef.current.onPaymentError(
              rawMsg && !/popup close/i.test(rawMsg)
                ? rawMsg
                : 'PayPal encountered an error. Please try again or choose Instant Booking.'
            );
          },
        });

        buttonsInstance = buttons;
        await buttons.render(containerRef.current);
        if (!cancelled) {
          setSdkReady(true);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setSdkError(err?.message || 'Unable to load PayPal Smart Buttons.');
        }
      });

    return () => {
      cancelled = true;
      if (buttonsInstance?.close) {
        buttonsInstance.close().catch(() => {});
      }
    };
  }, [config?.enabled, config?.clientId, config?.mode]);

  if (loadingConfig) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#0070ba]" />
        <span>Loading PayPal checkout...</span>
      </div>
    );
  }

  if (!config?.enabled || !config.clientId) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 p-3.5 text-xs space-y-1">
        <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
          <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
          <span>PayPal Checkout Currently Unavailable</span>
        </div>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
          Please use Instant Booking below to complete your reservation immediately.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-bold">
          <Lock className="w-3.5 h-3.5 text-[#0070ba]" />
          Pay securely with PayPal (€{amountEur.toFixed(2)} EUR)
        </span>
        {config.mode === 'sandbox' && (
          <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold uppercase tracking-wider text-[10px]">
            Sandbox
          </span>
        )}
      </div>

      {sdkError && (
        <div className="p-3 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{sdkError}</span>
        </div>
      )}

      {statusNotice && (
        <div className="p-2.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold rounded-xl flex items-center gap-2">
          {isCapturing ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{statusNotice}</span>
        </div>
      )}

      <div className="relative min-h-[48px]">
        {!sdkReady && !sdkError && (
          <div className="h-[46px] w-full rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse flex items-center justify-center text-xs font-semibold text-slate-400">
            Initializing PayPal buttons...
          </div>
        )}
        <div
          ref={containerRef}
          className={`${isCapturing || disabled ? 'pointer-events-none opacity-60' : ''}`}
        />
      </div>
    </div>
  );
};
