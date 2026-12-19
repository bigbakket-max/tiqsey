import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Star,
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  RefreshCw,
  ShieldCheck,
  Clock,
  Image as ImageIcon,
  MessageSquareText,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { resolveApiUrl } from '../../utils/appConfig';
import { useAdminToast } from '../contexts/AdminToastContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { ReferenceBadge } from '../components/ReferenceBadge';
import {
  formatReviewDateLabel,
  type ReviewModerationStatus,
  type ReviewPolicyRecord,
} from '../../shared/reviewPolicy';

type StatusTab = 'pending' | 'approved' | 'rejected' | 'all';

interface ReviewCounts {
  all: number;
  pending: number;
  approved: number;
  rejected: number;
}

const STATUS_BADGE_MAP: Record<ReviewModerationStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30',
  },
  approved: {
    label: 'Approved',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30',
  },
  rejected: {
    label: 'Rejected',
    className:
      'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-300/80 dark:border-slate-600/70',
  },
};

export default function Reviews() {
  const { notify } = useAdminToast();
  const perms = useAdminPermission('bookings');
  const canModerate = perms.canApprove;
  const canDelete = perms.canDelete;

  const [activeTab, setActiveTab] = useState<StatusTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [reviews, setReviews] = useState<ReviewPolicyRecord[]>([]);
  const [counts, setCounts] = useState<ReviewCounts>({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ status: activeTab });
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await fetch(resolveApiUrl(`/api/admin/reviews?${params.toString()}`), {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load reviews.');
      }
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      if (data.counts) setCounts(data.counts);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customer reviews.');
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, searchQuery]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleModerate = async (review: ReviewPolicyRecord, decision: 'approved' | 'rejected') => {
    if (!canModerate) {
      notify('error', 'You do not have permission to moderate reviews.', { title: 'Access Denied' });
      return;
    }
    setActingId(review.id);
    try {
      const note = (notesById[review.id] ?? review.moderationNote ?? '').trim();
      const res = await fetch(resolveApiUrl(`/api/admin/reviews/${encodeURIComponent(review.id)}/moderate`), {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ status: decision, moderationNote: note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Moderation update failed.');
      }
      notify(
        'success',
        decision === 'approved'
          ? `Review by ${review.userName} is now published.`
          : `Review by ${review.userName} has been rejected.`,
        { title: decision === 'approved' ? 'Review Approved' : 'Review Rejected' }
      );
      await loadReviews();
    } catch (err: any) {
      notify('error', err?.message || 'Could not update review status.', { title: 'Action Failed' });
    } finally {
      setActingId(null);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!canDelete) {
      notify('error', 'You do not have permission to remove reviews.', { title: 'Access Denied' });
      return;
    }
    setActingId(reviewId);
    try {
      const res = await fetch(resolveApiUrl(`/api/admin/reviews/${encodeURIComponent(reviewId)}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to delete review.');
      }
      setConfirmDeleteId(null);
      notify('info', 'The review has been permanently removed.', { title: 'Review Removed' });
      await loadReviews();
    } catch (err: any) {
      notify('error', err?.message || 'Could not delete review.', { title: 'Delete Failed' });
    } finally {
      setActingId(null);
    }
  };

  const averageApproved = useMemo(() => {
    const approved = reviews.filter((r) => r.status === 'approved');
    if (approved.length === 0) return '—';
    const avg = approved.reduce((acc, r) => acc + Number(r.rating || 0), 0) / approved.length;
    return avg.toFixed(1);
  }, [reviews]);

  const tabs: Array<{ id: StatusTab; label: string; count: number }> = [
    { id: 'pending', label: 'Pending', count: counts.pending },
    { id: 'approved', label: 'Approved', count: counts.approved },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
    { id: 'all', label: 'All Reviews', count: counts.all },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Visitor Reviews & Moderation
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Only verified completed-booking reviews are accepted. Approve reviews before they appear publicly on activity pages.
          </p>
        </div>
        <button
          type="button"
          onClick={loadReviews}
          disabled={isLoading}
          className="self-start sm:self-center inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0b66f5] hover:text-[#0b66f5] transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending Approval</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Published (Approved)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {counts.approved}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Rejected</span>
            <XCircle className="w-4 h-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {counts.rejected}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Submitted</span>
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {counts.all}
            </p>
            {averageApproved !== '—' && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                ({averageApproved} avg)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'border-[#0b66f5] text-[#0b66f5] dark:text-blue-400 dark:border-blue-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    active
                      ? 'bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reviewer, activity, order..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0b66f5]"
          />
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-4 flex items-center gap-2.5 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-[#0b66f5]" />
          <span className="text-xs font-medium">Loading reviews...</span>
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl py-16 px-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <MessageSquareText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            No {activeTab === 'all' ? '' : activeTab} reviews found
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Submitted reviews from verified customers with completed bookings will appear here for moderation.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {reviews.map((rev) => {
            const badge = STATUS_BADGE_MAP[rev.status] || STATUS_BADGE_MAP.pending;
            const busy = actingId === rev.id;
            const noteVal = notesById[rev.id] ?? rev.moderationNote ?? '';

            return (
              <article
                key={rev.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
              >
                {/* Top Meta Row */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {rev.userName}
                      </span>
                      {rev.userEmail && (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          ({rev.userEmail})
                        </span>
                      )}
                      {rev.verifiedBooking && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Booking
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {rev.attractionName || rev.attractionId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatReviewDateLabel(rev.createdAt)}</span>
                      {rev.orderNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <ReferenceBadge label="Order ID" value={rev.orderNumber} tone="order" size="xs" />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-4 h-4 ${
                            s <= rev.rating
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-200 dark:text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                </div>

                {/* Comment */}
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {rev.comment}
                </p>

                {/* Uploaded Photos */}
                {rev.photos && rev.photos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {rev.photos.map((photo) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxUrl(photo.url)}
                        className="group relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
                        title="View uploaded review photo"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || 'Customer review photo'}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-1 right-1 bg-black/55 text-white rounded p-0.5">
                          <ImageIcon className="w-3 h-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Moderation Note & Controls */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    {canModerate ? (
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [rev.id]: e.target.value }))
                        }
                        placeholder="Optional internal moderation note (e.g. reason for rejection)"
                        className="w-full h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-[#0b66f5]"
                      />
                    ) : rev.moderationNote ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Note: {rev.moderationNote}
                      </p>
                    ) : null}
                    {rev.moderatedBy && rev.moderatedAt && (
                      <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                        Last moderated by {rev.moderatedBy} · {formatReviewDateLabel(rev.moderatedAt)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canModerate && rev.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleModerate(rev, 'approved')}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>Approve</span>
                      </button>
                    )}
                    {canModerate && rev.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleModerate(rev, 'rejected')}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(rev.id)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-700 dark:text-red-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Remove review permanently?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              This will delete the customer's review and recalculate the activity's rating using approved reviews only.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 px-4 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actingId === confirmDeleteId}
                onClick={() => handleDelete(confirmDeleteId)}
                className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {actingId === confirmDeleteId ? 'Removing...' : 'Remove Review'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Review attachment preview"
            className="max-w-full max-h-[85dvh] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
