import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeftRight,
  FileCheck2,
  Wallet,
  ClipboardList,
  Flag,
  Plus,
  Search,
  Edit3,
  Trash2,
  Copy,
  Power,
  Download,
  X,
  CheckCircle2,
  Clock,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import { AdminModalShell, AdminStatusBadge } from '../components/AdminMotion';
import { formatAdminCurrency } from '../utils/adminCurrency';
import { exportRowsToCsv } from '../../utils/adminConfigClient';

export type FinanceModuleKey =
  | 'settlements'
  | 'invoices'
  | 'wallet-requests'
  | 'offline-payment-requests'
  | 'vendor-disputes';

type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'date';

interface ModuleFieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  halfWidth?: boolean;
  isCurrencyAmount?: boolean;
  currencyFieldKey?: string;
}

interface ModuleRecord {
  id: string;
  status: 'active' | 'inactive';
  updatedAt: string;
  values: Record<string, string>;
}

interface FinanceModuleConfig {
  key: FinanceModuleKey;
  title: string;
  singular: string;
  description: string;
  icon: LucideIcon;
  iconBgClass: string;
  iconColorClass: string;
  emptyTitle: string;
  emptyDescription: string;
  activeLabel: string;
  inactiveLabel: string;
  primaryColumnKey: string;
  subtitleColumnKey?: string;
  columns: Array<{
    key: string;
    label: string;
    align?: 'left' | 'right';
    kind?: 'text' | 'currency' | 'badge' | 'date';
    currencyKey?: string;
  }>;
  fields: ModuleFieldDef[];
}

const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'AED', label: 'AED' },
  { value: 'GBP', label: 'GBP' },
  { value: 'INR', label: 'INR' },
  { value: 'SGD', label: 'SGD' },
  { value: 'AUD', label: 'AUD' },
  { value: 'JPY', label: 'JPY' },
];

