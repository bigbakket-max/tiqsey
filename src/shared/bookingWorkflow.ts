/**
 * Shared Booking Status & Action Permission Rules (Frontend + Backend Single Source of Truth)
 *
 * Enforces strict Tiqsey Admin Panel workflow rules:
 * 1. Confirmation Pending (`pending`): Allow Confirm or Reject (reason required + customer email). No Cancel.
 * 2. Confirmed (`confirmed`): Allow Cancel (reason required + policy refund). No Reject, No Confirm.
 * 3. Completed (`completed`): Allow Cancel only when permitted by business policy (reason required + audit log). No Reject, No Confirm.
 * 4. All Other Statuses (`rejected`, `voucher_sent`, `refund_processing`, `refunded`, `cancelled`, etc.):
 *    No Confirm, Reject, or Cancel actions permitted.
 */

export type CanonicalBookingStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'rejected'
  | 'voucher_sent'
  | 'refund_processing'
  | 'refunded'
  | 'payment_due'
  | 'partial_paid'
  | 'cart_abandoned';

export type BookingWorkflowAction = 'confirm' | 'reject' | 'cancel';

export interface BookingPolicyContext {
  status?: string | null;
  bookingDate?: string | null;
  totalPrice?: number | null;
  collectedAmount?: number | null;
  paymentPrice?: number | null;
  paymentCurrency?: string | null;
  cancellationPolicy?: string | null;
  allowCompletedCancellation?: boolean | null;
}

export interface CancellationPolicyEvaluation {
  eligible: boolean;
  policyName: string;
  policyDescription: string;
  refundPercentage: number;
  refundableAmount: number;
  paidAmount: number;
  currency: string;
  blockedReason?: string;
}

export interface BookingActionPermissions {
  normalizedStatus: CanonicalBookingStatus;
  statusLabel: string;
  canConfirm: boolean;
  canReject: boolean;
  canCancel: boolean;
  showConfirmButton: boolean;
  showRejectAction: boolean;
  showCancelAction: boolean;
  showCancelDisabledHint: boolean;
  cancelBlockedReason?: string;
  rejectBlockedReason?: string;
  confirmBlockedReason?: string;
  cancellationPolicy: CancellationPolicyEvaluation;
}

export interface TransitionValidationInput {
  currentStatus: string | null | undefined;
  targetStatus: string | null | undefined;
  reason?: string | null;
  booking?: BookingPolicyContext;
}

export interface TransitionValidationResult {
  valid: boolean;
  previousStatus: CanonicalBookingStatus;
  nextStatus: CanonicalBookingStatus;
  action?: BookingWorkflowAction;
  error?: string;
  httpStatus?: number;
  code?:
    | 'INVALID_STATUS'
    | 'DUPLICATE_TRANSITION'
    | 'INVALID_TRANSITION'
    | 'REASON_REQUIRED'
    | 'POLICY_BLOCKED';
  cancellationPolicy?: CancellationPolicyEvaluation;
}

const RESTRICTED_TERMINAL_STATUSES = new Set<CanonicalBookingStatus>([
  'rejected',
  'cancelled',
  'voucher_sent',
  'refund_processing',
  'refunded',
  'payment_due',
  'partial_paid',
  'cart_abandoned',
]);

export function normalizeBookingStatus(raw?: string | null): CanonicalBookingStatus {
  const cleaned = String(raw || 'pending')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  switch (cleaned) {
    case 'pending':
    case 'confirmation_pending':
    case 'pending_confirmation':
    case 'awaiting_confirmation':
      return 'pending';
    case 'confirmed':
      return 'confirmed';
    case 'completed':
    case 'complete':
      return 'completed';
    case 'cancelled':
    case 'canceled':
      return 'cancelled';
    case 'rejected':
    case 'declined':
      return 'rejected';
    case 'voucher_sent':
    case 'vouchers_sent':
      return 'voucher_sent';
    case 'refund_processing':
    case 'refund_pending':
    case 'processing_refund':
      return 'refund_processing';
    case 'refunded':
      return 'refunded';
    case 'payment_due':
      return 'payment_due';
    case 'partial_paid':
    case 'partially_paid':
      return 'partial_paid';
    case 'cart_abandoned':
    case 'abandoned':
      return 'cart_abandoned';
    default:
      return 'pending';
  }
}

