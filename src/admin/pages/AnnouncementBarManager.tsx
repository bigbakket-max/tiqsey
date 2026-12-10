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
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import {
  ANNOUNCEMENT_BAR_STORAGE_KEY,
  ANNOUNCEMENT_BAR_UPDATED_EVENT,
  DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
  buildDefaultAnnouncementEndIso,
  loadAdminConfig,
  saveAdminConfig,
  type AnnouncementBarConfig,
} from '../../utils/adminConfigClient';
import { isSafeNavigationUrl } from '../../utils/safeFetch';
import { getLiveSiteUrl } from '../../utils/appConfig';
import PromotionalAnnouncementBar, {
  ANNOUNCEMENT_BAR_PRESET_LIST,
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

export default function AnnouncementBarManager() {
  const { user } = useAuth();
  const adminToast = useAdminToast();

  const [config, setConfig] = useState<AnnouncementBarConfig>(DEFAULT_ANNOUNCEMENT_BAR_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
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
        setConfig({ ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG, ...res.data });
        setLastUpdated(res.updatedAt);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.email]);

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
    try {
      const sanitized: AnnouncementBarConfig = {
        ...config,
        badgeText: config.badgeText.trim(),
        prefixText: config.prefixText.trim(),
        highlightText: config.highlightText.trim(),
        suffixText: config.suffixText.trim(),
        ctaLabel: config.ctaLabel.trim(),
        linkUrl: trimmedUrl,
      };
      const result = await saveAdminConfig('announcement_bar', sanitized, user?.email);
      if (!result.ok) {
        adminToast.notify('error', result.error || 'Failed to save announcement bar.');
        return;
      }
      setConfig(sanitized);
      setHasUnsavedChanges(false);
      setLastUpdated(result.updatedAt || new Date().toISOString());
      try {
        localStorage.setItem(ANNOUNCEMENT_BAR_STORAGE_KEY, JSON.stringify(sanitized));
        window.dispatchEvent(new Event(ANNOUNCEMENT_BAR_UPDATED_EVENT));
      } catch {
        // Ignore storage errors
      }
      adminToast.notify(
        'success',
        result.source === 'server'
          ? 'Announcement bar saved and published to the live website.'
          : 'Announcement bar saved locally.'
      );
    } finally {
      setSaving(false);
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
            <span>{saving ? 'Publishing...' : 'Save & Publish'}</span>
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
                  Uses your website font (Plus Jakarta Sans) and Tiqsey brand colors by default.
                </p>
              </div>
            </div>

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

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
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
