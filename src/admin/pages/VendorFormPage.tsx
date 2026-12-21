import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Lock,
  ImagePlus,
  Trash2,
  ArrowLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import {
  COUNTRIES,
  CURRENCY_CODES,
  DIAL_CODES,
  PAYOUT_TERMS,
  PORTAL_TYPES,
  TAX_TYPES,
  createEmptyVendor,
  getVendorById,
  upsertVendor,
  type VendorPortalType,
  type VendorRecord,
} from '../utils/vendorsStore';

const STEPS = [
  { id: 'company', label: 'Company Details' },
  { id: 'bank', label: 'Bank Details' },
  { id: 'tax', label: 'Tax Information' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'settings', label: 'Settings' },
] as const;

export default function VendorFormPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { notify } = useAdminToast();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const isEditMode = Boolean(id);
  const [activeStep, setActiveStep] = useState(0);
  const [vendor, setVendor] = useState<VendorRecord>(() => {
    if (id) {
      const existing = getVendorById(id);
      if (existing) {
        return { ...existing, unlockedStep: STEPS.length - 1 };
      }
    }
    return createEmptyVendor();
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (id) {
      const existing = getVendorById(id);
      if (existing) {
        setVendor({ ...existing, unlockedStep: STEPS.length - 1 });
        setActiveStep(0);
      } else {
        notify('error', 'Vendor not found.');
        navigate('/accounts/vendors', { replace: true });
      }
    } else {
      setVendor(createEmptyVendor());
      setActiveStep(0);
    }
  }, [id, navigate, notify]);

  const updateField = <K extends keyof VendorRecord>(key: K, value: VendorRecord[K]) => {
    setVendor((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('error', 'Please upload a valid image file (PNG, JPG, WebP, or SVG).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      notify('error', 'Logo image must be smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateField('logoDataUrl', String(reader.result || ''));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const validateStep = (stepIndex: number): boolean => {
    const nextErrors: Record<string, string> = {};
    if (stepIndex === 0) {
      if (!vendor.companyName.trim()) {
        nextErrors.companyName = 'Company name is required.';
      }
      if (!vendor.phoneNumber.trim()) {
        nextErrors.phoneNumber = 'Company phone number is required.';
      }
      if (!vendor.email.trim()) {
        nextErrors.email = 'Company email is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vendor.email.trim())) {
        nextErrors.email = 'Enter a valid email address.';
      }
      if (!vendor.country.trim()) {
        nextErrors.country = 'Please select a country.';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSaveAndContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(activeStep)) {
      notify('error', 'Please fill in all required fields before continuing.');
      return;
    }

    const nextUnlocked = Math.max(vendor.unlockedStep, Math.min(STEPS.length - 1, activeStep + 1));
    const saved = upsertVendor({
      ...vendor,
      unlockedStep: nextUnlocked,
    });
    setVendor(saved);

    if (activeStep < STEPS.length - 1) {
      setActiveStep(activeStep + 1);
      notify('success', `${STEPS[activeStep].label} saved.`);
    } else {
      notify('success', isEditMode ? 'Vendor updated successfully.' : 'Vendor created successfully.');
      navigate('/accounts/vendors');
    }
  };

  const handleStepClick = (index: number) => {
    if (index > vendor.unlockedStep && !isEditMode) {
      notify('info', 'Save the current step first to unlock the next section.');
      return;
    }
    setActiveStep(index);
  };

  const inputBaseClass =
    'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] transition-colors';

  return (
    <div className="space-y-4 pb-10">
      {/* Breadcrumb & Page Heading */}
      <div>
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
        >
          <Link to="/" className="hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3 h-3 text-slate-400" />
          <Link
            to="/accounts/vendors"
            className="hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors"
          >
            Vendors
          </Link>
          <ChevronRight className="w-3 h-3 text-slate-400" />
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {isEditMode ? 'Edit Vendor' : 'New Vendor'}
          </span>
        </nav>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isEditMode ? vendor.companyName || 'Edit Vendor' : 'New Vendor'}
          </h1>
          <Link
            to="/accounts/vendors"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Vendors
          </Link>
        </div>
      </div>

      {/* Main Split Card (Left Stepper + Right Form Panel) */}
      <form
        onSubmit={handleSaveAndContinue}
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden flex flex-col md:flex-row min-h-[540px]"
      >
        {/* Left Vertical Step Sidebar */}
        <aside className="w-full md:w-52 lg:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60 p-2 md:py-3">
          <nav
            aria-label="Vendor setup steps"
            className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible"
          >
            {STEPS.map((step, index) => {
              const isActive = index === activeStep;
              const isLocked = index > vendor.unlockedStep && !isEditMode;
              const isCompleted = index < vendor.unlockedStep && !isActive;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleStepClick(index)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg text-[13px] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-sky-300 font-semibold border border-[#0b66f5]/20 dark:border-sky-400/30 cursor-pointer'
                      : isLocked
                      ? 'text-slate-400 dark:text-slate-600 font-medium cursor-not-allowed'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium cursor-pointer'
                  }`}
                >
                  {isLocked ? (
                    <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  ) : isCompleted ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                  ) : null}
                  <span>{step.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Form Content Panel */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 p-5 sm:p-7 space-y-5 max-w-4xl">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {STEPS[activeStep].label}
            </h2>

            {/* Step 0: Company Details */}
            {activeStep === 0 && (
              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Company Name{' '}
                    <span className="font-normal italic text-slate-400">(Required)</span>
                  </label>
                  <input
                    type="text"
                    value={vendor.companyName}
                    onChange={(e) => updateField('companyName', e.target.value)}
                    placeholder="Enter company name"
                    className={`${inputBaseClass} ${
                      errors.companyName ? 'border-rose-500 focus:border-rose-500' : ''
                    }`}
                  />
                  {errors.companyName && (
                    <p className="mt-1 text-[11px] text-rose-500 font-medium">
                      {errors.companyName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Company Phone Number{' '}
                    <span className="font-normal italic text-slate-400">(Required)</span>
                  </label>
                  <div className="flex items-stretch gap-2">
                    <select
                      aria-label="Country dial code"
                      value={vendor.phoneDialCode}
                      onChange={(e) => updateField('phoneDialCode', e.target.value)}
                      className="h-10 px-2.5 w-28 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5]"
                    >
                      {DIAL_CODES.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={vendor.phoneNumber}
                      onChange={(e) => updateField('phoneNumber', e.target.value)}
                      placeholder="Enter phone number"
                      className={`${inputBaseClass} font-mono ${
                        errors.phoneNumber ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                  </div>
                  {errors.phoneNumber && (
                    <p className="mt-1 text-[11px] text-rose-500 font-medium">
                      {errors.phoneNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Company Email{' '}
                    <span className="font-normal italic text-slate-400">(Required)</span>
                  </label>
                  <input
                    type="email"
                    value={vendor.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="accounts@company.com"
                    className={`${inputBaseClass} ${
                      errors.email ? 'border-rose-500 focus:border-rose-500' : ''
                    }`}
                  />
                  {errors.email && (
                    <p className="mt-1 text-[11px] text-rose-500 font-medium">{errors.email}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Office Address
                  </label>
                  <input
                    type="text"
                    value={vendor.officeAddress}
                    onChange={(e) => updateField('officeAddress', e.target.value)}
                    placeholder="Street address, suite, city"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Country{' '}
                    <span className="font-normal italic text-slate-400">(Required)</span>
                  </label>
                  <select
                    value={vendor.country}
                    onChange={(e) => updateField('country', e.target.value)}
                    className={`w-full sm:w-64 h-10 px-3 rounded-lg border bg-white dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] ${
                      errors.country
                        ? 'border-rose-500 focus:border-rose-500'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <option value="">Select country...</option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {errors.country && (
                    <p className="mt-1 text-[11px] text-rose-500 font-medium">{errors.country}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Company Logo
                  </label>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center bg-slate-50/40 dark:bg-slate-800/20">
                    {vendor.logoDataUrl ? (
                      <div className="flex flex-col items-center gap-3">
                        <img
                          src={vendor.logoDataUrl}
                          alt="Vendor logo preview"
                          className="h-20 w-auto max-w-[200px] rounded-lg object-contain border border-slate-200 dark:border-slate-700 bg-white p-1.5"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold cursor-pointer"
                          >
                            Change Logo
                          </button>
                          <button
                            type="button"
                            onClick={() => updateField('logoDataUrl', '')}
                            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <ImagePlus className="w-6 h-6 text-slate-400" />
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Add logo for the vendor
                        </p>
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="mt-1 h-8 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Upload Media
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Step 1: Bank Details */}
            {activeStep === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    value={vendor.accountHolderName}
                    onChange={(e) => updateField('accountHolderName', e.target.value)}
                    placeholder="Legal beneficiary name"
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={vendor.bankName}
                    onChange={(e) => updateField('bankName', e.target.value)}
                    placeholder="e.g., Emirates NBD"
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Account Number / IBAN
                  </label>
                  <input
                    type="text"
                    value={vendor.accountNumber}
                    onChange={(e) => updateField('accountNumber', e.target.value)}
                    placeholder="Enter IBAN or account number"
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    SWIFT / BIC / IFSC Code
                  </label>
                  <input
                    type="text"
                    value={vendor.swiftOrIfsc}
                    onChange={(e) => updateField('swiftOrIfsc', e.target.value)}
                    placeholder="e.g., EBILAEAD"
                    className={`${inputBaseClass} font-mono uppercase`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Settlement Currency
                  </label>
                  <select
                    value={vendor.currency}
                    onChange={(e) => updateField('currency', e.target.value)}
                    className={inputBaseClass}
                  >
                    {CURRENCY_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Payout Terms
                  </label>
                  <select
                    value={vendor.payoutTerms}
                    onChange={(e) => updateField('payoutTerms', e.target.value)}
                    className={inputBaseClass}
                  >
                    {PAYOUT_TERMS.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Step 2: Tax Information */}
            {activeStep === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tax Registration Type
                  </label>
                  <select
                    value={vendor.taxType}
                    onChange={(e) => updateField('taxType', e.target.value)}
                    className={inputBaseClass}
                  >
                    {TAX_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tax ID / TRN / GST Number
                  </label>
                  <input
                    type="text"
                    value={vendor.taxId}
                    onChange={(e) => updateField('taxId', e.target.value)}
                    placeholder="Enter registration ID"
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Legal Entity Name
                  </label>
                  <input
                    type="text"
                    value={vendor.legalName}
                    onChange={(e) => updateField('legalName', e.target.value)}
                    placeholder="Registered legal name"
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Withholding Tax (%)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={vendor.withholdingTaxPercent}
                    onChange={(e) => updateField('withholdingTaxPercent', e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Registered Billing Address
                  </label>
                  <textarea
                    rows={3}
                    value={vendor.billingAddress}
                    onChange={(e) => updateField('billingAddress', e.target.value)}
                    placeholder="Full billing address for invoices and tax filings..."
                    className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] resize-none"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Alerts */}
            {activeStep === 3 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(
                    [
                      {
                        key: 'alertBookingConfirmed',
                        title: 'Booking Confirmation Alerts',
                        desc: 'Notify vendor when a new booking is confirmed.',
                      },
                      {
                        key: 'alertVoucherDeadline',
                        title: 'Voucher Deadline Reminders',
                        desc: 'Send reminders before voucher upload cutoffs.',
                      },
                      {
                        key: 'alertPaymentRelease',
                        title: 'Payment Release Notifications',
                        desc: 'Alert vendor when settlements are released.',
                      },
                      {
                        key: 'alertDisputeRaised',
                        title: 'Dispute & Escalation Alerts',
                        desc: 'Immediate notice when a dispute or escalation opens.',
                      },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0b66f5]/40 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={vendor[item.key]}
                        onChange={(e) => updateField(item.key, e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#0b66f5] cursor-pointer"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Alert Email Address
                    </label>
                    <input
                      type="email"
                      value={vendor.alertEmail}
                      onChange={(e) => updateField('alertEmail', e.target.value)}
                      placeholder={vendor.email || 'ops@company.com'}
                      className={inputBaseClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Escalation Phone / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={vendor.alertPhone}
                      onChange={(e) => updateField('alertPhone', e.target.value)}
                      placeholder={`${vendor.phoneDialCode} ${vendor.phoneNumber || ''}`.trim()}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Settings */}
            {activeStep === 4 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Portal Type
                  </label>
                  <select
                    value={vendor.portalType}
                    onChange={(e) => updateField('portalType', e.target.value as VendorPortalType)}
                    className={inputBaseClass}
                  >
                    {PORTAL_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Status
                  </label>
                  <select
                    value={vendor.status}
                    onChange={(e) => updateField('status', e.target.value as 'active' | 'inactive')}
                    className={inputBaseClass}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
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
                    onChange={(e) => updateField('commissionPercent', e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Payments Due{' '}
                    <span className="font-mono text-[10px] text-slate-400">
                      ({vendor.currency})
                    </span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={vendor.paymentsDueAmount}
                    onChange={(e) => updateField('paymentsDueAmount', Number(e.target.value || 0))}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Part Payments Due Count
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={vendor.partPaymentsDueCount}
                    onChange={(e) => updateField('partPaymentsDueCount', Number(e.target.value || 0))}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>

                <label className="flex items-center gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={vendor.autoApproveVouchers}
                    onChange={(e) => updateField('autoApproveVouchers', e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 accent-[#0b66f5] cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Auto-approve uploaded vouchers
                  </span>
                </label>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Internal Contract Notes
                  </label>
                  <textarea
                    rows={3}
                    value={vendor.internalNotes}
                    onChange={(e) => updateField('internalNotes', e.target.value)}
                    placeholder="Operational notes, cancellation rules, or account manager remarks..."
                    className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] resize-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer Bar */}
          <div className="px-5 sm:px-7 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (activeStep > 0) {
                  setActiveStep(activeStep - 1);
                } else {
                  navigate('/accounts/vendors');
                }
              }}
              className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {activeStep > 0 ? 'Previous' : 'Cancel'}
            </button>

            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              {activeStep < STEPS.length - 1
                ? 'Save And Continue'
                : isEditMode
                ? 'Save Changes'
                : 'Save Vendor'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
