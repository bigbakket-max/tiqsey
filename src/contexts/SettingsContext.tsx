import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback, useMemo } from 'react';
import { Currency, Theme, Language, DualPrice } from '../types';
import {
  enTranslations,
  EN_VALUE_TO_KEY_MAP,
  getCachedTranslations,
  hasLoadedTranslations,
  loadLanguageTranslations,
  CATEGORY_TRANSLATION_MAP,
  REGION_TRANSLATION_MAP,
  STATUS_TRANSLATION_MAP,
} from '../translations';
import { fetchJsonSafely } from '../utils/safeFetch';
import {
  EXCHANGE_RATES_STORAGE_KEY,
  EXCHANGE_RATES_UPDATED_EVENT,
  CURRENCY_SETTINGS_STORAGE_KEY,
  CURRENCY_SETTINGS_UPDATED_EVENT,
  ExchangeRatesPayload,
  PublicCurrencySettingsPayload,
  PUBLIC_INTEGRATIONS_UPDATED_EVENT,
} from '../utils/adminConfigClient';
import { getCurrencyFractionDigits } from '../utils/currencyFlags';

const DEFAULT_CLIENT_FX_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes (or Admin configured TTL)

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧', countryCode: 'gb', locale: 'en-US', dir: 'ltr' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', countryCode: 'in', locale: 'hi-IN', dir: 'ltr' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦', countryCode: 'sa', locale: 'ar-SA', dir: 'rtl' },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷', countryCode: 'fr', locale: 'fr-FR', dir: 'ltr' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸', countryCode: 'es', locale: 'es-ES', dir: 'ltr' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪', countryCode: 'de', locale: 'de-DE', dir: 'ltr' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹', countryCode: 'it', locale: 'it-IT', dir: 'ltr' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇵🇹', countryCode: 'pt', locale: 'pt-PT', dir: 'ltr' },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '中文 (简体)', flag: '🇨🇳', countryCode: 'cn', locale: 'zh-CN', dir: 'ltr' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵', countryCode: 'jp', locale: 'ja-JP', dir: 'ltr' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷', countryCode: 'kr', locale: 'ko-KR', dir: 'ltr' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '🇳🇱', countryCode: 'nl', locale: 'nl-NL', dir: 'ltr' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '🇵🇱', countryCode: 'pl', locale: 'pl-PL', dir: 'ltr' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺', countryCode: 'ru', locale: 'ru-RU', dir: 'ltr' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', flag: '🇷🇴', countryCode: 'ro', locale: 'ro-RO', dir: 'ltr' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', flag: '🇹🇭', countryCode: 'th', locale: 'th-TH', dir: 'ltr' },
];

// Master catalog of 65 supported international currencies.
// EUR is the base settlement currency (rate = 1); all other currency rates are populated strictly from live/cached FX snapshots.
export const CURRENCIES: Currency[] = [
  // Popular & Major International
  { code: 'EUR', name: 'Euro', symbol: '€', rate: 1, region: 'europe', decimals: 2, hasLiveRate: true },
  { code: 'USD', name: 'United States Dollar', symbol: '$', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'GBP', name: 'British Pound', symbol: '£', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'AED', name: 'United Arab Emirates Dirham', symbol: 'د.إ', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },

  // Europe
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft', rate: 0, region: 'europe', decimals: 0, hasLiveRate: false },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'BGN', name: 'Bulgarian Lev', symbol: 'лв', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'ISK', name: 'Icelandic Króna', symbol: 'kr', rate: 0, region: 'europe', decimals: 0, hasLiveRate: false },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'RSD', name: 'Serbian Dinar', symbol: 'дин.', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'GEL', name: 'Georgian Lari', symbol: '₾', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'BYN', name: 'Belarusian Ruble', symbol: 'Br', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'RUB', name: 'Russian Ruble', symbol: '₽', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', rate: 0, region: 'europe', decimals: 2, hasLiveRate: false },

  // Americas
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'CLP', name: 'Chilean Peso', symbol: 'CLP$', rate: 0, region: 'americas', decimals: 0, hasLiveRate: false },
  { code: 'COP', name: 'Colombian Peso', symbol: 'COP$', rate: 0, region: 'americas', decimals: 0, hasLiveRate: false },
  { code: 'ARS', name: 'Argentine Peso', symbol: 'AR$', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'PEN', name: 'Peruvian Sol', symbol: 'S/', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'CRC', name: 'Costa Rican Colón', symbol: '₡', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },
  { code: 'UYU', name: 'Uruguayan Peso', symbol: '$U', rate: 0, region: 'americas', decimals: 2, hasLiveRate: false },

  // Asia & Pacific
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', rate: 0, region: 'asia_pacific', decimals: 0, hasLiveRate: false },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', rate: 0, region: 'asia_pacific', decimals: 0, hasLiveRate: false },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', rate: 0, region: 'asia_pacific', decimals: 0, hasLiveRate: false },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'रू', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', rate: 0, region: 'asia_pacific', decimals: 0, hasLiveRate: false },
  { code: 'AZN', name: 'Azerbaijani Manat', symbol: '₼', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'KZT', name: 'Kazakhstani Tenge', symbol: '₸', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },
  { code: 'LAK', name: 'Lao Kip', symbol: '₭', rate: 0, region: 'asia_pacific', decimals: 0, hasLiveRate: false },
  { code: 'MNT', name: 'Mongolian Tugrik', symbol: '₮', rate: 0, region: 'asia_pacific', decimals: 0, hasLiveRate: false },
  { code: 'MOP', name: 'Macau Pataca', symbol: 'MOP$', rate: 0, region: 'asia_pacific', decimals: 2, hasLiveRate: false },

  // Middle East & Africa
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'ر.س', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'ر.ق', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'د.ك', rate: 0, region: 'middle_east_africa', decimals: 3, hasLiveRate: false },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: '.د.ب', rate: 0, region: 'middle_east_africa', decimals: 3, hasLiveRate: false },
  { code: 'OMR', name: 'Omani Rial', symbol: 'ر.ع.', rate: 0, region: 'middle_east_africa', decimals: 3, hasLiveRate: false },
  { code: 'ILS', name: 'Israeli New Shekel', symbol: '₪', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'JOD', name: 'Jordanian Dinar', symbol: 'د.ا', rate: 0, region: 'middle_east_africa', decimals: 3, hasLiveRate: false },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'TND', name: 'Tunisian Dinar', symbol: 'DT', rate: 0, region: 'middle_east_africa', decimals: 3, hasLiveRate: false },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', rate: 0, region: 'middle_east_africa', decimals: 2, hasLiveRate: false },
];

