import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Copy,
  Check,
  Users,
  Calendar,
  HelpCircle,
  CheckCircle2,
  Clock,
  MoreVertical,
  MapPin,
  Plus,
  Flame,
  EyeOff,
  Eye,
  Lock,
  Unlock,
  History,
  Download,
  Mail,
  Ticket,
  Trash2,
  X,
  ChevronsUpDown,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import { AdminModalShell, AdminPageSkeleton, AdminErrorState } from '../components/AdminMotion';
import { normalizeOrderId, normalizePnr } from '../utils/bookingReferences';
import { fetchJsonSafely } from '../../utils/safeFetch';
import { downloadTicketVoucher } from '../../utils/ticketDownloader';
import ManageAllotmentModal, {
  AllotmentProgressRing,
  readLocalVouchers,
  writeLocalVouchers,
  type AllottedVoucher,
} from '../components/ManageAllotmentModal';

type ViewMode = 'day' | 'deadline' | 'event';

interface FreezingLogEntry {
  id: string;
  action: 'frozen' | 'unfrozen' | 'hidden' | 'shown';
  scope: string;
  actor: string;
  timestamp: string;
}

interface AllotmentEventItem {
  id: string;
  dayNumber: number;
  category: 'ACTIVITY' | 'TRANSFER' | 'TICKET';
  title: string;
  subtitle?: string;
  date: string;
  startsAt: string;
  duration: string;
  travellersLabel: string;
  version: string;
  deadline?: string;
  isPrimary?: boolean;
  isCompleted: boolean;
  isFrozen: boolean;
  isHiddenFromCustomer: boolean;
  reportingPoint?: string;
  customerNotes?: string;
}

interface BookingSummary {
  id: string;
  orderId: string;
  order_number?: string;
  pnr_number?: string;
  bookingRef: string;
  attractionName: string;
  variant: string;
  city?: string;
  bookingDate: string;
  timeslot?: string;
  travelers: number;
  children?: number;
  totalPrice: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  vendorName?: string;
  paymentCurrency?: string;
  paymentPrice?: number;
  passengers: Array<{ name?: string; firstName?: string; lastName?: string; type?: string }>;
  vouchers?: AllottedVoucher[];
  status: string;
}

interface PersistedAllotmentMeta {
  eventsFrozen: boolean;
  hiddenFromCustomer: boolean;
  freezingLogs: FreezingLogEntry[];
  customEvents: AllotmentEventItem[];
  eventOverrides: Record<
    string,
    {
      isCompleted?: boolean;
      isFrozen?: boolean;
      isHiddenFromCustomer?: boolean;
      reportingPoint?: string;
      customerNotes?: string;
    }
  >;
}

const ALLOTMENT_META_KEY = 'tiqsey_allotment_meta_v1';

