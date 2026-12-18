import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAdminLoader } from '../contexts/AdminLoaderContext';
import { buildAdminUrl, resolveApiUrl } from '../../utils/appConfig';
import {
  Search,
  RefreshCw,
  SlidersHorizontal,
  Ticket,
  AlertCircle,
  Download,
  Check,
  ChevronRight,
  ExternalLink,
  X,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import BookingDetailsView, {
  BookingTransitionRequest,
  BookingTransitionResponse,
} from '../components/BookingDetailsView';
import { TableSkeleton } from '../components/AdminMotion';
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
import { downloadTicketVoucher } from '../../utils/ticketDownloader';

function OrderThumbnail({ src, alt }: { src?: string; alt: string }) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div className="w-10 h-10 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-400 dark:text-slate-500">
        <Ticket className="w-4 h-4" strokeWidth={1.8} />
      </div>
    );
  }

  return (
    <div className="w-10 h-10 shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover"
      />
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
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentEmail?: string;
}

type QuickStatusKey = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'custom';

const QUICK_STATUS_TABS: Array<{ key: Exclude<QuickStatusKey, 'custom'>; label: string; drawerValues: string[] }> = [
  { key: 'all', label: 'All', drawerValues: [] },
  { key: 'pending', label: 'Pending', drawerValues: ['Confirmation Pending'] },
  { key: 'confirmed', label: 'Confirmed', drawerValues: ['Confirmed'] },
  { key: 'completed', label: 'Completed', drawerValues: ['Completed'] },
  { key: 'cancelled', label: 'Cancelled', drawerValues: ['Cancelled'] },
];

