import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  Lock,
  CheckCircle2,
  Users,
  User,
  Trash2,
  Plus,
  AlertCircle,
  Loader2,
  Plane,
  Sparkles,
  Check,
  Calendar,
  Minus,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { POPULAR_ATTRACTIONS } from '../../data/mockData';
import type { Attraction } from '../../types';
import { fetchAssignableAgents, type AssignableAgentSummary } from '../utils/agentsClient';
import { useAdminToast } from '../contexts/AdminToastContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { fetchJsonSafely } from '../../utils/safeFetch';

const ORDER_META_STORAGE_KEY = 'tiqsey_order_meta_v1';

interface LocalOrderMeta {
  source?: string;
  variant?: string;
  paidAmount?: number;
  paymentStatus?: string;
}

function saveOrderMeta(id: string, meta: LocalOrderMeta) {
  try {
    const raw = localStorage.getItem(ORDER_META_STORAGE_KEY);
    const map: Record<string, LocalOrderMeta> = raw ? JSON.parse(raw) : {};
    map[id] = { ...(map[id] || {}), ...meta };
    localStorage.setItem(ORDER_META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota restrictions
  }
}

type StepId =
  | 'product'
  | 'locations'
  | 'itinerary'
  | 'policies'
  | 'vendor'
  | 'booking'
  | 'notes'
  | 'checkout';

const STEPS: Array<{ id: StepId; label: string }> = [
  { id: 'product', label: 'Product Details' },
  { id: 'locations', label: 'Locations' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'policies', label: 'Policies' },
  { id: 'vendor', label: 'Vendor Details' },
  { id: 'booking', label: 'Booking Details' },
  { id: 'notes', label: 'Notes' },
  { id: 'checkout', label: 'Checkout' },
];

const PRODUCT_TYPES = [
  'Attraction Ticket',
  'Day Tour',
  'Multi-day Package',
  'Private Transfer',
  'Cruise & Boat Tour',
  'Cultural Experience',
  'Adventure Activity',
  'Hotel + Activity',
  'Flight + Activity',
];

const DURATION_TYPES = [
  'Fixed (Hours)',
  'Half Day (3-5 hrs)',
  'Full Day (6-10 hrs)',
  'Multi-Day',
  'Flexible',
];

const INCLUSION_PRESETS = [
  'Entry Tickets',
  'Guided Tour',
  'Hotel Pickup & Drop-off',
  'Skip-the-line Access',
  'Meals Included',
  'Bottled Water',
  'Audio Guide',
  'Travel Insurance',
];

const EXCLUSION_PRESETS = [
  'Personal Expenses',
  'Tips & Gratuities',
  'Hotel Transfers',
  'Food & Beverages',
  'Optional Add-ons',
  'Visa Fees',
];

const HIGHLIGHT_PRESETS = [
  'Skip the ticket line with instant mobile voucher',
  'Small group experience with licensed local guide',
  'Flexible free cancellation window',
  'Panoramic viewpoints and curated photo stops',
  'Guaranteed comfortable air-conditioned transport',
];

const ACCESSIBILITY_OPTIONS = [
  'Wheelchair Accessible',
  'Stroller Accessible',
  'Near Public Transportation',
  'Service Animals Allowed',
  'Infant Seats Available',
  'Not Wheelchair Accessible',
];

const THINGS_TO_CARRY_OPTIONS = [
  'Valid Photo ID / Passport',
  'Comfortable Walking Shoes',
  'Sunglasses & Sunscreen',
  'Light Jacket',
  'Printed or Mobile Voucher',
  'Camera',
  'Reusable Water Bottle',
];

const CANCELLATION_POLICIES = [
  'Free cancellation up to 24 hours before start',
  'Free cancellation up to 48 hours before start',
  'Free cancellation up to 7 days before start',
  '50% refund up to 48 hours before start',
  'Non-refundable',
  'Custom Policy',
];

const CURRENCY_OPTIONS: Array<{ code: string; symbol: string; label: string }> = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'AED', symbol: 'AED ', label: 'AED' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$)' },
];

const COUNTRY_CODES = ['+91', '+1', '+44', '+971', '+33', '+49', '+65', '+81', '+61', '+39', '+34'];

interface ItineraryItem {
  id: string;
  title: string;
  duration: string;
  description: string;
}

function generateOrderIds() {
  const ts = Date.now().toString().slice(-10);
  const rand = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pnr = 'BK';
  for (let i = 0; i < 8; i += 1) {
    pnr += chars[Math.floor(Math.random() * chars.length)];
  }
  return {
    id: `ord-${Date.now()}-${rand}`,
    orderId: `OD${ts}${rand}`,
    pnr,
  };
}

