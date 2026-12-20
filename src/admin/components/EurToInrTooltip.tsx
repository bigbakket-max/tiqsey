import React, { useState, useRef, useEffect, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Info, Calendar, TrendingUp, Wallet } from 'lucide-react';

// Global cache to avoid redundant API calls for the same date and currency
const rateCache: Record<string, number> = {};
const pendingRequests: Record<string, Promise<number>> = {};

interface EurToInrTooltipProps {
  amount: number;
  bookingDate: string; // Travel or creation date
  currency?: 'EUR' | 'USD' | string;
  children: React.ReactNode;
}

const TOOLTIP_WIDTH = 288;
const VIEWPORT_MARGIN = 12;
const GAP = 10;

export const EurToInrTooltip: React.FC<EurToInrTooltipProps> = ({ 
  amount, 
  bookingDate, 
  currency = 'EUR', 
  children 
}) => {
  const [show, setShow] = useState(false);
  const [rate, setRate] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: 'top' | 'bottom';
  } | null>(null);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const tooltipHeight = tooltipRef.current?.offsetHeight || 148;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;

    const placement: 'top' | 'bottom' =
      spaceAbove >= tooltipHeight + GAP || spaceAbove >= spaceBelow ? 'top' : 'bottom';

    const idealCenterX = rect.left + rect.width / 2;
    const minLeft = VIEWPORT_MARGIN;
    const maxLeft = Math.max(minLeft, vw - TOOLTIP_WIDTH - VIEWPORT_MARGIN);
    const left = Math.min(Math.max(idealCenterX - TOOLTIP_WIDTH / 2, minLeft), maxLeft);
    const arrowLeft = Math.min(Math.max(idealCenterX - left, 16), TOOLTIP_WIDTH - 16);

    const top =
      placement === 'top'
        ? Math.max(VIEWPORT_MARGIN, rect.top - tooltipHeight - GAP)
        : Math.min(vh - tooltipHeight - VIEWPORT_MARGIN, rect.bottom + GAP);

    setCoords({ top, left, arrowLeft, placement });
  }, []);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // Compute & keep position fresh when tooltip is open
  useLayoutEffect(() => {
    if (!show) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [show, loading, rate, updatePosition]);

  useEffect(() => {
    if (!show) return;
    const handleScrollOrResize = () => setShow(false);
    const handleOutsideClick = (e: MouseEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        setShow(false);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [show]);

  const date = new Date(bookingDate || Date.now());
  const formattedDate = !isNaN(date.getTime()) 
    ? date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
    : bookingDate || 'N/A';

  const fetchRate = async () => {
    if (rate !== null || loading) return;
    
    const apiDate = !isNaN(date.getTime()) ? date.toISOString().split('T')[0] : 'latest';
    const cacheKey = `${apiDate}-${currency.toUpperCase()}`;

    if (rateCache[cacheKey]) {
      setRate(rateCache[cacheKey]);
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      if (!pendingRequests[cacheKey]) {
        pendingRequests[cacheKey] = fetch(`https://api.frankfurter.dev/v1/${apiDate}?base=${currency.toUpperCase()}&symbols=INR`)
          .then(res => {
            if (!res.ok) throw new Error('Network response was not ok');
            return res.json();
          })
          .then(data => {
            if (data && data.rates && data.rates.INR) {
               return data.rates.INR;
            }
            throw new Error('Rate not found');
          });
      }

      const fetchedRate = await pendingRequests[cacheKey];
      rateCache[cacheKey] = fetchedRate;
      setRate(fetchedRate);
    } catch (err) {
      console.warn('Could not fetch live exchange rate from Frankfurter API, using market estimate fallback:', err);
      // Fallback conversion rate to prevent tooltip breaking
      const fallbackRate = currency.toUpperCase() === 'EUR' ? 90.5 : currency.toUpperCase() === 'USD' ? 83.8 : 90.0;
      setRate(fallbackRate);
      delete pendingRequests[cacheKey];
    } finally {
      setLoading(false);
    }
  };

  const handleMouseEnter = (e: React.MouseEvent) => {
    if (e.buttons > 0) return; // Don't show if mouse button is pressed (selecting text)
    if (show) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setShow(true);
      fetchRate();
    }, 300);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (e.buttons > 0) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setShow(false);
      return;
    }
    if (show) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setShow(true);
      fetchRate();
    }, 300);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setShow(false);
  };

  const handleMouseDown = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setShow(false);
  };

  const inrValue = rate !== null ? amount * rate : 0;
  
  const formattedInr = rate !== null
    ? `INR ${inrValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'INR ...';

  const tooltipNode =
    show && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              width: `${TOOLTIP_WIDTH}px`,
              zIndex: 99999,
              visibility: coords ? 'visible' : 'hidden',
            }}
            className="pointer-events-none select-none"
          >
            <div className="bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white text-[11px] rounded-2xl shadow-2xl border border-slate-700/60 overflow-hidden">
              <div className="px-3.5 py-2.5 bg-gradient-to-r from-slate-800 to-slate-900 border-b border-slate-700/60 flex items-center justify-between gap-2">
                <span className="font-extrabold text-slate-200 tracking-wide text-xs whitespace-nowrap">
                  Historical INR Conversion
                </span>
                <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-brand/20 text-brand whitespace-nowrap shrink-0">
                  {currency} → INR
                </span>
              </div>

              <div className="p-3 space-y-2 text-xs font-sans">
                <div className="flex items-center justify-between gap-3 text-slate-300">
                  <span className="flex items-center gap-1.5 text-slate-400 whitespace-nowrap shrink-0">
                    <Calendar className="w-3.5 h-3.5 text-brand shrink-0" />
                    Date:
                  </span>
                  <span className="font-bold font-mono whitespace-nowrap">{formattedDate}</span>
                </div>

                <div className="flex items-center justify-between gap-3 text-slate-300">
                  <span className="flex items-center gap-1.5 text-slate-400 whitespace-nowrap shrink-0">
                    <TrendingUp className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    Rate ({currency}/INR):
                  </span>
                  <span className="font-bold font-mono text-sky-400 whitespace-nowrap">
                    {loading ? 'Fetching...' : error ? 'Error' : rate !== null ? rate.toFixed(4) : 'N/A'}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-slate-400 font-semibold whitespace-nowrap shrink-0">
                    <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    INR Value:
                  </span>
                  <span className="font-black text-emerald-400 font-sans text-sm tracking-tight whitespace-nowrap tabular-nums">
                    {loading ? 'Calculating...' : error ? 'Error' : formattedInr}
                  </span>
                </div>
              </div>
            </div>

            {/* Arrow rendered outside overflow-hidden container */}
            {coords && (
              <span
                style={{ left: `${coords.arrowLeft}px` }}
                className={`absolute -translate-x-1/2 border-[6px] border-transparent block ${
                  coords.placement === 'top'
                    ? 'top-full border-t-slate-900 dark:border-t-slate-950'
                    : 'bottom-full border-b-slate-800 dark:border-b-slate-900'
                }`}
              />
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <span 
      ref={triggerRef}
      className="relative inline-flex items-center gap-1 group"
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onMouseDown={handleMouseDown}
      onCopy={() => setShow(false)}
      id={`inr-tooltip-${bookingDate}-${amount}`}
    >
      <span className="border-b border-dashed border-transparent md:group-hover:border-slate-400 transition-colors cursor-text md:cursor-help">
        {children}
      </span>
      <Info 
        className="w-3.5 h-3.5 text-slate-400 md:hidden cursor-pointer" 
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const willShow = !show;
          setShow(willShow);
          if (willShow) fetchRate();
        }}
      />
      {tooltipNode}
    </span>
  );
};