export const POPULAR_CURRENCY_CODES = ['EUR', 'USD', 'GBP', 'INR', 'AED', 'SGD', 'JPY', 'AUD', 'CAD', 'CHF'];

export interface ExchangeRatesMeta {
  updatedAt: string | null;
  source: string | null;
  isLive: boolean;
  isStale: boolean;
  isLoading: boolean;
  currencyCount: number;
}

const COUNTRY_TO_CURRENCY: Record<string, string> = {
  US: 'USD', CA: 'CAD', GB: 'GBP', UK: 'GBP', AU: 'AUD', NZ: 'NZD', CH: 'CHF',
  DK: 'DKK', NO: 'NOK', SE: 'SEK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON',
  BG: 'BGN', IS: 'ISK', UA: 'UAH', RS: 'RSD', GE: 'GEL',
  AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR', JO: 'JOD',
  IL: 'ILS', TR: 'TRY', EG: 'EGP', MA: 'MAD', TN: 'TND', ZA: 'ZAR', NG: 'NGN', KE: 'KES',
  IN: 'INR', SG: 'SGD', HK: 'HKD', JP: 'JPY', KR: 'KRW', CN: 'CNY', TW: 'TWD',
  TH: 'THB', MY: 'MYR', ID: 'IDR', PH: 'PHP', VN: 'VND', PK: 'PKR', LK: 'LKR',
  BD: 'BDT', NP: 'NPR', LA: 'LAK', MN: 'MNT', MO: 'MOP', KZ: 'KZT', AZ: 'AZN',
  RU: 'RUB', BY: 'BYN',
  BR: 'BRL', MX: 'MXN', CO: 'COP', CL: 'CLP', AR: 'ARS', PE: 'PEN', CR: 'CRC', UY: 'UYU',
  AT: 'EUR', BE: 'EUR', HR: 'EUR', CY: 'EUR', EE: 'EUR', FI: 'EUR', FR: 'EUR',
  DE: 'EUR', GR: 'EUR', IE: 'EUR', IT: 'EUR', LV: 'EUR', LT: 'EUR', LU: 'EUR',
  MT: 'EUR', NL: 'EUR', PT: 'EUR', SK: 'EUR', SI: 'EUR', ES: 'EUR',
};

