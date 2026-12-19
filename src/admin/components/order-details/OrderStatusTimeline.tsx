import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Clock, XCircle, Ban, FilePlus2, ChevronRight } from 'lucide-react';
import { normalizeBookingStatus, formatBookingStatusLabel } from '../../../shared/bookingWorkflow';

export interface TimelineAuditEntry {
  id: string;
  title: string;
  time: string;
  color: string;
  previousStatus?: string;
  newStatus?: string;
  reason?: string;
  actorName?: string;
  actorEmail?: string;
  actorRole?: string;
  policyApplied?: string;
  refundSummary?: string;
  emailSent?: boolean;
  emailRecipient?: string;
}

interface TimelineStep {
  id: 'created' | 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected';
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'terminal';
  timestamp: string;
  actor?: string;
  detail?: string;
  reason?: string;
  refundSummary?: string;
  tone: 'emerald' | 'amber' | 'sky' | 'red' | 'slate';
}

interface OrderStatusTimelineProps {
  status: string;
  createdAt?: string;
  bookingDate?: string;
  auditLogs: TimelineAuditEntry[];
}

const TONE_STYLES: Record<
  TimelineStep['tone'],
  { circleDone: string; circleCurrent: string; line: string; textCurrent: string; panelBorder: string }
> = {
  emerald: {
    circleDone: 'bg-emerald-600 text-white border-emerald-600',
    circleCurrent: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500 ring-4 ring-emerald-500/15',
    line: 'bg-emerald-500',
    textCurrent: 'text-emerald-700 dark:text-emerald-300',
    panelBorder: 'border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10',
  },
  amber: {
    circleDone: 'bg-amber-500 text-white border-amber-500',
    circleCurrent: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500 ring-4 ring-amber-500/15',
    line: 'bg-amber-400',
    textCurrent: 'text-amber-700 dark:text-amber-300',
    panelBorder: 'border-amber-200/80 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10',
  },
  sky: {
    circleDone: 'bg-sky-600 text-white border-sky-600',
    circleCurrent: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500 ring-4 ring-sky-500/15',
    line: 'bg-sky-500',
    textCurrent: 'text-sky-700 dark:text-sky-300',
    panelBorder: 'border-sky-200/80 dark:border-sky-500/30 bg-sky-50/50 dark:bg-sky-500/10',
  },
  red: {
    circleDone: 'bg-red-600 text-white border-red-600',
    circleCurrent: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-600 ring-4 ring-red-500/15',
    line: 'bg-red-500',
    textCurrent: 'text-red-700 dark:text-red-300',
    panelBorder: 'border-red-200/80 dark:border-red-500/30 bg-red-50/50 dark:bg-red-500/10',
  },
  slate: {
    circleDone: 'bg-slate-600 text-white border-slate-600',
    circleCurrent: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-500 ring-4 ring-slate-500/15',
    line: 'bg-slate-400',
    textCurrent: 'text-slate-700 dark:text-slate-200',
    panelBorder: 'border-slate-300/80 dark:border-slate-600/70 bg-slate-50 dark:bg-slate-800/50',
  },
};

