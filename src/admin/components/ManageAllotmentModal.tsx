import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Ticket,
  Trash2,
  Edit2,
  Check,
  Copy,
  Sparkles,
  Calendar,
  Users,
  CheckCircle2,
  Clock,
  Mail,
  Download,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { AdminModalShell } from './AdminMotion';

export type VoucherFormatType =
  | 'QR Code'
  | 'PDF Voucher'
  | 'Barcode'
  | 'Supplier Ticket'
  | 'Reference PIN';

export interface AllottedVoucher {
  id: string;
  code: string;
  type: VoucherFormatType;
  assignedTo: string;
  supplierRef?: string;
  notes?: string;
  allottedAt: string;
  allottedBy?: string;
}

export const VOUCHER_FORMAT_OPTIONS: VoucherFormatType[] = [
  'QR Code',
  'PDF Voucher',
  'Barcode',
  'Supplier Ticket',
  'Reference PIN',
];

const VOUCHER_STORAGE_KEY = 'tiqsey_booking_vouchers_v1';

export function readLocalVouchers(bookingId: string): AllottedVoucher[] {
  if (!bookingId) return [];
  try {
    const raw = window.localStorage.getItem(VOUCHER_STORAGE_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, AllottedVoucher[]>;
    const list = map[bookingId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function writeLocalVouchers(bookingId: string, vouchers: AllottedVoucher[]): void {
  if (!bookingId) return;
  try {
    const raw = window.localStorage.getItem(VOUCHER_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, AllottedVoucher[]>) : {};
    map[bookingId] = vouchers;
    window.localStorage.setItem(VOUCHER_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function generateVoucherCode(prefix = 'TQS'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 6; i += 1) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-VCH-${rand}`;
}

export function AllotmentProgressRing({
  percentage,
  size = 46,
  strokeWidth = 4.2,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const colorClass =
    clamped >= 100
      ? 'stroke-[#00b074]'
      : clamped > 0
      ? 'stroke-[#0b66f5]'
      : 'stroke-slate-300 dark:stroke-slate-700';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`${clamped}% allotment completed`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${colorClass} transition-[stroke-dashoffset] duration-300 ease-out`}
        />
      </svg>
      <span className="absolute text-[11px] font-bold tabular-nums text-slate-800 dark:text-slate-100">
        {clamped}%
      </span>
    </div>
  );
}

interface ManageAllotmentModalProps {
  open: boolean;
  onClose: () => void;
  bookingId: string;
  orderId: string;
  bookingRef: string;
  attractionName: string;
  variant?: string;
  bookingDate?: string;
  timeslot?: string;
  travelers: number;
  vendorName?: string;
  passengers: Array<{ name?: string; firstName?: string; lastName?: string; type?: string }>;
  initialVouchers: AllottedVoucher[];
  actorName?: string;
  onSave: (vouchers: AllottedVoucher[]) => Promise<void> | void;
  onSendEmail?: () => void;
  onDownloadPdf?: () => void;
  isSendingEmail?: boolean;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export default function ManageAllotmentModal({
  open,
  onClose,
  orderId,
  bookingRef,
  attractionName,
  variant,
  bookingDate,
  timeslot,
  travelers,
  vendorName,
  passengers,
  initialVouchers,
  actorName,
  onSave,
  onSendEmail,
  onDownloadPdf,
  isSendingEmail = false,
  onNotify,
}: ManageAllotmentModalProps) {
  const [draftVouchers, setDraftVouchers] = useState<AllottedVoucher[]>(initialVouchers);
  const [code, setCode] = useState('');
  const [format, setFormat] = useState<VoucherFormatType>('QR Code');
  const [assignedTo, setAssignedTo] = useState('All Travelers (Group Voucher)');
  const [supplierRef, setSupplierRef] = useState(vendorName || '');
  const [notes, setNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftVouchers(initialVouchers);
      setCode('');
      setFormat('QR Code');
      setAssignedTo('All Travelers (Group Voucher)');
      setSupplierRef(vendorName || '');
      setNotes('');
      setEditingId(null);
      setFormError(null);
    }
  }, [open, initialVouchers, vendorName]);

  const passengerOptions = useMemo(() => {
    const names = passengers
      .map((p, i) => {
        const full =
          p.name?.trim() ||
          [p.firstName, p.lastName].filter(Boolean).join(' ').trim() ||
          `Traveler ${i + 1}`;
        return `${full}${p.type ? ` (${p.type})` : ''}`;
      })
      .filter(Boolean);
    return ['All Travelers (Group Voucher)', ...names];
  }, [passengers]);

  const requiredTravelers = Math.max(1, travelers || passengers.length || 1);
  const hasGroupVoucher = draftVouchers.some((v) =>
    v.assignedTo.toLowerCase().includes('all travelers')
  );
  const completionPct =
    draftVouchers.length === 0
      ? 0
      : hasGroupVoucher
      ? 100
      : Math.min(100, Math.round((draftVouchers.length / requiredTravelers) * 100));
  const isComplete = completionPct >= 100;

  const resetForm = () => {
    setCode('');
    setFormat('QR Code');
    setAssignedTo('All Travelers (Group Voucher)');
    setSupplierRef(vendorName || '');
    setNotes('');
    setEditingId(null);
    setFormError(null);
  };

  const handleAddOrUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setFormError('Please enter or generate a voucher / ticket code.');
      return;
    }

    const duplicate = draftVouchers.find(
      (v) => v.code.toLowerCase() === trimmedCode.toLowerCase() && v.id !== editingId
    );
    if (duplicate) {
      setFormError('This voucher code is already allotted to this booking.');
      return;
    }

    setFormError(null);

    if (editingId) {
      setDraftVouchers((prev) =>
        prev.map((v) =>
          v.id === editingId
            ? {
                ...v,
                code: trimmedCode,
                type: format,
                assignedTo,
                supplierRef: supplierRef.trim() || undefined,
                notes: notes.trim() || undefined,
              }
            : v
        )
      );
      resetForm();
      return;
    }

    const newItem: AllottedVoucher = {
      id: `vch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: trimmedCode,
      type: format,
      assignedTo,
      supplierRef: supplierRef.trim() || undefined,
      notes: notes.trim() || undefined,
      allottedAt: new Date().toISOString(),
      allottedBy: actorName || 'Admin',
    };
    setDraftVouchers((prev) => [...prev, newItem]);
    resetForm();
  };

  const handleEdit = (item: AllottedVoucher) => {
    setEditingId(item.id);
    setCode(item.code);
    setFormat(item.type);
    setAssignedTo(item.assignedTo);
    setSupplierRef(item.supplierRef || '');
    setNotes(item.notes || '');
    setFormError(null);
  };

  const handleRemove = (id: string) => {
    setDraftVouchers((prev) => prev.filter((v) => v.id !== id));
    if (editingId === id) resetForm();
  };

  const handleAutoAllotPassengers = () => {
    const existingAssigned = new Set(draftVouchers.map((v) => v.assignedTo.toLowerCase()));
    const list = passengers.length > 0 ? passengers : [{ name: 'Lead Traveler', type: 'Adult' }];
    const added: AllottedVoucher[] = [];

    list.forEach((p, idx) => {
      const full =
        p.name?.trim() ||
        [p.firstName, p.lastName].filter(Boolean).join(' ').trim() ||
        `Traveler ${idx + 1}`;
      const label = `${full}${p.type ? ` (${p.type})` : ''}`;
      if (!existingAssigned.has(label.toLowerCase())) {
        added.push({
          id: `vch-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          code: generateVoucherCode('TQS'),
          type: 'QR Code',
          assignedTo: label,
          supplierRef: vendorName || undefined,
          allottedAt: new Date().toISOString(),
          allottedBy: actorName || 'Admin',
        });
      }
    });

    if (added.length > 0) {
      setDraftVouchers((prev) => [...prev, ...added]);
      onNotify?.(`Generated ${added.length} individual voucher${added.length === 1 ? '' : 's'}.`, 'success');
    } else {
      onNotify?.('All listed passengers already have allotted vouchers.', 'info');
    }
  };

  const handleCopyCode = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
      onNotify?.(`Copied voucher code ${value}`, 'success');
    } catch {
      onNotify?.('Unable to copy voucher code.', 'error');
    }
  };

  const handleConfirmSave = async () => {
    setSaving(true);
    try {
      await onSave(draftVouchers);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalShell open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center shrink-0">
              <Ticket className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight">
                Manage Allotment
              </h2>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {orderId} · PNR: {bookingRef}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Manage Allotment"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs">
          {/* Activity Progress Summary */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <AllotmentProgressRing percentage={completionPct} size={50} strokeWidth={4.5} />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded border border-[#7fb3d5] dark:border-sky-500/50 bg-[#edf5fb] dark:bg-sky-950/35 text-[#0f3d5e] dark:text-sky-200 text-[10px] font-semibold">
                    Activities
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      isComplete
                        ? 'text-[#00b074]'
                        : draftVouchers.length > 0
                        ? 'text-[#0b66f5] dark:text-blue-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {isComplete
                      ? 'Allotment Completed!'
                      : draftVouchers.length > 0
                      ? 'Partially Allotted'
                      : 'Allotment Pending'}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate mt-1">
                  {attractionName}
                </p>
                <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {variant && <span>{variant}</span>}
                  {bookingDate && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="w-3 h-3" />
                      {bookingDate}
                      {timeslot ? ` · ${timeslot}` : ''}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {requiredTravelers} traveler{requiredTravelers === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAutoAllotPassengers}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0b66f5]" />
              Auto-Allot Guests
            </button>
          </div>

          {/* Add / Edit Voucher Form */}
          <form
            onSubmit={handleAddOrUpdate}
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Allotted Voucher' : 'Assign Voucher / Ticket Code'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {formError && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-[11px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Voucher / Ticket Code <span className="text-rose-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. TQS-VCH-9X4M2K"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCode(generateVoucherCode('TQS'));
                      setFormError(null);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                  >
                    Generate
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Assign To
                </label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  {passengerOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Voucher Format
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as VoucherFormatType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  {VOUCHER_FORMAT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Supplier / Vendor Ref
                </label>
                <input
                  type="text"
                  value={supplierRef}
                  onChange={(e) => setSupplierRef(e.target.value)}
                  placeholder="Optional supplier confirmation code"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Entry Note (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Gate B priority lane"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {editingId ? 'Update Voucher' : 'Add Voucher'}
              </button>
            </div>
          </form>

          {/* Allotted Vouchers List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Allotted Vouchers ({draftVouchers.length})
              </h3>
              {isComplete ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00b074]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  All Events Completed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  <Clock className="w-3.5 h-3.5" />
                  Pending remaining allotment
                </span>
              )}
            </div>

            {draftVouchers.length === 0 ? (
              <div className="py-7 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center bg-slate-50/40 dark:bg-slate-900/40">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No vouchers allotted yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Add a voucher code above or click Auto-Allot Guests to generate individual tickets.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {draftVouchers.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                          {item.code}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70 text-[10px] font-semibold">
                          {item.type}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Assigned to: <span className="font-semibold">{item.assignedTo}</span>
                        {item.supplierRef ? ` · Ref: ${item.supplierRef}` : ''}
                      </p>
                      {item.notes && (
                        <p className="text-[11px] text-slate-400 mt-0.5">{item.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                      <button
                        type="button"
                        title="Copy voucher code"
                        onClick={() => handleCopyCode(item.id, item.code)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Edit voucher"
                        onClick={() => handleEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Remove voucher"
                        onClick={() => handleRemove(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            {onDownloadPdf && (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                PDF
              </button>
            )}
            {onSendEmail && (
              <button
                type="button"
                disabled={isSendingEmail}
                onClick={onSendEmail}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isSendingEmail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                {isSendingEmail ? 'Sending...' : 'Email Voucher'}
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Allotment
            </button>
          </div>
        </div>
      </div>
    </AdminModalShell>
  );
}