const TIMEZONE_TO_CURRENCY: Array<[RegExp, string]> = [
  [/America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Anchorage|Honolulu)/, 'USD'],
  [/America\/(Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax)/, 'CAD'],
  [/America\/(Sao_Paulo|Recife|Fortaleza|Belem|Manaus)/, 'BRL'],
  [/America\/Mexico_City/, 'MXN'],
  [/America\/Argentina/, 'ARS'],
  [/America\/Bogota/, 'COP'],
  [/America\/Santiago/, 'CLP'],
  [/America\/Lima/, 'PEN'],
  [/Europe\/London/, 'GBP'],
  [/Europe\/Zurich/, 'CHF'],
  [/Europe\/Bucharest/, 'RON'],
  [/Europe\/Warsaw/, 'PLN'],
  [/Europe\/Stockholm/, 'SEK'],
  [/Europe\/Oslo/, 'NOK'],
  [/Europe\/Copenhagen/, 'DKK'],
  [/Europe\/Prague/, 'CZK'],
  [/Europe\/Budapest/, 'HUF'],
  [/Europe\/Istanbul|Asia\/Istanbul/, 'TRY'],
  [/Europe\/Moscow/, 'RUB'],
  [/Europe\/Kiev|Europe\/Kyiv/, 'UAH'],
  [/Europe\/Sofia/, 'BGN'],
  [/Asia\/Tokyo/, 'JPY'],
  [/Asia\/Seoul/, 'KRW'],
  [/Asia\/Singapore/, 'SGD'],
  [/Asia\/Hong_Kong/, 'HKD'],
  [/Asia\/Shanghai|Asia\/Chongqing/, 'CNY'],
  [/Asia\/Taipei/, 'TWD'],
  [/Asia\/Kolkata|Asia\/Calcutta/, 'INR'],
  [/Asia\/Dubai/, 'AED'],
  [/Asia\/Riyadh/, 'SAR'],
  [/Asia\/Qatar/, 'QAR'],
  [/Asia\/Kuwait/, 'KWD'],
  [/Asia\/Bangkok/, 'THB'],
  [/Asia\/Kuala_Lumpur/, 'MYR'],
  [/Asia\/Jakarta/, 'IDR'],
  [/Asia\/Manila/, 'PHP'],
  [/Asia\/Ho_Chi_Minh|Asia\/Saigon/, 'VND'],
  [/Asia\/Karachi/, 'PKR'],
  [/Asia\/Dhaka/, 'BDT'],
  [/Asia\/Colombo/, 'LKR'],
  [/Asia\/Kathmandu/, 'NPR'],
  [/Australia\//, 'AUD'],
  [/Pacific\/Auckland/, 'NZD'],
  [/Africa\/Cairo/, 'EGP'],
  [/Africa\/Johannesburg/, 'ZAR'],
  [/Africa\/Lagos/, 'NGN'],
  [/Africa\/Nairobi/, 'KES'],
  [/Africa\/Casablanca/, 'MAD'],
  [/Europe\//, 'EUR'],
];

function detectFallbackCurrencyCode(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    for (const [re, code] of TIMEZONE_TO_CURRENCY) {
      if (re.test(tz)) return code;
    }
  } catch {
    // Ignore Intl errors
  }

  try {
    const locale = navigator.language || (navigator.languages && navigator.languages[0]) || '';
    const regionPart = locale.split('-')[1]?.toUpperCase();
    if (regionPart && COUNTRY_TO_CURRENCY[regionPart]) {
      return COUNTRY_TO_CURRENCY[regionPart];
    }
  } catch {
    // Ignore navigator errors
  }

  return 'EUR';
}

function readStoredCurrencySettings(): PublicCurrencySettingsPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CURRENCY_SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as PublicCurrencySettingsPayload;
    }
  } catch {
    // Ignore malformed cache
  }
  return null;
}

function readStoredExchangeRates(): { payload: ExchangeRatesPayload; isFresh: boolean } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(EXCHANGE_RATES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExchangeRatesPayload;
    if (!parsed || typeof parsed !== 'object' || !parsed.rates) return null;
    const cachedAt = Number(parsed.cachedAt || 0);
    const ttlMs =
      parsed.refreshIntervalMinutes && parsed.refreshIntervalMinutes >= 5
        ? parsed.refreshIntervalMinutes * 60 * 1000
        : DEFAULT_CLIENT_FX_CACHE_TTL_MS;
    const isFresh = cachedAt > 0 && Date.now() - cachedAt < ttlMs && !parsed.stale;
    return { payload: parsed, isFresh };
  } catch {
    return null;
  }
}

function mergeCatalogWithLiveRates(rates: Record<string, number> | null | undefined): Currency[] {
  if (!rates || typeof rates !== 'object') {
    return CURRENCIES;
  }
  return CURRENCIES.map((c) => {
    if (c.code === 'EUR') {
      return { ...c, rate: 1, hasLiveRate: true };
    }
    const liveVal = Number(rates[c.code]);
    if (Number.isFinite(liveVal) && liveVal > 0) {
      return { ...c, rate: liveVal, hasLiveRate: true };
    }
    return { ...c, rate: 0, hasLiveRate: false };
  });
}

