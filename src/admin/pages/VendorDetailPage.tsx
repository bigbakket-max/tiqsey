import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  Download,
  Wallet,
  Lightbulb,
  FileText,
  Calendar,
  Ticket,
  Users,
  Check,
  X,
  Plus,
  Search,
  Trash2,
  Edit3,
  AlertTriangle,
  Receipt,
  CreditCard,
  SlidersHorizontal,
  Flag,
  CheckCircle2,
} from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import { AdminModalShell } from '../components/AdminMotion';
import { formatAdminCurrency } from '../utils/adminCurrency';
import { exportRowsToCsv } from '../../utils/adminConfigClient';
import {
  PORTAL_TYPES,
  VENUE_PAYMENT_MODES,
  deleteVendorById,
  formatVendorPhone,
  getVendorById,
  loadVendorDetails,
  saveVendorDetails,
  upsertVendor,
  type VendorDetailsData,
  type VendorDisputeRecord,
  type VendorInvoiceRecord,
  type VendorPortalType,
  type VendorPortalUserRecord,
  type VendorRecord,
} from '../utils/vendorsStore';

type DetailTab =
  | 'invoices'
  | 'payments'
  | 'adjustments'
  | 'wallet'
  | 'disputes'
  | 'users'
  | 'settings';

const DETAIL_TABS: Array<{ id: DetailTab; label: string }> = [
  { id: 'invoices', label: 'INVOICES' },
  { id: 'payments', label: 'PAYMENTS' },
  { id: 'adjustments', label: 'ADJUSTMENTS' },
  { id: 'wallet', label: 'WALLET TRANSACTIONS' },
  { id: 'disputes', label: 'DISPUTES' },
  { id: 'users', label: 'USERS' },
  { id: 'settings', label: 'SETTINGS' },
];

