import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  User as UserIcon,
  Mail,
  CheckCircle2,
  Save,
  Check,
  Upload,
  Loader2,
  RefreshCw,
  Compass,
  SlidersHorizontal,
  ShieldCheck,
  Camera,
  Lock,
  Phone,
  MapPin,
  Calendar,
  Ticket,
  Heart,
  Download,
  ExternalLink,
  Sun,
  Moon,
  Monitor,
  Eye,
  EyeOff,
  LogOut,
  Send,
  Search,
  Sparkles,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';
import { useWishlist } from '../contexts/WishlistContext';
import { TRAVEL_AVATARS } from '../utils/avatars';
import { uploadAndOptimizeImage } from '../utils/imageUpload';
import { downloadTicketVoucher } from '../utils/ticketDownloader';
import AvatarCropperModal from './AvatarCropperModal';
import UserAvatar from './UserAvatar';
import { Theme, UserNotificationPreferences } from '../types';

interface ProfilePageProps {
  onBackToHome: () => void;
  onNavigateToBookings?: () => void;
  onNavigateToWishlist?: () => void;
  onNavigateToAttractions?: () => void;
  onNavigateToSignIn?: () => void;
}

type ProfileTab = 'overview' | 'personal' | 'avatar' | 'preferences' | 'security';
type AvatarCategoryFilter = 'all' | 'explorers' | 'culture' | 'specialists';

const DEFAULT_NOTIFICATIONS: UserNotificationPreferences = {
  notifyBookingUpdates: true,
  notifyVoucherReady: true,
  notifyTravelReminders: true,
  notifyPromotions: false,
};

const categorizeAvatar = (role = ''): AvatarCategoryFilter => {
  const lower = role.toLowerCase();
  if (lower.includes('explorer') || lower.includes('nomad') || lower.includes('beach') || lower.includes('climber') || lower.includes('ranger') || lower.includes('seeker')) {
    return 'explorers';
  }
  if (lower.includes('culture') || lower.includes('curator') || lower.includes('historian') || lower.includes('culinary') || lower.includes('eats') || lower.includes('guide') || lower.includes('gastronomy') || lower.includes('gallery')) {
    return 'culture';
  }
  return 'specialists';
};

