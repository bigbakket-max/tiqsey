import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronUp,
  ChevronDown,
  AlertCircle,
  Loader2,
  Calendar,
  Clock,
  Ticket,
  Check,
  Search,
  Minus,
  Plus,
  ShieldCheck,
  ArrowLeft,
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

interface ExistingCustomerOption {
  key: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  countryCode: string;
}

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

const DEFAULT_TIME_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:30 PM',
  '02:00 PM',
  '03:30 PM',
  '05:00 PM',
  '06:30 PM',
];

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

function splitFullName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function parsePhoneAndCode(raw: string): { countryCode: string; phone: string } {
  const trimmed = (raw || '').trim();
  for (const code of COUNTRY_CODES) {
    if (trimmed.startsWith(code)) {
      return { countryCode: code, phone: trimmed.slice(code.length).trim() };
    }
  }
  return { countryCode: '+91', phone: trimmed };
}

function formatMoney(code: string, amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${code} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

interface AccordionSectionProps {
  id: string;
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  subtitle?: string;
  children: React.ReactNode;
}

const AccordionSection: React.FC<AccordionSectionProps> = ({
  id,
  title,
  isOpen,
  onToggle,
  subtitle,
  children,
}) => (
  <section
    id={id}
    className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden"
  >
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="w-full flex items-center justify-between gap-3 px-5 sm:px-6 py-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
    >
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">
          {title}
        </h2>
        {subtitle && !isOpen && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {subtitle}
          </p>
        )}
      </div>
      {isOpen ? (
        <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
      ) : (
        <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
      )}
    </button>

    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          <div className="px-5 sm:px-6 pb-5 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </section>
);

