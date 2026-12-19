import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, Copy, MoreVertical, AlertTriangle, User, Layers, Receipt, Mail, Phone, MapPin, 
  Calendar, Clock, ChevronDown, ChevronUp, Plus, Ticket, Edit, CheckCircle2, 
  FileText, Globe, Laptop, Info, ShieldCheck, X, CreditCard, Compass, QrCode, Download,
  Users, Share2, Printer, Link2, Check, Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReferenceBadge } from './ReferenceBadge';
import { normalizeOrderId, normalizePnr } from '../utils/bookingReferences';
import { EurToInrTooltip } from './EurToInrTooltip';
import { AllocateVendorModal, VendorAllocationPayload } from './AllocateVendorModal';
import RejectBookingPage, { RejectBookingPayload } from './RejectBookingPage';
import ConfirmBookingModal from './ConfirmBookingModal';
import CancelBookingModal, { CancelBookingPayload } from './CancelBookingModal';
import { OrderStatusTimeline } from './order-details/OrderStatusTimeline';
import { OrderProfitSummary } from './order-details/OrderProfitSummary';
import { OrderInlineNotes } from './order-details/OrderInlineNotes';
import { OrderInvoiceModal } from './order-details/OrderInvoiceModal';
import { downloadTicketVoucher } from '../../utils/ticketDownloader';
import { useAdminPermission } from '../hooks/useAdminPermission';
import type { AssignableAgentSummary } from '../utils/agentsClient';
import {
  getBookingPermissions,
  formatBookingStatusLabel,
  normalizeBookingStatus,
  type BookingWorkflowAction,
} from '../../shared/bookingWorkflow';

interface Passenger {
  name: string;
  type: 'Adult' | 'Child' | 'Youth' | 'Senior';
  id?: string;
  email?: string;
  phone?: string;
  phoneCode?: string;
  firstName?: string;
  lastName?: string;
  gender?: 'male' | 'female' | 'other';
  dob?: string;
  status?: string;
}

interface AdminBooking {
  id: string;
  bookingRef: string;
  orderId: string;
  order_number?: string;
  pnr_number?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  createdAt: string;
  attractionId: string;
  attractionName: string;
  variant: string;
  vendorPayable: string;
  vendorName?: string;
  vendorCurrency?: string;
  totalPrice: number;
  collectedAmount: number;
  travelers: number;
  bookingDate: string;
  timeslot?: string;
  children?: number;
  status: string;
  passengers: Passenger[];
  notes?: string;
  attractionImageUrl?: string;
  city?: string;
  paymentCurrency?: string;
  paymentPrice?: number;
  paymentSymbol?: string;
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentEmail?: string;
}

export interface BookingTransitionRequest {
  action: BookingWorkflowAction;
  targetStatus?: string;
  reason?: string;
  comment?: string;
  refundMethod?: string;
  refundMethodLabel?: string;
  refundAmount?: number;
  refundCurrency?: string;
  attachedVouchers?: string[];
}

export interface PersistedActivityLogItem {
  id: string;
  action?: string;
  previousStatus?: string;
  newStatus?: string;
  reason?: string;
  comment?: string;
  refundMethod?: string;
  refundAmount?: number | null;
  refundCurrency?: string;
  policyApplied?: string;
  actorName?: string;
  actorEmail?: string;
  actorRole?: string;
  emailSent?: boolean;
  emailRecipient?: string;
  createdAt?: string;
}

export interface BookingTransitionResponse {
  ok: boolean;
  status?: string;
  notes?: string;
  error?: string;
  activityLog?: PersistedActivityLogItem;
  emailNotification?: {
    recipientEmail?: string;
    subject?: string;
    deliveryStatus?: string;
  } | null;
}

interface AuditLogEntry {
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

interface BookingDetailsViewProps {
  booking: AdminBooking;
  onBack: () => void;
  onUpdateStatus: (id: string, status: string) => void;
  onTransitionStatus?: (id: string, request: BookingTransitionRequest) => Promise<BookingTransitionResponse>;
  onUpdateBooking: (updated: AdminBooking) => void;
  assignableAgents?: AssignableAgentSummary[];
  canAssignAgent?: boolean;
  onAssignAgent?: (
    bookingId: string,
    agentId: string
  ) => Promise<{
    ok: boolean;
    assignedAgentName?: string;
    assignedAgentEmail?: string;
    error?: string;
  }>;
}

export default function BookingDetailsView({ 
  booking, 
  onBack, 
  onUpdateStatus, 
  onTransitionStatus,
  onUpdateBooking,
  assignableAgents = [],
  canAssignAgent: canAssignAgentProp,
  onAssignAgent,
}: BookingDetailsViewProps) {
  const {
    isSuperAdmin,
    canEdit: canEditBookings,
    canApprove: canApproveBookings,
    canManage: canManageBookings,
  } = useAdminPermission('bookings');
  const allowApprove = isSuperAdmin || canApproveBookings;
  const allowEdit = isSuperAdmin || canEditBookings;
  const allowAssign = canAssignAgentProp ?? (isSuperAdmin || canManageBookings);

  // Collapsible sections state
  const [sectionsCollapsed, setSectionsCollapsed] = useState({
    relatedBookings: false,
    metaData: false,
    utmParams: false,
    resellerInfo: false,
  });

  // Local interactive states for demo capabilities
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'info' | 'error'>('success');
  const [isEditingTimeSlot, setIsEditingTimeSlot] = useState(false);
  const [timeSlot, setTimeSlot] = useState(booking.timeslot || '11:30 AM');
  const [isAddingPassenger, setIsAddingPassenger] = useState(false);
  const [showPayments, setShowPayments] = useState(true);
  const [showPaymentDetails, setShowPaymentDetails] = useState(false);
  const [newPassengerName, setNewPassengerName] = useState('');
  const [newPassengerEmail, setNewPassengerEmail] = useState('');
  const [newPassengerType, setNewPassengerType] = useState<'Adult' | 'Child'>('Adult');
  const [showAllocateVendorModal, setShowAllocateVendorModal] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [activityImgError, setActivityImgError] = useState(false);
  const [showEscalationModal, setShowEscalationModal] = useState(false);
  const [escalationPriority, setEscalationPriority] = useState<'Normal' | 'High' | 'Urgent'>('High');
  const [escalationReason, setEscalationReason] = useState('');
  const [showRejectPage, setShowRejectPage] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmittingTransition, setIsSubmittingTransition] = useState(false);
  const [showModifyModal, setShowModifyModal] = useState(false);
  const [modifyDate, setModifyDate] = useState(booking.bookingDate || '');
  const [modifyTimeSlot, setModifyTimeSlot] = useState(booking.timeslot || '11:30 AM');
  const [modifyTravelers, setModifyTravelers] = useState<number>(booking.travelers || 1);
  const [modifyVariant, setModifyVariant] = useState(booking.variant || '');
  const [adminNotes, setAdminNotes] = useState(booking.notes || '');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [selectedAssigneeId, setSelectedAssigneeId] = useState(booking.assignedAgentId || '');
  const [assignBusy, setAssignBusy] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([
    {
      id: 'initial-created',
      title: 'Booking Created',
      time: booking.createdAt || 'Recorded',
      color: 'bg-emerald-500',
      newStatus: normalizeBookingStatus(booking.status),
    },
  ]);
  const [showAllHistory, setShowAllHistory] = useState(true);

