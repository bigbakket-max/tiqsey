import React, { useEffect, useState, useMemo } from 'react';
import {
  Save,
  RotateCcw,
  Monitor,
  Smartphone,
  Clock,
  Palette,
  Megaphone,
  Check,
  Loader2,
  AlertCircle,
  ExternalLink,
  ArrowLeftRight,
  Sliders,
  Eye,
  MousePointerClick,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import {
  DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
  DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS,
  buildDefaultAnnouncementEndIso,
  loadAdminConfig,
  normalizeHexColor,
  sanitizeAnnouncementCustomColors,
  saveAdminConfig,
  type AnnouncementBarConfig,
  type AnnouncementBarCustomColors,
} from '../../utils/adminConfigClient';
import { isSafeNavigationUrl } from '../../utils/safeFetch';
import { getLiveSiteUrl } from '../../utils/appConfig';
import PromotionalAnnouncementBar, {
  ANNOUNCEMENT_BAR_PRESET_LIST,
  ANNOUNCEMENT_BAR_PRESETS,
  ANNOUNCEMENT_CLOCK_STYLE_LIST,
  AnnouncementCountdownClock,
  buildAnnouncementCustomBackground,
  resolveAnnouncementClockStyle,
} from '../../components/PromotionalAnnouncementBar';

function isoToLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function localDateTimeInputToIso(value: string): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

const GRADIENT_DIRECTION_PRESETS: Array<{ label: string; angle: number }> = [
  { label: '→ 90°', angle: 90 },
  { label: '↘ 135°', angle: 135 },
  { label: '↓ 180°', angle: 180 },
  { label: '↗ 45°', angle: 45 },
  { label: '← 270°', angle: 270 },
];

const QUICK_DURATION_PRESETS = [
  { label: '24 Hours', hours: 24 },
  { label: '3 Days', hours: 72 },
  { label: '7 Days', hours: 168 },
  { label: '14 Days', hours: 336 },
] as const;

const CAMPAIGN_QUICK_TEMPLATES: Array<{
  label: string;
  patch: Partial<AnnouncementBarConfig>;
}> = [
  {
    label: 'Festive Flash Sale',
    patch: {
      badgeText: 'FESTIVE SALE',
      prefixText: 'Save Upto',
      highlightText: '40% off',
      suffixText: 'On your trip',
      ctaLabel: '',
      themePreset: 'festive-gold',
      clockStyle: 'digital-tiles',
      enableShimmer: true,
    },
  },
  {
    label: 'Weekend Museum Pass',
    patch: {
      badgeText: 'WEEKEND PASS',
      prefixText: 'Enjoy',
      highlightText: '20% off',
      suffixText: 'Skip-the-line tickets',
      ctaLabel: 'Explore',
      themePreset: 'ocean-escape',
      clockStyle: 'glass-capsule',
      enableShimmer: true,
    },
  },
  {
    label: 'Last-Minute Deals',
    patch: {
      badgeText: 'FLASH DEAL',
      prefixText: 'Extra',
      highlightText: '€15 off',
      suffixText: 'Today only',
      ctaLabel: 'Book Now',
      themePreset: 'tiqsey-brand',
      clockStyle: 'neon-pulse',
      enableShimmer: true,
    },
  },
];

/* ── Custom Crisp SVG Illustrations ─────────────────────────────────────── */

function ProTipBulbSvg() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className="w-9 h-9 shrink-0">
      <defs>
        <linearGradient id="bulbGlow" x1="10" y1="6" x2="30" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path d="M20 4V7" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M8.5 9.5L10.8 11.8" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M31.5 9.5L29.2 11.8" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M5 19H8" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M32 19H35" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M20 9.5C14.75 9.5 10.5 13.75 10.5 19C10.5 22.3 12.2 25.2 14.8 26.85C15.4 27.25 15.8 27.9 15.9 28.6L16.1 30H23.9L24.1 28.6C24.2 27.9 24.6 27.25 25.2 26.85C27.8 25.2 29.5 22.3 29.5 19C29.5 13.75 25.25 9.5 20 9.5Z"
        fill="url(#bulbGlow)"
      />
      <rect x="16.2" y="30.5" width="7.6" height="2.4" rx="1.2" fill="#64748B" />
      <rect x="17.4" y="33.8" width="5.2" height="2.2" rx="1.1" fill="#475569" />
      <path
        d="M16.5 16.5C17 14.5 18.4 13.5 20 13.5"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
    </svg>
  );
}

