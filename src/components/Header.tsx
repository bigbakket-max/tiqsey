import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import {
  User,
  X,
  ChevronDown,
  Home,
  Flame,
  Ticket,
  Map,
  LogOut,
  Search,
  FerrisWheel,
  Heart,
  Compass,
  MapPin,
  Landmark,
  Gift,
  BookOpen,
  ShieldCheck,
  ChevronRight,
  Check,
  Globe,
  Coins,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useSettings } from "../contexts/SettingsContext";
import { useAuth } from "../contexts/AuthContext";
import { useWishlist } from "../contexts/WishlistContext";
import { Currency, Language } from "../types";
import SettingsModal from "./SettingsModal";
import SearchBar from "./SearchBar";
import { POPULAR_ATTRACTIONS } from "../data/mockData";
import {
  getCurrencyFlag,
  getCurrencyCountryCode,
} from "../utils/currencyFlags";

const POPULAR_REGIONS = [
  {
    name: "Africa",
    query: "Africa",
    image:
      "https://images.unsplash.com/photo-1547471080-7cc2caa01a7e?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "The Americas",
    query: "The Americas",
    image:
      "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Asia",
    query: "Asia",
    image:
      "https://images.unsplash.com/photo-1535139262971-c51845709a48?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Europe",
    query: "Europe",
    image:
      "https://images.unsplash.com/photo-1490642914619-7955a3fd483c?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Oceania",
    query: "Oceania",
    image:
      "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=120&h=120&q=80",
  },
];

const POPULAR_DESTINATIONS = [
  {
    name: "Tokyo",
    image:
      "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Osaka",
    image:
      "https://images.unsplash.com/photo-1542931287-023b922fa89b?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Paris",
    image:
      "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Rome",
    image:
      "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Istanbul",
    image:
      "https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "New York",
    image:
      "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "London",
    image:
      "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Barcelona",
    image:
      "https://images.unsplash.com/photo-1583422409516-2895a77efedd?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Amsterdam",
    image:
      "https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Lisbon",
    image:
      "https://images.unsplash.com/photo-1509840841025-9088ba78a826?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Dubai",
    image:
      "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Singapore",
    image:
      "https://images.unsplash.com/photo-1525596662741-e94ff9f26de1?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Sydney",
    image:
      "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Bangkok",
    image:
      "https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Zurich",
    image:
      "https://images.unsplash.com/photo-1515488764276-beab7607c1e6?auto=format&fit=crop&w=120&h=120&q=80",
  },
  {
    name: "Florence",
    image:
      "https://images.unsplash.com/photo-1504198453319-5ce911bafcde?auto=format&fit=crop&w=120&h=120&q=80",
  },
];

const SafeFlag = ({ src, alt, fallbackEmoji, className }: { src: string; alt: string; fallbackEmoji: string; className?: string }) => {
  const [error, setError] = useState(false);
  if (error) {
    return <span className="text-[13px] select-none leading-none shrink-0" role="img" aria-label={alt}>{fallbackEmoji}</span>;
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setError(true)}
      referrerPolicy="no-referrer"
      loading="lazy"
    />
  );
};

