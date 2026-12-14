import type Database from 'better-sqlite3';
import type { ApiIntegrationsRuntimeService } from './apiIntegrations';
import {
  sendTransactionalEmail,
  MANDATORY_FROM_HEADER,
  type TransactionalEmailTemplateType,
} from './emailService';

export type BookingEmailTemplateType =
  | 'booking_confirmed'
  | 'booking_rejected'
  | 'booking_cancelled'
  | 'voucher_delivery'
  | 'payment_notification'
  | 'refund_notification';

export interface BookingEmailPayload {
  bookingId: string;
  orderNumber: string;
  pnrNumber: string;
  customerName: string;
  customerEmail: string;
  attractionName: string;
  bookingDate: string;
  timeslot?: string;
  templateType: BookingEmailTemplateType;
  reason?: string;
  comment?: string;
  refundAmount?: number;
  refundCurrency?: string;
  refundMethodLabel?: string;
  refundId?: string;
  paidAmount?: number;
  paidCurrency?: string;
  paymentMethod?: string;
  policyName?: string;
  attachedVouchers?: string[];
}

export interface BookingEmailRecord {
  id: string;
  bookingId: string;
  recipientEmail: string;
  recipientName: string;
  templateType: BookingEmailTemplateType;
  fromHeader: string;
  resendEmailId: string;
  subject: string;
  bodyText: string;
  deliveryStatus: 'sent' | 'failed' | 'unconfigured';
  providerInfo: string;
  errorMessage: string;
  createdAt: string;
}

