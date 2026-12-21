import React, { useState, useEffect, useMemo } from 'react';
import {
  PenTool,
  FerrisWheel,
  FileText,
  FolderKanban,
  MapPin,
  Map,
  LayoutTemplate,
  LayoutGrid,
  MessageSquareQuote,
  AlignLeft,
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
  CheckCircle2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import { AdminModalShell, AdminStatusBadge } from '../components/AdminMotion';
import { exportRowsToCsv } from '../../utils/adminConfigClient';

export type WebsiteModuleKey =
  | 'builder'
  | 'attractions'
  | 'attractions-page'
  | 'collections'
  | 'destinations'
  | 'destination-pages'
  | 'dynamic-landing-pages'
  | 'category'
  | 'review-pages'
  | 'facebook-enquiries';

type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'email' | 'url';

interface ModuleFieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  halfWidth?: boolean;
}

interface ModuleRecord {
  id: string;
  status: 'active' | 'inactive';
  updatedAt: string;
  values: Record<string, string>;
}

interface WebsiteModuleConfig {
  key: WebsiteModuleKey;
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
    kind?: 'text' | 'badge' | 'mono';
  }>;
  fields: ModuleFieldDef[];
}

const MODULE_CONFIGS: Record<WebsiteModuleKey, WebsiteModuleConfig> = {
  builder: {
    key: 'builder',
    title: 'Builder',
    singular: 'Section Block',
    description:
      'Organize homepage and landing page sections, layout blocks, ordering, and storefront visibility.',
    icon: PenTool,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-[#0b66f5] dark:text-sky-400',
    emptyTitle: 'No page sections configured yet',
    emptyDescription:
      'Create a layout section block to control the structure and display order of your storefront pages.',
    activeLabel: 'Published',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'sectionName',
    subtitleColumnKey: 'summary',
    columns: [
      { key: 'targetPage', label: 'Target Page', kind: 'badge' },
      { key: 'blockType', label: 'Block Type', kind: 'badge' },
      { key: 'displayOrder', label: 'Order', align: 'right', kind: 'mono' },
    ],
    fields: [
      {
        key: 'sectionName',
        label: 'Section Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Featured Destinations Grid',
        halfWidth: true,
      },
      {
        key: 'targetPage',
        label: 'Target Page',
        type: 'select',
        defaultValue: 'Home Page',
        halfWidth: true,
        options: [
          { value: 'Home Page', label: 'Home Page' },
          { value: 'Attractions Page', label: 'Attractions Page' },
          { value: 'Destination Page', label: 'Destination Page' },
          { value: 'Campaign Landing', label: 'Campaign Landing' },
        ],
      },
      {
        key: 'blockType',
        label: 'Block Type',
        type: 'select',
        defaultValue: 'Hero Banner',
        halfWidth: true,
        options: [
          { value: 'Hero Banner', label: 'Hero Banner' },
          { value: 'Card Carousel', label: 'Card Carousel' },
          { value: 'Grid Showcase', label: 'Grid Showcase' },
          { value: 'Testimonials', label: 'Testimonials' },
          { value: 'FAQ Accordion', label: 'FAQ Accordion' },
          { value: 'Rich Text', label: 'Rich Text' },
        ],
      },
      {
        key: 'displayOrder',
        label: 'Display Order',
        type: 'number',
        defaultValue: '1',
        placeholder: '1',
        halfWidth: true,
      },
      {
        key: 'summary',
        label: 'Content Summary',
        type: 'textarea',
        placeholder: 'Describe what this section displays or links to...',
      },
    ],
  },
  attractions: {
    key: 'attractions',
    title: 'Attractions',
    singular: 'Attraction',
    description:
      'Manage featured attraction entries, display badges, and destination placements on the public website.',
    icon: FerrisWheel,
    iconBgClass: 'bg-sky-50 dark:bg-sky-500/15',
    iconColorClass: 'text-sky-600 dark:text-sky-400',
    emptyTitle: 'No website attractions added yet',
    emptyDescription:
      'Add attraction entries to curate what appears in website discovery grids and featured carousels.',
    activeLabel: 'Published',
    inactiveLabel: 'Hidden',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'destination', label: 'Destination', kind: 'text' },
      { key: 'category', label: 'Category', kind: 'badge' },
      { key: 'displayOrder', label: 'Order', align: 'right', kind: 'mono' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Attraction Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Eiffel Tower Summit Access',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., eiffel-tower-summit-access',
        halfWidth: true,
      },
      {
        key: 'destination',
        label: 'Destination / City',
        type: 'text',
        placeholder: 'e.g., Paris',
        halfWidth: true,
      },
      {
        key: 'category',
        label: 'Category',
        type: 'text',
        placeholder: 'e.g., Landmarks',
        halfWidth: true,
      },
      {
        key: 'badge',
        label: 'Highlight Badge',
        type: 'text',
        placeholder: 'e.g., Bestseller',
        halfWidth: true,
      },
      {
        key: 'displayOrder',
        label: 'Display Order',
        type: 'number',
        defaultValue: '1',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Description / Notes',
        type: 'textarea',
        placeholder: 'Short public teaser or curation note...',
      },
    ],
  },
  'attractions-page': {
    key: 'attractions-page',
    title: 'Attractions Page',
    singular: 'Attractions Page',
    description:
      'Configure SEO metadata, hero headlines, and filter defaults for public attraction listing pages.',
    icon: FileText,
    iconBgClass: 'bg-indigo-50 dark:bg-indigo-500/15',
    iconColorClass: 'text-indigo-600 dark:text-indigo-400',
    emptyTitle: 'No attractions pages created yet',
    emptyDescription:
      'Create an attractions page config to customize headings, slugs, and SEO meta tags.',
    activeLabel: 'Published',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'pageTitle',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'scope', label: 'Filter Scope', kind: 'badge' },
      { key: 'metaTitle', label: 'SEO Title', kind: 'text' },
    ],
    fields: [
      {
        key: 'pageTitle',
        label: 'Page Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., Top Paris Attractions',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., /attractions/paris',
        halfWidth: true,
      },
      {
        key: 'scope',
        label: 'Filter Scope',
        type: 'select',
        defaultValue: 'City',
        halfWidth: true,
        options: [
          { value: 'Global', label: 'Global' },
          { value: 'City', label: 'City' },
          { value: 'Region', label: 'Region' },
          { value: 'Category', label: 'Category' },
        ],
      },
      {
        key: 'metaTitle',
        label: 'Meta Title',
        type: 'text',
        placeholder: 'SEO title tag',
        halfWidth: true,
      },
      {
        key: 'metaDescription',
        label: 'Meta Description',
        type: 'textarea',
        placeholder: 'Concise search engine summary...',
      },
    ],
  },
  collections: {
    key: 'collections',
    title: 'Collections',
    singular: 'Collection',
    description:
      'Group attractions and tours into themed collections for seasonal promos, family picks, and city guides.',
    icon: FolderKanban,
    iconBgClass: 'bg-amber-50 dark:bg-amber-500/15',
    iconColorClass: 'text-amber-600 dark:text-amber-400',
    emptyTitle: 'No collections created yet',
    emptyDescription:
      'Create a curated collection to highlight themed experiences across your storefront.',
    activeLabel: 'Published',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'theme', label: 'Theme', kind: 'badge' },
      { key: 'destination', label: 'Destination Scope', kind: 'text' },
      { key: 'displayOrder', label: 'Order', align: 'right', kind: 'mono' },
    ],
    fields: [
      {
        key: 'title',
        label: 'Collection Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., Sunset Cruises & Boat Tours',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., sunset-cruises',
        halfWidth: true,
      },
      {
        key: 'theme',
        label: 'Collection Theme',
        type: 'select',
        defaultValue: 'Curated Picks',
        halfWidth: true,
        options: [
          { value: 'Curated Picks', label: 'Curated Picks' },
          { value: 'Family Friendly', label: 'Family Friendly' },
          { value: 'Seasonal', label: 'Seasonal' },
          { value: 'Adventure', label: 'Adventure' },
          { value: 'Luxury', label: 'Luxury' },
        ],
      },
      {
        key: 'destination',
        label: 'Destination Scope',
        type: 'text',
        placeholder: 'e.g., Europe or Dubai',
        halfWidth: true,
      },
      {
        key: 'displayOrder',
        label: 'Display Order',
        type: 'number',
        defaultValue: '1',
        halfWidth: true,
      },
      {
        key: 'description',
        label: 'Description',
        type: 'textarea',
        placeholder: 'Overview shown above the collection listing...',
      },
    ],
  },
  destinations: {
    key: 'destinations',
    title: 'Destinations',
    singular: 'Destination',
    description:
      'Manage destination listings, countries, regions, and homepage visibility across the storefront.',
    icon: MapPin,
    iconBgClass: 'bg-emerald-50 dark:bg-emerald-500/15',
    iconColorClass: 'text-emerald-600 dark:text-emerald-400',
    emptyTitle: 'No website destinations added yet',
    emptyDescription:
      'Add a destination card to organize cities and regions across search and discovery pages.',
    activeLabel: 'Published',
    inactiveLabel: 'Hidden',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'country', label: 'Country', kind: 'text' },
      { key: 'region', label: 'Region', kind: 'badge' },
      { key: 'displayOrder', label: 'Order', align: 'right', kind: 'mono' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Destination Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Dubai',
        halfWidth: true,
      },
      {
        key: 'country',
        label: 'Country',
        type: 'text',
        placeholder: 'e.g., United Arab Emirates',
        halfWidth: true,
      },
      {
        key: 'region',
        label: 'Region',
        type: 'select',
        defaultValue: 'Middle East',
        halfWidth: true,
        options: [
          { value: 'Europe', label: 'Europe' },
          { value: 'Middle East', label: 'Middle East' },
          { value: 'Asia', label: 'Asia' },
          { value: 'North America', label: 'North America' },
          { value: 'Oceania', label: 'Oceania' },
          { value: 'Africa', label: 'Africa' },
        ],
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., dubai',
        halfWidth: true,
      },
      {
        key: 'displayOrder',
        label: 'Display Order',
        type: 'number',
        defaultValue: '1',
        halfWidth: true,
      },
      {
        key: 'highlights',
        label: 'Short Highlights',
        type: 'textarea',
        placeholder: 'Key selling points or travel tips...',
      },
    ],
  },
  'destination-pages': {
    key: 'destination-pages',
    title: 'Destination Pages',
    singular: 'Destination Page',
    description:
      'Build dedicated landing pages for cities and countries with custom SEO metadata and editorial intro copy.',
    icon: Map,
    iconBgClass: 'bg-teal-50 dark:bg-teal-500/15',
    iconColorClass: 'text-teal-600 dark:text-teal-400',
    emptyTitle: 'No destination pages created yet',
    emptyDescription:
      'Add a destination page to manage its URL, SEO title, hero text, and publishing status.',
    activeLabel: 'Published',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'pageTitle',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'destination', label: 'Destination', kind: 'badge' },
      { key: 'metaTitle', label: 'SEO Title', kind: 'text' },
    ],
    fields: [
      {
        key: 'pageTitle',
        label: 'Page Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., Things to Do in Dubai',
        halfWidth: true,
      },
      {
        key: 'destination',
        label: 'Linked Destination',
        type: 'text',
        placeholder: 'e.g., Dubai',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., /destinations/dubai',
        halfWidth: true,
      },
      {
        key: 'metaTitle',
        label: 'Meta Title',
        type: 'text',
        placeholder: 'SEO title tag',
        halfWidth: true,
      },
      {
        key: 'introCopy',
        label: 'Intro Copy / Meta Description',
        type: 'textarea',
        placeholder: 'Write an engaging intro for this destination page...',
      },
    ],
  },
  'dynamic-landing-pages': {
    key: 'dynamic-landing-pages',
    title: 'Dynamic Landing Pages',
    singular: 'Landing Page',
    description:
      'Create dynamic campaign and SEO landing pages mapped to custom URLs, templates, and target keywords.',
    icon: LayoutTemplate,
    iconBgClass: 'bg-violet-50 dark:bg-violet-500/15',
    iconColorClass: 'text-violet-600 dark:text-violet-400',
    emptyTitle: 'No dynamic landing pages yet',
    emptyDescription:
      'Add a dynamic landing page for seasonal campaigns, paid ads, or long-tail search topics.',
    activeLabel: 'Published',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'pageTitle',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'templateType', label: 'Template', kind: 'badge' },
      { key: 'keyword', label: 'Target Keyword', kind: 'text' },
    ],
    fields: [
      {
        key: 'pageTitle',
        label: 'Page Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., Best Summer Deals in Europe',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., /lp/summer-deals-europe',
        halfWidth: true,
      },
      {
        key: 'templateType',
        label: 'Template Type',
        type: 'select',
        defaultValue: 'Campaign Hero',
        halfWidth: true,
        options: [
          { value: 'Campaign Hero', label: 'Campaign Hero' },
          { value: 'Comparison Grid', label: 'Comparison Grid' },
          { value: 'City Guide', label: 'City Guide' },
          { value: 'Deal Showcase', label: 'Deal Showcase' },
        ],
      },
      {
        key: 'keyword',
        label: 'Target Keyword / Campaign',
        type: 'text',
        placeholder: 'e.g., europe summer tours',
        halfWidth: true,
      },
      {
        key: 'metaDescription',
        label: 'Meta Description',
        type: 'textarea',
        placeholder: 'Summary for search engines and social previews...',
      },
    ],
  },
  category: {
    key: 'category',
    title: 'Category',
    singular: 'Category',
    description:
      'Manage attraction and experience categories used across navigation menus, filters, and SEO URLs.',
    icon: LayoutGrid,
    iconBgClass: 'bg-cyan-50 dark:bg-cyan-500/15',
    iconColorClass: 'text-cyan-600 dark:text-cyan-400',
    emptyTitle: 'No website categories configured yet',
    emptyDescription:
      'Add a category to structure storefront browsing, filter chips, and topic landing pages.',
    activeLabel: 'Active',
    inactiveLabel: 'Hidden',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'parentGroup', label: 'Parent Group', kind: 'badge' },
      { key: 'displayOrder', label: 'Order', align: 'right', kind: 'mono' },
    ],
    fields: [
      {
        key: 'name',
        label: 'Category Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Museums & Art',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., museums-art',
        halfWidth: true,
      },
      {
        key: 'parentGroup',
        label: 'Parent Group',
        type: 'select',
        defaultValue: 'Experiences',
        halfWidth: true,
        options: [
          { value: 'Experiences', label: 'Experiences' },
          { value: 'Tours', label: 'Tours' },
          { value: 'Tickets', label: 'Tickets' },
          { value: 'Transfers', label: 'Transfers' },
          { value: 'Rentals', label: 'Rentals' },
        ],
      },
      {
        key: 'displayOrder',
        label: 'Display Order',
        type: 'number',
        defaultValue: '1',
        halfWidth: true,
      },
      {
        key: 'description',
        label: 'Description',
        type: 'textarea',
        placeholder: 'Short description shown on category pages...',
      },
    ],
  },
  'review-pages': {
    key: 'review-pages',
    title: 'Review Pages',
    singular: 'Review Page',
    description:
      'Configure public traveler review pages, display layouts, and SEO slugs for products and destinations.',
    icon: MessageSquareQuote,
    iconBgClass: 'bg-rose-50 dark:bg-rose-500/15',
    iconColorClass: 'text-rose-600 dark:text-rose-400',
    emptyTitle: 'No review pages created yet',
    emptyDescription:
      'Create a review page to showcase verified traveler feedback for key attractions or destinations.',
    activeLabel: 'Published',
    inactiveLabel: 'Draft',
    primaryColumnKey: 'pageTitle',
    subtitleColumnKey: 'slug',
    columns: [
      { key: 'linkedTarget', label: 'Linked Item', kind: 'text' },
      { key: 'layout', label: 'Layout', kind: 'badge' },
    ],
    fields: [
      {
        key: 'pageTitle',
        label: 'Page Title',
        type: 'text',
        required: true,
        placeholder: 'e.g., Louvre Museum Verified Reviews',
        halfWidth: true,
      },
      {
        key: 'slug',
        label: 'URL Slug',
        type: 'text',
        placeholder: 'e.g., /reviews/louvre-museum',
        halfWidth: true,
      },
      {
        key: 'linkedTarget',
        label: 'Linked Product or Destination',
        type: 'text',
        placeholder: 'e.g., Louvre Museum',
        halfWidth: true,
      },
      {
        key: 'layout',
        label: 'Display Layout',
        type: 'select',
        defaultValue: 'Cards Grid',
        halfWidth: true,
        options: [
          { value: 'Cards Grid', label: 'Cards Grid' },
          { value: 'Compact List', label: 'Compact List' },
          { value: 'Highlight Carousel', label: 'Highlight Carousel' },
        ],
      },
      {
        key: 'summary',
        label: 'Summary Note',
        type: 'textarea',
        placeholder: 'Optional editorial summary displayed above reviews...',
      },
    ],
  },
  'facebook-enquiries': {
    key: 'facebook-enquiries',
    title: 'Facebook Enquiries',
    singular: 'Facebook Enquiry',
    description:
      'Track incoming leads and enquiries captured from Facebook ads, forms, and social landing pages.',
    icon: AlignLeft,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-blue-700 dark:text-sky-400',
    emptyTitle: 'No Facebook enquiries recorded yet',
    emptyDescription:
      'Log leads received from Facebook campaigns to track follow-ups, destinations, and contact details.',
    activeLabel: 'Open',
    inactiveLabel: 'Closed',
    primaryColumnKey: 'leadName',
    subtitleColumnKey: 'email',
    columns: [
      { key: 'phone', label: 'Phone', kind: 'mono' },
      { key: 'campaign', label: 'Campaign / Ad', kind: 'badge' },
      { key: 'destination', label: 'Destination', kind: 'text' },
    ],
    fields: [
      {
        key: 'leadName',
        label: 'Lead Name',
        type: 'text',
        required: true,
        placeholder: 'e.g., Priya Nair',
        halfWidth: true,
      },
      {
        key: 'campaign',
        label: 'Campaign / Ad Set',
        type: 'text',
        placeholder: 'e.g., Dubai Winter Promo',
        halfWidth: true,
      },
      {
        key: 'email',
        label: 'Email Address',
        type: 'email',
        placeholder: 'lead@example.com',
        halfWidth: true,
      },
      {
        key: 'phone',
        label: 'Phone Number',
        type: 'text',
        placeholder: 'e.g., +971 50 123 4567',
        halfWidth: true,
      },
      {
        key: 'destination',
        label: 'Destination Interest',
        type: 'text',
        placeholder: 'e.g., Dubai',
        halfWidth: true,
      },
      {
        key: 'notes',
        label: 'Enquiry Notes',
        type: 'textarea',
        placeholder: 'Dates, traveler count, or follow-up details...',
      },
    ],
  },
};