export default function Bookings() {
  const { user } = useAuth();
  const {
    isSuperAdmin,
    isBookingAgent,
    canManage: canManageBookings,
    canExport: canExportBookings,
  } = useAdminPermission('bookings');
  const canAssignAgent = isSuperAdmin || canManageBookings;
  const canExport = isSuperAdmin || canExportBookings;
  const { showLoader, hideLoader } = useAdminLoader();
  const { notify } = useAdminToast();
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [assignableAgents, setAssignableAgents] = useState<AssignableAgentSummary[]>([]);
  const [attractionsRev, setAttractionsRev] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderSystemTab, setSelectedOrderSystemTab] = useState<'orders' | 'old_system'>('orders');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [regionFilter, setRegionFilter] = useState('All');
  const [destinationFilter, setDestinationFilter] = useState('All');
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  // Drawer filter states (default to All orders so nothing is hidden unexpectedly)
  const [drawerRegion, setDrawerRegion] = useState('All');
  const [drawerDestination, setDrawerDestination] = useState('All');
  const [drawerWithoutGeo, setDrawerWithoutGeo] = useState(false);
  const [drawerAgent, setDrawerAgent] = useState('');
  const [drawerTypes, setDrawerTypes] = useState<string[]>([]);
  const [drawerStatuses, setDrawerStatuses] = useState<string[]>([]);
  const [drawerSources, setDrawerSources] = useState<string[]>([]);
  const [drawerReviews, setDrawerReviews] = useState<string[]>([]);

  // Date states in drawer (unapplied)
  const [drawerCreatedAtStart, setDrawerCreatedAtStart] = useState('');
  const [drawerCreatedAtEnd, setDrawerCreatedAtEnd] = useState('');
  const [drawerInvoiceDueStart, setDrawerInvoiceDueStart] = useState('');
  const [drawerInvoiceDueEnd, setDrawerInvoiceDueEnd] = useState('');
  const [drawerTravelStart, setDrawerTravelStart] = useState('');
  const [drawerTravelEnd, setDrawerTravelEnd] = useState('');

  // Applied drawer filter states
  const [appliedWithoutGeo, setAppliedWithoutGeo] = useState(false);
  const [appliedAgent, setAppliedAgent] = useState('');
  const [appliedDrawerTypes, setAppliedDrawerTypes] = useState<string[]>([]);
  const [appliedDrawerStatuses, setAppliedDrawerStatuses] = useState<string[]>([]);
  const [appliedDrawerSources, setAppliedDrawerSources] = useState<string[]>([]);
  const [appliedDrawerReviews, setAppliedDrawerReviews] = useState<string[]>([]);

  // Applied date states
  const [appliedCreatedAtStart, setAppliedCreatedAtStart] = useState('');
  const [appliedCreatedAtEnd, setAppliedCreatedAtEnd] = useState('');
  const [appliedInvoiceDueStart, setAppliedInvoiceDueStart] = useState('');
  const [appliedInvoiceDueEnd, setAppliedInvoiceDueEnd] = useState('');
  const [appliedTravelStart, setAppliedTravelStart] = useState('');
  const [appliedTravelEnd, setAppliedTravelEnd] = useState('');

  const [selectedBooking, setSelectedBooking] = useState<AdminBooking | null>(null);
  const [downloadingBookingId, setDownloadingBookingId] = useState<string | null>(null);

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
          ? 'Booking Action Failed'
          : type === 'info'
          ? 'Booking Notice'
          : 'Booking Updated',
    });
  };

  const saveBookingToBackend = async (booking: AdminBooking) => {
    const parsedVendorPayable = parseFloat(
      String(booking.vendorPayable || '').replace(/[^0-9.]/g, '')
    );
    const normalizedVendorPayable = !isNaN(parsedVendorPayable) ? parsedVendorPayable : null;
    let backendSyncedToSupabase = false;

    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      const payload = {
        ...booking,
        vendorPayable: normalizedVendorPayable,
      };
      const postRes = await fetchJsonSafely<{ supabaseSynced?: boolean }>('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (postRes.isJson && postRes.ok) {
        backendSyncedToSupabase = Boolean(postRes.data?.supabaseSynced);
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
            total_price: Number(booking.totalPrice || booking.collectedAmount || 0),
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
          if (error) {
            console.warn('[Admin Supabase Sync Warning]:', error.message);
          }
        }
      } catch (e) {
        console.warn('[Admin Supabase Sync Warning]:', e);
      }
    }
  };

  const loadBookings = async (silent = false) => {
    if (!silent) {
      setIsRefreshing(true);
      void refreshAttractionsFromServer(true);
    }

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
            .map((b: any) => ({
              id: b.id,
              bookingRef: b.bookingRef || b.pnr_number || '',
              orderId: b.orderId || b.order_number || b.id,
              order_number: b.order_number,
              pnr_number: b.pnr_number,
              customerName: b.customerName || b.guestInfo?.name || 'Registered User',
              customerEmail: b.customerEmail || b.guestInfo?.email || 'user@tiqsey.com',
              customerPhone: b.customerPhone || b.guestInfo?.phone || '+1 (555) 123-4567',
              createdAt: b.createdAt || '',
              attractionId: b.attractionId || '',
              attractionName: b.attractionName || '',
              variant: b.variant || 'General Admission Tickets',
              vendorPayable:
                b.vendorPayable !== undefined && b.vendorPayable !== null && b.vendorPayable !== ''
                  ? `${b.vendorCurrency || b.paymentCurrency || 'USD'} ${Number(b.vendorPayable).toFixed(2)}`
                  : '--',
              vendorName: b.vendorName || '',
              vendorCurrency: b.vendorCurrency || '',
              totalPrice: Number(b.totalPrice) || 0,
              collectedAmount: Number(b.totalPrice) || 0,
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
              assignedAgentId: b.assignedAgentId || '',
              assignedAgentName: b.assignedAgentName || '',
              assignedAgentEmail: b.assignedAgentEmail || '',
            }));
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

                return {
                  id: b.id,
                  bookingRef: b.pnr_number || b.id,
                  orderId: b.order_number || b.id,
                  order_number: b.order_number,
                  pnr_number: b.pnr_number,
                  customerName: b.guest_name || 'Registered Customer',
                  customerEmail: b.guest_email || 'customer@tiqsey.com',
                  customerPhone: b.guest_phone || '',
                  createdAt: b.created_at || '',
                  attractionId: b.attraction_id || '',
                  attractionName: b.attraction_name || '',
                  variant: 'General Admission Tickets',
                  vendorPayable:
                    b.vendor_payable !== null &&
                    b.vendor_payable !== undefined &&
                    b.vendor_payable !== ''
                      ? String(b.vendor_payable)
                      : '--',
                  totalPrice: Number(b.total_price) || 0,
                  collectedAmount: Number(b.total_price) || 0,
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
      await new Promise((r) => setTimeout(r, 200));
    }

    const defaultBookings: AdminBooking[] = [
      {
        id: 'book-default-2',
        bookingRef: 'BKDB2',
        orderId: 'ODB2',
        customerName: 'Bob Johnson',
        customerEmail: 'bob.johnson@example.com',
        customerPhone: '+1 (555) 349-2041',
        createdAt: '12 Jul 2026 11:13 AM',
        attractionId: 'paris-city-tour',
        attractionName: 'Paris City Tour & Eiffel Tower',
        variant: 'General Admission Tickets',
        vendorPayable: '--',
        totalPrice: 340,
        collectedAmount: 340,
        travelers: 4,
        children: 1,
        bookingDate: '2026-07-12',
        timeslot: '12:00 AM',
        status: 'pending',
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
        bookingRef: 'BKDB3',
        orderId: 'ODB3',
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
        travelers: 3,
        bookingDate: '2026-07-17',
        timeslot: '10:00 AM',
        status: 'confirmed',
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
        bookingRef: 'BKDB4',
        orderId: 'ODB4',
        customerName: 'Bob Johnson',
        customerEmail: 'bob.johnson@example.com',
        customerPhone: '+1 (555) 349-2041',
        createdAt: '22 Jul 2026 11:13 AM',
        attractionId: 'bali-trek',
        attractionName: 'Bali Volcano Sunrise Trek',
        variant: 'General Admission Tickets',
        vendorPayable: '--',
        totalPrice: 90,
        collectedAmount: 90,
        travelers: 2,
        bookingDate: '2026-07-22',
        status: 'cancelled',
        city: 'Bali',
        passengers: [
          { name: 'Bob Johnson', type: 'Adult' },
          { name: 'Jack Johnson', type: 'Adult' },
        ],
        notes: 'Cancelled by user due to sudden scheduling conflict. 100% refund voucher generated.',
      },
      {
        id: 'book-default-1',
        bookingRef: 'BKDB1',
        orderId: 'ODB1',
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
        travelers: 1,
        bookingDate: '2026-07-08',
        status: 'completed',
        city: 'Paris',
        passengers: [{ name: 'Emma Watson', type: 'Adult' }],
        notes: 'Standard priority ticket issued.',
      },
      {
        id: 'book-default-5',
        bookingRef: 'BKDB5',
        orderId: 'ODB5',
        customerName: 'David Beckham',
        customerEmail: 'david@beckham.com',
        customerPhone: '+44 7911 345678',
        createdAt: '25 Jul 2026 02:45 PM',
        attractionId: 'sagrada-familia',
        attractionName: 'Sagrada Familia Skip-The-Line',
        variant: 'Audio Guide Included',
        vendorPayable: '--',
        totalPrice: 150,
        collectedAmount: 150,
        travelers: 5,
        bookingDate: '2026-07-28',
        status: 'rejected',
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

    let baseBookings = [...defaultBookings];
    try {
      const cached = localStorage.getItem('tiqsey_admin_bookings');
      if (cached) {
        const parsed = JSON.parse(cached);
        baseBookings = baseBookings.map((db) => {
          const found = parsed.find((p: any) => p.id === db.id);
          return found ? { ...db, ...found } : db;
        });
      }
    } catch {
      // Ignore malformed cache
    }

    const allBookings: AdminBooking[] = [];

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
                    bookingRef: b.pnr_number || b.bookingRef || `BK-${bId.substring(0, 4).toUpperCase()}`,
                    orderId: b.order_number || b.orderId || `ORD-${bId.substring(0, 4).toUpperCase()}`,
                    order_number: b.order_number,
                    pnr_number: b.pnr_number,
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
                      b.guestInfo?.passengers || [{ name: b.guestInfo?.name || userName, type: 'Adult' }],
                    paymentCurrency: b.paymentCurrency,
                    paymentPrice: b.paymentPrice,
                    paymentSymbol: b.paymentSymbol,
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
      if (!allBookings.some((ab) => ab.id === bb.id)) {
        allBookings.push(bb);
      } else {
        const idx = allBookings.findIndex((ab) => ab.id === bb.id);
        allBookings[idx] = bb;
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
    const mockSources = [
      'Direct Booking',
      'Quotation Booking',
      'Offline Booking',
      'Custom Booking',
      'Pay At Venue Booking',
      'Agent Booking',
    ];
    const mockTypes = ['Owned', 'Resold via Partner', 'Resold via Us'];
    const mockReviews = ['With Review', 'Without Review'];

    finalBookings = finalBookings.map((b) => ({
      ...b,
      status: b.status || 'confirmed',
      source: b.source || mockSources[getMockIndex(b.id, mockSources.length)],
      type: b.type || mockTypes[getMockIndex(b.id + 't', mockTypes.length)],
      review: b.review || mockReviews[getMockIndex(b.id + 'r', mockReviews.length)],
    }));

    finalBookings.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      const hasA = !isNaN(dateA);
      const hasB = !isNaN(dateB);

      if (hasA && hasB && dateB !== dateA) {
        return dateB - dateA;
      } else if (hasA && !hasB) {
        return -1;
      } else if (!hasA && hasB) {
        return 1;
      }
      return b.id.localeCompare(a.id);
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
            res.data?.error || 'Unauthorized or invalid booking status transition blocked by server.';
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
        mergedNotes = mergedNotes.trim() ? `${mergedNotes.trim()}\n${fallbackNote}` : fallbackNote;
      }
    } catch {
      const fallbackNote = `[${resolvedStatus.toUpperCase()}]${
        request.reason ? ` Reason: ${request.reason}` : ''
      }${request.comment ? ` | Note: ${request.comment}` : ''}`;
      mergedNotes = mergedNotes.trim() ? `${mergedNotes.trim()}\n${fallbackNote}` : fallbackNote;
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
      saveBookingToBackend(updatedRecord);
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
    saveBookingToBackend(updatedBooking);
    triggerToast('Booking details updated successfully', 'success');
  };

  const assignBookingAgent = async (
    bookingId: string,
    agentId: string
  ): Promise<{
    ok: boolean;
    assignedAgentName?: string;
    assignedAgentEmail?: string;
    error?: string;
  }> => {
    if (!canAssignAgent) {
      triggerToast('Only Super Admin or Booking Manager can assign bookings.', 'error');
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
        triggerToast(errMsg, 'error');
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
      triggerToast(
        nextAssignedName
          ? `Assigned booking to ${nextAssignedName}.`
          : 'Booking assignment cleared.',
        'success'
      );
      return {
        ok: true,
        assignedAgentName: nextAssignedName,
        assignedAgentEmail: nextAssignedEmail,
      };
    } catch (err: any) {
      const errMsg = err?.message || 'Unable to assign booking.';
      triggerToast(errMsg, 'error');
      return { ok: false, error: errMsg };
    }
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

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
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
        (b.attractionName || '').toLowerCase().includes(q);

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
  ]);

  // Reset pagination whenever filters/search/tab change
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
  ]);

  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredBookings.slice(start, start + itemsPerPage);
  }, [filteredBookings, currentPage, itemsPerPage]);

  const agents = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      if (b.vendorName && b.vendorName.trim()) set.add(b.vendorName.trim());
      if (b.assignedAgentName && b.assignedAgentName.trim()) set.add(b.assignedAgentName.trim());
    });
    return Array.from(set).sort();
  }, [bookings]);

  const stats = useMemo(() => {
    const isLegacy = (b: AdminBooking) =>
      ['old_system', 'old system', 'legacy'].includes((b.source || '').toLowerCase()) ||
      String(b.orderId || '').toUpperCase().startsWith('OLD-');

    const currentSystemOrders = bookings.filter((b) => !isLegacy(b));
    const oldSystemOrders = bookings.filter((b) => isLegacy(b));
    const scoped = selectedOrderSystemTab === 'orders' ? currentSystemOrders : oldSystemOrders;

    const totalCount = scoped.length;
    const pendingCount = scoped.filter((b) => b.status === 'pending').length;
    const confirmedCount = scoped.filter((b) => b.status === 'confirmed').length;
    const completedCount = scoped.filter((b) => b.status === 'completed').length;
    const cancelledCount = scoped.filter((b) => b.status === 'cancelled').length;
    const totalRev = scoped
      .filter((b) => b.status === 'confirmed' || b.status === 'completed')
      .reduce((sum, b) => sum + b.totalPrice, 0);

    return {
      total: totalCount,
      ordersTabCount: currentSystemOrders.length,
      oldSystemCount: oldSystemOrders.length,
      pending: pendingCount,
      confirmed: confirmedCount,
      completed: completedCount,
      cancelled: cancelledCount,
      revenue: totalRev,
    };
  }, [bookings, selectedOrderSystemTab]);

  const activeQuickStatus: QuickStatusKey = useMemo(() => {
    if (appliedDrawerStatuses.length === 0) return 'all';
    if (appliedDrawerStatuses.length === 1) {
      const match = QUICK_STATUS_TABS.find(
        (t) => t.drawerValues.length === 1 && t.drawerValues[0] === appliedDrawerStatuses[0]
      );
      if (match) return match.key;
    }
    return 'custom';
  }, [appliedDrawerStatuses]);

  const handleQuickStatusClick = (tab: (typeof QUICK_STATUS_TABS)[number]) => {
    setAppliedDrawerStatuses(tab.drawerValues);
    setDrawerStatuses(tab.drawerValues);
  };

  const formatRoundedAmount = (booking: AdminBooking, amount: number) => {
    if (booking.paymentCurrency && booking.paymentPrice !== undefined) {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: booking.paymentCurrency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(Math.round(booking.paymentPrice));
    }
    return `USD ${Math.round(amount).toLocaleString('en-US')}`;
  };

  const formatTravelDate = (dateStr?: string) => {
    if (!dateStr) return '—';
    const parsed = new Date(dateStr);
    if (isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  };

  const getStatusTextStyle = (rawStatus: string) => {
    const norm = normalizeBookingStatus(rawStatus);
    if (norm === 'pending') {
      return 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300';
    }
    if (norm === 'confirmed') {
      return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    }
    if (norm === 'completed' || norm === 'voucher_sent') {
      return 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300';
    }
    if (norm === 'refunded') {
      return 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300';
    }
    if (norm === 'cancelled' || norm === 'rejected') {
      return 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300';
    }
    return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
  };

  const handleDownload = async (booking: AdminBooking) => {
    if (downloadingBookingId === booking.id) return;
    setDownloadingBookingId(booking.id);
    showLoader();
    try {
      await new Promise((resolve) => setTimeout(resolve, 200));
      downloadTicketVoucher({
        bookingId: booking.id,
        bookingRef: booking.bookingRef,
        order_number: booking.order_number,
        pnr_number: booking.pnr_number,
        attractionName: booking.attractionName,
        attractionImageUrl: booking.attractionImageUrl,
        city: booking.city || 'Paris',
        bookingDate: booking.bookingDate,
        timeSlot: booking.timeslot || '11:15 AM - Standard Admission',
        passengerName: booking.customerName,
        ticketsCount: booking.travelers,
        totalPrice:
          booking.paymentCurrency && booking.paymentPrice !== undefined
            ? new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: booking.paymentCurrency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }).format(booking.paymentPrice)
            : booking.totalPrice,
        additionalPassengers:
          booking.passengers?.map((p) => {
            const names = p.name.split(' ');
            return {
              firstName: names[0] || 'Passenger',
              lastName: names.slice(1).join(' ') || 'User',
              type: p.type || 'Adult',
            };
          }) || [],
      });
      triggerToast(`Voucher downloaded for ${booking.bookingRef || booking.orderId}.`, 'success');
    } catch (e) {
      console.error('Error generating ticket download', e);
      triggerToast('Error issuing voucher. Please try again.', 'error');
    } finally {
      setDownloadingBookingId(null);
      hideLoader();
    }
  };

  const handleExportCsv = () => {
    if (filteredBookings.length === 0) {
      triggerToast('No orders to export for the current filters.', 'info');
      return;
    }
    exportRowsToCsv(
      `tiqsey-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Order ID',
        'PNR',
        'Activity',
        'Destination',
        'Customer Name',
        'Customer Email',
        'Travel Date',
        'Guests',
        'Amount',
        'Status',
        'Assigned Agent',
      ],
      filteredBookings.map((b) => [
        b.orderId,
        b.bookingRef || '',
        b.attractionName,
        b.city || '',
        b.customerName,
        b.customerEmail,
        b.bookingDate || '',
        b.travelers,
        formatRoundedAmount(b, b.totalPrice),
        formatBookingStatusLabel(b.status),
        b.assignedAgentName || b.assignedAgentEmail || '',
      ])
    );
    triggerToast(`Exported ${filteredBookings.length} orders to CSV.`, 'success');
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

  const advancedFilterCount =
    (regionFilter !== 'All' ? 1 : 0) +
    (destinationFilter !== 'All' ? 1 : 0) +
    (appliedWithoutGeo ? 1 : 0) +
    (appliedAgent ? 1 : 0) +
    (activeQuickStatus === 'custom' ? appliedDrawerStatuses.length : 0) +
    appliedDrawerTypes.length +
    appliedDrawerSources.length +
    appliedDrawerReviews.length +
    (appliedCreatedAtStart || appliedCreatedAtEnd ? 1 : 0) +
    (appliedInvoiceDueStart || appliedInvoiceDueEnd ? 1 : 0) +
    (appliedTravelStart || appliedTravelEnd ? 1 : 0);

  const hasAnyActiveFilter =
    advancedFilterCount > 0 || appliedDrawerStatuses.length > 0 || searchQuery.trim() !== '';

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

  // Active chips only for filters not already shown in the segmented status bar
  const extraFilterChips = (() => {
    const chips: Array<{ type: string; label: string; value: string }> = [];
    if (activeQuickStatus === 'custom') {
      appliedDrawerStatuses.forEach((s) =>
        chips.push({ type: 'status', label: `Status: ${s}`, value: s })
      );
    }
    appliedDrawerTypes.forEach((s) => chips.push({ type: 'type', label: s, value: s }));
    appliedDrawerSources.forEach((s) => chips.push({ type: 'source', label: s, value: s }));
    appliedDrawerReviews.forEach((s) => chips.push({ type: 'review', label: s, value: s }));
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

  return (
    <div className="w-full max-w-7xl mx-auto pb-20 md:pb-10 space-y-5 font-sans">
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
        <div className="bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs font-medium">
          <ShieldCheck className="w-4 h-4 text-[#0b66f5] dark:text-sky-400 shrink-0" />
          <span>
            Viewing bookings assigned to {user?.name || user?.email}.
          </span>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Orders
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track customer bookings, review statuses, and manage ticket fulfillment.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadBookings(false)}
            disabled={isRefreshing}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Compact Single-Surface Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800">
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Orders</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {stats.total.toLocaleString()}
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleQuickStatusClick(QUICK_STATUS_TABS[1])}
          className="px-4 py-3.5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Review</p>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
            {stats.pending.toLocaleString()}
          </p>
        </button>

        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Confirmed & Completed
          </p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
            {(stats.confirmed + stats.completed).toLocaleString()}
          </p>
        </div>

        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Confirmed Revenue
          </p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
            ${Math.round(stats.revenue).toLocaleString('en-US')}
          </p>
        </div>
      </div>

      {/* Unified Filter & Search Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Quick Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 bg-slate-100/90 dark:bg-slate-800/80 rounded-lg border border-slate-200/60 dark:border-slate-800 overflow-x-auto max-w-full">
              {QUICK_STATUS_TABS.map((tab) => {
                const isActive = activeQuickStatus === tab.key;
                const count =
                  tab.key === 'all'
                    ? stats.total
                    : tab.key === 'pending'
                    ? stats.pending
                    : tab.key === 'confirmed'
                    ? stats.confirmed
                    : tab.key === 'completed'
                    ? stats.completed
                    : stats.cancelled;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleQuickStatusClick(tab)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {stats.oldSystemCount > 0 && (
              <div className="inline-flex items-center p-1 bg-slate-100/90 dark:bg-slate-800/80 rounded-lg border border-slate-200/60 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedOrderSystemTab('orders')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedOrderSystemTab === 'orders'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  Current
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderSystemTab('old_system')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedOrderSystemTab === 'old_system'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  Legacy ({stats.oldSystemCount})
                </button>
              </div>
            )}
          </div>

          {/* Search & Filters Button */}
          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search order ID, PNR, customer..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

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
              className={`h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                showFilters || advancedFilterCount > 0
                  ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {advancedFilterCount > 0 && (
                <span className="text-[11px] font-bold tabular-nums">({advancedFilterCount})</span>
              )}
            </button>
          </div>
        </div>

        {/* Active Advanced Filter Strip */}
        {extraFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {extraFilterChips.map((chip, idx) => (
              <span
                key={`${chip.type}-${chip.value}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveChip(chip)}
                  aria-label={`Remove ${chip.label}`}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-medium text-[#0b66f5] hover:underline cursor-pointer px-1"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Main Orders Table Surface */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl overflow-hidden">
        {isRefreshing && bookings.length === 0 ? (
          <div className="p-4">
            <TableSkeleton rows={6} cols={5} />
          </div>
        ) : filteredBookings.length > 0 ? (
          <>
            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/85 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3 whitespace-nowrap">Order</th>
                    <th className="py-3 px-3">Experience</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3 whitespace-nowrap">Travel Date</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Amount</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {paginatedBookings.map((booking) => {
                    const normStatus = normalizeBookingStatus(booking.status);
                    const statusLabel =
                      normStatus === 'pending' ? 'Pending' : formatBookingStatusLabel(booking.status);

                    return (
                      <tr
                        key={booking.id}
                        onClick={() => handleSelectBooking(booking)}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                      >
                        {/* Order & PNR */}
                        <td className="py-3.5 pl-5 pr-3 align-middle whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                            {booking.orderId}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
                            {booking.bookingRef || '—'}
                          </div>
                        </td>

                        {/* Experience */}
                        <td className="py-3.5 px-3 align-middle max-w-[300px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <OrderThumbnail
                              src={booking.attractionImageUrl}
                              alt={booking.attractionName}
                            />
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                                {booking.attractionName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {booking.city ? `${booking.city} · ` : ''}
                                {booking.variant || 'Standard'}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Customer & Assigned Agent */}
                        <td className="py-3.5 px-3 align-middle max-w-[220px]">
                          <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                            {booking.customerName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {booking.assignedAgentName
                              ? `Agent: ${booking.assignedAgentName}`
                              : booking.customerEmail}
                          </div>
                        </td>

                        {/* Travel Date & Guests */}
                        <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                          <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatTravelDate(booking.bookingDate)}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {booking.travelers} {booking.travelers === 1 ? 'guest' : 'guests'}
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap">
                          <div className="text-[13px] font-semibold text-slate-900 dark:text-white tabular-nums">
                            {formatRoundedAmount(booking, booking.totalPrice)}
                          </div>
                          {booking.vendorPayable && booking.vendorPayable !== '--' && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
                              Cost {booking.vendorPayable}
                            </div>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium ${getStatusTextStyle(
                              booking.status
                            )}`}
                          >
                            {statusLabel}
                          </span>
                        </td>

                        {/* Actions */}
                        <td
                          className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            {(normStatus === 'confirmed' ||
                              normStatus === 'completed' ||
                              normStatus === 'voucher_sent') && (
                              <button
                                type="button"
                                onClick={() => handleDownload(booking)}
                                disabled={downloadingBookingId === booking.id}
                                title="Download ticket voucher"
                                aria-label={`Download voucher for ${booking.orderId}`}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <a
                              href={buildAdminUrl(
                                `/bookings?orderId=${encodeURIComponent(booking.orderId)}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open in new tab"
                              aria-label={`Open ${booking.orderId} in new tab`}
                              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleSelectBooking(booking)}
                              className="h-8 px-2.5 rounded-lg text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:bg-[#edf4ff] dark:hover:bg-blue-500/15 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <span>View</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {paginatedBookings.map((booking) => {
                const normStatus = normalizeBookingStatus(booking.status);
                const statusLabel =
                  normStatus === 'pending' ? 'Pending' : formatBookingStatusLabel(booking.status);

                return (
                  <div
                    key={booking.id}
                    onClick={() => handleSelectBooking(booking)}
                    className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                          {booking.orderId}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="font-mono text-xs text-slate-400 tabular-nums truncate">
                          {booking.bookingRef || '—'}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${getStatusTextStyle(
                          booking.status
                        )}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="flex items-start gap-3">
                      <OrderThumbnail
                        src={booking.attractionImageUrl}
                        alt={booking.attractionName}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {booking.attractionName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {booking.customerName} · {formatTravelDate(booking.bookingDate)} ·{' '}
                          {booking.travelers} {booking.travelers === 1 ? 'guest' : 'guests'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatRoundedAmount(booking, booking.totalPrice)}
                      </span>
                      <span className="text-xs font-semibold text-[#0b66f5] dark:text-blue-400 inline-flex items-center gap-1">
                        View details
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <AdminPagination
              currentPage={currentPage}
              totalItems={filteredBookings.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={setItemsPerPage}
              pageSizeOptions={[10, 15, 25, 50]}
              itemUnitName="orders"
            />
          </>
        ) : (
          <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mb-3">
              <Ticket className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {selectedOrderSystemTab === 'old_system'
                ? 'No legacy orders found'
                : 'No orders match your filters'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
              Try adjusting your search query or clearing active filters.
            </p>
            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 h-9 px-4 text-xs font-semibold text-white bg-[#0b66f5] hover:bg-[#0955cf] rounded-lg transition-colors cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* CLEAN SLIDE-OVER FILTERS DRAWER */}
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
                    Narrow down by date, location, status, or agent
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