function readAllotmentMeta(bookingId: string): PersistedAllotmentMeta | null {
  try {
    const raw = window.localStorage.getItem(ALLOTMENT_META_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, PersistedAllotmentMeta>;
    return map[bookingId] || null;
  } catch {
    return null;
  }
}

function writeAllotmentMeta(bookingId: string, meta: PersistedAllotmentMeta): void {
  try {
    const raw = window.localStorage.getItem(ALLOTMENT_META_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, PersistedAllotmentMeta>) : {};
    map[bookingId] = meta;
    window.localStorage.setItem(ALLOTMENT_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function formatReadableDate(raw?: string): string {
  if (!raw) return 'Date TBD';
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return raw;
  return new Date(parsed).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDayWithWeekday(raw?: string, time?: string): string {
  if (!raw) return 'Date TBD';
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return `${raw}${time ? ` at ${time}` : ''}`;
  const datePart = new Date(parsed).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${datePart}${time ? ` at ${time}` : ''}`;
}

function getTravellerBreakdown(total: number, childCount?: number): { adults: number; children: number; labelLong: string; labelShort: string } {
  const safeTotal = Math.max(1, total || 1);
  const children = Math.max(0, Math.min(safeTotal - 1, childCount || 0));
  const adults = safeTotal - children;
  if (children > 0) {
    return {
      adults,
      children,
      labelLong: `${adults} Adult${adults === 1 ? '' : 's'}, ${children} Child${children === 1 ? '' : 'ren'}`,
      labelShort: `${adults} Adult & ${children} Child`,
    };
  }
  return {
    adults,
    children: 0,
    labelLong: `${adults} Adult${adults === 1 ? '' : 's'}`,
    labelShort: `${adults} Adult${adults === 1 ? '' : 's'}`,
  };
}

function mapRawBooking(raw: any): BookingSummary {
  const guest = raw?.guestInfo && typeof raw.guestInfo === 'object' ? raw.guestInfo : {};
  const paxRaw = raw?.passengers ?? raw?.passengers_json ?? guest?.passengers;
  let passengers: BookingSummary['passengers'] = [];
  try {
    const parsed = typeof paxRaw === 'string' ? JSON.parse(paxRaw) : paxRaw;
    if (Array.isArray(parsed)) passengers = parsed;
  } catch {
    // Ignore
  }
  const vouchersRaw = raw?.vouchers ?? raw?.vouchers_json;
  let vouchers: AllottedVoucher[] | undefined;
  try {
    const parsed = typeof vouchersRaw === 'string' ? JSON.parse(vouchersRaw) : vouchersRaw;
    if (Array.isArray(parsed)) vouchers = parsed;
  } catch {
    // Ignore
  }

  return {
    id: String(raw?.id || raw?.orderId || raw?.order_number || ''),
    orderId: String(raw?.orderId || raw?.order_number || raw?.bookingRef || raw?.id || ''),
    order_number: raw?.order_number ? String(raw.order_number) : undefined,
    pnr_number: raw?.pnr_number ? String(raw.pnr_number) : undefined,
    bookingRef: String(raw?.bookingRef || raw?.pnr_number || raw?.orderId || ''),
    attractionName: String(raw?.attractionName || raw?.attraction_name || raw?.title || 'Activity Experience'),
    variant: String(raw?.variant || raw?.optionName || 'Standard Admission'),
    city: raw?.city ? String(raw.city) : undefined,
    bookingDate: String(raw?.bookingDate || raw?.booking_date || ''),
    timeslot: raw?.timeslot ? String(raw.timeslot) : '12:00 PM',
    travelers: Number(raw?.travelers ?? raw?.ticketsCount ?? raw?.tickets_count ?? (passengers.length || 1)) || 1,
    children: Number(raw?.children ?? raw?.childCount ?? raw?.child_count ?? 0) || 0,
    totalPrice: Number(raw?.totalPrice ?? raw?.total_price ?? 0) || 0,
    customerName: String(raw?.customerName || raw?.guest_name || guest?.name || 'Guest Customer'),
    customerEmail: String(raw?.customerEmail || raw?.guest_email || guest?.email || ''),
    customerPhone: String(raw?.customerPhone || raw?.guest_phone || guest?.phone || ''),
    vendorName: raw?.vendorName || raw?.vendor_name ? String(raw.vendorName || raw.vendor_name) : undefined,
    paymentCurrency: raw?.paymentCurrency || raw?.payment_currency || undefined,
    paymentPrice: raw?.paymentPrice ?? raw?.payment_price ?? undefined,
    passengers,
    vouchers,
    status: String(raw?.status || 'confirmed').toLowerCase(),
  };
}

export default function ManageAllotmentPage() {
  const { orderId: routeOrderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useAdminToast();

  const [booking, setBooking] = useState<BookingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Allotment state
  const [vouchers, setVouchers] = useState<AllottedVoucher[]>([]);
  const [eventsFrozen, setEventsFrozen] = useState(false);
  const [hiddenFromCustomer, setHiddenFromCustomer] = useState(false);
  const [freezingLogs, setFreezingLogs] = useState<FreezingLogEntry[]>([]);
  const [customEvents, setCustomEvents] = useState<AllotmentEventItem[]>([]);
  const [eventOverrides, setEventOverrides] = useState<PersistedAllotmentMeta['eventOverrides']>({});

  // UI state
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [collapsedDays, setCollapsedDays] = useState<Record<number, boolean>>({});
  const [expandedEventVouchers, setExpandedEventVouchers] = useState<Record<string, boolean>>({});
  const [openMenuEventId, setOpenMenuEventId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // Inline editors / modals
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [showFreezingLogsModal, setShowFreezingLogsModal] = useState(false);
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [activeNoteEditor, setActiveNoteEditor] = useState<{
    eventId: string;
    field: 'reportingPoint' | 'customerNotes';
    value: string;
  } | null>(null);

  // Add event form
  const [newEventDay, setNewEventDay] = useState(1);
  const [newEventCategory, setNewEventCategory] = useState<'ACTIVITY' | 'TRANSFER' | 'TICKET'>('ACTIVITY');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventTime, setNewEventTime] = useState('12:00 PM');
  const [newEventDuration, setNewEventDuration] = useState('2 Hours');

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuEventId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadBooking = async () => {
    setLoading(true);
    setError(null);
    const decoded = decodeURIComponent(routeOrderId || '').trim();
    try {
      let rows: any[] = [];
      const res = await fetchJsonSafely<any>('/api/bookings', {
        method: 'GET',
        credentials: 'include',
      });
      if (res.ok && res.data) {
        if (Array.isArray(res.data)) rows = res.data;
        else if (Array.isArray(res.data.bookings)) rows = res.data.bookings;
        else if (Array.isArray(res.data.data)) rows = res.data.data;
      }

      if (rows.length === 0) {
        for (const key of ['tiqsey_admin_bookings', 'tiqsey_bookings', 'bookings']) {
          try {
            const raw = window.localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed) && parsed.length > 0) {
                rows = parsed;
                break;
              }
            }
          } catch {
            // Ignore
          }
        }
      }

      const mapped = rows.map(mapRawBooking);
      const found = mapped.find((b) => {
        const normOrder = normalizeOrderId(b.order_number || b.orderId, b.id).toLowerCase();
        const normPnr = normalizePnr(b.pnr_number || b.bookingRef, b.id).toLowerCase();
        const needle = decoded.toLowerCase();
        return (
          b.id.toLowerCase() === needle ||
          b.orderId.toLowerCase() === needle ||
          (b.order_number || '').toLowerCase() === needle ||
          b.bookingRef.toLowerCase() === needle ||
          normOrder === needle ||
          normPnr === needle
        );
      });

      if (!found) {
        setError(`Booking "${decoded}" could not be found.`);
        setBooking(null);
        return;
      }

      setBooking(found);
      setNewEventDate(found.bookingDate || '');
      const initialVouchers =
        Array.isArray(found.vouchers) && found.vouchers.length > 0
          ? found.vouchers
          : readLocalVouchers(found.id);
      setVouchers(initialVouchers);

      const savedMeta = readAllotmentMeta(found.id);
      if (savedMeta) {
        setEventsFrozen(Boolean(savedMeta.eventsFrozen));
        setHiddenFromCustomer(Boolean(savedMeta.hiddenFromCustomer));
        setFreezingLogs(Array.isArray(savedMeta.freezingLogs) ? savedMeta.freezingLogs : []);
        setCustomEvents(Array.isArray(savedMeta.customEvents) ? savedMeta.customEvents : []);
        setEventOverrides(savedMeta.eventOverrides || {});
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load booking allotment details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooking();
  }, [routeOrderId]);

  const persistMeta = (
    next: Partial<PersistedAllotmentMeta>
  ) => {
    if (!booking) return;
    const merged: PersistedAllotmentMeta = {
      eventsFrozen: next.eventsFrozen ?? eventsFrozen,
      hiddenFromCustomer: next.hiddenFromCustomer ?? hiddenFromCustomer,
      freezingLogs: next.freezingLogs ?? freezingLogs,
      customEvents: next.customEvents ?? customEvents,
      eventOverrides: next.eventOverrides ?? eventOverrides,
    };
    writeAllotmentMeta(booking.id, merged);
  };

  const displayOrderId = booking
    ? normalizeOrderId(booking.order_number || booking.orderId, booking.id)
    : routeOrderId || '';
  const displayPnr = booking
    ? normalizePnr(booking.pnr_number || booking.bookingRef, booking.id)
    : '';
  const travellers = useMemo(
    () => getTravellerBreakdown(booking?.travelers || 1, booking?.children),
    [booking?.travelers, booking?.children]
  );

  // Build unified event list (primary booking activity + any custom added events)
  const allEvents = useMemo<AllotmentEventItem[]>(() => {
    if (!booking) return [];
    const primaryId = `primary-${booking.id}`;
    const primaryOverride = eventOverrides[primaryId] || {};
    const hasUploadedVoucher = vouchers.length > 0;
    const primaryEvent: AllotmentEventItem = {
      id: primaryId,
      dayNumber: 1,
      category: 'ACTIVITY',
      title: booking.attractionName,
      subtitle: [booking.variant, booking.city].filter(Boolean).join(' · '),
      date: booking.bookingDate,
      startsAt: booking.timeslot || '12:00 PM',
      duration: '2 Hours',
      travellersLabel: travellers.labelShort,
      version: vouchers.length > 0 ? `v${vouchers.length}` : '-',
      deadline: booking.bookingDate,
      isPrimary: true,
      isCompleted: primaryOverride.isCompleted ?? hasUploadedVoucher,
      isFrozen: primaryOverride.isFrozen ?? eventsFrozen,
      isHiddenFromCustomer: primaryOverride.isHiddenFromCustomer ?? hiddenFromCustomer,
      reportingPoint: primaryOverride.reportingPoint,
      customerNotes: primaryOverride.customerNotes,
    };

    const extras = customEvents.map((ev) => {
      const ov = eventOverrides[ev.id] || {};
      return {
        ...ev,
        isCompleted: ov.isCompleted ?? ev.isCompleted,
        isFrozen: ov.isFrozen ?? eventsFrozen,
        isHiddenFromCustomer: ov.isHiddenFromCustomer ?? hiddenFromCustomer,
        reportingPoint: ov.reportingPoint ?? ev.reportingPoint,
        customerNotes: ov.customerNotes ?? ev.customerNotes,
      };
    });

    return [primaryEvent, ...extras];
  }, [booking, vouchers.length, eventOverrides, eventsFrozen, hiddenFromCustomer, customEvents, travellers.labelShort]);

  const eventsByDay = useMemo(() => {
    const map = new Map<number, AllotmentEventItem[]>();
    for (const ev of allEvents) {
      const existing = map.get(ev.dayNumber) || [];
      existing.push(ev);
      map.set(ev.dayNumber, existing);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [allEvents]);

  // Metrics for the two circular progress rings
  const totalEventsCount = Math.max(1, allEvents.length);
  const uploadedEventsCount = allEvents.filter((ev) =>
    ev.isPrimary ? vouchers.length > 0 : ev.isCompleted
  ).length;
  const completedEventsCount = allEvents.filter((ev) => ev.isCompleted).length;
  const uploadPct = Math.round((uploadedEventsCount / totalEventsCount) * 100);
  const completedPct = Math.round((completedEventsCount / totalEventsCount) * 100);
  const pendingUploadCount = Math.max(0, allEvents.length - uploadedEventsCount);
  const pendingCompletedCount = Math.max(0, allEvents.length - completedEventsCount);

  const actorName = user?.name || user?.email || 'Admin';

  const handleCopy = async (value: string, key: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      notify('success', `${label} copied to clipboard.`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      notify('error', `Could not copy ${label.toLowerCase()}.`);
    }
  };

  const handleToggleFreezeAll = () => {
    const nextFrozen = !eventsFrozen;
    const entry: FreezingLogEntry = {
      id: `log-${Date.now()}`,
      action: nextFrozen ? 'frozen' : 'unfrozen',
      scope: 'All itinerary events',
      actor: actorName,
      timestamp: new Date().toISOString(),
    };
    const nextLogs = [entry, ...freezingLogs];
    // Reset individual overrides so global freeze takes clean effect
    const nextOverrides = { ...eventOverrides };
    for (const ev of allEvents) {
      if (nextOverrides[ev.id]) {
        nextOverrides[ev.id] = { ...nextOverrides[ev.id], isFrozen: undefined };
      }
    }
    setEventsFrozen(nextFrozen);
    setFreezingLogs(nextLogs);
    setEventOverrides(nextOverrides);
    persistMeta({ eventsFrozen: nextFrozen, freezingLogs: nextLogs, eventOverrides: nextOverrides });
    notify(
      nextFrozen ? 'info' : 'success',
      nextFrozen ? 'All events are now frozen (non-editable).' : 'Events unfrozen and ready to edit.'
    );
  };

  const handleToggleHideAll = () => {
    const nextHidden = !hiddenFromCustomer;
    const entry: FreezingLogEntry = {
      id: `log-${Date.now()}`,
      action: nextHidden ? 'hidden' : 'shown',
      scope: 'All events visibility',
      actor: actorName,
      timestamp: new Date().toISOString(),
    };
    const nextLogs = [entry, ...freezingLogs];
    setHiddenFromCustomer(nextHidden);
    setFreezingLogs(nextLogs);
    persistMeta({ hiddenFromCustomer: nextHidden, freezingLogs: nextLogs });
    notify(
      'info',
      nextHidden ? 'Events hidden from customer portal.' : 'Completed events are now visible to customer.'
    );
  };

  const handleUpdateEventOverride = (
    eventId: string,
    patch: Partial<PersistedAllotmentMeta['eventOverrides'][string]>,
    logAction?: FreezingLogEntry
  ) => {
    const nextOverrides = {
      ...eventOverrides,
      [eventId]: {
        ...(eventOverrides[eventId] || {}),
        ...patch,
      },
    };
    const nextLogs = logAction ? [logAction, ...freezingLogs] : freezingLogs;
    setEventOverrides(nextOverrides);
    if (logAction) setFreezingLogs(nextLogs);
    persistMeta({ eventOverrides: nextOverrides, freezingLogs: nextLogs });
  };

  const handleSaveVouchers = async (nextVouchers: AllottedVoucher[]) => {
    if (!booking) return;
    setVouchers(nextVouchers);
    writeLocalVouchers(booking.id, nextVouchers);

    // Sync primary event completion when vouchers exist
    const primaryId = `primary-${booking.id}`;
    const nextOverrides = {
      ...eventOverrides,
      [primaryId]: {
        ...(eventOverrides[primaryId] || {}),
        isCompleted: nextVouchers.length > 0,
      },
    };
    setEventOverrides(nextOverrides);
    persistMeta({ eventOverrides: nextOverrides });

    try {
      await fetchJsonSafely(`/api/bookings/${encodeURIComponent(booking.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vouchers: nextVouchers }),
      });
    } catch {
      // Local fallback already persisted
    }

    notify(
      'success',
      nextVouchers.length > 0
        ? `Saved ${nextVouchers.length} allotted voucher${nextVouchers.length === 1 ? '' : 's'}.`
        : 'Allotment cleared.'
    );
  };

  const handleSaveInlineNote = () => {
    if (!activeNoteEditor) return;
    handleUpdateEventOverride(activeNoteEditor.eventId, {
      [activeNoteEditor.field]: activeNoteEditor.value.trim(),
    });
    notify(
      'success',
      activeNoteEditor.field === 'reportingPoint'
        ? 'Reporting point updated.'
        : 'Customer notes updated.'
    );
    setActiveNoteEditor(null);
  };

  const handleAddCustomEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newEventTitle.trim();
    if (!title) return;
    const item: AllotmentEventItem = {
      id: `evt-${Date.now()}`,
      dayNumber: Math.max(1, Number(newEventDay) || 1),
      category: newEventCategory,
      title,
      date: newEventDate || booking?.bookingDate || '',
      startsAt: newEventTime.trim() || '12:00 PM',
      duration: newEventDuration.trim() || '2 Hours',
      travellersLabel: travellers.labelShort,
      version: '-',
      deadline: newEventDate || booking?.bookingDate || '',
      isCompleted: false,
      isFrozen: false,
      isHiddenFromCustomer: false,
    };
    const nextCustom = [...customEvents, item];
    setCustomEvents(nextCustom);
    persistMeta({ customEvents: nextCustom });
    setNewEventTitle('');
    setShowAddEventModal(false);
    notify('success', `Added "${title}" to Day ${item.dayNumber}.`);
  };

  const handleRemoveCustomEvent = (eventId: string) => {
    const nextCustom = customEvents.filter((ev) => ev.id !== eventId);
    setCustomEvents(nextCustom);
    persistMeta({ customEvents: nextCustom });
    notify('info', 'Event removed from allotment.');
  };

  const handleDownloadPdf = async () => {
    if (!booking) return;
    try {
      await downloadTicketVoucher({
        bookingId: booking.id,
        bookingRef: displayPnr,
        order_number: displayOrderId,
        pnr_number: displayPnr,
        attractionName: booking.attractionName,
        city: booking.city || 'Tiqsey Experience',
        bookingDate: booking.bookingDate || 'TBD',
        timeSlot: booking.timeslot || '12:00 PM',
        passengerName: booking.customerName,
        ticketsCount: booking.travelers || 1,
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
            const parts = (p.name || 'Passenger').split(' ');
            return {
              firstName: p.firstName || parts[0] || 'Passenger',
              lastName: p.lastName || parts.slice(1).join(' ') || 'User',
              type: p.type || 'Adult',
            };
          }) || [],
      });
      notify('success', `Downloaded PDF voucher for ${displayPnr}.`);
    } catch {
      notify('error', 'Failed to download PDF voucher.');
    }
  };

  const handleSendVoucherEmail = async () => {
    if (!booking || isSendingEmail) return;
    setIsSendingEmail(true);
    try {
      const res = await fetchJsonSafely<{ success?: boolean; error?: string }>(
        `/api/bookings/${encodeURIComponent(booking.id)}/send-voucher`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipientEmail: booking.customerEmail }),
        }
      );
      if (res.ok && res.data?.success) {
        notify('success', `Voucher email sent to ${booking.customerEmail}.`);
      } else {
        notify('info', res.data?.error || 'Voucher email logged.');
      }
    } catch {
      notify('error', 'Unable to send voucher email right now.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const allDaysCollapsed =
    eventsByDay.length > 0 && eventsByDay.every(([day]) => Boolean(collapsedDays[day]));

  const toggleAllDays = () => {
    if (allDaysCollapsed) {
      setCollapsedDays({});
    } else {
      const next: Record<number, boolean> = {};
      eventsByDay.forEach(([day]) => {
        next[day] = true;
      });
      setCollapsedDays(next);
    }
  };

  if (loading) {
    return <AdminPageSkeleton variant="detail" />;
  }

  if (error || !booking) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/bookings')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Orders
        </button>
        <AdminErrorState
          title="Unable to open Manage Allotment"
          message={error || 'The requested booking could not be located.'}
          onRetry={loadBooking}
        />
      </div>
    );
  }

  const backToOrderUrl = `/bookings?orderId=${encodeURIComponent(displayOrderId)}`;

  const renderEventCard = (ev: AllotmentEventItem) => {
    const isExpanded = Boolean(expandedEventVouchers[ev.id]);
    const evVoucherCount = ev.isPrimary ? vouchers.length : ev.isCompleted ? 1 : 0;
    const isUploaded = ev.isPrimary ? vouchers.length > 0 : ev.isCompleted;
    const isMenuOpen = openMenuEventId === ev.id;
    const isEditable = !eventsFrozen && !ev.isFrozen;

    return (
      <div
        key={ev.id}
        className="relative bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md overflow-visible"
      >
        {/* Subtle left accent bar matching reference */}
        <div
          className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-r ${
            ev.isCompleted ? 'bg-slate-300 dark:bg-slate-700' : 'bg-amber-400'
          }`}
        />

        <div className="pl-5 pr-4 py-3.5 space-y-2">
          {/* Row 1: Badges & Status */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center flex-wrap gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-300 font-bold text-[10px] uppercase tracking-wide">
                <Ticket className="w-3 h-3" />
                {ev.category}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[10px]">
                Day {String(ev.dayNumber).padStart(2, '0')}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium text-[10px]">
                Version {ev.version}
              </span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {formatReadableDate(ev.date)}
              </span>
              {ev.isFrozen && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                  <Lock className="w-2.5 h-2.5" />
                  Frozen
                </span>
              )}
              {ev.isHiddenFromCustomer && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-semibold">
                  <EyeOff className="w-2.5 h-2.5" />
                  Hidden
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-center">
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  isUploaded ? 'text-[#00b074]' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {isUploaded ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                {isUploaded ? 'Vouchers Uploaded' : 'Upload Pending'}
              </span>

              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${
                  ev.isCompleted
                    ? 'border-[#00b074]/50 bg-emerald-50/70 dark:bg-emerald-950/30 text-[#009965] dark:text-emerald-400'
                    : 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                }`}
              >
                {ev.isCompleted ? 'COMPLETED' : 'PENDING'}
              </span>

              <div className="relative" ref={isMenuOpen ? menuContainerRef : undefined}>
                <button
                  type="button"
                  aria-label="Event actions"
                  onClick={() => setOpenMenuEventId(isMenuOpen ? null : ev.id)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {isMenuOpen && (
                  <div className="absolute right-0 mt-1 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-30 text-xs">
                    {ev.isPrimary && (
                      <button
                        type="button"
                        disabled={!isEditable}
                        onClick={() => {
                          setOpenMenuEventId(null);
                          setShowVoucherModal(true);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#0b66f5]" />
                        Allot / Upload Vouchers
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!isEditable}
                      onClick={() => {
                        setOpenMenuEventId(null);
                        handleUpdateEventOverride(ev.id, { isCompleted: !ev.isCompleted });
                        notify(
                          'success',
                          !ev.isCompleted ? 'Event marked as Completed.' : 'Event marked as Pending.'
                        );
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#00b074]" />
                      {ev.isCompleted ? 'Mark as Pending' : 'Mark as Completed'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuEventId(null);
                        const nextEvFrozen = !ev.isFrozen;
                        handleUpdateEventOverride(
                          ev.id,
                          { isFrozen: nextEvFrozen },
                          {
                            id: `log-${Date.now()}`,
                            action: nextEvFrozen ? 'frozen' : 'unfrozen',
                            scope: ev.title,
                            actor: actorName,
                            timestamp: new Date().toISOString(),
                          }
                        );
                        notify('info', nextEvFrozen ? 'Event frozen.' : 'Event unfrozen.');
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {ev.isFrozen ? (
                        <Unlock className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      {ev.isFrozen ? 'Unfreeze Event' : 'Freeze Event'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuEventId(null);
                        handleUpdateEventOverride(ev.id, {
                          isHiddenFromCustomer: !ev.isHiddenFromCustomer,
                        });
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {ev.isHiddenFromCustomer ? (
                        <Eye className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      {ev.isHiddenFromCustomer ? 'Show to Customer' : 'Hide from Customer'}
                    </button>
                    {ev.isPrimary && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuEventId(null);
                            handleDownloadPdf();
                          }}
                          className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-500" />
                          Download PDF Voucher
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuEventId(null);
                            handleSendVoucherEmail();
                          }}
                          className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5 text-slate-500" />
                          Email Voucher to Guest
                        </button>
                      </>
                    )}
                    {!ev.isPrimary && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          disabled={!isEditable}
                          onClick={() => {
                            setOpenMenuEventId(null);
                            handleRemoveCustomEvent(ev.id);
                          }}
                          className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove Event
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Title */}
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
              {ev.title}
            </h4>
            {ev.subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{ev.subtitle}</p>
            )}
          </div>

          {/* Row 3: Timing / Travellers & Right Orange Action Links */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-1 text-[11px]">
            <div className="space-y-1 text-slate-500 dark:text-slate-400">
              <p>
                Starts At: <span className="font-semibold text-slate-800 dark:text-slate-200">{ev.startsAt}</span>
                <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
                Duration: <span className="font-semibold text-slate-800 dark:text-slate-200">{ev.duration}</span>
              </p>
              <p>
                Travellers: <span className="font-semibold text-slate-800 dark:text-slate-200">{ev.travellersLabel}</span>
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-1">
              <button
                type="button"
                disabled={!isEditable}
                onClick={() =>
                  setActiveNoteEditor({
                    eventId: ev.id,
                    field: 'reportingPoint',
                    value: ev.reportingPoint || '',
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              >
                <MapPin className="w-3 h-3" />
                {ev.reportingPoint ? 'Edit Reporting Point' : 'Add Reporting Point'}
              </button>
              <button
                type="button"
                disabled={!isEditable}
                onClick={() =>
                  setActiveNoteEditor({
                    eventId: ev.id,
                    field: 'customerNotes',
                    value: ev.customerNotes || '',
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3 h-3" />
                {ev.customerNotes ? 'Edit Customer Notes' : 'Add Customer Notes'}
              </button>
            </div>
          </div>

          {/* Saved Reporting Point / Customer Notes */}
          {(ev.reportingPoint || ev.customerNotes) && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {ev.reportingPoint && (
                <div className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">Reporting Point: </span>
                  <span className="text-slate-700 dark:text-slate-200">{ev.reportingPoint}</span>
                </div>
              )}
              {ev.customerNotes && (
                <div className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">Customer Notes: </span>
                  <span className="text-slate-700 dark:text-slate-200">{ev.customerNotes}</span>
                </div>
              )}
            </div>
          )}

          {/* Inline Editor for Reporting Point / Customer Notes */}
          {activeNoteEditor && activeNoteEditor.eventId === ev.id && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {activeNoteEditor.field === 'reportingPoint' ? 'Reporting Point / Meeting Address' : 'Customer Visible Notes'}
              </label>
              <textarea
                rows={2}
                value={activeNoteEditor.value}
                onChange={(e) =>
                  setActiveNoteEditor({ ...activeNoteEditor, value: e.target.value })
                }
                placeholder={
                  activeNoteEditor.field === 'reportingPoint'
                    ? 'e.g. Main entrance desk, Gate B — arrive 15 mins early'
                    : 'e.g. Bring valid photo ID and show digital QR voucher'
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNoteEditor(null)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveInlineNote}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0b66f5] hover:bg-[#0955cf] text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Strip: Voucher Uploaded Count & View All Toggle */}
        <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 dark:text-slate-400">
            {evVoucherCount === 0
              ? 'No vouchers uploaded yet'
              : `${evVoucherCount} Voucher${evVoucherCount === 1 ? '' : 's'} Uploaded`}
          </span>

          <div className="flex items-center gap-3">
            {ev.isPrimary && isEditable && (
              <button
                type="button"
                onClick={() => setShowVoucherModal(true)}
                className="text-[11px] font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer"
              >
                {vouchers.length > 0 ? 'Manage Vouchers' : '+ Upload Voucher'}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setExpandedEventVouchers((prev) => ({ ...prev, [ev.id]: !prev[ev.id] }))
              }
              className="inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
            >
              View All
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Expanded Vouchers List */}
        {isExpanded && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            {ev.isPrimary && vouchers.length > 0 ? (
              vouchers.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{v.code}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {v.type}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Assigned to: <span className="font-semibold text-slate-700 dark:text-slate-200">{v.assignedTo}</span>
                      {v.supplierRef ? ` · Ref: ${v.supplierRef}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(v.code, v.id, 'Voucher code')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer self-start sm:self-center shrink-0"
                  >
                    {copiedKey === v.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    Copy
                  </button>
                </div>
              ))
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {ev.isPrimary
                    ? 'No voucher codes have been uploaded yet for this booking.'
                    : 'Custom event status can be toggled from the menu above.'}
                </span>
                {ev.isPrimary && isEditable && (
                  <button
                    type="button"
                    onClick={() => setShowVoucherModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    Allot Voucher
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-5 pb-10">
      {/* Breadcrumb Trail */}
      <nav aria-label="Allotment breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
        <Link to="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Home
        </Link>
        <ChevronRight className="w-3 h-3 text-slate-400" />
        <Link to="/bookings" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Orders
        </Link>
        <ChevronRight className="w-3 h-3 text-slate-400" />
        <Link
          to={backToOrderUrl}
          className="font-mono hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          {displayOrderId}
        </Link>
        <ChevronRight className="w-3 h-3 text-slate-400" />
        <span className="font-semibold text-slate-900 dark:text-white">Allot Vouchers</span>
      </nav>

      {/* Header & Top Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Allot Vouchers
          </h1>
          <button
            type="button"
            onClick={() => navigate(backToOrderUrl)}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Order Details
          </button>
        </div>

        <div className="flex items-center flex-wrap gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleToggleFreezeAll}
            disabled={eventsFrozen}
            className={`h-9 px-3.5 rounded-lg border text-xs font-semibold transition-colors ${
              eventsFrozen
                ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
            }`}
          >
            Freeze All Events
          </button>
          <button
            type="button"
            onClick={handleToggleHideAll}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {hiddenFromCustomer ? <Eye className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {hiddenFromCustomer ? 'Show Events To Customer' : 'Hide Events From Customer'}
          </button>
        </div>
      </div>

      {/* Frozen Events Banner */}
      {eventsFrozen && (
        <div className="border border-dashed border-[#2563eb] dark:border-blue-500/70 bg-[#eff6ff] dark:bg-blue-950/30 rounded-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#1d4ed8] dark:text-blue-300">
              Events are frozen!
            </p>
            <p className="text-xs text-[#2563eb] dark:text-blue-400 mt-0.5">
              All the itinerary events are in frozen state, that means in a non editable state.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleFreezeAll}
            className="h-8 px-3.5 rounded border border-[#2563eb] dark:border-blue-400 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-[#1d4ed8] dark:text-blue-300 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
          >
            Unfreeze Events
          </button>
        </div>
      )}

      {/* Collapsible Booking Details Summary Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsExpanded((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
        >
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">Booking Details</h2>
          {detailsExpanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {detailsExpanded && (
          <div className="px-5 pb-5 space-y-5">
            {/* PNR / Guests / Date Strip */}
            <div className="bg-slate-100/80 dark:bg-slate-800/60 rounded-md px-4 py-3.5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                  {displayPnr}
                </span>
                <button
                  type="button"
                  aria-label="Copy PNR"
                  onClick={() => handleCopy(displayPnr, 'pnr', 'PNR')}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  {copiedKey === 'pnr' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-center flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  {travellers.labelLong}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  {formatDayWithWeekday(booking.bookingDate, booking.timeslot)}
                </span>
              </div>
            </div>

            {/* Progress Row 1: Pending Voucher Upload */}
            <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5">
                <AllotmentProgressRing percentage={uploadPct} size={46} strokeWidth={4.2} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Pending Voucher Upload
                    </p>
                    <span title="Tracks events that still need a voucher or ticket code uploaded.">
                      <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                    </span>
                  </div>
                  <p
                    className={`text-xs font-semibold mt-0.5 ${
                      pendingUploadCount === 0
                        ? 'text-[#00b074]'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {pendingUploadCount === 0
                      ? 'No Vouchers Pending!'
                      : `${pendingUploadCount} Voucher${pendingUploadCount === 1 ? '' : 's'} Pending`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Activity
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {pendingUploadCount === 0 ? 'All Completed' : `${pendingUploadCount} Pending`}
                </span>
              </div>
            </div>

            {/* Progress Row 2: Pending Mark As Completed */}
            <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5">
                <AllotmentProgressRing percentage={completedPct} size={46} strokeWidth={4.2} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Pending Mark As Completed
                    </p>
                    <span title="Only vouchers marked as completed are visible to the customer.">
                      <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                    </span>
                  </div>
                  <p
                    className={`text-xs font-semibold mt-0.5 ${
                      pendingCompletedCount === 0
                        ? 'text-[#00b074]'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {pendingCompletedCount === 0
                      ? 'No Vouchers Pending!'
                      : `${pendingCompletedCount} Event${pendingCompletedCount === 1 ? '' : 's'} Pending`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Activity
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {pendingCompletedCount === 0 ? 'All Completed' : `${pendingCompletedCount} Pending`}
                </span>
              </div>
            </div>

            {/* Visibility Notice */}
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
              Note: Only Vouchers who have been marked as completed will be visible to end customer
            </p>
          </div>
        )}
      </section>

      {/* Day Wise Vouchers Section */}
      <section className="space-y-4">
        <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">Day Wise Vouchers</h2>

        {/* View Tabs & Right Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden self-start">
            {(
              [
                { id: 'day', label: 'Day Wise' },
                { id: 'deadline', label: 'Deadline Wise' },
                { id: 'event', label: 'Event Wise' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer border-r last:border-r-0 border-slate-200 dark:border-slate-700 ${
                  viewMode === tab.id
                    ? 'text-orange-600 dark:text-orange-400 bg-orange-50/70 dark:bg-orange-950/30 ring-1 ring-inset ring-orange-500'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setShowFreezingLogsModal(true)}
              className="h-8 px-3 rounded border border-orange-400 dark:border-orange-500/70 bg-white dark:bg-slate-900 hover:bg-orange-50 dark:hover:bg-orange-950/30 text-orange-600 dark:text-orange-400 text-xs font-semibold cursor-pointer transition-colors"
            >
              View Freezing Logs
            </button>
            <button
              type="button"
              onClick={toggleAllDays}
              className="h-8 px-3 rounded border border-orange-400 dark:border-orange-500/70 bg-white dark:bg-slate-900 hover:bg-orange-50 dark:hover:bg-orange-950/30 text-orange-600 dark:text-orange-400 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              {allDaysCollapsed ? 'Expand All' : 'Collapse All'}
            </button>
          </div>
        </div>

        {/* View Content */}
        {viewMode === 'day' ? (
          <div className="space-y-4">
            {eventsByDay.map(([dayNum, items]) => {
              const isCollapsed = Boolean(collapsedDays[dayNum]);
              const dayDoneCount = items.filter((i) => i.isCompleted).length;
              const dayDate = items[0]?.date || booking.bookingDate;

              return (
                <div
                  key={dayNum}
                  className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md overflow-visible"
                >
                  {/* Day Header */}
                  <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        Day {dayNum}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {formatReadableDate(dayDate)}
                      </span>
                    </div>

                    <div className="flex items-center flex-wrap gap-3 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          dayDoneCount === items.length
                            ? 'text-[#00b074]'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {dayDoneCount === items.length ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {dayDoneCount} out of {items.length} voucher{items.length === 1 ? '' : 's'} completed for this day
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {items.length} Voucher{items.length === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        disabled={eventsFrozen}
                        onClick={() => {
                          setNewEventDay(dayNum);
                          setNewEventDate(dayDate || '');
                          setShowAddEventModal(true);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400 hover:underline disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Events
                      </button>
                      <button
                        type="button"
                        aria-label={`Toggle Day ${dayNum}`}
                        onClick={() =>
                          setCollapsedDays((prev) => ({ ...prev, [dayNum]: !prev[dayNum] }))
                        }
                        className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Events Inside Day */}
                  {!isCollapsed && (
                    <div className="p-4 sm:p-5 space-y-3 bg-slate-50/40 dark:bg-slate-950/20">
                      {items.map((ev) => renderEventCard(ev))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewMode === 'deadline' ? (
          <div className="space-y-3">
            {[...allEvents]
              .sort((a, b) => Date.parse(a.deadline || '') - Date.parse(b.deadline || ''))
              .map((ev) => (
                <div key={ev.id} className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                    Deadline: {formatReadableDate(ev.deadline || ev.date)}
                  </div>
                  {renderEventCard(ev)}
                </div>
              ))}
          </div>
        ) : (
          <div className="space-y-3">
            {allEvents.map((ev) => renderEventCard(ev))}
          </div>
        )}
      </section>

      {/* Voucher Allotment Modal */}
      <ManageAllotmentModal
        open={showVoucherModal}
        onClose={() => setShowVoucherModal(false)}
        bookingId={booking.id}
        orderId={displayOrderId}
        bookingRef={displayPnr}
        attractionName={booking.attractionName}
        variant={booking.variant}
        bookingDate={booking.bookingDate}
        timeslot={booking.timeslot}
        travelers={booking.travelers || 1}
        vendorName={booking.vendorName}
        passengers={booking.passengers || []}
        initialVouchers={vouchers}
        actorName={actorName}
        onSave={handleSaveVouchers}
        onSendEmail={handleSendVoucherEmail}
        onDownloadPdf={handleDownloadPdf}
        isSendingEmail={isSendingEmail}
        onNotify={(msg, type) => notify(type || 'info', msg)}
      />

      {/* Freezing Logs Modal */}
      <AdminModalShell
        open={showFreezingLogsModal}
        onClose={() => setShowFreezingLogsModal(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-orange-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Freezing Logs</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowFreezingLogsModal(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 max-h-[60vh] overflow-y-auto space-y-2.5 text-xs">
            {freezingLogs.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400 text-center py-6">
                No freeze or visibility changes recorded yet for this booking.
              </p>
            ) : (
              freezingLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white capitalize">
                      {log.action}: {log.scope}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Updated by {log.actor}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </AdminModalShell>

      {/* Add Event Modal */}
      <AdminModalShell
        open={showAddEventModal}
        onClose={() => setShowAddEventModal(false)}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={handleAddCustomEvent}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Itinerary Event</h3>
            <button
              type="button"
              onClick={() => setShowAddEventModal(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Event Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                placeholder="e.g. Airport Private Transfer"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Day Number
                </label>
                <input
                  type="number"
                  min={1}
                  value={newEventDay}
                  onChange={(e) => setNewEventDay(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={newEventCategory}
                  onChange={(e) =>
                    setNewEventCategory(e.target.value as 'ACTIVITY' | 'TRANSFER' | 'TICKET')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ACTIVITY">Activity</option>
                  <option value="TRANSFER">Transfer</option>
                  <option value="TICKET">Ticket</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Start Time
                </label>
                <input
                  type="text"
                  value={newEventTime}
                  onChange={(e) => setNewEventTime(e.target.value)}
                  placeholder="12:00 PM"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Duration
              </label>
              <input
                type="text"
                value={newEventDuration}
                onChange={(e) => setNewEventDuration(e.target.value)}
                placeholder="2 Hours"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddEventModal(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer"
            >
              Add Event
            </button>
          </div>
        </form>
      </AdminModalShell>
    </div>
  );
}
