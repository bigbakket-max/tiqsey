import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, Copy, MoreVertical, AlertTriangle, User, Layers, Wallet, Receipt, Mail, Phone, MapPin, 
  Calendar, Clock, ChevronDown, ChevronUp, Plus, Ticket, Edit, CheckCircle2, 
  HelpCircle, FileText, Globe, Laptop, Info, ShieldCheck, X, RefreshCw, DollarSign, ExternalLink,
  CreditCard, Compass, Lightbulb, QrCode, Download, ShieldAlert, Check, Users, Coins, Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReferenceBadge } from './ReferenceBadge';
import { normalizeOrderId, normalizePnr } from '../utils/bookingReferences';
import { EurToInrTooltip } from './EurToInrTooltip';
import { OrderProgressBar } from './OrderProgressBar';
import { TicketQrCode } from './TicketQrCode';
import { AllocateVendorModal, VendorAllocationPayload } from './AllocateVendorModal';
import RejectBookingPage, { RejectBookingPayload } from './RejectBookingPage';
import ConfirmBookingModal from './ConfirmBookingModal';
import CancelBookingModal, { CancelBookingPayload } from './CancelBookingModal';
import ManageAllotmentModal, {
  AllotmentProgressRing,
  readLocalVouchers,
  writeLocalVouchers,
  type AllottedVoucher,
} from './ManageAllotmentModal';
import { downloadTicketVoucher } from '../../utils/ticketDownloader';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { useAuth } from '../../contexts/AuthContext';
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
  vouchers?: AllottedVoucher[];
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
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const {
    isSuperAdmin,
    canEdit: canEditBookings,
    canApprove: canApproveBookings,
    canManage: canManageBookings,
  } = useAdminPermission('bookings');
  const allowApprove = isSuperAdmin || canApproveBookings;
  const allowEdit = isSuperAdmin || canEditBookings;
  const allowAssign = canAssignAgentProp ?? (isSuperAdmin || canManageBookings);
  const currentActorMeta = {
    actorName: currentUser?.name?.trim() || currentUser?.email?.split('@')[0] || 'Admin',
    actorEmail: currentUser?.email || undefined,
    actorRole: currentUser?.agentRoleName || (isSuperAdmin ? 'Super Admin' : currentUser?.role || 'Agent'),
  };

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
  const [showManageAllotmentModal, setShowManageAllotmentModal] = useState(false);
  const [allottedVouchers, setAllottedVouchers] = useState<AllottedVoucher[]>(() => {
    if (Array.isArray(booking.vouchers) && booking.vouchers.length > 0) {
      return booking.vouchers;
    }
    return readLocalVouchers(booking.id);
  });
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const actionMenuRef = useRef<HTMLDivElement>(null);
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
      actorName: booking.customerName || 'System',
      actorEmail: booking.customerEmail || undefined,
      actorRole: booking.customerName ? 'Customer' : undefined,
    },
  ]);
  const [showAllHistory, setShowAllHistory] = useState(false);

  useEffect(() => {
    if (!showAllHistory) return;
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowAllHistory(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showAllHistory]);

  useEffect(() => {
    if (!showActionMenu) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setShowActionMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowActionMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showActionMenu]);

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

  useEffect(() => {
    if (Array.isArray(booking.vouchers)) {
      setAllottedVouchers(booking.vouchers);
    } else {
      setAllottedVouchers(readLocalVouchers(booking.id));
    }
  }, [booking.id, booking.vouchers]);

  const handleSaveAllotment = async (nextVouchers: AllottedVoucher[]) => {
    setAllottedVouchers(nextVouchers);
    writeLocalVouchers(booking.id, nextVouchers);
    onUpdateBooking({
      ...booking,
      vouchers: nextVouchers,
    });

    try {
      const { fetchJsonSafely } = await import('../../utils/safeFetch');
      await fetchJsonSafely(`/api/bookings/${encodeURIComponent(booking.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vouchers: nextVouchers }),
      });
    } catch {
      // Local fallback already persisted
    }

    setAuditLogs((prev) => [
      {
        id: `allotment-${Date.now()}`,
        title:
          nextVouchers.length > 0
            ? `Voucher allotment updated (${nextVouchers.length} voucher${nextVouchers.length === 1 ? '' : 's'} allotted)`
            : 'Voucher allotment cleared',
        time: 'Just now',
        color: nextVouchers.length > 0 ? 'bg-emerald-500' : 'bg-slate-400',
        ...currentActorMeta,
      },
      ...prev,
    ]);

    triggerToast(
      nextVouchers.length > 0
        ? `Saved ${nextVouchers.length} allotted voucher${nextVouchers.length === 1 ? '' : 's'} for ${booking.bookingRef}.`
        : 'Allotment cleared for this booking.',
      'success'
    );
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
        ? 'bg-orange-500'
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
      actorName: booking.customerName || 'System',
      actorEmail: booking.customerEmail || undefined,
      actorRole: booking.customerName ? 'Customer' : undefined,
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
              color: request.action === 'confirm' ? 'bg-emerald-500' : 'bg-rose-500',
              previousStatus: normalizeBookingStatus(booking.status),
              newStatus: normalizeBookingStatus(nextStatus),
              reason: request.reason,
              ...currentActorMeta,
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
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/30 uppercase tracking-wider">CONFIRMED</span>;
      case 'pending':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-orange-500/10 text-orange-600 dark:text-orange-300 border border-orange-200/60 dark:border-orange-500/30 uppercase tracking-wider">CONFIRMATION PENDING</span>;
      case 'completed':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-black bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-500/30 uppercase tracking-wider">
            COMPLETED
          </span>
        );
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-red-500/10 text-red-700 dark:text-red-300 border border-red-200/70 dark:border-red-500/30 uppercase tracking-wider">CANCELLED</span>;
      case 'rejected':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/30 uppercase tracking-wider">REJECTED</span>;
      case 'voucher_sent':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/30 uppercase tracking-wider">VOUCHER SENT</span>;
      case 'refund_processing':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-200/60 dark:border-amber-500/30 uppercase tracking-wider">REFUND PROCESSING</span>;
      case 'refunded':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-purple-500/10 text-purple-600 dark:text-purple-300 border border-purple-200/60 dark:border-purple-500/30 uppercase tracking-wider">REFUNDED</span>;
      case 'payment_due':
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-200/60 dark:border-amber-500/30 uppercase tracking-wider">PAYMENT DUE</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700 uppercase tracking-wider">{formatBookingStatusLabel(status).toUpperCase()}</span>;
    }
  };

  const normBookingStatus = permissions.normalizedStatus;
  const statusColors = {
    borderColor: normBookingStatus === 'confirmed' ? 'border-emerald-200/80 dark:border-emerald-500/30'
      : normBookingStatus === 'completed' ? 'border-sky-200/80 dark:border-sky-500/30'
      : normBookingStatus === 'cancelled' ? 'border-red-200/80 dark:border-red-500/30'
      : normBookingStatus === 'rejected' ? 'border-orange-200/80 dark:border-orange-500/30'
      : normBookingStatus === 'voucher_sent' ? 'border-indigo-200/80 dark:border-indigo-500/30'
      : normBookingStatus === 'refunded' ? 'border-purple-200/80 dark:border-purple-500/30'
      : 'border-amber-200/80 dark:border-amber-500/30',
    bgColor: normBookingStatus === 'confirmed' ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
      : normBookingStatus === 'completed' ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400'
      : normBookingStatus === 'cancelled' ? 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400'
      : normBookingStatus === 'rejected' ? 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400'
      : normBookingStatus === 'voucher_sent' ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-400'
      : normBookingStatus === 'refunded' ? 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400'
      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
    shadowColor: '',
    icon: <Ticket className="w-5 h-5" />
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

  return (
    <div 
      style={{ '--color-brand': '#5fa6d9' } as React.CSSProperties}
      className="space-y-6 w-full pb-24 md:pb-16 px-1 sm:px-4 md:px-6 font-sans text-slate-800 dark:text-slate-100"
    >
      
      {/* Toast alert */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-16 md:top-4 right-4 left-4 sm:left-auto z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-sans"
          >
            {toastType === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />}
            {toastType === 'info' && <Info className="w-5 h-5 text-blue-500 shrink-0" />}
            {toastType === 'error' && <AlertTriangle className="w-5 h-5 text-brand shrink-0" />}
            <span className="text-xs font-semibold">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation / Header Area */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 min-h-[36px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Bookings List</span>
        </button>
      </div>

      {/* ORDER PROGRESS / STATUS BAR */}
      <OrderProgressBar
        status={booking.status}
        createdAt={booking.createdAt}
        bookingDate={booking.bookingDate}
        currency={booking.paymentCurrency || 'USD'}
        totalAmount={
          booking.paymentPrice !== undefined
            ? Number(booking.paymentPrice)
            : Number(booking.totalPrice || 0)
        }
        collectedAmount={booking.collectedAmount}
        vendorName={booking.vendorName}
        actions={(() => {
          const isTerminalStatus =
            permissions.normalizedStatus !== 'pending' &&
            permissions.normalizedStatus !== 'confirmed' &&
            permissions.normalizedStatus !== 'completed';
          const isModifiableStatus = !isTerminalStatus;

          const canConfirmNow = allowApprove && permissions.showConfirmButton && permissions.canConfirm;
          const confirmLockReason =
            !permissions.showConfirmButton || !permissions.canConfirm
              ? permissions.confirmBlockedReason || `Confirm is not permitted for ${permissions.statusLabel} bookings.`
              : 'You do not have permission to confirm bookings.';

          const canCancelNow = (allowApprove || allowEdit) && permissions.showCancelAction && permissions.canCancel;
          const cancelLockReason =
            !permissions.showCancelAction || !permissions.canCancel
              ? permissions.cancelBlockedReason || `Cancel is not permitted for ${permissions.statusLabel} bookings.`
              : 'You do not have permission to cancel bookings.';

          const canModifyNow = allowEdit && isModifiableStatus;
          const modifyLockReason = !isModifiableStatus
            ? `Modify is not permitted for ${permissions.statusLabel} bookings.`
            : 'You do not have permission to modify bookings.';

          const renderLockedButton = (label: string, reason: string) => (
            <span
              tabIndex={0}
              title={reason}
              aria-label={`${label} (locked: ${reason})`}
              className="relative inline-flex group outline-none focus-visible:ring-2 focus-visible:ring-[#0b66f5]/40 rounded-lg"
            >
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-slate-400 dark:text-slate-500 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-not-allowed pointer-events-none"
              >
                <Lock className="w-3 h-3 shrink-0" />
                {label}
              </button>
              <span
                role="tooltip"
                className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus:opacity-100 group-focus:visible transition-all duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-slate-700 text-white text-[11px] font-medium leading-snug whitespace-nowrap max-w-[260px] text-center shadow-lg z-50"
              >
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                  <span>{reason}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 dark:bg-slate-800 border-r border-b border-slate-800 dark:border-slate-700 rotate-45"
                />
              </span>
            </span>
          );

          return (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                {isTerminalStatus ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    <span className="truncate">
                      Booking actions locked for{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {permissions.statusLabel}
                      </span>{' '}
                      status
                    </span>
                  </>
                ) : (
                  <span className="truncate">
                    Booking actions ·{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {permissions.statusLabel}
                    </span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Confirm Booking */}
                {canConfirmNow ? (
                  <button
                    type="button"
                    disabled={isSubmittingTransition}
                    onClick={() => setShowConfirmModal(true)}
                    className="h-9 px-3.5 rounded-lg bg-[#ff5a00] hover:bg-[#e85200] active:scale-[0.98] disabled:opacity-60 text-white text-xs font-semibold tracking-[-0.01em] inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Confirm Booking
                  </button>
                ) : (
                  renderLockedButton('Confirm Booking', confirmLockReason)
                )}

                {/* Cancel Booking */}
                {canCancelNow ? (
                  <button
                    type="button"
                    disabled={isSubmittingTransition}
                    onClick={() => setShowCancelConfirm(true)}
                    className="h-9 px-3.5 rounded-lg bg-red-600 hover:bg-red-700 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-semibold tracking-[-0.01em] inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Cancel Booking
                  </button>
                ) : (
                  renderLockedButton('Cancel Booking', cancelLockReason)
                )}

                {/* Modify booking */}
                {canModifyNow ? (
                  <button
                    type="button"
                    onClick={() => {
                      setModifyDate(booking.bookingDate || '');
                      setModifyTimeSlot(booking.timeslot || timeSlot || '');
                      setModifyTravelers(booking.travelers || 1);
                      setModifyVariant(booking.variant || '');
                      setShowModifyModal(true);
                    }}
                    className="h-9 px-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b66f5]/40"
                  >
                    Modify booking
                  </button>
                ) : (
                  renderLockedButton('Modify booking', modifyLockReason)
                )}

                {/* Raise escalation */}
                <button
                  type="button"
                  onClick={() => {
                    setEscalationPriority('High');
                    setEscalationReason('');
                    setShowEscalationModal(true);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b66f5]/40"
                >
                  Raise escalation
                </button>

                {/* More actions kebab menu */}
                <div className="relative" ref={actionMenuRef}>
                  <button
                    type="button"
                    aria-label="More booking actions"
                    aria-expanded={showActionMenu}
                    aria-haspopup="menu"
                    onClick={() => setShowActionMenu(prev => !prev)}
                    className={`w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border transition-colors inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b66f5]/40 ${
                      showActionMenu
                        ? 'border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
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
                        transition={{ duration: 0.14, ease: 'easeOut' }}
                        className="absolute right-0 top-full mt-2 w-[236px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_14px_40px_-6px_rgba(15,23,42,0.16)] p-1.5 z-40"
                      >
                        <div className="flex flex-col gap-0.5">
                          {/* Reject Booking is ONLY shown for Confirmation Pending */}
                          {allowApprove && permissions.showRejectAction && permissions.canReject && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowActionMenu(false);
                                setShowRejectPage(true);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-semibold text-orange-700 dark:text-orange-400 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 transition-colors cursor-pointer"
                            >
                              Reject Booking
                            </button>
                          )}

                          {/* Move to Payment Due (disabled) — shown for Completed & Confirmation Pending menus */}
                          {(permissions.normalizedStatus === 'completed' || permissions.normalizedStatus === 'pending') && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled
                              className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-400 dark:text-slate-500 cursor-not-allowed"
                            >
                              Move to Payment Due
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowActionMenu(false);
                              setAuditLogs(prev => [
                                {
                                  id: Date.now().toString(),
                                  title: `TMS sync retriggered for ${booking.bookingRef}`,
                                  time: formatAuditTimestamp(new Date().toISOString()),
                                  color: 'bg-sky-500',
                                  ...currentActorMeta,
                                },
                                ...prev,
                              ]);
                              triggerToast(`TMS retriggered for ${booking.bookingRef}.`, 'info');
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
          );
        })()}
      />

      {/* 1. ORDER SUMMARY CARD & PAYMENTS LEDGER */}
      {(() => {
        const orderCurrency = (booking.paymentCurrency || 'USD').toUpperCase();
        const orderAmount =
          booking.paymentPrice !== undefined ? Number(booking.paymentPrice) : Number(booking.totalPrice || 0);
        const orderIdValue = normalizeOrderId(booking.order_number || booking.orderId, booking.id);
        const normStatus = normalizeBookingStatus(booking.status);
        const isCancelled = normStatus === 'cancelled';
        const isRejected = normStatus === 'rejected';
        const isCompleted = normStatus === 'completed';
        const isRefunded = normStatus === 'refunded';
        const isVoided = isCancelled || isRejected || isRefunded;

        const formatAmount = (value: number) => {
          try {
            return new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: orderCurrency,
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(value);
          } catch {
            return `${orderCurrency} ${value.toFixed(2)}`;
          }
        };

        const paymentStatusMeta = isCancelled
          ? {
              label: 'Cancelled',
              pillCls:
                'bg-red-500/10 text-red-700 dark:text-red-300 border-red-200/80 dark:border-red-500/30',
              sub: 'Order cancelled',
            }
          : isRejected
          ? {
              label: 'Rejected',
              pillCls:
                'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-200/80 dark:border-orange-500/30',
              sub: 'Order rejected',
            }
          : isRefunded
          ? {
              label: 'Refunded',
              pillCls:
                'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-500/30',
              sub: 'Amount returned',
            }
          : isCompleted
          ? {
              label: 'Completed',
              pillCls:
                'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
              sub: '100% collected',
            }
          : {
              label: 'Paid',
              pillCls:
                'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
              sub: '100% collected',
            };

        const paymentRef = 'dUqvQdv95nm';
        const transactionId = 'chk_d99p9h7hhjpr05ekuh80';
        const paymentDateLabel = booking.createdAt
          ? String(booking.createdAt).replace(/\s+\d{1,2}:\d{2}(\s*[AP]M)?$/i, '')
          : booking.bookingDate || 'Recorded';

        return (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {/* Header Row */}
            <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Receipt className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    Order Summary
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    Financial overview and captured payment history
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                <div className="sm:text-right">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Gross Total
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight leading-tight">
                    <EurToInrTooltip
                      amount={orderAmount}
                      bookingDate={booking.bookingDate}
                      currency={orderCurrency}
                    >
                      {formatAmount(orderAmount)}
                    </EurToInrTooltip>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPayments(!showPayments)}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <span>{showPayments ? 'Hide Payments' : 'View Payments'}</span>
                  {showPayments ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Clean Hairline-Divided Summary Strip (No Nested Card Boxes) */}
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[minmax(250px,1.75fr)_minmax(140px,1.05fr)_minmax(160px,1.15fr)_minmax(75px,0.5fr)_minmax(125px,0.9fr)_minmax(120px,0.85fr)] px-5 sm:px-6 py-5 gap-x-5 gap-y-5">
              {/* Order ID */}
              <div className="col-span-2 sm:col-span-1 flex flex-col gap-1.5 min-w-0">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Order ID
                </dt>
                <dd className="min-w-0 overflow-x-auto">
                  <ReferenceBadge
                    label="Order ID"
                    value={orderIdValue}
                    tone="order"
                    size="md"
                    hideLabel
                    className="self-start w-fit"
                    onCopy={(val) => triggerToast(`Order ID copied: ${val}`, 'info')}
                  />
                </dd>
              </div>

              {/* Booked By */}
              <div className="flex flex-col gap-1 min-w-0 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-5">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Booked By
                </dt>
                <dd className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                  {booking.customerName || 'Lead Guest'}
                </dd>
              </div>

              {/* Created At */}
              <div className="flex flex-col gap-1 min-w-0 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-5">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Created At
                </dt>
                <dd className="text-[13px] font-semibold text-slate-900 dark:text-white font-mono tabular-nums truncate">
                  {booking.createdAt || '—'}
                </dd>
              </div>

              {/* Bookings Count */}
              <div className="flex flex-col gap-1 min-w-0 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-5">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Bookings
                </dt>
                <dd className="text-[13px] font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                  1
                </dd>
              </div>

              {/* Payment Status */}
              <div className="flex flex-col gap-1 min-w-0 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-5">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Payment Status
                </dt>
                <dd className="flex flex-col items-start gap-0.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold leading-none ${paymentStatusMeta.pillCls}`}
                  >
                    {paymentStatusMeta.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {paymentStatusMeta.sub}
                  </span>
                </dd>
              </div>

              {/* Collected Amount */}
              <div className="flex flex-col gap-1 min-w-0 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-5">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isVoided ? 'Original Paid' : 'Collected'}
                </dt>
                <dd className="text-[13px] font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                  <EurToInrTooltip
                    amount={orderAmount}
                    bookingDate={booking.bookingDate}
                    currency={orderCurrency}
                  >
                    {formatAmount(orderAmount)}
                  </EurToInrTooltip>
                </dd>
              </div>
            </dl>

            {/* Full-Width Payment Transactions Ledger */}
            <AnimatePresence initial={false}>
              {showPayments && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="overflow-hidden border-t border-slate-200/80 dark:border-slate-800"
                >
                  {/* Ledger Subheader */}
                  <div className="px-5 sm:px-6 py-2.5 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Payment Transactions
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        1 transaction
                      </span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:inline">
                      {orderCurrency}
                    </span>
                  </div>

                  {/* Desktop Table (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 pl-6 pr-3 font-medium">Payment</th>
                          <th className="py-2.5 px-3 font-medium">Amount</th>
                          <th className="py-2.5 px-3 font-medium">Status</th>
                          <th className="py-2.5 px-3 font-medium">Method</th>
                          <th className="py-2.5 px-3 font-medium">Payment Ref</th>
                          <th className="py-2.5 px-3 font-medium">Transaction ID</th>
                          <th className="py-2.5 pl-3 pr-6 font-medium text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="py-3.5 pl-6 pr-3 whitespace-nowrap">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              Payment 1
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                              {paymentDateLabel}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            <EurToInrTooltip
                              amount={orderAmount}
                              bookingDate={booking.bookingDate}
                              currency={orderCurrency}
                            >
                              {formatAmount(orderAmount)}
                            </EurToInrTooltip>
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${paymentStatusMeta.pillCls}`}
                            >
                              {isVoided ? paymentStatusMeta.label : 'Successful'}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            TazapayV2
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void copyToClipboard(paymentRef, 'Payment Ref')}
                              title="Click to copy Payment Ref"
                              className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-200 hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer"
                            >
                              <span>{paymentRef}</span>
                              <Copy className="w-3 h-3 text-slate-400" />
                            </button>
                          </td>
                          <td className="py-3.5 px-3">
                            <button
                              type="button"
                              onClick={() => void copyToClipboard(transactionId, 'Transaction ID')}
                              title="Click to copy Transaction ID"
                              className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer"
                            >
                              <span className="truncate max-w-[190px]">{transactionId}</span>
                              <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                            </button>
                          </td>
                          <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setShowPaymentDetails(!showPaymentDetails)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              <span>{showPaymentDetails ? 'Hide' : 'Details'}</span>
                              {showPaymentDetails ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Row (< md) */}
                  <div className="md:hidden px-5 py-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">Payment 1</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {paymentDateLabel} · TazapayV2
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-bold tabular-nums text-sm text-slate-900 dark:text-white">
                          <EurToInrTooltip
                            amount={orderAmount}
                            bookingDate={booking.bookingDate}
                            currency={orderCurrency}
                          >
                            {formatAmount(orderAmount)}
                          </EurToInrTooltip>
                        </p>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold mt-1 ${paymentStatusMeta.pillCls}`}
                        >
                          {isVoided ? paymentStatusMeta.label : 'Successful'}
                        </span>
                      </div>
                    </div>

                    <dl className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-400">Payment Ref</dt>
                        <dd>
                          <button
                            type="button"
                            onClick={() => void copyToClipboard(paymentRef, 'Payment Ref')}
                            className="inline-flex items-center gap-1 font-mono text-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            <span>{paymentRef}</span>
                            <Copy className="w-3 h-3 text-slate-400" />
                          </button>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-400 shrink-0">Transaction ID</dt>
                        <dd className="min-w-0">
                          <button
                            type="button"
                            onClick={() => void copyToClipboard(transactionId, 'Transaction ID')}
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-700 dark:text-slate-300 max-w-full cursor-pointer"
                          >
                            <span className="truncate">{transactionId}</span>
                            <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                          </button>
                        </dd>
                      </div>
                    </dl>

                    <button
                      type="button"
                      onClick={() => setShowPaymentDetails(!showPaymentDetails)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer pt-1"
                    >
                      <span>{showPaymentDetails ? 'Hide gateway details' : 'Show gateway details'}</span>
                      {showPaymentDetails ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Expandable Gateway / Advanced Details Strip */}
                  <AnimatePresence initial={false}>
                    {showPaymentDetails && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                      >
                        <dl className="px-5 sm:px-6 py-3.5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                          <div>
                            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              Gateway
                            </dt>
                            <dd className="font-semibold text-slate-800 dark:text-slate-200">
                              Stripe
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              Card Details
                            </dt>
                            <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                              <CreditCard className="w-3.5 h-3.5 text-[#0b66f5]" />
                              <span>•••• 4242</span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              IP Address
                            </dt>
                            <dd className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                              192.168.1.1
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                              Settlement
                            </dt>
                            <dd className="font-semibold text-slate-800 dark:text-slate-200">
                              {isVoided ? 'Adjusted' : 'Captured'}
                            </dd>
                          </div>
                        </dl>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        );
      })()}

      {/* 3. ACTIVE BOOKING CARD */}
      <section
        aria-label="Booking details"
        className="relative bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
      >
        {/* Header: Title, inline status & quiet metadata + actions */}
        <div className="px-5 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border ${statusColors.bgColor} ${statusColors.borderColor} flex items-center justify-center shrink-0 mt-0.5`}
            >
              {statusColors.icon}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[17px] font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  {booking.attractionName || 'Acropolis of Athens Entry Tickets | Skip-The-Line Admission Tickets'}
                </h2>
                <StatusBadge status={booking.status} />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span>Variant: {booking.variant || 'Acropolis of Athens General Admission Tickets'}</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span>Direct Booking</span>
                {permissions.normalizedStatus === 'completed' && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-sky-700 dark:text-sky-400 font-medium">
                      Travelled{' '}
                      {(() => {
                        const raw = String(booking.bookingDate || '').trim();
                        if (!raw) return 'Scheduled';
                        const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
                        if (iso) {
                          const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12));
                          return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
                        }
                        return raw;
                      })()}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Hairline-divided Booking Specs Strip (no nested cards) */}
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[minmax(205px,1.4fr)_minmax(80px,0.55fr)_minmax(125px,0.85fr)_minmax(125px,0.85fr)_minmax(125px,0.85fr)_minmax(145px,1fr)] border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
          <div className="col-span-2 sm:col-span-1 px-5 sm:px-6 py-4 flex flex-col justify-between gap-1.5 min-w-0">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">PNR</dt>
            <dd className="min-w-0 overflow-x-auto">
              <ReferenceBadge
                label="PNR"
                value={booking.pnr_number || booking.bookingRef || 'BKWDWDOLOCH7'}
                tone="pnr"
                size="md"
                hideLabel
                className="self-start w-fit"
                onCopy={(val) => triggerToast(`PNR copied: ${val}`, 'info')}
              />
            </dd>
          </div>

          <div className="px-5 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 flex flex-col justify-between gap-1">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Travelers</dt>
            <dd className="text-[13px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {booking.travelers || 2}
            </dd>
          </div>

          <div className="px-5 py-4 border-t border-l sm:border-t-0 border-slate-200/70 dark:border-slate-800 flex flex-col justify-between gap-1">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Date of Travel</dt>
            <dd className="text-[13px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
              {booking.bookingDate || '30 Jun 2026'}
            </dd>
          </div>

          <div className="px-5 py-4 border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800 flex flex-col justify-between gap-1">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">End Date</dt>
            <dd className="text-[13px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
              {booking.bookingDate || '30 Jun 2026'}
            </dd>
          </div>

          <div className="px-5 py-4 border-t border-l lg:border-t-0 border-slate-200/70 dark:border-slate-800 flex flex-col justify-between gap-1 min-w-0">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time Slot</dt>
            <dd className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-900 dark:text-white min-w-0">
              {isEditingTimeSlot ? (
                <input
                  type="text"
                  value={timeSlot}
                  onChange={e => setTimeSlot(e.target.value)}
                  onBlur={() => {
                    setIsEditingTimeSlot(false);
                    const cleaned = timeSlot.trim() || 'Flexible';
                    setTimeSlot(cleaned);
                    if (cleaned !== (booking.timeslot || 'Flexible')) {
                      onUpdateBooking({ ...booking, timeslot: cleaned });
                      triggerToast('Time slot updated.', 'success');
                    }
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  className="w-full rounded-md border border-[#0b66f5] bg-white dark:bg-slate-800 text-xs px-2 py-0.5 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/25"
                  autoFocus
                />
              ) : (
                <>
                  <span className="truncate">{timeSlot}</span>
                  {allowEdit && (
                    <button
                      type="button"
                      onClick={() => setIsEditingTimeSlot(true)}
                      className="text-[#0b66f5] dark:text-blue-400 hover:underline text-xs font-medium shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </>
              )}
            </dd>
          </div>

          {(() => {
            const displayCurr = booking.paymentCurrency || 'USD';
            const displayAmt = booking.paymentPrice !== undefined ? booking.paymentPrice : (booking.totalPrice || 66);
            return (
              <div className="col-span-2 sm:col-span-1 px-5 sm:pr-6 py-4 border-t lg:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 flex flex-col justify-between gap-0.5 lg:items-end lg:text-right">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Booking Total</dt>
                <dd className="text-[13px] font-bold font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                  <EurToInrTooltip amount={displayAmt} bookingDate={booking.bookingDate} currency={displayCurr}>
                    {displayCurr} {Number(displayAmt).toFixed(2)}
                  </EurToInrTooltip>
                </dd>
                <dd className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  Net {displayCurr} {Number(displayAmt).toFixed(2)}
                </dd>
              </div>
            );
          })()}
        </dl>

        {/* Assigned Booking Agent — Flat hairline-separated row */}
        <div className="border-t border-slate-100 dark:border-slate-800 px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Assigned Booking Agent
              </p>
              <p
                className={`text-[13px] truncate ${
                  booking.assignedAgentName || booking.assignedAgentEmail
                    ? 'font-semibold text-slate-900 dark:text-white'
                    : 'font-medium text-slate-600 dark:text-slate-300'
                }`}
              >
                {booking.assignedAgentName
                  ? `${booking.assignedAgentName}${booking.assignedAgentEmail ? ` (${booking.assignedAgentEmail})` : ''}`
                  : booking.assignedAgentEmail || 'Unassigned — All managers can view'}
              </p>
            </div>
          </div>

          {allowAssign && onAssignAgent && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <select
                value={selectedAssigneeId}
                onChange={(e) => setSelectedAssigneeId(e.target.value)}
                disabled={assignBusy}
                aria-label="Assign booking to agent"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/25 focus:border-[#0b66f5]"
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
                          title: res.assignedAgentName ? 'Booking Agent Assigned' : 'Booking Assignment Cleared',
                          time: formatAuditTimestamp(),
                          color: res.assignedAgentName ? 'bg-sky-500' : 'bg-slate-400',
                          reason: res.assignedAgentName
                            ? `Assigned to ${res.assignedAgentName}`
                            : 'Assignment cleared',
                          ...currentActorMeta,
                        },
                        ...prev,
                      ]);
                    }
                  } finally {
                    setAssignBusy(false);
                  }
                }}
                className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {assignBusy ? 'Saving...' : 'Assign Agent'}
              </button>
            </div>
          )}
        </div>

        {/* Booking Contents Ledger Section */}
        <div className="border-t border-slate-100 dark:border-slate-800">
          <div className="px-5 sm:px-6 py-3 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/30 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-baseline gap-2 min-w-0">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                Booking Contents
              </h4>
              <span className="text-xs text-slate-400 dark:text-slate-500">1 line item</span>
            </div>
            <button
              type="button"
              onClick={() => triggerToast("Directing to package configurations and inventory allocations edit panel...", "info")}
              className="text-[#0b66f5] dark:text-blue-400 text-xs font-semibold hover:underline cursor-pointer shrink-0"
            >
              Edit
            </button>
          </div>

          {(() => {
            const displayCurr = booking.paymentCurrency || 'USD';
            const units = booking.travelers || 1;
            const currentPrice = booking.paymentPrice !== undefined ? booking.paymentPrice : (booking.totalPrice || 66);
            const pricePerUnit = currentPrice / units;
            const discountPercent = 6;
            const struckThroughPrice = currentPrice * 1.06;

            return (
              <>
                {/* Mobile Stacked View (< md) */}
                <div className="md:hidden px-5 py-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Adult</p>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-md tabular-nums">
                      -{discountPercent}% off
                    </span>
                  </div>
                  <dl className="grid grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Units</dt>
                      <dd className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                        {units}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Unit Price</dt>
                      <dd className="font-mono font-medium text-slate-700 dark:text-slate-300 mt-0.5 tabular-nums">
                        {displayCurr} {pricePerUnit.toFixed(2)}
                      </dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Total</dt>
                      <dd className="mt-0.5">
                        <span className="block line-through text-slate-400 dark:text-slate-500 font-mono text-[10px] tabular-nums">
                          {displayCurr} {struckThroughPrice.toFixed(2)}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                          {displayCurr} {currentPrice.toFixed(2)}
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Desktop Ledger Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pl-6 pr-4 font-medium text-left">Inventory Type</th>
                        <th className="py-2.5 px-4 font-medium text-right">Units</th>
                        <th className="py-2.5 px-4 font-medium text-right">Unit Price</th>
                        <th className="py-2.5 px-4 font-medium text-right">Discount</th>
                        <th className="py-2.5 pl-4 pr-6 font-medium text-right">Total Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                        <td className="py-3.5 pl-6 pr-4 text-[13px] font-semibold text-slate-900 dark:text-white">
                          Adult
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[13px] text-slate-700 dark:text-slate-300">
                          {units}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[13px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {displayCurr} {pricePerUnit.toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold tabular-nums">
                            -{discountPercent}%
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                          <span className="line-through text-slate-400 dark:text-slate-500 font-mono tabular-nums text-[11px] mr-2">
                            {displayCurr} {struckThroughPrice.toFixed(2)}
                          </span>
                          <span className="text-[13px] font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                            {displayCurr} {currentPrice.toFixed(2)}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </div>
      </section>

        {/* BOOKING LEVEL INFORMATION CARD */}
        {(() => {
          const rawCity = (booking.city || '').trim();
          const cityLower = rawCity.toLowerCase();
          const country = (() => {
            if (cityLower.includes('paris')) return 'France';
            if (cityLower.includes('sydney') || cityLower.includes('melbourne')) return 'Australia';
            if (cityLower.includes('singapore')) return 'Singapore';
            if (cityLower.includes('tokyo') || cityLower.includes('osaka') || cityLower.includes('kyoto')) return 'Japan';
            if (cityLower.includes('barcelona') || cityLower.includes('madrid')) return 'Spain';
            if (cityLower.includes('amsterdam')) return 'Netherlands';
            if (cityLower.includes('london') || cityLower.includes('edinburgh')) return 'United Kingdom';
            if (cityLower.includes('new york') || cityLower.includes('usa') || cityLower.includes('san diego') || cityLower.includes('las vegas') || cityLower.includes('orlando')) return 'United States';
            if (cityLower.includes('rome') || cityLower.includes('florence') || cityLower.includes('venice') || cityLower.includes('milan')) return 'Italy';
            if (cityLower.includes('dubai') || cityLower.includes('abu dhabi')) return 'United Arab Emirates';
            if (cityLower.includes('bangkok') || cityLower.includes('phuket') || cityLower.includes('pattaya')) return 'Thailand';
            if (cityLower.includes('bali')) return 'Indonesia';
            if (cityLower.includes('athens')) return 'Greece';
            if (cityLower.includes('istanbul')) return 'Turkey';
            if (cityLower.includes('lisbon')) return 'Portugal';
            if (cityLower.includes('zurich') || cityLower.includes('geneva')) return 'Switzerland';
            if (cityLower.includes('prague')) return 'Czech Republic';
            if (cityLower.includes('vienna')) return 'Austria';
            if (cityLower.includes('berlin') || cityLower.includes('munich')) return 'Germany';
            return 'International';
          })();
          const displayCurr = booking.paymentCurrency || 'USD';

          return (
            <section
              aria-label="Booking level information"
              className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              <div className="px-5 sm:px-6 py-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                    Booking Level Information
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Destination and regional details
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 lg:grid-cols-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
                <div className="px-5 sm:px-6 py-4 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">City</dt>
                  <dd
                    className={`text-[13px] truncate ${
                      rawCity
                        ? 'font-semibold text-slate-900 dark:text-white'
                        : 'font-medium text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {rawCity || 'Not specified'}
                  </dd>
                </div>

                <div className="px-5 py-4 border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    State / Region
                  </dt>
                  <dd className="text-[13px] font-medium text-slate-400 dark:text-slate-500 truncate">
                    Not specified
                  </dd>
                </div>

                <div className="px-5 sm:px-6 py-4 border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Country</dt>
                  <dd className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                    {country}
                  </dd>
                </div>

                <div className="px-5 sm:pr-6 py-4 border-t lg:border-t-0 border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Billing Currency
                  </dt>
                  <dd className="text-[13px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {displayCurr}
                  </dd>
                </div>
              </dl>
            </section>
          );
        })()}

        {/* 4. CUSTOMER INFORMATION & PASSENGER DETAILS CARD */}
        {(() => {
          const primaryEmail = booking.customerEmail || '';
          const primaryPhone = booking.customerPhone || '';
          const totalTravelers = booking.travelers || passengersList.length || 0;

          const computeAge = (dobString?: string): number | null => {
            if (!dobString) return null;
            const dob = new Date(dobString);
            if (isNaN(dob.getTime())) return null;
            const today = new Date();
            let age = today.getFullYear() - dob.getFullYear();
            const m = today.getMonth() - dob.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
              age--;
            }
            return age >= 0 ? age : null;
          };

          const formatType = (value?: string) => {
            if (!value) return 'Adult';
            return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
          };

          const splitPhoneParts = (phoneCode?: string, rawPhone?: string): { code: string; number: string } => {
            const explicitCode = (phoneCode || '').trim();
            const phoneStr = (rawPhone || '').trim();

            if (!explicitCode && !phoneStr) {
              return { code: '', number: '' };
            }

            // If rawPhone starts with an explicit +CC followed by a separator (space/dash/paren)
            const matched = phoneStr.match(/^(\+\d{1,3})[\s\-]+(.+)$/);
            if (matched) {
              return {
                code: explicitCode || matched[1],
                number: matched[2].trim(),
              };
            }

            // If both exist and rawPhone redundantly repeats the explicitCode prefix
            if (explicitCode && phoneStr.startsWith(explicitCode)) {
              const stripped = phoneStr.slice(explicitCode.length).replace(/^[\s\-]+/, '').trim();
              return { code: explicitCode, number: stripped };
            }

            return {
              code: explicitCode,
              number: phoneStr,
            };
          };

          return (
            <section
              aria-label="Customer information and passenger details"
              className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                      Customer Information &amp; Passenger Details
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Primary guest contact and passenger manifest
                    </p>
                  </div>
                </div>

                {allowEdit && (
                  <button
                    type="button"
                    onClick={() => setIsAddingPassenger(prev => !prev)}
                    className="h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b66f5]/40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Passenger</span>
                  </button>
                )}
              </div>

              {/* Primary Guest Summary Strip (hairline-divided, no nested cards) */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
                <div className="px-5 sm:px-6 py-4 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Travelers</dt>
                  <dd className="text-[13px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {totalTravelers}
                  </dd>
                </div>

                <div className="px-5 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Primary Guest
                  </dt>
                  <dd className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                    {booking.customerName || 'Not specified'}
                  </dd>
                </div>

                <div className="px-5 sm:px-6 py-4 border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Email</dt>
                  <dd className="min-w-0">
                    {primaryEmail ? (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(primaryEmail, 'Customer email copied')}
                        title={`Copy ${primaryEmail}`}
                        className="group inline-flex items-center gap-1.5 max-w-full text-[13px] font-semibold text-slate-900 dark:text-white hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0b66f5] dark:group-hover:text-blue-400 shrink-0" />
                        <span className="truncate">{primaryEmail}</span>
                        <Copy className="w-3 h-3 text-slate-300 dark:text-slate-600 group-hover:text-[#0b66f5] dark:group-hover:text-blue-400 shrink-0" />
                      </button>
                    ) : (
                      <span className="text-[13px] font-medium text-slate-400 dark:text-slate-500">
                        Not specified
                      </span>
                    )}
                  </dd>
                </div>

                <div className="px-5 sm:pr-6 py-4 border-t lg:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Phone</dt>
                  <dd className="min-w-0">
                    {primaryPhone ? (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(primaryPhone, 'Customer phone copied')}
                        title={`Copy ${primaryPhone}`}
                        className="group inline-flex items-center gap-1.5 max-w-full text-[13px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0b66f5] dark:group-hover:text-blue-400 shrink-0" />
                        <span className="truncate">{primaryPhone}</span>
                        <Copy className="w-3 h-3 text-slate-300 dark:text-slate-600 group-hover:text-[#0b66f5] dark:group-hover:text-blue-400 shrink-0" />
                      </button>
                    ) : (
                      <span className="text-[13px] font-medium text-slate-400 dark:text-slate-500">
                        Not specified
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Inline Add Passenger Form (flat tinted band) */}
              <AnimatePresence initial={false}>
                {isAddingPassenger && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50"
                  >
                    <div className="px-5 sm:px-6 py-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                          Add New Passenger
                        </h4>
                        <button
                          type="button"
                          aria-label="Close add passenger form"
                          onClick={() => setIsAddingPassenger(false)}
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
                            onChange={e => setNewPassengerName(e.target.value)}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/25 focus:border-[#0b66f5]"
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
                            onChange={e => setNewPassengerEmail(e.target.value)}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/25 focus:border-[#0b66f5]"
                            placeholder="e.g. john@example.com"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Passenger Type
                          </label>
                          <select
                            value={newPassengerType}
                            onChange={e => setNewPassengerType(e.target.value as 'Adult' | 'Child')}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/25 focus:border-[#0b66f5]"
                          >
                            <option value="Adult">Adult</option>
                            <option value="Child">Child</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsAddingPassenger(false)}
                          className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
                          className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Save Passenger
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Manifest Subheader */}
              <div className="border-t border-slate-100 dark:border-slate-800 px-5 sm:px-6 py-3 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/30 border-b">
                <div className="flex items-baseline gap-2 min-w-0">
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                    Passenger Manifest
                  </h4>
                  <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                    {passengersList.length} {passengersList.length === 1 ? 'passenger' : 'passengers'}
                  </span>
                </div>
              </div>

              {/* Mobile Stacked Manifest (< md) */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {passengersList.length === 0 ? (
                  <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                    No passengers registered yet.
                  </p>
                ) : (
                  passengersList.map((pass, index) => {
                    const age = computeAge(pass.dob);
                    const email = pass.email || (index === 0 ? primaryEmail : '');
                    const { code: phoneCode, number: phoneNumber } = splitPhoneParts(
                      pass.phoneCode,
                      pass.phone || (index === 0 ? primaryPhone : '')
                    );
                    const typeLabel = formatType(pass.type);
                    const genderLabel = pass.gender ? formatType(pass.gender) : '';

                    return (
                      <div key={pass.id || index} className="px-5 py-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                              {pass.name}
                            </span>
                            {index === 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                                Primary
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => triggerToast(`Passport details noted for passenger ${index + 1}.`, 'info')}
                            className="text-[#0b66f5] dark:text-blue-400 text-xs font-semibold hover:underline cursor-pointer whitespace-nowrap shrink-0"
                          >
                            + Add Passport
                          </button>
                        </div>

                        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                          <div>
                            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Type</dt>
                            <dd className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">
                              {typeLabel}
                              {genderLabel ? ` · ${genderLabel}` : ''}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Age / DOB</dt>
                            <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                              {age !== null ? `${age} yrs` : '—'}
                              {pass.dob ? ` · ${pass.dob}` : ''}
                            </dd>
                          </div>
                          {email && (
                            <div className="col-span-2 min-w-0">
                              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Email</dt>
                              <dd className="text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                                {email}
                              </dd>
                            </div>
                          )}
                          {(phoneCode || phoneNumber) && (
                            <>
                              {phoneCode && (
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Country Code</dt>
                                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                                    {phoneCode}
                                  </dd>
                                </div>
                              )}
                              {phoneNumber && (
                                <div className={`${phoneCode ? '' : 'col-span-2'} min-w-0`}>
                                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Phone</dt>
                                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                                    {phoneNumber}
                                  </dd>
                                </div>
                              )}
                            </>
                          )}
                        </dl>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Manifest Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pl-6 pr-4 font-medium">Passenger</th>
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium">Email</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Country Code</th>
                      <th className="py-2.5 px-4 font-medium">Phone</th>
                      <th className="py-2.5 px-4 font-medium">Date of Birth</th>
                      <th className="py-2.5 px-4 font-medium text-right">Age</th>
                      <th className="py-2.5 pl-4 pr-6 font-medium text-right">Passport</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {passengersList.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          No passengers registered yet.
                        </td>
                      </tr>
                    ) : (
                      passengersList.map((pass, index) => {
                        const age = computeAge(pass.dob);
                        const email = pass.email || (index === 0 ? primaryEmail : '');
                        const { code: phoneCode, number: phoneNumber } = splitPhoneParts(
                          pass.phoneCode,
                          pass.phone || (index === 0 ? primaryPhone : '')
                        );
                        const typeLabel = formatType(pass.type);
                        const genderLabel = pass.gender ? formatType(pass.gender) : '';

                        return (
                          <tr
                            key={pass.id || index}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                          >
                            <td className="py-3.5 pl-6 pr-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-semibold text-slate-900 dark:text-white">
                                  {pass.name}
                                </span>
                                {index === 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30 text-[10px] font-semibold leading-none">
                                    Primary
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-[13px] text-slate-700 dark:text-slate-300">
                              <span>{typeLabel}</span>
                              {genderLabel && (
                                <span className="text-slate-400 dark:text-slate-500 text-xs">
                                  {' '}
                                  · {genderLabel}
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-xs min-w-[180px]">
                              {email ? (
                                <span className="text-slate-800 dark:text-slate-200 truncate block max-w-[240px]">
                                  {email}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                              {phoneCode ? (
                                <span className="text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                                  {phoneCode}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                              {phoneNumber ? (
                                <span className="text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                                  {phoneNumber}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-xs">
                              {pass.dob ? (
                                <span className="text-slate-700 dark:text-slate-300">{pass.dob}</span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs">
                              {age !== null ? (
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {age}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>

                            <td className="py-3.5 pl-4 pr-6 whitespace-nowrap text-right">
                              <button
                                type="button"
                                onClick={() => triggerToast(`Uploading passport attachments for passenger ${index + 1}...`, 'info')}
                                className="text-[#0b66f5] dark:text-blue-400 text-xs font-semibold hover:underline cursor-pointer"
                              >
                                + Add Passport
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

      {/* 5. PAYMENT INFORMATION CARD */}
      {(() => {
        const payCurrency = (booking.paymentCurrency || 'USD').toUpperCase();
        const totalAmt =
          booking.paymentPrice !== undefined
            ? Number(booking.paymentPrice)
            : Number(booking.totalPrice || 0);
        const normPayStatus = normalizeBookingStatus(booking.status);
        const rawPayLower = String(booking.status || '').toLowerCase().trim();
        const isPayCancelled = normPayStatus === 'cancelled';
        const isPayRejected = normPayStatus === 'rejected';
        const isPayRefunded = normPayStatus === 'refunded';
        const isPayDue = normPayStatus === 'payment_due' || rawPayLower === 'partial_paid';
        const isPayVoided = isPayCancelled || isPayRejected || isPayRefunded;

        const collectedAmt = isPayDue
          ? Math.max(0, Math.min(totalAmt, Number(booking.collectedAmount || 0)))
          : isPayVoided
          ? 0
          : totalAmt;
        const pendingAmt = isPayVoided ? 0 : Math.max(0, totalAmt - collectedAmt);
        const refundedAmt = isPayRefunded ? totalAmt : 0;
        const authorizedAmt = 0;

        const collectedPct =
          totalAmt > 0 ? Math.min(100, Math.round((collectedAmt / totalAmt) * 100)) : 100;
        const pendingPct =
          totalAmt > 0 ? Math.min(100, Math.round((pendingAmt / totalAmt) * 100)) : 0;

        const fmtCurrency = (val: number) => {
          try {
            return new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: payCurrency,
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(val);
          } catch {
            return `${payCurrency} ${val.toFixed(2)}`;
          }
        };

        const paymentRefId = 'chk_d99p9h7hhjpr05ekuh80';
        const partDate = (booking.bookingDate || '30 Jun 2026').trim();

        const partStatusMeta = isPayCancelled
          ? {
              label: 'Cancelled',
              cls: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200/80 dark:border-red-500/30',
              barCls: 'bg-red-600 dark:bg-red-500',
              barWidth: 100,
            }
          : isPayRejected
          ? {
              label: 'Rejected',
              cls: 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200/80 dark:border-orange-500/30',
              barCls: 'bg-orange-500 dark:bg-orange-400',
              barWidth: 100,
            }
          : isPayRefunded
          ? {
              label: 'Refunded',
              cls: 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-500/30',
              barCls: 'bg-purple-500 dark:bg-purple-400',
              barWidth: 100,
            }
          : isPayDue && pendingAmt > 0
          ? {
              label: collectedAmt > 0 ? 'Partial' : 'Pending',
              cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
              barCls: 'bg-amber-500',
              barWidth: collectedPct,
            }
          : {
              label: 'Paid',
              cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
              barCls: 'bg-emerald-600 dark:bg-emerald-500',
              barWidth: 100,
            };

        return (
          <section
            aria-label="Payment information"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                    Payment Information
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Financial breakdown, collected balance, and payment schedule
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap ${partStatusMeta.cls}`}
              >
                {partStatusMeta.label}
              </span>
            </div>

            {/* Slim Collection Progress Track */}
            <div className="px-5 sm:px-6 pb-4">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${partStatusMeta.barCls}`}
                  style={{ width: `${partStatusMeta.barWidth}%` }}
                />
              </div>
            </div>

            {/* Hairline-divided KPI Strip (no nested cards) */}
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
              {/* Total Amount */}
              <div className="px-5 sm:px-6 py-4 flex flex-col gap-1 min-w-0">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total Amount
                </dt>
                <dd className="text-[15px] font-bold font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                  <EurToInrTooltip
                    amount={totalAmt}
                    bookingDate={booking.bookingDate}
                    currency={payCurrency}
                  >
                    {fmtCurrency(totalAmt)}
                  </EurToInrTooltip>
                </dd>
                <dd className="text-[11px] text-slate-400 dark:text-slate-500">Order total</dd>
              </div>

              {/* Collected */}
              <div className="px-5 py-4 border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Collected
                </dt>
                <dd className="text-[15px] font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  <EurToInrTooltip
                    amount={collectedAmt}
                    bookingDate={booking.bookingDate}
                    currency={payCurrency}
                  >
                    {fmtCurrency(collectedAmt)}
                  </EurToInrTooltip>
                </dd>
                <dd className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {collectedPct}% of total
                </dd>
              </div>

              {/* Pending */}
              <div className="px-5 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Pending
                </dt>
                <dd
                  className={`text-[15px] font-bold font-mono tabular-nums whitespace-nowrap ${
                    pendingAmt > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {fmtCurrency(pendingAmt)}
                </dd>
                <dd className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {pendingAmt > 0 ? `${pendingPct}% balance due` : 'No balance due'}
                </dd>
              </div>

              {/* Authorized Amount */}
              <div className="px-5 py-4 border-t lg:border-t-0 border-l sm:border-l-0 lg:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Authorized
                </dt>
                <dd className="text-[15px] font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {fmtCurrency(authorizedAmt)}
                </dd>
                <dd className="text-[11px] text-slate-400 dark:text-slate-500">Hold amount</dd>
              </div>

              {/* Refunded */}
              <div className="col-span-2 sm:col-span-1 px-5 sm:pr-6 py-4 border-t lg:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 flex flex-col gap-1 min-w-0">
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Refunded
                </dt>
                <dd
                  className={`text-[15px] font-mono tabular-nums whitespace-nowrap ${
                    refundedAmt > 0
                      ? 'font-bold text-purple-700 dark:text-purple-400'
                      : 'font-medium text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {refundedAmt > 0 ? fmtCurrency(refundedAmt) : '—'}
                </dd>
                <dd className="text-[11px] text-slate-400 dark:text-slate-500">
                  {refundedAmt > 0 ? 'Returned to guest' : 'No refunds issued'}
                </dd>
              </div>
            </dl>

            {/* Payment Parts Section */}
            <div className="border-t border-slate-100 dark:border-slate-800">
              <div className="px-5 sm:px-6 py-3 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/30 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                    Payment Parts
                  </h4>
                  <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                    1 part
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                  {payCurrency}
                </span>
              </div>

              {/* Mobile Stacked View (< md) */}
              <div className="md:hidden px-5 py-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                      Part #1
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${partStatusMeta.cls}`}
                    >
                      {partStatusMeta.label}
                    </span>
                  </div>
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    <EurToInrTooltip
                      amount={totalAmt}
                      bookingDate={booking.bookingDate}
                      currency={payCurrency}
                    >
                      {fmtCurrency(totalAmt)}
                    </EurToInrTooltip>
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Paid On</dt>
                    <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                      {isPayDue && collectedAmt === 0 ? '—' : partDate}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Due Date</dt>
                    <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                      {partDate}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Pay To</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      Portal
                    </dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      Payment Reference
                    </dt>
                    <dd className="mt-0.5">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(paymentRefId, 'Payment reference copied')}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer break-all text-left"
                      >
                        <span>{paymentRefId}</span>
                        <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                      </button>
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Desktop Ledger Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pl-6 pr-4 font-medium">Part</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium">Paid On</th>
                      <th className="py-2.5 px-4 font-medium">Due Date</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium">Pay To</th>
                      <th className="py-2.5 pl-4 pr-6 font-medium text-right">Payment Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="py-3.5 pl-6 pr-4 font-mono tabular-nums text-[13px] font-medium text-slate-600 dark:text-slate-400">
                        #1
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[13px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        <EurToInrTooltip
                          amount={totalAmt}
                          bookingDate={booking.bookingDate}
                          currency={payCurrency}
                        >
                          {fmtCurrency(totalAmt)}
                        </EurToInrTooltip>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isPayDue && collectedAmt === 0 ? '—' : partDate}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {partDate}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${partStatusMeta.cls}`}
                        >
                          {partStatusMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                        Portal
                      </td>
                      <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => copyToClipboard(paymentRefId, 'Payment reference copied')}
                          title={`Copy ${paymentRefId}`}
                          className="group inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-blue-400 transition-colors cursor-pointer"
                        >
                          <span>{paymentRefId}</span>
                          <Copy className="w-3 h-3 text-slate-400 group-hover:text-[#0b66f5] dark:group-hover:text-blue-400 shrink-0" />
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 6. RELATED BOOKINGS COLLAPSIBLE CARD */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => toggleCollapse('relatedBookings')}
          className="w-full flex items-center justify-between p-5 font-extrabold text-sm text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <Layers className="w-4 h-4" />
            </span>
            <span>Related Bookings (0)</span>
          </div>
          {sectionsCollapsed.relatedBookings ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
        </button>

        <AnimatePresence>
          {!sectionsCollapsed.relatedBookings && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
            >
              <div className="p-8 text-center text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-50/50 dark:bg-slate-950/20">
                No related bookings found for this order.
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 8. STARTING/MEETING POINT ALERT BANNER */}
      <div 
        onClick={() => triggerToast("Add custom GPS coordinates for meeting point...", "info")}
        className="bg-amber-500/10 dark:bg-amber-500/15 border border-amber-300/60 rounded-2xl p-4 flex items-center gap-3 hover:bg-amber-500/20 transition-all cursor-pointer shadow-xs"
      >
        <span className="p-2 bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
          <AlertTriangle className="w-4 h-4 animate-pulse" />
        </span>
        <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
          No starting point for booking. <strong className="underline text-brand cursor-pointer">Click here</strong> to add a starting point.
        </p>
      </div>

      {/* 9. BOOKING'S NET PROFIT STATS BOX */}
      {(() => {
        const currencyToUse = (booking.paymentCurrency || 'USD').toUpperCase();
        const paid =
          booking.paymentPrice !== undefined
            ? Number(booking.paymentPrice)
            : Number(booking.totalPrice || 66);
        const pg = parseFloat((paid * 0.04).toFixed(2));
        const parsedVendorPayable = parseFloat(
          String(booking.vendorPayable || '').replace(/[^0-9.]/g, '')
        );
        const vendorCost =
          !isNaN(parsedVendorPayable) && parsedVendorPayable > 0 ? parsedVendorPayable : 0;
        const normProfitStatus = normalizeBookingStatus(booking.status);
        const isVoidedBooking =
          normProfitStatus === 'cancelled' ||
          normProfitStatus === 'rejected' ||
          normProfitStatus === 'refunded';
        const refunded = isVoidedBooking ? paid : 0;
        const refundPg = isVoidedBooking ? pg : 0;
        const cancellation = 0;
        const net = isVoidedBooking ? -pg : parseFloat((paid - pg - vendorCost).toFixed(2));
        const isProfit = net >= 0;
        const marginPct = !isVoidedBooking && paid > 0 ? (net / paid) * 100 : null;

        const formatValue = (val: number, curr = currencyToUse) => {
          try {
            return new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: curr,
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(val);
          } catch {
            return `${curr} ${val.toFixed(2)}`;
          }
        };

        const renderRow = (
          label: string,
          amount: number,
          opts?: {
            currency?: string;
            tooltip?: boolean;
            prefix?: string;
            highlightCls?: string;
          }
        ) => {
          const curr = (opts?.currency || currencyToUse).toUpperCase();
          const isZero = Math.abs(amount) < 0.005;
          const formatted = `${opts?.prefix && !isZero ? opts.prefix : ''}${formatValue(amount, curr)}`;
          const valueNode = opts?.tooltip ? (
            <EurToInrTooltip amount={amount} bookingDate={booking.bookingDate} currency={curr}>
              {formatted}
            </EurToInrTooltip>
          ) : (
            formatted
          );

          return (
            <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
              <dt className="text-slate-600 dark:text-slate-400 font-medium">{label}</dt>
              <dd
                className={`font-mono tabular-nums whitespace-nowrap ${
                  isZero
                    ? 'text-slate-400 dark:text-slate-500 font-medium'
                    : opts?.highlightCls || 'text-slate-900 dark:text-white font-semibold'
                }`}
              >
                {valueNode}
              </dd>
            </div>
          );
        };

        return (
          <section
            aria-label="Booking net profit"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            {/* Header with headline Net Profit figure */}
            <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isProfit
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400'
                  }`}
                >
                  <Coins className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                    Booking&apos;s Net Profit
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isVoidedBooking
                      ? 'Booking refunded · Gateway fee deducted'
                      : `Paid ${formatValue(paid)} − PG ${formatValue(pg)} − Vendor ${formatValue(vendorCost)}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 sm:text-right">
                <div>
                  <div className="flex sm:justify-end items-center gap-2 mb-0.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {isProfit ? 'Net Profit' : 'Net Loss'}
                    </span>
                    {marginPct !== null && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold font-mono tabular-nums">
                        {marginPct.toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xl font-bold font-mono tabular-nums tracking-tight leading-none ${
                      isProfit
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    <EurToInrTooltip
                      amount={net}
                      bookingDate={booking.bookingDate}
                      currency={currencyToUse}
                    >
                      {isProfit ? formatValue(net) : `−${formatValue(Math.abs(net))}`}
                    </EurToInrTooltip>
                  </p>
                </div>
              </div>
            </div>

            {/* Structured 3-column hairline-divided financial breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
              {/* Group 1: Revenue & Settlement */}
              <div className="px-5 sm:px-6 py-4">
                <h4 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Revenue &amp; Settlement
                </h4>
                <dl className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                  {renderRow('Paid Amount', paid, { tooltip: true })}
                  {renderRow('Settled Amount', 0)}
                  {renderRow('Vendor Payable', vendorCost, {
                    currency: booking.vendorCurrency || currencyToUse,
                    prefix: '−',
                  })}
                </dl>
              </div>

              {/* Group 2: Gateway & Charges */}
              <div className="px-5 sm:px-6 py-4 border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800">
                <h4 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Gateway &amp; Charges
                </h4>
                <dl className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                  {renderRow('PG Charges (4%)', pg, { tooltip: true, prefix: '−' })}
                  {renderRow('Refund PG Charges', refundPg, { tooltip: true })}
                  {renderRow('Cancellation Charges', cancellation, { tooltip: true })}
                  {renderRow('Vendor Penalty', 0)}
                </dl>
              </div>

              {/* Group 3: Taxes & Refunds */}
              <div className="px-5 sm:px-6 py-4 border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800">
                <h4 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Taxes &amp; Refunds
                </h4>
                <dl className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                  {renderRow('GST', 0)}
                  {renderRow('TCS', 0)}
                  {renderRow('Refunded Amount', refunded, {
                    tooltip: true,
                    highlightCls:
                      normProfitStatus === 'rejected'
                        ? 'text-orange-700 dark:text-orange-400 font-semibold'
                        : 'text-red-600 dark:text-red-400 font-semibold',
                  })}
                </dl>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 10. VENDOR INFORMATION CARD */}
      {(() => {
        const fallbackCurr = booking.vendorCurrency || booking.paymentCurrency || 'USD';
        const rawPayable = booking.vendorPayable && booking.vendorPayable !== '--' ? String(booking.vendorPayable).trim() : '';
        let formattedVendorPayable = `${fallbackCurr} 0.00`;
        if (rawPayable) {
          const match = rawPayable.match(/^([A-Za-z]{3})?\s*(-?[\d,]+(?:\.\d+)?)$/);
          if (match) {
            const curr = (match[1] || fallbackCurr).toUpperCase();
            const num = parseFloat(match[2].replace(/,/g, ''));
            formattedVendorPayable = Number.isFinite(num)
              ? `${curr} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : rawPayable;
          } else {
            formattedVendorPayable = rawPayable;
          }
        }
        const hasVendor = Boolean(booking.vendorName);

        return (
          <section
            aria-label="Vendor information"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    Vendor Information
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                    <span>Total payable:</span>
                    <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {formattedVendorPayable}
                    </span>
                  </p>
                </div>
              </div>

              {allowEdit && (
                <button
                  type="button"
                  onClick={() => setShowAllocateVendorModal(true)}
                  className={
                    hasVendor
                      ? 'h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0'
                      : 'h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0'
                  }
                >
                  {!hasVendor && <Plus className="w-3.5 h-3.5" />}
                  {hasVendor ? 'Update Vendor' : 'Allocate Vendor'}
                </button>
              )}
            </div>

            {hasVendor ? (
              <dl className="grid grid-cols-1 sm:grid-cols-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
                <div className="px-5 sm:px-6 py-4 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Allocated Vendor
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {booking.vendorName}
                  </dd>
                </div>
                <div className="px-5 sm:px-6 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Payable Amount
                  </dt>
                  <dd className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formattedVendorPayable}
                  </dd>
                </div>
                <div className="px-5 sm:px-6 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Allocation Status
                  </dt>
                  <dd className="mt-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Assigned
                    </span>
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="px-5 sm:px-6 py-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No vendor allocated yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Assign a vendor to track fulfillment and payable amounts for this booking.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0">
                  Unassigned
                </span>
              </div>
            )}
          </section>
        );
      })()}

      {/* 11. VOUCHERS & MANAGE ALLOTMENT CARD */}
      {(() => {
        const requiredTravelers = Math.max(1, booking.travelers || booking.passengers?.length || 1);
        const hasGroupVoucher = allottedVouchers.some((v) =>
          v.assignedTo.toLowerCase().includes('all travelers')
        );
        const allotmentPct =
          allottedVouchers.length === 0
            ? 0
            : hasGroupVoucher
            ? 100
            : Math.min(100, Math.round((allottedVouchers.length / requiredTravelers) * 100));
        const isAllotmentDone = allotmentPct >= 100;
        const completedEvents = isAllotmentDone ? 1 : 0;

        return (
          <section
            aria-label="Vouchers and allotment"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            {/* Header Row */}
            <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Vouchers
              </h3>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/bookings/${encodeURIComponent(
                      normalizeOrderId(booking.order_number || booking.orderId, booking.id)
                    )}/allotment`
                  )
                }
                className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold shadow-2xs inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                Manage Allotment
              </button>
            </div>

            {/* Circular Progress & Status Row */}
            <div className="px-5 sm:px-6 pb-5 flex items-center gap-3.5">
              <AllotmentProgressRing percentage={allotmentPct} size={46} strokeWidth={4.2} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                  {completedEvents} {completedEvents === 1 ? 'Event' : 'Events'} Completed
                </p>
                <p
                  className={`text-xs font-medium mt-0.5 leading-tight ${
                    isAllotmentDone
                      ? 'text-[#00b074]'
                      : allottedVouchers.length > 0
                      ? 'text-[#0b66f5] dark:text-blue-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isAllotmentDone
                    ? 'Allotment Completed!'
                    : allottedVouchers.length > 0
                    ? `${allottedVouchers.length} of ${requiredTravelers} allotted`
                    : 'Allotment Pending'}
                </p>
              </div>
            </div>

            {/* Category Tab & Summary Row */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/bookings/${encodeURIComponent(
                        normalizeOrderId(booking.order_number || booking.orderId, booking.id)
                      )}/allotment`
                    )
                  }
                  className="px-3 py-1.5 rounded-md border border-[#7fb3d5] dark:border-sky-500/50 bg-[#edf5fb] dark:bg-sky-950/35 text-[#0f3d5e] dark:text-sky-200 text-xs font-medium cursor-pointer hover:bg-[#e1eff9] dark:hover:bg-sky-950/55 transition-colors"
                >
                  Activities
                </button>
                <span
                  className={`text-xs font-medium ${
                    isAllotmentDone
                      ? 'text-[#00b074]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isAllotmentDone
                    ? 'All Events Completed'
                    : allottedVouchers.length > 0
                    ? `${allottedVouchers.length} voucher${allottedVouchers.length === 1 ? '' : 's'} assigned`
                    : 'No vouchers allotted yet'}
                </span>
              </div>

              {allottedVouchers.length > 0 && (
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {allottedVouchers.length} allotted
                </span>
              )}
            </div>

            {/* Compact List of Allotted Vouchers */}
            {allottedVouchers.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
                {allottedVouchers.map((voucher) => (
                  <div
                    key={voucher.id}
                    className="px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                      <Ticket className="w-3.5 h-3.5 text-[#00b074] shrink-0" />
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {voucher.code}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {voucher.type}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {voucher.assignedTo}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(voucher.code, 'Voucher code')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer self-start sm:self-center shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* 12. METADATA COLLAPSIBLE CARD */}
      {(() => {
        const metaGroups = [
          {
            title: 'Network & Location',
            items: [
              { label: 'IP Address', value: '130.117.88.75', mono: true },
              { label: 'Host', value: 'www.tiqsey.com', mono: true },
              { label: 'City', value: 'Madrid' },
              { label: 'Country', value: 'Spain' },
              { label: 'Continent', value: 'Europe' },
              { label: 'Time Zone', value: 'Europe/Madrid' },
            ],
          },
          {
            title: 'Device & Platform',
            items: [
              { label: 'Device Name', value: 'iPhone' },
              { label: 'Device Type', value: 'Mobile' },
              { label: 'Platform', value: 'iOS (iPhone)' },
              { label: 'Platform Version', value: '18.7', mono: true },
            ],
          },
          {
            title: 'Browser & Preferences',
            items: [
              { label: 'Browser', value: 'Safari' },
              { label: 'Browser Version', value: '18', mono: true },
              { label: 'Preferred Languages', value: 'en-AU, en' },
              { label: 'Extra Data', value: 'None', muted: true, copyable: false },
            ],
          },
        ];

        return (
          <section
            aria-label="Booking metadata"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleCollapse('metaData')}
              aria-expanded={!sectionsCollapsed.metaData}
              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <Laptop className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    Meta Data
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    Madrid, Spain · iPhone · Safari 18 · <span className="font-mono tabular-nums">130.117.88.75</span>
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0">
                {sectionsCollapsed.metaData ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {!sectionsCollapsed.metaData && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeInOut' }}
                  className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-3 bg-slate-50/45 dark:bg-slate-950/30">
                    {metaGroups.map((group, groupIdx) => (
                      <div
                        key={group.title}
                        className={`px-5 sm:px-6 py-4 ${
                          groupIdx > 0
                            ? 'border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800'
                            : ''
                        }`}
                      >
                        <h4 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                          {group.title}
                        </h4>
                        <dl className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                          {group.items.map((item) => {
                            const canCopy = item.copyable !== false;
                            return (
                              <div
                                key={item.label}
                                className="flex items-center justify-between gap-3 py-2 text-xs group"
                              >
                                <dt className="text-slate-500 dark:text-slate-400 shrink-0">
                                  {item.label}
                                </dt>
                                <dd className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`truncate ${
                                      item.muted
                                        ? 'text-slate-400 dark:text-slate-500 font-normal'
                                        : 'text-slate-900 dark:text-slate-100 font-medium'
                                    } ${item.mono ? 'font-mono tabular-nums text-[11.5px]' : ''}`}
                                  >
                                    {item.value}
                                  </span>
                                  {canCopy && (
                                    <button
                                      type="button"
                                      onClick={() => copyToClipboard(item.value, item.label)}
                                      title={`Copy ${item.label}`}
                                      aria-label={`Copy ${item.label}`}
                                      className="p-1 rounded text-slate-400 hover:text-[#0b66f5] dark:hover:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer shrink-0"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </button>
                                  )}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        );
      })()}

      {/* 13. UTM PARAMS COLLAPSIBLE CARD */}
      {(() => {
        const utmPrimary = [
          { label: 'Campaign', value: '110622-100-Google-TTD-Referral' },
          { label: 'Medium', value: '110622-110-Google-TTD-Referral' },
          { label: 'Source', value: '110622-111-Google-TTD-Referral' },
        ];
        const utmSecondary = [
          { label: 'Term', value: '' },
          { label: 'Content', value: '' },
        ];
        const setCount = [...utmPrimary, ...utmSecondary].filter((item) => Boolean(item.value)).length;

        const renderUtmField = (item: { label: string; value: string }, borderCls: string) => {
          const isSet = Boolean(item.value);
          return (
            <div key={item.label} className={`px-5 sm:px-6 py-3.5 min-w-0 group ${borderCls}`}>
              <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </dt>
              <dd className="mt-1 flex items-center justify-between gap-2 min-w-0">
                <span
                  className={`truncate text-xs ${
                    isSet
                      ? 'font-mono font-medium text-slate-900 dark:text-slate-100'
                      : 'text-slate-400 dark:text-slate-500 font-normal'
                  }`}
                  title={isSet ? item.value : undefined}
                >
                  {isSet ? item.value : 'Not set'}
                </span>
                {isSet && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(item.value, `UTM ${item.label}`)}
                    title={`Copy UTM ${item.label}`}
                    aria-label={`Copy UTM ${item.label}`}
                    className="p-1 rounded text-slate-400 hover:text-[#0b66f5] dark:hover:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                )}
              </dd>
            </div>
          );
        };

        return (
          <section
            aria-label="UTM parameters"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleCollapse('utmParams')}
              aria-expanded={!sectionsCollapsed.utmParams}
              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <Globe className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    UTM Parameters
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    Google-TTD-Referral · {setCount} of 5 parameters set
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0">
                {sectionsCollapsed.utmParams ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {!sectionsCollapsed.utmParams && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeInOut' }}
                  className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
                >
                  <div className="bg-slate-50/45 dark:bg-slate-950/30">
                    <dl className="grid grid-cols-1 lg:grid-cols-3">
                      {utmPrimary.map((item, idx) =>
                        renderUtmField(
                          item,
                          idx > 0
                            ? 'border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800'
                            : ''
                        )
                      )}
                    </dl>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 border-t border-slate-200/70 dark:border-slate-800">
                      {utmSecondary.map((item, idx) =>
                        renderUtmField(
                          item,
                          idx > 0
                            ? 'border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800'
                            : ''
                        )
                      )}
                    </dl>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        );
      })()}

      {/* TICKET QR CODE & DIGITAL ACCESS PASS CARD */}
      {(() => {
        const pnrValue = normalizePnr(booking.bookingRef || booking.pnr_number, booking.id);
        const orderValue = normalizeOrderId(booking.order_number || booking.orderId, booking.id);
        const qrPayload = `PNR:${pnrValue}|ORDER:${orderValue}`;
        const normPassStatus = normalizeBookingStatus(booking.status);

        const passBadge =
          normPassStatus === 'confirmed'
            ? {
                label: 'Verified Pass',
                subtitle: 'Ready for gate validation and traveler presentation',
                cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                iconCls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                active: true,
              }
            : normPassStatus === 'completed'
            ? {
                label: 'Completed Pass',
                subtitle: 'Travel completed for this booking voucher',
                cls: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400',
                iconCls: 'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400',
                active: true,
              }
            : normPassStatus === 'rejected'
            ? {
                label: 'Rejected',
                subtitle: 'Booking was rejected — pass is not active for gate entry',
                cls: 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400',
                iconCls: 'bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400',
                active: false,
              }
            : normPassStatus === 'cancelled'
            ? {
                label: 'Cancelled',
                subtitle: 'Booking was cancelled — pass is not active for gate entry',
                cls: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400',
                iconCls: 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400',
                active: false,
              }
            : {
                label: 'Pending Verification',
                subtitle: 'Pass activates once booking confirmation is complete',
                cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400',
                iconCls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400',
                active: false,
              };

        const travelersCount = booking.travelers || 1;

        return (
          <section
            aria-label="Ticket QR code and access pass"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${passBadge.iconCls}`}>
                  <QrCode className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    Ticket QR Code &amp; Access Pass
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {passBadge.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleSendVoucherEmail()}
                  disabled={isSendingVoucher}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {isSendingVoucher ? 'Sending...' : 'Email Voucher'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(booking as any)}
                  className="h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Voucher PDF
                </button>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30 flex flex-col md:flex-row">
              {/* QR Code Plate */}
              <div className="px-6 py-6 flex flex-col items-center justify-center gap-3 md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/70 dark:border-slate-800">
                <div className={passBadge.active ? '' : 'opacity-65'}>
                  <TicketQrCode
                    value={qrPayload}
                    size={132}
                    alt={`QR pass for PNR ${pnrValue}`}
                  />
                </div>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${passBadge.cls}`}>
                  {passBadge.label}
                </span>
              </div>

              {/* Pass Details */}
              <div className="flex-1 min-w-0 flex flex-col">
                <dl className="grid grid-cols-1 sm:grid-cols-2 border-b border-slate-200/70 dark:border-slate-800">
                  <div className="px-5 sm:px-6 py-4 min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Booking Ref / PNR
                    </dt>
                    <dd>
                      <ReferenceBadge
                        label="PNR"
                        value={pnrValue}
                        tone="pnr"
                        size="md"
                        onCopy={(val) => triggerToast(`PNR copied: ${val}`, 'info')}
                      />
                    </dd>
                  </div>
                  <div className="px-5 sm:px-6 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Order Number
                    </dt>
                    <dd>
                      <ReferenceBadge
                        label="Order ID"
                        value={orderValue}
                        tone="order"
                        size="md"
                        onCopy={(val) => triggerToast(`Order ID copied: ${val}`, 'info')}
                      />
                    </dd>
                  </div>
                </dl>

                <dl className="divide-y divide-slate-200/60 dark:divide-slate-800/80 px-5 sm:px-6 py-2">
                  <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">Activity</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white text-right">
                      {booking.attractionName}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">Variant</dt>
                    <dd className="font-medium text-slate-700 dark:text-slate-300 text-right">
                      {booking.variant || 'Standard Entry'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">Travelers</dt>
                    <dd className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white text-right">
                      {travelersCount} {travelersCount === 1 ? 'Passenger' : 'Passengers'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        );
      })()}

      {/* ACTIVITY SCHEDULE & MEETING POINT DETAILS CARD */}
      <section
        aria-label="Activity schedule and meeting point"
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Compass className="w-[18px] h-[18px]" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Activity Schedule &amp; Meeting Point
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Time slots, location details, and venue instructions
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30">
          <div className="px-5 sm:px-6 py-4 min-w-0">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Scheduled Date
            </dt>
            <dd className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span>{booking.bookingDate || 'Not set'}</span>
            </dd>
          </div>

          <div className="px-5 sm:px-6 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 min-w-0">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Time Slot
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span>{timeSlot}</span>
            </dd>
          </div>

          <div className="px-5 sm:px-6 py-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 min-w-0">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Destination / City
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate">{booking.city || 'Not specified'}</span>
            </dd>
          </div>
        </dl>

        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-2.5 text-xs">
          <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-white">Meeting Point &amp; Instructions: </span>
            Please arrive at the main entrance 15 minutes prior to your scheduled slot. Present the digital QR voucher at the priority admission gate.
          </p>
        </div>
      </section>

      {/* INTERNAL ADMIN NOTES & AUDIT TRAIL CARD */}
      <section
        aria-label="Internal admin notes and audit trail"
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <FileText className="w-[18px] h-[18px]" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Internal Admin Notes &amp; Audit Trail
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Private staff notes and system action history
            </p>
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-950/30 space-y-3">
          <label
            htmlFor="admin-internal-notes"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Internal Staff Notes
          </label>
          <textarea
            id="admin-internal-notes"
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Add internal staff notes regarding this booking (e.g. VIP guest, requested special seating, refunded via voucher)..."
            className="w-full text-xs leading-relaxed p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/20 focus:border-[#0b66f5] transition-colors resize-y"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Private — visible only to staff members.
            </span>
            {allowEdit && (
              <button
                type="button"
                onClick={() => {
                  if (!adminNotes.trim()) {
                    triggerToast("Please enter note text before saving.", "error");
                    return;
                  }
                  setIsSavingNotes(true);
                  setTimeout(() => {
                    onUpdateBooking({ ...booking, notes: adminNotes });
                    const summaryText = adminNotes.length > 40 ? adminNotes.substring(0, 40) + '...' : adminNotes;
                    setAuditLogs(prev => [
                      {
                        id: Date.now().toString(),
                        title: `Note added: "${summaryText}"`,
                        time: 'Just now',
                        color: 'bg-amber-500',
                        ...currentActorMeta,
                      },
                      ...prev
                    ]);
                    setIsSavingNotes(false);
                    triggerToast("Internal admin notes saved & recorded in audit history!", "success");
                  }, 300);
                }}
                disabled={isSavingNotes}
                className="h-9 px-3.5 bg-[#0b66f5] hover:bg-[#0955cf] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                {isSavingNotes ? 'Saving...' : 'Save Notes'}
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Action History
              </h4>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                · {auditLogs.length} {auditLogs.length === 1 ? 'event' : 'events'}
              </span>
              {auditLogs[0] && (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  · Latest: <span className="font-medium text-slate-600 dark:text-slate-300">{auditLogs[0].title}</span>{' '}
                  <span className="font-mono tabular-nums">({auditLogs[0].time})</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowAllHistory(true)}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
              Show History
            </button>
          </div>
        </div>

        {/* Action History Popup Modal */}
        <AnimatePresence>
          {showAllHistory && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setShowAllHistory(false)}
              className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="action-history-modal-title"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden flex flex-col"
              >
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Clock className="w-[18px] h-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <h3
                        id="action-history-modal-title"
                        className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight"
                      >
                        Action History &amp; Audit Log
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
                        {normalizeOrderId(booking.order_number || booking.orderId, booking.id)} · {auditLogs.length}{' '}
                        {auditLogs.length === 1 ? 'event' : 'events'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllHistory(false)}
                    aria-label="Close action history"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-2 divide-y divide-slate-100 dark:divide-slate-800/80 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-300 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700 [&::-webkit-scrollbar-thumb]:rounded-full">
                  {auditLogs.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No history events recorded yet.
                    </div>
                  ) : (
                    auditLogs.map((log) => {
                      const isCreatedEntry = log.id === 'initial-created';
                      const displayActorName = log.actorName || (isCreatedEntry ? booking.customerName || 'System' : currentActorMeta.actorName);
                      const displayActorRole = log.actorRole || (isCreatedEntry && booking.customerName ? 'Customer' : undefined);
                      const displayActorEmail = log.actorEmail || (isCreatedEntry ? booking.customerEmail || undefined : undefined);

                      return (
                        <div key={log.id} className="py-3.5 flex flex-col gap-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${log.color}`} aria-hidden="true" />
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {log.title}
                              </span>
                              {log.previousStatus && log.newStatus && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                                  <span>{formatBookingStatusLabel(log.previousStatus)}</span>
                                  <span className="text-slate-400">→</span>
                                  <span className="text-slate-900 dark:text-white font-semibold">{formatBookingStatusLabel(log.newStatus)}</span>
                                </span>
                              )}
                              {log.emailSent && (
                                <span
                                  title={log.emailRecipient ? `Email notification logged for ${log.emailRecipient}` : 'Customer email triggered'}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#edf4ff] dark:bg-blue-500/15 text-[10.5px] font-medium text-[#0b66f5] dark:text-blue-400"
                                >
                                  <Mail className="w-3 h-3" />
                                  Customer emailed
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                              {log.time}
                            </span>
                          </div>

                          <div className="pl-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
                              title={displayActorEmail || undefined}
                            >
                              <User className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                              <strong className="font-medium text-slate-500 dark:text-slate-400">By:</strong>
                              <span className="font-semibold text-slate-800 dark:text-slate-100">{displayActorName}</span>
                              {displayActorRole && (
                                <span className="text-slate-400 dark:text-slate-500">({displayActorRole})</span>
                              )}
                            </span>

                            {isCreatedEntry && (
                              <span className="inline-flex items-center gap-1.5">
                                <strong className="font-medium text-slate-500 dark:text-slate-400">Agent:</strong>
                                {booking.assignedAgentName ? (
                                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                                    {booking.assignedAgentName}
                                    {booking.assignedAgentEmail ? (
                                      <span className="font-normal text-slate-400 dark:text-slate-500"> · {booking.assignedAgentEmail}</span>
                                    ) : null}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">Unassigned</span>
                                )}
                              </span>
                            )}

                            {log.reason && (
                              <span>
                                <strong className="font-medium text-slate-700 dark:text-slate-300">Reason:</strong> {log.reason}
                              </span>
                            )}
                            {log.refundSummary && (
                              <span>
                                <strong className="font-medium text-slate-700 dark:text-slate-300">Refund:</strong> {log.refundSummary}
                              </span>
                            )}
                            {log.policyApplied && (
                              <span>
                                <strong className="font-medium text-slate-700 dark:text-slate-300">Policy:</strong> {log.policyApplied}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAllHistory(false)}
                    className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 14. RESELLER INFORMATION COLLAPSIBLE CARD */}
      {(() => {
        const resellerFields = [
          { label: 'Reseller Name', value: 'Tiqsey' },
          { label: 'Email', value: 'info@tiqsey.com' },
          { label: 'Phone', value: '+91 8058532840', mono: true },
          { label: 'Invoice Ref', value: '', mutedLabel: 'Not issued' },
        ];

        return (
          <section
            aria-label="Reseller information"
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleCollapse('resellerInfo')}
              aria-expanded={!sectionsCollapsed.resellerInfo}
              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <Globe className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    Reseller Information
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    Sold by Tiqsey · info@tiqsey.com
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0">
                {sectionsCollapsed.resellerInfo ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {!sectionsCollapsed.resellerInfo && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeInOut' }}
                  className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
                >
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-slate-50/45 dark:bg-slate-950/30">
                    {resellerFields.map((field, idx) => {
                      const hasValue = Boolean(field.value);
                      return (
                        <div
                          key={field.label}
                          className={`px-5 sm:px-6 py-4 min-w-0 group ${
                            idx === 0
                              ? ''
                              : idx === 1
                              ? 'border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800'
                              : idx === 2
                              ? 'border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-slate-800'
                              : 'border-t sm:border-l lg:border-t-0 border-slate-200/70 dark:border-slate-800'
                          }`}
                        >
                          <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {field.label}
                          </dt>
                          <dd className="mt-1 flex items-center justify-between gap-2 min-w-0">
                            <span
                              className={`truncate text-sm ${
                                hasValue
                                  ? 'font-semibold text-slate-900 dark:text-white'
                                  : 'text-slate-400 dark:text-slate-500 font-normal text-xs'
                              } ${field.mono ? 'font-mono tabular-nums text-[13px]' : ''}`}
                            >
                              {hasValue ? field.value : field.mutedLabel}
                            </span>
                            {hasValue && (
                              <button
                                type="button"
                                onClick={() => copyToClipboard(field.value, field.label)}
                                title={`Copy ${field.label}`}
                                aria-label={`Copy ${field.label}`}
                                className="p-1 rounded text-slate-400 hover:text-[#0b66f5] dark:hover:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        );
      })()}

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
                        ...currentActorMeta,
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
                        ...currentActorMeta,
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
              ...currentActorMeta,
            },
            ...prev,
          ]);
          triggerToast(`Vendor ${allocation.vendorName} allocated (${formattedPayable})!`, 'success');
        }}
      />
      <ManageAllotmentModal
        open={showManageAllotmentModal}
        onClose={() => setShowManageAllotmentModal(false)}
        bookingId={booking.id}
        orderId={normalizeOrderId(booking.order_number || booking.orderId, booking.id)}
        bookingRef={normalizePnr(booking.bookingRef || booking.pnr_number, booking.id)}
        attractionName={booking.attractionName}
        variant={booking.variant}
        bookingDate={booking.bookingDate}
        timeslot={timeSlot}
        travelers={booking.travelers || 1}
        vendorName={booking.vendorName}
        passengers={booking.passengers || []}
        initialVouchers={allottedVouchers}
        actorName={currentActorMeta.actorName}
        onSave={handleSaveAllotment}
        onSendEmail={handleSendVoucherEmail}
        onDownloadPdf={() => handleDownload(booking)}
        isSendingEmail={isSendingVoucher}
        onNotify={(msg, type) => triggerToast(msg, type || 'info')}
      />
    </div>
  );
}
