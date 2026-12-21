import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarClock,
  Share2,
  Files,
  CheckCircle2,
  ClipboardCheck,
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

export type OrbitCrmModuleKey =
  | 'enquiries'
  | 'shared-items'
  | 'templates'
  | 'feasibility'
  | 'feasibility-template';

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

interface OrbitCrmModuleConfig {
  key: OrbitCrmModuleKey;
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

const MODULE_CONFIGS: Record<OrbitCrmModuleKey, OrbitCrmModuleConfig> = {
  enquiries: {
    key: 'enquiries',
    title: 'Enquiries',
    singular: 'Enquiry',
    description:
      'Capture and manage customer travel enquiries, assigned owners, budgets, and follow-up dates.',
    icon: CalendarClock,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-blue-600 dark:text-sky-400',
    emptyTitle: 'No enquiries logged yet',
    emptyDescription:
      'Add a new enquiry to track destination requests, traveler counts, estimated budgets, and follow-up schedules.',
    activeLabel: 'Open',
    inactiveLabel: 'Closed / Archived',
    primaryColumnKey: 'enquiryRef',
    subtitleColumnKey: 'customerName',
    columns: [
      { key: 'destination', label: 'Destination', kind: 'badge' },
      { key: 'source', label: 'Source', kind: 'badge' },
      {
        key: 'budget',
        label: 'Est. Budget',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'travelDate', label: 'Travel Date', kind: 'date' },
    ],
    fields: [
      {
        key: 'enquiryRef',
        label: 'Enquiry ID',
        type: 'text',
        required: true,
        placeholder: 'e.g., ENQ-2026-0142',
        halfWidth: true,
      },
      {
        key: 'source',
        label: 'Lead Source',
        type: 'select',
        defaultValue: 'Website',
        halfWidth: true,
        options: [
          { value: 'Website', label: 'Website' },
          { value: 'WhatsApp', label: 'WhatsApp' },
          { value: 'Email', label: 'Email' },
          { value: 'Phone', label: 'Phone' },
          { value: 'Agent Referral', label: 'Agent Referral' },
          { value: 'Social Media', label: 'Social Media' },
        ],
      },
      {
        key: 'customerName',
        label: 'Customer Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Ananya Verma',
        halfWidth: true,
      },
      {
        key: 'email',
        label: 'Email Address',
        type: 'email',
        placeholder: 'customer@example.com',
        halfWidth: true,
      },
      {
        key: 'destination',
        label: 'Destination',
        type: 'text',
        required: true,
        placeholder: 'e.g., Dubai, UAE',
        halfWidth: true,
      },
      {
        key: 'travelers',
        label: 'Travelers',
        type: 'text',
        placeholder: 'e.g., 2 Adults, 1 Child',
        halfWidth: true,
      },
      {
        key: 'budget',
        label: 'Estimated Budget',
        type: 'number',
        defaultValue: '0',
        placeholder: '2500',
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
        key: 'travelDate',
        label: 'Preferred Travel Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'owner',
        label: 'Assigned Agent',
        type: 'text',
        placeholder: 'e.g., Arjun Mehta',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Enquiry Details',
        type: 'textarea',
        placeholder: 'Requested hotels, activities, transfers, or special preferences...',
      },
    ],
  },
  'shared-items': {
    key: 'shared-items',
    title: 'Shared Items',
    singular: 'Shared Item',
    description:
      'Manage shared itineraries, proposals, brochures, and quote links sent to customers and partners.',
    icon: Share2,
    iconBgClass: 'bg-sky-50 dark:bg-sky-500/15',
    iconColorClass: 'text-sky-600 dark:text-sky-400',
    emptyTitle: 'No shared items yet',
    emptyDescription:
      'Track quotes, PDF proposals, or itinerary links shared with leads and set expiration dates.',
    activeLabel: 'Shared / Active',
    inactiveLabel: 'Expired / Draft',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'recipient',
    columns: [
      { key: 'itemType', label: 'Type', kind: 'badge' },
      { key: 'channel', label: 'Channel', kind: 'badge' },
      { key: 'sharedBy', label: 'Shared By' },
      { key: 'expiryDate', label: 'Expires On', kind: 'date' },
    ],
    fields: [
      {
        key: 'title',
        label: 'Item Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., 5-Day Dubai Family Proposal',
      },
      {
        key: 'itemType',
        label: 'Item Type',
        type: 'select',
        defaultValue: 'Itinerary',
        halfWidth: true,
        options: [
          { value: 'Itinerary', label: 'Itinerary' },
          { value: 'Price Quote', label: 'Price Quote' },
          { value: 'Activity Link', label: 'Activity Link' },
          { value: 'Hotel Sheet', label: 'Hotel Sheet' },
          { value: 'Brochure PDF', label: 'Brochure PDF' },
        ],
      },
      {
        key: 'channel',
        label: 'Shared Via',
        type: 'select',
        defaultValue: 'Email',
        halfWidth: true,
        options: [
          { value: 'Email', label: 'Email' },
          { value: 'WhatsApp', label: 'WhatsApp' },
          { value: 'Direct Link', label: 'Direct Link' },
          { value: 'PDF Download', label: 'PDF Download' },
        ],
      },
      {
        key: 'recipient',
        label: 'Recipient / Client',
        type: 'text',
        placeholder: 'e.g., john@example.com',
        halfWidth: true,
      },
      {
        key: 'sharedBy',
        label: 'Shared By',
        type: 'text',
        placeholder: 'e.g., Sales Team',
        halfWidth: true,
      },
      {
        key: 'shareUrl',
        label: 'Share Link / Reference',
        type: 'text',
        placeholder: 'https://...',
        halfWidth: true,
      },
      {
        key: 'expiryDate',
        label: 'Expiry Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Notes',
        type: 'textarea',
        placeholder: 'Optional message sent with this shared item...',
      },
    ],
  },
  templates: {
    key: 'templates',
    title: 'Templates',
    singular: 'Template',
    description:
      'Create reusable email, WhatsApp, quote, and itinerary templates for fast CRM follow-ups.',
    icon: Files,
    iconBgClass: 'bg-indigo-50 dark:bg-indigo-500/15',
    iconColorClass: 'text-indigo-600 dark:text-indigo-400',
    emptyTitle: 'No templates created yet',
    emptyDescription:
      'Save reusable response messages, itinerary blocks, and quote layouts for your CRM team.',
    activeLabel: 'Active',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'subject',
    columns: [
      { key: 'category', label: 'Category', kind: 'badge' },
      { key: 'channel', label: 'Channel', kind: 'badge' },
      { key: 'language', label: 'Language' },
      { key: 'usageScope', label: 'Scope' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Template Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Welcome Follow-Up Message',
      },
      {
        key: 'category',
        label: 'Category',
        type: 'select',
        defaultValue: 'Follow-Up',
        halfWidth: true,
        options: [
          { value: 'Follow-Up', label: 'Follow-Up' },
          { value: 'Proposal / Quote', label: 'Proposal / Quote' },
          { value: 'Itinerary', label: 'Itinerary' },
          { value: 'Payment Reminder', label: 'Payment Reminder' },
          { value: 'Welcome Message', label: 'Welcome Message' },
        ],
      },
      {
        key: 'channel',
        label: 'Channel',
        type: 'select',
        defaultValue: 'Email',
        halfWidth: true,
        options: [
          { value: 'Email', label: 'Email' },
          { value: 'WhatsApp', label: 'WhatsApp' },
          { value: 'SMS', label: 'SMS' },
          { value: 'PDF / Proposal', label: 'PDF / Proposal' },
        ],
      },
      {
        key: 'language',
        label: 'Language',
        type: 'select',
        defaultValue: 'English',
        halfWidth: true,
        options: [
          { value: 'English', label: 'English' },
          { value: 'Arabic', label: 'Arabic' },
          { value: 'Hindi', label: 'Hindi' },
          { value: 'French', label: 'French' },
          { value: 'Spanish', label: 'Spanish' },
        ],
      },
      {
        key: 'usageScope',
        label: 'Usage Scope',
        type: 'select',
        defaultValue: 'All Teams',
        halfWidth: true,
        options: [
          { value: 'All Teams', label: 'All Teams' },
          { value: 'Sales', label: 'Sales' },
          { value: 'Operations', label: 'Operations' },
          { value: 'Support', label: 'Support' },
        ],
      },
      {
        key: 'subject',
        label: 'Subject / Short Summary',
        type: 'text',
        placeholder: 'e.g., Your personalized travel quote is ready',
      },
      {
        key: 'body',
        label: 'Template Content',
        type: 'textarea',
        placeholder: 'Write reusable copy with placeholders like {{customer_name}} or {{destination}}...',
      },
    ],
  },
  feasibility: {
    key: 'feasibility',
    title: 'Feasibility',
    singular: 'Feasibility Check',
    description:
      'Review inventory availability, vendor confirmations, SLA deadlines, and feasibility approvals for enquiries.',
    icon: CheckCircle2,
    iconBgClass: 'bg-emerald-50 dark:bg-emerald-500/15',
    iconColorClass: 'text-emerald-600 dark:text-emerald-400',
    emptyTitle: 'No feasibility checks queued',
    emptyDescription:
      'Create a feasibility check to track availability verification, assigned analysts, and vendor cost estimates.',
    activeLabel: 'Approved / Ready',
    inactiveLabel: 'Pending Review',
    primaryColumnKey: 'checkRef',
    subtitleColumnKey: 'title',
    columns: [
      { key: 'region', label: 'Region', kind: 'badge' },
      { key: 'assignedAgent', label: 'Analyst' },
      {
        key: 'estimatedCost',
        label: 'Est. Cost',
        align: 'right',
        kind: 'currency',
        currencyKey: 'currency',
      },
      { key: 'dueDate', label: 'SLA Due', kind: 'date' },
    ],
    fields: [
      {
        key: 'checkRef',
        label: 'Feasibility ID',
        type: 'text',
        required: true,
        placeholder: 'e.g., FSB-2026-0081',
        halfWidth: true,
      },
      {
        key: 'enquiryRef',
        label: 'Linked Enquiry ID',
        type: 'text',
        placeholder: 'e.g., ENQ-2026-0142',
        halfWidth: true,
      },
      {
        key: 'title',
        label: 'Package / Request Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., Desert Safari + Yacht Private Charter',
      },
      {
        key: 'region',
        label: 'Region',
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
        key: 'assignedAgent',
        label: 'Feasibility Agent',
        type: 'text',
        placeholder: 'e.g., Sara Haddad',
        halfWidth: true,
      },
      {
        key: 'estimatedCost',
        label: 'Estimated Vendor Cost',
        type: 'number',
        defaultValue: '0',
        placeholder: '980.00',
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
        key: 'dueDate',
        label: 'SLA Due Date',
        type: 'date',
        halfWidth: true,
      },
      {
        key: 'priority',
        label: 'Priority',
        type: 'select',
        defaultValue: 'Standard',
        halfWidth: true,
        options: [
          { value: 'Urgent', label: 'Urgent' },
          { value: 'High', label: 'High' },
          { value: 'Standard', label: 'Standard' },
          { value: 'Low', label: 'Low' },
        ],
      },
      {
        key: 'notes',
        label: 'Availability & Vendor Notes',
        type: 'textarea',
        placeholder: 'Vendor slot confirmation, blackout dates, or alternative options...',
      },
    ],
  },
  'feasibility-template': {
    key: 'feasibility-template',
    title: 'Feasibility Template',
    singular: 'Feasibility Template',
    description:
      'Standardize feasibility verification checklists, SLA rules, and vendor question sets across destinations.',
    icon: ClipboardCheck,
    iconBgClass: 'bg-amber-50 dark:bg-amber-500/15',
    iconColorClass: 'text-amber-600 dark:text-amber-400',
    emptyTitle: 'No feasibility templates created',
    emptyDescription:
      'Build reusable feasibility checklists so analysts verify the exact same details every time.',
    activeLabel: 'Active',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'description',
    columns: [
      { key: 'category', label: 'Category', kind: 'badge' },
      { key: 'region', label: 'Region', kind: 'badge' },
      { key: 'slaTarget', label: 'SLA Target' },
      { key: 'checklistCount', label: 'Checklist Items', align: 'right' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Template Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Peak Season Group Activity Check',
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
          { value: 'Custom Itinerary', label: 'Custom Itinerary' },
          { value: 'Group Booking', label: 'Group Booking' },
          { value: 'Rentals & Transfers', label: 'Rentals & Transfers' },
        ],
      },
      {
        key: 'region',
        label: 'Region',
        type: 'select',
        defaultValue: 'Global',
        halfWidth: true,
        options: [
          { value: 'Global', label: 'Global' },
          { value: 'Middle East', label: 'Middle East' },
          { value: 'Europe', label: 'Europe' },
          { value: 'South Asia', label: 'South Asia' },
          { value: 'Southeast Asia', label: 'Southeast Asia' },
          { value: 'Americas', label: 'Americas' },
        ],
      },
      {
        key: 'slaTarget',
        label: 'Default SLA Target',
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
        key: 'checklistCount',
        label: 'Checklist Item Count',
        type: 'number',
        defaultValue: '5',
        placeholder: '5',
        halfWidth: true,
      },
      {
        key: 'description',
        label: 'Short Summary',
        type: 'text',
        placeholder: 'When should analysts use this template?',
      },
      {
        key: 'checklistItems',
        label: 'Checklist Steps (one per line)',
        type: 'textarea',
        placeholder:
          'Confirm live seat availability\nVerify child/infant pricing\nConfirm cutoff cancellation policy',
      },
    ],
  },
};

function getStorageKey(moduleKey: OrbitCrmModuleKey): string {
  return `tiqsey_admin_orbit_crm_${moduleKey}_v1`;
}

function loadRecords(moduleKey: OrbitCrmModuleKey): ModuleRecord[] {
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

function saveRecords(moduleKey: OrbitCrmModuleKey, records: ModuleRecord[]): void {
  try {
    localStorage.setItem(getStorageKey(moduleKey), JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function buildDefaultFormValues(config: OrbitCrmModuleConfig): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of config.fields) {
    values[field.key] = field.defaultValue ?? '';
  }
  return values;
}

export default function OrbitCrmModulePage({ moduleKey }: { moduleKey: OrbitCrmModuleKey }) {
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
      notify('error', `Please enter a valid ${config.singular.toLowerCase()} name or ID.`);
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
      `tiqsey-orbit-crm-${moduleKey}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    notify('success', `Exported ${filteredRecords.length} ${config.title.toLowerCase()} to CSV.`);
  };

  const renderCellValue = (
    row: ModuleRecord,
    col: OrbitCrmModuleConfig['columns'][number]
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
                  Saved locally for the Orbit CRM {config.title} workspace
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