const formatDisplayDate = (dateStr?: string): string => {
  if (!dateStr) return 'Recently';
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function ProfilePage({
  onBackToHome,
  onNavigateToBookings,
  onNavigateToWishlist,
  onNavigateToAttractions,
  onNavigateToSignIn,
}: ProfilePageProps) {
  const {
    user,
    bookings,
    setAuthModalOpen,
    updateProfile,
    changePassword,
    requestPasswordReset,
    logout,
  } = useAuth();
  const {
    currency,
    currencies,
    language,
    languages,
    theme,
    setCurrency,
    setLanguage,
    setTheme,
    formatPrice,
  } = useSettings();
  const { wishlist } = useWishlist();

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');

  // Personal info draft state
  const [nameDraft, setNameDraft] = useState(user?.name || '');
  const [phoneDraft, setPhoneDraft] = useState(user?.phone || '');
  const [locationDraft, setLocationDraft] = useState(user?.location || '');
  const [bioDraft, setBioDraft] = useState(user?.bio || '');
  const [personalSaving, setPersonalSaving] = useState(false);
  const [personalFeedback, setPersonalFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Avatar studio & cropper state
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string>(
    user?.avatarUrl || ''
  );
  const [avatarSearch, setAvatarSearch] = useState('');
  const [avatarFilter, setAvatarFilter] = useState<AvatarCategoryFilter>('all');
  const [cropperFile, setCropperFile] = useState<File | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastFailedCroppedFile, setLastFailedCroppedFile] = useState<File | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Notification preferences draft state
  const [notifPrefs, setNotifPrefs] = useState<UserNotificationPreferences>({
    ...DEFAULT_NOTIFICATIONS,
    ...(user?.preferences || {}),
  });
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Security & password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [resetSending, setResetSending] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Keep form drafts synchronized when user object updates
  useEffect(() => {
    if (!user) return;
    setNameDraft(user.name || '');
    setPhoneDraft(user.phone || '');
    setLocationDraft(user.location || '');
    setBioDraft(user.bio || '');
    setSelectedAvatarUrl(user.avatarUrl || '');
    setNotifPrefs({
      ...DEFAULT_NOTIFICATIONS,
      ...(user.preferences || {}),
    });
  }, [user]);

  // Derived travel metrics
  const tripStats = useMemo(() => {
    const activeUpcoming = bookings.filter(
      (b) => b.status === 'confirmed' || b.status === 'pending'
    );
    const completed = bookings.filter((b) => b.status === 'completed');
    const sortedUpcoming = [...activeUpcoming].sort((a, b) => {
      const da = new Date(a.bookingDate).getTime();
      const db = new Date(b.bookingDate).getTime();
      if (isNaN(da) || isNaN(db)) return 0;
      return da - db;
    });
    return {
      total: bookings.length,
      upcoming: activeUpcoming.length,
      completed: completed.length,
      wishlistCount: wishlist.length,
      upcomingList: sortedUpcoming.slice(0, 4),
    };
  }, [bookings, wishlist.length]);

  const filteredAvatars = useMemo(() => {
    const q = avatarSearch.trim().toLowerCase();
    return TRAVEL_AVATARS.filter((item) => {
      if (avatarFilter !== 'all' && categorizeAvatar(item.role) !== avatarFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        String(item.role || '').toLowerCase().includes(q)
      );
    });
  }, [avatarSearch, avatarFilter]);

  const isPersonalDirty = Boolean(
    user &&
      (nameDraft.trim() !== (user.name || '').trim() ||
        phoneDraft.trim() !== (user.phone || '').trim() ||
        locationDraft.trim() !== (user.location || '').trim() ||
        bioDraft.trim() !== (user.bio || '').trim())
  );

  const isAvatarDirty = Boolean(
    user && selectedAvatarUrl !== (user.avatarUrl || '')
  );

  const isPrefsDirty = Boolean(
    user &&
      (notifPrefs.notifyBookingUpdates !==
        (user.preferences?.notifyBookingUpdates ?? DEFAULT_NOTIFICATIONS.notifyBookingUpdates) ||
        notifPrefs.notifyVoucherReady !==
          (user.preferences?.notifyVoucherReady ?? DEFAULT_NOTIFICATIONS.notifyVoucherReady) ||
        notifPrefs.notifyTravelReminders !==
          (user.preferences?.notifyTravelReminders ?? DEFAULT_NOTIFICATIONS.notifyTravelReminders) ||
        notifPrefs.notifyPromotions !==
          (user.preferences?.notifyPromotions ?? DEFAULT_NOTIFICATIONS.notifyPromotions))
  );

  const completionChecklist = useMemo(() => {
    if (!user) return [];
    return [
      {
        id: 'name',
        label: 'Display name set',
        done: Boolean(user.name?.trim()),
        tab: 'personal' as ProfileTab,
      },
      {
        id: 'phone',
        label: 'Contact phone added',
        done: Boolean(user.phone?.trim()),
        tab: 'personal' as ProfileTab,
      },
      {
        id: 'bio',
        label: 'Traveler bio written',
        done: Boolean(user.bio && user.bio.trim().length >= 12),
        tab: 'personal' as ProfileTab,
      },
      {
        id: 'avatar',
        label: 'Profile avatar selected',
        done: Boolean(user.avatarUrl),
        tab: 'avatar' as ProfileTab,
      },
    ];
  }, [user]);

  const passwordStrength = useMemo(() => {
    if (!newPassword) return { score: 0, label: 'Enter 8+ characters' };
    let score = 0;
    if (newPassword.length >= 8) score += 1;
    if (newPassword.length >= 12) score += 1;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 1;
    if (/\d/.test(newPassword) || /[^A-Za-z0-9]/.test(newPassword)) score += 1;
    const labels = ['Too weak', 'Fair', 'Good', 'Strong', 'Very strong'];
    return { score, label: labels[score] };
  }, [newPassword]);

  // Signed-out fallback view
  if (!user) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 max-w-md w-full border border-slate-200 dark:border-slate-800 text-center space-y-5">
          <div className="w-14 h-14 bg-rose-50 dark:bg-rose-950/50 text-[#E3000F] rounded-full flex items-center justify-center mx-auto">
            <UserIcon className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Sign in to view your profile
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Manage your personal details, upcoming bookings, preferences, and custom avatar in one place.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                if (onNavigateToSignIn) {
                  onNavigateToSignIn();
                } else {
                  setAuthModalOpen(true);
                }
              }}
              className="flex-1 min-h-[44px] px-5 py-2.5 bg-[#E3000F] hover:bg-[#c5000d] text-white rounded-xl font-semibold text-sm transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="flex-1 min-h-[44px] px-5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleAvatarFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setAvatarFeedback(null);

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setUploadError('Please select a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Please choose a photo under 5 MB before cropping.');
      return;
    }

    setCropperFile(file);
  };

  const uploadCroppedAvatar = async (croppedFile: File) => {
    setUploadError(null);
    setAvatarFeedback(null);
    setLastFailedCroppedFile(null);
    setIsUploadingAvatar(true);
    setAvatarUploadProgress(15);

    try {
      const uploadedUrl = await uploadAndOptimizeImage(croppedFile, 400, 400, 0.88, {
        bucket: 'avatars',
        folder: 'profiles',
        relatedRecordType: 'user',
        relatedRecordId: user.id || user.email,
        onProgress: (pct) => setAvatarUploadProgress(pct),
      });
      await updateProfile({ avatarUrl: uploadedUrl });
      setSelectedAvatarUrl(uploadedUrl);
      setAvatarUploadProgress(100);
      setCropperFile(null);
      setAvatarFeedback({
        type: 'success',
        message: 'Custom profile photo uploaded and saved.',
      });
    } catch (err: any) {
      setLastFailedCroppedFile(croppedFile);
      setUploadError(err?.message || 'Failed to upload cropped photo. Please retry.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveSelectedAvatar = async () => {
    setAvatarSaving(true);
    setAvatarFeedback(null);
    try {
      await updateProfile({ avatarUrl: selectedAvatarUrl });
      setAvatarFeedback({
        type: 'success',
        message: 'Profile avatar updated.',
      });
    } catch (err: any) {
      setAvatarFeedback({
        type: 'error',
        message: err?.message || 'Could not save avatar.',
      });
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleSavePersonalInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPersonalFeedback(null);

    const trimmedName = nameDraft.trim();
    const trimmedPhone = phoneDraft.trim();
    const trimmedLocation = locationDraft.trim();
    const trimmedBio = bioDraft.trim();

    if (!trimmedName) {
      setPersonalFeedback({ type: 'error', message: 'Full name is required.' });
      return;
    }
    if (trimmedPhone && !/^[+\d\s().-]+$/.test(trimmedPhone)) {
      setPersonalFeedback({
        type: 'error',
        message: 'Phone number may only contain digits, spaces, +, -, and parentheses.',
      });
      return;
    }
    if (trimmedBio.length > 280) {
      setPersonalFeedback({
        type: 'error',
        message: 'Bio must be 280 characters or fewer.',
      });
      return;
    }

    setPersonalSaving(true);
    try {
      await updateProfile({
        name: trimmedName,
        phone: trimmedPhone,
        location: trimmedLocation,
        bio: trimmedBio,
      });
      setPersonalFeedback({
        type: 'success',
        message: 'Personal details saved.',
      });
    } catch (err: any) {
      setPersonalFeedback({
        type: 'error',
        message: err?.message || 'Failed to update personal details.',
      });
    } finally {
      setPersonalSaving(false);
    }
  };

  const handleResetPersonalInfo = () => {
    setNameDraft(user.name || '');
    setPhoneDraft(user.phone || '');
    setLocationDraft(user.location || '');
    setBioDraft(user.bio || '');
    setPersonalFeedback(null);
  };

  const handleSaveNotificationPreferences = async () => {
    setPrefsSaving(true);
    setPrefsFeedback(null);
    try {
      await updateProfile({ preferences: notifPrefs });
      setPrefsFeedback({
        type: 'success',
        message: 'Notification preferences saved.',
      });
    } catch (err: any) {
      setPrefsFeedback({
        type: 'error',
        message: err?.message || 'Could not save preferences.',
      });
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: 'error',
        message: 'New password must be at least 8 characters long.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'New password and confirmation do not match.',
      });
      return;
    }

    setPasswordSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({
        type: 'success',
        message: 'Your password has been updated.',
      });
    } catch (err: any) {
      setPasswordFeedback({
        type: 'error',
        message: err?.message || 'Failed to update password.',
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    setResetSending(true);
    setResetFeedback(null);
    try {
      const msg = await requestPasswordReset(user.email);
      setResetFeedback({ type: 'success', message: msg });
    } catch (err: any) {
      setResetFeedback({
        type: 'error',
        message: err?.message || 'Failed to send password reset email.',
      });
    } finally {
      setResetSending(false);
    }
  };

  const handleDownloadProfileSummary = () => {
    const exportPayload = {
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      location: user.location || '',
      bio: user.bio || '',
      preferences: notifPrefs,
      memberSince: user.createdAt,
      bookingsCount: tripStats.total,
      wishlistCount: tripStats.wishlistCount,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tiqsey-profile-${user.id}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  };

  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Compass className="w-4 h-4" /> },
    { id: 'personal', label: 'Personal Info', icon: <UserIcon className="w-4 h-4" /> },
    { id: 'avatar', label: 'Avatar Studio', icon: <Camera className="w-4 h-4" /> },
    { id: 'preferences', label: 'Preferences', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'security', label: 'Security', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const activeAvatarSrc =
    activeTab === 'avatar'
      ? selectedAvatarUrl
      : user.avatarUrl || selectedAvatarUrl || '';

  return (
    <div className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-6 sm:py-10 pb-24 lg:pb-12 px-4 sm:px-6 lg:px-8 transition-colors duration-200">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Back Navigation */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors group cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to Home</span>
          </button>

          {user.role === 'admin' && (
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Administrator Account
            </span>
          )}
        </div>

        {/* Profile Hero Header Card */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
              {/* Avatar with quick studio edit button */}
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0">
                <div className="w-full h-full rounded-full p-0.5 ring-2 ring-[#E3000F]/80 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <UserAvatar
                    src={activeAvatarSrc}
                    name={user.name}
                    iconClassName="w-9 h-9 sm:w-10 sm:h-10"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('avatar')}
                  aria-label="Change profile avatar"
                  title="Open Avatar Studio"
                  className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-[#E3000F] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Identity & Unboxed Quiet Metadata */}
              <div className="min-w-0 space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                  {user.name || 'Tiqsey Traveler'}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Email Verified</span>
                  </span>
                  {user.location && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{user.location}</span>
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Member since {formatDisplayDate(user.createdAt)}
                  </span>
                </div>
                {user.bio && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 max-w-2xl pt-0.5">
                    {user.bio}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
              {onNavigateToBookings && (
                <button
                  type="button"
                  onClick={onNavigateToBookings}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Ticket className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>My Bookings</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateToAttractions || onBackToHome}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Explore Experiences</span>
              </button>
            </div>
          </div>

          {/* 4-Column Travel Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
            <button
              type="button"
              onClick={() => (onNavigateToBookings ? onNavigateToBookings() : setActiveTab('overview'))}
              className="p-4 sm:px-6 text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer border-r border-slate-200 dark:border-slate-800 lg:border-r-0"
            >
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Total Bookings
              </span>
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {tripStats.total}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="p-4 sm:px-6 text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Upcoming Trips
              </span>
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {tripStats.upcoming}
              </span>
            </button>
            <button
              type="button"
              onClick={() => (onNavigateToBookings ? onNavigateToBookings() : setActiveTab('overview'))}
              className="p-4 sm:px-6 text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer border-r border-slate-200 dark:border-slate-800 lg:border-r-0"
            >
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Completed Visits
              </span>
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {tripStats.completed}
              </span>
            </button>
            <button
              type="button"
              onClick={() => (onNavigateToWishlist ? onNavigateToWishlist() : setActiveTab('overview'))}
              className="p-4 sm:px-6 text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Saved Wishlist
              </span>
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {tripStats.wishlistCount}
              </span>
            </button>
          </div>
        </section>

        {/* Vertical Sidebar Navigation + Active Tab Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <nav
            aria-label="Profile sections"
            className="lg:col-span-3 lg:sticky lg:top-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-2 flex flex-col gap-1"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const isDirty =
                (tab.id === 'personal' && isPersonalDirty) ||
                (tab.id === 'avatar' && isAvatarDirty) ||
                (tab.id === 'preferences' && isPrefsDirty);

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-rose-50/90 dark:bg-rose-950/35 text-[#E3000F]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{tab.icon}</span>
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {isDirty && (
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                      Unsaved
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="lg:col-span-9 min-w-0">
            {/* Active Tab Workspace */}
            <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-6"
            >
              {/* Upcoming & Active Trips */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Upcoming & Active Trips
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Quick access to your upcoming reservations and downloadable admission vouchers.
                    </p>
                  </div>
                  {onNavigateToBookings && (
                    <button
                      type="button"
                      onClick={onNavigateToBookings}
                      className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer"
                    >
                      <span>View All Bookings</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {tripStats.upcomingList.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                    <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                      <Ticket className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        No upcoming trips yet
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                        When you book museum passes, city tours, or skip-the-line tickets, they will appear right here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onNavigateToAttractions || onBackToHome}
                      className="min-h-[40px] px-4 rounded-xl bg-[#E3000F] hover:bg-[#c5000d] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Browse Experiences
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {tripStats.upcomingList.map((booking) => (
                      <div
                        key={booking.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          {booking.attractionImageUrl ? (
                            <img
                              src={booking.attractionImageUrl}
                              alt={booking.attractionName}
                              className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-400">
                              <MapPin className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {booking.attractionName}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span>{booking.city}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3 h-3" />
                                {formatDisplayDate(booking.bookingDate)}
                              </span>
                              {booking.timeslot && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{booking.timeslot}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {booking.ticketsCount} {booking.ticketsCount === 1 ? 'guest' : 'guests'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 text-xs">
                              <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                                {booking.pnr_number || booking.bookingRef}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span
                                className={`font-semibold capitalize ${
                                  booking.status === 'confirmed'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {booking.status === 'pending' ? 'Confirmation Pending' : booking.status}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {booking.paymentSymbol && booking.paymentPrice !== undefined
                                  ? `${booking.paymentSymbol}${booking.paymentPrice}`
                                  : formatPrice(booking.totalPrice)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              downloadTicketVoucher({
                                bookingId: booking.id,
                                bookingRef: booking.bookingRef,
                                order_number: booking.order_number,
                                pnr_number: booking.pnr_number,
                                attractionName: booking.attractionName,
                                attractionImageUrl: booking.attractionImageUrl,
                                city: booking.city,
                                bookingDate: booking.bookingDate,
                                timeSlot: booking.timeslot,
                                passengerName: booking.guestInfo?.name || user.name,
                                ticketsCount: booking.ticketsCount,
                                totalPrice:
                                  booking.paymentSymbol && booking.paymentPrice !== undefined
                                    ? `${booking.paymentSymbol}${booking.paymentPrice}`
                                    : formatPrice(booking.totalPrice),
                                additionalPassengers: booking.passengers,
                              })
                            }
                            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Voucher</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saved Wishlist + Profile Completion */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Wishlist Shortcut */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Saved Wishlist
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {wishlist.length} saved {wishlist.length === 1 ? 'experience' : 'experiences'}
                      </p>
                    </div>
                    {onNavigateToWishlist && (
                      <button
                        type="button"
                        onClick={onNavigateToWishlist}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Heart className="w-3.5 h-3.5 text-[#E3000F]" />
                        <span>Open Wishlist</span>
                      </button>
                    )}
                  </div>

                  {wishlist.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      Tap the heart icon on any attraction card to keep a shortlist for your next trip.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {wishlist.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-11 h-11 rounded-lg object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {item.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {item.city} · {formatPrice(item.discountPrice ?? item.price)}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Profile Readiness Checklist */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Profile Readiness
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Keep contact details current for faster ticket checkout
                      </p>
                    </div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      {completionChecklist.filter((c) => c.done).length}/{completionChecklist.length}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {completionChecklist.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.tab)}
                        className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              item.done
                                ? 'text-emerald-500'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                          <span>{item.label}</span>
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {item.done ? 'Complete' : 'Add'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'personal' && (
            <motion.form
              key="personal"
              onSubmit={handleSavePersonalInfo}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Personal Information
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Update your traveler identity details. Your verified email remains locked for booking security.
                  </p>
                </div>
                {isPersonalDirty && (
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Unsaved changes
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-name"
                    className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Full Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    maxLength={80}
                    value={nameDraft}
                    onChange={(e) => {
                      setNameDraft(e.target.value);
                      setPersonalFeedback(null);
                    }}
                    placeholder="Enter your full name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30 focus:border-[#E3000F]"
                  />
                </div>

                {/* Locked Email */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-email-locked"
                    className="flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <span>Email Address</span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  </label>
                  <input
                    id="profile-email-locked"
                    type="email"
                    value={user.email}
                    readOnly
                    disabled
                    aria-readonly="true"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-sm text-slate-500 dark:text-slate-400 cursor-not-allowed"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verified account email cannot be changed directly. Contact support@tiqsey.com for ownership transfers.
                  </p>
                </div>

                {/* Phone Number */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-phone"
                    className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-phone"
                      type="tel"
                      maxLength={32}
                      value={phoneDraft}
                      onChange={(e) => {
                        setPhoneDraft(e.target.value);
                        setPersonalFeedback(null);
                      }}
                      placeholder="+1 555 234 5678"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30 focus:border-[#E3000F] tabular-nums"
                    />
                  </div>
                </div>

                {/* Home City / Country */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-location"
                    className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Home City / Country
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-location"
                      type="text"
                      maxLength={80}
                      value={locationDraft}
                      onChange={(e) => {
                        setLocationDraft(e.target.value);
                        setPersonalFeedback(null);
                      }}
                      placeholder="e.g. Amsterdam, Netherlands"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30 focus:border-[#E3000F]"
                    />
                  </div>
                </div>

                {/* Traveler Bio */}
                <div className="md:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="profile-bio"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Traveler Bio
                    </label>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {bioDraft.length}/280
                    </span>
                  </div>
                  <textarea
                    id="profile-bio"
                    rows={3}
                    maxLength={280}
                    value={bioDraft}
                    onChange={(e) => {
                      setBioDraft(e.target.value);
                      setPersonalFeedback(null);
                    }}
                    placeholder="Share your favorite travel styles, landmarks, or food tours..."
                    className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30 focus:border-[#E3000F] resize-none"
                  />
                </div>
              </div>

              {personalFeedback && (
                <div
                  className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 border ${
                    personalFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {personalFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{personalFeedback.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleResetPersonalInfo}
                  disabled={!isPersonalDirty || personalSaving}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Discard Changes
                </button>
                <button
                  type="submit"
                  disabled={personalSaving || !isPersonalDirty}
                  className="min-h-[44px] px-5 rounded-xl bg-[#E3000F] hover:bg-[#c5000d] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  {personalSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{personalSaving ? 'Saving...' : 'Save Personal Info'}</span>
                </button>
              </div>
            </motion.form>
          )}

          {activeTab === 'avatar' && (
            <motion.div
              key="avatar"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6"
            >
              {/* Studio Header & Custom Upload Control */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-6 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full ring-2 ring-[#E3000F] overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                    <UserAvatar
                      src={selectedAvatarUrl}
                      name="Selected avatar preview"
                      iconClassName="w-8 h-8"
                    />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Avatar Studio
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Upload and crop your own portrait, choose an illustrated character, or keep the default profile icon.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarFileChosen}
                    className="hidden"
                  />
                  {selectedAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAvatarUrl('');
                        setAvatarFeedback(null);
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <UserIcon className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      <span>Use Profile Icon</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={isUploadingAvatar}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4 text-[#E3000F]" />
                    <span>Upload & Crop Photo</span>
                  </button>

                  {isAvatarDirty && (
                    <button
                      type="button"
                      onClick={handleSaveSelectedAvatar}
                      disabled={avatarSaving}
                      className="min-h-[44px] px-5 rounded-xl bg-[#E3000F] hover:bg-[#c5000d] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {avatarSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>{avatarSaving ? 'Saving...' : 'Save Selected Avatar'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Upload Errors & Feedback */}
              {uploadError && !cropperFile && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-300">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{uploadError}</span>
                  </div>
                  {lastFailedCroppedFile && (
                    <button
                      type="button"
                      onClick={() => uploadCroppedAvatar(lastFailedCroppedFile)}
                      disabled={isUploadingAvatar}
                      className="px-3 py-1.5 rounded-lg bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Upload</span>
                    </button>
                  )}
                </div>
              )}

              {avatarFeedback && (
                <div
                  className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 border ${
                    avatarFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {avatarFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{avatarFeedback.message}</span>
                </div>
              )}

              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All (24)' },
                      { id: 'explorers', label: 'Explorers' },
                      { id: 'culture', label: 'Culture & Food' },
                      { id: 'specialists', label: 'Specialists' },
                    ] as Array<{ id: AvatarCategoryFilter; label: string }>
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setAvatarFilter(cat.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        avatarFilter === cat.id
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={avatarSearch}
                    onChange={(e) => setAvatarSearch(e.target.value)}
                    placeholder="Search character..."
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30"
                  />
                </div>
              </div>

              {/* 24 Curated Travel Avatars Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-4">
                {filteredAvatars.map((avatar) => {
                  const isSelected = selectedAvatarUrl === avatar.url;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      onClick={() => {
                        setSelectedAvatarUrl(avatar.url);
                        setAvatarFeedback(null);
                      }}
                      title={`${avatar.name} — ${avatar.role || 'Traveler'}`}
                      className="group flex flex-col items-center gap-2 text-center cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`relative w-full aspect-square rounded-full p-1 transition-all duration-150 ${
                          isSelected
                            ? 'ring-2 ring-[#E3000F] ring-offset-2 ring-offset-white dark:ring-offset-slate-900 scale-[1.03]'
                            : 'hover:ring-2 hover:ring-slate-300 dark:hover:ring-slate-700'
                        }`}
                      >
                        <div className="w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img
                            src={avatar.url}
                            alt={avatar.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        {isSelected && (
                          <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#E3000F] text-white flex items-center justify-center border-2 border-white dark:border-slate-900">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 line-clamp-1">
                        {avatar.name.split(' (')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredAvatars.length === 0 && (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
                  No matching avatars found. Try clearing the search filter.
                </p>
              )}

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Sparkles className="w-4 h-4 text-[#E3000F] shrink-0" />
                <span>
                  Custom uploads are automatically cropped to a crisp 400×400 portrait centered inside your frame.
                </span>
              </div>
            </motion.div>
          )}

          {activeTab === 'preferences' && (
            <motion.div
              key="preferences"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-6"
            >
              {/* Localization & Appearance */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Currency, Language & Appearance
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    These storefront settings take effect immediately across search, checkout, and vouchers.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pref-currency"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Display Currency
                    </label>
                    <select
                      id="pref-currency"
                      value={currency.code}
                      onChange={(e) => {
                        const found = currencies.find((c) => c.code === e.target.value);
                        if (found) setCurrency(found);
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30"
                    >
                      {currencies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol}) — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pref-language"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Storefront Language
                    </label>
                    <select
                      id="pref-language"
                      value={language.code}
                      onChange={(e) => {
                        const found = languages.find((l) => l.code === e.target.value);
                        if (found) setLanguage(found);
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30"
                    >
                      {languages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeName} ({lang.name})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Theme Selector */}
                <div className="space-y-2">
                  <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Appearance Theme
                  </span>
                  <div className="grid grid-cols-3 gap-3 max-w-md">
                    {(
                      [
                        { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
                        { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
                        { id: 'system', label: 'System', icon: <Monitor className="w-4 h-4" /> },
                      ] as Array<{ id: Theme; label: string; icon: React.ReactNode }>
                    ).map((opt) => {
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTheme(opt.id)}
                          className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#E3000F] bg-rose-50/70 dark:bg-rose-950/30 text-[#E3000F]'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Email Notification Toggles */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Email Notifications
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Choose which travel updates are delivered to {user.email}.
                    </p>
                  </div>
                  {isPrefsDirty && (
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Unsaved changes
                    </span>
                  )}
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(
                    [
                      {
                        key: 'notifyBookingUpdates',
                        title: 'Booking Confirmations & Status Alerts',
                        desc: 'Instant alerts when bookings are confirmed, modified, or refunded.',
                      },
                      {
                        key: 'notifyVoucherReady',
                        title: 'E-Ticket & Voucher Delivery',
                        desc: 'Receive printable PDF tickets and entry barcodes right to your inbox.',
                      },
                      {
                        key: 'notifyTravelReminders',
                        title: 'Upcoming Visit Reminders',
                        desc: 'Helpful day-before entry times and meeting point notes.',
                      },
                      {
                        key: 'notifyPromotions',
                        title: 'Seasonal Offers & City Guides',
                        desc: 'Curated discounts and newly opened landmark passes.',
                      },
                    ] as Array<{
                      key: keyof UserNotificationPreferences;
                      title: string;
                      desc: string;
                    }>
                  ).map((item) => {
                    const checked = notifPrefs[item.key];
                    return (
                      <label
                        key={item.key}
                        className="py-4 flex items-center justify-between gap-4 cursor-pointer"
                      >
                        <div className="space-y-0.5">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {item.desc}
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() => {
                            setNotifPrefs((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
                            setPrefsFeedback(null);
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                            checked ? 'bg-[#E3000F]' : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                              checked ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </label>
                    );
                  })}
                </div>

                {prefsFeedback && (
                  <div
                    className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 border ${
                      prefsFeedback.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {prefsFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{prefsFeedback.message}</span>
                  </div>
                )}

                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleSaveNotificationPreferences}
                    disabled={prefsSaving || !isPrefsDirty}
                    className="min-h-[44px] px-5 rounded-xl bg-[#E3000F] hover:bg-[#c5000d] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    {prefsSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>{prefsSaving ? 'Saving...' : 'Save Preferences'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'security' && (
            <motion.div
              key="security"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-6"
            >
              {/* Verified Email Identity */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Verified Account Email
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {user.email} is verified and locked for booking ownership and voucher delivery.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Locked & Verified</span>
                </span>
              </div>

              {/* Password Management */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleChangePassword}
                  className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
                >
                  <div className="space-y-1 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Update Password
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Use at least 8 characters combining letters and numbers.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="sec-current-pw"
                        className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Current Password
                      </label>
                      <div className="relative">
                        <input
                          id="sec-current-pw"
                          type={showCurrentPw ? 'text' : 'password'}
                          value={currentPassword}
                          onChange={(e) => {
                            setCurrentPassword(e.target.value);
                            setPasswordFeedback(null);
                          }}
                          autoComplete="current-password"
                          placeholder="Enter your current password"
                          className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPw((v) => !v)}
                          aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="sec-new-pw"
                        className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                      >
                        New Password
                      </label>
                      <div className="relative">
                        <input
                          id="sec-new-pw"
                          type={showNewPw ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            setPasswordFeedback(null);
                          }}
                          autoComplete="new-password"
                          placeholder="Minimum 8 characters"
                          className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPw((v) => !v)}
                          aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {newPassword && (
                        <div className="space-y-1 pt-1">
                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((step) => (
                              <div
                                key={step}
                                className={`h-1 rounded-full ${
                                  passwordStrength.score >= step
                                    ? passwordStrength.score >= 3
                                      ? 'bg-emerald-500'
                                      : 'bg-amber-500'
                                    : 'bg-slate-200 dark:bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            Strength: {passwordStrength.label}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="sec-confirm-pw"
                        className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Confirm New Password
                      </label>
                      <input
                        id="sec-confirm-pw"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setPasswordFeedback(null);
                        }}
                        autoComplete="new-password"
                        placeholder="Re-enter new password"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E3000F]/30"
                      />
                    </div>
                  </div>

                  {passwordFeedback && (
                    <div
                      className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 border ${
                        passwordFeedback.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {passwordFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{passwordFeedback.message}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={passwordSaving || !newPassword || !confirmPassword}
                    className="min-h-[44px] px-5 rounded-xl bg-[#E3000F] hover:bg-[#c5000d] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    {passwordSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    <span>{passwordSaving ? 'Updating...' : 'Update Password'}</span>
                  </button>
                </form>

                {/* Email Reset + Data Export + Session Control */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Email Password Reset
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Prefer a reset link? We can send password recovery instructions directly to {user.email}.
                      </p>
                    </div>

                    {resetFeedback && (
                      <div
                        className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                          resetFeedback.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {resetFeedback.message}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSendPasswordReset}
                      disabled={resetSending}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {resetSending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>{resetSending ? 'Sending...' : 'Send Reset Email'}</span>
                    </button>
                  </div>

                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Data & Session
                    </h3>
                    <button
                      type="button"
                      onClick={handleDownloadProfileSummary}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Profile Summary (JSON)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        onBackToHome();
                      }}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 text-sm font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out of Tiqsey</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Interactive Square / Circular-Safe Portrait Cropper */}
      <AvatarCropperModal
        file={cropperFile}
        isUploading={isUploadingAvatar}
        uploadProgress={avatarUploadProgress}
        uploadError={uploadError}
        onCancel={() => setCropperFile(null)}
        onConfirmCrop={uploadCroppedAvatar}
      />
    </div>
  );
}