function formatCreatedAtLabel(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  const year = date.getFullYear();
  const time = date.toLocaleString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${day} ${month} ${year}, ${time}`;
}

function formatMoney(code: string, amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${code} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const INPUT_CLS =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 transition-all';

const SELECT_CLS =
  'w-full h-10 pl-3 pr-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 transition-all appearance-none cursor-pointer';

const TEXTAREA_CLS =
  'w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 transition-all resize-none';

function SelectField({
  id,
  value,
  onChange,
  children,
  className = '',
}: {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={SELECT_CLS}
      >
        {children}
      </select>
      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
    </div>
  );
}

function TagChips({
  items,
  onRemove,
}: {
  items: string[];
  onRemove: (val: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {items.map((item) => (
        <span
          key={item}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#edf4ff] dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 text-[#0b66f5] dark:text-blue-300 text-[11.5px] font-medium"
        >
          <span>{item}</span>
          <button
            type="button"
            onClick={() => onRemove(item)}
            aria-label={`Remove ${item}`}
            className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

export default function NewCustomBooking() {
  const navigate = useNavigate();
  const { notify } = useAdminToast();
  const bookingPerms = useAdminPermission('bookings');
  const canAssignAgent =
    bookingPerms.isSuperAdmin || bookingPerms.canEdit || bookingPerms.canManage;

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const catalog = useMemo<Attraction[]>(
    () => POPULAR_ATTRACTIONS.filter((a) => a && a.id && a.name),
    []
  );
  const destinationOptions = useMemo(() => {
    const cities = new Set<string>();
    for (const a of catalog) {
      if (a.city && a.city.trim()) cities.add(a.city.trim());
    }
    return Array.from(cities).sort((a, b) => a.localeCompare(b));
  }, [catalog]);

  const [agents, setAgents] = useState<AssignableAgentSummary[]>([]);

  useEffect(() => {
    let active = true;
    fetchAssignableAgents()
      .then((list) => {
        if (active && Array.isArray(list)) setAgents(list);
      })
      .catch(() => {
        // Keep empty list
      });
    return () => {
      active = false;
    };
  }, []);

  // Wizard State
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [maxUnlockedIndex, setMaxUnlockedIndex] = useState(0);
  const [bookingMode, setBookingMode] = useState<'custom' | 'flight'>('custom');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Product Details
  const [selectedExistingId, setSelectedExistingId] = useState('');
  const [name, setName] = useState('');
  const [productType, setProductType] = useState('');
  const [durationType, setDurationType] = useState('');
  const [primaryDestination, setPrimaryDestination] = useState('');
  const [bookingType, setBookingType] = useState<'group' | 'private'>('group');
  const [inclusions, setInclusions] = useState<string[]>([]);
  const [customInclusionInput, setCustomInclusionInput] = useState('');
  const [showCustomInclusion, setShowCustomInclusion] = useState(false);
  const [exclusions, setExclusions] = useState<string[]>([]);
  const [customExclusionInput, setCustomExclusionInput] = useState('');
  const [showCustomExclusion, setShowCustomExclusion] = useState(false);
  const [highlights, setHighlights] = useState<string[]>(['']);
  const [knowBeforeYouGo, setKnowBeforeYouGo] = useState<string[]>(['']);
  const [accessibilities, setAccessibilities] = useState<string[]>([]);
  const [thingsToCarry, setThingsToCarry] = useState<string[]>([]);
  const [currency, setCurrency] = useState('USD');

  // Flight-only mode extra fields
  const [tripType, setTripType] = useState<'one_way' | 'round_trip'>('round_trip');
  const [originAirport, setOriginAirport] = useState('');
  const [destinationAirport, setDestinationAirport] = useState('');
  const [airline, setAirline] = useState('');
  const [cabinClass, setCabinClass] = useState('Economy');

  // Step 2: Locations
  const [meetingPoint, setMeetingPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [pickupIncluded, setPickupIncluded] = useState<'no' | 'yes'>('no');
  const [locationInstructions, setLocationInstructions] = useState('');

  // Step 3: Itinerary
  const [itinerary, setItinerary] = useState<ItineraryItem[]>([
    { id: 'it-1', title: '', duration: '', description: '' },
  ]);

  // Step 4: Policies
  const [cancellationPolicy, setCancellationPolicy] = useState(CANCELLATION_POLICIES[0]);
  const [customPolicyDetails, setCustomPolicyDetails] = useState('');
  const [confirmationSla, setConfirmationSla] = useState('Instant Confirmation');
  const [termsNotes, setTermsNotes] = useState('');

  // Step 5: Vendor Details
  const [vendorName, setVendorName] = useState('');
  const [vendorContact, setVendorContact] = useState('');
  const [vendorPayable, setVendorPayable] = useState('');
  const [vendorReference, setVendorReference] = useState('');

  // Step 6: Booking Details
  const [travelDate, setTravelDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [timeSlot, setTimeSlot] = useState('10:00 AM');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [totalAmount, setTotalAmount] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'payment_due' | 'partial_paid' | 'paid'>(
    'payment_due'
  );
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [assignedAgentId, setAssignedAgentId] = useState('');

  // Step 7: Notes
  const [internalNotes, setInternalNotes] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  // Step 8: Checkout (Lead Traveler)
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');

  const activeStep = STEPS[activeStepIndex];
  const currencyMeta = CURRENCY_OPTIONS.find((c) => c.code === currency) || CURRENCY_OPTIONS[0];
  const selectedProductObj = catalog.find((a) => a.id === selectedExistingId) || null;

  const totalNum = parseFloat(totalAmount) || 0;
  const resolvedPaid =
    paymentStatus === 'paid'
      ? totalNum
      : paymentStatus === 'partial_paid'
      ? Math.min(totalNum, Math.max(0, parseFloat(paidAmountInput) || 0))
      : 0;
  const balanceDue = Math.max(0, totalNum - resolvedPaid);

  const handleSelectExistingProduct = (prodId: string) => {
    setSelectedExistingId(prodId);
    const found = catalog.find((a) => a.id === prodId);
    if (!found) return;
    setName(found.name);
    setProductType(found.category || 'Attraction Ticket');
    setPrimaryDestination(found.city || '');
    setDurationType(found.duration ? 'Fixed (Hours)' : 'Flexible');
    if (found.currency && CURRENCY_OPTIONS.some((c) => c.code === found.currency)) {
      setCurrency(found.currency);
    }
    if (found.included?.length) setInclusions(found.included.slice(0, 6));
    if (found.excluded?.length) setExclusions(found.excluded.slice(0, 6));
    if (found.highlights?.length) setHighlights(found.highlights.slice(0, 4));
    const unit = Number(found.discountPrice ?? found.price ?? 0);
    if (unit > 0 && !totalAmount) {
      setTotalAmount(String(Math.round(unit * Math.max(1, adults))));
    }
  };

  const addUniqueItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    val: string
  ) => {
    const clean = val.trim();
    if (!clean || list.includes(clean)) return;
    setter([...list, clean]);
  };

  const validateStep = (idx: number): string | null => {
    const stepId = STEPS[idx].id;
    if (stepId === 'product') {
      if (bookingMode === 'flight') {
        if (!originAirport.trim() || !destinationAirport.trim()) {
          return 'Please enter both Departure and Arrival airports.';
        }
        if (!currency) return 'Please select a currency.';
        return null;
      }
      if (!name.trim()) return 'Product Name is required.';
      if (!productType) return 'Please select a Product type.';
      if (!durationType) return 'Please select a Duration type.';
      if (!primaryDestination) return 'Please select a Primary Destination.';
      if (inclusions.length === 0) return 'Please add at least one Inclusion.';
      if (!currency) return 'Please select a Currency.';
    } else if (stepId === 'booking') {
      if (!travelDate) return 'Please select a Date of Travel.';
      if (adults + children < 1) return 'At least 1 traveler is required.';
      if (isNaN(parseFloat(totalAmount)) || parseFloat(totalAmount) < 0) {
        return 'Please enter a valid Total Amount.';
      }
      if (paymentStatus === 'partial_paid') {
        const p = parseFloat(paidAmountInput);
        if (isNaN(p) || p <= 0 || p > totalNum) {
          return 'Partial paid amount must be greater than 0 and not exceed the total amount.';
        }
      }
    } else if (stepId === 'checkout') {
      if (!firstName.trim()) return 'Lead traveler First Name is required.';
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return 'Please enter a valid lead traveler Email address.';
      }
    }
    return null;
  };

  const handleSaveAndContinue = () => {
    setErrorMsg(null);
    const err = validateStep(activeStepIndex);
    if (err) {
      setErrorMsg(err);
      return;
    }
    const nextIdx = Math.min(STEPS.length - 1, activeStepIndex + 1);
    setActiveStepIndex(nextIdx);
    setMaxUnlockedIndex((prev) => Math.max(prev, nextIdx));
  };

  const handleGoToStep = (idx: number) => {
    if (idx > maxUnlockedIndex) return;
    setErrorMsg(null);
    setActiveStepIndex(idx);
  };

  const handleCreateCustomBooking = async () => {
    setErrorMsg(null);
    const stepErr = validateStep(0) || validateStep(5) || validateStep(7);
    if (stepErr) {
      setErrorMsg(stepErr);
      return;
    }

    const ids = generateOrderIds();
    const resolvedTitle =
      bookingMode === 'flight'
        ? `${airline.trim() || 'Flight'} ${originAirport.trim().toUpperCase()} → ${destinationAirport
            .trim()
            .toUpperCase()} (${tripType === 'round_trip' ? 'Round Trip' : 'One Way'})`
        : name.trim();
    const resolvedCity =
      bookingMode === 'flight'
        ? destinationAirport.trim().toUpperCase()
        : primaryDestination;
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    const totalTravelers = Math.max(1, adults + children);
    const selectedAgent = agents.find((a) => a.id === assignedAgentId);

    const passengers: Array<{ name: string; type: 'Adult' | 'Child' }> = [
      { name: fullName, type: 'Adult' },
    ];
    for (let i = 1; i < adults; i += 1) {
      passengers.push({ name: `Adult Guest ${i + 1}`, type: 'Adult' });
    }
    for (let i = 0; i < children; i += 1) {
      passengers.push({ name: `Child Guest ${i + 1}`, type: 'Child' });
    }

    const notesSummary: string[] = [];
    if (internalNotes.trim()) notesSummary.push(internalNotes.trim());
    if (customerNotes.trim()) notesSummary.push(`Guest Note: ${customerNotes.trim()}`);
    if (bookingMode === 'flight') {
      notesSummary.push(`Cabin: ${cabinClass}`);
    } else {
      notesSummary.push(`Booking Type: ${bookingType === 'group' ? 'Group' : 'Private'}`);
      notesSummary.push(`Duration: ${durationType}`);
      if (meetingPoint.trim()) notesSummary.push(`Meeting Point: ${meetingPoint.trim()}`);
      if (inclusions.length) notesSummary.push(`Inclusions: ${inclusions.join(', ')}`);
      if (cancellationPolicy) notesSummary.push(`Cancellation: ${cancellationPolicy}`);
    }
    if (vendorReference.trim()) notesSummary.push(`Vendor Ref: ${vendorReference.trim()}`);

    const status =
      paymentStatus === 'paid'
        ? 'confirmed'
        : paymentStatus === 'partial_paid'
        ? 'pending'
        : 'payment_due';

    const parsedVendorPayable = parseFloat(vendorPayable);

    const newBooking = {
      id: ids.id,
      orderId: ids.orderId,
      order_number: ids.orderId,
      bookingRef: ids.pnr,
      pnr_number: ids.pnr,
      attractionId: selectedProductObj?.id || `custom-${Date.now()}`,
      attractionName: resolvedTitle,
      attractionImageUrl: selectedProductObj?.imageUrl || undefined,
      city: resolvedCity,
      variant:
        bookingMode === 'flight'
          ? `${cabinClass} Class`
          : `${bookingType === 'group' ? 'Group' : 'Private'} · ${productType || 'Custom Package'}`,
      customerName: fullName,
      customerEmail: email.trim(),
      customerPhone: phone.trim() ? `${countryCode} ${phone.trim()}` : '',
      bookingDate: travelDate,
      timeslot: timeSlot || '10:00 AM',
      travelers: totalTravelers,
      children,
      totalPrice: totalNum,
      collectedAmount: resolvedPaid,
      paidAmount: resolvedPaid,
      paymentCurrency: currencyMeta.code,
      paymentPrice: totalNum,
      paymentSymbol: currencyMeta.symbol,
      paymentMethod: 'custom',
      paymentStatus,
      status,
      source: bookingMode === 'flight' ? 'Flight Booking' : 'Custom Booking',
      type: 'Owned',
      review: 'Without Review',
      vendorName: vendorName.trim(),
      vendorPayable: !isNaN(parsedVendorPayable) ? parsedVendorPayable : null,
      vendorCurrency: !isNaN(parsedVendorPayable) ? currencyMeta.code : '',
      notes: notesSummary.join(' | '),
      createdAt: formatCreatedAtLabel(new Date()),
      assignedAgentId: selectedAgent?.id || '',
      assignedAgentName: selectedAgent?.fullName || '',
      assignedAgentEmail: selectedAgent?.email || '',
      passengers,
    };

    setIsSubmitting(true);
    try {
      saveOrderMeta(newBooking.id, {
        source: newBooking.source,
        variant: newBooking.variant,
        paidAmount: newBooking.paidAmount,
        paymentStatus: newBooking.paymentStatus,
      });

      let saved = false;
      try {
        const res = await fetchJsonSafely<{ ok?: boolean; error?: string }>('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newBooking),
        });
        if (res.isJson && res.ok) saved = true;
        else if (res.isJson && res.status === 409) {
          setErrorMsg(res.data?.error || 'Duplicate booking detected.');
          return;
        }
      } catch {
        // Fallback to Supabase / local cache
      }

      if (!saved) {
        try {
          const { supabase, isSupabaseConfigured } = await import('../../lib/supabase');
          if (isSupabaseConfigured && supabase) {
            const { error } = await supabase.from('bookings').upsert(
              {
                id: newBooking.id,
                order_number: newBooking.order_number,
                pnr_number: newBooking.pnr_number,
                attraction_id: newBooking.attractionId,
                attraction_name: newBooking.attractionName,
                attraction_image_url: newBooking.attractionImageUrl || '',
                city: newBooking.city,
                booking_date: newBooking.bookingDate,
                tickets_count: newBooking.travelers,
                total_price: newBooking.totalPrice,
                status: newBooking.status,
                child_count: newBooking.children,
                guest_name: newBooking.customerName,
                guest_email: newBooking.customerEmail,
                guest_phone: newBooking.customerPhone,
                passengers_json: JSON.stringify(newBooking.passengers),
                created_at: newBooking.createdAt,
                timeslot: newBooking.timeslot,
                payment_currency: newBooking.paymentCurrency,
                payment_price: newBooking.paymentPrice,
                payment_symbol: newBooking.paymentSymbol,
                notes: newBooking.notes,
              },
              { onConflict: 'id' }
            );
            if (!error) saved = true;
          }
        } catch {
          // Keep local cache fallback
        }
      }

      if (assignedAgentId && canAssignAgent) {
        try {
          await fetchJsonSafely(`/api/bookings/${encodeURIComponent(newBooking.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assignedAgentId }),
          });
        } catch {
          // Non-fatal
        }
      }

      try {
        const raw = localStorage.getItem('tiqsey_admin_bookings');
        const list = raw ? JSON.parse(raw) : [];
        const updated = [
          newBooking,
          ...(Array.isArray(list) ? list.filter((b: any) => b.id !== newBooking.id) : []),
        ];
        localStorage.setItem('tiqsey_admin_bookings', JSON.stringify(updated));
      } catch {
        // Ignore
      }

      notify(
        'success',
        `Order ${newBooking.orderId} (${newBooking.pnr_number}) created successfully.`,
        { title: 'Custom Booking Created' }
      );
      navigate('/bookings');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create custom booking. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto pb-16 space-y-4 font-sans">
      {/* Breadcrumb & Header */}
      <div className="space-y-1.5">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
        >
          <Link to="/" className="hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            to="/bookings"
            className="hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors"
          >
            Orders
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-700 dark:text-slate-200 font-medium">
            New Custom Booking
          </span>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            to="/bookings"
            aria-label="Back to Orders"
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            New Custom Booking
          </h1>
        </div>
      </div>

      {/* Main Wizard Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[620px]">
        {/* Left Vertical Stepper Sidebar */}
        <aside className="lg:w-[196px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
          <nav
            aria-label="Custom booking steps"
            className="flex lg:flex-col overflow-x-auto lg:overflow-visible scrollbar-none"
          >
            {STEPS.map((step, idx) => {
              const isActive = idx === activeStepIndex;
              const isUnlocked = idx <= maxUnlockedIndex;
              const isCompleted = idx < maxUnlockedIndex && idx !== activeStepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleGoToStep(idx)}
                  disabled={!isUnlocked}
                  className={`relative flex items-center gap-2.5 px-4 py-3.5 text-left text-xs whitespace-nowrap lg:whitespace-normal transition-colors shrink-0 lg:w-full border-b-2 lg:border-b-0 lg:border-r-[3px] ${
                    isActive
                      ? 'bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300 font-semibold border-[#0b66f5] dark:border-blue-400 cursor-pointer'
                      : isUnlocked
                      ? 'text-slate-700 dark:text-slate-300 font-medium border-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800/50 cursor-pointer'
                      : 'text-slate-400 dark:text-slate-600 font-medium border-transparent cursor-not-allowed'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : !isUnlocked ? (
                    <Lock className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isActive ? 'bg-[#0b66f5] dark:bg-blue-400' : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    />
                  )}
                  <span className="leading-snug">{step.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Step Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Step Body */}
          <div className="flex-1 p-5 sm:p-7 lg:p-8 space-y-6">
            {/* Step Header + Booking Mode Switcher (on Step 1) */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {activeStep.label}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeStep.id === 'product' && 'Add basic details for this custom booking.'}
                  {activeStep.id === 'locations' && 'Specify pickup, drop-off, and meeting point details.'}
                  {activeStep.id === 'itinerary' && 'Outline the schedule or activities for this booking.'}
                  {activeStep.id === 'policies' && 'Configure cancellation policy, terms, and confirmation SLA.'}
                  {activeStep.id === 'vendor' && 'Record supplier contact and payable details.'}
                  {activeStep.id === 'booking' && 'Set travel dates, travelers, pricing, and payment status.'}
                  {activeStep.id === 'notes' && 'Add internal operational notes or guest instructions.'}
                  {activeStep.id === 'checkout' && 'Enter lead traveler contact details and confirm booking creation.'}
                </p>
              </div>

              {activeStep.id === 'product' && (
                <div className="inline-flex items-center p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 shrink-0 self-start">
                  <button
                    type="button"
                    onClick={() => setBookingMode('flight')}
                    className={`h-7 px-3 rounded-md text-[11.5px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      bookingMode === 'flight'
                        ? 'bg-[#0b66f5] text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Plane className="w-3 h-3" />
                    <span>Only Flight Booking</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingMode('custom')}
                    className={`h-7 px-3 rounded-md text-[11.5px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      bookingMode === 'custom'
                        ? 'bg-[#0b66f5] text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Custom Booking</span>
                  </button>
                </div>
              )}
            </div>

            {/* Inline Error */}
            <AnimatePresence>
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="alert"
                  className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-4 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Step Content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeStep.id}-${bookingMode}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="space-y-5"
              >
                {/* STEP 1: PRODUCT DETAILS */}
                {activeStep.id === 'product' && bookingMode === 'flight' && (
                  <div className="space-y-4 max-w-[680px]">
                    <div className="flex flex-wrap gap-6">
                      {[
                        { id: 'round_trip' as const, label: 'Round Trip' },
                        { id: 'one_way' as const, label: 'One Way' },
                      ].map((opt) => (
                        <label key={opt.id} className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="tripType"
                            checked={tripType === opt.id}
                            onChange={() => setTripType(opt.id)}
                            className="w-4 h-4 accent-[#0b66f5]"
                          />
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {opt.label}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Departure Airport / City <span className="text-slate-400">(Required)</span>
                        </label>
                        <input
                          type="text"
                          value={originAirport}
                          onChange={(e) => setOriginAirport(e.target.value)}
                          placeholder="e.g., DEL - New Delhi"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Arrival Airport / City <span className="text-slate-400">(Required)</span>
                        </label>
                        <input
                          type="text"
                          value={destinationAirport}
                          onChange={(e) => setDestinationAirport(e.target.value)}
                          placeholder="e.g., DXB - Dubai"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Airline
                        </label>
                        <input
                          type="text"
                          value={airline}
                          onChange={(e) => setAirline(e.target.value)}
                          placeholder="e.g., Emirates, Qatar Airways"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Cabin Class
                        </label>
                        <SelectField value={cabinClass} onChange={setCabinClass}>
                          <option value="Economy">Economy</option>
                          <option value="Premium Economy">Premium Economy</option>
                          <option value="Business">Business</option>
                          <option value="First">First Class</option>
                        </SelectField>
                      </div>
                    </div>

                    <div className="max-w-[260px]">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Currency <span className="text-slate-400">(Required)</span>
                      </label>
                      <SelectField value={currency} onChange={setCurrency}>
                        {CURRENCY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  </div>
                )}

                {activeStep.id === 'product' && bookingMode === 'custom' && (
                  <div className="space-y-5">
                    {/* Select Existing product? */}
                    <div className="max-w-[260px]">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Select Existing product?
                      </label>
                      <SelectField
                        value={selectedExistingId}
                        onChange={handleSelectExistingProduct}
                      >
                        <option value="">Select...</option>
                        {catalog.map((attr) => (
                          <option key={attr.id} value={attr.id}>
                            {attr.name} {attr.city ? `(${attr.city})` : ''}
                          </option>
                        ))}
                      </SelectField>
                    </div>

                    {/* Name (Required) */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Name <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter custom product or package name"
                        className={INPUT_CLS}
                      />
                    </div>

                    {/* Product type (Required) */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Product type <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </label>
                      <SelectField value={productType} onChange={setProductType}>
                        <option value="">Select...</option>
                        {PRODUCT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </SelectField>
                    </div>

                    {/* Duration type (Required) */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Duration type <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </label>
                      <SelectField value={durationType} onChange={setDurationType}>
                        <option value="">Select...</option>
                        {DURATION_TYPES.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </SelectField>
                    </div>

                    {/* Primary Destination (Required) */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Primary Destination <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </label>
                      <SelectField value={primaryDestination} onChange={setPrimaryDestination}>
                        <option value="">Select...</option>
                        {destinationOptions.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                        <option value="Custom Destination">Custom Destination</option>
                      </SelectField>
                    </div>

                    {/* Booking Type (Required) */}
                    <div>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2.5">
                        Booking Type <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[820px]">
                        <label
                          className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                            bookingType === 'group'
                              ? 'border-[#0b66f5]/50 bg-[#edf4ff]/50 dark:bg-blue-500/10'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name="bookingType"
                            checked={bookingType === 'group'}
                            onChange={() => setBookingType('group')}
                            className="mt-0.5 w-4 h-4 accent-[#0b66f5] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                              <span>Group</span>
                              <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              In Group tour, all passengers who book this tour for the same slot, travel together.
                            </p>
                          </div>
                        </label>

                        <label
                          className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                            bookingType === 'private'
                              ? 'border-[#0b66f5]/50 bg-[#edf4ff]/50 dark:bg-blue-500/10'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name="bookingType"
                            checked={bookingType === 'private'}
                            onChange={() => setBookingType('private')}
                            className="mt-0.5 w-4 h-4 accent-[#0b66f5] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                              <span>Private</span>
                              <User className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              In Private tour, passengers in each booking, travel separately.
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Inclusions (Required) */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Inclusions <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </label>
                      <SelectField
                        value=""
                        onChange={(val) => addUniqueItem(inclusions, setInclusions, val)}
                        className="max-w-[260px]"
                      >
                        <option value="">Select...</option>
                        {INCLUSION_PRESETS.filter((p) => !inclusions.includes(p)).map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </SelectField>
                      <TagChips
                        items={inclusions}
                        onRemove={(val) => setInclusions((prev) => prev.filter((i) => i !== val))}
                      />
                      {!showCustomInclusion ? (
                        <button
                          type="button"
                          onClick={() => setShowCustomInclusion(true)}
                          className="mt-2 text-xs font-medium text-[#0b66f5] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Custom Inclusion</span>
                        </button>
                      ) : (
                        <div className="mt-2 flex items-center gap-2 max-w-[380px]">
                          <input
                            type="text"
                            value={customInclusionInput}
                            onChange={(e) => setCustomInclusionInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addUniqueItem(inclusions, setInclusions, customInclusionInput);
                                setCustomInclusionInput('');
                              }
                            }}
                            placeholder="Type custom inclusion..."
                            className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0b66f5]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              addUniqueItem(inclusions, setInclusions, customInclusionInput);
                              setCustomInclusionInput('');
                              setShowCustomInclusion(false);
                            }}
                            className="h-9 px-3 rounded-lg bg-[#0b66f5] text-white text-xs font-semibold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Exclusions */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Exclusions
                      </label>
                      <SelectField
                        value=""
                        onChange={(val) => addUniqueItem(exclusions, setExclusions, val)}
                        className="max-w-[260px]"
                      >
                        <option value="">Select...</option>
                        {EXCLUSION_PRESETS.filter((p) => !exclusions.includes(p)).map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </SelectField>
                      <TagChips
                        items={exclusions}
                        onRemove={(val) => setExclusions((prev) => prev.filter((i) => i !== val))}
                      />
                      {!showCustomExclusion ? (
                        <button
                          type="button"
                          onClick={() => setShowCustomExclusion(true)}
                          className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#0b66f5] dark:hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Custom Exclusion</span>
                        </button>
                      ) : (
                        <div className="mt-2 flex items-center gap-2 max-w-[380px]">
                          <input
                            type="text"
                            value={customExclusionInput}
                            onChange={(e) => setCustomExclusionInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addUniqueItem(exclusions, setExclusions, customExclusionInput);
                                setCustomExclusionInput('');
                              }
                            }}
                            placeholder="Type custom exclusion..."
                            className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0b66f5]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              addUniqueItem(exclusions, setExclusions, customExclusionInput);
                              setCustomExclusionInput('');
                              setShowCustomExclusion(false);
                            }}
                            className="h-9 px-3 rounded-lg bg-[#0b66f5] text-white text-xs font-semibold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Highlights */}
                    <div className="space-y-2.5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Highlights
                      </label>
                      <SelectField
                        value=""
                        onChange={(val) => {
                          if (!val) return;
                          setHighlights((prev) =>
                            prev.length === 1 && !prev[0].trim() ? [val] : [...prev, val]
                          );
                        }}
                      >
                        <option value="">Select preset highlight...</option>
                        {HIGHLIGHT_PRESETS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </SelectField>

                      <div className="space-y-2">
                        {highlights.map((val, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={val}
                              onChange={(e) =>
                                setHighlights((prev) =>
                                  prev.map((item, i) => (i === idx ? e.target.value : item))
                                )
                              }
                              placeholder="Enter highlight..."
                              className={INPUT_CLS}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setHighlights((prev) =>
                                  prev.length === 1 ? [''] : prev.filter((_, i) => i !== idx)
                                )
                              }
                              aria-label="Delete highlight"
                              className="w-9 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setHighlights((prev) => [...prev, ''])}
                        className="text-xs font-medium text-[#0b66f5] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another</span>
                      </button>
                    </div>

                    {/* Know Before You Go */}
                    <div className="space-y-2.5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Know Before You Go
                      </label>
                      <div className="space-y-2">
                        {knowBeforeYouGo.map((val, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={val}
                              onChange={(e) =>
                                setKnowBeforeYouGo((prev) =>
                                  prev.map((item, i) => (i === idx ? e.target.value : item))
                                )
                              }
                              placeholder="Add important traveler note..."
                              className={INPUT_CLS}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setKnowBeforeYouGo((prev) =>
                                  prev.length === 1 ? [''] : prev.filter((_, i) => i !== idx)
                                )
                              }
                              aria-label="Delete note"
                              className="w-9 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setKnowBeforeYouGo((prev) => [...prev, ''])}
                        className="text-xs font-medium text-[#0b66f5] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another</span>
                      </button>
                    </div>

                    {/* Accessibilities */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Accessibilities
                      </label>
                      <SelectField
                        value=""
                        onChange={(val) => addUniqueItem(accessibilities, setAccessibilities, val)}
                      >
                        <option value="">Select...</option>
                        {ACCESSIBILITY_OPTIONS.filter((p) => !accessibilities.includes(p)).map(
                          (p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          )
                        )}
                      </SelectField>
                      <TagChips
                        items={accessibilities}
                        onRemove={(val) =>
                          setAccessibilities((prev) => prev.filter((i) => i !== val))
                        }
                      />
                    </div>

                    {/* Things to Carry */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Things to Carry
                      </label>
                      <SelectField
                        value=""
                        onChange={(val) => addUniqueItem(thingsToCarry, setThingsToCarry, val)}
                        className="max-w-[260px]"
                      >
                        <option value="">Select...</option>
                        {THINGS_TO_CARRY_OPTIONS.filter((p) => !thingsToCarry.includes(p)).map(
                          (p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          )
                        )}
                      </SelectField>
                      <TagChips
                        items={thingsToCarry}
                        onRemove={(val) =>
                          setThingsToCarry((prev) => prev.filter((i) => i !== val))
                        }
                      />
                    </div>

                    {/* Currency (Required) */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Currency <span className="text-[11px] font-normal italic text-slate-400">(Required)</span>
                      </label>
                      <SelectField value={currency} onChange={setCurrency}>
                        {CURRENCY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  </div>
                )}

                {/* STEP 2: LOCATIONS */}
                {activeStep.id === 'locations' && (
                  <div className="space-y-4 max-w-[680px]">
                    <div className="flex items-center gap-6">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Hotel pickup included?
                      </span>
                      {(['no', 'yes'] as const).map((opt) => (
                        <label key={opt} className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="pickupIncluded"
                            checked={pickupIncluded === opt}
                            onChange={() => setPickupIncluded(opt)}
                            className="w-4 h-4 accent-[#0b66f5]"
                          />
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 capitalize">
                            {opt}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Meeting / Pickup Point
                      </label>
                      <input
                        type="text"
                        value={meetingPoint}
                        onChange={(e) => setMeetingPoint(e.target.value)}
                        placeholder="e.g., Main hotel lobby or city center landmark"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Drop-off Location
                      </label>
                      <input
                        type="text"
                        value={dropoffPoint}
                        onChange={(e) => setDropoffPoint(e.target.value)}
                        placeholder="e.g., Same as pickup or airport terminal"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Directions / Map Instructions
                      </label>
                      <textarea
                        rows={3}
                        value={locationInstructions}
                        onChange={(e) => setLocationInstructions(e.target.value)}
                        placeholder="Add parking details, gate numbers, or Google Maps guidance..."
                        className={TEXTAREA_CLS}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 3: ITINERARY */}
                {activeStep.id === 'itinerary' && (
                  <div className="space-y-4 max-w-[760px]">
                    {itinerary.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            Stop / Day {idx + 1}
                          </span>
                          {itinerary.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setItinerary((prev) => prev.filter((x) => x.id !== item.id))
                              }
                              className="text-slate-400 hover:text-rose-600 p-1 rounded cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              setItinerary((prev) =>
                                prev.map((x) =>
                                  x.id === item.id ? { ...x, title: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Title (e.g., Welcome & City Orientation)"
                            className={INPUT_CLS}
                          />
                          <input
                            type="text"
                            value={item.duration}
                            onChange={(e) =>
                              setItinerary((prev) =>
                                prev.map((x) =>
                                  x.id === item.id ? { ...x, duration: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Duration (e.g., 2 hrs)"
                            className={INPUT_CLS}
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={item.description}
                          onChange={(e) =>
                            setItinerary((prev) =>
                              prev.map((x) =>
                                x.id === item.id ? { ...x, description: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Brief description of what happens during this stop or day..."
                          className={TEXTAREA_CLS}
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setItinerary((prev) => [
                          ...prev,
                          { id: `it-${Date.now()}`, title: '', duration: '', description: '' },
                        ])
                      }
                      className="text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Another Stop / Day</span>
                    </button>
                  </div>
                )}

                {/* STEP 4: POLICIES */}
                {activeStep.id === 'policies' && (
                  <div className="space-y-4 max-w-[680px]">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Cancellation Policy
                      </label>
                      <SelectField value={cancellationPolicy} onChange={setCancellationPolicy}>
                        {CANCELLATION_POLICIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                    {cancellationPolicy === 'Custom Policy' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Custom Policy Terms
                        </label>
                        <textarea
                          rows={3}
                          value={customPolicyDetails}
                          onChange={(e) => setCustomPolicyDetails(e.target.value)}
                          placeholder="Specify custom refund and cancellation terms..."
                          className={TEXTAREA_CLS}
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Confirmation Type
                      </label>
                      <SelectField value={confirmationSla} onChange={setConfirmationSla}>
                        <option value="Instant Confirmation">Instant Confirmation</option>
                        <option value="Within 2 Hours">Within 2 Hours</option>
                        <option value="Within 24 Hours">Within 24 Hours</option>
                        <option value="On Request">On Request</option>
                      </SelectField>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Additional Terms & Conditions
                      </label>
                      <textarea
                        rows={3}
                        value={termsNotes}
                        onChange={(e) => setTermsNotes(e.target.value)}
                        placeholder="Rescheduling fees, age restrictions, or voucher validity rules..."
                        className={TEXTAREA_CLS}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 5: VENDOR DETAILS */}
                {activeStep.id === 'vendor' && (
                  <div className="space-y-4 max-w-[680px]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Vendor / Supplier Name
                        </label>
                        <input
                          type="text"
                          value={vendorName}
                          onChange={(e) => setVendorName(e.target.value)}
                          placeholder="e.g., Direct Local Operator"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Vendor Reference #
                        </label>
                        <input
                          type="text"
                          value={vendorReference}
                          onChange={(e) => setVendorReference(e.target.value)}
                          placeholder="e.g., SUP-2026-441"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Vendor Contact (Email or Phone)
                        </label>
                        <input
                          type="text"
                          value={vendorContact}
                          onChange={(e) => setVendorContact(e.target.value)}
                          placeholder="ops@supplier.com"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Vendor Payable ({currencyMeta.code})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vendorPayable}
                          onChange={(e) => setVendorPayable(e.target.value)}
                          placeholder="0.00"
                          className={`${INPUT_CLS} tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 6: BOOKING DETAILS */}
                {activeStep.id === 'booking' && (
                  <div className="space-y-5 max-w-[680px]">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Date of Travel <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Calendar className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="date"
                            value={travelDate}
                            onChange={(e) => setTravelDate(e.target.value)}
                            className={`${INPUT_CLS} pl-9 tabular-nums`}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          End Date
                        </label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className={`${INPUT_CLS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Time Slot
                        </label>
                        <input
                          type="text"
                          value={timeSlot}
                          onChange={(e) => setTimeSlot(e.target.value)}
                          placeholder="10:00 AM"
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Adults</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Age 12+</p>
                        </div>
                        <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setAdults((v) => Math.max(1, v - 1))}
                            className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-9 text-center text-xs font-semibold tabular-nums">
                            {adults}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAdults((v) => Math.min(99, v + 1))}
                            className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Children</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Age 2–11</p>
                        </div>
                        <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setChildren((v) => Math.max(0, v - 1))}
                            className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-9 text-center text-xs font-semibold tabular-nums">
                            {children}
                          </span>
                          <button
                            type="button"
                            onClick={() => setChildren((v) => Math.min(99, v + 1))}
                            className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Total Amount ({currencyMeta.code}) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={totalAmount}
                          onChange={(e) => {
                            setTotalAmount(e.target.value);
                            if (paymentStatus === 'paid') setPaidAmountInput(e.target.value);
                          }}
                          placeholder="0.00"
                          className={`${INPUT_CLS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Payment Status
                        </label>
                        <SelectField
                          value={paymentStatus}
                          onChange={(v) => {
                            const next = v as 'payment_due' | 'partial_paid' | 'paid';
                            setPaymentStatus(next);
                            if (next === 'paid') setPaidAmountInput(String(totalNum));
                            else if (next === 'payment_due') setPaidAmountInput('0');
                            else if (totalNum > 0) setPaidAmountInput(String(Math.round(totalNum * 50) / 100));
                          }}
                        >
                          <option value="payment_due">Payment Due</option>
                          <option value="partial_paid">Partial Paid</option>
                          <option value="paid">Paid in Full</option>
                        </SelectField>
                      </div>
                      {paymentStatus === 'partial_paid' && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Paid Amount ({currencyMeta.code})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={paidAmountInput}
                            onChange={(e) => setPaidAmountInput(e.target.value)}
                            className={`${INPUT_CLS} tabular-nums`}
                          />
                        </div>
                      )}
                    </div>

                    {agents.length > 0 && (
                      <div className="max-w-[340px]">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Assign Booking Agent
                        </label>
                        <SelectField value={assignedAgentId} onChange={setAssignedAgentId}>
                          <option value="">Unassigned</option>
                          {agents.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              {ag.fullName} ({ag.roleName})
                            </option>
                          ))}
                        </SelectField>
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 7: NOTES */}
                {activeStep.id === 'notes' && (
                  <div className="space-y-4 max-w-[680px]">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Internal Operations Notes
                      </label>
                      <textarea
                        rows={4}
                        value={internalNotes}
                        onChange={(e) => setInternalNotes(e.target.value)}
                        placeholder="Internal comments visible only to your admin team..."
                        className={TEXTAREA_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Customer / Voucher Notes
                      </label>
                      <textarea
                        rows={4}
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        placeholder="Notes or special requests shown to the traveler..."
                        className={TEXTAREA_CLS}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 8: CHECKOUT */}
                {activeStep.id === 'checkout' && (
                  <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Lead Traveler Information
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            First Name <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            placeholder="First Name"
                            className={INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Last Name
                          </label>
                          <input
                            type="text"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            placeholder="Last Name"
                            className={INPUT_CLS}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Email Address <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="guest@example.com"
                            className={INPUT_CLS}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Phone Number
                          </label>
                          <div className="flex items-center gap-2">
                            <SelectField
                              value={countryCode}
                              onChange={setCountryCode}
                              className="w-[96px] shrink-0"
                            >
                              {COUNTRY_CODES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </SelectField>
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="Phone number"
                              className={`${INPUT_CLS} flex-1 min-w-0 tabular-nums`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Checkout Review Summary */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-5 space-y-3 text-xs">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white pb-2.5 border-b border-slate-200/70 dark:border-slate-800">
                        Custom Booking Summary
                      </h3>
                      <div className="space-y-2">
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Title</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-100 text-right">
                            {bookingMode === 'flight'
                              ? `${originAirport.toUpperCase()} → ${destinationAirport.toUpperCase()}`
                              : name || '—'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Type</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {bookingMode === 'flight' ? `${cabinClass} Flight` : `${bookingType === 'group' ? 'Group' : 'Private'} · ${productType || 'Custom'}`}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Travel Date</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                            {travelDate} · {timeSlot}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Travelers</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                            {adults} Adult{adults !== 1 ? 's' : ''}{children > 0 ? `, ${children} Child${children !== 1 ? 'ren' : ''}` : ''}
                          </span>
                        </div>
                        {vendorName && (
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Vendor</span>
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {vendorName}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-slate-900 dark:text-white">Total</span>
                          <span className="text-sm font-bold text-[#0b66f5] dark:text-blue-400 tabular-nums">
                            {formatMoney(currencyMeta.code, totalNum)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-[11px] text-emerald-600 dark:text-emerald-400">
                          <span className="inline-flex items-center gap-1">
                            <Check className="w-3 h-3" />
                            Paid
                          </span>
                          <span className="tabular-nums">{formatMoney(currencyMeta.code, resolvedPaid)}</span>
                        </div>
                        {balanceDue > 0 && (
                          <div className="flex justify-between items-center text-[11px] text-amber-600 dark:text-amber-400">
                            <span>Balance Due</span>
                            <span className="tabular-nums">{formatMoney(currencyMeta.code, balanceDue)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Sticky Bottom Footer Actions */}
          <div className="px-5 sm:px-7 lg:px-8 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 flex items-center justify-between gap-3">
            <div>
              {activeStepIndex > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setActiveStepIndex((prev) => Math.max(0, prev - 1));
                  }}
                  disabled={isSubmitting}
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Back
                </button>
              ) : (
                <Link
                  to="/bookings"
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors inline-flex items-center"
                >
                  Cancel
                </Link>
              )}
            </div>

            {activeStepIndex < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleSaveAndContinue}
                className="h-9 px-5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer shadow-xs"
              >
                Save And Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreateCustomBooking}
                disabled={isSubmitting}
                className="h-9 px-5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 disabled:opacity-60 shadow-xs"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create Custom Booking</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
