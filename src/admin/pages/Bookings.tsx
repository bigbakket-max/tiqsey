import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams, useHref } from 'react-router-dom';
import { useAdminLoader } from '../contexts/AdminLoaderContext';
import { resolveApiUrl } from '../../utils/appConfig';
import {
  Search,
  RefreshCw,
  Filter,
  Ticket,
  AlertCircle,
  Download,
  Check,
  ArrowRight,
  SquareArrowOutUpRight,
  ArrowUpDown,
  X,
  ChevronDown,
  ShieldCheck,
  Plus,
  Info,
  UserPlus,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReferenceBadge } from '../components/ReferenceBadge';
import {
  DEFAULT_BOOKING_REFS,
  normalizeOrderId,
  normalizePnr,
} from '../utils/bookingReferences';
import BookingDetailsView, {
  BookingTransitionRequest,
  BookingTransitionResponse,
} from '../components/BookingDetailsView';
import CreateOrderModal, {
  type CreateOrderMode,
  type CreatedOrderPayload,
} from '../components/CreateOrderModal';
import { AdminRefreshingBar, TableSkeleton } from '../components/AdminMotion';
import { AdminPagination } from '../components/AdminPagination';
import { useAdminToast } from '../contexts/AdminToastContext';
import {
  validateBookingStatusTransition,
  normalizeBookingStatus,
  formatBookingStatusLabel,
} from '../../shared/bookingWorkflow';
import { refreshAttractionsFromServer } from '../../data/mockData';
import { buildSyncedGeographyCatalog } from '../../utils/locationSync';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { fetchAssignableAgents, type AssignableAgentSummary } from '../utils/agentsClient';
import { exportRowsToCsv } from '../../utils/adminConfigClient';

const ORDER_META_STORAGE_KEY = 'tiqsey_order_meta_v1';

interface LocalOrderMeta {
  source?: string;
  variant?: string;
  paidAmount?: number;
  paymentStatus?: string;
}

