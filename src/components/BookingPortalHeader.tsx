import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  ChevronDown,
  Search,
  Check,
  Globe,
  Coins,
  User,
  Ticket,
  LogOut,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useSettings } from "../contexts/SettingsContext";
import { useAuth } from "../contexts/AuthContext";
import SettingsModal from "./SettingsModal";
import {
  getCurrencyFlag,
  getCurrencyCountryCode,
} from "../utils/currencyFlags";

const SafeFlag = ({
  src,
  alt,
  fallbackEmoji,
  className,
}: {
  src: string;
  alt: string;
  fallbackEmoji: string;
  className?: string;
}) => {
  const [error, setError] = useState(false);
  if (error) {
    return (
      <span
        className="text-[13px] select-none leading-none shrink-0"
        role="img"
        aria-label={alt}
      >
        {fallbackEmoji}
      </span>
    );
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

interface BookingPortalHeaderProps {
  onNavigateHome: () => void;
  onNavigateSignIn: () => void;
  onNavigateProfile: () => void;
  onNavigateBookings: () => void;
}

export default function BookingPortalHeader({
  onNavigateHome,
  onNavigateSignIn,
  onNavigateProfile,
  onNavigateBookings,
}: BookingPortalHeaderProps) {
  const { user, logout } = useAuth();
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

  const [scrolled, setScrolled] = useState(false);
  const [currDropdownOpen, setCurrDropdownOpen] = useState(false);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [currQuickQuery, setCurrQuickQuery] = useState("");
  const [langQuickQuery, setLangQuickQuery] = useState("");
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsDefaultTab, setSettingsDefaultTab] = useState<
    "language" | "currency"
  >("currency");

  const currDropdownRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        currDropdownOpen &&
        currDropdownRef.current &&
        !currDropdownRef.current.contains(target)
      ) {
        setCurrDropdownOpen(false);
      }
      if (
        langDropdownOpen &&
        langDropdownRef.current &&
        !langDropdownRef.current.contains(target)
      ) {
        setLangDropdownOpen(false);
      }
      if (
        userDropdownOpen &&
        userDropdownRef.current &&
        !userDropdownRef.current.contains(target)
      ) {
        setUserDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCurrDropdownOpen(false);
        setLangDropdownOpen(false);
        setUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [currDropdownOpen, langDropdownOpen, userDropdownOpen]);

  const quickFilteredCurrencies = useMemo(() => {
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
        currency.code,
        detectedLocalCurrency.code,
        "INR",
        "USD",
        "GBP",
        "EUR",
        "AED",
        "SGD",
        "AUD",
        "CAD",
        "JPY",
        "CHF",
      ])
    );
    const ordered = popularOrder
      .map((code) => currencies.find((c) => c.code === code))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const remaining = currencies.filter(
      (c) => !popularOrder.includes(c.code)
    );
    return [...ordered, ...remaining].slice(0, 12);
  }, [currencies, currQuickQuery, currency.code, detectedLocalCurrency.code]);

  const quickFilteredLanguages = useMemo(() => {
    const q = langQuickQuery.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [languages, langQuickQuery]);

  return (
    <>
      <header
        id="booking-portal-header"
        className={`sticky top-0 left-0 right-0 z-50 backdrop-blur-xl backdrop-saturate-150 border-b transition-all duration-300 ${
          scrolled
            ? "bg-white/70 dark:bg-slate-900/70 border-white/70 dark:border-white/10 shadow-[0_8px_30px_-8px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_8px_30px_-8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]"
            : "bg-gradient-to-b from-white/75 via-white/60 to-white/50 dark:from-slate-900/75 dark:via-slate-900/65 dark:to-slate-900/55 border-slate-200/50 dark:border-white/10 shadow-[0_4px_20px_-6px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_4px_20px_-6px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]"
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 h-[60px] sm:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
          {/* 1. Official Tiqsey Logo (Left) */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
              window.scrollTo(0, 0);
            }}
            aria-label="Tiqsey Home"
            className="flex items-center shrink-0 transition-opacity duration-200 hover:opacity-90 active:scale-95 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded-lg"
          >
            <span className="font-black tracking-tight text-[21px] sm:text-[26px] text-brand dark:text-brand leading-none">
              Tiqsey<span className="text-brand">.</span>
            </span>
          </a>

          {/* Right Controls: Currency Selector, Language Selector, Sign In Button */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 shrink-0">
            {/* 2. Currency Selector */}
            <div className="relative" ref={currDropdownRef}>
              <button
                type="button"
                id="portal-currency-button"
                onClick={() => {
                  const next = !currDropdownOpen;
                  setCurrDropdownOpen(next);
                  if (next) setCurrQuickQuery("");
                  setLangDropdownOpen(false);
                  setUserDropdownOpen(false);
                }}
                aria-expanded={currDropdownOpen}
                aria-haspopup="listbox"
                title={`${currency.code.toUpperCase()} (${currency.symbol})`}
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 h-9 sm:h-10 rounded-full backdrop-blur-md border transition-all active:scale-95 select-none cursor-pointer shrink-0 font-sans ${
                  currDropdownOpen
                    ? "bg-white/90 dark:bg-slate-800/90 border-[#e3000f]/70 ring-2 ring-[#e3000f]/15 shadow-sm"
                    : "bg-white/60 dark:bg-slate-800/55 border-slate-200/70 dark:border-white/15 shadow-[0_2px_10px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-white/85 dark:hover:bg-slate-800/80 hover:border-slate-300/80 dark:hover:border-white/25"
                }`}
              >
                <div className="w-4 h-3 sm:w-5 sm:h-3.5 select-none shrink-0 border border-slate-200/80 dark:border-slate-700 rounded-[2px] overflow-hidden flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                  <SafeFlag
                    src={`https://flagcdn.com/w40/${getCurrencyCountryCode(currency.code)}.png`}
                    alt={`${currency.code} flag`}
                    fallbackEmoji={getCurrencyFlag(currency.code)}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
                  {currency.code}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-400 transition-transform duration-200 ${
                    currDropdownOpen ? "rotate-180 text-[#e3000f]" : ""
                  }`}
                  strokeWidth={2.2}
                />
              </button>

              <AnimatePresence>
                {currDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute end-0 mt-2 w-72 max-w-[calc(100vw-24px)] bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl backdrop-saturate-150 rounded-2xl shadow-[0_18px_48px_-10px_rgba(15,23,42,0.2)] border border-white/75 dark:border-white/10 ring-1 ring-slate-900/5 dark:ring-white/5 p-2 z-50 font-sans"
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
                        placeholder={t(
                          "searchCurrenciesPlaceholder",
                          "Search currencies..."
                        )}
                        className="w-full ps-8 pe-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#e3000f]"
                      />
                    </div>

                    <div className="max-h-60 overflow-y-auto space-y-0.5">
                      {quickFilteredCurrencies.length > 0 ? (
                        quickFilteredCurrencies.map((c) => {
                          const isSelected = c.code === currency.code;
                          const flag = getCurrencyFlag(c.code);
                          const hasRate =
                            c.code === "EUR" || (c.hasLiveRate && c.rate > 0);
                          return (
                            <button
                              type="button"
                              key={`portal-curr-${c.code}`}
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
                                <span
                                  className="text-base select-none shrink-0"
                                  role="img"
                                  aria-label={c.code}
                                >
                                  {flag}
                                </span>
                                <div className="truncate">
                                  <span className="font-bold text-slate-900 dark:text-white me-1.5">
                                    {c.code}
                                  </span>
                                  <span
                                    className="text-slate-500 dark:text-slate-400"
                                    dir="ltr"
                                  >
                                    ({c.symbol})
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-normal block truncate">
                                    {c.name}
                                  </span>
                                </div>
                              </div>
                              {isSelected ? (
                                <Check
                                  className="w-4 h-4 text-[#e3000f] shrink-0 ms-1.5"
                                  strokeWidth={2.5}
                                />
                              ) : (
                                <span
                                  className="text-[10px] text-slate-400 font-mono tabular-nums shrink-0 ms-1.5"
                                  dir="ltr"
                                >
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
                          {t(
                            "allCurrenciesCount",
                            "All {count} Currencies..."
                          ).replace("{count}", String(currencies.length))}
                        </span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 3. Language Selector */}
            <div className="relative" ref={langDropdownRef}>
              <button
                type="button"
                id="portal-language-button"
                onClick={() => {
                  const next = !langDropdownOpen;
                  setLangDropdownOpen(next);
                  if (next) setLangQuickQuery("");
                  setCurrDropdownOpen(false);
                  setUserDropdownOpen(false);
                }}
                aria-expanded={langDropdownOpen}
                aria-haspopup="listbox"
                title={`${language.nativeName} (${language.code.toUpperCase()})`}
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 h-9 sm:h-10 rounded-full backdrop-blur-md border transition-all active:scale-95 select-none cursor-pointer shrink-0 font-sans ${
                  langDropdownOpen
                    ? "bg-white/90 dark:bg-slate-800/90 border-[#e3000f]/70 ring-2 ring-[#e3000f]/15 shadow-sm"
                    : "bg-white/60 dark:bg-slate-800/55 border-slate-200/70 dark:border-white/15 shadow-[0_2px_10px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-white/85 dark:hover:bg-slate-800/80 hover:border-slate-300/80 dark:hover:border-white/25"
                }`}
              >
                <div className="w-4 h-3 sm:w-5 sm:h-3.5 select-none shrink-0 border border-slate-200/80 dark:border-slate-700 rounded-[2px] overflow-hidden flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                  <SafeFlag
                    src={`https://flagcdn.com/w40/${language.countryCode}.png`}
                    alt={language.name}
                    fallbackEmoji={language.flag}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-slate-100 uppercase tracking-tight">
                  {language.code}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-400 transition-transform duration-200 ${
                    langDropdownOpen ? "rotate-180 text-[#e3000f]" : ""
                  }`}
                  strokeWidth={2.2}
                />
              </button>

              <AnimatePresence>
                {langDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute end-0 mt-2 w-72 max-w-[calc(100vw-24px)] bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl backdrop-saturate-150 rounded-2xl shadow-[0_18px_48px_-10px_rgba(15,23,42,0.2)] border border-white/75 dark:border-white/10 ring-1 ring-slate-900/5 dark:ring-white/5 p-2 z-50 font-sans"
                  >
                    <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800/80 mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        {t("language", "Language")}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {t("quickSwitch", "Quick switch")}
                      </span>
                    </div>

                    <div className="relative mb-1.5 px-0.5">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={langQuickQuery}
                        onChange={(e) => setLangQuickQuery(e.target.value)}
                        placeholder={t(
                          "searchLanguagesPlaceholder",
                          "Search languages..."
                        )}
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
                              key={`portal-lang-${l.code}`}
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
                                <span
                                  className="text-base select-none shrink-0"
                                  role="img"
                                  aria-label={l.name}
                                >
                                  {l.flag}
                                </span>
                                <div className="truncate">
                                  <span className="block truncate">
                                    {l.nativeName}
                                  </span>
                                  {l.nativeName !== l.name && (
                                    <span className="text-[10px] text-slate-400 font-normal block truncate">
                                      {l.name}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 text-[#e3000f] shrink-0 ms-1.5"
                                  strokeWidth={2.5}
                                />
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
                          {t(
                            "allLanguagesCount",
                            "All {count} Languages..."
                          ).replace("{count}", String(languages.length))}
                        </span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 4. Sign In Button / Signed-in Account Trigger (Right) */}
            {user ? (
              <div className="relative" ref={userDropdownRef}>
                <button
                  type="button"
                  id="portal-account-button"
                  onClick={() => {
                    setUserDropdownOpen(!userDropdownOpen);
                    setCurrDropdownOpen(false);
                    setLangDropdownOpen(false);
                  }}
                  aria-expanded={userDropdownOpen}
                  className="flex items-center gap-1.5 sm:gap-2 ps-1.5 pe-2.5 h-9 sm:h-10 rounded-full border border-slate-200/70 dark:border-white/15 bg-white/60 dark:bg-slate-800/55 backdrop-blur-md shadow-[0_2px_10px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-white/85 dark:hover:bg-slate-800/80 transition-all cursor-pointer shrink-0"
                >
                  <div className="w-7 h-7 rounded-full border-2 border-brand p-[1px] bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  </div>
                  <span className="hidden sm:inline text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[96px] truncate">
                    {user.name.split(" ")[0]}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                <AnimatePresence>
                  {userDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="absolute top-full mt-2 end-0 w-64 max-w-[calc(100vw-24px)] bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl backdrop-saturate-150 border border-white/75 dark:border-white/10 ring-1 ring-slate-900/5 dark:ring-white/5 rounded-2xl shadow-[0_18px_48px_-10px_rgba(15,23,42,0.2)] p-3 z-50"
                    >
                      <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-2 text-start">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {user.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {user.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigateProfile();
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
                          onNavigateBookings();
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
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <button
                type="button"
                id="portal-signin-button"
                onClick={onNavigateSignIn}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-5 h-9 sm:h-10 text-xs sm:text-[13.5px] font-bold text-white bg-brand/92 hover:bg-brand-dark backdrop-blur-md border border-white/25 rounded-full transition-all duration-200 shadow-[0_4px_14px_rgba(227,0,15,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] hover:shadow-[0_6px_18px_rgba(227,0,15,0.36),inset_0_1px_0_rgba(255,255,255,0.35)] active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5 hidden sm:inline shrink-0" strokeWidth={2.3} />
                <span>{t("navSignIn", "Sign in")}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        defaultTab={settingsDefaultTab}
      />
    </>
  );
}
