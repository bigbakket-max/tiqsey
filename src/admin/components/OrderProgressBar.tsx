import React from 'react';
import { Check, X } from 'lucide-react';
import { normalizeBookingStatus } from '../../shared/bookingWorkflow';

interface OrderProgressBarProps {
  status: string;
  createdAt?: string;
  bookingDate?: string;
  currency?: string;
  totalAmount?: number;
  collectedAmount?: number;
  vendorName?: string;
  hasVouchers?: boolean;
  actions?: React.ReactNode;
}

type StepState = 'done' | 'done_completed' | 'progress' | 'pending' | 'rejected' | 'cancelled' | 'inactive';

interface ProgressStep {
  key: string;
  number: number;
  label: string;
  sublabel: string;
  state: StepState;
  progressPct?: number;
  sublabelClass?: string;
}

function formatShortDate(raw?: string): string {
  const value = String(raw || '').trim();
  if (!value) return 'Scheduled';

  // Strip trailing time like "25 Jul 2026 02:45 PM"
  const humanWithTime = value.replace(/\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?$/i, '').trim();
  const isoMatch = humanWithTime.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const date = new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12));
    if (!isNaN(date.getTime())) {
      return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    }
  }

  return humanWithTime;
}

function formatMoney(currency: string, amount: number): string {
  const safeCurrency = (currency || 'USD').toUpperCase();
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return `${safeCurrency} ${safeAmount.toFixed(2)}`;
}

