import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import {
  ANNOUNCEMENT_BAR_STORAGE_KEY,
  ANNOUNCEMENT_BAR_UPDATED_EVENT,
  PUBLIC_SITE_CONFIG_EVENT,
  readLocalAnnouncementBarConfig,
  sanitizeAnnouncementCustomColors,
  type AnnouncementBarConfig,
  type AnnouncementBarCustomColors,
  type AnnouncementBarThemePreset,
} from '../utils/adminConfigClient';
import { isSafeNavigationUrl } from '../utils/safeFetch';

export type BuiltInAnnouncementPresetId = Exclude<AnnouncementBarThemePreset, 'custom'>;

export interface AnnouncementPresetStyle {
  id: BuiltInAnnouncementPresetId;
  name: string;
  description: string;
  barClass: string;
  accentThinClass: string;
  accentThickClass: string;
  textClass: string;
  timerClass: string;
  timerTileClass: string;
  timerAccentTileClass: string;
  timerLabelClass: string;
  ctaClass: string;
  swatchClass: string;
}

export function buildAnnouncementCustomBackground(
  raw?: Partial<AnnouncementBarCustomColors> | null
): string {
  const c = sanitizeAnnouncementCustomColors(raw);
  if (c.mode === 'solid') {
    return c.solidColor;
  }
  if (c.useMiddleStop) {
    return `linear-gradient(${c.gradientAngle}deg, ${c.gradientFrom} 0%, ${c.gradientVia} 50%, ${c.gradientTo} 100%)`;
  }
  return `linear-gradient(${c.gradientAngle}deg, ${c.gradientFrom} 0%, ${c.gradientTo} 100%)`;
}

