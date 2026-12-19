import React, { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReferenceBadge } from './ReferenceBadge';

export interface ConfirmBookingTarget {
  id: string;
  bookingRef: string;
  pnr_number?: string;
  attractionName: string;
  variant: string;
  bookingDate: string;
  timeslot?: string;
  totalPrice: number;
  collectedAmount: number;
  paymentCurrency?: string;
  paymentPrice?: number;
}

interface ConfirmBookingModalProps {
  isOpen: boolean;
  booking: ConfirmBookingTarget;
  timeSlot?: string;
  onClose: () => void;
  onConfirm: (attachedFiles: File[]) => void;
}

function formatMoney(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  return Number.isInteger(value) ? value.toString() : value.toFixed(2);
}

export default function ConfirmBookingModal({
  isOpen,
  booking,
  timeSlot,
  onClose,
  onConfirm,
}: ConfirmBookingModalProps) {
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAttachedFiles([]);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const pnrCode = (booking.pnr_number || booking.bookingRef || 'BKD9KEJKW5G').trim();
  const currency = booking.paymentCurrency || 'USD';
  const totalAmount =
    typeof booking.paymentPrice === 'number' && booking.paymentPrice > 0
      ? booking.paymentPrice
      : Number(booking.totalPrice || 0);
  const paidAmount =
    typeof booking.collectedAmount === 'number' && booking.collectedAmount > 0
      ? booking.paymentPrice && booking.totalPrice > 0
        ? Number(((booking.collectedAmount / booking.totalPrice) * totalAmount).toFixed(2))
        : booking.collectedAmount
      : totalAmount;
  const authorizedAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
  const displayTimeSlot = timeSlot || booking.timeslot || '12:00 AM';

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    if (selected.length > 0) {
      setAttachedFiles((prev) => {
        const existingKeys = new Set(prev.map((f) => `${f.name}-${f.size}`));
        const unique = selected.filter((f) => !existingKeys.has(`${f.name}-${f.size}`));
        return [...prev, ...unique];
      });
    }
    event.target.value = '';
  };

  const handleRemoveFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-booking-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[760px] bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200/70 dark:border-slate-800 overflow-hidden max-h-[92dvh] flex flex-col font-sans"
          >
            {/* Vibrant Green Header Bar */}
            <div className="relative bg-[#35d049] px-12 py-4 flex items-center justify-center shrink-0">
              <h2
                id="confirm-booking-modal-title"
                className="text-[18px] sm:text-[21px] font-medium text-white text-center tracking-[-0.01em] leading-snug"
              >
                Are you sure you want to CONFIRM this booking?
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close confirmation dialog"
                className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-white/95 hover:text-white hover:bg-white/15 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[2.2]" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 sm:px-9 py-6 sm:py-7 overflow-y-auto">
              {/* Attraction Title & Variant */}
              <div className="text-center space-y-1">
                <h3 className="text-[20px] sm:text-[22px] font-medium text-slate-900 dark:text-white leading-snug">
                  {booking.attractionName || 'Activity Booking'}
                </h3>
                <p className="text-[13.5px] font-normal text-slate-600 dark:text-slate-400">
                  Variant: {booking.variant || 'General Admission Ticket'}
                </p>
              </div>

              {/* Inner Bordered Summary Box */}
              <div className="mt-5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/40 px-6 sm:px-12 py-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-8 gap-y-7">
                  {/* Row 1 */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      PNR
                    </p>
                    <ReferenceBadge label="PNR" value={pnrCode} tone="pnr" size="sm" hideLabel />
                  </div>

                  <div>
                    <p className="text-[12.5px] font-normal text-slate-500 dark:text-slate-400">
                      Date of Travel
                    </p>
                    <p className="text-[14.5px] font-medium text-slate-900 dark:text-slate-100 mt-1">
                      {booking.bookingDate || '—'}
                    </p>
                  </div>

                  <div>
                    <p className="text-[12.5px] font-normal text-slate-500 dark:text-slate-400">
                      Time Slot
                    </p>
                    <p className="text-[14.5px] font-medium text-slate-900 dark:text-slate-100 mt-1">
                      {displayTimeSlot}
                    </p>
                  </div>

                  {/* Row 2 */}
                  <div>
                    <p className="text-[12.5px] font-normal text-slate-500 dark:text-slate-400">
                      Total Amount
                    </p>
                    <p className="text-[14.5px] font-medium text-slate-900 dark:text-slate-100 mt-1">
                      {currency} {formatMoney(totalAmount)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[12.5px] font-normal text-slate-500 dark:text-slate-400">
                      Paid Amount
                    </p>
                    <p className="text-[14.5px] font-medium text-slate-900 dark:text-slate-100 mt-1">
                      {currency} {formatMoney(paidAmount)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[12.5px] font-normal text-slate-500 dark:text-slate-400 leading-snug">
                      Authorized Amount
                    </p>
                    <p className="text-[14.5px] font-medium text-slate-900 dark:text-slate-100 mt-1">
                      {currency} {formatMoney(authorizedAmount)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Hidden File Input for Voucher Attachment */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Attached Vouchers Preview Strip */}
              {attachedFiles.length > 0 && (
                <div className="mt-4 rounded-xl bg-orange-50/60 dark:bg-[#ff5a00]/10 border border-orange-200/80 dark:border-[#ff5a00]/30 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#d94d00] dark:text-orange-300">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>
                      {attachedFiles.length} voucher{attachedFiles.length > 1 ? 's' : ''} attached
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {attachedFiles.map((file, idx) => (
                      <span
                        key={`${file.name}-${file.size}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[12px] font-medium text-slate-700 dark:text-slate-200 max-w-full"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#ff5a00] shrink-0" />
                        <span className="truncate max-w-[200px]">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          aria-label={`Remove ${file.name}`}
                          className="p-0.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Bottom Action Buttons */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-[40px] px-6 rounded-lg bg-[#ff5a00] hover:bg-[#e85200] active:scale-[0.98] text-white text-[13.5px] font-semibold shadow-xs transition-all cursor-pointer"
                >
                  Attach Vouchers
                </button>

                <button
                  type="button"
                  onClick={() => onConfirm(attachedFiles)}
                  className="h-[40px] px-6 rounded-lg bg-[#ff5a00] hover:bg-[#e85200] active:scale-[0.98] text-white text-[13.5px] font-semibold shadow-xs transition-all cursor-pointer"
                >
                  Confirm Booking
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