const StepNode: React.FC<{ step: ProgressStep }> = ({ step }) => {
  if (step.state === 'done') {
    return (
      <span
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-emerald-600 dark:bg-emerald-500 text-white inline-flex items-center justify-center shrink-0"
      >
        <Check className="w-4 h-4 stroke-[2.75]" />
      </span>
    );
  }

  if (step.state === 'done_completed') {
    return (
      <span
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-sky-500 text-white inline-flex items-center justify-center shrink-0"
      >
        <Check className="w-4 h-4 stroke-[2.75]" />
      </span>
    );
  }

  if (step.state === 'rejected') {
    return (
      <span
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-orange-50 dark:bg-orange-500/15 border-2 border-orange-500 text-orange-600 dark:text-orange-400 inline-flex items-center justify-center shrink-0"
      >
        <X className="w-4 h-4 stroke-[2.5]" />
      </span>
    );
  }

  if (step.state === 'cancelled') {
    return (
      <span
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-red-50 dark:bg-red-500/15 border-2 border-red-600 text-red-600 dark:text-red-400 inline-flex items-center justify-center shrink-0"
      >
        <X className="w-4 h-4 stroke-[2.5]" />
      </span>
    );
  }

  if (step.state === 'progress') {
    const pct = Math.max(0, Math.min(100, Math.round(step.progressPct ?? 0)));
    const radius = 15;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;

    return (
      <span
        aria-hidden="true"
        className="relative w-8 h-8 inline-flex items-center justify-center shrink-0"
      >
        <svg className="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            className="text-amber-200 dark:text-amber-500/25"
          />
          {pct > 0 && (
            <circle
              cx="18"
              cy="18"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="text-amber-500 transition-all duration-300"
            />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
          {pct}%
        </span>
      </span>
    );
  }

  if (step.state === 'inactive') {
    return (
      <span
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-slate-50 dark:bg-slate-800/60 border-2 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 inline-flex items-center justify-center text-xs font-bold font-mono tabular-nums shrink-0"
      >
        {step.number}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 border-2 border-amber-500/85 dark:border-amber-400/75 text-amber-700 dark:text-amber-300 inline-flex items-center justify-center text-xs font-bold font-mono tabular-nums shrink-0"
    >
      {step.number}
    </span>
  );
};

export const OrderProgressBar: React.FC<OrderProgressBarProps> = ({
  status,
  createdAt,
  bookingDate,
  currency = 'USD',
  totalAmount = 0,
  collectedAmount,
  vendorName,
  hasVouchers = false,
  actions,
}) => {
  const normStatus = normalizeBookingStatus(status);
  const rawLower = String(status || '').toLowerCase().trim();
  const isCancelled = normStatus === 'cancelled';
  const isRejected = normStatus === 'rejected';
  const isRefunded = normStatus === 'refunded';
  const isCompleted = normStatus === 'completed';
  const isVoucherSent = normStatus === 'voucher_sent' || isCompleted || hasVouchers;
  const isPaymentDue = normStatus === 'payment_due' || rawLower === 'partial_paid';
  const isVoided = isCancelled || isRejected || isRefunded;

  const safeTotal = Number.isFinite(totalAmount) ? Math.max(0, totalAmount) : 0;
  const effectiveCollected = isPaymentDue
    ? Math.max(0, Math.min(safeTotal, Number(collectedAmount || 0)))
    : isVoided
    ? 0
    : safeTotal;

  const paidPct = safeTotal > 0 ? Math.min(100, Math.round((effectiveCollected / safeTotal) * 100)) : 100;
  const pendingBalance = Math.max(0, safeTotal - effectiveCollected);

  const bookedDateLabel = formatShortDate(createdAt || bookingDate);
  const travelDateLabel = formatShortDate(bookingDate);
  const hasVendor = Boolean(vendorName && vendorName.trim());

  const paymentStep: ProgressStep = isRejected
    ? {
        key: 'payment',
        number: 2,
        label: 'Payment',
        sublabel: 'Booking rejected',
        state: 'rejected',
        sublabelClass: 'text-orange-600 dark:text-orange-400 font-medium',
      }
    : isCancelled
    ? {
        key: 'payment',
        number: 2,
        label: 'Payment',
        sublabel: 'Booking cancelled',
        state: 'cancelled',
        sublabelClass: 'text-red-600 dark:text-red-400 font-medium',
      }
    : isRefunded
    ? {
        key: 'payment',
        number: 2,
        label: 'Payment',
        sublabel: 'Amount refunded',
        state: 'inactive',
        sublabelClass: 'text-purple-600 dark:text-purple-400 font-medium',
      }
    : paidPct >= 100
    ? {
        key: 'payment',
        number: 2,
        label: 'Payment',
        sublabel: `100% paid · ${formatMoney(currency, safeTotal)}`,
        state: 'done',
      }
    : {
        key: 'payment',
        number: 2,
        label: 'Payment',
        sublabel: `${paidPct}% paid · ${formatMoney(currency, pendingBalance)} pending`,
        state: 'progress',
        progressPct: paidPct,
      };

  const steps: ProgressStep[] = [
    {
      key: 'booked',
      number: 1,
      label: 'Booked',
      sublabel: bookedDateLabel,
      state: 'done',
    },
    paymentStep,
    {
      key: 'vendor',
      number: 3,
      label: 'Vendor',
      sublabel: hasVendor
        ? `${vendorName!.trim()}`
        : isVoided
        ? 'Not assigned'
        : 'Pending assignment',
      state: hasVendor ? 'done' : isVoided ? 'inactive' : 'pending',
    },
    {
      key: 'vouchers',
      number: 4,
      label: 'Vouchers',
      sublabel: isCompleted
        ? 'Issued & used'
        : isVoucherSent
        ? 'Voucher sent'
        : isVoided
        ? 'Stopped'
        : 'Pending',
      state: isVoucherSent ? 'done' : isVoided ? 'inactive' : 'pending',
    },
    {
      key: 'travel',
      number: 5,
      label: 'Travel',
      sublabel: isCompleted
        ? `Completed · ${travelDateLabel}`
        : isRejected
        ? 'Rejected'
        : isCancelled
        ? 'Cancelled'
        : travelDateLabel,
      state: isCompleted
        ? 'done_completed'
        : isVoided
        ? 'inactive'
        : 'pending',
      sublabelClass: isCompleted
        ? 'text-sky-700 dark:text-sky-400 font-medium'
        : undefined,
    },
  ];

  const isConnectorDone = (leftStep: ProgressStep) =>
    leftStep.state === 'done' || leftStep.state === 'done_completed';

  return (
    <section
      aria-label="Order progress"
      className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl px-5 sm:px-7 py-5"
    >
      <div className={actions ? 'flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6' : ''}>
        <div className="flex-1 min-w-0">
          {/* Desktop Horizontal Stepper (>= md) */}
          <ol className="hidden md:flex items-start w-full">
            {steps.map((step, index) => {
              const isLast = index === steps.length - 1;
              const connectorGreen = isConnectorDone(step);

              return (
                <li
                  key={step.key}
                  className={`flex flex-col min-w-0 ${isLast ? 'shrink-0' : 'flex-1'}`}
                >
                  <div className="flex items-center">
                    <StepNode step={step} />
                    {!isLast && (
                      <div
                        aria-hidden="true"
                        className={`flex-1 h-[2px] mx-3 rounded-full transition-colors duration-200 ${
                          connectorGreen
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-slate-200 dark:bg-slate-700/80'
                        }`}
                      />
                    )}
                  </div>
                  <div className={`mt-2.5 min-w-0 ${isLast ? 'text-right md:text-left' : 'pr-4'}`}>
                    <p
                      className={`text-[13px] font-bold leading-snug ${
                        step.state === 'inactive'
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p
                      className={`text-xs leading-snug mt-0.5 truncate tabular-nums ${
                        step.sublabelClass ||
                        (step.state === 'inactive'
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-500 dark:text-slate-400')
                      }`}
                      title={step.sublabel}
                    >
                      {step.sublabel}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Mobile Vertical Stepper (< md) */}
          <ol className="md:hidden space-y-0">
            {steps.map((step, index) => {
              const isLast = index === steps.length - 1;
              const connectorGreen = isConnectorDone(step);

              return (
                <li key={step.key} className="flex items-stretch gap-3.5">
                  <div className="flex flex-col items-center shrink-0">
                    <StepNode step={step} />
                    {!isLast && (
                      <div
                        aria-hidden="true"
                        className={`w-[2px] flex-1 min-h-[18px] my-1 rounded-full ${
                          connectorGreen
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-slate-200 dark:bg-slate-700/80'
                        }`}
                      />
                    )}
                  </div>
                  <div className={`min-w-0 pt-1 ${isLast ? 'pb-0' : 'pb-4'}`}>
                    <p
                      className={`text-[13px] font-bold leading-snug ${
                        step.state === 'inactive'
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p
                      className={`text-xs leading-snug mt-0.5 tabular-nums ${
                        step.sublabelClass ||
                        (step.state === 'inactive'
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-500 dark:text-slate-400')
                      }`}
                    >
                      {step.sublabel}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {actions && (
          <div className="pt-4 border-t lg:pt-0 lg:border-t-0 lg:pl-6 lg:border-l border-slate-100 dark:border-slate-800 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
};
