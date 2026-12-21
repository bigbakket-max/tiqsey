import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Box,
  ChevronRight,
  FileText,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Ticket,
  X,
  CalendarDays,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { motion } from 'motion/react';
import { POPULAR_ATTRACTIONS } from '../../data/mockData';
import { getStoredBanners } from '../../utils/bannerStorage';
import { useBlog } from '../../contexts/BlogContext';
import { loadVendors } from '../utils/vendorsStore';
import { ReferenceBadge } from '../components/ReferenceBadge';
import { normalizeOrderId, normalizePnr } from '../utils/bookingReferences';
import { formatAdminCurrency } from '../utils/adminCurrency';
import {
  ADMIN_EASE,
  AdminStatusBadge,
  normalizeStatusVariant,
  SkeletonBox,
} from '../components/AdminMotion';

type TimeRange = '7d' | '30d' | '90d';
type StatusFilter = 'all' | 'confirmed' | 'pending' | 'completed';

interface NormalizedBooking {
  id: string;
  orderId: string;
  pnr: string;
  customer: string;
  email: string;
  item: string;
  amountValue: number;
  currency: string;
  amountFormatted: string;
  statusRaw: string;
  statusLabel: string;
  dateRaw: string;
  timestamp: number | null;
  dateLabel: string;
}

interface ChartPoint {
  label: string;
  revenue: number;
  bookings: number;
}

function parseBookingTimestamp(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  const str = String(value).trim();
  if (!str) return null;
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : parsed;
}

function formatShortDate(timestamp: number | null, fallback: string): string {
  if (!timestamp) return fallback || '—';
  const d = new Date(timestamp);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function normalizeBookingRecord(b: Record<string, any>): NormalizedBooking {
  const currency = String(b.paymentCurrency || b.payment_currency || b.currency || 'EUR').toUpperCase();
  const rawAmt =
    b.paymentPrice !== undefined && b.paymentPrice !== null
      ? Number(b.paymentPrice)
      : b.payment_price !== undefined && b.payment_price !== null
      ? Number(b.payment_price)
      : Number(b.totalPrice ?? b.total_price ?? 0);
  const amountValue = Number.isFinite(rawAmt) ? rawAmt : 0;

  const statusRaw = String(b.status || 'confirmed').toLowerCase().trim();
  const statusLabel = statusRaw ? statusRaw.charAt(0).toUpperCase() + statusRaw.slice(1) : 'Confirmed';

  const dateRaw = String(b.createdAt || b.created_at || b.bookingDate || b.booking_date || '');
  const timestamp = parseBookingTimestamp(dateRaw);

  const guestInfo = b.guestInfo && typeof b.guestInfo === 'object' ? b.guestInfo : {};

  return {
    id: String(b.id),
    orderId: normalizeOrderId(b.order_number || b.orderId, String(b.id)),
    pnr: normalizePnr(b.pnr_number || b.bookingRef, String(b.id)),
    customer: String(b.customerName || guestInfo.name || b.guest_name || 'Guest Traveler'),
    email: String(b.customerEmail || guestInfo.email || b.guest_email || ''),
    item: String(b.attractionName || b.attraction_name || 'Tour Activity'),
    amountValue,
    currency,
    amountFormatted: formatAdminCurrency(amountValue, currency),
    statusRaw,
    statusLabel,
    dateRaw,
    timestamp,
    dateLabel: formatShortDate(timestamp, dateRaw ? dateRaw.slice(0, 10) : '—'),
  };
}

function buildChartSeries(
  bookings: NormalizedBooking[],
  range: TimeRange,
  primaryCurrency: string
): { points: ChartPoint[]; hasData: boolean } {
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  const endMs = now.getTime();

  const validBookings = bookings.filter(
    (b) => b.timestamp !== null && b.statusRaw !== 'cancelled' && b.statusRaw !== 'rejected'
  );

  if (range === '7d') {
    const days: { start: number; end: number; label: string; revenue: number; bookings: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const startDate = new Date(endMs);
      startDate.setDate(startDate.getDate() - i);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(startDate);
      endDate.setHours(23, 59, 59, 999);
      days.push({
        start: startDate.getTime(),
        end: endDate.getTime(),
        label: startDate.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }),
        revenue: 0,
        bookings: 0,
      });
    }

    let hasData = false;
    for (const b of validBookings) {
      const ts = b.timestamp!;
      const bucket = days.find((d) => ts >= d.start && ts <= d.end);
      if (bucket) {
        hasData = true;
        bucket.bookings += 1;
        if (b.currency === primaryCurrency) {
          bucket.revenue += b.amountValue;
        }
      }
    }

    return {
      points: days.map(({ label, revenue, bookings: count }) => ({
        label,
        revenue: Math.round(revenue * 100) / 100,
        bookings: count,
      })),
      hasData,
    };
  }

  if (range === '30d') {
    const buckets: { start: number; end: number; label: string; revenue: number; bookings: number }[] = [];
    for (let i = 4; i >= 0; i--) {
      const endDate = new Date(endMs);
      endDate.setDate(endDate.getDate() - i * 6);
      endDate.setHours(23, 59, 59, 999);
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - 5);
      startDate.setHours(0, 0, 0, 0);
      buckets.push({
        start: startDate.getTime(),
        end: endDate.getTime(),
        label: startDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        revenue: 0,
        bookings: 0,
      });
    }

    let hasData = false;
    for (const b of validBookings) {
      const ts = b.timestamp!;
      const bucket = buckets.find((d) => ts >= d.start && ts <= d.end);
      if (bucket) {
        hasData = true;
        bucket.bookings += 1;
        if (b.currency === primaryCurrency) {
          bucket.revenue += b.amountValue;
        }
      }
    }

    return {
      points: buckets.map(({ label, revenue, bookings: count }) => ({
        label,
        revenue: Math.round(revenue * 100) / 100,
        bookings: count,
      })),
      hasData,
    };
  }

  // 90d -> 3 calendar month buckets
  const months: { start: number; end: number; label: string; revenue: number; bookings: number }[] = [];
  for (let i = 2; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
    months.push({
      start,
      end,
      label: d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }),
      revenue: 0,
      bookings: 0,
    });
  }

  let hasData = false;
  for (const b of validBookings) {
    const ts = b.timestamp!;
    const bucket = months.find((m) => ts >= m.start && ts <= m.end);
    if (bucket) {
      hasData = true;
      bucket.bookings += 1;
      if (b.currency === primaryCurrency) {
        bucket.revenue += b.amountValue;
      }
    }
  }

  return {
    points: months.map(({ label, revenue, bookings: count }) => ({
      label,
      revenue: Math.round(revenue * 100) / 100,
      bookings: count,
    })),
    hasData,
  };
}

function ChartTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; value?: number }>;
  label?: string;
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const revenueEntry = payload.find((p) => p.dataKey === 'revenue');
  const bookingsEntry = payload.find((p) => p.dataKey === 'bookings');

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 shadow-sm text-xs">
      <p className="font-semibold text-slate-900 dark:text-white mb-1.5">{label}</p>
      <div className="space-y-1 font-mono tabular-nums">
        {revenueEntry !== undefined && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-full bg-[#0b66f5]" />
              Revenue
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatAdminCurrency(Number(revenueEntry.value ?? 0), currency)}
            </span>
          </div>
        )}
        {bookingsEntry !== undefined && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Bookings
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {Number(bookingsEntry.value ?? 0)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { posts } = useBlog();

  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [bookings, setBookings] = useState<NormalizedBooking[]>([]);

  const fetchBookings = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setIsRefreshing(true);
    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      const res = await fetchJsonSafely<{ success?: boolean; bookings?: Record<string, any>[] }>(
        '/api/bookings'
      );

      let rawList: Record<string, any>[] = [];
      if (
        res.isJson &&
        res.ok &&
        res.data?.success &&
        Array.isArray(res.data.bookings)
      ) {
        rawList = res.data.bookings;
      } else {
        const { supabase, isSupabaseConfigured } = await import('../../lib/supabase');
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.from('bookings').select('*').limit(100);
          if (!error && Array.isArray(data)) {
            rawList = data;
          }
        }
      }

      const valid = rawList
        .filter((b) => b && b.id && !String(b.id).startsWith('temp-'))
        .map(normalizeBookingRecord)
        .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));

      setBookings(valid);
    } catch {
      setBookings([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchBookings(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchBookings]);

  const catalogStats = useMemo(() => {
    const total = POPULAR_ATTRACTIONS.length;
    let active = 0;
    let inactive = 0;
    const categoryCounts = new Map<string, number>();

    for (const item of POPULAR_ATTRACTIONS) {
      const isLive = item.isAvailable !== false && item.status !== 'paused' && item.status !== 'draft';
      if (isLive) active += 1;
      else inactive += 1;

      const cat = item.category?.trim() || 'Other';
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
    }

    const topCategories = Array.from(categoryCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      total,
      active,
      inactive,
      categoriesCount: categoryCounts.size,
      topCategories,
    };
  }, []);

  const vendorStats = useMemo(() => {
    const vendors = loadVendors();
    const active = vendors.filter((v) => v.status === 'active').length;
    const duesByCurrency = new Map<string, number>();

    for (const v of vendors) {
      if (v.paymentsDueAmount > 0) {
        const curr = (v.currency || 'USD').toUpperCase();
        duesByCurrency.set(curr, (duesByCurrency.get(curr) ?? 0) + v.paymentsDueAmount);
      }
    }

    const sortedDues = Array.from(duesByCurrency.entries()).sort((a, b) => b[1] - a[1]);
    const primaryDue = sortedDues[0]
      ? formatAdminCurrency(sortedDues[0][1], sortedDues[0][0])
      : null;

    return {
      total: vendors.length,
      active,
      primaryDue,
      extraDueCurrencies: Math.max(0, sortedDues.length - 1),
    };
  }, []);

  const bannerStats = useMemo(() => {
    const banners = getStoredBanners();
    return {
      total: banners.length,
      active: banners.filter((b) => b.isActive).length,
    };
  }, []);

  const blogStats = useMemo(() => {
    const published = posts.filter((p) => p.status === 'Published').length;
    return { total: posts.length, published };
  }, [posts]);

  const bookingStats = useMemo(() => {
    let confirmed = 0;
    let pending = 0;
    let completed = 0;
    let cancelled = 0;
    const currencyCounts = new Map<string, number>();

    for (const b of bookings) {
      if (b.statusRaw === 'confirmed') confirmed += 1;
      else if (b.statusRaw === 'pending') pending += 1;
      else if (b.statusRaw === 'completed') completed += 1;
      else if (b.statusRaw === 'cancelled' || b.statusRaw === 'rejected') cancelled += 1;

      if (b.statusRaw !== 'cancelled' && b.statusRaw !== 'rejected') {
        currencyCounts.set(b.currency, (currencyCounts.get(b.currency) ?? 0) + 1);
      }
    }

    const primaryCurrency =
      Array.from(currencyCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'EUR';

    const billableInPrimary = bookings.filter(
      (b) =>
        b.currency === primaryCurrency &&
        b.statusRaw !== 'cancelled' &&
        b.statusRaw !== 'rejected'
    );

    const revenueTotal = billableInPrimary.reduce((sum, b) => sum + b.amountValue, 0);
    const avgOrder = billableInPrimary.length > 0 ? revenueTotal / billableInPrimary.length : 0;

    return {
      total: bookings.length,
      confirmed,
      pending,
      completed,
      cancelled,
      primaryCurrency,
      revenueTotal,
      billableCount: billableInPrimary.length,
      avgOrder,
      multiCurrency: currencyCounts.size > 1,
    };
  }, [bookings]);

  const chartData = useMemo(
    () => buildChartSeries(bookings, timeRange, bookingStats.primaryCurrency),
    [bookings, timeRange, bookingStats.primaryCurrency]
  );

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.statusRaw !== statusFilter) return false;
      if (!q) return true;
      return (
        b.orderId.toLowerCase().includes(q) ||
        b.pnr.toLowerCase().includes(q) ||
        b.customer.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.item.toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  const visibleBookings = filteredBookings.slice(0, 8);

  const operationsLinks = [
    {
      label: 'Products & Tours',
      meta: `${catalogStats.total} listed`,
      icon: Box,
      path: '/inventory',
    },
    {
      label: 'Orders & Bookings',
      meta: `${bookingStats.total} total`,
      icon: Ticket,
      path: '/bookings',
    },
    {
      label: 'Vendors',
      meta: `${vendorStats.active} active`,
      icon: Store,
      path: '/accounts/vendors',
    },
    {
      label: 'Promotional Banners',
      meta: `${bannerStats.active} active`,
      icon: Sparkles,
      path: '/promotional-banners',
    },
    {
      label: 'Travel Blog & Guides',
      meta: `${blogStats.published} published`,
      icon: FileText,
      path: '/blog',
    },
    {
      label: 'Website Builder',
      meta: 'Manage pages',
      icon: Globe,
      path: '/website/builder',
    },
  ];

  const statusBreakdown = [
    { label: 'Confirmed', count: bookingStats.confirmed, color: 'bg-emerald-500' },
    { label: 'Pending', count: bookingStats.pending, color: 'bg-amber-500' },
    { label: 'Completed', count: bookingStats.completed, color: 'bg-[#0b66f5]' },
    { label: 'Cancelled / Rejected', count: bookingStats.cancelled, color: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-5 pb-12 w-full">
      {/* Clean unboxed page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Overview of bookings, catalog inventory, vendors, and publishing.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/bookings/new-offline')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Booking</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/inventory/new')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cc] text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <SkeletonBox className="h-3.5 w-24" />
                <SkeletonBox className="h-4 w-4 rounded" />
              </div>
              <SkeletonBox className="h-7 w-28" />
              <SkeletonBox className="h-3 w-36" />
            </div>
          ))
        ) : (
          <>
            <KpiCard
              label="Total Bookings"
              value={String(bookingStats.total)}
              detail={
                bookingStats.total > 0
                  ? `${bookingStats.confirmed} confirmed · ${bookingStats.pending} pending`
                  : 'No bookings recorded yet'
              }
              icon={<Ticket className="w-4 h-4 text-slate-400 dark:text-slate-500" />}
              onClick={() => navigate('/bookings')}
            />
            <KpiCard
              label={`Booking Revenue (${bookingStats.primaryCurrency})`}
              value={formatAdminCurrency(bookingStats.revenueTotal, bookingStats.primaryCurrency)}
              detail={
                bookingStats.billableCount > 0
                  ? `Avg ${formatAdminCurrency(bookingStats.avgOrder, bookingStats.primaryCurrency)} per order${
                      bookingStats.multiCurrency ? ' · primary currency' : ''
                    }`
                  : 'No active orders yet'
              }
              icon={<CalendarDays className="w-4 h-4 text-slate-400 dark:text-slate-500" />}
              onClick={() => navigate('/bookings')}
            />
            <KpiCard
              label="Active Products"
              value={`${catalogStats.active} / ${catalogStats.total}`}
              detail={
                catalogStats.inactive > 0
                  ? `${catalogStats.inactive} paused or draft`
                  : `Across ${catalogStats.categoriesCount} categories`
              }
              icon={<Box className="w-4 h-4 text-slate-400 dark:text-slate-500" />}
              onClick={() => navigate('/inventory')}
            />
            <KpiCard
              label="Active Vendors"
              value={`${vendorStats.active} / ${vendorStats.total}`}
              detail={
                vendorStats.primaryDue
                  ? `${vendorStats.primaryDue} due${
                      vendorStats.extraDueCurrencies > 0
                        ? ` +${vendorStats.extraDueCurrencies} more`
                        : ''
                    }`
                  : 'No payments due'
              }
              icon={<Store className="w-4 h-4 text-slate-400 dark:text-slate-500" />}
              onClick={() => navigate('/accounts/vendors')}
            />
          </>
        )}
      </div>

      {/* Analytics Chart & Operations Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Revenue & Bookings Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Computed from non-cancelled bookings in {bookingStats.primaryCurrency}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="hidden sm:flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0b66f5]" />
                  Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Bookings
                </span>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80">
                {(['7d', '30d', '90d'] as const).map((range) => {
                  const isActive = timeRange === range;
                  return (
                    <button
                      key={range}
                      type="button"
                      onClick={() => setTimeRange(range)}
                      className={`relative px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        isActive
                          ? 'text-[#0b66f5] dark:text-sky-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="dashboard-time-range-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-0 bg-white dark:bg-slate-900 rounded-md shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">
                        {range === '7d' ? '7 Days' : range === '30d' ? '30 Days' : '90 Days'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="h-[260px] w-full min-w-0 flex-1">
            {isLoading ? (
              <SkeletonBox className="w-full h-full rounded-lg" />
            ) : !chartData.hasData ? (
              <div className="h-full rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-4">
                <CalendarDays className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No bookings in the last {timeRange === '7d' ? '7 days' : timeRange === '30d' ? '30 days' : '90 days'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  Revenue and booking trends appear here automatically as orders are recorded.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/bookings/new-offline')}
                  className="mt-3.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Booking
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData.points} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0b66f5" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#0b66f5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashBookingsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.16} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    dy={8}
                  />
                  <YAxis
                    yAxisId="left"
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    width={36}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    width={52}
                  />
                  <Tooltip content={<ChartTooltip currency={bookingStats.primaryCurrency} />} />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0b66f5"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#dashRevenueGrad)"
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="bookings"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#dashBookingsGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Operations Overview */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Operations Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Quick navigation across key modules.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 flex flex-col justify-between">
            {operationsLinks.map((entry) => {
              const Icon = entry.icon;
              return (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => navigate(entry.path)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left group cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-[#0b66f5] dark:group-hover:text-sky-400 transition-colors shrink-0" />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate group-hover:text-slate-950 dark:group-hover:text-white">
                      {entry.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {entry.meta}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-[#0b66f5] dark:group-hover:text-sky-400 transition-all" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Bookings & Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Bookings Table */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Bookings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {bookingStats.total > 0
                  ? `Showing ${visibleBookings.length} of ${filteredBookings.length} matching orders.`
                  : 'Incoming reservations will appear here.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchBookings(true)}
                disabled={isRefreshing}
                aria-label="Refresh bookings"
                title="Refresh bookings"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/bookings')}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#0b66f5] dark:text-sky-400 hover:underline cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'confirmed', label: 'Confirmed' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'completed', label: 'Completed' },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-[#0b66f5] dark:text-sky-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order, PNR, guest..."
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/25 focus:border-[#0b66f5]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonBox key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : visibleBookings.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
              <Ticket className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              {bookings.length === 0 ? (
                <>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    No bookings yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Create an offline booking or wait for online orders to arrive.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/bookings/new-offline')}
                    className="mt-3.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cc] text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Booking
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    No bookings match your filters
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-3 inline-flex items-center h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Clear Filters
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3">Order / PNR</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Activity</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                    {visibleBookings.map((order) => (
                      <tr
                        key={order.id}
                        onClick={() =>
                          navigate(`/bookings?orderId=${encodeURIComponent(order.orderId)}`)
                        }
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pr-3 align-middle">
                          <div className="flex flex-col items-start gap-1">
                            <ReferenceBadge label="PNR" value={order.pnr} tone="pnr" size="xs" />
                            <ReferenceBadge
                              label="Order ID"
                              value={order.orderId}
                              tone="order"
                              size="xs"
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3 align-middle">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {order.customer}
                          </p>
                          {order.email && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                              {order.email}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 align-middle text-slate-700 dark:text-slate-300 max-w-[200px] truncate">
                          {order.item}
                        </td>
                        <td className="py-3 px-3 align-middle text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {order.amountFormatted}
                        </td>
                        <td className="py-3 px-3 align-middle">
                          <AdminStatusBadge
                            status={normalizeStatusVariant(order.statusLabel)}
                            label={order.statusLabel}
                          />
                        </td>
                        <td className="py-3 pl-3 align-middle text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {order.dateLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile stacked cards */}
              <div className="md:hidden space-y-2.5">
                {visibleBookings.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() =>
                      navigate(`/bookings?orderId=${encodeURIComponent(order.orderId)}`)
                    }
                    className="w-full text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <ReferenceBadge label="PNR" value={order.pnr} tone="pnr" size="xs" />
                        <ReferenceBadge
                          label="Order ID"
                          value={order.orderId}
                          tone="order"
                          size="xs"
                        />
                      </div>
                      <AdminStatusBadge
                        status={normalizeStatusVariant(order.statusLabel)}
                        label={order.statusLabel}
                      />
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                      {order.item}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-700 dark:text-slate-300 truncate">
                          {order.customer}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {order.dateLabel}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white shrink-0 tabular-nums">
                        {order.amountFormatted}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Right Breakdown Column */}
        <div className="lg:col-span-4 space-y-5">
          {/* Booking Status Breakdown */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Booking Status
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
              Distribution across {bookingStats.total} recorded orders.
            </p>

            {bookingStats.total === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                No status data yet.
              </p>
            ) : (
              <div className="space-y-3">
                {statusBreakdown.map((item) => {
                  const pct =
                    bookingStats.total > 0
                      ? Math.round((item.count / bookingStats.total) * 100)
                      : 0;
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {item.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${item.color} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top Product Categories */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Top Categories
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  By number of catalog listings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="text-xs font-medium text-[#0b66f5] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Catalog
              </button>
            </div>

            <div className="space-y-3">
              {catalogStats.topCategories.map((cat) => {
                const max = catalogStats.topCategories[0]?.count || 1;
                const pct = Math.round((cat.count / max) * 100);
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => navigate('/inventory')}
                    className="w-full text-left space-y-1.5 group cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300 font-medium group-hover:text-[#0b66f5] dark:group-hover:text-sky-400 transition-colors">
                        {cat.name}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {cat.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0b66f5] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  detail,
  icon,
  onClick,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: ADMIN_EASE }}
      onClick={onClick}
      className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors cursor-pointer group"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        {icon}
      </div>
      <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-2 group-hover:text-[#0b66f5] dark:group-hover:text-sky-400 transition-colors">
        {value}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 truncate">{detail}</p>
    </motion.button>
  );
}
