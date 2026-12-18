export interface Attraction {
  id: string;
  productId?: string;
  name: string;
  location: string;
  city: string;
  category: string;
  rating: number;
  reviewsCount: number;
  price: number;
  discountPrice?: number;
  imageUrl: string;
  isPopular?: boolean;
  region?: string;
  subRegion?: string;
  country?: string;
  state?: string;
  description?: string;
  highlights?: string[];
  included?: string[];
  excluded?: string[];
  knowBeforeYouGo?: string[];
  whatToBring?: string[];
  duration?: string;
  cancellationPolicy?: string;
  galleryUrls?: string[];
  videoUrl?: string;
  provider?: string;
  fastTrack?: boolean;
  liveGuide?: string;
  maxGroupSize?: number;
  noCapacityLimit?: boolean;
  openingHours?: string;
  timezone?: string;
  currency?: string;
  variants?: Variant[];
  isAvailable?: boolean;
  operatingDays?: string[];
  operatingMonths?: string[];
  leadTimeEnabled?: boolean;
  leadTimeValue?: number;
  leadTimeUnit?: 'minutes' | 'hours' | 'days';
  allowLastMinuteBooking?: boolean;
  agePolicy?: string;
  notes?: string;
  priceIncludes?: string;
  otherDetails?: string;
  bookingMode?: BookingMode;
  affiliateConfig?: AffiliateConfig;
  status?: 'active' | 'paused' | 'draft';
  seoTitle?: string;
  seoDescription?: string;
  customSlug?: string;
}

export type MediaCategory = 'image' | 'video' | 'document';

export interface MediaUsageRef {
  type: 'activity' | 'banner' | 'hero-slide' | 'blog' | 'favicon' | 'destination' | 'avatar' | 'instagram' | 'booking';
  id: string;
  title: string;
  field: string;
}

export interface MediaAssetItem {
  id: string;
  bucket: string;
  path: string;
  folder: string;
  name: string;
  originalFilename?: string | null;
  publicUrl: string;
  previewUrl?: string | null;
  isPrivateBucket?: boolean;
  mimeType: string;
  mediaType: MediaCategory;
  size: number;
  sha256Hash?: string | null;
  uploadedBy?: string | null;
  relatedRecordType?: string | null;
  relatedRecordId?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  usageCount?: number;
}

export interface MediaFolderItem {
  bucket: string;
  path: string;
  name: string;
  parentFolder: string;
  fileCount: number;
  createdAt?: string | null;
}

export type BookingMode = 'manual' | 'affiliate';

export interface AffiliateConfig {
  vendorName?: string;
  affiliateUrl?: string;
  affiliateProductId?: string;
  trackingParams?: string;
  redirectBehavior?: 'new_tab' | 'current_tab';
  clickCount?: number;
  lastClickedAt?: string;
}

export interface AffiliateClickLog {
  id: string;
  attractionId: string;
  attractionName: string;
  variantId?: string;
  variantName?: string;
  vendorName?: string;
  destinationUrl: string;
  clickedAt: string;
  currency?: string;
}

export type BannerTemplateType = 'readymade-image' | 'play-passes' | 'stadium-pass' | 'water-parks' | 'city-guide' | 'custom';

