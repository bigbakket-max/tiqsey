import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAdminLoader } from '../contexts/AdminLoaderContext';
import { buildAdminUrl, resolveApiUrl } from '../../utils/appConfig';
import { 
  Search, 
  RefreshCw, 
  SlidersHorizontal, 
  Ticket, 
  User, 
  Calendar, 
  Clock, 
  FileText, 
  Users, 
  Tag, 
  DollarSign, 
  ArrowUpRight, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Download, 
  Undo2, 
  Check, 
  Trash2, 
  ChevronRight, 
  Lock, 
  Coins, 
  Phone, 
  Mail, 
  Plus, 
  MapPin,
  X,
  Sparkles,
  Lightbulb,
  ExternalLink,
  PenTool,
  Wallet,
  ShoppingCart,
  Filter,
  ChevronDown,
  Info,
  ShieldCheck,
  CalendarCheck2,
  ArrowRight
} from 'lucide-react';
import { downloadTicketVoucher } from '../../utils/ticketDownloader';
import { motion, AnimatePresence } from 'motion/react';
import BookingDetailsView, { BookingTransitionRequest, BookingTransitionResponse } from '../components/BookingDetailsView';
import { TableSkeleton, ADMIN_EASE } from '../components/AdminMotion';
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

function OrderThumbnail({ src, alt }: { src?: string; alt: string }) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div className="w-full h-36 sm:w-[116px] sm:h-[116px] shrink-0 rounded-xl bg-gradient-to-br from-[#e8f1ff] to-[#d5e6ff] dark:from-slate-800 dark:to-slate-800/70 border border-blue-100/80 dark:border-slate-700 flex flex-col items-center justify-center text-[#0b66f5] dark:text-blue-400">
        <Ticket className="w-7 h-7 opacity-80" strokeWidth={1.8} />
      </div>
    );
  }

  return (
    <div className="w-full h-40 sm:w-[116px] sm:h-[116px] shrink-0 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/80 shadow-[0_2px_8px_rgba(15,23,42,0.08)]">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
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

export default function Bookings() {
  const { user } = useAuth();
  const {
    isSuperAdmin,
    isBookingAgent,
    canManage: canManageBookings,
  } = useAdminPermission('bookings');
  const canAssignAgent = isSuperAdmin || canManageBookings;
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
  
  // Drawer filter states (defaulting to Confirmation Pending to match operations workflow)
  const [drawerRegion, setDrawerRegion] = useState('All');
  const [drawerDestination, setDrawerDestination] = useState('All');
  const [drawerWithoutGeo, setDrawerWithoutGeo] = useState(false);
  const [drawerAgent, setDrawerAgent] = useState('');
  const [drawerTypes, setDrawerTypes] = useState<string[]>([]);
  const [drawerStatuses, setDrawerStatuses] = useState<string[]>(['Confirmation Pending']);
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
  const [appliedDrawerStatuses, setAppliedDrawerStatuses] = useState<string[]>(['Confirmation Pending']);
  const [appliedDrawerSources, setAppliedDrawerSources] = useState<string[]>([]);
  const [appliedDrawerReviews, setAppliedDrawerReviews] = useState<string[]>([]);

  // Applied date states
  const [appliedCreatedAtStart, setAppliedCreatedAtStart] = useState('');
  const [appliedCreatedAtEnd, setAppliedCreatedAtEnd] = useState('');
  const [appliedInvoiceDueStart, setAppliedInvoiceDueStart] = useState('');
  const [appliedInvoiceDueEnd, setAppliedInvoiceDueEnd] = useState('');
  const [appliedTravelStart, setAppliedTravelStart] = useState('');
  const [appliedTravelEnd, setAppliedTravelEnd] = useState('');

  const toggleArrayItem = (state: string[], setter: React.Dispatch<React.SetStateAction<string[]>>, val: string) => {
    if (state.includes(val)) {
      setter(state.filter(item => item !== val));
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
  
  // Modal states
  const [selectedBooking, setSelectedBooking] = useState<AdminBooking | null>(null);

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
        x =>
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

  const [isRescheduling, setIsRescheduling] = useState(false);
  const [newTravelDate, setNewTravelDate] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [downloadingBookingId, setDownloadingBookingId] = useState<string | null>(null);

  // Trigger unified animated toast alert
  const triggerToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    notify(type, message, {
      title: type === 'error' ? 'Booking Action Failed' : type === 'info' ? 'Booking Notice' : 'Booking Updated',
    });
  };

  const saveBookingToBackend = async (booking: AdminBooking) => {
    const parsedVendorPayable = parseFloat(String(booking.vendorPayable || '').replace(/[^0-9.]/g, ''));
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
        body: JSON.stringify(payload)
      });
      if (postRes.isJson && postRes.ok) {
        backendSyncedToSupabase = Boolean(postRes.data?.supabaseSynced);
      } else if (postRes.isJson) {
        const patchRes = await fetchJsonSafely<{ supabaseSynced?: boolean }>(
          `/api/bookings/${encodeURIComponent(booking.id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }
        );
        if (patchRes.isJson && patchRes.ok) {
          backendSyncedToSupabase = Boolean(patchRes.data?.supabaseSynced);
        }
      }
    } catch {
      // Backend unavailable on static host — fall back directly to Supabase below
    }

    // Direct Supabase sync fallback from admin panel (only if backend did not already sync)
    if (!backendSyncedToSupabase) {
      try {
        const { supabase, isSupabaseConfigured } = await import('../../lib/supabase');
        if (isSupabaseConfigured && supabase) {
          const basePayload = {
            id: booking.id,
            order_number: booking.order_number || booking.orderId || "",
            pnr_number: booking.pnr_number || booking.bookingRef || "",
            attraction_id: booking.attractionId || "",
            attraction_name: booking.attractionName || "",
            attraction_image_url: booking.attractionImageUrl || "",
            city: booking.city || "",
            booking_date: booking.bookingDate || "",
            tickets_count: Number(booking.travelers || 1),
            total_price: Number(booking.totalPrice || booking.collectedAmount || 0),
            status: booking.status || "confirmed",
            child_count: Number(booking.children || 0),
            guest_name: booking.customerName || "",
            guest_email: booking.customerEmail || "",
            guest_phone: booking.customerPhone || "",
            passengers_json: JSON.stringify(booking.passengers || []),
            created_at: booking.createdAt || "",
            timeslot: booking.timeslot || "",
            payment_currency: booking.paymentCurrency || "",
            payment_price: booking.paymentPrice ?? null,
            payment_symbol: booking.paymentSymbol || ""
          };
          const extendedPayload = {
            ...basePayload,
            notes: booking.notes || "",
            vendor_name: booking.vendorName || "",
            vendor_payable: normalizedVendorPayable,
            vendor_currency: booking.vendorCurrency || ""
          };
          let { error } = await supabase.from('bookings').upsert(extendedPayload, { onConflict: 'id' });
          if (error && /schema cache|column .* does not exist|PGRST204/i.test(error.message || '')) {
            ({ error } = await supabase.from('bookings').upsert(basePayload, { onConflict: 'id' }));
          }
          if (error) {
            console.warn('[Admin Supabase Sync Warning]:', error.message);
          } else {
            console.log(`[Admin Supabase Sync] Booking ${booking.id} synced to Supabase.`);
          }
        }
      } catch (e) {
        console.warn('[Admin Supabase Sync Warning]:', e);
      }
    }
  };

  // Load and merge default mock bookings & user bookings
  const loadBookings = async (silent = false) => {
    if (!silent) {
      setIsRefreshing(true);
      void refreshAttractionsFromServer(true);
    }
    
    // Fetch bookings from backend database or directly from Supabase
    let backendBookings: AdminBooking[] = [];
    let backendLoaded = false;

    try {
      const response = await fetch(resolveApiUrl('/api/bookings'), {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const contentType = response.headers.get("content-type") || "";
      if (response.ok && contentType.includes("application/json")) {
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
              vendorPayable: b.vendorPayable !== undefined && b.vendorPayable !== null && b.vendorPayable !== ''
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
              attractionImageUrl: b.attractionImageUrl || "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=600",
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
    } catch (_) {
      // Backend not running on static host
    }

    // Direct Supabase query fallback (if configured, ensures admin can see live customer bookings on Hostinger static hosting!)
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
                passengers = typeof b.passengers_json === 'string' ? JSON.parse(b.passengers_json) : b.passengers_json;
              }
            } catch (_) {}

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
              vendorPayable: b.vendor_payable !== null && b.vendor_payable !== undefined && b.vendor_payable !== '' ? String(b.vendor_payable) : '--',
              totalPrice: Number(b.total_price) || 0,
              collectedAmount: Number(b.total_price) || 0,
              travelers: Number(b.tickets_count) || 1,
              children: Number(b.child_count) || 0,
              bookingDate: b.booking_date || '',
              status: b.status || 'confirmed',
              city: b.city || '',
              region: b.region || '',
              attractionImageUrl: b.attraction_image_url || "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=600",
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
    } catch (err: any) {
      console.warn("[Admin Supabase Query Notice]:", err);
    }
  }

    if (!silent) {
      await new Promise(r => setTimeout(r, 300));
    }
    
    // Default High-Fidelity Mock Bookings based on screenshot & system data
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
        attractionImageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=600',
        passengers: [
          { name: 'Bob Johnson', type: 'Adult' },
          { name: 'Jane Johnson', type: 'Adult' },
          { name: 'Billy Johnson', type: 'Child' },
          { name: 'Sally Johnson', type: 'Child' }
        ],
        notes: 'Requested morning slot if possible. Customer travels with two small children.'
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
        attractionImageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=600',
        passengers: [
          { name: 'Alice Smith', type: 'Adult' },
          { name: 'Tom Smith', type: 'Adult' },
          { name: 'Lily Smith', type: 'Child' }
        ],
        notes: 'Auto-confirmed via Instant Booking API connection.'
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
        attractionImageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&q=80&w=600',
        passengers: [
          { name: 'Bob Johnson', type: 'Adult' },
          { name: 'Jack Johnson', type: 'Adult' }
        ],
        notes: 'Cancelled by user due to sudden scheduling conflict. 100% refund voucher generated.'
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
        attractionImageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=85&w=1200',
        passengers: [
          { name: 'Emma Watson', type: 'Adult' }
        ],
        notes: 'Standard priority ticket issued.'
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
        attractionImageUrl: 'https://images.unsplash.com/photo-1511527661048-7fe73d85e9a4?auto=format&fit=crop&q=85&w=1200',
        passengers: [
          { name: 'David Beckham', type: 'Adult' },
          { name: 'Victoria Beckham', type: 'Adult' },
          { name: 'Brooklyn Beckham', type: 'Adult' },
          { name: 'Romeo Beckham', type: 'Youth' },
          { name: 'Cruz Beckham', type: 'Youth' }
        ],
        notes: 'Prefers audio guides in English and Spanish.'
      }
    ];

    
    // Try to load cached admin state to preserve status changes on mock data
    let baseBookings = [...defaultBookings];
    try {
      const cached = localStorage.getItem('tiqsey_admin_bookings');
      if (cached) {
         const parsed = JSON.parse(cached);
         baseBookings = baseBookings.map(db => {
           const found = parsed.find((p) => p.id === db.id);
           return found ? { ...db, ...found } : db;
         });
      }
    } catch(e) {}

    const allBookings: AdminBooking[] = [];

    // Scan localStorage for real client bookings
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
              let userPhone = '+1 (555) 123-4567';
              
              // Resolve real user details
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
              } catch (_) {}

              userBookings.forEach((b: any, idx: number) => {
                const bId = b.id || `real-${userId}-${idx}`;
                // Avoid duplicating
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
                    createdAt: b.createdAt || (b.bookingDate && !isNaN(new Date(b.bookingDate).getTime()) ? new Date(b.bookingDate).toLocaleDateString() : new Date().toLocaleDateString()) + ' 09:15 AM',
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
                    attractionImageUrl: b.attractionImageUrl || "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=600",
                    passengers: b.passengers || b.guestInfo?.passengers || [
                      { name: b.guestInfo?.name || userName, type: 'Adult' }
                    ],
                    paymentCurrency: b.paymentCurrency,
                    paymentPrice: b.paymentPrice,
                    paymentSymbol: b.paymentSymbol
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

    // Merge backend bookings into allBookings if they aren't already there
    backendBookings.forEach((bb) => {
      if (!allBookings.some((ab) => ab.id === bb.id)) {
        allBookings.push(bb);
      } else {
        // Prefer the backend database version since it's the single source of truth for the system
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
      // Merge, preserving local admin notes & vendor metadata if backend record doesn't have them
      finalBookings = [...baseBookings];
      allBookings.forEach((ab) => {
        const existingIndex = finalBookings.findIndex((fb) => fb.id === ab.id || (fb.bookingRef && fb.bookingRef === ab.bookingRef));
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
            vendorPayable: ab.vendorPayable && ab.vendorPayable !== '--' ? ab.vendorPayable : prev.vendorPayable || '--',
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

    // Distribute mock properties to ensure filters work
    const getMockIndex = (str: string, max: number) => {
      let sum = 0;
      for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i);
      return sum % max;
    };
    const mockSources = ['Direct Booking', 'Quotation Booking', 'Offline Booking', 'Custom Booking', 'Pay At Venue Booking', 'Agent Booking'];
    const mockTypes = ['B2B', 'B2C', 'B2B2B', 'B2B2C', 'Internal Booking'];
    const mockReviews = ['With Review', 'Without Review'];

    finalBookings = finalBookings.map(b => {
      return {
        ...b,
        status: b.status || 'confirmed',
        source: b.source || mockSources[getMockIndex(b.id, mockSources.length)],
        type: b.type || mockTypes[getMockIndex(b.id + 't', mockTypes.length)],
        review: b.review || mockReviews[getMockIndex(b.id + 'r', mockReviews.length)]
      };
    });

    // Sort by Created At reverse (or ID reverse) to make newest first
    finalBookings.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      const hasA = !isNaN(dateA);
      const hasB = !isNaN(dateB);
      
      if (hasA && hasB) {
        if (dateB !== dateA) {
          return dateB - dateA;
        }
      } else if (hasA) {
        return -1; // Place valid dates first
      } else if (hasB) {
        return 1;
      }
      return b.id.localeCompare(a.id);
    });
    setBookings(finalBookings);

    // Keep selectedBooking in sync in real-time if it is currently open
    if (selectedBookingRef.current) {
      const updatedSelected = finalBookings.find(b => b.id === selectedBookingRef.current?.id);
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

  // Load bookings & attractions catalog on mount and keep synchronized with backend updates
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
        // Non-blocking fallback when backend route is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [canAssignAgent]);

  // Sync state back to individual customer's bookings in localStorage if applicable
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
                    totalPrice: updatedBooking.totalPrice
                  };
                }
                return b;
              });
              if (changed) {
                localStorage.setItem(key, JSON.stringify(updatedList));
                console.log('Successfully synced customer booking in localStorage:', key);
              }
            }
          }
        }
      }
    } catch (e) {
      console.error('Error synchronizing customer storage:', e);
    }
  };

  // Authoritative Booking Status Transition handler (Confirm / Reject / Cancel)
  const transitionBookingStatus = async (
    id: string,
    request: BookingTransitionRequest
  ): Promise<BookingTransitionResponse> => {
    const targetBooking = bookings.find((b) => b.id === id) || (selectedBooking?.id === id ? selectedBooking : null);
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

    // Frontend state-machine & policy pre-validation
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
        // Static/offline preview fallback: keep strict local state & sync directly to Supabase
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
    } catch (_) {}
    syncToCustomerStorage(updatedRecord);

    if (!apiActivityLog) {
      // Best-effort Supabase mirror when backend API is unavailable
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

  // Save/Update operations (still validates transitions via shared workflow rules)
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
    const updated = bookings.map((b) => b.id === updatedBooking.id ? updatedBooking : b);
    setBookings(updated);
    if (selectedBooking?.id === updatedBooking.id) {
      setSelectedBooking(updatedBooking);
    }
    try {
      localStorage.setItem('tiqsey_admin_bookings', JSON.stringify(updated));
    } catch (_) {}
    syncToCustomerStorage(updatedBooking);
    // Sync to Backend Database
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

  const handleCancel = async (id: string) => {
    if (!cancellationReason.trim()) {
      triggerToast('A cancellation reason is required.', 'error');
      return;
    }
    showLoader();
    const res = await transitionBookingStatus(id, {
      action: 'cancel',
      targetStatus: 'cancelled',
      reason: cancellationReason.trim(),
    });
    if (res.ok) {
      setIsCancelling(false);
      setCancellationReason('');
    }
    hideLoader();
  };

  // Helper to parse date string into Local date format for comparison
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

  // Synchronized Regions & Destinations catalog (frontend + backend attractions + bookings)
  const syncedCatalog = useMemo(
    () => buildSyncedGeographyCatalog(bookings),
    [bookings, attractionsRev]
  );

  const regions = syncedCatalog.regions;
  const destinations = useMemo(
    () => syncedCatalog.getDestinationsForRegion(drawerRegion),
    [syncedCatalog, drawerRegion]
  );

  // Filter & Search logic
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      // 1. Search Query
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        (b.orderId || '').toLowerCase().includes(q) ||
        (b.bookingRef || '').toLowerCase().includes(q) ||
        (b.order_number || '').toLowerCase().includes(q) ||
        (b.pnr_number || '').toLowerCase().includes(q) ||
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.customerEmail || '').toLowerCase().includes(q) ||
        (b.customerPhone || '').toLowerCase().includes(q) ||
        (b.attractionName || '').toLowerCase().includes(q);

      // 2. Order System Tab (Orders vs Old System Orders)
      const isLegacyOrder =
        ['old_system', 'old system', 'legacy'].includes((b.source || '').toLowerCase()) ||
        String(b.orderId || '').toUpperCase().startsWith('OLD-');
      const matchesSystemTab =
        selectedOrderSystemTab === 'orders' ? !isLegacyOrder : isLegacyOrder;

      // 3. Region, Destination & GEO Filter
      const bookingRegion = syncedCatalog.resolveRegionForRecord(b);
      const matchesLocation = appliedWithoutGeo
        ? !b.city || b.city.trim() === ''
        : (regionFilter === 'All' || bookingRegion.toLowerCase() === regionFilter.toLowerCase()) &&
          (destinationFilter === 'All' || (b.city || '').trim().toLowerCase() === destinationFilter.toLowerCase());

      // 3b. Agent / Vendor Filter
      const matchesAgent =
        !appliedAgent ||
        (b.vendorName || '').toLowerCase() === appliedAgent.toLowerCase() ||
        (b.assignedAgentName || '').toLowerCase() === appliedAgent.toLowerCase() ||
        (b.source || '').toLowerCase() === appliedAgent.toLowerCase();
        
      // 4. Drawer Status Filters
      let matchesDrawerStatus = true;
      if (appliedDrawerStatuses.length > 0) {
        // Map drawer readable statuses to actual data statuses
        const statusMap: Record<string, string> = {
          'Cart Abandoned': 'cart_abandoned',
          'Payment Due': 'payment_due',
          'Confirmed': 'confirmed',
          'Completed': 'completed',
          'Confirmation Pending': 'pending',
          'Cancelled': 'cancelled',
          'Rejected': 'rejected',
          'Partial Paid': 'partial_paid',
          'Will Be Cart Abandoned': 'will_be_cart_abandoned'
        };
        const activeDataStatuses = appliedDrawerStatuses.map(s => statusMap[s] || s.toLowerCase().replace(/ /g, '_'));
        if (activeDataStatuses.length > 0) {
          matchesDrawerStatus = activeDataStatuses.includes(b.status);
        } else {
          matchesDrawerStatus = false;
        }
      }

      // Drawer Types Filter
      let matchesDrawerType = true;
      if (appliedDrawerTypes.length > 0) {
        matchesDrawerType = appliedDrawerTypes.includes(b.type || '');
      }

      // Drawer Sources Filter
      let matchesDrawerSource = true;
      if (appliedDrawerSources.length > 0) {
        matchesDrawerSource = appliedDrawerSources.includes(b.source || '');
      }

      // Drawer Reviews Filter
      let matchesDrawerReview = true;
      if (appliedDrawerReviews.length > 0) {
        matchesDrawerReview = appliedDrawerReviews.includes(b.review || '');
      }

      // 5. Created At Date Filter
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

      // 6. Invoice Due Date Filter
      let matchesInvoiceDue = true;
      const bInvoiceDue = getLocalDate(b.bookingDate); // Defaulting to travel date as mock due date proxy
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

      // 7. Date of Travel Filter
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

      return matchesSearch && matchesSystemTab && matchesLocation && matchesAgent && matchesDrawerStatus && matchesCreatedAt && matchesInvoiceDue && matchesTravelDate && matchesDrawerType && matchesDrawerSource && matchesDrawerReview;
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
    syncedCatalog
  ]);

  const agents = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach(b => {
      if (b.vendorName && b.vendorName.trim()) set.add(b.vendorName.trim());
      if (b.assignedAgentName && b.assignedAgentName.trim()) set.add(b.assignedAgentName.trim());
    });
    return Array.from(set).sort();
  }, [bookings]);

  // Statistics (tab-scoped KPI counts + system tab counts)
  const stats = useMemo(() => {
    const isLegacy = (b: AdminBooking) =>
      ['old_system', 'old system', 'legacy'].includes((b.source || '').toLowerCase()) ||
      String(b.orderId || '').toUpperCase().startsWith('OLD-');

    const currentSystemOrders = bookings.filter(b => !isLegacy(b));
    const oldSystemOrders = bookings.filter(b => isLegacy(b));
    const scoped = selectedOrderSystemTab === 'orders' ? currentSystemOrders : oldSystemOrders;

    const totalCount = scoped.length;
    const pendingCount = scoped.filter(b => b.status === 'pending').length;
    const confirmedCount = scoped.filter(b => b.status === 'confirmed').length;
    const completedCount = scoped.filter(b => b.status === 'completed').length;
    const cancelledCount = scoped.filter(b => b.status === 'cancelled').length;
    const rejectedCount = scoped.filter(b => b.status === 'rejected').length;
    const totalRev = scoped
      .filter(b => b.status === 'confirmed' || b.status === 'completed')
      .reduce((sum, b) => sum + b.totalPrice, 0);

    return {
      total: totalCount,
      ordersTabCount: currentSystemOrders.length,
      oldSystemCount: oldSystemOrders.length,
      pending: pendingCount,
      confirmed: confirmedCount,
      completed: completedCount,
      cancelled: cancelledCount,
      rejected: rejectedCount,
      revenue: totalRev
    };
  }, [bookings, selectedOrderSystemTab]);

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

  // Download ticket proxy with duplicate-click guard
  const handleDownload = async (booking: AdminBooking) => {
    if (downloadingBookingId === booking.id) return;
    setDownloadingBookingId(booking.id);
    showLoader();
    try {
      await new Promise(resolve => setTimeout(resolve, 240));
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
        totalPrice: booking.paymentCurrency && booking.paymentPrice !== undefined ? (
          new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: booking.paymentCurrency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          }).format(booking.paymentPrice)
        ) : booking.totalPrice,
        additionalPassengers: booking.passengers?.map(p => {
          const names = p.name.split(' ');
          return {
            firstName: names[0] || 'Passenger',
            lastName: names.slice(1).join(' ') || 'User',
            type: p.type || 'Adult'
          };
        }) || []
      });
      triggerToast(`Ticket Voucher downloaded successfully for ${booking.bookingRef}!`, 'success');
    } catch (e) {
      console.error('Error generating ticket download', e);
      triggerToast('Error issuing voucher. Please try again.', 'error');
    } finally {
      setDownloadingBookingId(null);
      hideLoader();
    }
  };

  if (selectedBooking) {
    return (
      <div className="w-full pb-24 md:pb-12 overflow-x-clip">
        <BookingDetailsView
          booking={selectedBooking}
          onBack={() => {
            handleSelectBooking(null);
            setIsRescheduling(false);
            setIsCancelling(false);
          }}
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

  const hasAnyActiveFilter =
    regionFilter !== 'All' ||
    destinationFilter !== 'All' ||
    appliedWithoutGeo ||
    Boolean(appliedAgent) ||
    appliedDrawerStatuses.length > 0 ||
    appliedDrawerTypes.length > 0 ||
    appliedDrawerSources.length > 0 ||
    appliedDrawerReviews.length > 0 ||
    Boolean(appliedCreatedAtStart || appliedCreatedAtEnd || appliedInvoiceDueStart || appliedInvoiceDueEnd || appliedTravelStart || appliedTravelEnd);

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

  return (
    <div className="w-full pb-24 md:pb-12 overflow-x-clip">
      <div className="space-y-5 bg-gradient-to-b from-[#f2f7ff] via-[#f6f9ff] to-[#f8fafc] dark:from-slate-950 dark:via-slate-950 dark:to-slate-900/90 rounded-2xl p-4 sm:p-6 border border-blue-100/70 dark:border-slate-800/80">

        {fetchError && (
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium font-sans">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                <strong>Database Connection Issue:</strong> Showing cached offline data only (Reason: {fetchError}). If you just started or deployed the app, the server may still be booting.
              </span>
            </div>
            <button
              onClick={() => loadBookings()}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap"
            >
              Retry Connection
            </button>
          </div>
        )}

        {isBookingAgent && (
          <div className="bg-[#edf4ff] dark:bg-sky-950/30 border border-blue-200/80 dark:border-sky-800/60 text-slate-700 dark:text-sky-200 px-4 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-medium font-sans">
            <ShieldCheck className="w-4 h-4 text-[#0b66f5] dark:text-sky-400 shrink-0" />
            <span>
              Showing bookings assigned to your Booking Agent account ({user?.name || user?.email}).
            </span>
          </div>
        )}

        {/* Row 1: Page Header with Icon, Subtitle & Pill Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0b66f5] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(11,102,245,0.28)] shrink-0">
                <CalendarCheck2 className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <h1 className="text-[24px] sm:text-[27px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Orders
              </h1>
            </div>
            <p className="text-[13px] sm:text-[13.5px] text-slate-500 dark:text-slate-400 font-medium">
              Manage and track all orders from your travel platform
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => loadBookings(false)}
              disabled={isRefreshing}
              className="h-[38px] px-4 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-[13px] font-semibold text-slate-700 dark:text-slate-200 transition-all cursor-pointer shadow-[0_2px_8px_rgba(15,23,42,0.05)] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400 ${isRefreshing ? 'animate-spin' : ''}`} strokeWidth={2.2} />
              Refresh
            </button>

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
              className={`h-[38px] px-4 rounded-full border text-[13px] font-semibold transition-all cursor-pointer shadow-[0_2px_8px_rgba(15,23,42,0.05)] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 ${
                showFilters || hasAnyActiveFilter
                  ? 'bg-[#edf4ff] dark:bg-blue-500/15 border-[#0b66f5]/50 text-[#0b66f5] dark:text-blue-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" strokeWidth={2.2} />
              <span>Filters</span>
              {hasAnyActiveFilter && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#0b66f5]" />
              )}
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {/* Row 2: Joined Search Bar */}
        <div className="w-full">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex items-stretch w-full sm:max-w-[420px] h-[46px] bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-700 rounded-xl focus-within:border-[#0b66f5] focus-within:ring-2 focus-within:ring-[#0b66f5]/15 transition-all overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
          >
            <div className="relative flex-1 min-w-0 flex items-center h-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Search for Orders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-full bg-transparent pl-10 pr-8 text-[13.5px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              aria-label="Search orders"
              className="w-[48px] shrink-0 bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" strokeWidth={2.4} />
            </button>
          </form>
        </div>

        {/* Row 3: Applied Filter Chips (warm soft amber pill style with info icon) */}
        {(() => {
          const activeFilters = [
            ...appliedDrawerStatuses.map(s => ({ type: 'status', label: s, value: s })),
            ...appliedDrawerTypes.map(s => ({ type: 'type', label: s, value: s })),
            ...appliedDrawerSources.map(s => ({ type: 'source', label: s, value: s })),
            ...appliedDrawerReviews.map(s => ({ type: 'review', label: s, value: s })),
          ];

          if (appliedCreatedAtStart || appliedCreatedAtEnd) {
            activeFilters.push({ type: 'createdAt', label: `Created: ${appliedCreatedAtStart || 'Any'} - ${appliedCreatedAtEnd || 'Any'}`, value: 'createdAt' });
          }
          if (appliedInvoiceDueStart || appliedInvoiceDueEnd) {
            activeFilters.push({ type: 'invoiceDue', label: `Due: ${appliedInvoiceDueStart || 'Any'} - ${appliedInvoiceDueEnd || 'Any'}`, value: 'invoiceDue' });
          }
          if (appliedTravelStart || appliedTravelEnd) {
            activeFilters.push({ type: 'travel', label: `Travel: ${appliedTravelStart || 'Any'} - ${appliedTravelEnd || 'Any'}`, value: 'travel' });
          }
          if (regionFilter !== 'All') {
            activeFilters.push({ type: 'region', label: `Region: ${regionFilter}`, value: regionFilter });
          }
          if (destinationFilter !== 'All') {
            activeFilters.push({ type: 'destination', label: `Destination: ${destinationFilter}`, value: destinationFilter });
          }
          if (appliedWithoutGeo) {
            activeFilters.push({ type: 'withoutGeo', label: 'Without GEO', value: 'withoutGeo' });
          }
          if (appliedAgent) {
            activeFilters.push({ type: 'agent', label: `Agent: ${appliedAgent}`, value: appliedAgent });
          }

          const handleRemoveFilter = (filter: { type: string; value: string }) => {
            if (filter.type === 'status') {
              const newStatuses = appliedDrawerStatuses.filter(s => s !== filter.value);
              setAppliedDrawerStatuses(newStatuses);
              setDrawerStatuses(newStatuses);
            } else if (filter.type === 'type') {
              const newTypes = appliedDrawerTypes.filter(s => s !== filter.value);
              setAppliedDrawerTypes(newTypes);
              setDrawerTypes(newTypes);
            } else if (filter.type === 'source') {
              const newSources = appliedDrawerSources.filter(s => s !== filter.value);
              setAppliedDrawerSources(newSources);
              setDrawerSources(newSources);
            } else if (filter.type === 'review') {
              const newReviews = appliedDrawerReviews.filter(s => s !== filter.value);
              setAppliedDrawerReviews(newReviews);
              setDrawerReviews(newReviews);
            } else if (filter.type === 'createdAt') {
              setAppliedCreatedAtStart('');
              setAppliedCreatedAtEnd('');
              setDrawerCreatedAtStart('');
              setDrawerCreatedAtEnd('');
            } else if (filter.type === 'invoiceDue') {
              setAppliedInvoiceDueStart('');
              setAppliedInvoiceDueEnd('');
              setDrawerInvoiceDueStart('');
              setDrawerInvoiceDueEnd('');
            } else if (filter.type === 'travel') {
              setAppliedTravelStart('');
              setAppliedTravelEnd('');
              setDrawerTravelStart('');
              setDrawerTravelEnd('');
            } else if (filter.type === 'region') {
              setRegionFilter('All');
              setDrawerRegion('All');
            } else if (filter.type === 'destination') {
              setDestinationFilter('All');
              setDrawerDestination('All');
            } else if (filter.type === 'withoutGeo') {
              setAppliedWithoutGeo(false);
              setDrawerWithoutGeo(false);
            } else if (filter.type === 'agent') {
              setAppliedAgent('');
              setDrawerAgent('');
            }
          };

          if (activeFilters.length === 0) return null;

          return (
            <div className="flex flex-wrap items-center gap-2">
              {activeFilters.map((filter, idx) => (
                <span
                  key={`${filter.type}-${filter.value}-${idx}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#ffefd1] dark:bg-amber-500/15 border border-[#f8d79b] dark:border-amber-500/30 text-slate-800 dark:text-amber-100 rounded-lg text-[12.5px] font-semibold whitespace-nowrap shadow-[0_1px_2px_rgba(245,158,11,0.08)]"
                >
                  <span className="w-4 h-4 rounded-full bg-amber-500 text-white inline-flex items-center justify-center shrink-0">
                    <Info className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                  <span>{filter.label}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFilter(filter)}
                    aria-label={`Remove ${filter.label} filter`}
                    className="text-slate-600 hover:text-slate-900 dark:text-amber-200 dark:hover:text-white p-0.5 transition-colors cursor-pointer focus:outline-none inline-flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2.3} />
                  </button>
                </span>
              ))}
            </div>
          );
        })()}

        {/* Row 4: Tabs Bar with Count Pills */}
        <div className="border-b border-slate-200/90 dark:border-slate-800 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-6 min-w-max -mb-px">
            {[
              { id: 'orders' as const, label: 'Orders', count: stats.ordersTabCount },
              { id: 'old_system' as const, label: 'Old System Orders', count: stats.oldSystemCount },
            ].map((tab) => {
              const isActive = selectedOrderSystemTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedOrderSystemTab(tab.id)}
                  className={`relative pb-3 text-[14px] inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#0b66f5] dark:text-blue-400 font-bold'
                      : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums leading-tight ${
                      isActive
                        ? 'bg-[#0b66f5] text-white'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.count.toLocaleString()}
                  </span>
                  {isActive && (
                    <motion.span
                      layoutId="bookings-orders-tab-indicator"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute left-0 right-0 bottom-0 h-[2.5px] bg-[#0b66f5] dark:bg-blue-400 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 5: Orders List */}
        <div className="space-y-4">
          {isRefreshing && bookings.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <TableSkeleton rows={5} cols={4} />
            </div>
          ) : filteredBookings.length > 0 ? (
            filteredBookings.map((booking, idx) => (
              <motion.div
                key={booking.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx, 6) * 0.025, ease: ADMIN_EASE }}
                className="group tiqsey-admin-card bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_10px_28px_-6px_rgba(11,102,245,0.11)] hover:border-blue-200/80 dark:hover:border-slate-700 transition-all font-sans"
              >
                <div className="flex flex-col lg:flex-row lg:items-center gap-4 xl:gap-5">
                  {/* Left: Activity Thumbnail */}
                  <OrderThumbnail src={booking.attractionImageUrl} alt={booking.attractionName} />

                  {/* Middle-Left: Order Identifiers, Title/Variant, Financial Metrics */}
                  <div className="flex-1 min-w-0 space-y-3">
                    {/* Top Metadata Row */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      {/* Order ID */}
                      <div className="flex items-start gap-2 sm:pr-5 sm:border-r border-slate-200/80 dark:border-slate-800 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-[#5b8def] dark:text-blue-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                            Order ID
                          </p>
                          <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1 truncate tabular-nums">
                            {booking.orderId}
                          </p>
                        </div>
                      </div>

                      {/* Customer Name */}
                      <div className="flex items-start gap-2 sm:pr-5 sm:border-r border-slate-200/80 dark:border-slate-800 min-w-0">
                        <User className="w-3.5 h-3.5 text-[#5b8def] dark:text-blue-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                            Customer Name
                          </p>
                          <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1 truncate">
                            {booking.customerName}
                          </p>
                        </div>
                      </div>

                      {/* Created At */}
                      <div className="flex items-start gap-2 min-w-0">
                        <Calendar className="w-3.5 h-3.5 text-[#5b8def] dark:text-blue-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                            Created At
                          </p>
                          <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                            {booking.createdAt || '--'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Attraction Title & Variant */}
                    <div className="min-w-0">
                      <h3 className="text-[15px] sm:text-[16px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {booking.attractionName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                        <span className="truncate">Variant: {booking.variant}</span>
                        {(booking.assignedAgentName || booking.assignedAgentEmail) && (
                          <span className="inline-flex items-center gap-1 text-[#0b66f5] dark:text-sky-400 font-semibold">
                            <User className="w-3 h-3 shrink-0" />
                            Assigned: {booking.assignedAgentName || booking.assignedAgentEmail}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Financial Row */}
                    <div className="flex flex-wrap items-center gap-x-6 sm:gap-x-8 gap-y-2 pt-0.5">
                      {/* Vendor Payable */}
                      <div className="flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-[#5b8def] dark:text-blue-400 shrink-0" />
                        <div>
                          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                            Vendor Payable
                          </p>
                          <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                            {booking.vendorPayable}
                          </p>
                        </div>
                      </div>

                      {/* Total Amount */}
                      <div className="flex items-center gap-2">
                        <Coins className="w-4 h-4 text-[#5b8def] dark:text-blue-400 shrink-0" />
                        <div>
                          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                            Total Amount
                          </p>
                          <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                            {formatRoundedAmount(booking, booking.totalPrice)}
                          </p>
                        </div>
                      </div>

                      {/* Collected/Authorized */}
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#0b66f5] dark:text-blue-400 shrink-0" />
                        <div>
                          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-none">
                            Collected/Authorized
                          </p>
                          <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                            {formatRoundedAmount(booking, booking.collectedAmount)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Middle-Right: PNR, Travelers, Date of Travel */}
                  <div className="lg:border-l border-slate-200/80 dark:border-slate-800 lg:pl-5 xl:pl-6 pt-3 lg:pt-0 border-t lg:border-t-0 shrink-0">
                    <div className="grid grid-cols-3 sm:flex sm:items-center gap-4 xl:gap-6">
                      {/* PNR */}
                      <div className="min-w-[74px]">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                          <Ticket className="w-3.5 h-3.5 text-[#5b8def] dark:text-blue-400 shrink-0" />
                          <span>PNR</span>
                        </div>
                        <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1.5 tracking-wide tabular-nums truncate">
                          {booking.bookingRef || '--'}
                        </p>
                      </div>

                      {/* Travelers */}
                      <div className="min-w-[66px]">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                          <Users className="w-3.5 h-3.5 text-[#5b8def] dark:text-blue-400 shrink-0" />
                          <span>Travelers</span>
                        </div>
                        <p className="text-[12.5px] font-bold text-[#0b66f5] dark:text-blue-400 mt-1.5 tabular-nums">
                          {booking.travelers}
                        </p>
                      </div>

                      {/* Date of Travel */}
                      <div className="min-w-[96px]">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                          <Calendar className="w-3.5 h-3.5 text-[#5b8def] dark:text-blue-400 shrink-0" />
                          <span className="whitespace-nowrap">Date of Travel</span>
                        </div>
                        <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 mt-1.5 tabular-nums whitespace-nowrap">
                          {booking.bookingDate && !isNaN(new Date(booking.bookingDate).getTime())
                            ? new Date(booking.bookingDate).toLocaleDateString('en-US', {
                                month: 'short',
                                day: '2-digit',
                                year: 'numeric',
                              })
                            : booking.bookingDate || '--'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Far-Right: Primary Actions & Inline Status */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-stretch justify-between gap-2.5 lg:w-[168px] shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                    {/* View Details Primary CTA */}
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectBooking(booking);
                        setNewTravelDate(booking.bookingDate);
                      }}
                      className="h-[38px] px-4 bg-[#0b66f5] hover:bg-[#0955cf] active:scale-[0.98] text-white text-[13px] font-semibold rounded-xl transition-all cursor-pointer shadow-[0_4px_12px_rgba(11,102,245,0.28)] flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
                    </button>

                    {/* Booking Status Badge + External Link */}
                    <div className="flex items-center gap-1.5">
                      {(() => {
                        const normStatus = normalizeBookingStatus(booking.status);
                        const statusStyle =
                          normStatus === 'pending'
                            ? 'bg-[#fff2d6] dark:bg-amber-500/15 text-[#d97706] dark:text-amber-300 border border-[#fde0a3] dark:border-amber-500/30'
                            : normStatus === 'confirmed'
                            ? 'bg-[#e5f7ec] dark:bg-emerald-500/15 text-[#15803d] dark:text-emerald-300 border border-[#bce9cd] dark:border-emerald-500/30'
                            : normStatus === 'completed'
                            ? 'bg-[#e8f3ff] dark:bg-sky-500/15 text-[#0369a1] dark:text-sky-300 border border-[#c2e0ff] dark:border-sky-500/30'
                            : normStatus === 'voucher_sent'
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30'
                            : normStatus === 'refund_processing'
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                            : normStatus === 'refunded'
                            ? 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30'
                            : normStatus === 'cancelled' || normStatus === 'rejected'
                            ? 'bg-[#feecef] dark:bg-rose-500/15 text-[#be123c] dark:text-rose-300 border border-[#fecdd3] dark:border-rose-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
                        return (
                          <span
                            className={`flex-1 min-w-0 h-[34px] px-2.5 rounded-lg text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center justify-center whitespace-nowrap truncate select-none ${statusStyle}`}
                            title={formatBookingStatusLabel(booking.status)}
                          >
                            {normStatus === 'pending' ? 'PENDING' : formatBookingStatusLabel(booking.status)}
                          </span>
                        );
                      })()}

                      <a
                        href={buildAdminUrl(`/bookings?orderId=${encodeURIComponent(booking.orderId)}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-[34px] h-[34px] shrink-0 text-slate-500 hover:text-[#0b66f5] dark:text-slate-400 dark:hover:text-blue-400 transition-colors rounded-lg hover:bg-blue-50/70 dark:hover:bg-slate-800 inline-flex items-center justify-center border border-transparent hover:border-blue-100 dark:hover:border-slate-700"
                        title="Open booking in new tab"
                      >
                        <ExternalLink className="w-4 h-4" strokeWidth={2.2} />
                      </a>
                    </div>

                    {/* Direct Booking Outlined Button */}
                    <button
                      type="button"
                      onClick={() => triggerToast(`Connecting direct API to operator for booking reference: ${booking.bookingRef}`, 'info')}
                      className="h-[36px] px-3.5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-700 dark:text-slate-200 text-[12.5px] font-semibold rounded-xl transition-colors cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Ticket className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#0b66f5] transition-colors" />
                      <span>Direct Booking</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl py-20 px-6 text-center flex flex-col items-center justify-center shadow-[0_2px_12px_-2px_rgba(15,23,42,0.04)]">
              <div className="w-14 h-14 rounded-2xl bg-[#eaf2ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center mb-4">
                <Ticket className="w-7 h-7" strokeWidth={1.8} />
              </div>
              <p className="text-slate-800 dark:text-slate-200 font-bold text-[15px]">
                {selectedOrderSystemTab === 'old_system'
                  ? 'No old system orders found'
                  : 'No matching orders found'}
              </p>
              <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm">
                Try updating your search query or clearing active filters to view all orders.
              </p>
              {(hasAnyActiveFilter || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setRegionFilter('All');
                    setDrawerRegion('All');
                    setDestinationFilter('All');
                    setDrawerDestination('All');
                    setDrawerWithoutGeo(false);
                    setAppliedWithoutGeo(false);
                    setDrawerAgent('');
                    setAppliedAgent('');
                    setDrawerStatuses([]);
                    setAppliedDrawerStatuses([]);
                    setDrawerTypes([]);
                    setAppliedDrawerTypes([]);
                    setDrawerSources([]);
                    setAppliedDrawerSources([]);
                    setDrawerReviews([]);
                    setAppliedDrawerReviews([]);
                    setDrawerCreatedAtStart('');
                    setDrawerCreatedAtEnd('');
                    setAppliedCreatedAtStart('');
                    setAppliedCreatedAtEnd('');
                    setDrawerInvoiceDueStart('');
                    setDrawerInvoiceDueEnd('');
                    setAppliedInvoiceDueStart('');
                    setAppliedInvoiceDueEnd('');
                    setDrawerTravelStart('');
                    setDrawerTravelEnd('');
                    setAppliedTravelStart('');
                    setAppliedTravelEnd('');
                  }}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0b66f5] hover:bg-[#0955cf] rounded-xl transition-colors cursor-pointer shadow-sm"
                >
                  View All Orders
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* SIDE DRAWER FILTERS */}
      <AnimatePresence>
        {showFilters && (
          <div className="fixed inset-0 z-50 overflow-hidden font-sans flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseDrawer}
              className="fixed inset-0 bg-slate-950/35 backdrop-blur-[2px]"
            />

            {/* Panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="relative w-[calc(100vw-20px)] sm:w-full max-w-[430px] bg-white dark:bg-slate-900 shadow-2xl h-full flex flex-col border-l border-slate-200/80 dark:border-slate-800"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-gradient-to-r from-[#f6f9ff] to-white dark:from-slate-900 dark:to-slate-900">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#eaf2ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Filter className="w-4 h-4" strokeWidth={2.3} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[16px] font-bold text-slate-900 dark:text-white leading-tight">
                        Filters
                      </h2>
                      {drawerSelectedCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#0b66f5] text-white text-[10.5px] font-bold tabular-nums">
                          {drawerSelectedCount} selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      Refine orders by date, region, status & source
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Close filters"
                >
                  <X className="w-4 h-4" strokeWidth={2.2} />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">

                {/* Section 1: Date Ranges */}
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/35 border border-slate-200/75 dark:border-slate-800 p-4 space-y-4">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Calendar className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" />
                    <span>Date Ranges</span>
                  </div>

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
                    <div key={field.label} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                          {field.label}
                        </label>
                        {(field.start || field.end) && (
                          <button
                            type="button"
                            onClick={() => {
                              field.setStart('');
                              field.setEnd('');
                            }}
                            className="text-[11px] font-semibold text-[#0b66f5] hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="relative">
                          <input
                            type="date"
                            aria-label={`${field.label} from`}
                            value={field.start}
                            onChange={(e) => field.setStart(e.target.value)}
                            onClick={(e) => (e.currentTarget as any).showPicker?.()}
                            className="w-full h-[38px] pl-3 pr-8 text-[12px] font-medium tabular-nums border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-700 dark:text-slate-200 transition-all cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                          />
                          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                        <span className="text-slate-400 text-xs font-medium select-none">to</span>
                        <div className="relative">
                          <input
                            type="date"
                            aria-label={`${field.label} to`}
                            value={field.end}
                            onChange={(e) => field.setEnd(e.target.value)}
                            onClick={(e) => (e.currentTarget as any).showPicker?.()}
                            className="w-full h-[38px] pl-3 pr-8 text-[12px] font-medium tabular-nums border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-700 dark:text-slate-200 transition-all cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                          />
                          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Section 2: Location & Partner */}
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/35 border border-slate-200/75 dark:border-slate-800 p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <MapPin className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" />
                      <span>Location & Partner</span>
                    </div>
                    {(drawerRegion !== 'All' || drawerDestination !== 'All' || drawerWithoutGeo || drawerAgent) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerRegion('All');
                          setDrawerDestination('All');
                          setDrawerWithoutGeo(false);
                          setDrawerAgent('');
                        }}
                        className="text-[11px] font-semibold text-[#0b66f5] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Region Filter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="bookings-region-filter"
                        className="block text-[12px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Region
                      </label>
                      {drawerRegion !== 'All' && (
                        <button
                          type="button"
                          onClick={() => setDrawerRegion('All')}
                          className="text-[11px] font-semibold text-[#0b66f5] hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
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
                              !syncedCatalog.doesDestinationMatchRegion(drawerDestination, nextRegion)
                            ) {
                              setDrawerDestination('All');
                            }
                          }
                        }}
                        className="w-full h-[38px] pl-3 pr-9 text-[12.5px] font-medium border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-700 dark:text-slate-200 appearance-none cursor-pointer transition-all"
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
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Destination Filter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="bookings-destination-filter"
                        className="block text-[12px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Destination
                      </label>
                      {drawerDestination !== 'All' && (
                        <button
                          type="button"
                          onClick={() => setDrawerDestination('All')}
                          className="text-[11px] font-semibold text-[#0b66f5] hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <select
                        id="bookings-destination-filter"
                        value={drawerDestination}
                        onChange={(e) => {
                          const nextDest = e.target.value;
                          setDrawerDestination(nextDest);
                          if (nextDest !== 'All') setDrawerWithoutGeo(false);
                        }}
                        className="w-full h-[38px] pl-3 pr-9 text-[12.5px] font-medium border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-700 dark:text-slate-200 appearance-none cursor-pointer transition-all"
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
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* GEO Toggle */}
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                      GEO Coverage
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !drawerWithoutGeo;
                        setDrawerWithoutGeo(next);
                        if (next) {
                          setDrawerRegion('All');
                          setDrawerDestination('All');
                        }
                      }}
                      className={`px-3 py-1.5 text-[11.5px] font-semibold rounded-xl border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                        drawerWithoutGeo
                          ? 'border-[#0b66f5] bg-[#eaf2ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-[#0b66f5]/60 hover:text-[#0b66f5]'
                      }`}
                    >
                      {drawerWithoutGeo && <Check className="w-3 h-3" strokeWidth={2.8} />}
                      <span>Without GEO</span>
                    </button>
                  </div>

                  {/* Agents */}
                  <div className="space-y-1.5">
                    <label className="block text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                      Agent / Vendor
                    </label>
                    <div className="relative">
                      <select
                        value={drawerAgent}
                        onChange={(e) => setDrawerAgent(e.target.value)}
                        className="w-full h-[38px] pl-3 pr-9 text-[12.5px] font-medium border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-700 dark:text-slate-200 appearance-none cursor-pointer transition-all"
                      >
                        <option value="">All Agents & Vendors</option>
                        {agents.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Section 3: Order Status */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" />
                      <span>Order Status</span>
                    </div>
                    {drawerStatuses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDrawerStatuses([])}
                        className="text-[11px] font-semibold text-[#0b66f5] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Confirmed', dot: 'bg-emerald-500' },
                      { label: 'Confirmation Pending', dot: 'bg-amber-500' },
                      { label: 'Completed', dot: 'bg-sky-500' },
                      { label: 'Cancelled', dot: 'bg-rose-500' },
                      { label: 'Rejected', dot: 'bg-slate-400' },
                      { label: 'Payment Due', dot: 'bg-orange-500' },
                      { label: 'Partial Paid', dot: 'bg-indigo-500' },
                      { label: 'Cart Abandoned', dot: 'bg-slate-400' },
                      { label: 'Will Be Cart Abandoned', dot: 'bg-slate-300' },
                    ].map(({ label, dot }) => {
                      const active = drawerStatuses.includes(label);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleArrayItem(drawerStatuses, setDrawerStatuses, label)}
                          className={`px-3 py-1.5 text-[11.5px] font-semibold border rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                            active
                              ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300 shadow-[0_1px_3px_rgba(11,102,245,0.14)]'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-[#0b66f5]/50 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
                          <span>{label}</span>
                          {active && <Check className="w-3 h-3 ml-0.5 shrink-0" strokeWidth={2.8} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 4: Order Types, Sources & Reviews */}
                <div className="space-y-4 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {/* Types */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Tag className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" />
                      <span>Types</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['Owned', 'Resold via Partner', 'Resold via Us'].map((t) => {
                        const active = drawerTypes.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleArrayItem(drawerTypes, setDrawerTypes, t)}
                            className={`px-3 py-1.5 text-[11.5px] font-semibold border rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-[#0b66f5]/50 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>{t}</span>
                            {active && <Check className="w-3 h-3 shrink-0" strokeWidth={2.8} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sources */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Ticket className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" />
                      <span>Booking Sources</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['Direct Booking', 'Quotation Booking', 'Offline Booking', 'Custom Booking', 'Pay At Venue Booking', 'Agent Booking'].map((t) => {
                        const active = drawerSources.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleArrayItem(drawerSources, setDrawerSources, t)}
                            className={`px-3 py-1.5 text-[11.5px] font-semibold border rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-[#0b66f5]/50 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>{t}</span>
                            {active && <Check className="w-3 h-3 shrink-0" strokeWidth={2.8} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reviews */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Sparkles className="w-3.5 h-3.5 text-[#0b66f5] dark:text-blue-400" />
                      <span>Customer Reviews</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['With Review', 'Without Review'].map((t) => {
                        const active = drawerReviews.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleArrayItem(drawerReviews, setDrawerReviews, t)}
                            className={`px-3 py-1.5 text-[11.5px] font-semibold border rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-[#0b66f5]/50 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>{t}</span>
                            {active && <Check className="w-3 h-3 shrink-0" strokeWidth={2.8} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

              </div>

              {/* Footer Actions */}
              <div className="px-5 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 mt-auto">
                <button
                  type="button"
                  onClick={() => {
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
                  }}
                  className="h-[42px] px-4 text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Clear All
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
                  className="flex-1 sm:flex-none h-[42px] px-6 text-[13px] font-semibold text-white bg-[#0b66f5] hover:bg-[#0955cf] active:scale-[0.98] rounded-xl transition-all shadow-[0_4px_12px_rgba(11,102,245,0.28)] cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <span>Apply Filters</span>
                  {drawerSelectedCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[11px] font-bold tabular-nums leading-none">
                      {drawerSelectedCount}
                    </span>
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
