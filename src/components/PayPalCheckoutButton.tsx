import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { resolveApiUrl } from '../utils/appConfig';

export interface PayPalPublicConfigResponse {
  success?: boolean;
  configured: boolean;
  enabled: boolean;
  clientId: string | null;
  mode: 'sandbox' | 'live';
  currency: 'EUR';
  source?: 'admin_vault' | 'env' | 'none';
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
      reject(new Error('Unable to load PayPal SDK. Please verify your internet connection or PayPal Client ID.'));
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
  };

  const [config, setConfig] = useState<PayPalPublicConfigResponse | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Fetch public PayPal config from backend
  useEffect(() => {
    let active = true;
    setLoadingConfig(true);

    fetch(resolveApiUrl('/api/payments/paypal/config'), {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          throw new Error('PayPal configuration endpoint unavailable');
        }
        return (await res.json()) as PayPalPublicConfigResponse;
      })
      .then((data) => {
        if (!active) return;
        const normalized: PayPalPublicConfigResponse = {
          configured: Boolean(data?.configured),
          enabled: Boolean(data?.enabled && data?.clientId),
          clientId: data?.clientId || null,
          mode: data?.mode === 'live' ? 'live' : 'sandbox',
          currency: 'EUR',
          source: data?.source || 'none',
        };
        setConfig(normalized);
        onConfigLoaded?.(normalized);
      })
      .catch(() => {
        if (!active) return;
        const fallback: PayPalPublicConfigResponse = {
          configured: false,
          enabled: false,
          clientId: null,
          mode: 'sandbox',
          currency: 'EUR',
          source: 'none',
        };
        setConfig(fallback);
        onConfigLoaded?.(fallback);
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
                : 'PayPal encountered an error. Please try again or choose another payment method.'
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
      <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 text-xs space-y-1.5">
        <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>PayPal Checkout Not Configured Yet</span>
        </div>
        <p className="text-amber-700/90 dark:text-amber-400/90 leading-relaxed">
          Add your PayPal Sandbox or Live Client ID &amp; Secret in{' '}
          <span className="font-semibold">Admin → Settings → API Keys &amp; Integrations → PayPal API</span>{' '}
          (or set <span className="font-mono">PAYPAL_CLIENT_ID</span> &amp; <span className="font-mono">PAYPAL_CLIENT_SECRET</span>) to accept live PayPal payments.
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