export function formatBookingStatusLabel(status?: string | null): string {
  const norm = normalizeBookingStatus(status);
  switch (norm) {
    case 'pending':
      return 'Confirmation Pending';
    case 'confirmed':
      return 'Confirmed';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'rejected':
      return 'Rejected';
    case 'voucher_sent':
      return 'Voucher Sent';
    case 'refund_processing':
      return 'Refund Processing';
    case 'refunded':
      return 'Refunded';
    case 'payment_due':
      return 'Payment Due';
    case 'partial_paid':
      return 'Partial Paid';
    case 'cart_abandoned':
      return 'Cart Abandoned';
    default:
      return String(status || 'Pending');
  }
}

function parseTravelDateMs(bookingDate?: string | null): number | null {
  if (!bookingDate) return null;
  const trimmed = String(bookingDate).trim();
  if (!trimmed) return null;

  // Handle ISO YYYY-MM-DD cleanly in UTC noon to avoid timezone date shifts
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    return Date.UTC(y, m, d, 12, 0, 0);
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Evaluates applicable cancellation eligibility & refund policy for Confirmed and Completed bookings.
 */
export function evaluateCancellationPolicy(
  booking?: BookingPolicyContext,
  nowMs: number = Date.now()
): CancellationPolicyEvaluation {
  const status = normalizeBookingStatus(booking?.status);
  const currency = booking?.paymentCurrency || 'USD';
  const totalAmount =
    typeof booking?.paymentPrice === 'number' && booking.paymentPrice > 0
      ? booking.paymentPrice
      : Number(booking?.totalPrice || 0);
  const paidAmount =
    typeof booking?.collectedAmount === 'number' && booking.collectedAmount > 0
      ? booking?.paymentPrice && booking?.totalPrice && booking.totalPrice > 0
        ? Number(((booking.collectedAmount / booking.totalPrice) * totalAmount).toFixed(2))
        : Number(booking.collectedAmount.toFixed(2))
      : Number(totalAmount.toFixed(2));

  const travelMs = parseTravelDateMs(booking?.bookingDate);
  const hoursUntilTravel = travelMs !== null ? (travelMs - nowMs) / (1000 * 60 * 60) : null;
  const policyText = String(booking?.cancellationPolicy || '').toLowerCase();
  const isExplicitNonRefundable = policyText.includes('non-refundable') || policyText.includes('non refundable');

  if (status === 'pending') {
    return {
      eligible: false,
      policyName: 'Confirmation Pending Restriction',
      policyDescription: 'Confirmation pending bookings must be Confirmed or Rejected; cancellation is disabled.',
      refundPercentage: 0,
      refundableAmount: 0,
      paidAmount,
      currency,
      blockedReason: 'not for confirmation pending bookings',
    };
  }

  if (status === 'confirmed') {
    if (isExplicitNonRefundable) {
      return {
        eligible: true,
        policyName: 'Non-Refundable Ticket Policy',
        policyDescription: 'Booking can be cancelled, but tickets are marked non-refundable under supplier terms.',
        refundPercentage: 0,
        refundableAmount: 0,
        paidAmount,
        currency,
      };
    }

    if (hoursUntilTravel === null || hoursUntilTravel >= 24) {
      return {
        eligible: true,
        policyName: 'Free Cancellation Policy (24h+ Before Travel)',
        policyDescription: 'Cancelled at least 24 hours before travel date — eligible for 100% full refund.',
        refundPercentage: 100,
        refundableAmount: paidAmount,
        paidAmount,
        currency,
      };
    }

    if (hoursUntilTravel >= 0) {
      const half = Number((paidAmount * 0.5).toFixed(2));
      return {
        eligible: true,
        policyName: 'Late Cancellation Policy (< 24h Before Travel)',
        policyDescription: 'Cancelled within 24 hours of travel — eligible for 50% partial refund.',
        refundPercentage: 50,
        refundableAmount: half,
        paidAmount,
        currency,
      };
    }

    return {
      eligible: true,
      policyName: 'Past Travel Date Policy',
      policyDescription: 'Travel date has passed — 0% automatic refund under standard cancellation terms.',
      refundPercentage: 0,
      refundableAmount: 0,
      paidAmount,
      currency,
    };
  }

  if (status === 'completed') {
    if (booking?.allowCompletedCancellation === false || isExplicitNonRefundable) {
      return {
        eligible: false,
        policyName: 'Post-Completion Policy Lock',
        policyDescription: 'Cancellation of this completed booking is not permitted under the ticket policy.',
        refundPercentage: 0,
        refundableAmount: 0,
        paidAmount,
        currency,
        blockedReason: 'Cancellation not permitted by business policy for this completed booking.',
      };
    }

    // Business policy window: completed bookings may only be cancelled within 14 days of travel date
    // (or when travel date is upcoming/unknown or explicitly marked permitted) for verified service exceptions.
    const daysSinceTravel = travelMs !== null ? (nowMs - travelMs) / (1000 * 60 * 60 * 24) : 0;
    const withinPolicyWindow = booking?.allowCompletedCancellation === true || daysSinceTravel <= 14;

    if (!withinPolicyWindow) {
      return {
        eligible: false,
        policyName: 'Post-Completion Window Expired',
        policyDescription: 'Completed bookings can only be cancelled within 14 days of the travel date.',
        refundPercentage: 0,
        refundableAmount: 0,
        paidAmount,
        currency,
        blockedReason: 'Post-completion cancellation window (14 days) has expired under business policy.',
      };
    }

    return {
      eligible: true,
      policyName: 'Post-Completion Exception Policy',
      policyDescription:
        'Permitted within the 14-day post-completion policy window for verified service issues or goodwill adjustments.',
      refundPercentage: 100,
      refundableAmount: paidAmount,
      paidAmount,
      currency,
    };
  }

  return {
    eligible: false,
    policyName: 'Status Locked',
    policyDescription: `Bookings in "${formatBookingStatusLabel(status)}" status cannot be cancelled.`,
    refundPercentage: 0,
    refundableAmount: 0,
    paidAmount,
    currency,
    blockedReason: `Cancellation is not allowed for ${formatBookingStatusLabel(status)} bookings.`,
  };
}

/**
 * Computes exact UI & API permissions for a booking based on its current status and business policy.
 */
export function getBookingPermissions(
  booking?: BookingPolicyContext,
  nowMs: number = Date.now()
): BookingActionPermissions {
  const normalizedStatus = normalizeBookingStatus(booking?.status);
  const statusLabel = formatBookingStatusLabel(normalizedStatus);
  const cancellationPolicy = evaluateCancellationPolicy(booking, nowMs);

  // 1. Confirmation Pending: Confirm or Reject only. No Cancel.
  if (normalizedStatus === 'pending') {
    return {
      normalizedStatus,
      statusLabel,
      canConfirm: true,
      canReject: true,
      canCancel: false,
      showConfirmButton: true,
      showRejectAction: true,
      showCancelAction: false,
      showCancelDisabledHint: true,
      cancelBlockedReason: 'not for confirmation pending bookings',
      cancellationPolicy,
    };
  }

  // 2. Confirmed: Cancel only (reason + policy refund). No Confirm, No Reject.
  if (normalizedStatus === 'confirmed') {
    return {
      normalizedStatus,
      statusLabel,
      canConfirm: false,
      canReject: false,
      canCancel: true,
      showConfirmButton: false,
      showRejectAction: false,
      showCancelAction: true,
      showCancelDisabledHint: false,
      confirmBlockedReason: 'Booking is already confirmed.',
      rejectBlockedReason: 'Confirmed bookings cannot be rejected.',
      cancellationPolicy,
    };
  }

  // 3. Completed: Cancel only when permitted by business policy. No Confirm, No Reject.
  if (normalizedStatus === 'completed') {
    return {
      normalizedStatus,
      statusLabel,
      canConfirm: false,
      canReject: false,
      canCancel: cancellationPolicy.eligible,
      showConfirmButton: false,
      showRejectAction: false,
      showCancelAction: cancellationPolicy.eligible,
      showCancelDisabledHint: false,
      confirmBlockedReason: 'Completed bookings cannot be confirmed again.',
      rejectBlockedReason: 'Completed bookings cannot be rejected.',
      cancelBlockedReason: cancellationPolicy.eligible ? undefined : cancellationPolicy.blockedReason,
      cancellationPolicy,
    };
  }

  // 4. All Other Statuses (Rejected, Voucher Sent, Refund Processing, Refunded, Cancelled, etc.):
  // Do NOT display Confirm, Reject, or Cancel actions.
  return {
    normalizedStatus,
    statusLabel,
    canConfirm: false,
    canReject: false,
    canCancel: false,
    showConfirmButton: false,
    showRejectAction: false,
    showCancelAction: false,
    showCancelDisabledHint: false,
    confirmBlockedReason: `Confirm is not permitted for ${statusLabel} bookings.`,
    rejectBlockedReason: `Reject is not permitted for ${statusLabel} bookings.`,
    cancelBlockedReason: `Cancel is not permitted for ${statusLabel} bookings.`,
    cancellationPolicy,
  };
}

/**
 * Authoritative status transition validator used by both Backend APIs and Frontend UI.
 */
export function validateBookingStatusTransition(
  input: TransitionValidationInput,
  nowMs: number = Date.now()
): TransitionValidationResult {
  const previousStatus = normalizeBookingStatus(input.currentStatus);
  const rawTarget = String(input.targetStatus || '').trim();
  if (!rawTarget) {
    return {
      valid: false,
      previousStatus,
      nextStatus: previousStatus,
      httpStatus: 400,
      code: 'INVALID_STATUS',
      error: 'Target booking status is required.',
    };
  }

  const nextStatus = normalizeBookingStatus(rawTarget);
  const trimmedReason = String(input.reason || '').trim();

  // Never allow duplicate transitions
  if (previousStatus === nextStatus) {
    return {
      valid: false,
      previousStatus,
      nextStatus,
      httpStatus: 409,
      code: 'DUPLICATE_TRANSITION',
      error: `Booking is already in "${formatBookingStatusLabel(previousStatus)}" status. Duplicate transitions are not allowed.`,
    };
  }

  const permissions = getBookingPermissions(
    { ...(input.booking || {}), status: previousStatus },
    nowMs
  );

  // Rule 4: Terminal / restricted statuses cannot be confirmed, rejected, or cancelled
  if (RESTRICTED_TERMINAL_STATUSES.has(previousStatus)) {
    return {
      valid: false,
      previousStatus,
      nextStatus,
      httpStatus: 403,
      code: 'INVALID_TRANSITION',
      error: `Status changes from "${formatBookingStatusLabel(previousStatus)}" to "${formatBookingStatusLabel(nextStatus)}" are not permitted.`,
    };
  }

  // Transition -> Confirmed
  if (nextStatus === 'confirmed') {
    if (!permissions.canConfirm) {
      return {
        valid: false,
        previousStatus,
        nextStatus,
        action: 'confirm',
        httpStatus: 403,
        code: 'INVALID_TRANSITION',
        error:
          permissions.confirmBlockedReason ||
          `Cannot confirm a booking in "${formatBookingStatusLabel(previousStatus)}" status.`,
      };
    }
    return {
      valid: true,
      previousStatus,
      nextStatus,
      action: 'confirm',
    };
  }

  // Transition -> Rejected
  if (nextStatus === 'rejected') {
    if (!permissions.canReject) {
      return {
        valid: false,
        previousStatus,
        nextStatus,
        action: 'reject',
        httpStatus: 403,
        code: 'INVALID_TRANSITION',
        error:
          permissions.rejectBlockedReason ||
          `Cannot reject a booking in "${formatBookingStatusLabel(previousStatus)}" status.`,
      };
    }
    if (!trimmedReason) {
      return {
        valid: false,
        previousStatus,
        nextStatus,
        action: 'reject',
        httpStatus: 400,
        code: 'REASON_REQUIRED',
        error: 'A rejection reason is required when rejecting a booking.',
      };
    }
    return {
      valid: true,
      previousStatus,
      nextStatus,
      action: 'reject',
    };
  }

  // Transition -> Cancelled
  if (nextStatus === 'cancelled') {
    if (!permissions.canCancel) {
      return {
        valid: false,
        previousStatus,
        nextStatus,
        action: 'cancel',
        httpStatus: 403,
        code: previousStatus === 'completed' ? 'POLICY_BLOCKED' : 'INVALID_TRANSITION',
        error:
          permissions.cancelBlockedReason ||
          `Cannot cancel a booking in "${formatBookingStatusLabel(previousStatus)}" status.`,
        cancellationPolicy: permissions.cancellationPolicy,
      };
    }
    if (!trimmedReason) {
      return {
        valid: false,
        previousStatus,
        nextStatus,
        action: 'cancel',
        httpStatus: 400,
        code: 'REASON_REQUIRED',
        error: 'A cancellation reason is required when cancelling a booking.',
        cancellationPolicy: permissions.cancellationPolicy,
      };
    }
    return {
      valid: true,
      previousStatus,
      nextStatus,
      action: 'cancel',
      cancellationPolicy: permissions.cancellationPolicy,
    };
  }

  // Any other status transition (e.g., pending -> completed directly, etc.) is rejected unless explicitly valid
  return {
    valid: false,
    previousStatus,
    nextStatus,
    httpStatus: 403,
    code: 'INVALID_TRANSITION',
    error: `Transition from "${formatBookingStatusLabel(previousStatus)}" to "${formatBookingStatusLabel(nextStatus)}" is not allowed.`,
  };
}
