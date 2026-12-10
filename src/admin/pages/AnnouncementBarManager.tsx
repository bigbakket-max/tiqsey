import React, { useEffect, useState } from 'react';
import {
  Save,
  RotateCcw,
  Monitor,
  Smartphone,
  Clock,
  Link2,
  Palette,
  Megaphone,
  Check,
  Loader2,
  AlertCircle,
  ExternalLink,
  ArrowLeftRight,
  Sliders,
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
      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 focus-within:ring-2 focus-within:ring-[#e3000f]/20 focus-within:border-[#e3000f]">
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
    updateField('countdownEndAt', targetIso);
    if (!config.showCountdown) {
      updateField('showCountdown', true);
    }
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
    setUrlError(null);
    setHasUnsavedChanges(true);
    adminToast.notify('info', 'Reset to Tiqsey website theme defaults. Click Save & Publish to apply.');
  };

  const liveSiteUrl = getLiveSiteUrl();

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <div className="h-14 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-32 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-80 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Top Sale Announcement Bar
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span
              className={
                config.enabled
                  ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                  : 'font-semibold text-slate-500 dark:text-slate-400'
              }
            >
              {config.enabled ? 'Active on website' : 'Hidden from website'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {lastUpdated
                ? `Last published ${new Date(lastUpdated).toLocaleString()}`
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

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={liveSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <span>View Live Site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || Boolean(urlError)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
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

      {/* Live Preview Stage */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Live Preview</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Updates instantly as you edit copy, countdown timing, or color theme.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                previewDevice === 'desktop'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                previewDevice === 'mobile'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        <div className="p-5 bg-slate-100/80 dark:bg-slate-950/60 flex justify-center">
          <div
            className={`w-full transition-all duration-200 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs ${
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
            {/* Minimal mock navbar matching Tiqsey's actual header theme so admin sees exact harmony */}
            <div className="px-5 py-3 flex items-center justify-between bg-[#f0f4f8] dark:bg-slate-950 font-sans">
              <span className="font-black tracking-tight text-lg text-[#e3000f]">Tiqsey.</span>
              <div className="hidden sm:flex items-center gap-5 text-xs font-bold tracking-tight text-slate-700 dark:text-slate-300">
                <span className="text-slate-950 dark:text-white">Explore</span>
                <span>Hot Deals</span>
                <span>Things to do</span>
                <span>About Us</span>
              </div>
              <span className="px-3.5 py-1 rounded-full bg-[#e3000f] text-white text-xs font-bold">
                Sign In
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Visibility, Copy, and Destination Link */}
        <div className="space-y-6">
          {/* Visibility & Copy Section */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Megaphone className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Announcement Visibility & Copy
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Control whether the top sale banner is live and customize each text segment.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.enabled}
                onClick={() => updateField('enabled', !config.enabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  config.enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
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
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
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
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Highlighted Offer (Bold)
                </label>
                <input
                  type="text"
                  value={config.highlightText}
                  onChange={(e) => updateField('highlightText', e.target.value)}
                  placeholder="40% off"
                  maxLength={40}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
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
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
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
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
          </section>

          {/* Click Destination Section */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <Link2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Click Destination
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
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
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              {urlError && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{urlError}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'Hot Deals', path: '/hot-deals' },
                { label: 'Attractions', path: '/attractions-and-museums' },
                { label: 'Blog', path: '/blog' },
                { label: 'No Link', path: '' },
              ].map((shortcut) => (
                <button
                  key={shortcut.label}
                  type="button"
                  onClick={() => updateField('linkUrl', shortcut.path)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    config.linkUrl === shortcut.path
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {shortcut.label}
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between gap-3 pt-2 cursor-pointer">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Open link in a new browser tab
              </span>
              <input
                type="checkbox"
                checked={config.openInNewTab}
                onChange={(e) => updateField('openInNewTab', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </section>
        </div>

        {/* Right Column: Countdown Timer & Appearance */}
        <div className="space-y-6">
          {/* Countdown Timer Section */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Live Countdown Timer
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Display a real-time days / hours / minutes countdown badge.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.showCountdown}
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

            {config.showCountdown && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Sale End Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={isoToLocalDateTimeInput(config.countdownEndAt)}
                    onChange={(e) => {
                      const iso = localDateTimeInputToIso(e.target.value);
                      if (iso) updateField('countdownEndAt', iso);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>

                <div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Quick Duration Presets
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '+24 Hours', hours: 24 },
                      { label: '+3 Days', hours: 72 },
                      { label: '+7 Days', hours: 168 },
                      { label: '+14 Days', hours: 336 },
                    ].map((presetBtn) => (
                      <button
                        key={presetBtn.label}
                        type="button"
                        onClick={() => applyQuickDuration(presetBtn.hours)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors tabular-nums whitespace-nowrap"
                      >
                        {presetBtn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Show ticking seconds alongside days, hours & minutes
                    </span>
                    <input
                      type="checkbox"
                      checked={config.showSeconds}
                      onChange={(e) => updateField('showSeconds', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Automatically hide banner once countdown expires
                    </span>
                    <input
                      type="checkbox"
                      checked={config.autoHideOnExpiry}
                      onChange={(e) => updateField('autoHideOnExpiry', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </label>
                </div>

                {/* Countdown Clock Style Selector */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Countdown Clock Style
                    </p>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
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
                          className={`group text-left p-2.5 rounded-xl border transition-all ${
                            isSelected
                              ? 'border-[#e3000f] bg-red-50/40 dark:bg-red-950/20 ring-1 ring-[#e3000f]/40'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/60'
                          }`}
                        >
                          <div className="relative h-12 rounded-lg mb-2 flex items-center justify-center px-2 overflow-hidden bg-gradient-to-r from-[#0b1020] via-[#15192a] to-[#0b1020]">
                            <AnnouncementCountdownClock
                              styleId={clockOption.id}
                              days={0}
                              hours={21}
                              minutes={51}
                              seconds={18}
                              showSeconds={config.showSeconds}
                              preset={previewPreset}
                              forceCompact
                            />
                            {isSelected && (
                              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-white text-[#e3000f] flex items-center justify-center shadow-xs">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {clockOption.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5 line-clamp-2">
                            {clockOption.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Theme Presets & Display Behavior */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <Palette className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Visual Theme & Display Behavior
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose a theme preset or design your own solid color or custom gradient.
                </p>
              </div>
            </div>

            {/* Preset vs Custom Color & Gradient Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  if (config.themePreset === 'custom') {
                    updateField('themePreset', 'tiqsey-brand');
                  }
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  config.themePreset !== 'custom'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Theme Presets</span>
              </button>
              <button
                type="button"
                onClick={() => updateField('themePreset', 'custom')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  config.themePreset === 'custom'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Custom Color & Gradient</span>
              </button>
            </div>

            {config.themePreset !== 'custom' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ANNOUNCEMENT_BAR_PRESET_LIST.map((preset) => {
                  const selected = config.themePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateField('themePreset', preset.id)}
                      className={`text-left p-2.5 rounded-xl border transition-all ${
                        selected
                          ? 'border-[#e3000f] ring-2 ring-[#e3000f]/15 bg-red-50/40 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`h-6 w-full rounded-md ${preset.swatchClass} flex items-center justify-end px-2`}
                      >
                        {selected && (
                          <span className="w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-xs">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-xs font-bold text-slate-900 dark:text-white truncate">
                        {preset.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
                {/* Live Custom Swatch Strip */}
                <div
                  style={{
                    background: buildAnnouncementCustomBackground(activeCustomColors),
                    color: activeCustomColors.textColor,
                  }}
                  className="h-10 w-full rounded-lg border border-black/10 flex items-center justify-between px-3.5 text-xs font-bold tracking-tight font-sans shadow-xs"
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
                    06d : 16h : 31m
                  </span>
                </div>

                {/* Solid vs Gradient Fill Mode */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => updateCustomColors({ mode: 'solid' })}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        activeCustomColors.mode === 'solid'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Solid Color
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCustomColors({ mode: 'gradient' })}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        activeCustomColors.mode === 'gradient'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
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

                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Use 3-color gradient (add middle stop)
                      </span>
                      <input
                        type="checkbox"
                        checked={activeCustomColors.useMiddleStop}
                        onChange={(e) => updateCustomColors({ useMiddleStop: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-[#e3000f] focus:ring-[#e3000f]"
                      />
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
                        className="w-full accent-[#e3000f] cursor-pointer"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {GRADIENT_DIRECTION_PRESETS.map((dir) => (
                          <button
                            key={dir.angle}
                            type="button"
                            onClick={() => updateCustomColors({ gradientAngle: dir.angle })}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums transition-colors ${
                              activeCustomColors.gradientAngle === dir.angle
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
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
            )}

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Enable diagonal shimmer sweep animation
                </span>
                <input
                  type="checkbox"
                  checked={config.enableShimmer !== false}
                  onChange={(e) => updateField('enableShimmer', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Show angled diagonal ribbon accents
                </span>
                <input
                  type="checkbox"
                  checked={config.showDiagonalAccents}
                  onChange={(e) => updateField('showDiagonalAccents', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Allow visitors to dismiss the announcement bar
                </span>
                <input
                  type="checkbox"
                  checked={config.dismissible}
                  onChange={(e) => updateField('dismissible', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Keep bar pinned while scrolling on desktop
                </span>
                <input
                  type="checkbox"
                  checked={config.stickyDesktop}
                  onChange={(e) => updateField('stickyDesktop', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