function formatDateLabel(raw: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function VendorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useAdminToast();

  const moreMenuRef = useRef<HTMLDivElement>(null);
  const editMenuRef = useRef<HTMLDivElement>(null);
  const paymentModesRef = useRef<HTMLDivElement>(null);

  const [vendor, setVendor] = useState<VendorRecord | null>(() => (id ? getVendorById(id) : null));
  const [details, setDetails] = useState<VendorDetailsData>(() =>
    loadVendorDetails(id || '')
  );
  const [activeTab, setActiveTab] = useState<DetailTab>('invoices');

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [editMenuOpen, setEditMenuOpen] = useState(false);
  const [paymentModesOpen, setPaymentModesOpen] = useState(false);

  // Invoice filters
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('all');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [invoiceSort, setInvoiceSort] = useState<'newest' | 'oldest'>('newest');
  const [selectedInvoice, setSelectedInvoice] = useState<VendorInvoiceRecord | null>(null);

  // Modals
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletAmount, setWalletAmount] = useState('');
  const [walletNote, setWalletNote] = useState('');
  const [walletRef, setWalletRef] = useState('');

  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [newInvoice, setNewInvoice] = useState({
    title: '',
    variant: '',
    bookingPnr: '',
    dateOfTravel: todayIso(),
    totalInventory: '1',
    payableAmount: '',
    dueDate: todayIso(),
  });

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [newPayment, setNewPayment] = useState({
    amount: '',
    method: 'Bank Transfer',
    settlementRef: '',
    paidOn: todayIso(),
  });

  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false);
  const [newAdjustment, setNewAdjustment] = useState({
    type: 'Credit' as 'Credit' | 'Debit',
    amount: '',
    reason: '',
  });

  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [newDispute, setNewDispute] = useState({
    subject: '',
    amount: '',
    notes: '',
  });

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    role: 'Operations' as VendorPortalUserRecord['role'],
  });

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!id) {
      navigate('/accounts/vendors', { replace: true });
      return;
    }
    const found = getVendorById(id);
    if (!found) {
      notify('error', 'Vendor not found.');
      navigate('/accounts/vendors', { replace: true });
      return;
    }
    setVendor(found);
    setDetails(loadVendorDetails(id));
    setActiveTab('invoices');
  }, [id, navigate, notify]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (editMenuRef.current && !editMenuRef.current.contains(target)) {
        setEditMenuOpen(false);
      }
      if (paymentModesRef.current && !paymentModesRef.current.contains(target)) {
        setPaymentModesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const persistDetails = (next: VendorDetailsData) => {
    setDetails(next);
    if (vendor?.id) {
      saveVendorDetails(vendor.id, next);
    }
  };

  const persistVendor = (next: VendorRecord) => {
    const saved = upsertVendor(next);
    setVendor(saved);
  };

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    const list = details.invoices.filter((inv) => {
      if (approvalFilter !== 'all' && inv.approvalState !== approvalFilter) return false;
      if (invoiceStatusFilter !== 'all' && inv.invoiceStatus !== invoiceStatusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceRef.toLowerCase().includes(q) ||
        inv.bookingPnr.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      invoiceSort === 'newest'
        ? b.generatedOn.localeCompare(a.generatedOn)
        : a.generatedOn.localeCompare(b.generatedOn)
    );
  }, [details.invoices, invoiceSearch, approvalFilter, invoiceStatusFilter, invoiceSort]);

  const settlementsDue = useMemo(() => {
    if (details.invoices.length === 0 && vendor) {
      return {
        amount: vendor.paymentsDueAmount || 0,
        count: vendor.partPaymentsDueCount || 0,
      };
    }
    const dueAmount = details.invoices.reduce(
      (sum, inv) => sum + Math.max(0, inv.payableAmount - inv.paidAmount),
      0
    );
    const count = details.invoices.filter((inv) => inv.payableAmount > inv.paidAmount).length;
    return { amount: dueAmount, count };
  }, [details.invoices, vendor]);

  if (!vendor) return null;

  const currency = (vendor.currency || 'USD').toUpperCase();

  const handleDownloadLedger = () => {
    const headers = ['Date', 'Category', 'Reference', 'Description', 'Amount', 'Status'];
    const rows: string[][] = [
      ...details.invoices.map((inv) => [
        inv.generatedOn,
        'Invoice',
        inv.invoiceRef,
        inv.title,
        formatAdminCurrency(inv.payableAmount, inv.currency || currency),
        inv.invoiceStatus,
      ]),
      ...details.payments.map((p) => [
        p.paidOn,
        'Payment',
        p.ref,
        p.method,
        formatAdminCurrency(p.amount, p.currency || currency),
        p.status,
      ]),
      ...details.adjustments.map((a) => [
        a.date,
        `Adjustment (${a.type})`,
        a.ref,
        a.reason,
        formatAdminCurrency(a.amount, a.currency || currency),
        'Recorded',
      ]),
      ...details.walletTransactions.map((w) => [
        w.date,
        `Wallet ${w.type}`,
        w.ref,
        w.note,
        formatAdminCurrency(w.amount, w.currency || currency),
        w.status,
      ]),
    ];
    exportRowsToCsv(
      `vendor-ledger-${vendor.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${todayIso()}.csv`,
      headers,
      rows
    );
    notify('success', rows.length > 0 ? 'Ledger exported to CSV.' : 'Empty ledger template exported.');
  };

  const handleToggleStatus = () => {
    const nextStatus = vendor.status === 'active' ? 'inactive' : 'active';
    persistVendor({ ...vendor, status: nextStatus });
    notify('success', nextStatus === 'active' ? 'Vendor activated.' : 'Vendor deactivated.');
  };

  const handleConfirmDeleteVendor = () => {
    deleteVendorById(vendor.id);
    notify('success', 'Vendor deleted.');
    navigate('/accounts/vendors', { replace: true });
  };

  const handleWalletRecharge = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(walletAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('error', 'Enter a valid recharge amount.');
      return;
    }
    const tx = {
      id: `wtx-${Date.now()}`,
      ref: walletRef.trim() || `WLT${Date.now().toString().slice(-8)}`,
      type: 'Recharge' as const,
      amount: amt,
      currency,
      note: walletNote.trim() || 'Wallet recharge request',
      date: todayIso(),
      status: 'Completed' as const,
    };
    persistDetails({
      ...details,
      walletBalance: details.walletBalance + amt,
      walletTransactions: [tx, ...details.walletTransactions],
    });
    setWalletAmount('');
    setWalletNote('');
    setWalletRef('');
    setWalletModalOpen(false);
    setActiveTab('wallet');
    notify('success', 'Wallet recharge recorded.');
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const payable = Number(newInvoice.payableAmount);
    if (!newInvoice.title.trim() || !Number.isFinite(payable) || payable <= 0) {
      notify('error', 'Enter an activity title and valid payable amount.');
      return;
    }
    const suffix = Date.now().toString().slice(-10);
    const inv: VendorInvoiceRecord = {
      id: `inv-${Date.now()}`,
      invoiceRef: `INV${suffix}`,
      approvalState: 'Approval Pending',
      invoiceStatus: 'Pending',
      generatedOn: todayIso(),
      dateOfBooking: todayIso(),
      dateOfTravel: newInvoice.dateOfTravel || todayIso(),
      title: newInvoice.title.trim(),
      variant: newInvoice.variant.trim() || 'Standard Ticket',
      bookingPnr: newInvoice.bookingPnr.trim().toUpperCase() || `BK${suffix.slice(-6)}`,
      bookingStatus: 'Upcoming',
      totalInventory: Math.max(1, Number(newInvoice.totalInventory || 1)),
      payableAmount: payable,
      paidAmount: 0,
      currency,
      parts: [
        {
          part: 1,
          ref: `VPP${suffix}`,
          amount: payable,
          dueAmount: payable,
          dueDate: newInvoice.dueDate || todayIso(),
          status: 'Due',
          paidOn: '',
          settlementRef: '',
        },
      ],
    };
    const nextDetails = {
      ...details,
      upcomingBookings: details.upcomingBookings + 1,
      invoices: [inv, ...details.invoices],
    };
    persistDetails(nextDetails);
    const newDue = nextDetails.invoices.reduce(
      (s, x) => s + Math.max(0, x.payableAmount - x.paidAmount),
      0
    );
    const newDueCount = nextDetails.invoices.filter((x) => x.payableAmount > x.paidAmount).length;
    persistVendor({
      ...vendor,
      paymentsDueAmount: newDue,
      partPaymentsDueCount: newDueCount,
    });
    setInvoiceModalOpen(false);
    setNewInvoice({
      title: '',
      variant: '',
      bookingPnr: '',
      dateOfTravel: todayIso(),
      totalInventory: '1',
      payableAmount: '',
      dueDate: todayIso(),
    });
    notify('success', 'Invoice added.');
  };

  const handleMarkInvoicePaid = (inv: VendorInvoiceRecord) => {
    const settleRef = `STL${Date.now().toString().slice(-8)}`;
    const updatedInvoices = details.invoices.map((item) => {
      if (item.id !== inv.id) return item;
      return {
        ...item,
        approvalState: 'Approved' as const,
        invoiceStatus: 'Paid' as const,
        bookingStatus: 'Completed' as const,
        paidAmount: item.payableAmount,
        parts: item.parts.map((p) => ({
          ...p,
          dueAmount: 0,
          status: 'Paid' as const,
          paidOn: todayIso(),
          settlementRef: settleRef,
        })),
      };
    });
    const nextDetails: VendorDetailsData = {
      ...details,
      completedBookings: details.completedBookings + (inv.bookingStatus === 'Completed' ? 0 : 1),
      upcomingBookings: Math.max(
        0,
        details.upcomingBookings - (inv.bookingStatus === 'Upcoming' ? 1 : 0)
      ),
      invoices: updatedInvoices,
      payments: [
        {
          id: `pay-${Date.now()}`,
          ref: settleRef,
          amount: Math.max(0, inv.payableAmount - inv.paidAmount),
          currency: inv.currency || currency,
          method: 'Settlement',
          settlementRef: inv.invoiceRef,
          paidOn: todayIso(),
          status: 'Completed',
        },
        ...details.payments,
      ],
    };
    persistDetails(nextDetails);
    const newDue = updatedInvoices.reduce(
      (s, x) => s + Math.max(0, x.payableAmount - x.paidAmount),
      0
    );
    const newDueCount = updatedInvoices.filter((x) => x.payableAmount > x.paidAmount).length;
    persistVendor({
      ...vendor,
      paymentsDueAmount: newDue,
      partPaymentsDueCount: newDueCount,
    });
    setSelectedInvoice(null);
    notify('success', 'Invoice marked as paid and settlement recorded.');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(newPayment.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('error', 'Enter a valid payment amount.');
      return;
    }
    const suffix = Date.now().toString().slice(-8);
    persistDetails({
      ...details,
      payments: [
        {
          id: `pay-${Date.now()}`,
          ref: `PAY${suffix}`,
          amount: amt,
          currency,
          method: newPayment.method,
          settlementRef: newPayment.settlementRef.trim() || `STL${suffix}`,
          paidOn: newPayment.paidOn || todayIso(),
          status: 'Completed',
        },
        ...details.payments,
      ],
    });
    setNewPayment({ amount: '', method: 'Bank Transfer', settlementRef: '', paidOn: todayIso() });
    setPaymentModalOpen(false);
    notify('success', 'Payment recorded.');
  };

  const handleAddAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(newAdjustment.amount);
    if (!Number.isFinite(amt) || amt <= 0 || !newAdjustment.reason.trim()) {
      notify('error', 'Enter an amount and reason.');
      return;
    }
    persistDetails({
      ...details,
      adjustments: [
        {
          id: `adj-${Date.now()}`,
          ref: `ADJ${Date.now().toString().slice(-7)}`,
          type: newAdjustment.type,
          amount: amt,
          currency,
          reason: newAdjustment.reason.trim(),
          date: todayIso(),
        },
        ...details.adjustments,
      ],
    });
    setNewAdjustment({ type: 'Credit', amount: '', reason: '' });
    setAdjustmentModalOpen(false);
    notify('success', 'Adjustment saved.');
  };

  const handleAddDispute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDispute.subject.trim()) {
      notify('error', 'Enter a dispute subject.');
      return;
    }
    const record: VendorDisputeRecord = {
      id: `dsp-${Date.now()}`,
      ref: `DSP${Date.now().toString().slice(-7)}`,
      subject: newDispute.subject.trim(),
      amount: Number(newDispute.amount || 0),
      currency,
      date: todayIso(),
      status: 'Open',
      notes: newDispute.notes.trim(),
    };
    persistDetails({
      ...details,
      disputes: [record, ...details.disputes],
    });
    setNewDispute({ subject: '', amount: '', notes: '' });
    setDisputeModalOpen(false);
    notify('success', 'Dispute logged.');
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.name.trim() || !newUser.email.trim()) {
      notify('error', 'Name and email are required.');
      return;
    }
    const record: VendorPortalUserRecord = {
      id: `vu-${Date.now()}`,
      name: newUser.name.trim(),
      email: newUser.email.trim(),
      role: newUser.role,
      status: 'active',
      addedOn: todayIso(),
    };
    persistDetails({
      ...details,
      users: [record, ...details.users],
    });
    setNewUser({ name: '', email: '', role: 'Operations' });
    setUserModalOpen(false);
    notify('success', 'Vendor portal user added.');
  };

  const handleToggleVenuePaymentMode = (mode: string) => {
    const current = Array.isArray(vendor.venuePaymentModes) ? vendor.venuePaymentModes : [];
    const next = current.includes(mode)
      ? current.filter((m) => m !== mode)
      : [...current, mode];
    persistVendor({ ...vendor, venuePaymentModes: next });
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Top Action Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/accounts/vendors')}
            aria-label="Back to Vendors"
            className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white uppercase truncate">
              {vendor.companyName}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                vendor.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  vendor.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {vendor.status === 'active' ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5 text-slate-500" />
            <span>Request Wallet Recharge</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadLedger}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Download Ledger</span>
          </button>

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>More Actions</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-30 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    navigate(`/accounts/vendors/${vendor.id}/edit`);
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                  <span>Edit Vendor</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setInvoiceModalOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-slate-400" />
                  <span>Add Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handleToggleStatus();
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>{vendor.status === 'active' ? 'Deactivate Vendor' : 'Activate Vendor'}</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setDeleteConfirmOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Vendor</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Vendor Summary Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        {/* Top Row: Basic Details & Taxation Details + Edit Information */}
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {/* Basic Details */}
            <div className="space-y-2.5 md:pr-6 md:border-r md:border-slate-100 dark:md:border-slate-800">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Basic Details
              </p>
              <div className="grid grid-cols-[84px_1fr] gap-y-2 text-xs">
                <span className="text-slate-400">Email</span>
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {vendor.email || '—'}
                </span>

                <span className="text-slate-400">Phone</span>
                <span className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatVendorPhone(vendor.phoneDialCode, vendor.phoneNumber)}
                </span>

                <span className="text-slate-400">Country</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {vendor.country || '—'}
                </span>
              </div>
            </div>

            {/* Taxation Details */}
            <div className="space-y-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Taxation Details
              </p>
              <div className="grid grid-cols-[84px_1fr] gap-y-2 text-xs items-center">
                <span className="text-slate-400">GSTIN</span>
                <span className="font-semibold font-mono text-slate-900 dark:text-white">
                  {vendor.gstin || vendor.taxId || '—'}
                </span>

                <span className="text-slate-400">PAN</span>
                <span className="font-semibold font-mono text-slate-900 dark:text-white">
                  {vendor.pan || '—'}
                </span>

                <span className="text-slate-400">TDS Rate</span>
                <span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-semibold tabular-nums">
                    {vendor.tdsRate || vendor.withholdingTaxPercent || '0.0'}%
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div ref={editMenuRef} className="relative self-start shrink-0">
            <button
              type="button"
              onClick={() => setEditMenuOpen((prev) => !prev)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Edit Information</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {editMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-30 text-xs">
                {[
                  { label: 'Company Details', step: 0 },
                  { label: 'Bank Details', step: 1 },
                  { label: 'Tax Information', step: 2 },
                  { label: 'Alerts', step: 3 },
                  { label: 'Settings', step: 4 },
                ].map((item) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => {
                      setEditMenuOpen(false);
                      navigate(`/accounts/vendors/${vendor.id}/edit?step=${item.step}`);
                    }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Row: 4 KPI Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="p-4 sm:px-6 sm:py-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Wallet Balance
            </p>
            <p
              className={`mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums ${
                details.walletBalance < 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {details.walletBalance < 0 ? '-' : ''}
              {formatAdminCurrency(Math.abs(details.walletBalance), currency)}
            </p>
          </div>

          <div className="p-4 sm:px-6 sm:py-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Settlements Due
            </p>
            <div className="mt-1 flex items-baseline gap-2 flex-wrap">
              <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatAdminCurrency(settlementsDue.amount, currency)}
              </span>
              {settlementsDue.count > 0 && (
                <span className="text-[11px] text-slate-400 tabular-nums">
                  across {settlementsDue.count}
                </span>
              )}
            </div>
          </div>

          <div className="p-4 sm:px-6 sm:py-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Upcoming Bookings
            </p>
            <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {details.upcomingBookings}
            </p>
          </div>

          <div className="p-4 sm:px-6 sm:py-5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Completed Bookings
            </p>
            <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {details.completedBookings}
            </p>
          </div>
        </div>
      </div>

      {/* Horizontal Underline Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-6 min-w-max">
          {DETAIL_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 text-xs tracking-wide transition-colors border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'border-[#0b66f5] text-[#0b66f5] dark:border-sky-400 dark:text-sky-400 font-bold'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {/* Invoices Filter Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center w-full lg:max-w-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-[#0b66f5]/15 focus-within:border-[#0b66f5]">
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Search invoices by ref or PNR"
                className="flex-1 h-9 px-3 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <span className="h-9 w-9 border-l border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={approvalFilter}
                onChange={(e) => setApprovalFilter(e.target.value)}
                aria-label="Filter by approval status"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0b66f5] cursor-pointer"
              >
                <option value="all">Approval status</option>
                <option value="Approval Pending">Approval Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>

              <select
                value={invoiceStatusFilter}
                onChange={(e) => setInvoiceStatusFilter(e.target.value)}
                aria-label="Filter by invoice status"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0b66f5] cursor-pointer"
              >
                <option value="all">Invoice status</option>
                <option value="Pending">Pending</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Paid">Paid</option>
              </select>

              <select
                value={invoiceSort}
                onChange={(e) => setInvoiceSort(e.target.value as 'newest' | 'oldest')}
                aria-label="Sort invoices"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0b66f5] cursor-pointer"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>

              <button
                type="button"
                onClick={() => setInvoiceModalOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Invoice</span>
              </button>
            </div>
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl py-16 px-6 text-center">
              <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-[#0b66f5] dark:text-sky-400 flex items-center justify-center mx-auto mb-3">
                <Receipt className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {details.invoices.length === 0 ? 'No invoices yet' : 'No matching invoices'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                {details.invoices.length === 0
                  ? 'Add a vendor invoice to track booking payables, approval states, and part payments.'
                  : 'Try adjusting your search or filter selections.'}
              </p>
              {details.invoices.length === 0 && (
                <button
                  type="button"
                  onClick={() => setInvoiceModalOpen(true)}
                  className="mt-4 h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Invoice</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredInvoices.map((inv) => {
                const isPaid = inv.invoiceStatus === 'Paid';
                return (
                  <article
                    key={inv.id}
                    className="relative bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden p-5 sm:p-6 space-y-5"
                  >
                    {/* Top Ticket Metadata Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pb-4 border-b border-dashed border-slate-200 dark:border-slate-800 text-xs">
                      <div className="flex items-start gap-2.5">
                        <span className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                          <FileText className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-400">Invoice Ref</p>
                          <p className="font-semibold font-mono text-slate-900 dark:text-white truncate">
                            {inv.invoiceRef}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <span className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                          <FileText className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="text-[11px] text-slate-400">Approval State</p>
                          <span
                            className={`mt-0.5 inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-semibold border ${
                              inv.approvalState === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                : inv.approvalState === 'Rejected'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                                : 'bg-blue-50 text-[#0b66f5] border-blue-200 dark:bg-blue-950/40 dark:text-sky-300 dark:border-blue-800'
                            }`}
                          >
                            {inv.approvalState}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <span className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                          <Calendar className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="text-[11px] text-slate-400">Generated On</p>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {formatDateLabel(inv.generatedOn)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <span className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                          <Calendar className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="text-[11px] text-slate-400">Date of Booking</p>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {formatDateLabel(inv.dateOfBooking)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <span className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                          <Calendar className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="text-[11px] text-slate-400">Date of Travel</p>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {formatDateLabel(inv.dateOfTravel)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Experience Title & Status Stamp */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-4 min-w-0 flex-1">
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-lg bg-[#0b66f5] text-white flex items-center justify-center shrink-0">
                            <Lightbulb className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {inv.title}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Variant: {inv.variant}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
                          <div className="flex items-start gap-2">
                            <Ticket className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                            <div>
                              <p className="text-[11px] text-slate-400">Booking PNR</p>
                              <p className="font-bold font-mono text-[#0b66f5] dark:text-sky-400">
                                {inv.bookingPnr}
                              </p>
                            </div>
                          </div>

                          <div>
                            <p className="text-[11px] text-slate-400">Booking Status</p>
                            <span
                              className={`mt-0.5 inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-semibold border ${
                                inv.bookingStatus === 'Completed'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                  : inv.bookingStatus === 'Cancelled'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                                  : 'bg-blue-50 text-[#0b66f5] border-blue-200 dark:bg-blue-950/40 dark:text-sky-300 dark:border-blue-800'
                              }`}
                            >
                              {inv.bookingStatus}
                            </span>
                          </div>

                          <div>
                            <p className="text-[11px] text-slate-400">Total Inventory</p>
                            <p className="font-semibold font-mono text-slate-900 dark:text-white">
                              {inv.totalInventory}
                            </p>
                          </div>

                          <div>
                            <p className="text-[11px] text-slate-400">Payable Amount</p>
                            <p className="font-bold font-mono tabular-nums text-[#0b66f5] dark:text-sky-400">
                              {formatAdminCurrency(inv.payableAmount, inv.currency || currency)}
                            </p>
                          </div>

                          <div>
                            <p className="text-[11px] text-slate-400">Paid Amount</p>
                            <p className="font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatAdminCurrency(inv.paidAmount, inv.currency || currency)}
                            </p>
                          </div>

                          <div>
                            <p className="text-[11px] text-slate-400">Payment Parts</p>
                            <p className="font-semibold font-mono text-slate-900 dark:text-white">
                              {inv.parts.length}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Subtle Stamp Badge */}
                      <div
                        className={`hidden sm:flex w-20 h-20 rounded-full border-2 items-center justify-center -rotate-12 shrink-0 select-none ${
                          isPaid
                            ? 'border-emerald-500/70 text-emerald-600 dark:text-emerald-400'
                            : 'border-rose-500/70 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <span className="text-[11px] font-black tracking-widest uppercase">
                          {isPaid ? 'PAID' : 'PENDING'}
                        </span>
                      </div>
                    </div>

                    {/* Payment Parts Sub-table */}
                    <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                      <table className="w-full text-left text-xs min-w-[680px]">
                        <thead>
                          <tr className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            <th className="py-2 pr-3">Part</th>
                            <th className="py-2 px-3">Ref.</th>
                            <th className="py-2 px-3">Amount</th>
                            <th className="py-2 px-3">Due Amount</th>
                            <th className="py-2 px-3">Due Date</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Paid On</th>
                            <th className="py-2 pl-3">Settlement Ref</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {inv.parts.map((part) => (
                            <tr key={part.ref} className="text-slate-700 dark:text-slate-300">
                              <td className="py-2.5 pr-3 font-mono">{part.part}</td>
                              <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-white">
                                {part.ref}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums">
                                {formatAdminCurrency(part.amount, inv.currency || currency)}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums">
                                {formatAdminCurrency(part.dueAmount, inv.currency || currency)}
                              </td>
                              <td className="py-2.5 px-3">{formatDateLabel(part.dueDate)}</td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-semibold border ${
                                    part.status === 'Paid'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                      : 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                                  }`}
                                >
                                  {part.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                {part.paidOn ? formatDateLabel(part.paidOn) : '--'}
                              </td>
                              <td className="py-2.5 pl-3 font-mono">
                                {part.settlementRef || '--'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="h-9 px-5 rounded-full bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        View Details
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Payments</h2>
            <button
              type="button"
              onClick={() => setPaymentModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Record Payment
            </button>
          </div>
          {details.payments.length === 0 ? (
            <div className="py-14 text-center px-4">
              <CreditCard className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-white">No payments yet</p>
              <p className="text-xs text-slate-500 mt-1">Record a settlement payout to display it here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Payment Ref</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Settlement Ref</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {details.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">{p.ref}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.method}</td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">{p.settlementRef}</td>
                      <td className="py-3 px-4">{formatDateLabel(p.paidOn)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatAdminCurrency(p.amount, p.currency || currency)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10.5px] font-semibold">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'adjustments' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Adjustments</h2>
            <button
              type="button"
              onClick={() => setAdjustmentModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Adjustment
            </button>
          </div>
          {details.adjustments.length === 0 ? (
            <div className="py-14 text-center px-4">
              <SlidersHorizontal className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-white">No adjustments recorded</p>
              <p className="text-xs text-slate-500 mt-1">Log credit or debit adjustments for this vendor.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Ref</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {details.adjustments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">{a.ref}</td>
                      <td className="py-3 px-4">{a.type}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{a.reason}</td>
                      <td className="py-3 px-4">{formatDateLabel(a.date)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {formatAdminCurrency(a.amount, a.currency || currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'wallet' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Wallet Transactions</h2>
            <button
              type="button"
              onClick={() => setWalletModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" /> Recharge Wallet
            </button>
          </div>
          {details.walletTransactions.length === 0 ? (
            <div className="py-14 text-center px-4">
              <Wallet className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-white">No wallet transactions yet</p>
              <p className="text-xs text-slate-500 mt-1">Request a wallet recharge to add balance entries.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Ref</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Note</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {details.walletTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">{tx.ref}</td>
                      <td className="py-3 px-4">{tx.type}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{tx.note}</td>
                      <td className="py-3 px-4">{formatDateLabel(tx.date)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatAdminCurrency(tx.amount, tx.currency || currency)}
                      </td>
                      <td className="py-3 px-4">{tx.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'disputes' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Disputes</h2>
            <button
              type="button"
              onClick={() => setDisputeModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Log Dispute
            </button>
          </div>
          {details.disputes.length === 0 ? (
            <div className="py-14 text-center px-4">
              <Flag className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-white">No disputes open</p>
              <p className="text-xs text-slate-500 mt-1">All settlements and bookings are clear.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Ref</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {details.disputes.map((d) => (
                    <tr key={d.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">{d.ref}</td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200">{d.subject}</td>
                      <td className="py-3 px-4">{formatDateLabel(d.date)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {formatAdminCurrency(d.amount, d.currency || currency)}
                      </td>
                      <td className="py-3 px-4">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Vendor Users</h2>
            <button
              type="button"
              onClick={() => setUserModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add User
            </button>
          </div>
          {details.users.length === 0 ? (
            <div className="py-14 text-center px-4">
              <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-white">No portal users added</p>
              <p className="text-xs text-slate-500 mt-1">Invite contacts from this vendor to manage bookings and settlements.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Added</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {details.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{u.name}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="py-3 px-4">{u.role}</td>
                      <td className="py-3 px-4">{formatDateLabel(u.addedOn)}</td>
                      <td className="py-3 px-4 capitalize">{u.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Status of the Vendor
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    vendor.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {vendor.status === 'active' ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {vendor.status === 'active'
                  ? "Deactivating the vendor hides it from users so they can't make bookings."
                  : 'This vendor is hidden from users and cannot accept new bookings.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleStatus}
              className={`h-9 px-4 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer shrink-0 ${
                vendor.status === 'active'
                  ? 'bg-rose-500 hover:bg-rose-600'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {vendor.status === 'active' ? 'Deactivate Vendor' : 'Activate Vendor'}
            </button>
          </div>

          <div ref={paymentModesRef} className="relative max-w-2xl">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Available Payment Modes For Customers to pay at the Venue
            </label>
            <button
              type="button"
              onClick={() => setPaymentModesOpen((prev) => !prev)}
              className="w-full min-h-10 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {(vendor.venuePaymentModes || []).length === 0 ? (
                  <span className="text-[13px] text-slate-400">Select payment modes</span>
                ) : (
                  vendor.venuePaymentModes.map((mode) => (
                    <span
                      key={mode}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-[#0b66f5] dark:text-sky-300 text-xs font-medium"
                    >
                      <span>{mode}</span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleVenuePaymentMode(mode);
                        }}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </span>
                    </span>
                  ))
                )}
              </div>
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {paymentModesOpen && (
              <div className="absolute z-20 mt-1.5 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 max-h-56 overflow-y-auto">
                {VENUE_PAYMENT_MODES.map((mode) => {
                  const selected = (vendor.venuePaymentModes || []).includes(mode);
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleToggleVenuePaymentMode(mode)}
                      className="w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className={selected ? 'font-semibold text-[#0b66f5] dark:text-sky-400' : ''}>
                        {mode}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#0b66f5]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Bypass Acknowledgement
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(vendor.bypassAcknowledgement)}
              onClick={() =>
                persistVendor({
                  ...vendor,
                  bypassAcknowledgement: !vendor.bypassAcknowledgement,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                vendor.bypassAcknowledgement
                  ? 'bg-[#0b66f5]'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-flex h-4.5 w-4.5 transform items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
                  vendor.bypassAcknowledgement ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              >
                {vendor.bypassAcknowledgement ? (
                  <Check className="w-2.5 h-2.5 text-[#0b66f5]" strokeWidth={3} />
                ) : (
                  <X className="w-2.5 h-2.5 text-slate-400" strokeWidth={3} />
                )}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-2xl pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Portal Type
              </label>
              <select
                value={vendor.portalType}
                onChange={(e) =>
                  persistVendor({ ...vendor, portalType: e.target.value as VendorPortalType })
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white"
              >
                {PORTAL_TYPES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Default Commission (%)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                max="100"
                value={vendor.commissionPercent}
                onChange={(e) => persistVendor({ ...vendor, commissionPercent: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate(`/accounts/vendors/${vendor.id}/edit`)}
              className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Open Full Edit Wizard</span>
            </button>
          </div>
        </div>
      )}

      {/* Invoice Detail Modal */}
      <AdminModalShell
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        maxWidthClass="max-w-lg"
      >
        {selectedInvoice && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-mono">
                  {selectedInvoice.invoiceRef}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{selectedInvoice.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400">Booking PNR</span>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white">{selectedInvoice.bookingPnr}</p>
                </div>
                <div>
                  <span className="text-slate-400">Approval State</span>
                  <p className="font-semibold text-slate-900 dark:text-white">{selectedInvoice.approvalState}</p>
                </div>
                <div>
                  <span className="text-slate-400">Payable Amount</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatAdminCurrency(selectedInvoice.payableAmount, selectedInvoice.currency || currency)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Paid Amount</span>
                  <p className="font-mono font-bold text-emerald-600">
                    {formatAdminCurrency(selectedInvoice.paidAmount, selectedInvoice.currency || currency)}
                  </p>
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              {selectedInvoice.invoiceStatus !== 'Paid' && (
                <button
                  type="button"
                  onClick={() => handleMarkInvoicePaid(selectedInvoice)}
                  className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer"
                >
                  Mark as Paid
                </button>
              )}
            </div>
          </div>
        )}
      </AdminModalShell>

      {/* Wallet Recharge Modal */}
      <AdminModalShell open={walletModalOpen} onClose={() => setWalletModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleWalletRecharge} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Request Wallet Recharge</h3>
            <button type="button" onClick={() => setWalletModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Amount ({currency})</label>
              <input type="number" step="any" min="0.01" required value={walletAmount} onChange={(e) => setWalletAmount(e.target.value)} placeholder="0.00" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Reference (Optional)</label>
              <input type="text" value={walletRef} onChange={(e) => setWalletRef(e.target.value)} placeholder="Wire or transaction ref" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Note</label>
              <textarea rows={2} value={walletNote} onChange={(e) => setWalletNote(e.target.value)} placeholder="Recharge reason or approval note" className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white resize-none" />
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={() => setWalletModalOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer">Submit Recharge</button>
          </div>
        </form>
      </AdminModalShell>

      {/* Add Invoice Modal */}
      <AdminModalShell open={invoiceModalOpen} onClose={() => setInvoiceModalOpen(false)} maxWidthClass="max-w-lg">
        <form onSubmit={handleCreateInvoice} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Invoice</h3>
            <button type="button" onClick={() => setInvoiceModalOpen(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Activity Title *</label>
              <input type="text" required value={newInvoice.title} onChange={(e) => setNewInvoice((p) => ({ ...p, title: e.target.value }))} placeholder="e.g., Colosseum Priority Entry" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Variant</label>
              <input type="text" value={newInvoice.variant} onChange={(e) => setNewInvoice((p) => ({ ...p, variant: e.target.value }))} placeholder="Standard Ticket" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Booking PNR</label>
              <input type="text" value={newInvoice.bookingPnr} onChange={(e) => setNewInvoice((p) => ({ ...p, bookingPnr: e.target.value }))} placeholder="Auto-generated if empty" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Payable Amount ({currency}) *</label>
              <input type="number" step="any" min="0.01" required value={newInvoice.payableAmount} onChange={(e) => setNewInvoice((p) => ({ ...p, payableAmount: e.target.value }))} placeholder="0.00" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Total Inventory</label>
              <input type="number" min="1" value={newInvoice.totalInventory} onChange={(e) => setNewInvoice((p) => ({ ...p, totalInventory: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Travel Date</label>
              <input type="date" value={newInvoice.dateOfTravel} onChange={(e) => setNewInvoice((p) => ({ ...p, dateOfTravel: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={() => setInvoiceModalOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer">Create Invoice</button>
          </div>
        </form>
      </AdminModalShell>

      {/* Record Payment Modal */}
      <AdminModalShell open={paymentModalOpen} onClose={() => setPaymentModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleRecordPayment} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Record Payment</h3>
            <button type="button" onClick={() => setPaymentModalOpen(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Amount ({currency}) *</label>
              <input type="number" step="any" min="0.01" required value={newPayment.amount} onChange={(e) => setNewPayment((p) => ({ ...p, amount: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Method</label>
              <select value={newPayment.method} onChange={(e) => setNewPayment((p) => ({ ...p, method: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                <option>Bank Transfer</option><option>Wire</option><option>Credit Card</option><option>PayPal</option><option>Cash</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Settlement Ref</label>
              <input type="text" value={newPayment.settlementRef} onChange={(e) => setNewPayment((p) => ({ ...p, settlementRef: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={() => setPaymentModalOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer">Save Payment</button>
          </div>
        </form>
      </AdminModalShell>

      {/* Add Adjustment Modal */}
      <AdminModalShell open={adjustmentModalOpen} onClose={() => setAdjustmentModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleAddAdjustment} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Adjustment</h3>
            <button type="button" onClick={() => setAdjustmentModalOpen(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Type</label>
              <select value={newAdjustment.type} onChange={(e) => setNewAdjustment((p) => ({ ...p, type: e.target.value as 'Credit' | 'Debit' }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                <option value="Credit">Credit</option><option value="Debit">Debit</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Amount ({currency}) *</label>
              <input type="number" step="any" min="0.01" required value={newAdjustment.amount} onChange={(e) => setNewAdjustment((p) => ({ ...p, amount: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Reason *</label>
              <textarea rows={2} required value={newAdjustment.reason} onChange={(e) => setNewAdjustment((p) => ({ ...p, reason: e.target.value }))} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white resize-none" />
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustmentModalOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer">Save Adjustment</button>
          </div>
        </form>
      </AdminModalShell>

      {/* Log Dispute Modal */}
      <AdminModalShell open={disputeModalOpen} onClose={() => setDisputeModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleAddDispute} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Log Dispute</h3>
            <button type="button" onClick={() => setDisputeModalOpen(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Subject *</label>
              <input type="text" required value={newDispute.subject} onChange={(e) => setNewDispute((p) => ({ ...p, subject: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Amount ({currency})</label>
              <input type="number" step="any" min="0" value={newDispute.amount} onChange={(e) => setNewDispute((p) => ({ ...p, amount: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Notes</label>
              <textarea rows={2} value={newDispute.notes} onChange={(e) => setNewDispute((p) => ({ ...p, notes: e.target.value }))} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white resize-none" />
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={() => setDisputeModalOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer">Save Dispute</button>
          </div>
        </form>
      </AdminModalShell>

      {/* Add User Modal */}
      <AdminModalShell open={userModalOpen} onClose={() => setUserModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleAddUser} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Vendor User</h3>
            <button type="button" onClick={() => setUserModalOpen(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Full Name *</label>
              <input type="text" required value={newUser.name} onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Email *</label>
              <input type="email" required value={newUser.email} onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Role</label>
              <select value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as VendorPortalUserRecord['role'] }))} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                <option>Admin</option><option>Finance</option><option>Operations</option><option>Viewer</option>
              </select>
            </div>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={() => setUserModalOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer">Add User</button>
          </div>
        </form>
      </AdminModalShell>

      {/* Delete Vendor Confirmation */}
      <AdminModalShell open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} maxWidthClass="max-w-sm">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delete vendor?</h3>
              <p className="text-xs text-slate-500 mt-1">
                This permanently removes <span className="font-semibold text-slate-800 dark:text-slate-200">{vendor.companyName}</span> from your vendor directory.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteConfirmOpen(false)} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">Cancel</button>
            <button type="button" onClick={handleConfirmDeleteVendor} className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">Delete</button>
          </div>
        </div>
      </AdminModalShell>
    </div>
  );
}
