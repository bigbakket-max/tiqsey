import React, { useRef, useState, useEffect } from 'react';
import { Clock, Navigation2, Star, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Attraction } from '../types';
import { useSettings } from '../contexts/SettingsContext';
import { buildBookingPortalUrl } from '../utils/appConfig';

interface RecentlyViewedProps {
  items: Attraction[];
  onSelect: (itemId: string) => void;
  onClear: () => void;
}

interface RecentlyViewedCardProps {
  item: Attraction;
  onSelect?: (id: string) => void;
  formatPrice: (amount: number, currency?: string) => string;
}

function RecentlyViewedCard({ item, formatPrice }: RecentlyViewedCardProps) {
  const { t } = useSettings();
  const [imgSrc, setImgSrc] = React.useState(item.imageUrl);
  const bookingPortalUrl = buildBookingPortalUrl(item);

  React.useEffect(() => {
    setImgSrc(item.imageUrl);
  }, [item.imageUrl]);

  const handleImageError = () => {
    const fallbacks: Record<string, string> = {
      Museum: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80&w=800',
      Adventure: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&q=80&w=800',
      Landmark: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=800',
      Nature: 'https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?auto=format&fit=crop&q=80&w=800',
      Show: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&q=80&w=800',
      "Shows & Events": 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&q=80&w=800',
      Food: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&q=80&w=800',
      Cruise: 'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&q=80&w=800',
      "Theme Parks": 'https://images.unsplash.com/photo-1582650625119-3a31f841807d?auto=format&fit=crop&q=80&w=800',
    };
    const key = item.category || '';
    setImgSrc(fallbacks[key] || 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=800');
  };

  return (
    <a
      href={bookingPortalUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${item.name} — ${t('secureBookingPortal', 'Secure Booking Portal')}`}
      className="group cursor-pointer shrink-0 snap-start w-[78vw] max-w-[290px] sm:max-w-none sm:w-[calc(50%-10px)] md:w-[calc(33.333%-16px)] lg:w-[calc(25%-18px)] bg-white dark:bg-slate-950 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-850/80 shadow-[0_8px_30px_-10px_rgba(0,0,0,0.04)] hover:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.08)] hover:-translate-y-1 transition-all duration-500 flex flex-col h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <div className="relative aspect-[1.4/1] overflow-hidden bg-slate-100 dark:bg-slate-900">
        <img 
          src={imgSrc} 
          alt={item.name}
          loading="lazy"
          decoding="async"
          onError={handleImageError}
          className="relative z-10 w-full h-full object-cover group-hover:scale-105 transition-transform duration-1000 ease-out"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-15 pointer-events-none" />

        <div className="hidden sm:block absolute bottom-2.5 left-2.5 z-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 translate-y-1 group-hover:translate-y-0 pointer-events-none">
          <div className="flex items-center gap-1 bg-black/80 text-white px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest shadow-md">
            View
          </div>
        </div>
      </div>
      
      <div className="p-3.5 flex flex-col flex-grow justify-between">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest whitespace-nowrap truncate max-w-[110px]">
              {item.category || 'Attraction'}
            </span>
            <div className="flex items-center gap-0.5 px-2 py-0.5 bg-[#FFF9EB] dark:bg-amber-950/20 border border-amber-100/50 dark:border-amber-900/30 rounded-full h-5 tabular-nums">
              <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500 shrink-0" />
              <span className="text-[10px] font-black text-amber-900 dark:text-amber-200 leading-none">{item.rating}</span>
            </div>
          </div>
          
          <h3 className="font-extrabold text-slate-900 dark:text-slate-100 text-xs sm:text-[13px] leading-snug group-hover:text-brand transition-colors line-clamp-2 min-h-[2rem] tracking-tight mb-3">
            {item.name}
          </h3>
        </div>
        
        <div className="flex items-center justify-between gap-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-850/60 mt-auto">
          <div className="flex items-center gap-1 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-350 transition-colors truncate">
            <Navigation2 className="w-2.5 h-2.5 fill-current shrink-0" />
            <span className="text-[9px] font-bold uppercase tracking-wider leading-none truncate max-w-[85px]">
              {item.city}
            </span>
          </div>
          
          <div className="text-right flex flex-col items-end shrink-0 select-none whitespace-nowrap tabular-nums">
            <span className="text-[8px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider leading-none mb-0.5">
              From
            </span>
            <span className="text-[11px] sm:text-xs font-black text-slate-950 dark:text-slate-200 leading-none">
              {formatPrice(item.price, item.currency)}
            </span>
          </div>
        </div>
      </div>
    </a>
  );
}

export default function RecentlyViewed({ items, onSelect, onClear }: RecentlyViewedProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeftScroll, setShowLeftScroll] = useState(false);
  const [showRightScroll, setShowRightScroll] = useState(true);
  const { formatPrice } = useSettings();

  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setShowLeftScroll(scrollLeft > 0);
      setShowRightScroll(scrollLeft < scrollWidth - clientWidth - 5);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [items.length]);

  const scrollLeft = () => {
    if (scrollRef.current) {
      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 300;
      scrollRef.current.scrollBy({ left: -(cardWidth + 24), behavior: 'smooth' });
    }
  };

  const scrollRight = () => {
    if (scrollRef.current) {
      const cardWidth = scrollRef.current.firstElementChild?.clientWidth || 300;
      scrollRef.current.scrollBy({ left: cardWidth + 24, behavior: 'smooth' });
    }
  };

  if (items.length === 0) return null;

  return (
    <section className="py-5 md:py-6 bg-transparent border-y border-slate-200/50 dark:border-slate-800/50 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-6 mb-5">
          <div className="flex items-center gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-gray-900 dark:text-white tracking-tighter leading-[1.1] mb-1">Recently viewed</h2>
              <div className="flex items-center flex-wrap gap-2 sm:gap-3">
                <span className="text-[10px] md:text-xs text-brand font-black tracking-wide leading-none">History</span>
                <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-slate-600"></span>
                <p className="text-[11px] md:text-xs text-gray-500 dark:text-slate-400 font-bold tracking-wide leading-none">Jump back into your favorites</p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <button 
              type="button"
              onClick={onClear}
              className="group relative flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-white hover:bg-rose-50/60 dark:bg-slate-900 dark:hover:bg-rose-950/20 border border-slate-200 dark:border-slate-800 hover:border-rose-200 dark:hover:border-rose-900/40 text-[11px] font-bold tracking-wider text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-all duration-300 shadow-sm cursor-pointer active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500 dark:text-slate-500 dark:group-hover:text-rose-400 transition-all duration-300" strokeWidth={2.2} />
              <span className="uppercase text-[10px] font-black tracking-widest leading-none">Clear history</span>
            </button>
          </div>
        </div>

        <div className="relative group/slider">
          {/* Left Floating Arrow (Desktop/Tablet) */}
          <button 
            type="button"
            onClick={scrollLeft}
            disabled={!showLeftScroll}
            className={`hidden md:flex absolute left-1.5 xl:-left-5 top-[40%] -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 items-center justify-center text-slate-800 dark:text-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.12)] active:scale-95 transition-all duration-300 select-none cursor-pointer ${
              !showLeftScroll ? 'opacity-0 pointer-events-none scale-90' : 'opacity-100 hover:scale-105'
            }`}
            aria-label="Previous"
          >
            <ChevronLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" strokeWidth={2.5} />
          </button>

          {/* Right Floating Arrow (Desktop/Tablet) */}
          <button 
            type="button"
            onClick={scrollRight}
            disabled={!showRightScroll}
            className={`hidden md:flex absolute right-1.5 xl:-right-5 top-[40%] -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 items-center justify-center text-slate-800 dark:text-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.12)] active:scale-95 transition-all duration-300 select-none cursor-pointer ${
              !showRightScroll ? 'opacity-0 pointer-events-none scale-90' : 'opacity-100 hover:scale-105'
            }`}
            aria-label="Next"
          >
            <ChevronRight className="w-5 h-5 text-slate-700 dark:text-slate-300" strokeWidth={2.5} />
          </button>

          <div 
            ref={scrollRef}
            onScroll={checkScroll}
            className="flex overflow-x-auto gap-4 md:gap-6 pb-4 sm:pb-6 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory no-scrollbar scroll-smooth"
          >
            {items.map((item) => (
              <RecentlyViewedCard
                key={item.id}
                item={item}
                onSelect={onSelect}
                formatPrice={formatPrice}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