const FormRow: React.FC<{
  label: string;
  required?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
}> = ({ label, required, htmlFor, children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-[170px_minmax(0,1fr)] sm:items-center gap-1.5 sm:gap-4">
    <label
      htmlFor={htmlFor}
      className="text-xs font-medium text-slate-700 dark:text-slate-300"
    >
      {label}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </label>
    <div className="min-w-0">{children}</div>
  </div>
);

const RadioOption: React.FC<{
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  description?: string;
}> = ({ name, checked, onChange, label, description }) => (
  <label className="inline-flex items-start gap-2.5 cursor-pointer select-none group">
    <input
      type="radio"
      name={name}
      checked={checked}
      onChange={onChange}
      className="sr-only"
    />
    <span
      className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
        checked
          ? 'border-[#0b66f5] dark:border-blue-400'
          : 'border-slate-300 dark:border-slate-600 group-hover:border-[#0b66f5]/60'
      }`}
    >
      {checked && (
        <span className="w-2 h-2 rounded-full bg-[#0b66f5] dark:bg-blue-400" />
      )}
    </span>
    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-tight">
      {label}
      {description && (
        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
          {description}
        </span>
      )}
    </span>
  </label>
);

const SELECT_CLS =
  'w-full max-w-[360px] h-9 px-3 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 transition-all appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const INPUT_CLS =
  'w-full max-w-[360px] h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 transition-all';

export default function NewOfflineBooking() {
  const navigate = useNavigate();
  const { notify } = useAdminToast();
  const bookingPerms = useAdminPermission('bookings');
  const canAssignAgent = bookingPerms.isSuperAdmin || bookingPerms.canEdit || bookingPerms.canManage;

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Real catalog & directory state
  const catalog = useMemo<Attraction[]>(
    () => POPULAR_ATTRACTIONS.filter((a) => a && a.id && a.name),
    []
  );
  const [agents, setAgents] = useState<AssignableAgentSummary[]>([]);
  const [existingCustomers, setExistingCustomers] = useState<ExistingCustomerOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');

  // Accordion open state (all open by default matching the reference layout)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    product: true,
    travelDate: true,
    inventory: true,
    thirdParty: true,
    customer: true,
    traveler: true,
    salesOwner: true,
  });

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // 1. Product Information
  const [isForAgent, setIsForAgent] = useState<'no' | 'yes'>('no');
  const [partnerAgentId, setPartnerAgentId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [currency, setCurrency] = useState('USD');

  // 2. Date of Travel
  const [travelDate, setTravelDate] = useState(todayStr);
  const [timeSlot, setTimeSlot] = useState('10:00 AM');

  // 3. Inventory Details
  const [adultCount, setAdultCount] = useState(1);
  const [childCount, setChildCount] = useState(0);
  const [customAdultPrice, setCustomAdultPrice] = useState('');
  const [paymentState, setPaymentState] = useState<'payment_due' | 'partial_paid' | 'paid'>(
    'payment_due'
  );
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [notes, setNotes] = useState('');

  // 4. Third Party Services
  const [enableRefundProtect, setEnableRefundProtect] = useState<'no' | 'yes'>('no');

  // 5. Customer Details
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('new');
  const [selectedCustomerKey, setSelectedCustomerKey] = useState('');

  // 6. Traveler Information
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');

  // 7. Sales Owner
  const [salesOwnerId, setSalesOwnerId] = useState('');
  const [teamLeadId, setTeamLeadId] = useState('');
  const [categoryManagerId, setCategoryManagerId] = useState('');

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load real assignable agents & real existing customers from backend / local cache
  useEffect(() => {
    let active = true;

    fetchAssignableAgents()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setAgents(list);
        }
      })
      .catch(() => {
        // Silently keep empty list if unavailable
      });

    const loadCustomers = async () => {
      const seen = new Map<string, ExistingCustomerOption>();
      const register = (nameRaw: string, emailRaw: string, phoneRaw: string) => {
        const cleanEmail = (emailRaw || '').trim();
        const cleanName = (nameRaw || '').trim();
        if (!cleanEmail && !cleanName) return;
        const key = (cleanEmail || cleanName).toLowerCase();
        if (seen.has(key)) return;
        const { firstName: fName, lastName: lName } = splitFullName(cleanName);
        const { countryCode: cc, phone: num } = parsePhoneAndCode(phoneRaw);
        seen.set(key, {
          key,
          firstName: fName,
          lastName: lName,
          fullName: cleanName || cleanEmail,
          email: cleanEmail,
          phone: num,
          countryCode: cc,
        });
      };

      try {
        const res = await fetchJsonSafely<{ bookings?: Array<Record<string, any>> }>('/api/bookings');
        if (res.isJson && res.ok && Array.isArray(res.data?.bookings)) {
          for (const b of res.data.bookings) {
            register(b.customerName || b.guest_name, b.customerEmail || b.guest_email, b.customerPhone || b.guest_phone);
          }
        }
      } catch {
        // Fall through to cached bookings
      }

      try {
        const cached = localStorage.getItem('tiqsey_admin_bookings');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            for (const b of parsed) {
              register(b.customerName || b.guest_name, b.customerEmail || b.guest_email, b.customerPhone || b.guest_phone);
            }
          }
        }
      } catch {
        // Ignore parse issues
      }

      if (active) {
        setExistingCustomers(Array.from(seen.values()));
      }
    };

    void loadCustomers();
    return () => {
      active = false;
    };
  }, []);

  const selectedProduct = useMemo(
    () => catalog.find((a) => a.id === selectedProductId) || null,
    [catalog, selectedProductId]
  );

  const variantOptions = useMemo(() => {
    if (!selectedProduct) return [];
    const list = (selectedProduct.variants || [])
      .map((v) => v?.name)
      .filter((n): n is string => Boolean(n && n.trim()));
    if (list.length === 0) {
      return ['General Admission Ticket'];
    }
    return list;
  }, [selectedProduct]);

  const productType = selectedProduct
    ? selectedProduct.category || 'Attraction Ticket'
    : '—';

  const handleProductChange = (nextId: string) => {
    setSelectedProductId(nextId);
    setSelectedVariant('');
    setCustomAdultPrice('');
    const found = catalog.find((a) => a.id === nextId);
    if (found) {
      if (found.currency && CURRENCY_OPTIONS.some((c) => c.code === found.currency)) {
        setCurrency(found.currency);
      }
      const base = Number(found.discountPrice ?? found.price ?? 0);
      if (base > 0) {
        setCustomAdultPrice(String(Math.round(base * 100) / 100));
      }
    }
  };

  const handleSelectExistingCustomer = (custKey: string) => {
    setSelectedCustomerKey(custKey);
    const found = existingCustomers.find((c) => c.key === custKey);
    if (!found) return;
    setFirstName(found.firstName);
    setLastName(found.lastName);
    setEmail(found.email);
    setCountryCode(found.countryCode);
    setPhone(found.phone);
  };

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return existingCustomers;
    return existingCustomers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [existingCustomers, customerSearch]);

  // Pricing calculation
  const baseUnitPrice = useMemo(() => {
    const override = parseFloat(customAdultPrice);
    if (!isNaN(override) && override >= 0) return override;
    if (!selectedProduct) return 0;
    const matchedVar = selectedProduct.variants?.find((v) => v.name === selectedVariant);
    return Number(matchedVar?.basePrice ?? selectedProduct.discountPrice ?? selectedProduct.price ?? 0);
  }, [customAdultPrice, selectedProduct, selectedVariant]);

  const childUnitPrice = useMemo(() => Math.round(baseUnitPrice * 0.7 * 100) / 100, [baseUnitPrice]);
  const ticketsSubtotal = useMemo(
    () => adultCount * baseUnitPrice + childCount * childUnitPrice,
    [adultCount, baseUnitPrice, childCount, childUnitPrice]
  );
  const refundProtectFee = useMemo(
    () => (enableRefundProtect === 'yes' ? Math.round(ticketsSubtotal * 0.1 * 100) / 100 : 0),
    [enableRefundProtect, ticketsSubtotal]
  );
  const grandTotal = useMemo(
    () => Math.round((ticketsSubtotal + refundProtectFee) * 100) / 100,
    [ticketsSubtotal, refundProtectFee]
  );

  const resolvedPaidAmount = useMemo(() => {
    if (paymentState === 'paid') return grandTotal;
    if (paymentState === 'partial_paid') {
      const parsed = parseFloat(paidAmountInput);
      return !isNaN(parsed) && parsed > 0 ? Math.min(grandTotal, parsed) : 0;
    }
    return 0;
  }, [paymentState, grandTotal, paidAmountInput]);

  const currencyMeta = CURRENCY_OPTIONS.find((c) => c.code === currency) || CURRENCY_OPTIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedProduct) {
      setErrorMessage('Please select a Product Name in Product Information.');
      setOpenSections((prev) => ({ ...prev, product: true }));
      return;
    }
    if (!selectedVariant) {
      setErrorMessage('Please select a Variant before creating the booking.');
      setOpenSections((prev) => ({ ...prev, product: true }));
      return;
    }
    if (!travelDate) {
      setErrorMessage('Please select a Date of Travel.');
      setOpenSections((prev) => ({ ...prev, travelDate: true }));
      return;
    }
    if (adultCount + childCount < 1) {
      setErrorMessage('At least 1 traveler is required.');
      setOpenSections((prev) => ({ ...prev, inventory: true }));
      return;
    }
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    if (!fullName) {
      setErrorMessage('Please enter the traveler First Name.');
      setOpenSections((prev) => ({ ...prev, traveler: true }));
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid traveler Email address.');
      setOpenSections((prev) => ({ ...prev, traveler: true }));
      return;
    }

    if (paymentState === 'partial_paid') {
      const parsed = parseFloat(paidAmountInput);
      if (isNaN(parsed) || parsed <= 0 || parsed > grandTotal) {
        setErrorMessage('Partial paid amount must be greater than 0 and not exceed the total.');
        setOpenSections((prev) => ({ ...prev, inventory: true }));
        return;
      }
    }

    const ids = generateOrderIds();
    const totalTravelers = adultCount + childCount;
    const assignedAgentId = salesOwnerId || partnerAgentId || '';
    const assignedAgent = agents.find((a) => a.id === assignedAgentId);
    const teamLead = agents.find((a) => a.id === teamLeadId);
    const categoryMgr = agents.find((a) => a.id === categoryManagerId);

    const passengers: Array<{ name: string; type: 'Adult' | 'Child' }> = [
      { name: fullName, type: 'Adult' },
    ];
    for (let i = 1; i < adultCount; i += 1) {
      passengers.push({ name: `Adult Guest ${i + 1}`, type: 'Adult' });
    }
    for (let i = 0; i < childCount; i += 1) {
      passengers.push({ name: `Child Guest ${i + 1}`, type: 'Child' });
    }

    const metaNotesParts: string[] = [];
    if (notes.trim()) metaNotesParts.push(notes.trim());
    if (isForAgent === 'yes' && partnerAgentId) {
      const pa = agents.find((a) => a.id === partnerAgentId);
      metaNotesParts.push(`Agent Booking: ${pa?.fullName || partnerAgentId}`);
    }
    if (enableRefundProtect === 'yes') {
      metaNotesParts.push(`Refund Protect: Enabled (+${formatMoney(currencyMeta.code, refundProtectFee)})`);
    }
    if (teamLead) metaNotesParts.push(`Team Lead: ${teamLead.fullName}`);
    if (categoryMgr) metaNotesParts.push(`Category Manager: ${categoryMgr.fullName}`);

    const bookingStatus =
      paymentState === 'paid'
        ? 'confirmed'
        : paymentState === 'partial_paid'
        ? 'pending'
        : 'payment_due';

    const newBooking = {
      id: ids.id,
      orderId: ids.orderId,
      order_number: ids.orderId,
      bookingRef: ids.pnr,
      pnr_number: ids.pnr,
      attractionId: selectedProduct.id,
      attractionName: selectedProduct.name,
      attractionImageUrl: selectedProduct.imageUrl || undefined,
      city: selectedProduct.city || '',
      variant: selectedVariant,
      customerName: fullName,
      customerEmail: trimmedEmail,
      customerPhone: phone.trim() ? `${countryCode} ${phone.trim()}` : '',
      bookingDate: travelDate,
      timeslot: timeSlot || '10:00 AM',
      travelers: totalTravelers,
      children: childCount,
      totalPrice: grandTotal,
      collectedAmount: resolvedPaidAmount,
      paidAmount: resolvedPaidAmount,
      paymentCurrency: currencyMeta.code,
      paymentPrice: grandTotal,
      paymentSymbol: currencyMeta.symbol,
      paymentMethod: 'offline',
      paymentStatus: paymentState,
      status: bookingStatus,
      source: isForAgent === 'yes' ? 'Agent Offline Booking' : 'Offline Booking',
      type: 'Owned',
      review: 'Without Review',
      vendorName: '',
      vendorPayable: null as number | null,
      vendorCurrency: '',
      notes: metaNotesParts.join(' | '),
      createdAt: formatCreatedAtLabel(new Date()),
      assignedAgentId: assignedAgent?.id || '',
      assignedAgentName: assignedAgent?.fullName || '',
      assignedAgentEmail: assignedAgent?.email || '',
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
        const postRes = await fetchJsonSafely<{ ok?: boolean; error?: string; supabaseSynced?: boolean }>(
          '/api/bookings',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newBooking),
          }
        );
        if (postRes.isJson && postRes.ok) {
          saved = true;
        } else if (postRes.isJson && postRes.status === 409) {
          setErrorMessage(postRes.data?.error || 'Duplicate booking detected.');
          return;
        }
      } catch {
        // Fallback to local cache + Supabase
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

      // Assign agent via PATCH when supported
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

      // Keep local admin bookings cache synced immediately
      try {
        const raw = localStorage.getItem('tiqsey_admin_bookings');
        const list = raw ? JSON.parse(raw) : [];
        const updated = [newBooking, ...(Array.isArray(list) ? list.filter((b: any) => b.id !== newBooking.id) : [])];
        localStorage.setItem('tiqsey_admin_bookings', JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }

      notify(
        'success',
        `Order ${newBooking.orderId} (${newBooking.pnr_number}) has been saved.`,
        { title: 'Offline Booking Created' }
      );
      navigate('/bookings');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not create offline booking. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-[1440px] mx-auto pb-16 space-y-4 font-sans"
    >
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
            New Offline Booking
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/bookings"
              aria-label="Back to Orders"
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0b66f5] hover:text-[#0b66f5] dark:hover:border-blue-400 dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              New Booking
            </h1>
          </div>
        </div>
      </div>

      {/* Inline Validation / Error Banner */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            role="alert"
            className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
        {/* Left: Accordion Form Sections */}
        <div className="space-y-4 min-w-0">
          {/* 1. Product Information */}
          <AccordionSection
            id="section-product"
            title="Product Information"
            isOpen={openSections.product}
            onToggle={() => toggleSection('product')}
            subtitle={selectedProduct ? `${selectedProduct.name}${selectedVariant ? ` · ${selectedVariant}` : ''}` : undefined}
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Is this booking for an Agent?
                </p>
                <div className="flex flex-col gap-2">
                  <RadioOption
                    name="isForAgent"
                    checked={isForAgent === 'no'}
                    onChange={() => {
                      setIsForAgent('no');
                      setPartnerAgentId('');
                    }}
                    label="No"
                  />
                  <RadioOption
                    name="isForAgent"
                    checked={isForAgent === 'yes'}
                    onChange={() => setIsForAgent('yes')}
                    label="Yes"
                  />
                </div>
              </div>

              {isForAgent === 'yes' && (
                <FormRow label="Select Agent" htmlFor="partner-agent">
                  <div className="relative max-w-[360px]">
                    <select
                      id="partner-agent"
                      value={partnerAgentId}
                      onChange={(e) => setPartnerAgentId(e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="">Select...</option>
                      {agents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.fullName} ({ag.roleName})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </FormRow>
              )}

              <FormRow label="Product Name" required htmlFor="product-name">
                <div className="relative max-w-[360px]">
                  <select
                    id="product-name"
                    value={selectedProductId}
                    onChange={(e) => handleProductChange(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select...</option>
                    {catalog.map((attr) => (
                      <option key={attr.id} value={attr.id}>
                        {attr.name} {attr.city ? `(${attr.city})` : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </FormRow>

              <FormRow label="Product Type">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {productType}
                </span>
              </FormRow>

              <FormRow label="Variant" required htmlFor="product-variant">
                <div className="relative max-w-[360px]">
                  <select
                    id="product-variant"
                    value={selectedVariant}
                    onChange={(e) => {
                      const nextVar = e.target.value;
                      setSelectedVariant(nextVar);
                      if (selectedProduct) {
                        const matched = selectedProduct.variants?.find((v) => v.name === nextVar);
                        const price = Number(
                          matched?.basePrice ?? selectedProduct.discountPrice ?? selectedProduct.price ?? 0
                        );
                        if (price > 0) {
                          setCustomAdultPrice(String(Math.round(price * 100) / 100));
                        }
                      }
                    }}
                    disabled={!selectedProduct}
                    className={SELECT_CLS}
                  >
                    <option value="">Select...</option>
                    {variantOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </FormRow>

              <FormRow label="Booking Currency" htmlFor="booking-currency">
                <div className="relative max-w-[360px]">
                  <select
                    id="booking-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {CURRENCY_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </FormRow>
            </div>
          </AccordionSection>

          {/* 2. Date of Travel */}
          <AccordionSection
            id="section-travel-date"
            title="Date of Travel"
            isOpen={openSections.travelDate}
            onToggle={() => toggleSection('travelDate')}
            subtitle={selectedVariant ? `${travelDate} · ${timeSlot}` : 'Please select the variant first'}
          >
            {!selectedVariant ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Please select the variant first
              </p>
            ) : (
              <div className="space-y-4">
                <FormRow label="Travel Date" required htmlFor="travel-date">
                  <div className="relative max-w-[240px]">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="travel-date"
                      type="date"
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                </FormRow>

                <FormRow label="Time Slot" htmlFor="time-slot">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {DEFAULT_TIME_SLOTS.map((slot) => {
                        const active = timeSlot === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setTimeSlot(slot)}
                            className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                              active
                                ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300 font-semibold'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-[#0b66f5]/60'
                            }`}
                          >
                            <Clock className="w-3 h-3 opacity-70" />
                            <span>{slot}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </FormRow>
              </div>
            )}
          </AccordionSection>

          {/* 3. Inventory Details */}
          <AccordionSection
            id="section-inventory"
            title="Inventory Details"
            isOpen={openSections.inventory}
            onToggle={() => toggleSection('inventory')}
            subtitle={selectedVariant ? `${adultCount} Adult${adultCount !== 1 ? 's' : ''}${childCount > 0 ? `, ${childCount} Child${childCount !== 1 ? 'ren' : ''}` : ''}` : 'Please select the variant first'}
          >
            {!selectedVariant ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Please select the variant first
              </p>
            ) : (
              <div className="space-y-4">
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden max-w-[680px]">
                  {/* Adult Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900">
                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Adult
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatMoney(currencyMeta.code, baseUnitPrice)} per guest
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setAdultCount((c) => Math.max(1, c - 1))}
                          aria-label="Decrease adults"
                          className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                          {adultCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAdultCount((c) => Math.min(99, c + 1))}
                          aria-label="Increase adults"
                          className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums min-w-[92px] text-right">
                        {formatMoney(currencyMeta.code, adultCount * baseUnitPrice)}
                      </span>
                    </div>
                  </div>

                  {/* Child Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900">
                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Child
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatMoney(currencyMeta.code, childUnitPrice)} per guest
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setChildCount((c) => Math.max(0, c - 1))}
                          aria-label="Decrease children"
                          className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                          {childCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setChildCount((c) => Math.min(99, c + 1))}
                          aria-label="Increase children"
                          className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums min-w-[92px] text-right">
                        {formatMoney(currencyMeta.code, childCount * childUnitPrice)}
                      </span>
                    </div>
                  </div>
                </div>

                <FormRow label={`Unit Price (${currencyMeta.code})`} htmlFor="unit-price">
                  <input
                    id="unit-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={customAdultPrice}
                    onChange={(e) => setCustomAdultPrice(e.target.value)}
                    placeholder="0.00"
                    className={`${INPUT_CLS} max-w-[180px] tabular-nums`}
                  />
                </FormRow>

                <FormRow label="Payment Status" htmlFor="payment-status">
                  <div className="relative max-w-[240px]">
                    <select
                      id="payment-status"
                      value={paymentState}
                      onChange={(e) => {
                        const next = e.target.value as 'payment_due' | 'partial_paid' | 'paid';
                        setPaymentState(next);
                        if (next === 'paid') setPaidAmountInput(String(grandTotal));
                        else if (next === 'payment_due') setPaidAmountInput('0');
                        else if (grandTotal > 0) setPaidAmountInput(String(Math.round(grandTotal * 50) / 100));
                      }}
                      className={SELECT_CLS}
                    >
                      <option value="payment_due">Payment Due</option>
                      <option value="partial_paid">Partial Paid</option>
                      <option value="paid">Paid in Full</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </FormRow>

                {paymentState === 'partial_paid' && (
                  <FormRow label={`Paid Amount (${currencyMeta.code})`} required htmlFor="paid-amount">
                    <input
                      id="paid-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={paidAmountInput}
                      onChange={(e) => setPaidAmountInput(e.target.value)}
                      className={`${INPUT_CLS} max-w-[180px] tabular-nums`}
                    />
                  </FormRow>
                )}

                <FormRow label="Internal Notes" htmlFor="booking-notes">
                  <textarea
                    id="booking-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Special requests, pickup details, or payment reference..."
                    className="w-full max-w-[460px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 resize-none"
                  />
                </FormRow>
              </div>
            )}
          </AccordionSection>

          {/* 4. Third Party Services */}
          <AccordionSection
            id="section-third-party"
            title="Third Party Services"
            isOpen={openSections.thirdParty}
            onToggle={() => toggleSection('thirdParty')}
            subtitle={enableRefundProtect === 'yes' ? 'Refund Protect Enabled' : 'No add-ons'}
          >
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Enable Refund Protect?
              </p>
              <div className="flex flex-col gap-2">
                <RadioOption
                  name="refundProtect"
                  checked={enableRefundProtect === 'no'}
                  onChange={() => setEnableRefundProtect('no')}
                  label="No"
                />
                <RadioOption
                  name="refundProtect"
                  checked={enableRefundProtect === 'yes'}
                  onChange={() => setEnableRefundProtect('yes')}
                  label="Yes"
                  description="Adds refundable booking protection (+10% of ticket subtotal)"
                />
              </div>
            </div>
          </AccordionSection>

          {/* 5. Customer Details */}
          <AccordionSection
            id="section-customer"
            title="Customer Details"
            isOpen={openSections.customer}
            onToggle={() => toggleSection('customer')}
            subtitle={customerMode === 'existing' ? 'Existing Customer' : 'New Customer'}
          >
            <div className="space-y-3.5">
              <div className="flex flex-col gap-2.5">
                <RadioOption
                  name="customerMode"
                  checked={customerMode === 'existing'}
                  onChange={() => setCustomerMode('existing')}
                  label="Select An Existing Customer"
                />
                <RadioOption
                  name="customerMode"
                  checked={customerMode === 'new'}
                  onChange={() => {
                    setCustomerMode('new');
                    setSelectedCustomerKey('');
                  }}
                  label="Create A New Customer"
                />
              </div>

              {customerMode === 'existing' && (
                <div className="pt-2 space-y-2.5 max-w-[420px]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Filter customers by name or email..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5]"
                    />
                  </div>
                  <div className="relative">
                    <select
                      aria-label="Choose an existing customer"
                      value={selectedCustomerKey}
                      onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                      className={`${SELECT_CLS} max-w-none`}
                    >
                      <option value="">
                        {filteredCustomers.length > 0
                          ? `Select customer (${filteredCustomers.length})...`
                          : 'No existing customers found'}
                      </option>
                      {filteredCustomers.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.fullName} {c.email ? `— ${c.email}` : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              )}
            </div>
          </AccordionSection>

          {/* 6. Traveler Information */}
          <AccordionSection
            id="section-traveler"
            title="Traveler Information"
            isOpen={openSections.traveler}
            onToggle={() => toggleSection('traveler')}
            subtitle={firstName || email ? `${firstName} ${lastName} ${email ? `· ${email}` : ''}`.trim() : undefined}
          >
            <div className="space-y-3.5">
              <FormRow label="First Name" required htmlFor="traveler-first-name">
                <input
                  id="traveler-first-name"
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First Name"
                  className={INPUT_CLS}
                />
              </FormRow>

              <FormRow label="Last Name" htmlFor="traveler-last-name">
                <input
                  id="traveler-last-name"
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last Name"
                  className={INPUT_CLS}
                />
              </FormRow>

              <FormRow label="Email" required htmlFor="traveler-email">
                <input
                  id="traveler-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className={INPUT_CLS}
                />
              </FormRow>

              <FormRow label="Phone" htmlFor="traveler-phone">
                <div className="flex items-center gap-2 max-w-[360px]">
                  <div className="relative w-[84px] shrink-0">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-full h-9 pl-2.5 pr-6 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 appearance-none cursor-pointer focus:outline-none focus:border-[#0b66f5]"
                    >
                      {COUNTRY_CODES.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                  </div>
                  <input
                    id="traveler-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone number"
                    className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                  />
                </div>
              </FormRow>
            </div>
          </AccordionSection>

          {/* 7. Sales Owner */}
          <AccordionSection
            id="section-sales-owner"
            title="Sales Owner"
            isOpen={openSections.salesOwner}
            onToggle={() => toggleSection('salesOwner')}
          >
            <div className="space-y-3.5">
              <FormRow label="Sales Owner" htmlFor="sales-owner">
                <div className="relative max-w-[360px]">
                  <select
                    id="sales-owner"
                    value={salesOwnerId}
                    onChange={(e) => setSalesOwnerId(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select...</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.fullName} ({ag.roleName})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </FormRow>

              <FormRow label="Team Lead" htmlFor="team-lead">
                <div className="relative max-w-[360px]">
                  <select
                    id="team-lead"
                    value={teamLeadId}
                    onChange={(e) => setTeamLeadId(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select...</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.fullName} ({ag.roleName})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </FormRow>

              <FormRow label="Category Manager" htmlFor="category-manager">
                <div className="relative max-w-[360px]">
                  <select
                    id="category-manager"
                    value={categoryManagerId}
                    onChange={(e) => setCategoryManagerId(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select...</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.fullName} ({ag.roleName})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </FormRow>
            </div>
          </AccordionSection>
        </div>

        {/* Right: Sticky New Booking Summary */}
        <aside className="lg:sticky lg:top-4 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white text-center pb-3 border-b border-slate-100 dark:border-slate-800">
            New Booking Summary
          </h2>

          {/* Product Details */}
          <div className="space-y-2 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Product Details
            </p>
            {selectedProduct ? (
              <div className="flex flex-col items-center gap-2">
                {selectedProduct.imageUrl ? (
                  <img
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center">
                    <Ticket className="w-5 h-5" />
                  </div>
                )}
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                  {selectedProduct.name}
                </p>
                {selectedProduct.city && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedProduct.city}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500">—</p>
            )}
          </div>

          {/* Variant */}
          <div className="space-y-1 text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Variant
            </p>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {selectedVariant || '—'}
            </p>
          </div>

          {/* Dynamic Breakdown once variant is selected */}
          {selectedVariant && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                <span>Travel Date</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                  {travelDate}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                <span>Time Slot</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {timeSlot}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                <span>Adults × {adultCount}</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                  {formatMoney(currencyMeta.code, adultCount * baseUnitPrice)}
                </span>
              </div>
              {childCount > 0 && (
                <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                  <span>Children × {childCount}</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatMoney(currencyMeta.code, childCount * childUnitPrice)}
                  </span>
                </div>
              )}
              {enableRefundProtect === 'yes' && (
                <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Refund Protect
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatMoney(currencyMeta.code, refundProtectFee)}
                  </span>
                </div>
              )}

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">Total</span>
                <span className="text-sm font-bold text-[#0b66f5] dark:text-blue-400 tabular-nums">
                  {formatMoney(currencyMeta.code, grandTotal)}
                </span>
              </div>

              {paymentState !== 'payment_due' && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    Paid
                  </span>
                  <span className="tabular-nums">
                    {formatMoney(currencyMeta.code, resolvedPaidAmount)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Create Booking Button */}
          <div className="pt-2 space-y-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-10 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-xs"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Create Booking</span>
            </button>
            <Link
              to="/bookings"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium transition-colors inline-flex items-center justify-center"
            >
              Cancel
            </Link>
          </div>
        </aside>
      </div>
    </form>
  );
}
