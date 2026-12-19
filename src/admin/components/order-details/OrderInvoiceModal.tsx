import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Printer, X } from 'lucide-react';
import { formatBookingStatusLabel } from '../../../shared/bookingWorkflow';

interface InvoicePassenger {
  name: string;
  type: string;
}

interface OrderInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  pnr: string;
  status: string;
  createdAt?: string;
  bookingDate?: string;
  timeSlot?: string;
  attractionName: string;
  variant?: string;
  city?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  travelers: number;
  passengers: InvoicePassenger[];
  currency: string;
  grossAmount: number;
  notes?: string;
}

export const OrderInvoiceModal: React.FC<OrderInvoiceModalProps> = ({
  isOpen,
  onClose,
  orderId,
  pnr,
  status,
  createdAt,
  bookingDate,
  timeSlot,
  attractionName,
  variant,
  city,
  customerName,
  customerEmail,
  customerPhone,
  travelers,
  passengers,
  currency,
  grossAmount,
  notes,
}) => {
  const formatMoney = (value: number) => {
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency || 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return `${currency || 'USD'} ${value.toFixed(2)}`;
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          id="tiqsey-invoice-overlay"
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice for order ${orderId}`}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[780px] max-h-[92dvh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            {/* Non-printed Action Toolbar */}
            <div className="print:hidden px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Invoice Preview</h2>
                <p className="text-xs text-slate-500">Print or choose &ldquo;Save as PDF&rdquo; in your browser print dialog.</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close invoice preview"
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Invoice Sheet */}
            <div
              id="tiqsey-invoice-sheet"
              className="p-8 sm:p-10 overflow-y-auto bg-white text-slate-900 space-y-8 font-sans"
            >
              {/* Brand & Invoice Metadata */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-2xl font-extrabold text-[#e3000f] tracking-tight">Tiqsey</span>
                    <svg className="w-5 h-5 fill-[#e3000f] -rotate-12" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                    </svg>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">info@tiqsey.com · +91 8058532840</p>
                  <p className="text-xs text-slate-500">Booking Confirmation &amp; Tax Invoice</p>
                </div>

                <div className="sm:text-right text-xs space-y-1">
                  <p className="text-base font-bold text-slate-900">INVOICE</p>
                  <p className="font-mono tabular-nums text-slate-700">Order ID: <strong>{orderId}</strong></p>
                  <p className="font-mono tabular-nums text-slate-700">PNR: <strong>{pnr}</strong></p>
                  <p className="text-slate-500 tabular-nums">Issued: {createdAt || new Date().toLocaleDateString('en-GB')}</p>
                  <p className="text-slate-700 font-semibold">Status: {formatBookingStatusLabel(status)}</p>
                </div>
              </div>

              {/* Customer & Trip Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Billed To</p>
                  <p className="text-sm font-bold text-slate-900">{customerName}</p>
                  {customerEmail && <p className="text-slate-600">{customerEmail}</p>}
                  {customerPhone && <p className="text-slate-600 tabular-nums">{customerPhone}</p>}
                </div>

                <div className="space-y-1 sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Experience Schedule</p>
                  <p className="font-semibold text-slate-900">{city || 'Destination Confirmed'}</p>
                  <p className="text-slate-600 tabular-nums">Visit Date: {bookingDate || 'Flexible'}</p>
                  <p className="text-slate-600">Time Slot: {timeSlot || 'Flexible'}</p>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border-t border-b border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-3 font-semibold">Description</th>
                      <th className="py-3 font-semibold text-right">Qty</th>
                      <th className="py-3 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-4 pr-4">
                        <p className="font-semibold text-slate-900 text-sm">{attractionName}</p>
                        {variant && <p className="text-slate-500 mt-0.5">{variant}</p>}
                        {passengers.length > 0 && (
                          <p className="text-slate-500 mt-1">
                            Travelers: {passengers.map((p) => `${p.name} (${p.type})`).join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="py-4 text-right font-mono tabular-nums text-slate-700 align-top">
                        {travelers}
                      </td>
                      <td className="py-4 text-right font-mono font-semibold tabular-nums text-slate-900 align-top">
                        {formatMoney(grossAmount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <dl className="w-full sm:w-72 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <dt>Subtotal</dt>
                    <dd className="font-mono tabular-nums">{formatMoney(grossAmount)}</dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Taxes &amp; Fees</dt>
                    <dd className="font-mono tabular-nums">{formatMoney(0)}</dd>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
                    <dt>Total ({currency})</dt>
                    <dd className="font-mono tabular-nums">{formatMoney(grossAmount)}</dd>
                  </div>
                </dl>
              </div>

              {notes && notes.trim() && (
                <div className="pt-4 border-t border-slate-100 text-xs text-slate-600">
                  <p className="font-semibold text-slate-800 mb-1">Booking Notes</p>
                  <p className="whitespace-pre-wrap">{notes}</p>
                </div>
              )}

              <p className="text-[11px] text-slate-400 pt-4 border-t border-slate-100">
                Thank you for booking with Tiqsey. This invoice is system-generated and valid without a physical signature.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