interface SettingsContextType {
  currency: Currency;
  currencies: Currency[];
  allCurrencies: Currency[];
  detectedLocalCurrency: Currency;
  detectedCountryCode: string | null;
  language: Language;
  languages: Language[];
  theme: Theme;
  exchangeRatesTimestamp: string;
  exchangeRatesMeta: ExchangeRatesMeta;
  detectedBrowserLanguage: Language | null;
  showLanguagePrompt: boolean;
  dismissLanguagePrompt: () => void;
  applyDetectedLanguage: () => void;
  setCurrency: (currency: Currency) => void;
  setLanguage: (language: Language) => void;
  setTheme: (theme: Theme) => void;
  refreshExchangeRates: () => Promise<void>;
  formatPrice: (price: number, sourceCurrencyCode?: string) => string;
  formatBaseEur: (amountEur: number) => string;
  getDualPrice: (price: number, sourceCurrencyCode?: string) => DualPrice;
  t: (key: string, defaultValOrParams?: string | Record<string, string | number>, params?: Record<string, string | number>) => string;
  translateCategory: (category: string) => string;
  translateRegion: (region: string) => string;
  translateStatus: (status: string) => string;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const initialStoredFx = useMemo(() => readStoredExchangeRates(), []);
  const initialCatalog = useMemo(
    () => mergeCatalogWithLiveRates(initialStoredFx?.payload?.rates),
    [initialStoredFx]
  );

  const [allCurrencies, setAllCurrencies] = useState<Currency[]>(initialCatalog);
  const [adminCurrencySettings, setAdminCurrencySettings] = useState<PublicCurrencySettingsPayload | null>(
    () => readStoredCurrencySettings()
  );

  const [exchangeRatesMeta, setExchangeRatesMeta] = useState<ExchangeRatesMeta>(() => {
    if (initialStoredFx?.payload?.rates) {
      return {
        updatedAt: initialStoredFx.payload.timestamp || null,
        source: initialStoredFx.payload.source || null,
        isLive: !initialStoredFx.payload.stale,
        isStale: Boolean(initialStoredFx.payload.stale),
        isLoading: !initialStoredFx.isFresh,
        currencyCount: Object.keys(initialStoredFx.payload.rates).length,
      };
    }
    return {
      updatedAt: null,
      source: null,
      isLive: false,
      isStale: false,
      isLoading: true,
      currencyCount: 1,
    };
  });

  // Enabled currencies filtered by Admin settings (EUR always included)
  const currencies = useMemo(() => {
    const enabledList = adminCurrencySettings?.enabledCurrencies;
    if (!Array.isArray(enabledList) || enabledList.length === 0) {
      return allCurrencies;
    }
    const allowedSet = new Set(['EUR', ...enabledList.map((c) => c.toUpperCase())]);
    return allCurrencies.filter((c) => allowedSet.has(c.code));
  }, [allCurrencies, adminCurrencySettings]);

  const [detectedCountryCode, setDetectedCountryCode] = useState<string | null>(() => {
    try {
      return localStorage.getItem('tiqsey_detected_country') || null;
    } catch {
      return null;
    }
  });

  const [detectedLocalCurrency, setDetectedLocalCurrency] = useState<Currency>(() => {
    try {
      const savedDetected = localStorage.getItem('tiqsey_detected_curr');
      if (savedDetected) {
        const found = initialCatalog.find((c) => c.code === savedDetected);
        if (found) return found;
      }
    } catch {
      // Ignore
    }
    const fallbackCode = detectFallbackCurrencyCode();
    return initialCatalog.find((c) => c.code === fallbackCode) || initialCatalog[0];
  });