function getStorageKey(moduleKey: WebsiteModuleKey): string {
  return `tiqsey_admin_website_${moduleKey}_v1`;
}

function readRecords(moduleKey: WebsiteModuleKey): ModuleRecord[] {
  try {
    const raw = localStorage.getItem(getStorageKey(moduleKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords(moduleKey: WebsiteModuleKey, records: ModuleRecord[]): void {
  try {
    localStorage.setItem(getStorageKey(moduleKey), JSON.stringify(records));
  } catch {
    // ignore storage quota failures
  }
}

function buildDefaultFormValues(config: WebsiteModuleConfig): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const field of config.fields) {
    defaults[field.key] = field.defaultValue ?? '';
  }
  return defaults;
}

export default function WebsiteModulePage({ moduleKey }: { moduleKey: WebsiteModuleKey }) {
  const config = MODULE_CONFIGS[moduleKey];
  const Icon = config.icon;
  const { notify } = useAdminToast();

  const [records, setRecords] = useState<ModuleRecord[]>(() => readRecords(moduleKey));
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
    setRecords(readRecords(moduleKey));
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

  const stats = useMemo(() => {
    const total = records.length;
    const active = records.filter((r) => r.status === 'active').length;
    const inactive = total - active;
    return { total, active, inactive };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return Object.values(row.values).some((val) =>
        String(val || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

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
      ...config.columns.map((c) => r.values[c.key] || ''),
      r.status === 'active' ? config.activeLabel : config.inactiveLabel,
      r.updatedAt.slice(0, 10),
    ]);
    exportRowsToCsv(
      `tiqsey-website-${moduleKey}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    notify('success', `Exported ${filteredRecords.length} ${config.title.toLowerCase()} to CSV.`);
  };

  const renderCellValue = (
    row: ModuleRecord,
    col: WebsiteModuleConfig['columns'][number]
  ) => {
    const raw = row.values[col.key] || '';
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
    if (col.kind === 'mono') {
      return (
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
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
                  Saved locally for the Website {config.title} workspace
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
                    step={field.type === 'number' ? '1' : undefined}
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
