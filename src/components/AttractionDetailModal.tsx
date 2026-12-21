import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Star, Calendar, Users, ChevronDown, ChevronUp, CheckCircle2, AlertCircle, 
  MapPin, Clock, Languages, Check, Flame, CreditCard, Sparkles, Ticket,
  Globe,
  Phone, ArrowLeft, Image, Smartphone, Zap, BookOpen, Compass, Info, RotateCcw, Map,
  MessageSquare, Plus, ChevronLeft, ChevronRight, ArrowRight, Heart, Share2, Copy, Mail, ExternalLink,
  Tag, ShieldCheck, Download, Images, LayoutGrid, PenLine, User, Minus, Lock
} from 'lucide-react';
import { useSettings, CURRENCIES } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { useWishlist } from '../contexts/WishlistContext';
import { downloadTicketVoucher } from '../utils/ticketDownloader';
import { processReviewPhotoFiles } from '../utils/reviewPhotos';
import {
  REVIEW_MIN_COMMENT_LENGTH,
  REVIEW_MAX_COMMENT_LENGTH,
  REVIEW_MAX_PHOTOS,
  computeActivityRatingStats,
  formatReviewDateLabel,
  parseReviewPhotosJson,
  type ReviewPhotoItem,
  type ReviewModerationStatus,
} from '../shared/reviewPolicy';
import { POPULAR_ATTRACTIONS } from '../data/mockData';
import { getDisplayProductId } from '../utils/productIdGenerator';
import { Attraction, Variant, BookingMode, AffiliateConfig } from '../types';
import { buildAffiliateUrl, recordAffiliateClick } from '../utils/affiliate';
import AttractionCard from './AttractionCard';
import { Breadcrumb, BreadcrumbItem } from './Breadcrumb';
import { Helmet } from 'react-helmet-async';
import { VisualListCustomerView } from '../admin/components/WysiwygEditor';
import { PayPalCheckoutButton, type PayPalCaptureResult } from './PayPalCheckoutButton';
import { buildBookingPortalUrl } from '../utils/appConfig';

const getDefaultPackageVisualListNotes = (pkg?: any, attraction?: any): string => {
  const attractionTitle = attraction?.name || "Amsterdam Canal Cruise";
  const pkgTitle = pkg?.name || "1-Hour Amsterdam Canal Cruise";
  
  return `<div class="visual-list-container space-y-6">
  <div class="visual-list-item">
    <h4 class="visual-list-title text-[#6b8299] dark:text-[#8cb4d2] text-[13px] font-bold tracking-wider uppercase mb-2">AGE POLICY</h4>
    <p class="visual-list-body text-slate-700 dark:text-slate-200 text-[14px] leading-relaxed">Adult tickets are applicable for visitors aged 17 years and above.</p>
  </div>
  <div class="visual-list-item pt-5 border-t border-slate-100 dark:border-slate-800">
    <h4 class="visual-list-title text-[#6b8299] dark:text-[#8cb4d2] text-[13px] font-bold tracking-wider uppercase mb-2">IMPORTANT NOTES</h4>
    <p class="visual-list-body text-slate-700 dark:text-slate-200 text-[14px] leading-relaxed">Prices of tickets for this attraction are higher than what is mentioned on the tickets due to a substantial peak in demand. The prices of tickets are a combination of basic ticket charges, high sourcing costs, last-minute acquiring costs, and taxes.</p>
  </div>
  <div class="visual-list-item pt-5 border-t border-slate-100 dark:border-slate-800">
    <h4 class="visual-list-title text-[#6b8299] dark:text-[#8cb4d2] text-[13px] font-bold tracking-wider uppercase mb-2">PRICE INCLUDES</h4>
    <p class="visual-list-body text-slate-700 dark:text-slate-200 text-[14px] leading-relaxed">Admission to ${pkgTitle || attractionTitle} permanent collection.</p>
  </div>
</div>`;
};

const COUNTRIES = [
  { name: 'Afghanistan', code: 'AF', dial: '+93' },
  { name: 'Albania', code: 'AL', dial: '+355' },
  { name: 'Algeria', code: 'DZ', dial: '+213' },
  { name: 'Andorra', code: 'AD', dial: '+376' },
  { name: 'Angola', code: 'AO', dial: '+244' },
  { name: 'Argentina', code: 'AR', dial: '+54' },
  { name: 'Armenia', code: 'AM', dial: '+374' },
  { name: 'Australia', code: 'AU', dial: '+61' },
  { name: 'Austria', code: 'AT', dial: '+43' },
  { name: 'Azerbaijan', code: 'AZ', dial: '+994' },
  { name: 'Bahamas', code: 'BS', dial: '+1-242' },
  { name: 'Bahrain', code: 'BH', dial: '+973' },
  { name: 'Bangladesh', code: 'BD', dial: '+880' },
  { name: 'Barbados', code: 'BB', dial: '+1-246' },
  { name: 'Belarus', code: 'BY', dial: '+375' },
  { name: 'Belgium', code: 'BE', dial: '+32' },
  { name: 'Belize', code: 'BZ', dial: '+501' },
  { name: 'Benin', code: 'BJ', dial: '+229' },
  { name: 'Bhutan', code: 'BT', dial: '+975' },
  { name: 'Bolivia', code: 'BO', dial: '+591' },
  { name: 'Bosnia and Herzegovina', code: 'BA', dial: '+387' },
  { name: 'Botswana', code: 'BW', dial: '+267' },
  { name: 'Brazil', code: 'BR', dial: '+55' },
  { name: 'Brunei', code: 'BN', dial: '+673' },
  { name: 'Bulgaria', code: 'BG', dial: '+359' },
  { name: 'Burkina Faso', code: 'BF', dial: '+226' },
  { name: 'Burundi', code: 'BI', dial: '+257' },
  { name: 'Cambodia', code: 'KH', dial: '+855' },
  { name: 'Cameroon', code: 'CM', dial: '+237' },
  { name: 'Canada', code: 'CA', dial: '+1' },
  { name: 'Cape Verde', code: 'CV', dial: '+238' },
  { name: 'Central African Republic', code: 'CF', dial: '+236' },
  { name: 'Chad', code: 'TD', dial: '+235' },
  { name: 'Chile', code: 'CL', dial: '+56' },
  { name: 'China', code: 'CN', dial: '+86' },
  { name: 'Colombia', code: 'CO', dial: '+57' },
  { name: 'Comoros', code: 'KM', dial: '+269' },
  { name: 'Congo', code: 'CG', dial: '+242' },
  { name: 'Costa Rica', code: 'CR', dial: '+506' },
  { name: 'Croatia', code: 'HR', dial: '+385' },
  { name: 'Cuba', code: 'CU', dial: '+53' },
  { name: 'Cyprus', code: 'CY', dial: '+357' },
  { name: 'Czech Republic', code: 'CZ', dial: '+420' },
  { name: 'Denmark', code: 'DK', dial: '+45' },
  { name: 'Djibouti', code: 'DJ', dial: '+253' },
  { name: 'Dominica', code: 'DM', dial: '+1-767' },
  { name: 'Dominican Republic', code: 'DO', dial: '+1-809' },
  { name: 'Ecuador', code: 'EC', dial: '+593' },
  { name: 'Egypt', code: 'EG', dial: '+20' },
  { name: 'El Salvador', code: 'SV', dial: '+503' },
  { name: 'Equatorial Guinea', code: 'GQ', dial: '+240' },
  { name: 'Eritrea', code: 'ER', dial: '+291' },
  { name: 'Estonia', code: 'EE', dial: '+372' },
  { name: 'Eswatini', code: 'SZ', dial: '+268' },
  { name: 'Ethiopia', code: 'ET', dial: '+251' },
  { name: 'Fiji', code: 'FJ', dial: '+679' },
  { name: 'Finland', code: 'FI', dial: '+358' },
  { name: 'France', code: 'FR', dial: '+33' },
  { name: 'Gabon', code: 'GA', dial: '+241' },
  { name: 'Gambia', code: 'GM', dial: '+220' },
  { name: 'Georgia', code: 'GE', dial: '+995' },
  { name: 'Germany', code: 'DE', dial: '+49' },
  { name: 'Ghana', code: 'GH', dial: '+233' },
  { name: 'Greece', code: 'GR', dial: '+30' },
  { name: 'Grenada', code: 'GD', dial: '+1-473' },
  { name: 'Guatemala', code: 'GT', dial: '+502' },
  { name: 'Guinea', code: 'GN', dial: '+224' },
  { name: 'Guyana', code: 'GY', dial: '+592' },
  { name: 'Haiti', code: 'HT', dial: '+509' },
  { name: 'Honduras', code: 'HN', dial: '+504' },
  { name: 'Hong Kong', code: 'HK', dial: '+852' },
  { name: 'Hungary', code: 'HU', dial: '+36' },
  { name: 'Iceland', code: 'IS', dial: '+354' },
  { name: 'India', code: 'IN', dial: '+91' },
  { name: 'Indonesia', code: 'ID', dial: '+62' },
  { name: 'Iran', code: 'IR', dial: '+98' },
  { name: 'Iraq', code: 'IQ', dial: '+964' },
  { name: 'Ireland', code: 'IE', dial: '+353' },
  { name: 'Israel', code: 'IL', dial: '+972' },
  { name: 'Italy', code: 'IT', dial: '+39' },
  { name: 'Jamaica', code: 'JM', dial: '+1-876' },
  { name: 'Japan', code: 'JP', dial: '+81' },
  { name: 'Jordan', code: 'JO', dial: '+962' },
  { name: 'Kazakhstan', code: 'KZ', dial: '+7' },
  { name: 'Kenya', code: 'KE', dial: '+254' },
  { name: 'Kiribati', code: 'KI', dial: '+686' },
  { name: 'Kuwait', code: 'KW', dial: '+965' },
  { name: 'Kyrgyzstan', code: 'KG', dial: '+996' },
  { name: 'Laos', code: 'LA', dial: '+856' },
  { name: 'Latvia', code: 'LV', dial: '+371' },
  { name: 'Lebanon', code: 'LB', dial: '+961' },
  { name: 'Lesotho', code: 'LS', dial: '+266' },
  { name: 'Liberia', code: 'LR', dial: '+231' },
  { name: 'Libya', code: 'LY', dial: '+218' },
  { name: 'Liechtenstein', code: 'LI', dial: '+423' },
  { name: 'Lithuania', code: 'LT', dial: '+370' },
  { name: 'Luxembourg', code: 'LU', dial: '+352' },
  { name: 'Macau', code: 'MO', dial: '+853' },
  { name: 'Madagascar', code: 'MG', dial: '+261' },
  { name: 'Malawi', code: 'MW', dial: '+265' },
  { name: 'Malaysia', code: 'MY', dial: '+60' },
  { name: 'Maldives', code: 'MV', dial: '+960' },
  { name: 'Mali', code: 'ML', dial: '+223' },
  { name: 'Malta', code: 'MT', dial: '+356' },
  { name: 'Marshall Islands', code: 'MH', dial: '+692' },
  { name: 'Mauritania', code: 'MR', dial: '+222' },
  { name: 'Mauritius', code: 'MU', dial: '+230' },
  { name: 'Mexico', code: 'MX', dial: '+52' },
  { name: 'Micronesia', code: 'FM', dial: '+691' },
  { name: 'Moldova', code: 'MD', dial: '+373' },
  { name: 'Monaco', code: 'MC', dial: '+377' },
  { name: 'Mongolia', code: 'MN', dial: '+976' },
  { name: 'Montenegro', code: 'ME', dial: '+382' },
  { name: 'Morocco', code: 'MA', dial: '+212' },
  { name: 'Mozambique', code: 'MZ', dial: '+258' },
  { name: 'Myanmar', code: 'MM', dial: '+95' },
  { name: 'Namibia', code: 'NA', dial: '+264' },
  { name: 'Nauru', code: 'NR', dial: '+674' },
  { name: 'Nepal', code: 'NP', dial: '+977' },
  { name: 'Netherlands', code: 'NL', dial: '+31' },
  { name: 'New Zealand', code: 'NZ', dial: '+64' },
  { name: 'Nicaragua', code: 'NI', dial: '+505' },
  { name: 'Niger', code: 'NE', dial: '+227' },
  { name: 'Nigeria', code: 'NG', dial: '+234' },
  { name: 'North Korea', code: 'KP', dial: '+850' },
  { name: 'North Macedonia', code: 'MK', dial: '+389' },
  { name: 'Norway', code: 'NO', dial: '+47' },
  { name: 'Oman', code: 'OM', dial: '+968' },
  { name: 'Pakistan', code: 'PK', dial: '+92' },
  { name: 'Palau', code: 'PW', dial: '+680' },
  { name: 'Palestine', code: 'PS', dial: '+970' },
  { name: 'Panama', code: 'PA', dial: '+507' },
  { name: 'Papua New Guinea', code: 'PG', dial: '+675' },
  { name: 'Paraguay', code: 'PY', dial: '+595' },
  { name: 'Peru', code: 'PE', dial: '+51' },
  { name: 'Philippines', code: 'PH', dial: '+63' },
  { name: 'Poland', code: 'PL', dial: '+48' },
  { name: 'Portugal', code: 'PT', dial: '+351' },
  { name: 'Qatar', code: 'QA', dial: '+974' },
  { name: 'Romania', code: 'RO', dial: '+40' },
  { name: 'Russia', code: 'RU', dial: '+7' },
  { name: 'Rwanda', code: 'RW', dial: '+250' },
  { name: 'Saint Kitts and Nevis', code: 'KN', dial: '+1-869' },
  { name: 'Saint Lucia', code: 'LC', dial: '+1-758' },
  { name: 'Saint Vincent', code: 'VC', dial: '+1-784' },
  { name: 'Samoa', code: 'WS', dial: '+685' },
  { name: 'San Marino', code: 'SM', dial: '+378' },
  { name: 'Sao Tome and Principe', code: 'ST', dial: '+239' },
  { name: 'Saudi Arabia', code: 'SA', dial: '+966' },
  { name: 'Senegal', code: 'SN', dial: '+221' },
  { name: 'Serbia', code: 'RS', dial: '+381' },
  { name: 'Seychelles', code: 'SC', dial: '+248' },
  { name: 'Sierra Leone', code: 'SL', dial: '+232' },
  { name: 'Singapore', code: 'SG', dial: '+65' },
  { name: 'Slovakia', code: 'SK', dial: '+421' },
  { name: 'Slovenia', code: 'SI', dial: '+386' },
  { name: 'Solomon Islands', code: 'SB', dial: '+677' },
  { name: 'Somalia', code: 'SO', dial: '+252' },
  { name: 'South Africa', code: 'ZA', dial: '+27' },
  { name: 'South Korea', code: 'KR', dial: '+82' },
  { name: 'South Sudan', code: 'SS', dial: '+211' },
  { name: 'Spain', code: 'ES', dial: '+34' },
  { name: 'Sri Lanka', code: 'LK', dial: '+94' },
  { name: 'Sudan', code: 'SD', dial: '+249' },
  { name: 'Suriname', code: 'SR', dial: '+597' },
  { name: 'Sweden', code: 'SE', dial: '+46' },
  { name: 'Switzerland', code: 'CH', dial: '+41' },
  { name: 'Syria', code: 'SY', dial: '+963' },
  { name: 'Taiwan', code: 'TW', dial: '+886' },
  { name: 'Tajikistan', code: 'TJ', dial: '+992' },
  { name: 'Tanzania', code: 'TZ', dial: '+255' },
  { name: 'Thailand', code: 'TH', dial: '+66' },
  { name: 'Timor-Leste', code: 'TL', dial: '+670' },
  { name: 'Togo', code: 'TG', dial: '+228' },
  { name: 'Tonga', code: 'TO', dial: '+676' },
  { name: 'Trinidad and Tobago', code: 'TT', dial: '+1-868' },
  { name: 'Tunisia', code: 'TN', dial: '+216' },
  { name: 'Turkey', code: 'TR', dial: '+90' },
  { name: 'Turkmenistan', code: 'TM', dial: '+993' },
  { name: 'Tuvalu', code: 'TV', dial: '+688' },
  { name: 'Uganda', code: 'UG', dial: '+256' },
  { name: 'Ukraine', code: 'UA', dial: '+380' },
  { name: 'United Arab Emirates', code: 'AE', dial: '+971' },
  { name: 'United Kingdom', code: 'GB', dial: '+44' },
  { name: 'United States', code: 'US', dial: '+1' },
  { name: 'Uruguay', code: 'UY', dial: '+598' },
  { name: 'Uzbekistan', code: 'UZ', dial: '+998' },
  { name: 'Vanuatu', code: 'VU', dial: '+678' },
  { name: 'Vatican City', code: 'VA', dial: '+39' },
  { name: 'Venezuela', code: 'VE', dial: '+58' },
  { name: 'Vietnam', code: 'VN', dial: '+84' },
  { name: 'Yemen', code: 'YE', dial: '+967' },
  { name: 'Zambia', code: 'ZM', dial: '+260' },
  { name: 'Zimbabwe', code: 'ZW', dial: '+263' }
];