export default function Header({
  onExplore,
  onSearch,
  onNavigate,
  onWishlistOpen,
  onViewAttraction,
  activePage = "home",
  activeDestination = null,
}: {
  onExplore?: () => void;
  onSearch?: (q: string) => void;
  onNavigate?: (page: "home" | "attractions-and-museums" | "hot-deals" | "blog" | "sign-in" | "register" | "wishlist" | "my-bookings" | "profile" | "about" | "privacy-policy" | "cookie-policy" | "terms-and-conditions") => void;
  onWishlistOpen?: () => void;
  onViewAttraction?: (id: string) => void;
  activePage?: "home" | "attractions-and-museums" | "hot-deals" | "blog" | "sign-in" | "register" | "wishlist" | "my-bookings" | "profile" | "about" | "privacy-policy" | "cookie-policy" | "terms-and-conditions";
  activeDestination?: string | null;
}) {
  const { user, logout } = useAuth();
  const { wishlist } = useWishlist();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileDestinationsOpen, setMobileDestinationsOpen] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsDefaultTab, setSettingsDefaultTab] = useState<'language' | 'currency'>('language');
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [currDropdownOpen, setCurrDropdownOpen] = useState(false);
  const [langQuickQuery, setLangQuickQuery] = useState("");
  const [currQuickQuery, setCurrQuickQuery] = useState("");
  const langDropdownRef = useRef<HTMLDivElement>(null);
  const currDropdownRef = useRef<HTMLDivElement>(null);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const navContainerRef = useRef<HTMLElement>(null);
  const navItemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const hasActiveSliderMounted = useRef(false);
  const hasHoverPillMounted = useRef(false);
  const [activeSlider, setActiveSlider] = useState<{ left: number; width: number; visible: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    visible: false,
    animate: false,
  });
  const [hoverSlider, setHoverSlider] = useState<{ left: number; width: number; visible: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    visible: false,
    animate: false,
  });

  const {
    currency,
    currencies,
    detectedLocalCurrency,
    t,
    language,
    setCurrency,
    setLanguage,
    languages,
  } = useSettings();
  const isRtl = language.dir === "rtl";

  const quickFilteredLanguages = React.useMemo(() => {
    const q = langQuickQuery.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [languages, langQuickQuery]);

  const quickFilteredCurrencies = React.useMemo(() => {
    const q = currQuickQuery.trim().toLowerCase();
    if (q) {
      return currencies.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.symbol.toLowerCase().includes(q)
      );
    }
    const popularOrder = Array.from(
      new Set([
        detectedLocalCurrency.code,
        currency.code,
        "EUR",
        "USD",
        "GBP",
        "INR",
        "AED",
        "SGD",
        "JPY",
        "AUD",
      ])
    );
    const ordered = popularOrder
      .map((code) => currencies.find((c) => c.code === code))
      .filter((c): c is Currency => !!c);
    return ordered.length > 0 ? ordered : currencies.slice(0, 10);
  }, [currencies, currQuickQuery, detectedLocalCurrency.code, currency.code]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setLangDropdownOpen(false);
      }
      if (currDropdownRef.current && !currDropdownRef.current.contains(e.target as Node)) {
        setCurrDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLangDropdownOpen(false);
        setCurrDropdownOpen(false);
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const [scrolled, setScrolled] = useState(false);
  const pageName = activePage as
    | "home"
    | "attractions-and-museums"
    | "hot-deals"
    | "blog";

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const isNowScrolled = window.scrollY > 150;
          setScrolled(isNowScrolled);
          if (!isNowScrolled) {
            setMobileSearchExpanded(false);
          }
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [mobileMenuOpen]);

  const navItems = [
    {
      name: "Home",
      label: t("navHome") || "Explore",
      active: pageName === "home" && !activeDestination,
      type: undefined as string | undefined,
    },
    {
      name: "Hot Deals",
      label: `${t("navHotDeals", "Hot Deals")} 🔥`,
      active: (pageName as string) === "hot-deals",
      type: undefined as string | undefined,
    },
    {
      name: "Attractions & Museums",
      label: t("navThingsToDo", "Things to do"),
      active: (pageName as string) === "attractions-and-museums",
      type: undefined as string | undefined,
    },
    {
      name: "About Us",
      label: t("navAboutUs", "About Us"),
      active: (pageName as string) === "about",
      type: undefined as string | undefined,
    },
  ];

  const activeNavIdx = navItems.findIndex((item) => item.active);

  const updateActiveSlider = useCallback((shouldAnimate: boolean) => {
    const container = navContainerRef.current;
    const activeEl = activeNavIdx >= 0 ? navItemRefs.current[activeNavIdx] : null;
    if (!container || !activeEl) {
      setActiveSlider((prev) => (prev.visible ? { ...prev, visible: false, animate: shouldAnimate } : prev));
      return;
    }

    const navRect = container.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    const rawLeft = itemRect.left - navRect.left;
    const rawWidth = itemRect.width;
    const inset = Math.min(12, Math.floor(rawWidth * 0.16));
    const left = Math.round(rawLeft + inset);
    const width = Math.max(20, Math.round(rawWidth - inset * 2));

    setActiveSlider({
      left,
      width,
      visible: true,
      animate: shouldAnimate && hasActiveSliderMounted.current,
    });
    hasActiveSliderMounted.current = true;
  }, [activeNavIdx]);

  useLayoutEffect(() => {
    updateActiveSlider(true);
  }, [updateActiveSlider, language]);

  useEffect(() => {
    const handleResize = () => updateActiveSlider(false);
    window.addEventListener("resize", handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && navContainerRef.current) {
      observer = new ResizeObserver(() => updateActiveSlider(false));
      observer.observe(navContainerRef.current);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => updateActiveSlider(false)).catch(() => {});
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [updateActiveSlider]);

  useLayoutEffect(() => {
    const container = navContainerRef.current;
    if (hoveredIdx === null || !container) {
      hasHoverPillMounted.current = false;
      setHoverSlider((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const hoverEl = navItemRefs.current[hoveredIdx];
    if (!hoverEl) return;

    const navRect = container.getBoundingClientRect();
    const itemRect = hoverEl.getBoundingClientRect();
    const shouldAnimatePosition = hasHoverPillMounted.current;
    hasHoverPillMounted.current = true;
    setHoverSlider({
      left: Math.round(itemRect.left - navRect.left + 2),
      width: Math.max(0, Math.round(itemRect.width - 4)),
      visible: true,
      animate: shouldAnimatePosition,
    });
  }, [hoveredIdx, language]);

  const headerActive = true;

  return (
    <>
      <header
        className={`sticky top-0 left-0 right-0 z-50 flex flex-col transition-all duration-300 ${!scrolled && pageName === "home" && !activeDestination ? "bg-[#f0f4f8] dark:bg-slate-950 shadow-none" : "bg-white dark:bg-slate-900 shadow-sm"}`}
      >
        <div
          className={`h-[56px] sm:h-[68px] relative z-50 backdrop-blur-md transition-colors ${!scrolled && pageName === "home" && !activeDestination ? "bg-[#f0f4f8]/95 dark:bg-slate-950/95 border-b border-gray-200/60 dark:border-slate-800/50 md:border-b-transparent" : "bg-white/95 dark:bg-slate-900/95 border-b border-gray-100/80 dark:border-slate-850/80"}`}
        >
          <div className="max-w-[1440px] mx-auto px-2.5 sm:px-4 lg:px-5 xl:px-6 h-full flex items-center justify-between gap-1.5 sm:gap-2 lg:gap-2.5 xl:gap-5">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0 mr-0.5 sm:mr-2 xl:mr-4">
              <div
                className="flex items-center cursor-pointer shrink-0 transition-all duration-300 hover:opacity-90 active:scale-95 select-none"
                onClick={() => {
                  if (onExplore) onExplore();
                  window.scrollTo(0, 0);
                }}
              >
                <span className="font-black tracking-tight text-[20px] min-[375px]:text-[22px] sm:text-[25px] text-brand dark:text-brand transition-colors leading-none">
                  Tiqsey<span className="text-brand">.</span>
                </span>
              </div>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden lg:flex items-center h-full shrink-0">
              <nav
                ref={navContainerRef}
                className="flex items-center h-full relative isolate select-none gap-0.5 xl:gap-1.5 2xl:gap-2.5"
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* Smooth GPU-composited hover background pill */}
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${hoverSlider.left}px, 0, 0)`,
                    width: `${hoverSlider.width}px`,
                    opacity: hoverSlider.visible ? 1 : 0,
                    transition: hoverSlider.animate
                      ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1), width 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease"
                      : "opacity 150ms ease",
                  }}
                  className="pointer-events-none absolute top-2.5 bottom-2.5 left-0 rounded-full bg-slate-200/65 dark:bg-slate-800/80 z-0 will-change-transform"
                />

                {/* Smooth GPU-composited active crimson slider bar */}
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${activeSlider.left}px, 0, 0)`,
                    width: `${activeSlider.width}px`,
                    opacity: activeSlider.visible ? 1 : 0,
                    transition: activeSlider.animate
                      ? "transform 300ms cubic-bezier(0.22, 1, 0.36, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease"
                      : "opacity 180ms ease",
                  }}
                  className="pointer-events-none absolute bottom-[3px] left-0 h-[3px] bg-brand dark:bg-brand rounded-full shadow-[0_1px_6px_rgba(227,0,15,0.28)] z-20 will-change-transform"
                />

                {navItems.map((item, idx) => (
                  <div
                    key={item.name}
                    className="group relative z-10 h-full flex items-center"
                  >
                    <a
                      ref={(el) => {
                        navItemRefs.current[idx] = el;
                      }}
                      href="#"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={() => setHoveredIdx(null)}
                      onClick={(e) => {
                        e.preventDefault();
                        if (item.name === "Home") {
                          if (onExplore) onExplore();
                          if (onNavigate) onNavigate("home");
                        } else if (item.name === "Attractions & Museums") {
                          if (onNavigate) onNavigate("attractions-and-museums");
                        } else if (item.name === "Hot Deals") {
                          if (onNavigate) onNavigate("hot-deals");
                        } else if (item.name === "Blog") {
                          if (onNavigate) onNavigate("blog");
                        } else if (item.name === "About Us") {
                          if (onNavigate) onNavigate("about");
                        }
                      }}
                      className={`px-2.5 xl:px-3.5 text-[13px] xl:text-[14.5px] font-bold tracking-tight whitespace-nowrap transition-colors duration-150 flex items-center gap-1.5 h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                        item.active
                          ? "text-slate-950 dark:text-white"
                          : "text-slate-700 dark:text-slate-300 hover:text-brand dark:hover:text-brand"
                      }`}
                    >
                      <span>{item.label}</span>
                    </a>

                    {item.type === "region" && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-0 pt-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                        <div className="bg-white dark:bg-slate-900 shadow-2xl border border-slate-100 dark:border-slate-800 rounded-2xl p-6 w-[860px] max-w-[calc(100vw-32px)] transform origin-top scale-95 group-hover:scale-100 transition-all duration-200 grid grid-cols-3 gap-4">
                          {POPULAR_REGIONS.map((region, rIdx) => (
                            <a
                              key={rIdx}
                              href="#"
                              onClick={(e) => {
                                e.preventDefault();
                                if (onSearch) onSearch(region.query);
                              }}
                              className="flex items-center gap-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 p-2.5 rounded-xl transition-all group/subitem"
                            >
                              <div className="w-20 h-14 rounded-lg overflow-hidden shrink-0 border border-slate-100 dark:border-slate-800 shadow-sm bg-slate-100 dark:bg-slate-850">
                                <img
                                  src={region.image}
                                  alt={region.name}
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover/subitem:scale-110"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div className="flex flex-col text-start">
                                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                                  {t("thingsToDoIn", "Things to do in")}
                                </span>
                                <span className="text-[15px] font-bold text-slate-800 dark:text-slate-100 tracking-tight transition-colors group-hover/subitem:text-brand leading-normal">
                                  {region.name}
                                </span>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {item.type === "destination" && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-0 pt-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                        <div className="bg-white dark:bg-slate-900 shadow-2xl border border-slate-100 dark:border-slate-800 rounded-2xl p-6 w-[860px] max-w-[calc(100vw-32px)] transform origin-top scale-95 group-hover:scale-100 transition-all duration-200 grid grid-cols-4 gap-4">
                          {POPULAR_DESTINATIONS.map((dest, dIdx) => (
                            <a
                              key={dIdx}
                              href="#"
                              onClick={(e) => {
                                e.preventDefault();
                                if (onSearch) onSearch(dest.name);
                              }}
                              className="flex items-center gap-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 p-2 rounded-xl transition-all group/subitem"
                            >
                              <div className="w-16 h-11 rounded-lg overflow-hidden shrink-0 border border-slate-100 dark:border-slate-800 shadow-sm bg-slate-100 dark:bg-slate-850">
                                <img
                                  src={dest.image}
                                  alt={dest.name}
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover/subitem:scale-110"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div className="flex flex-col text-start">
                                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                                  {t("thingsToDoIn", "Things to do in")}
                                </span>
                                <span className="text-[15px] font-bold text-slate-800 dark:text-slate-100 tracking-tight transition-colors group-hover/subitem:text-brand leading-normal">
                                  {dest.name}
                                </span>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </nav>
            </div>

            {/* Desktop Actions */}
            <div className="hidden lg:flex items-center justify-end gap-1.5 xl:gap-2.5 shrink-0">
              {/* Desktop Search Bar */}
              <div className="w-[170px] xl:w-[250px] 2xl:w-[310px] relative hidden lg:block transition-all duration-300">
                <SearchBar
                  isCompact={true}
                  onSearch={(query) => {
                    if (onSearch) onSearch(query);
                  }}
                  onSelectAttraction={onViewAttraction}
                  placeholder={t("searchHeaderPlaceholder", "Search attractions, cities or activities...")}
                  className="w-full"
                />
              </div>

              {/* Desktop Wishlist / Favourite Button */}
              <motion.button
                onClick={onWishlistOpen}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.95 }}
                className="relative flex items-center gap-1.5 px-2.5 xl:px-3 py-2 rounded-full bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200/60 dark:border-slate-800 transition-all select-none cursor-pointer shrink-0"
                title={t("navFavorites", "My Favourite")}
                aria-label={t("navFavorites", "My Favourite")}
              >
                <div className="relative flex items-center justify-center">
                  <Heart
                    className={`w-4 h-4 transition-all duration-300 ${wishlist.length > 0 ? "text-brand fill-brand scale-110" : "text-slate-700 dark:text-slate-200"}`}
                    strokeWidth={2}
                  />
                  <AnimatePresence>
                    {wishlist.length > 0 && (
                      <motion.span
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        key="wishlist-badge"
                        className="absolute -top-1.5 -end-2 bg-brand text-white text-[9px] font-black w-3.5 h-3.5 rounded-full flex items-center justify-center border border-white dark:border-slate-900 select-none shadow-xs"
                      >
                        {wishlist.length}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <span className="hidden xl:inline font-semibold text-slate-700 dark:text-slate-200 text-xs whitespace-nowrap">
                  {t("navFavorites", "My Favourite")}
                </span>
              </motion.button>

              {/* Language Trigger & Searchable Quick Dropdown */}
              <div className="relative" ref={langDropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !langDropdownOpen;
                    setLangDropdownOpen(next);
                    if (next) setLangQuickQuery("");
                    setCurrDropdownOpen(false);
                  }}
                  className={`flex items-center gap-1.5 xl:gap-2 px-2.5 xl:px-3 py-2 rounded-full bg-white dark:bg-slate-900 border transition-all active:scale-95 select-none cursor-pointer shrink-0 font-sans ${
                    langDropdownOpen
                      ? "border-[#e3000f] ring-2 ring-[#e3000f]/15"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                  title={`${language.nativeName} (${language.code.toUpperCase()})`}
                  id="header-language-button"
                  aria-expanded={langDropdownOpen}
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-3.5 select-none shrink-0 border border-slate-150 dark:border-slate-850 rounded-[2px] overflow-hidden flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                      <SafeFlag
                        src={`https://flagcdn.com/w40/${language.countryCode}.png`}
                        alt={language.name}
                        fallbackEmoji={language.flag}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-tight">
                      {language.code}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                      langDropdownOpen ? "rotate-180 text-[#e3000f]" : ""
                    }`}
                    strokeWidth={2}
                  />
                </button>

                {/* Quick Language Dropdown Flyout */}
                <AnimatePresence>
                  {langDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="absolute end-0 mt-2 w-72 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-800 p-2 z-50 font-sans"
                    >
                      <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800/80 mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {t("language", "Language")}
                        </span>
                        <span className="text-[10px] text-slate-400">{t("quickSwitch", "Quick switch")}</span>
                      </div>
                      <div className="relative mb-1.5 px-0.5">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={langQuickQuery}
                          onChange={(e) => setLangQuickQuery(e.target.value)}
                          placeholder={t("searchLanguagesPlaceholder", "Search languages...")}
                          className="w-full ps-8 pe-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#e3000f]"
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto space-y-0.5">
                        {quickFilteredLanguages.length > 0 ? (
                          quickFilteredLanguages.map((l) => {
                            const isSelected = l.code === language.code;
                            return (
                              <button
                                type="button"
                                key={`quick-lang-${l.code}`}
                                onClick={() => {
                                  setLanguage(l);
                                  setLangDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-start ${
                                  isSelected
                                    ? "bg-red-50 dark:bg-red-950/40 text-[#e3000f] font-bold"
                                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="text-base select-none shrink-0" role="img" aria-label={l.name}>
                                    {l.flag}
                                  </span>
                                  <div className="truncate">
                                    <span className="block truncate">{l.nativeName}</span>
                                    {l.nativeName !== l.name && (
                                      <span className="text-[10px] text-slate-400 font-normal block truncate">
                                        {l.name}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-[#e3000f] shrink-0 ms-1.5" strokeWidth={2.5} />
                                )}
                              </button>
                            );
                          })
                        ) : (
                          <div className="py-6 text-center text-xs text-slate-400">
                            {t("noLanguagesFound", "No languages found")}
                          </div>
                        )}
                      </div>
                      <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsDefaultTab("language");
                            setSettingsModalOpen(true);
                            setLangDropdownOpen(false);
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-center transition-colors cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5 text-[#e3000f]" />
                          <span>
                            {t("allLanguagesCount", "All {count} Languages...").replace(
                              "{count}",
                              String(languages.length)
                            )}
                          </span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Currency Trigger & Searchable Quick Dropdown */}
              <div className="relative" ref={currDropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !currDropdownOpen;
                    setCurrDropdownOpen(next);
                    if (next) setCurrQuickQuery("");
                    setLangDropdownOpen(false);
                  }}
                  className={`flex items-center gap-1.5 xl:gap-2 px-2.5 xl:px-3 py-2 rounded-full bg-white dark:bg-slate-900 border transition-all active:scale-95 select-none cursor-pointer shrink-0 font-sans ${
                    currDropdownOpen
                      ? "border-[#e3000f] ring-2 ring-[#e3000f]/15"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                  title={`${currency.code.toUpperCase()} (${currency.symbol})`}
                  id="header-currency-button"
                  aria-expanded={currDropdownOpen}
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-3.5 select-none shrink-0 border border-slate-150 dark:border-slate-850 rounded-[2px] overflow-hidden flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                      <SafeFlag
                        src={`https://flagcdn.com/w40/${getCurrencyCountryCode(currency.code)}.png`}
                        alt={`${currency.code} flag`}
                        fallbackEmoji={getCurrencyFlag(currency.code)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200 tracking-tight pe-0.5">
                      {currency.code}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                      currDropdownOpen ? "rotate-180 text-[#e3000f]" : ""
                    }`}
                    strokeWidth={2}
                  />
                </button>

                {/* Quick Currency Dropdown Flyout */}
                <AnimatePresence>
                  {currDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="absolute end-0 mt-2 w-72 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-800 p-2 z-50 font-sans"
                    >
                      <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800/80 mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {t("currency", "Currency")}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {currQuickQuery.trim()
                            ? `${quickFilteredCurrencies.length}`
                            : t("popularLabel", "Popular")}
                        </span>
                      </div>
                      <div className="relative mb-1.5 px-0.5">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={currQuickQuery}
                          onChange={(e) => setCurrQuickQuery(e.target.value)}
                          placeholder={t("searchCurrenciesPlaceholder", "Search currencies...")}
                          className="w-full ps-8 pe-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#e3000f]"
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto space-y-0.5">
                        {quickFilteredCurrencies.length > 0 ? (
                          quickFilteredCurrencies.map((c) => {
                            const isSelected = c.code === currency.code;
                            const flag = getCurrencyFlag(c.code);
                            const hasRate = c.code === "EUR" || (c.hasLiveRate && c.rate > 0);
                            return (
                              <button
                                type="button"
                                key={`quick-curr-${c.code}`}
                                onClick={() => {
                                  setCurrency(c);
                                  setCurrDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-start ${
                                  isSelected
                                    ? "bg-red-50 dark:bg-red-950/40 text-[#e3000f] font-bold"
                                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <span className="text-base select-none shrink-0" role="img" aria-label={c.code}>
                                    {flag}
                                  </span>
                                  <div className="truncate">
                                    <span className="font-bold text-slate-900 dark:text-white me-1.5">
                                      {c.code}
                                    </span>
                                    <span className="text-slate-500 dark:text-slate-400" dir="ltr">
                                      ({c.symbol})
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-normal block truncate">
                                      {c.name}
                                    </span>
                                  </div>
                                </div>
                                {isSelected ? (
                                  <Check className="w-4 h-4 text-[#e3000f] shrink-0 ms-1.5" strokeWidth={2.5} />
                                ) : (
                                  <span className="text-[10px] text-slate-400 font-mono tabular-nums shrink-0 ms-1.5" dir="ltr">
                                    {hasRate
                                      ? `1€=${c.rate >= 100 ? c.rate.toFixed(0) : c.rate.toFixed(2)}`
                                      : "—"}
                                  </span>
                                )}
                              </button>
                            );
                          })
                        ) : (
                          <div className="py-6 text-center text-xs text-slate-400">
                            {t("noCurrenciesFound", "No currencies found")}
                          </div>
                        )}
                      </div>
                      <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsDefaultTab("currency");
                            setSettingsModalOpen(true);
                            setCurrDropdownOpen(false);
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-center transition-colors cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5 text-[#e3000f]" />
                          <span>
                            {t("allCurrenciesCount", "All {count} Currencies...").replace(
                              "{count}",
                              String(currencies.length)
                            )}
                          </span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-full border-2 border-brand p-[1px] bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                      <img 
                        src={user.avatarUrl} 
                        alt={user.name} 
                        className="w-full h-full rounded-full object-cover" 
                      />
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  </button>
                  <AnimatePresence>
                    {userDropdownOpen && (
                      <>
                        <div className="fixed inset-0 z-[55]" onClick={() => setUserDropdownOpen(false)} />
                        <motion.div
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          transition={{ duration: 0.15 }}
                          className="absolute top-full mt-3 end-0 w-64 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-xl p-3 z-[60]"
                        >
                          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-2 text-start">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user.name}</p>
                            <p className="text-xs text-slate-500 truncate">{user.email}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setUserDropdownOpen(false);
                              if (onNavigate) onNavigate("profile");
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm transition-colors text-start mb-1 cursor-pointer"
                          >
                            <User className="w-4 h-4 text-brand" />
                            {t("navProfile", "My Profile")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setUserDropdownOpen(false);
                              if (onNavigate) onNavigate("my-bookings");
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm transition-colors text-start mb-1 cursor-pointer"
                          >
                            <Ticket className="w-4 h-4 text-brand" />
                            {t("navMyBookings", "My Bookings")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              logout();
                              setUserDropdownOpen(false);
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 font-bold text-sm transition-colors text-start cursor-pointer"
                          >
                            <LogOut className="w-4 h-4" />
                            {t("navLogout", "Sign out")}
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigate) onNavigate("sign-in");
                  }}
                  className="px-3.5 xl:px-5 py-2 text-[13px] xl:text-[14px] font-bold text-white bg-brand hover:bg-brand-dark rounded-full transition-all duration-200 shadow-xs active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {t("navSignIn", "Sign in")}
                </button>
              )}
            </div>

            {/* Mobile Menu Toggle & Wishlist button */}
            <div className="flex lg:hidden items-center gap-0.5 sm:gap-1">
              {/* Quick Search Toggle when scrolled past top on mobile */}
              {scrolled && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={() => setMobileSearchExpanded((prev) => !prev)}
                  className={`min-w-[40px] min-h-[40px] w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                    mobileSearchExpanded
                      ? "bg-brand/10 text-brand"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title="Search"
                  aria-label="Toggle search bar"
                  aria-expanded={mobileSearchExpanded}
                >
                  {mobileSearchExpanded ? (
                    <X className="w-4.5 h-4.5" strokeWidth={2.25} />
                  ) : (
                    <Search className="w-4.5 h-4.5" strokeWidth={2.25} />
                  )}
                </motion.button>
              )}

              {/* Compact Settings Trigger */}
              <button
                onClick={() => setSettingsModalOpen(true)}
                className="flex items-center gap-1 min-h-[40px] h-9 px-2 min-[375px]:px-2.5 rounded-full text-slate-700 dark:text-slate-300 hover:bg-slate-100/60 dark:hover:bg-slate-850/60 border border-slate-200/60 dark:border-slate-800 transition-all active:scale-95 select-none cursor-pointer shrink-0 bg-white/80 dark:bg-slate-900/80 shadow-2xs"
                title={`${language.code.toUpperCase()} / ${currency.code.toUpperCase()}`}
              >
                <div className="w-4 h-3 select-none shrink-0 border border-slate-100 dark:border-slate-800 rounded-[2px] overflow-hidden bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
                  <SafeFlag
                    src={`https://flagcdn.com/w40/${language.countryCode}.png`}
                    alt={language.name}
                    fallbackEmoji={language.flag}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-[11px] font-bold uppercase">{language.code}</span>
                <span className="text-slate-300 dark:text-slate-700 text-[10px]">•</span>
                <div className="hidden min-[360px]:flex w-4 h-3 select-none shrink-0 border border-slate-100 dark:border-slate-800 rounded-[2px] overflow-hidden bg-slate-100 dark:bg-slate-900 items-center justify-center">
                  <SafeFlag
                    src={`https://flagcdn.com/w40/${getCurrencyCountryCode(currency.code)}.png`}
                    alt={`${currency.code} flag`}
                    fallbackEmoji={getCurrencyFlag(currency.code)}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-[11px] font-bold uppercase">{currency.code}</span>
              </button>

              <motion.button
                onClick={onWishlistOpen}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="relative min-w-[44px] min-h-[44px] p-2 rounded-full text-slate-700 dark:text-slate-300 hover:text-brand dark:hover:text-brand hover:bg-brand/[0.06] dark:hover:bg-brand/[0.08] transition-all cursor-pointer flex items-center justify-center shrink-0"
                title="Wishlist"
                aria-label="Wishlist"
              >
                <Heart
                  className={`w-5 h-5 transition-all duration-300 ${wishlist.length > 0 ? "text-brand fill-brand scale-105" : "text-current"}`}
                  strokeWidth={wishlist.length > 0 ? 2 : 2.25}
                />
                <AnimatePresence>
                  {wishlist.length > 0 && (
                    <motion.span
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      key="wishlist-badge-mobile"
                      className="absolute top-1.5 right-1.5 bg-brand text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-white dark:border-slate-900 select-none shadow-sm"
                    >
                      {wishlist.length}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>

              <motion.button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:text-brand dark:hover:text-brand hover:border-brand/35 hover:bg-brand/[0.06] dark:hover:bg-brand/[0.12] shadow-2xs transition-all cursor-pointer flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                title="Open navigation menu"
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-5 h-5"
                  aria-hidden="true"
                >
                  <line x1="4.5" y1="7" x2="19.5" y2="7" />
                  <line x1="4.5" y1="12" x2="19.5" y2="12" />
                  <line x1="4.5" y1="17" x2="19.5" y2="17" />
                </svg>
              </motion.button>
            </div>
          </div>
        </div>

        {/* Mobile Search Bar (visible at page top or when expanded while scrolled) */}
        {(!scrolled || mobileSearchExpanded) && (
          <div className="lg:hidden px-3 sm:px-4 pb-2.5 pt-1 border-b border-slate-100/80 dark:border-slate-800/80">
            <SearchBar
              isCompact={true}
              onSearch={(query) => {
                setMobileSearchExpanded(false);
                if (onSearch) onSearch(query);
              }}
              onSelectAttraction={(id) => {
                setMobileSearchExpanded(false);
                if (onViewAttraction) onViewAttraction(id);
              }}
              placeholder={t("searchHeaderPlaceholder", "Search attractions, cities or activities...")}
            />
          </div>
        )}

        {/* Universal Menu Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[60] bg-[#1A2B48]/40 dark:bg-black/60 backdrop-blur-sm"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.div
                initial={{ x: isRtl ? "100%" : "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: isRtl ? "100%" : "-100%" }}
                transition={{ type: "spring", bounce: 0, duration: 0.4 }}
                className={`fixed top-0 bottom-0 ${isRtl ? "right-0" : "left-0"} w-[85vw] max-w-[360px] bg-white dark:bg-slate-950 z-[70] shadow-2xl flex flex-col overflow-y-auto pb-safe`}
              >
                <div className="flex items-center justify-between p-5 sm:p-6 border-b border-gray-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-black tracking-tight text-2xl sm:text-3xl text-brand dark:text-brand select-none">
                      Tiqsey<span className="text-brand">.</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label={t("close", "Close")}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-gray-50 dark:bg-slate-900 text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex flex-col p-6 gap-6 flex-1">
                    {user ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900 rounded-xl mb-2">
                          <div className="w-10 h-10 rounded-full border-2 border-brand p-[1px] bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                            <img 
                              src={user.avatarUrl} 
                              alt={user.name} 
                              className="w-full h-full rounded-full object-cover" 
                            />
                          </div>
                          <div className="flex flex-col flex-1 overflow-hidden text-start">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{user.name}</span>
                            <span className="text-xs text-slate-500 truncate">{user.email}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            if (onNavigate) onNavigate("profile");
                          }}
                          className="flex items-center gap-3 text-lg font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 py-3 px-4 rounded-xl transition-colors text-start"
                        >
                          <User className="w-5 h-5 text-brand" />
                          <span>{t("navProfile", "My Profile")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            if (onNavigate) onNavigate("my-bookings");
                          }}
                          className="flex items-center gap-3 text-base font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 py-3 px-4 rounded-xl transition-colors text-start min-h-[44px]"
                        >
                          <Ticket className="w-5 h-5 text-brand" />
                          <span>{t("navMyBookings", "My Bookings")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            logout();
                            setMobileMenuOpen(false);
                          }}
                          className="flex items-center gap-3 text-base font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 py-3 px-4 rounded-xl transition-colors text-start min-h-[44px]"
                        >
                          <LogOut className="w-5 h-5" />
                          <span>{t("navLogout", "Sign out")}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3 mb-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            if (onNavigate) onNavigate("sign-in");
                          }}
                          className="w-full min-h-[46px] flex items-center justify-center gap-3 text-base font-bold text-white bg-brand hover:bg-brand-dark py-3 px-4 rounded-xl transition-colors shadow-sm"
                        >
                          {t("navSignIn", "Sign in")}
                        </button>
                      </div>
                    )}

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#1A2B48] dark:text-slate-400 px-1 mb-1">
                      {t("explore")}
                    </span>
                    {[
                      {
                        name: "Home",
                        label: t("navHome", "Home"),
                        active: pageName === "home" && !activeDestination,
                        icon: Home,
                      },
                      {
                        name: "Hot Deals",
                        label: `${t("navHotDeals", "Hot Deals")} 🔥`,
                        active: (pageName as string) === "hot-deals",
                        icon: Flame,
                      },
                      {
                        name: "Attractions & Museums",
                        label: t("navThingsToDo", "Things to do"),
                        active:
                          (pageName as string) === "attractions-and-museums",
                        icon: FerrisWheel,
                      },
                      {
                        name: "Blog",
                        label: t("navTravelBlog", "Travel Blog"),
                        active: (pageName as string) === "blog",
                        icon: BookOpen,
                      },
                      {
                        name: "About Us",
                        label: t("navAboutUs", "About Us"),
                        active: (pageName as string) === "about",
                        icon: ShieldCheck,
                      },
                    ].map((item) => (
                      <button
                        type="button"
                        key={item.name}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          if (item.name === "Home") {
                            if (onExplore) onExplore();
                            if (onNavigate) onNavigate("home");
                          } else if (item.name === "Attractions & Museums") {
                            if (onNavigate)
                              onNavigate("attractions-and-museums");
                          } else if (item.name === "Hot Deals") {
                            if (onNavigate) onNavigate("hot-deals");
                          } else if (item.name === "Blog") {
                            if (onNavigate) onNavigate("blog");
                          } else if (item.name === "About Us") {
                            if (onNavigate) onNavigate("about");
                          }
                        }}
                        className={`flex items-center justify-between text-start gap-3 text-base font-bold py-3 px-4 rounded-xl transition-colors min-h-[44px] ${
                          item.active
                            ? "bg-brand/5 text-brand dark:bg-brand/10"
                            : "text-gray-900 hover:bg-gray-50 dark:text-slate-100 dark:hover:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {item.icon && (
                            <item.icon className="w-5 h-5 text-current" />
                          )}
                          <span>{item.label}</span>
                        </div>
                      </button>
                    ))}
                    {/* Browse Destinations Collapsible */}
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => setMobileDestinationsOpen(!mobileDestinationsOpen)}
                        className={`flex items-center justify-between text-start gap-3 text-lg font-bold py-3 px-4 rounded-xl transition-colors text-gray-900 hover:bg-gray-50 dark:text-slate-100 dark:hover:bg-slate-900`}
                      >
                        <div className="flex items-center gap-3">
                          <Compass className="w-5 h-5 text-current" />
                          <span>{t("allDestinations", "All Destinations")}</span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${mobileDestinationsOpen ? "rotate-180" : ""}`}
                        />
                      </button>
                      <AnimatePresence>
                        {mobileDestinationsOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden ps-4 pe-2 flex flex-col gap-4 mt-1.5"
                          >
                            {/* Regions Section */}
                            <div className="flex flex-col">
                              <span className="text-[10px] font-black uppercase tracking-widest text-[#1A2B48] dark:text-slate-400 px-2 mb-2">
                                {t("navRegions")}
                              </span>
                              <div className="flex flex-col gap-1">
                                {POPULAR_REGIONS.map((region, idx) => (
                                  <button
                                    type="button"
                                    key={idx}
                                    onClick={() => {
                                      setMobileMenuOpen(false);
                                      if (onSearch) onSearch(region.query);
                                    }}
                                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900/50 text-start w-full transition-all cursor-pointer"
                                  >
                                    <img
                                      src={region.image}
                                      alt={region.name}
                                      className="w-9 h-9 rounded-full object-cover border border-slate-100 dark:border-slate-800"
                                      referrerPolicy="no-referrer"
                                    />
                                    <div className="flex flex-col">
                                      <span className="text-[9px] text-slate-400 uppercase font-medium">
                                        Explore region
                                      </span>
                                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                        {region.name}
                                      </span>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Cities Section */}
                            <div className="flex flex-col border-t border-slate-100 dark:border-slate-800/60 pt-4">
                              <span className="text-[10px] font-black uppercase tracking-widest text-[#1A2B48] dark:text-slate-400 px-2 mb-2">
                                {t("navCities")}
                              </span>
                              <div className="flex flex-col gap-1 max-h-[260px] overflow-y-auto scrollbar-thin pr-1">
                                {POPULAR_DESTINATIONS.map((dest, idx) => (
                                  <button
                                    key={idx}
                                    onClick={() => {
                                      setMobileMenuOpen(false);
                                      if (onSearch) onSearch(dest.name);
                                    }}
                                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900/50 text-left w-full transition-all cursor-pointer"
                                  >
                                    <img
                                      src={dest.image}
                                      alt={dest.name}
                                      className="w-9 h-9 rounded-full object-cover border border-slate-100 dark:border-slate-800"
                                      referrerPolicy="no-referrer"
                                    />
                                    <div className="flex flex-col">
                                      <span className="text-[9px] text-slate-400 uppercase font-medium">
                                        Explore city
                                      </span>
                                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                        {dest.name}
                                      </span>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>


                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#1A2B48] dark:text-slate-400 px-1 mb-1">
                      {t('language', 'Language')} & {t('currency', 'Currency')}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          setSettingsDefaultTab('language');
                          setSettingsModalOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="flex items-center justify-between text-base font-semibold text-gray-900 hover:bg-gray-50 dark:hover:bg-slate-900 dark:text-slate-100 py-3 px-3 rounded-xl transition-colors border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-3.5 select-none shrink-0 border border-slate-200 dark:border-slate-800 rounded overflow-hidden bg-slate-100 dark:bg-slate-900 shadow-2xs flex items-center justify-center">
                            <SafeFlag
                              src={`https://flagcdn.com/w40/${language.countryCode}.png`}
                              alt={language.name}
                              fallbackEmoji={language.flag}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-sm font-bold uppercase">{language.code}</span>
                        </div>
                        <ChevronDown className="w-4 h-4 text-slate-400" strokeWidth={2.5} />
                      </button>

                      <button
                        onClick={() => {
                          setSettingsDefaultTab('currency');
                          setSettingsModalOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="flex items-center justify-between text-base font-semibold text-gray-900 hover:bg-gray-50 dark:hover:bg-slate-900 dark:text-slate-100 py-3 px-3 rounded-xl transition-colors border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-3.5 select-none shrink-0 border border-slate-200 dark:border-slate-800 rounded overflow-hidden bg-slate-100 dark:bg-slate-900 shadow-2xs flex items-center justify-center">
                            <SafeFlag
                              src={`https://flagcdn.com/w40/${getCurrencyCountryCode(currency.code)}.png`}
                              alt={`${currency.code} flag`}
                              fallbackEmoji={getCurrencyFlag(currency.code)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-sm font-bold">{currency.code}</span>
                        </div>
                        <ChevronDown className="w-4 h-4 text-slate-400" strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-auto pt-6 border-t border-gray-100 dark:border-slate-800 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (onNavigate) {
                          onNavigate("about");
                        } else {
                          window.history.pushState({}, "", "/about");
                          window.dispatchEvent(new PopStateEvent("popstate"));
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }
                      }}
                      className="flex items-center gap-3 text-lg font-bold text-[#1A2B48] hover:bg-gray-50 dark:hover:bg-slate-900 dark:text-slate-100 py-3 px-4 rounded-xl transition-colors text-start cursor-pointer"
                    >
                      {t("support", "Support")} &amp; {t("aboutTiqsey", "About Tiqsey")}
                    </button>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        defaultTab={settingsDefaultTab}
      />
    </>
  );
}
