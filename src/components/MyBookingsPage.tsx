import React, { useState, useMemo, useEffect } from "react";
import {
  Calendar,
  Ticket,
  ArrowLeft,
  Compass,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Star,
  Download,
  AlertTriangle,
  QrCode,
  Printer,
  ChevronRight,
  Sparkles,
  Lock,
  Images,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useSettings } from "../contexts/SettingsContext";
import { getCurrencyFractionDigits } from "../utils/currencyFlags";
import { Booking } from "../types";
import { motion, AnimatePresence, LayoutGroup } from "motion/react";
import { downloadTicketVoucher } from "../utils/ticketDownloader";
import { processReviewPhotoFiles } from "../utils/reviewPhotos";
import { resolveApiUrl } from "../utils/appConfig";
import {
  REVIEW_MAX_COMMENT_LENGTH,
  REVIEW_MAX_PHOTOS,
  REVIEW_MIN_COMMENT_LENGTH,
  isBookingRefunded,
  type ReviewPhotoItem,
} from "../shared/reviewPolicy";

interface MyBookingsPageProps {
  onBackToHome: () => void;
  onNavigateToAttractions: () => void;
  onNavigateToSignIn: () => void;
}

export default function MyBookingsPage({
  onBackToHome,
  onNavigateToAttractions,
  onNavigateToSignIn,
}: MyBookingsPageProps) {
  const { user, bookings, submitReview, addBooking, cancelBooking } = useAuth();
  const { formatPrice, language, t } = useSettings();
  const activeLocale = language?.locale || language?.code || 'en-US';
  const formatRecordedPrice = (amount: number, code: string) => {
    const rounded = Math.round(amount);
    try {
      return new Intl.NumberFormat(activeLocale, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(rounded);
    } catch {
      return `${code} ${rounded.toLocaleString(activeLocale)}`;
    }
  };
  
  const [activeTab, setActiveTab] = useState<"upcoming" | "completed">("upcoming");
  const [selectedBookingForTicket, setSelectedBookingForTicket] = useState<Booking | null>(null);
  const [ratingBookingId, setRatingBookingId] = useState<string | null>(null);
  const [ratingHover, setRatingHover] = useState<number>(0);
  const [ratingValue, setRatingValue] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [reviewPhotos, setReviewPhotos] = useState<ReviewPhotoItem[]>([]);
  const [reviewPhotoErrors, setReviewPhotoErrors] = useState<string[]>([]);
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string>("");
  const [reviewStatusByBooking, setReviewStatusByBooking] = useState<Record<string, string>>({});
  const [reviewSuccessNotice, setReviewSuccessNotice] = useState<string>("");
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);

  // Hydrate live moderation status (pending / approved / rejected) for completed bookings with a review
  useEffect(() => {
    if (!user) return;
    const reviewedCompleted = bookings.filter(
      (b) => b.status === "completed" && Boolean(b.rating) && !reviewStatusByBooking[b.id]
    );
    if (reviewedCompleted.length === 0) return;

    let cancelled = false;
    (async () => {
      const updates: Record<string, string> = {};
      await Promise.all(
        reviewedCompleted.map(async (booking) => {
          try {
            const res = await fetch(
              resolveApiUrl(`/api/reviews/booking/${encodeURIComponent(booking.id)}`),
              { credentials: "include" }
            );
            if (!res.ok) return;
            const data = await res.json().catch(() => null);
            const status = data?.review?.status;
            if (status === "approved" || status === "rejected" || status === "pending") {
              updates[booking.id] = status;
            }
          } catch {
            // Silently ignore status lookup errors
          }
        })
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setReviewStatusByBooking((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, bookings]);

  const parseBookingTimestamp = (dateStr?: string) => {
    if (!dateStr) return 0;
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
    }
    const ts = new Date(dateStr).getTime();
    return Number.isNaN(ts) ? 0 : ts;
  };

  const formatVisitDate = (dateStr?: string) => {
    if (!dateStr) return "Flexible Date";
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const d = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  // Parse dates and categorize bookings
  const categorizedBookings = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTs = today.getTime();
    
    const pending: Booking[] = [];
    const upcoming: Booking[] = [];
    const completed: Booking[] = [];
    const cancelled: Booking[] = [];
    const rejected: Booking[] = [];

    bookings.forEach((booking) => {
      if (booking.status === "pending") {
        pending.push(booking);
      } else if (booking.status === "confirmed") {
        upcoming.push(booking);
      } else if (booking.status === "completed") {
        completed.push(booking);
      } else if (booking.status === "cancelled") {
        cancelled.push(booking);
      } else if (booking.status === "rejected") {
        rejected.push(booking);
      } else {
        const bookingTs = parseBookingTimestamp(booking.bookingDate);
        if (bookingTs >= todayTs) {
          upcoming.push(booking);
        } else {
          completed.push(booking);
        }
      }
    });

    // Sort: upcoming/pending soonest first; completed/cancelled/rejected newest first
    pending.sort((a, b) => parseBookingTimestamp(a.bookingDate) - parseBookingTimestamp(b.bookingDate));
    upcoming.sort((a, b) => parseBookingTimestamp(a.bookingDate) - parseBookingTimestamp(b.bookingDate));
    completed.sort((a, b) => parseBookingTimestamp(b.bookingDate) - parseBookingTimestamp(a.bookingDate));
    cancelled.sort((a, b) => parseBookingTimestamp(b.bookingDate) - parseBookingTimestamp(a.bookingDate));
    rejected.sort((a, b) => parseBookingTimestamp(b.bookingDate) - parseBookingTimestamp(a.bookingDate));

    return { pending, upcoming, completed, cancelled, rejected };
  }, [bookings]);

  // Handle mock cancellation
  const handleCancelBooking = async (bookingId: string) => {
    if (!user) return;
    try {
      await cancelBooking(bookingId);
    } catch (e) {
      console.error("Failed to cancel booking", e);
    }
  };

  const currentList = useMemo(() => {
    if (activeTab === "upcoming") {
      const combined = [...categorizedBookings.pending, ...categorizedBookings.upcoming];
      combined.sort((a, b) => parseBookingTimestamp(a.bookingDate) - parseBookingTimestamp(b.bookingDate));
      return combined;
    } else {
      const combined = [
        ...categorizedBookings.completed,
        ...categorizedBookings.cancelled,
        ...categorizedBookings.rejected
      ];
      combined.sort((a, b) => parseBookingTimestamp(b.bookingDate) - parseBookingTimestamp(a.bookingDate));
      return combined;
    }
  }, [activeTab, categorizedBookings]);

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F7F9] dark:bg-slate-950 transition-colors duration-300 font-sans pb-16 flex flex-col items-center justify-center px-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/60 dark:border-slate-800/60 shadow-xl text-center space-y-6">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-brand/5 dark:bg-brand/10 text-brand rounded-full flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
          </div>
          
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {t('signInRequired', 'Sign In Required')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
              {t('signInRequiredBookingsDesc', 'Please sign in to view your bookings, download ticket vouchers, and manage your upcoming reservations.')}
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-3">
            <button
              onClick={onNavigateToSignIn}
              className="w-full py-3 px-5 bg-brand hover:bg-brand-dark text-white font-bold rounded-xl transition-colors text-sm shadow-sm cursor-pointer"
            >
              {t('signIn', 'Sign In')}
            </button>
            <button
              onClick={onBackToHome}
              className="w-full py-3 px-5 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-sm cursor-pointer"
            >
              {t('returnToHome', 'Return to Home')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F4F7F9] dark:bg-slate-950 transition-colors duration-300 font-sans pb-24 lg:pb-16">
      {/* Header section with ambient glow */}
      <div className="relative bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/80 pt-6 sm:pt-8 pb-8 sm:pb-10 overflow-hidden">
        <div className="absolute top-0 right-0 w-full max-w-[500px] h-[240px] sm:h-[300px] bg-brand/5 blur-[100px] rounded-full pointer-events-none" />
        <div className="absolute -left-10 bottom-0 w-full max-w-[300px] h-[200px] bg-indigo-500/5 blur-[80px] rounded-full pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-10">
          {/* Back Navigation */}
          <div className="flex items-center justify-between mb-5 sm:mb-6">
            <button
              onClick={onBackToHome}
              className="group flex items-center gap-2 min-h-[40px] text-xs font-black text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 uppercase tracking-widest transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
              <span>{t('backToHome', 'Back to Home')}</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className="p-2 bg-brand/10 dark:bg-brand/20 rounded-xl border border-brand/20 dark:border-brand/30">
                  <Ticket className="w-5 h-5 text-brand" />
                </div>
                <span className="text-xs font-black uppercase tracking-widest text-brand bg-brand/5 dark:bg-brand/10 px-2.5 py-1 rounded-md">
                  {t('reservationHub', 'Reservation Hub')}
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-slate-50">
                {t('myTickets', 'My tickets')}
              </h1>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-2 max-w-2xl">
                {t('myTicketsDesc', 'These tickets were either purchased with the same email used in your Tiqsey account or when you were signed in.')}
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-start gap-4 w-full md:w-auto shrink-0 bg-slate-50 dark:bg-slate-950 px-4 sm:px-5 py-3.5 sm:py-4 rounded-2xl border border-slate-100 dark:border-slate-850 select-none">
              <div className="flex flex-col items-start sm:items-end pr-4 border-r border-slate-200 dark:border-slate-850">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  {t('upcoming', 'Upcoming')}
                </span>
                <span className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">
                  {categorizedBookings.pending.length + categorizedBookings.upcoming.length} {t('active', 'Active')}
                </span>
              </div>
              <div className="flex flex-col pl-1.5">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  {t('completed', 'Completed')}
                </span>
                <span className="text-lg sm:text-xl font-black text-emerald-500 tabular-nums">
                  {categorizedBookings.completed.length} {t('done', 'Done')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-10 mt-6 sm:mt-10">
        <div className="space-y-8">
          {/* Navigation Tabs */}
          <LayoutGroup id="my-bookings-tabs">
          <div className="flex items-center gap-2 border-b border-slate-200/60 dark:border-slate-800/80 pb-px overflow-x-auto scrollbar-none">
            {[
              { id: "upcoming", label: "Upcoming", count: categorizedBookings.pending.length + categorizedBookings.upcoming.length },
              { id: "completed", label: "Completed", count: categorizedBookings.completed.length + categorizedBookings.cancelled.length + categorizedBookings.rejected.length },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`relative py-3.5 px-4 sm:px-6 text-sm font-bold transition-all duration-200 flex items-center gap-2.5 cursor-pointer outline-none ${
                    isActive
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                  }`}
                >
                  <span>{tab.id === 'upcoming' ? t('upcoming', 'Upcoming') : t('completed', 'Completed')}</span>
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      isActive
                        ? "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                        : "bg-slate-50 dark:bg-slate-900 text-slate-400"
                    }`}
                  >
                    {tab.count}
                  </span>
                  {isActive && (
                    <motion.div
                      layoutId="active-bookings-tab"
                      className="absolute bottom-0 left-0 right-0 h-[3px] bg-brand rounded-full"
                      transition={{ type: "spring", stiffness: 350, damping: 30 }}
                    />
                  )}
                </button>
              );
            })}
          </div>
          </LayoutGroup>

          {/* Bookings List / Empty State */}
          <div className="space-y-4 w-full">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 capitalize">
              {activeTab === "upcoming" ? t('upcoming', 'Upcoming') : t('completed', 'Completed')} ({currentList.length})
            </h3>

            {currentList.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center shadow-sm border border-slate-100 dark:border-slate-850 flex flex-col items-center max-w-xl mx-auto mt-2"
              >
                <div className="w-16 h-16 rounded-full bg-slate-50 dark:bg-slate-950 flex items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 mb-5">
                  <Ticket className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                </div>
                <h3 className="text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight capitalize">
                  {activeTab === "upcoming" ? t('noUpcomingBookings', 'No confirmed/upcoming tickets found') : t('noCompletedBookings', 'No completed tickets found')}
                </h3>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                  {activeTab === "upcoming"
                    ? t('noUpcomingBookingsDesc', "Looks like you don't have any upcoming trips scheduled. Time to plan your next adventure!")
                    : t('noCompletedBookingsDesc', "Your completed journeys and ticket history will show up here once you have taken them.")}
                </p>
                {activeTab === "upcoming" && (
                  <button
                    onClick={onNavigateToAttractions}
                    className="mt-6 px-6 h-11 bg-brand hover:bg-brand-dark text-white text-[13px] font-black uppercase tracking-wider rounded-xl shadow-md flex items-center gap-2 cursor-pointer transition-all active:scale-95"
                  >
                    <Compass className="w-4 h-4" />
                    <span>{t('browseAttractions', 'Browse Attractions')}</span>
                  </button>
                )}
              </motion.div>
            ) : (
              <div className="flex flex-col gap-5 w-full">
                {currentList.map((booking) => {
                  const todayStart = new Date();
                  todayStart.setHours(0, 0, 0, 0);
                  const bookingTs = parseBookingTimestamp(booking.bookingDate);
                  const isPending = booking.status === "pending";
                  const isUpcoming = booking.status === "confirmed" || (!booking.status && bookingTs >= todayStart.getTime());
                  const isCompleted = booking.status === "completed" || (!booking.status && bookingTs < todayStart.getTime());
                  const isCancelled = booking.status === "cancelled";
                  const isRejected = booking.status === "rejected";

                  return (
                    <motion.div
                      key={booking.id}
                      layoutId={`booking-card-${booking.id}`}
                      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-3xs hover:shadow-2xs transition-all flex flex-col gap-4 relative"
                    >
                      {/* Top Section: Image on left, Content on right */}
                      <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
                        {/* Image Block */}
                        <div className="w-full sm:w-28 sm:h-28 h-32 rounded-lg overflow-hidden shrink-0 bg-slate-50 border border-slate-150 dark:border-slate-800 relative">
                          <img
                            src={booking.attractionImageUrl}
                            alt={booking.attractionName}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          {booking.city && (
                            <div className="absolute top-1.5 left-1.5 bg-black/75 px-1.5 py-0.5 rounded text-[9px] font-black text-white uppercase tracking-wider">
                              {booking.city}
                            </div>
                          )}
                        </div>

                        {/* Content Block */}
                        <div className="flex-1 min-w-0 space-y-2">
                          {/* IDs & Badge Row */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] sm:text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                              <span>PNR: <strong className="text-slate-600 dark:text-slate-350 font-extrabold">{booking.pnr_number || booking.bookingRef}</strong></span>
                              <span className="text-slate-300 dark:text-slate-700 select-none">&bull;</span>
                              <span>Order: <strong className="text-slate-600 dark:text-slate-350 font-extrabold">{booking.order_number || booking.orderId || booking.id.replace('book-', 'OD')}</strong></span>
                            </div>

                            {/* Badges */}
                            {booking.status === 'pending' && (
                              <span className="flex items-center gap-1 text-[10px] font-extrabold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-amber-150 dark:border-amber-900/30">
                                {t('pendingStatus', 'Pending')}
                              </span>
                            )}
                            {booking.status === 'confirmed' && (
                              <span className="flex items-center gap-1.5 text-[10px] font-extrabold text-[#0070bc] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-blue-150/30 dark:border-blue-900/30">
                                {t('confirmedStatus', 'Confirmed')}
                              </span>
                            )}
                            {booking.status === 'completed' && (
                              <span className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-emerald-150/50 dark:border-emerald-900/30">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                {t('completedStatus', 'Completed')}
                              </span>
                            )}
                            {booking.status === 'cancelled' && (
                              <span className="flex items-center gap-1 text-[10px] font-extrabold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-rose-150/50 dark:border-rose-900/30">
                                <XCircle className="w-3 h-3 text-rose-500" />
                                {t('cancelledStatus', 'Cancelled')}
                              </span>
                            )}
                            {booking.status === 'rejected' && (
                              <span className="flex items-center gap-1 text-[10px] font-extrabold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15 px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-orange-200/80 dark:border-orange-500/30">
                                <XCircle className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                                {t('rejectedStatus', 'Rejected')}
                              </span>
                            )}
                            {booking.paymentMethod === 'paypal' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#003087] dark:text-[#75b8ff] bg-[#0070ba]/10 px-2 py-0.5 rounded-md uppercase tracking-wider border border-[#0070ba]/20">
                                PayPal{booking.paymentStatus === 'refunded' ? ' • Refunded' : ''}
                              </span>
                            )}
                          </div>

                          {/* Attraction Title */}
                          <h4 className="text-base sm:text-[17px] font-bold text-[#0a3560] dark:text-white tracking-tight leading-snug line-clamp-2">
                            {booking.attractionName}
                          </h4>

                          {/* Details Row: Tickets badge + Date + Price */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
                            {/* Tickets badge */}
                            <div className="flex items-center gap-1.5">
                              <div className="w-5 h-5 rounded-full bg-[#5fa6d9]/15 dark:bg-[#5fa6d9]/25 text-[#0a3560] dark:text-slate-350 flex items-center justify-center text-[10px] font-black">
                                {booking.ticketsCount}
                              </div>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {booking.ticketsCount === 1 ? "Ticket" : "Tickets"}
                              </span>
                            </div>

                            <span className="text-slate-300 dark:text-slate-700 select-none">&bull;</span>

                            {/* Date */}
                            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 font-semibold">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                              <span>
                                {formatVisitDate(booking.bookingDate)}
                              </span>
                            </div>

                            <span className="text-slate-300 dark:text-slate-700 select-none">&bull;</span>

                            {/* Price */}
                            <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums" dir="ltr">
                              {booking.paymentCurrency && booking.paymentPrice !== undefined ? (
                                formatRecordedPrice(booking.paymentPrice, booking.paymentCurrency)
                              ) : (
                                formatPrice(booking.totalPrice, "EUR")
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Row: Actions with a dividing border */}
                      <div className="border-t border-slate-150 dark:border-slate-800/80 pt-3 flex flex-wrap items-center justify-between gap-3">
                        {/* Left Actions: Download PDF Voucher */}
                        <button
                          onClick={() => setSelectedBookingForTicket(booking)}
                          className="text-[#0070bc] hover:text-[#005c9e] hover:underline text-xs font-bold flex items-center gap-1.5 min-h-[38px] cursor-pointer transition-colors"
                        >
                          <span>↓</span>
                          <span>{t('downloadPdfVoucher', 'Download PDF voucher')}</span>
                        </button>

                        {/* Right Actions: Rate or Cancel */}
                        <div className="flex items-center gap-2">
                          {(isUpcoming || isPending) && (
                            <button
                              onClick={() => setCancellingBookingId(booking.id)}
                              className="text-xs font-bold text-slate-400 hover:text-red-600 min-h-[38px] px-2 transition-colors cursor-pointer"
                            >
                              Cancel Booking
                            </button>
                          )}

                           {booking.status === "completed" && (
                            <div className="flex items-center gap-2">
                              {booking.rating || reviewStatusByBooking[booking.id] ? (
                                <div className="flex items-center gap-2">
                                  <div className="flex items-center gap-1 text-xs font-bold text-[#0a3560] dark:text-amber-400">
                                    <Star className="w-3.5 h-3.5 fill-amber-400 stroke-none" />
                                    <span>Rated {booking.rating || 5}/5</span>
                                  </div>
                                  <span
                                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                      reviewStatusByBooking[booking.id] === "approved"
                                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                                        : reviewStatusByBooking[booking.id] === "rejected"
                                        ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300/80 dark:border-slate-600/70"
                                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                                    }`}
                                  >
                                    {reviewStatusByBooking[booking.id] === "approved"
                                      ? "Published"
                                      : reviewStatusByBooking[booking.id] === "rejected"
                                      ? "Rejected"
                                      : "Pending Review"}
                                  </span>
                                </div>
                              ) : isBookingRefunded(booking.paymentStatus, booking.refundedAt) ? (
                                <span className="text-[10px] font-semibold text-slate-400 italic">
                                  Refunded — not eligible for review
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRatingBookingId(booking.id);
                                    setRatingValue(5);
                                    setReviewComment("");
                                    setReviewPhotos([]);
                                    setReviewPhotoErrors([]);
                                    setReviewError("");
                                    setReviewSuccessNotice("");
                                    setRatingHover(0);
                                  }}
                                  className="text-xs font-bold text-[#0070bc] hover:text-[#005c9e] hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Star className="w-3.5 h-3.5 fill-current" />
                                  <span>Rate Experience</span>
                                </button>
                              )}
                            </div>
                          )}

                          {isCancelled && (
                            <span className="text-[10px] font-semibold text-slate-400 italic">
                              Cancelled
                            </span>
                          )}

                          {isRejected && (
                            <span className="text-[10px] font-semibold text-orange-600 dark:text-orange-400 italic">
                              Rejected
                            </span>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Ticket Pass Modal (with simulated QR code and barcode) */}
      <AnimatePresence>
        {selectedBookingForTicket && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedBookingForTicket(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white dark:bg-slate-900 w-full max-w-md max-h-[90dvh] rounded-[28px] sm:rounded-[32px] overflow-hidden shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col font-sans z-10 animate-fadeIn"
            >
              {/* Top Cover Block with Image */}
              <div className="h-32 bg-slate-100 relative shrink-0">
                <img
                  src={selectedBookingForTicket.attractionImageUrl}
                  alt={selectedBookingForTicket.attractionName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <span className="text-[9px] font-black uppercase tracking-widest bg-brand px-2 py-0.5 rounded-full select-none">
                    Boarding Pass
                  </span>
                  <h3 className="text-base font-black tracking-tight mt-1 truncate">
                    {selectedBookingForTicket.attractionName}
                  </h3>
                </div>
              </div>

              {/* Scalloped ticket cutouts divider */}
              <div className="relative h-4 bg-white dark:bg-slate-900 flex items-center justify-between px-3 shrink-0 select-none">
                <div className="w-5 h-5 rounded-full bg-black/60 absolute -left-2.5" />
                <div className="w-full border-b border-dashed border-slate-200 dark:border-slate-800 mx-2" />
                <div className="w-5 h-5 rounded-full bg-black/60 absolute -right-2.5" />
              </div>

              {/* Ticket Details */}
              <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 flex-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 overflow-y-auto">
                <div className="grid grid-cols-2 gap-y-4 gap-x-2">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                      BOOKING REF (PNR)
                    </span>
                    <span className="text-sm font-mono font-extrabold text-slate-800 dark:text-slate-200">
                      {selectedBookingForTicket.pnr_number || selectedBookingForTicket.bookingRef}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                      ORDER NUMBER
                    </span>
                    <span className="text-sm font-mono font-extrabold text-slate-800 dark:text-slate-200">
                      {selectedBookingForTicket.order_number || selectedBookingForTicket.orderId || selectedBookingForTicket.id.replace('book-', 'OD')}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                      CITY / REGION
                    </span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                      {selectedBookingForTicket.city}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                      VISIT DATE
                    </span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                      {formatVisitDate(selectedBookingForTicket.bookingDate)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                      PASSENGER(S)
                    </span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                      {selectedBookingForTicket.ticketsCount} {selectedBookingForTicket.ticketsCount === 1 ? "Person" : "People"}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                      TICKET STATUS
                    </span>
                    {selectedBookingForTicket.status === "pending" && (
                      <span className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-black text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 rounded-full uppercase tracking-wider border border-amber-100 dark:border-amber-900/30 shadow-2xs animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Confirmation Pending
                      </span>
                    )}
                    {selectedBookingForTicket.status === "confirmed" && (
                      <span className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 px-2.5 py-1 rounded-full uppercase tracking-wider border border-blue-100 dark:border-blue-900/30 shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                        Confirmed
                      </span>
                    )}
                    {selectedBookingForTicket.status === "completed" && (
                      <span className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full uppercase tracking-wider border border-emerald-100/50 dark:border-emerald-900/30 shadow-2xs">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                        Completed
                      </span>
                    )}
                    {selectedBookingForTicket.status === "cancelled" && (
                      <span className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 rounded-full uppercase tracking-wider border border-rose-100 dark:border-rose-900/30 shadow-2xs">
                        <XCircle className="w-3 h-3 text-rose-500 dark:text-rose-400" />
                        Cancelled
                      </span>
                    )}
                    {selectedBookingForTicket.status === "rejected" && (
                      <span className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-black text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15 px-2 py-0.5 rounded-full uppercase tracking-wider border border-orange-200/80 dark:border-orange-500/30 shadow-2xs">
                        <XCircle className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                        Rejected
                      </span>
                    )}
                  </div>
                </div>

                {/* Simulated QR Code */}
                <div className="flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-100 dark:border-slate-850">
                  <div className="w-40 h-40 bg-white p-3 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-center select-none">
                    <QrCode className="w-full h-full text-slate-900" strokeWidth={1.5} />
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 mt-3 uppercase tracking-wider">
                    Scan At Gate Entrance
                  </span>
                </div>

                {/* Barcode line */}
                <div className="flex flex-col items-center select-none pt-2">
                  <div className="h-8 w-full flex items-center justify-between gap-0.5 opacity-85">
                    {Array.from({ length: 48 }).map((_, i) => {
                      const widthClass = i % 3 === 0 ? "w-1" : i % 5 === 0 ? "w-1.5" : "w-0.5";
                      return (
                        <div
                          key={i}
                          className={`h-full bg-slate-800 dark:bg-slate-200 ${widthClass}`}
                        />
                      );
                    })}
                  </div>
                  <span className="text-[10px] font-mono font-bold text-slate-400 mt-2 select-all">
                    *{selectedBookingForTicket.id.toUpperCase()}*
                  </span>
                </div>
              </div>

              {/* Print / Action Footer */}
              <div className="p-4 sm:p-5 pb-safe bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-850 flex items-center gap-3 shrink-0 select-none">
                <button
                  onClick={() => {
                    downloadTicketVoucher({
                      bookingId: selectedBookingForTicket.id,
                      bookingRef: selectedBookingForTicket.bookingRef,
                      order_number: selectedBookingForTicket.order_number,
                      pnr_number: selectedBookingForTicket.pnr_number,
                      attractionName: selectedBookingForTicket.attractionName,
                      attractionImageUrl: selectedBookingForTicket.attractionImageUrl,
                      city: selectedBookingForTicket.city,
                      bookingDate: selectedBookingForTicket.bookingDate,
                      passengerName: selectedBookingForTicket.guestInfo?.name || user?.name || "Valued Explorer",
                      ticketsCount: selectedBookingForTicket.ticketsCount,
                      totalPrice: selectedBookingForTicket.paymentCurrency && selectedBookingForTicket.paymentPrice !== undefined ? (
                        formatRecordedPrice(selectedBookingForTicket.paymentPrice, selectedBookingForTicket.paymentCurrency)
                      ) : selectedBookingForTicket.totalPrice,
                      additionalPassengers: selectedBookingForTicket.passengers || selectedBookingForTicket.guestInfo?.passengers,
                    });
                  }}
                  className="flex-1 h-11 bg-brand text-white text-xs font-black uppercase tracking-wider rounded-xl hover:bg-opacity-95 shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('downloadTicket', 'Download PDF')}</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="w-12 h-11 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl flex items-center justify-center cursor-pointer transition-colors"
                  title="Print Ticket"
                >
                  <Printer className="w-4.5 h-4.5" />
                </button>
                <button
                  onClick={() => setSelectedBookingForTicket(null)}
                  className="h-11 px-4 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Write Experience Review Modal */}
      <AnimatePresence>
        {ratingBookingId && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isSubmittingReview) setRatingBookingId(null);
              }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-white dark:bg-slate-900 w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 font-sans z-10"
            >
              <h3 className="text-xl font-black text-slate-900 dark:text-slate-50 tracking-tight flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>Rate & Review Experience</span>
              </h3>
              <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase mt-1 tracking-wider">
                {bookings.find(b => b.id === ratingBookingId)?.attractionName}
              </p>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-3 leading-relaxed">
                Share your verified feedback. Only one review is allowed per completed booking, and all reviews are marked <strong>Pending</strong> until approved by an admin.
              </p>

              {/* Star interactive array */}
              <div className="flex flex-col items-center gap-2 py-4 my-4 bg-slate-50/50 dark:bg-slate-950/40 rounded-2xl border border-slate-100 dark:border-slate-850">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Tap to Rate (1–5 Stars)
                </span>
                <div className="flex items-center gap-2.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const isFilled = star <= (ratingHover || ratingValue);
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setRatingHover(star)}
                        onMouseLeave={() => setRatingHover(0)}
                        onClick={() => setRatingValue(star)}
                        className="text-slate-300 dark:text-slate-700 hover:scale-125 transition-all cursor-pointer focus:outline-none"
                      >
                        <Star
                          className={`w-8 h-8 transition-all ${
                            isFilled
                              ? "text-amber-500 fill-amber-500 drop-shadow-sm"
                              : "text-slate-300 dark:text-slate-800"
                          }`}
                          strokeWidth={isFilled ? 0 : 2}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Review Comment Text Area */}
              <div className="mt-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                    Write Your Review
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {reviewComment.trim().length} / {REVIEW_MAX_COMMENT_LENGTH}
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  minLength={REVIEW_MIN_COMMENT_LENGTH}
                  maxLength={REVIEW_MAX_COMMENT_LENGTH}
                  placeholder="Describe your experience: what did you love, what could be improved? Help other travelers make informed choices!"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold outline-hidden focus:border-brand focus:ring-1 focus:ring-brand text-slate-800 dark:text-neutral-100 placeholder-slate-450"
                />
              </div>

              {/* Optional Experience Photos */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                    Experience Photos (Optional · max {REVIEW_MAX_PHOTOS})
                  </label>
                  {reviewPhotos.length < REVIEW_MAX_PHOTOS && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <Images className="w-3.5 h-3.5" />
                      <span>Add Photos</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="sr-only"
                        onChange={async (e) => {
                          const files = e.target.files;
                          if (!files || files.length === 0) return;
                          const { photos, errors } = await processReviewPhotoFiles(files, reviewPhotos.length);
                          if (photos.length > 0) {
                            setReviewPhotos((prev) => [...prev, ...photos].slice(0, REVIEW_MAX_PHOTOS));
                          }
                          setReviewPhotoErrors(errors);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
                </div>
                {reviewPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {reviewPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || "Review upload preview"}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReviewPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                          }
                          aria-label="Remove photo"
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {reviewPhotoErrors.length > 0 && (
                  <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    {reviewPhotoErrors.join(" ")}
                  </p>
                )}
              </div>

              {reviewSuccessNotice && (
                <div className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 rounded-xl">
                  {reviewSuccessNotice}
                </div>
              )}

              {reviewError && (
                <div className="mt-3 text-xs font-bold text-red-500 bg-red-500/5 border border-red-500/10 p-3 rounded-xl">
                  {reviewError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 mt-6 border-t border-slate-100 dark:border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={isSubmittingReview}
                  onClick={() => setRatingBookingId(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (ratingValue === 0) {
                      setReviewError("Please choose a rating (1–5 stars).");
                      return;
                    }
                    if (reviewComment.trim().length < REVIEW_MIN_COMMENT_LENGTH) {
                      setReviewError(`Please write at least ${REVIEW_MIN_COMMENT_LENGTH} characters describing your experience.`);
                      return;
                    }

                    setIsSubmittingReview(true);
                    setReviewError("");
                    try {
                      const booking = bookings.find(b => b.id === ratingBookingId);
                      if (!booking) {
                        throw new Error("Booking not found.");
                      }
                      const result = await submitReview(
                        ratingBookingId,
                        booking.attractionId,
                        ratingValue,
                        reviewComment.trim(),
                        reviewPhotos
                      );
                      setReviewStatusByBooking((prev) => ({
                        ...prev,
                        [ratingBookingId]: result.status || "pending",
                      }));
                      setReviewSuccessNotice(result.message);
                      setTimeout(() => {
                        setRatingBookingId(null);
                        setReviewSuccessNotice("");
                      }, 1400);
                    } catch (err: any) {
                      setReviewError(err.message || "Failed to submit review. Please try again.");
                    } finally {
                      setIsSubmittingReview(false);
                    }
                  }}
                  disabled={ratingValue === 0 || reviewComment.trim().length < REVIEW_MIN_COMMENT_LENGTH || isSubmittingReview}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-sm transition-all ${
                    ratingValue > 0 && reviewComment.trim().length >= REVIEW_MIN_COMMENT_LENGTH && !isSubmittingReview
                      ? "bg-brand hover:bg-brand-dark cursor-pointer active:scale-95"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  {isSubmittingReview ? "Submitting..." : "Submit for Approval"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mock Cancel Confirmation Dialog */}
      <AnimatePresence>
        {cancellingBookingId && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCancellingBookingId(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 font-sans z-10"
            >
              <div className="flex items-center gap-3 text-[#e3000f]">
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-black tracking-tight">
                  Cancel Booking?
                </h3>
              </div>
              
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-3.5 leading-relaxed">
                Are you sure you want to cancel this booking? This will cancel your ticket vouchers. Refund policies apply based on cancellation notice hours.
              </p>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => setCancellingBookingId(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer border border-transparent"
                >
                  Keep Booking
                </button>
                <button
                  onClick={() => {
                    handleCancelBooking(cancellingBookingId);
                    setCancellingBookingId(null);
                  }}
                  className="px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-white bg-[#e3000f] hover:bg-opacity-90 shadow-sm transition-all cursor-pointer active:scale-95"
                >
                  Confirm Cancellation
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