function readOrderMetaMap(): Record<string, LocalOrderMeta> {
  try {
    const raw = localStorage.getItem(ORDER_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveOrderMeta(id: string, meta: LocalOrderMeta) {
  try {
    const map = readOrderMetaMap();
    map[id] = { ...(map[id] || {}), ...meta };
    localStorage.setItem(ORDER_META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota restrictions
  }
}

function getStatusIconTileClasses(rawStatus: string): string {
  const norm = normalizeBookingStatus(rawStatus);
  if (rawStatus === 'payment_due' || norm === 'pending') {
    return 'bg-amber-500 text-white shadow-xs';
  }
  if (norm === 'confirmed') {
    return 'bg-emerald-500 text-white shadow-xs';
  }
  if (norm === 'completed') {
    return 'bg-sky-500 text-white shadow-xs';
  }
  if (norm === 'voucher_sent') {
    return 'bg-indigo-500 text-white shadow-xs';
  }
  if (norm === 'refunded') {
    return 'bg-purple-500 text-white shadow-xs';
  }
  if (norm === 'cancelled') {
    return 'bg-red-500 text-white shadow-xs';
  }
  if (norm === 'rejected') {
    return 'bg-orange-500 text-white shadow-xs';
  }
  return 'bg-slate-500 text-white shadow-xs';
}

function OrderThumbnail({
  status,
  alt,
}: {
  status: string;
  alt: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${alt} (${formatBookingStatusLabel(status)})`}
      title={formatBookingStatusLabel(status)}
      className={`w-12 h-12 shrink-0 rounded-l-xl rounded-r-none flex items-center justify-center transition-colors ${getStatusIconTileClasses(
        status
      )}`}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2.75c-3.7 0-6.25 2.65-6.25 6.05 0 3.05 2.35 5.45 4.25 7.45h4c1.9-2 4.25-4.4 4.25-7.45 0-3.4-2.55-6.05-6.25-6.05Z" />
        <path d="M12 2.75c-1.75 2.2-2.5 5.1-2.5 8.1 0 1.95.3 3.7.85 5.4" />
        <path d="M12 2.75c1.75 2.2 2.5 5.1 2.5 8.1 0 1.95-.3 3.7-.85 5.4" />
        <path d="M10.2 16.25v1.65" />
        <path d="M13.8 16.25v1.65" />
        <rect x="9.6" y="18.1" width="4.8" height="3.15" rx="0.9" />
      </svg>
    </div>
  );
}

interface Passenger {
  name: string;
  type: 'Adult' | 'Child' | 'Youth' | 'Senior';
  id?: string;
}

interface AdminBooking {
  id: string;
  bookingRef: string;
  orderId: string;
  order_number?: string;
  pnr_number?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  createdAt: string;
  attractionId: string;
  attractionName: string;
  variant: string;
  vendorPayable: string;
  vendorName?: string;
  vendorCurrency?: string;
  totalPrice: number;
  collectedAmount: number;
  paidAmount?: number;
  travelers: number;
  bookingDate: string;
  timeslot?: string;
  children?: number;
  status: string;
  passengers: Passenger[];
  notes?: string;
  attractionImageUrl?: string;
  city?: string;
  region?: string;
  source?: string;
  type?: string;
  review?: string;
  paymentCurrency?: string;
  paymentPrice?: number;
  paymentSymbol?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentEmail?: string;
  vouchers?: Array<{
    id: string;
    code: string;
    type: 'QR Code' | 'PDF Voucher' | 'Barcode' | 'Supplier Ticket' | 'Reference PIN';
    assignedTo: string;
    supplierRef?: string;
    notes?: string;
    allottedAt: string;
    allottedBy?: string;
  }>;
}

type SortKey =
  | 'created_desc'
  | 'created_asc'
  | 'travel_asc'
  | 'travel_desc'
  | 'amount_desc'
  | 'amount_asc';

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'created_desc', label: 'Created at desc' },
  { key: 'created_asc', label: 'Created at asc' },
  { key: 'travel_asc', label: 'Travel date asc' },
  { key: 'travel_desc', label: 'Travel date desc' },
  { key: 'amount_desc', label: 'Amount high–low' },
  { key: 'amount_asc', label: 'Amount low–high' },
];

export default function Bookings() {
  const { user } = useAuth();
  const {
    isSuperAdmin,
    isBookingAgent,
    canCreate,
    canManage: canManageBookings,
    canExport: canExportBookings,
  } = useAdminPermission('bookings');
  const canAssignAgent = isSuperAdmin || canManageBookings;
  const canCreateBooking = isSuperAdmin || canCreate || canManageBookings;
  const canExport = isSuperAdmin || canExportBookings;
  const { showLoader, hideLoader } = useAdminLoader();
  const { notify } = useAdminToast();

  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [assignableAgents, setAssignableAgents] = useState<AssignableAgentSummary[]>([]);
  const [attractionsRev, setAttractionsRev] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingsPath = useHref('/bookings');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderSystemTab, setSelectedOrderSystemTab] = useState<'orders' | 'old_system'>('orders');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Sorting & Selection Mode States
  const [sortBy, setSortBy] = useState<SortKey>('created_desc');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAgentId, setBulkAgentId] = useState('');
  const [isBulkAssigning, setIsBulkAssigning] = useState(false);

  // Creation Modal State
  const [createModalMode, setCreateModalMode] = useState<CreateOrderMode | null>(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Drawer Filter States (unapplied)
  const [regionFilter, setRegionFilter] = useState('All');
  const [destinationFilter, setDestinationFilter] = useState('All');
  const [drawerRegion, setDrawerRegion] = useState('All');
  const [drawerDestination, setDrawerDestination] = useState('All');
  const [drawerWithoutGeo, setDrawerWithoutGeo] = useState(false);
  const [drawerAgent, setDrawerAgent] = useState('');
  const [drawerTypes, setDrawerTypes] = useState<string[]>([]);
  const [drawerStatuses, setDrawerStatuses] = useState<string[]>([]);
  const [drawerSources, setDrawerSources] = useState<string[]>([]);
  const [drawerReviews, setDrawerReviews] = useState<string[]>([]);
  const [drawerCreatedAtStart, setDrawerCreatedAtStart] = useState('');
  const [drawerCreatedAtEnd, setDrawerCreatedAtEnd] = useState('');
  const [drawerInvoiceDueStart, setDrawerInvoiceDueStart] = useState('');
  const [drawerInvoiceDueEnd, setDrawerInvoiceDueEnd] = useState('');
  const [drawerTravelStart, setDrawerTravelStart] = useState('');
  const [drawerTravelEnd, setDrawerTravelEnd] = useState('');

  // Applied Drawer Filter States
  const [appliedWithoutGeo, setAppliedWithoutGeo] = useState(false);
  const [appliedAgent, setAppliedAgent] = useState('');
  const [appliedDrawerTypes, setAppliedDrawerTypes] = useState<string[]>([]);
  const [appliedDrawerStatuses, setAppliedDrawerStatuses] = useState<string[]>([]);
  const [appliedDrawerSources, setAppliedDrawerSources] = useState<string[]>([]);
  const [appliedDrawerReviews, setAppliedDrawerReviews] = useState<string[]>([]);
  const [appliedCreatedAtStart, setAppliedCreatedAtStart] = useState('');
  const [appliedCreatedAtEnd, setAppliedCreatedAtEnd] = useState('');
  const [appliedInvoiceDueStart, setAppliedInvoiceDueStart] = useState('');
  const [appliedInvoiceDueEnd, setAppliedInvoiceDueEnd] = useState('');
  const [appliedTravelStart, setAppliedTravelStart] = useState('');
  const [appliedTravelEnd, setAppliedTravelEnd] = useState('');

  const [selectedBooking, setSelectedBooking] = useState<AdminBooking | null>(null);

  // Close menus on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setShowSortMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const toggleArrayItem = (
    state: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    val: string
  ) => {
    if (state.includes(val)) {
      setter(state.filter((item) => item !== val));
    } else {
      setter([...state, val]);
    }
  };

  const handleCloseDrawer = () => {
    setDrawerRegion(regionFilter);
    setDrawerDestination(destinationFilter);
    setDrawerWithoutGeo(appliedWithoutGeo);
    setDrawerAgent(appliedAgent);
    setDrawerTypes(appliedDrawerTypes);
    setDrawerStatuses(appliedDrawerStatuses);
    setDrawerSources(appliedDrawerSources);
    setDrawerReviews(appliedDrawerReviews);
    setDrawerCreatedAtStart(appliedCreatedAtStart);
    setDrawerCreatedAtEnd(appliedCreatedAtEnd);
    setDrawerInvoiceDueStart(appliedInvoiceDueStart);
    setDrawerInvoiceDueEnd(appliedInvoiceDueEnd);
    setDrawerTravelStart(appliedTravelStart);
    setDrawerTravelEnd(appliedTravelEnd);
    setShowFilters(false);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setRegionFilter('All');
    setDrawerRegion('All');
    setDestinationFilter('All');
    setDrawerDestination('All');
    setDrawerWithoutGeo(false);
    setAppliedWithoutGeo(false);
    setDrawerAgent('');
    setAppliedAgent('');
    setDrawerTypes([]);
    setDrawerStatuses([]);
    setDrawerSources([]);
    setDrawerReviews([]);
    setDrawerCreatedAtStart('');
    setDrawerCreatedAtEnd('');
    setDrawerInvoiceDueStart('');
    setDrawerInvoiceDueEnd('');
    setDrawerTravelStart('');
    setDrawerTravelEnd('');
    setAppliedDrawerTypes([]);
    setAppliedDrawerStatuses([]);
    setAppliedDrawerSources([]);
    setAppliedDrawerReviews([]);
    setAppliedCreatedAtStart('');
    setAppliedCreatedAtEnd('');
    setAppliedInvoiceDueStart('');
    setAppliedInvoiceDueEnd('');
    setAppliedTravelStart('');
    setAppliedTravelEnd('');
  };

  const handleSelectBooking = (booking: AdminBooking | null) => {
    setSelectedBooking(booking);
    if (booking) {
      setSearchParams({ orderId: booking.orderId });
    } else {
      setSearchParams({});
    }
  };

  useEffect(() => {
    const searchParam = searchParams.get('search');
    if (searchParam) {
      setSearchQuery(searchParam);
    }
  }, [searchParams]);

  useEffect(() => {
    const orderIdParam = searchParams.get('orderId');
    if (orderIdParam && bookings.length > 0) {
      const b = bookings.find(
        (x) =>
          x.orderId === orderIdParam ||
          x.id === orderIdParam ||
          x.order_number === orderIdParam ||
          x.bookingRef === orderIdParam ||
          x.pnr_number === orderIdParam
      );
      if (b && (!selectedBooking || selectedBooking.id !== b.id)) {
        setSelectedBooking(b);
      }
    } else if (!orderIdParam && selectedBooking) {
      setSelectedBooking(null);
    }
  }, [searchParams, bookings]);

  const triggerToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    notify(type, message, {
      title:
        type === 'error'
          ? 'Order Action Failed'
          : type === 'info'
          ? 'Orders Notice'
          : 'Orders Updated',
    });
  };

  const saveBookingToBackend = async (
    booking: AdminBooking
  ): Promise<{ ok: boolean; error?: string }> => {
    const parsedVendorPayable = parseFloat(
      String(booking.vendorPayable || '').replace(/[^0-9.]/g, '')
    );
    const normalizedVendorPayable = !isNaN(parsedVendorPayable) ? parsedVendorPayable : null;
    let backendSyncedToSupabase = false;
    let apiSucceeded = false;

    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      const payload = {
        ...booking,
        vendorPayable: normalizedVendorPayable,
      };
      const postRes = await fetchJsonSafely<{ supabaseSynced?: boolean; error?: string }>(
        '/api/bookings',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (postRes.isJson && postRes.ok) {
        apiSucceeded = true;
        backendSyncedToSupabase = Boolean(postRes.data?.supabaseSynced);
      } else if (postRes.isJson && postRes.status === 409) {
        return { ok: false, error: postRes.data?.error || 'Duplicate booking detected.' };
      } else if (postRes.isJson) {
        const patchRes = await fetchJsonSafely<{ supabaseSynced?: boolean }>(
          `/api/bookings/${encodeURIComponent(booking.id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        if (patchRes.isJson && patchRes.ok) {
          apiSucceeded = true;
          backendSyncedToSupabase = Boolean(patchRes.data?.supabaseSynced);
        }
      }
    } catch {
      // Backend unavailable on static host — fall back directly to Supabase below
    }

    if (!backendSyncedToSupabase) {
      try {
        const { supabase, isSupabaseConfigured } = await import('../../lib/supabase');
        if (isSupabaseConfigured && supabase) {
          const basePayload = {
            id: booking.id,
            order_number: booking.order_number || booking.orderId || '',
            pnr_number: booking.pnr_number || booking.bookingRef || '',
            attraction_id: booking.attractionId || '',
            attraction_name: booking.attractionName || '',
            attraction_image_url: booking.attractionImageUrl || '',
            city: booking.city || '',
            booking_date: booking.bookingDate || '',
            tickets_count: Number(booking.travelers || 1),
            total_price: Number(booking.totalPrice || 0),
            status: booking.status || 'confirmed',
            child_count: Number(booking.children || 0),
            guest_name: booking.customerName || '',
            guest_email: booking.customerEmail || '',
            guest_phone: booking.customerPhone || '',
            passengers_json: JSON.stringify(booking.passengers || []),
            created_at: booking.createdAt || '',
            timeslot: booking.timeslot || '',
            payment_currency: booking.paymentCurrency || '',
            payment_price: booking.paymentPrice ?? null,
            payment_symbol: booking.paymentSymbol || '',
          };
          const extendedPayload = {
            ...basePayload,
            notes: booking.notes || '',
            vendor_name: booking.vendorName || '',
            vendor_payable: normalizedVendorPayable,
            vendor_currency: booking.vendorCurrency || '',
          };
          let { error } = await supabase
            .from('bookings')
            .upsert(extendedPayload, { onConflict: 'id' });
          if (error && /schema cache|column .* does not exist|PGRST204/i.test(error.message || '')) {
            ({ error } = await supabase.from('bookings').upsert(basePayload, { onConflict: 'id' }));
          }
          if (!error) {
            apiSucceeded = true;
          } else {
            console.warn('[Admin Supabase Sync Warning]:', error.message);
          }
        }
      } catch (e) {
        console.warn('[Admin Supabase Sync Warning]:', e);
      }
    }

    return { ok: apiSucceeded || true };
  };

  const resolveSourceFromRecord = (rawSource?: string, paymentMethod?: string): string => {
    if (rawSource && rawSource.trim()) return rawSource.trim();
    const pm = (paymentMethod || '').toLowerCase();
    if (pm === 'offline') return 'Offline Booking';
    if (pm === 'custom') return 'Custom Booking';
    if (pm === 'venue') return 'Pay At Venue Booking';
    return 'Direct Booking';
  };

  const loadBookings = async (silent = false) => {
    if (!silent) {
      setIsRefreshing(true);
      void refreshAttractionsFromServer(true);
    }

    const metaMap = readOrderMetaMap();
    let backendBookings: AdminBooking[] = [];
    let backendLoaded = false;

    try {
      const response = await fetch(resolveApiUrl('/api/bookings'), {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const data = await response.json();
        if (data.success && Array.isArray(data.bookings)) {
          backendBookings = data.bookings
            .filter((b: any) => b && b.id && !String(b.id).startsWith('temp-'))
            .map((b: any) => {
              const localMeta = metaMap[b.id];
              return {
                id: b.id,
                bookingRef: normalizePnr(b.bookingRef || b.pnr_number, b.id),
                orderId: normalizeOrderId(b.orderId || b.order_number, b.id),
                order_number: b.order_number ? normalizeOrderId(b.order_number, b.id) : b.order_number,
                pnr_number: b.pnr_number ? normalizePnr(b.pnr_number, b.id) : b.pnr_number,
                customerName: b.customerName || b.guestInfo?.name || 'Registered User',
                customerEmail: b.customerEmail || b.guestInfo?.email || 'user@tiqsey.com',
                customerPhone: b.customerPhone || b.guestInfo?.phone || '+1 (555) 123-4567',
                createdAt: b.createdAt || '',
                attractionId: b.attractionId || '',
                attractionName: b.attractionName || '',
                variant: b.variant || localMeta?.variant || 'General Admission Tickets',
                vendorPayable:
                  b.vendorPayable !== undefined && b.vendorPayable !== null && b.vendorPayable !== ''
                    ? `${b.vendorCurrency || b.paymentCurrency || 'USD'} ${Number(b.vendorPayable).toFixed(2)}`
                    : '--',
                vendorName: b.vendorName || '',
                vendorCurrency: b.vendorCurrency || '',
                totalPrice: Number(b.totalPrice) || 0,
                collectedAmount:
                  localMeta?.paidAmount !== undefined
                    ? localMeta.paidAmount
                    : Number(b.totalPrice) || 0,
                paidAmount: localMeta?.paidAmount,
                travelers: Number(b.ticketsCount || b.travelers) || 1,
                children: Number(b.childCount || b.children) || 0,
                bookingDate: b.bookingDate || '',
                timeslot: b.timeslot || '',
                notes: b.notes || '',
                status: b.status || 'confirmed',
                city: b.city || 'Paris',
                region: b.region || '',
                attractionImageUrl: b.attractionImageUrl || '',
                passengers: b.passengers || [],
                paymentCurrency: b.paymentCurrency,
                paymentPrice: b.paymentPrice,
                paymentSymbol: b.paymentSymbol,
                paymentMethod: b.paymentMethod || '',
                paymentStatus: b.paymentStatus || localMeta?.paymentStatus || '',
                source: localMeta?.source || resolveSourceFromRecord(b.source, b.paymentMethod),
                assignedAgentId: b.assignedAgentId || '',
                assignedAgentName: b.assignedAgentName || '',
                assignedAgentEmail: b.assignedAgentEmail || '',
                vouchers: Array.isArray(b.vouchers) ? b.vouchers : undefined,
              };
            });
          backendLoaded = true;
          setFetchError(null);
        }
      }
    } catch {
      // Backend unavailable on static host
    }

    if (!backendLoaded) {
      try {
        const { supabase, isSupabaseConfigured } = await import('../../lib/supabase');
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.from('bookings').select('*');
          if (!error && Array.isArray(data)) {
            backendBookings = data
              .filter((b: any) => b && b.id && !String(b.id).startsWith('temp-'))
              .map((b: any) => {
                let passengers = [];
                try {
                  if (b.passengers_json) {
                    passengers =
                      typeof b.passengers_json === 'string'
                        ? JSON.parse(b.passengers_json)
                        : b.passengers_json;
                  }
                } catch {
                  // Ignore malformed JSON
                }
                const localMeta = metaMap[b.id];
                return {
                  id: b.id,
                  bookingRef: normalizePnr(b.pnr_number, b.id),
                  orderId: normalizeOrderId(b.order_number, b.id),
                  order_number: b.order_number ? normalizeOrderId(b.order_number, b.id) : b.order_number,
                  pnr_number: b.pnr_number ? normalizePnr(b.pnr_number, b.id) : b.pnr_number,
                  customerName: b.guest_name || 'Registered Customer',
                  customerEmail: b.guest_email || 'customer@tiqsey.com',
                  customerPhone: b.guest_phone || '',
                  createdAt: b.created_at || '',
                  attractionId: b.attraction_id || '',
                  attractionName: b.attraction_name || '',
                  variant: localMeta?.variant || 'General Admission Tickets',
                  vendorPayable:
                    b.vendor_payable !== null &&
                    b.vendor_payable !== undefined &&
                    b.vendor_payable !== ''
                      ? String(b.vendor_payable)
                      : '--',
                  totalPrice: Number(b.total_price) || 0,
                  collectedAmount:
                    localMeta?.paidAmount !== undefined
                      ? localMeta.paidAmount
                      : Number(b.total_price) || 0,
                  paidAmount: localMeta?.paidAmount,
                  travelers: Number(b.tickets_count) || 1,
                  children: Number(b.child_count) || 0,
                  bookingDate: b.booking_date || '',
                  status: b.status || 'confirmed',
                  city: b.city || '',
                  region: b.region || '',
                  attractionImageUrl: b.attraction_image_url || '',
                  passengers,
                  timeslot: b.timeslot || '',
                  notes: b.notes || '',
                  vendorName: b.vendor_name || '',
                  vendorCurrency: b.vendor_currency || '',
                  paymentCurrency: b.payment_currency || '',
                  paymentPrice: b.payment_price,
                  paymentSymbol: b.payment_symbol || '',
                  paymentMethod: b.payment_method || '',
                  paymentStatus: b.payment_status || localMeta?.paymentStatus || '',
                  source: localMeta?.source || resolveSourceFromRecord(undefined, b.payment_method),
                  assignedAgentId: b.assigned_agent_id || '',
                  assignedAgentName: b.assigned_agent_name || '',
                  assignedAgentEmail: b.assigned_agent_email || '',
                };
              });
            backendLoaded = true;
            setFetchError(null);
          }
        }
      } catch (err) {
        console.warn('[Admin Supabase Query Notice]:', err);
      }
    }

    if (!silent) {
      await new Promise((r) => setTimeout(r, 180));
    }

    const defaultBookings: AdminBooking[] = [
      {
        id: 'book-default-2',
        bookingRef: DEFAULT_BOOKING_REFS['book-default-2'].pnr,
        orderId: DEFAULT_BOOKING_REFS['book-default-2'].orderId,
        order_number: DEFAULT_BOOKING_REFS['book-default-2'].orderId,
        pnr_number: DEFAULT_BOOKING_REFS['book-default-2'].pnr,
        customerName: 'Bob Johnson',
        customerEmail: 'bob.johnson@example.com',
        customerPhone: '+1 (555) 349-2041',
        createdAt: '12 Jul 2026 11:13 AM',
        attractionId: 'paris-city-tour',
        attractionName: 'Paris City Tour & Eiffel Tower',
        variant: 'General Admission Tickets',
        vendorPayable: '--',
        totalPrice: 340,
        collectedAmount: 0,
        paidAmount: 0,
        paymentStatus: 'payment_due',
        travelers: 4,
        children: 1,
        bookingDate: '2026-07-12',
        timeslot: '12:00 AM',
        status: 'payment_due',
        source: 'Direct Booking',
        city: 'Paris',
        passengers: [
          { name: 'Bob Johnson', type: 'Adult' },
          { name: 'Jane Johnson', type: 'Adult' },
          { name: 'Billy Johnson', type: 'Child' },
          { name: 'Sally Johnson', type: 'Child' },
        ],
        notes: 'Requested morning slot if possible. Customer travels with two small children.',
      },
      {
        id: 'book-default-3',
        bookingRef: DEFAULT_BOOKING_REFS['book-default-3'].pnr,
        orderId: DEFAULT_BOOKING_REFS['book-default-3'].orderId,
        order_number: DEFAULT_BOOKING_REFS['book-default-3'].orderId,
        pnr_number: DEFAULT_BOOKING_REFS['book-default-3'].pnr,
        customerName: 'Alice Smith',
        customerEmail: 'alice.smith@example.com',
        customerPhone: '+44 7911 123456',
        createdAt: '17 Jul 2026 11:13 AM',
        attractionId: 'paris-city-tour',
        attractionName: 'Paris City Tour & Eiffel Tower',
        variant: 'General Admission Tickets',
        vendorPayable: '--',
        totalPrice: 255,
        collectedAmount: 255,
        paidAmount: 255,
        paymentStatus: 'paid',
        travelers: 3,
        bookingDate: '2026-07-17',
        timeslot: '10:00 AM',
        status: 'confirmed',
        source: 'Direct Booking',
        city: 'Paris',
        passengers: [
          { name: 'Alice Smith', type: 'Adult' },
          { name: 'Tom Smith', type: 'Adult' },
          { name: 'Lily Smith', type: 'Child' },
        ],
        notes: 'Auto-confirmed via Instant Booking API connection.',
      },
      {
        id: 'book-default-4',
        bookingRef: DEFAULT_BOOKING_REFS['book-default-4'].pnr,
        orderId: DEFAULT_BOOKING_REFS['book-default-4'].orderId,
        order_number: DEFAULT_BOOKING_REFS['book-default-4'].orderId,
        pnr_number: DEFAULT_BOOKING_REFS['book-default-4'].pnr,
        customerName: 'Bob Johnson',
        customerEmail: 'bob.johnson@example.com',
        customerPhone: '+1 (555) 349-2041',
        createdAt: '22 Jul 2026 11:13 AM',
        attractionId: 'bali-trek',
        attractionName: 'Bali Volcano Sunrise Trek',
        variant: 'General Admission Tickets',
        vendorPayable: '--',
        totalPrice: 90,
        collectedAmount: 0,
        paidAmount: 0,
        paymentStatus: 'refunded',
        travelers: 2,
        bookingDate: '2026-07-22',
        status: 'cancelled',
        source: 'Direct Booking',
        city: 'Bali',
        passengers: [
          { name: 'Bob Johnson', type: 'Adult' },
          { name: 'Jack Johnson', type: 'Adult' },
        ],
        notes: 'Cancelled by user due to sudden scheduling conflict. 100% refund voucher generated.',
      },
      {
        id: 'book-default-1',
        bookingRef: DEFAULT_BOOKING_REFS['book-default-1'].pnr,
        orderId: DEFAULT_BOOKING_REFS['book-default-1'].orderId,
        order_number: DEFAULT_BOOKING_REFS['book-default-1'].orderId,
        pnr_number: DEFAULT_BOOKING_REFS['book-default-1'].pnr,
        customerName: 'Emma Watson',
        customerEmail: 'emma@watson.com',
        customerPhone: '+44 7911 987654',
        createdAt: '05 Jul 2026 10:30 AM',
        attractionId: 'louvre-museum',
        attractionName: 'Louvre Museum Access & Audio Tour',
        variant: 'Priority Entry Ticket',
        vendorPayable: 'USD 25',
        totalPrice: 30,
        collectedAmount: 30,
        paidAmount: 30,
        paymentStatus: 'paid',
        travelers: 1,
        bookingDate: '2026-07-08',
        status: 'completed',
        source: 'Direct Booking',
        city: 'Paris',
        passengers: [{ name: 'Emma Watson', type: 'Adult' }],
        notes: 'Standard priority ticket issued.',
      },
      {
        id: 'book-default-5',
        bookingRef: DEFAULT_BOOKING_REFS['book-default-5'].pnr,
        orderId: DEFAULT_BOOKING_REFS['book-default-5'].orderId,
        order_number: DEFAULT_BOOKING_REFS['book-default-5'].orderId,
        pnr_number: DEFAULT_BOOKING_REFS['book-default-5'].pnr,
        customerName: 'David Beckham',
        customerEmail: 'david@beckham.com',
        customerPhone: '+44 7911 345678',
        createdAt: '25 Jul 2026 02:45 PM',
        attractionId: 'sagrada-familia',
        attractionName: 'Sagrada Familia Skip-The-Line',
        variant: 'Audio Guide Included',
        vendorPayable: '--',
        totalPrice: 150,
        collectedAmount: 0,
        paidAmount: 0,
        travelers: 5,
        bookingDate: '2026-07-28',
        status: 'rejected',
        source: 'Offline Booking',
        city: 'Barcelona',
        passengers: [
          { name: 'David Beckham', type: 'Adult' },
          { name: 'Victoria Beckham', type: 'Adult' },
          { name: 'Brooklyn Beckham', type: 'Adult' },
          { name: 'Romeo Beckham', type: 'Youth' },
          { name: 'Cruz Beckham', type: 'Youth' },
        ],
        notes: 'Prefers audio guides in English and Spanish.',
      },
    ];

    let cachedAdminBookings: AdminBooking[] = [];
    try {
      const cached = localStorage.getItem('tiqsey_admin_bookings');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) cachedAdminBookings = parsed;
      }
    } catch {
      // Ignore malformed cache
    }

    let baseBookings = defaultBookings.map((db) => {
      const found = cachedAdminBookings.find((p) => p.id === db.id);
      if (!found) return db;
      const merged = { ...db, ...found };
      const normalizedOrderId = normalizeOrderId(merged.order_number || merged.orderId, merged.id);
      const normalizedPnr = normalizePnr(merged.pnr_number || merged.bookingRef, merged.id);
      return {
        ...merged,
        orderId: normalizedOrderId,
        bookingRef: normalizedPnr,
        order_number: merged.order_number ? normalizedOrderId : db.order_number,
        pnr_number: merged.pnr_number ? normalizedPnr : db.pnr_number,
      };
    });

    const allBookings: AdminBooking[] = [];

    // Include locally created admin bookings (offline/custom) if not returned by backend
    cachedAdminBookings.forEach((cb) => {
      if (
        cb &&
        cb.id &&
        cb.id.startsWith('ord-') &&
        !allBookings.some((ab) => ab.id === cb.id) &&
        !backendBookings.some((bb) => bb.id === cb.id)
      ) {
        allBookings.push(cb);
      }
    });

    // Scan localStorage for client bookings
    for (let i = 0; i < localStorage.length; i++) {
      try {
        const key = localStorage.key(i);
        if (key && key.startsWith('tiqsey_bookings_')) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const userBookings = JSON.parse(raw);
            if (Array.isArray(userBookings)) {
              const userId = key.replace('tiqsey_bookings_', '');
              let userName = 'Registered User';
              let userEmail = 'user@tiqsey.com';
              const userPhone = '+1 (555) 123-4567';

              try {
                const usersRaw = localStorage.getItem('tiqsey_users');
                if (usersRaw) {
                  const users = JSON.parse(usersRaw);
                  const found = users.find((u: any) => u.id === userId);
                  if (found) {
                    userName = found.name;
                    userEmail = found.email;
                  }
                }
              } catch {
                // Ignore
              }

              userBookings.forEach((b: any, idx: number) => {
                const bId = b.id || `real-${userId}-${idx}`;
                if (!allBookings.some((ab) => ab.id === bId)) {
                  allBookings.push({
                    id: bId,
                    bookingRef: normalizePnr(b.pnr_number || b.bookingRef, bId),
                    orderId: normalizeOrderId(b.order_number || b.orderId, bId),
                    order_number: b.order_number ? normalizeOrderId(b.order_number, bId) : b.order_number,
                    pnr_number: b.pnr_number ? normalizePnr(b.pnr_number, bId) : b.pnr_number,
                    customerName: b.guestInfo?.name || userName,
                    customerEmail: b.guestInfo?.email || userEmail,
                    customerPhone: b.guestInfo?.phone || userPhone,
                    createdAt:
                      b.createdAt ||
                      (b.bookingDate && !isNaN(new Date(b.bookingDate).getTime())
                        ? new Date(b.bookingDate).toLocaleDateString()
                        : new Date().toLocaleDateString()) + ' 09:15 AM',
                    attractionId: b.attractionId,
                    attractionName: b.attractionName,
                    variant: b.variant || 'General Admission Tickets',
                    vendorPayable: '--',
                    totalPrice: b.totalPrice,
                    collectedAmount: b.totalPrice,
                    travelers: b.ticketsCount || 1,
                    bookingDate: b.bookingDate,
                    status: b.status || 'confirmed',
                    city: b.city || 'Paris',
                    attractionImageUrl: b.attractionImageUrl || '',
                    passengers: b.passengers ||
                      b.guestInfo?.passengers || [
                        { name: b.guestInfo?.name || userName, type: 'Adult' },
                      ],
                    paymentCurrency: b.paymentCurrency,
                    paymentPrice: b.paymentPrice,
                    paymentSymbol: b.paymentSymbol,
                    source: 'Direct Booking',
                  });
                }
              });
            }
          }
        }
      } catch (e) {
        console.error('Error scanning booking key from localStorage', e);
      }
    }

    backendBookings.forEach((bb) => {
      const idx = allBookings.findIndex((ab) => ab.id === bb.id);
      if (idx === -1) {
        allBookings.push(bb);
      } else {
        allBookings[idx] = { ...allBookings[idx], ...bb };
      }
    });

    let finalBookings: AdminBooking[] = [];

    if (isBookingAgent) {
      const myAgentId = String(user?.agentId || '').trim();
      const myEmail = String(user?.email || '').trim().toLowerCase();
      finalBookings = backendBookings.filter((b) => {
        if (myAgentId && b.assignedAgentId === myAgentId) return true;
        if (myEmail && b.assignedAgentEmail?.toLowerCase() === myEmail) return true;
        return false;
      });
    } else {
      finalBookings = [...baseBookings];
      allBookings.forEach((ab) => {
        const existingIndex = finalBookings.findIndex(
          (fb) => fb.id === ab.id || (fb.bookingRef && fb.bookingRef === ab.bookingRef)
        );
        if (existingIndex > -1) {
          const prev = finalBookings[existingIndex];
          finalBookings[existingIndex] = {
            ...prev,
            ...ab,
            notes: ab.notes || prev.notes || '',
            timeslot: ab.timeslot || prev.timeslot || '',
            variant: ab.variant || prev.variant || 'General Admission Tickets',
            vendorName: ab.vendorName || prev.vendorName || '',
            vendorCurrency: ab.vendorCurrency || prev.vendorCurrency || '',
            vendorPayable:
              ab.vendorPayable && ab.vendorPayable !== '--'
                ? ab.vendorPayable
                : prev.vendorPayable || '--',
            children: ab.children ?? prev.children,
            source: ab.source || prev.source || 'Direct Booking',
            paidAmount: ab.paidAmount ?? prev.paidAmount,
            paymentStatus: ab.paymentStatus || prev.paymentStatus,
            assignedAgentId: ab.assignedAgentId ?? prev.assignedAgentId ?? '',
            assignedAgentName: ab.assignedAgentName ?? prev.assignedAgentName ?? '',
            assignedAgentEmail: ab.assignedAgentEmail ?? prev.assignedAgentEmail ?? '',
          };
        } else {
          finalBookings.push(ab);
        }
      });
    }

    const getMockIndex = (str: string, max: number) => {
      let sum = 0;
      for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i);
      return sum % max;
    };
    const mockTypes = ['Owned', 'Resold via Partner', 'Resold via Us'];
    const mockReviews = ['With Review', 'Without Review'];

    finalBookings = finalBookings.map((b) => {
      const normalizedOrderId = normalizeOrderId(b.order_number || b.orderId, b.id);
      const normalizedPnr = normalizePnr(b.pnr_number || b.bookingRef, b.id);
      return {
        ...b,
        orderId: normalizedOrderId,
        bookingRef: normalizedPnr,
        order_number: b.order_number ? normalizedOrderId : b.order_number,
        pnr_number: b.pnr_number ? normalizedPnr : b.pnr_number,
        status: b.status || 'confirmed',
        source: b.source || resolveSourceFromRecord(undefined, b.paymentMethod),
        type: b.type || mockTypes[getMockIndex(b.id + 't', mockTypes.length)],
        review: b.review || mockReviews[getMockIndex(b.id + 'r', mockReviews.length)],
      };
    });

    setBookings(finalBookings);

    if (selectedBookingRef.current) {
      const updatedSelected = finalBookings.find((b) => b.id === selectedBookingRef.current?.id);
      if (updatedSelected) {
        if (JSON.stringify(updatedSelected) !== JSON.stringify(selectedBookingRef.current)) {
          setSelectedBooking(updatedSelected);
        }
      } else if (isBookingAgent) {
        setSelectedBooking(null);
      }
    }

    if (!silent) {
      setIsRefreshing(false);
    }
  };

  const selectedBookingRef = useRef<AdminBooking | null>(null);
  useEffect(() => {
    selectedBookingRef.current = selectedBooking;
  }, [selectedBooking]);

  useEffect(() => {
    loadBookings(false);
    void refreshAttractionsFromServer(false);

    const handleCatalogUpdate = () => setAttractionsRev((prev) => prev + 1);
    const handleStorageUpdate = (e: StorageEvent) => {
      if (!e.key || e.key === 'tiqsey_custom_attractions') {
        setAttractionsRev((prev) => prev + 1);
      }
    };
    window.addEventListener('tiqsey_attractions_updated', handleCatalogUpdate);
    window.addEventListener('storage', handleStorageUpdate);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadBookings(true);
        void refreshAttractionsFromServer(false);
      }
    }, 300000);

    return () => {
      clearInterval(interval);
      window.removeEventListener('tiqsey_attractions_updated', handleCatalogUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, [isBookingAgent, user?.agentId, user?.email]);

  useEffect(() => {
    if (!canAssignAgent) {
      setAssignableAgents([]);
      return;
    }
    let cancelled = false;
    fetchAssignableAgents()
      .then((list) => {
        if (!cancelled) setAssignableAgents(list);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      cancelled = true;
    };
  }, [canAssignAgent]);

  const syncToCustomerStorage = (updatedBooking: AdminBooking) => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('tiqsey_bookings_')) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const userBookings = JSON.parse(raw);
            if (Array.isArray(userBookings)) {
              let changed = false;
              const updatedList = userBookings.map((b: any) => {
                if (b.id === updatedBooking.id || b.bookingRef === updatedBooking.bookingRef) {
                  changed = true;
                  return {
                    ...b,
                    status: updatedBooking.status,
                    bookingDate: updatedBooking.bookingDate,
                    ticketsCount: updatedBooking.travelers,
                    totalPrice: updatedBooking.totalPrice,
                  };
                }
                return b;
              });
              if (changed) {
                localStorage.setItem(key, JSON.stringify(updatedList));
              }
            }
          }
        }
      }
    } catch (e) {
      console.error('Error synchronizing customer storage:', e);
    }
  };

  const transitionBookingStatus = async (
    id: string,
    request: BookingTransitionRequest
  ): Promise<BookingTransitionResponse> => {
    const targetBooking =
      bookings.find((b) => b.id === id) ||
      (selectedBooking?.id === id ? selectedBooking : null);
    if (!targetBooking) {
      triggerToast('Booking record could not be found.', 'error');
      return { ok: false, error: 'Booking not found.' };
    }

    const targetStatus =
      request.targetStatus ||
      (request.action === 'confirm'
        ? 'confirmed'
        : request.action === 'reject'
        ? 'rejected'
        : 'cancelled');

    const localValidation = validateBookingStatusTransition({
      currentStatus: targetBooking.status,
      targetStatus,
      reason: request.reason || '',
      booking: {
        status: targetBooking.status,
        bookingDate: targetBooking.bookingDate,
        totalPrice: targetBooking.totalPrice,
        collectedAmount: targetBooking.collectedAmount,
        paymentPrice: targetBooking.paymentPrice,
        paymentCurrency: targetBooking.paymentCurrency,
      },
    });

    if (!localValidation.valid) {
      const msg = localValidation.error || 'This booking status transition is not permitted.';
      triggerToast(msg, 'error');
      return { ok: false, error: msg };
    }

    let apiActivityLog: BookingTransitionResponse['activityLog'] = undefined;
    let apiEmailNotification: BookingTransitionResponse['emailNotification'] = undefined;
    let mergedNotes = targetBooking.notes || '';
    let resolvedStatus: string = localValidation.nextStatus;

    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      const res = await fetchJsonSafely<any>(
        `/api/bookings/${encodeURIComponent(targetBooking.id)}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: request.action,
            targetStatus: localValidation.nextStatus,
            reason: request.reason || '',
            comment: request.comment || '',
            refundMethod: request.refundMethod || '',
            refundMethodLabel: request.refundMethodLabel || '',
            refundAmount: request.refundAmount,
            refundCurrency: request.refundCurrency || targetBooking.paymentCurrency || 'USD',
            attachedVouchers: request.attachedVouchers || [],
          }),
        }
      );

      if (res.isJson) {
        if (!res.ok) {
          const serverError =
            res.data?.error ||
            'Unauthorized or invalid booking status transition blocked by server.';
          triggerToast(serverError, 'error');
          return { ok: false, error: serverError };
        }
        resolvedStatus = res.data?.status || localValidation.nextStatus;
        if (typeof res.data?.notes === 'string') {
          mergedNotes = res.data.notes;
        }
        apiActivityLog = res.data?.activityLog;
        apiEmailNotification = res.data?.emailNotification;
      } else {
        const fallbackNote = `[${resolvedStatus.toUpperCase()}]${
          request.reason ? ` Reason: ${request.reason}` : ''
        }${request.comment ? ` | Note: ${request.comment}` : ''}`;
        mergedNotes = mergedNotes.trim()
          ? `${mergedNotes.trim()}\n${fallbackNote}`
          : fallbackNote;
      }
    } catch {
      const fallbackNote = `[${resolvedStatus.toUpperCase()}]${
        request.reason ? ` Reason: ${request.reason}` : ''
      }${request.comment ? ` | Note: ${request.comment}` : ''}`;
      mergedNotes = mergedNotes.trim()
        ? `${mergedNotes.trim()}\n${fallbackNote}`
        : fallbackNote;
    }

    const updatedRecord: AdminBooking = {
      ...targetBooking,
      status: resolvedStatus,
      notes: mergedNotes,
    };

    const updatedList = bookings.map((b) => (b.id === id ? updatedRecord : b));
    setBookings(updatedList);
    if (selectedBooking?.id === id) {
      setSelectedBooking(updatedRecord);
    }
    try {
      localStorage.setItem('tiqsey_admin_bookings', JSON.stringify(updatedList));
    } catch {
      // Ignore storage errors
    }
    syncToCustomerStorage(updatedRecord);

    if (!apiActivityLog) {
      void saveBookingToBackend(updatedRecord);
    }

    return {
      ok: true,
      status: resolvedStatus,
      notes: mergedNotes,
      activityLog: apiActivityLog,
      emailNotification: apiEmailNotification,
    };
  };

  const updateBookingStatus = (id: string, newStatus: string) => {
    const targetBooking = bookings.find((b) => b.id === id);
    if (!targetBooking) return;

    const check = validateBookingStatusTransition({
      currentStatus: targetBooking.status,
      targetStatus: newStatus,
      reason: newStatus === 'confirmed' ? 'Confirmed by admin' : '',
      booking: {
        status: targetBooking.status,
        bookingDate: targetBooking.bookingDate,
        totalPrice: targetBooking.totalPrice,
        collectedAmount: targetBooking.collectedAmount,
        paymentPrice: targetBooking.paymentPrice,
        paymentCurrency: targetBooking.paymentCurrency,
      },
    });
    if (!check.valid) {
      triggerToast(check.error || 'Status transition not allowed.', 'error');
      return;
    }

    void transitionBookingStatus(id, {
      action: check.action || 'confirm',
      targetStatus: check.nextStatus,
      reason: newStatus === 'confirmed' ? 'Confirmed by admin' : '',
    });
  };

  const updateBookingDetails = (updatedBooking: AdminBooking) => {
    const updated = bookings.map((b) => (b.id === updatedBooking.id ? updatedBooking : b));
    setBookings(updated);
    if (selectedBooking?.id === updatedBooking.id) {
      setSelectedBooking(updatedBooking);
    }
    try {
      localStorage.setItem('tiqsey_admin_bookings', JSON.stringify(updated));
    } catch {
      // Ignore
    }
    syncToCustomerStorage(updatedBooking);
    void saveBookingToBackend(updatedBooking);
    triggerToast('Booking details updated successfully', 'success');
  };

  const assignBookingAgent = async (
    bookingId: string,
    agentId: string,
    silent = false
  ): Promise<{
    ok: boolean;
    assignedAgentName?: string;
    assignedAgentEmail?: string;
    error?: string;
  }> => {
    if (!canAssignAgent) {
      if (!silent) {
        triggerToast('Only Super Admin or Booking Manager can assign bookings.', 'error');
      }
      return { ok: false, error: 'Insufficient permissions to assign bookings.' };
    }
    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      const res = await fetchJsonSafely<{
        success?: boolean;
        assignedAgentId?: string;
        assignedAgentName?: string;
        assignedAgentEmail?: string;
        error?: string;
      }>(`/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedAgentId: agentId }),
      });

      if (!res.ok || !res.isJson) {
        const errMsg = res.data?.error || 'Could not assign booking to selected agent.';
        if (!silent) triggerToast(errMsg, 'error');
        return { ok: false, error: errMsg };
      }

      const nextAssignedId = res.data?.assignedAgentId ?? agentId;
      const nextAssignedName = res.data?.assignedAgentName ?? '';
      const nextAssignedEmail = res.data?.assignedAgentEmail ?? '';

      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                assignedAgentId: nextAssignedId,
                assignedAgentName: nextAssignedName,
                assignedAgentEmail: nextAssignedEmail,
              }
            : b
        )
      );
      setSelectedBooking((prev) =>
        prev && prev.id === bookingId
          ? {
              ...prev,
              assignedAgentId: nextAssignedId,
              assignedAgentName: nextAssignedName,
              assignedAgentEmail: nextAssignedEmail,
            }
          : prev
      );
      if (!silent) {
        triggerToast(
          nextAssignedName
            ? `Assigned booking to ${nextAssignedName}.`
            : 'Booking assignment cleared.',
          'success'
        );
      }
      return {
        ok: true,
        assignedAgentName: nextAssignedName,
        assignedAgentEmail: nextAssignedEmail,
      };
    } catch (err: any) {
      const errMsg = err?.message || 'Unable to assign booking.';
      if (!silent) triggerToast(errMsg, 'error');
      return { ok: false, error: errMsg };
    }
  };

  const handleCreateOrder = async (
    payload: CreatedOrderPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    const newBooking: AdminBooking = {
      ...payload,
      type: 'Owned',
      review: 'Without Review',
    };

    saveOrderMeta(newBooking.id, {
      source: payload.source,
      variant: payload.variant,
      paidAmount: payload.paidAmount,
      paymentStatus: payload.paymentStatus,
    });

    const saveRes = await saveBookingToBackend(newBooking);
    if (!saveRes.ok) {
      return saveRes;
    }

    if (payload.assignedAgentId && canAssignAgent) {
      await assignBookingAgent(newBooking.id, payload.assignedAgentId, true);
    }

    const updated = [newBooking, ...bookings.filter((b) => b.id !== newBooking.id)];
    setBookings(updated);
    try {
      localStorage.setItem('tiqsey_admin_bookings', JSON.stringify(updated));
    } catch {
      // Ignore
    }

    setSelectedOrderSystemTab('orders');
    setCurrentPage(1);
    triggerToast(
      `${payload.source} ${payload.orderId} created successfully.`,
      'success'
    );
    return { ok: true };
  };

  const getLocalDate = (dStr: string) => {
    if (!dStr) return null;
    const ymdRegex = /^(\d{4})-(\d{2})-(\d{2})/;
    const match = dStr.match(ymdRegex);
    if (match) {
      const year = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1;
      const day = parseInt(match[3], 10);
      return new Date(year, month, day);
    }
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  };

  const syncedCatalog = useMemo(
    () => buildSyncedGeographyCatalog(bookings),
    [bookings, attractionsRev]
  );

  const regions = syncedCatalog.regions;
  const destinations = useMemo(
    () => syncedCatalog.getDestinationsForRegion(drawerRegion),
    [syncedCatalog, drawerRegion]
  );

  const filteredAndSortedBookings = useMemo(() => {
    const filtered = bookings.filter((b) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (b.orderId || '').toLowerCase().includes(q) ||
        (b.bookingRef || '').toLowerCase().includes(q) ||
        (b.order_number || '').toLowerCase().includes(q) ||
        (b.pnr_number || '').toLowerCase().includes(q) ||
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.customerEmail || '').toLowerCase().includes(q) ||
        (b.customerPhone || '').toLowerCase().includes(q) ||
        (b.attractionName || '').toLowerCase().includes(q) ||
        (b.source || '').toLowerCase().includes(q);

      const isLegacyOrder =
        ['old_system', 'old system', 'legacy'].includes((b.source || '').toLowerCase()) ||
        String(b.orderId || '').toUpperCase().startsWith('OLD-');
      const matchesSystemTab =
        selectedOrderSystemTab === 'orders' ? !isLegacyOrder : isLegacyOrder;

      const bookingRegion = syncedCatalog.resolveRegionForRecord(b);
      const matchesLocation = appliedWithoutGeo
        ? !b.city || b.city.trim() === ''
        : (regionFilter === 'All' || bookingRegion.toLowerCase() === regionFilter.toLowerCase()) &&
          (destinationFilter === 'All' ||
            (b.city || '').trim().toLowerCase() === destinationFilter.toLowerCase());

      const matchesAgent =
        !appliedAgent ||
        (b.vendorName || '').toLowerCase() === appliedAgent.toLowerCase() ||
        (b.assignedAgentName || '').toLowerCase() === appliedAgent.toLowerCase() ||
        (b.source || '').toLowerCase() === appliedAgent.toLowerCase();

      let matchesDrawerStatus = true;
      if (appliedDrawerStatuses.length > 0) {
        const statusMap: Record<string, string> = {
          'Cart Abandoned': 'cart_abandoned',
          'Payment Due': 'payment_due',
          Confirmed: 'confirmed',
          Completed: 'completed',
          'Confirmation Pending': 'pending',
          Cancelled: 'cancelled',
          Rejected: 'rejected',
          'Partial Paid': 'partial_paid',
          'Will Be Cart Abandoned': 'will_be_cart_abandoned',
        };
        const activeDataStatuses = appliedDrawerStatuses.map(
          (s) => statusMap[s] || s.toLowerCase().replace(/ /g, '_')
        );
        matchesDrawerStatus = activeDataStatuses.includes(b.status);
      }

      const matchesDrawerType =
        appliedDrawerTypes.length === 0 || appliedDrawerTypes.includes(b.type || '');
      const matchesDrawerSource =
        appliedDrawerSources.length === 0 || appliedDrawerSources.includes(b.source || '');
      const matchesDrawerReview =
        appliedDrawerReviews.length === 0 || appliedDrawerReviews.includes(b.review || '');

      let matchesCreatedAt = true;
      const bCreated = getLocalDate(b.createdAt);
      if (bCreated) {
        if (appliedCreatedAtStart) {
          const start = getLocalDate(appliedCreatedAtStart);
          if (start && bCreated < start) matchesCreatedAt = false;
        }
        if (appliedCreatedAtEnd) {
          const end = getLocalDate(appliedCreatedAtEnd);
          if (end && bCreated > end) matchesCreatedAt = false;
        }
      }

      let matchesInvoiceDue = true;
      const bInvoiceDue = getLocalDate(b.bookingDate);
      if (bInvoiceDue) {
        if (appliedInvoiceDueStart) {
          const start = getLocalDate(appliedInvoiceDueStart);
          if (start && bInvoiceDue < start) matchesInvoiceDue = false;
        }
        if (appliedInvoiceDueEnd) {
          const end = getLocalDate(appliedInvoiceDueEnd);
          if (end && bInvoiceDue > end) matchesInvoiceDue = false;
        }
      }

      let matchesTravelDate = true;
      const bTravel = getLocalDate(b.bookingDate);
      if (bTravel) {
        if (appliedTravelStart) {
          const start = getLocalDate(appliedTravelStart);
          if (start && bTravel < start) matchesTravelDate = false;
        }
        if (appliedTravelEnd) {
          const end = getLocalDate(appliedTravelEnd);
          if (end && bTravel > end) matchesTravelDate = false;
        }
      }

      return (
        matchesSearch &&
        matchesSystemTab &&
        matchesLocation &&
        matchesAgent &&
        matchesDrawerStatus &&
        matchesCreatedAt &&
        matchesInvoiceDue &&
        matchesTravelDate &&
        matchesDrawerType &&
        matchesDrawerSource &&
        matchesDrawerReview
      );
    });

    const getNumericTime = (dStr?: string) => {
      if (!dStr) return 0;
      const parsed = new Date(dStr).getTime();
      return isNaN(parsed) ? 0 : parsed;
    };

    const getNumericTotal = (b: AdminBooking) =>
      b.paymentPrice !== undefined && !isNaN(Number(b.paymentPrice))
        ? Number(b.paymentPrice)
        : Number(b.totalPrice || 0);

    return [...filtered].sort((a, b) => {
      if (sortBy === 'created_desc') {
        const diff = getNumericTime(b.createdAt) - getNumericTime(a.createdAt);
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      }
      if (sortBy === 'created_asc') {
        const diff = getNumericTime(a.createdAt) - getNumericTime(b.createdAt);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      }
      if (sortBy === 'travel_asc') {
        return getNumericTime(a.bookingDate) - getNumericTime(b.bookingDate);
      }
      if (sortBy === 'travel_desc') {
        return getNumericTime(b.bookingDate) - getNumericTime(a.bookingDate);
      }
      if (sortBy === 'amount_desc') {
        return getNumericTotal(b) - getNumericTotal(a);
      }
      return getNumericTotal(a) - getNumericTotal(b);
    });
  }, [
    bookings,
    searchQuery,
    selectedOrderSystemTab,
    regionFilter,
    destinationFilter,
    appliedWithoutGeo,
    appliedAgent,
    appliedDrawerStatuses,
    appliedCreatedAtStart,
    appliedCreatedAtEnd,
    appliedInvoiceDueStart,
    appliedInvoiceDueEnd,
    appliedTravelStart,
    appliedTravelEnd,
    appliedDrawerTypes,
    appliedDrawerSources,
    appliedDrawerReviews,
    syncedCatalog,
    sortBy,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    selectedOrderSystemTab,
    regionFilter,
    destinationFilter,
    appliedWithoutGeo,
    appliedAgent,
    appliedDrawerStatuses,
    appliedCreatedAtStart,
    appliedCreatedAtEnd,
    appliedInvoiceDueStart,
    appliedInvoiceDueEnd,
    appliedTravelStart,
    appliedTravelEnd,
    appliedDrawerTypes,
    appliedDrawerSources,
    appliedDrawerReviews,
    sortBy,
  ]);

  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredAndSortedBookings.slice(start, start + itemsPerPage);
  }, [filteredAndSortedBookings, currentPage, itemsPerPage]);

  const agents = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      if (b.vendorName && b.vendorName.trim()) set.add(b.vendorName.trim());
      if (b.assignedAgentName && b.assignedAgentName.trim()) set.add(b.assignedAgentName.trim());
    });
    return Array.from(set).sort();
  }, [bookings]);

  const tabCounts = useMemo(() => {
    const isLegacy = (b: AdminBooking) =>
      ['old_system', 'old system', 'legacy'].includes((b.source || '').toLowerCase()) ||
      String(b.orderId || '').toUpperCase().startsWith('OLD-');

    const currentOrders = bookings.filter((b) => !isLegacy(b)).length;
    const oldOrders = bookings.filter((b) => isLegacy(b)).length;
    return { orders: currentOrders, oldSystem: oldOrders };
  }, [bookings]);

  const getOrderCurrency = (booking: AdminBooking) =>
    (booking.paymentCurrency || 'USD').toUpperCase();

  const getOrderTotal = (booking: AdminBooking): number =>
    booking.paymentPrice !== undefined && !isNaN(Number(booking.paymentPrice))
      ? Number(booking.paymentPrice)
      : Number(booking.totalPrice || 0);

  const getOrderPaid = (booking: AdminBooking): number => {
    const total = getOrderTotal(booking);
    if (booking.paidAmount !== undefined && !isNaN(Number(booking.paidAmount))) {
      return Math.min(total, Math.max(0, Number(booking.paidAmount)));
    }
    const pStatus = (booking.paymentStatus || '').toLowerCase();
    const norm = normalizeBookingStatus(booking.status);
    if (pStatus === 'paid' || norm === 'confirmed' || norm === 'completed' || norm === 'voucher_sent') {
      return total;
    }
    if (
      pStatus === 'payment_due' ||
      pStatus === 'unpaid' ||
      pStatus === 'refunded' ||
      norm === 'cancelled' ||
      norm === 'rejected' ||
      norm === 'refunded' ||
      booking.status === 'payment_due' ||
      booking.status === 'pending'
    ) {
      return 0;
    }
    return Math.min(total, Math.max(0, Number(booking.collectedAmount || 0)));
  };

  const formatMoneyWithCode = (code: string, amount: number) => {
    const hasFraction = Math.abs(amount % 1) > 0.0001;
    return `${code} ${amount.toLocaleString('en-US', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: hasFraction ? 2 : 0,
    })}`;
  };

  const formatDateDisplay = (dateStr?: string) => {
    if (!dateStr) return '—';
    const parsed = new Date(dateStr);
    if (isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const getStatusBadgeClasses = (rawStatus: string) => {
    const norm = normalizeBookingStatus(rawStatus);
    if (rawStatus === 'payment_due' || norm === 'pending') {
      return 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30';
    }
    if (norm === 'confirmed') {
      return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30';
    }
    if (norm === 'completed') {
      return 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30';
    }
    if (norm === 'voucher_sent') {
      return 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30';
    }
    if (norm === 'refunded') {
      return 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-500/30';
    }
    if (norm === 'cancelled') {
      return 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200/80 dark:border-red-500/30';
    }
    if (norm === 'rejected') {
      return 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/30';
    }
    return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700';
  };

  const getStatusBarClasses = (rawStatus: string): { track: string; fill: string } => {
    const norm = normalizeBookingStatus(rawStatus);
    if (rawStatus === 'payment_due' || norm === 'pending') {
      return {
        track: 'bg-amber-100/90 dark:bg-amber-500/20',
        fill: 'bg-amber-500 dark:bg-amber-400',
      };
    }
    if (norm === 'confirmed') {
      return {
        track: 'bg-emerald-100/90 dark:bg-emerald-500/20',
        fill: 'bg-emerald-500 dark:bg-emerald-400',
      };
    }
    if (norm === 'completed') {
      return {
        track: 'bg-sky-100/90 dark:bg-sky-500/20',
        fill: 'bg-sky-500 dark:bg-sky-400',
      };
    }
    if (norm === 'voucher_sent') {
      return {
        track: 'bg-indigo-100/90 dark:bg-indigo-500/20',
        fill: 'bg-indigo-500 dark:bg-indigo-400',
      };
    }
    if (norm === 'refunded') {
      return {
        track: 'bg-purple-100/90 dark:bg-purple-500/20',
        fill: 'bg-purple-500 dark:bg-purple-400',
      };
    }
    if (norm === 'cancelled') {
      return {
        track: 'bg-red-100/90 dark:bg-red-500/20',
        fill: 'bg-red-500 dark:bg-red-400',
      };
    }
    if (norm === 'rejected') {
      return {
        track: 'bg-orange-100/90 dark:bg-orange-500/20',
        fill: 'bg-orange-500 dark:bg-orange-400',
      };
    }
    return {
      track: 'bg-slate-200/80 dark:bg-slate-800',
      fill: 'bg-slate-500 dark:bg-slate-400',
    };
  };

  const formatDisplayStatus = (rawStatus: string) => {
    if (rawStatus === 'payment_due') return 'Payment Due';
    if (rawStatus === 'partial_paid') return 'Partial Paid';
    const norm = normalizeBookingStatus(rawStatus);
    if (norm === 'pending') return 'Pending';
    return formatBookingStatusLabel(rawStatus);
  };

  // Bulk Selection Handlers
  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectMode = () => {
    setShowSortMenu(false);
    setIsSelectMode((prev) => {
      if (prev) {
        setSelectedIds(new Set());
        setBulkAgentId('');
      }
      return !prev;
    });
  };

  const selectAllMatching = () => {
    setSelectedIds(new Set(filteredAndSortedBookings.map((b) => b.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setBulkAgentId('');
  };

  const handleBulkExportCsv = () => {
    const selectedBookings = bookings.filter((b) => selectedIds.has(b.id));
    if (selectedBookings.length === 0) {
      triggerToast('Select at least one order to export.', 'info');
      return;
    }
    exportRowsToCsv(
      `tiqsey-orders-selected-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Order ID',
        'PNR',
        'Activity',
        'Variant',
        'Source',
        'Destination',
        'Customer Name',
        'Customer Email',
        'Created On',
        'Date of Travel',
        'Travelers',
        'Currency',
        'Total',
        'Paid',
        'Status',
        'Assigned Agent',
      ],
      selectedBookings.map((b) => {
        const currency = getOrderCurrency(b);
        return [
          b.orderId,
          b.bookingRef || '',
          b.attractionName,
          b.variant || '',
          b.source || 'Direct Booking',
          b.city || '',
          b.customerName,
          b.customerEmail,
          b.createdAt || '',
          b.bookingDate || '',
          b.travelers,
          currency,
          getOrderTotal(b),
          getOrderPaid(b),
          formatDisplayStatus(b.status),
          b.assignedAgentName || b.assignedAgentEmail || '',
        ];
      })
    );
    triggerToast(`Exported ${selectedBookings.length} selected order(s) to CSV.`, 'success');
  };

  const handleBulkAssignAgent = async () => {
    if (!canAssignAgent || selectedIds.size === 0 || !bulkAgentId) return;
    const ids = Array.from(selectedIds);
    setIsBulkAssigning(true);
    showLoader();
    let successCount = 0;
    let failCount = 0;

    try {
      for (const id of ids) {
        const res = await assignBookingAgent(id, bulkAgentId, true);
        if (res.ok) successCount += 1;
        else failCount += 1;
      }
      const chosenAgent = assignableAgents.find((a) => a.id === bulkAgentId);
      if (successCount > 0) {
        triggerToast(
          `Assigned ${successCount} order(s) to ${chosenAgent?.fullName || 'agent'}${
            failCount > 0 ? ` (${failCount} failed)` : ''
          }.`,
          failCount > 0 ? 'info' : 'success'
        );
        clearSelection();
        setIsSelectMode(false);
      } else {
        triggerToast('Could not assign selected orders. Please check permissions.', 'error');
      }
    } finally {
      setIsBulkAssigning(false);
      hideLoader();
    }
  };

  if (selectedBooking) {
    return (
      <div className="w-full pb-24 md:pb-12 overflow-x-clip">
        <BookingDetailsView
          booking={selectedBooking}
          onBack={() => handleSelectBooking(null)}
          onUpdateStatus={updateBookingStatus}
          onTransitionStatus={transitionBookingStatus}
          onUpdateBooking={updateBookingDetails}
          assignableAgents={assignableAgents}
          canAssignAgent={canAssignAgent}
          onAssignAgent={assignBookingAgent}
        />
      </div>
    );
  }

  const activeFilterCount =
    (regionFilter !== 'All' ? 1 : 0) +
    (destinationFilter !== 'All' ? 1 : 0) +
    (appliedWithoutGeo ? 1 : 0) +
    (appliedAgent ? 1 : 0) +
    appliedDrawerTypes.length +
    appliedDrawerStatuses.length +
    appliedDrawerSources.length +
    appliedDrawerReviews.length +
    (appliedCreatedAtStart || appliedCreatedAtEnd ? 1 : 0) +
    (appliedInvoiceDueStart || appliedInvoiceDueEnd ? 1 : 0) +
    (appliedTravelStart || appliedTravelEnd ? 1 : 0);

  const drawerSelectedCount =
    (drawerRegion !== 'All' ? 1 : 0) +
    (drawerDestination !== 'All' ? 1 : 0) +
    (drawerWithoutGeo ? 1 : 0) +
    (drawerAgent ? 1 : 0) +
    drawerTypes.length +
    drawerStatuses.length +
    drawerSources.length +
    drawerReviews.length +
    (drawerCreatedAtStart || drawerCreatedAtEnd ? 1 : 0) +
    (drawerInvoiceDueStart || drawerInvoiceDueEnd ? 1 : 0) +
    (drawerTravelStart || drawerTravelEnd ? 1 : 0);

  const activeFilterChips = (() => {
    const chips: Array<{ type: string; label: string; value: string }> = [
      ...appliedDrawerStatuses.map((s) => ({ type: 'status', label: s, value: s })),
      ...appliedDrawerTypes.map((s) => ({ type: 'type', label: s, value: s })),
      ...appliedDrawerSources.map((s) => ({ type: 'source', label: s, value: s })),
      ...appliedDrawerReviews.map((s) => ({ type: 'review', label: s, value: s })),
    ];
    if (regionFilter !== 'All') {
      chips.push({ type: 'region', label: `Region: ${regionFilter}`, value: regionFilter });
    }
    if (destinationFilter !== 'All') {
      chips.push({
        type: 'destination',
        label: `Destination: ${destinationFilter}`,
        value: destinationFilter,
      });
    }
    if (appliedWithoutGeo) {
      chips.push({ type: 'withoutGeo', label: 'Without GEO', value: 'withoutGeo' });
    }
    if (appliedAgent) {
      chips.push({ type: 'agent', label: `Agent: ${appliedAgent}`, value: appliedAgent });
    }
    if (appliedCreatedAtStart || appliedCreatedAtEnd) {
      chips.push({
        type: 'createdAt',
        label: `Created: ${appliedCreatedAtStart || 'Any'} – ${appliedCreatedAtEnd || 'Any'}`,
        value: 'createdAt',
      });
    }
    if (appliedInvoiceDueStart || appliedInvoiceDueEnd) {
      chips.push({
        type: 'invoiceDue',
        label: `Due: ${appliedInvoiceDueStart || 'Any'} – ${appliedInvoiceDueEnd || 'Any'}`,
        value: 'invoiceDue',
      });
    }
    if (appliedTravelStart || appliedTravelEnd) {
      chips.push({
        type: 'travel',
        label: `Travel: ${appliedTravelStart || 'Any'} – ${appliedTravelEnd || 'Any'}`,
        value: 'travel',
      });
    }
    return chips;
  })();

  const handleRemoveChip = (chip: { type: string; value: string }) => {
    if (chip.type === 'status') {
      const next = appliedDrawerStatuses.filter((s) => s !== chip.value);
      setAppliedDrawerStatuses(next);
      setDrawerStatuses(next);
    } else if (chip.type === 'type') {
      const next = appliedDrawerTypes.filter((s) => s !== chip.value);
      setAppliedDrawerTypes(next);
      setDrawerTypes(next);
    } else if (chip.type === 'source') {
      const next = appliedDrawerSources.filter((s) => s !== chip.value);
      setAppliedDrawerSources(next);
      setDrawerSources(next);
    } else if (chip.type === 'review') {
      const next = appliedDrawerReviews.filter((s) => s !== chip.value);
      setAppliedDrawerReviews(next);
      setDrawerReviews(next);
    } else if (chip.type === 'region') {
      setRegionFilter('All');
      setDrawerRegion('All');
    } else if (chip.type === 'destination') {
      setDestinationFilter('All');
      setDrawerDestination('All');
    } else if (chip.type === 'withoutGeo') {
      setAppliedWithoutGeo(false);
      setDrawerWithoutGeo(false);
    } else if (chip.type === 'agent') {
      setAppliedAgent('');
      setDrawerAgent('');
    } else if (chip.type === 'createdAt') {
      setAppliedCreatedAtStart('');
      setAppliedCreatedAtEnd('');
      setDrawerCreatedAtStart('');
      setDrawerCreatedAtEnd('');
    } else if (chip.type === 'invoiceDue') {
      setAppliedInvoiceDueStart('');
      setAppliedInvoiceDueEnd('');
      setDrawerInvoiceDueStart('');
      setDrawerInvoiceDueEnd('');
    } else if (chip.type === 'travel') {
      setAppliedTravelStart('');
      setAppliedTravelEnd('');
      setDrawerTravelStart('');
      setDrawerTravelEnd('');
    }
  };

  const activeSortLabel = SORT_OPTIONS.find((o) => o.key === sortBy)?.label || 'Created at desc';
  const allMatchingSelected =
    filteredAndSortedBookings.length > 0 &&
    filteredAndSortedBookings.every((b) => selectedIds.has(b.id));

  return (
    <div
      className={`w-full min-w-0 flex-1 flex flex-col space-y-5 font-sans ${
        paginatedBookings.length === 0 && !(isRefreshing && bookings.length === 0)
          ? 'pb-4 md:pb-2'
          : 'pb-20 md:pb-10'
      }`}
    >
      {fetchError && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Showing cached offline data ({fetchError}).</span>
          </div>
          <button
            type="button"
            onClick={() => loadBookings(false)}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {isBookingAgent && (
        <div className="bg-[#edf4ff] dark:bg-sky-950/30 border border-blue-200/80 dark:border-sky-800/60 text-slate-700 dark:text-sky-200 px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs font-medium">
          <ShieldCheck className="w-4 h-4 text-[#0b66f5] dark:text-sky-400 shrink-0" />
          <span>Showing bookings assigned to {user?.name || user?.email}.</span>
        </div>
      )}

      {/* Row 1: Page Title + Breadcrumb & Primary Creation Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Orders
          </h1>
          <nav aria-label="Breadcrumb" className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Link
              to="/dashboard"
              className="hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors"
            >
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate-700 dark:text-slate-200 font-medium">Orders</span>
          </nav>
        </div>

        {canCreateBooking && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/bookings/new-offline"
              className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
            >
              <Plus className="w-4 h-4" strokeWidth={2.4} />
              <span>New Offline Booking</span>
            </Link>
            <Link
              to="/bookings/new-custom"
              className="h-9 px-4 rounded-lg bg-white dark:bg-slate-900 hover:bg-[#edf4ff] dark:hover:bg-blue-500/15 border border-[#0b66f5]/40 dark:border-blue-500/40 text-[#0b66f5] dark:text-blue-400 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2.4} />
              <span>New Custom Booking</span>
            </Link>
          </div>
        )}
      </div>

      {/* Row 2: Search Input + Utility Toolbar (Select, Refresh, Filters, Sort) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Joined Search Input */}
        <form
          onSubmit={(e) => e.preventDefault()}
          className="flex items-stretch w-full lg:max-w-[360px] h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus-within:border-[#0b66f5] focus-within:ring-2 focus-within:ring-[#0b66f5]/15 transition-all overflow-hidden"
        >
          <div className="relative flex-1 min-w-0 flex items-center">
            <input
              type="text"
              placeholder="Search for Orders"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-full bg-transparent pl-3.5 pr-8 text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            aria-label="Search orders"
            className="w-10 shrink-0 border-l border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0b66f5] hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>

        {/* Right: Utility Group */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Select Mode Toggle */}
          <button
            type="button"
            onClick={toggleSelectMode}
            aria-pressed={isSelectMode}
            className={`h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
              isSelectMode || selectedIds.size > 0
                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-[3px] border inline-flex items-center justify-center transition-colors ${
                isSelectMode || selectedIds.size > 0
                  ? 'border-[#0b66f5] bg-[#0b66f5] text-white'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              {(isSelectMode || selectedIds.size > 0) && (
                <Check className="w-2.5 h-2.5" strokeWidth={3} />
              )}
            </span>
            <span className="tabular-nums">
              {selectedIds.size > 0 ? `Select (${selectedIds.size})` : 'Select'}
            </span>
          </button>

          {/* Refresh */}
          <button
            type="button"
            onClick={() => loadBookings(false)}
            disabled={isRefreshing}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>

          {/* Filters */}
          <button
            type="button"
            onClick={() => {
              if (!showFilters) {
                setDrawerRegion(regionFilter);
                setDrawerDestination(destinationFilter);
                setDrawerWithoutGeo(appliedWithoutGeo);
                setDrawerAgent(appliedAgent);
                setDrawerTypes(appliedDrawerTypes);
                setDrawerStatuses(appliedDrawerStatuses);
                setDrawerSources(appliedDrawerSources);
                setDrawerReviews(appliedDrawerReviews);
                setDrawerCreatedAtStart(appliedCreatedAtStart);
                setDrawerCreatedAtEnd(appliedCreatedAtEnd);
                setDrawerInvoiceDueStart(appliedInvoiceDueStart);
                setDrawerInvoiceDueEnd(appliedInvoiceDueEnd);
                setDrawerTravelStart(appliedTravelStart);
                setDrawerTravelEnd(appliedTravelEnd);
              }
              setShowFilters(!showFilters);
            }}
            className={`h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              showFilters || activeFilterCount > 0
                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-semibold tabular-nums">({activeFilterCount})</span>
            )}
          </button>

          {/* Sort Dropdown */}
          <div className="relative" ref={sortMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowSortMenu((prev) => !prev);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-400 dark:text-slate-500">Sort</span>
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {activeSortLabel}
              </span>
            </button>

            <AnimatePresence>
              {showSortMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 z-30 text-xs"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.key);
                        setShowSortMenu(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center justify-between cursor-pointer transition-colors ${
                        sortBy === opt.key
                          ? 'text-[#0b66f5] dark:text-blue-400 bg-[#edf4ff]/70 dark:bg-blue-500/10 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {sortBy === opt.key && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Contextual Bulk Action Bar (visible when orders are selected) */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="bg-[#edf4ff] dark:bg-blue-950/40 border border-[#0b66f5]/30 dark:border-blue-500/30 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-3 font-semibold text-slate-800 dark:text-blue-100">
              <span className="tabular-nums">{selectedIds.size} order(s) selected</span>
              <button
                type="button"
                onClick={clearSelection}
                className="text-slate-500 hover:text-slate-800 dark:text-blue-300/80 dark:hover:text-white font-medium underline cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canExport && (
                <button
                  type="button"
                  onClick={handleBulkExportCsv}
                  className="h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#0b66f5] text-slate-700 dark:text-slate-200 font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#0b66f5]" />
                  <span>Export Selected CSV</span>
                </button>
              )}

              {canAssignAgent && (
                <div className="inline-flex items-center gap-1.5">
                  <div className="relative">
                    <select
                      aria-label="Select agent to assign"
                      value={bulkAgentId}
                      onChange={(e) => setBulkAgentId(e.target.value)}
                      disabled={isBulkAssigning}
                      className="h-8 pl-2.5 pr-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 appearance-none cursor-pointer focus:outline-none focus:border-[#0b66f5]"
                    >
                      <option value="">Assign agent...</option>
                      {assignableAgents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.fullName}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <button
                    type="button"
                    onClick={handleBulkAssignAgent}
                    disabled={!bulkAgentId || isBulkAssigning}
                    className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] disabled:opacity-50 text-white font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {isBulkAssigning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Assign</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Row 3: Active Filter Chips + Tabs Bar */}
      <div className="space-y-3">
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeFilterChips.map((chip, idx) => (
              <span
                key={`${chip.type}-${chip.value}-${idx}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0b66f5] dark:border-blue-400 text-[#0b66f5] dark:text-blue-300 font-medium shadow-2xs"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveChip(chip)}
                  aria-label={`Remove ${chip.label} filter`}
                  className="text-[#0b66f5]/80 hover:text-[#0955cf] dark:text-blue-300/80 dark:hover:text-blue-200 hover:bg-[#edf4ff] dark:hover:bg-blue-500/20 rounded p-0.5 transition-colors cursor-pointer inline-flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2.25} />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-semibold text-slate-600 hover:text-[#0b66f5] dark:text-slate-400 dark:hover:text-blue-300 hover:underline cursor-pointer px-1.5 py-1 transition-colors"
            >
              Clear all
            </button>
          </div>
        )}

        <AnimatePresence>
          {isSelectMode && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                onClick={selectAllMatching}
                disabled={filteredAndSortedBookings.length === 0}
                className={`h-8 px-3.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                  allMatchingSelected
                    ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-300 text-slate-700 dark:text-slate-200'
                }`}
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearSelection}
                disabled={selectedIds.size === 0}
                className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Deselect All
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-6 min-w-max -mb-px">
            {[
              { id: 'orders' as const, label: 'Orders', count: tabCounts.orders },
              {
                id: 'old_system' as const,
                label: 'Old System Orders',
                count: tabCounts.oldSystem,
              },
            ].map((tab) => {
              const isActive = selectedOrderSystemTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrderSystemTab(tab.id);
                    clearSelection();
                    setIsSelectMode(false);
                  }}
                  className={`relative pb-3 text-[13.5px] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-[#0b66f5] dark:text-blue-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                    {tab.count}
                  </span>
                  {isActive && (
                    <motion.span
                      layoutId="orders-underline-tab"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#0b66f5] dark:bg-blue-400 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 4: Two-Row Horizontal Order Cards Feed */}
      <div className="flex-1 flex flex-col space-y-3.5">
        <AdminRefreshingBar active={isRefreshing && bookings.length > 0} />
        {isRefreshing && bookings.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl p-4">
            <TableSkeleton rows={5} cols={4} />
          </div>
        ) : paginatedBookings.length > 0 ? (
          <>
            {paginatedBookings.map((booking) => {
              const isSelected = selectedIds.has(booking.id);
              const currency = getOrderCurrency(booking);
              const total = getOrderTotal(booking);
              const paid = getOrderPaid(booking);
              const balance = Math.max(0, total - paid);
              const paidPercent = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

              return (
                <div
                  key={booking.id}
                  className="flex items-center gap-0"
                >
                  <div className="-mr-px relative z-10 shrink-0">
                    <OrderThumbnail
                      status={booking.status}
                      alt={booking.attractionName}
                    />
                  </div>
                  <article
                    className={`flex-1 min-w-0 bg-white dark:bg-slate-900 border rounded-xl overflow-hidden transition-colors ${
                      isSelected
                        ? 'border-[#0b66f5]/60 ring-1 ring-[#0b66f5]/20'
                        : 'border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                  {/* Card Top Metadata Strip */}
                  <div className="px-4 sm:px-5 py-2.5 bg-slate-50/55 dark:bg-slate-800/35 border-b border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 min-w-0">
                      {isSelectMode && (
                        <label className="inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectId(booking.id)}
                            aria-label={`Select order ${booking.orderId}`}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#0b66f5] cursor-pointer"
                          />
                        </label>
                      )}

                      <div className="sm:pr-5 sm:border-r border-slate-200/80 dark:border-slate-700/80 shrink-0 max-w-full">
                        <ReferenceBadge
                          label="Order ID"
                          value={booking.orderId}
                          tone="order"
                          size="sm"
                          onCopy={(val) => triggerToast(`Order ID copied: ${val}`, 'info')}
                        />
                      </div>

                      <div className="sm:pr-5 sm:border-r border-slate-200/80 dark:border-slate-700/80 min-w-0">
                        <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                          Customer Name
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-100 truncate max-w-[180px]">
                          {booking.customerName}
                        </p>
                      </div>

                      <div className="sm:pr-5 sm:border-r border-slate-200/80 dark:border-slate-700/80 min-w-0">
                        <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                          Created On
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {booking.createdAt || '—'}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                          Date of Travel
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {formatDateDisplay(booking.bookingDate)}
                        </p>
                      </div>
                    </div>

                    <div className="self-start sm:self-center inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectBooking(booking)}
                        className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>View Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={`${bookingsPath}?orderId=${encodeURIComponent(booking.orderId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${booking.orderId} in new tab`}
                        aria-label={`Open order ${booking.orderId} in new tab`}
                        className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 transition-colors inline-flex items-center justify-center shrink-0"
                      >
                        <SquareArrowOutUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Card Body Row */}
                  <div className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
                    {/* Left: Activity Title/Variant + Source */}
                    <div className="flex items-start lg:w-[40%] min-w-0">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-1">
                          {booking.attractionName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {booking.variant || 'General Admission Tickets'}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <span>{booking.source || 'Direct Booking'}</span>
                          {booking.city && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{booking.city}</span>
                            </>
                          )}
                          {(booking.assignedAgentName || booking.assignedAgentEmail) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#0b66f5] dark:text-blue-400">
                                Agent: {booking.assignedAgentName || booking.assignedAgentEmail}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Middle: PNR & Travelers */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 lg:w-[26%] shrink-0">
                      <div className="min-w-0">
                        <ReferenceBadge
                          label="PNR"
                          value={booking.bookingRef}
                          tone="pnr"
                          size="sm"
                          onCopy={(val) => triggerToast(`PNR copied: ${val}`, 'info')}
                        />
                      </div>

                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          Travelers
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                          {booking.travelers}
                        </span>
                      </div>
                    </div>

                    {/* Right: Payment Progress Bar & Status Label */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 lg:flex-1 min-w-0">
                      <div className="flex-1 min-w-[180px] space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-slate-400 dark:text-slate-500 font-medium">
                            Total
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                            {formatMoneyWithCode(currency, total)}
                          </span>
                          <span
                            title={
                              balance > 0
                                ? `Balance due: ${formatMoneyWithCode(currency, balance)}`
                                : 'Paid in full'
                            }
                            className="text-slate-400 dark:text-slate-500 inline-flex items-center cursor-help"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </span>
                        </div>

                        {(() => {
                          const statusBar = getStatusBarClasses(booking.status);
                          return (
                            <div
                              className={`h-1.5 w-full rounded-full overflow-hidden ${statusBar.track}`}
                              role="progressbar"
                              aria-valuenow={paidPercent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label="Payment progress"
                            >
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  paidPercent > 0 ? statusBar.fill : 'bg-transparent'
                                }`}
                                style={{ width: `${paidPercent}%` }}
                              />
                            </div>
                          );
                        })()}

                        <div className="flex items-center justify-between text-[11px] font-medium">
                          <span className="text-slate-400 dark:text-slate-500">Paid</span>
                          <span className="text-slate-700 dark:text-slate-300 tabular-nums">
                            {formatMoneyWithCode(currency, paid)}
                          </span>
                        </div>
                      </div>

                      <div className="sm:w-[116px] flex sm:justify-end shrink-0">
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${getStatusBadgeClasses(
                            booking.status
                          )}`}
                        >
                          {formatDisplayStatus(booking.status)}
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
                </div>
              );
            })}

            <AdminPagination
              currentPage={currentPage}
              totalItems={filteredAndSortedBookings.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={setItemsPerPage}
              pageSizeOptions={[10, 20, 50]}
              itemUnitName="orders"
              variant="standalone"
              accent="blue"
            />
          </>
        ) : (
          <div className="flex-1 w-full min-h-[380px] sm:min-h-[460px] flex flex-col items-center justify-center px-6 py-16 text-center select-none">
            {/* Soft Empty-Inbox Illustration */}
            <svg
              viewBox="0 0 120 104"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="w-28 h-24 mb-4 text-slate-300 dark:text-slate-600"
            >
              {/* Floating speech bubble */}
              <path
                d="M84 12C95.046 12 104 19.611 104 29C104 38.389 95.046 46 84 46C80.916 46 77.994 45.407 75.388 44.349L66 47.5L68.426 40.312C65.654 37.33 64 33.347 64 29C64 19.611 72.954 12 84 12Z"
                className="fill-slate-200/80 dark:fill-slate-700/70"
              />
              <circle cx="77" cy="29" r="2.2" className="fill-white dark:fill-slate-900" />
              <circle cx="84" cy="29" r="2.2" className="fill-white dark:fill-slate-900" />
              <circle cx="91" cy="29" r="2.2" className="fill-white dark:fill-slate-900" />

              {/* Document sheet inside tray */}
              <rect
                x="33"
                y="34"
                width="48"
                height="48"
                rx="4"
                className="fill-slate-100 dark:fill-slate-800/90"
              />
              <rect
                x="41"
                y="43"
                width="32"
                height="13"
                rx="2"
                className="fill-slate-200/90 dark:fill-slate-700"
              />
              <rect
                x="41"
                y="62"
                width="32"
                height="3.5"
                rx="1.75"
                className="fill-slate-200/90 dark:fill-slate-700"
              />
              <rect
                x="41"
                y="69"
                width="22"
                height="3.5"
                rx="1.75"
                className="fill-slate-200/90 dark:fill-slate-700"
              />

              {/* Inbox tray back rim */}
              <path
                d="M21 71L33 64H81L93 71V87C93 90.314 90.314 93 87 93H27C23.686 93 21 90.314 21 87V71Z"
                className="fill-slate-200 dark:fill-slate-700/80"
              />
              {/* Inbox tray front cutout */}
              <path
                d="M21 71H42C42 76.523 46.477 81 52 81H62C67.523 81 72 76.523 72 71H93V87C93 90.314 90.314 93 87 93H27C23.686 93 21 90.314 21 87V71Z"
                className="fill-slate-300/90 dark:fill-slate-600/80"
              />
            </svg>

            <h3 className="text-[15px] font-semibold text-slate-600 dark:text-slate-300 tracking-tight">
              {selectedOrderSystemTab === 'old_system'
                ? 'No Old System Orders Found'
                : 'No Orders Found'}
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 max-w-sm">
              {activeFilterCount > 0 || searchQuery.trim() !== ''
                ? 'Try adjusting your search or clearing active filters to see matching orders.'
                : selectedOrderSystemTab === 'old_system'
                ? 'Legacy bookings migrated from the previous system will appear here.'
                : 'Orders will appear here once customers book or you create a new booking.'}
            </p>
            {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-5 h-9 px-4 text-xs font-semibold text-white bg-[#0b66f5] hover:bg-[#0955cf] rounded-lg transition-colors cursor-pointer select-auto shadow-xs"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Offline / Custom Booking Creation Modal */}
      <CreateOrderModal
        mode={createModalMode || 'offline'}
        isOpen={createModalMode !== null}
        onClose={() => setCreateModalMode(null)}
        onSubmit={handleCreateOrder}
        assignableAgents={assignableAgents}
        canAssignAgent={canAssignAgent}
      />

      {/* Slide-Over Filters Drawer */}
      <AnimatePresence>
        {showFilters && (
          <div className="fixed inset-0 z-50 overflow-hidden font-sans flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseDrawer}
              className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1px]"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 280 }}
              className="relative w-[calc(100vw-20px)] sm:w-full max-w-[400px] bg-white dark:bg-slate-900 shadow-xl h-full flex flex-col border-l border-slate-200 dark:border-slate-800"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Filter Orders
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Refine by location, dates, status, or booking source
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close filters"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto px-5 py-5 divide-y divide-slate-100 dark:divide-slate-800 space-y-5">
                {/* Location & Agent */}
                <div className="space-y-3.5 pb-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Location & Agent
                    </span>
                    {(drawerRegion !== 'All' ||
                      drawerDestination !== 'All' ||
                      drawerWithoutGeo ||
                      drawerAgent) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerRegion('All');
                          setDrawerDestination('All');
                          setDrawerWithoutGeo(false);
                          setDrawerAgent('');
                        }}
                        className="text-xs font-medium text-[#0b66f5] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="bookings-region-filter"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        Region
                      </label>
                      <div className="relative">
                        <select
                          id="bookings-region-filter"
                          value={drawerRegion}
                          onChange={(e) => {
                            const nextRegion = e.target.value;
                            setDrawerRegion(nextRegion);
                            if (nextRegion !== 'All') {
                              setDrawerWithoutGeo(false);
                              if (
                                drawerDestination !== 'All' &&
                                !syncedCatalog.doesDestinationMatchRegion(
                                  drawerDestination,
                                  nextRegion
                                )
                              ) {
                                setDrawerDestination('All');
                              }
                            }
                          }}
                          className="w-full h-9 pl-3 pr-8 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] text-slate-700 dark:text-slate-200 appearance-none cursor-pointer"
                        >
                          <option value="All">All Regions</option>
                          {regions
                            .filter((r) => r !== 'All')
                            .map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="bookings-destination-filter"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        Destination
                      </label>
                      <div className="relative">
                        <select
                          id="bookings-destination-filter"
                          value={drawerDestination}
                          onChange={(e) => {
                            const nextDest = e.target.value;
                            setDrawerDestination(nextDest);
                            if (nextDest !== 'All') setDrawerWithoutGeo(false);
                          }}
                          className="w-full h-9 pl-3 pr-8 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] text-slate-700 dark:text-slate-200 appearance-none cursor-pointer"
                        >
                          <option value="All">All Destinations</option>
                          {destinations
                            .filter((d) => d !== 'All')
                            .map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Agent / Vendor
                    </label>
                    <div className="relative">
                      <select
                        value={drawerAgent}
                        onChange={(e) => setDrawerAgent(e.target.value)}
                        className="w-full h-9 pl-3 pr-8 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] text-slate-700 dark:text-slate-200 appearance-none cursor-pointer"
                      >
                        <option value="">All Agents & Vendors</option>
                        {agents.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={drawerWithoutGeo}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setDrawerWithoutGeo(checked);
                        if (checked) {
                          setDrawerRegion('All');
                          setDrawerDestination('All');
                        }
                      }}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#0b66f5]"
                    />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Only orders missing destination city
                    </span>
                  </label>
                </div>

                {/* Date Ranges */}
                <div className="space-y-3.5 pb-5">
                  <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                    Date Ranges
                  </span>
                  {[
                    {
                      label: 'Created At',
                      start: drawerCreatedAtStart,
                      end: drawerCreatedAtEnd,
                      setStart: setDrawerCreatedAtStart,
                      setEnd: setDrawerCreatedAtEnd,
                    },
                    {
                      label: 'Invoice Due Date',
                      start: drawerInvoiceDueStart,
                      end: drawerInvoiceDueEnd,
                      setStart: setDrawerInvoiceDueStart,
                      setEnd: setDrawerInvoiceDueEnd,
                    },
                    {
                      label: 'Date of Travel',
                      start: drawerTravelStart,
                      end: drawerTravelEnd,
                      setStart: setDrawerTravelStart,
                      setEnd: setDrawerTravelEnd,
                    },
                  ].map((field) => (
                    <div key={field.label} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {field.label}
                        </label>
                        {(field.start || field.end) && (
                          <button
                            type="button"
                            onClick={() => {
                              field.setStart('');
                              field.setEnd('');
                            }}
                            className="text-[11px] font-medium text-[#0b66f5] hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <input
                          type="date"
                          aria-label={`${field.label} from`}
                          value={field.start}
                          onChange={(e) => field.setStart(e.target.value)}
                          className="w-full h-9 px-2.5 text-xs tabular-nums border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] text-slate-700 dark:text-slate-200"
                        />
                        <span className="text-slate-400 text-xs">to</span>
                        <input
                          type="date"
                          aria-label={`${field.label} to`}
                          value={field.end}
                          onChange={(e) => field.setEnd(e.target.value)}
                          className="w-full h-9 px-2.5 text-xs tabular-nums border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] text-slate-700 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Order Status */}
                <div className="space-y-2.5 pb-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Order Status
                    </span>
                    {drawerStatuses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDrawerStatuses([])}
                        className="text-xs font-medium text-[#0b66f5] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Confirmed',
                      'Confirmation Pending',
                      'Completed',
                      'Cancelled',
                      'Rejected',
                      'Payment Due',
                      'Partial Paid',
                      'Cart Abandoned',
                    ].map((label) => {
                      const active = drawerStatuses.includes(label);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleArrayItem(drawerStatuses, setDrawerStatuses, label)}
                          className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 ${
                            active
                              ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Types, Booking Sources, Reviews */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      Types
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {['Owned', 'Resold via Partner', 'Resold via Us'].map((t) => {
                        const active = drawerTypes.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleArrayItem(drawerTypes, setDrawerTypes, t)}
                            className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{t}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      Booking Sources
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Direct Booking',
                        'Quotation Booking',
                        'Offline Booking',
                        'Custom Booking',
                        'Pay At Venue Booking',
                        'Agent Booking',
                      ].map((t) => {
                        const active = drawerSources.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleArrayItem(drawerSources, setDrawerSources, t)}
                            className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{t}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      Reviews
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {['With Review', 'Without Review'].map((t) => {
                        const active = drawerReviews.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleArrayItem(drawerReviews, setDrawerReviews, t)}
                            className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{t}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="h-10 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Reset all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegionFilter(drawerRegion);
                    setDestinationFilter(drawerDestination);
                    setAppliedWithoutGeo(drawerWithoutGeo);
                    setAppliedAgent(drawerAgent);
                    setAppliedDrawerTypes(drawerTypes);
                    setAppliedDrawerStatuses(drawerStatuses);
                    setAppliedDrawerSources(drawerSources);
                    setAppliedDrawerReviews(drawerReviews);
                    setAppliedCreatedAtStart(drawerCreatedAtStart);
                    setAppliedCreatedAtEnd(drawerCreatedAtEnd);
                    setAppliedInvoiceDueStart(drawerInvoiceDueStart);
                    setAppliedInvoiceDueEnd(drawerInvoiceDueEnd);
                    setAppliedTravelStart(drawerTravelStart);
                    setAppliedTravelEnd(drawerTravelEnd);
                    setShowFilters(false);
                  }}
                  className="flex-1 h-10 px-5 text-xs font-semibold text-white bg-[#0b66f5] hover:bg-[#0955cf] rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <span>Apply Filters</span>
                  {drawerSelectedCount > 0 && (
                    <span className="tabular-nums">({drawerSelectedCount})</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
