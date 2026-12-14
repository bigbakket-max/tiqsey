import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  User,
  Wallet,
  AlertCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface RejectBookingTarget {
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
  status: string;
  notes?: string;
  paymentCurrency?: string;
  paymentPrice?: number;
  paymentSymbol?: string;
}

export type RefundMethodOption =
  | 'thrillcash'
  | 'real_cash'
  | 'partial';

export interface RejectBookingPayload {
  refundMethod: RefundMethodOption;
  refundMethodLabel: string;
  refundAmount: number;
  realCashAmount: number;
  thrillcashAmount: number;
  currency: string;
  reason: string;
  comment: string;
  pnrConfirmed: string;
}

interface RejectBookingPageProps {
  booking: RejectBookingTarget;
  onBack: () => void;
  onConfirmReject: (payload: RejectBookingPayload) => void;
}

const REJECTION_REASONS = [
  'Inventory / Slots Unavailable',
  'Supplier Declined Booking',
  'Venue Closed on Selected Date',
  'Price Mismatch / Rate Expired',
  'Invalid or Incomplete Traveler Details',
  'Duplicate Booking',
  'Payment Verification Failed',
  'Customer Requested Rejection',
  'Other',
];

const REFUND_OPTIONS: Array<{ id: RefundMethodOption; label: string }> = [
  { id: 'thrillcash', label: 'Refund Complete Amount As Thrillcash+' },
  { id: 'real_cash', label: 'Refund Complete Amount As Real Cash' },
  { id: 'partial', label: 'Refund Partial Real Cash And Partial Thrillcash+' },
];

function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  return Number.isInteger(value) ? value.toString() : Number(value.toFixed(3)).toString();
}

function formatPaymentDate(raw?: string): string {
  if (!raw) return '14 Dec 2026';
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const parts = raw.trim().split(/\s+/);
  if (parts.length >= 3) {
    return parts.slice(0, 3).join(' ');
  }
  return raw;
}