export interface PromotionalBanner {
  id: string;
  template: BannerTemplateType;
  bannerType?: 'readymade' | 'builder';
  imageFit?: 'contain' | 'cover' | 'fill' | 'scale-down' | 'natural';
  aspectRatio?: 'auto' | '16/9' | '16/10' | '4/3' | '21/9' | '3/2' | '1/1';
  imageBgColor?: string;
  title?: string;
  subtitle?: string;
  badgeText?: string;
  badgeIcon?: 'flame' | 'ticket' | 'compass' | 'landmark' | 'globe' | 'sparkles' | 'percent' | 'gift' | 'tag';
  secondaryBadge?: string;
  highlightText?: string;
  promoCode?: string;
  ctaText?: string;
  destinationUrl?: string;
  destinationType?: 'section' | 'destination' | 'activity' | 'custom';
  customBgColor?: string;
  customGradientFrom?: string;
  customGradientTo?: string;
  customImageUrl?: string;
  termsText?: string;
  order: number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LargeHeroBannerSlide {
  id: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  partnerLogosText?: string;
  imageUrl: string;
  ctaText: string;
  destinationUrl: string;
  destinationType: 'destination' | 'activity' | 'section' | 'custom';
  textStyle?: 'golden-glow' | 'modern-white' | 'sunset-amber' | 'neon-cyan';
  isActive: boolean;
  order: number;
  highlightOffer?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LargeHeroBannerConfig {
  version?: string;
  isEnabled: boolean;
  autoPlayInterval: number; // in milliseconds (e.g. 5000, 0 = disabled)
  showPartnerBadges: boolean;
  slides: LargeHeroBannerSlide[];
}

export interface VariantRule {
  id: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g., "09:00 AM" or "All"
  price: number;
  inventory: number;
}

export interface Variant {
  id: string;
  name: string;
  agePolicy?: string;
  notes?: string;
  priceIncludes?: string;
  otherDetails?: string;
  rules?: VariantRule[];
  isActive?: boolean;
  basePrice?: number;
  duration?: string;
  language?: string;
  isTicketed?: boolean;
  transfer?: string;
  bookingMode?: BookingMode;
  affiliateUrl?: string;
  affiliateConfig?: AffiliateConfig;
}

export interface Destination {
  id: string;
  name: string;
  attractionsCount: number;
  imageUrl: string;
}

export type WorldRegion = 'popular' | 'europe' | 'americas' | 'asia_pacific' | 'middle_east_africa';

export type Currency = {
  code: string;
  name: string;
  symbol: string;
  rate: number; // Rate relative to EUR (base)
  region?: WorldRegion;
  decimals?: number;
  hasLiveRate?: boolean;
};

export interface DualPrice {
  convertedAmount: number;
  formattedConverted: string;
  baseAmount: number;
  formattedBase: string;
  rate: number;
  currencyCode: string;
  baseCurrencyCode: string;
  isForeignCurrency: boolean;
}

export type Language = {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  countryCode: string;
  locale?: string;
  dir?: 'ltr' | 'rtl';
};

export type Theme = 'light' | 'dark' | 'system';

export interface UserNotificationPreferences {
  notifyBookingUpdates: boolean;
  notifyVoucherReady: boolean;
  notifyTravelReminders: boolean;
  notifyPromotions: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  bio?: string;
  phone?: string;
  location?: string;
  preferences?: UserNotificationPreferences;
  hasPassword?: boolean;
  createdAt: string;
  updatedAt?: string;
  role?: 'admin' | 'user' | 'super_admin' | 'operations' | 'content_editor' | 'support' | string;
  isSuperAdmin?: boolean;
  agentId?: string;
  agentRoleId?: string;
  agentRoleName?: string;
  agentRoleSlug?: string;
  agentStatus?: 'active' | 'inactive' | 'suspended' | 'pending';
  permissions?: import('./shared/rbac').PermissionMatrix;
}

export interface Booking {
  id: string;
  attractionId: string;
  attractionName: string;
  attractionImageUrl: string;
  city: string;
  bookingDate: string;
  ticketsCount: number;
  totalPrice: number;
  bookingRef: string; // e.g. TQ-104925-NL
  order_number?: string;
  pnr_number?: string;
  orderId?: string;
  timeslot?: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected';
  rating?: number;
  childCount?: number;
  guestInfo?: { name: string; email: string; passengers?: any[] };
  passengers?: any[];
  createdAt?: string;
  paymentCurrency?: string;
  paymentPrice?: number;
  paymentSymbol?: string;
  paymentMethod?: string;
  paymentProvider?: string;
  paymentStatus?: string;
  paypalOrderId?: string;
  paypalCaptureId?: string;
  payerEmail?: string;
  refundId?: string;
  refundedAt?: string;
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentEmail?: string;
}