function buildBookingEmailContent(payload: BookingEmailPayload): { subject: string; bodyText: string } {
  const greeting = `Hi ${payload.customerName || 'Traveler'},`;
  const refCode = payload.pnrNumber || payload.orderNumber || payload.bookingId;
  const refLine = `Booking PNR: ${refCode}\nActivity: ${payload.attractionName || 'Your Booking'}\nTravel Date: ${payload.bookingDate || 'Scheduled'}${
    payload.timeslot ? `\nTime Slot: ${payload.timeslot}` : ''
  }`;

  switch (payload.templateType) {
    case 'booking_confirmed': {
      const voucherLine =
        payload.attachedVouchers && payload.attachedVouchers.length > 0
          ? `Attached Vouchers: ${payload.attachedVouchers.join(', ')}`
          : '';
      return {
        subject: `Booking Confirmed — ${payload.attractionName} (${refCode})`,
        bodyText: [
          greeting,
          'Great news! Your booking has been confirmed by our operations team.',
          refLine,
          voucherLine,
          'If you have any questions before your visit, reply directly to support@tiqsey.com.',
          'Warm regards,\nTiqsey Support',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }

    case 'booking_rejected': {
      const refundLine =
        typeof payload.refundAmount === 'number' && payload.refundAmount > 0
          ? `Refund Details: ${payload.refundCurrency || 'USD'} ${payload.refundAmount} via ${payload.refundMethodLabel || 'Original Payment Method'}.`
          : 'No payment will be retained for this booking.';
      return {
        subject: `Booking Update: Unable to Confirm ${payload.attractionName} (${refCode})`,
        bodyText: [
          greeting,
          'We regret to inform you that your booking request could not be confirmed and has been rejected.',
          refLine,
          `Rejection Reason: ${payload.reason || 'Booking could not be fulfilled'}${
            payload.comment ? `\nAdditional Notes: ${payload.comment}` : ''
          }`,
          refundLine,
          'Reply to support@tiqsey.com if you would like help choosing an alternative date or activity.',
          'Warm regards,\nTiqsey Support',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }

    case 'booking_cancelled': {
      const refundLine =
        typeof payload.refundAmount === 'number' && payload.refundAmount > 0
          ? `Applicable Refund: ${payload.refundCurrency || 'USD'} ${payload.refundAmount} (${payload.refundMethodLabel || 'Original Payment Method'}).`
          : 'Applicable Refund: Non-refundable under the applicable cancellation policy.';
      return {
        subject: `Booking Cancelled — ${payload.attractionName} (${refCode})`,
        bodyText: [
          greeting,
          'Your booking has been cancelled as recorded by our operations team.',
          refLine,
          `Cancellation Reason: ${payload.reason || 'Cancelled per request'}${
            payload.policyName ? `\nPolicy Applied: ${payload.policyName}` : ''
          }${payload.comment ? `\nNotes: ${payload.comment}` : ''}`,
          refundLine,
          'If you have questions about your refund timeline, contact support@tiqsey.com.',
          'Warm regards,\nTiqsey Support',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }

    case 'voucher_delivery': {
      const voucherFiles =
        payload.attachedVouchers && payload.attachedVouchers.length > 0
          ? `Ticket Voucher(s): ${payload.attachedVouchers.join(', ')}`
          : 'Your digital ticket voucher is ready for entry. Present your PNR at the venue entrance.';
      return {
        subject: `Your Ticket Voucher — ${payload.attractionName} (${refCode})`,
        bodyText: [
          greeting,
          'Your digital voucher for your upcoming Tiqsey experience is ready.',
          refLine,
          voucherFiles,
          'Please arrive 15 minutes prior to your scheduled time slot with a valid photo ID.',
          'Warm regards,\nTiqsey Support',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }

    case 'payment_notification': {
      const amountLine =
        typeof payload.paidAmount === 'number' && payload.paidAmount > 0
          ? `Amount Paid: ${payload.paidCurrency || 'EUR'} ${payload.paidAmount.toFixed(2)}${
              payload.paymentMethod ? ` via ${payload.paymentMethod}` : ''
            }`
          : 'Your payment has been received.';
      return {
        subject: `Payment Received — ${payload.attractionName} (${refCode})`,
        bodyText: [
          greeting,
          'Thank you! We have received your payment for your Tiqsey booking.',
          refLine,
          amountLine,
          'You will receive your final confirmation and ticket voucher shortly. For assistance, email support@tiqsey.com.',
          'Warm regards,\nTiqsey Support',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }

    case 'refund_notification': {
      const refundAmt =
        typeof payload.refundAmount === 'number' && payload.refundAmount > 0
          ? `${payload.refundCurrency || 'EUR'} ${payload.refundAmount.toFixed(2)}`
          : 'the applicable refund amount';
      return {
        subject: `Refund Processed — ${payload.attractionName} (${refCode})`,
        bodyText: [
          greeting,
          `We have processed a refund of ${refundAmt} for your Tiqsey booking.`,
          refLine,
          `${payload.refundId ? `Refund Reference: ${payload.refundId}\n` : ''}${
            payload.reason ? `Reason: ${payload.reason}` : ''
          }`.trim(),
          'Depending on your payment provider, funds typically appear within 5–10 business days.',
          'Warm regards,\nTiqsey Support',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }
  }
}

/**
 * Sends a booking-related transactional email via the centralized Resend service
 * (strictly using Tiqsey Support <support@tiqsey.com>) and mirrors it into booking_email_notifications.
 */
export async function dispatchBookingCustomerEmail(
  db: Database.Database,
  payload: BookingEmailPayload,
  apiIntegrationsRuntime?: ApiIntegrationsRuntimeService | null
): Promise<BookingEmailRecord | null> {
  const recipientEmail = String(payload.customerEmail || '').trim();
  if (!recipientEmail || !recipientEmail.includes('@')) {
    return null;
  }

  const { subject, bodyText } = buildBookingEmailContent(payload);
  const result = await sendTransactionalEmail(
    db,
    {
      to: recipientEmail,
      recipientName: payload.customerName || 'Traveler',
      templateType: payload.templateType as TransactionalEmailTemplateType,
      subject,
      text: bodyText,
      bookingId: payload.bookingId,
    },
    apiIntegrationsRuntime
  );

  const providerInfo =
    result.deliveryStatus === 'sent'
      ? `Resend (${result.resendEmailId}) · From: ${result.fromHeader}`
      : result.errorMessage || 'Resend delivery pending configuration';

  try {
    db.prepare(`
      INSERT INTO booking_email_notifications (
        id, booking_id, recipient_email, recipient_name, template_type,
        subject, body_text, delivery_status, provider_info, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      result.id,
      payload.bookingId,
      recipientEmail,
      payload.customerName || 'Traveler',
      payload.templateType,
      subject,
      bodyText,
      result.deliveryStatus,
      providerInfo,
      result.createdAt
    );
  } catch (err) {
    console.warn('[BookingEmailService] Failed to mirror booking_email_notifications row:', err);
  }

  return {
    id: result.id,
    bookingId: payload.bookingId,
    recipientEmail,
    recipientName: payload.customerName || 'Traveler',
    templateType: payload.templateType,
    fromHeader: result.fromHeader || MANDATORY_FROM_HEADER,
    resendEmailId: result.resendEmailId,
    subject,
    bodyText,
    deliveryStatus: result.deliveryStatus,
    providerInfo,
    errorMessage: result.errorMessage,
    createdAt: result.createdAt,
  };
}