export const ANNOUNCEMENT_BAR_PRESETS: Record<BuiltInAnnouncementPresetId, AnnouncementPresetStyle> = {
  'tiqsey-brand': {
    id: 'tiqsey-brand',
    name: 'Tiqsey Brand Red',
    description: 'Matches website signature #e3000f red & deep slate countdown',
    barClass: 'bg-gradient-to-r from-[#b8000c] via-[#e3000f] to-[#b8000c] border-b border-black/10',
    accentThinClass: 'bg-white/30',
    accentThickClass: 'bg-white/20',
    textClass: 'text-white',
    timerClass: 'bg-[#071124]/70 border border-white/20 text-white backdrop-blur-xs',
    timerTileClass: 'bg-[#231f2a]/90 border border-white/15 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d] border border-white/25',
    timerLabelClass: 'text-white/95',
    ctaClass: 'bg-white text-[#e3000f] hover:bg-slate-50 shadow-xs',
    swatchClass: 'bg-gradient-to-r from-[#b8000c] via-[#e3000f] to-[#b8000c]',
  },
  'tiqsey-navy': {
    id: 'tiqsey-navy',
    name: 'Tiqsey Midnight & Red',
    description: 'Matches website dark #040a17 slate with #e3000f brand accents',
    barClass: 'bg-gradient-to-r from-[#040a17] via-[#0f172a] to-[#040a17] border-b border-[#e3000f]/40',
    accentThinClass: 'bg-[#e3000f]/80',
    accentThickClass: 'bg-[#e3000f]/45',
    textClass: 'text-white',
    timerClass: 'bg-[#e3000f] text-white shadow-xs',
    timerTileClass: 'bg-[#33313b] border border-white/10 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d]',
    timerLabelClass: 'text-[#ff7597]',
    ctaClass: 'bg-[#e3000f] hover:bg-[#c7000d] text-white',
    swatchClass: 'bg-gradient-to-r from-[#040a17] via-[#0f172a] to-[#e3000f]',
  },
  'festive-gold': {
    id: 'festive-gold',
    name: 'Festive Gold & Orange',
    description: 'Vibrant golden-yellow edges with warm festive orange center',
    barClass: 'bg-gradient-to-r from-[#FFCF1B] via-[#FF7300] to-[#FFCF1B]',
    accentThinClass: 'bg-white/40',
    accentThickClass: 'bg-white/35',
    textClass: 'text-white',
    timerClass: 'bg-[#6E4500]/70 text-white',
    timerTileClass: 'bg-[#2a1e16]/85 border border-white/20 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d] border border-white/25',
    timerLabelClass: 'text-white/95',
    ctaClass: 'bg-white/20 hover:bg-white/30 text-white border border-white/35',
    swatchClass: 'bg-gradient-to-r from-[#FFCF1B] via-[#FF7300] to-[#FFCF1B]',
  },
  'crimson-flash': {
    id: 'crimson-flash',
    name: 'Crimson Flash',
    description: 'High-urgency vivid Tiqsey red-to-crimson flash sale gradient',
    barClass: 'bg-gradient-to-r from-[#ff2a3b] via-[#e3000f] to-[#9e000a]',
    accentThinClass: 'bg-white/30',
    accentThickClass: 'bg-white/20',
    textClass: 'text-white',
    timerClass: 'bg-[#040a17]/65 border border-white/15 text-white',
    timerTileClass: 'bg-[#231f2a]/90 border border-white/15 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d] border border-white/25',
    timerLabelClass: 'text-white/95',
    ctaClass: 'bg-white text-[#c7000d] hover:bg-red-50',
    swatchClass: 'bg-gradient-to-r from-[#ff2a3b] via-[#e3000f] to-[#9e000a]',
  },
  'ocean-escape': {
    id: 'ocean-escape',
    name: 'Ocean Escape Blue',
    description: 'Clean azure gradient ideal for summer & coastal offers',
    barClass: 'bg-gradient-to-r from-[#0EA5E9] via-[#2563EB] to-[#0284C7]',
    accentThinClass: 'bg-white/35',
    accentThickClass: 'bg-white/25',
    textClass: 'text-white',
    timerClass: 'bg-slate-950/35 text-white',
    timerTileClass: 'bg-[#172136]/85 border border-white/15 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d] border border-white/25',
    timerLabelClass: 'text-white/95',
    ctaClass: 'bg-white text-blue-700 hover:bg-blue-50',
    swatchClass: 'bg-gradient-to-r from-[#0EA5E9] via-[#2563EB] to-[#0284C7]',
  },
  'emerald-deal': {
    id: 'emerald-deal',
    name: 'Emerald Getaway',
    description: 'Fresh green accent for eco-tours and seasonal escapes',
    barClass: 'bg-gradient-to-r from-[#10B981] via-[#059669] to-[#047857]',
    accentThinClass: 'bg-white/35',
    accentThickClass: 'bg-white/25',
    textClass: 'text-white',
    timerClass: 'bg-slate-950/35 text-white',
    timerTileClass: 'bg-[#122620]/85 border border-white/15 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d] border border-white/25',
    timerLabelClass: 'text-white/95',
    ctaClass: 'bg-white text-emerald-800 hover:bg-emerald-50',
    swatchClass: 'bg-gradient-to-r from-[#10B981] via-[#059669] to-[#047857]',
  },
  'midnight-luxe': {
    id: 'midnight-luxe',
    name: 'Midnight Luxe',
    description: 'Deep slate canvas with warm amber countdown contrast',
    barClass: 'bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A]',
    accentThinClass: 'bg-amber-400/50',
    accentThickClass: 'bg-amber-400/30',
    textClass: 'text-white',
    timerClass: 'bg-amber-500/20 border border-amber-400/40 text-amber-200',
    timerTileClass: 'bg-[#33313b] border border-white/10 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d]',
    timerLabelClass: 'text-[#ff7597]',
    ctaClass: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
    swatchClass: 'bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A]',
  },
  'royal-sunset': {
    id: 'royal-sunset',
    name: 'Royal Sunset',
    description: 'Warm amber-to-magenta sunset gradient for weekend drops',
    barClass: 'bg-gradient-to-r from-[#F59E0B] via-[#EA580C] to-[#DB2777]',
    accentThinClass: 'bg-white/35',
    accentThickClass: 'bg-white/25',
    textClass: 'text-white',
    timerClass: 'bg-black/35 text-white',
    timerTileClass: 'bg-[#261b26]/85 border border-white/15 text-white',
    timerAccentTileClass: 'bg-[#ff9eb8] text-[#14121d] border border-white/25',
    timerLabelClass: 'text-white/95',
    ctaClass: 'bg-white/20 hover:bg-white/30 text-white border border-white/35',
    swatchClass: 'bg-gradient-to-r from-[#F59E0B] via-[#EA580C] to-[#DB2777]',
  },
};

