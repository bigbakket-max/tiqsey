import React, { useState, useEffect, useMemo } from 'react';
import {
  BedDouble,
  KeyRound,
  ScrollText,
  Landmark,
  Receipt,
  Heart,
  BadgePercent,
  Flag,
  Siren,
  Type,
  ListChecks,
  Tag,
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

export type ActivitiesModuleKey =
  | 'hotels'
  | 'rentals'
  | 'policies'
  | 'taxes'
  | 'fees'
  | 'stories'
  | 'discounts'
  | 'flags'
  | 'alerts'
  | 'custom-fields'
  | 'custom-forms'
  | 'deals';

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

interface ActivitiesModuleConfig {
  key: ActivitiesModuleKey;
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
    kind?: 'text' | 'currency' | 'percent' | 'badge' | 'date' | 'color-dot';
    currencyKey?: string;
    unitKey?: string;
  }>;
  fields: ModuleFieldDef[];
}

const CURRENCY_OPTIONS = [
  { value: 'EUR', label: 'EUR' },
  { value: 'USD', label: 'USD' },
  { value: 'AED', label: 'AED' },
  { value: 'GBP', label: 'GBP' },
  { value: 'INR', label: 'INR' },
  { value: 'SGD', label: 'SGD' },
  { value: 'AUD', label: 'AUD' },
  { value: 'JPY', label: 'JPY' },
];

const SCOPE_OPTIONS = [
  { value: 'All Items', label: 'All Items' },
  { value: 'Products', label: 'Products' },
  { value: 'Hotels', label: 'Hotels' },
  { value: 'Rentals', label: 'Rentals' },
];

