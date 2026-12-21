import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Upload,
  Plus,
  Filter,
  ArrowUpDown,
  Eye,
  Phone,
  Trash2,
  X,
  Download,
  FileSpreadsheet,
  Store,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import { AdminModalShell } from '../components/AdminMotion';
import { AdminPagination } from '../components/AdminPagination';
import { formatAdminCurrency } from '../utils/adminCurrency';
import { exportRowsToCsv } from '../../utils/adminConfigClient';
import {
  PORTAL_TYPES,
  loadVendors,
  saveVendors,
  deleteVendorById,
  getVendorInitials,
  formatVendorPhone,
  parseCsvVendors,
  type VendorPortalType,
  type VendorRecord,
} from '../utils/vendorsStore';

type SortOption = 'newest' | 'oldest' | 'name_asc' | 'due_desc';

const SORT_LABELS: Record<SortOption, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  name_asc: 'Name (A–Z)',
  due_desc: 'Highest Payments Due',
};

const PORTAL_TAG_CLASSES: Record<VendorPortalType, string> = {
  'Activity Portal':
    'bg-cyan-50 text-cyan-700 border-cyan-200/80 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  Visa: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  Hotels:
    'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  Rentals:
    'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Transfers:
    'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  'Non VMS':
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export default function VendorsPage() {
  const navigate = useNavigate();
  const { notify } = useAdminToast();

  const [vendors, setVendors] = useState<VendorRecord[]>(() => loadVendors());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [portalFilter, setPortalFilter] = useState<string>('all');
  const [dueFilter, setDueFilter] = useState<'all' | 'has_due' | 'no_due'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPreview, setBulkPreview] = useState<VendorRecord[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<VendorRecord | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  const filterRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setShowFilterMenu(false);
      }
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setShowSortMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (portalFilter !== 'all' ? 1 : 0) +
    (dueFilter !== 'all' ? 1 : 0);

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = vendors.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (portalFilter !== 'all' && v.portalType !== portalFilter) return false;
      if (dueFilter === 'has_due' && !(v.paymentsDueAmount > 0)) return false;
      if (dueFilter === 'no_due' && v.paymentsDueAmount > 0) return false;
      if (!q) return true;
      return (
        v.companyName.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q) ||
        v.phoneNumber.toLowerCase().includes(q) ||
        `${v.phoneDialCode}${v.phoneNumber}`.toLowerCase().includes(q) ||
        v.country.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === 'name_asc') {
        return a.companyName.localeCompare(b.companyName);
      }
      if (sortBy === 'due_desc') {
        return (b.paymentsDueAmount || 0) - (a.paymentsDueAmount || 0);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [vendors, searchQuery, statusFilter, portalFilter, dueFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, portalFilter, dueFilter, sortBy, itemsPerPage]);

  const paginatedVendors = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredVendors.slice(start, start + itemsPerPage);
  }, [filteredVendors, currentPage, itemsPerPage]);

  const handleClearFilters = () => {
    setStatusFilter('all');
    setPortalFilter('all');
    setDueFilter('all');
    setSearchQuery('');
  };

  const handleDownloadSampleCsv = () => {
    exportRowsToCsv(
      'vendors-bulk-upload-sample.csv',
      [
        'Company Name',
        'Email',
        'Dial Code',
        'Phone',
        'Address',
        'Country',
        'Portal Type',
        'Currency',
        'Commission',
        'Payments Due',
        'Status',
      ],
      [
        [
          'Desert Horizon Tours LLC',
          'accounts@deserthorizon.ae',
          '+971',
          '501234567',
          'Downtown Dubai',
          'United Arab Emirates',
          'Activity Portal',
          'AED',
          '15',
          '0',
          'active',
        ],
      ]
    );
    notify('success', 'Sample vendor CSV downloaded.');
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseCsvVendors(text);
      if (parsed.length === 0) {
        notify('error', 'No valid vendor rows found. Check the CSV headers.');
        setBulkPreview([]);
        return;
      }
      setBulkPreview(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmBulkUpload = () => {
    if (bulkPreview.length === 0) return;
    const next = [...bulkPreview, ...vendors];
    saveVendors(next);
    setVendors(next);
    setBulkOpen(false);
    setBulkPreview([]);
    setBulkFileName('');
    notify('success', `Imported ${bulkPreview.length} vendor(s).`);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const next = deleteVendorById(deleteTarget.id);
    setVendors(next);
    setDeleteTarget(null);
    notify('success', 'Vendor removed.');
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Vendors
          </h1>
          <nav
            aria-label="Breadcrumb"
            className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
          >
            <Link to="/" className="hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-slate-700 dark:text-slate-200">Vendors</span>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setBulkPreview([]);
              setBulkFileName('');
              setBulkOpen(true);
            }}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Upload</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/accounts/vendors/new')}
            className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" strokeWidth={2.4} />
            <span>Add New Vendor</span>
          </button>
        </div>
      </div>

      {/* Search & Filter/Sort Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-[340px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search vendors by name, email or phone..."
            className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear vendor search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {/* Filter Dropdown */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => {
                setShowSortMenu(false);
                setShowFilterMenu((prev) => !prev);
              }}
              className={`relative h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                showFilterMenu || activeFilterCount > 0
                  ? 'border-[#0b66f5] bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {showFilterMenu && (
              <div className="absolute right-0 mt-1.5 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-4 z-30 space-y-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">Filter Vendors</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setPortalFilter('all');
                        setDueFilter('all');
                      }}
                      className="text-[11px] font-semibold text-[#0b66f5] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Portal / Category
                  </label>
                  <select
                    value={portalFilter}
                    onChange={(e) => setPortalFilter(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Portals</option>
                    {PORTAL_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Payments Due
                  </label>
                  <select
                    value={dueFilter}
                    onChange={(e) => setDueFilter(e.target.value as 'all' | 'has_due' | 'no_due')}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Vendors</option>
                    <option value="has_due">Has Payments Due</option>
                    <option value="no_due">No Payments Due</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => {
                setShowFilterMenu(false);
                setShowSortMenu((prev) => !prev);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-400 dark:text-slate-500">Sort By :</span>
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {SORT_LABELS[sortBy]}
              </span>
            </button>

            {showSortMenu && (
              <div className="absolute right-0 mt-1.5 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 z-30 text-xs">
                {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSortBy(key);
                      setShowSortMenu(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left flex items-center justify-between cursor-pointer transition-colors ${
                      sortBy === key
                        ? 'text-[#0b66f5] dark:text-blue-400 bg-[#edf4ff]/70 dark:bg-blue-500/10 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{SORT_LABELS[key]}</span>
                    {sortBy === key && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Vendors Table Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        {filteredVendors.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-[#0b66f5] dark:text-sky-400 flex items-center justify-center mx-auto mb-3">
              <Store className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {vendors.length === 0 ? 'No vendors added yet' : 'No matching vendors found'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {vendors.length === 0
                ? 'Add your first vendor using the multi-step onboarding form or import multiple suppliers via CSV.'
                : 'Try adjusting your search query or clearing your active filters.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2.5">
              {vendors.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setBulkOpen(true)}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Bulk Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/accounts/vendors/new')}
                    className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add New Vendor
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Payments Due</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {paginatedVendors.map((vendor) => {
                  const hasDue = vendor.paymentsDueAmount > 0 || vendor.partPaymentsDueCount > 0;
                  return (
                    <tr
                      key={vendor.id}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Vendor */}
                      <td className="py-3.5 px-4 min-w-[260px]">
                        <div className="flex items-center gap-3 min-w-0">
                          {vendor.logoDataUrl ? (
                            <img
                              src={vendor.logoDataUrl}
                              alt={vendor.companyName}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getVendorInitials(vendor.companyName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => navigate(`/accounts/vendors/${vendor.id}/edit`)}
                                className="font-semibold text-slate-900 dark:text-white hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors text-left cursor-pointer truncate max-w-[240px]"
                              >
                                {vendor.companyName}
                              </button>
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                                  PORTAL_TAG_CLASSES[vendor.portalType] ||
                                  PORTAL_TAG_CLASSES['Activity Portal']
                                }`}
                              >
                                {vendor.portalType}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {vendor.email || vendor.country || '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Phone */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-mono text-[11.5px] tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {formatVendorPhone(vendor.phoneDialCode, vendor.phoneNumber)}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                            vendor.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              vendor.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {vendor.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      {/* Payments Due (ISO currency code ONLY) */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {hasDue ? (
                          <div>
                            <p className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                              {formatAdminCurrency(
                                vendor.paymentsDueAmount || 0,
                                vendor.currency || 'USD'
                              )}
                            </p>
                            {vendor.partPaymentsDueCount > 0 && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {vendor.partPaymentsDueCount} part{' '}
                                {vendor.partPaymentsDueCount === 1 ? 'payment' : 'payments'} due
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 text-xs">
                            No Payments Due
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/accounts/vendors/${vendor.id}/edit`)}
                            title="View & Edit Vendor"
                            aria-label={`View ${vendor.companyName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0b66f5] hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(vendor)}
                            title="Delete Vendor"
                            aria-label={`Delete ${vendor.companyName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {filteredVendors.length > 0 && (
        <AdminPagination
          currentPage={currentPage}
          totalItems={filteredVendors.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          pageSizeOptions={[10, 20, 50]}
          itemUnitName="vendors"
          variant="standalone"
          accent="blue"
        />
      )}

      {/* Bulk Upload Modal */}
      <AdminModalShell
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-[#0b66f5] dark:text-sky-400 flex items-center justify-center">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Bulk Upload Vendors
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Import multiple vendors from a CSV spreadsheet
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 text-xs">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="hidden"
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-[#0b66f5] rounded-xl p-8 text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-800/30"
            >
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                {bulkFileName ? bulkFileName : 'Click to select a CSV file'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Required column: Company Name. Optional: Email, Dial Code, Phone, Country, Portal Type, Currency, Commission, Payments Due, Status.
              </p>
            </div>

            {bulkPreview.length > 0 && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
                <span className="font-semibold">
                  Ready to import {bulkPreview.length} vendor(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBulkPreview([]);
                    setBulkFileName('');
                  }}
                  className="text-[11px] underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1.5 text-[#0b66f5] dark:text-sky-400 font-semibold hover:underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download sample CSV template
            </button>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={bulkPreview.length === 0}
              onClick={handleConfirmBulkUpload}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0b66f5] hover:bg-[#0955cf] disabled:opacity-50 disabled:cursor-not-allowed text-white cursor-pointer"
            >
              Import Vendors
            </button>
          </div>
        </div>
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
                  Delete Vendor?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  This will remove{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {deleteTarget.companyName}
                  </span>{' '}
                  permanently from your vendor directory.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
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
