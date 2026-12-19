/**
 * Shared Order ID & PNR normalization and generation utilities for Tiqsey Admin.
 * Matches backend schema constraints in server.ts:
 *   - order_number VARCHAR(17): "OD" + 15 digits (17 chars total)
 *   - pnr_number   VARCHAR(11): "BKD" + 8 uppercase alphanumeric chars (11 chars total)
 */

export const DEFAULT_BOOKING_REFS: Record<string, { orderId: string; pnr: string }> = {
  'book-default-1': { orderId: 'OD710918879175251', pnr: 'BKD8M4Q2TXR' },
  'book-default-2': { orderId: 'OD710918879175252', pnr: 'BKD9LQP1NNR' },
  'book-default-3': { orderId: 'OD710918879175253', pnr: 'BKD4H7W9KPM' },
  'book-default-4': { orderId: 'OD710918879175254', pnr: 'BKD2R6N8VCS' },
  'book-default-5': { orderId: 'OD710918879175258', pnr: 'BKD6J3Y5ZFT' },
};

const LEGACY_ORDER_ID_MAP: Record<string, string> = {
  ODB1: DEFAULT_BOOKING_REFS['book-default-1'].orderId,
  ODB2: DEFAULT_BOOKING_REFS['book-default-2'].orderId,
  ODB3: DEFAULT_BOOKING_REFS['book-default-3'].orderId,
  ODB4: DEFAULT_BOOKING_REFS['book-default-4'].orderId,
  ODB5: DEFAULT_BOOKING_REFS['book-default-5'].orderId,
};

const LEGACY_PNR_MAP: Record<string, string> = {
  BKDB1: DEFAULT_BOOKING_REFS['book-default-1'].pnr,
  BKDB2: DEFAULT_BOOKING_REFS['book-default-2'].pnr,
  BKDB3: DEFAULT_BOOKING_REFS['book-default-3'].pnr,
  BKDB4: DEFAULT_BOOKING_REFS['book-default-4'].pnr,
  BKDB5: DEFAULT_BOOKING_REFS['book-default-5'].pnr,
};

const PNR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function stableHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildDeterministicDigits(seed: string, length: number): string {
  let out = '';
  let state = stableHash(seed || 'tiqsey-order');
  while (out.length < length) {
    state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0;
    out += String(state % 10);
  }
  return out.slice(0, length);
}

function buildDeterministicAlphaNum(seed: string, length: number): string {
  let out = '';
  let state = stableHash(seed || 'tiqsey-pnr');
  while (out.length < length) {
    state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
    out += PNR_ALPHABET[state % PNR_ALPHABET.length];
  }
  return out.slice(0, length);
}

const SHORT_LEGACY_ORDER_RE = /^(ODB\d+|ORD-[A-Z0-9]{1,5}|OD\d{1,6})$/i;
const SHORT_LEGACY_PNR_RE = /^(BKDB\d+|BK-[A-Z0-9]{1,5})$/i;

/**
 * Normalizes legacy placeholder or truncated Order IDs (e.g., ODB5, OD8229, ORD-9912)
 * into full 17-character "OD" + 15-digit identifiers while preserving real backend IDs.
 */
export function normalizeOrderId(raw?: string | null, bookingId?: string | null): string {
  const cleanRaw = String(raw || '').trim();
  const cleanId = String(bookingId || '').trim();
  const upperRaw = cleanRaw.toUpperCase();

  if (upperRaw && LEGACY_ORDER_ID_MAP[upperRaw]) {
    return LEGACY_ORDER_ID_MAP[upperRaw];
  }

  const isMissingOrFallback =
    !cleanRaw ||
    cleanRaw === '—' ||
    (cleanId && cleanRaw === cleanId) ||
    SHORT_LEGACY_ORDER_RE.test(cleanRaw);

  if (isMissingOrFallback) {
    if (cleanId && DEFAULT_BOOKING_REFS[cleanId]) {
      return DEFAULT_BOOKING_REFS[cleanId].orderId;
    }
    return `OD${buildDeterministicDigits(cleanId || cleanRaw || 'order', 15)}`;
  }

  return cleanRaw;
}

/**
 * Normalizes legacy placeholder or truncated PNR codes (e.g., BKDB5, BK-8829)
 * into full 11-character "BKD" + 8 alphanumeric identifiers while preserving real backend PNRs.
 */
export function normalizePnr(raw?: string | null, bookingId?: string | null): string {
  const cleanRaw = String(raw || '').trim();
  const cleanId = String(bookingId || '').trim();
  const upperRaw = cleanRaw.toUpperCase();

  if (upperRaw && LEGACY_PNR_MAP[upperRaw]) {
    return LEGACY_PNR_MAP[upperRaw];
  }

  const isMissingOrFallback =
    !cleanRaw ||
    cleanRaw === '—' ||
    (cleanId && cleanRaw === cleanId) ||
    SHORT_LEGACY_PNR_RE.test(cleanRaw);

  if (isMissingOrFallback) {
    if (cleanId && DEFAULT_BOOKING_REFS[cleanId]) {
      return DEFAULT_BOOKING_REFS[cleanId].pnr;
    }
    return `BKD${buildDeterministicAlphaNum(cleanId || cleanRaw || 'pnr', 8)}`;
  }

  return cleanRaw;
}

/**
 * Generates a new booking ID, 17-character Order ID ("OD" + 15 digits),
 * and 11-character PNR ("BKD" + 8 uppercase alphanumeric characters).
 */
export function generateBookingOrderIds() {
  const now = Date.now();
  const ts13 = String(now).slice(-13).padStart(13, '0');
  const rand2 = String(Math.floor(10 + Math.random() * 90));
  const rand4 = Math.floor(1000 + Math.random() * 9000);
  let pnr = 'BKD';
  for (let i = 0; i < 8; i += 1) {
    pnr += PNR_ALPHABET[Math.floor(Math.random() * PNR_ALPHABET.length)];
  }
  return {
    id: `ord-${now}-${rand4}`,
    orderId: `OD${ts13}${rand2}`,
    pnr,
  };
}
