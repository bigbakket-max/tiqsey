export type VendorPortalType =
  | 'Activity Portal'
  | 'Visa'
  | 'Hotels'
  | 'Rentals'
  | 'Transfers'
  | 'Non VMS';

export type VendorStatus = 'active' | 'inactive';

export interface VendorRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  unlockedStep: number; // 0 = Company, 1 = Bank, 2 = Tax, 3 = Alerts, 4 = Settings
  // Step 1: Company Details
  companyName: string;
  phoneDialCode: string;
  phoneNumber: string;
  email: string;
  officeAddress: string;
  country: string;
  logoDataUrl: string;
  // Step 2: Bank Details
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  swiftOrIfsc: string;
  accountType: string;
  currency: string;
  payoutTerms: string;
  // Step 3: Tax Information
  taxType: string;
  taxId: string;
  gstin: string;
  pan: string;
  cin: string;
  gstRate: string;
  tdsRate: string;
  legalName: string;
  billingAddress: string;
  withholdingTaxPercent: string;
  // Step 4: Alerts
  alertBookingConfirmed: boolean;
  alertVoucherDeadline: boolean;
  alertPaymentRelease: boolean;
  alertDisputeRaised: boolean;
  alertEmail: string;
  financeAlertEmail: string;
  bookingAlertEmail: string;
  alertPhone: string;
  // Step 5: Settings
  portalType: VendorPortalType;
  commissionPercent: string;
  status: VendorStatus;
  venuePaymentModes: string[];
  bypassAcknowledgement: boolean;
  autoApproveVouchers: boolean;
  internalNotes: string;
  // Financial summary (strictly formatted with ISO codes)
  paymentsDueAmount: number;
  partPaymentsDueCount: number;
}

export const VENDORS_STORAGE_KEY = 'tiqsey_admin_vendors_v1';
const LEGACY_VENDORS_STORAGE_KEY = 'tiqsey_admin_accounts_vendors_v1';

export const CURRENCY_CODES = ['USD', 'EUR', 'AED', 'GBP', 'INR', 'SGD', 'AUD', 'JPY'] as const;

export const PORTAL_TYPES: VendorPortalType[] = [
  'Activity Portal',
  'Visa',
  'Hotels',
  'Rentals',
  'Transfers',
  'Non VMS',
];

export const DIAL_CODES = [
  { code: '+91', label: '+91 (IN)' },
  { code: '+971', label: '+971 (AE)' },
  { code: '+65', label: '+65 (SG)' },
  { code: '+1', label: '+1 (US/CA)' },
  { code: '+44', label: '+44 (UK)' },
  { code: '+61', label: '+61 (AU)' },
  { code: '+49', label: '+49 (DE)' },
  { code: '+33', label: '+33 (FR)' },
  { code: '+81', label: '+81 (JP)' },
  { code: '+66', label: '+66 (TH)' },
  { code: '+62', label: '+62 (ID)' },
];

export const COUNTRIES = [
  'United Arab Emirates',
  'India',
  'Singapore',
  'United States',
  'United Kingdom',
  'Australia',
  'France',
  'Germany',
  'Italy',
  'Spain',
  'Switzerland',
  'Japan',
  'Thailand',
  'Indonesia',
  'Malaysia',
  'Saudi Arabia',
  'Qatar',
  'Oman',
  'Turkey',
  'Egypt',
];

export const PAYOUT_TERMS = ['Prepaid', 'Net 7', 'Net 15', 'Net 30', 'Monthly'];
export const TAX_TYPES = ['None', 'VAT', 'GST', 'TRN', 'EIN', 'TIN'];
export const ACCOUNT_TYPES = [
  'Current Account',
  'Savings Account',
  'Checking Account',
  'Corporate Account',
];
export const VENUE_PAYMENT_MODES = [
  'Cash',
  'Credit Card',
  'Debit Card',
  'UPI',
  'Bank Transfer',
  'PayPal',
  'Apple Pay',
];