const MODULE_CONFIGS: Record<FinanceModuleKey, FinanceModuleConfig> = {
  settlements: {
    key: 'settlements',
    title: 'Settlements',
    singular: 'Settlement',
    description:
      'Track vendor and agent payout batches, settlement references, bank transfers, and release dates.',
    icon: ArrowLeftRight,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-blue-600 dark:text-sky-400',
    emptyTitle: 'No settlements recorded yet',
    emptyDescription:
      'Create a settlement batch to track partner payouts, transfer references, and settlement currencies.',
    activeLabel: 'Settled',
    inactiveLabel: 'Pending / Draft',
    primaryColumnKey: 'reference',
    subtitleColumnKey: 'payee',
    columns: [
      { key: 'settlementType', label: 'Type', kind: 'badge' },
      {
        key: 'amount',
        label: 'Net Amount',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'method', label: 'Method' },
      { key: 'settlementDate', label: 'Settlement Date', kind: 'date' },
    ],
    fields: [
      {
        key: 'reference',
        label: 'Settlement Reference',
        type: 'text',
        required: true,
        placeholder: 'e.g., STL-2026-0042',
        halfWidth: true,
      },
      {
        key: 'settlementType',
        label: 'Settlement Type',
        type: 'select',
        defaultValue: 'Vendor Payout',
        halfWidth: true,
        options: [
          { value: 'Vendor Payout', label: 'Vendor Payout' },
          { value: 'Agent Commission', label: 'Agent Commission' },
          { value: 'Refund Batch', label: 'Refund Batch' },
          { value: 'Gateway Settlement', label: 'Gateway Settlement' },
        ],
      },
      {
        key: 'payee',
        label: 'Vendor / Partner Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Desert Horizon Tours LLC',
      },
      {
        key: 'amount',
        label: 'Net Settlement Amount',
        type: 'number',
        required: true,
        defaultValue: '0',
        placeholder: '1250.00',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'currency',
        label: 'Currency',
        type: 'select',
        defaultValue: 'USD',
        halfWidth: true,
        options: CURRENCY_OPTIONS,
      },
      {
        key: 'method',
        label: 'Transfer Method',
        type: 'select',
        defaultValue: 'Bank Transfer',
        halfWidth: true,
        options: [
          { value: 'Bank Transfer', label: 'Bank Transfer' },
          { value: 'Wire / SWIFT', label: 'Wire / SWIFT' },
          { value: 'SEPA', label: 'SEPA' },
          { value: 'Wallet Credit', label: 'Wallet Credit' },
          { value: 'Cheque', label: 'Cheque' },
        ],
      },
      {
        key: 'settlementDate',
        label: 'Settlement Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Bank Reference / Notes',
        type: 'textarea',
        placeholder: 'UTR, SWIFT reference, or reconciliation remarks...',
      },
    ],
  },
  invoices: {
    key: 'invoices',
    title: 'Invoices',
    singular: 'Invoice',
    description:
      'Generate, review, and track customer and partner invoices with due dates and payment totals.',
    icon: FileCheck2,
    iconBgClass: 'bg-emerald-50 dark:bg-emerald-500/15',
    iconColorClass: 'text-emerald-600 dark:text-emerald-400',
    emptyTitle: 'No invoices created yet',
    emptyDescription:
      'Add an invoice to track billed amounts, linked order references, and payment due dates.',
    activeLabel: 'Paid',
    inactiveLabel: 'Unpaid / Draft',
    primaryColumnKey: 'invoiceNumber',
    subtitleColumnKey: 'billedTo',
    columns: [
      { key: 'orderId', label: 'Order ID', kind: 'badge' },
      {
        key: 'amount',
        label: 'Total Amount',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'issueDate', label: 'Issued', kind: 'date' },
      { key: 'dueDate', label: 'Due Date', kind: 'date' },
    ],
    fields: [
      {
        key: 'invoiceNumber',
        label: 'Invoice Number',
        type: 'text',
        required: true,
        placeholder: 'e.g., INV-2026-1008',
        halfWidth: true,
      },
      {
        key: 'orderId',
        label: 'Linked Order ID',
        type: 'text',
        placeholder: 'e.g., OD710918879175258',
        halfWidth: true,
      },
      {
        key: 'billedTo',
        label: 'Billed To (Customer / Vendor)',
        type: 'text',
        required: true,
        placeholder: 'e.g., Skyward Travels Ltd.',
      },
      {
        key: 'amount',
        label: 'Invoice Total',
        type: 'number',
        required: true,
        defaultValue: '0',
        placeholder: '850.00',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'currency',
        label: 'Currency',
        type: 'select',
        defaultValue: 'USD',
        halfWidth: true,
        options: CURRENCY_OPTIONS,
      },
      {
        key: 'issueDate',
        label: 'Issue Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'dueDate',
        label: 'Due Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Invoice Notes',
        type: 'textarea',
        placeholder: 'Tax breakdown, billing address, or terms...',
      },
    ],
  },
  'wallet-requests': {
    key: 'wallet-requests',
    title: 'Wallet Requests',
    singular: 'Wallet Request',
    description:
      'Review agent and partner wallet top-up, credit adjustment, and withdrawal requests.',
    icon: Wallet,
    iconBgClass: 'bg-sky-50 dark:bg-sky-500/15',
    iconColorClass: 'text-sky-600 dark:text-sky-400',
    emptyTitle: 'No wallet requests yet',
    emptyDescription:
      'Log top-up or withdrawal requests to approve balances and maintain clean wallet records.',
    activeLabel: 'Approved',
    inactiveLabel: 'Pending / Draft',
    primaryColumnKey: 'requestRef',
    subtitleColumnKey: 'requester',
    columns: [
      { key: 'requestType', label: 'Request Type', kind: 'badge' },
      {
        key: 'amount',
        label: 'Amount',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'paymentProof', label: 'Payment Ref' },
      { key: 'requestDate', label: 'Date', kind: 'date' },
    ],
    fields: [
      {
        key: 'requestRef',
        label: 'Request ID',
        type: 'text',
        required: true,
        placeholder: 'e.g., WLT-2026-019',
        halfWidth: true,
      },
      {
        key: 'requestType',
        label: 'Request Type',
        type: 'select',
        defaultValue: 'Top-Up',
        halfWidth: true,
        options: [
          { value: 'Top-Up', label: 'Top-Up' },
          { value: 'Withdrawal', label: 'Withdrawal' },
          { value: 'Credit Adjustment', label: 'Credit Adjustment' },
          { value: 'Refund to Wallet', label: 'Refund to Wallet' },
        ],
      },
      {
        key: 'requester',
        label: 'Account / Agent Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Horizon Travel Agency',
      },
      {
        key: 'amount',
        label: 'Requested Amount',
        type: 'number',
        required: true,
        defaultValue: '0',
        placeholder: '500.00',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'currency',
        label: 'Currency',
        type: 'select',
        defaultValue: 'USD',
        halfWidth: true,
        options: CURRENCY_OPTIONS,
      },
      {
        key: 'paymentProof',
        label: 'Transaction / Proof Ref',
        type: 'text',
        placeholder: 'e.g., TXN-8839201',
        halfWidth: true,
      },
      {
        key: 'requestDate',
        label: 'Request Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Approval Notes',
        type: 'textarea',
        placeholder: 'Bank slip verification notes or rejection reason...',
      },
    ],
  },
  'offline-payment-requests': {
    key: 'offline-payment-requests',
    title: 'Offline Payment Requests',
    singular: 'Offline Payment Request',
    description:
      'Verify manual bank transfers, cash receipts, cheque deposits, and offline booking payment proofs.',
    icon: ClipboardList,
    iconBgClass: 'bg-amber-50 dark:bg-amber-500/15',
    iconColorClass: 'text-amber-600 dark:text-amber-400',
    emptyTitle: 'No offline payment requests',
    emptyDescription:
      'Record manual bank transfer, cash, or cheque payment submissions awaiting finance verification.',
    activeLabel: 'Verified',
    inactiveLabel: 'Pending Review',
    primaryColumnKey: 'orderId',
    subtitleColumnKey: 'customerName',
    columns: [
      { key: 'paymentMethod', label: 'Method', kind: 'badge' },
      {
        key: 'amount',
        label: 'Amount',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'receiptRef', label: 'Receipt / UTR' },
      { key: 'submittedDate', label: 'Submitted', kind: 'date' },
    ],
    fields: [
      {
        key: 'orderId',
        label: 'Order ID',
        type: 'text',
        required: true,
        placeholder: 'e.g., OD710918879175258',
        halfWidth: true,
      },
      {
        key: 'paymentMethod',
        label: 'Payment Method',
        type: 'select',
        defaultValue: 'Bank Transfer',
        halfWidth: true,
        options: [
          { value: 'Bank Transfer', label: 'Bank Transfer' },
          { value: 'Cash Deposit', label: 'Cash Deposit' },
          { value: 'POS Terminal', label: 'POS Terminal' },
          { value: 'Cheque', label: 'Cheque' },
          { value: 'Payment Link', label: 'Payment Link' },
        ],
      },
      {
        key: 'customerName',
        label: 'Customer / Sender Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Rohan Kapoor',
      },
      {
        key: 'amount',
        label: 'Paid Amount',
        type: 'number',
        required: true,
        defaultValue: '0',
        placeholder: '420.00',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'currency',
        label: 'Currency',
        type: 'select',
        defaultValue: 'USD',
        halfWidth: true,
        options: CURRENCY_OPTIONS,
      },
      {
        key: 'receiptRef',
        label: 'Receipt / UTR Number',
        type: 'text',
        placeholder: 'e.g., UTR992019283',
        halfWidth: true,
      },
      {
        key: 'submittedDate',
        label: 'Submitted Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Verification Notes',
        type: 'textarea',
        placeholder: 'Bank statement match details or follow-up instructions...',
      },
    ],
  },
  'vendor-disputes': {
    key: 'vendor-disputes',
    title: 'Vendor Disputes',
    singular: 'Vendor Dispute',
    description:
      'Track vendor billing discrepancies, cancellation fee claims, chargebacks, and dispute resolutions.',
    icon: Flag,
    iconBgClass: 'bg-rose-50 dark:bg-rose-500/15',
    iconColorClass: 'text-rose-600 dark:text-rose-400',
    emptyTitle: 'No vendor disputes logged',
    emptyDescription:
      'Open a dispute record to track contested vendor charges, supporting booking IDs, and resolution status.',
    activeLabel: 'Open / Active',
    inactiveLabel: 'Resolved / Closed',
    primaryColumnKey: 'disputeRef',
    subtitleColumnKey: 'vendorName',
    columns: [
      { key: 'reason', label: 'Reason', kind: 'badge' },
      { key: 'orderId', label: 'Order ID' },
      {
        key: 'disputedAmount',
        label: 'Disputed Amount',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'raisedDate', label: 'Raised Date', kind: 'date' },
    ],
    fields: [
      {
        key: 'disputeRef',
        label: 'Dispute Reference',
        type: 'text',
        required: true,
        placeholder: 'e.g., DSP-2026-007',
        halfWidth: true,
      },
      {
        key: 'orderId',
        label: 'Order / Voucher ID',
        type: 'text',
        placeholder: 'e.g., OD710918879175258',
        halfWidth: true,
      },
      {
        key: 'vendorName',
        label: 'Vendor Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Alpine Adventures GmbH',
      },
      {
        key: 'reason',
        label: 'Dispute Reason',
        type: 'select',
        defaultValue: 'Overcharge',
        halfWidth: true,
        options: [
          { value: 'Overcharge', label: 'Overcharge' },
          { value: 'No-Show Fee', label: 'No-Show Fee' },
          { value: 'Cancellation Claim', label: 'Cancellation Claim' },
          { value: 'Service Mismatch', label: 'Service Mismatch' },
          { value: 'Duplicate Billing', label: 'Duplicate Billing' },
        ],
      },
      {
        key: 'raisedDate',
        label: 'Date Raised',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'disputedAmount',
        label: 'Disputed Amount',
        type: 'number',
        required: true,
        defaultValue: '0',
        placeholder: '180.00',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'currency',
        label: 'Currency',
        type: 'select',
        defaultValue: 'USD',
        halfWidth: true,
        options: CURRENCY_OPTIONS,
      },
      {
        key: 'notes',
        label: 'Case Summary / Resolution',
        type: 'textarea',
        placeholder: 'Evidence summary, vendor replies, and final outcome...',
      },
    ],
  },
};

