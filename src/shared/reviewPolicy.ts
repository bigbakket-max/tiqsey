export type ReviewModerationStatus = 'pending' | 'approved' | 'rejected';

export interface ReviewPhotoItem {
  id: string;
  url: string;
  caption?: string;
}

export interface ReviewPolicyRecord {
  id: string;
  bookingId: string;
  orderNumber?: string;
  attractionId: string;
  attractionName?: string;
  userId: string;
  userName: string;
  userEmail?: string;
  rating: number;
  comment: string;
  photos: ReviewPhotoItem[];
  status: ReviewModerationStatus;
  verifiedBooking: boolean;
  moderationNote?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ActivityRatingStats {
  averageRating: number;
  totalReviews: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export const REVIEW_MIN_COMMENT_LENGTH = 10;
export const REVIEW_MAX_COMMENT_LENGTH = 2000;
export const REVIEW_MAX_PHOTOS = 3;
export const REVIEW_MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB per photo
export const REVIEW_ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ELIGIBLE_REVIEW_BOOKING_STATUS = 'completed';

const BLOCKED_CONTENT_PATTERNS: RegExp[] = [
  /\b(fuck|shit|asshole|bitch|cunt|nigger|faggot|retard|motherfucker)\b/i,
  /\b(buy now|click here|free money|crypto giveaway|whatsapp me|telegram\s*@|earn \$\d+|viagra|casino bonus|porn|xxx)\b/i,
  /(https?:\/\/[^\s]+){2,}/i, // More than 1 external URL in a review
  /(.)\1{9,}/, // 10+ repeated characters (spam padding)
];

export function isBookingStatusEligibleForReview(rawStatus?: string | null): boolean {
  const s = String(rawStatus || '').toLowerCase().trim();
  return s === ELIGIBLE_REVIEW_BOOKING_STATUS;
}

export function isBookingRefunded(
  rawPaymentStatus?: string | null,
  rawRefundedAt?: string | null
): boolean {
  const p = String(rawPaymentStatus || '').toLowerCase().trim();
  const r = String(rawRefundedAt || '').trim();
  return p === 'refunded' || r.length > 0;
}

export function isBookingEligibleForReview(
  rawStatus?: string | null,
  rawPaymentStatus?: string | null,
  rawRefundedAt?: string | null
): boolean {
  if (isBookingRefunded(rawPaymentStatus, rawRefundedAt)) return false;
  return isBookingStatusEligibleForReview(rawStatus);
}

export function validateReviewCommentContent(rawComment: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  // Strip HTML tags and control characters for safe plain-text storage
  const sanitized = String(rawComment || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();

  if (sanitized.length < REVIEW_MIN_COMMENT_LENGTH) {
    return {
      valid: false,
      sanitized,
      error: `Please write at least ${REVIEW_MIN_COMMENT_LENGTH} characters describing your experience.`,
    };
  }
  if (sanitized.length > REVIEW_MAX_COMMENT_LENGTH) {
    return {
      valid: false,
      sanitized,
      error: `Reviews must be ${REVIEW_MAX_COMMENT_LENGTH} characters or fewer.`,
    };
  }

  for (const pattern of BLOCKED_CONTENT_PATTERNS) {
    if (pattern.test(sanitized)) {
      return {
        valid: false,
        sanitized,
        error: 'Your review contains restricted language, excessive links, or spam patterns. Please revise it.',
      };
    }
  }

  return { valid: true, sanitized };
}

export function validateReviewRatingValue(rating: unknown): {
  valid: boolean;
  value: number;
  error?: string;
} {
  const num = Number(rating);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    return {
      valid: false,
      value: 0,
      error: 'Please select a whole-star rating between 1 and 5.',
    };
  }
  return { valid: true, value: num };
}

export function isSafeReviewPhotoUrl(rawUrl?: string | null): boolean {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (url.startsWith('data:image/')) {
    return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(url);
  }
  if (url.startsWith('/uploads/reviews/') || url.startsWith('/assets/')) {
    return !url.includes('..');
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseReviewPhotosJson(raw: unknown): ReviewPhotoItem[] {
  if (!raw) return [];
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is { id?: string; url?: string; caption?: string } => Boolean(item) && typeof item === 'object')
    .filter((item) => isSafeReviewPhotoUrl(item.url))
    .slice(0, REVIEW_MAX_PHOTOS)
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `photo-${idx}`,
      url: String(item.url).trim(),
      caption: typeof item.caption === 'string' ? item.caption.trim().slice(0, 120) : undefined,
    }));
}

export function computeActivityRatingStats(
  approvedReviews: Array<{ rating: number }>
): ActivityRatingStats {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0,
  };
  let sum = 0;
  let total = 0;
  for (const r of approvedReviews) {
    const val = Math.round(Number(r.rating));
    if (val >= 1 && val <= 5) {
      distribution[val as 1 | 2 | 3 | 4 | 5] += 1;
      sum += val;
      total += 1;
    }
  }
  return {
    averageRating: total > 0 ? Number((sum / total).toFixed(1)) : 0,
    totalReviews: total,
    distribution,
  };
}

export function formatReviewDateLabel(rawDate?: string | null): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  return parsed.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