export function createEmptyVendor(): VendorRecord {
  const now = new Date().toISOString();
  return {
    id: '',
    createdAt: now,
    updatedAt: now,
    unlockedStep: 0,
    companyName: '',
    phoneDialCode: '+91',
    phoneNumber: '',
    email: '',
    officeAddress: '',
    country: '',
    logoDataUrl: '',
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    swiftOrIfsc: '',
    accountType: '',
    currency: 'USD',
    payoutTerms: 'Net 15',
    taxType: 'GST',
    taxId: '',
    gstin: '',
    pan: '',
    cin: '',
    gstRate: '0.0',
    tdsRate: '0.0',
    legalName: '',
    billingAddress: '',
    withholdingTaxPercent: '0',
    alertBookingConfirmed: true,
    alertVoucherDeadline: true,
    alertPaymentRelease: true,
    alertDisputeRaised: true,
    alertEmail: '',
    financeAlertEmail: '',
    bookingAlertEmail: '',
    alertPhone: '',
    portalType: 'Activity Portal',
    commissionPercent: '15',
    status: 'active',
    venuePaymentModes: [],
    bypassAcknowledgement: false,
    autoApproveVouchers: false,
    internalNotes: '',
    paymentsDueAmount: 0,
    partPaymentsDueCount: 0,
  };
}

