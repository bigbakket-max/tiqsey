import React, { useState, useEffect, useMemo } from 'react';
import {
  Store,
  UserRound,
  ShieldCheck,
  Target,
  CheckCircle2,
  Plus,
  Search,
  Edit3,
  Trash2,
  Copy,
  Power,
  Download,
  X,
  Clock,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import { AdminModalShell, AdminStatusBadge } from '../components/AdminMotion';
import { formatAdminCurrency } from '../utils/adminCurrency';
import { exportRowsToCsv } from '../../utils/adminConfigClient';

export type AccountsModuleKey =
  | 'vendors'
  | 'users'
  | 'access'
  | 'seller-monthly-goals'
  | 'feasibility-agents';

type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'date' | 'email';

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

interface AccountsModuleConfig {
  key: AccountsModuleKey;
  title: string;
  singular: string;
  description: string;
  icon: LucideIcon;
  iconBgClass: string;
  iconColorClass: string;
  emptyTitle: string;
  emptyDescription: string;
  primaryColumnKey: string;
  subtitleColumnKey?: string;
  columns: Array<{
    key: string;
    label: string;
    align?: 'left' | 'right';
    kind?: 'text' | 'currency' | 'percent' | 'badge' | 'date' | 'progress';
    currencyKey?: string;
    targetKey?: string;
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

const MONTH_OPTIONS = [
  { value: 'January', label: 'January' },
  { value: 'February', label: 'February' },
  { value: 'March', label: 'March' },
  { value: 'April', label: 'April' },
  { value: 'May', label: 'May' },
  { value: 'June', label: 'June' },
  { value: 'July', label: 'July' },
  { value: 'August', label: 'August' },
  { value: 'September', label: 'September' },
  { value: 'October', label: 'October' },
  { value: 'November', label: 'November' },
  { value: 'December', label: 'December' },
];

const MODULE_CONFIGS: Record<AccountsModuleKey, AccountsModuleConfig> = {
  vendors: {
    key: 'vendors',
    title: 'Vendors',
    singular: 'Vendor',
    description:
      'Manage activity suppliers, hotel partners, contract contacts, payout terms, and commission rates.',
    icon: Store,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-blue-600 dark:text-sky-400',
    emptyTitle: 'No vendors added yet',
    emptyDescription:
      'Add your first vendor to track supplier details, settlement currency, and fulfillment commissions.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'email',
    columns: [
      { key: 'category', label: 'Category', kind: 'badge' },
      { key: 'country', label: 'Country' },
      { key: 'commission', label: 'Commission', align: 'right', kind: 'percent' },
      { key: 'currency', label: 'Currency', kind: 'badge' },
      { key: 'payoutTerms', label: 'Payout Terms' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Vendor Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Desert Horizon Tours LLC',
      },
      {
        key: 'contactPerson',
        label: 'Contact Person',
        type: 'text',
        placeholder: 'e.g., Omar Al-Rashid',
        halfWidth: true,
      },
      {
        key: 'category',
        label: 'Category',
        type: 'select',
        defaultValue: 'Activities',
        halfWidth: true,
        options: [
          { value: 'Activities', label: 'Activities' },
          { value: 'Hotels', label: 'Hotels' },
          { value: 'Rentals', label: 'Rentals' },
          { value: 'Transfers', label: 'Transfers' },
          { value: 'Ticketing', label: 'Ticketing' },
        ],
      },
      {
        key: 'email',
        label: 'Email Address',
        type: 'email',
        required: true,
        placeholder: 'partner@vendor.com',
        halfWidth: true,
      },
      {
        key: 'phone',
        label: 'Phone Number',
        type: 'text',
        placeholder: '+971 50 000 0000',
        halfWidth: true,
      },
      {
        key: 'country',
        label: 'Country / City',
        type: 'text',
        placeholder: 'e.g., Dubai, UAE',
        halfWidth: true,
      },
      {
        key: 'currency',
        label: 'Settlement Currency',
        type: 'select',
        defaultValue: 'USD',
        halfWidth: true,
        options: CURRENCY_OPTIONS,
      },
      {
        key: 'commission',
        label: 'Commission (%)',
        type: 'number',
        defaultValue: '15',
        placeholder: '15',
        halfWidth: true,
      },
      {
        key: 'payoutTerms',
        label: 'Payout Terms',
        type: 'select',
        defaultValue: 'Net 15',
        halfWidth: true,
        options: [
          { value: 'Prepaid', label: 'Prepaid' },
          { value: 'Net 7', label: 'Net 7' },
          { value: 'Net 15', label: 'Net 15' },
          { value: 'Net 30', label: 'Net 30' },
          { value: 'Monthly', label: 'Monthly' },
        ],
      },
      {
        key: 'notes',
        label: 'Contract Notes',
        type: 'textarea',
        placeholder: 'Optional payment instructions or cutoff notes...',
      },
    ],
  },
  users: {
    key: 'users',
    title: 'Users',
    singular: 'User',
    description:
      'Manage internal staff accounts, assigned departments, job roles, and portal sign-in details.',
    icon: UserRound,
    iconBgClass: 'bg-sky-50 dark:bg-sky-500/15',
    iconColorClass: 'text-sky-600 dark:text-sky-400',
    emptyTitle: 'No users added yet',
    emptyDescription:
      'Create user profiles for team members across operations, sales, finance, and customer support.',
    primaryColumnKey: 'fullName',
    subtitleColumnKey: 'email',
    columns: [
      { key: 'role', label: 'Role', kind: 'badge' },
      { key: 'department', label: 'Department' },
      { key: 'phone', label: 'Phone' },
      { key: 'timezone', label: 'Timezone' },
    ],
    fields: [
      {
        key: 'fullName',
        label: 'Full Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Priya Sharma',
        halfWidth: true,
      },
      {
        key: 'email',
        label: 'Work Email',
        type: 'email',
        required: true,
        placeholder: 'priya@company.com',
        halfWidth: true,
      },
      {
        key: 'role',
        label: 'Assigned Role',
        type: 'select',
        defaultValue: 'Operations Manager',
        halfWidth: true,
        options: [
          { value: 'Super Admin', label: 'Super Admin' },
          { value: 'Admin Manager', label: 'Admin Manager' },
          { value: 'Operations Manager', label: 'Operations Manager' },
          { value: 'Booking Agent', label: 'Booking Agent' },
          { value: 'Finance Officer', label: 'Finance Officer' },
          { value: 'Content Editor', label: 'Content Editor' },
          { value: 'Support Specialist', label: 'Support Specialist' },
        ],
      },
      {
        key: 'department',
        label: 'Department',
        type: 'select',
        defaultValue: 'Operations',
        halfWidth: true,
        options: [
          { value: 'Executive', label: 'Executive' },
          { value: 'Operations', label: 'Operations' },
          { value: 'Sales', label: 'Sales' },
          { value: 'Finance', label: 'Finance' },
          { value: 'Content', label: 'Content' },
          { value: 'Customer Support', label: 'Customer Support' },
        ],
      },
      {
        key: 'phone',
        label: 'Phone Number',
        type: 'text',
        placeholder: '+91 98000 00000',
        halfWidth: true,
      },
      {
        key: 'timezone',
        label: 'Timezone',
        type: 'select',
        defaultValue: 'Asia/Dubai',
        halfWidth: true,
        options: [
          { value: 'Asia/Dubai', label: 'Asia/Dubai (UTC+4)' },
          { value: 'Asia/Kolkata', label: 'Asia/Kolkata (UTC+5:30)' },
          { value: 'Europe/London', label: 'Europe/London (UTC+0)' },
          { value: 'Europe/Paris', label: 'Europe/Paris (UTC+1)' },
          { value: 'America/New_York', label: 'America/New_York (UTC-5)' },
          { value: 'Asia/Singapore', label: 'Asia/Singapore (UTC+8)' },
        ],
      },
      {
        key: 'notes',
        label: 'Notes',
        type: 'textarea',
        placeholder: 'Team assignment, shift timings, or onboarding notes...',
      },
    ],
  },
  access: {
    key: 'access',
    title: 'Access',
    singular: 'Access Policy',
    description:
      'Configure role-based access policies, module permission scopes, and security levels for accounts.',
    icon: ShieldCheck,
    iconBgClass: 'bg-emerald-50 dark:bg-emerald-500/15',
    iconColorClass: 'text-emerald-600 dark:text-emerald-400',
    emptyTitle: 'No access policies defined',
    emptyDescription:
      'Define access groups and permission rules to control which modules each team role can manage.',
    primaryColumnKey: 'policyName',
    subtitleColumnKey: 'description',
    columns: [
      { key: 'scope', label: 'Scope', kind: 'badge' },
      { key: 'accessLevel', label: 'Permission Level', kind: 'badge' },
      { key: 'assignedUsers', label: 'Users', align: 'right' },
      { key: 'twoFactor', label: '2FA', kind: 'badge' },
    ],
    fields: [
      {
        key: 'policyName',
        label: 'Policy Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Operations Full Access',
      },
      {
        key: 'scope',
        label: 'Target Module Scope',
        type: 'select',
        defaultValue: 'All Modules',
        halfWidth: true,
        options: [
          { value: 'All Modules', label: 'All Modules' },
          { value: 'Bookings & Vouchers', label: 'Bookings & Vouchers' },
          { value: 'Activities & Inventory', label: 'Activities & Inventory' },
          { value: 'Accounts & Vendors', label: 'Accounts & Vendors' },
          { value: 'Payments & Reports', label: 'Payments & Reports' },
          { value: 'Marketing & Content', label: 'Marketing & Content' },
        ],
      },
      {
        key: 'accessLevel',
        label: 'Permission Level',
        type: 'select',
        defaultValue: 'Read & Write',
        halfWidth: true,
        options: [
          { value: 'Full Admin', label: 'Full Admin' },
          { value: 'Read & Write', label: 'Read & Write' },
          { value: 'Read & Approve', label: 'Read & Approve' },
          { value: 'Read Only', label: 'Read Only' },
          { value: 'Restricted', label: 'Restricted' },
        ],
      },
      {
        key: 'assignedUsers',
        label: 'Assigned Users Count',
        type: 'number',
        defaultValue: '0',
        placeholder: '0',
        halfWidth: true,
      },
      {
        key: 'twoFactor',
        label: 'Two-Factor Auth',
        type: 'select',
        defaultValue: 'Required',
        halfWidth: true,
        options: [
          { value: 'Required', label: 'Required' },
          { value: 'Optional', label: 'Optional' },
        ],
      },
      {
        key: 'description',
        label: 'Policy Description',
        type: 'textarea',
        placeholder: 'Summarize what users under this policy can view, edit, or approve...',
      },
    ],
  },
  'seller-monthly-goals': {
    key: 'seller-monthly-goals',
    title: 'Seller Monthly Goals',
    singular: 'Monthly Goal',
    description:
      'Set monthly revenue targets, achieved progress, and booking quotas for sellers and sales reps.',
    icon: Target,
    iconBgClass: 'bg-amber-50 dark:bg-amber-500/15',
    iconColorClass: 'text-amber-600 dark:text-amber-400',
    emptyTitle: 'No monthly goals created',
    emptyDescription:
      'Assign monthly revenue and booking targets to track seller performance throughout the year.',
    primaryColumnKey: 'sellerName',
    subtitleColumnKey: 'periodLabel',
    columns: [
      { key: 'month', label: 'Period', kind: 'badge' },
      {
        key: 'targetAmount',
        label: 'Target',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      {
        key: 'achievedAmount',
        label: 'Achieved',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      {
        key: 'achievedAmount',
        label: 'Progress',
        align: 'right',
        kind: 'progress',
        targetKey: 'targetAmount',
      },
      { key: 'bookingQuota', label: 'Booking Quota', align: 'right' },
    ],
    fields: [
      {
        key: 'sellerName',
        label: 'Seller / Team Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Arjun Mehta',
        halfWidth: true,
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
        key: 'month',
        label: 'Month',
        type: 'select',
        defaultValue: MONTH_OPTIONS[new Date().getMonth()]?.value || 'January',
        halfWidth: true,
        options: MONTH_OPTIONS,
      },
      {
        key: 'year',
        label: 'Year',
        type: 'number',
        defaultValue: String(new Date().getFullYear()),
        placeholder: '2026',
        halfWidth: true,
      },
      {
        key: 'targetAmount',
        label: 'Revenue Target',
        type: 'number',
        required: true,
        defaultValue: '25000',
        placeholder: '25000',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'achievedAmount',
        label: 'Achieved Revenue',
        type: 'number',
        defaultValue: '0',
        placeholder: '0',
        halfWidth: true,
        isCurrencyAmount: true,
        currencyFieldKey: 'currency',
      },
      {
        key: 'bookingQuota',
        label: 'Booking Count Quota',
        type: 'number',
        defaultValue: '50',
        placeholder: '50',
        halfWidth: true,
      },
      {
        key: 'region',
        label: 'Market / Region',
        type: 'text',
        placeholder: 'e.g., GCC & Europe',
        halfWidth: true,
      },
      {
        key: 'periodLabel',
        label: 'Notes / Incentive Tier',
        type: 'text',
        placeholder: 'e.g., Q4 Peak Bonus Tier',
      },
    ],
  },
  'feasibility-agents': {
    key: 'feasibility-agents',
    title: 'Feasibility Agents',
    singular: 'Feasibility Agent',
    description:
      'Manage feasibility analysts responsible for checking inventory availability, vendor SLAs, and booking viability.',
    icon: CheckCircle2,
    iconBgClass: 'bg-indigo-50 dark:bg-indigo-500/15',
    iconColorClass: 'text-indigo-600 dark:text-indigo-400',
    emptyTitle: 'No feasibility agents added',
    emptyDescription:
      'Add feasibility agents to assign regions, specialty queues, and target response SLAs.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'email',
    columns: [
      { key: 'region', label: 'Assigned Region', kind: 'badge' },
      { key: 'specialty', label: 'Specialty' },
      { key: 'slaHours', label: 'SLA Target' },
      { key: 'activeQueue', label: 'Open Queue', align: 'right' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Agent Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Sara Haddad',
        halfWidth: true,
      },
      {
        key: 'email',
        label: 'Email Address',
        type: 'email',
        required: true,
        placeholder: 'sara@company.com',
        halfWidth: true,
      },
      {
        key: 'phone',
        label: 'Phone / WhatsApp',
        type: 'text',
        placeholder: '+971 55 000 0000',
        halfWidth: true,
      },
      {
        key: 'region',
        label: 'Assigned Region',
        type: 'select',
        defaultValue: 'Middle East',
        halfWidth: true,
        options: [
          { value: 'Middle East', label: 'Middle East' },
          { value: 'Europe', label: 'Europe' },
          { value: 'South Asia', label: 'South Asia' },
          { value: 'Southeast Asia', label: 'Southeast Asia' },
          { value: 'Americas', label: 'Americas' },
          { value: 'Global', label: 'Global' },
        ],
      },
      {
        key: 'specialty',
        label: 'Specialty',
        type: 'select',
        defaultValue: 'Custom Itineraries',
        halfWidth: true,
        options: [
          { value: 'Custom Itineraries', label: 'Custom Itineraries' },
          { value: 'Group Bookings', label: 'Group Bookings' },
          { value: 'Luxury Hotels', label: 'Luxury Hotels' },
          { value: 'Peak Date Activities', label: 'Peak Date Activities' },
          { value: 'Private Rentals', label: 'Private Rentals' },
        ],
      },
      {
        key: 'slaHours',
        label: 'Response SLA',
        type: 'select',
        defaultValue: '4 Hours',
        halfWidth: true,
        options: [
          { value: '1 Hour', label: '1 Hour' },
          { value: '2 Hours', label: '2 Hours' },
          { value: '4 Hours', label: '4 Hours' },
          { value: '12 Hours', label: '12 Hours' },
          { value: '24 Hours', label: '24 Hours' },
        ],
      },
      {
        key: 'activeQueue',
        label: 'Open Queue Count',
        type: 'number',
        defaultValue: '0',
        placeholder: '0',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Assignment Notes',
        type: 'textarea',
        placeholder: 'Backup escalation rules, working days, or vendor relationships...',
      },
    ],
  },
};

function getStorageKey(moduleKey: AccountsModuleKey): string {
  return `tiqsey_admin_accounts_${moduleKey}_v1`;
}

function loadRecords(moduleKey: AccountsModuleKey): ModuleRecord[] {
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

function saveRecords(moduleKey: AccountsModuleKey, records: ModuleRecord[]): void {
  try {
    localStorage.setItem(getStorageKey(moduleKey), JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function buildDefaultFormValues(config: AccountsModuleConfig): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of config.fields) {
    values[field.key] = field.defaultValue ?? '';
  }
  return values;
}

export default function AccountsModulePage({ moduleKey }: { moduleKey: AccountsModuleKey }) {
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
      notify('error', `Please enter a valid ${config.singular.toLowerCase()} name.`);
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
      `${config.singular} marked as ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`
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
        if (c.kind === 'percent') {
          return `${r.values[c.key] || 0}%`;
        }
        if (c.kind === 'progress') {
          const target = Number(c.targetKey ? r.values[c.targetKey] : 0);
          const achieved = Number(r.values[c.key] || 0);
          const pct = target > 0 ? Math.round((achieved / target) * 100) : 0;
          return `${pct}%`;
        }
        return r.values[c.key] || '';
      }),
      r.status,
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
    col: AccountsModuleConfig['columns'][number]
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

    if (col.kind === 'percent') {
      const num = Number(raw || 0);
      return (
        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
          {Number.isFinite(num) ? num : 0}%
        </span>
      );
    }

    if (col.kind === 'progress') {
      const target = Number(col.targetKey ? row.values[col.targetKey] : 0);
      const achieved = Number(raw || 0);
      const pct = target > 0 ? Math.min(999, Math.round((achieved / target) * 100)) : 0;
      const barWidth = Math.min(100, Math.max(0, pct));
      return (
        <div className="inline-flex items-center gap-2 justify-end min-w-[96px]">
          <div className="w-14 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                pct >= 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-[#0b66f5]' : 'bg-amber-500'
              }`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
          <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-100">
            {pct}%
          </span>
        </div>
      );
    }

    if (!raw) {
      return <span className="text-slate-400 dark:text-slate-500">—</span>;
    }

    if (col.kind === 'badge') {
      const label =
        col.key === 'month' && row.values.year ? `${raw} ${row.values.year}` : raw;
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          {label}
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
            <span>Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {stats.active.toLocaleString()}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Inactive / Draft</span>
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
                { id: 'active', label: 'Active' },
                { id: 'inactive', label: 'Inactive' },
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
                      <AdminStatusBadge status={row.status} />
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
                          title={row.status === 'active' ? 'Set Inactive' : 'Set Active'}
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
                <option value="active">Active</option>
                <option value="inactive">Inactive / Draft</option>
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
