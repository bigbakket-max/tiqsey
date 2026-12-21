import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Unlock,
  ImagePlus,
  Trash2,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Check,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useAdminToast } from '../contexts/AdminToastContext';
import {
  ACCOUNT_TYPES,
  COUNTRIES,
  CURRENCY_CODES,
  DIAL_CODES,
  PORTAL_TYPES,
  VENUE_PAYMENT_MODES,
  createEmptyVendor,
  getVendorById,
  upsertVendor,
  type VendorPortalType,
  type VendorRecord,
} from '../utils/vendorsStore';

const STEPS = [
  {
    id: 'company',
    label: 'Company Details',
    subtitle: 'Basic company profile, contact info, and logo.',
  },
  {
    id: 'bank',
    label: 'Bank Details',
    subtitle: 'Account where settlements are paid out.',
    lockedIcon: true,
  },
  {
    id: 'tax',
    label: 'Tax Information',
    subtitle: 'GST, PAN and applicable tax rates.',
  },
  {
    id: 'alerts',
    label: 'Alerts',
    subtitle: 'Email addresses for booking and finance alerts.',
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'Vendor preferences and configuration.',
  },
] as const;

export default function VendorFormPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useAdminToast();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const paymentModesRef = useRef<HTMLDivElement>(null);

  const isEditMode = Boolean(id);
  const rawStepParam = Number.parseInt(searchParams.get('step') ?? '', 10);
  const initialStep =
    isEditMode && Number.isFinite(rawStepParam)
      ? Math.max(0, Math.min(STEPS.length - 1, rawStepParam))
      : 0;
  const [activeStep, setActiveStep] = useState(initialStep);
  const [bankUnlocked, setBankUnlocked] = useState(!id);
  const [paymentModesOpen, setPaymentModesOpen] = useState(false);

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
        setBankUnlocked(false);
        const stepParam = Number.parseInt(searchParams.get('step') ?? '', 10);
        setActiveStep(
          Number.isFinite(stepParam)
            ? Math.max(0, Math.min(STEPS.length - 1, stepParam))
            : 0
        );
      } else {
        notify('error', 'Vendor not found.');
        navigate('/accounts/vendors', { replace: true });
      }
    } else {
      setVendor(createEmptyVendor());
      setBankUnlocked(true);
      setActiveStep(0);
    }
  }, [id, navigate, notify, searchParams]);

  useEffect(() => {
    if (!paymentModesOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        paymentModesRef.current &&
        !paymentModesRef.current.contains(event.target as Node)
      ) {
        setPaymentModesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [paymentModesOpen]);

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

  const handleToggleVenuePaymentMode = (mode: string) => {
    const current = Array.isArray(vendor.venuePaymentModes) ? vendor.venuePaymentModes : [];
    const next = current.includes(mode)
      ? current.filter((m) => m !== mode)
      : [...current, mode];
    updateField('venuePaymentModes', next);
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
    } else if (stepIndex === 1 && bankUnlocked) {
      if (!vendor.bankName.trim()) {
        nextErrors.bankName = 'Bank name is required.';
      }
      if (!vendor.accountHolderName.trim()) {
        nextErrors.accountHolderName = 'Account name is required.';
      }
      if (!vendor.accountNumber.trim()) {
        nextErrors.accountNumber = 'Account number is required.';
      }
      if (!vendor.swiftOrIfsc.trim()) {
        nextErrors.swiftOrIfsc = 'IFSC / SWIFT code is required.';
      }
      if (!vendor.accountType.trim()) {
        nextErrors.accountType = 'Please select an account type.';
      }
    } else if (stepIndex === 2) {
      if (!vendor.gstin.trim()) {
        nextErrors.gstin = 'GSTIN is required.';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSaveAndContinue = (e: React.FormEvent) => {
    e.preventDefault();

    // When Bank Details are view-only in edit mode, "Next" advances directly
    if (activeStep === 1 && !bankUnlocked) {
      setActiveStep(2);
      return;
    }

    if (!validateStep(activeStep)) {
      notify('error', 'Please fill in all required fields before continuing.');
      return;
    }

    const nextUnlocked = Math.max(
      vendor.unlockedStep,
      Math.min(STEPS.length - 1, activeStep + 1)
    );
    const saved = upsertVendor({
      ...vendor,
      taxId: vendor.gstin || vendor.taxId,
      withholdingTaxPercent: vendor.tdsRate || vendor.withholdingTaxPercent,
      financeAlertEmail: vendor.financeAlertEmail || vendor.email,
      bookingAlertEmail: vendor.bookingAlertEmail || vendor.email,
      alertEmail: vendor.financeAlertEmail || vendor.bookingAlertEmail || vendor.alertEmail,
      unlockedStep: nextUnlocked,
    });
    setVendor(saved);

    if (activeStep < STEPS.length - 1) {
      setActiveStep(activeStep + 1);
      notify('success', `${STEPS[activeStep].label} saved.`);
    } else {
      notify(
        'success',
        isEditMode ? 'Vendor updated successfully.' : 'Vendor created successfully.'
      );
      navigate('/accounts/vendors');
    }
  };

  const handleStepClick = (index: number) => {
    if (index > vendor.unlockedStep && !isEditMode) {
      notify('info', 'Save the current step first to unlock the next section.');
      return;
    }
    setErrors({});
    setActiveStep(index);
  };

  const handleToggleVendorStatus = () => {
    const nextStatus = vendor.status === 'active' ? 'inactive' : 'active';
    updateField('status', nextStatus);
    if (isEditMode && vendor.id) {
      upsertVendor({ ...vendor, status: nextStatus });
    }
    notify(
      'success',
      nextStatus === 'active' ? 'Vendor activated.' : 'Vendor deactivated.'
    );
  };

  const inputBaseClass =
    'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] transition-colors disabled:bg-slate-50 dark:disabled:bg-slate-900/60 disabled:text-slate-500 disabled:cursor-not-allowed';

  const currentStep = STEPS[activeStep];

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
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Vendors</span>
          </Link>
        </div>
      </div>

      {/* Main Split Card (Connected Vertical Numbered Stepper + Form Panel) */}
      <form
        onSubmit={handleSaveAndContinue}
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden flex flex-col md:flex-row min-h-[540px]"
      >
        {/* Left Vertical Stepper */}
        <aside className="w-full md:w-56 lg:w-60 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 md:py-6 md:px-5">
          <nav
            aria-label="Vendor setup steps"
            className="flex md:flex-col gap-3 md:gap-0 overflow-x-auto md:overflow-visible no-scrollbar"
          >
            {STEPS.map((step, index) => {
              const isActive = index === activeStep;
              const isLockedByProgress = index > vendor.unlockedStep && !isEditMode;
              const isCompleted =
                (isEditMode ? index < activeStep : index <= vendor.unlockedStep && !isActive && index < activeStep) ||
                (index < activeStep);
              const isLast = index === STEPS.length - 1;

              return (
                <div key={step.id} className="relative flex md:flex-col shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStepClick(index)}
                    className={`group flex items-center gap-3 text-left transition-colors whitespace-nowrap ${
                      isLockedByProgress ? 'cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <span
                      className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-all ${
                        isCompleted
                          ? 'bg-[#0b66f5] text-white'
                          : isActive
                          ? 'bg-[#0b66f5] text-white ring-4 ring-[#0b66f5]/15'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {isCompleted ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : index + 1}
                    </span>

                    <span
                      className={`text-[13px] inline-flex items-center gap-1.5 ${
                        isActive || isCompleted
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : isLockedByProgress
                          ? 'font-medium text-slate-400 dark:text-slate-500'
                          : 'font-medium text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'
                      }`}
                    >
                      <span>{step.label}</span>
                      {'lockedIcon' in step && step.lockedIcon && (
                        <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                    </span>
                  </button>

                  {/* Connector Line (Desktop) */}
                  {!isLast && (
                    <div
                      aria-hidden="true"
                      className="hidden md:block ml-[11px] w-[1.5px] h-5 my-1 transition-colors"
                      style={{
                        backgroundColor: isCompleted ? '#0b66f5' : undefined,
                      }}
                    >
                      {!isCompleted && (
                        <div className="w-full h-full bg-slate-200 dark:bg-slate-800" />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Right Form Panel */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 p-5 sm:p-7 space-y-5">
            {/* Step Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  {currentStep.label}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {currentStep.subtitle}
                </p>
              </div>
              <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0 whitespace-nowrap tabular-nums">
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  Step {activeStep + 1}
                </strong>{' '}
                of {STEPS.length}
              </span>
            </div>

            {/* Step 0: Company Details */}
            {activeStep === 0 && (
              <div className="space-y-5 max-w-4xl">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Company Name{' '}
                    <span className="font-normal text-slate-400">(Required)</span>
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
                    <span className="font-normal text-slate-400">(Required)</span>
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
                    <span className="font-normal text-slate-400">(Required)</span>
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
                    Country <span className="font-normal text-slate-400">(Required)</span>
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
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60 text-xs text-indigo-900 dark:text-indigo-200">
                  <div className="flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                    <span>
                      Bank details are <strong className="font-semibold">view only</strong> and can
                      be changed only by an authorized person.
                    </span>
                  </div>
                  {isEditMode && (
                    <button
                      type="button"
                      onClick={() => setBankUnlocked((prev) => !prev)}
                      className="self-start sm:self-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer shrink-0"
                    >
                      {bankUnlocked ? (
                        <>
                          <Lock className="w-3 h-3" /> Lock Fields
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" /> Unlock to Edit
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Bank Name <span className="font-normal text-slate-400">(Required)</span>
                    </label>
                    <input
                      type="text"
                      disabled={!bankUnlocked}
                      value={vendor.bankName}
                      onChange={(e) => updateField('bankName', e.target.value)}
                      placeholder="Enter bank name"
                      className={`${inputBaseClass} ${
                        errors.bankName ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                    {errors.bankName && (
                      <p className="mt-1 text-[11px] text-rose-500 font-medium">
                        {errors.bankName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Account Name <span className="font-normal text-slate-400">(Required)</span>
                    </label>
                    <input
                      type="text"
                      disabled={!bankUnlocked}
                      value={vendor.accountHolderName}
                      onChange={(e) => updateField('accountHolderName', e.target.value)}
                      placeholder="Enter account holder name"
                      className={`${inputBaseClass} ${
                        errors.accountHolderName ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                    {errors.accountHolderName && (
                      <p className="mt-1 text-[11px] text-rose-500 font-medium">
                        {errors.accountHolderName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Account Number <span className="font-normal text-slate-400">(Required)</span>
                    </label>
                    <input
                      type="text"
                      disabled={!bankUnlocked}
                      value={vendor.accountNumber}
                      onChange={(e) => updateField('accountNumber', e.target.value)}
                      placeholder="Enter account number or IBAN"
                      className={`${inputBaseClass} font-mono ${
                        errors.accountNumber ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                    {errors.accountNumber && (
                      <p className="mt-1 text-[11px] text-rose-500 font-medium">
                        {errors.accountNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      IFSC Code <span className="font-normal text-slate-400">(Required)</span>
                    </label>
                    <input
                      type="text"
                      disabled={!bankUnlocked}
                      value={vendor.swiftOrIfsc}
                      onChange={(e) => updateField('swiftOrIfsc', e.target.value)}
                      placeholder="Enter IFSC or SWIFT code"
                      className={`${inputBaseClass} font-mono uppercase ${
                        errors.swiftOrIfsc ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                    {errors.swiftOrIfsc && (
                      <p className="mt-1 text-[11px] text-rose-500 font-medium">
                        {errors.swiftOrIfsc}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Account type <span className="font-normal text-slate-400">(Required)</span>
                    </label>
                    <select
                      disabled={!bankUnlocked}
                      value={vendor.accountType}
                      onChange={(e) => updateField('accountType', e.target.value)}
                      className={`${inputBaseClass} ${
                        errors.accountType ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    >
                      <option value="">Select account type</option>
                      {ACCOUNT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    {errors.accountType && (
                      <p className="mt-1 text-[11px] text-rose-500 font-medium">
                        {errors.accountType}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Settlement Currency
                    </label>
                    <select
                      disabled={!bankUnlocked}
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
                </div>
              </div>
            )}

            {/* Step 2: Tax Information */}
            {activeStep === 2 && (
              <div className="space-y-5">
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    Please double-check before editing. Any change here will impact existing
                    invoices and settlements.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      GSTIN <span className="font-normal text-slate-400">(Required)</span>
                    </label>
                    <input
                      type="text"
                      value={vendor.gstin}
                      onChange={(e) => updateField('gstin', e.target.value)}
                      placeholder="Enter GSTIN"
                      className={`${inputBaseClass} font-mono uppercase ${
                        errors.gstin ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                    {errors.gstin && (
                      <p className="mt-1 text-[11px] text-rose-500 font-medium">{errors.gstin}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      PAN
                    </label>
                    <input
                      type="text"
                      value={vendor.pan}
                      onChange={(e) => updateField('pan', e.target.value)}
                      placeholder="Enter PAN"
                      className={`${inputBaseClass} font-mono uppercase`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      CIN
                    </label>
                    <input
                      type="text"
                      value={vendor.cin}
                      onChange={(e) => updateField('cin', e.target.value)}
                      placeholder="Enter CIN"
                      className={`${inputBaseClass} font-mono uppercase`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      GST Rate (%)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={vendor.gstRate}
                      onChange={(e) => updateField('gstRate', e.target.value)}
                      placeholder="0.0"
                      className={`${inputBaseClass} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      TDS Rate (%)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={vendor.tdsRate}
                      onChange={(e) => updateField('tdsRate', e.target.value)}
                      placeholder="0.0"
                      className={`${inputBaseClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Alerts */}
            {activeStep === 3 && (
              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email ID for all Finance related notifications
                  </label>
                  <input
                    type="email"
                    value={vendor.financeAlertEmail}
                    onChange={(e) => updateField('financeAlertEmail', e.target.value)}
                    placeholder={vendor.email || 'finance@company.com'}
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email ID for all Booking related notifications
                  </label>
                  <input
                    type="email"
                    value={vendor.bookingAlertEmail}
                    onChange={(e) => updateField('bookingAlertEmail', e.target.value)}
                    placeholder={vendor.email || 'bookings@company.com'}
                    className={inputBaseClass}
                  />
                </div>
              </div>
            )}

            {/* Step 4: Settings */}
            {activeStep === 4 && (
              <div className="space-y-6">
                {/* Status of the Vendor Card */}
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
                        : 'This vendor is currently hidden from users. Activate it to resume bookings.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleVendorStatus}
                    className={`h-9 px-4 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      vendor.status === 'active'
                        ? 'bg-rose-500 hover:bg-rose-600'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {vendor.status === 'active' ? 'Deactivate Vendor' : 'Activate Vendor'}
                  </button>
                </div>

                {/* Available Payment Modes Multi-select */}
                <div ref={paymentModesRef} className="relative">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Available Payment Modes For Customers to pay at the Venue
                  </label>
                  <button
                    type="button"
                    onClick={() => setPaymentModesOpen((prev) => !prev)}
                    className="w-full min-h-10 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 flex items-center justify-between gap-2 text-left focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {vendor.venuePaymentModes.length === 0 ? (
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
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  handleToggleVenuePaymentMode(mode);
                                }
                              }}
                              className="hover:text-rose-600 cursor-pointer"
                              aria-label={`Remove ${mode}`}
                            >
                              <X className="w-3 h-3" />
                            </span>
                          </span>
                        ))
                      )}
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                        paymentModesOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {paymentModesOpen && (
                    <div className="absolute z-20 mt-1.5 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 max-h-56 overflow-y-auto">
                      {VENUE_PAYMENT_MODES.map((mode) => {
                        const selected = vendor.venuePaymentModes.includes(mode);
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
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-[#0b66f5] dark:text-sky-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Bypass Acknowledgement Toggle */}
                <div className="flex items-center gap-3.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Bypass Acknowledgement
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={vendor.bypassAcknowledgement}
                    aria-label="Toggle Bypass Acknowledgement"
                    onClick={() =>
                      updateField('bypassAcknowledgement', !vendor.bypassAcknowledgement)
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

                {/* Compact Portal & Commission Defaults */}
                <div className="pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Portal Type
                    </label>
                    <select
                      value={vendor.portalType}
                      onChange={(e) =>
                        updateField('portalType', e.target.value as VendorPortalType)
                      }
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
                      Default Commission (%)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={vendor.commissionPercent}
                      onChange={(e) => updateField('commissionPercent', e.target.value)}
                      className={`${inputBaseClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer Bar */}
          <div className="px-5 sm:px-7 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (activeStep > 0) {
                  setErrors({});
                  setActiveStep(activeStep - 1);
                } else {
                  navigate('/accounts/vendors');
                }
              }}
              className="h-9 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {activeStep > 0 ? 'Back' : 'Cancel'}
            </button>

            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              {activeStep === 1 && !bankUnlocked
                ? 'Next'
                : activeStep < STEPS.length - 1
                ? 'Save & Continue'
                : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
