import React, { useState, useEffect, useMemo } from 'react';
import {
  CreditCard,
  Download,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  RotateCcw,
  Receipt,
  X,
  ArrowUpRight,
  Settings,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Calendar,
  Users,
  MapPin,
  Mail,
  Phone,
  Copy,
  Check,
  Ticket,
  UserCheck,
  Building2,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import {
  AdminModalShell,
  AdminRefreshingBar,
  AdminStatusBadge,
  TableSkeleton,
} from '../components/AdminMotion';
import { resolveApiUrl } from '../../utils/appConfig';
import {
  formatBookingStatusLabel,
  normalizeBookingStatus,
} from '../../shared/bookingWorkflow';
import { normalizeOrderId, normalizePnr } from '../utils/bookingReferences';
import {
  fetchAdminLiveBookings,
  refundPayPalBooking,
  exportRowsToCsv,
  formatSafeDate,
  formatSafeDateTime,
  toSafeIsoString,
  LiveBookingRecord,
} from '../../utils/adminConfigClient';

type PaymentState = 'settled' | 'pending' | 'refunded';

interface PayPalGatewayStatus {
  configured: boolean;
  enabled: boolean;
  mode: 'sandbox' | 'live';
  source: 'admin_vault' | 'env' | 'none';
}

interface PaymentTransaction {
  id: string;
  txRef: string;
  orderId: string;
  bookingRef: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  attractionName: string;
  variant: string;
  city: string;
  bookingDate: string;
  timeslot: string;
  travelers: number;
  childCount: number;
  bookingStatus: string;
  bookingStatusLabel: string;
  totalPrice: number;
  collectedAmount: number;
  balanceDue: number;
  amount: number;
  currency: string;
  symbol: string;
  state: PaymentState;
  method: string;
  isPayPal: boolean;
  paypalOrderId: string;
  paypalCaptureId: string;
  payerEmail: string;
  refundId: string;
  refundedAt: string;
  createdAt: string;
  booking: LiveBookingRecord;
}

function derivePaymentState(status: string, paymentStatus?: string): PaymentState {
  const ps = (paymentStatus || '').toLowerCase();
  if (ps === 'refunded') return 'refunded';
  const s = status.toLowerCase();
  if (s === 'cancelled' || s === 'canceled' || s === 'refunded' || s === 'rejected') return 'refunded';
  if (s === 'pending' || s === 'processing') return 'pending';
  return 'settled';
}

function getBookingStatusBadgeClass(rawStatus?: string): string {
  const norm = normalizeBookingStatus(rawStatus);
  switch (norm) {
    case 'confirmed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60';
    case 'completed':
    case 'voucher_sent':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/60';
    case 'pending':
    case 'payment_due':
    case 'partial_paid':
    case 'refund_processing':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60';
    case 'rejected':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900/60';
    case 'cancelled':
    case 'refunded':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function formatGuestSummary(travelers: number, childCount: number): string {
  const total = Math.max(1, travelers || 1);
  if (childCount > 0 && childCount < total) {
    const adults = total - childCount;
    return `${total} guest${total === 1 ? '' : 's'} (${adults}A · ${childCount}C)`;
  }
  return `${total} guest${total === 1 ? '' : 's'}`;
}

function BookingThumb({
  imageUrl,
  alt,
  size = 'sm',
}: {
  imageUrl?: string;
  alt: string;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'md' ? 'w-14 h-14 rounded-xl' : 'w-9 h-9 rounded-lg';

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        onError={() => setImgFailed(true)}
        className={`${dim} object-cover border border-slate-200/80 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800`}
      />
    );
  }

  return (
    <div
      className={`${dim} bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <Ticket className={size === 'md' ? 'w-6 h-6' : 'w-4 h-4'} />
    </div>
  );
}

export default function Payments() {
  const { user } = useAuth();
  const { notify } = useAdminToast();
  const { isSuperAdmin, canExport, canApprove, canManage } = useAdminPermission('payments');
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<LiveBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentState>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTx, setSelectedTx] = useState<PaymentTransaction | null>(null);
  const [paypalStatus, setPaypalStatus] = useState<PayPalGatewayStatus | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inline refund confirmation state (no window.confirm)
  const [refundConfirmOpen, setRefundConfirmOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('Customer requested cancellation');
  const [refunding, setRefunding] = useState(false);

  const handleCopy = async (value: string, key: string, label: string) => {
    if (!value || value === '—') return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      notify('success', `${label} copied to clipboard.`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      notify('error', `Could not copy ${label.toLowerCase()}.`);
    }
  };

  const openFullBooking = (tx: PaymentTransaction) => {
    const targetOrderId = tx.booking.orderNumber || tx.booking.orderId || tx.orderId || tx.bookingRef || tx.id;
    setRefundConfirmOpen(false);
    setSelectedTx(null);
    navigate(`/bookings?orderId=${encodeURIComponent(targetOrderId)}`);
  };

  const loadGatewayStatus = async () => {
    try {
      const res = await fetch(resolveApiUrl('/api/payments/paypal/config'), {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        setPaypalStatus({
          configured: Boolean(data?.configured),
          enabled: Boolean(data?.enabled),
          mode: data?.mode === 'live' ? 'live' : 'sandbox',
          source: data?.source || 'none',
        });
      }
    } catch {
      // Ignore if backend unreachable
    }
  };

  const loadLedger = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const [rows] = await Promise.all([
        fetchAdminLiveBookings(user?.email),
        loadGatewayStatus(),
      ]);
      setBookings(rows);
    } catch {
      notify('error', 'Failed to refresh payment transactions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadLedger();
  }, [user?.email]);

  const transactions = useMemo<PaymentTransaction[]>(() => {
    return bookings.map((b) => {
      const state = derivePaymentState(b.status, b.paymentStatus);
      const isPayPal =
        (b.paymentMethod || '').toLowerCase() === 'paypal' ||
        (b.paymentProvider || '').toLowerCase() === 'paypal' ||
        Boolean(b.paypalOrderId || b.paypalCaptureId);
      const orderId = normalizeOrderId(b.orderNumber || b.orderId, b.id);
      const bookingRef = normalizePnr(b.pnrNumber || b.bookingRef, b.id);
      const cleanRef = (b.paypalCaptureId || b.paypalOrderId || orderId || bookingRef || b.id)
        .replace(/[^a-zA-Z0-9-]/g, '')
        .toUpperCase();
      const amount = Number(b.paymentPrice ?? b.collectedAmount ?? b.totalPrice ?? 0);
      const totalPrice = Number(b.totalPrice ?? amount);
      const collectedAmount = Number(b.collectedAmount ?? amount);
      const balanceDue = Math.max(0, totalPrice - collectedAmount);

      return {
        id: b.id,
        txRef: isPayPal ? `PP-${cleanRef.slice(-8) || '000001'}` : `PAY-${cleanRef.slice(-8) || '000001'}`,
        orderId,
        bookingRef,
        customerName: b.customerName,
        customerEmail: b.customerEmail || '—',
        customerPhone: b.customerPhone || '',
        attractionName: b.attractionName,
        variant: b.variant || 'Standard Admission',
        city: b.city || '',
        bookingDate: b.bookingDate || '',
        timeslot: b.timeslot || '',
        travelers: b.travelers || 1,
        childCount: b.childCount || 0,
        bookingStatus: b.status,
        bookingStatusLabel: formatBookingStatusLabel(b.status),
        totalPrice,
        collectedAmount,
        balanceDue,
        amount,
        currency: b.paymentCurrency || 'EUR',
        symbol: b.paymentSymbol || '€',
        state,
        method: isPayPal
          ? 'PayPal Checkout'
          : b.source && b.source !== 'Direct Website'
            ? b.source
            : 'Instant Booking',
        isPayPal,
        paypalOrderId: b.paypalOrderId || '',
        paypalCaptureId: b.paypalCaptureId || '',
        payerEmail: b.payerEmail || '',
        refundId: b.refundId || '',
        refundedAt: b.refundedAt || '',
        createdAt: b.createdAt,
        booking: b,
      };
    });
  }, [bookings]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== 'all' && tx.state !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.txRef.toLowerCase().includes(q) ||
        tx.orderId.toLowerCase().includes(q) ||
        tx.bookingRef.toLowerCase().includes(q) ||
        tx.customerName.toLowerCase().includes(q) ||
        tx.customerEmail.toLowerCase().includes(q) ||
        tx.customerPhone.toLowerCase().includes(q) ||
        tx.attractionName.toLowerCase().includes(q) ||
        tx.city.toLowerCase().includes(q) ||
        tx.variant.toLowerCase().includes(q) ||
        tx.bookingStatusLabel.toLowerCase().includes(q) ||
        (tx.booking.assignedAgentName || '').toLowerCase().includes(q) ||
        (tx.booking.vendorName || '').toLowerCase().includes(q) ||
        tx.paypalOrderId.toLowerCase().includes(q) ||
        tx.paypalCaptureId.toLowerCase().includes(q) ||
        tx.payerEmail.toLowerCase().includes(q)
      );
    });
  }, [transactions, statusFilter, searchQuery]);

  const totals = useMemo(() => {
    let gross = 0;
    let settled = 0;
    let pending = 0;
    let refunded = 0;
    let paypalCount = 0;
    for (const tx of transactions) {
      gross += tx.amount;
      if (tx.isPayPal) paypalCount += 1;
      if (tx.state === 'settled') settled += tx.amount;
      else if (tx.state === 'pending') pending += tx.amount;
      else refunded += tx.amount;
    }
    return { gross, settled, pending, refunded, paypalCount };
  }, [transactions]);

  const handleExportCsv = () => {
    exportRowsToCsv(
      `tiqsey-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Transaction ID',
        'Order ID',
        'Booking Ref (PNR)',
        'Booking Status',
        'Payment Status',
        'Customer',
        'Email',
        'Phone',
        'Experience',
        'Ticket Option',
        'City',
        'Visit Date',
        'Timeslot',
        'Travelers',
        'Payment Method',
        'PayPal Order ID',
        'PayPal Capture ID',
        'Refund ID',
        'Currency',
        'Amount',
        'Paid Amount',
        'Balance Due',
        'Assigned Agent',
        'Vendor',
        'Recorded At',
      ],
      filteredTransactions.map((tx) => [
        tx.txRef,
        tx.orderId,
        tx.bookingRef,
        tx.bookingStatusLabel,
        tx.state,
        tx.customerName,
        tx.customerEmail,
        tx.customerPhone,
        tx.attractionName,
        tx.variant,
        tx.city,
        tx.bookingDate,
        tx.timeslot,
        String(tx.travelers),
        tx.method,
        tx.paypalOrderId,
        tx.paypalCaptureId,
        tx.refundId,
        tx.currency,
        tx.amount.toFixed(2),
        tx.collectedAmount.toFixed(2),
        tx.balanceDue.toFixed(2),
        tx.booking.assignedAgentName || '',
        tx.booking.vendorName || '',
        toSafeIsoString(tx.createdAt),
      ])
    );
    notify('success', `Exported ${filteredTransactions.length} payment ledger rows with booking details to CSV.`);
  };

  const handleIssuePayPalRefund = async () => {
    if (!selectedTx || !selectedTx.paypalCaptureId) return;
    setRefunding(true);
    try {
      const result = await refundPayPalBooking(selectedTx.id, refundReason.trim(), user?.email);
      if (result.success) {
        notify(
          'success',
          `PayPal refund issued (${result.refund?.refundId || 'completed'}). Booking marked cancelled & refunded.`
        );
        setRefundConfirmOpen(false);
        setSelectedTx(null);
        await loadLedger(true);
      } else {
        notify('error', result.error || 'PayPal refund failed.');
      }
    } catch (err: any) {
      notify('error', err?.message || 'PayPal refund failed.');
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Payments</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live settlement ledger with full booking details, PayPal capture reconciliation, and instant refunds.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => loadLedger(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {(isSuperAdmin || canExport) && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredTransactions.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Ledger
            </button>
          )}
        </div>
      </div>

      {/* PayPal Gateway Status Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0070ba]/10 border border-[#0070ba]/20 flex items-center justify-center shrink-0">
            <span className="text-xs font-black tracking-tight">
              <span className="text-[#003087] dark:text-[#6db3ff]">P</span>
              <span className="text-[#009cde] dark:text-[#4cc9ff]">P</span>
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-bold text-slate-900 dark:text-white">PayPal Orders v2 Gateway</p>
              {paypalStatus?.enabled ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck className="w-3 h-3" />
                  Connected ({paypalStatus.mode === 'live' ? 'Live' : 'Sandbox'})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  <AlertCircle className="w-3 h-3" />
                  Setup Required
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {paypalStatus?.enabled
                ? `Accepting EUR PayPal Smart Buttons at checkout (${totals.paypalCount} PayPal transaction${totals.paypalCount === 1 ? '' : 's'} recorded).`
                : 'Add your PayPal Sandbox or Live Client ID & Secret in API Keys & Integrations to activate checkout.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/settings/integrations')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Settings className="w-3.5 h-3.5" />
          Configure PayPal Keys
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Gross Volume</span>
            <CreditCard className="w-4 h-4 text-blue-600 dark:text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            €{totals.gross.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {transactions.length} transactions ({totals.paypalCount} PayPal)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Settled Revenue</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            €{totals.settled.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Confirmed &amp; captured</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending Capture</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            €{totals.pending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Awaiting confirmation</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Refunded / Cancelled</span>
            <RotateCcw className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            €{totals.refunded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Voided or returned</p>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'settled', label: 'Settled' },
                { id: 'pending', label: 'Pending' },
                { id: 'refunded', label: 'Refunded' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order ID, PNR, customer, phone, activity, PayPal..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
        </div>

        <AdminRefreshingBar active={refreshing && !loading} />
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : filteredTransactions.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Receipt className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">No payment records found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {transactions.length === 0
                ? 'Payment transactions appear automatically when travelers complete checkout.'
                : 'No transactions matched your current search or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3 px-4">Transaction &amp; Order</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Booking Details</th>
                  <th className="py-3 px-4">Method &amp; Recorded</th>
                  <th className="py-3 px-4">Payment / Booking</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredTransactions.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => {
                      setRefundConfirmOpen(false);
                      setSelectedTx(tx);
                    }}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-mono font-bold text-slate-900 dark:text-white">{tx.txRef}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        {tx.orderId}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        PNR: {tx.bookingRef}
                      </p>
                    </td>

                    <td className="py-3.5 px-4 align-top">
                      <p className="font-semibold text-slate-900 dark:text-white">{tx.customerName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                        {tx.customerEmail}
                      </p>
                      {tx.customerPhone && (
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                          {tx.customerPhone}
                        </p>
                      )}
                    </td>

                    <td className="py-3.5 px-4 align-top">
                      <div className="flex items-start gap-2.5">
                        <BookingThumb imageUrl={tx.booking.attractionImageUrl} alt={tx.attractionName} />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[230px]">
                            {tx.attractionName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                            {tx.variant}
                            {tx.city ? ` · ${tx.city}` : ''}
                          </p>
                          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                              {tx.bookingDate ? formatSafeDate(tx.bookingDate) : 'Date TBD'}
                              {tx.timeslot ? ` · ${tx.timeslot}` : ''}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3 text-slate-400 shrink-0" />
                              {formatGuestSummary(tx.travelers, tx.childCount)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 align-top">
                      <div>
                        {tx.isPayPal ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#0070ba]/10 text-[#003087] dark:text-[#75b8ff] text-[10px] font-bold">
                            PayPal Checkout
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                            {tx.method}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                        {formatSafeDate(tx.createdAt)}
                      </p>
                    </td>

                    <td className="py-3.5 px-4 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <AdminStatusBadge status={tx.state} />
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold leading-tight ${getBookingStatusBadgeClass(
                            tx.bookingStatus
                          )}`}
                        >
                          {tx.bookingStatusLabel}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right align-top">
                      <p className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {tx.symbol}
                        {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      {tx.balanceDue > 0.01 && (
                        <p className="text-[10px] font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                          Due: {tx.symbol}
                          {tx.balanceDue.toFixed(2)}
                        </p>
                      )}
                      {tx.refundId && (
                        <p className="text-[10px] text-rose-600 dark:text-rose-400 font-medium mt-0.5">
                          Refunded
                        </p>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right align-top">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRefundConfirmOpen(false);
                            setSelectedTx(tx);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer transition-colors"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          title="Open full booking"
                          aria-label={`Open full booking ${tx.orderId}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openFullBooking(tx);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upgraded Payment & Booking Details Modal */}
      <AdminModalShell
        open={Boolean(selectedTx)}
        onClose={() => {
          setRefundConfirmOpen(false);
          setSelectedTx(null);
        }}
        maxWidthClass="max-w-2xl"
      >
        {selectedTx && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
            {/* Sticky Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Payment &amp; Booking Details
                </h2>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="text-[11px] text-slate-500 font-mono">{selectedTx.txRef}</span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-[11px] text-slate-500 font-mono">{selectedTx.orderId}</span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => {
                  setRefundConfirmOpen(false);
                  setSelectedTx(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 space-y-5 text-xs overflow-y-auto">
              {/* Summary Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Amount Charged</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {selectedTx.symbol}
                    {selectedTx.amount.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    <span className="text-xs font-normal text-slate-400">{selectedTx.currency}</span>
                  </p>
                  <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>
                      Total: {selectedTx.symbol}
                      {selectedTx.totalPrice.toFixed(2)}
                    </span>
                    <span>
                      Paid: {selectedTx.symbol}
                      {selectedTx.collectedAmount.toFixed(2)}
                    </span>
                    {selectedTx.balanceDue > 0.01 && (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                        Due: {selectedTx.symbol}
                        {selectedTx.balanceDue.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end gap-1.5">
                  <AdminStatusBadge status={selectedTx.state} />
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${getBookingStatusBadgeClass(
                      selectedTx.bookingStatus
                    )}`}
                  >
                    Booking: {selectedTx.bookingStatusLabel}
                  </span>
                </div>
              </div>

              {/* Section 1: Booking Details */}
              <section className="space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Booking Details
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="p-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-3">
                    <BookingThumb
                      imageUrl={selectedTx.booking.attractionImageUrl}
                      alt={selectedTx.attractionName}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {selectedTx.attractionName}
                      </p>
                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Ticket className="w-3 h-3 shrink-0" />
                          {selectedTx.variant}
                        </span>
                        {selectedTx.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {selectedTx.city}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 divide-slate-100 dark:divide-slate-800">
                    <div className="p-3.5 sm:border-r sm:border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                          Order ID
                        </p>
                        <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                          {selectedTx.orderId}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Copy Order ID"
                        onClick={() => handleCopy(selectedTx.orderId, 'orderId', 'Order ID')}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedKey === 'orderId' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="p-3.5 sm:border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                          Booking Ref / PNR
                        </p>
                        <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                          {selectedTx.bookingRef}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Copy PNR"
                        onClick={() => handleCopy(selectedTx.bookingRef, 'pnr', 'PNR')}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedKey === 'pnr' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="p-3.5 sm:border-r sm:border-b border-slate-100 dark:border-slate-800">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                        Visit Date &amp; Timeslot
                      </p>
                      <p className="font-semibold text-slate-900 dark:text-white mt-0.5 font-mono tabular-nums">
                        {selectedTx.bookingDate ? formatSafeDate(selectedTx.bookingDate) : 'Date TBD'}
                        {selectedTx.timeslot ? ` · ${selectedTx.timeslot}` : ''}
                      </p>
                    </div>

                    <div className="p-3.5 sm:border-b border-slate-100 dark:border-slate-800">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                        Travelers
                      </p>
                      <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                        {formatGuestSummary(selectedTx.travelers, selectedTx.childCount)}
                      </p>
                    </div>

                    <div className="p-3.5 sm:border-r border-slate-100 dark:border-slate-800">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                        Booking Source
                      </p>
                      <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                        {selectedTx.booking.source || 'Direct Website'}
                      </p>
                    </div>

                    <div className="p-3.5">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                        Booked On
                      </p>
                      <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                        {formatSafeDateTime(selectedTx.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 2: Customer & Passengers */}
              <section className="space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Customer &amp; Contact
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {selectedTx.customerName}
                    </p>
                    <div className="flex items-center flex-wrap gap-2">
                      {selectedTx.customerEmail && selectedTx.customerEmail !== '—' && (
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTx.customerEmail, 'email', 'Email')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{selectedTx.customerEmail}</span>
                          {copiedKey === 'email' ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      )}
                      {selectedTx.customerPhone && (
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTx.customerPhone, 'phone', 'Phone')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{selectedTx.customerPhone}</span>
                          {copiedKey === 'phone' ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {selectedTx.booking.passengers && selectedTx.booking.passengers.length > 0 && (
                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Passenger Manifest ({selectedTx.booking.passengers.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedTx.booking.passengers.map((pax, idx) => {
                          const fullName =
                            pax.name ||
                            [pax.firstName, pax.lastName].filter(Boolean).join(' ') ||
                            `Passenger ${idx + 1}`;
                          const phoneText = [pax.phoneCode, pax.phone].filter(Boolean).join(' ').trim();
                          return (
                            <div
                              key={`${fullName}-${idx}`}
                              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 dark:text-white truncate">
                                  {fullName}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                                  {pax.type || 'Adult'}
                                </span>
                              </div>
                              {(pax.email || phoneText) && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                  {[pax.email, phoneText].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Section 3: Payment & Gateway Reconciliation */}
              <section className="space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Payment &amp; Gateway Reconciliation
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5">
                  <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">Payment Method</dt>
                      <dd className="font-semibold text-slate-800 dark:text-slate-200">{selectedTx.method}</dd>
                    </div>
                    {selectedTx.paypalOrderId && (
                      <div className="py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-slate-500">PayPal Order ID</dt>
                        <dd className="inline-flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-200">
                          <span>{selectedTx.paypalOrderId}</span>
                          <button
                            type="button"
                            aria-label="Copy PayPal Order ID"
                            onClick={() => handleCopy(selectedTx.paypalOrderId, 'ppOrder', 'PayPal Order ID')}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            {copiedKey === 'ppOrder' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </dd>
                      </div>
                    )}
                    {selectedTx.paypalCaptureId && (
                      <div className="py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-slate-500">PayPal Capture ID</dt>
                        <dd className="inline-flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-200">
                          <span>{selectedTx.paypalCaptureId}</span>
                          <button
                            type="button"
                            aria-label="Copy PayPal Capture ID"
                            onClick={() => handleCopy(selectedTx.paypalCaptureId, 'ppCapture', 'PayPal Capture ID')}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            {copiedKey === 'ppCapture' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </dd>
                      </div>
                    )}
                    {selectedTx.payerEmail && (
                      <div className="py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-slate-500">PayPal Payer</dt>
                        <dd className="text-slate-800 dark:text-slate-200">{selectedTx.payerEmail}</dd>
                      </div>
                    )}
                    {selectedTx.refundId && (
                      <div className="py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-slate-500">PayPal Refund ID</dt>
                        <dd className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                          {selectedTx.refundId}
                        </dd>
                      </div>
                    )}
                    {selectedTx.refundedAt && (
                      <div className="py-2.5 flex items-center justify-between gap-4">
                        <dt className="text-slate-500">Refunded At</dt>
                        <dd className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {formatSafeDateTime(selectedTx.refundedAt)}
                        </dd>
                      </div>
                    )}
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">Recorded At</dt>
                      <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatSafeDateTime(selectedTx.createdAt)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </section>

              {/* Section 4: Operations & Fulfillment (rendered only when populated) */}
              {(selectedTx.booking.assignedAgentName ||
                selectedTx.booking.vendorName ||
                selectedTx.booking.vendorPayable !== undefined ||
                selectedTx.booking.notes) && (
                <section className="space-y-3">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Fulfillment &amp; Notes
                  </h3>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                    {selectedTx.booking.assignedAgentName && (
                      <div className="flex items-start gap-2.5">
                        <UserCheck className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                            Assigned Agent
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {selectedTx.booking.assignedAgentName}
                            {selectedTx.booking.assignedAgentEmail && (
                              <span className="font-normal text-slate-500 dark:text-slate-400">
                                {' '}
                                ({selectedTx.booking.assignedAgentEmail})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    )}
                    {(selectedTx.booking.vendorName || selectedTx.booking.vendorPayable !== undefined) && (
                      <div className="flex items-start gap-2.5">
                        <Building2 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                            Vendor Allocation
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {selectedTx.booking.vendorName || 'Assigned Vendor'}
                            {selectedTx.booking.vendorPayable !== undefined && (
                              <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                                {' '}
                                · Payable: {selectedTx.booking.vendorCurrency || selectedTx.currency}{' '}
                                {selectedTx.booking.vendorPayable}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    )}
                    {selectedTx.booking.notes && (
                      <div className="flex items-start gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                            Booking Notes
                          </p>
                          <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap mt-0.5">
                            {selectedTx.booking.notes}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Inline PayPal Refund Confirmation Box */}
              {(isSuperAdmin || canApprove || canManage) &&
                selectedTx.isPayPal &&
                selectedTx.paypalCaptureId &&
                selectedTx.state !== 'refunded' &&
                !selectedTx.refundId && (
                  <div className="pt-1">
                    {!refundConfirmOpen ? (
                      <button
                        type="button"
                        onClick={() => setRefundConfirmOpen(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Issue Full Refund via PayPal (€{selectedTx.amount.toFixed(2)})
                      </button>
                    ) : (
                      <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20 space-y-3">
                        <p className="text-xs font-bold text-rose-800 dark:text-rose-300">
                          Confirm PayPal Refund of €{selectedTx.amount.toFixed(2)} EUR?
                        </p>
                        <input
                          type="text"
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="Optional note to payer..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={refunding}
                            onClick={() => setRefundConfirmOpen(false)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={refunding}
                            onClick={handleIssuePayPalRefund}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
                          >
                            {refunding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {refunding ? 'Refunding...' : 'Confirm PayPal Refund'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900 shrink-0">
              <p className="text-[11px] text-slate-400 font-mono hidden sm:block">
                PNR: {selectedTx.bookingRef}
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    setRefundConfirmOpen(false);
                    setSelectedTx(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => openFullBooking(selectedTx)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  Open Full Booking
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </AdminModalShell>
    </div>
  );
}