function getStorageKey(moduleKey: FinanceModuleKey): string {
  return `tiqsey_admin_finance_${moduleKey}_v1`;
}

function loadRecords(moduleKey: FinanceModuleKey): ModuleRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKey(moduleKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords(moduleKey: FinanceModuleKey, records: ModuleRecord[]): void {
  try {
    localStorage.setItem(getStorageKey(moduleKey), JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function buildDefaultFormValues(config: FinanceModuleConfig): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of config.fields) {
    values[field.key] = field.defaultValue ?? '';
  }
  return values;
}

export default function FinanceModulePage({ moduleKey }: { moduleKey: FinanceModuleKey }) {
  const config = MODULE_CONFIGS[moduleKey];
  const Icon = config.icon;
  const { notify } = useAdminToast();

  const [records, setRecords] = useState<ModuleRecord[]>(() => loadRecords(moduleKey));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ModuleRecord | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>(() =>
    buildDefaultFormValues(config)
  );
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');
  const [deleteTarget, setDeleteTarget] = useState<ModuleRecord | null>(null);

  useEffect(() => {
    setRecords(loadRecords(moduleKey));
    setSearchQuery('');
    setStatusFilter('all');
    setModalOpen(false);
    setEditingRecord(null);
    setDeleteTarget(null);
  }, [moduleKey]);

  const updateRecords = (next: ModuleRecord[]) => {
    setRecords(next);
    saveRecords(moduleKey, next);
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (!q) return true;
      return Object.values(rec.values).some((val) => String(val).toLowerCase().includes(q));
    });
  }, [records, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    const active = records.filter((r) => r.status === 'active').length;
    return {
      total: records.length,
      active,
      inactive: records.length - active,
    };
  }, [records]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormValues(buildDefaultFormValues(config));
    setFormStatus('active');
    setModalOpen(true);
  };

  const openEditModal = (record: ModuleRecord) => {
    setEditingRecord(record);
    setFormValues({ ...buildDefaultFormValues(config), ...record.values });
    setFormStatus(record.status);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const primaryVal = (formValues[config.primaryColumnKey] || '').trim();
    if (!primaryVal) {
      notify('error', `Please enter a valid ${config.singular.toLowerCase()} reference.`);
      return;
    }

    const nowIso = new Date().toISOString();
    if (editingRecord) {
      const next = records.map((r) =>
        r.id === editingRecord.id
          ? { ...r, status: formStatus, updatedAt: nowIso, values: { ...formValues } }
          : r
      );
      updateRecords(next);
      notify('success', `${config.singular} updated.`);
    } else {
      const created: ModuleRecord = {
        id: `${moduleKey}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        status: formStatus,
        updatedAt: nowIso,
        values: { ...formValues },
      };
      updateRecords([created, ...records]);
      notify('success', `${config.singular} added.`);
    }
    setModalOpen(false);
    setEditingRecord(null);
  };

  const handleToggleStatus = (record: ModuleRecord) => {
    const nextStatus = record.status === 'active' ? 'inactive' : 'active';
    const next = records.map((r) =>
      r.id === record.id
        ? { ...r, status: nextStatus as 'active' | 'inactive', updatedAt: new Date().toISOString() }
        : r
    );
    updateRecords(next);
    notify(
      'success',
      `${config.singular} marked as ${nextStatus === 'active' ? config.activeLabel : config.inactiveLabel}.`
    );
  };

  const handleDuplicate = (record: ModuleRecord) => {
    const baseName = record.values[config.primaryColumnKey] || config.singular;
    const copy: ModuleRecord = {
      id: `${moduleKey}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      status: 'inactive',
      updatedAt: new Date().toISOString(),
      values: {
        ...record.values,
        [config.primaryColumnKey]: `${baseName} (Copy)`,
      },
    };
    updateRecords([copy, ...records]);
    notify('success', `${config.singular} duplicated.`);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    updateRecords(records.filter((r) => r.id !== deleteTarget.id));
    setDeleteTarget(null);
    notify('success', `${config.singular} deleted.`);
  };

  const handleExportCsv = () => {
    const headers = [
      config.singular,
      ...config.columns.map((c) => c.label),
      'Status',
      'Updated At',
    ];
    const rows = filteredRecords.map((r) => [
      r.values[config.primaryColumnKey] || '',
      ...config.columns.map((c) => {
        if (c.kind === 'currency') {
          const curr = (c.currencyKey ? r.values[c.currencyKey] : 'USD') || 'USD';
          return formatAdminCurrency(r.values[c.key] || 0, curr);
        }
        return r.values[c.key] || '';
      }),
      r.status === 'active' ? config.activeLabel : config.inactiveLabel,
      r.updatedAt.slice(0, 10),
    ]);
    exportRowsToCsv(
      `tiqsey-${moduleKey}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    notify('success', `Exported ${filteredRecords.length} ${config.title.toLowerCase()} to CSV.`);
  };

  const renderCellValue = (
    row: ModuleRecord,
    col: FinanceModuleConfig['columns'][number]
  ) => {
    const raw = row.values[col.key] || '';

    if (col.kind === 'currency') {
      const curr = (col.currencyKey ? row.values[col.currencyKey] : 'USD') || 'USD';
      return (
        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
          {formatAdminCurrency(raw || 0, curr)}
        </span>
      );
    }

    if (!raw) {
      return <span className="text-slate-400 dark:text-slate-500">—</span>;
    }

    if (col.kind === 'badge') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          {raw}
        </span>
      );
    }

    if (col.kind === 'date') {
      return (
        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
          {raw}
        </span>
      );
    }

    return <span className="text-slate-700 dark:text-slate-300">{raw}</span>;
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${config.iconBgClass} ${config.iconColorClass}`}
          >
            <Icon className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {config.title}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {config.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="h-9 px-4 rounded-xl text-xs font-semibold bg-[#0b66f5] hover:bg-[#0955cf] active:scale-[0.98] text-white shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add {config.singular}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total {config.title}</span>
            <Layers className="w-4 h-4 text-blue-600 dark:text-sky-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {stats.total.toLocaleString()}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{config.activeLabel}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {stats.active.toLocaleString()}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{config.inactiveLabel}</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {stats.inactive.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Filters & Table Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: config.activeLabel },
                { id: 'inactive', label: config.inactiveLabel },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${config.title.toLowerCase()}...`}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3 ${config.iconBgClass} ${config.iconColorClass}`}
            >
              <Icon className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {records.length === 0
                ? config.emptyTitle
                : `No matching ${config.title.toLowerCase()} found`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {records.length === 0
                ? config.emptyDescription
                : 'Try adjusting your search query or switching the status filter.'}
            </p>
            {records.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First {config.singular}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3 px-4">{config.singular}</th>
                  {config.columns.map((col, idx) => (
                    <th
                      key={`${col.key}-${idx}`}
                      className={`py-3 px-4 ${col.align === 'right' ? 'text-right' : ''}`}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredRecords.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {row.values[config.primaryColumnKey] || config.singular}
                      </p>
                      {config.subtitleColumnKey && row.values[config.subtitleColumnKey] && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {row.values[config.subtitleColumnKey]}
                        </p>
                      )}
                    </td>

                    {config.columns.map((col, idx) => (
                      <td
                        key={`${col.key}-${idx}`}
                        className={`py-3.5 px-4 ${col.align === 'right' ? 'text-right' : ''}`}
                      >
                        {renderCellValue(row, col)}
                      </td>
                    ))}

                    <td className="py-3.5 px-4">
                      <AdminStatusBadge
                        status={row.status}
                        label={row.status === 'active' ? config.activeLabel : config.inactiveLabel}
                      />
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          title={`Edit ${config.singular}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b66f5] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(row)}
                          title={
                            row.status === 'active'
                              ? `Mark ${config.inactiveLabel}`
                              : `Mark ${config.activeLabel}`
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer transition-colors"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(row)}
                          title={`Duplicate ${config.singular}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(row)}
                          title={`Delete ${config.singular}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Create / Edit Modal */}
      <AdminModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${config.iconBgClass} ${config.iconColorClass}`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingRecord ? `Edit ${config.singular}` : `Add ${config.singular}`}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Saved locally for the {config.title} workspace
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {config.fields.map((field) => (
              <div key={field.key} className={field.halfWidth ? 'col-span-1' : 'sm:col-span-2'}>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {field.label}
                  {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                  {field.isCurrencyAmount && field.currencyFieldKey && (
                    <span className="ml-1 font-mono text-[10px] text-slate-400">
                      ({formValues[field.currencyFieldKey] || 'USD'})
                    </span>
                  )}
                </label>

                {field.type === 'select' ? (
                  <select
                    required={field.required}
                    value={formValues[field.key] ?? ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    {(field.options || []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    required={field.required}
                    value={formValues[field.key] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
                  />
                ) : (
                  <input
                    type={field.type}
                    step={field.type === 'number' ? 'any' : undefined}
                    required={field.required}
                    value={formValues[field.key] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
                      field.type === 'number' ? 'font-mono' : ''
                    }`}
                  />
                )}
              </div>
            ))}

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Status
              </label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as 'active' | 'inactive')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                <option value="active">{config.activeLabel}</option>
                <option value="inactive">{config.inactiveLabel}</option>
              </select>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0b66f5] hover:bg-[#0955cf] text-white cursor-pointer"
            >
              {editingRecord ? 'Save Changes' : `Create ${config.singular}`}
            </button>
          </div>
        </form>
      </AdminModalShell>

      {/* Delete Confirmation Modal */}
      <AdminModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-sm"
      >
        {deleteTarget && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete {config.singular}?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  This will remove{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {deleteTarget.values[config.primaryColumnKey] || config.singular}
                  </span>{' '}
                  permanently from your {config.title.toLowerCase()} list.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </AdminModalShell>
    </div>
  );
}