const MODULE_CONFIGS: Record<ActivitiesModuleKey, ActivitiesModuleConfig> = {
  hotels: {
    key: 'hotels',
    title: 'Hotels',
    singular: 'Hotel',
    description: 'Manage partner hotels, room categories, destinations, and base nightly rates.',
    icon: BedDouble,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-blue-600 dark:text-sky-400',
    emptyTitle: 'No hotels added yet',
    emptyDescription: 'Add partner hotel properties to configure room types, nightly rates, and availability.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'city',
    columns: [
      { key: 'roomType', label: 'Room Type' },
      { key: 'rating', label: 'Rating', kind: 'badge' },
      { key: 'nightlyRate', label: 'Nightly Rate', align: 'right', kind: 'currency', currencyKey: 'currency' },
    ],
    fields: [
      { key: 'name', label: 'Hotel Name', type: 'text', required: true, placeholder: 'e.g. Grand Marina Hotel' },
      { key: 'city', label: 'City / Destination', type: 'text', required: true, placeholder: 'e.g. Dubai', halfWidth: true },
      {
        key: 'rating',
        label: 'Star Rating',
        type: 'select',
        halfWidth: true,
        defaultValue: '4 Star',
        options: [
          { value: '3 Star', label: '3 Star' },
          { value: '4 Star', label: '4 Star' },
          { value: '5 Star', label: '5 Star' },
          { value: 'Boutique', label: 'Boutique' },
        ],
      },
      { key: 'roomType', label: 'Primary Room Type', type: 'text', placeholder: 'e.g. Deluxe King Room', halfWidth: true },
      { key: 'currency', label: 'Currency', type: 'select', halfWidth: true, defaultValue: 'EUR', options: CURRENCY_OPTIONS },
      { key: 'nightlyRate', label: 'Base Nightly Rate', type: 'number', required: true, placeholder: '180.00', halfWidth: true, isCurrencyAmount: true, currencyFieldKey: 'currency' },
      { key: 'contactEmail', label: 'Reservation Email', type: 'text', placeholder: 'reservations@hotel.com', halfWidth: true },
      { key: 'notes', label: 'Notes & Amenities', type: 'textarea', placeholder: 'Breakfast included, airport shuttle, check-in timing...' },
    ],
  },
  rentals: {
    key: 'rentals',
    title: 'Rentals',
    singular: 'Rental',
    description: 'Manage cars, scooters, bikes, boats, and equipment available for daily rental.',
    icon: KeyRound,
    iconBgClass: 'bg-sky-50 dark:bg-sky-500/15',
    iconColorClass: 'text-sky-600 dark:text-sky-400',
    emptyTitle: 'No rentals added yet',
    emptyDescription: 'Add vehicles or equipment items to set pickup hubs, categories, and daily rates.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'city',
    columns: [
      { key: 'category', label: 'Category', kind: 'badge' },
      { key: 'deposit', label: 'Deposit', align: 'right', kind: 'currency', currencyKey: 'currency' },
      { key: 'dailyRate', label: 'Daily Rate', align: 'right', kind: 'currency', currencyKey: 'currency' },
    ],
    fields: [
      { key: 'name', label: 'Rental Item Name', type: 'text', required: true, placeholder: 'e.g. Compact City SUV' },
      {
        key: 'category',
        label: 'Category',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Car',
        options: [
          { value: 'Car', label: 'Car' },
          { value: 'Scooter', label: 'Scooter' },
          { value: 'Bike', label: 'Bike' },
          { value: 'Boat', label: 'Boat' },
          { value: 'Equipment', label: 'Equipment' },
        ],
      },
      { key: 'city', label: 'Pickup City / Hub', type: 'text', required: true, placeholder: 'e.g. Barcelona', halfWidth: true },
      { key: 'currency', label: 'Currency', type: 'select', halfWidth: true, defaultValue: 'EUR', options: CURRENCY_OPTIONS },
      { key: 'dailyRate', label: 'Daily Rate', type: 'number', required: true, placeholder: '65.00', halfWidth: true, isCurrencyAmount: true, currencyFieldKey: 'currency' },
      { key: 'deposit', label: 'Security Deposit', type: 'number', placeholder: '200.00', halfWidth: true, isCurrencyAmount: true, currencyFieldKey: 'currency' },
      { key: 'provider', label: 'Provider / Fleet', type: 'text', placeholder: 'e.g. CityRide Fleet', halfWidth: true },
      { key: 'terms', label: 'Rental Terms', type: 'textarea', placeholder: 'Mileage limits, license requirements, fuel policy...' },
    ],
  },
  policies: {
    key: 'policies',
    title: 'Policies',
    singular: 'Policy',
    description: 'Configure cancellation, refund, age limit, check-in, and transfer policies.',
    icon: ScrollText,
    iconBgClass: 'bg-indigo-50 dark:bg-indigo-500/15',
    iconColorClass: 'text-indigo-600 dark:text-indigo-400',
    emptyTitle: 'No policies created yet',
    emptyDescription: 'Define reusable cancellation, refund, and booking policies for your catalog.',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'summary',
    columns: [
      { key: 'type', label: 'Policy Type', kind: 'badge' },
      { key: 'cutoffWindow', label: 'Cutoff Window' },
      { key: 'scope', label: 'Applies To' },
    ],
    fields: [
      { key: 'title', label: 'Policy Title', type: 'text', required: true, placeholder: 'e.g. Free Cancellation 24h' },
      {
        key: 'type',
        label: 'Policy Type',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Cancellation',
        options: [
          { value: 'Cancellation', label: 'Cancellation' },
          { value: 'Refund', label: 'Refund' },
          { value: 'Age Limit', label: 'Age Limit' },
          { value: 'Check-in', label: 'Check-in' },
          { value: 'Transfer', label: 'Transfer' },
        ],
      },
      { key: 'cutoffWindow', label: 'Cutoff Window', type: 'text', placeholder: 'e.g. 24 hours before start', halfWidth: true },
      { key: 'scope', label: 'Applies To', type: 'select', defaultValue: 'All Items', options: SCOPE_OPTIONS },
      { key: 'summary', label: 'Policy Summary', type: 'textarea', required: true, placeholder: 'Describe terms shown to travelers before checkout...' },
    ],
  },
  taxes: {
    key: 'taxes',
    title: 'Taxes',
    singular: 'Tax',
    description: 'Manage regional VAT, GST, tourism levies, and tax calculation modes.',
    icon: Landmark,
    iconBgClass: 'bg-emerald-50 dark:bg-emerald-500/15',
    iconColorClass: 'text-emerald-600 dark:text-emerald-400',
    emptyTitle: 'No tax rules configured',
    emptyDescription: 'Add VAT, GST, or city tourism tax rules to apply consistently across bookings.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'region',
    columns: [
      { key: 'mode', label: 'Mode', kind: 'badge' },
      { key: 'scope', label: 'Applies To' },
      { key: 'rate', label: 'Rate', align: 'right', kind: 'percent' },
    ],
    fields: [
      { key: 'name', label: 'Tax Name', type: 'text', required: true, placeholder: 'e.g. Tourism VAT' },
      { key: 'region', label: 'Country / Region', type: 'text', required: true, placeholder: 'e.g. UAE / European Union', halfWidth: true },
      { key: 'rate', label: 'Tax Rate (%)', type: 'number', required: true, placeholder: '5', halfWidth: true },
      {
        key: 'mode',
        label: 'Calculation Mode',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Inclusive',
        options: [
          { value: 'Inclusive', label: 'Inclusive' },
          { value: 'Exclusive', label: 'Exclusive' },
        ],
      },
      { key: 'scope', label: 'Applies To', type: 'select', halfWidth: true, defaultValue: 'All Items', options: SCOPE_OPTIONS },
      { key: 'taxCode', label: 'Tax Code / Reference', type: 'text', placeholder: 'e.g. VAT-STD-05' },
    ],
  },
  fees: {
    key: 'fees',
    title: 'Fees',
    singular: 'Fee',
    description: 'Configure service charges, booking fees, pickup surcharges, and processing add-ons.',
    icon: Receipt,
    iconBgClass: 'bg-amber-50 dark:bg-amber-500/15',
    iconColorClass: 'text-amber-600 dark:text-amber-400',
    emptyTitle: 'No fees configured yet',
    emptyDescription: 'Create fixed or percentage-based service and convenience fees for orders.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'scope',
    columns: [
      { key: 'chargeType', label: 'Type', kind: 'badge' },
      { key: 'requirement', label: 'Requirement', kind: 'badge' },
      { key: 'amount', label: 'Value', align: 'right', kind: 'currency', currencyKey: 'currency', unitKey: 'chargeType' },
    ],
    fields: [
      { key: 'name', label: 'Fee Name', type: 'text', required: true, placeholder: 'e.g. Platform Booking Fee' },
      {
        key: 'chargeType',
        label: 'Charge Type',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Fixed',
        options: [
          { value: 'Fixed', label: 'Fixed Amount' },
          { value: 'Percentage', label: 'Percentage (%)' },
        ],
      },
      { key: 'currency', label: 'Currency (for Fixed)', type: 'select', halfWidth: true, defaultValue: 'EUR', options: CURRENCY_OPTIONS },
      { key: 'amount', label: 'Fee Value', type: 'number', required: true, placeholder: '5.00', halfWidth: true },
      {
        key: 'requirement',
        label: 'Requirement',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Mandatory',
        options: [
          { value: 'Mandatory', label: 'Mandatory' },
          { value: 'Optional', label: 'Optional' },
        ],
      },
      { key: 'scope', label: 'Applies To', type: 'select', defaultValue: 'All Items', options: SCOPE_OPTIONS },
      { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Shown as line item description at checkout...' },
    ],
  },
  stories: {
    key: 'stories',
    title: 'Stories',
    singular: 'Story',
    description: 'Curate short visual highlights and traveler stories linked to experiences.',
    icon: Heart,
    iconBgClass: 'bg-rose-50 dark:bg-rose-500/15',
    iconColorClass: 'text-rose-600 dark:text-rose-400',
    emptyTitle: 'No stories published yet',
    emptyDescription: 'Add engaging travel stories or quick highlight reels linked to your products.',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'destination',
    columns: [
      { key: 'tag', label: 'Tag', kind: 'badge' },
      { key: 'author', label: 'Author' },
      { key: 'publishDate', label: 'Publish Date', kind: 'date' },
    ],
    fields: [
      { key: 'title', label: 'Story Title', type: 'text', required: true, placeholder: 'e.g. Sunset at Burj Khalifa' },
      { key: 'destination', label: 'Linked City / Experience', type: 'text', required: true, placeholder: 'e.g. Dubai', halfWidth: true },
      { key: 'tag', label: 'Story Tag', type: 'text', placeholder: 'e.g. Featured', halfWidth: true },
      { key: 'author', label: 'Author / Editor', type: 'text', placeholder: 'e.g. Editorial Team', halfWidth: true },
      { key: 'publishDate', label: 'Publish Date', type: 'date', halfWidth: true },
      { key: 'mediaUrl', label: 'Cover Image / Video URL', type: 'text', placeholder: 'https://...' },
      { key: 'caption', label: 'Caption / Story Body', type: 'textarea', placeholder: 'Short captivating story shown on the storefront...' },
    ],
  },
  discounts: {
    key: 'discounts',
    title: 'Discounts',
    singular: 'Discount',
    description: 'Manage automatic catalog discounts, bundle reductions, and seasonal markdowns.',
    icon: BadgePercent,
    iconBgClass: 'bg-violet-50 dark:bg-violet-500/15',
    iconColorClass: 'text-violet-600 dark:text-violet-400',
    emptyTitle: 'No discounts configured yet',
    emptyDescription: 'Create percentage or fixed-amount catalog discounts with optional spend rules.',
    primaryColumnKey: 'name',
    subtitleColumnKey: 'code',
    columns: [
      { key: 'discountType', label: 'Type', kind: 'badge' },
      { key: 'value', label: 'Discount', align: 'right', kind: 'currency', currencyKey: 'currency', unitKey: 'discountType' },
      { key: 'validUntil', label: 'Valid Until', kind: 'date' },
    ],
    fields: [
      { key: 'name', label: 'Discount Name', type: 'text', required: true, placeholder: 'e.g. Early Bird Offer' },
      { key: 'code', label: 'Reference Code', type: 'text', placeholder: 'e.g. EARLY15', halfWidth: true },
      {
        key: 'discountType',
        label: 'Discount Type',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Percentage',
        options: [
          { value: 'Percentage', label: 'Percentage (%)' },
          { value: 'Fixed', label: 'Fixed Amount' },
        ],
      },
      { key: 'currency', label: 'Currency (for Fixed)', type: 'select', halfWidth: true, defaultValue: 'EUR', options: CURRENCY_OPTIONS },
      { key: 'value', label: 'Discount Value', type: 'number', required: true, placeholder: '15', halfWidth: true },
      { key: 'minSpend', label: 'Minimum Spend', type: 'number', placeholder: '100', halfWidth: true },
      { key: 'validUntil', label: 'Valid Until', type: 'date', halfWidth: true },
      { key: 'scope', label: 'Applies To', type: 'select', defaultValue: 'All Items', options: SCOPE_OPTIONS },
    ],
  },
  flags: {
    key: 'flags',
    title: 'Flags',
    singular: 'Flag',
    description: 'Create catalog badge flags like Bestseller, Limited Spots, or Instant Confirmation.',
    icon: Flag,
    iconBgClass: 'bg-cyan-50 dark:bg-cyan-500/15',
    iconColorClass: 'text-cyan-600 dark:text-cyan-400',
    emptyTitle: 'No flags created yet',
    emptyDescription: 'Add highlight labels to tag featured experiences, hotels, and rentals.',
    primaryColumnKey: 'label',
    subtitleColumnKey: 'description',
    columns: [
      { key: 'color', label: 'Badge Color', kind: 'color-dot' },
      { key: 'scope', label: 'Scope', kind: 'badge' },
    ],
    fields: [
      { key: 'label', label: 'Flag Label', type: 'text', required: true, placeholder: 'e.g. Bestseller' },
      {
        key: 'color',
        label: 'Badge Color',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Blue',
        options: [
          { value: 'Blue', label: 'Blue' },
          { value: 'Emerald', label: 'Emerald' },
          { value: 'Amber', label: 'Amber' },
          { value: 'Rose', label: 'Rose' },
          { value: 'Violet', label: 'Violet' },
          { value: 'Slate', label: 'Slate' },
        ],
      },
      { key: 'scope', label: 'Scope', type: 'select', halfWidth: true, defaultValue: 'All Items', options: SCOPE_OPTIONS },
      { key: 'description', label: 'Internal Description', type: 'textarea', placeholder: 'Explain when agents should apply this flag...' },
    ],
  },
  alerts: {
    key: 'alerts',
    title: 'Alerts',
    singular: 'Alert',
    description: 'Publish operational notices, schedule changes, and important traveler alerts.',
    icon: Siren,
    iconBgClass: 'bg-orange-50 dark:bg-orange-500/15',
    iconColorClass: 'text-orange-600 dark:text-orange-400',
    emptyTitle: 'No alerts active',
    emptyDescription: 'Create informational, warning, or urgent alerts displayed on listings or checkout.',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'message',
    columns: [
      { key: 'severity', label: 'Severity', kind: 'badge' },
      { key: 'placement', label: 'Placement' },
      { key: 'expiresOn', label: 'Expires On', kind: 'date' },
    ],
    fields: [
      { key: 'title', label: 'Alert Title', type: 'text', required: true, placeholder: 'e.g. Maintenance Closure Notice' },
      {
        key: 'severity',
        label: 'Severity',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Info',
        options: [
          { value: 'Info', label: 'Info' },
          { value: 'Warning', label: 'Warning' },
          { value: 'Urgent', label: 'Urgent' },
        ],
      },
      {
        key: 'placement',
        label: 'Placement',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Listing Page',
        options: [
          { value: 'Listing Page', label: 'Listing Page' },
          { value: 'Checkout', label: 'Checkout' },
          { value: 'Voucher', label: 'Voucher' },
          { value: 'Global Banner', label: 'Global Banner' },
        ],
      },
      { key: 'expiresOn', label: 'Expires On', type: 'date' },
      { key: 'message', label: 'Alert Message', type: 'textarea', required: true, placeholder: 'Clear notice shown to travelers and agents...' },
    ],
  },
  'custom-fields': {
    key: 'custom-fields',
    title: 'Custom Fields',
    singular: 'Custom Field',
    description: 'Define reusable metadata inputs attached to products, hotels, or rentals.',
    icon: Type,
    iconBgClass: 'bg-teal-50 dark:bg-teal-500/15',
    iconColorClass: 'text-teal-600 dark:text-teal-400',
    emptyTitle: 'No custom fields yet',
    emptyDescription: 'Add custom inputs like Passport Number, Dietary Preference, or Pickup Point.',
    primaryColumnKey: 'label',
    subtitleColumnKey: 'fieldKey',
    columns: [
      { key: 'inputType', label: 'Input Type', kind: 'badge' },
      { key: 'required', label: 'Required', kind: 'badge' },
      { key: 'scope', label: 'Scope' },
    ],
    fields: [
      { key: 'label', label: 'Field Label', type: 'text', required: true, placeholder: 'e.g. Pickup Hotel Name' },
      { key: 'fieldKey', label: 'Field Key', type: 'text', required: true, placeholder: 'e.g. pickup_hotel_name', halfWidth: true },
      {
        key: 'inputType',
        label: 'Input Type',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Text',
        options: [
          { value: 'Text', label: 'Text' },
          { value: 'Number', label: 'Number' },
          { value: 'Date', label: 'Date' },
          { value: 'Select', label: 'Dropdown Select' },
          { value: 'Checkbox', label: 'Checkbox' },
          { value: 'Textarea', label: 'Textarea' },
        ],
      },
      {
        key: 'required',
        label: 'Required Field',
        type: 'select',
        halfWidth: true,
        defaultValue: 'No',
        options: [
          { value: 'Yes', label: 'Yes' },
          { value: 'No', label: 'No' },
        ],
      },
      { key: 'scope', label: 'Scope', type: 'select', halfWidth: true, defaultValue: 'Products', options: SCOPE_OPTIONS },
      { key: 'placeholder', label: 'Placeholder / Options', type: 'text', placeholder: 'For dropdowns, enter comma-separated options...' },
    ],
  },
  'custom-forms': {
    key: 'custom-forms',
    title: 'Custom Forms',
    singular: 'Custom Form',
    description: 'Group custom traveler questions into reusable checkout and pre-arrival forms.',
    icon: ListChecks,
    iconBgClass: 'bg-fuchsia-50 dark:bg-fuchsia-500/15',
    iconColorClass: 'text-fuchsia-600 dark:text-fuchsia-400',
    emptyTitle: 'No custom forms created',
    emptyDescription: 'Build reusable forms for traveler details, pickup logistics, or waivers.',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'purpose',
    columns: [
      { key: 'scope', label: 'Scope', kind: 'badge' },
      { key: 'fieldCount', label: 'Fields', align: 'right' },
    ],
    fields: [
      { key: 'title', label: 'Form Title', type: 'text', required: true, placeholder: 'e.g. Airport Transfer Details' },
      { key: 'purpose', label: 'Form Purpose', type: 'text', required: true, placeholder: 'e.g. Flight & pickup timing', halfWidth: true },
      { key: 'scope', label: 'Linked Scope', type: 'select', halfWidth: true, defaultValue: 'Products', options: SCOPE_OPTIONS },
      { key: 'fieldCount', label: 'Number of Fields', type: 'number', placeholder: '4', halfWidth: true },
      { key: 'fieldsList', label: 'Included Field Names', type: 'textarea', placeholder: 'One per line: Flight Number, Arrival Time, Terminal...' },
    ],
  },
  deals: {
    key: 'deals',
    title: 'Deals',
    singular: 'Deal',
    description: 'Launch time-limited special deals, bundles, and spotlight offers across Tiqsey.',
    icon: Tag,
    iconBgClass: 'bg-blue-50 dark:bg-blue-500/15',
    iconColorClass: 'text-[#0b66f5] dark:text-sky-400',
    emptyTitle: 'No deals published yet',
    emptyDescription: 'Create limited-time offers and featured bundles to boost conversion rates.',
    primaryColumnKey: 'title',
    subtitleColumnKey: 'targetItem',
    columns: [
      { key: 'discountType', label: 'Offer Type', kind: 'badge' },
      { key: 'value', label: 'Discount', align: 'right', kind: 'currency', currencyKey: 'currency', unitKey: 'discountType' },
      { key: 'validUntil', label: 'Valid Until', kind: 'date' },
    ],
    fields: [
      { key: 'title', label: 'Deal Title', type: 'text', required: true, placeholder: 'e.g. Summer City Pass Bundle' },
      { key: 'targetItem', label: 'Linked Product / Category', type: 'text', required: true, placeholder: 'e.g. Dubai Attractions', halfWidth: true },
      {
        key: 'discountType',
        label: 'Offer Type',
        type: 'select',
        halfWidth: true,
        defaultValue: 'Percentage',
        options: [
          { value: 'Percentage', label: 'Percentage (%)' },
          { value: 'Fixed', label: 'Fixed Amount' },
        ],
      },
      { key: 'currency', label: 'Currency (for Fixed)', type: 'select', halfWidth: true, defaultValue: 'EUR', options: CURRENCY_OPTIONS },
      { key: 'value', label: 'Deal Value', type: 'number', required: true, placeholder: '20', halfWidth: true },
      { key: 'validUntil', label: 'Valid Until', type: 'date', halfWidth: true },
      { key: 'highlights', label: 'Deal Highlights', type: 'textarea', placeholder: 'What is included in this limited-time offer...' },
    ],
  },
};

const COLOR_DOT_CLASSES: Record<string, string> = {
  Blue: 'bg-blue-500',
  Emerald: 'bg-emerald-500',
  Amber: 'bg-amber-500',
  Rose: 'bg-rose-500',
  Violet: 'bg-violet-500',
  Slate: 'bg-slate-500',
};

function getStorageKey(moduleKey: ActivitiesModuleKey): string {
  return `tiqsey_admin_activities_${moduleKey}_v1`;
}

function loadRecords(moduleKey: ActivitiesModuleKey): ModuleRecord[] {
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

function saveRecords(moduleKey: ActivitiesModuleKey, rows: ModuleRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(moduleKey), JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
}

function buildInitialFormValues(config: ActivitiesModuleConfig, existing?: ModuleRecord): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of config.fields) {
    result[field.key] = existing?.values?.[field.key] ?? field.defaultValue ?? '';
  }
  return result;
}