function ProTipGrowthChartSvg() {
  return (
    <svg viewBox="0 0 92 76" fill="none" aria-hidden="true" className="w-24 h-20 shrink-0">
      <defs>
        <linearGradient id="tipBar1" x1="18" y1="48" x2="18" y2="68" gradientUnits="userSpaceOnUse">
          <stop stopColor="#93C5FD" />
          <stop offset="1" stopColor="#60A5FA" />
        </linearGradient>
        <linearGradient id="tipBar2" x1="40" y1="36" x2="40" y2="68" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id="tipBar3" x1="62" y1="24" x2="62" y2="68" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect x="12" y="48" width="14" height="20" rx="4" fill="url(#tipBar1)" />
      <rect x="34" y="36" width="14" height="32" rx="4" fill="url(#tipBar2)" />
      <rect x="56" y="24" width="14" height="44" rx="4" fill="url(#tipBar3)" />
      <path
        d="M14 40C26 37 44 28 74 10"
        stroke="#2563EB"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M64 9.5H75V20.5"
        stroke="#2563EB"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ── Reusable Hex Color Input ───────────────────────────────────────────── */

interface HexColorFieldProps {
  label: string;
  value: string;
  fallback: string;
  onChange: (hex: string) => void;
}

const HexColorField: React.FC<HexColorFieldProps> = ({ label, value, fallback, onChange }) => {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const safeColor = normalizeHexColor(value, fallback);

  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500">
        <input
          type="color"
          value={safeColor}
          onChange={(e) => {
            const next = e.target.value.toLowerCase();
            setDraft(next);
            onChange(next);
          }}
          aria-label={label}
          className="h-6 w-7 shrink-0 cursor-pointer rounded border border-slate-200 dark:border-slate-700 bg-transparent p-0"
        />
        <input
          type="text"
          value={draft}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            if (/^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
              onChange(raw.trim().toLowerCase());
            }
          }}
          onBlur={() => {
            const normalized = normalizeHexColor(draft, safeColor);
            setDraft(normalized);
            onChange(normalized);
          }}
          className="w-full min-w-0 bg-transparent text-xs font-mono uppercase text-slate-800 dark:text-slate-100 focus:outline-none"
        />
      </div>
    </div>
  );
};

/* ── Main Page Component ─────────────────────────────────────────────────── */