  const [currency, setCurrencyState] = useState<Currency>(() => {
    try {
      const saved = localStorage.getItem('tiqsey_curr');
      if (saved) {
        const found = initialCatalog.find((c) => c.code === saved);
        if (found) return found;
      }
      const adminDefault = readStoredCurrencySettings()?.defaultCurrency;
      if (adminDefault) {
        const foundDefault = initialCatalog.find((c) => c.code === adminDefault);
        if (foundDefault) return foundDefault;
      }
    } catch {
      // Ignore
    }
    return initialCatalog[0]; // EUR
  });

  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('tiqsey_lang');
      if (saved) {
        const found = LANGUAGES.find((l) => l.code === saved);
        if (found) return found;
      }
      const adminLang = readStoredCurrencySettings()?.defaultLanguage;
      if (adminLang) {
        const foundAdmin = LANGUAGES.find((l) => l.code === adminLang);
        if (foundAdmin) return foundAdmin;
      }
    } catch {
      // Ignore
    }
    return LANGUAGES[0]; // English
  });

  const [, setTranslationsVersion] = useState(0);

  // Lazily load the active language dictionary if not already cached
  useEffect(() => {
    const code = language?.code || 'en';
    if (code === 'en' || hasLoadedTranslations(code)) return;
    let cancelled = false;
    loadLanguageTranslations(code).then(() => {
      if (!cancelled) {
        setTranslationsVersion((v) => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [language?.code]);

  const [detectedBrowserLanguage, setDetectedBrowserLanguage] = useState<Language | null>(null);
  const [showLanguagePrompt, setShowLanguagePrompt] = useState<boolean>(false);

  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('tiqsey_theme') as Theme;
      if (saved && ['light', 'dark', 'system'].includes(saved)) {
        return saved;
      }
    } catch {
      // Ignore
    }
    return 'light';
  });

  // Apply live exchange rates snapshot cleanly to state
  const applyExchangeRatesPayload = useCallback((payload: ExchangeRatesPayload | null | undefined) => {
    if (!payload || !payload.rates || typeof payload.rates !== 'object') {
      setExchangeRatesMeta((prev) => ({ ...prev, isLoading: false }));
      return;
    }

    const updatedCatalog = mergeCatalogWithLiveRates(payload.rates);
    setAllCurrencies(updatedCatalog);

    setCurrencyState((prev) => updatedCatalog.find((c) => c.code === prev.code) || prev);
    setDetectedLocalCurrency((prev) => updatedCatalog.find((c) => c.code === prev.code) || prev);

    setExchangeRatesMeta({
      updatedAt: payload.timestamp || null,
      source: payload.source || null,
      isLive: Boolean(payload.enabled && !payload.stale),
      isStale: Boolean(payload.stale),
      isLoading: false,
      currencyCount: Object.keys(payload.rates).length,
    });
  }, []);

  const fetchLiveExchangeRates = useCallback(
    async (force = false) => {
      if (!force) {
        const cached = readStoredExchangeRates();
        if (cached?.isFresh) {
          applyExchangeRatesPayload(cached.payload);
          return;
        }
      }

      try {
        const res = await fetchJsonSafely<{
          success?: boolean;
          enabled?: boolean;
          base?: string;
          rates?: Record<string, number> | null;
          timestamp?: string | null;
          cached?: boolean;
          stale?: boolean;
          source?: string | null;
          currencyCount?: number;
          refreshIntervalMinutes?: number;
        }>('/api/site/exchange-rates', { method: 'GET' });

        if (res.rateLimited || !res.ok || !res.data?.success) {
          setExchangeRatesMeta((prev) => ({ ...prev, isLoading: false }));
          return;
        }

        const payload: ExchangeRatesPayload = {
          enabled: Boolean(res.data.enabled),
          base: res.data.base || 'EUR',
          rates: res.data.rates || null,
          timestamp: res.data.timestamp || null,
          cached: Boolean(res.data.cached),
          stale: Boolean(res.data.stale),
          source: res.data.source || null,
          currencyCount: res.data.currencyCount || (res.data.rates ? Object.keys(res.data.rates).length : 0),
          refreshIntervalMinutes: res.data.refreshIntervalMinutes || 30,
          cachedAt: Date.now(),
        };

        if (payload.rates) {
          try {
            localStorage.setItem(EXCHANGE_RATES_STORAGE_KEY, JSON.stringify(payload));
          } catch {
            // Ignore storage errors
          }
        }
        applyExchangeRatesPayload(payload);
      } catch {
        setExchangeRatesMeta((prev) => ({ ...prev, isLoading: false }));
      }
    },
    [applyExchangeRatesPayload]
  );

  // Hydrate live exchange rates & listen for Admin config / integration updates
  useEffect(() => {
    const cached = readStoredExchangeRates();
    if (cached) {
      applyExchangeRatesPayload(cached.payload);
    }

    const onRatesUpdated = (event: Event) => {
      const detail = (event as CustomEvent<ExchangeRatesPayload>).detail;
      if (detail) {
        applyExchangeRatesPayload(detail);
      }
    };
    const onIntegrationsUpdated = () => {
      void fetchLiveExchangeRates(true);
    };
    const onCurrencySettingsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<PublicCurrencySettingsPayload>).detail;
      if (detail && typeof detail === 'object') {
        setAdminCurrencySettings(detail);
      }
    };

    window.addEventListener(EXCHANGE_RATES_UPDATED_EVENT, onRatesUpdated);
    window.addEventListener(PUBLIC_INTEGRATIONS_UPDATED_EVENT, onIntegrationsUpdated);
    window.addEventListener(CURRENCY_SETTINGS_UPDATED_EVENT, onCurrencySettingsUpdated);

    const isAdminContext =
      typeof window !== 'undefined' &&
      (window.location.hostname.toLowerCase().startsWith('admin.') ||
        window.location.pathname.startsWith('/secure-panel'));

    // Fetch live rates immediately if local cache is missing or stale (zero fake hardcoded fallback delay)
    if (!cached?.isFresh && !isAdminContext) {
      void fetchLiveExchangeRates(false);
    }

    return () => {
      window.removeEventListener(EXCHANGE_RATES_UPDATED_EVENT, onRatesUpdated);
      window.removeEventListener(PUBLIC_INTEGRATIONS_UPDATED_EVENT, onIntegrationsUpdated);
      window.removeEventListener(CURRENCY_SETTINGS_UPDATED_EVENT, onCurrencySettingsUpdated);
    };
  }, [applyExchangeRatesPayload, fetchLiveExchangeRates]);

  // If Admin disables the visitor's currently active currency, gracefully fall back to Admin default or EUR
  useEffect(() => {
    if (!currencies.some((c) => c.code === currency.code)) {
      const fallbackCode = adminCurrencySettings?.defaultCurrency || 'EUR';
      const next =
        currencies.find((c) => c.code === fallbackCode) ||
        currencies.find((c) => c.code === 'EUR') ||
        currencies[0];
      if (next) {
        setCurrencyState(next);
        try {
          localStorage.setItem('tiqsey_curr', next.code);
        } catch {
          // Ignore
        }
      }
    }
  }, [currencies, currency.code, adminCurrencySettings?.defaultCurrency]);

  // Independent browser language suggestion banner (NEVER overrides manual selection)
  useEffect(() => {
    if (adminCurrencySettings && adminCurrencySettings.showLanguageBanner === false) {
      setShowLanguagePrompt(false);
      return;
    }
    try {
      const dismissed = localStorage.getItem('tiqsey_lang_auto_prompt_dismissed');
      const manuallyOverridden = localStorage.getItem('tiqsey_lang_overridden');
      if (dismissed || manuallyOverridden) return;

      const browserLangs =
        Array.isArray(navigator.languages) && navigator.languages.length > 0
          ? navigator.languages
          : [navigator.language || ''];

      for (const raw of browserLangs) {
        const lower = String(raw || '').toLowerCase();
        const shortCode = lower.slice(0, 2);
        const match = LANGUAGES.find((l) => l.code === shortCode || l.code === lower);
        if (match) {
          if (match.code !== language.code) {
            setDetectedBrowserLanguage(match);
            setShowLanguagePrompt(true);
          }
          break;
        }
      }
    } catch {
      // Ignore detection errors
    }
  }, [language.code, adminCurrencySettings]);

  const dismissLanguagePrompt = useCallback(() => {
    setShowLanguagePrompt(false);
    try {
      localStorage.setItem('tiqsey_lang_auto_prompt_dismissed', 'true');
    } catch {
      // Ignore
    }
  }, []);

  const applyDetectedLanguage = useCallback(() => {
    if (detectedBrowserLanguage) {
      setLanguageState(detectedBrowserLanguage);
      try {
        localStorage.setItem('tiqsey_lang', detectedBrowserLanguage.code);
        localStorage.setItem('tiqsey_lang_overridden', 'true');
      } catch {
        // Ignore
      }
    }
    dismissLanguagePrompt();
  }, [detectedBrowserLanguage, dismissLanguagePrompt]);

  // First-visit visitor country detection -> suggest & auto-apply currency ONLY if not manually overridden
  useEffect(() => {
    const isAdminContext =
      typeof window !== 'undefined' &&
      (window.location.hostname.toLowerCase().startsWith('admin.') ||
        window.location.pathname.startsWith('/secure-panel'));
    if (isAdminContext) return;

    let cancelled = false;
    const alreadyCheckedGeo = (() => {
      try {
        return localStorage.getItem('tiqsey_geo_checked_v2') === 'true';
      } catch {
        return false;
      }
    })();

    if (alreadyCheckedGeo) return;

    const applyDetectedCurrencyCode = (code: string, countryCode: string | null) => {
      if (cancelled) return;
      if (countryCode) {
        setDetectedCountryCode(countryCode);
        try {
          localStorage.setItem('tiqsey_detected_country', countryCode);
        } catch {
          // Ignore
        }
      }

      const found = currencies.find((c) => c.code === code) || allCurrencies.find((c) => c.code === code);
      if (found) {
        setDetectedLocalCurrency(found);
        try {
          localStorage.setItem('tiqsey_detected_curr', found.code);
        } catch {
          // Ignore
        }

        const allowAutoApply = adminCurrencySettings?.autoDetectCurrency !== false;
        const userOverrode = (() => {
          try {
            return localStorage.getItem('tiqsey_curr_overridden') === 'true';
          } catch {
            return false;
          }
        })();
        const isEnabledInAdmin = currencies.some((c) => c.code === found.code);

        if (allowAutoApply && !userOverrode && isEnabledInAdmin) {
          setCurrencyState(found);
          try {
            localStorage.setItem('tiqsey_curr', found.code);
          } catch {
            // Ignore
          }
        }
      }

      try {
        localStorage.setItem('tiqsey_geo_checked_v2', 'true');
      } catch {
        // Ignore
      }
    };

    (async () => {
      try {
        const geoRes = await fetchJsonSafely<{
          success?: boolean;
          countryCode?: string | null;
          suggestedCurrency?: string | null;
        }>('/api/site/geo', { method: 'GET' });

        if (!cancelled && geoRes.ok && geoRes.data?.suggestedCurrency) {
          applyDetectedCurrencyCode(geoRes.data.suggestedCurrency, geoRes.data.countryCode || null);
          return;
        }
      } catch {
        // Fall through to client timezone/locale fallback
      }

      const fallbackCode = detectFallbackCurrencyCode();
      const regionPart = (navigator.language || '').split('-')[1]?.toUpperCase() || null;
      applyDetectedCurrencyCode(fallbackCode, regionPart);
    })();

    return () => {
      cancelled = true;
    };
  }, [currencies, allCurrencies, adminCurrencySettings?.autoDetectCurrency]);

  // Keep HTML lang & dir synchronized for RTL (Arabic) and accessibility
  useEffect(() => {
    const root = window.document.documentElement;
    root.lang = language.code;
    root.dir = language.dir || 'ltr';
  }, [language]);

  // Apply Dark/Light theme class
  useEffect(() => {
    const root = window.document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = (currentTheme: Theme) => {
      if (currentTheme === 'dark') {
        root.classList.add('dark');
      } else if (currentTheme === 'light') {
        root.classList.remove('dark');
      } else {
        root.classList.toggle('dark', mediaQuery.matches);
      }
    };

    applyTheme(theme);

    const handleChange = () => {
      if (theme === 'system') applyTheme('system');
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme]);

  const setCurrency = useCallback(
    (newCurr: Currency) => {
      const liveMatch = allCurrencies.find((c) => c.code === newCurr.code) || newCurr;
      setCurrencyState(liveMatch);
      try {
        localStorage.setItem('tiqsey_curr', liveMatch.code);
        localStorage.setItem('tiqsey_curr_overridden', 'true');
      } catch {
        // Ignore
      }
    },
    [allCurrencies]
  );

  const setLanguage = useCallback((newLang: Language) => {
    setLanguageState(newLang);
    setShowLanguagePrompt(false);
    try {
      localStorage.setItem('tiqsey_lang', newLang.code);
      localStorage.setItem('tiqsey_lang_overridden', 'true');
      localStorage.setItem('tiqsey_lang_auto_prompt_dismissed', 'true');
    } catch {
      // Ignore
    }
  }, []);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem('tiqsey_theme', newTheme);
    } catch {
      // Ignore
    }
  }, []);

  const activeLocale = language?.locale || language?.code || 'en-US';

  // Honest, localized exchange-rate timestamp (never hardcoded fake time)
  const exchangeRatesTimestamp = useMemo(() => {
    if (exchangeRatesMeta.isLoading && !exchangeRatesMeta.updatedAt) {
      return '';
    }
    if (!exchangeRatesMeta.updatedAt) {
      return '';
    }
    const parsedDate = new Date(exchangeRatesMeta.updatedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return '';
    }
    try {
      const now = new Date();
      const sameDay = parsedDate.toDateString() === now.toDateString();
      const formattedTime = new Intl.DateTimeFormat(activeLocale, {
        ...(sameDay ? {} : { month: 'short', day: 'numeric' }),
        hour: '2-digit',
        minute: '2-digit',
      }).format(parsedDate);
      const sourceLabel = exchangeRatesMeta.source || 'Live FX';
      return `${formattedTime} · ${sourceLabel}`;
    } catch {
      return `${parsedDate.toISOString().slice(11, 16)} UTC`;
    }
  }, [exchangeRatesMeta, activeLocale]);

  const formatAmountInCurrency = useCallback(
    (amount: number, targetCode: string, fallbackSymbol: string): string => {
      const digits = getCurrencyFractionDigits(targetCode);
      try {
        return new Intl.NumberFormat(activeLocale, {
          style: 'currency',
          currency: targetCode,
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(amount);
      } catch {
        return `${fallbackSymbol}${amount.toFixed(digits)}`;
      }
    },
    [activeLocale]
  );

  const formatBaseEur = useCallback(
    (amountEur: number): string => {
      return formatAmountInCurrency(amountEur, 'EUR', '€');
    },
    [formatAmountInCurrency]
  );

  const formatPrice = useCallback(
    (price: number, sourceCurrencyCode: string = 'EUR'): string => {
      const normalizedSource = (sourceCurrencyCode || 'EUR').toUpperCase();
      const sourceCurr =
        allCurrencies.find((c) => c.code === normalizedSource) ||
        allCurrencies.find((c) => c.code === 'EUR')!;

      // Convert source amount into EUR base cleanly
      const amountInEur =
        normalizedSource === 'EUR'
          ? price
          : sourceCurr.rate > 0
          ? price / sourceCurr.rate
          : price;

      // If visitor's selected currency has a verified live/cached rate, convert & format in selected locale
      if (currency.code === 'EUR') {
        return formatAmountInCurrency(amountInEur, 'EUR', '€');
      }
      if (currency.rate > 0 && currency.hasLiveRate !== false) {
        const converted = amountInEur * currency.rate;
        return formatAmountInCurrency(converted, currency.code, currency.symbol);
      }

      // Honest fallback: never multiply by fake hardcoded rate if live/cached FX is unavailable
      return formatAmountInCurrency(amountInEur, 'EUR', '€');
    },
    [allCurrencies, currency, formatAmountInCurrency]
  );

  const getDualPrice = useCallback(
    (price: number, sourceCurrencyCode: string = 'EUR'): DualPrice => {
      const normalizedSource = (sourceCurrencyCode || 'EUR').toUpperCase();
      const sourceCurr =
        allCurrencies.find((c) => c.code === normalizedSource) ||
        allCurrencies.find((c) => c.code === 'EUR')!;

      const baseAmount =
        normalizedSource === 'EUR'
          ? price
          : sourceCurr.rate > 0
          ? price / sourceCurr.rate
          : price;

      const hasValidRate = currency.code !== 'EUR' && currency.rate > 0 && currency.hasLiveRate !== false;
      const convertedAmount = hasValidRate ? baseAmount * currency.rate : baseAmount;
      const effectiveCode = hasValidRate ? currency.code : 'EUR';
      const effectiveSymbol = hasValidRate ? currency.symbol : '€';
      const effectiveRate = hasValidRate ? currency.rate : 1;

      const formattedConverted = formatAmountInCurrency(convertedAmount, effectiveCode, effectiveSymbol);
      const formattedBase = formatAmountInCurrency(baseAmount, 'EUR', '€');

      return {
        convertedAmount,
        formattedConverted,
        baseAmount,
        formattedBase,
        rate: effectiveRate,
        currencyCode: effectiveCode,
        baseCurrencyCode: 'EUR',
        isForeignCurrency: hasValidRate,
      };
    },
    [allCurrencies, currency, formatAmountInCurrency]
  );

  const t = useCallback(
    (
      key: string,
      defaultValOrParams?: string | Record<string, string | number>,
      params?: Record<string, string | number>
    ): string => {
      if (!key) return '';

      const langCode = language?.code || 'en';
      const dict = getCachedTranslations(langCode);
      const enDict = enTranslations;

      let defaultVal: string | undefined;
      let interpolationParams: Record<string, string | number> | undefined;

      if (typeof defaultValOrParams === 'object' && defaultValOrParams !== null) {
        interpolationParams = defaultValOrParams;
      } else if (typeof defaultValOrParams === 'string') {
        defaultVal = defaultValOrParams;
        interpolationParams = params;
      }

      let val = dict[key];

      if (!val && enDict[key]) {
        val = enDict[key];
      }

      if (!val && CATEGORY_TRANSLATION_MAP[key]) {
        const mappedKey = CATEGORY_TRANSLATION_MAP[key];
        val = dict[mappedKey] || enDict[mappedKey];
      }

      if (!val && REGION_TRANSLATION_MAP[key]) {
        const mappedKey = REGION_TRANSLATION_MAP[key];
        val = dict[mappedKey] || enDict[mappedKey];
      }

      if (!val && STATUS_TRANSLATION_MAP[key.toLowerCase()]) {
        const mappedKey = STATUS_TRANSLATION_MAP[key.toLowerCase()];
        val = dict[mappedKey] || enDict[mappedKey];
      }

      if (!val) {
        const lowerKey = key.toLowerCase();
        const foundKey = EN_VALUE_TO_KEY_MAP.get(lowerKey);
        if (foundKey) {
          val = dict[foundKey] || enDict[foundKey];
        }
      }

      if (!val) {
        val = defaultVal || key;
      }

      if (interpolationParams && typeof val === 'string') {
        for (const [pKey, pVal] of Object.entries(interpolationParams)) {
          val = val.replace(new RegExp(`\\{${pKey}\\}`, 'g'), String(pVal));
        }
      }

      return val;
    },
    [language?.code]
  );

  const translateCategory = useCallback((cat: string): string => t(cat), [t]);
  const translateRegion = useCallback((reg: string): string => t(reg), [t]);
  const translateStatus = useCallback((stat: string): string => t(stat), [t]);

  const refreshExchangeRates = useCallback(async () => {
    await fetchLiveExchangeRates(true);
  }, [fetchLiveExchangeRates]);

  return (
    <SettingsContext.Provider
      value={{
        currency,
        currencies,
        allCurrencies,
        detectedLocalCurrency,
        detectedCountryCode,
        language,
        languages: LANGUAGES,
        theme,
        exchangeRatesTimestamp,
        exchangeRatesMeta,
        detectedBrowserLanguage,
        showLanguagePrompt,
        dismissLanguagePrompt,
        applyDetectedLanguage,
        setCurrency,
        setLanguage,
        setTheme,
        refreshExchangeRates,
        formatPrice,
        formatBaseEur,
        getDualPrice,
        t,
        translateCategory,
        translateRegion,
        translateStatus,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