interface ActivitiesModulePageProps {
  moduleKey: ActivitiesModuleKey;
}

export default function ActivitiesModulePage({ moduleKey }: ActivitiesModulePageProps) {
  const config = MODULE_CONFIGS[moduleKey];
  const Icon = config.icon;
  const { notify } = useAdminToast();

  const [records, setRecords] = useState<ModuleRecord[]>(() => loadRecords(moduleKey));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ModuleRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ModuleRecord | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>(() =>
    buildInitialFormValues(config)
  );
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');

  // Reload state cleanly when switching between Activities sub-tabs
  useEffect(() => {
    setRecords(loadRecords(moduleKey));
    setSearchQuery('');
    setStatusFilter('all');
    setModalOpen(false);
    setEditingRecord(null);
    setDeleteTarget(null);
    setFormValues(buildInitialFormValues(MODULE_CONFIGS[moduleKey]));
    setFormStatus('active');
  }, [moduleKey]);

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

  const stats = useMemo(() => {
    const total = records.length;
    const active = records.filter((r) => r.status === 'active').length;
    const inactive = total - active;
    return { total, active, inactive };
  }, [records]);

  const persist = (next: ModuleRecord[]) => {
    setRecords(next);
    saveRecords(moduleKey, next);
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormValues(buildInitialFormValues(config));
    setFormStatus('active');
    setModalOpen(true);
  };

  const openEditModal = (record: ModuleRecord) => {
    setEditingRecord(record);
    setFormValues(buildInitialFormValues(config, record));
    setFormStatus(record.status);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();

    if (editingRecord) {
      const updated = records.map((row) =>
        row.id === editingRecord.id
          ? { ...row, status: formStatus, updatedAt: now, values: { ...formValues } }
          : row
      );
      persist(updated);
      notify('success', `${config.singular} updated.`);
    } else {
      const newRecord: ModuleRecord = {
        id: `${moduleKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        status: formStatus,
        updatedAt: now,
        values: { ...formValues },
      };
      persist([newRecord, ...records]);
      notify('success', `${config.singular} created.`);
    }

    setModalOpen(false);
    setEditingRecord(null);
  };

  const handleToggleStatus = (record: ModuleRecord) => {
    const nextStatus = record.status === 'active' ? 'inactive' : 'active';
    const updated = records.map((r) =>
      r.id === record.id
        ? { ...r, status: nextStatus as 'active' | 'inactive', updatedAt: new Date().toISOString() }
        : r
    );
    persist(updated);
    notify(
      'success',
      `${config.singular} marked ${nextStatus === 'active' ? 'active' : 'inactive'}.`
    );
  };

  const handleDuplicate = (record: ModuleRecord) => {
    const primaryKey = config.primaryColumnKey;
    const baseName = record.values[primaryKey] || config.singular;
    const copy: ModuleRecord = {
      id: `${moduleKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'inactive',
      updatedAt: new Date().toISOString(),
      values: {
        ...record.values,
        [primaryKey]: `${baseName} (Copy)`,
      },
    };
    persist([copy, ...records]);
    notify('success', `${config.singular} duplicated as inactive.`);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    persist(records.filter((r) => r.id !== deleteTarget.id));
    setDeleteTarget(null);
    notify('success', `${config.singular} deleted.`);
  };

  const handleExportCsv = () => {
    const headers = [
      ...config.fields.map((f) => f.label),
      'Status',
      'Last Updated',
    ];
    const rows = filteredRecords.map((r) => [
      ...config.fields.map((f) => r.values[f.key] || ''),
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
    col: ActivitiesModuleConfig['columns'][number]
  ) => {
    const raw = row.values[col.key] || '';
    if (!raw && col.kind !== 'currency') {
      return <span className="text-slate-400 dark:text-slate-500">—</span>;
    }

    if (col.kind === 'currency') {
      const unit = col.unitKey ? row.values[col.unitKey] : '';
      if (unit === 'Percentage') {
        const num = Number(raw || 0);
        return (
          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {Number.isFinite(num) ? num : 0}%
          </span>
        );
      }
      const curr = (col.currencyKey ? row.values[col.currencyKey] : 'EUR') || 'EUR';
      return (
        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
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

    if (col.kind === 'badge') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          {raw}
        </span>
      );
    }

    if (col.kind === 'color-dot') {
      return (
        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              COLOR_DOT_CLASSES[raw] || 'bg-slate-400'
            }`}
          />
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
                  {config.columns.map((col) => (
                    <th
                      key={col.key}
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

                    {config.columns.map((col) => (
                      <td
                        key={col.key}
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
                      ({formValues[field.currencyFieldKey] || 'EUR'})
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
