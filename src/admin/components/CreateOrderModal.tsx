import React, { useState, useEffect, useMemo } from 'react';
import { X, Calendar, User, Coins, Ticket, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { POPULAR_ATTRACTIONS } from '../../data/mockData';
import type { AssignableAgentSummary } from '../utils/agentsClient';

export type CreateOrderMode = 'offline' | 'custom';

export interface CreatedOrderPayload {
  id: string;
  orderId: string;
  order_number: string;
  bookingRef: string;
  pnr_number: string;
  attractionId: string;
  attractionName: string;
  attractionImageUrl?: string;
  city: string;
  variant: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  bookingDate: string;
  timeslot: string;
  travelers: number;
  children: number;
  totalPrice: number;
  collectedAmount: number;
  paidAmount: number;
  paymentCurrency: string;
  paymentPrice: number;
  paymentSymbol: string;
  paymentMethod: 'offline' | 'custom';
  paymentStatus: 'paid' | 'partial_paid' | 'payment_due';
  status: 'confirmed' | 'pending' | 'payment_due';
  source: 'Offline Booking' | 'Custom Booking';
  vendorName: string;
  vendorPayable: string;
  vendorCurrency: string;
  notes: string;
  createdAt: string;
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentEmail?: string;
  passengers: Array<{ name: string; type: 'Adult' | 'Child' }>;
}

const CURRENCY_OPTIONS: Array<{ code: string; symbol: string; label: string }> = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'AED', symbol: 'AED ', label: 'AED' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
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

export default function CreateOrderModal({
  mode,
  isOpen,
  onClose,
  onSubmit,
  assignableAgents,
  canAssignAgent,
}: {
  mode: CreateOrderMode;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: CreatedOrderPayload) => Promise<{ ok: boolean; error?: string }>;
  assignableAgents: AssignableAgentSummary[];
  canAssignAgent: boolean;
}) {
  const catalog = useMemo(
    () => POPULAR_ATTRACTIONS.filter((a) => a && a.id && a.name).slice(0, 150),
    [isOpen]
  );

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [selectedAttractionId, setSelectedAttractionId] = useState('');
  const [activityName, setActivityName] = useState('');
  const [city, setCity] = useState('');
  const [variant, setVariant] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [bookingDate, setBookingDate] = useState(todayStr);
  const [timeslot, setTimeslot] = useState('10:00 AM');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);

  const [currency, setCurrency] = useState('USD');
  const [totalAmount, setTotalAmount] = useState('');
  const [paymentState, setPaymentState] = useState<'paid' | 'partial_paid' | 'payment_due'>('payment_due');
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [vendorName, setVendorName] = useState('');
  const [vendorPayable, setVendorPayable] = useState('');
  const [assignedAgentId, setAssignedAgentId] = useState('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsSubmitting(false);
    setBookingDate(todayStr);
    setTimeslot('10:00 AM');
    setAdults(2);
    setChildren(0);
    setCurrency('USD');
    setPaymentState('payment_due');
    setPaidAmountInput('0');
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setVendorName('');
    setVendorPayable('');
    setAssignedAgentId('');
    setNotes('');

    if (mode === 'offline' && catalog.length > 0) {
      const first = catalog[0];
      setSelectedAttractionId(first.id);
      setActivityName(first.name);
      setCity(first.city || '');
      setVariant(first.variants?.[0]?.name || 'General Admission Tickets');
      setImageUrl(first.imageUrl || '');
      if (first.currency && CURRENCY_OPTIONS.some((c) => c.code === first.currency)) {
        setCurrency(first.currency);
      }
      const basePrice = Number(first.discountPrice ?? first.price ?? 0);
      setTotalAmount(basePrice > 0 ? String(Math.round(basePrice * 2)) : '');
    } else {
      setSelectedAttractionId('');
      setActivityName('');
      setCity('');
      setVariant('Custom Package');
      setImageUrl('');
      setTotalAmount('');
    }
  }, [isOpen, mode, catalog, todayStr]);

  const handleSelectAttraction = (attrId: string) => {
    setSelectedAttractionId(attrId);
    const found = catalog.find((a) => a.id === attrId);
    if (!found) return;
    setActivityName(found.name);
    setCity(found.city || '');
    setVariant(found.variants?.[0]?.name || 'General Admission Tickets');
    setImageUrl(found.imageUrl || '');
    if (found.currency && CURRENCY_OPTIONS.some((c) => c.code === found.currency)) {
      setCurrency(found.currency);
    }
    const unitPrice = Number(found.discountPrice ?? found.price ?? 0);
    if (unitPrice > 0) {
      const computed = unitPrice * Math.max(1, adults) + unitPrice * 0.7 * Math.max(0, children);
      setTotalAmount(String(Math.round(computed)));
      if (paymentState === 'paid') {
        setPaidAmountInput(String(Math.round(computed)));
      }
    }
  };

  const handlePaymentStateChange = (next: 'paid' | 'partial_paid' | 'payment_due') => {
    setPaymentState(next);
    const totalNum = parseFloat(totalAmount) || 0;
    if (next === 'paid') {
      setPaidAmountInput(String(totalNum));
    } else if (next === 'payment_due') {
      setPaidAmountInput('0');
    } else if (next === 'partial_paid' && totalNum > 0) {
      const currentPaid = parseFloat(paidAmountInput) || 0;
      if (currentPaid <= 0 || currentPaid >= totalNum) {
        setPaidAmountInput(String(Math.round(totalNum * 0.5)));
      }
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedTitle = activityName.trim();
    const trimmedName = customerName.trim();
    const trimmedEmail = customerEmail.trim();
    const totalNum = parseFloat(totalAmount);

    if (!trimmedTitle) {
      setError('Please select or enter an activity name.');
      return;
    }
    if (!trimmedName) {
      setError('Please enter the customer full name.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid customer email address.');
      return;
    }
    if (!bookingDate) {
      setError('Please select a date of travel.');
      return;
    }
    if (isNaN(totalNum) || totalNum < 0) {
      setError('Please enter a valid total amount.');
      return;
    }

    let resolvedPaid = 0;
    if (paymentState === 'paid') {
      resolvedPaid = totalNum;
    } else if (paymentState === 'partial_paid') {
      const parsed = parseFloat(paidAmountInput);
      if (isNaN(parsed) || parsed <= 0 || parsed > totalNum) {
        setError('Partial paid amount must be greater than 0 and not exceed the total amount.');
        return;
      }
      resolvedPaid = parsed;
    }

    const currencyMeta = CURRENCY_OPTIONS.find((c) => c.code === currency) || CURRENCY_OPTIONS[0];
    const ids = generateOrderIds();
    const selectedAgent = assignableAgents.find((a) => a.id === assignedAgentId);
    const totalTravelers = Math.max(1, Number(adults) + Number(children));

    const passengers: Array<{ name: string; type: 'Adult' | 'Child' }> = [
      { name: trimmedName, type: 'Adult' },
    ];
    for (let i = 1; i < Math.max(1, adults); i += 1) {
      passengers.push({ name: `Adult Guest ${i + 1}`, type: 'Adult' });
    }
    for (let i = 0; i < Math.max(0, children); i += 1) {
      passengers.push({ name: `Child Guest ${i + 1}`, type: 'Child' });
    }

    const nextStatus: 'confirmed' | 'pending' | 'payment_due' =
      paymentState === 'paid'
        ? 'confirmed'
        : paymentState === 'partial_paid'
        ? 'pending'
        : 'payment_due';

    const payload: CreatedOrderPayload = {
      id: ids.id,
      orderId: ids.orderId,
      order_number: ids.orderId,
      bookingRef: ids.pnr,
      pnr_number: ids.pnr,
      attractionId:
        mode === 'offline' && selectedAttractionId
          ? selectedAttractionId
          : `custom-${Date.now()}`,
      attractionName: trimmedTitle,
      attractionImageUrl: imageUrl.trim() || undefined,
      city: city.trim() || 'Custom Destination',
      variant: variant.trim() || (mode === 'offline' ? 'General Admission Tickets' : 'Custom Package'),
      customerName: trimmedName,
      customerEmail: trimmedEmail,
      customerPhone: customerPhone.trim(),
      bookingDate,
      timeslot: timeslot.trim() || '10:00 AM',
      travelers: totalTravelers,
      children: Math.max(0, Number(children)),
      totalPrice: totalNum,
      collectedAmount: resolvedPaid,
      paidAmount: resolvedPaid,
      paymentCurrency: currencyMeta.code,
      paymentPrice: totalNum,
      paymentSymbol: currencyMeta.symbol,
      paymentMethod: mode,
      paymentStatus: paymentState,
      status: nextStatus,
      source: mode === 'offline' ? 'Offline Booking' : 'Custom Booking',
      vendorName: vendorName.trim(),
      vendorPayable: vendorPayable.trim() ? `${currencyMeta.code} ${parseFloat(vendorPayable).toFixed(2)}` : '--',
      vendorCurrency: vendorPayable.trim() ? currencyMeta.code : '',
      notes: notes.trim(),
      createdAt: formatCreatedAtLabel(new Date()),
      assignedAgentId: selectedAgent?.id || '',
      assignedAgentName: selectedAgent?.fullName || '',
      assignedAgentEmail: selectedAgent?.email || '',
      passengers,
    };

    setIsSubmitting(true);
    try {
      const result = await onSubmit(payload);
      if (!result.ok) {
        setError(result.error || 'Could not create order. Please try again.');
        return;
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unexpected error while creating order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 font-sans">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isSubmitting && onClose()}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-order-modal-title"
            className="relative z-10 w-full max-w-[640px] max-h-[92vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center shrink-0">
                  {mode === 'offline' ? (
                    <Ticket className="w-4.5 h-4.5" />
                  ) : (
                    <Sparkles className="w-4.5 h-4.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2
                    id="create-order-modal-title"
                    className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight truncate"
                  >
                    {mode === 'offline' ? 'New Offline Booking' : 'New Custom Booking'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {mode === 'offline'
                      ? 'Record a phone, walk-in, or partner booking from your catalog'
                      : 'Create a bespoke itinerary or custom-priced order'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
              {error && (
                <div
                  role="alert"
                  className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Activity Details */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Ticket className="w-3.5 h-3.5 text-[#0b66f5]" />
                  <span>Activity Details</span>
                </div>

                {mode === 'offline' ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Select Activity *
                      </label>
                      <select
                        value={selectedAttractionId}
                        onChange={(e) => handleSelectAttraction(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                      >
                        <option value="">Choose an activity...</option>
                        {catalog.map((attr) => (
                          <option key={attr.id} value={attr.id}>
                            {attr.name} ({attr.city})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Custom Activity / Package Title *
                    </label>
                    <input
                      type="text"
                      value={activityName}
                      onChange={(e) => setActivityName(e.target.value)}
                      placeholder="e.g., Private Dubai Desert Safari & Dinner"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Destination City
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Paris, Dubai, Tokyo"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Variant / Ticket Option
                    </label>
                    <input
                      type="text"
                      value={variant}
                      onChange={(e) => setVariant(e.target.value)}
                      placeholder="e.g., Skip-the-line 1-Day Pass"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                </div>
              </div>

              {/* Customer Details */}
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <User className="w-3.5 h-3.5 text-[#0b66f5]" />
                  <span>Lead Traveler Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g., Arjun Patel"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="guest@example.com"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+1 (555) 234-5678"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                </div>
              </div>

              {/* Travel Schedule */}
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Calendar className="w-3.5 h-3.5 text-[#0b66f5]" />
                  <span>Schedule & Travelers</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Travel Date *
                    </label>
                    <input
                      type="date"
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Timeslot
                    </label>
                    <input
                      type="text"
                      value={timeslot}
                      onChange={(e) => setTimeslot(e.target.value)}
                      placeholder="10:00 AM"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Adults
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={adults}
                      onChange={(e) => setAdults(Math.max(1, parseInt(e.target.value || '1', 10)))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Children
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={children}
                      onChange={(e) => setChildren(Math.max(0, parseInt(e.target.value || '0', 10)))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                </div>
              </div>

              {/* Payment & Assignment */}
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Coins className="w-3.5 h-3.5 text-[#0b66f5]" />
                  <span>Pricing & Payment</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5]"
                    >
                      {CURRENCY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Total Amount *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalAmount}
                      onChange={(e) => {
                        setTotalAmount(e.target.value);
                        if (paymentState === 'paid') {
                          setPaidAmountInput(e.target.value);
                        }
                      }}
                      placeholder="0.00"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Payment Status
                    </label>
                    <select
                      value={paymentState}
                      onChange={(e) =>
                        handlePaymentStateChange(
                          e.target.value as 'paid' | 'partial_paid' | 'payment_due'
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5]"
                    >
                      <option value="payment_due">Payment Due</option>
                      <option value="partial_paid">Partial Paid</option>
                      <option value="paid">Paid in Full</option>
                    </select>
                  </div>
                </div>

                {paymentState === 'partial_paid' && (
                  <div className="sm:w-1/2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Paid Amount ({currency}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={paidAmountInput}
                      onChange={(e) => setPaidAmountInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Vendor Name (optional)
                    </label>
                    <input
                      type="text"
                      value={vendorName}
                      onChange={(e) => setVendorName(e.target.value)}
                      placeholder="e.g., Direct Operator"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Vendor Payable (optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={vendorPayable}
                      onChange={(e) => setVendorPayable(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#0b66f5]"
                    />
                  </div>
                </div>

                {canAssignAgent && assignableAgents.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Assign Booking Agent (optional)
                    </label>
                    <select
                      value={assignedAgentId}
                      onChange={(e) => setAssignedAgentId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5]"
                    >
                      <option value="">Unassigned</option>
                      {assignableAgents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.fullName} ({ag.roleName})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Internal Notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add special requests, payment reference, or pickup details..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 resize-none"
                  />
                </div>
              </div>

              {/* Sticky Footer Actions inside Form */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 px-5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 disabled:opacity-70"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {mode === 'offline' ? 'Create Offline Booking' : 'Create Custom Booking'}
                  </span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