export const OrderStatusTimeline: React.FC<OrderStatusTimelineProps> = ({
  status,
  createdAt,
  bookingDate,
  auditLogs,
}) => {
  const [selectedStepId, setSelectedStepId] = useState<TimelineStep['id'] | null>(null);
  const norm = normalizeBookingStatus(status);

  const steps = useMemo<TimelineStep[]>(() => {
    const findLog = (matchStatus: string) =>
      auditLogs.find((l) => normalizeBookingStatus(l.newStatus) === matchStatus && l.id !== 'initial-created');

    const createdLog = auditLogs.find((l) => l.id === 'initial-created');
    const confirmedLog = findLog('confirmed');
    const completedLog = findLog('completed');
    const cancelledLog = findLog('cancelled');
    const rejectedLog = findLog('rejected');

    const baseCreated: TimelineStep = {
      id: 'created',
      label: 'Created',
      state: 'done',
      timestamp: createdAt || createdLog?.time || 'Recorded',
      actor: 'System / Booking Portal',
      detail: 'Order ID and PNR generated and stored.',
      tone: 'emerald',
    };

    if (norm === 'cancelled') {
      return [
        baseCreated,
        {
          id: 'pending',
          label: 'Reviewed',
          state: 'done',
          timestamp: confirmedLog?.time || createdAt || 'Recorded',
          actor: confirmedLog?.actorName || 'Operations',
          detail: confirmedLog ? 'Booking was confirmed before cancellation.' : 'Booking reviewed prior to cancellation.',
          tone: 'amber',
        },
        {
          id: 'cancelled',
          label: 'Cancelled',
          state: 'terminal',
          timestamp: cancelledLog?.time || 'Latest update',
          actor: cancelledLog?.actorName || 'Operations',
          detail: cancelledLog?.policyApplied || 'Order cancelled and customer notified.',
          reason: cancelledLog?.reason,
          refundSummary: cancelledLog?.refundSummary,
          tone: 'red',
        },
      ];
    }

    if (norm === 'rejected') {
      return [
        baseCreated,
        {
          id: 'pending',
          label: 'Reviewed',
          state: 'done',
          timestamp: createdAt || 'Recorded',
          actor: rejectedLog?.actorName || 'Operations',
          detail: 'Booking reviewed by operations team.',
          tone: 'amber',
        },
        {
          id: 'rejected',
          label: 'Rejected',
          state: 'terminal',
          timestamp: rejectedLog?.time || 'Latest update',
          actor: rejectedLog?.actorName || 'Operations',
          detail: rejectedLog?.policyApplied || 'Booking could not be fulfilled and was rejected.',
          reason: rejectedLog?.reason,
          refundSummary: rejectedLog?.refundSummary,
          tone: 'slate',
        },
      ];
    }

    const order: Record<string, number> = {
      pending: 1,
      payment_due: 1,
      confirmed: 2,
      voucher_sent: 2,
      completed: 3,
    };
    const rank = order[norm] ?? 1;

    return [
      baseCreated,
      {
        id: 'pending',
        label: 'Pending Review',
        state: rank > 1 ? 'done' : 'current',
        timestamp: rank > 1 ? confirmedLog?.time || 'Completed' : 'Awaiting action',
        actor: rank > 1 ? confirmedLog?.actorName || 'Operations' : 'Assigned team',
        detail:
          rank > 1
            ? 'Operations verified availability and details.'
            : 'Pending vendor confirmation or operations approval.',
        tone: 'amber',
      },
      {
        id: 'confirmed',
        label: 'Confirmed',
        state: rank > 2 ? 'done' : rank === 2 ? 'current' : 'upcoming',
        timestamp:
          confirmedLog?.time || (rank >= 2 ? 'Confirmed' : 'Scheduled after review'),
        actor: confirmedLog?.actorName || (rank >= 2 ? 'Operations' : undefined),
        detail:
          rank >= 2
            ? confirmedLog?.reason || 'Tickets secured and ready for traveler presentation.'
            : 'Will unlock voucher dispatch and traveler access pass.',
        tone: 'emerald',
      },
      {
        id: 'completed',
        label: 'Completed',
        state: rank >= 3 ? 'current' : 'upcoming',
        timestamp:
          completedLog?.time || (rank >= 3 ? bookingDate || 'Completed' : bookingDate ? `Scheduled ${bookingDate}` : 'After travel date'),
        actor: completedLog?.actorName || (rank >= 3 ? 'System / Operations' : undefined),
        detail:
          rank >= 3
            ? 'Experience completed. Customer is now eligible to submit a verified review.'
            : 'Marked completed after the traveler completes the experience.',
        tone: 'sky',
      },
    ];
  }, [norm, createdAt, bookingDate, auditLogs]);

  const activeStep = steps.find((s) => s.id === selectedStepId) || null;

  return (
    <section
      aria-label="Order status timeline"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-4 sm:px-6 sm:py-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-white text-[13px]">
            Order Status Timeline
          </span>
          <span aria-hidden="true">·</span>
          <span>Click any step for details</span>
        </div>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
          Current: <strong className="text-slate-800 dark:text-slate-100">{formatBookingStatusLabel(norm)}</strong>
        </span>
      </div>

      {/* Horizontal stepper (scrolls neatly on narrow mobile) */}
      <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto pb-1">
        {steps.map((step, idx) => {
          const styles = TONE_STYLES[step.tone];
          const isSelected = selectedStepId === step.id;
          const isLast = idx === steps.length - 1;

          const circleClass =
            step.state === 'done'
              ? styles.circleDone
              : step.state === 'current' || step.state === 'terminal'
              ? styles.circleCurrent
              : 'bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700';

          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                onClick={() => setSelectedStepId((prev) => (prev === step.id ? null : step.id))}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer shrink-0 min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0b66f5] ${
                  isSelected
                    ? 'bg-slate-100 dark:bg-slate-800/80'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${circleClass}`}
                >
                  {step.state === 'done' ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  ) : step.id === 'cancelled' ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : step.id === 'rejected' ? (
                    <Ban className="w-3.5 h-3.5" />
                  ) : step.id === 'created' ? (
                    <FilePlus2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold whitespace-nowrap ${
                      step.state === 'current' || step.state === 'terminal'
                        ? styles.textCurrent
                        : step.state === 'done'
                        ? 'text-slate-800 dark:text-slate-100'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {step.timestamp}
                  </p>
                </div>
              </button>

              {!isLast && (
                <div className="flex-1 min-w-[20px] flex items-center px-1" aria-hidden="true">
                  <div
                    className={`h-[2px] w-full rounded-full ${
                      step.state === 'done'
                        ? styles.line
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                  <ChevronRight className="w-3.5 h-3.5 -ml-1.5 text-slate-300 dark:text-slate-600 shrink-0 hidden sm:block" />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Expandable detail drawer for selected step */}
      <AnimatePresence initial={false}>
        {activeStep && (
          <motion.div
            key={activeStep.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div
              className={`mt-4 pt-3.5 pb-3.5 px-4 rounded-lg border text-xs space-y-1.5 ${TONE_STYLES[activeStep.tone].panelBorder}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {activeStep.label}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeStep.timestamp}
                  {activeStep.actor ? ` · ${activeStep.actor}` : ''}
                </span>
              </div>
              {activeStep.detail && (
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeStep.detail}
                </p>
              )}
              {activeStep.reason && (
                <p className="text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">Reason:</span> {activeStep.reason}
                </p>
              )}
              {activeStep.refundSummary && (
                <p className="text-slate-700 dark:text-slate-200 tabular-nums">
                  <span className="font-semibold">Refund:</span> {activeStep.refundSummary}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