export default function RejectBookingPage({
  booking,
  onBack,
  onConfirmReject,
}: RejectBookingPageProps) {
  const pnrCode = (booking.pnr_number || booking.bookingRef || 'BKD9KEJKW5G').trim();
  const currency = booking.paymentCurrency || 'USD';
  const totalAmount =
    typeof booking.paymentPrice === 'number' && booking.paymentPrice > 0
      ? booking.paymentPrice
      : Number(booking.totalPrice || 0);
  const paidAmount =
    typeof booking.collectedAmount === 'number' && booking.collectedAmount > 0
      ? booking.paymentPrice && booking.totalPrice > 0
        ? Number(((booking.collectedAmount / booking.totalPrice) * totalAmount).toFixed(3))
        : booking.collectedAmount
      : totalAmount;
  const authorizedAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(3)));
  const refundAmount = paidAmount > 0 ? paidAmount : totalAmount;
  const paymentDateLabel = formatPaymentDate(booking.createdAt);

  const [refundMethod, setRefundMethod] = useState<RefundMethodOption | ''>('');
  const [partialRealCash, setPartialRealCash] = useState<string>(
    formatAmount(Number((refundAmount / 2).toFixed(2)))
  );
  const [partialThrillcash, setPartialThrillcash] = useState<string>(
    formatAmount(Number((refundAmount - Number((refundAmount / 2).toFixed(2))).toFixed(2)))
  );

  const [selectedReason, setSelectedReason] = useState('');
  const [isReasonOpen, setIsReasonOpen] = useState(false);
  const reasonDropdownRef = useRef<HTMLDivElement>(null);

  const [commentReason, setCommentReason] = useState('');
  const [pnrInput, setPnrInput] = useState('');
  const [copiedPnr, setCopiedPnr] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isReasonOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (reasonDropdownRef.current && !reasonDropdownRef.current.contains(event.target as Node)) {
        setIsReasonOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsReasonOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isReasonOpen]);

  const isPnrMatched =
    pnrInput.trim().length > 0 &&
    pnrInput.trim().toUpperCase() === pnrCode.toUpperCase();

  const handleCopyPnr = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pnrCode);
      }
      setCopiedPnr(true);
      setTimeout(() => setCopiedPnr(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleRealCashChange = (val: string) => {
    setPartialRealCash(val);
    const num = parseFloat(val);
    if (!Number.isNaN(num)) {
      const clamped = Math.min(Math.max(0, num), refundAmount);
      const remainder = Math.max(0, Number((refundAmount - clamped).toFixed(3)));
      setPartialThrillcash(formatAmount(remainder));
    }
  };

  const handleThrillcashChange = (val: string) => {
    setPartialThrillcash(val);
    const num = parseFloat(val);
    if (!Number.isNaN(num)) {
      const clamped = Math.min(Math.max(0, num), refundAmount);
      const remainder = Math.max(0, Number((refundAmount - clamped).toFixed(3)));
      setPartialRealCash(formatAmount(remainder));
    }
  };

  const handleSubmit = () => {
    if (!isPnrMatched) return;

    if (!refundMethod) {
      setValidationError('Please select a Refund Method before rejecting this booking.');
      return;
    }

    if (!selectedReason) {
      setValidationError('Please select a Reason For Rejection.');
      return;
    }

    let realCashAmt = 0;
    let thrillcashAmt = 0;

    if (refundMethod === 'real_cash') {
      realCashAmt = refundAmount;
    } else if (refundMethod === 'thrillcash') {
      thrillcashAmt = refundAmount;
    } else {
      realCashAmt = Math.max(0, parseFloat(partialRealCash) || 0);
      thrillcashAmt = Math.max(0, parseFloat(partialThrillcash) || 0);
      if (Math.abs(realCashAmt + thrillcashAmt - refundAmount) > 0.05) {
        setValidationError(
          `Partial refund amounts must add up to ${currency} ${formatAmount(refundAmount)}.`
        );
        return;
      }
    }

    setValidationError(null);
    const chosenOption = REFUND_OPTIONS.find((opt) => opt.id === refundMethod);
    onConfirmReject({
      refundMethod,
      refundMethodLabel: chosenOption?.label || refundMethod,
      refundAmount,
      realCashAmount: realCashAmt,
      thrillcashAmount: thrillcashAmt,
      currency,
      reason: selectedReason,
      comment: commentReason.trim(),
      pnrConfirmed: pnrCode,
    });
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto pb-24 md:pb-16 px-1 sm:px-4 md:px-6 font-sans text-slate-800 dark:text-slate-100">
      {/* Page Title Bar */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Booking Details"
            className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-[19px] font-bold text-slate-900 dark:text-white tracking-tight">
            Reject Booking
          </h1>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
        >
          Back to Booking Details
        </button>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Details, Existing Payments, Refund, Reason */}
        <div className="lg:col-span-8 space-y-5">
          {/* 1. Booking Details Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                Booking Details
              </h2>
            </div>

            <div className="p-6 space-y-6">
              <div>
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                  {booking.attractionName || 'Activity Booking'}
                </h3>
                <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                  Variant: {booking.variant || 'General Admission Ticket'}
                </p>
              </div>

              {/* Metadata Row 1 */}
              <div className="flex flex-wrap items-start gap-x-10 gap-y-4">
                <div className="flex items-start gap-2.5 min-w-[130px]">
                  <CreditCard className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight">
                      PNR
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 select-all">
                        {pnrCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPnr}
                        title="Copy PNR"
                        className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      >
                        {copiedPnr ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 min-w-[90px]">
                  <User className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight">
                      Travelers
                    </p>
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 mt-1">
                      {booking.travelers || 1}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 min-w-[130px]">
                  <Calendar className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight">
                      Date of Travel
                    </p>
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 mt-1">
                      {booking.bookingDate || '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Financials Row 2 */}
              <div className="flex flex-wrap items-start gap-x-10 gap-y-4">
                <div className="flex items-start gap-2.5 min-w-[130px]">
                  <Wallet className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight">
                      Paid Amount
                    </p>
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 mt-1">
                      {currency} {formatAmount(paidAmount)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 min-w-[130px]">
                  <Wallet className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight">
                      Total Amount
                    </p>
                    <p className="text-[13px] font-bold text-[#ff5a00] mt-1">
                      {currency} {formatAmount(totalAmount)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 min-w-[130px]">
                  <CreditCard className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 leading-tight">
                      Authorized Amount
                    </p>
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 mt-1">
                      {currency} {formatAmount(authorizedAmount)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Existing Payments Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                Existing Payments
              </h2>
            </div>

            <div className="px-6 py-5 overflow-x-auto">
              <table className="w-full min-w-[520px] border-separate border-spacing-y-2 text-center">
                <thead>
                  <tr className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="pb-1 font-medium w-[14%]">Part</th>
                    <th className="pb-1 font-medium w-[22%]">Amount</th>
                    <th className="pb-1 font-medium w-[22%]">Paid on</th>
                    <th className="pb-1 font-medium w-[22%]">Due Date</th>
                    <th className="pb-1 font-medium w-[20%]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-slate-50/90 dark:bg-slate-800/50 text-[12.5px] font-medium text-slate-700 dark:text-slate-200">
                    <td className="py-3 rounded-l-lg">1</td>
                    <td className="py-3">
                      {currency} {formatAmount(paidAmount)}
                    </td>
                    <td className="py-3">{paymentDateLabel}</td>
                    <td className="py-3">{paymentDateLabel}</td>
                    <td className="py-3 rounded-r-lg">
                      {paidAmount > 0 ? (
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded border border-emerald-500/80 text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-500/10 text-[11px] font-semibold">
                          Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded border border-amber-500/80 text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-500/10 text-[11px] font-semibold">
                          Unpaid
                        </span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Refund Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                Refund
              </h2>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-[13px] text-slate-700 dark:text-slate-300">
                The customer will be{' '}
                <strong className="font-bold text-slate-900 dark:text-white">REFUNDED</strong>{' '}
                an amount of{' '}
                <span className="font-bold text-[#ff5a00]">
                  {currency} {formatAmount(refundAmount)}
                </span>
              </p>

              <div className="space-y-3 pt-1">
                <p className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-200">
                  Refund Method
                </p>

                <div className="space-y-2.5" role="radiogroup" aria-label="Refund Method">
                  {REFUND_OPTIONS.map((option) => {
                    const isChecked = refundMethod === option.id;
                    return (
                      <label
                        key={option.id}
                        className="flex items-center gap-2.5 cursor-pointer select-none group w-fit"
                      >
                        <input
                          type="radio"
                          name="refund-method"
                          value={option.id}
                          checked={isChecked}
                          onChange={() => {
                            setRefundMethod(option.id);
                            setValidationError(null);
                          }}
                          className="w-4 h-4 accent-[#ff5a00] border-slate-300 dark:border-slate-600 cursor-pointer"
                        />
                        <span className="text-[12.5px] font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                          {option.label}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <AnimatePresence>
                  {refundMethod === 'partial' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2 ml-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Real Cash Amount ({currency})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={refundAmount}
                            step="any"
                            value={partialRealCash}
                            onChange={(e) => handleRealCashChange(e.target.value)}
                            className="w-full h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#ff5a00]/20 focus:border-[#ff5a00]"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Thrillcash+ Amount ({currency})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={refundAmount}
                            step="any"
                            value={partialThrillcash}
                            onChange={(e) => handleThrillcashChange(e.target.value)}
                            className="w-full h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#ff5a00]/20 focus:border-[#ff5a00]"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </section>

          {/* 4. Reason For Rejection Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                Reason For Rejection
              </h2>
            </div>

            <div className="p-6 space-y-5">
              {/* Select Reason Row */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
                <label className="sm:col-span-3 text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                  Select Reason
                </label>

                <div className="sm:col-span-9">
                  <div className="relative max-w-[420px]" ref={reasonDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setIsReasonOpen((prev) => !prev)}
                      aria-haspopup="listbox"
                      aria-expanded={isReasonOpen}
                      className={`w-full h-[40px] rounded-md border bg-white dark:bg-slate-950 pl-3.5 pr-2.5 flex items-center justify-between text-[13px] transition-colors cursor-pointer ${
                        isReasonOpen
                          ? 'border-[#ff5a00] ring-2 ring-[#ff5a00]/15'
                          : 'border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span
                        className={
                          selectedReason
                            ? 'text-slate-800 dark:text-slate-100 font-medium truncate'
                            : 'text-slate-400 dark:text-slate-500 font-normal'
                        }
                      >
                        {selectedReason || 'Select...'}
                      </span>
                      <span className="flex items-center gap-2 shrink-0 pl-2">
                        <span className="w-px h-5 bg-slate-200 dark:bg-slate-700" />
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 transition-transform ${
                            isReasonOpen ? 'rotate-180 text-slate-600 dark:text-slate-200' : ''
                          }`}
                        />
                      </span>
                    </button>

                    <AnimatePresence>
                      {isReasonOpen && (
                        <motion.div
                          role="listbox"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.12 }}
                          className="absolute left-0 right-0 top-full mt-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1 z-30 max-h-60 overflow-y-auto"
                        >
                          {REJECTION_REASONS.map((reason) => {
                            const active = selectedReason === reason;
                            return (
                              <button
                                key={reason}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onClick={() => {
                                  setSelectedReason(reason);
                                  setIsReasonOpen(false);
                                  setValidationError(null);
                                }}
                                className={`w-full text-left px-3.5 py-2 text-[12.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-orange-50/80 dark:bg-[#ff5a00]/15 text-[#ff5a00] font-semibold'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                                }`}
                              >
                                <span>{reason}</span>
                                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Comment Reason Row */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-start">
                <label
                  htmlFor="reject-comment-reason"
                  className="sm:col-span-3 text-[12px] font-semibold text-slate-700 dark:text-slate-300 sm:pt-2.5"
                >
                  Comment Reason
                </label>

                <div className="sm:col-span-9">
                  <textarea
                    id="reject-comment-reason"
                    rows={3}
                    value={commentReason}
                    onChange={(e) => setCommentReason(e.target.value)}
                    placeholder="Add additional notes or supplier remarks..."
                    className="w-full rounded-md border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400/80 focus:outline-none focus:ring-2 focus:ring-[#ff5a00]/15 focus:border-[#ff5a00] resize-y"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Confirmation Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 text-center">
              <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                Confirmation
              </h2>
            </div>

            <div className="p-6 flex flex-col items-center text-center space-y-4">
              <div className="space-y-1">
                <p className="text-[11.5px] font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                  After rejection, you will not be able to make any changes in this booking.
                </p>
                <p className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                  To confirm this, enter PNR of this booking:
                </p>
              </div>

              <div className="w-full space-y-1.5">
                <input
                  type="text"
                  value={pnrInput}
                  onChange={(e) => {
                    setPnrInput(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  aria-label="Enter PNR of this booking"
                  autoComplete="off"
                  className={`w-full h-[40px] rounded-lg border bg-white dark:bg-slate-950 px-3.5 text-[13px] font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 transition-colors ${
                    isPnrMatched
                      ? 'border-emerald-400 dark:border-emerald-500/60 focus:ring-emerald-500/15 focus:border-emerald-500'
                      : 'border-slate-200 dark:border-slate-700 focus:ring-[#ff5a00]/15 focus:border-[#ff5a00]'
                  }`}
                />
                {pnrInput.trim().length > 0 && !isPnrMatched && (
                  <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 text-left px-0.5">
                    Enter <span className="font-semibold text-slate-600 dark:text-slate-300">{pnrCode}</span> to confirm
                  </p>
                )}
              </div>

              {validationError && (
                <div className="w-full flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 px-3 py-2 text-left text-[11.5px] font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={!isPnrMatched}
                onClick={handleSubmit}
                className={`mt-1 px-6 h-[38px] rounded-lg text-[13px] font-semibold transition-all ${
                  isPnrMatched
                    ? 'bg-[#ff5a00] hover:bg-[#e85200] active:scale-[0.98] text-white cursor-pointer shadow-xs'
                    : 'bg-[#ffa26b] dark:bg-[#ff5a00]/45 text-white cursor-not-allowed'
                }`}
              >
                Reject Booking
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
