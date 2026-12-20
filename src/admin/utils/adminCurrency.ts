/**
 * Formats a monetary value strictly using its ISO currency code (e.g. "USD 150.00", "EUR 128.00", "AED 350.00").
 * Never renders currency symbols such as $, €, £, ₹, or ¥ in the admin panel.
 */
export function formatAdminCurrency(
  amount: number | string | null | undefined,
  currencyCode?: string | null,
  options?: { minimumFractionDigits?: number; maximumFractionDigits?: number }
): string {
  const num = Number(amount ?? 0);
  const safeNum = Number.isFinite(num) ? num : 0;
  const normalizedCode = normalizeCurrencyCode(currencyCode);
  const minDigits = options?.minimumFractionDigits ?? 2;
  const maxDigits = options?.maximumFractionDigits ?? 2;
  const formatted = safeNum.toLocaleString('en-US', {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: Math.max(minDigits, maxDigits),
  });
  return `${normalizedCode} ${formatted}`;
}

export function normalizeCurrencyCode(currencyCode?: string | null, fallback = 'EUR'): string {
  const raw = String(currencyCode || '').trim().toUpperCase();
  if (!raw) return fallback;
  const symbolMap: Record<string, string> = {
    '$': 'USD',
    '€': 'EUR',
    '£': 'GBP',
    '₹': 'INR',
    '¥': 'JPY',
    'A$': 'AUD',
    'S$': 'SGD',
    'CA$': 'CAD',
    'C$': 'CAD',
  };
  if (symbolMap[raw]) return symbolMap[raw];
  return raw;
}