  useEffect(() => {
    if (!showActionMenu && !showShareMenu) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setShowActionMenu(false);
      }
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target as Node)) {
        setShowShareMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowActionMenu(false);
        setShowShareMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showActionMenu, showShareMenu]);

  useEffect(() => {
    setActivityImgError(false);
  }, [booking.attractionImageUrl, booking.id]);

  const triggerToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      triggerToast(`${label} copied to clipboard!`, 'success');
    } catch {
      triggerToast(`Could not copy ${label}.`, 'error');
    }
  };

  const formattedOrderId = normalizeOrderId(booking.order_number || booking.orderId, booking.id);
  const formattedPnr = normalizePnr(booking.pnr_number || booking.bookingRef, booking.id);
  const displayCurrency = (booking.paymentCurrency || 'USD').toUpperCase();
  const displayGrossAmount =
    booking.paymentPrice !== undefined ? Number(booking.paymentPrice) : Number(booking.totalPrice || 0);

  const formatMoney = (value: number, code = displayCurrency) => {
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return `${code} ${value.toFixed(2)}`;
    }
  };

  const buildOrderSummaryText = () => {
    const statusLabel = formatBookingStatusLabel(booking.status);
    return [
      `Tiqsey Order Summary`,
      `Order ID: ${formattedOrderId}`,
      `PNR: ${formattedPnr}`,
      `Status: ${statusLabel}`,
      `Activity: ${booking.attractionName || 'Experience'}`,
      booking.variant ? `Variant: ${booking.variant}` : null,
      `Schedule: ${booking.bookingDate || 'Flexible'} · ${timeSlot || booking.timeslot || 'Flexible'}`,
      `Guest: ${booking.customerName || 'Lead Guest'} (${booking.travelers || 1} travelers)`,
      booking.customerEmail ? `Email: ${booking.customerEmail}` : null,
      `Total: ${formatMoney(displayGrossAmount, displayCurrency)}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const copyOrderLink = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('orderId', formattedOrderId);
      void copyToClipboard(url.toString(), 'Order link');
    } catch {
      void copyToClipboard(window.location.href, 'Order link');
    }
  };

  const deriveCountry = (cityName?: string) => {
    const city = (cityName || '').toLowerCase();
    if (city.includes('paris')) return 'France';
    if (city.includes('sydney') || city.includes('melbourne')) return 'Australia';
    if (city.includes('singapore')) return 'Singapore';
    if (city.includes('tokyo') || city.includes('osaka') || city.includes('kyoto')) return 'Japan';
    if (city.includes('barcelona') || city.includes('madrid')) return 'Spain';
    if (city.includes('amsterdam')) return 'Netherlands';
    if (city.includes('london') || city.includes('edinburgh')) return 'United Kingdom';
    if (city.includes('new york') || city.includes('usa') || city.includes('san diego') || city.includes('las vegas') || city.includes('orlando')) return 'United States';
    if (city.includes('rome') || city.includes('florence') || city.includes('venice') || city.includes('milan')) return 'Italy';
    if (city.includes('dubai') || city.includes('abu dhabi')) return 'United Arab Emirates';
    if (city.includes('bangkok') || city.includes('phuket') || city.includes('pattaya')) return 'Thailand';
    if (city.includes('bali')) return 'Indonesia';
    if (city.includes('athens')) return 'Greece';
    if (city.includes('istanbul')) return 'Turkey';
    if (city.includes('lisbon')) return 'Portugal';
    if (city.includes('zurich') || city.includes('geneva')) return 'Switzerland';
    if (city.includes('prague')) return 'Czech Republic';
    if (city.includes('vienna')) return 'Austria';
    if (city.includes('berlin') || city.includes('munich')) return 'Germany';
    return 'International';
  };

  const handleDownload = async (b: AdminBooking) => {
    try {
      await downloadTicketVoucher({
        bookingId: b.id,
        bookingRef: b.bookingRef,
        order_number: b.order_number,
        pnr_number: b.pnr_number,
        attractionName: b.attractionName,
        attractionImageUrl: b.attractionImageUrl,
        city: b.city || 'Paris',
        bookingDate: b.bookingDate,
        timeSlot: b.timeslot || '11:15 AM - Standard Admission',
        passengerName: b.customerName,
        ticketsCount: b.travelers,
        totalPrice: b.paymentCurrency && b.paymentPrice !== undefined
          ? new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: b.paymentCurrency,
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(b.paymentPrice)
          : b.totalPrice,
        additionalPassengers: b.passengers?.map(p => {
          const names = (p.name || 'Passenger').split(' ');
          return {
            firstName: names[0] || 'Passenger',
            lastName: names.slice(1).join(' ') || 'User',
            type: p.type || 'Adult'
          };
        }) || []
      });
      triggerToast(`Ticket Voucher downloaded successfully for ${b.bookingRef}!`, 'success');
    } catch (e) {
      console.error('Error generating ticket download', e);
      triggerToast('Error issuing voucher. Please try again.', 'error');
    }
  };

  const [isSendingVoucher, setIsSendingVoucher] = useState(false);

  const handleSendVoucherEmail = async () => {
    if (isSendingVoucher) return;
    setIsSendingVoucher(true);
    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      const res = await fetchJsonSafely<{
        success?: boolean;
        emailNotification?: { deliveryStatus?: string; recipientEmail?: string; errorMessage?: string };
        activityLog?: PersistedActivityLogItem;
        error?: string;
      }>(`/api/bookings/${encodeURIComponent(booking.id)}/send-voucher`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientEmail: booking.customerEmail }),
      });

      if (res.data?.activityLog) {
        setAuditLogs((prev) => [mapServerActivityToEntry(res.data!.activityLog!), ...prev]);
      }

      if (res.ok && res.data?.success) {
        triggerToast(
          `Voucher email sent via Resend to ${res.data.emailNotification?.recipientEmail || booking.customerEmail}.`,
          'success'
        );
      } else {
        triggerToast(
          res.data?.emailNotification?.errorMessage ||
            res.data?.error ||
            'Voucher email logged, awaiting live Resend API key configuration.',
          'info'
        );
      }
    } catch {
      triggerToast('Unable to send voucher email right now.', 'error');
    } finally {
      setIsSendingVoucher(false);
    }
  };

  const toggleCollapse = (section: keyof typeof sectionsCollapsed) => {
    setSectionsCollapsed(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const deriveInitialPassengers = (b: AdminBooking): Passenger[] => {
    if (b.passengers && b.passengers.length > 0) {
      return b.passengers;
    }
    const fullName = (b.customerName || 'Lead Traveler').trim();
    const parts = fullName.split(/\s+/);
    return [
      {
        name: fullName,
        email: b.customerEmail || '',
        phone: b.customerPhone || '',
        firstName: parts[0] || fullName,
        lastName: parts.slice(1).join(' ') || '',
        type: 'Adult'
      }
    ];
  };

  const [passengersList, setPassengersList] = useState<Passenger[]>(() => deriveInitialPassengers(booking));

  React.useEffect(() => {
    setPassengersList(deriveInitialPassengers(booking));
    setTimeSlot(booking.timeslot || 'Flexible');
    setSelectedAssigneeId(booking.assignedAgentId || '');
  }, [booking.id, booking.timeslot, booking.passengers, booking.assignedAgentId]);

  const formatAuditTimestamp = (isoOrStr?: string): string => {
    if (!isoOrStr) return new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const parsed = new Date(isoOrStr);
    if (Number.isNaN(parsed.getTime())) return isoOrStr;
    return parsed.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const mapServerActivityToEntry = (item: PersistedActivityLogItem): AuditLogEntry => {
    const nextNorm = normalizeBookingStatus(item.newStatus);
    const color =
      item.action === 'assigned'
        ? 'bg-sky-500'
        : item.action === 'unassigned'
        ? 'bg-slate-400'
        : nextNorm === 'confirmed'
        ? 'bg-emerald-500'
        : nextNorm === 'cancelled'
        ? 'bg-red-600'
        : nextNorm === 'rejected'
        ? 'bg-slate-500'
        : nextNorm === 'completed'
        ? 'bg-sky-500'
        : 'bg-blue-500';
    const actionLabel =
      item.action === 'assigned'
        ? 'Booking Agent Assigned'
        : item.action === 'unassigned'
        ? 'Booking Assignment Cleared'
        : item.action === 'confirm' || nextNorm === 'confirmed'
        ? 'Booking Confirmed'
        : item.action === 'reject' || nextNorm === 'rejected'
        ? 'Booking Rejected'
        : item.action === 'cancel' || nextNorm === 'cancelled'
        ? 'Booking Cancelled'
        : `Status Updated (${formatBookingStatusLabel(item.newStatus)})`;

    const refundSummary =
      item.refundAmount && item.refundAmount > 0
        ? `${item.refundCurrency || 'USD'} ${item.refundAmount}${item.refundMethod ? ` via ${item.refundMethod}` : ''}`
        : undefined;

    return {
      id: item.id || `act-${Date.now()}`,
      title: actionLabel,
      time: formatAuditTimestamp(item.createdAt),
      color,
      previousStatus: item.previousStatus,
      newStatus: item.newStatus,
      reason: item.reason,
      actorName: item.actorName,
      actorEmail: item.actorEmail,
      actorRole: item.actorRole,
      policyApplied: item.policyApplied,
      refundSummary,
      emailSent: item.emailSent,
      emailRecipient: item.emailRecipient,
    };
  };

  React.useEffect(() => {
    setAdminNotes(booking.notes || '');
    setShowRejectPage(false);
    const baseCreated: AuditLogEntry = {
      id: 'initial-created',
      title: 'Booking Created',
      time: booking.createdAt || 'Recorded',
      color: 'bg-emerald-500',
      newStatus: normalizeBookingStatus(booking.status),
    };
    setAuditLogs([baseCreated]);

    let cancelled = false;
    (async () => {
      try {
        const { fetchJsonSafely } = await import('../../utils/safeFetch');
        const res = await fetchJsonSafely<{ success?: boolean; activities?: PersistedActivityLogItem[] }>(
          `/api/bookings/${encodeURIComponent(booking.id)}/activity`
        );
        if (!cancelled && res.isJson && res.ok && Array.isArray(res.data?.activities) && res.data.activities.length > 0) {
          const mapped = res.data.activities.map(mapServerActivityToEntry);
          setAuditLogs([...mapped, baseCreated]);
        }
      } catch {
        // Offline / static preview fallback keeps initial entry cleanly
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [booking.id]);

  React.useEffect(() => {
    if (booking.notes !== undefined && booking.notes !== adminNotes && !isSavingNotes) {
      setAdminNotes(booking.notes);
    }
  }, [booking.notes]);

  const permissions = getBookingPermissions({
    status: booking.status,
    bookingDate: booking.bookingDate,
    totalPrice: booking.totalPrice,
    collectedAmount: booking.collectedAmount,
    paymentPrice: booking.paymentPrice,
    paymentCurrency: booking.paymentCurrency,
  });

  const executeWorkflowTransition = async (
    request: BookingTransitionRequest,
    successToast: string
  ): Promise<boolean> => {
    setIsSubmittingTransition(true);
    try {
      if (onTransitionStatus) {
        const result = await onTransitionStatus(booking.id, request);
        if (!result.ok) {
          triggerToast(result.error || 'Booking action was not permitted.', 'error');
          return false;
        }
        if (typeof result.notes === 'string') {
          setAdminNotes(result.notes);
        }
        if (result.activityLog) {
          setAuditLogs((prev) => [mapServerActivityToEntry(result.activityLog!), ...prev]);
        } else {
          const nextStatus = result.status || request.targetStatus || booking.status;
          setAuditLogs((prev) => [
            {
              id: `local-${Date.now()}`,
              title:
                request.action === 'confirm'
                  ? 'Booking Confirmed'
                  : request.action === 'reject'
                  ? 'Booking Rejected'
                  : 'Booking Cancelled',
              time: formatAuditTimestamp(new Date().toISOString()),
              color:
                request.action === 'confirm'
                  ? 'bg-emerald-500'
                  : request.action === 'reject'
                  ? 'bg-slate-500'
                  : 'bg-red-600',
              previousStatus: normalizeBookingStatus(booking.status),
              newStatus: normalizeBookingStatus(nextStatus),
              reason: request.reason,
              actorName: 'Admin',
              actorRole: 'admin',
              refundSummary:
                request.refundAmount && request.refundAmount > 0
                  ? `${request.refundCurrency || booking.paymentCurrency || 'USD'} ${request.refundAmount}${
                      request.refundMethodLabel ? ` via ${request.refundMethodLabel}` : ''
                    }`
                  : undefined,
              emailSent: Boolean(booking.customerEmail),
              emailRecipient: booking.customerEmail || '',
            },
            ...prev,
          ]);
        }
        const emailRecipient = result.emailNotification?.recipientEmail || booking.customerEmail;
        triggerToast(
          emailRecipient ? `${successToast} Customer notified (${emailRecipient}).` : successToast,
          request.action === 'confirm' ? 'success' : 'info'
        );
        return true;
      }

      const fallbackStatus =
        request.targetStatus ||
        (request.action === 'confirm' ? 'confirmed' : request.action === 'reject' ? 'rejected' : 'cancelled');
      onUpdateStatus(booking.id, fallbackStatus);
      triggerToast(successToast, request.action === 'confirm' ? 'success' : 'info');
      return true;
    } finally {
      setIsSubmittingTransition(false);
    }
  };

  const StatusBadge = ({ status }: { status: string }) => {
    const norm = normalizeBookingStatus(status);
    switch (norm) {
      case 'confirmed':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
            Confirmed
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
            Pending Review
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30">
            Completed
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-red-500/10 text-red-700 dark:text-red-300 border border-red-200/80 dark:border-red-500/30">
            Cancelled
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-300/80 dark:border-slate-600/70">
            Rejected
          </span>
        );
      case 'voucher_sent':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30">
            Voucher Sent
          </span>
        );
      case 'refund_processing':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
            Refund Processing
          </span>
        );
      case 'refunded':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-500/30">
            Refunded
          </span>
        );
      case 'payment_due':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
            Payment Due
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {formatBookingStatusLabel(status)}
          </span>
        );
    }
  };

  if (showRejectPage && permissions.canReject) {
    return (
      <RejectBookingPage
        booking={booking}
        onBack={() => setShowRejectPage(false)}
        onConfirmReject={async (payload: RejectBookingPayload) => {
          const refundSummary =
            payload.refundMethod === 'partial'
              ? `Partial Refund (${payload.currency} ${payload.realCashAmount} Real Cash + ${payload.currency} ${payload.thrillcashAmount} Thrillcash+)`
              : payload.refundMethodLabel;

          const ok = await executeWorkflowTransition(
            {
              action: 'reject',
              targetStatus: 'rejected',
              reason: payload.reason,
              comment: payload.comment,
              refundMethod: payload.refundMethod,
              refundMethodLabel: refundSummary,
              refundAmount: payload.refundAmount,
              refundCurrency: payload.currency,
            },
            `Booking ${payload.pnrConfirmed} rejected.`
          );
          if (ok) {
            setShowRejectPage(false);
          }
        }}
      />
    );
  }

  const handleOpenModifyModal = () => {
    setModifyDate(booking.bookingDate || '');
    setModifyTimeSlot(booking.timeslot || timeSlot || '');
    setModifyTravelers(booking.travelers || 1);
    setModifyVariant(booking.variant || '');
    setShowModifyModal(true);
  };

  const handleSaveInlineNotes = (nextNotes: string) => {
    setIsSavingNotes(true);
    setAdminNotes(nextNotes);
    setTimeout(() => {
      onUpdateBooking({ ...booking, notes: nextNotes });
      const summaryText = nextNotes
        ? nextNotes.length > 48
          ? `${nextNotes.slice(0, 48)}...`
          : nextNotes
        : 'Notes cleared';
      setAuditLogs((prev) => [
        {
          id: Date.now().toString(),
          title: nextNotes ? `Staff note updated: "${summaryText}"` : 'Staff note cleared',
          time: formatAuditTimestamp(new Date().toISOString()),
          color: 'bg-amber-500',
        },
        ...prev,
      ]);
      setIsSavingNotes(false);
      triggerToast('Internal staff notes saved.', 'success');
    }, 180);
  };

  const computedCountry = deriveCountry(booking.city);

  return (
    <div
      style={{ '--color-brand': '#0b66f5' } as React.CSSProperties}
      className="space-y-5 w-full pb-20 md:pb-12 px-1 sm:px-3 md:px-4 font-sans text-slate-800 dark:text-slate-100"
    >
      {/* Toast alert */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="fixed top-16 md:top-5 right-4 left-4 sm:left-auto z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-lg border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
          >
            {toastType === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
            {toastType === 'info' && <Info className="w-4 h-4 text-[#0b66f5] shrink-0" />}
            {toastType === 'error' && <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />}
            <span className="text-xs font-semibold">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* UNIFIED ORDER ID & PNR HEADER STRIP */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-4 sm:px-6 sm:py-5 space-y-4">
        {/* Top Row: Back + Utility Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer min-h-[36px] pr-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Bookings</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Copy Summary */}
            <button
              type="button"
              onClick={() => void copyToClipboard(buildOrderSummaryText(), 'Order summary')}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Copy Summary</span>
            </button>

            {/* Share Dropdown */}
            <div className="relative" ref={shareMenuRef}>
              <button
                type="button"
                aria-expanded={showShareMenu}
                aria-haspopup="menu"
                onClick={() => setShowShareMenu((prev) => !prev)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>

              <AnimatePresence>
                {showShareMenu && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.13 }}
                    className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-1.5 z-40"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowShareMenu(false);
                        void copyToClipboard(buildOrderSummaryText(), 'Order summary');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-left"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>Copy summary text</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowShareMenu(false);
                        copyOrderLink();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-left"
                    >
                      <Link2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>Copy direct order link</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Print Invoice */}
            <button
              type="button"
              onClick={() => setShowInvoiceModal(true)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print Invoice</span>
            </button>

            {/* Primary Contextual CTA */}
            {allowApprove && permissions.showConfirmButton && permissions.canConfirm && (
              <button
                type="button"
                disabled={isSubmittingTransition}
                onClick={() => setShowConfirmModal(true)}
                className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
              >
                Confirm Booking
              </button>
            )}

            {(allowApprove || allowEdit) &&
              permissions.normalizedStatus === 'confirmed' &&
              permissions.showCancelAction &&
              permissions.canCancel && (
                <button
                  type="button"
                  disabled={isSubmittingTransition}
                  onClick={() => setShowCancelConfirm(true)}
                  className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
                >
                  Cancel Booking
                </button>
              )}

            {/* Overflow Menu (All preserved workflow actions) */}
            <div className="relative" ref={actionMenuRef}>
              <button
                type="button"
                aria-label="More booking actions"
                aria-expanded={showActionMenu}
                aria-haspopup="menu"
                onClick={() => setShowActionMenu((prev) => !prev)}
                className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                  showActionMenu
                    ? 'border-slate-400 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {showActionMenu && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-1.5 z-40"
                  >
                    <div className="flex flex-col gap-0.5">
                      {allowApprove && permissions.showRejectAction && permissions.canReject && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowActionMenu(false);
                            setShowRejectPage(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Reject Booking
                        </button>
                      )}

                      {allowEdit && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowActionMenu(false);
                            handleOpenModifyModal();
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Modify booking
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowActionMenu(false);
                          setEscalationPriority('High');
                          setEscalationReason('');
                          setShowEscalationModal(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        Raise escalation
                      </button>

                      {permissions.showCancelDisabledHint && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled
                          className="w-full text-left px-3 py-2 rounded-lg cursor-not-allowed"
                        >
                          <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                            Cancel booking
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {permissions.cancelBlockedReason || 'not for confirmation pending bookings'}
                          </span>
                        </button>
                      )}

                      {(allowApprove || allowEdit) && permissions.showCancelAction && permissions.canCancel && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowActionMenu(false);
                            setShowCancelConfirm(true);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                          Cancel booking
                        </button>
                      )}

                      {permissions.normalizedStatus === 'completed' && !permissions.canCancel && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled
                          className="w-full text-left px-3 py-2 rounded-lg cursor-not-allowed"
                        >
                          <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                            Cancel booking
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {permissions.cancelBlockedReason || 'not permitted by policy'}
                          </span>
                        </button>
                      )}

                      {(permissions.normalizedStatus === 'completed' ||
                        permissions.normalizedStatus === 'pending') && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 dark:text-slate-500 cursor-not-allowed"
                        >
                          Move to Payment Due
                        </button>
                      )}

                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowActionMenu(false);
                          setAuditLogs((prev) => [
                            {
                              id: Date.now().toString(),
                              title: `TMS sync retriggered for ${booking.bookingRef}`,
                              time: formatAuditTimestamp(new Date().toISOString()),
                              color: 'bg-sky-500',
                            },
                            ...prev,
                          ]);
                          triggerToast(`TMS retriggered for ${booking.bookingRef}.`, 'info');
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        Retrigger TMS
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Bottom Identity Row: Order ID, PNR, Status, Inline Metadata */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <ReferenceBadge
                label="Order ID"
                value={formattedOrderId}
                tone="order"
                size="sm"
                onCopy={(val) => triggerToast(`Order ID copied: ${val}`, 'info')}
              />
              <ReferenceBadge
                label="PNR"
                value={formattedPnr}
                tone="pnr"
                size="sm"
                onCopy={(val) => triggerToast(`PNR copied: ${val}`, 'info')}
              />
              <StatusBadge status={booking.status} />
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              <span>Created {booking.createdAt || 'Recorded'}</span>
              <span aria-hidden="true">·</span>
              <span>{booking.travelers || 1} {booking.travelers === 1 ? 'traveler' : 'travelers'}</span>
              <span aria-hidden="true">·</span>
              <span>Booked by <strong className="font-medium text-slate-700 dark:text-slate-200">{booking.customerName || 'Lead Guest'}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Direct Booking</span>
            </p>
          </div>

          <div className="md:text-right shrink-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Order Total</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
              <EurToInrTooltip
                amount={displayGrossAmount}
                bookingDate={booking.bookingDate}
                currency={displayCurrency}
              >
                {formatMoney(displayGrossAmount, displayCurrency)}
              </EurToInrTooltip>
            </p>
          </div>
        </div>
      </header>

      {/* INTERACTIVE ORDER STATUS TIMELINE */}
      <OrderStatusTimeline
        status={booking.status}
        createdAt={booking.createdAt}
        bookingDate={booking.bookingDate}
        auditLogs={auditLogs}
      />

      {/* TWO-COLUMN DASHBOARD LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PRIMARY WORKSPACE (~68%) */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* 1. Experience & Schedule Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#0b66f5]" />
                <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                  Experience &amp; Schedule
                </h2>
              </div>
              {allowEdit && (
                <button
                  type="button"
                  onClick={handleOpenModifyModal}
                  className="text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Modify schedule
                </button>
              )}
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Thumbnail + Activity Details */}
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="w-full sm:w-28 h-28 sm:h-24 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center border border-slate-200/70 dark:border-slate-700/70">
                  {booking.attractionImageUrl && !activityImgError ? (
                    <img
                      src={booking.attractionImageUrl}
                      alt={booking.attractionName || 'Booked experience'}
                      onError={() => setActivityImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-slate-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {booking.attractionName || 'Booked Experience'}
                  </h3>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {booking.variant || 'Standard Admission'}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {booking.bookingDate || 'Flexible date'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {isEditingTimeSlot ? (
                        <input
                          type="text"
                          value={timeSlot}
                          onChange={(e) => setTimeSlot(e.target.value)}
                          onBlur={() => {
                            setIsEditingTimeSlot(false);
                            const cleaned = timeSlot.trim() || 'Flexible';
                            setTimeSlot(cleaned);
                            if (cleaned !== (booking.timeslot || 'Flexible')) {
                              onUpdateBooking({ ...booking, timeslot: cleaned });
                              triggerToast('Time slot updated.', 'success');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                          className="w-28 border border-[#0b66f5] rounded bg-white dark:bg-slate-800 text-xs px-1.5 py-0.5 font-semibold"
                          autoFocus
                        />
                      ) : (
                        <>
                          <span>{timeSlot}</span>
                          {allowEdit && (
                            <button
                              type="button"
                              onClick={() => setIsEditingTimeSlot(true)}
                              className="text-[#0b66f5] dark:text-blue-400 hover:underline text-[11px] font-semibold cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                        </>
                      )}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {booking.city ? `${booking.city}, ${computedCountry}` : computedCountry}
                    </span>
                  </div>
                </div>
              </div>

              {/* Hairline Pricing Table */}
              {(() => {
                const units = booking.travelers || 1;
                const pricePerUnit = displayGrossAmount / units;
                const discountPercent = 6;
                const struckThroughPrice = displayGrossAmount * 1.06;

                return (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Line Items &amp; Pricing
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          triggerToast(
                            'Directing to package configurations and inventory allocations edit panel...',
                            'info'
                          )
                        }
                        className="text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Edit contents
                      </button>
                    </div>

                    {/* Mobile row */}
                    <div className="sm:hidden py-3 border-y border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          Adult × {units}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {formatMoney(pricePerUnit)} / unit · {discountPercent}% off
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="line-through text-slate-400 font-mono tabular-nums text-[11px]">
                          {formatMoney(struckThroughPrice)}
                        </p>
                        <p className="font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(displayGrossAmount)}
                        </p>
                      </div>
                    </div>

                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                            <th className="pb-2.5 font-medium">Inventory Type</th>
                            <th className="pb-2.5 px-3 font-medium text-right">Units</th>
                            <th className="pb-2.5 px-3 font-medium text-right">Unit Price</th>
                            <th className="pb-2.5 pl-3 font-medium text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          <tr>
                            <td className="py-3 font-medium text-slate-800 dark:text-slate-100">
                              Adult
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {units}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {formatMoney(pricePerUnit)}
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <span className="line-through text-slate-400 font-mono tabular-nums mr-2 text-[11px]">
                                {formatMoney(struckThroughPrice)}
                              </span>
                              <span className="font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                                {formatMoney(displayGrossAmount)}
                              </span>
                              <span className="ml-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                -{discountPercent}%
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Meeting Point & Instructions */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5 text-slate-600 dark:text-slate-300">
                  <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">Meeting Point:</strong>{' '}
                    Arrive at the main entrance 15 minutes before the scheduled slot and present the digital QR voucher at the priority admission gate.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerToast('Add custom GPS coordinates for meeting point...', 'info')}
                  className="text-[#0b66f5] dark:text-blue-400 font-semibold hover:underline cursor-pointer shrink-0 self-start"
                >
                  Set GPS pin
                </button>
              </div>
            </div>
          </section>

          {/* 2. Passengers & Ticket Vouchers Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0b66f5]" />
                <div>
                  <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                    Passengers &amp; Ticket Vouchers
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {passengersList.length} registered {passengersList.length === 1 ? 'traveler' : 'travelers'} · Gate pass &amp; voucher dispatch
                  </p>
                </div>
              </div>

              {allowEdit && (
                <button
                  type="button"
                  onClick={() => setIsAddingPassenger(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0b66f5] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Passenger</span>
                </button>
              )}
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Inline Add Passenger Form */}
              <AnimatePresence>
                {isAddingPassenger && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden pb-5 border-b border-slate-100 dark:border-slate-800"
                  >
                    <div className="bg-slate-50/70 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                          Add New Passenger Profile
                        </h4>
                        <button
                          type="button"
                          onClick={() => setIsAddingPassenger(false)}
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label="Cancel adding passenger"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Full Name
                          </label>
                          <input
                            type="text"
                            value={newPassengerName}
                            onChange={(e) => setNewPassengerName(e.target.value)}
                            className="w-full h-9 text-xs px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            placeholder="e.g. John Doe"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Email Address
                          </label>
                          <input
                            type="email"
                            value={newPassengerEmail}
                            onChange={(e) => setNewPassengerEmail(e.target.value)}
                            className="w-full h-9 text-xs px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            placeholder="e.g. john@example.com"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Passenger Type
                          </label>
                          <select
                            value={newPassengerType}
                            onChange={(e) => setNewPassengerType(e.target.value as 'Adult' | 'Child')}
                            className="w-full h-9 text-xs px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="Adult">Adult</option>
                            <option value="Child">Child</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsAddingPassenger(false)}
                          className="h-8 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const trimmedName = newPassengerName.trim();
                            if (!trimmedName) {
                              triggerToast('Please enter the traveler full name.', 'error');
                              return;
                            }
                            const parts = trimmedName.split(/\s+/);
                            const updatedPassengers: Passenger[] = [
                              ...passengersList,
                              {
                                id: `pax-${Date.now()}`,
                                name: trimmedName,
                                email: newPassengerEmail.trim() || booking.customerEmail || '',
                                firstName: parts[0] || trimmedName,
                                lastName: parts.slice(1).join(' ') || '',
                                type: newPassengerType,
                                status: 'Saved',
                              },
                            ];
                            setPassengersList(updatedPassengers);
                            onUpdateBooking({
                              ...booking,
                              passengers: updatedPassengers,
                              travelers: Math.max(booking.travelers || 0, updatedPassengers.length),
                            });
                            setNewPassengerName('');
                            setNewPassengerEmail('');
                            setIsAddingPassenger(false);
                            triggerToast('New traveler profile saved successfully!', 'success');
                          }}
                          className="h-8 px-3.5 bg-[#0b66f5] hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Save Profile
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Mobile Passenger Rows (< md) */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {passengersList.map((pass, index) => {
                  const dob = pass.dob ? new Date(pass.dob) : null;
                  let computedAge = '—';
                  if (dob && !isNaN(dob.getTime())) {
                    const today = new Date();
                    let age = today.getFullYear() - dob.getFullYear();
                    const m = today.getMonth() - dob.getMonth();
                    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
                    computedAge = age >= 0 ? `${age} yrs` : '—';
                  }
                  return (
                    <div key={index} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {pass.name}
                          </span>
                          {index === 0 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 shrink-0">
                              Primary
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            triggerToast(`Passport details noted for passenger ${index + 1}.`, 'info')
                          }
                          className="text-[#0b66f5] dark:text-blue-400 font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          + Passport
                        </button>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 break-all">
                        {pass.email || (index === 0 ? booking.customerEmail : '') || 'No email'} ·{' '}
                        {pass.type || 'Adult'}
                        {computedAge !== '—' ? ` · ${computedAge}` : ''}
                      </p>
                      {(pass.phone || (index === 0 && booking.customerPhone)) && (
                        <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {[pass.phoneCode, pass.phone || booking.customerPhone].filter(Boolean).join(' ')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Passenger Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="pb-2.5 pr-3 font-medium">Traveler</th>
                      <th className="pb-2.5 px-3 font-medium">Type</th>
                      <th className="pb-2.5 px-3 font-medium">Contact</th>
                      <th className="pb-2.5 px-3 font-medium">DOB / Age</th>
                      <th className="pb-2.5 pl-3 font-medium text-right">Passport</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {passengersList.map((pass, index) => {
                      const dob = pass.dob ? new Date(pass.dob) : null;
                      let ageStr = '—';
                      if (dob && !isNaN(dob.getTime())) {
                        const today = new Date();
                        let age = today.getFullYear() - dob.getFullYear();
                        const m = today.getMonth() - dob.getMonth();
                        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
                        ageStr = age >= 0 ? `${age} yrs` : '—';
                      }
                      const email = pass.email || (index === 0 ? booking.customerEmail : '') || '';
                      const phone = [pass.phoneCode, pass.phone || (index === 0 ? booking.customerPhone : '')]
                        .filter(Boolean)
                        .join(' ');

                      return (
                        <tr key={index} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span>{pass.name}</span>
                              {index === 0 && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                                  Primary
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                            {pass.gender ? `${pass.gender} · ${pass.type || 'Adult'}` : pass.type || 'Adult'}
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                            <div className="space-y-0.5">
                              <p className="break-all select-all">{email || '—'}</p>
                              {phone && (
                                <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                                  {phone}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {pass.dob ? `${pass.dob} (${ageStr})` : '—'}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                triggerToast(
                                  `Uploading passport attachments for passenger ${index + 1}...`,
                                  'info'
                                )
                              }
                              className="text-[#0b66f5] dark:text-blue-400 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                            >
                              + Add Passport
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Ticket Voucher & Digital Access Pass Strip */}
              <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-1.5 flex items-center justify-center shrink-0">
                    <QrCode className="w-full h-full text-slate-800 dark:text-slate-100" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Digital Access Pass &amp; Voucher
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      PNR: {formattedPnr} · {booking.travelers || 1} {booking.travelers === 1 ? 'pass' : 'passes'}
                    </p>
                    <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Ready for gate validation and customer email delivery
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSendVoucherEmail()}
                    disabled={isSendingVoucher}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{isSendingVoucher ? 'Sending...' : 'Email Voucher'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(booking as any)}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Vendor Allocation & Voucher Allotment Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0b66f5]" />
                <div>
                  <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                    Vendor Allocation
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Payable: {booking.vendorPayable && booking.vendorPayable !== '--' ? booking.vendorPayable : `${displayCurrency} 0.00`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {allowEdit && (
                  <button
                    type="button"
                    onClick={() => setShowAllocateVendorModal(true)}
                    className="h-8 px-3 rounded-lg border border-[#0b66f5] text-[#0b66f5] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {booking.vendorName ? 'Update Allocation' : '+ Allocate Vendor'}
                  </button>
                )}
                <button
                  type="button"
                  disabled
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 text-xs font-semibold cursor-not-allowed"
                >
                  Freeze
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {booking.vendorName ? (
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">Allocated Vendor</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">{booking.vendorName}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">Payable Amount</dt>
                    <dd className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {booking.vendorPayable && booking.vendorPayable !== '--'
                        ? booking.vendorPayable
                        : `${booking.vendorCurrency || displayCurrency} 0.00`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">Status</dt>
                    <dd className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Assigned
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No vendor has been allocated to this booking yet. Use <strong className="text-slate-700 dark:text-slate-200">+ Allocate Vendor</strong> to record supplier costs and track net margin accurately.
                </p>
              )}

              {/* Allot Vouchers hairline subsection */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <Ticket className="w-4 h-4 text-slate-400 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      Voucher Allotment
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      No external voucher codes allotted yet.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => triggerToast('Registering new digital voucher distribution entry...', 'info')}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    + Allocate Event
                  </button>
                  <button
                    type="button"
                    disabled
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 text-xs font-semibold cursor-not-allowed"
                  >
                    Freeze Event
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 4. Internal Notes & Activity History Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0b66f5]" />
              <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                Notes &amp; Activity History
              </h2>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              <OrderInlineNotes
                notes={adminNotes}
                canEdit={allowEdit}
                isSaving={isSavingNotes}
                onSave={handleSaveInlineNotes}
              />

              <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      Action History &amp; Audit Log
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      ({auditLogs.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((prev) => !prev)}
                    className="text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {showAllHistory ? 'Hide History' : 'View All History'}
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {showAllHistory && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[340px] overflow-y-auto pr-1">
                        {auditLogs.map((log) => (
                          <li key={log.id} className="py-3 first:pt-1 last:pb-0 flex items-start gap-3 text-xs">
                            <span
                              className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${log.color}`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {log.title}
                                </span>
                                <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                                  {log.time}
                                </span>
                              </div>
                              {(log.previousStatus && log.newStatus) && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {formatBookingStatusLabel(log.previousStatus)} →{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {formatBookingStatusLabel(log.newStatus)}
                                  </strong>
                                  {log.emailSent && (
                                    <span className="ml-2 text-[#0b66f5] dark:text-blue-400">
                                      · Customer emailed
                                    </span>
                                  )}
                                </p>
                              )}
                              {(log.reason || log.refundSummary || log.policyApplied || log.actorName) && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                  {[
                                    log.reason ? `Reason: ${log.reason}` : null,
                                    log.refundSummary ? `Refund: ${log.refundSummary}` : null,
                                    log.policyApplied ? `Policy: ${log.policyApplied}` : null,
                                    log.actorName
                                      ? `By: ${log.actorName}${log.actorRole ? ` (${log.actorRole})` : ''}`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </section>

          {/* 5. Collapsible Reference Details (Single card with hairline rows) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {/* Related Bookings */}
            <div>
              <button
                type="button"
                onClick={() => toggleCollapse('relatedBookings')}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Layers className="w-4 h-4 text-slate-400" />
                  Related Bookings (0)
                </span>
                {sectionsCollapsed.relatedBookings ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                )}
              </button>
              <AnimatePresence initial={false}>
                {!sectionsCollapsed.relatedBookings && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <p className="px-5 pb-4 text-xs text-slate-500 dark:text-slate-400">
                      No related bookings found for this order.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Reseller Information */}
            <div>
              <button
                type="button"
                onClick={() => toggleCollapse('resellerInfo')}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Globe className="w-4 h-4 text-slate-400" />
                  Reseller Information
                </span>
                {sectionsCollapsed.resellerInfo ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                )}
              </button>
              <AnimatePresence initial={false}>
                {!sectionsCollapsed.resellerInfo && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <dl className="px-5 pb-4 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                      {[
                        { label: 'Reseller Name', value: 'Tiqsey' },
                        { label: 'Email', value: 'info@tiqsey.com' },
                        { label: 'Phone', value: '+91 8058532840' },
                        { label: 'Invoice Ref', value: '—' },
                      ].map((item) => (
                        <div key={item.label}>
                          <dt className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                            {item.label}
                          </dt>
                          <dd
                            onClick={() =>
                              item.value !== '—' && copyToClipboard(item.value, item.label)
                            }
                            className={`font-semibold text-slate-800 dark:text-slate-200 ${
                              item.value !== '—' ? 'cursor-pointer hover:text-[#0b66f5]' : ''
                            }`}
                          >
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Meta Data */}
            <div>
              <button
                type="button"
                onClick={() => toggleCollapse('metaData')}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-slate-400" />
                  Client &amp; Device Metadata
                </span>
                {sectionsCollapsed.metaData ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                )}
              </button>
              <AnimatePresence initial={false}>
                {!sectionsCollapsed.metaData && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <dl className="px-5 pb-4 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                      {[
                        { label: 'Host', value: 'www.tiqsey.com' },
                        { label: 'IP Address', value: '130.117.88.75' },
                        { label: 'Location', value: 'Madrid, Spain' },
                        { label: 'Time Zone', value: 'Europe/Madrid' },
                        { label: 'Browser', value: 'Safari 18' },
                        { label: 'Device / OS', value: 'iPhone · iOS 18.7' },
                      ].map((item) => (
                        <div key={item.label}>
                          <dt className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                            {item.label}
                          </dt>
                          <dd
                            onClick={() => copyToClipboard(item.value, item.label)}
                            className="font-mono text-slate-700 dark:text-slate-200 cursor-pointer hover:text-[#0b66f5] truncate"
                          >
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* UTM Parameters */}
            <div>
              <button
                type="button"
                onClick={() => toggleCollapse('utmParams')}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-slate-400" />
                  UTM Attribution
                </span>
                {sectionsCollapsed.utmParams ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                )}
              </button>
              <AnimatePresence initial={false}>
                {!sectionsCollapsed.utmParams && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <dl className="px-5 pb-4 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                      {[
                        { label: 'UTM Campaign', value: '110622-100-Google-TTD-Referral' },
                        { label: 'UTM Medium', value: '110622-110-Google-TTD-Referral' },
                        { label: 'UTM Source', value: '110622-111-Google-TTD-Referral' },
                      ].map((item) => (
                        <div key={item.label} className="min-w-0">
                          <dt className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                            {item.label}
                          </dt>
                          <dd
                            onClick={() => copyToClipboard(item.value, item.label)}
                            className="font-mono text-slate-700 dark:text-slate-200 cursor-pointer hover:text-[#0b66f5] truncate"
                          >
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </div>

        {/* RIGHT STICKY SUMMARY RAIL (~32%) */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-6 min-w-0">
          {/* 1. Payment & Profit Summary */}
          <OrderProfitSummary
            status={booking.status}
            bookingDate={booking.bookingDate}
            totalPrice={booking.totalPrice}
            paymentPrice={booking.paymentPrice}
            paymentCurrency={displayCurrency}
            vendorPayable={booking.vendorPayable}
            vendorCurrency={booking.vendorCurrency}
            showPayments={showPayments}
            onTogglePayments={() => setShowPayments((prev) => !prev)}
            paymentsDrawer={
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Payment 1
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                    Paid
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Captured</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(displayGrossAmount, displayCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Method</span>
                  <span className="font-medium">TazapayV2</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span>Ref</span>
                  <span className="font-mono select-all truncate">dUqvQdv95nm</span>
                </div>

                {showPaymentDetails && (
                  <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-700 space-y-1.5 text-slate-600 dark:text-slate-300">
                    <div className="flex items-center justify-between">
                      <span>Gateway</span>
                      <span className="font-medium">Stripe</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Card</span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                        •••• 4242
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Txn ID</span>
                      <span className="font-mono text-[11px] truncate select-all">
                        chk_d99p9h7hhjpr05ekuh80
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowPaymentDetails((prev) => !prev)}
                  className="text-[11px] font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer pt-1"
                >
                  {showPaymentDetails ? 'Hide gateway details' : 'Show gateway details'}
                </button>
              </div>
            }
          />

          {/* 2. Customer & Assigned Agent Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <User className="w-4 h-4 text-[#0b66f5]" />
              <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                Customer &amp; Owner
              </h3>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-2.5">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {booking.customerName || 'Lead Guest'}
                </p>

                {booking.customerEmail && (
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={`mailto:${booking.customerEmail}`}
                      className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 min-w-0 truncate"
                    >
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{booking.customerEmail}</span>
                    </a>
                    <button
                      type="button"
                      aria-label="Copy customer email"
                      onClick={() => void copyToClipboard(booking.customerEmail, 'Email')}
                      className="p-1 text-slate-400 hover:text-[#0b66f5] cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {booking.customerPhone && (
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={`tel:${booking.customerPhone}`}
                      className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 font-mono tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{booking.customerPhone}</span>
                    </a>
                    <button
                      type="button"
                      aria-label="Copy customer phone"
                      onClick={() => void copyToClipboard(booking.customerPhone, 'Phone')}
                      className="p-1 text-slate-400 hover:text-[#0b66f5] cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Assigned Booking Agent */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Assigned Agent
                </p>
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {booking.assignedAgentName
                    ? booking.assignedAgentName
                    : booking.assignedAgentEmail || 'Unassigned'}
                </p>
                {booking.assignedAgentName && booking.assignedAgentEmail && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate -mt-1.5">
                    {booking.assignedAgentEmail}
                  </p>
                )}

                {allowAssign && onAssignAgent && (
                  <div className="flex flex-col gap-2 pt-1">
                    <select
                      value={selectedAssigneeId}
                      onChange={(e) => setSelectedAssigneeId(e.target.value)}
                      disabled={assignBusy}
                      aria-label="Assign booking to agent"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      <option value="">Unassigned</option>
                      {assignableAgents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.fullName} · {agent.roleName || agent.roleSlug || 'Agent'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={assignBusy || selectedAssigneeId === (booking.assignedAgentId || '')}
                      onClick={async () => {
                        setAssignBusy(true);
                        try {
                          const res = await onAssignAgent(booking.id, selectedAssigneeId);
                          if (res.ok) {
                            setAuditLogs((prev) => [
                              {
                                id: `assign-${Date.now()}`,
                                title: res.assignedAgentName
                                  ? 'Booking Agent Assigned'
                                  : 'Booking Assignment Cleared',
                                time: formatAuditTimestamp(),
                                color: res.assignedAgentName ? 'bg-sky-500' : 'bg-slate-400',
                                reason: res.assignedAgentName
                                  ? `Assigned to ${res.assignedAgentName}`
                                  : 'Assignment cleared',
                              },
                              ...prev,
                            ]);
                          }
                        } finally {
                          setAssignBusy(false);
                        }
                      }}
                      className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-[#0b66f5] hover:opacity-90 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
                    >
                      {assignBusy ? 'Saving...' : 'Assign Agent'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 3. Quick Actions Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
            <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white mb-2">
              Quick Actions
            </h3>

            <button
              type="button"
              onClick={() => void handleSendVoucherEmail()}
              disabled={isSendingVoucher}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{isSendingVoucher ? 'Sending Voucher...' : 'Email Ticket Voucher'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload(booking as any)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Voucher PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEscalationPriority('High');
                setEscalationReason('');
                setShowEscalationModal(true);
              }}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span>Raise Escalation</span>
            </button>

            {allowApprove && permissions.showRejectAction && permissions.canReject && (
              <button
                type="button"
                onClick={() => {
                  setShowRejectPage(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                Reject Booking
              </button>
            )}

            {(allowApprove || allowEdit) &&
              permissions.showCancelAction &&
              permissions.canCancel &&
              permissions.normalizedStatus !== 'confirmed' && (
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(true)}
                  className="w-full h-9 px-3 rounded-lg border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                >
                  Cancel Booking
                </button>
              )}
          </section>
        </aside>
      </div>

      {/* Printable Invoice Preview Modal */}
      <OrderInvoiceModal
        isOpen={showInvoiceModal}
        onClose={() => setShowInvoiceModal(false)}
        orderId={formattedOrderId}
        pnr={formattedPnr}
        status={booking.status}
        createdAt={booking.createdAt}
        bookingDate={booking.bookingDate}
        timeSlot={timeSlot}
        attractionName={booking.attractionName || 'Booked Experience'}
        variant={booking.variant}
        city={booking.city ? `${booking.city}, ${computedCountry}` : undefined}
        customerName={booking.customerName || 'Lead Guest'}
        customerEmail={booking.customerEmail}
        customerPhone={booking.customerPhone}
        travelers={booking.travelers || 1}
        passengers={passengersList.map((p) => ({ name: p.name, type: p.type || 'Adult' }))}
        currency={displayCurrency}
        grossAmount={displayGrossAmount}
        notes={adminNotes}
      />

      {/* Policy-Aware Cancel Booking Modal */}
      <CancelBookingModal
        isOpen={showCancelConfirm}
        booking={booking}
        isSubmitting={isSubmittingTransition}
        onClose={() => setShowCancelConfirm(false)}
        onConfirmCancel={async (payload: CancelBookingPayload) => {
          const ok = await executeWorkflowTransition(
            {
              action: 'cancel',
              targetStatus: 'cancelled',
              reason: payload.reason,
              comment: payload.comment,
              refundMethod: payload.refundMethod,
              refundMethodLabel: payload.refundMethodLabel,
              refundAmount: payload.refundAmount,
              refundCurrency: payload.refundCurrency,
            },
            `Booking ${booking.pnr_number || booking.bookingRef} cancelled.`
          );
          if (ok) {
            setShowCancelConfirm(false);
          }
        }}
      />

      {/* Raise Escalation Modal */}
      <AnimatePresence>
        {showEscalationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Raise Escalation</h3>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Ref: {booking.bookingRef}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEscalationModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Priority
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Normal', 'High', 'Urgent'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setEscalationPriority(level)}
                        className={`h-[36px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          escalationPriority === level
                            ? level === 'Urgent'
                              ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                              : level === 'High'
                              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300'
                              : 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Escalation Details
                  </label>
                  <textarea
                    rows={4}
                    value={escalationReason}
                    onChange={(e) => setEscalationReason(e.target.value)}
                    placeholder="Describe the supplier issue, voucher delay, or customer request..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff5a00]/20 focus:border-[#ff5a00]"
                  />
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowEscalationModal(false)}
                  className="min-h-[38px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const reasonText = escalationReason.trim() || 'Escalated for operations review';
                    const escalationNote = `[ESCALATION - ${escalationPriority}] ${reasonText}`;
                    const mergedNotes = adminNotes.trim()
                      ? `${adminNotes.trim()}\n${escalationNote}`
                      : escalationNote;
                    setAdminNotes(mergedNotes);
                    onUpdateBooking({ ...booking, notes: mergedNotes });
                    setAuditLogs(prev => [
                      {
                        id: Date.now().toString(),
                        title: `Escalation raised (${escalationPriority}): ${reasonText}`,
                        time: 'Just now',
                        color: 'bg-amber-500',
                      },
                      ...prev,
                    ]);
                    setShowEscalationModal(false);
                    triggerToast(`${escalationPriority} priority escalation raised.`, 'success');
                  }}
                  className="min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-[#ff5a00] hover:bg-[#e85200] rounded-xl cursor-pointer shadow-xs"
                >
                  Submit Escalation
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modify Booking Modal */}
      <AnimatePresence>
        {showModifyModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                    <Edit className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Modify Booking</h3>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Ref: {booking.bookingRef}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModifyModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Variant
                  </label>
                  <input
                    type="text"
                    value={modifyVariant}
                    onChange={(e) => setModifyVariant(e.target.value)}
                    className="w-full h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Date of Travel
                    </label>
                    <input
                      type="text"
                      value={modifyDate}
                      onChange={(e) => setModifyDate(e.target.value)}
                      placeholder="e.g. 30 Jun 2026"
                      className="w-full h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Time Slot
                    </label>
                    <input
                      type="text"
                      value={modifyTimeSlot}
                      onChange={(e) => setModifyTimeSlot(e.target.value)}
                      placeholder="e.g. 11:30 AM"
                      className="w-full h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Travelers
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={modifyTravelers}
                    onChange={(e) => setModifyTravelers(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModifyModal(false)}
                  className="min-h-[38px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const updatedDate = modifyDate.trim() || booking.bookingDate;
                    const updatedSlot = modifyTimeSlot.trim() || timeSlot;
                    const updatedVariant = modifyVariant.trim() || booking.variant;
                    setTimeSlot(updatedSlot);
                    onUpdateBooking({
                      ...booking,
                      bookingDate: updatedDate,
                      timeslot: updatedSlot,
                      travelers: modifyTravelers,
                      variant: updatedVariant,
                    });
                    setAuditLogs(prev => [
                      {
                        id: Date.now().toString(),
                        title: `Booking modified (${updatedDate}, ${updatedSlot}, ${modifyTravelers} travelers)`,
                        time: 'Just now',
                        color: 'bg-blue-500',
                      },
                      ...prev,
                    ]);
                    setShowModifyModal(false);
                    triggerToast('Booking details updated successfully!', 'success');
                  }}
                  className="min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmBookingModal
        isOpen={showConfirmModal}
        booking={booking}
        timeSlot={timeSlot}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={async (attachedFiles) => {
          const ok = await executeWorkflowTransition(
            {
              action: 'confirm',
              targetStatus: 'confirmed',
              reason: 'Confirmed by operations',
              attachedVouchers: attachedFiles.map((f) => f.name),
            },
            attachedFiles.length > 0
              ? `Booking confirmed with ${attachedFiles.length} voucher${attachedFiles.length > 1 ? 's' : ''} attached!`
              : 'Booking confirmed successfully!'
          );
          if (ok) {
            setShowConfirmModal(false);
          }
        }}
      />

      <AllocateVendorModal 
        isOpen={showAllocateVendorModal} 
        onClose={() => setShowAllocateVendorModal(false)} 
        booking={booking}
        onSave={(allocation: VendorAllocationPayload) => {
          const formattedPayable = `${allocation.vendorCurrency} ${allocation.vendorPayable.toFixed(2)}`;
          onUpdateBooking({
            ...booking,
            vendorName: allocation.vendorName,
            vendorCurrency: allocation.vendorCurrency,
            vendorPayable: formattedPayable,
          });
          setAuditLogs(prev => [
            {
              id: Date.now().toString(),
              title: `Vendor allocated: ${allocation.vendorName} (${formattedPayable})`,
              time: 'Just now',
              color: 'bg-purple-500',
            },
            ...prev,
          ]);
          triggerToast(`Vendor ${allocation.vendorName} allocated (${formattedPayable})!`, 'success');
        }}
      />
    </div>
  );
}