function migrateLegacyVendors(): VendorRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LEGACY_VENDORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    return parsed.map((row: { id?: string; status?: string; updatedAt?: string; values?: Record<string, string> }) => {
      const v = row.values || {};
      const base = createEmptyVendor();
      const rawPhone = String(v.phone || '').trim();
      const matchDial = DIAL_CODES.find((d) => rawPhone.startsWith(d.code));
      const dialCode = matchDial ? matchDial.code : '+91';
      const numOnly = matchDial ? rawPhone.slice(matchDial.code.length).trim() : rawPhone;
      const category = String(v.category || '');
      const portalType: VendorPortalType =
        category === 'Hotels'
          ? 'Hotels'
          : category === 'Rentals'
          ? 'Rentals'
          : category === 'Transfers'
          ? 'Transfers'
          : 'Activity Portal';

      return {
        ...base,
        id: row.id || `vnd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: row.updatedAt || base.createdAt,
        updatedAt: row.updatedAt || base.updatedAt,
        unlockedStep: 4,
        companyName: v.name || 'Vendor',
        phoneDialCode: dialCode,
        phoneNumber: numOnly,
        email: v.email || '',
        officeAddress: v.country || '',
        country: v.country || '',
        currency: v.currency || 'USD',
        payoutTerms: v.payoutTerms || 'Net 15',
        commissionPercent: v.commission || '15',
        status: row.status === 'inactive' ? 'inactive' : 'active',
        portalType,
        internalNotes: v.notes || '',
      };
    });
  } catch {
    return [];
  }
}

export function loadVendors(): VendorRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(VENDORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
    const migrated = migrateLegacyVendors();
    if (migrated.length > 0) {
      saveVendors(migrated);
      return migrated;
    }
    return [];
  } catch {
    return [];
  }
}

export function saveVendors(vendors: VendorRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(vendors));
  } catch {
    // Ignore storage quota errors
  }
}

export function getVendorById(id: string): VendorRecord | null {
  if (!id) return null;
  const all = loadVendors();
  const found = all.find((v) => v.id === id);
  if (!found) return null;
  const base = createEmptyVendor();
  return {
    ...base,
    ...found,
    gstin: found.gstin ?? found.taxId ?? '',
    gstRate: found.gstRate ?? '0.0',
    tdsRate: found.tdsRate ?? found.withholdingTaxPercent ?? '0.0',
    financeAlertEmail: found.financeAlertEmail ?? found.alertEmail ?? found.email ?? '',
    bookingAlertEmail: found.bookingAlertEmail ?? found.alertEmail ?? found.email ?? '',
    venuePaymentModes: Array.isArray(found.venuePaymentModes) ? found.venuePaymentModes : [],
    bypassAcknowledgement: Boolean(found.bypassAcknowledgement),
  };
}

export function upsertVendor(record: VendorRecord): VendorRecord {
  const all = loadVendors();
  const now = new Date().toISOString();
  const saved: VendorRecord = {
    ...record,
    id: record.id || `vnd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: record.createdAt || now,
    updatedAt: now,
  };
  const idx = all.findIndex((v) => v.id === saved.id);
  const next = idx >= 0 ? all.map((v, i) => (i === idx ? saved : v)) : [saved, ...all];
  saveVendors(next);
  return saved;
}

export function deleteVendorById(id: string): VendorRecord[] {
  const next = loadVendors().filter((v) => v.id !== id);
  saveVendors(next);
  return next;
}

export function getVendorInitials(name: string): string {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'VN';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export function formatVendorPhone(dialCode: string, number: string): string {
  const d = String(dialCode || '').trim();
  const n = String(number || '').trim();
  if (!n) return '—';
  return d ? `${d}-${n}` : n;
}

export function parseCsvVendors(csvText: string): VendorRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findIdx = (patterns: string[]) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const nameIdx = findIdx(['company name', 'vendor name', 'name']);
  const emailIdx = findIdx(['email']);
  const dialIdx = findIdx(['dial']);
  const phoneIdx = findIdx(['phone', 'mobile']);
  const addressIdx = findIdx(['address']);
  const countryIdx = findIdx(['country']);
  const portalIdx = findIdx(['portal', 'category', 'type']);
  const currencyIdx = findIdx(['currency']);
  const commissionIdx = findIdx(['commission']);
  const dueIdx = findIdx(['due', 'payable', 'balance']);
  const statusIdx = findIdx(['status']);

  if (nameIdx < 0) return [];

  const results: VendorRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const companyName = (cols[nameIdx] || '').trim();
    if (!companyName) continue;

    const base = createEmptyVendor();
    const rawPortal = (portalIdx >= 0 ? cols[portalIdx] : '') || '';
    const matchedPortal =
      PORTAL_TYPES.find((p) => p.toLowerCase() === rawPortal.toLowerCase()) || 'Activity Portal';
    const rawCurrency = (currencyIdx >= 0 ? cols[currencyIdx] : 'USD').toUpperCase();
    const currency = CURRENCY_CODES.includes(rawCurrency as (typeof CURRENCY_CODES)[number])
      ? rawCurrency
      : 'USD';
    const dueNum = dueIdx >= 0 ? Number(String(cols[dueIdx] || '').replace(/[^0-9.-]/g, '')) : 0;
    const rawStatus = (statusIdx >= 0 ? cols[statusIdx] : 'active').toLowerCase();

    results.push({
      ...base,
      id: `vnd-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      unlockedStep: 4,
      companyName,
      email: emailIdx >= 0 ? cols[emailIdx] || '' : '',
      phoneDialCode: dialIdx >= 0 && cols[dialIdx] ? cols[dialIdx] : '+91',
      phoneNumber: phoneIdx >= 0 ? cols[phoneIdx] || '' : '',
      officeAddress: addressIdx >= 0 ? cols[addressIdx] || '' : '',
      country: countryIdx >= 0 ? cols[countryIdx] || '' : '',
      portalType: matchedPortal,
      currency,
      commissionPercent: commissionIdx >= 0 && cols[commissionIdx] ? cols[commissionIdx] : '15',
      paymentsDueAmount: Number.isFinite(dueNum) && dueNum > 0 ? dueNum : 0,
      partPaymentsDueCount: Number.isFinite(dueNum) && dueNum > 0 ? 1 : 0,
      status: rawStatus === 'inactive' ? 'inactive' : 'active',
    });
  }
  return results;
}

export interface VendorInvoicePart {
  part: number;
  ref: string;
  amount: number;
  dueAmount: number;
  dueDate: string;
  status: 'Due' | 'Paid' | 'Overdue';
  paidOn: string;
  settlementRef: string;
}

export interface VendorInvoiceRecord {
  id: string;
  invoiceRef: string;
  approvalState: 'Approval Pending' | 'Approved' | 'Rejected';
  invoiceStatus: 'Pending' | 'Partially Paid' | 'Paid';
  generatedOn: string;
  dateOfBooking: string;
  dateOfTravel: string;
  title: string;
  variant: string;
  bookingPnr: string;
  bookingStatus: 'Upcoming' | 'Completed' | 'Cancelled';
  totalInventory: number;
  payableAmount: number;
  paidAmount: number;
  currency: string;
  parts: VendorInvoicePart[];
}

export interface VendorPaymentRecord {
  id: string;
  ref: string;
  amount: number;
  currency: string;
  method: string;
  settlementRef: string;
  paidOn: string;
  status: 'Completed' | 'Processing' | 'Failed';
}

export interface VendorAdjustmentRecord {
  id: string;
  ref: string;
  type: 'Credit' | 'Debit';
  amount: number;
  currency: string;
  reason: string;
  date: string;
}

export interface VendorWalletTxRecord {
  id: string;
  ref: string;
  type: 'Recharge' | 'Deduction';
  amount: number;
  currency: string;
  note: string;
  date: string;
  status: 'Completed' | 'Pending';
}

export interface VendorDisputeRecord {
  id: string;
  ref: string;
  subject: string;
  amount: number;
  currency: string;
  date: string;
  status: 'Open' | 'In Review' | 'Resolved';
  notes: string;
}

export interface VendorPortalUserRecord {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Finance' | 'Operations' | 'Viewer';
  status: 'active' | 'inactive';
  addedOn: string;
}

export interface VendorDetailsData {
  walletBalance: number;
  upcomingBookings: number;
  completedBookings: number;
  invoices: VendorInvoiceRecord[];
  payments: VendorPaymentRecord[];
  adjustments: VendorAdjustmentRecord[];
  walletTransactions: VendorWalletTxRecord[];
  disputes: VendorDisputeRecord[];
  users: VendorPortalUserRecord[];
}

export function createEmptyVendorDetails(): VendorDetailsData {
  return {
    walletBalance: 0,
    upcomingBookings: 0,
    completedBookings: 0,
    invoices: [],
    payments: [],
    adjustments: [],
    walletTransactions: [],
    disputes: [],
    users: [],
  };
}

function getVendorDetailsKey(vendorId: string): string {
  return `tiqsey_admin_vendor_details_${vendorId}_v1`;
}

export function loadVendorDetails(vendorId: string): VendorDetailsData {
  if (typeof window === 'undefined' || !vendorId) return createEmptyVendorDetails();
  try {
    const raw = localStorage.getItem(getVendorDetailsKey(vendorId));
    if (!raw) return createEmptyVendorDetails();
    const parsed = JSON.parse(raw) as Partial<VendorDetailsData>;
    return {
      walletBalance: Number(parsed.walletBalance || 0),
      upcomingBookings: Number(parsed.upcomingBookings || 0),
      completedBookings: Number(parsed.completedBookings || 0),
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
      walletTransactions: Array.isArray(parsed.walletTransactions) ? parsed.walletTransactions : [],
      disputes: Array.isArray(parsed.disputes) ? parsed.disputes : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
    };
  } catch {
    return createEmptyVendorDetails();
  }
}

export function saveVendorDetails(vendorId: string, data: VendorDetailsData): void {
  if (typeof window === 'undefined' || !vendorId) return;
  try {
    localStorage.setItem(getVendorDetailsKey(vendorId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