export const ANNOUNCEMENT_BAR_PRESET_LIST: AnnouncementPresetStyle[] = Object.values(
  ANNOUNCEMENT_BAR_PRESETS
);

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function computeCountdown(endIso: string, nowMs: number): CountdownParts {
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(endMs)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const diff = Math.max(0, endMs - nowMs);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, expired: false };
}

const DISMISS_SESSION_KEY = 'tiqsey_announcement_bar_dismissed_v1';

export interface PromotionalAnnouncementBarProps {
  /** Optional preview override used inside the Admin Panel editor */
  previewConfig?: AnnouncementBarConfig;
  /** Optional SPA navigation handler for internal links (e.g. /hot-deals) */
  onNavigate?: (path: string) => void;
  /** Render in compact mobile preview width inside Admin Panel */
  forceCompact?: boolean;
}

export const PromotionalAnnouncementBar: React.FC<PromotionalAnnouncementBarProps> = ({
  previewConfig,
  onNavigate,
  forceCompact = false,
}) => {
  const isPreview = Boolean(previewConfig);
  const [liveConfig, setLiveConfig] = useState<AnnouncementBarConfig>(() =>
    readLocalAnnouncementBarConfig()
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (isPreview || typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const config = previewConfig || liveConfig;

  // Listen to live config updates from admin saves, SSE, Supabase Realtime, or BroadcastChannel
  useEffect(() => {
    if (isPreview) return;

    const applyLatest = (incoming?: AnnouncementBarConfig | null) => {
      const next = incoming && typeof incoming === 'object' ? incoming : readLocalAnnouncementBarConfig();
      setLiveConfig((prev) => {
        const prevSig = JSON.stringify(prev);
        const nextSig = JSON.stringify(next);
        if (prevSig !== nextSig && next.enabled) {
          setDismissed(false);
          try {
            sessionStorage.removeItem(DISMISS_SESSION_KEY);
          } catch {
            // Ignore storage errors
          }
        }
        return next;
      });
    };

    const handleAnnouncementEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<AnnouncementBarConfig | undefined>)?.detail;
      applyLatest(detail);
    };

    const handlePublicConfigEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ announcement_bar?: AnnouncementBarConfig } | undefined>)?.detail;
      if (detail && detail.announcement_bar) {
        applyLatest(detail.announcement_bar);
      } else {
        applyLatest();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === ANNOUNCEMENT_BAR_STORAGE_KEY) {
        applyLatest();
      }
    };

    window.addEventListener(ANNOUNCEMENT_BAR_UPDATED_EVENT, handleAnnouncementEvent);
    window.addEventListener(PUBLIC_SITE_CONFIG_EVENT, handlePublicConfigEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(ANNOUNCEMENT_BAR_UPDATED_EVENT, handleAnnouncementEvent);
      window.removeEventListener(PUBLIC_SITE_CONFIG_EVENT, handlePublicConfigEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isPreview]);

  // Real-time countdown ticker (1s when seconds shown or under 1hr left, otherwise 15s to save CPU)
  useEffect(() => {
    if (!config.showCountdown) return;
    const tickMs = config.showSeconds ? 1000 : 15000;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, tickMs);
    return () => clearInterval(interval);
  }, [config.showCountdown, config.showSeconds, config.countdownEndAt]);

  const countdown = useMemo(
    () => computeCountdown(config.countdownEndAt, nowMs),
    [config.countdownEndAt, nowMs]
  );

  // Hide conditions (live website only; admin preview always renders so editors can see changes)
  if (!isPreview) {
    if (!config.enabled) return null;
    if (dismissed && config.dismissible) return null;
    if (config.showCountdown && config.autoHideOnExpiry && countdown.expired) return null;
  }

  const isCustomTheme = config.themePreset === 'custom';
  const customColors = isCustomTheme ? sanitizeAnnouncementCustomColors(config.customColors) : null;
  const customBackground = customColors ? buildAnnouncementCustomBackground(customColors) : undefined;
  const preset =
    !isCustomTheme && config.themePreset in ANNOUNCEMENT_BAR_PRESETS
      ? ANNOUNCEMENT_BAR_PRESETS[config.themePreset as BuiltInAnnouncementPresetId]
      : ANNOUNCEMENT_BAR_PRESETS['tiqsey-brand'];

  const safeHref =
    config.linkUrl && config.linkUrl.trim() && isSafeNavigationUrl(config.linkUrl)
      ? config.linkUrl.trim()
      : null;

  const isInternalRoute = Boolean(safeHref && safeHref.startsWith('/') && !config.openInNewTab);

  const handleLinkClick = (e: React.MouseEvent) => {
    if (isPreview) {
      e.preventDefault();
      return;
    }
    if (isInternalRoute && safeHref && onNavigate) {
      e.preventDefault();
      onNavigate(safeHref);
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPreview) return;
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');

  const contentInner = (
    <div
      className={`relative z-10 max-w-[1440px] mx-auto w-full px-3 sm:px-6 ${
        forceCompact ? 'py-2' : 'py-2 sm:py-2.5'
      } flex items-center justify-center gap-x-3 gap-y-1.5 ${
        forceCompact ? 'flex-wrap' : 'flex-wrap sm:flex-nowrap'
      }`}
    >
      {/* Centered Promo Lockup with Optional Angled Ribbon Accents */}
      <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 min-w-0">
        {config.showDiagonalAccents && (
          <div
            aria-hidden="true"
            className={`${
              forceCompact ? 'hidden' : 'hidden sm:flex'
            } items-stretch h-10 -my-2.5 mr-1 shrink-0 select-none pointer-events-none`}
          >
            <span className={`w-[3px] -skew-x-[18deg] ${preset.accentThinClass}`} />
            <span className={`w-[10px] ml-1.5 -skew-x-[18deg] ${preset.accentThickClass}`} />
          </div>
        )}

        <p
          style={customColors ? { color: customColors.textColor } : undefined}
          className={`font-sans text-center leading-snug tracking-tight ${
            isCustomTheme ? '' : preset.textClass
          } ${forceCompact ? 'text-[12.5px]' : 'text-[13px] sm:text-[14.5px]'}`}
        >
          {config.badgeText && (
            <span className="font-extrabold uppercase tracking-[0.04em] mr-1.5">
              {config.badgeText}
            </span>
          )}
          {config.prefixText && (
            <span className="font-medium opacity-95 mr-1.5">{config.prefixText}</span>
          )}
          {config.highlightText && (
            <span className="font-black tracking-tight mr-1.5">{config.highlightText}</span>
          )}
          {config.suffixText && (
            <span className="font-medium opacity-95">{config.suffixText}</span>
          )}
        </p>

        {config.ctaLabel && (
          <span
            style={
              customColors
                ? {
                    backgroundColor: customColors.textColor,
                    color:
                      customColors.mode === 'solid'
                        ? customColors.solidColor
                        : customColors.gradientFrom,
                  }
                : undefined
            }
            className={`font-sans inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold tracking-tight whitespace-nowrap shrink-0 transition-colors ${
              isCustomTheme ? 'shadow-xs hover:opacity-90' : preset.ctaClass
            }`}
          >
            <span>{config.ctaLabel}</span>
            <ArrowRight className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Right-Aligned Digital Tile Countdown Clock (DAYS | HRS | MIN | SEC) */}
      {config.showCountdown && (
        <div
          className={`${
            forceCompact
              ? 'static'
              : 'static lg:absolute lg:right-6 xl:right-10 lg:top-1/2 lg:-translate-y-1/2'
          } ${config.dismissible && !forceCompact ? 'lg:right-12 xl:right-14' : ''} shrink-0`}
        >
          {countdown.expired ? (
            <div
              style={
                customColors
                  ? {
                      backgroundColor: customColors.timerBgColor,
                      color: customColors.timerTextColor,
                    }
                  : undefined
              }
              className={`font-sans inline-flex items-center px-3 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase shadow-xs ${
                isCustomTheme ? 'border border-white/20' : preset.timerTileClass
              }`}
            >
              Offer Ended
            </div>
          ) : (
            (() => {
              const clockUnits = [
                { key: 'days', value: pad2(countdown.days), label: 'DAYS', accent: false },
                { key: 'hrs', value: pad2(countdown.hours), label: 'HRS', accent: false },
                { key: 'min', value: pad2(countdown.minutes), label: 'MIN', accent: !config.showSeconds },
                ...(config.showSeconds
                  ? [{ key: 'sec', value: pad2(countdown.seconds), label: 'SEC', accent: true }]
                  : []),
              ];
              return (
                <div
                  className="font-sans inline-flex items-center gap-1.5 sm:gap-2"
                  aria-label={`Sale ends in ${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes${
                    config.showSeconds ? `, ${countdown.seconds} seconds` : ''
                  }`}
                >
                  {clockUnits.map((unit) => (
                    <div key={unit.key} className="flex flex-col items-center">
                      <span
                        style={
                          customColors && !unit.accent
                            ? {
                                backgroundColor: customColors.timerBgColor,
                                color: customColors.timerTextColor,
                              }
                            : undefined
                        }
                        className={`inline-flex items-center justify-center rounded-[5px] font-extrabold tracking-tight tabular-nums leading-none shadow-xs ${
                          forceCompact
                            ? 'min-w-[26px] h-[22px] px-1 text-[11.5px]'
                            : 'min-w-[28px] sm:min-w-[32px] h-[23px] sm:h-[26px] px-1.5 text-[12px] sm:text-[13.5px]'
                        } ${
                          unit.accent
                            ? isCustomTheme
                              ? 'bg-[#ff9eb8] text-[#14121d] border border-white/20'
                              : preset.timerAccentTileClass
                            : isCustomTheme
                              ? 'border border-white/15'
                              : preset.timerTileClass
                        }`}
                      >
                        {unit.value}
                      </span>
                      <span
                        style={customColors ? { color: customColors.textColor } : undefined}
                        className={`mt-0.5 font-bold uppercase tracking-[0.09em] leading-none ${
                          forceCompact ? 'text-[7.5px]' : 'text-[8px] sm:text-[8.5px]'
                        } ${isCustomTheme ? 'opacity-90' : preset.timerLabelClass}`}
                      >
                        {unit.label}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* Optional Dismiss Button */}
      {config.dismissible && (
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss promotional announcement"
          style={customColors ? { color: customColors.textColor } : undefined}
          className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-white/85 hover:text-white hover:bg-black/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const shimmerOverlay =
    config.enableShimmer !== false ? (
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0"
      >
        <div className="tiqsey-announcement-sheen" />
      </div>
    ) : null;

  const wrapperClasses = `font-sans antialiased w-full overflow-hidden select-none ${
    isCustomTheme ? 'border-b border-black/10' : preset.barClass
  } ${!isPreview && config.stickyDesktop ? 'relative md:sticky md:top-0 z-[55]' : 'relative z-[55]'} ${
    safeHref ? 'cursor-pointer' : ''
  }`;
  const wrapperStyle = customBackground ? { background: customBackground } : undefined;

  if (safeHref) {
    return (
      <div
        role="region"
        aria-label="Promotional announcement"
        className={wrapperClasses}
        style={wrapperStyle}
      >
        {shimmerOverlay}
        <a
          href={safeHref}
          target={config.openInNewTab ? '_blank' : undefined}
          rel={config.openInNewTab ? 'noopener noreferrer' : undefined}
          onClick={handleLinkClick}
          className="relative z-10 block w-full hover:brightness-[1.03] transition-[filter] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        >
          {contentInner}
        </a>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Promotional announcement"
      className={wrapperClasses}
      style={wrapperStyle}
    >
      {shimmerOverlay}
      {contentInner}
    </div>
  );
};

export default PromotionalAnnouncementBar;
