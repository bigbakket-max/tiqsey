import React, { useEffect, useState } from 'react';
import { AlertTriangle, Mail, ShieldCheck, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReferenceBadge } from './ReferenceBadge';
import {
  evaluateCancellationPolicy,
  formatBookingStatusLabel,
  type BookingPolicyContext,
} from '../../shared/bookingWorkflow';

export interface CancelBookingTarget extends BookingPolicyContext {
  id: string;
  bookingRef: string;
  pnr_number?: string;
  customerName: string;
  customerEmail?: string;
  attractionName: string;
  variant?: string;
}

export interface CancelBookingPayload {
  reason: string;
  comment: string;
  refundMethod: 'real_cash' | 'thrillcash';
  refundMethodLabel: string;
  refundAmount: number;
  refundCurrency: string;
  policyName: string;
}

interface CancelBookingModalProps {
  isOpen: boolean;
  booking: CancelBookingTarget;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirmCancel: (payload: CancelBookingPayload) => void;
}

const CANCELLATION_REASONS = [
  'Customer Requested Cancellation',
  'Change of Travel Plans',
  'Weather / Force Majeure Disruption',
  'Supplier / Venue Operational Closure',
  'Service Issue / Post-Completion Exception',
  'Duplicate Booking Confirmed',
  'Medical / Emergency Exception',
  'Other',
];

function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  return Number.isInteger(value) ? value.toString() : value.toFixed(2);
}

export default function CancelBookingModal({
  isOpen,
  booking,
  isSubmitting = false,
  onClose,
  onConfirmCancel,
}: CancelBookingModalProps) {
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [refundMethod, setRefundMethod] = useState<'real_cash' | 'thrillcash'>('real_cash');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const policy = evaluateCancellationPolicy(booking);
  const pnrCode = (booking.pnr_number || booking.bookingRef || '').trim();

  useEffect(() => {
    if (!isOpen) return;
    setReason('');
    setComment('');
    setRefundMethod('real_cash');
    setErrorMsg(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const handleSubmit = () => {
    if (!policy.eligible) {
      setErrorMsg(policy.blockedReason || 'Cancellation is not permitted by business policy.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Please select a cancellation reason before proceeding.');
      return;
    }
    setErrorMsg(null);
    onConfirmCancel({
      reason: reason.trim(),
      comment: comment.trim(),
      refundMethod,
      refundMethodLabel:
        refundMethod === 'thrillcash' ? 'Thrillcash+ Credit' : 'Original Payment Method / Real Cash',
      refundAmount: policy.refundableAmount,
      refundCurrency: policy.currency,
      policyName: policy.policyName,
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={() => !isSubmitting && onClose()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-booking-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full max-h-[92dvh] flex flex-col overflow-hidden font-sans"
          >
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <span className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <h3
                    id="cancel-booking-modal-title"
                    className="text-sm font-extrabold text-slate-900 dark:text-white"
                  >
                    Cancel Booking
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                    <ReferenceBadge label="PNR" value={pnrCode} tone="pnr" size="xs" />
                    <span>Status: {formatBookingStatusLabel(booking.status)}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Policy & Refund Calculation Banner */}
              <div
                className={`rounded-xl p-3.5 border text-xs space-y-1.5 ${
                  policy.eligible
                    ? 'bg-slate-50 dark:bg-slate-950/60 border-slate-200/85 dark:border-slate-800'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    {policy.policyName}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                    {policy.refundPercentage}% Refund
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {policy.policyDescription}
                </p>
                <div className="pt-1 flex items-center justify-between text-[12px] font-semibold">
                  <span className="text-slate-500 dark:text-slate-400">Applicable Refund Amount:</span>
                  <span className="font-extrabold text-[#ff5a00]">
                    {policy.currency} {formatAmount(policy.refundableAmount)}
                  </span>
                </div>
              </div>

              {/* Required Cancellation Reason */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cancel-booking-reason"
                  className="block text-[11.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  Cancellation Reason <span className="text-rose-500">*</span>
                </label>
                <select
                  id="cancel-booking-reason"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="w-full h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                >
                  <option value="">Select a cancellation reason...</option>
                  {CANCELLATION_REASONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Refund Method Selection when Refund > 0 */}
              {policy.eligible && policy.refundableAmount > 0 && (
                <div className="space-y-2">
                  <p className="text-[11.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Refund Method
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        refundMethod === 'real_cash'
                          ? 'bg-orange-50/70 dark:bg-[#ff5a00]/10 border-[#ff5a00] text-slate-900 dark:text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancel-refund-method"
                        checked={refundMethod === 'real_cash'}
                        onChange={() => setRefundMethod('real_cash')}
                        className="accent-[#ff5a00]"
                      />
                      <span>Original Payment Method</span>
                    </label>
                    <label
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        refundMethod === 'thrillcash'
                          ? 'bg-orange-50/70 dark:bg-[#ff5a00]/10 border-[#ff5a00] text-slate-900 dark:text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancel-refund-method"
                        checked={refundMethod === 'thrillcash'}
                        onChange={() => setRefundMethod('thrillcash')}
                        className="accent-[#ff5a00]"
                      />
                      <span>Thrillcash+ Credit</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Additional Comment */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cancel-booking-comment"
                  className="block text-[11.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  Additional Notes (Optional)
                </label>
                <textarea
                  id="cancel-booking-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Record supplier reference, policy exception details, or customer instructions..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>

              {/* Customer Notification Notice */}
              <div className="flex items-center gap-2 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 rounded-lg px-3 py-2 border border-slate-200/70 dark:border-slate-800">
                <Mail className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>
                  Customer ({booking.customerEmail || booking.customerName}) will be notified by email and this action will be logged in booking history.
                </span>
              </div>

              {errorMsg && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="min-h-[38px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={isSubmitting || !policy.eligible}
                onClick={handleSubmit}
                className="min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl cursor-pointer shadow-xs transition-colors"
              >
                {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