const getOperatingDays = (attr?: Attraction): number[] => {
  if (attr?.operatingDays && attr.operatingDays.length > 0) {
    const map: Record<string, number> = { "Sunday": 0, "Monday": 1, "Tuesday": 2, "Wednesday": 3, "Thursday": 4, "Friday": 5, "Saturday": 6 };
    return attr.operatingDays.map(d => map[d]).filter(d => d !== undefined);
  }
  const str = attr?.openingHours || "";
  let daysPart = str.includes(":") ? str.split(":")[0].trim().toLowerCase() : str.trim().toLowerCase();
  
  if (daysPart.includes("daily")) return [0, 1, 2, 3, 4, 5, 6];
  if (daysPart.includes("weekdays") || daysPart.includes("mon-fri") || daysPart.includes("mon - fri")) return [1, 2, 3, 4, 5];
  if (daysPart.includes("weekends") || daysPart.includes("sat-sun") || daysPart.includes("sat - sun")) return [0, 6];
  
  const map: Record<string, number> = { "sunday": 0, "monday": 1, "tuesday": 2, "wednesday": 3, "thursday": 4, "friday": 5, "saturday": 6, "sun": 0, "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6 };
  const res: number[] = [];
  Object.keys(map).forEach(key => {
    if (daysPart.includes(key)) res.push(map[key]);
  });
  if (res.length > 0) return Array.from(new Set(res));
  return [0, 1, 2, 3, 4, 5, 6]; 
};

interface Props {
  attractionId: string;
  onClose: () => void;
  onNavigateToBookings?: () => void;
  onViewAttraction?: (id: string) => void;
  onNavigateToDestination?: (city: string, category?: string) => void;
  onNavigateToHome?: () => void;
}

export default function AttractionDetailModal({ 
  attractionId, 
  onClose, 
  onNavigateToBookings, 
  onViewAttraction,
  onNavigateToDestination,
  onNavigateToHome
}: Props) {
  const {
    formatPrice,
    formatBaseEur,
    getDualPrice,
    allCurrencies,
    exchangeRatesTimestamp,
    language,
    t,
    translateCategory,
    currency,
  } = useSettings();
  const { user, addBooking, setAuthModalOpen, submitReview } = useAuth();
  const { toggleWishlist, isWishlisted } = useWishlist();

  const formatPriceScreenshotWay = (val: number) => {
    return formatPrice(val, 'EUR');
  };

  const formatLocalPrice = (priceInEur: number) => {
    if (!attraction || !attraction.currency) return null;
    const targetCode = attraction.currency.toUpperCase();
    if (targetCode === currency.code.toUpperCase()) return null;

    const localCurrObj = allCurrencies.find((c) => c.code === targetCode);
    if (!localCurrObj || localCurrObj.rate <= 0) return null;

    const rounded = Math.round(priceInEur * localCurrObj.rate);
    const locale = language.locale || language.code || 'en-US';
    try {
      const formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: localCurrObj.code,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(rounded);
      return `(${t('approxLabel', 'approx.')} ${formatted})`;
    } catch {
      return `(${t('approxLabel', 'approx.')} ${localCurrObj.code} ${rounded.toLocaleString(locale)})`;
    }
  };

  const TIMEZONE_TO_IANA: Record<string, string> = {
    "GMT Standard Time": "Europe/London",
    "Greenwich Standard Time": "Atlantic/Reykjavik",
    "W. Europe Standard Time": "Europe/Berlin",
    "Central Europe Standard Time": "Europe/Prague",
    "Romance Standard Time": "Europe/Paris",
    "Central European Standard Time": "Europe/Warsaw",
    "FLE Standard Time": "Europe/Kyiv",
    "GTB Standard Time": "Europe/Athens",
    "E. Europe Standard Time": "Europe/Bucharest",
    "Eastern Standard Time": "America/New_York",
    "Central Standard Time": "America/Chicago",
    "Mountain Standard Time": "America/Denver",
    "Pacific Standard Time": "America/Los_Angeles",
    "Hawaiian Standard Time": "Pacific/Honolulu",
    "Arab Standard Time": "Asia/Riyadh",
    "Arabian Standard Time": "Asia/Dubai",
    "India Standard Time": "Asia/Kolkata",
    "Singapore Standard Time": "Asia/Singapore",
    "Tokyo Standard Time": "Asia/Tokyo",
    "China Standard Time": "Asia/Shanghai",
    "AUS Eastern Standard Time": "Australia/Sydney",
    "E. South America Standard Time": "America/Sao_Paulo",
    "South Africa Standard Time": "Africa/Johannesburg",
    "Egypt Standard Time": "Africa/Cairo",
    "Israel Standard Time": "Asia/Jerusalem",
    "Türkiye Standard Time": "Europe/Istanbul",
    "UTC": "UTC",
  };

  const normalizeTimezoneToIANA = (tz?: string): string => {
    if (!tz) return "Europe/London";
    const trimmed = tz.trim();
    if (TIMEZONE_TO_IANA[trimmed]) return TIMEZONE_TO_IANA[trimmed];
    try {
      Intl.DateTimeFormat(undefined, { timeZone: trimmed });
      return trimmed;
    } catch {
      return "Europe/London";
    }
  };

  // Timezone-aware date and slot calculations
  const getLocalTodayInTimezone = (tz?: string) => {
    try {
      const validTz = normalizeTimezoneToIANA(tz);
      const d = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: validTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      const parts = formatter.formatToParts(d);
      const year = parseInt(parts.find(p => p.type === 'year')?.value || '0', 10);
      const month = parseInt(parts.find(p => p.type === 'month')?.value || '0', 10) - 1;
      const day = parseInt(parts.find(p => p.type === 'day')?.value || '0', 10);
      
      const localToday = new Date(year, month, day);
      return localToday;
    } catch (e) {
      const today = new Date();
      today.setHours(0,0,0,0);
      return today;
    }
  };

  const getLocalCurrentTimeInTimezone = (tz?: string) => {
    try {
      const validTz = normalizeTimezoneToIANA(tz);
      const d = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: validTz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
      const parts = formatter.formatToParts(d);
      const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0', 10);
      const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
      return { hour, minute };
    } catch (e) {
      const d = new Date();
      return { hour: d.getHours(), minute: d.getMinutes() };
    }
  };

  const parseTimeSlot = (timeStr: string) => {
    const match = timeStr.match(/^(\d+):(\d+)\s*(AM|PM)$/i);
    if (!match) return { hour: 0, minute: 0 };
    let hour = parseInt(match[1], 10);
    const minute = parseInt(match[2], 10);
    const ampm = match[3].toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return { hour, minute };
  };
  
  const findAttraction = (id: string): Attraction | undefined => {
    if (!id) return undefined;
    const trimmed = id.trim();
    let decoded = trimmed.toLowerCase();
    try {
      decoded = decodeURIComponent(trimmed).trim().replace(/^\/+|\/+$/g, '').toLowerCase();
    } catch {
      decoded = trimmed.replace(/^\/+|\/+$/g, '').toLowerCase();
    }
    return (
      POPULAR_ATTRACTIONS.find(a => a.id === trimmed) ||
      POPULAR_ATTRACTIONS.find(a => a.productId === trimmed) ||
      POPULAR_ATTRACTIONS.find(a => a.customSlug && a.customSlug.trim().replace(/^\/+|\/+$/g, '').toLowerCase() === decoded) ||
      POPULAR_ATTRACTIONS.find(a => getDisplayProductId(a).toLowerCase() === decoded) ||
      POPULAR_ATTRACTIONS.find(a => a.id.toLowerCase() === decoded) ||
      POPULAR_ATTRACTIONS.find(a => a.productId?.toLowerCase() === decoded) ||
      POPULAR_ATTRACTIONS.find(a => a.name.toLowerCase() === decoded)
    );
  };

  const getInitialBookingDate = (attr?: Attraction): string => {
    const tz = normalizeTimezoneToIANA(attr?.timezone);
    const today = getLocalTodayInTimezone(tz);
    const opDays = getOperatingDays(attr);
    
    for (let offset = 0; offset <= 30; offset++) {
      const candidate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      const dayOfWeek = candidate.getDay();
      if (opDays.includes(dayOfWeek)) {
        if (offset === 0 && attr?.leadTimeEnabled && !attr?.allowLastMinuteBooking) {
          const { hour: curH, minute: curM } = getLocalCurrentTimeInTimezone(tz);
          const lastSlotMinutes = 16 * 60 + 30;
          let leadMin = 0;
          if (attr.leadTimeUnit === 'minutes') leadMin = attr.leadTimeValue || 0;
          else if (attr.leadTimeUnit === 'hours') leadMin = (attr.leadTimeValue || 0) * 60;
          else if (attr.leadTimeUnit === 'days') leadMin = (attr.leadTimeValue || 0) * 24 * 60;
          if (lastSlotMinutes - (curH * 60 + curM) < leadMin) {
            continue;
          }
        }
        const y = candidate.getFullYear();
        const m = String(candidate.getMonth() + 1).padStart(2, '0');
        const d = String(candidate.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    }
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const [attraction, setAttraction] = useState<Attraction | undefined>(() => {
    return findAttraction(attractionId);
  });

  const [bookingDate, setBookingDate] = useState<string>(() => {
    const attr = findAttraction(attractionId);
    return getInitialBookingDate(attr);
  });
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('11:00 AM');
  const [isTimeSlotExpanded, setIsTimeSlotExpanded] = useState(false);

  useEffect(() => {
    setAttraction(findAttraction(attractionId));
  }, [attractionId]);

  useEffect(() => {
    const handleUpdate = () => {
      setAttraction(findAttraction(attractionId));
    };
    window.addEventListener("tiqsey_attractions_updated", handleUpdate);
    return () => window.removeEventListener("tiqsey_attractions_updated", handleUpdate);
  }, [attractionId]);

  const operatingDays = useMemo(() => getOperatingDays(attraction), [attraction]);

  const dynamicPackages = useMemo(() => {
    if (!attraction) return [];
    
    // Clean up the attraction name if it ends with ":" or has "Ticket" already
    const cleanName = attraction.name.includes(':') 
      ? attraction.name.split(':')[0] 
      : attraction.name.replace(/Entrance Tickets|Entrance Ticket|Tickets|Ticket/gi, '').trim();

    const basePrice = attraction.discountPrice || attraction.price;

    if (attraction.variants && Array.isArray(attraction.variants) && attraction.variants.length > 0) {
      return attraction.variants
        .filter((v): v is Variant => Boolean(v && typeof v === 'object'))
        .map((v) => {
        // Find matching rule for selected date & timeslot
        const matchedRule = v.rules?.find(
          r => r.date === bookingDate && 
          (r.timeSlot.toLowerCase() === selectedTimeSlot.toLowerCase() || 
           r.timeSlot.toLowerCase() === 'all' || 
           r.timeSlot.toLowerCase() === 'all day' ||
           r.timeSlot === '')
        );

        // Calculate priceOffset so that basePrice + priceOffset = rule.price (or basePrice if no rule)
        const targetPrice = matchedRule ? matchedRule.price : basePrice;
        const priceOffset = targetPrice - basePrice;

        const descParts = [];
        if (v.agePolicy) descParts.push(`Age Policy: ${v.agePolicy}`);
        if (v.priceIncludes) descParts.push(`Includes: ${v.priceIncludes}`);
        if (v.notes) descParts.push(`Notes: ${v.notes}`);
        if (v.otherDetails) descParts.push(`Details: ${v.otherDetails}`);
        
        const description = descParts.length > 0 
          ? descParts.join(' | ') 
          : `Custom ticket variant: ${v.name || 'Standard'}`;

        const inventoryText = matchedRule 
          ? ` (${matchedRule.inventory} remaining)` 
          : '';

        return {
          id: v.id || `variant-${Math.random().toString(36).substring(2, 7)}`,
          listName: (v.name || 'Standard Admission') + inventoryText,
          name: v.name || 'Standard Admission',
          shortName: v.name || 'Standard Admission',
          priceOffset,
          couponDiscount: matchedRule ? 0 : 3.80,
          description,
          duration: attraction.duration || 'Flexible',
          inventory: matchedRule ? matchedRule.inventory : undefined,
          agePolicy: v.agePolicy,
          priceIncludes: v.priceIncludes,
          notes: v.notes,
          otherDetails: v.otherDetails,
          bookingMode: (v.bookingMode || attraction?.bookingMode || 'manual') as BookingMode,
          affiliateUrl: v.affiliateUrl || attraction?.affiliateConfig?.affiliateUrl,
          affiliateConfig: v.affiliateConfig || attraction?.affiliateConfig,
          rawVariant: v
        };
      });
    }

    return [
      { 
        id: 'general', 
        listName: "1-Day Admission Ticket",
        name: `${cleanName} – Same Day Entry Ticket (Instant Confirmation & Guaranteed Admission)`, 
        shortName: `${cleanName} Entry Ticket`,
        priceOffset: 0,
        couponDiscount: 3.80,
        description: `Admission to ${cleanName} permanent collection. Timed entry slots guarantee immediate access without waiting.`,
        duration: '2 Hours',
        inventory: undefined,
        bookingMode: (attraction?.bookingMode || 'manual') as BookingMode,
        affiliateUrl: attraction?.affiliateConfig?.affiliateUrl,
        affiliateConfig: attraction?.affiliateConfig,
        rawVariant: undefined
      },
      { 
        id: 'non-stop-2day', 
        listName: "Non-stop 2-Day Admission Ticket",
        name: `${cleanName} – Non-stop 2-Day Admission Ticket (Fast Track Entry)`, 
        shortName: `${cleanName} 2-Day Fast Track`,
        priceOffset: Math.round(basePrice * 0.15),
        couponDiscount: 4.36,
        description: `Experience two days of unrestricted exploration with fast-track admission past standard queues.`,
        duration: 'Flexible 48 Hours',
        inventory: undefined,
        bookingMode: (attraction?.bookingMode || 'manual') as BookingMode,
        affiliateUrl: attraction?.affiliateConfig?.affiliateUrl,
        affiliateConfig: attraction?.affiliateConfig,
        rawVariant: undefined
      },
      { 
        id: '2day-7days', 
        listName: "2-Day Admission Ticket (2 Visits within 7 Days)",
        name: `${cleanName} – 2-Day Admission Ticket (2 Visits within 7 Days)`, 
        shortName: `${cleanName} 2-Visit Pass`,
        priceOffset: Math.round(basePrice * 0.45),
        couponDiscount: 5.52,
        description: `Visit twice at any time within a 7-day period. Perfect for paced discovery of temporary galleries.`,
        duration: '7 Days Validity',
        inventory: undefined,
        bookingMode: (attraction?.bookingMode || 'manual') as BookingMode,
        affiliateUrl: attraction?.affiliateConfig?.affiliateUrl,
        affiliateConfig: attraction?.affiliateConfig,
        rawVariant: undefined
      }
    ];
  }, [attraction, bookingDate, selectedTimeSlot]);

  const [guestCount, setGuestCount] = useState(2); // default to 2 like the image
  const [childCount, setChildCount] = useState(0);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [expandedPackageId, setExpandedPackageId] = useState<string | null>(null);

  const selectedPackage = useMemo(() => {
    return (
      dynamicPackages.find(p => p && p.id === selectedPackageId) || 
      dynamicPackages[0] || 
      { 
        id: 'general', 
        name: 'General Admission Entrance Ticket', 
        priceOffset: 0,
        bookingMode: (attraction?.bookingMode || 'manual') as BookingMode,
        affiliateConfig: attraction?.affiliateConfig,
        affiliateUrl: attraction?.affiliateConfig?.affiliateUrl,
        rawVariant: undefined
      }
    );
  }, [dynamicPackages, selectedPackageId, attraction]);

  const [showPackageDropdown, setShowPackageDropdown] = useState(false);
  const [showGuestsDropdown, setShowGuestsDropdown] = useState(false);
  const [showCalendarDropdown, setShowCalendarDropdown] = useState(false);

  const [calendarYear, setCalendarYear] = useState(() => {
    if (bookingDate && /^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
      return parseInt(bookingDate.split('-')[0], 10);
    }
    return new Date().getFullYear();
  });
  const [calendarMonth, setCalendarMonth] = useState(() => {
    if (bookingDate && /^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
      return parseInt(bookingDate.split('-')[1], 10) - 1;
    }
    return new Date().getMonth();
  });

  const MONTH_NAMES = useMemo(() => [
    "January", "February", "March", "April", "May", "June", 
    "July", "August", "September", "October", "November", "December"
  ], []);

  const handlePrevMonth = () => {
    setCalendarMonth((prev) => {
      if (prev === 0) {
        setCalendarYear((y) => y - 1);
        return 11;
      }
      return prev - 1;
    });
  };

  const handleNextMonth = () => {
    setCalendarMonth((prev) => {
      if (prev === 11) {
        setCalendarYear((y) => y + 1);
        return 0;
      }
      return prev + 1;
    });
  };

  const daysInMonth = useMemo(() => {
    return new Date(calendarYear, calendarMonth + 1, 0).getDate();
  }, [calendarYear, calendarMonth]);

  const firstDayOfWeek = useMemo(() => {
    return new Date(calendarYear, calendarMonth, 1).getDay();
  }, [calendarYear, calendarMonth]);

  const calendarDays = useMemo(() => {
    const days = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      days.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i);
    }
    return days;
  }, [daysInMonth, firstDayOfWeek]);

  const handleSelectDay = (day: number) => {
    const monthStr = String(calendarMonth + 1).padStart(2, '0');
    const dayStr = String(day).padStart(2, '0');
    setBookingDate(`${calendarYear}-${monthStr}-${dayStr}`);
    setShowCalendarDropdown(false);
    setIsTimeSlotExpanded(true);
  };

  const formattedDate = useMemo(() => {
    if (!bookingDate) return 'Select travel date';
    const split = bookingDate.split('-');
    if (split.length !== 3) return bookingDate;
    const y = parseInt(split[0]);
    const m = parseInt(split[1]) - 1;
    const d = parseInt(split[2]);
    const dateObj = new Date(y, m, d);
    return dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }, [bookingDate]);
  
  const [travelerFirstName, setTravelerFirstName] = useState(() => {
    if (user?.name) {
      const parts = user.name.split(' ');
      return parts[0] || '';
    }
    return '';
  });
  const [travelerLastName, setTravelerLastName] = useState(() => {
    if (user?.name) {
      const parts = user.name.split(' ');
      return parts.slice(1).join(' ') || '';
    }
    return '';
  });
  const [guestEmail, setGuestEmail] = useState(user?.email || '');
  const [travelerCountry, setTravelerCountry] = useState('United States');
  const [travelerCountryCode, setTravelerCountryCode] = useState('+1');
  const [travelerPhoneNumber, setTravelerPhoneNumber] = useState('');

  interface AdditionalPassenger {
    type: 'Adult' | 'Child';
    index: number;
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
  }

  const [additionalPassengers, setAdditionalPassengers] = useState<AdditionalPassenger[]>([]);

  useEffect(() => {
    const extraAdults = Math.max(0, guestCount - 1);
    const children = childCount;
    
    setAdditionalPassengers(prev => {
      const updated: AdditionalPassenger[] = [];
      
      // Keep existing adult inputs as much as possible
      for (let i = 0; i < extraAdults; i++) {
        const existing = prev.find(p => p.type === 'Adult' && p.index === i + 2);
        updated.push({
          type: 'Adult',
          index: i + 2,
          firstName: existing?.firstName || '',
          lastName: existing?.lastName || '',
        });
      }
      
      // Keep existing child inputs as much as possible
      for (let i = 0; i < children; i++) {
        const existing = prev.find(p => p.type === 'Child' && p.index === i + 1);
        updated.push({
          type: 'Child',
          index: i + 1,
          firstName: existing?.firstName || '',
          lastName: existing?.lastName || '',
          dateOfBirth: existing?.dateOfBirth || '',
        });
      }
      
      return updated;
    });
  }, [guestCount, childCount]);
  
  const [availabilityChecked, setAvailabilityChecked] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<any>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [highlightPackages, setHighlightPackages] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'paypal' | 'direct'>('paypal');
  const [paypalAvailable, setPaypalAvailable] = useState<boolean>(false);

  const [allBookings, setAllBookings] = useState<any[]>([]);

  useEffect(() => {
    const fetchAllBookings = async () => {
      try {
        const { fetchJsonSafely } = await import('../utils/safeFetch');
        const res = await fetchJsonSafely<{ success?: boolean; bookings?: any[] }>(
          `/api/bookings/availability?attractionId=${encodeURIComponent(attractionId)}`
        );
        if (res.isJson && res.ok && res.data?.success && Array.isArray(res.data.bookings)) {
          setAllBookings(res.data.bookings);
          return;
        }
        const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.from('bookings').select('*');
          if (!error && Array.isArray(data)) {
            setAllBookings(
              data.map((b: any) => ({
                id: b.id,
                attractionId: b.attraction_id || b.attractionId || '',
                attractionName: b.attraction_name || b.attractionName || '',
                bookingDate: b.booking_date || b.bookingDate || '',
                timeslot: b.timeslot || '',
                status: b.status || 'confirmed',
                ticketsCount: Number(b.tickets_count || b.ticketsCount || 1),
              }))
            );
          }
        }
      } catch {
        // Offline fallback
      }
    };
    fetchAllBookings();
  }, [attractionId]);

  const getBookedTicketsCount = (variantName: string, date: string, slot: string) => {
    let count = 0;
    allBookings.forEach(b => {
      if (b.attractionId !== attractionId) return;
      if (b.bookingDate !== date) return;
      if (!b.timeslot || b.timeslot.toLowerCase() !== slot.toLowerCase()) return;
      if (b.status === 'cancelled' || b.status === 'rejected') return;
      
      const normalizedBookingName = (b.attractionName || '').toLowerCase();
      const normalizedVariantName = (variantName || '').toLowerCase();
      if (normalizedBookingName && normalizedVariantName && (normalizedBookingName.includes(normalizedVariantName) || normalizedVariantName.includes(normalizedBookingName))) {
        count += b.ticketsCount || 1;
      }
    });
    return count;
  };

  const getSlotCapacityLimit = (variant: any, date: string, slot: string) => {
    const originalVariant = attraction?.variants?.find((v: any) => v.name === variant.name || v.id === variant.id);
    const rule = originalVariant?.rules?.find(
      (r: any) => r.date === date && (r.timeSlot || '').toLowerCase() === (slot || '').toLowerCase()
    );
    if (rule) {
      return rule.inventory;
    }
    return -1;
  };

  // New Booking Form states
  const [bookingFormStep, setBookingFormStep] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'details' | 'payment'>('details');
  const [suggestionPage, setSuggestionPage] = useState(0);
  const [specialRequests, setSpecialRequests] = useState('');
  
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoError, setPromoError] = useState('');
  const [promoSuccess, setPromoSuccess] = useState('');

  const handleApplyPromo = () => {
    setPromoError('');
    setPromoSuccess('');
    if (!promoCode.trim()) {
      setPromoError('Please enter a promo code');
      return;
    }
    if (promoCode.trim().toUpperCase() === 'DISCOUNT10') {
      setPromoDiscount(10);
      setPromoSuccess('Promo code applied successfully!');
    } else {
      setPromoDiscount(0);
      setPromoError('Invalid promo code');
    }
  };

  const guestName = `${travelerFirstName} ${travelerLastName}`.trim();
  const travelerPhone = `${travelerCountryCode} ${travelerPhoneNumber}`.trim();

  // Reset booking form step and booking success when attraction details change
  useEffect(() => {
    setBookingFormStep(false);
    setCheckoutStep('details');
    setSuggestionPage(0);
    setBookingSuccess(null);
    setCheckoutError(null);
    setPromoCode('');
    setPromoDiscount(0);
    setPromoError('');
    setPromoSuccess('');
    setGuestCount(2);
    setChildCount(0);
    setBookingDate(getInitialBookingDate(attraction));
    if (dynamicPackages && dynamicPackages.length > 0) {
      setSelectedPackageId(dynamicPackages[0].id);
    }
  }, [attraction?.id]);

  // Affiliate Outbound Redirect & Dynamic Booking Handler
  const [affiliateNotice, setAffiliateNotice] = useState<{ vendor: string; url: string } | null>(null);

  const handleBookNow = (pkgToBook?: any) => {
    if (!attraction) return;
    const targetPkg = pkgToBook || selectedPackage;

    // Detect if this specific variant or activity operates in Affiliate Mode
    const isAffiliate = 
      (targetPkg?.bookingMode === 'affiliate') ||
      (attraction?.bookingMode === 'affiliate' && targetPkg?.bookingMode !== 'manual');

    if (isAffiliate) {
      const resolvedUrl = buildAffiliateUrl(attraction, targetPkg, {
        currency: currency.code,
        date: bookingDate || new Date().toISOString().split('T')[0]
      });

      if (!resolvedUrl || !/^https?:\/\//i.test(resolvedUrl.trim())) {
        setCheckoutError("Affiliate booking URL is not configured yet for this activity. Please try again later.");
        return;
      }

      // 1. Log outbound click & increment click metrics
      recordAffiliateClick(attraction, targetPkg, resolvedUrl, currency.code);

      // 2. Show brief confirmation notice
      const vendor = targetPkg?.affiliateConfig?.vendorName || attraction.affiliateConfig?.vendorName || 'Official Partner';
      setAffiliateNotice({ vendor, url: resolvedUrl });

      // 3. Perform secure redirect based on configured behavior
      const redirectBehavior = targetPkg?.affiliateConfig?.redirectBehavior || attraction.affiliateConfig?.redirectBehavior || 'new_tab';
      if (redirectBehavior === 'current_tab') {
        setTimeout(() => {
          window.location.href = resolvedUrl;
        }, 300);
      } else {
        window.open(resolvedUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => {
          setAffiliateNotice(null);
        }, 4500);
      }
      return;
    }

    // Manual Mode: Proceed through Tiqsey internal date/time/traveller checkout
    if (targetPkg) {
      setSelectedPackageId(targetPkg.id);
      setExpandedPackageId(targetPkg.id);
    }
    setBookingFormStep(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Share Activity Link States & Helpers
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const shareUrl = useMemo(() => {
    if (!attraction) return '';
    return `${window.location.origin}${window.location.pathname}?attraction=${attraction.id}`;
  }, [attraction?.id]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: attraction?.name || 'Check out this amazing activity!',
          text: attraction?.description || 'Found this wonderful activity on Secure Bookings.',
          url: shareUrl,
        });
      } catch (err) {
        // Fallback to our custom dialog if user cancelled or it failed
        setIsShareModalOpen(true);
      }
    } else {
      setIsShareModalOpen(true);
    }
  };

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Accordion Expandable States
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(true);
  const [isInstructionsOpen, setIsInstructionsOpen] = useState(false);
  const [isGettingThereOpen, setIsGettingThereOpen] = useState(false);
  const [isAdditionalInfoOpen, setIsAdditionalInfoOpen] = useState(false);
  const [isCancellationOpen, setIsCancellationOpen] = useState(false);

  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    if (!attraction) return [];
    const items: BreadcrumbItem[] = [
      {
        label: 'Home',
        onClick: () => {
          if (onNavigateToHome) {
            onNavigateToHome();
          } else {
            onClose();
          }
        }
      },
      {
        label: attraction.city,
        onClick: () => {
          if (onNavigateToDestination) {
            onNavigateToDestination(attraction.city);
          } else {
            onClose();
          }
        }
      }
    ];

    if (attraction.category) {
      items.push({
        label: attraction.category,
        onClick: () => {
          if (onNavigateToDestination) {
            onNavigateToDestination(attraction.city, attraction.category);
          } else {
            onClose();
          }
        }
      });
    }

    items.push({
      label: attraction.name
    });

    return items;
  }, [attraction, onClose, onNavigateToDestination, onNavigateToHome]);

  // Compute final price with package offset
  const basePrice = (attraction?.discountPrice ?? attraction?.price) || 0;
  const pricePerItem = basePrice + (selectedPackage?.priceOffset || 0);
  const childPricePerItem = pricePerItem * 0.6; // 40% discount for children
  const subtotalFloat = (pricePerItem * guestCount) + (childPricePerItem * childCount);
  const totalPriceFloat = Math.max(0, subtotalFloat - promoDiscount);

  // Multi-image bento layout: Left image tall, 4 right images in a 2x2 grid
  const galleryUrls = attraction?.galleryUrls && attraction.galleryUrls.length > 0 ? attraction.galleryUrls : [];
  
  const galleryImages = useMemo(() => {
    if (attraction?.id === 'ams-canal') {
      return [
        'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&q=80&w=800',
        'https://images.unsplash.com/photo-1584003564941-616f20f48f53?auto=format&fit=crop&q=80&w=800',
        'https://images.unsplash.com/photo-1588698948796-031fbf1051fa?auto=format&fit=crop&q=80&w=800',
        'https://images.unsplash.com/photo-1583037189850-1921ae7c6c22?auto=format&fit=crop&q=80&w=800',
      ];
    }
    const urls: string[] = [];
    if (attraction?.imageUrl) {
      urls.push(attraction.imageUrl);
    }
    for (const url of galleryUrls) {
      if (url && !urls.includes(url)) {
        urls.push(url);
      }
    }

    const categoryPool: Record<string, string[]> = {
      'Theme Parks': [
        'https://images.unsplash.com/photo-1582650625119-3a31f841807d?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1586790170083-2f9ceadc732d?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1575429198097-0414ec08e8cd?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1520255870062-bd79d3865de7?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&q=80&w=1000',
      ],
      Adventure: [
        'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1519904981063-b0cf448d479e?auto=format&fit=crop&q=80&w=1000',
      ],
      Museum: [
        'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1565008447742-97f6f38c985c?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1572947650440-e8a97ef053b2?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1578301978693-85fa9c0320b9?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80&w=1000',
      ],
      Landmark: [
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1513584684374-8bab748fbf90?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1543783207-ec64e4d95325?auto=format&fit=crop&q=80&w=1000',
      ],
      Nature: [
        'https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1426604966848-d7adac402bff?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&q=80&w=1000',
      ],
      Show: [
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&q=80&w=1000',
      ],
      Food: [
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&q=80&w=1000',
        'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&q=80&w=1000',
      ],
      Cruise: [
        'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&q=80&w=1200',
        'https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&q=80&w=800',
        'https://images.unsplash.com/photo-1584003564941-616f20f48f53?auto=format&fit=crop&q=80&w=800',
        'https://images.unsplash.com/photo-1588698948796-031fbf1051fa?auto=format&fit=crop&q=80&w=800',
        'https://images.unsplash.com/photo-1583037189850-1921ae7c6c22?auto=format&fit=crop&q=80&w=800',
      ]
    };

    const cat = attraction?.category || '';
    const pool = categoryPool[cat] || [
      'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&q=80&w=1000',
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=1000',
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=1000',
      'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&q=80&w=1000',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=1000'
    ];

    for (const img of pool) {
      if (urls.length >= 5) break;
      if (!urls.includes(img)) {
        urls.push(img);
      }
    }
    return urls.slice(0, 5);
  }, [attraction, galleryUrls]);

  // Lightbox state for 5-frame gallery & full-screen view
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [activeLightboxIndex, setActiveLightboxIndex] = useState(0);

  const openLightbox = (index: number) => {
    setActiveLightboxIndex(Math.max(0, Math.min(index, galleryImages.length - 1)));
    setIsLightboxOpen(true);
  };

  const closeLightbox = () => {
    setIsLightboxOpen(false);
  };

  const nextLightboxImage = () => {
    setActiveLightboxIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const prevLightboxImage = () => {
    setActiveLightboxIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') nextLightboxImage();
      if (e.key === 'ArrowLeft') prevLightboxImage();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLightboxOpen, galleryImages.length]);

  const mainImage = galleryImages[0] || attraction?.imageUrl || 'https://images.unsplash.com/photo-1541963463532-d68292c34b19?auto=format&fit=crop&q=80&w=800';

  // Ranked activity suggestions tailored to current attraction (excludes unavailable/draft/paused)
  const customersAlsoBought = useMemo(() => {
    if (!attraction) return [];
    const currentCat = (attraction.category || '').toLowerCase();
    const currentCity = (attraction.city || '').toLowerCase();
    const currentRegion = (attraction.region || '').toLowerCase();

    const isEligible = (a: Attraction) =>
      a.id !== attraction.id &&
      a.isAvailable !== false &&
      a.status !== 'paused' &&
      a.status !== 'draft';

    const curatedIds =
      attraction.id === 'ams-canal'
        ? ['ams-rijksmuseum', 'ams-van-gogh', 'ams-heineken', 'ams-keukenhof']
        : [];

    const scored = POPULAR_ATTRACTIONS.filter(isEligible).map((a) => {
      const cat = (a.category || '').toLowerCase();
      const city = (a.city || '').toLowerCase();
      const region = (a.region || '').toLowerCase();

      let score = 0;
      if (curatedIds.includes(a.id)) score += 200;
      if (currentCity && city === currentCity) score += 100;
      if (currentCat && cat === currentCat) score += 35;
      if (currentRegion && region === currentRegion) score += 25;
      if (a.isPopular) score += 12;
      if (a.fastTrack) score += 5;
      if (a.discountPrice && a.discountPrice < a.price) score += 6;
      score += Math.min(5, a.rating || 0) * 3;
      score += Math.min(10, Math.log10((a.reviewsCount || 0) + 1) * 2);

      return { attr: a, score };
    });

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((entry) => entry.attr);
  }, [attraction]);

  const suggestionPageCount = Math.max(1, Math.ceil(customersAlsoBought.length / 4));
  const safeSuggestionPage = Math.min(suggestionPage, suggestionPageCount - 1);
  const visibleSuggestions = customersAlsoBought.slice(
    safeSuggestionPage * 4,
    safeSuggestionPage * 4 + 4
  );
  const sameCityCount = attraction
    ? customersAlsoBought.filter((a) => a.city === attraction.city).length
    : 0;

  // Calculate highlights for this attraction
  const highlightsList = useMemo(() => {
    // 1. If customized/edited highlights exist on the attraction, prioritize them!
    if (attraction?.highlights && Array.isArray(attraction.highlights) && attraction.highlights.length > 0) {
      return attraction.highlights;
    }
    // 2. Default showcase activities if not explicitly customized
    if (attraction?.id === 'ams-rijksmuseum') {
      return [
        'Skip-the-line entry to the Rijksmuseum.',
        'View masterpieces by Rembrandt, Vermeer, and other Dutch masters.',
        'See the famous The Night Watch.',
        'Explore Dutch art and history at your own pace.',
        'Learn fascinating stories behind the museum\'s collection.',
        'Enjoy a memorable cultural experience in Amsterdam.'
      ];
    }
    if (attraction?.id === 'ams-van-gogh') {
      return [
        'Enjoy skip-the-line entry for a hassle-free visit.',
        'Admire the iconic masterpieces of Vincent van Gogh.',
        'Explore the museum at your own pace.',
        'Learn about Van Gogh\'s artistic techniques, influences, and inspirations.',
        'Experience a smooth, engaging, and enriching museum visit.'
      ];
    }
    if (attraction?.id === 'lis-jeronimos') {
      return [
        'Enjoy entry to the magnificent Jerónimos Monastery, a masterpiece of Portuguese architecture.',
        'Admire the stunning Manueline-style design, renowned for its intricate stone carvings and maritime motifs.',
        'Explore the beautiful cloisters, considered among the finest in Europe.',
        'Learn about Portugal’s Age of Discovery and the monastery’s historical significance.',
        'Visit the tombs of renowned figures, including Vasco da Gama and Luís de Camões.',
        'Discover a Jerónimos Monastery UNESCO World Heritage Site that reflects Portugal’s rich cultural heritage.',
        'Explore the monument at your own pace and enjoy a memorable journey through history.'
      ];
    }
    // 3. Universal standard default highlights matching the screenshot
    return [
      'Enjoy hassle-free entry with pre-booked entry tickets.',
      'Explore the beautiful exhibition galleries at your own leisure.',
      'Admire the incredible structures and local historic collections.',
      'Learn about fascinating histories and stories behind the exhibitions.',
      'Create unforgettable and delightful memories with family and friends.'
    ];
  }, [attraction]);

  // Handle checking availability block
  const handleCheckAvailability = () => {
    setIsChecking(true);
    setCheckoutError(null);
    setTimeout(() => {
      setIsChecking(false);
      setAvailabilityChecked(true);
    }, 1200);
  };

  const handleScrollToPackages = (e: React.MouseEvent) => {
    e.preventDefault();
    
    // Smoothly scroll to the Select Package Options section
    const target = document.getElementById('select-package-options-section');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setHighlightPackages(true);
      // Automatically fade out the highlight after some time
      setTimeout(() => {
        setHighlightPackages(false);
      }, 3000);
    }
  };

  const validateCheckoutForm = (): boolean => {
    setCheckoutError(null);

    if (!bookingDate) {
      setCheckoutError(t('valSelectDate', 'Please select a preferred travel date from the calendar (Mandatory).'));
      const target = document.getElementById('visit-date-section');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    }

    if (!travelerFirstName.trim()) {
      setCheckoutError(t('valFirstNameRequired', 'First Name is required.'));
      return false;
    }

    if (!travelerLastName.trim()) {
      setCheckoutError(t('valLastNameRequired', 'Last Name is required.'));
      return false;
    }

    if (!guestEmail.trim() || !guestEmail.includes('@')) {
      setCheckoutError(t('valEmailRequired', 'A valid email address is required.'));
      return false;
    }

    if (!travelerCountry) {
      setCheckoutError(t('valCountryRequired', 'Please select your country.'));
      return false;
    }

    if (!travelerCountryCode) {
      setCheckoutError(t('valCountryCodeRequired', 'Please select your country code.'));
      return false;
    }

    if (!travelerPhoneNumber.trim()) {
      setCheckoutError(t('valPhoneRequired', 'Please enter your phone number.'));
      return false;
    }

    // Validate additional passengers details
    for (let i = 0; i < additionalPassengers.length; i++) {
      const p = additionalPassengers[i];
      if (!p.firstName.trim()) {
        setCheckoutError(t('valTravelerFirstNameRequired', 'First Name is required for Traveler #{num}.', { num: i + 2 }));
        return false;
      }
      if (!p.lastName.trim()) {
        setCheckoutError(t('valTravelerLastNameRequired', 'Last Name is required for Traveler #{num}.', { num: i + 2 }));
        return false;
      }
      if (p.type === 'Child' && !p.dateOfBirth?.trim()) {
        setCheckoutError(t('valChildDobRequired', 'Date of Birth is required for Child Traveler #{num}.', { num: i + 2 }));
        return false;
      }
    }

    // Validate capacity
    const activePkg = attraction?.variants?.find(v => v.id === selectedPackageId) || attraction?.variants?.[0];
    if (activePkg && bookingDate && selectedTimeSlot) {
      const capacity = getSlotCapacityLimit(activePkg, bookingDate, selectedTimeSlot);
      if (capacity !== -1) {
        const booked = getBookedTicketsCount(activePkg.name, bookingDate, selectedTimeSlot);
        const totalRequested = guestCount + childCount;
        if (booked + totalRequested > capacity) {
          const remaining = Math.max(0, capacity - booked);
          if (remaining === 0) {
            setCheckoutError(t('valSlotSoldOut', 'This timeslot ({slot}) is sold out. Please select another time slot.', { slot: selectedTimeSlot }));
          } else {
            setCheckoutError(t('valCapacityInsufficient', 'Only {remaining} ticket(s) left for {slot}. You requested {requested}.', { remaining, slot: selectedTimeSlot, requested: totalRequested }));
          }
          return false;
        }
      }
    }

    return true;
  };

  const finalizeBookingRecord = async (paymentMeta?: {
    paymentMethod?: string;
    paymentProvider?: string;
    paymentStatus?: string;
    paypalOrderId?: string;
    paypalCaptureId?: string;
    payerEmail?: string;
    settledAmountEur?: number;
  }) => {
    setIsSubmitting(true);
    try {
      const fullPhone = travelerCountryCode && travelerPhoneNumber
        ? `${travelerCountryCode} ${travelerPhoneNumber}`.trim()
        : (travelerPhoneNumber || '');
      const guestInfo = {
        name: guestName,
        email: guestEmail,
        phone: fullPhone,
        country: travelerCountry,
        passengers: additionalPassengers
      };
      const finalTimeSlot = selectedTimeSlot || '11:00 AM';
      const settledEur = paymentMeta?.settledAmountEur !== undefined ? paymentMeta.settledAmountEur : totalPriceFloat;

      // Actual final payment settlement is always preserved in EUR without mutating base/vendor amounts
      const response = await addBooking(
        attraction.id,
        `${attraction.name} - ${selectedPackage.name}`,
        mainImage,
        attraction.city,
        bookingDate,
        guestCount,
        pricePerItem,
        guestInfo,
        childCount,
        childPricePerItem,
        additionalPassengers,
        settledEur,
        finalTimeSlot,
        'EUR',
        settledEur,
        '€',
        paymentMeta
      );
      setBookingSuccess(response);
    } catch (err: any) {
      setCheckoutError(err.message || t('valBookingError', 'An error occurred during the booking process.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCheckoutForm()) return;
    await finalizeBookingRecord({
      paymentMethod: 'direct',
      paymentProvider: 'tiqsey',
      paymentStatus: 'confirmed',
    });
  };

  const handlePayPalPaymentSuccess = async (capture: PayPalCaptureResult) => {
    setCheckoutError(null);
    await finalizeBookingRecord({
      paymentMethod: 'paypal',
      paymentProvider: 'paypal',
      paymentStatus: 'paid',
      paypalOrderId: capture.orderId,
      paypalCaptureId: capture.captureId,
      payerEmail: capture.payerEmail,
      settledAmountEur: capture.amountEur,
    });
  };

  interface ApprovedReviewView {
    id: string;
    name: string;
    rating: number;
    date: string;
    comment: string;
    photos: ReviewPhotoItem[];
    verifiedBooking: boolean;
  }

  interface EligibleBookingOption {
    id: string;
    orderNumber: string;
    attractionId: string;
    attractionName: string;
    bookingDate: string;
    status: string;
  }

  interface UserOwnReviewSummary {
    id: string;
    bookingId: string;
    rating: number;
    status: ReviewModerationStatus;
    createdAt: string;
  }

  const [reviewsList, setReviewsList] = useState<ApprovedReviewView[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState<boolean>(true);
  const [reviewFilter, setReviewFilter] = useState<number | 'all'>('all');
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [isWritingReview, setIsWritingReview] = useState(false);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [eligibleBookings, setEligibleBookings] = useState<EligibleBookingOption[]>([]);
  const [existingOwnReviews, setExistingOwnReviews] = useState<UserOwnReviewSummary[]>([]);
  const [ineligibleStatuses, setIneligibleStatuses] = useState<string[]>([]);
  const [selectedReviewBookingId, setSelectedReviewBookingId] = useState<string>('');
  const [newReviewComment, setNewReviewComment] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewPhotos, setNewReviewPhotos] = useState<ReviewPhotoItem[]>([]);
  const [newReviewPhotoErrors, setNewReviewPhotoErrors] = useState<string[]>([]);
  const [newReviewError, setNewReviewError] = useState<string>('');
  const [isSubmittingReviewForm, setIsSubmittingReviewForm] = useState(false);
  const [newReviewSuccessMessage, setNewReviewSuccessMessage] = useState<string>('');
  const [reviewPhotoLightbox, setReviewPhotoLightbox] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchApprovedReviews = async () => {
      const id = attractionId || attraction?.id;
      if (!id) {
        if (active) setReviewsLoading(false);
        return;
      }
      setReviewsLoading(true);

      const normalizeRows = (rows: any[]): ApprovedReviewView[] =>
        rows
          .filter((r) => !r.status || String(r.status).toLowerCase() === 'approved')
          .map((r: any, idx: number) => ({
            id: String(r.id || `approved-${idx}`),
            name: String(r.userName || r.user_name || 'Verified Traveler'),
            rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
            date: formatReviewDateLabel(r.createdAt || r.created_at),
            comment: String(r.comment || ''),
            photos: Array.isArray(r.photos)
              ? parseReviewPhotosJson(r.photos)
              : parseReviewPhotosJson(r.photos_json),
            verifiedBooking: r.verifiedBooking !== false && r.verified_booking !== 0,
          }));

      try {
        const { fetchJsonSafely } = await import('../utils/safeFetch');
        const res = await fetchJsonSafely<{ success?: boolean; reviews?: any[] }>(
          `/api/reviews/attraction/${encodeURIComponent(id)}`
        );
        if (res.isJson && res.ok && res.data?.success && Array.isArray(res.data.reviews)) {
          if (active) setReviewsList(normalizeRows(res.data.reviews));
          return;
        }
        const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase
            .from('reviews')
            .select('id, user_name, rating, comment, photos_json, status, verified_booking, created_at')
            .eq('attraction_id', id)
            .eq('status', 'approved')
            .order('created_at', { ascending: false });
          if (!error && Array.isArray(data) && active) {
            setReviewsList(normalizeRows(data));
          } else if (active) {
            setReviewsList([]);
          }
        } else if (active) {
          setReviewsList([]);
        }
      } catch {
        if (active) setReviewsList([]);
      } finally {
        if (active) setReviewsLoading(false);
      }
    };

    if (attraction) {
      setReviewsList([]);
      setReviewFilter('all');
      setShowAllReviews(false);
      setIsWritingReview(false);
      setNewReviewComment('');
      setNewReviewRating(5);
      setNewReviewPhotos([]);
      setNewReviewPhotoErrors([]);
      setNewReviewError('');
      setNewReviewSuccessMessage('');
      setEligibleBookings([]);
      setExistingOwnReviews([]);
      setIneligibleStatuses([]);
      setSelectedReviewBookingId('');
      fetchApprovedReviews();
    }
    return () => {
      active = false;
    };
  }, [attractionId, attraction]);

  const checkReviewEligibility = async () => {
    const id = attractionId || attraction?.id;
    if (!id || !user) return;
    setEligibilityLoading(true);
    setNewReviewError('');
    try {
      const { fetchJsonSafely } = await import('../utils/safeFetch');
      const res = await fetchJsonSafely<{
        success?: boolean;
        authenticated?: boolean;
        eligibleBookings?: EligibleBookingOption[];
        existingReviews?: UserOwnReviewSummary[];
        ineligibleBookingStatuses?: string[];
      }>(`/api/reviews/eligibility/${encodeURIComponent(id)}`);
      if (res.isJson && res.ok && res.data?.success) {
        const eligible = Array.isArray(res.data.eligibleBookings) ? res.data.eligibleBookings : [];
        setEligibleBookings(eligible);
        setExistingOwnReviews(Array.isArray(res.data.existingReviews) ? res.data.existingReviews : []);
        setIneligibleStatuses(
          Array.isArray(res.data.ineligibleBookingStatuses) ? res.data.ineligibleBookingStatuses : []
        );
        setSelectedReviewBookingId(eligible[0]?.id || '');
      } else {
        setEligibleBookings([]);
      }
    } catch {
      setEligibleBookings([]);
    } finally {
      setEligibilityLoading(false);
    }
  };

  const handleToggleWriteReview = () => {
    if (isWritingReview) {
      setIsWritingReview(false);
      return;
    }
    setIsWritingReview(true);
    setNewReviewError('');
    setNewReviewSuccessMessage('');
    if (user) {
      void checkReviewEligibility();
    }
  };

  // Re-run eligibility check automatically after signing in with the review panel open
  useEffect(() => {
    if (isWritingReview && user) {
      void checkReviewEligibility();
    }
  }, [isWritingReview, user?.id]);

  const handleReviewPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const { photos, errors } = await processReviewPhotoFiles(files, newReviewPhotos.length);
    if (photos.length > 0) {
      setNewReviewPhotos((prev) => [...prev, ...photos].slice(0, REVIEW_MAX_PHOTOS));
    }
    setNewReviewPhotoErrors(errors);
    e.target.value = '';
  };

  // Dynamic rating statistics calculated strictly from APPROVED reviews only
  const approvedStats = useMemo(() => computeActivityRatingStats(reviewsList), [reviewsList]);
  const averageRating = approvedStats.averageRating;
  const approvedReviewsCount = approvedStats.totalReviews;
  const ratingCounts = approvedStats.distribution;

  const filteredReviews = useMemo(() => {
    return reviewsList.filter((r) => reviewFilter === 'all' || r.rating === reviewFilter);
  }, [reviewsList, reviewFilter]);

  const visibleReviews = useMemo(() => {
    if (showAllReviews) return filteredReviews;
    return filteredReviews.slice(0, 4);
  }, [filteredReviews, showAllReviews]);

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setNewReviewError('Please sign in or create an account before writing a review.');
      return;
    }
    const targetAttractionId = attractionId || attraction?.id;
    if (!targetAttractionId || !selectedReviewBookingId) {
      setNewReviewError('A verified completed booking is required to submit a review.');
      return;
    }
    if (newReviewComment.trim().length < REVIEW_MIN_COMMENT_LENGTH) {
      setNewReviewError(`Please write at least ${REVIEW_MIN_COMMENT_LENGTH} characters describing your experience.`);
      return;
    }

    setIsSubmittingReviewForm(true);
    setNewReviewError('');
    try {
      const result = await submitReview(
        selectedReviewBookingId,
        targetAttractionId,
        newReviewRating,
        newReviewComment.trim(),
        newReviewPhotos
      );
      setNewReviewSuccessMessage(
        result.message || 'Thank you! Your review has been submitted and is pending admin approval.'
      );
      setNewReviewComment('');
      setNewReviewRating(5);
      setNewReviewPhotos([]);
      setNewReviewPhotoErrors([]);
      await checkReviewEligibility();
    } catch (err: any) {
      setNewReviewError(err?.message || 'Unable to submit review. Please try again.');
    } finally {
      setIsSubmittingReviewForm(false);
    }
  };

  if (!attraction) {
    return (
      <div id="booking-detail-modal-root" className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <p className="text-base font-bold text-slate-900 dark:text-white">Activity Not Found</p>
          <p className="text-xs text-slate-500">The selected attraction could not be found or may have been removed.</p>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-[#e3000f] text-white text-xs font-bold rounded-lg hover:bg-[#c7000d] transition-colors cursor-pointer"
          >
            Back to Activities
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="booking-detail-modal-root" className="bg-slate-50 dark:bg-slate-950 font-sans min-h-[100dvh] pb-28 lg:pb-16 overflow-x-clip">
      <Helmet>
        <title>{`${attraction.name} Tickets & Tours | Tiqsey`}</title>
        <meta name="description" content={attraction.description || `Book ${attraction.name} tickets online with best price guarantee and skip-the-line options.`} />
        <meta property="og:title" content={`${attraction.name} Tickets & Tours | Tiqsey`} />
        <meta property="og:description" content={attraction.description || `Book ${attraction.name} tickets online with best price guarantee and skip-the-line options.`} />
        {attraction.imageUrl && <meta property="og:image" content={attraction.imageUrl} />}
      </Helmet>

      {/* Breadcrumb Navigation */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-5 pb-1">
        <Breadcrumb items={breadcrumbItems} />
      </div>

      {!bookingSuccess && !bookingFormStep && (
        <div id="gallery-hero-section" className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-4 pb-2 sm:pb-4 select-none">
          {/* 5-Photo Mosaic Gallery Grid matching reference layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3.5 h-[280px] sm:h-[360px] md:h-[400px] lg:h-[430px] max-h-[430px] overflow-hidden rounded-2xl">
              
              {/* COLUMN 1: Large Main Photo (Left, 7 cols on lg+) */}
              <div 
                onClick={() => openLightbox(0)}
                className="relative lg:col-span-7 h-full w-full rounded-2xl overflow-hidden group cursor-pointer bg-slate-200 dark:bg-slate-800 shadow-xs"
              >
                <img
                  id="main-hero-img"
                  src={galleryImages[0] || mainImage}
                  alt={`${attraction.name} - View 1`}
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.src = attraction?.imageUrl || 'https://images.unsplash.com/photo-1582650625119-3a31f841807d?auto=format&fit=crop&q=80&w=1200';
                  }}
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />

                {/* Bestseller Badge */}
                <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 pointer-events-none">
                  <span className="bg-[#e3000f] text-white text-[11px] sm:text-xs font-black uppercase px-3 py-1 rounded-full shadow-md flex items-center gap-1.5 leading-none select-none tracking-wide">
                    <Star className="w-3 h-3 fill-white text-white" />
                    BESTSELLER
                  </span>
                </div>

                {/* Mobile-only Action Buttons */}
                <div className="flex lg:hidden items-center gap-2 absolute top-3 right-3 z-20">
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    onClick={(e) => { e.stopPropagation(); handleShare(); }}
                    className="flex items-center justify-center w-10 h-10 rounded-full bg-white/95 dark:bg-slate-900/95 shadow-md border border-slate-100/60 dark:border-slate-800/60 backdrop-blur-xs cursor-pointer"
                    title="Share Activity"
                    aria-label="Share Activity"
                  >
                    <Share2 className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    onClick={(e) => { e.stopPropagation(); toggleWishlist(attraction); }}
                    className="flex items-center justify-center w-10 h-10 rounded-full bg-white/95 dark:bg-slate-900/95 shadow-md border border-slate-100/60 dark:border-slate-800/60 backdrop-blur-xs cursor-pointer"
                    title={isWishlisted(attraction.id) ? "Remove from Wishlist" : "Save to Wishlist"}
                    aria-label={isWishlisted(attraction.id) ? "Remove from Wishlist" : "Save to Wishlist"}
                  >
                    <Heart 
                      className={`w-4.5 h-4.5 transition-colors ${
                        isWishlisted(attraction.id) 
                          ? 'fill-[#e3000f] text-[#e3000f]' 
                          : 'text-slate-700 dark:text-slate-300'
                      }`} 
                    />
                  </motion.button>
                </div>

                {/* Mobile/Tablet photo count pill */}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); openLightbox(0); }}
                  className="lg:hidden absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/85 backdrop-blur-sm text-white text-xs font-bold shadow-md border border-white/15 cursor-pointer"
                >
                  <Images className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{galleryImages.length} Photos</span>
                </button>
              </div>

              {/* COLUMN 2: 2x2 Grid of 4 Photos (Right, 5 cols on lg+) */}
              <div className="hidden lg:grid lg:col-span-5 grid-cols-2 grid-rows-2 gap-2.5 sm:gap-3.5 h-full overflow-hidden">
                {/* Photo 1: Top-Left */}
                <div
                  onClick={() => openLightbox(1)}
                  className="relative h-full w-full rounded-2xl overflow-hidden group cursor-pointer bg-slate-200 dark:bg-slate-800 shadow-xs"
                >
                  <img
                    src={galleryImages[1] || galleryImages[0]}
                    alt={`${attraction.name} - View 2`}
                    onError={(e) => {
                      e.currentTarget.src = attraction?.imageUrl || 'https://images.unsplash.com/photo-1586790170083-2f9ceadc732d?auto=format&fit=crop&q=80&w=800';
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />
                </div>

                {/* Photo 2: Top-Right (with Share & Heart buttons) */}
                <div
                  onClick={() => openLightbox(2)}
                  className="relative h-full w-full rounded-2xl overflow-hidden group cursor-pointer bg-slate-200 dark:bg-slate-800 shadow-xs"
                >
                  <img
                    src={galleryImages[2] || galleryImages[0]}
                    alt={`${attraction.name} - View 3`}
                    onError={(e) => {
                      e.currentTarget.src = attraction?.imageUrl || 'https://images.unsplash.com/photo-1575429198097-0414ec08e8cd?auto=format&fit=crop&q=80&w=800';
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />

                  {/* Floating Share & Wishlist in top-right of the 2x2 grid */}
                  <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                    <motion.button
                      whileTap={{ scale: 0.85 }}
                      whileHover={{ scale: 1.05 }}
                      onClick={(e) => { e.stopPropagation(); handleShare(); }}
                      className="flex items-center justify-center w-9 h-9 rounded-full bg-white shadow-md border border-slate-100/60 backdrop-blur-xs transition-colors cursor-pointer text-slate-700 hover:text-[#e3000f]"
                      title="Share Activity"
                      aria-label="Share Activity"
                    >
                      <Share2 className="w-4 h-4" />
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.85 }}
                      whileHover={{ scale: 1.05 }}
                      onClick={(e) => { e.stopPropagation(); toggleWishlist(attraction); }}
                      className="flex items-center justify-center w-9 h-9 rounded-full bg-white shadow-md border border-slate-100/60 backdrop-blur-xs transition-colors cursor-pointer"
                      title={isWishlisted(attraction.id) ? "Remove from Wishlist" : "Save to Wishlist"}
                      aria-label={isWishlisted(attraction.id) ? "Remove from Wishlist" : "Save to Wishlist"}
                    >
                      <Heart 
                        className={`w-4.5 h-4.5 transition-colors ${
                          isWishlisted(attraction.id) 
                            ? 'fill-[#e3000f] text-[#e3000f]' 
                            : 'text-slate-700 hover:text-[#e3000f]'
                        }`} 
                      />
                    </motion.button>
                  </div>
                </div>

                {/* Photo 3: Bottom-Left */}
                <div
                  onClick={() => openLightbox(3)}
                  className="relative h-full w-full rounded-2xl overflow-hidden group cursor-pointer bg-slate-200 dark:bg-slate-800 shadow-xs"
                >
                  <img
                    src={galleryImages[3] || galleryImages[0]}
                    alt={`${attraction.name} - View 4`}
                    onError={(e) => {
                      e.currentTarget.src = attraction?.imageUrl || 'https://images.unsplash.com/photo-1520255870062-bd79d3865de7?auto=format&fit=crop&q=80&w=800';
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />
                </div>

                {/* Photo 4: Bottom-Right */}
                <div
                  onClick={() => openLightbox(4)}
                  className="relative h-full w-full rounded-2xl overflow-hidden group cursor-pointer bg-slate-200 dark:bg-slate-800 shadow-xs"
                >
                  <img
                    src={galleryImages[4] || galleryImages[0]}
                    alt={`${attraction.name} - View 5`}
                    onError={(e) => {
                      e.currentTarget.src = attraction?.imageUrl || 'https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&q=80&w=800';
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />
                </div>
              </div>

            </div>
          </div>
        )}

      <div className="max-w-7xl mx-auto px-4 md:px-6 py-4 lg:py-6">
        {!bookingSuccess ? (
          <div>
            {bookingFormStep ? (
              <div id="booking-form-page" className="space-y-6 animate-fade-in">
                {/* Header Back & Progress bar */}
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutError(null);
                        if (checkoutStep === 'payment') {
                          setCheckoutStep('details');
                          document.getElementById('booking-form-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        } else {
                          setBookingFormStep(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#e3000f] dark:text-slate-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{checkoutStep === 'payment' ? 'Back to booking details' : 'Back to details'}</span>
                    </button>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {checkoutStep === 'payment' ? 'Payment' : 'Booking Details'}
                    </h2>
                  </div>

                  {/* Step Indicator */}
                  <div className="flex flex-wrap items-center gap-2 select-none text-xs font-medium bg-white dark:bg-slate-900 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                      Tickets
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        checkoutStep === 'details'
                          ? 'text-[#e3000f] font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {checkoutStep === 'payment' ? (
                        <span className="w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      ) : (
                        <span className="w-4 h-4 rounded-full bg-[#e3000f] text-white flex items-center justify-center text-[10px] font-bold">
                          2
                        </span>
                      )}
                      Details
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        checkoutStep === 'payment'
                          ? 'text-[#e3000f] font-semibold'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          checkoutStep === 'payment'
                            ? 'bg-[#e3000f] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        3
                      </span>
                      Payment
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                    <span className="inline-flex items-center gap-1.5 text-slate-400 dark:text-slate-500">
                      <span className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[10px] font-bold">
                        4
                      </span>
                      Confirmation
                    </span>
                  </div>
                </div>

                {/* Form Split Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                  {/* Left Column - Form Steps OR Payment Page (8 cols) */}
                  <div className="lg:col-span-8 space-y-4 order-2 lg:order-1 min-w-0">
                    {checkoutStep === 'details' ? (
                    <>

                    {/* STEP 1: Select Visit Date */}
                    <div id="visit-date-section" className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-[#e3000f] text-white text-xs font-bold flex items-center justify-center shrink-0">
                              1
                            </span>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                              Select Visit Date <span className="text-[#e3000f]">*</span>
                            </h3>
                          </div>
                          <div className="flex items-center gap-2 pl-8 text-sm font-semibold text-slate-700 dark:text-slate-200">
                            <Calendar className="w-4 h-4 text-[#e3000f] shrink-0" />
                            <span>{formattedDate}</span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 self-start sm:self-center text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-1 rounded-full shrink-0">
                          <span>Available & Instant Confirmation</span>
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        </span>
                      </div>

                      {/* Inline Calendar */}
                      <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 sm:p-4 max-w-md mx-auto bg-white dark:bg-slate-950/40">
                        <div className="flex items-center justify-between mb-3">
                          <button
                            type="button"
                            onClick={handlePrevMonth}
                            aria-label="Previous month"
                            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {MONTH_NAMES[calendarMonth]} {calendarYear}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextMonth}
                            aria-label="Next month"
                            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-2">
                          <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
                        </div>

                        <div className="grid grid-cols-7 gap-1.5">
                          {calendarDays.map((day, i) => {
                            if (day === null) {
                              return <div key={`empty-${i}`} className="w-full h-11 sm:h-12" />;
                            }

                            const monthStr = String(calendarMonth + 1).padStart(2, '0');
                            const dayStr = String(day).padStart(2, '0');
                            const thisDateStr = `${calendarYear}-${monthStr}-${dayStr}`;
                            const isSelected = bookingDate === thisDateStr;

                            const today = getLocalTodayInTimezone(attraction?.timezone || 'Europe/London');
                            const cellDate = new Date(calendarYear, calendarMonth, day);
                            const isPast = cellDate < today;
                            const dayOfWeek = cellDate.getDay();

                            const isUnavailable = !operatingDays.includes(dayOfWeek);

                            let isCutoffPast = false;
                            if (attraction?.leadTimeEnabled && !attraction?.allowLastMinuteBooking) {
                              const dayDiff = Math.round((cellDate.getTime() - today.getTime()) / (1000 * 3600 * 24));
                              const { hour: currentHour, minute: currentMinute } = getLocalCurrentTimeInTimezone(attraction.timezone || 'Europe/London');
                              const totalMinutesDiff = (dayDiff * 24 * 60) + (16 * 60 + 30) - (currentHour * 60 + currentMinute);

                              let leadTimeInMinutes = 0;
                              if (attraction.leadTimeUnit === 'minutes') leadTimeInMinutes = attraction.leadTimeValue || 0;
                              else if (attraction.leadTimeUnit === 'hours') leadTimeInMinutes = (attraction.leadTimeValue || 0) * 60;
                              else if (attraction.leadTimeUnit === 'days') leadTimeInMinutes = (attraction.leadTimeValue || 0) * 24 * 60;

                              isCutoffPast = totalMinutesDiff < leadTimeInMinutes;
                            }

                            const isDisabled = isPast || isUnavailable || isCutoffPast;
                            const isFillingFast = !isDisabled && (dayOfWeek === 5 || dayOfWeek === 6);

                            let dayPrice = pricePerItem;
                            if (dayOfWeek >= 2 && dayOfWeek <= 4) {
                              dayPrice = pricePerItem * 0.75;
                            }
                            const formattedCellPrice = formatPrice(dayPrice, 'EUR');

                            let btnClasses = "w-full h-11 sm:h-12 rounded-lg flex flex-col justify-center items-center transition-colors cursor-pointer text-center select-none px-0.5 overflow-hidden";

                            if (isSelected) {
                              btnClasses += " bg-[#e3000f] text-white shadow-xs";
                            } else if (isDisabled) {
                              btnClasses += " text-slate-300 dark:text-slate-600 bg-transparent cursor-not-allowed pointer-events-none";
                            } else if (isFillingFast) {
                              btnClasses += " bg-amber-100/80 text-amber-900 hover:bg-amber-200/80 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50";
                            } else {
                              btnClasses += " bg-emerald-100/75 text-emerald-900 hover:bg-emerald-200/75 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50";
                            }

                            return (
                              <button
                                key={`day-${day}`}
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleSelectDay(day)}
                                className={btnClasses}
                              >
                                <span className={`text-xs sm:text-sm font-bold tabular-nums leading-none ${isSelected ? 'text-white' : isDisabled ? 'text-slate-300 dark:text-slate-600' : ''}`}>
                                  {day}
                                </span>
                                {!isDisabled && (
                                  <span className={`text-[8.5px] font-semibold tabular-nums leading-none mt-1 truncate max-w-full ${isSelected ? 'text-white/90' : isFillingFast ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
                                    {formattedCellPrice}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-center gap-5 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 dark:bg-emerald-500" />
                            <span>Available</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 dark:bg-amber-500" />
                            <span>Filling Fast</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* STEP 2: Select Entry Time Slot */}
                    <div className={`bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs transition-opacity duration-200 ${!bookingDate ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                      <div
                        className="flex items-center justify-between gap-2 cursor-pointer select-none"
                        onClick={() => {
                          if (bookingDate) setIsTimeSlotExpanded(!isTimeSlotExpanded);
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-full bg-[#e3000f] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            2
                          </span>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                            Select Entry Time Slot <span className="text-[#e3000f]">*</span>
                          </h3>
                        </div>
                        <ChevronDown className={`w-4.5 h-4.5 text-slate-400 transition-transform duration-200 ${isTimeSlotExpanded ? 'rotate-180' : ''}`} />
                      </div>

                      <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-in-out ${isTimeSlotExpanded && bookingDate ? 'grid-rows-[1fr] opacity-100 mt-4' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                        <div className="overflow-hidden">
                          {(() => {
                            const timezone = attraction?.timezone || 'Europe/London';
                            const todayLocal = getLocalTodayInTimezone(timezone);
                            const { hour: currentHour, minute: currentMinute } = getLocalCurrentTimeInTimezone(timezone);

                            const dynamicSlots = (() => {
                              const activePkg = attraction?.variants?.find(v => v.id === selectedPackageId) || attraction?.variants?.[0];
                              if (!activePkg || !activePkg.rules || activePkg.rules.length === 0) {
                                return ['09:00 AM', '10:30 AM', '12:00 PM', '01:30 PM', '03:00 PM', '04:30 PM'];
                              }
                              const dateRules = activePkg.rules.filter(r => r.date === bookingDate);
                              if (dateRules.length === 0) {
                                const slotsSet = new Set<string>();
                                activePkg.rules.forEach(r => {
                                  if (r.timeSlot && r.timeSlot !== 'All Day' && r.timeSlot !== 'All' && r.timeSlot !== '') {
                                    slotsSet.add(r.timeSlot);
                                  }
                                });
                                if (slotsSet.size > 0) {
                                  return Array.from(slotsSet).sort();
                                }
                                return ['09:00 AM', '10:30 AM', '12:00 PM', '01:30 PM', '03:00 PM', '04:30 PM'];
                              }
                              return dateRules.map(r => r.timeSlot).filter(Boolean).sort();
                            })();

                            const activeTimeSlot = (dynamicSlots.length > 0 && dynamicSlots.includes(selectedTimeSlot))
                              ? selectedTimeSlot
                              : (dynamicSlots[0] || '11:00 AM');

                            return (
                              <div className="flex flex-wrap gap-2.5">
                                {dynamicSlots.map((time) => {
                                  const isSelected = selectedTimeSlot === time || (activeTimeSlot === time && !dynamicSlots.includes(selectedTimeSlot));
                                  const slotTimeObj = parseTimeSlot(time);

                                  const slotYear = parseInt(bookingDate.split('-')[0], 10);
                                  const slotMonth = parseInt(bookingDate.split('-')[1], 10) - 1;
                                  const slotDay = parseInt(bookingDate.split('-')[2], 10);

                                  const slotDateObj = new Date(slotYear, slotMonth, slotDay);
                                  const currentLocalDay = new Date(todayLocal.getFullYear(), todayLocal.getMonth(), todayLocal.getDate());
                                  const dayDiff = Math.round((slotDateObj.getTime() - currentLocalDay.getTime()) / (1000 * 3600 * 24));

                                  const totalMinutesDiff = (dayDiff * 24 * 60) + (slotTimeObj.hour * 60 + slotTimeObj.minute) - (currentHour * 60 + currentMinute);

                                  let leadTimeInMinutes = 0;
                                  if (attraction?.leadTimeEnabled && !attraction?.allowLastMinuteBooking) {
                                    if (attraction.leadTimeUnit === 'minutes') leadTimeInMinutes = attraction.leadTimeValue || 0;
                                    else if (attraction.leadTimeUnit === 'hours') leadTimeInMinutes = (attraction.leadTimeValue || 0) * 60;
                                    else if (attraction.leadTimeUnit === 'days') leadTimeInMinutes = (attraction.leadTimeValue || 0) * 24 * 60;
                                  }

                                  const isSlotPast = totalMinutesDiff < leadTimeInMinutes;

                                  const activePkg = attraction?.variants?.find(v => v.id === selectedPackageId) || attraction?.variants?.[0];
                                  let isSoldOut = false;
                                  let remainingInventory = -1;

                                  if (activePkg && bookingDate) {
                                    const capacity = getSlotCapacityLimit(activePkg, bookingDate, time);
                                    if (capacity !== -1) {
                                      const booked = getBookedTicketsCount(activePkg.name, bookingDate, time);
                                      remainingInventory = Math.max(0, capacity - booked);
                                      if (remainingInventory <= 0) isSoldOut = true;
                                    }
                                  }

                                  return (
                                    <button
                                      key={time}
                                      type="button"
                                      disabled={isSlotPast || isSoldOut}
                                      onClick={() => setSelectedTimeSlot(time)}
                                      className={`min-h-[42px] px-4 py-2 rounded-lg border text-sm transition-colors cursor-pointer flex flex-col items-center justify-center ${
                                        isSlotPast || isSoldOut
                                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/30 text-slate-400 dark:text-slate-600 line-through opacity-60 cursor-not-allowed pointer-events-none'
                                          : isSelected
                                          ? 'border-[#e3000f] bg-[#e3000f] text-white font-semibold shadow-xs'
                                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 font-medium'
                                      }`}
                                    >
                                      <span className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                        {time}
                                      </span>
                                      {!isSlotPast && isSoldOut ? (
                                        <span className="text-[10px] font-medium text-rose-500 leading-none mt-0.5">Sold out</span>
                                      ) : !isSlotPast && remainingInventory !== -1 ? (
                                        <span className={`text-[10px] font-medium leading-none mt-0.5 tabular-nums ${isSelected ? 'text-white/85' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                          {remainingInventory} left
                                        </span>
                                      ) : null}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    {/* STEP 3: Number of Travelers */}
                    <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#e3000f] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          3
                        </span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                          Number of Travelers <span className="text-[#e3000f]">*</span>
                        </h3>
                      </div>

                      <div className="space-y-2.5">
                        {/* Adult Ticket */}
                        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/30">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Adult Ticket</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Age 13–99 years</p>
                          </div>
                          <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 select-none shrink-0">
                            <button
                              type="button"
                              aria-label="Decrease adult tickets"
                              disabled={guestCount <= 1}
                              onClick={() => setGuestCount(prev => Math.max(1, prev - 1))}
                              className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-l-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-9 text-center font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                              {guestCount}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase adult tickets"
                              disabled={guestCount >= 10}
                              onClick={() => setGuestCount(prev => Math.min(10, prev + 1))}
                              className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-r-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Child Ticket */}
                        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/30">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Child Ticket</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Age 4–12 years (40% off)</p>
                          </div>
                          <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 select-none shrink-0">
                            <button
                              type="button"
                              aria-label="Decrease child tickets"
                              disabled={childCount <= 0}
                              onClick={() => setChildCount(prev => Math.max(0, prev - 1))}
                              className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-l-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-9 text-center font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                              {childCount}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase child tickets"
                              disabled={childCount >= 10}
                              onClick={() => setChildCount(prev => Math.min(10, prev + 1))}
                              className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-r-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* STEP 4: Required Booking Details (Primary Traveler) */}
                    <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-full bg-[#e3000f] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            4
                          </span>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                            Required Booking Details (Primary Traveler) <span className="text-[#e3000f]">*</span>
                          </h3>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 pl-8">
                          Please provide the details of the traveler who will receive the ticket and voucher.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            First Name <span className="text-[#e3000f]">*</span>
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              required
                              value={travelerFirstName}
                              onChange={(e) => setTravelerFirstName(e.target.value)}
                              placeholder="Enter first name"
                              className="w-full h-10 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            Last Name <span className="text-[#e3000f]">*</span>
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              required
                              value={travelerLastName}
                              onChange={(e) => setTravelerLastName(e.target.value)}
                              placeholder="Enter last name"
                              className="w-full h-10 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            Email Address <span className="text-[#e3000f]">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="email"
                              required
                              value={guestEmail}
                              onChange={(e) => setGuestEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="w-full h-10 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            Select Your Country <span className="text-[#e3000f]">*</span>
                          </label>
                          <div className="relative">
                            <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <select
                              required
                              value={travelerCountry}
                              onChange={(e) => {
                                const countryVal = e.target.value;
                                setTravelerCountry(countryVal);
                                const found = COUNTRIES.find(c => c.name === countryVal);
                                if (found) {
                                  setTravelerCountryCode(found.dial);
                                }
                              }}
                              className="w-full h-10 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg pl-9 pr-3 text-sm text-slate-900 dark:text-white outline-none transition-colors cursor-pointer"
                            >
                              <option value="">Select Country</option>
                              {COUNTRIES.map((c) => (
                                <option key={c.name} value={c.name}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            Country Code <span className="text-[#e3000f]">*</span>
                          </label>
                          <select
                            required
                            value={travelerCountryCode}
                            onChange={(e) => setTravelerCountryCode(e.target.value)}
                            className="w-full h-10 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg px-3 text-sm text-slate-900 dark:text-white outline-none transition-colors cursor-pointer"
                          >
                            <option value="">Select Code</option>
                            {Array.from(new Set(COUNTRIES.map(c => c.dial)))
                              .sort((a, b) => parseInt(a.replace('+', '')) - parseInt(b.replace('+', '')))
                              .map((dial) => {
                                const list = COUNTRIES.filter(c => c.dial === dial);
                                const labels = list.map(c => c.code).join('/');
                                return (
                                  <option key={dial} value={dial}>
                                    {dial} ({labels})
                                  </option>
                                );
                              })}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            Phone Number <span className="text-[#e3000f]">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="tel"
                              required
                              value={travelerPhoneNumber}
                              onChange={(e) => setTravelerPhoneNumber(e.target.value)}
                              placeholder="Enter phone number"
                              className="w-full h-10 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                            Special Requests (Optional)
                          </label>
                          <textarea
                            value={specialRequests}
                            onChange={(e) => setSpecialRequests(e.target.value.slice(0, 500))}
                            placeholder="Any specific requests or requirements for our team (optional)..."
                            maxLength={500}
                            rows={3}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors resize-none"
                          />
                          <div className="text-right text-[11px] font-mono tabular-nums text-slate-400">
                            {specialRequests.length}/500
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* STEP 5: Additional Passengers Details */}
                    {additionalPassengers.length > 0 && (
                      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-[#e3000f] text-white text-xs font-bold flex items-center justify-center shrink-0">
                              5
                            </span>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                              Additional Passengers Details <span className="text-[#e3000f]">*</span>
                            </h3>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 pl-8">
                            Please provide the full names of other travelers as printed on their passport or ID.
                          </p>
                        </div>

                        <div className="space-y-3">
                          {additionalPassengers.map((p, idx) => (
                            <div
                              key={`${p.type}-${p.index}`}
                              className="p-4 rounded-xl border border-rose-100 dark:border-slate-800 bg-rose-50/40 dark:bg-slate-950/50 flex flex-col sm:flex-row gap-3.5 items-start"
                            >
                              <div className="w-9 h-9 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                                <User className="w-4.5 h-4.5" />
                              </div>
                              <div className="flex-1 w-full space-y-2.5">
                                <span className="text-xs font-bold text-[#e3000f] block">
                                  Traveler {idx + 2} ({p.type} Ticket)
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                      First Name <span className="text-[#e3000f]">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={p.firstName}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setAdditionalPassengers(prev => prev.map((item, i) => i === idx ? { ...item, firstName: val } : item));
                                      }}
                                      placeholder="e.g. Maria"
                                      className="w-full h-9.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                      Last Name <span className="text-[#e3000f]">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={p.lastName}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setAdditionalPassengers(prev => prev.map((item, i) => i === idx ? { ...item, lastName: val } : item));
                                      }}
                                      placeholder="e.g. Garcia"
                                      className="w-full h-9.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
                                    />
                                  </div>
                                  {p.type === 'Child' && (
                                    <div className="space-y-1 sm:col-span-2">
                                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                        Date of Birth <span className="text-[#e3000f]">*</span>{' '}
                                        <span className="font-normal text-slate-400">(Child ticket, age 4–12)</span>
                                      </label>
                                      <input
                                        type="date"
                                        required
                                        value={p.dateOfBirth || ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setAdditionalPassengers(prev => prev.map((item, i) => i === idx ? { ...item, dateOfBirth: val } : item));
                                        }}
                                        className="w-full h-9.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 rounded-lg px-3 text-sm text-slate-900 dark:text-white outline-none transition-colors"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    </>
                    ) : (
                      /* PAYMENT STEP: Traveler Recap + Payment Methods + Checkout Actions */
                      <div className="space-y-4">
                        {/* Traveler & Booking Recap */}
                        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                                Traveler & Booking Details
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCheckoutError(null);
                                setCheckoutStep('details');
                                document.getElementById('booking-form-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b66f5] dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                            >
                              <PenLine className="w-3.5 h-3.5" />
                              <span>Edit Details</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            <div className="space-y-1">
                              <span className="text-slate-500 dark:text-slate-400 block">Primary Traveler</span>
                              <p className="font-semibold text-slate-900 dark:text-white text-sm">
                                {travelerFirstName} {travelerLastName}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">{guestEmail}</p>
                              <p className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                                {travelerCountryCode} {travelerPhoneNumber}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <span className="text-slate-500 dark:text-slate-400 block">Visit Schedule</span>
                              <p className="font-semibold text-slate-900 dark:text-white text-sm">
                                {formattedDate} · {selectedTimeSlot}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                {guestCount} Adult{guestCount > 1 ? 's' : ''}
                                {childCount > 0 ? `, ${childCount} Child${childCount > 1 ? 'ren' : ''}` : ''}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">{travelerCountry}</p>
                            </div>
                          </div>

                          {additionalPassengers.length > 0 && (
                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                              <span className="text-slate-500 dark:text-slate-400 block mb-1.5">Additional Travelers</span>
                              <div className="flex flex-wrap gap-2">
                                {additionalPassengers.map((p, idx) => (
                                  <span
                                    key={`${p.type}-${p.index}-${idx}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                                  >
                                    <User className="w-3 h-3 text-slate-400" />
                                    {p.firstName} {p.lastName} ({p.type})
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {specialRequests.trim() && (
                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                              <span className="text-slate-500 dark:text-slate-400 block mb-1">Special Requests</span>
                              <p className="text-slate-700 dark:text-slate-300">{specialRequests}</p>
                            </div>
                          )}
                        </div>

                        {/* Payment Methods Card */}
                        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-5">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-full bg-[#e3000f] text-white text-xs font-bold flex items-center justify-center shrink-0">
                                <Lock className="w-3.5 h-3.5" />
                              </span>
                              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                                Payment Method
                              </h3>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 pl-8">
                              Only currently available payment methods are shown below.
                            </p>
                          </div>

                          {paypalAvailable && (
                            <div className="space-y-2.5">
                              {/* PayPal Option */}
                              <button
                                type="button"
                                onClick={() => {
                                  setCheckoutError(null);
                                  setPaymentMethod('paypal');
                                }}
                                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-[#0b66f5] bg-sky-50/40 dark:bg-sky-950/25 text-left transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="w-4.5 h-4.5 rounded-full border-2 border-[#e3000f] flex items-center justify-center shrink-0">
                                    <span className="w-2 h-2 rounded-full bg-[#e3000f]" />
                                  </span>
                                  <span className="text-sm font-black tracking-tight">
                                    <span className="text-[#003087] dark:text-[#6db3ff]">Pay</span>
                                    <span className="text-[#009cde] dark:text-[#4cc9ff]">Pal</span>
                                  </span>
                                </div>
                                <span className="text-[11px] font-semibold text-[#0b66f5] dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 border border-sky-200/70 dark:border-sky-800/50 px-2 py-0.5 rounded-md">
                                  Available
                                </span>
                              </button>
                            </div>
                          )}

                          {checkoutError && (
                            <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-medium rounded-xl flex items-center gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              <span className="leading-snug">{checkoutError}</span>
                            </div>
                          )}

                          <div className="pt-1">
                            <PayPalCheckoutButton
                              amountEur={totalPriceFloat}
                              attractionId={attraction.id}
                              attractionName={`${attraction.name} - ${selectedPackage.name}`}
                              bookingDate={bookingDate}
                              ticketsCount={guestCount + childCount}
                              disabled={isSubmitting}
                              onValidateBeforeOrder={validateCheckoutForm}
                              onPaymentSuccess={handlePayPalPaymentSuccess}
                              onPaymentError={(msg) => setCheckoutError(msg)}
                              onConfigLoaded={(cfg) => {
                                const isReady = Boolean(cfg.enabled && cfg.clientId);
                                setPaypalAvailable(isReady);
                                if (isReady) {
                                  setPaymentMethod('paypal');
                                }
                              }}
                            />
                          </div>

                          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
                            By proceeding, you agree to our{' '}
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Terms & Conditions
                            </span>{' '}
                            and{' '}
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Privacy Policy
                            </span>.
                          </p>
                        </div>
                      </div>
                    )}

                  </div>

                  {/* Right Column - Sticky Booking Summary & Payment (4 cols) */}
                  <div className="lg:col-span-4 lg:sticky lg:top-24 order-1 lg:order-2 min-w-0">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
                      {/* Summary Header */}
                      <div className="flex items-center gap-2 pb-3.5 border-b border-slate-100 dark:border-slate-800">
                        <Ticket className="w-5 h-5 text-[#0b66f5] shrink-0" />
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">
                          Booking Summary
                        </h4>
                      </div>

                      {/* Attraction Card */}
                      <div className="flex gap-3">
                        <img
                          src={mainImage}
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (!target.src.includes('photo-1512470876302')) {
                              target.src = 'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&q=80&w=200';
                            }
                          }}
                          className="w-18 h-16 object-cover rounded-xl shrink-0 border border-slate-200 dark:border-slate-800"
                          alt={attraction.name}
                          referrerPolicy="no-referrer"
                          decoding="async"
                        />
                        <div className="min-w-0 space-y-1">
                          <h5 className="text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                            {attraction.name}
                          </h5>
                          {approvedReviewsCount > 0 && (
                            <div className="flex items-center gap-1 text-xs">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {averageRating.toFixed(1)}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                ({approvedReviewsCount.toLocaleString()})
                              </span>
                            </div>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {selectedPackage.name}
                          </p>
                        </div>
                      </div>

                      {/* Chosen Details */}
                      <div className="space-y-2.5 py-3.5 border-y border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                        <div className="flex items-center gap-2.5">
                          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-slate-500 dark:text-slate-400 w-16 shrink-0">Date</span>
                          <span className="font-semibold text-slate-900 dark:text-white truncate">{formattedDate}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-slate-500 dark:text-slate-400 w-16 shrink-0">Time</span>
                          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{selectedTimeSlot}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-slate-500 dark:text-slate-400 w-16 shrink-0">Location</span>
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {attraction.city}{attraction.country ? `, ${attraction.country}` : ''}
                          </span>
                        </div>
                      </div>

                      {/* Price Breakdown */}
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>{t('adultTicket', 'Adult Tickets')}</span>
                          <span className="font-medium tabular-nums text-slate-900 dark:text-white" dir="ltr">
                            {guestCount} × {formatPrice(pricePerItem, 'EUR')}
                          </span>
                        </div>
                        {childCount > 0 && (
                          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                            <span>{t('childTicket', 'Child Tickets')}</span>
                            <span className="font-medium tabular-nums text-slate-900 dark:text-white" dir="ltr">
                              {childCount} × {formatPrice(childPricePerItem, 'EUR')}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>{t('bookingFee', 'Booking Fee')}</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums" dir="ltr">
                            {formatPrice(0, 'EUR')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>{t('taxesVat', 'Local Taxes & VAT')}</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {t('included', 'Included')}
                          </span>
                        </div>
                        {promoDiscount > 0 && (
                          <div className="flex items-center justify-between font-semibold text-emerald-600 dark:text-emerald-400">
                            <span>{t('promoDiscount', 'Promo Discount')}</span>
                            <span className="tabular-nums" dir="ltr">-{formatPrice(promoDiscount, 'EUR')}</span>
                          </div>
                        )}
                      </div>

                      {/* Promo Code */}
                      <div className="space-y-1.5">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder={t('promoCode', 'Promo Code')}
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value)}
                            className="flex-1 min-w-0 h-9 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#e3000f]/15 focus:border-[#e3000f]"
                          />
                          <button
                            type="button"
                            onClick={handleApplyPromo}
                            className="shrink-0 h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            {t('apply', 'Apply')}
                          </button>
                        </div>
                        {promoError && <p className="text-rose-500 text-xs font-medium">{promoError}</p>}
                        {promoSuccess && <p className="text-emerald-600 dark:text-emerald-400 text-xs font-medium">{promoSuccess}</p>}
                      </div>

                      {/* Total Amount */}
                      {(() => {
                        const dualTotal = getDualPrice(totalPriceFloat, 'EUR');
                        return (
                          <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                            <div className="flex items-baseline justify-between gap-2">
                              <div>
                                <span className="text-sm font-bold text-slate-900 dark:text-white block">
                                  {dualTotal.isForeignCurrency
                                    ? t('estimatedTotalCurrency', 'Estimated Total ({currency})', { currency: dualTotal.currencyCode })
                                    : 'Total Amount'}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {t('paymentCurrencyBadge', 'Charged in EUR')}
                                </span>
                              </div>
                              <span className="text-2xl font-bold text-[#e3000f] tabular-nums" dir="ltr">
                                {dualTotal.formattedConverted}
                              </span>
                            </div>

                            {dualTotal.isForeignCurrency && (
                              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/40 px-3 py-2 text-[11px] space-y-0.5">
                                <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                                  <span>{t('finalPaymentAmountEur', 'Final payment amount (EUR)')}</span>
                                  <span className="tabular-nums font-mono" dir="ltr">{dualTotal.formattedBase}</span>
                                </div>
                                <p className="text-slate-500 dark:text-slate-400 leading-snug">
                                  {t('chargedInEurDisclaimer', 'Displayed in {currency} for convenience. Your final payment is processed in EUR (€).', { currency: dualTotal.currencyCode })}
                                </p>
                              </div>
                            )}

                            {(() => {
                              const localPriceStr = formatLocalPrice(totalPriceFloat);
                              if (localPriceStr && !dualTotal.isForeignCurrency) {
                                return (
                                  <span className="text-[11px] text-slate-500 font-medium block" dir="ltr">
                                    {localPriceStr}
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        );
                      })()}

                      {/* Secure Checkout Banner */}
                      <div className="flex items-center justify-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/60 dark:border-emerald-800/50">
                        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="text-left">
                          <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 leading-tight">
                            Secure & Encrypted Checkout
                          </p>
                          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 leading-tight">
                            Your information is safe with us
                          </p>
                        </div>
                      </div>

                      {/* Step Action CTA (Details Step only; Payment Methods live on Step 3) */}
                      {attraction?.isAvailable === false ? (
                        <div className="space-y-3">
                          <button
                            type="button"
                            disabled
                            className="w-full bg-slate-300 dark:bg-slate-700 text-white text-sm font-bold rounded-xl py-3 flex items-center justify-center cursor-not-allowed select-none"
                          >
                            Currently Unavailable
                          </button>
                          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/40 rounded-xl flex items-start gap-2.5 text-left">
                            <AlertCircle className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold text-rose-800 dark:text-rose-300">
                                Product Currently Not Available
                              </p>
                              <p className="text-[11px] text-rose-700/80 dark:text-rose-400/80">
                                This activity is currently unavailable for booking. Please explore other attractions.
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : checkoutStep === 'details' ? (
                        <div className="space-y-3">
                          {checkoutError && (
                            <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-medium rounded-xl flex items-center gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              <span className="leading-snug">{checkoutError}</span>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (!validateCheckoutForm()) return;
                              setCheckoutError(null);
                              setCheckoutStep('payment');
                              document.getElementById('booking-form-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="w-full bg-[#e3000f] hover:bg-[#c7000d] text-white text-sm font-bold rounded-xl py-3.5 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                          >
                            <Lock className="w-4 h-4" />
                            <span>Proceed to Payment</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
                            By proceeding, you agree to our{' '}
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Terms & Conditions
                            </span>{' '}
                            and{' '}
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Privacy Policy
                            </span>.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                </div>
              </div>
            ) : (
              <>
                {/* Two Column Layout Block */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              
              {/* LEFT COLUMN: Details, alert, accordion lists (8 columns) */}
              <div className="lg:col-span-8 space-y-6">
                
                {/* Title & Metadata Header - Below the images */}
                <div id="booking-title-section" className="space-y-2 mb-6">
                  <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                    {attraction.name}
                  </h1>

                  {/* Location & Product ID line */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400 font-semibold">
                    <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                      <MapPin className="w-3.5 h-3.5 text-[#e3000f] shrink-0" />
                      <span>{attraction.location || `${attraction.city}, ${attraction.region || 'Europe'}`}</span>
                    </span>
                    <span className="text-slate-300 dark:text-slate-700 font-normal">|</span>
                    <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-mono">
                      <Ticket className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Product ID: {getDisplayProductId(attraction)}</span>
                    </span>
                    <span className="text-slate-300 dark:text-slate-700 font-normal">|</span>
                    <div className="flex items-center gap-1.5">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" />
                      {approvedReviewsCount > 0 ? (
                        <>
                          <span className="font-extrabold text-slate-900 dark:text-white text-sm">
                            {averageRating.toFixed(1)}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 font-medium">
                            ({approvedReviewsCount.toLocaleString()} Verified {approvedReviewsCount === 1 ? 'Review' : 'Reviews'})
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          No verified reviews yet
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Activity Experience Video Showcase (when uploaded in Admin Panel) */}
                {attraction?.videoUrl && (
                  <div id="video-showcase-section" className="space-y-3 pt-1">
                    <div className="flex items-center gap-2 select-none">
                      <div className="w-1.5 h-5 bg-[#e3000f] rounded-xs shrink-0" />
                      <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                        Experience Preview
                      </h3>
                    </div>
                    <div className="bg-slate-950 rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-xs">
                      <video
                        key={attraction.videoUrl}
                        src={attraction.videoUrl}
                        poster={mainImage}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-[420px] object-contain bg-black"
                      />
                    </div>
                  </div>
                )}

                {/* Highlights Panel matching reference image */}
                <div id="highlights-section" className="space-y-3 pt-1">
              <div className="flex items-center gap-2 select-none">
                <div className="w-1.5 h-5 bg-[#e3000f] rounded-xs shrink-0" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  Highlights
                </h3>
              </div>
              <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
                <div className="space-y-3">
                  {highlightsList.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <Check className="w-4.5 h-4.5 text-[#e3000f] stroke-[3] shrink-0 mt-0.5" />
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Select Package Options Panel */}
            {attraction?.isAvailable !== false && (
              <div id="select-package-options-section" className="space-y-3 pt-2 scroll-mt-24">
                <div className="flex items-center gap-2 select-none">
                  <div className="w-1.5 h-5 bg-[#e3000f] rounded-xs shrink-0" />
                  <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                    Select Package Options
                  </h3>
                </div>

                <div className="space-y-3">
                  {dynamicPackages.map((pkg, index) => {
                    const isSelected = selectedPackageId === pkg.id || (index === 0 && !selectedPackageId);
                    const isExpanded = expandedPackageId === pkg.id || (index === 0 && expandedPackageId === null);
                    
                    return (
                      <div
                        key={pkg.id}
                        id={index === 0 ? "package-card-first" : `package-card-${pkg.id}`}
                        onClick={() => {
                          setSelectedPackageId(pkg.id);
                          setExpandedPackageId(pkg.id);
                        }}
                        className={`relative rounded-2xl transition-all duration-300 select-none outline-none scroll-mt-24 p-4 sm:p-5 cursor-pointer ${
                          isSelected
                            ? 'bg-white dark:bg-slate-900 border-2 border-[#e3000f] shadow-xs'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        {/* Most Booked badge on first package */}
                        {index === 0 && (
                          <div className="mb-2.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-black bg-[#00a651] text-white px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                              <Star className="w-3 h-3 fill-white text-white" />
                              MOST BOOKED
                            </span>
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            {/* Radio indicator */}
                            <div className="w-4.5 h-4.5 rounded-full border-2 border-[#e3000f] flex items-center justify-center shrink-0 mt-0.5">
                              {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-[#e3000f]" />}
                            </div>

                            <div className="space-y-1 min-w-0">
                              <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                                {pkg.name}
                              </h4>
                              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{pkg.duration || "Flexible"}</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedPackageId(isExpanded ? "" : pkg.id);
                                }}
                                className="text-xs font-bold text-[#e3000f] hover:underline cursor-pointer flex items-center gap-1 uppercase py-1"
                              >
                                <span>{isExpanded ? "HIDE DETAILS" : "VIEW DETAILS"}</span>
                                <span className="text-[9px]">{isExpanded ? "▲" : "▼"}</span>
                              </button>
                            </div>
                          </div>

                          {/* Red Book Now Pill Button */}
                          <div className="shrink-0 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBookNow(pkg);
                              }}
                              className="w-full sm:w-auto justify-center min-h-[42px] bg-[#e3000f] hover:bg-[#c7000d] active:scale-95 text-white text-xs font-bold py-2.5 px-5 rounded-full flex items-center gap-2 uppercase shadow-sm transition-all cursor-pointer whitespace-nowrap"
                            >
                              <span>BOOK NOW</span>
                              <span className="w-4.5 h-4.5 rounded-full bg-white text-[#e3000f] flex items-center justify-center shrink-0">
                                <ArrowRight className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Expanded details section - Visual List matching Image 2 */}
                        {isExpanded && (
                          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                            <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-slate-800/80">
                              <h5 className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                PACKAGE DETAILS, POLICIES & EXCLUSIONS
                              </h5>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#5fa6d9]/10 text-[#5fa6d9] border border-[#5fa6d9]/20 uppercase tracking-wider">
                                Visual List
                              </span>
                            </div>

                            <VisualListCustomerView 
                              htmlOrText={
                                pkg.notes && pkg.notes.trim() !== ''
                                  ? pkg.notes
                                  : getDefaultPackageVisualListNotes(pkg, attraction)
                              }
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

              </div>
              
              {/* RIGHT COLUMN: Interactive Checkout Pane */}
              <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-6 z-10 self-start">
                
                {/* Dynamic Checkout Box matching screenshot */}
                <div id="booking-checkout-box" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-6 shadow-xs select-none space-y-4">
                  
                  {(() => {
                    const originalPricePerItem = attraction?.discountPrice 
                      ? ((attraction?.price || 0) + (selectedPackage?.priceOffset || 0)) 
                      : Math.round(((pricePerItem || 0) / (1 - 0.45)) || 29);
                    const safeOriginal = Math.max(originalPricePerItem, pricePerItem || 1);
                    const discountPercent = Math.max(0, Math.round(((safeOriginal - (pricePerItem || 0)) / safeOriginal) * 100));

                    const dualCurrent = getDualPrice(pricePerItem || attraction.price, 'EUR');

                    return (
                      <div className="space-y-1">
                        {/* Line 1: Starting from Original Price */}
                        <div className="text-slate-500 dark:text-slate-400 font-semibold text-xs flex items-center gap-1.5">
                          <span>{t('startingFrom', 'Starting from')}</span>
                          <span className="line-through text-slate-400 dark:text-slate-500 font-medium tabular-nums" dir="ltr">
                            {formatPrice(safeOriginal, 'EUR')}
                          </span>
                        </div>

                        {/* Line 2: Price per Person */}
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-3xl sm:text-4xl font-black text-[#e3000f] tracking-tight tabular-nums" dir="ltr">
                            {dualCurrent.formattedConverted}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                            {t('perPerson', 'per Person')}
                          </span>
                        </div>

                        {/* Dual Currency Parity Note */}
                        {dualCurrent.isForeignCurrency && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tracking-tight">
                            <span>
                              {t('chargedInEurShort', 'Billed in EUR')}: <strong className="tabular-nums text-slate-700 dark:text-slate-300" dir="ltr">{dualCurrent.formattedBase}</strong>
                              {exchangeRatesTimestamp ? ` · ${exchangeRatesTimestamp}` : ''}
                            </span>
                          </div>
                        )}

                        {/* Line 3: Discount % Off badge */}
                        {discountPercent > 0 && (
                          <div className="pt-1">
                            <span className="inline-block bg-red-50 dark:bg-red-950/40 text-[#e3000f] font-bold text-xs px-2.5 py-0.5 rounded">
                              {discountPercent}% {t('offLabel', 'OFF')}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {attraction?.isAvailable === false ? (
                    <div className="space-y-3">
                      <button
                        type="button"
                        disabled
                        className="w-full bg-slate-300 dark:bg-slate-700 text-white text-sm font-bold rounded-full py-3.5 flex items-center justify-center cursor-not-allowed select-none"
                      >
                        {t('currentlyUnavailable', 'Currently Unavailable')}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1">
                      {checkoutError && (
                        <div className="p-3 bg-rose-500/10 text-rose-500 text-xs font-semibold rounded-xl flex items-center gap-2 select-none">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{checkoutError}</span>
                        </div>
                      )}

                      {/* Giant Red BOOK NOW Button with arrow in white circle */}
                      {(() => {
                        const pkg = selectedPackage as any;
                        const isAffiliate =
                          (pkg?.bookingMode === 'affiliate') ||
                          (attraction?.bookingMode === 'affiliate' && pkg?.bookingMode !== 'manual');

                        return (
                          <button
                            id="finalize-booking-cta-btn"
                            type="button"
                            onClick={isAffiliate ? () => handleBookNow(selectedPackage) : handleScrollToPackages}
                            className="w-full bg-[#e3000f] hover:bg-[#c7000d] active:scale-[0.99] text-white text-base font-extrabold rounded-full py-3.5 px-6 shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2.5 cursor-pointer uppercase tracking-wider"
                          >
                            <span>{t('bookNow', 'Book Now')}</span>
                            <span className="w-5 h-5 rounded-full bg-white text-[#e3000f] flex items-center justify-center shrink-0">
                              <ArrowRight className="w-3.5 h-3.5 stroke-[3] rtl-flip" />
                            </span>
                          </button>
                        );
                      })()}

                      {/* Trust markers */}
                      <div className="pt-2 text-center space-y-1">
                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <ShieldCheck className="w-3.5 h-3.5 text-slate-800 dark:text-slate-200" />
                          <span>Secure booking by Tiqsey</span>
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                          Partnered with trusted suppliers
                        </p>
                      </div>
                    </div>
                  )}

                </div>

              </div>

            </div>

            {/* RELATED ATTRACTIONS: "Customers also bought" Section */}
            {customersAlsoBought.length > 0 && (
              <div id="related-bought-attractions" className="mt-10 pt-8 border-t border-slate-200/70 dark:border-slate-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 select-none">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-5 bg-[#e3000f] rounded-xs shrink-0" />
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                        Customers also bought
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 pl-3.5">
                      {sameCityCount > 0 && attraction.city
                        ? `Top-rated picks in ${attraction.city} and nearby experiences`
                        : 'Popular experiences travelers pair with this booking'}
                    </p>
                  </div>

                  {suggestionPageCount > 1 && (
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mr-1">
                        {safeSuggestionPage + 1} / {suggestionPageCount}
                      </span>
                      <button
                        type="button"
                        aria-label="Previous suggestions"
                        disabled={safeSuggestionPage === 0}
                        onClick={() => setSuggestionPage((p) => Math.max(0, p - 1))}
                        className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next suggestions"
                        disabled={safeSuggestionPage >= suggestionPageCount - 1}
                        onClick={() => setSuggestionPage((p) => Math.min(suggestionPageCount - 1, p + 1))}
                        className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
                  {visibleSuggestions.map((attr) => {
                    const isWish = isWishlisted(attr.id);
                    const hasDiscount = Boolean(attr.discountPrice && attr.discountPrice < attr.price);
                    const discountPct = hasDiscount
                      ? Math.round(((attr.price - attr.discountPrice!) / attr.price) * 100)
                      : 0;
                    const formattedDiscount = hasDiscount ? formatPrice(attr.discountPrice!, attr.currency || 'EUR') : null;
                    const formattedRegular = formatPrice(attr.price || 0, attr.currency || 'EUR');
                    const bookingPortalUrl = buildBookingPortalUrl(attr);

                    return (
                      <article
                        id={`related-card-${attr.id}`}
                        key={attr.id}
                        className="relative bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl overflow-hidden shadow-2xs hover:shadow-md transition-all group flex flex-col h-full"
                      >
                        {/* Wishlist button (sibling of anchor) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWishlist(attr);
                          }}
                          className="absolute top-2.5 end-2.5 z-20 w-9 h-9 rounded-full bg-white/95 dark:bg-slate-900/90 backdrop-blur-xs flex items-center justify-center text-slate-600 dark:text-slate-200 hover:text-[#e3000f] dark:hover:text-rose-400 shadow-xs transition-colors cursor-pointer"
                          aria-label={t('saveToWishlist', 'Save to Wishlist')}
                        >
                          <Heart className={`w-4 h-4 ${isWish ? 'fill-[#e3000f] text-[#e3000f]' : ''}`} />
                        </button>

                        <a
                          href={bookingPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${attr.name} — ${t('secureBookingPortal', 'Secure Booking Portal')}`}
                          className="flex flex-col flex-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e3000f] rounded-2xl"
                        >
                          {/* Image Banner */}
                          <div className="relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                            <img
                              src={attr.imageUrl}
                              alt={attr.name}
                              onError={(e) => {
                                const target = e.currentTarget;
                                if (!target.dataset.fallbackApplied) {
                                  target.dataset.fallbackApplied = '1';
                                  target.src = 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=800';
                                }
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                            {hasDiscount && discountPct > 0 ? (
                              <span className="absolute top-2.5 start-2.5 z-10 inline-flex items-center px-2 py-0.5 rounded-md bg-[#e3000f] text-white text-[11px] font-bold tabular-nums shadow-xs">
                                -{discountPct}%
                              </span>
                            ) : attr.fastTrack ? (
                              <span className="absolute top-2.5 start-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[10px] font-semibold backdrop-blur-xs">
                                <Zap className="w-3 h-3 text-amber-400" />
                                Skip the line
                              </span>
                            ) : null}
                          </div>

                          {/* Card Body */}
                          <div className="p-4 flex flex-col flex-1">
                            {/* City · Category */}
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mb-1">
                              {attr.city}
                              {attr.category ? ` · ${translateCategory(attr.category)}` : ''}
                            </p>

                            {/* Title with consistent 2-line min height */}
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug min-h-[2.45rem] group-hover:text-[#e3000f] dark:group-hover:text-rose-400 transition-colors">
                              {attr.name}
                            </h4>

                            {/* Duration / Fast Track real metadata */}
                            {(attr.duration || attr.fastTrack) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                                {attr.duration && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span className="truncate max-w-[120px]">{attr.duration}</span>
                                  </span>
                                )}
                                {attr.fastTrack && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                    <Zap className="w-3 h-3 shrink-0" />
                                    <span>Fast Track</span>
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Aligned Bottom Rating + Price Footer */}
                            <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-2">
                              <div className="flex items-center gap-1 text-xs tabular-nums min-w-0">
                                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {(attr.rating || 0).toFixed(1)}
                                </span>
                                {typeof attr.reviewsCount === 'number' && attr.reviewsCount > 0 && (
                                  <span className="text-[11px] text-slate-400 truncate">
                                    ({attr.reviewsCount.toLocaleString(language.locale || language.code)})
                                  </span>
                                )}
                              </div>

                              <div className="text-end shrink-0 tabular-nums" dir="ltr">
                                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 block leading-none mb-0.5">
                                  {t('fromLabel', 'From')}
                                </span>
                                {hasDiscount && formattedDiscount ? (
                                  <div className="flex items-baseline gap-1.5 leading-none">
                                    <span className="text-[11px] text-slate-400 line-through">
                                      {formattedRegular}
                                    </span>
                                    <span className="text-sm sm:text-base font-extrabold text-[#e3000f] dark:text-rose-400">
                                      {formattedDiscount}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-none block">
                                    {formattedRegular}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </a>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* REVIEWS GRID: "Guest Reviews" Section */}
            <div id="booking-reviews-feed" className="mt-10 pt-8 border-t border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 select-none">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-5 bg-[#e3000f] rounded-xs shrink-0" />
                    <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      Guest Reviews ({approvedReviewsCount.toLocaleString()})
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 pl-3.5">
                    Only verified, admin-approved reviews from customers with completed bookings are displayed.
                  </p>
                </div>

                {/* Write a Review triggering button */}
                <button
                  type="button"
                  onClick={handleToggleWriteReview}
                  className={`self-start sm:self-center px-4 py-1.5 rounded-full border text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                    isWritingReview
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-900 dark:hover:border-slate-400'
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>{isWritingReview ? 'Close Form' : 'WRITE A REVIEW'}</span>
                </button>
              </div>

              {/* Collapsible Verified Review Gate / Form */}
              <AnimatePresence>
                {isWritingReview && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden mb-6"
                  >
                    {!user ? (
                      /* 1. Guest User Authentication Gate */
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#e3000f] shrink-0" />
                            <span>Sign in required to write a review</span>
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
                            To keep reviews authentic, only registered customers with a completed and verified booking for this activity can submit feedback.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAuthModalOpen(true)}
                          className="self-start sm:self-center px-5 py-2.5 bg-[#e3000f] hover:bg-[#c7000d] text-white text-xs font-bold uppercase tracking-wider rounded-full transition-colors cursor-pointer shrink-0"
                        >
                          Sign In / Create Account
                        </button>
                      </div>
                    ) : eligibilityLoading ? (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                        Verifying your completed booking eligibility...
                      </div>
                    ) : newReviewSuccessMessage ? (
                      <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded-2xl p-5 flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-sm font-bold">Review submitted for moderation</p>
                          <p className="text-xs leading-relaxed">{newReviewSuccessMessage}</p>
                        </div>
                      </div>
                    ) : eligibleBookings.length === 0 ? (
                      /* 2. Booking Verification / Single-Review Gate */
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>
                            {existingOwnReviews.length > 0
                              ? 'You have already reviewed your completed booking'
                              : 'Completed booking required'}
                          </span>
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
                          {existingOwnReviews.length > 0
                            ? 'Tiqsey allows one review per completed booking. Reviews remain pending until approved by our moderation team.'
                            : ineligibleStatuses.length > 0
                            ? `Your existing booking for this activity is currently marked as ${ineligibleStatuses
                                .map((s) => s.replace(/_/g, ' '))
                                .join(', ')}. Reviews are only enabled once a booking is completed.`
                            : 'Only customers who booked and completed this experience under their signed-in account can submit a verified review.'}
                        </p>
                        {existingOwnReviews.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {existingOwnReviews.map((own) => (
                              <span
                                key={own.id}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                                  own.status === 'approved'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                                    : own.status === 'rejected'
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-slate-600/70'
                                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30'
                                }`}
                              >
                                <Star className="w-3.5 h-3.5 fill-current" />
                                <span>
                                  {own.rating}/5 ·{' '}
                                  {own.status === 'approved'
                                    ? 'Approved & Published'
                                    : own.status === 'rejected'
                                    ? 'Not Approved'
                                    : 'Pending Admin Approval'}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* 3. Verified Completed-Booking Review Form */
                      <form
                        onSubmit={handleAddReview}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <h4 className="text-xs font-black uppercase tracking-wider text-[#e3000f] flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4" />
                            <span>Submit Verified Review</span>
                          </h4>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Posting as <strong className="text-slate-800 dark:text-slate-200">{user.name}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* Linked Verified Booking */}
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                              Verified Completed Booking
                            </label>
                            <select
                              value={selectedReviewBookingId}
                              onChange={(e) => setSelectedReviewBookingId(e.target.value)}
                              className="w-full h-10 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#e3000f]"
                            >
                              {eligibleBookings.map((eb) => (
                                <option key={eb.id} value={eb.id}>
                                  {eb.orderNumber || eb.id} — {eb.bookingDate || 'Completed'}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Dynamic Rating selector */}
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                              Star Rating (1–5)
                            </label>
                            <div className="flex items-center gap-1.5 h-10 select-none">
                              {[1, 2, 3, 4, 5].map((starIdx) => (
                                <button
                                  key={starIdx}
                                  type="button"
                                  onClick={() => setNewReviewRating(starIdx)}
                                  aria-label={`Rate ${starIdx} star${starIdx > 1 ? 's' : ''}`}
                                  className="p-1 rounded transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Star
                                    className={`w-6 h-6 transition-all ${
                                      starIdx <= newReviewRating
                                        ? 'text-amber-400 fill-amber-400'
                                        : 'text-slate-300 dark:text-slate-700'
                                    }`}
                                  />
                                </button>
                              ))}
                              <span className="ml-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                                {newReviewRating} / 5
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Review Comment */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Your Review
                            </label>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {newReviewComment.trim().length} / {REVIEW_MAX_COMMENT_LENGTH}
                            </span>
                          </div>
                          <textarea
                            required
                            rows={3}
                            minLength={REVIEW_MIN_COMMENT_LENGTH}
                            maxLength={REVIEW_MAX_COMMENT_LENGTH}
                            placeholder="Share highlights from your experience, meeting point tips, or guide feedback..."
                            value={newReviewComment}
                            onChange={(e) => setNewReviewComment(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs sm:text-sm font-medium outline-hidden focus:border-[#e3000f] text-slate-800 dark:text-white placeholder-slate-400 resize-none"
                          />
                        </div>

                        {/* Optional Experience Photos */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Experience Photos (Optional · up to {REVIEW_MAX_PHOTOS})
                            </label>
                            {newReviewPhotos.length < REVIEW_MAX_PHOTOS && (
                              <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-500 cursor-pointer">
                                <Images className="w-3.5 h-3.5" />
                                <span>Add Photos</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  multiple
                                  onChange={handleReviewPhotoSelect}
                                  className="sr-only"
                                />
                              </label>
                            )}
                          </div>
                          {newReviewPhotos.length > 0 && (
                            <div className="flex flex-wrap gap-2.5">
                              {newReviewPhotos.map((photo) => (
                                <div
                                  key={photo.id}
                                  className="relative w-18 h-18 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                                >
                                  <img
                                    src={photo.url}
                                    alt={photo.caption || 'Selected review photo'}
                                    className="w-full h-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNewReviewPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                                    }
                                    aria-label="Remove photo"
                                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          {newReviewPhotoErrors.length > 0 && (
                            <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              {newReviewPhotoErrors.join(' ')}
                            </p>
                          )}
                        </div>

                        {newReviewError && (
                          <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
                            {newReviewError}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Submitted reviews stay <strong>Pending</strong> until approved by our team. One review per booking.
                          </p>
                          <button
                            type="submit"
                            disabled={isSubmittingReviewForm}
                            className="self-start sm:self-center px-5 py-2.5 bg-[#e3000f] hover:bg-[#c7000d] text-white text-xs font-bold uppercase tracking-wider rounded-full transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {isSubmittingReviewForm ? 'Submitting...' : 'Submit for Approval'}
                          </button>
                        </div>
                      </form>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Approved Reviews Showcase */}
              {reviewsLoading ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Loading verified guest reviews...
                </div>
              ) : approvedReviewsCount === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-8 sm:p-10 text-center space-y-2">
                  <div className="flex items-center justify-center gap-1 text-slate-300 dark:text-slate-700 mb-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className="w-5 h-5" />
                    ))}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    No approved reviews yet
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Overall ratings appear here once customers with verified completed bookings submit feedback and it is approved by our team.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5 select-none">
                  {/* 1. Score Summary Box — computed strictly from APPROVED reviews */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4.5 flex flex-col justify-between shadow-2xs">
                    <div className="text-center pt-1">
                      <div className="text-4xl sm:text-[42px] font-black text-slate-900 dark:text-white leading-none tabular-nums">
                        {averageRating.toFixed(1)}
                      </div>

                      <div className="flex items-center justify-center gap-0.5 text-amber-400 mt-2 mb-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              s <= Math.round(averageRating)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-200 dark:text-slate-700'
                            }`}
                          />
                        ))}
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Based on {approvedReviewsCount.toLocaleString()} approved {approvedReviewsCount === 1 ? 'review' : 'reviews'}
                      </p>
                    </div>

                    {/* Interactive star filter breakdown bars */}
                    <div className="space-y-1.5 pt-4 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {([5, 4, 3, 2, 1] as const).map((starLevel) => {
                        const cnt = ratingCounts[starLevel] || 0;
                        const pct = approvedReviewsCount > 0 ? Math.round((cnt / approvedReviewsCount) * 100) : 0;
                        const isActive = reviewFilter === starLevel;
                        return (
                          <button
                            key={starLevel}
                            type="button"
                            onClick={() => setReviewFilter(isActive ? 'all' : starLevel)}
                            className={`w-full flex items-center gap-1.5 rounded px-1 py-0.5 transition-colors cursor-pointer ${
                              isActive ? 'bg-red-50 dark:bg-red-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <span className="w-2.5 shrink-0 text-slate-800 dark:text-slate-200 font-bold text-xs">
                              {starLevel}
                            </span>
                            <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                            <div className="flex-1 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-[#e3000f] h-full rounded-full transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-7 text-right text-[10px] text-slate-500 font-medium tabular-nums">
                              {pct}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2-5: Approved Verified Guest Reviews */}
                  {visibleReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4.5 flex flex-col justify-between shadow-2xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-0.5 text-amber-400">
                            {Array.from({ length: 5 }).map((_, rIdx) => (
                              <Star
                                key={rIdx}
                                className={`w-3.5 h-3.5 ${
                                  rIdx < rev.rating
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-slate-200 dark:text-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                          {rev.verifiedBooking && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00875a]">
                              <Check className="w-3 h-3 stroke-[3]" />
                              Verified Guest
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                          &ldquo;{rev.comment}&rdquo;
                        </p>

                        {rev.photos && rev.photos.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {rev.photos.map((photo) => (
                              <button
                                key={photo.id}
                                type="button"
                                onClick={() => setReviewPhotoLightbox(photo.url)}
                                className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
                                aria-label="Open review photo"
                              >
                                <img
                                  src={photo.url}
                                  alt={photo.caption || 'Guest experience photo'}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-4 mt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                          {rev.name}
                        </span>
                        <span className="text-[10px] shrink-0">{rev.date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {reviewFilter !== 'all' && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={() => setReviewFilter('all')}
                    className="text-xs font-semibold text-[#e3000f] hover:underline cursor-pointer"
                  >
                    Clear {reviewFilter}-star filter
                  </button>
                </div>
              )}

              {/* Extra reviews toggle if more than 4 */}
              {filteredReviews.length > 4 && (
                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllReviews(!showAllReviews)}
                    className="px-5 py-2 border border-slate-200 dark:border-slate-800 hover:border-slate-400 rounded-full text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {showAllReviews ? 'Show Fewer Reviews' : `Show All ${filteredReviews.length} Reviews`}
                  </button>
                </div>
              )}

              {/* Review Photo Lightbox */}
              {reviewPhotoLightbox && (
                <div
                  className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
                  onClick={() => setReviewPhotoLightbox(null)}
                >
                  <button
                    type="button"
                    onClick={() => setReviewPhotoLightbox(null)}
                    aria-label="Close photo"
                    className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <img
                    src={reviewPhotoLightbox}
                    alt="Verified guest review photo"
                    className="max-w-full max-h-[85dvh] rounded-xl object-contain"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              )}
            </div>
          </>
        )}
          </div>
        ) : (
          
          /* BOOKING CONFIRMED RECEIPT SCREEN */
          <motion.div 
            id="receipt-success-screen"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="max-w-xl mx-auto p-6 md:p-10 bg-white dark:bg-slate-900 border border-gray-150 dark:border-slate-800 rounded-3xl shadow-lg mt-8 text-center"
          >
            <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-emerald-500/15">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mb-2 uppercase">
              {t('thankYouForOrder', 'Thank you for your order!')}
            </h2>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-8 leading-relaxed">
              {t('orderProcessingNotice', 'Your order is being processed and will take a maximum of 30 minutes to be confirmed.')}
            </p>

            {/* Digitized boarding Pass visualization typical of travel apps */}
            <div className="bg-gray-50 dark:bg-slate-950 p-6 rounded-3xl border border-gray-200 dark:border-slate-800 text-left relative overflow-hidden mb-8 shadow-xs">
              
              {/* Card notches represent booking slip visual details */}
              <div className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white dark:bg-slate-900 border-r border-gray-200 dark:border-slate-850" />
              <div className="absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white dark:bg-slate-900 border-l border-gray-200 dark:border-slate-850" />

              <div className="flex gap-4 items-center mb-5 border-b border-dashed border-gray-200 dark:border-slate-800 pb-4">
                <img src={mainImage} className="w-16 h-16 object-cover rounded-xl shrink-0 border border-gray-200 dark:border-slate-850" alt="Attraction summary ticket" referrerPolicy="no-referrer" />
                <div>
                  <span className="text-[10px] font-black uppercase text-brand tracking-widest leading-none block mb-1">{t('explorerTicketPass', 'Explorer Ticket Pass')}</span>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white line-clamp-1">{attraction.name}</h4>
                  <div className="mt-1.5 space-y-1">
                    <span className="text-[11px] sm:text-[11.5px] font-mono font-bold text-slate-500 dark:text-slate-400 block">
                      {t('orderNumber', 'Order Number')}: <span className="text-slate-800 dark:text-slate-200 font-extrabold bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/50 dark:border-slate-700/50">{bookingSuccess.order_number || bookingSuccess.orderId || 'OD631794549437610'}</span>
                    </span>
                    <span className="text-[11px] sm:text-[11.5px] font-mono font-bold text-slate-500 dark:text-slate-400 block">
                      {t('pnrNumber', 'PNR Number')}: <span className="text-slate-800 dark:text-slate-200 font-extrabold bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/50 dark:border-slate-700/50">{bookingSuccess.pnr_number || bookingSuccess.bookingRef || 'BKDDFLYY8XM'}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-y-4 text-xs font-bold leading-normal">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">{t('reservationDate', 'Reservation Date')}</span>
                  <span className="text-[#1a1a1a] dark:text-slate-200 font-extrabold">{bookingSuccess.bookingDate || bookingDate}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">{t('admissionTime', 'Admission Time')}</span>
                  <span className="text-[#1a1a1a] dark:text-slate-200 font-extrabold">{selectedTimeSlot}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">{t('primaryTraveler', 'Primary Traveler')}</span>
                  <span className="text-[#1a1a1a] dark:text-slate-200 font-extrabold truncate block max-w-[150px]">{bookingSuccess.guestInfo?.name || guestName}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">{t('participants', 'Participants')}</span>
                  <span className="text-[#1a1a1a] dark:text-slate-200 font-extrabold">
                    {guestCount} {t('adultTicket', 'Adult Ticket')}{guestCount > 1 ? 's' : ''}
                    {childCount > 0 && `, ${childCount} ${t('childTicket', 'Child Ticket')}${childCount > 1 ? 's' : ''}`}
                  </span>
                </div>
                {additionalPassengers.length > 0 && (
                  <div className="col-span-2 border-t border-dashed border-gray-200 dark:border-slate-800/60 pt-3 mt-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">{t('additionalPassengers', 'Additional Passengers')}</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[#1a1a1a] dark:text-slate-200 font-extrabold text-[11px]">
                      {additionalPassengers.map((p, pIdx) => (
                        <div key={pIdx} className="truncate flex items-center gap-1">
                          <span>👤</span>
                          <span className="truncate">{p.firstName} {p.lastName}</span>
                          <span className="text-slate-400 dark:text-slate-500 font-bold text-[9px] shrink-0">
                            ({p.type}{p.type === 'Child' && p.dateOfBirth ? `, DOB: ${p.dateOfBirth}` : ''})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">{t('amountProcessed', 'Amount Processed')}</span>
                  <span className="text-brand text-sm font-black tabular-nums" dir="ltr">
                    {formatBaseEur(bookingSuccess.paymentPrice ?? bookingSuccess.totalPrice ?? totalPriceFloat)}
                  </span>
                  {currency.code !== 'EUR' && (
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-medium tabular-nums" dir="ltr">
                      ≈ {formatPrice(bookingSuccess.totalPrice ?? totalPriceFloat, 'EUR')}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">{t('passStatus', 'Pass Status')}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 uppercase text-[10px] font-black">
                    {t('activeAdmissionQR', 'Active admission QR')}
                  </span>
                </div>
                {bookingSuccess.paymentMethod === 'paypal' && (
                  <div className="col-span-2 pt-3 mt-1 border-t border-dashed border-gray-200 dark:border-slate-800/60 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0070ba]/10 text-[#003087] dark:text-[#75b8ff] text-[10px] font-extrabold uppercase tracking-wider">
                      Paid via PayPal
                    </span>
                    {bookingSuccess.paypalCaptureId && (
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        Capture ID: <strong className="text-slate-700 dark:text-slate-200">{bookingSuccess.paypalCaptureId}</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Digital entry ticket barcode / QR illustration */}
              <div className="mt-6 pt-5 border-t border-gray-200 dark:border-slate-800/80 flex flex-col items-center justify-center gap-2">
                <div className="w-24 h-24 bg-white p-2.5 rounded-xl border border-gray-200 shadow-sm flex items-center justify-center">
                  <img
                    src="https://upload.wikimedia.org/wikipedia/commons/d/d0/QR_code_for_all_about_QR_codes_on_English_Wikipedia.svg"
                    alt="Digital Boarding Pass Admission QR code"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest select-none" dir="ltr">
                  {t('ticketPassUUID', 'Ticket pass UUID')}: {bookingSuccess.id || 'CONF-8172901-AMS'}
                </span>
              </div>

            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-center justify-center">
              <button
                onClick={() => {
                  downloadTicketVoucher({
                    bookingId: bookingSuccess.id || 'CONF-8172901-AMS',
                    bookingRef: bookingSuccess.bookingRef || 'AMS-2910817',
                    order_number: bookingSuccess.order_number,
                    pnr_number: bookingSuccess.pnr_number,
                    attractionName: attraction.name,
                    attractionImageUrl: mainImage,
                    city: attraction.city || attraction.location || 'Europe',
                    bookingDate: bookingSuccess.bookingDate || bookingDate,
                    timeSlot: selectedTimeSlot,
                    passengerName: bookingSuccess.guestInfo?.name || guestName || 'Valued Explorer',
                    ticketsCount: guestCount + childCount,
                    totalPrice: formatBaseEur(bookingSuccess.paymentPrice ?? bookingSuccess.totalPrice ?? totalPriceFloat),
                    additionalPassengers: additionalPassengers || bookingSuccess.guestInfo?.passengers,
                  });
                }}
                className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{t('downloadTicket', 'Download Ticket')}</span>
              </button>
              <button
                id="view-my-tickets-btn"
                onClick={() => {
                  onClose();
                  if (onNavigateToBookings) {
                    onNavigateToBookings();
                  }
                }}
                className="w-full sm:w-auto px-6 py-2.5 bg-brand hover:bg-[#c7000d] active:scale-95 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer"
              >
                {t('viewMyTickets', 'View My Tickets')}
              </button>
              <button
                id="continue-explore-btn"
                onClick={onClose}
                className="w-full sm:w-auto px-6 py-2.5 bg-gray-100 dark:bg-slate-805 hover:bg-gray-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer"
              >
                {t('continueTraveling', 'Continue Traveling')}
              </button>
            </div>

          </motion.div>
        )}
      </div>

      {/* Custom Share Modal Dialog */}
      <AnimatePresence>
        {isShareModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsShareModalOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-150 dark:border-slate-800 z-10 p-5 sm:p-6 flex flex-col gap-5 select-none"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-brand" />
                  <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Share Activity
                  </h3>
                </div>
                <button
                  onClick={() => setIsShareModalOpen(false)}
                  aria-label="Close share dialog"
                  className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Activity Mini-Preview */}
              <div className="flex gap-3 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                <img
                  src={mainImage}
                  alt={attraction.name}
                  className="w-16 h-16 object-cover rounded-lg border border-slate-200/50 dark:border-slate-800/80 shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="flex flex-col justify-center min-w-0">
                  <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {attraction.name}
                  </h4>
                  <p className="text-[10px] font-bold text-slate-400 mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-brand" />
                    {attraction.city}
                  </p>
                  <div className="flex items-center gap-1 mt-1">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    <span className="text-[10px] font-black text-amber-700 dark:text-amber-400">
                      {approvedReviewsCount > 0 ? `${averageRating.toFixed(1)} / 5` : 'No reviews yet'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Copy URL Input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Activity Link URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-hidden"
                  />
                  <button
                    onClick={handleCopyLink}
                    className={`px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                      isCopied
                        ? 'bg-emerald-500 text-white'
                        : 'bg-brand text-white hover:bg-[#c7000d] active:scale-95'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Quick Share Platforms */}
              <div className="space-y-2">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                  Quick Share
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {/* Email */}
                  <a
                    href={`mailto:?subject=${encodeURIComponent(
                      `Check out ${attraction.name}`
                    )}&body=${encodeURIComponent(
                      `I found this amazing activity on Secure Bookings:\n\n${attraction.name}\n${attraction.description}\n\nView here: ${shareUrl}`
                    )}`}
                    className="flex flex-col items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-850/80 border border-slate-200/40 dark:border-slate-800/40 text-slate-600 dark:text-slate-400 hover:text-brand dark:hover:text-brand transition-colors text-center"
                  >
                    <Mail className="w-4 h-4" />
                    <span className="text-[9px] font-extrabold uppercase tracking-wide">
                      Email
                    </span>
                  </a>

                  {/* Twitter/X */}
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                      `Planning my next adventure: ${attraction.name}! Check it out:`
                    )}&url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-850/80 border border-slate-200/40 dark:border-slate-800/40 text-slate-600 dark:text-slate-400 hover:text-brand dark:hover:text-brand transition-colors text-center"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span className="text-[9px] font-extrabold uppercase tracking-wide">
                      Twitter
                    </span>
                  </a>

                  {/* WhatsApp */}
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                      `Check out this amazing activity on Secure Bookings: ${attraction.name} - ${shareUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-850/80 border border-slate-200/40 dark:border-slate-800/40 text-slate-600 dark:text-slate-400 hover:text-brand dark:hover:text-brand transition-colors text-center"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span className="text-[9px] font-extrabold uppercase tracking-wide">
                      WhatsApp
                    </span>
                  </a>

                  {/* Facebook */}
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-850/80 border border-slate-200/40 dark:border-slate-800/40 text-slate-600 dark:text-slate-400 hover:text-brand dark:hover:text-brand transition-colors text-center"
                  >
                    <Compass className="w-4 h-4" />
                    <span className="text-[9px] font-extrabold uppercase tracking-wide">
                      Facebook
                    </span>
                  </a>
                </div>
              </div>

              {/* Secure QR Code Pass */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center gap-2">
                <div className="w-24 h-24 bg-white p-2 rounded-xl border border-slate-150 shadow-xs flex items-center justify-center">
                  <img
                    src="https://upload.wikimedia.org/wikipedia/commons/d/d0/QR_code_for_all_about_QR_codes_on_English_Wikipedia.svg"
                    alt="Scan to share activity link"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="text-[8px] font-mono font-bold text-slate-400 uppercase tracking-widest text-center">
                  Scan QR code to open on mobile
                </span>
              </div>
            </motion.div>
          </div>
        )}

        {/* Affiliate Outbound Redirect Notification Toast */}
        {affiliateNotice && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 sm:max-w-sm bg-slate-900/95 dark:bg-slate-950/95 text-white p-4 rounded-2xl shadow-2xl border border-slate-700/80 backdrop-blur-md flex items-start gap-3"
          >
            <div className="w-9 h-9 rounded-xl bg-brand/20 text-brand flex items-center justify-center shrink-0 mt-0.5 border border-brand/30">
              <ExternalLink className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0 pr-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-white">Redirecting to {affiliateNotice.vendor}</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                Opening verified partner booking page. Complete your reservation on the partner site.
              </p>
              <a
                href={affiliateNotice.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-brand hover:underline font-bold mt-2 inline-flex items-center gap-1"
              >
                <span>Click here if window did not open</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <button
              type="button"
              onClick={() => setAffiliateNotice(null)}
              aria-label="Close notification"
              className="text-slate-400 hover:text-white p-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Interactive Lightbox Gallery Modal */}
      <AnimatePresence>
        {isLightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between select-none"
          >
            {/* Header: Title, Counter, and Close Button */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 bg-black/40 backdrop-blur-sm border-b border-white/10 z-10">
              <div className="flex items-center gap-3 min-w-0 pr-4">
                <span className="text-white/80 font-mono text-xs sm:text-sm font-semibold bg-white/10 px-2.5 py-1 rounded-md">
                  {activeLightboxIndex + 1} / {galleryImages.length}
                </span>
                <h3 className="text-white text-sm sm:text-base font-bold truncate">
                  {attraction.name}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeLightbox}
                  className="w-11 h-11 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  title="Close Gallery (Esc)"
                  aria-label="Close Gallery"
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </div>
            </div>

            {/* Main Stage: Image and Navigation Controls */}
            <div className="relative flex-1 flex items-center justify-center p-3 sm:p-6 md:p-8 overflow-hidden">
              {/* Prev Button */}
              <button
                type="button"
                onClick={prevLightboxImage}
                className="absolute left-3 sm:left-6 z-20 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 backdrop-blur-xs transition-all hover:scale-110 active:scale-95 cursor-pointer"
                title="Previous Image (Left arrow)"
                aria-label="Previous Image"
              >
                <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7" />
              </button>

              {/* Main Active Image */}
              <div className="relative max-w-5xl max-h-[68dvh] sm:max-h-[75dvh] w-full h-full flex items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeLightboxIndex}
                    src={galleryImages[activeLightboxIndex]}
                    alt={`${attraction.name} - Photo ${activeLightboxIndex + 1}`}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.02 }}
                    transition={{ duration: 0.2 }}
                    className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
                    referrerPolicy="no-referrer"
                    decoding="async"
                  />
                </AnimatePresence>
              </div>

              {/* Next Button */}
              <button
                type="button"
                onClick={nextLightboxImage}
                className="absolute right-3 sm:right-6 z-20 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 backdrop-blur-xs transition-all hover:scale-110 active:scale-95 cursor-pointer"
                title="Next Image (Right arrow)"
                aria-label="Next Image"
              >
                <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
              </button>
            </div>

            {/* Bottom Thumbnail Strip */}
            <div className="px-4 sm:px-6 py-3 pb-safe bg-black/50 backdrop-blur-sm border-t border-white/10 overflow-x-auto flex items-center justify-start sm:justify-center gap-2 sm:gap-3 z-10">
              {galleryImages.map((img, idx) => (
                <button
                  key={`thumb-${idx}`}
                  type="button"
                  onClick={() => setActiveLightboxIndex(idx)}
                  className={`relative w-14 h-11 sm:w-20 sm:h-14 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                    activeLightboxIndex === idx
                      ? 'border-brand scale-105 shadow-md shadow-brand/20 opacity-100 ring-2 ring-brand/40'
                      : 'border-transparent opacity-50 hover:opacity-90'
                  }`}
                >
                  <img
                    src={img}
                    alt={`Thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile/Tablet Sticky Bottom Booking Bar */}
      {!bookingFormStep && !bookingSuccess && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 px-4 py-2.5 pb-safe shadow-[0_-6px_24px_rgba(15,23,42,0.08)]">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block leading-tight">
                {t('startingFrom', 'Starting from')}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black text-[#e3000f] tabular-nums leading-tight" dir="ltr">
                  {formatPrice(pricePerItem || attraction.price, 'EUR')}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                  / {t('perPersonShort', 'person')}
                </span>
              </div>
            </div>

            {attraction?.isAvailable === false ? (
              <button
                type="button"
                disabled
                className="min-h-[44px] px-5 bg-slate-300 dark:bg-slate-700 text-white text-xs font-bold rounded-full cursor-not-allowed shrink-0"
              >
                {t('unavailable', 'Unavailable')}
              </button>
            ) : (
              (() => {
                const pkg = selectedPackage as any;
                const isAffiliate =
                  (pkg?.bookingMode === 'affiliate') ||
                  (attraction?.bookingMode === 'affiliate' && pkg?.bookingMode !== 'manual');
                return (
                  <button
                    type="button"
                    onClick={isAffiliate ? () => handleBookNow(selectedPackage) : handleScrollToPackages}
                    className="min-h-[44px] px-6 bg-[#e3000f] hover:bg-[#c7000d] active:scale-95 text-white text-xs sm:text-sm font-extrabold rounded-full shadow-md flex items-center justify-center gap-2 uppercase tracking-wider shrink-0 cursor-pointer"
                  >
                    <span>{t('bookNow', 'Book Now')}</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5] rtl-flip" />
                  </button>
                );
              })()
            )}
          </div>
        </div>
      )}
    </div>
  );
}
