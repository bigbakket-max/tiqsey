import React, { useState, useRef, useEffect } from 'react';
import { Check, Copy } from 'lucide-react';

export interface ReferenceBadgeProps {
  label: string;
  value?: string | null;
  tone?: 'order' | 'pnr';
  size?: 'xs' | 'sm' | 'md';
  hideLabel?: boolean;
  showCopy?: boolean;
  onCopy?: (value: string, label: string) => void;
  className?: string;
}

/**
 * Unified, compact split-badge for Order ID and PNR references across the Tiqsey Admin panel.
 * Uses tabular monospace typography, subtle visual tone coding (blue for Order ID, slate for PNR),
 * and one-click copy feedback that stops click propagation inside interactive rows/cards.
 */
export const ReferenceBadge: React.FC<ReferenceBadgeProps> = ({
  label,
  value,
  tone = 'pnr',
  size = 'sm',
  hideLabel = false,
  showCopy = true,
  onCopy,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const cleanValue = (value || '').trim();
  const isEmpty = !cleanValue || cleanValue === '—';

  if (isEmpty) {
    return (
      <span
        className={`inline-flex items-center font-mono text-slate-400 dark:text-slate-500 ${
          size === 'xs' ? 'text-[11px]' : size === 'md' ? 'text-[13px]' : 'text-xs'
        } ${className}`}
      >
        —
      </span>
    );
  }

  const handleCopyClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        void navigator.clipboard.writeText(cleanValue);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    onCopy?.(cleanValue, label);
  };

  const isOrder = tone === 'order';
  const heightCls = size === 'xs' ? 'h-[22px]' : size === 'md' ? 'h-[32px]' : 'h-[26px]';
  const tagTextCls =
    size === 'xs'
      ? 'text-[9.5px] px-1.5'
      : size === 'md'
      ? 'text-[10.5px] px-2.5'
      : 'text-[10px] px-2';
  const valueTextCls =
    size === 'xs'
      ? 'text-[11px] px-1.5 tracking-[0.015em] min-w-0 truncate'
      : size === 'md'
      ? 'text-[13.5px] px-2.5 font-bold tracking-[0.05em] whitespace-nowrap'
      : 'text-[11.5px] px-2 tracking-[0.015em] min-w-0 truncate';
  const copyBtnCls = size === 'md' ? 'px-2.5' : 'px-1.5';
  const iconCls = size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  const outerBorderCls = isOrder
    ? 'border-blue-200/90 dark:border-blue-500/35'
    : 'border-slate-300/90 dark:border-slate-700';

  const outerBgCls =
    size === 'md'
      ? isOrder
        ? 'bg-[#f4f8ff] dark:bg-blue-950/30'
        : 'bg-white dark:bg-slate-900'
      : 'bg-white dark:bg-slate-900';

  const tagToneCls = isOrder
    ? 'bg-[#edf4ff] dark:bg-blue-500/15 text-[#0b66f5] dark:text-blue-300 border-r border-blue-200/70 dark:border-blue-500/25'
    : 'bg-slate-100/90 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-r border-slate-200/80 dark:border-slate-700/80';

  const valueColorCls =
    size === 'md'
      ? 'text-slate-950 dark:text-white'
      : 'text-slate-800 dark:text-slate-100';

  return (
    <span
      className={`inline-flex items-stretch max-w-full rounded-lg border overflow-hidden whitespace-nowrap align-middle transition-colors ${heightCls} ${outerBorderCls} ${outerBgCls} ${className}`}
    >
      {!hideLabel && (
        <span
          className={`inline-flex items-center font-semibold uppercase tracking-wider shrink-0 select-none ${tagTextCls} ${tagToneCls}`}
        >
          {label}
        </span>
      )}
      <span
        title={cleanValue}
        className={`inline-flex items-center font-mono font-semibold tabular-nums select-all ${valueColorCls} ${valueTextCls}`}
      >
        {cleanValue}
      </span>
      {showCopy && (
        <button
          type="button"
          onClick={handleCopyClick}
          title={copied ? 'Copied' : `Copy ${label} ${cleanValue}`}
          aria-label={`Copy ${label} ${cleanValue}`}
          className={`inline-flex items-center justify-center shrink-0 border-l border-slate-100 dark:border-slate-800 transition-colors cursor-pointer ${copyBtnCls} ${
            copied
              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'text-slate-400 hover:text-[#0b66f5] dark:hover:text-blue-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
          }`}
        >
          {copied ? (
            <Check className={iconCls} strokeWidth={2.5} />
          ) : (
            <Copy className={iconCls} />
          )}
        </button>
      )}
    </span>
  );
};

export default ReferenceBadge;