export default function AnnouncementBarManager() {
  const { user } = useAuth();
  const adminToast = useAdminToast();

  const [config, setConfig] = useState<AnnouncementBarConfig>(DEFAULT_ANNOUNCEMENT_BAR_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveStatusLabel, setSaveStatusLabel] = useState<string>('Publishing...');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [selectedQuickHours, setSelectedQuickHours] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    loadAdminConfig<AnnouncementBarConfig>(
      'announcement_bar',
      user?.email,
      DEFAULT_ANNOUNCEMENT_BAR_CONFIG
    )
      .then((res) => {
        if (!active) return;
        setConfig({
          ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
          ...res.data,
          customColors: sanitizeAnnouncementCustomColors(res.data?.customColors),
        });
        setLastUpdated(res.updatedAt);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.email]);

  const activeCustomColors = sanitizeAnnouncementCustomColors(config.customColors);

  // Detect nearest quick duration badge if user hasn't explicitly clicked one
  const activeDurationHours = useMemo(() => {
    if (selectedQuickHours !== null) return selectedQuickHours;
    const endMs = new Date(config.countdownEndAt).getTime();
    if (Number.isNaN(endMs)) return null;
    const diffHours = (endMs - Date.now()) / (1000 * 3600);
    if (diffHours <= 0) return null;
    const match = QUICK_DURATION_PRESETS.find((p) => Math.abs(p.hours - diffHours) <= Math.max(6, p.hours * 0.18));
    return match ? match.hours : null;
  }, [config.countdownEndAt, selectedQuickHours]);

  const updateField = <K extends keyof AnnouncementBarConfig>(
    key: K,
    value: AnnouncementBarConfig[K]
  ) => {
    if (key === 'linkUrl') {
      const str = String(value || '').trim();
      if (str && !isSafeNavigationUrl(str)) {
        setUrlError('Use an internal route like /hot-deals or a valid https:// URL.');
      } else {
        setUrlError(null);
      }
    }
    if (key === 'countdownEndAt') {
      setSelectedQuickHours(null);
    }
    setConfig((prev) => ({ ...prev, [key]: value }));
    setHasUnsavedChanges(true);
  };

  const updateCustomColors = (patch: Partial<AnnouncementBarCustomColors>) => {
    setConfig((prev) => ({
      ...prev,
      themePreset: 'custom',
      customColors: {
        ...sanitizeAnnouncementCustomColors(prev.customColors),
        ...patch,
      },
    }));
    setHasUnsavedChanges(true);
  };

  const applyQuickDuration = (hoursFromNow: number) => {
    const targetIso = new Date(Date.now() + hoursFromNow * 3600 * 1000).toISOString();
    setSelectedQuickHours(hoursFromNow);
    setConfig((prev) => ({
      ...prev,
      countdownEndAt: targetIso,
      showCountdown: true,
    }));
    setHasUnsavedChanges(true);
  };

  const applyCampaignTemplate = (template: (typeof CAMPAIGN_QUICK_TEMPLATES)[number]) => {
    setConfig((prev) => ({
      ...prev,
      ...template.patch,
      enabled: true,
    }));
    setHasUnsavedChanges(true);
    adminToast.notify('info', `Applied "${template.label}" template. Click Save & Publish when ready.`);
  };

  const handleSave = async () => {
    const trimmedUrl = config.linkUrl.trim();
    if (trimmedUrl && !isSafeNavigationUrl(trimmedUrl)) {
      setUrlError('Use an internal route like /hot-deals or a valid https:// URL.');
      adminToast.notify('error', 'Please fix the announcement link URL before saving.');
      return;
    }

    setSaving(true);
    setSaveStatusLabel('Publishing...');
    try {
      const sanitized: AnnouncementBarConfig = {
        ...config,
        badgeText: config.badgeText.trim(),
        prefixText: config.prefixText.trim(),
        highlightText: config.highlightText.trim(),
        suffixText: config.suffixText.trim(),
        ctaLabel: config.ctaLabel.trim(),
        linkUrl: trimmedUrl,
        customColors: sanitizeAnnouncementCustomColors(config.customColors),
      };
      const result = await saveAdminConfig('announcement_bar', sanitized, user?.email, {
        onRetryStatus: ({ attempt, maxAttempts }) => {
          setSaveStatusLabel(`Retrying (${attempt}/${maxAttempts})...`);
        },
      });
      if (!result.ok) {
        adminToast.notify('error', result.error || 'Failed to save announcement bar.');
        return;
      }
      setConfig(sanitized);
      setHasUnsavedChanges(false);
      setLastUpdated(result.updatedAt || new Date().toISOString());
      adminToast.notify(
        'success',
        result.source === 'server'
          ? 'Announcement bar saved and pushed live to the website.'
          : 'Announcement bar saved locally.'
      );
    } finally {
      setSaving(false);
      setSaveStatusLabel('Publishing...');
    }
  };

  const handleResetDefaults = () => {
    setConfig({
      ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
      countdownEndAt: buildDefaultAnnouncementEndIso(),
    });
    setSelectedQuickHours(null);
    setUrlError(null);
    setHasUnsavedChanges(true);
    adminToast.notify('info', 'Reset to Tiqsey website theme defaults. Click Save & Publish to apply.');
  };

  const liveSiteUrl = getLiveSiteUrl();

  const renderDisplayBehaviorCheckboxes = () => (
    <div className="space-y-3">
      <label className="flex items-start gap-2.5 cursor-pointer group">
        <input
          type="checkbox"
          checked={config.enableShimmer !== false}
          onChange={(e) => updateField('enableShimmer', e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
        />
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white leading-snug">
          Enable diagonal shimmer sweep animation
        </span>
      </label>
      <label className="flex items-start gap-2.5 cursor-pointer group">
        <input
          type="checkbox"
          checked={config.showDiagonalAccents}
          onChange={(e) => updateField('showDiagonalAccents', e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
        />
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white leading-snug">
          Show angled diagonal ribbon accents
        </span>
      </label>
      <label className="flex items-start gap-2.5 cursor-pointer group">
        <input
          type="checkbox"
          checked={config.dismissible}
          onChange={(e) => updateField('dismissible', e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
        />
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white leading-snug">
          Allow visitors to dismiss the announcement bar
        </span>
      </label>
      <label className="flex items-start gap-2.5 cursor-pointer group">
        <input
          type="checkbox"
          checked={config.stickyDesktop}
          onChange={(e) => updateField('stickyDesktop', e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
        />
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white leading-snug">
          Keep bar pinned while scrolling on desktop
        </span>
      </label>
    </div>
  );

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="h-14 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-40 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-6">
      {/* ── Page Header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-[0_8px_18px_-6px_rgba(37,99,235,0.55)] shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Top Sale Announcement Bar
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  config.enabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    config.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {config.enabled ? 'Active on website' : 'Hidden from website'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[11px]">
                {lastUpdated
                  ? `Published ${new Date(lastUpdated).toLocaleString()}`
                  : 'Ready to publish'}
              </span>
              {hasUnsavedChanges && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    Unsaved changes
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={liveSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-300 hover:text-blue-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap"
          >
            <span>View Live Site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || Boolean(urlError)}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 text-white text-xs font-semibold shadow-[0_8px_18px_-6px_rgba(37,99,235,0.55)] transition-all whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{saving ? saveStatusLabel : 'Save & Publish'}</span>
          </button>
        </div>
      </div>

      {/* ── Live Preview Stage Card ─────────────────────────────────────── */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-2xl shadow-[0_8px_28px_-14px_rgba(37,99,235,0.12)] dark:shadow-none overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                Live Preview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                This is how your announcement bar will look on your website.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                previewDevice === 'desktop'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                previewDevice === 'mobile'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        <div className="px-4 pb-4 sm:px-5 sm:pb-5 flex justify-center">
          <div
            className={`w-full transition-all duration-200 rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xs ${
              previewDevice === 'mobile' ? 'max-w-[390px]' : 'max-w-full'
            }`}
          >
            {!config.enabled && (
              <div className="px-4 py-1.5 bg-slate-900 text-slate-300 text-[11px] font-medium text-center">
                Announcement bar is currently turned off on the public website (preview shown below)
              </div>
            )}
            <PromotionalAnnouncementBar
              previewConfig={config}
              forceCompact={previewDevice === 'mobile'}
            />
            {/* Minimal mock navbar matching Tiqsey's actual header theme */}
            <div className="px-5 py-3 flex items-center justify-between bg-[#f4f7fb] dark:bg-slate-900/90 font-sans">
              <span className="font-black tracking-tight text-lg text-[#e3000f]">Tiqsey.</span>
              {previewDevice === 'desktop' && (
                <div className="hidden sm:flex items-center gap-6 text-xs font-bold tracking-tight text-slate-700 dark:text-slate-300">
                  <span className="text-slate-950 dark:text-white">Explore</span>
                  <span>Hot Deals</span>
                  <span>Things to do</span>
                  <span>About Us</span>
                </div>
              )}
              <span className="px-4 py-1.5 rounded-full bg-[#e3000f] text-white text-xs font-bold">
                Sign In
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Row 1: Announcement Content + Click Destination (Left) | Countdown Timer (Right) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Left Stack */}
        <div className="space-y-5">
          {/* Announcement Content Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-2xl p-5 shadow-[0_8px_28px_-14px_rgba(37,99,235,0.10)] dark:shadow-none space-y-5">
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                    Announcement Content
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Customize the text and content of your announcement bar.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.enabled}
                aria-label="Toggle announcement bar visibility"
                onClick={() => updateField('enabled', !config.enabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  config.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    config.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Campaign Label (Bold)
                </label>
                <input
                  type="text"
                  value={config.badgeText}
                  onChange={(e) => updateField('badgeText', e.target.value)}
                  placeholder="FESTIVE SALE"
                  maxLength={40}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Intro Text
                </label>
                <input
                  type="text"
                  value={config.prefixText}
                  onChange={(e) => updateField('prefixText', e.target.value)}
                  placeholder="Save Upto"
                  maxLength={40}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Highlight Offer (Bold)
                </label>
                <input
                  type="text"
                  value={config.highlightText}
                  onChange={(e) => updateField('highlightText', e.target.value)}
                  placeholder="40% off"
                  maxLength={40}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Closing Text
                </label>
                <input
                  type="text"
                  value={config.suffixText}
                  onChange={(e) => updateField('suffixText', e.target.value)}
                  placeholder="On your trip"
                  maxLength={60}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Optional Button Label (leave empty for clean text-only bar)
              </label>
              <input
                type="text"
                value={config.ctaLabel}
                onChange={(e) => updateField('ctaLabel', e.target.value)}
                placeholder="e.g. Shop Deals"
                maxLength={24}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
              />
            </div>
          </section>

          {/* Click Destination Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-2xl p-5 shadow-[0_8px_28px_-14px_rgba(37,99,235,0.10)] dark:shadow-none space-y-4">
            <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <MousePointerClick className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Click Destination
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Make the bar link visitors straight to your sale page or featured offer.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Destination URL or Page Path
              </label>
              <input
                type="text"
                value={config.linkUrl}
                onChange={(e) => updateField('linkUrl', e.target.value)}
                placeholder="/hot-deals"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
              />
              {urlError && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{urlError}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: 'Hot Deals', path: '/hot-deals' },
                { label: 'Attractions', path: '/attractions-and-museums' },
                { label: 'Blog', path: '/blog' },
                { label: 'No Link', path: '' },
              ].map((shortcut) => {
                const isSelected = config.linkUrl === shortcut.path;
                return (
                  <button
                    key={shortcut.label}
                    type="button"
                    onClick={() => updateField('linkUrl', shortcut.path)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-[0_4px_12px_-3px_rgba(37,99,235,0.55)]'
                        : 'bg-slate-100/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-700'
                    }`}
                  >
                    {shortcut.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                <span>Open link in a new browser tab</span>
              </span>
              <input
                type="checkbox"
                checked={config.openInNewTab}
                onChange={(e) => updateField('openInNewTab', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            </label>
          </section>
        </div>

        {/* Right Stack: Countdown Timer & Clock Style */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-2xl p-5 shadow-[0_8px_28px_-14px_rgba(37,99,235,0.10)] dark:shadow-none space-y-4">
          <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Countdown Timer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Display a real-time days / hours / minutes countdown badge.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.showCountdown}
              aria-label="Toggle live countdown timer"
              onClick={() => updateField('showCountdown', !config.showCountdown)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                config.showCountdown ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  config.showCountdown ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {config.showCountdown ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Sale End Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={isoToLocalDateTimeInput(config.countdownEndAt)}
                  onChange={(e) => {
                    const iso = localDateTimeInputToIso(e.target.value);
                    if (iso) updateField('countdownEndAt', iso);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Quick Duration Presets
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_DURATION_PRESETS.map((presetBtn) => {
                    const isSelected = activeDurationHours === presetBtn.hours;
                    return (
                      <button
                        key={presetBtn.label}
                        type="button"
                        onClick={() => applyQuickDuration(presetBtn.hours)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all tabular-nums whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-300 dark:bg-blue-950/70 dark:text-sky-300 dark:ring-blue-700'
                            : 'bg-slate-100/90 dark:bg-slate-800 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {presetBtn.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={config.showSeconds}
                    onChange={(e) => updateField('showSeconds', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white">
                    Show ticking seconds alongside days, hours &amp; minutes
                  </span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={config.autoHideOnExpiry}
                    onChange={(e) => updateField('autoHideOnExpiry', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white">
                    Automatically hide banner once countdown expires
                  </span>
                </label>
              </div>

              {/* Countdown Clock Style Selector */}
              <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Countdown Clock Style
                  </p>
                  <span className="text-[11px] text-slate-400 dark:text-slate-400">
                    Click any style to preview live
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ANNOUNCEMENT_CLOCK_STYLE_LIST.map((clockOption) => {
                    const activeClock = resolveAnnouncementClockStyle(config.clockStyle);
                    const isSelected = activeClock === clockOption.id;
                    const previewPreset =
                      config.themePreset !== 'custom' &&
                      config.themePreset in ANNOUNCEMENT_BAR_PRESETS
                        ? ANNOUNCEMENT_BAR_PRESETS[
                            config.themePreset as keyof typeof ANNOUNCEMENT_BAR_PRESETS
                          ]
                        : ANNOUNCEMENT_BAR_PRESETS['tiqsey-navy'];
                    return (
                      <button
                        key={clockOption.id}
                        type="button"
                        onClick={() => updateField('clockStyle', clockOption.id)}
                        className={`group text-left p-2.5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/25 ring-2 ring-blue-500/20'
                            : 'border-slate-200/90 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/60'
                        }`}
                      >
                        <div className="relative h-12 rounded-xl mb-2 flex items-center justify-center px-2 overflow-hidden bg-gradient-to-r from-[#0b1120] via-[#151e34] to-[#0b1120]">
                          <AnnouncementCountdownClock
                            styleId={clockOption.id}
                            days={6}
                            hours={20}
                            minutes={6}
                            seconds={58}
                            showSeconds={config.showSeconds}
                            preset={previewPreset}
                            forceCompact
                          />
                          {isSelected && (
                            <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug px-0.5">
                          {clockOption.name}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 px-4 text-center rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Countdown timer is turned off
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Enable the switch above to add a live countdown clock to your banner.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* ── Row 2: Visual Theme & Display Behavior (Left 7 cols) | Pro Tip & Templates (Right 5 cols) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Visual Theme & Display Behavior */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-2xl p-5 shadow-[0_8px_28px_-14px_rgba(37,99,235,0.10)] dark:shadow-none space-y-4">
          <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                Visual Theme &amp; Display Behavior
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose a theme and configure how the announcement bar appears.
              </p>
            </div>
          </div>

          {/* Preset vs Custom Color & Gradient Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-700/60 max-w-md">
            <button
              type="button"
              onClick={() => {
                if (config.themePreset === 'custom') {
                  updateField('themePreset', 'tiqsey-brand');
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                config.themePreset !== 'custom'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Theme Presets</span>
            </button>
            <button
              type="button"
              onClick={() => updateField('themePreset', 'custom')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                config.themePreset === 'custom'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Custom Color &amp; Gradient</span>
            </button>
          </div>

          {config.themePreset !== 'custom' ? (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 pt-1 items-start">
              {/* 3-Column Theme Swatch Grid */}
              <div className="xl:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {ANNOUNCEMENT_BAR_PRESET_LIST.map((preset) => {
                  const selected = config.themePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateField('themePreset', preset.id)}
                      className={`text-left p-2 rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/40 dark:bg-blue-950/25'
                          : 'border-slate-200/90 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/60'
                      }`}
                    >
                      <div
                        className={`h-7 w-full rounded-lg ${preset.swatchClass} flex items-center justify-end px-1.5`}
                      >
                        {selected && (
                          <span className="w-4 h-4 rounded-full bg-white text-blue-600 flex items-center justify-center shadow-xs">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                        {preset.name}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Side-by-Side Display Behavior Checkboxes */}
              <div className="xl:col-span-5 xl:pl-3 xl:border-l border-slate-100 dark:border-slate-800 pt-1">
                {renderDisplayBehaviorCheckboxes()}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
                {/* Live Custom Swatch Strip */}
                <div
                  style={{
                    background: buildAnnouncementCustomBackground(activeCustomColors),
                    color: activeCustomColors.textColor,
                  }}
                  className="h-10 w-full rounded-xl border border-black/10 flex items-center justify-between px-3.5 text-xs font-bold tracking-tight font-sans shadow-xs"
                >
                  <span className="truncate">
                    {config.badgeText || 'FESTIVE SALE'} {config.highlightText || '40% off'}
                  </span>
                  <span
                    style={{
                      backgroundColor: activeCustomColors.timerBgColor,
                      color: activeCustomColors.timerTextColor,
                    }}
                    className="px-2 py-0.5 rounded text-[11px] font-bold tabular-nums shrink-0"
                  >
                    06d : 20h : 06m
                  </span>
                </div>

                {/* Solid vs Gradient Fill Mode */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => updateCustomColors({ mode: 'solid' })}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        activeCustomColors.mode === 'solid'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Solid Color
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCustomColors({ mode: 'gradient' })}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        activeCustomColors.mode === 'gradient'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Gradient
                    </button>
                  </div>

                  {activeCustomColors.mode === 'gradient' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateCustomColors({
                          gradientFrom: activeCustomColors.gradientTo,
                          gradientTo: activeCustomColors.gradientFrom,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>Swap</span>
                    </button>
                  )}
                </div>

                {/* Background Color Pickers */}
                {activeCustomColors.mode === 'solid' ? (
                  <HexColorField
                    label="Background Color"
                    value={activeCustomColors.solidColor}
                    fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.solidColor}
                    onChange={(solidColor) => updateCustomColors({ solidColor })}
                  />
                ) : (
                  <div className="space-y-3">
                    <div
                      className={`grid gap-2.5 ${
                        activeCustomColors.useMiddleStop
                          ? 'grid-cols-1 sm:grid-cols-3'
                          : 'grid-cols-1 sm:grid-cols-2'
                      }`}
                    >
                      <HexColorField
                        label="Start Color"
                        value={activeCustomColors.gradientFrom}
                        fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientFrom}
                        onChange={(gradientFrom) => updateCustomColors({ gradientFrom })}
                      />
                      {activeCustomColors.useMiddleStop && (
                        <HexColorField
                          label="Middle Color"
                          value={activeCustomColors.gradientVia}
                          fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientVia}
                          onChange={(gradientVia) => updateCustomColors({ gradientVia })}
                        />
                      )}
                      <HexColorField
                        label="End Color"
                        value={activeCustomColors.gradientTo}
                        fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.gradientTo}
                        onChange={(gradientTo) => updateCustomColors({ gradientTo })}
                      />
                    </div>

                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeCustomColors.useMiddleStop}
                        onChange={(e) => updateCustomColors({ useMiddleStop: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 accent-blue-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Use 3-color gradient (add middle stop)
                      </span>
                    </label>

                    {/* Gradient Angle Controls */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span>Gradient Direction</span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {activeCustomColors.gradientAngle}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={5}
                        value={activeCustomColors.gradientAngle}
                        onChange={(e) =>
                          updateCustomColors({ gradientAngle: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {GRADIENT_DIRECTION_PRESETS.map((dir) => (
                          <button
                            key={dir.angle}
                            type="button"
                            onClick={() => updateCustomColors({ gradientAngle: dir.angle })}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                              activeCustomColors.gradientAngle === dir.angle
                                ? 'bg-blue-600 text-white'
                                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {dir.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Text & Countdown Badge Colors */}
                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <HexColorField
                    label="Text Color"
                    value={activeCustomColors.textColor}
                    fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.textColor}
                    onChange={(textColor) => updateCustomColors({ textColor })}
                  />
                  <HexColorField
                    label="Timer Background"
                    value={activeCustomColors.timerBgColor}
                    fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.timerBgColor}
                    onChange={(timerBgColor) => updateCustomColors({ timerBgColor })}
                  />
                  <HexColorField
                    label="Timer Text"
                    value={activeCustomColors.timerTextColor}
                    fallback={DEFAULT_ANNOUNCEMENT_CUSTOM_COLORS.timerTextColor}
                    onChange={(timerTextColor) => updateCustomColors({ timerTextColor })}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                {renderDisplayBehaviorCheckboxes()}
              </div>
            </div>
          )}
        </section>

        {/* Pro Tip & Quick Campaign Presets Card */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="relative overflow-hidden rounded-2xl p-6 bg-gradient-to-br from-blue-50/95 via-indigo-50/65 to-sky-50/85 dark:from-blue-950/40 dark:via-slate-900 dark:to-indigo-950/30 border border-blue-200/75 dark:border-blue-800/40 shadow-[0_8px_28px_-14px_rgba(37,99,235,0.14)] dark:shadow-none">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2.5">
                  <ProTipBulbSvg />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                    Pro Tip
                  </h3>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs">
                  Use a clear and compelling message with a live countdown to increase engagement
                  and drive more ticket sales.
                </p>
              </div>
              <div className="hidden sm:block self-end opacity-90">
                <ProTipGrowthChartSvg />
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-blue-200/60 dark:border-blue-800/40">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300 mb-2.5">
                <Sparkles className="w-3.5 h-3.5" />
                One-Click Campaign Ideas
              </p>
              <div className="flex flex-wrap gap-2">
                {CAMPAIGN_QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyCampaignTemplate(tpl)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 dark:bg-slate-900/90 border border-blue-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-sky-300 transition-colors whitespace-nowrap cursor-pointer shadow-2xs"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
