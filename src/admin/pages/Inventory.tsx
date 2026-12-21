import React, { useState, useMemo, useEffect, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { useAdminLoader } from "../contexts/AdminLoaderContext";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { resolveApiUrl, buildLiveSiteUrl } from "../../utils/appConfig";
import { exportRowsToCsv } from "../../utils/adminConfigClient";
import { WysiwygEditor, TabbedWysiwygEditor } from "../components/WysiwygEditor";
import { AdminPagination } from "../components/AdminPagination";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  MoreVertical,
  Copy,
  Pause,
  Play,
  X,
  Upload,
  Save,
  HelpCircle,
  TrendingUp,
  Percent,
  Users,
  Globe,
  Layers,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowUpDown,
  Compass,
  MapPin,
  Clock,
  Star,
  Image,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Home,
  ArrowLeft,
  Baby,
  Coins,
  Info,
  RotateCcw,
  ExternalLink,
  Link,
  Activity,
  RefreshCw,
  ArrowUpRight,
  Film,
  FolderOpen,
  Download
} from "lucide-react";
import { POPULAR_ATTRACTIONS, syncCustomAttractions, deduplicateAttractions, refreshAttractionsFromServer } from "../../data/mockData";
import { uploadAndOptimizeImage, uploadMediaFile, uploadMultipleMediaFiles } from "../../utils/imageUpload";
import { MediaLibraryPickerModal } from "../components/MediaLibraryPickerModal";
import { DiamondDotsSpinner, ADMIN_EASE } from "../components/AdminMotion";
import { generateUniqueProductId, getDisplayProductId, registerUsedProductId } from "../../utils/productIdGenerator";
import { Attraction, Variant, VariantRule, BookingMode, AffiliateConfig } from "../../types";
import { AFFILIATE_VENDORS, isValidAffiliateUrl, buildAffiliateUrl, resolveAffiliateUrlTokens } from "../../utils/affiliate";
import AttractionCard from "../../components/AttractionCard";
import { GEOGRAPHY_DATA } from "../../data/geographyData";
import { CURRENCIES } from "../../contexts/SettingsContext";
import { buildSyncedGeographyCatalog } from "../../utils/locationSync";

export const DEFAULT_STANDARD_HIGHLIGHTS = [
  "Enjoy hassle-free entry with pre-booked entry tickets.",
  "Explore the beautiful exhibition galleries at your own leisure.",
  "Admire the incredible structures and local historic collections.",
  "Learn about fascinating histories and stories behind the exhibitions.",
  "Create unforgettable and delightful memories with family and friends."
];

const TIMEZONES = [
{ value: "Cape Verde Standard Time", label: "(UTC-01:00) Cabo Verde Is." },
  { value: "UTC-02", label: "(UTC-02:00) Coordinated Universal Time-02" },
  { value: "Pacific SA Standard Time", label: "(UTC-03:00) Santiago" },
  { value: "Argentina Standard Time", label: "(UTC-03:00) City of Buenos Aires" },
  { value: "E. South America Standard Time", label: "(UTC-03:00) Brasilia" },
  { value: "SA Eastern Standard Time", label: "(UTC-03:00) Cayenne, Fortaleza" },
  { value: "Greenland Standard Time", label: "(UTC-03:00) Greenland" },
  { value: "Montevideo Standard Time", label: "(UTC-03:00) Montevideo" },
  { value: "SA Western Standard Time", label: "(UTC-04:00) Georgetown, La Paz, Manaus, San Juan" },
  { value: "Atlantic Standard Time", label: "(UTC-04:00) Atlantic Time (Canada)" },
  { value: "Paraguay Standard Time", label: "(UTC-04:00) Asuncion" },
  { value: "Venezuela Standard Time", label: "(UTC-04:30) Caracas" },
  { value: "Eastern Standard Time", label: "(UTC-05:00) Eastern Time (US & Canada)" },
  { value: "SA Pacific Standard Time", label: "(UTC-05:00) Bogota, Lima, Quito, Rio Branco" },
  { value: "Central America Standard Time", label: "(UTC-06:00) Central America" },
  { value: "Central Standard Time (Mexico)", label: "(UTC-06:00) Guadalajara, Mexico City, Monterrey" },
  { value: "Mountain Standard Time", label: "(UTC-07:00) Mountain Time (US & Canada)" },
  { value: "Pacific Standard Time", label: "(UTC-08:00) Pacific Time (US & Canada)" },
  { value: "Hawaiian Standard Time", label: "(UTC-10:00) Hawaii" },
  { value: "UTC-11", label: "(UTC-11:00) Coordinated Universal Time-11" },
  { value: "UTC", label: "(UTC) Coordinated Universal Time" },
  { value: "Greenwich Standard Time", label: "(UTC) Monrovia, Reykjavik" },
  { value: "GMT Standard Time", label: "(UTC) Dublin, Edinburgh, Lisbon, London" },
  { value: "Morocco Standard Time", label: "(UTC) Casablanca" },
  { value: "Central Europe Standard Time", label: "(UTC+01:00) Belgrade, Bratislava, Budapest, Ljubljana, Prague" },
  { value: "W. Central Africa Standard Time", label: "(UTC+01:00) West Central Africa" },
  { value: "W. Europe Standard Time", label: "(UTC+01:00) Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna" },
  { value: "Romance Standard Time", label: "(UTC+01:00) Brussels, Copenhagen, Madrid, Paris" },
  { value: "Central European Standard Time", label: "(UTC+01:00) Sarajevo, Skopje, Warsaw, Zagreb" },
  { value: "Namibia Standard Time", label: "(UTC+01:00) Windhoek" },
  { value: "FLE Standard Time", label: "(UTC+02:00) Helsinki, Kyiv, Riga, Sofia, Tallinn, Vilnius" },
  { value: "South Africa Standard Time", label: "(UTC+02:00) Harare, Pretoria" },
  { value: "E. Europe Standard Time", label: "(UTC+02:00) E. Europe" },
  { value: "Egypt Standard Time", label: "(UTC+02:00) Cairo" },
  { value: "GTB Standard Time", label: "(UTC+02:00) Athens, Bucharest" },
  { value: "Israel Standard Time", label: "(UTC+02:00) Middle East" },
  { value: "Jordan Standard Time", label: "(UTC+02:00) Amman" },
  { value: "Middle East Standard Time", label: "(UTC+02:00) Beirut" },
  { value: "Syria Standard Time", label: "(UTC+02:00) Damascus" },
  { value: "Türkiye Standard Time", label: "(UTC+02:00) Istanbul" },
  { value: "Arab Standard Time", label: "(UTC+03:00) Kuwait, Riyadh" },
  { value: "Belarus Standard Time", label: "(UTC+03:00) Minsk" },
  { value: "E. Africa Standard Time", label: "(UTC+03:00) Nairobi" },
  { value: "Arabic Standard Time", label: "(UTC+03:00) Baghdad" },
  { value: "Russian Standard Time", label: "(UTC+03:00) Moscow, St. Petersburg, Volgograd (RTZ 2)" },
  { value: "Iran Standard Time", label: "(UTC+03:30) Tehran" },
  { value: "Caucasus Standard Time", label: "(UTC+04:00) Yerevan" },
  { value: "Azerbaijan Standard Time", label: "(UTC+04:00) Baku" },
  { value: "Georgian Standard Time", label: "(UTC+04:00) Tbilisi" },
  { value: "Mauritius Standard Time", label: "(UTC+04:00) Port Louis" },
  { value: "Arabian Standard Time", label: "(UTC+04:00) Abu Dhabi, Muscat" },
  { value: "Afghanistan Standard Time", label: "(UTC+04:30) Kabul" },
  { value: "West Asia Standard Time", label: "(UTC+05:00) Ashgabat, Tashkent" },
  { value: "Pakistan Standard Time", label: "(UTC+05:00) Islamabad, Karachi" },
  { value: "India Standard Time", label: "(UTC+05:30) Chennai, Kolkata, Mumbai, New Delhi" },
  { value: "Sri Lanka Standard Time", label: "(UTC+05:30) Sri Jayawardenepura" },
  { value: "Nepal Standard Time", label: "(UTC+05:45) Kathmandu" },
  { value: "Bangladesh Standard Time", label: "(UTC+06:00) Dhaka" },
  { value: "Central Asia Standard Time", label: "(UTC+06:00) Astana" },
  { value: "Myanmar Standard Time", label: "(UTC+06:30) Yangon (Rangoon)" },
  { value: "SE Asia Standard Time", label: "(UTC+07:00) Bangkok, Hanoi, Jakarta" },
  { value: "Singapore Standard Time", label: "(UTC+08:00) Kuala Lumpur, Singapore" },
  { value: "China Standard Time", label: "(UTC+08:00) Beijing, Chongqing, Hong Kong SAR, Urumqi" },
  { value: "Ulaanbaatar Standard Time", label: "(UTC+08:00) Ulaanbaatar" },
  { value: "Taipei Standard Time", label: "(UTC+08:00) Taipei" },
  { value: "Tokyo Standard Time", label: "(UTC+09:00) Osaka, Sapporo, Tokyo" },
  { value: "Korea Standard Time", label: "(UTC+09:00) Seoul" },
  { value: "AUS Eastern Standard Time", label: "(UTC+10:00) Canberra, Melbourne, Sydney" },
  { value: "West Pacific Standard Time", label: "(UTC+10:00) Guam, Port Moresby" },
  { value: "Central Pacific Standard Time", label: "(UTC+11:00) Solomon Is., New Caledonia" },
  { value: "Fiji Standard Time", label: "(UTC+12:00) Fiji" },
  { value: "UTC+12", label: "(UTC+12:00) Coordinated Universal Time+12" },
  { value: "New Zealand Standard Time", label: "(UTC+12:00) Auckland, Wellington" },
  { value: "Samoa Standard Time", label: "(UTC+13:00) Samoa" },
  { value: "Tonga Standard Time", label: "(UTC+13:00) Nuku'alofa" }
];

const getDefaultTimezoneAndCurrency = (cityName: string, countryName: string) => {
  const cityLower = (cityName || "").toLowerCase();
  const countryLower = (countryName || "").toLowerCase();

  let timezone = "GMT Standard Time";
  let currency = "EUR";

  if (cityLower.includes("new york") || countryLower.includes("united states") || countryLower.includes("usa")) {
    timezone = "Eastern Standard Time";
    currency = "USD";
  } else if (cityLower.includes("london") || countryLower.includes("united kingdom") || countryLower.includes("uk")) {
    timezone = "GMT Standard Time";
    currency = "GBP";
  } else if (cityLower.includes("paris") || countryLower.includes("france")) {
    timezone = "Romance Standard Time";
    currency = "EUR";
  } else if (cityLower.includes("rome") || cityLower.includes("venice") || cityLower.includes("florence") || countryLower.includes("italy")) {
    timezone = "W. Europe Standard Time";
    currency = "EUR";
  } else if (cityLower.includes("tokyo") || cityLower.includes("kyoto") || countryLower.includes("japan")) {
    timezone = "Tokyo Standard Time";
    currency = "JPY";
  } else if (cityLower.includes("dubai") || countryLower.includes("united arab emirates") || countryLower.includes("uae")) {
    timezone = "Arabian Standard Time";
    currency = "AED";
  } else if (cityLower.includes("singapore")) {
    timezone = "Singapore Standard Time";
    currency = "SGD";
  } else if (cityLower.includes("cairo") || countryLower.includes("egypt")) {
    timezone = "Egypt Standard Time";
    currency = "USD";
  } else if (countryLower.includes("australia") || cityLower.includes("sydney") || cityLower.includes("melbourne")) {
    timezone = "AUS Eastern Standard Time";
    currency = "AUD";
  } else if (countryLower.includes("india") || cityLower.includes("delhi") || cityLower.includes("mumbai") || cityLower.includes("agra")) {
    timezone = "India Standard Time";
    currency = "INR";
  }

  return { timezone, currency };
};

const getCurrencySymbol = (code: string | undefined) => {
  const found = CURRENCIES.find(c => c.code === (code || "EUR").toUpperCase());
  return found ? found.code : "EUR";
};

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday"
];

const MONTHS_OF_YEAR = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

const daysMap: Record<string, string> = {
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
  Sunday: "Sun"
};

const getDaysString = (days: string[]) => {
  if (days.length === 0) return "";
  if (days.length === 7) return "Daily";
  
  const hasWeekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].every(d => days.includes(d)) && days.length === 5;
  if (hasWeekdays) return "Mon - Fri";
  
  const hasWeekends = ["Saturday", "Sunday"].every(d => days.includes(d)) && days.length === 2;
  if (hasWeekends) return "Weekends (Sat-Sun)";

  return days.map(d => daysMap[d] || d).join(", ");
};

const getMonthsString = (months: string[]) => {
  if (months.length === 12) return "All Year";
  if (months.length === 0) return "";
  
  if (months.length > 3) {
    return `${months.length} Months`;
  }
  return months.map(m => m.substring(0, 3)).join(", ");
};

const parseOpeningHours = (hoursStr: string) => {
  const str = hoursStr || "";
  let daysPart = "";
  let timePart = "";
  
  if (str.includes("\n")) {
    const lines = str.split("\n");
    const days: string[] = [];
    const months: string[] = [];
    const dayWise: Record<string, string> = {};
    const monthWise: Record<string, string> = {};
    let firstTime = "";
    lines.forEach(line => {
      if (line.includes(":")) {
         const p = line.split(":");
         const d = p[0].trim();
         const val = p.slice(1).join(":").trim();
         if (MONTHS_OF_YEAR.includes(d) || MONTHS_OF_YEAR.some(m => m.startsWith(d))) {
            months.push(d);
            monthWise[d] = val;
         } else if (d !== "Months" && d !== "Days") {
            days.push(d);
            dayWise[d] = val;
         }
         if (!firstTime) firstTime = val;
      }
    });
    return { days, months, time: firstTime || "09:00 - 18:00", dayWise, monthWise };
  }
  
  if (str.includes(":")) {
    const parts = str.split(":");
    daysPart = parts[0].trim();
    timePart = parts.slice(1).join(":").trim();
  } else {
    daysPart = str.trim();
  }

  let days: string[] = [];
  const daysLower = daysPart.toLowerCase();
  
  if (daysLower.includes("daily")) {
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  } else if (daysLower.includes("weekdays") || daysLower === "mon - fri" || daysLower === "mon-fri" || daysLower === "monday - friday") {
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  } else if (daysLower.includes("weekends") || daysLower === "sat - sun" || daysLower === "sat-sun" || daysLower === "saturday - sunday") {
    days = ["Saturday", "Sunday"];
  } else {
    const allDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    allDays.forEach(day => {
      const short = daysMap[day].toLowerCase();
      if (daysLower.includes(day.toLowerCase()) || daysLower.includes(short)) {
        days.push(day);
      }
    });
  }
  
  return {
    days,
    months: [],
    time: timePart || "09:00 - 18:00",
    monthWise: {}
  };
};

const parseDuration = (durStr: string) => {
  const str = (durStr || "").trim().toLowerCase();
  
  if (!str) {
    return { mode: "single" as const, hours: 2, minutes: 0, hoursMax: 3, minutesMax: 0, preset: "Full Day" };
  }
  
  if (str.includes("day") || str.includes("full")) {
    return { mode: "presets" as const, preset: "Full Day", hours: 8, minutes: 0, hoursMax: 8, minutesMax: 0 };
  }

  // Check for range like "2-3 hours" or "2 - 3 hours" or "2-3h"
  const rangeRegex = /^(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)\s*(hour|hr|min|h|m)/;
  const matchRange = str.match(rangeRegex);
  if (matchRange) {
    const minVal = parseFloat(matchRange[1]);
    const maxVal = parseFloat(matchRange[2]);
    const unit = matchRange[3];
    
    if (unit.startsWith("h")) {
      const minH = Math.floor(minVal);
      const minM = Math.round((minVal - minH) * 60);
      const maxH = Math.floor(maxVal);
      const maxM = Math.round((maxVal - maxH) * 60);
      return {
        mode: "range" as const,
        hours: minH,
        minutes: minM,
        hoursMax: maxH,
        minutesMax: maxM,
        preset: "Full Day"
      };
    } else {
      return {
        mode: "range" as const,
        hours: 0,
        minutes: Math.round(minVal),
        hoursMax: 0,
        minutesMax: Math.round(maxVal),
        preset: "Full Day"
      };
    }
  }

  let hours = 0;
  let minutes = 0;
  const hPattern = str.match(/(\d+)\s*(?:hour|hr|h)/);
  const mPattern = str.match(/(\d+)\s*(?:minute|min|m)/);
  
  if (hPattern) {
    hours = parseInt(hPattern[1], 10);
  }
  if (mPattern) {
    minutes = parseInt(mPattern[1], 10);
  }
  
  if (!hPattern && !mPattern) {
    const num = parseFloat(str);
    if (!isNaN(num)) {
      if (str.includes("hour") || str.includes("h")) {
        hours = Math.floor(num);
        minutes = Math.round((num - hours) * 60);
      } else {
        minutes = Math.round(num);
      }
    }
  }

  return {
    mode: "single" as const,
    hours,
    minutes,
    hoursMax: hours + 1,
    minutesMax: minutes,
    preset: "Full Day"
  };
};

const formatDuration = (
  mode: "single" | "range" | "presets",
  hours: number,
  minutes: number,
  hoursMax: number,
  minutesMax: number,
  preset?: string
) => {
  if (mode === "presets" && preset) {
    return preset;
  }
  
  const formatSingle = (h: number, m: number) => {
    if (h > 0 && m > 0) {
      return `${h}h ${m}m`;
    } else if (h > 0) {
      return `${h} hour${h > 1 ? "s" : ""}`;
    } else if (m > 0) {
      return `${m} minute${m > 1 ? "s" : ""}`;
    }
    return "0 hours";
  };

  if (mode === "single") {
    return formatSingle(hours, minutes);
  }

  if (mode === "range") {
    if (hours > 0 || hoursMax > 0) {
      const minHStr = minutes > 0 ? `${hours}.${Math.round(minutes/6)}` : `${hours}`;
      const maxHStr = minutesMax > 0 ? `${hoursMax}.${Math.round(minutesMax/6)}` : `${hoursMax}`;
      return `${minHStr}-${maxHStr} hours`;
    } else {
      return `${minutes}-${minutesMax} minutes`;
    }
  }
  
  return "";
};

export default function Inventory() {
  const { showLoader, hideLoader } = useAdminLoader();
  const {
    isSuperAdmin,
    canCreate: canCreateActivities,
    canEdit: canEditActivities,
    canDelete: canDeleteActivities,
  } = useAdminPermission("activities");
  const allowCreateActivity = isSuperAdmin || canCreateActivities;
  const allowEditActivity = isSuperAdmin || canEditActivities;
  const allowDeleteActivity = isSuperAdmin || canDeleteActivities;

  const [attractions, setAttractions] = useState<Attraction[]>(() => {
    // Return live deduplicated reference of POPULAR_ATTRACTIONS
    return deduplicateAttractions(POPULAR_ATTRACTIONS);
  });

  useEffect(() => {
    const syncLocal = () => setAttractions(deduplicateAttractions(POPULAR_ATTRACTIONS));
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "tiqsey_custom_attractions") {
        syncLocal();
      }
    };
    window.addEventListener("tiqsey_attractions_updated", syncLocal);
    window.addEventListener("storage", handleStorage);
    void refreshAttractionsFromServer(false).then((updated) => {
      if (updated) syncLocal();
    });
    return () => {
      window.removeEventListener("tiqsey_attractions_updated", syncLocal);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const navigate = useNavigate();
  const locationObj = useLocation();
  const { id } = useParams<{ id: string }>();

  const [searchQuery, setSearchQuery] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('search') || "";
  });

  useEffect(() => {
    const params = new URLSearchParams(locationObj.search);
    const s = params.get('search');
    if (s !== null && s !== searchQuery) {
      setSearchQuery(s);
    }
  }, [locationObj.search]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedRegion, setSelectedRegion] = useState("All");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [sortBy, setSortBy] = useState<"name" | "price" | "capacity" | "rating">("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'unavailable' | 'deals' | 'manual' | 'affiliate'>('all');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [copiedTableId, setCopiedTableId] = useState<string | null>(null);
  
  // Pagination logic
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  
  const isEditRoute = locationObj.pathname.includes("/edit/");
  const isNewRoute = locationObj.pathname.includes("/new");
  const isModalOpen = isEditRoute || isNewRoute;

  // Modal state
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [isSavingConfirm, setIsSavingConfirm] = useState(false);
  const [editingAttraction, setEditingAttraction] = useState<Attraction | null>(null);
  const [activeTab, setActiveTab] = useState("Primary");
  const loadedIdRef = useRef<string | null>(null);
  const [isCopiedId, setIsCopiedId] = useState(false);
  const [productStatus, setProductStatus] = useState<"active" | "paused" | "draft">("active");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [customSlug, setCustomSlug] = useState("");

  // Form states
  const [assignedProductId, setAssignedProductId] = useState<string>("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("Europe");
  const [subRegion, setSubRegion] = useState("");
  const [country, setCountry] = useState("");
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [timezone, setTimezone] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);

  // Bulk Generator States
  const [isBulkGenOpen, setIsBulkGenOpen] = useState(false);
  const [bulkStartDate, setBulkStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [bulkEndDate, setBulkEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [bulkTimeSlots, setBulkTimeSlots] = useState<string[]>(["09:00 AM", "11:00 AM", "02:00 PM"]);
  const [availableBulkTimeSlots, setAvailableBulkTimeSlots] = useState<string[]>([
    "08:00 AM", "09:00 AM", "10:00 AM", "11:00 AM", "12:00 PM",
    "01:00 PM", "02:00 PM", "03:00 PM", "04:00 PM", "05:00 PM",
    "06:00 PM", "07:00 PM", "08:00 PM", "09:00 PM"
  ]);
  const [customBulkTimeSlot, setCustomBulkTimeSlot] = useState("");
  const [bulkPrice, setBulkPrice] = useState<number | "">("");
  const [bulkInventoryType, setBulkInventoryType] = useState<"custom" | "unlimited">("custom");
  const [bulkInventory, setBulkInventory] = useState<number>(50);
  const [bulkDays, setBulkDays] = useState<string[]>(DAYS_OF_WEEK);

  // Inventory Calendar States
  const [currentCalendarYear, setCurrentCalendarYear] = useState(2026);
  const [currentCalendarMonth, setCurrentCalendarMonth] = useState(6); // July (0-indexed)
  const [selectedCalendarSlot, setSelectedCalendarSlot] = useState("All");
  const [selectedCalendarDays, setSelectedCalendarDays] = useState<string[]>([]);
  const [dontNeedTimeSlots, setDontNeedTimeSlots] = useState(false);
  const [calendarPriceInput, setCalendarPriceInput] = useState<number | "">("");
  const [calendarCapacityInput, setCalendarCapacityInput] = useState<number | "">("");
  const [calendarCapacityType, setCalendarCapacityType] = useState<"custom" | "unlimited">("custom");
  const [isCalendarSaved, setIsCalendarSaved] = useState(false);

  const activeVariant = useMemo(() => {
    if (editingVariantId === null) return null;
    return variants.find(v => v.id === editingVariantId) || null;
  }, [variants, editingVariantId]);

  const existingSlots = useMemo(() => {
    if (!activeVariant) return [];
    if (dontNeedTimeSlots) {
      return ["All Day"];
    }
    const slotsSet = new Set<string>();
    activeVariant.rules?.forEach(r => {
      if (r.timeSlot) slotsSet.add(r.timeSlot);
    });
    if (slotsSet.size === 0) {
      return ["09:00 AM", "11:00 AM", "02:00 PM"];
    }
    return Array.from(slotsSet).sort();
  }, [activeVariant, dontNeedTimeSlots]);

  // Sync state with active variant when selected
  useEffect(() => {
    if (editingVariantId) {
      setSelectedCalendarDays([]);
      const v = variants.find(item => item.id === editingVariantId);
      if (v) {
        const hasDontNeedTimeSlots = (v as any).dontNeedTimeSlots || (v.rules && v.rules.length > 0 && v.rules.every(r => r.timeSlot === "All Day")) || false;
        setDontNeedTimeSlots(hasDontNeedTimeSlots);
        
        if (v.rules && v.rules.length > 0) {
          const firstRuleDate = v.rules[0].date;
          const parts = firstRuleDate.split("-");
          if (parts.length === 3) {
            const yr = parseInt(parts[0], 10);
            const mo = parseInt(parts[1], 10) - 1;
            if (!isNaN(yr)) setCurrentCalendarYear(yr);
            if (!isNaN(mo)) setCurrentCalendarMonth(mo);
          }
        } else {
          setCurrentCalendarYear(2026);
          setCurrentCalendarMonth(6); // July
        }
      }
    }
  }, [editingVariantId]);

  // Geography lookup function for fallback / auto-completion of older entries
  const findGeographyHierarchy = (targetRegion: string, targetCity: string) => {
    const regData = GEOGRAPHY_DATA[targetRegion];
    if (regData) {
      for (const subReg of Object.keys(regData)) {
        for (const cntry of Object.keys(regData[subReg])) {
          for (const st of Object.keys(regData[subReg][cntry])) {
            if (regData[subReg][cntry][st].includes(targetCity)) {
              return { subRegion: subReg, country: cntry, state: st };
            }
          }
        }
      }
    }
    // Fallback if not found: find just by city anywhere in database
    for (const reg of Object.keys(GEOGRAPHY_DATA)) {
      for (const subReg of Object.keys(GEOGRAPHY_DATA[reg])) {
        for (const cntry of Object.keys(GEOGRAPHY_DATA[reg][subReg])) {
          for (const st of Object.keys(GEOGRAPHY_DATA[reg][subReg][cntry])) {
            if (GEOGRAPHY_DATA[reg][subReg][cntry][st].includes(targetCity)) {
              return { region: reg, subRegion: subReg, country: cntry, state: st };
            }
          }
        }
      }
    }
    return null;
  };

  const getCountriesForRegion = (r: string): string[] => {
    const regData = GEOGRAPHY_DATA[r] || {};
    const countrySet = new Set<string>();
    for (const subReg of Object.keys(regData)) {
      for (const cntry of Object.keys(regData[subReg] || {})) {
        countrySet.add(cntry);
      }
    }
    return Array.from(countrySet).sort();
  };

  const getCitiesForCountry = (r: string, c: string): string[] => {
    const regData = GEOGRAPHY_DATA[r] || {};
    const citySet = new Set<string>();
    for (const subReg of Object.keys(regData)) {
      const countryData = regData[subReg]?.[c];
      if (countryData) {
        for (const st of Object.keys(countryData)) {
          const cities = countryData[st] || [];
          for (const ct of cities) {
            citySet.add(ct);
          }
        }
      }
    }
    return Array.from(citySet).sort();
  };

  const getSubRegionAndState = (r: string, c: string, ct: string) => {
    const regData = GEOGRAPHY_DATA[r];
    if (regData) {
      for (const subReg of Object.keys(regData)) {
        if (regData[subReg][c]) {
          for (const st of Object.keys(regData[subReg][c])) {
            if (regData[subReg][c][st].includes(ct)) {
              return { subRegion: subReg, state: st };
            }
          }
        }
      }
    }
    return { subRegion: "", state: "" };
  };

  const handleRegionChange = (newRegion: string) => {
    setRegion(newRegion);
    const countries = getCountriesForRegion(newRegion);
    const firstCountry = countries[0] || "";
    setCountry(firstCountry);

    const cities = firstCountry ? getCitiesForCountry(newRegion, firstCountry) : [];
    const firstCity = cities[0] || "";
    setCity(firstCity);

    if (newRegion && firstCountry && firstCity) {
      const { subRegion: sub, state: st } = getSubRegionAndState(newRegion, firstCountry, firstCity);
      setSubRegion(sub);
      setState(st);
    } else {
      setSubRegion("");
      setState("");
    }
  };

  const handleCountryChange = (newCountry: string) => {
    setCountry(newCountry);
    const cities = getCitiesForCountry(region, newCountry);
    const firstCity = cities[0] || "";
    setCity(firstCity);

    if (region && newCountry && firstCity) {
      const { subRegion: sub, state: st } = getSubRegionAndState(region, newCountry, firstCity);
      setSubRegion(sub);
      setState(st);
    } else {
      setSubRegion("");
      setState("");
    }
  };

  const handleCityChange = (newCity: string) => {
    setCity(newCity);
    if (region && country && newCity) {
      const { subRegion: sub, state: st } = getSubRegionAndState(region, country, newCity);
      setSubRegion(sub);
      setState(st);
    } else {
      setSubRegion("");
      setState("");
    }
  };
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState<number | string>("");
  const [discountPrice, setDiscountPrice] = useState<number | string>("");
  const [capacity, setCapacity] = useState<number | string>(500);
  const [capacityType, setCapacityType] = useState<"custom" | "no-limit">("custom");
  const [supplier, setSupplier] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("");
  const [isDurationDropdownOpen, setIsDurationDropdownOpen] = useState(false);
  const [digitalHours, setDigitalHours] = useState<number | "">("");
  const [digitalMinutes, setDigitalMinutes] = useState<number | "">("");
  const [openingHours, setOpeningHours] = useState("");
  const [highlightsInput, setHighlightsInput] = useState("");
  const [includedInput, setIncludedInput] = useState("");
  const [isPopular, setIsPopular] = useState(false);
  const [fastTrack, setFastTrack] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [uploadingVideo, setUploadingVideo] = useState<boolean>(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number>(0);
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const [lastFailedVideoFile, setLastFailedVideoFile] = useState<File | null>(null);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState<{ current: number; total: number; percent: number } | null>(null);
  const [failedGalleryUploads, setFailedGalleryUploads] = useState<{ file: File; error: string }[]>([]);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<null | 'gallery' | 'video'>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [newUrlInput, setNewUrlInput] = useState("");
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [monthWiseHours, setMonthWiseHours] = useState<Record<string, string>>({});
  const [isMonthsDropdownOpen, setIsMonthsDropdownOpen] = useState(false);
  const [timeRangeInput, setTimeRangeInput] = useState("09:00 - 18:00");
  const [isDaysDropdownOpen, setIsDaysDropdownOpen] = useState(false);
  const [isOpeningHoursDropdownOpen, setIsOpeningHoursDropdownOpen] = useState(false);
  const [openTimeInput, setOpenTimeInput] = useState("09:00");
  const [closeTimeInput, setCloseTimeInput] = useState("18:00");
  const [leadTimeEnabled, setLeadTimeEnabled] = useState(false);
  const [dayWiseHours, setDayWiseHours] = useState<Record<string, string>>({});
  const [leadTimeValue, setLeadTimeValue] = useState<number>(24);
  const [leadTimeUnit, setLeadTimeUnit] = useState<'minutes' | 'hours' | 'days'>('hours');
  const [allowLastMinuteBooking, setAllowLastMinuteBooking] = useState(false);

  // Booking Mode states (Manual vs Affiliate Mode)
  const [bookingMode, setBookingMode] = useState<BookingMode>("manual");
  const [affiliateVendor, setAffiliateVendor] = useState<string>("");
  const [affiliateUrl, setAffiliateUrl] = useState<string>("");
  const [affiliateProductId, setAffiliateProductId] = useState<string>("");
  const [affiliateTrackingParams, setAffiliateTrackingParams] = useState<string>("");
  const [affiliateRedirectBehavior, setAffiliateRedirectBehavior] = useState<'new_tab' | 'current_tab'>("new_tab");
  const [affiliateClickCount, setAffiliateClickCount] = useState<number>(0);
  const [affiliateLastClickedAt, setAffiliateLastClickedAt] = useState<string>("");
  const [bookingModeFilter, setBookingModeFilter] = useState<'all' | 'manual' | 'affiliate'>('all');

  // Highlights Editor visual states
  const [highlightsEditorMode, setHighlightsEditorMode] = useState<'visual' | 'raw'>('visual');
  const [newHighlightText, setNewHighlightText] = useState("");

  // Quick Highlights Modal states (from Inventory Table)
  const [quickHighlightsAttr, setQuickHighlightsAttr] = useState<Attraction | null>(null);
  const [quickHighlightsList, setQuickHighlightsList] = useState<string[]>([]);
  const [quickHighlightNewText, setQuickHighlightNewText] = useState("");

  // In-app Toast & Confirmation Dialog (replaces window.alert / window.confirm)
  const [inventoryToast, setInventoryToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant?: "danger" | "warning";
    onConfirm: () => void;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const triggerInventoryToast = (message: string, type: "success" | "error" | "info" = "info") => {
    setInventoryToast({ message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setInventoryToast(null), 4000);
  };

  useEffect(() => {
    if (isEditRoute && id) {
      if (loadedIdRef.current === id) return;
      const attr = attractions.find(a => a.id === id);
      if (attr) {
        loadedIdRef.current = id;
        setEditingAttraction(attr);
        setProductStatus(attr.isAvailable ? "active" : "paused");
        setSeoTitle(attr.seoTitle || attr.name || "");
        setSeoDescription(attr.seoDescription || attr.description || "");
        setCustomSlug(attr.customSlug || attr.id || "");
        setActiveTab("Primary");
        setName(attr.name || "");
        setLocation(attr.location || "");

        // cascade geographical fields
        if (attr.region && attr.country && attr.city) {
          setRegion(attr.region);
          setCountry(attr.country);
          setCity(attr.city);
          const { subRegion: sub, state: st } = getSubRegionAndState(attr.region, attr.country, attr.city);
          setSubRegion(sub);
          setState(st);
        } else {
          const matched = findGeographyHierarchy(attr.region || "Europe", attr.city || "");
          if (matched) {
            setRegion(matched.region || attr.region || "Europe");
            setSubRegion(matched.subRegion || "");
            setCountry(matched.country || "");
            setState(matched.state || "");
            setCity(attr.city || "");
          } else {
            const fallbackRegion = attr.region || "Europe";
            setRegion(fallbackRegion);
            const countries = getCountriesForRegion(fallbackRegion);
            const defaultCountry = countries[0] || "";
            setCountry(defaultCountry);
            const cities = defaultCountry ? getCitiesForCountry(fallbackRegion, defaultCountry) : [];
            const defaultCity = cities[0] || "";
            setCity(defaultCity);
            const { subRegion: sub, state: st } = getSubRegionAndState(fallbackRegion, defaultCountry, defaultCity);
            setSubRegion(sub);
            setState(st);
          }
        }

        const fallbackGeo = getDefaultTimezoneAndCurrency(attr.city || "", attr.country || "");
        setTimezone(attr.timezone || fallbackGeo.timezone);
        setCurrencyCode(attr.currency || fallbackGeo.currency);

        setCategory(attr.category || "");
        setAssignedProductId(attr.productId || getDisplayProductId(attr));
        setPrice(attr.price ?? "");
        setDiscountPrice(attr.discountPrice ?? "");
        setCapacity(attr.maxGroupSize || 500);
        setCapacityType(attr.noCapacityLimit ? "no-limit" : "custom");
        setSupplier(attr.provider || "Local Operator");
        setImageUrl(attr.imageUrl || "");
        setDescription(attr.description || "");
        const dur = attr.duration || "";
        setDuration(dur);
        const hours = attr.openingHours || "";
        setOpeningHours(hours);
        const parsed = parseOpeningHours(hours);
        setSelectedDays(attr.operatingDays && attr.operatingDays.length > 0 ? attr.operatingDays : parsed.days);

        const attrMonths = (attr as any).operatingMonths;
        setSelectedMonths(attrMonths && attrMonths.length > 0 ? attrMonths : parsed.months);

        setTimeRangeInput(parsed.time);

        if (parsed.dayWise) {
          setDayWiseHours(parsed.dayWise);
        } else {
          const defaultDayWise: Record<string, string> = {};
          const parsedDays = attr.operatingDays && attr.operatingDays.length > 0 ? attr.operatingDays : parsed.days;
          parsedDays.forEach(d => {
            defaultDayWise[d] = parsed.time;
          });
          setDayWiseHours(defaultDayWise);
        }

        if (parsed.monthWise && Object.keys(parsed.monthWise).length > 0) {
          setMonthWiseHours(parsed.monthWise);
        } else {
          const defaultMonthWise: Record<string, string> = {};
          const parsedMonths = attrMonths && attrMonths.length > 0 ? attrMonths : parsed.months;
          parsedMonths.forEach((m: string) => {
            defaultMonthWise[m] = parsed.time;
          });
          setMonthWiseHours(defaultMonthWise);
        }

        const initialHighlights = (attr.highlights && attr.highlights.length > 0)
          ? attr.highlights
          : (attr.id === 'ams-rijksmuseum'
            ? [
                'Skip-the-line entry to the Rijksmuseum.',
                'View masterpieces by Rembrandt, Vermeer, and other Dutch masters.',
                'See the famous The Night Watch.',
                'Explore Dutch art and history at your own pace.',
                'Learn fascinating stories behind the museum\'s collection.',
                'Enjoy a memorable cultural experience in Amsterdam.'
              ]
            : attr.id === 'ams-van-gogh'
            ? [
                'Enjoy skip-the-line entry for a hassle-free visit.',
                'Admire the iconic masterpieces of Vincent van Gogh.',
                'Explore the museum at your own pace.',
                'Learn about Van Gogh\'s artistic techniques, influences, and inspirations.',
                'Experience a smooth, engaging, and enriching museum visit.'
              ]
            : attr.id === 'lis-jeronimos'
            ? [
                'Enjoy entry to the magnificent Jerónimos Monastery, a masterpiece of Portuguese architecture.',
                'Admire the stunning Manueline-style design, renowned for its intricate stone carvings and maritime motifs.',
                'Explore the beautiful cloisters, considered among the finest in Europe.',
                'Learn about Portugal’s Age of Discovery and the monastery’s historical significance.',
                'Visit the tombs of renowned figures, including Vasco da Gama and Luís de Camões.',
                'Discover a Jerónimos Monastery UNESCO World Heritage Site that reflects Portugal’s rich cultural heritage.',
                'Explore the monument at your own pace and enjoy a memorable journey through history.'
              ]
            : DEFAULT_STANDARD_HIGHLIGHTS);
        setHighlightsInput(initialHighlights.join("\n"));
        setIncludedInput((attr.included || []).join("\n"));
        setIsPopular(attr.isPopular ?? false);
        setFastTrack(attr.fastTrack ?? false);
        setIsAvailable(attr.isAvailable !== false);
        setLeadTimeEnabled(attr.leadTimeEnabled ?? false);
        setLeadTimeValue(attr.leadTimeValue ?? 24);
        setLeadTimeUnit(attr.leadTimeUnit ?? 'hours');
        setAllowLastMinuteBooking(attr.allowLastMinuteBooking ?? false);

        // Booking Mode & Affiliate Details
        setBookingMode(attr.bookingMode || "manual");
        setAffiliateVendor(attr.affiliateConfig?.vendorName || "");
        setAffiliateUrl(attr.affiliateConfig?.affiliateUrl || "");
        setAffiliateProductId(attr.affiliateConfig?.affiliateProductId || "");
        setAffiliateTrackingParams(attr.affiliateConfig?.trackingParams || "");
        setAffiliateRedirectBehavior(attr.affiliateConfig?.redirectBehavior || "new_tab");
        setAffiliateClickCount(attr.affiliateConfig?.clickCount || 0);
        setAffiliateLastClickedAt(attr.affiliateConfig?.lastClickedAt || "");

        const urls = attr.galleryUrls && attr.galleryUrls.length > 0 
          ? attr.galleryUrls 
          : (attr.imageUrl ? [attr.imageUrl] : []);
        setGalleryUrls(urls);
        setVideoUrl(attr.videoUrl || "");
        setIsReordering(false);

        if (attr.variants && attr.variants.length > 0) {
          const loadedVariants: Variant[] = attr.variants.map((v) => ({
            ...v,
            bookingMode: v.bookingMode || attr.bookingMode || "manual",
            affiliateUrl: v.affiliateUrl || v.affiliateConfig?.affiliateUrl || attr.affiliateConfig?.affiliateUrl || "",
            affiliateConfig: v.affiliateConfig || (v.bookingMode === 'affiliate' || attr.bookingMode === 'affiliate' ? {
              vendorName: attr.affiliateConfig?.vendorName || "GetYourGuide",
              affiliateUrl: v.affiliateUrl || attr.affiliateConfig?.affiliateUrl || "",
              affiliateProductId: attr.affiliateConfig?.affiliateProductId || "",
              trackingParams: attr.affiliateConfig?.trackingParams || "",
              redirectBehavior: attr.affiliateConfig?.redirectBehavior || "new_tab",
              clickCount: attr.affiliateConfig?.clickCount || 0,
              lastClickedAt: attr.affiliateConfig?.lastClickedAt
            } : undefined)
          }));
          setVariants(loadedVariants);
        } else {
          const cleanName = (attr.name || "").includes(':') 
            ? (attr.name || "").split(':')[0] 
            : (attr.name || "").replace(/Entrance Tickets|Entrance Ticket|Tickets|Ticket/gi, '').trim();

          const basePriceVal = attr.price || 20;

          const generated: Variant[] = [
            {
              id: `var-general-${Date.now()}-1`,
              name: "General Admission Entrance Ticket",
              agePolicy: "All Ages",
              notes: "Timed entry slots guarantee immediate access without waiting.",
              priceIncludes: `Admission to ${cleanName} permanent collection.`,
              otherDetails: "Instant mobile voucher confirmation.",
              rules: [
                {
                  id: `rule-gen-${Date.now()}-1`,
                  date: new Date().toISOString().split('T')[0],
                  timeSlot: "11:00 AM",
                  price: basePriceVal,
                  inventory: 150
                }
              ]
            },
            {
              id: `var-nonstop-${Date.now()}-2`,
              name: "Non-stop 2-Day Explorer Pass",
              agePolicy: "All Ages",
              notes: "Experience two days of unrestricted exploration.",
              priceIncludes: "Fast-track admission past standard queues.",
              otherDetails: "Flexible 48 Hours validity.",
              rules: [
                {
                  id: `rule-ns-${Date.now()}-2`,
                  date: new Date().toISOString().split('T')[0],
                  timeSlot: "11:00 AM",
                  price: Math.round(basePriceVal * 1.6),
                  inventory: 100
                }
              ]
            },
            {
              id: `var-7day-${Date.now()}-3`,
              name: "2-Day Explorer Pass (Valid 7 Days)",
              agePolicy: "All Ages",
              notes: "Perfect for paced discovery of temporary galleries.",
              priceIncludes: "Visit twice at any time within a 7-day period.",
              otherDetails: "7 Days Validity from first use.",
              rules: [
                {
                  id: `rule-7d-${Date.now()}-3`,
                  date: new Date().toISOString().split('T')[0],
                  timeSlot: "11:00 AM",
                  price: Math.round(basePriceVal * 1.45),
                  inventory: 80
                }
              ]
            }
          ];
          setVariants(generated);
        }
      }
    } else if (isNewRoute) {
      if (loadedIdRef.current === "__new__") return;
      loadedIdRef.current = "__new__";
      setEditingAttraction(null);
      setProductStatus("active");
      setSeoTitle("");
      setSeoDescription("");
      setCustomSlug("");
      setActiveTab("Primary");
      setAssignedProductId(generateUniqueProductId(attractions));
      setName("");
      setLocation("");
      
      const defaultRegion = "Europe";
      setRegion(defaultRegion);
      const countries = getCountriesForRegion(defaultRegion);
      const defaultCountry = countries[0] || "";
      setCountry(defaultCountry);
      const cities = defaultCountry ? getCitiesForCountry(defaultRegion, defaultCountry) : [];
      const defaultCity = cities[0] || "";
      setCity(defaultCity);

      const { subRegion: sub, state: defaultState } = getSubRegionAndState(defaultRegion, defaultCountry, defaultCity);
      setSubRegion(sub);
      setState(defaultState);

      const geoDefaults = getDefaultTimezoneAndCurrency(defaultCity, defaultCountry);
      setTimezone(geoDefaults.timezone);
      setCurrencyCode(geoDefaults.currency);

      setCategory("Museum");
      setPrice("");
      setDiscountPrice("");
      setCapacity(500);
      setCapacityType("custom");
      setSupplier("Local Operator");
      setImageUrl("https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80");
      setDescription("");
      setDuration("2-3 hours");
      setOpeningHours("Daily: 09:00 - 18:00");
      const initDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
      setSelectedDays(initDays);
      const defaultDayWise: Record<string, string> = {};
      initDays.forEach(d => defaultDayWise[d] = "09:00 - 18:00");
      setDayWiseHours(defaultDayWise);
      setSelectedMonths([]);
      setMonthWiseHours({});
      setTimeRangeInput("09:00 - 18:00");
      setIsDaysDropdownOpen(false);
      setHighlightsInput(DEFAULT_STANDARD_HIGHLIGHTS.join("\n"));
      setIncludedInput("");
      setIsPopular(false);
      setFastTrack(false);
      setIsAvailable(true);
      setLeadTimeEnabled(false);
      setLeadTimeValue(24);
      setLeadTimeUnit('hours');
      setAllowLastMinuteBooking(false);
      setBookingMode("manual");
      setAffiliateVendor("");
      setAffiliateUrl("");
      setAffiliateProductId("");
      setAffiliateTrackingParams("");
      setAffiliateRedirectBehavior("new_tab");
      setAffiliateClickCount(0);
      setAffiliateLastClickedAt("");
      setGalleryUrls([]);
      setVideoUrl("");
      setIsReordering(false);
      setVariants([]);
    } else {
      loadedIdRef.current = null;
    }
  }, [id, isEditRoute, isNewRoute, attractions]);

  const updateGlobalHoursString = (months: string[], days: string[], mHours: Record<string, string>, dHours: Record<string, string>) => {
    const parts = [];
    months.forEach(m => parts.push(`${m}: ${mHours[m] || "09:00 - 18:00"}`));
    days.forEach(d => parts.push(`${d}: ${dHours[d] || "09:00 - 18:00"}`));
    setOpeningHours(parts.join("\n"));
  };

  const handleDayToggle = (day: string) => {
    setSelectedDays(prev => {
      let updated: string[];
      if (prev.includes(day)) {
        updated = prev.filter(d => d !== day);
      } else {
        updated = [...prev, day];
      }
      
      const orderedDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        .filter(d => updated.includes(d));
      
      updateGlobalHoursString(selectedMonths, orderedDays, monthWiseHours, dayWiseHours);
      return orderedDays;
    });
  };

  const handleMonthToggle = (month: string) => {
    setSelectedMonths(prev => {
      let updated: string[];
      if (prev.includes(month)) {
        updated = prev.filter(m => m !== month);
      } else {
        updated = [...prev, month];
      }
      const orderedMonths = MONTHS_OF_YEAR.filter(m => updated.includes(m));
      updateGlobalHoursString(orderedMonths, selectedDays, monthWiseHours, dayWiseHours);
      return orderedMonths;
    });
  };

  const handleSelectPresetMonths = (presetType: "all" | "summer" | "winter" | "none") => {
    let updated: string[] = [];
    if (presetType === "all") {
      updated = [...MONTHS_OF_YEAR];
    } else if (presetType === "summer") {
      updated = ["June", "July", "August"];
    } else if (presetType === "winter") {
      updated = ["December", "January", "February"];
    }
    setSelectedMonths(updated);
    updateGlobalHoursString(updated, selectedDays, monthWiseHours, dayWiseHours);
  };

  const handleTimeRangeChange = (newVal: string) => {
    setTimeRangeInput(newVal);
    updateGlobalHoursString(selectedMonths, selectedDays, monthWiseHours, dayWiseHours);
  };

  const handleSelectPresetDays = (presetType: "all" | "weekdays" | "weekends" | "none") => {
    let updated: string[] = [];
    if (presetType === "all") {
      updated = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    } else if (presetType === "weekdays") {
      updated = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    } else if (presetType === "weekends") {
      updated = ["Saturday", "Sunday"];
    }
    
    setSelectedDays(updated);
    updateGlobalHoursString(selectedMonths, updated, monthWiseHours, dayWiseHours);
  };

  const handleAddUrlToGallery = () => {
    if (!newUrlInput.trim()) return;
    const url = newUrlInput.trim();
    setGalleryUrls((prev) => {
      if (prev.includes(url)) return prev;
      return [url, ...prev];
    });
    setImageUrl(url);
    setNewUrlInput("");
  };

  const [isGalleryDragging, setIsGalleryDragging] = useState(false);
  const [draggedGalleryIndex, setDraggedGalleryIndex] = useState<number | null>(null);
  const [showGalleryUrlInput, setShowGalleryUrlInput] = useState(false);

  const handleMultipleGalleryFiles = async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    setFailedGalleryUploads([]);
    setGalleryUploadProgress({ current: 0, total: fileList.length, percent: 5 });

    try {
      showLoader();
      const recordId = editingAttraction?.id || name.trim() || 'draft-attraction';
      const results = await uploadMultipleMediaFiles(fileList, {
        bucket: 'attraction-photos',
        folder: 'gallery',
        relatedRecordType: 'attraction',
        relatedRecordId: recordId,
        maxWidth: 1400,
        maxHeight: 950,
        quality: 0.85,
        onFileProgress: (index, _file, percent) => {
          const overall = Math.round(((index + percent / 100) / fileList.length) * 100);
          setGalleryUploadProgress({
            current: Math.min(index + 1, fileList.length),
            total: fileList.length,
            percent: Math.min(100, Math.max(5, overall)),
          });
        },
      });

      const valid = results
        .map((item) => item.url)
        .filter((u): u is string => Boolean(u));
      const failed = results
        .filter((item) => !item.url)
        .map((item) => ({ file: item.file, error: item.error || `Failed to upload "${item.file.name}"` }));
      if (valid.length > 0) {
        setGalleryUrls((prev) => [...valid, ...prev.filter((u) => !valid.includes(u))]);
        if (!imageUrl || imageUrl.trim() === "") {
          setImageUrl(valid[0]);
        }
      }

      if (failed.length > 0) {
        setFailedGalleryUploads(failed);
        triggerInventoryToast(
          valid.length > 0
            ? `Uploaded ${valid.length} image(s); ${failed.length} failed. Click Retry Failed to re-upload.`
            : `Failed to upload ${failed.length} image(s): ${failed[0].error}`,
          "error"
        );
      } else if (valid.length > 0) {
        triggerInventoryToast(
          `Uploaded ${valid.length} gallery image${valid.length === 1 ? '' : 's'} permanently to Supabase Storage.`,
          "success"
        );
      }
    } catch (err: any) {
      console.error("Error uploading images in inventory:", err);
      triggerInventoryToast(err?.message || "Failed to upload gallery images to Supabase Storage.", "error");
    } finally {
      hideLoader();
      setGalleryUploadProgress(null);
    }
  };

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleMultipleGalleryFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleGalleryDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsGalleryDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleMultipleGalleryFiles(e.dataTransfer.files);
    }
  };

  const handleCardDragStart = (index: number) => {
    setDraggedGalleryIndex(index);
  };

  const handleCardDragOver = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedGalleryIndex === null || draggedGalleryIndex === targetIndex) return;
    setGalleryUrls((prev) => {
      const copy = [...prev];
      const movedItem = copy.splice(draggedGalleryIndex, 1)[0];
      copy.splice(targetIndex, 0, movedItem);
      return copy;
    });
    setDraggedGalleryIndex(targetIndex);
  };

  const handleCardDragEnd = () => {
    setDraggedGalleryIndex(null);
  };

  const moveLeft = (index: number) => {
    if (index === 0) return;
    setGalleryUrls((prev) => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  };

  const moveRight = (index: number) => {
    if (index === galleryUrls.length - 1) return;
    setGalleryUrls((prev) => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  };

  const deleteGalleryItem = (index: number) => {
    setGalleryUrls((prev) => prev.filter((_, i) => i !== index));
  };

  // Extract statistics in real-time
  const stats = useMemo(() => {
    const total = attractions.length;
    const avgPrice = total > 0 ? attractions.reduce((acc, curr) => acc + curr.price, 0) / total : 0;
    const promotions = attractions.filter(a => a.discountPrice !== undefined && a.discountPrice > 0).length;
    const lowCapacity = attractions.filter(a => !a.noCapacityLimit && (a.maxGroupSize || 500) < 150).length;
    const manualCount = attractions.filter(a => {
      if (a.variants && a.variants.length > 0) {
        return a.variants.some(v => v?.bookingMode !== 'affiliate');
      }
      return a.bookingMode !== 'affiliate';
    }).length;
    const affiliateCount = attractions.filter(a => {
      if (a.variants && a.variants.length > 0) {
        return a.variants.some(v => v?.bookingMode === 'affiliate');
      }
      return a.bookingMode === 'affiliate';
    }).length;
    const totalAffiliateClicks = attractions.reduce((sum, a) => {
      const topClicks = a.affiliateConfig?.clickCount || 0;
      const variantClicks = (a.variants || []).reduce((vSum, v) => vSum + (v?.affiliateConfig?.clickCount || 0), 0);
      return sum + topClicks + variantClicks;
    }, 0);

    const activeCount = attractions.filter(a => a.isAvailable !== false).length;
    const unavailableCount = attractions.filter(a => a.isAvailable === false).length;

    return {
      total,
      activeCount,
      unavailableCount,
      avgPrice,
      promotions,
      lowCapacity,
      manualCount,
      affiliateCount,
      totalAffiliateClicks
    };
  }, [attractions]);

  // Extract all categories dynamically for filter options
  const categories = useMemo(() => {
    const cats = new Set(attractions.map((a) => a.category).filter(Boolean));
    return ["All", ...Array.from(cats)];
  }, [attractions]);

  // Synchronized Regions & Destinations catalog aligned across Frontend & Backend
  const syncedGeoCatalog = useMemo(
    () => buildSyncedGeographyCatalog([], { baseAttractions: attractions }),
    [attractions]
  );

  const regions = syncedGeoCatalog.regions;

  const locations = useMemo(
    () => syncedGeoCatalog.getDestinationsForRegion(selectedRegion),
    [syncedGeoCatalog, selectedRegion]
  );

  // Preset popular categories for easy selection
  const categoryPresets = ["Museum", "Landmark", "Cruise", "Architecture", "Food & Drink", "Adventure", "Day Tour", "Nature"];

  // Handle opening modal for adding new activity
  const handleAddClick = () => {
    navigate("/inventory/new");
  };

  // Handle opening modal for editing an activity
  const handleEditClick = (attr: Attraction) => {
    navigate(`/inventory/edit/${attr.id}`);
  };

  // Duplicate an existing product as a new draft
  const handleDuplicateProduct = () => {
    if (!editingAttraction) return;
    const newId = generateUniqueProductId(attractions);
    const clonedName = `${name || editingAttraction.name} (Copy)`;
    const cloned: Attraction = {
      ...editingAttraction,
      id: newId,
      productId: newId,
      name: clonedName,
      isAvailable: false,
      rating: 5.0,
      reviewsCount: 0,
      customSlug: undefined,
      galleryUrls: [...galleryUrls],
      variants: [...variants],
    };
    const updated = [cloned, ...attractions];
    setAttractions(updated);
    syncCustomAttractions(updated);
    fetch(resolveApiUrl("/api/inventory/attractions"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify(cloned)
    }).catch(() => {});
    loadedIdRef.current = null;
    navigate(`/inventory/edit/${newId}`);
  };

  // Handle opening quick highlights editor directly from catalogue table
  const handleOpenQuickHighlights = (attr: Attraction) => {
    setQuickHighlightsAttr(attr);
    const existing = (attr.highlights && attr.highlights.length > 0)
      ? attr.highlights
      : (attr.id === 'ams-rijksmuseum'
        ? [
            'Skip-the-line entry to the Rijksmuseum.',
            'View masterpieces by Rembrandt, Vermeer, and other Dutch masters.',
            'See the famous The Night Watch.',
            'Explore Dutch art and history at your own pace.',
            'Learn fascinating stories behind the museum\'s collection.',
            'Enjoy a memorable cultural experience in Amsterdam.'
          ]
        : attr.id === 'ams-van-gogh'
        ? [
            'Enjoy skip-the-line entry for a hassle-free visit.',
            'Admire the iconic masterpieces of Vincent van Gogh.',
            'Explore the museum at your own pace.',
            'Learn about Van Gogh\'s artistic techniques, influences, and inspirations.',
            'Experience a smooth, engaging, and enriching museum visit.'
          ]
        : attr.id === 'lis-jeronimos'
        ? [
            'Enjoy entry to the magnificent Jerónimos Monastery, a masterpiece of Portuguese architecture.',
            'Admire the stunning Manueline-style design, renowned for its intricate stone carvings and maritime motifs.',
            'Explore the beautiful cloisters, considered among the finest in Europe.',
            'Learn about Portugal’s Age of Discovery and the monastery’s historical significance.',
            'Visit the tombs of renowned figures, including Vasco da Gama and Luís de Camões.',
            'Discover a Jerónimos Monastery UNESCO World Heritage Site that reflects Portugal’s rich cultural heritage.',
            'Explore the monument at your own pace and enjoy a memorable journey through history.'
          ]
        : DEFAULT_STANDARD_HIGHLIGHTS);
    setQuickHighlightsList([...existing]);
    setQuickHighlightNewText("");
  };

  const handleSaveQuickHighlights = () => {
    if (!quickHighlightsAttr) return;
    const cleanHighlights = quickHighlightsList.map(h => h.trim()).filter(Boolean);
    const updatedAttr: Attraction = {
      ...quickHighlightsAttr,
      highlights: cleanHighlights
    };
    const updatedList = attractions.map(a => a.id === quickHighlightsAttr.id ? updatedAttr : a);
    const cleanList = deduplicateAttractions(updatedList);
    setAttractions(cleanList);
    syncCustomAttractions(cleanList);
    setQuickHighlightsAttr(null);
  };

  // Handle delete operation
  const handleDeleteClick = (id: string) => {
    const itemToDelete = attractions.find((a) => a.id === id);
    setConfirmDialog({
      title: "Delete Activity?",
      message: `Are you sure you want to delete "${itemToDelete?.name || "this attraction"}"? This will instantly sync with the main website catalogue.`,
      confirmLabel: "Delete Activity",
      variant: "danger",
      onConfirm: () => {
        if (itemToDelete) {
          registerUsedProductId(itemToDelete.id);
          if (itemToDelete.productId) registerUsedProductId(itemToDelete.productId);
          registerUsedProductId(getDisplayProductId(itemToDelete));
        }
        const updated = attractions.filter((a) => a.id !== id);
        setAttractions(updated);
        syncCustomAttractions(updated);
        fetch(resolveApiUrl(`/api/inventory/attractions/${encodeURIComponent(id)}`), {
          method: "DELETE",
          credentials: "include",
          cache: "no-store",
          headers: { "X-Requested-With": "XMLHttpRequest" },
        })
          .then((res) => {
            if (res.ok) {
              void import("../../utils/adminConfigClient").then(({ broadcastLocalSiteUpdate }) => {
                broadcastLocalSiteUpdate({
                  type: "attractions",
                  section: "attractions",
                  updatedAt: new Date().toISOString(),
                  payload: { deletedId: id },
                });
              });
            } else {
              triggerInventoryToast("Deleted locally, but server sync returned an error. Please check your admin session.", "error");
            }
          })
          .catch(() => {
            triggerInventoryToast("Deleted locally, but could not reach the server to sync.", "error");
          });
        setConfirmDialog(null);
        triggerInventoryToast("Activity deleted and catalog synced.", "success");
      }
    });
  };

  // Toggle available/unavailable status
  const handleToggleAvailability = (id: string) => {
    const updatedList = attractions.map((a) => {
      if (a.id === id) {
        return { ...a, isAvailable: a.isAvailable === false ? true : false };
      }
      return a;
    });
    setAttractions(updatedList);
    syncCustomAttractions(updatedList);
  };

  // Upload primary attraction cover image to Supabase Storage "attractions" bucket
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      showLoader();
      const uploadedUrl = await uploadAndOptimizeImage(file, 1400, 950, 0.85, {
        bucket: 'attractions',
        folder: 'covers',
        relatedRecordType: 'attraction',
        relatedRecordId: editingAttraction?.id || name.trim() || 'draft-attraction',
      });
      if (uploadedUrl) {
        setImageUrl(uploadedUrl);
        setGalleryUrls((prev) => (prev.includes(uploadedUrl) ? prev : [uploadedUrl, ...prev]));
        triggerInventoryToast("Cover image uploaded permanently to Supabase Storage.", "success");
      }
    } catch (err: any) {
      console.error("Error uploading attraction cover image:", err);
      triggerInventoryToast(err?.message || "Failed to upload cover image.", "error");
    } finally {
      hideLoader();
      e.target.value = "";
    }
  };

  // Upload activity showcase video permanently to Supabase Storage "attractions/videos"
  const uploadActivityVideoFile = async (file: File) => {
    setUploadingVideo(true);
    setVideoUploadProgress(5);
    setVideoUploadError(null);
    setLastFailedVideoFile(null);
    try {
      const uploadedUrl = await uploadMediaFile(file, {
        bucket: 'attractions',
        folder: 'videos',
        relatedRecordType: 'attraction',
        relatedRecordId: editingAttraction?.id || name.trim() || 'draft-attraction',
        onProgress: (pct) => setVideoUploadProgress(pct),
      });
      if (uploadedUrl) {
        setVideoUrl(uploadedUrl);
        setVideoUploadProgress(100);
        triggerInventoryToast("Activity video uploaded permanently to Supabase Storage.", "success");
      }
    } catch (err: any) {
      console.error("Error uploading activity video:", err);
      const msg = err?.message || "Failed to upload activity video.";
      setVideoUploadError(msg);
      setLastFailedVideoFile(file);
      triggerInventoryToast(msg, "error");
    } finally {
      setUploadingVideo(false);
      setVideoUploadProgress(0);
    }
  };

  const handleActivityVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadActivityVideoFile(file);
    e.target.value = "";
  };

  // Preset image URLs picker
  const handlePresetImageSelect = (url: string) => {
    setImageUrl(url);
    setGalleryUrls((prev) => {
      if (prev.includes(url)) return prev;
      return [...prev, url];
    });
  };

  // Handle saving changes
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const canPersist = editingAttraction ? allowEditActivity : allowCreateActivity;
    if (!canPersist) {
      triggerInventoryToast("You do not have permission to save activity changes.", "error");
      return;
    }

    if (!name.trim()) {
      setActiveTab("Primary");
      triggerInventoryToast("Activity Name is required.", "error");
      return;
    }
    if (!city.trim()) {
      setActiveTab("Primary");
      triggerInventoryToast("City is required.", "error");
      return;
    }
    if (!imageUrl.trim()) {
      setActiveTab("Gallery");
      triggerInventoryToast("Image URL or uploaded cover image is required.", "error");
      return;
    }

    // Variant-Level Booking Mode Validations
    for (const v of variants) {
      if (v.bookingMode === 'affiliate') {
        const vUrl = (v.affiliateConfig?.affiliateUrl || v.affiliateUrl || '').trim();
        if (!vUrl) {
          setActiveTab("Variants");
          setEditingVariantId(v.id);
          triggerInventoryToast(`Variant "${v.name}" is in Affiliate Mode but has no booking URL. Please enter the partner URL.`, "error");
          return;
        }
        if (!isValidAffiliateUrl(vUrl)) {
          setActiveTab("Variants");
          setEditingVariantId(v.id);
          triggerInventoryToast(`Affiliate URL for "${v.name}" must start with http:// or https:// (or dynamic placeholders).`, "error");
          return;
        }
      }
    }

    // Validation for Manual Mode (applicable if variants operate in manual mode)
    const hasManualVariants = variants.length === 0 || variants.some(v => v.bookingMode !== 'affiliate');
    if (hasManualVariants) {
      if (!price || Number(price) <= 0) {
        setActiveTab("Primary");
        triggerInventoryToast("Valid original price is required for Manual Booking activities/variants.", "error");
        return;
      }
      const hasOperatingDays = selectedDays && selectedDays.length > 0;
      const hasVariantRules = variants && variants.length > 0 && variants.some(v => v.rules && v.rules.length > 0);
      if (!hasOperatingDays && !hasVariantRules) {
        setActiveTab("Primary");
        triggerInventoryToast("Configure at least one operating day or variant inventory rule before saving.", "error");
        return;
      }
    }

    setShowSaveConfirm(true);
  };

  const executeSave = async () => {
    setIsSavingConfirm(true);
    showLoader();
    try {
      await new Promise(resolve => setTimeout(resolve, 600));
    const highlights = highlightsInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const included = includedInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const finalProductId = editingAttraction
      ? (editingAttraction.productId || getDisplayProductId(editingAttraction))
      : (assignedProductId || generateUniqueProductId(attractions));

    registerUsedProductId(finalProductId);

    // Normalize and persist variant-level configuration
    const normalizedVariants: Variant[] = variants.map(v => {
      const mode: BookingMode = v.bookingMode || 'manual';
      if (mode === 'affiliate') {
        const affUrl = (v.affiliateConfig?.affiliateUrl || v.affiliateUrl || '').trim();
        return {
          ...v,
          bookingMode: 'affiliate' as BookingMode,
          affiliateUrl: affUrl,
          affiliateConfig: {
            vendorName: v.affiliateConfig?.vendorName?.trim() || "GetYourGuide",
            affiliateUrl: affUrl,
            affiliateProductId: v.affiliateConfig?.affiliateProductId?.trim() || undefined,
            trackingParams: v.affiliateConfig?.trackingParams?.trim() || undefined,
            redirectBehavior: v.affiliateConfig?.redirectBehavior || "new_tab",
            clickCount: v.affiliateConfig?.clickCount || 0,
            lastClickedAt: v.affiliateConfig?.lastClickedAt
          }
        };
      }
      return {
        ...v,
        bookingMode: 'manual' as BookingMode,
        affiliateUrl: undefined,
        affiliateConfig: undefined
      };
    });

    const isAllAffiliate = normalizedVariants.length > 0 && normalizedVariants.every(v => v.bookingMode === 'affiliate');
    const firstAffiliate = normalizedVariants.find(v => v.bookingMode === 'affiliate');

    const effectiveImageUrl = imageUrl.trim() || (galleryUrls && galleryUrls[0]) || "";

    const attractionData: Attraction = {
      id: editingAttraction ? editingAttraction.id : finalProductId,
      productId: finalProductId,
      name: name.trim(),
      location: location.trim() || `${city.trim()}, ${region}`,
      city: city.trim(),
      region,
      subRegion,
      country,
      state,
      category: category.trim() || "Activity",
      rating: editingAttraction ? editingAttraction.rating : 4.8,
      reviewsCount: editingAttraction ? editingAttraction.reviewsCount : 12,
      price: price ? Number(price) : 0,
      discountPrice: discountPrice ? Number(discountPrice) : undefined,
      imageUrl: effectiveImageUrl,
      isPopular,
      fastTrack,
      isAvailable: productStatus === "active",
      description: description.trim(),
      highlights,
      included,
      duration: duration.trim() || "Flexible",
      openingHours: openingHours.trim() || "Daily",
      operatingDays: selectedDays,
      operatingMonths: selectedMonths,
      maxGroupSize: capacityType === "no-limit" ? undefined : Number(capacity),
      noCapacityLimit: capacityType === "no-limit",
      provider: supplier.trim() || (isAllAffiliate ? (firstAffiliate?.affiliateConfig?.vendorName || "Partner Vendor") : "Local Operator"),
      timezone: timezone.trim() || "GMT Standard Time",
      currency: currencyCode.trim() || "EUR",
      leadTimeEnabled,
      leadTimeValue: Number(leadTimeValue),
      leadTimeUnit,
      allowLastMinuteBooking,
      variants: normalizedVariants,
      galleryUrls,
      videoUrl: videoUrl.trim() || undefined,
      bookingMode: isAllAffiliate ? 'affiliate' : 'manual',
      affiliateConfig: firstAffiliate?.affiliateConfig ? { ...firstAffiliate.affiliateConfig } : undefined,
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      customSlug: customSlug.trim().replace(/^-+|-+$/g, '') || undefined,
    };

    let updatedList: Attraction[];
    if (editingAttraction) {
      updatedList = attractions.map((a) => (a.id === editingAttraction.id ? attractionData : a));
    } else {
      updatedList = [attractionData, ...attractions];
    }

    const cleanList = deduplicateAttractions(updatedList);
    setAttractions(cleanList);
    syncCustomAttractions(cleanList);
    try {
      const saveResp = await fetch(resolveApiUrl("/api/inventory/attractions"), {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify(attractionData)
      });
      if (!saveResp.ok) {
        let errMessage = `Failed to publish attraction to the live server (HTTP ${saveResp.status}).`;
        try {
          const errJson = await saveResp.json();
          if (errJson?.error) errMessage = errJson.error;
        } catch {
          // Non-JSON response
        }
        triggerInventoryToast(errMessage, "error");
        return;
      }
      void import("../../utils/adminConfigClient").then(({ broadcastLocalSiteUpdate }) => {
        broadcastLocalSiteUpdate({
          type: "attractions",
          section: "attractions",
          updatedAt: new Date().toISOString(),
        });
      });
    } catch {
      triggerInventoryToast("Could not connect to the backend server to publish attraction changes.", "error");
      return;
    }
    loadedIdRef.current = null;
    setShowSaveConfirm(false);
    triggerInventoryToast("Attraction saved and published live to the website.", "success");
    navigate("/inventory");
    } finally {
      hideLoader();
      setIsSavingConfirm(false);
    }
  };

  // Change sort configuration
  const handleSort = (field: "name" | "price" | "capacity" | "rating") => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
  };

  // Filter & sort list
  const filteredAndSortedAttractions = useMemo(() => {
    let result = attractions.filter((attr) => {
      const matchesSearch =
        attr.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        attr.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
        attr.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
        attr.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        getDisplayProductId(attr).toLowerCase().includes(searchQuery.toLowerCase()) ||
        attr.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (attr.provider || "").toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = selectedCategory === "All" || attr.category === selectedCategory;
      const matchesRegion = selectedRegion === "All" || attr.region === selectedRegion;
      const matchesLocation = selectedLocation === "All" || attr.city === selectedLocation;
      const matchesBookingMode =
        bookingModeFilter === "all" ||
        (bookingModeFilter === "manual" && (
          (attr.variants && attr.variants.length > 0)
            ? attr.variants.some(v => v?.bookingMode !== "affiliate")
            : (attr.bookingMode === "manual" || !attr.bookingMode)
        )) ||
        (bookingModeFilter === "affiliate" && (
          (attr.variants && attr.variants.length > 0)
            ? attr.variants.some(v => v?.bookingMode === "affiliate")
            : (attr.bookingMode === "affiliate")
        ));

      let matchesStatus = true;
      if (statusTab === 'active') {
        matchesStatus = attr.isAvailable !== false;
      } else if (statusTab === 'unavailable') {
        matchesStatus = attr.isAvailable === false;
      } else if (statusTab === 'deals') {
        matchesStatus = Boolean(attr.discountPrice && attr.discountPrice > 0);
      } else if (statusTab === 'manual') {
        matchesStatus = (attr.variants && attr.variants.length > 0)
          ? attr.variants.some(v => v?.bookingMode !== "affiliate")
          : (attr.bookingMode === "manual" || !attr.bookingMode);
      } else if (statusTab === 'affiliate') {
        matchesStatus = (attr.variants && attr.variants.length > 0)
          ? attr.variants.some(v => v?.bookingMode === "affiliate")
          : (attr.bookingMode === "affiliate");
      }

      return matchesSearch && matchesCategory && matchesRegion && matchesLocation && matchesBookingMode && matchesStatus;
    });

    // Sort result
    result.sort((a, b) => {
      let comparison = 0;
      if (sortBy === "name") {
        comparison = a.name.localeCompare(b.name);
      } else if (sortBy === "price") {
        const actualA = a.discountPrice || a.price;
        const actualB = b.discountPrice || b.price;
        comparison = actualA - actualB;
      } else if (sortBy === "capacity") {
        const capA = a.noCapacityLimit ? Infinity : (a.maxGroupSize || 500);
        const capB = b.noCapacityLimit ? Infinity : (b.maxGroupSize || 500);
        comparison = capA - capB;
      } else if (sortBy === "rating") {
        comparison = (a.rating || 0) - (b.rating || 0);
      }

      return sortOrder === "asc" ? comparison : -comparison;
    });

    return result;
  }, [attractions, searchQuery, selectedCategory, selectedRegion, selectedLocation, bookingModeFilter, statusTab, sortBy, sortOrder]);

  // Reset page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, selectedRegion, selectedLocation, bookingModeFilter, statusTab, sortBy, sortOrder]);

  // Derived Pagination
  const totalPages = Math.ceil(filteredAndSortedAttractions.length / itemsPerPage);
  const paginatedAttractions = filteredAndSortedAttractions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Bulk selection and action handlers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedProductIds(paginatedAttractions.map(a => a.id));
    } else {
      setSelectedProductIds([]);
    }
  };

  const handleToggleRowSelection = (id: string) => {
    setSelectedProductIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleBulkSetAvailability = (available: boolean) => {
    if (selectedProductIds.length === 0) return;
    const updated = attractions.map(a => {
      if (selectedProductIds.includes(a.id)) {
        return { ...a, isAvailable: available };
      }
      return a;
    });
    setAttractions(updated);
    syncCustomAttractions(updated);
    setSelectedProductIds([]);
  };

  const handleBulkDelete = () => {
    if (selectedProductIds.length === 0) return;
    const count = selectedProductIds.length;
    setConfirmDialog({
      title: `Delete ${count} Selected ${count === 1 ? "Activity" : "Activities"}?`,
      message: `Are you sure you want to permanently remove ${count} selected ${count === 1 ? "activity" : "activities"} from your catalog? This cannot be undone.`,
      confirmLabel: `Delete ${count} Items`,
      variant: "danger",
      onConfirm: () => {
        const deletedIds = [...selectedProductIds];
        const updated = attractions.filter(a => !selectedProductIds.includes(a.id));
        setAttractions(updated);
        syncCustomAttractions(updated);
        deletedIds.forEach((delId) => {
          fetch(resolveApiUrl(`/api/inventory/attractions/${encodeURIComponent(delId)}`), {
            method: "DELETE",
            credentials: "include",
            cache: "no-store",
            headers: { "X-Requested-With": "XMLHttpRequest" },
          })
            .then((res) => {
              if (res.ok) {
                void import("../../utils/adminConfigClient").then(({ broadcastLocalSiteUpdate }) => {
                  broadcastLocalSiteUpdate({
                    type: "attractions",
                    section: "attractions",
                    updatedAt: new Date().toISOString(),
                    payload: { deletedId: delId },
                  });
                });
              }
            })
            .catch(() => {});
        });
        setSelectedProductIds([]);
        setConfirmDialog(null);
        triggerInventoryToast(`${count} ${count === 1 ? "activity" : "activities"} removed.`, "success");
      }
    });
  };

  const handleCopyTableId = (displayId: string) => {
    navigator.clipboard.writeText(displayId);
    setCopiedTableId(displayId);
    setTimeout(() => setCopiedTableId(null), 2000);
  };

  const handleDuplicateFromTable = (attr: Attraction) => {
    const newId = generateUniqueProductId(attractions);
    const cloned: Attraction = {
      ...attr,
      id: newId,
      productId: newId,
      name: `${attr.name} (Copy)`,
      isAvailable: false,
      rating: 5.0,
      reviewsCount: 0,
      galleryUrls: [...(attr.galleryUrls || [])],
      variants: [...(attr.variants || [])],
    };
    const updated = [cloned, ...attractions];
    setAttractions(updated);
    syncCustomAttractions(updated);
    fetch(resolveApiUrl("/api/inventory/attractions"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify(cloned)
    }).catch(() => {});
  };

  const handleExportProductsCsv = () => {
    if (filteredAndSortedAttractions.length === 0) {
      triggerInventoryToast("No products match the current filters to export.", "error");
      return;
    }
    const headers = [
      "Product ID",
      "Name",
      "City",
      "Region",
      "Category",
      "Booking Mode",
      "Currency",
      "Base Price",
      "Discount Price",
      "Rating",
      "Status",
      "Live URL",
    ];
    const rows = filteredAndSortedAttractions.map((attr) => {
      const vars = (attr.variants || []).filter(Boolean);
      const hasAffiliate = vars.length > 0
        ? vars.some((v) => v?.bookingMode === "affiliate")
        : attr.bookingMode === "affiliate";
      const hasManual = vars.length > 0
        ? vars.some((v) => v?.bookingMode !== "affiliate")
        : attr.bookingMode !== "affiliate";
      const modeLabel = hasAffiliate && hasManual ? "Mixed" : hasAffiliate ? "Affiliate" : "Manual";
      return [
        getDisplayProductId(attr),
        attr.name,
        attr.city,
        attr.region,
        attr.category,
        modeLabel,
        (attr.currency || "EUR").toUpperCase(),
        attr.price.toFixed(2),
        attr.discountPrice && attr.discountPrice > 0 ? attr.discountPrice.toFixed(2) : "",
        String(attr.rating || 4.8),
        attr.isAvailable !== false ? "Active" : "Paused",
        buildLiveSiteUrl(`/attraction/${encodeURIComponent(attr.customSlug || attr.id)}`),
      ];
    });
    exportRowsToCsv("products-catalog.csv", headers, rows);
    triggerInventoryToast(`Exported ${rows.length} product(s) to CSV.`, "success");
  };

  const hasActiveFilters =
    selectedCategory !== "All" ||
    selectedRegion !== "All" ||
    selectedLocation !== "All" ||
    bookingModeFilter !== "all" ||
    statusTab !== "all" ||
    Boolean(searchQuery);

  const handleResetAllFilters = () => {
    setSelectedCategory("All");
    setSelectedRegion("All");
    setSelectedLocation("All");
    setBookingModeFilter("all");
    setStatusTab("all");
    setSearchQuery("");
  };

  const inventoryTable = useMemo(() => {
    const isAllSelected = paginatedAttractions.length > 0 && paginatedAttractions.every(a => selectedProductIds.includes(a.id));
    const isSomeSelected = selectedProductIds.length > 0;
    const currentSortValue = `${sortBy}:${sortOrder}`;

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs relative">
        {/* Status Underline Tabs Bar */}
        <div className="px-4 sm:px-6 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All Products', count: stats.total },
              { id: 'active', label: 'Active', count: stats.activeCount },
              { id: 'unavailable', label: 'Paused', count: stats.unavailableCount },
              { id: 'deals', label: 'Hot Deals', count: stats.promotions },
              { id: 'manual', label: 'Manual', count: stats.manualCount },
              { id: 'affiliate', label: 'Affiliate', count: stats.affiliateCount }
            ].map(tab => {
              const isActive = statusTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusTab(tab.id as any);
                    if (bookingModeFilter !== "all") setBookingModeFilter("all");
                  }}
                  className={`relative flex items-center gap-1.5 py-3.5 text-xs sm:text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-2 -mb-px ${
                    isActive
                      ? 'border-[#0b66f5] text-[#0b66f5] dark:border-sky-400 dark:text-sky-400 font-semibold'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`text-[11px] font-mono tabular-nums ${
                    isActive ? 'text-[#0b66f5]/80 dark:text-sky-400/80 font-semibold' : 'text-slate-400 dark:text-slate-500'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter, Search & Sort Toolbar */}
        <div className="p-3.5 sm:px-6 sm:py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col xl:flex-row gap-2.5 items-stretch xl:items-center justify-between">
          {/* Search Input with Clear Button */}
          <div className="relative flex-1 xl:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, ID, city, or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-slate-50/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg pl-9 pr-8 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/15 focus:border-[#0b66f5] transition-all text-slate-800 dark:text-slate-200 placeholder-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Geography, Category & Sort Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:flex items-center gap-2">
            <select
              value={selectedRegion}
              onChange={(e) => {
                const nextRegion = e.target.value;
                setSelectedRegion(nextRegion);
                if (
                  nextRegion !== "All" &&
                  selectedLocation !== "All" &&
                  !syncedGeoCatalog.doesDestinationMatchRegion(selectedLocation, nextRegion)
                ) {
                  setSelectedLocation("All");
                }
              }}
              aria-label="Filter by region"
              className="w-full xl:w-auto h-9 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium px-2.5 rounded-lg focus:outline-none focus:border-[#0b66f5] cursor-pointer"
            >
              <option value="All">All Regions</option>
              {regions.filter(r => r !== "All").map((reg) => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>

            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              aria-label="Filter by city"
              className="w-full xl:w-auto h-9 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium px-2.5 rounded-lg focus:outline-none focus:border-[#0b66f5] cursor-pointer"
            >
              <option value="All">All Cities</option>
              {locations.filter(l => l !== "All").map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full xl:w-auto h-9 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium px-2.5 rounded-lg focus:outline-none focus:border-[#0b66f5] cursor-pointer"
            >
              <option value="All">All Categories</option>
              {categories.filter(c => c !== "All").map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <select
              value={currentSortValue}
              onChange={(e) => {
                const [field, order] = e.target.value.split(":") as ["name" | "price" | "capacity" | "rating", "asc" | "desc"];
                setSortBy(field);
                setSortOrder(order);
              }}
              aria-label="Sort products"
              className="w-full xl:w-auto h-9 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium px-2.5 rounded-lg focus:outline-none focus:border-[#0b66f5] cursor-pointer"
            >
              <option value="name:asc">Sort: Name (A–Z)</option>
              <option value="name:desc">Sort: Name (Z–A)</option>
              <option value="price:asc">Sort: Price (Low–High)</option>
              <option value="price:desc">Sort: Price (High–Low)</option>
              <option value="rating:desc">Sort: Rating (High–Low)</option>
              <option value="capacity:asc">Sort: Capacity (Low–High)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="col-span-2 sm:col-span-4 xl:col-span-1 h-9 text-xs font-semibold text-[#0b66f5] hover:text-[#0955cf] dark:text-sky-400 px-2.5 rounded-lg hover:bg-blue-50/70 dark:hover:bg-blue-950/30 transition-colors cursor-pointer shrink-0 text-center whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>

      {/* Mobile Stacked Cards Catalogue (< lg) */}
      <div className="lg:hidden">
        {filteredAndSortedAttractions.length === 0 ? (
          <div className="text-center py-14 px-4">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
              <Compass className="w-5 h-5 text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">No products found</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
              {hasActiveFilters
                ? "Try adjusting your search or filter selections."
                : "Add your first product to start managing pricing and availability."}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              {allowCreateActivity && (
                <button
                  type="button"
                  onClick={handleAddClick}
                  className="h-9 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Product</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Select-All & Sort Bar */}
            <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none min-h-[36px]">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer"
                />
                <span>Select Page ({paginatedAttractions.length})</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSort("name")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    sortBy === "name"
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-sky-400 border-blue-200 dark:border-blue-800"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <span>Name</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSort("price")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    sortBy === "price"
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-sky-400 border-blue-200 dark:border-blue-800"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <span>Price</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginatedAttractions.map((attr) => {
                const isSelected = selectedProductIds.includes(attr.id);
                const hasDiscount = attr.discountPrice !== undefined && attr.discountPrice > 0;
                const discountPercent = hasDiscount
                  ? Math.round(((attr.price - attr.discountPrice!) / attr.price) * 100)
                  : 0;
                const displayId = getDisplayProductId(attr);
                const isCopied = copiedTableId === displayId;
                const liveUrl = buildLiveSiteUrl(`/attraction/${encodeURIComponent(attr.customSlug || attr.id)}`);
                const vars = (attr.variants || []).filter(Boolean);
                const affiliateVars = vars.filter(v => v?.bookingMode === 'affiliate');
                const manualVars = vars.filter(v => v?.bookingMode !== 'affiliate');

                return (
                  <div
                    key={attr.id}
                    className={`p-3.5 sm:p-4 space-y-3 transition-colors ${
                      isSelected ? "bg-blue-50/50 dark:bg-blue-950/25" : "bg-white dark:bg-slate-900"
                    }`}
                  >
                    {/* Top: Checkbox + Image + Title + Live Link */}
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleRowSelection(attr.id)}
                        className="mt-1 w-5 h-5 rounded text-blue-600 focus:ring-blue-500 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer shrink-0"
                        aria-label={`Select ${attr.name}`}
                      />
                      <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0">
                        <img
                          src={attr.imageUrl}
                          alt={attr.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        {hasDiscount && (
                          <div className="absolute top-0 left-0 bg-emerald-600 text-white font-bold text-[8px] px-1 py-0.5 rounded-br-md">
                            DEAL
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          {allowEditActivity ? (
                            <button
                              type="button"
                              onClick={() => handleEditClick(attr)}
                              className="text-left text-slate-900 dark:text-white hover:text-[#0b66f5] dark:hover:text-sky-400 font-semibold text-sm leading-snug line-clamp-2 transition-colors cursor-pointer"
                            >
                              {attr.name}
                            </button>
                          ) : (
                            <p className="text-slate-900 dark:text-white font-semibold text-sm leading-snug line-clamp-2">
                              {attr.name}
                            </p>
                          )}
                          <a
                            href={liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-slate-400 hover:text-[#0b66f5] dark:hover:text-sky-400 shrink-0"
                            title="View Live Product in new tab"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleCopyTableId(displayId)}
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded cursor-pointer"
                          >
                            {isCopied ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5" />}
                            <span>{displayId}</span>
                          </button>
                          <span className="flex items-center text-[11px] text-amber-500 font-semibold gap-0.5 tabular-nums">
                            <Star className="w-3 h-3 fill-amber-500 stroke-amber-500" />
                            {attr.rating || 4.8}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Meta Badges: City, Category, Booking Mode */}
                    <div className="flex flex-wrap items-center gap-1.5 pl-8">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        {attr.city}
                      </span>
                      <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium px-2 py-0.5 rounded-md">
                        {attr.category}
                      </span>
                      {vars.length > 0 ? (
                        affiliateVars.length > 0 && manualVars.length > 0 ? (
                          <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold px-2 py-0.5 rounded border border-indigo-200/60 dark:border-indigo-800/40">
                            Mixed ({manualVars.length}M / {affiliateVars.length}A)
                          </span>
                        ) : affiliateVars.length > 0 ? (
                          <span className="inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-2 py-0.5 rounded border border-purple-200/60 dark:border-purple-800/40">
                            {affiliateVars[0].affiliateConfig?.vendorName || "Affiliate"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 text-[10px] font-semibold px-2 py-0.5 rounded border border-blue-200/60 dark:border-blue-800/40">
                            Manual ({manualVars.length})
                          </span>
                        )
                      ) : attr.bookingMode === 'affiliate' ? (
                        <span className="inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-2 py-0.5 rounded border border-purple-200/60 dark:border-purple-800/40">
                          {attr.affiliateConfig?.vendorName || "Affiliate"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 text-[10px] font-semibold px-2 py-0.5 rounded border border-blue-200/60 dark:border-blue-800/40">
                          Manual
                        </span>
                      )}
                    </div>

                    {/* Price + Status Toggle + Touch Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70 pl-8">
                      <div className="flex items-center gap-3 flex-wrap">
                        {hasDiscount ? (
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold text-sm font-mono tabular-nums">
                              {(attr.currency || "EUR").toUpperCase()} {attr.discountPrice?.toFixed(2)}
                            </span>
                            <span className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums">
                              -{discountPercent}%
                            </span>
                            <span className="text-slate-400 text-[10px] line-through font-mono tabular-nums">
                              {attr.price.toFixed(2)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-900 dark:text-white font-bold text-sm font-mono tabular-nums">
                            {(attr.currency || "EUR").toUpperCase()} {attr.price.toFixed(2)}
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={!allowEditActivity}
                          onClick={() => allowEditActivity && handleToggleAvailability(attr.id)}
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                            allowEditActivity ? "cursor-pointer" : "cursor-not-allowed"
                          } ${
                            attr.isAvailable !== false ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                          aria-label={`Toggle availability for ${attr.name}`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out ${
                              attr.isAvailable !== false ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {allowEditActivity && (
                          <button
                            type="button"
                            onClick={() => handleOpenQuickHighlights(attr)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-amber-600 dark:text-amber-400 bg-amber-50/80 dark:bg-amber-950/30 rounded-lg transition-colors cursor-pointer"
                            title="Edit Highlights"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                        )}
                        {allowCreateActivity && (
                          <button
                            type="button"
                            onClick={() => handleDuplicateFromTable(attr)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="Duplicate Product"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        )}
                        {allowEditActivity && (
                          <button
                            type="button"
                            onClick={() => handleEditClick(attr)}
                            className="min-h-[36px] px-3 flex items-center gap-1.5 text-white bg-[#0b66f5] hover:bg-[#0955cf] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        {allowDeleteActivity && (
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(attr.id)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Responsive Real-Time High-Density Catalogue Table (Desktop lg+) */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[1020px] table-fixed">
          <colgroup>
            <col className="w-[44px]" />
            <col className="w-[31%]" />
            <col className="w-[12%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
          </colgroup>
          <thead className="bg-slate-50/80 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 text-[11px] font-semibold uppercase tracking-wider border-b border-slate-200/80 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="w-4 h-4 rounded text-[#0b66f5] focus:ring-[#0b66f5] border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer"
                  title="Select all on this page"
                />
              </th>
              <th
                className={`px-4 py-3 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors select-none ${
                  sortBy === "name" ? "text-slate-900 dark:text-white" : ""
                }`}
                onClick={() => handleSort("name")}
              >
                <div className="flex items-center gap-1.5">
                  <span>Product</span>
                  <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === "name" ? "text-[#0b66f5] dark:text-sky-400" : "opacity-60"}`} />
                </div>
              </th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Category & Mode</th>
              <th
                className={`px-4 py-3 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors select-none ${
                  sortBy === "price" ? "text-slate-900 dark:text-white" : ""
                }`}
                onClick={() => handleSort("price")}
              >
                <div className="flex items-center gap-1.5">
                  <span>Price</span>
                  <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === "price" ? "text-[#0b66f5] dark:text-sky-400" : "opacity-60"}`} />
                </div>
              </th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
            {filteredAndSortedAttractions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-20 px-6">
                  <div className="max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3.5">
                      <Compass className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">No products found</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {hasActiveFilters
                        ? "Try relaxing your search query or clearing your active filters."
                        : "Add your first product to start managing pricing, deals, and availability."}
                    </p>
                    <div className="mt-4 flex items-center justify-center gap-2.5">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleResetAllFilters}
                          className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      )}
                      {allowCreateActivity && (
                        <button
                          type="button"
                          onClick={handleAddClick}
                          className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Product</span>
                        </button>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedAttractions.map((attr) => {
                const isSelected = selectedProductIds.includes(attr.id);
                const hasDiscount = attr.discountPrice !== undefined && attr.discountPrice > 0;
                const discountPercent = hasDiscount
                  ? Math.round(((attr.price - attr.discountPrice!) / attr.price) * 100)
                  : 0;
                const displayId = getDisplayProductId(attr);
                const isCopied = copiedTableId === displayId;
                const liveUrl = buildLiveSiteUrl(`/attraction/${encodeURIComponent(attr.customSlug || attr.id)}`);

                return (
                  <tr
                    key={attr.id}
                    className={`transition-colors duration-150 ${
                      isSelected
                        ? "bg-blue-50/50 dark:bg-blue-950/25"
                        : "hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="px-4 py-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleRowSelection(attr.id)}
                        className="w-4 h-4 rounded text-[#0b66f5] focus:ring-[#0b66f5] border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer"
                      />
                    </td>

                    {/* Product & ID & Image */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0 group">
                          <img
                            src={attr.imageUrl}
                            alt={attr.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            referrerPolicy="no-referrer"
                          />
                          {hasDiscount && (
                            <div className="absolute top-0 left-0 bg-emerald-600 text-white font-bold text-[8px] px-1 py-0.5 rounded-br-md tracking-wide">
                              DEAL
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {allowEditActivity ? (
                              <button
                                type="button"
                                onClick={() => handleEditClick(attr)}
                                className="text-left text-slate-900 dark:text-white hover:text-[#0b66f5] dark:hover:text-sky-400 font-semibold text-sm truncate transition-colors cursor-pointer"
                                title={attr.name}
                              >
                                {attr.name}
                              </button>
                            ) : (
                              <p className="text-slate-900 dark:text-white font-semibold text-sm truncate" title={attr.name}>
                                {attr.name}
                              </p>
                            )}
                            <a
                              href={liveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors shrink-0"
                              title="View Live Product in new tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleCopyTableId(displayId)}
                              className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
                              title="Click to copy Product ID"
                            >
                              {isCopied ? (
                                <Check className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-2.5 h-2.5" />
                              )}
                              <span>{displayId}</span>
                            </button>
                            <span className="flex items-center text-[11px] text-amber-500 font-semibold gap-0.5 tabular-nums">
                              <Star className="w-3 h-3 fill-amber-500 stroke-amber-500" />
                              {attr.rating || 4.8}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Location details */}
                    <td className="px-4 py-3.5">
                      <div className="text-xs space-y-0.5">
                        <p className="text-slate-900 dark:text-slate-200 font-semibold truncate">{attr.city}</p>
                        <p className="text-slate-400 dark:text-slate-500 font-normal truncate text-[11px]">{attr.region}</p>
                      </div>
                    </td>

                    {/* Category & Booking Mode */}
                    <td className="px-4 py-3.5">
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate" title={attr.category}>
                          {attr.category}
                        </p>
                        <div>
                          {(() => {
                            const vars = (attr.variants || []).filter(Boolean);
                            const affiliateVars = vars.filter(v => v?.bookingMode === 'affiliate');
                            const manualVars = vars.filter(v => v?.bookingMode !== 'affiliate');
                            const totalClicks = (attr.affiliateConfig?.clickCount || 0) + vars.reduce((s, v) => s + (v?.affiliateConfig?.clickCount || 0), 0);

                            if (vars.length > 0) {
                              if (affiliateVars.length > 0 && manualVars.length > 0) {
                                return (
                                  <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-indigo-200/60 dark:border-indigo-800/40" title={`${manualVars.length} Manual variants, ${affiliateVars.length} Affiliate variants`}>
                                    <Activity className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                    <span>Mixed ({manualVars.length}M / {affiliateVars.length}A)</span>
                                    {totalClicks > 0 && (
                                      <span className="ml-0.5 px-1 py-0.5 bg-indigo-200/70 dark:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 rounded font-mono text-[9px] tabular-nums">
                                        {totalClicks}c
                                      </span>
                                    )}
                                  </span>
                                );
                              }
                              if (affiliateVars.length > 0) {
                                const vendor = affiliateVars[0].affiliateConfig?.vendorName || attr.affiliateConfig?.vendorName || "Affiliate";
                                return (
                                  <span className="inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-purple-200/60 dark:border-purple-800/40" title={`All variants Affiliate (${vendor})`}>
                                    <ExternalLink className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                    <span className="truncate max-w-[90px]">{vendor}</span>
                                    {totalClicks > 0 && (
                                      <span className="ml-0.5 px-1 py-0.5 bg-purple-200/70 dark:bg-purple-900/70 text-purple-800 dark:text-purple-200 rounded font-mono text-[9px] tabular-nums">
                                        {totalClicks}c
                                      </span>
                                    )}
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-blue-200/60 dark:border-blue-800/40" title="All variants Manual checkout">
                                  <Calendar className="w-2.5 h-2.5 text-blue-600 dark:text-sky-400 shrink-0" />
                                  <span>Manual ({manualVars.length})</span>
                                </span>
                              );
                            }

                            return attr.bookingMode === 'affiliate' ? (
                              <span className="inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-purple-200/60 dark:border-purple-800/40">
                                <ExternalLink className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                <span className="truncate max-w-[90px]">{attr.affiliateConfig?.vendorName || "Affiliate"}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-blue-200/60 dark:border-blue-800/40">
                                <Calendar className="w-2.5 h-2.5 text-blue-600 dark:text-sky-400 shrink-0" />
                                <span>Manual</span>
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    </td>

                    {/* Price configurations (ISO currency codes only) */}
                    <td className="px-4 py-3.5">
                      {hasDiscount ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold text-sm font-mono tabular-nums">
                              {(attr.currency || "EUR").toUpperCase()} {attr.discountPrice?.toFixed(2)}
                            </span>
                            <span className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums">
                              -{discountPercent}%
                            </span>
                          </div>
                          <p className="text-slate-400 text-[11px] font-normal line-through font-mono tabular-nums">
                            {(attr.currency || "EUR").toUpperCase()} {attr.price.toFixed(2)}
                          </p>
                        </div>
                      ) : (
                        <p className="text-slate-900 dark:text-white font-bold text-sm font-mono tabular-nums">
                          {(attr.currency || "EUR").toUpperCase()} {attr.price.toFixed(2)}
                        </p>
                      )}
                    </td>

                    {/* Live Availability toggle switch */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 select-none">
                        <button
                          type="button"
                          disabled={!allowEditActivity}
                          onClick={() => allowEditActivity && handleToggleAvailability(attr.id)}
                          className={`relative inline-flex h-5 w-9 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                            allowEditActivity ? "cursor-pointer" : "cursor-not-allowed"
                          } ${
                            attr.isAvailable !== false
                              ? "bg-emerald-500"
                              : "bg-slate-300 dark:bg-slate-700"
                          }`}
                          aria-label={`Toggle availability for ${attr.name}`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                              attr.isAvailable !== false ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                        <span className={`text-xs font-semibold ${attr.isAvailable !== false ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500"}`}>
                          {attr.isAvailable !== false ? "Active" : "Paused"}
                        </span>
                      </div>
                    </td>

                    {/* Action Tools */}
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        {allowEditActivity && (
                          <button
                            type="button"
                            onClick={() => handleOpenQuickHighlights(attr)}
                            className="p-2 text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Edit Highlights"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                        )}
                        {allowCreateActivity && (
                          <button
                            type="button"
                            onClick={() => handleDuplicateFromTable(attr)}
                            className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#0b66f5] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="Duplicate Product"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        )}
                        {allowEditActivity && (
                          <button
                            type="button"
                            onClick={() => handleEditClick(attr)}
                            className="p-2 text-[#0b66f5] dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-lg transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        )}
                        {allowDeleteActivity && (
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(attr.id)}
                            className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Floating Bulk Actions Bar */}
      <AnimatePresence>
        {isSomeSelected && (allowEditActivity || allowDeleteActivity) && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            transition={{ duration: 0.18 }}
            className="m-3 sm:m-4 p-3 sm:px-4 bg-slate-900 dark:bg-slate-950 text-white rounded-xl shadow-xl border border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#0b66f5] text-white flex items-center justify-center text-xs font-bold tabular-nums shrink-0">
                {selectedProductIds.length}
              </span>
              <span className="text-xs font-medium text-slate-200">
                selected on this page
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {allowEditActivity && (
                <>
                  <button
                    type="button"
                    onClick={() => handleBulkSetAvailability(true)}
                    className="h-9 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Set Active
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkSetAvailability(false)}
                    className="h-9 px-3 text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    Pause
                  </button>
                </>
              )}
              {allowDeleteActivity && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="h-9 px-3 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedProductIds([])}
                className="h-9 px-3 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Deselect
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pagination Footer */}
      {filteredAndSortedAttractions.length > 0 && (
        <AdminPagination
          currentPage={currentPage}
          totalItems={filteredAndSortedAttractions.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          itemUnitName="products"
        />
      )}
    </div>
    );
  }, [
    paginatedAttractions, 
    searchQuery, 
    selectedCategory, 
    selectedRegion, 
    selectedLocation, 
    sortBy, 
    sortOrder, 
    currentPage, 
    itemsPerPage, 
    totalPages, 
    filteredAndSortedAttractions.length,
    categories,
    regions,
    locations,
    bookingModeFilter,
    statusTab,
    selectedProductIds,
    copiedTableId,
    stats
  ]);

  const selectedCurrencyObj = CURRENCIES.find(c => c.code === currencyCode) || { symbol: "EUR", code: "EUR" };

  const renderVariantEditor = () => {
    if (editingVariantId === null) return null;
    const activeVariant = variants.find(v => v.id === editingVariantId);
    if (!activeVariant) return null;

    return (
      <div className="space-y-6 animate-in fade-in duration-200 text-left">
        {/* Header/Controls Row */}
        <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setEditingVariantId(null)}
              className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center bg-[#5fa6d9]/10 text-[#5fa6d9] hover:bg-[#5fa6d9]/20 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Back to Variants"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <span className="px-2 py-0.5 bg-[#5fa6d9]/15 text-[#5fa6d9] text-[9px] font-black tracking-wider uppercase rounded shrink-0">Variant Editor</span>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                  Editing Variant: {activeVariant.name || "Untitled"}
                </h4>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingVariantId(null)}
            className="w-full sm:w-auto min-h-[38px] flex items-center justify-center gap-1.5 bg-[#5fa6d9] hover:bg-[#4b95cc] text-white text-xs font-bold px-3.5 py-2 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <Check className="w-3.5 h-3.5" /> Done Editing
          </button>
        </div>

        <div className="space-y-8">
            {/* Primary Attributes Grid */}
            <div className="space-y-4">
              <h4 className="text-xs font-black uppercase text-[#5fa6d9] tracking-wider border-b border-slate-100 dark:border-slate-800/60 pb-1">
                Primary Configuration
              </h4>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Variant Name */}
                <div className="col-span-1 md:col-span-2">
                  <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    Variant Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={activeVariant.name}
                    onChange={(e) => {
                      const updated = variants.map(item => item.id === activeVariant.id ? { ...item, name: e.target.value } : item);
                      setVariants(updated);
                    }}
                    placeholder="Variant Name (e.g. VIP Guided Tour)"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                  />
                </div>

                {/* Base Price */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    Base Price ({selectedCurrencyObj.code})
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">{selectedCurrencyObj.code}</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={activeVariant.basePrice ?? ""}
                      onChange={(e) => {
                        const val = e.target.value === "" ? undefined : Number(e.target.value);
                        const updated = variants.map(item => item.id === activeVariant.id ? { ...item, basePrice: val } : item);
                        setVariants(updated);
                      }}
                      placeholder="Inherit from Product"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md pl-11 pr-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                    />
                  </div>
                </div>

                {/* Duration */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    Duration
                  </label>
                  <input
                    type="text"
                    value={activeVariant.duration || ""}
                    onChange={(e) => {
                      const updated = variants.map(item => item.id === activeVariant.id ? { ...item, duration: e.target.value } : item);
                      setVariants(updated);
                    }}
                    placeholder="e.g. 2 Hours"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                  />
                </div>

                {/* Language */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    Language
                  </label>
                  <input
                    type="text"
                    value={activeVariant.language || ""}
                    onChange={(e) => {
                      const updated = variants.map(item => item.id === activeVariant.id ? { ...item, language: e.target.value } : item);
                      setVariants(updated);
                    }}
                    placeholder="e.g. English, French"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                  />
                </div>

                {/* Transfer */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    Transfer / Pickup
                  </label>
                  <input
                    type="text"
                    value={activeVariant.transfer || ""}
                    onChange={(e) => {
                      const updated = variants.map(item => item.id === activeVariant.id ? { ...item, transfer: e.target.value } : item);
                      setVariants(updated);
                    }}
                    placeholder="e.g. No, Yes (Hotel Pickup available)"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                  />
                </div>

                {/* Ticketed */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    Ticket Generation
                  </label>
                  <select
                    value={activeVariant.isTicketed !== false ? "true" : "false"}
                    onChange={(e) => {
                      const val = e.target.value === "true";
                      const updated = variants.map(item => item.id === activeVariant.id ? { ...item, isTicketed: val } : item);
                      setVariants(updated);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                  >
                    <option value="true">Ticketed (Generates entrance passes)</option>
                    <option value="false">Not Ticketed (Manual voucher validation)</option>
                  </select>
                </div>

                {/* Variant Booking Mode & Affiliate Configuration */}
                <div className="col-span-1 md:col-span-2 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/60">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#5fa6d9]" />
                      <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                        Variant Booking Mode & Checkout Flow
                      </h4>
                    </div>
                    <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 ${
                      activeVariant.bookingMode === 'affiliate' 
                        ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800' 
                        : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                    }`}>
                      {activeVariant.bookingMode === 'affiliate' ? (
                        <>
                          <ExternalLink className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                          <span>Affiliate Mode ({activeVariant.affiliateConfig?.vendorName || "Partner"})</span>
                        </>
                      ) : (
                        <>
                          <Calendar className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          <span>Manual Mode (Internal Checkout)</span>
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select the checkout experience specifically for this ticket variant. Different variants within the same activity can have different booking modes.
                  </p>

                  {/* Mode Selectors */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Option 1: Manual Mode */}
                    <div
                      onClick={() => {
                        const updated = variants.map(item => item.id === activeVariant.id ? { ...item, bookingMode: 'manual' as BookingMode } : item);
                        setVariants(updated);
                      }}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-2.5 relative ${
                        activeVariant.bookingMode !== 'affiliate'
                          ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2 rounded-lg ${activeVariant.bookingMode !== 'affiliate' ? 'bg-blue-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                            <Calendar className="w-4 h-4" />
                          </div>
                          <div>
                            <h5 className="text-xs font-black text-slate-900 dark:text-white">1. Manual Mode</h5>
                            <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400">Internal Tiqsey Checkout</p>
                          </div>
                        </div>
                        <input
                          type="radio"
                          name={`variantMode-${activeVariant.id}`}
                          checked={activeVariant.bookingMode !== 'affiliate'}
                          onChange={() => {
                            const updated = variants.map(item => item.id === activeVariant.id ? { ...item, bookingMode: 'manual' as BookingMode } : item);
                            setVariants(updated);
                          }}
                          className="w-3.5 h-3.5 text-blue-600 focus:ring-blue-500 cursor-pointer mt-0.5"
                        />
                      </div>
                      <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1 pl-1">
                        <li className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-blue-500 shrink-0"></span>
                          Tiqsey native calendar & headcount booking
                        </li>
                        <li className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-blue-500 shrink-0"></span>
                          Manages inventory rules, timeslots & orders
                        </li>
                      </ul>
                    </div>

                    {/* Option 2: Affiliate Mode */}
                    <div
                      onClick={() => {
                        const currentConfig = activeVariant.affiliateConfig || {};
                        const updated = variants.map(item => item.id === activeVariant.id ? { 
                          ...item, 
                          bookingMode: 'affiliate' as BookingMode,
                          affiliateConfig: {
                            vendorName: currentConfig.vendorName || "GetYourGuide",
                            affiliateUrl: currentConfig.affiliateUrl || item.affiliateUrl || "",
                            affiliateProductId: currentConfig.affiliateProductId || "",
                            trackingParams: currentConfig.trackingParams || "",
                            redirectBehavior: currentConfig.redirectBehavior || "new_tab",
                            clickCount: currentConfig.clickCount || 0
                          }
                        } : item);
                        setVariants(updated);
                      }}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-2.5 relative ${
                        activeVariant.bookingMode === 'affiliate'
                          ? 'border-purple-500 bg-purple-50/40 dark:bg-purple-950/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2 rounded-lg ${activeVariant.bookingMode === 'affiliate' ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                            <ExternalLink className="w-4 h-4" />
                          </div>
                          <div>
                            <h5 className="text-xs font-black text-slate-900 dark:text-white">2. Affiliate Mode</h5>
                            <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400">Partner / Vendor Redirect</p>
                          </div>
                        </div>
                        <input
                          type="radio"
                          name={`variantMode-${activeVariant.id}`}
                          checked={activeVariant.bookingMode === 'affiliate'}
                          onChange={() => {
                            const currentConfig = activeVariant.affiliateConfig || {};
                            const updated = variants.map(item => item.id === activeVariant.id ? { 
                              ...item, 
                              bookingMode: 'affiliate' as BookingMode,
                              affiliateConfig: {
                                vendorName: currentConfig.vendorName || "GetYourGuide",
                                affiliateUrl: currentConfig.affiliateUrl || item.affiliateUrl || "",
                                affiliateProductId: currentConfig.affiliateProductId || "",
                                trackingParams: currentConfig.trackingParams || "",
                                redirectBehavior: currentConfig.redirectBehavior || "new_tab",
                                clickCount: currentConfig.clickCount || 0
                              }
                            } : item);
                            setVariants(updated);
                          }}
                          className="w-3.5 h-3.5 text-purple-600 focus:ring-purple-500 cursor-pointer mt-0.5"
                        />
                      </div>
                      <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1 pl-1">
                        <li className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-purple-500 shrink-0"></span>
                          Directs customer to third-party vendor link
                        </li>
                        <li className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-purple-500 shrink-0"></span>
                          Supports dynamic tokens & UTM parameters
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Mode-Specific Configuration Section */}
                  {activeVariant.bookingMode === 'affiliate' ? (
                    <div className="p-4 bg-purple-50/50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/80 rounded-xl space-y-4 animate-in fade-in duration-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-purple-200/60 dark:border-purple-800/60">
                        <div className="flex items-center gap-2">
                          <Link className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                          <h5 className="text-xs font-black text-purple-900 dark:text-purple-200 uppercase tracking-wider">
                            Variant Affiliate Partner Configuration
                          </h5>
                        </div>
                        <div className="flex items-center gap-2">
                          {(activeVariant.affiliateConfig?.clickCount || 0) > 0 && (
                            <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/60 px-2.5 py-0.5 rounded-full">
                              {activeVariant.affiliateConfig?.clickCount} Outbound Clicks
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Vendor Quick Selection */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                          Affiliate Vendor / Partner Name
                        </label>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {["Main Website", "Official Website", "GetYourGuide", "Viator", "Tiqets", "Klook", "Headout", "Expedia", "Civitatis", "Direct Partner"].map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => {
                                const currentConfig = activeVariant.affiliateConfig || {};
                                const updated = variants.map(item => item.id === activeVariant.id ? {
                                  ...item,
                                  affiliateConfig: { 
                                    ...currentConfig, 
                                    vendorName: v,
                                    ...(v === "Main Website" && !currentConfig.affiliateUrl ? { affiliateUrl: "https://tiqsey.com" } : {})
                                  }
                                } : item);
                                setVariants(updated);
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                                (activeVariant.affiliateConfig?.vendorName || "Main Website") === v
                                  ? 'bg-purple-600 text-white shadow-xs'
                                  : 'bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800/80 text-slate-700 dark:text-slate-300 hover:border-purple-400'
                              }`}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={activeVariant.affiliateConfig?.vendorName || ""}
                          onChange={(e) => {
                            const currentConfig = activeVariant.affiliateConfig || {};
                            const updated = variants.map(item => item.id === activeVariant.id ? {
                              ...item,
                              affiliateConfig: { ...currentConfig, vendorName: e.target.value }
                            } : item);
                            setVariants(updated);
                          }}
                          placeholder="e.g. GetYourGuide, Viator, Klook, or Official Venue Partner"
                          className="w-full bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 rounded-md px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      {/* Affiliate Destination URL */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-[10px] font-bold text-purple-900 dark:text-purple-300 uppercase tracking-wider">
                            Variant Affiliate Booking URL * (Required for Affiliate Mode)
                          </label>
                          {(() => {
                            const url = activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl || "";
                            if (!url) return null;
                            const isValid = url.startsWith('http://') || url.startsWith('https://');
                            return (
                              <span className={`text-[10px] font-bold flex items-center gap-1 ${
                                isValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                              }`}>
                                {isValid ? '✓ Valid URL' : '⚠ Include http:// or https://'}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="url"
                            value={activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl || ""}
                            onChange={(e) => {
                              const newUrl = e.target.value;
                              const currentConfig = activeVariant.affiliateConfig || {};
                              const updated = variants.map(item => item.id === activeVariant.id ? {
                                ...item,
                                affiliateUrl: newUrl,
                                affiliateConfig: { ...currentConfig, affiliateUrl: newUrl }
                              } : item);
                              setVariants(updated);
                            }}
                            placeholder="https://www.getyourguide.com/activity/?partner_id=TIQSEY&variant={variant_id}"
                            className="flex-1 bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 rounded-md px-3.5 py-2.5 text-xs font-mono text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                          />
                          {(activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl) && (
                            <a
                              href={resolveAffiliateUrlTokens(activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl || "", {
                                activityId: editingAttraction?.id || "eiffel-tower-sample",
                                variantId: activeVariant.id,
                                currency: currencyCode || "EUR",
                                city: city || "Paris",
                                trackingParams: activeVariant.affiliateConfig?.trackingParams
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] px-3 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-md text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors shadow-xs"
                              title="Open and test resolved URL in new tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Test Link
                            </a>
                          )}
                        </div>

                        {/* Dynamic URL Tokens Helper */}
                        <div className="mt-2 p-2.5 bg-white dark:bg-slate-900/80 rounded border border-purple-100 dark:border-purple-900/60 space-y-1.5">
                          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Click to append dynamic token to this variant's URL:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { token: "{activity_id}", desc: "Attraction ID" },
                              { token: "{variant_id}", desc: "This Variant's ID" },
                              { token: "{currency}", desc: "Active Currency (EUR, USD)" },
                              { token: "{date}", desc: "Customer Selected Date" },
                              { token: "{timestamp}", desc: "Click Timestamp" },
                              { token: "{city}", desc: "City Name" }
                            ].map(({ token, desc }) => (
                              <button
                                key={token}
                                type="button"
                                onClick={() => {
                                  const currentUrl = activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl || "";
                                  const appended = currentUrl + (currentUrl.includes('?') ? `&ref_token=${token}` : `?ref_token=${token}`);
                                  const currentConfig = activeVariant.affiliateConfig || {};
                                  const updated = variants.map(item => item.id === activeVariant.id ? {
                                    ...item,
                                    affiliateUrl: appended,
                                    affiliateConfig: { ...currentConfig, affiliateUrl: appended }
                                  } : item);
                                  setVariants(updated);
                                }}
                                className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950 dark:hover:bg-purple-900 text-purple-700 dark:text-purple-300 rounded font-mono text-[10px] border border-purple-200 dark:border-purple-800 transition-colors cursor-pointer"
                                title={desc}
                              >
                                {token}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Additional Partner Identifiers */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                            Partner Product / Variant ID (Optional)
                          </label>
                          <input
                            type="text"
                            value={activeVariant.affiliateConfig?.affiliateProductId || ""}
                            onChange={(e) => {
                              const currentConfig = activeVariant.affiliateConfig || {};
                              const updated = variants.map(item => item.id === activeVariant.id ? {
                                ...item,
                                affiliateConfig: { ...currentConfig, affiliateProductId: e.target.value }
                              } : item);
                              setVariants(updated);
                            }}
                            placeholder="e.g. GYG-VAR-101, VIATOR-3810P1"
                            className="w-full bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 rounded-md px-3.5 py-2 text-xs font-mono text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                            Default Tracking / UTM Parameters (Optional)
                          </label>
                          <input
                            type="text"
                            value={activeVariant.affiliateConfig?.trackingParams || ""}
                            onChange={(e) => {
                              const currentConfig = activeVariant.affiliateConfig || {};
                              const updated = variants.map(item => item.id === activeVariant.id ? {
                                ...item,
                                affiliateConfig: { ...currentConfig, trackingParams: e.target.value }
                              } : item);
                              setVariants(updated);
                            }}
                            placeholder="e.g. utm_source=tiqsey&utm_medium=affiliate"
                            className="w-full bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 rounded-md px-3.5 py-2 text-xs font-mono text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>

                      {/* Redirect Behavior & Analytics Reset */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-purple-200/50 dark:border-purple-800/50">
                        <div className="flex items-center gap-4">
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            Window Behavior:
                          </label>
                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                              <input
                                type="radio"
                                name={`redirectBehavior-${activeVariant.id}`}
                                value="new_tab"
                                checked={(activeVariant.affiliateConfig?.redirectBehavior || 'new_tab') === 'new_tab'}
                                onChange={() => {
                                  const currentConfig = activeVariant.affiliateConfig || {};
                                  const updated = variants.map(item => item.id === activeVariant.id ? {
                                    ...item,
                                    affiliateConfig: { ...currentConfig, redirectBehavior: 'new_tab' as const }
                                  } : item);
                                  setVariants(updated);
                                }}
                                className="text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                              New Tab (Recommended)
                            </label>
                            <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                              <input
                                type="radio"
                                name={`redirectBehavior-${activeVariant.id}`}
                                value="current_tab"
                                checked={activeVariant.affiliateConfig?.redirectBehavior === 'current_tab'}
                                onChange={() => {
                                  const currentConfig = activeVariant.affiliateConfig || {};
                                  const updated = variants.map(item => item.id === activeVariant.id ? {
                                    ...item,
                                    affiliateConfig: { ...currentConfig, redirectBehavior: 'current_tab' as const }
                                  } : item);
                                  setVariants(updated);
                                }}
                                className="text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                              Same Window
                            </label>
                          </div>
                        </div>

                        {(activeVariant.affiliateConfig?.clickCount || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const currentConfig = activeVariant.affiliateConfig || {};
                              const updated = variants.map(item => item.id === activeVariant.id ? {
                                ...item,
                                affiliateConfig: { ...currentConfig, clickCount: 0, lastClickedAt: undefined }
                              } : item);
                              setVariants(updated);
                            }}
                            className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:text-purple-800 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Reset Click Counter (Currently {activeVariant.affiliateConfig?.clickCount})
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/50 rounded-xl text-xs space-y-1 text-slate-700 dark:text-slate-300">
                      <p className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                        <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        Manual Mode Active for this Variant
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                        When customers select this variant and click "BOOK NOW", Tiqsey launches its internal date, time slot, and guest checkout flow. Pricing and inventory rules are configured in the Rules section below.
                      </p>
                    </div>
                  )}
                </div>

                {/* Single Rich Content Box for Variant Details & Policies */}
                <div className="col-span-1 md:col-span-2">
                  <WysiwygEditor
                    label="Package Details, Policies & Exclusions"
                    value={activeVariant.notes || ""}
                    onChange={(val) => {
                      const updated = variants.map(item => 
                        item.id === activeVariant.id 
                          ? { 
                              ...item, 
                              notes: val,
                              agePolicy: "",
                              priceIncludes: "",
                              otherDetails: ""
                            } 
                          : item
                      );
                      setVariants(updated);
                    }}
                    placeholder="Provide all package details, age policy, inclusions, and other specifications here using the rich formatting tools."
                  />
                </div>
              </div>
            </div>

            {/* Rules Section: Date and Timeslot Rules */}
            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              {activeVariant.bookingMode === 'affiliate' ? (
                /* Affiliate Mode Notice - Inventory Calendar is NOT required */
                <div className="bg-gradient-to-br from-purple-50/70 via-white to-purple-50/40 dark:from-purple-950/30 dark:via-slate-900 dark:to-purple-950/20 border-2 border-dashed border-purple-300/80 dark:border-purple-800/80 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-sm">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-100 dark:bg-purple-900/60 text-purple-600 dark:text-purple-300 flex items-center justify-center shadow-inner">
                    <ExternalLink className="w-7 h-7" />
                  </div>
                  
                  <div className="max-w-xl mx-auto space-y-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-700">
                      <Check className="w-3.5 h-3.5" /> Affiliate Mode Active • No Calendar Needed
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      Inventory Calendar Not Required for Affiliate Mode
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      An inventory calendar is not required for Affiliate Mode. When a guest clicks the <strong className="text-slate-900 dark:text-white font-bold">"Book Now"</strong> button, they will be redirected to our main website where they can purchase the product directly.
                    </p>
                  </div>

                  {/* Destination & Routing Summary */}
                  <div className="max-w-lg mx-auto bg-white dark:bg-slate-900 rounded-xl border border-purple-200/80 dark:border-purple-800/60 p-4 text-left space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-bold text-slate-500 dark:text-slate-400">Destination Partner / Platform:</span>
                      <span className="font-extrabold text-purple-700 dark:text-purple-300">
                        {activeVariant.affiliateConfig?.vendorName || "Main Website"}
                      </span>
                    </div>
                    <div className="text-xs space-y-1">
                      <span className="font-bold text-slate-500 dark:text-slate-400 block">Redirect URL:</span>
                      <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200/60 dark:border-slate-800 break-all font-semibold">
                        {activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl || (
                          <span className="text-amber-650 dark:text-amber-400 font-normal italic">
                            No custom URL entered yet. Will default to main website (https://tiqsey.com).
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Redirect Behavior:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {(activeVariant.affiliateConfig?.redirectBehavior || 'new_tab') === 'new_tab' ? 'Opens in New Tab (Target _blank)' : 'Opens in Same Tab'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Guest Outbound Clicks:</span>
                      <span className="font-bold font-mono text-purple-700 dark:text-purple-300">
                        {activeVariant.affiliateConfig?.clickCount || 0} Total Outbound Clicks
                      </span>
                    </div>
                  </div>

                  {(activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl) && (
                    <div className="pt-2">
                      <a
                        href={resolveAffiliateUrlTokens(
                          activeVariant.affiliateConfig?.affiliateUrl || activeVariant.affiliateUrl || "",
                          {
                            activityId: editingAttraction?.id || "activity-sample",
                            variantId: activeVariant.id,
                            currency: currencyCode || "EUR",
                            city: city || ""
                          }
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm active:scale-95"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Test Guest Redirect to Main Website</span>
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Calendar Container */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-md">
                {/* Header Row */}
                <div className="bg-slate-50 dark:bg-slate-950/40 p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-[#5fa6d9]" />
                    <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">Inventory Calendar</h3>
                  </div>
                  
                  {/* Save Changes Button with Status */}
                  <div className="flex items-center gap-3 self-stretch sm:self-auto justify-end">
                    {isCalendarSaved && (
                      <span className="text-[10px] text-emerald-500 font-extrabold flex items-center gap-1 animate-pulse">
                        <Check className="w-3.5 h-3.5" /> All Changes Synced!
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCalendarSaved(true);
                        setTimeout(() => setIsCalendarSaved(false), 2000);
                        triggerInventoryToast("Calendar inventory and pricing settings updated.", "success");
                      }}
                      className="min-h-[38px] bg-[#5fa6d9] hover:bg-[#4b95cc] text-white px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-sm shadow-[#5fa6d9]/10 active:scale-95"
                    >
                      <Save className="w-3.5 h-3.5" /> Save Changes
                    </button>
                  </div>
                </div>

                {/* Sub-Header / Filters Row */}
                <div className="p-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-950/10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                  {/* Don't Need Time Slots Checkbox */}
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={dontNeedTimeSlots}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setDontNeedTimeSlots(val);
                          
                          // Sync on the variant object directly to persist
                          const updated = variants.map(item => 
                            item.id === activeVariant.id ? { ...item, dontNeedTimeSlots: val } : item
                          );
                          setVariants(updated);

                          // If checked, turn all existing rule timeslots to "All Day"
                          if (val) {
                            const updatedRules = (activeVariant.rules || []).map(r => ({
                              ...r,
                              timeSlot: "All Day"
                            }));
                            const withUpdatedRules = updated.map(item => 
                              item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                            );
                            setVariants(withUpdatedRules);
                            setSelectedCalendarSlot("All Day");
                          } else {
                            setSelectedCalendarSlot("All");
                          }
                        }}
                        className="rounded border-slate-300 dark:border-slate-800 text-[#5fa6d9] focus:ring-[#5fa6d9] w-4 h-4 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 select-none group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                        Don't Need Time Slots?
                      </span>
                    </label>
                  </div>

                  {/* Calendar Navigation Row */}
                  <div className="flex flex-wrap items-center justify-between w-full lg:w-auto gap-4">
                    {/* Month tabs row */}
                    <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 scrollbar-none max-w-full lg:max-w-none">
                      {MONTHS_OF_YEAR.map((m, idx) => {
                        const isCurrent = currentCalendarMonth === idx;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setSelectedCalendarDays([]);
                              setCurrentCalendarMonth(idx);
                            }}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                              isCurrent
                                ? "bg-[#5fa6d9] text-white font-extrabold shadow-sm"
                                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            }`}
                          >
                            {m.substring(0, 3)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Year Selector */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Year:</span>
                        <select
                          value={currentCalendarYear}
                          onChange={(e) => {
                            setSelectedCalendarDays([]);
                            setCurrentCalendarYear(Number(e.target.value));
                          }}
                          className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                        >
                          {Array.from({ length: 6 }, (_, i) => {
                            const y = new Date().getFullYear() + i;
                            return (
                              <option key={y} value={y}>{y}</option>
                            );
                          })}
                        </select>
                      </div>

                      {/* Display current month with arrows */}
                      <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded px-2 py-1">
                        <span className="text-xs font-black text-slate-800 dark:text-white min-w-[70px] text-center">
                          {MONTHS_OF_YEAR[currentCalendarMonth]} {currentCalendarYear}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCalendarDays([]);
                              if (currentCalendarMonth === 0) {
                                setCurrentCalendarMonth(11);
                                setCurrentCalendarYear(y => y - 1);
                              } else {
                                setCurrentCalendarMonth(m => m - 1);
                              }
                            }}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors text-slate-600 dark:text-slate-400 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCalendarDays([]);
                              if (currentCalendarMonth === 11) {
                                setCurrentCalendarMonth(0);
                                setCurrentCalendarYear(y => y + 1);
                              } else {
                                setCurrentCalendarMonth(m => m + 1);
                              }
                            }}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors text-slate-600 dark:text-slate-400 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Calendar Grid & Days Header */}
                <div className="p-3 sm:p-4 overflow-x-auto no-scrollbar">
                  <div className="min-w-[540px] space-y-2">
                    <div className="grid grid-cols-7 gap-2 text-center">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
                        <span key={day} className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest py-1">
                          {day}
                        </span>
                      ))}
                    </div>

                    {/* Calendar Days Cells Grid */}
                    <div className="grid grid-cols-7 gap-2 min-h-[300px]">
                    {(() => {
                      const daysInMonth = new Date(currentCalendarYear, currentCalendarMonth + 1, 0).getDate();
                      const firstDayIndex = new Date(currentCalendarYear, currentCalendarMonth, 1).getDay();

                      const cells = [];
                      // Empty cells for alignment
                      for (let i = 0; i < firstDayIndex; i++) {
                        cells.push(
                          <div
                            key={`empty-${i}`}
                            className="bg-slate-50/40 dark:bg-slate-950/5 border border-dashed border-slate-200/50 dark:border-slate-800/20 rounded-xl min-h-[70px] opacity-20"
                          />
                        );
                      }

                      // Active day cells
                      for (let d = 1; d <= daysInMonth; d++) {
                        const dateStr = `${currentCalendarYear}-${String(currentCalendarMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                        const isSelected = selectedCalendarDays.includes(dateStr);
                        
                        const dayRules = (activeVariant.rules || []).filter(r => r.date === dateStr);
                        
                        // Status color computation
                        let statusDot = "bg-slate-300 dark:bg-slate-700";
                        let statusBg = "bg-slate-50 dark:bg-slate-950/20 border-slate-200 dark:border-slate-800 opacity-70";

                        if (dayRules.length > 0) {
                          const allSoldOut = dayRules.every(r => r.inventory === 0);
                          if (allSoldOut) {
                            statusDot = "bg-rose-500";
                            statusBg = "bg-rose-500/10 dark:bg-rose-500/5 border-rose-500/20";
                          } else {
                            const activeRules = dayRules.filter(r => r.inventory !== 0);
                            const minInventory = activeRules.reduce((min, r) => {
                              if (r.inventory === -1) return min;
                              return min === -1 ? r.inventory : Math.min(min, r.inventory);
                            }, -1);

                            if (minInventory === -1 || minInventory > 20) {
                              statusDot = "bg-emerald-500";
                              statusBg = "bg-emerald-500/10 dark:bg-emerald-500/5 border-emerald-500/20";
                            } else if (minInventory > 10) {
                              statusDot = "bg-amber-400";
                              statusBg = "bg-amber-400/10 dark:bg-amber-400/5 border-amber-400/20";
                            } else {
                              statusDot = "bg-orange-500";
                              statusBg = "bg-orange-500/10 dark:bg-orange-500/5 border-orange-500/20";
                            }
                          }
                        }

                        cells.push(
                          <div
                            key={`day-${d}`}
                            onClick={() => {
                              setSelectedCalendarDays(prev => 
                                prev.includes(dateStr) ? prev.filter(x => x !== dateStr) : [...prev, dateStr]
                              );
                            }}
                            className={`relative p-2 rounded-xl border min-h-[72px] flex flex-col justify-between transition-all hover:scale-[1.01] hover:shadow-sm cursor-pointer select-none group ${statusBg} ${
                              isSelected
                                ? "ring-2 ring-[#5fa6d9] border-transparent scale-[0.98] shadow-md z-10"
                                : ""
                            }`}
                          >
                            {/* Day Header Row */}
                            <div className="flex justify-between items-start">
                              <span className={`text-[11px] font-black ${isSelected ? "text-[#5fa6d9]" : "text-slate-800 dark:text-slate-200"}`}>
                                {d}
                              </span>
                              {/* Status indicators */}
                              <div className="flex items-center gap-1">
                                <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                              </div>
                            </div>

                            {/* Cell Values Row */}
                            <div className="space-y-0.5 mt-2">
                              {dayRules.length > 0 ? (
                                <>
                                  {/* Price Tag */}
                                  <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-0.5">
                                    <span className="text-[8px] text-[#5fa6d9] font-black uppercase tracking-wider mr-0.5">
                                      {selectedCurrencyObj.code}
                                    </span>
                                    {dayRules.length === 1 ? dayRules[0].price : `${Math.min(...dayRules.map(r => r.price))}+`}
                                  </span>
                                  {/* Remaining Capacity */}
                                  <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-0.5">
                                    <span className="text-[9px] text-[#5fa6d9]">👥</span>
                                    {dayRules.length === 1 
                                      ? (dayRules[0].inventory === -1 ? "∞" : dayRules[0].inventory)
                                      : `${dayRules.length} slots`
                                    }
                                  </span>
                                </>
                              ) : (
                                <span className="text-[8px] font-semibold text-slate-400/80 dark:text-slate-600 italic block mt-4">
                                  No slots
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }
                      return cells;
                    })()}
                    </div>
                  </div>
                </div>

                {/* Legend Row */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950/20 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-y-2 gap-x-5 text-[10px] font-bold text-slate-500">
                  <span className="text-slate-400 uppercase tracking-wider text-[9px] font-black mr-1">Legend:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Available</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>Limited Availability</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                    <span>Fast Filling</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Sold Out</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                    <span>Closed</span>
                  </div>
                  <div className="flex items-center gap-1 bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-700">
                    <span className="text-[8px] text-[#5fa6d9] font-black uppercase tracking-wider mr-1">
                      {selectedCurrencyObj.code}
                    </span>
                    <span>Price</span>
                  </div>
                  <div className="flex items-center gap-1 bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-700">
                    <span>👥 Remaining Capacity</span>
                  </div>
                </div>
              </div>

              {/* THREE COLUMN CONTROLS BLOCK */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Column 1: Time Slots Selector & Management */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 rounded-xl space-y-4 shadow-sm">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
                    <Clock className="w-4 h-4 text-[#5fa6d9]" />
                    <h4 className="text-[11px] font-black uppercase text-slate-800 dark:text-white tracking-wider">Timeslots filter</h4>
                  </div>
                  
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">View Slot on Calendar</label>
                      <select
                        value={selectedCalendarSlot}
                        disabled={dontNeedTimeSlots}
                        onChange={(e) => setSelectedCalendarSlot(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9] cursor-pointer"
                      >
                        <option value="All">All Slots Summary</option>
                        {existingSlots.map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2 pt-2">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Registered Timeslots</label>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                        {existingSlots.map(s => (
                          <span key={s} className="px-2 py-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[10px] font-bold rounded text-slate-600 dark:text-slate-400 shadow-sm">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Column 2: Pricing & Capacity Quick Editor */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 rounded-xl space-y-4 shadow-sm relative overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
                    <div className="flex items-center gap-2">
                      <Coins className="w-4 h-4 text-[#5fa6d9]" />
                      <h4 className="text-[11px] font-black uppercase text-slate-800 dark:text-white tracking-wider">Pricing & Capacity</h4>
                    </div>
                    {selectedCalendarDays.length === 1 && (
                      <span className="text-[9px] font-bold text-[#5fa6d9] bg-[#5fa6d9]/10 px-2 py-0.5 rounded-full uppercase tracking-wider">
                        Slot-wise Editor
                      </span>
                    )}
                  </div>

                  {selectedCalendarDays.length === 0 ? (
                    <div className="h-[220px] flex flex-col items-center justify-center text-center p-3">
                      <p className="text-[10px] font-semibold text-slate-400 leading-relaxed max-w-[180px]">
                        Click on specific calendar day cells above to select them and perform pricing & capacity updates.
                      </p>
                    </div>
                  ) : selectedCalendarDays.length === 1 ? (
                    (() => {
                      const dateStr = selectedCalendarDays[0];
                      const parts = dateStr.split('-');
                      const dObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
                      const formattedDateHuman = dObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                      
                      return (
                        <div className="space-y-3 flex-1 flex flex-col">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-extrabold text-[#5fa6d9] tracking-wider uppercase">
                              Date: {formattedDateHuman}
                            </p>
                            <button
                              type="button"
                              onClick={() => setSelectedCalendarDays([])}
                              className="text-[9px] text-slate-400 hover:text-slate-600 font-bold transition-colors"
                            >
                              Deselect
                            </button>
                          </div>

                          {/* Dynamic Scrollable List of Timeslots */}
                          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 flex-1">
                            {existingSlots.map(slot => {
                              const rule = activeVariant.rules?.find(r => r.date === dateStr && r.timeSlot === slot);
                              const currentPrice = Number(rule ? rule.price : (activeVariant.basePrice || price || 20));
                              const currentCapacity = rule ? rule.inventory : -1;
                              const currentCapacityType = currentCapacity === -1 ? "unlimited" : "custom";

                              return (
                                <div key={slot} className="p-2.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 transition-all">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1">
                                      <Clock className="w-3.5 h-3.5 text-[#5fa6d9]" /> {slot}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {rule ? (
                                        <>
                                          <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/45 px-1.5 py-0.5 rounded border border-emerald-100 dark:border-emerald-900">
                                            Customized
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const updatedRules = (activeVariant.rules || []).filter(r => !(r.date === dateStr && r.timeSlot === slot));
                                              const updated = variants.map(item => 
                                                item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                                              );
                                              setVariants(updated);
                                            }}
                                            className="text-slate-400 hover:text-rose-500 transition-colors p-0.5 rounded"
                                            title="Reset to default price/capacity"
                                          >
                                            <RotateCcw className="w-3 h-3" />
                                          </button>
                                        </>
                                      ) : (
                                        <span className="text-[9px] font-bold text-slate-400 bg-slate-50 dark:bg-slate-900/60 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-800">
                                          Default
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="block text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Price</label>
                                      <div className="relative mt-0.5">
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400 font-bold">{selectedCurrencyObj.code}</span>
                                        <input
                                          type="number"
                                          min="0"
                                          step="0.01"
                                          value={currentPrice}
                                          onChange={(e) => {
                                            const pVal = e.target.value === "" ? 0 : Number(e.target.value);
                                            const updatedRules = [...(activeVariant.rules || [])];
                                            const existingIndex = updatedRules.findIndex(r => r.date === dateStr && r.timeSlot === slot);
                                            if (existingIndex > -1) {
                                              updatedRules[existingIndex] = { ...updatedRules[existingIndex], price: pVal };
                                            } else {
                                              updatedRules.push({
                                                id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                                                date: dateStr,
                                                timeSlot: slot,
                                                price: pVal,
                                                inventory: currentCapacity
                                              });
                                            }
                                            const updated = variants.map(item => 
                                              item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                                            );
                                            setVariants(updated);
                                          }}
                                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded pl-9 pr-1 py-0.5 text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                                        />
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Capacity</label>
                                      <div className="flex gap-1 mt-0.5">
                                        <select
                                          value={currentCapacityType}
                                          onChange={(e) => {
                                            const isUnlimited = e.target.value === "unlimited";
                                            const cVal = isUnlimited ? -1 : 50;
                                            const updatedRules = [...(activeVariant.rules || [])];
                                            const existingIndex = updatedRules.findIndex(r => r.date === dateStr && r.timeSlot === slot);
                                            if (existingIndex > -1) {
                                              updatedRules[existingIndex] = { ...updatedRules[existingIndex], inventory: cVal };
                                            } else {
                                              updatedRules.push({
                                                id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                                                date: dateStr,
                                                timeSlot: slot,
                                                price: currentPrice,
                                                inventory: cVal
                                              });
                                            }
                                            const updated = variants.map(item => 
                                              item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                                            );
                                            setVariants(updated);
                                          }}
                                          className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-1 py-0.5 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                                        >
                                          <option value="custom">Limit</option>
                                          <option value="unlimited">∞</option>
                                        </select>
                                        {currentCapacityType === "custom" && (
                                          <input
                                            type="number"
                                            min="0"
                                            value={currentCapacity === -1 ? 50 : currentCapacity}
                                            onChange={(e) => {
                                              const cVal = e.target.value === "" ? 0 : Number(e.target.value);
                                              const updatedRules = [...(activeVariant.rules || [])];
                                              const existingIndex = updatedRules.findIndex(r => r.date === dateStr && r.timeSlot === slot);
                                              if (existingIndex > -1) {
                                                updatedRules[existingIndex] = { ...updatedRules[existingIndex], inventory: cVal };
                                              } else {
                                                updatedRules.push({
                                                  id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                                                  date: dateStr,
                                                  timeSlot: slot,
                                                  price: currentPrice,
                                                  inventory: cVal
                                                });
                                              }
                                              const updated = variants.map(item => 
                                                item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                                              );
                                              setVariants(updated);
                                            }}
                                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-1 py-0.5 text-xs font-semibold text-slate-850 dark:text-white focus:outline-none"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Quick Add Custom Timeslot Form for this day */}
                          <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1.5">
                            <label className="block text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Add Custom Slot for This Day</label>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                placeholder="e.g. 05:00 PM"
                                id="quick-add-slot-input"
                                className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none"
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    const input = e.currentTarget;
                                    const val = input.value.trim();
                                    if (val) {
                                      const updatedRules = [...(activeVariant.rules || [])];
                                      updatedRules.push({
                                        id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                                        date: dateStr,
                                        timeSlot: val,
                                        price: Number(activeVariant.basePrice || price || 20),
                                        inventory: 50
                                      });
                                      const updated = variants.map(item => 
                                        item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                                      );
                                      setVariants(updated);
                                      input.value = "";
                                    }
                                  }
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const input = document.getElementById("quick-add-slot-input") as HTMLInputElement;
                                  const val = input ? input.value.trim() : "";
                                  if (val) {
                                    const updatedRules = [...(activeVariant.rules || [])];
                                    updatedRules.push({
                                      id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                                      date: dateStr,
                                      timeSlot: val,
                                      price: Number(activeVariant.basePrice || price || 20),
                                      inventory: 50
                                    });
                                    const updated = variants.map(item => 
                                      item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                                    );
                                    setVariants(updated);
                                    if (input) input.value = "";
                                  }
                                }}
                                className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-3 py-1 rounded text-xs font-black transition-all active:scale-95"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="space-y-3">
                      <p className="text-[10px] font-extrabold text-[#5fa6d9] tracking-wider uppercase">
                        Bulk Editing: {selectedCalendarDays.length} selected days
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Price</label>
                          <div className="relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400 font-bold">{selectedCurrencyObj.code}</span>
                            <input
                              type="number"
                              placeholder={String(activeVariant.basePrice || price || 20)}
                              value={calendarPriceInput}
                              onChange={(e) => setCalendarPriceInput(e.target.value === "" ? "" : Number(e.target.value))}
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded pl-9 pr-1.5 py-1 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Capacity</label>
                          <select
                            value={calendarCapacityType}
                            onChange={(e) => setCalendarCapacityType(e.target.value as "custom" | "unlimited")}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-1.5 py-1 text-xs font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer mb-1.5"
                          >
                            <option value="custom">Limit</option>
                            <option value="unlimited">Unlimited</option>
                          </select>
                          {calendarCapacityType === "custom" && (
                            <input
                              type="number"
                              placeholder="50"
                              value={calendarCapacityInput}
                              onChange={(e) => setCalendarCapacityInput(e.target.value === "" ? "" : Number(e.target.value))}
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-1.5 py-1 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none"
                            />
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const targetSlot = dontNeedTimeSlots ? "All Day" : (selectedCalendarSlot === "All" ? "09:00 AM" : selectedCalendarSlot);
                          const pVal = calendarPriceInput !== "" ? Number(calendarPriceInput) : Number(activeVariant.basePrice || price || 20);
                          const cVal = calendarCapacityType === "unlimited" ? -1 : (calendarCapacityInput !== "" ? Number(calendarCapacityInput) : 50);

                          const updatedRules = [...(activeVariant.rules || [])];
                          selectedCalendarDays.forEach(dateStr => {
                            const existingIndex = updatedRules.findIndex(r => r.date === dateStr && r.timeSlot === targetSlot);
                            if (existingIndex > -1) {
                              updatedRules[existingIndex] = {
                                ...updatedRules[existingIndex],
                                price: pVal,
                                inventory: cVal
                              };
                            } else {
                              updatedRules.push({
                                id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                                date: dateStr,
                                timeSlot: targetSlot,
                                price: pVal,
                                inventory: cVal
                              });
                            }
                          });

                          const updated = variants.map(item => 
                            item.id === activeVariant.id ? { ...item, rules: updatedRules } : item
                          );
                          setVariants(updated);
                          setSelectedCalendarDays([]);
                          setCalendarPriceInput("");
                          setCalendarCapacityInput("");
                        }}
                        className="w-full bg-[#5fa6d9] hover:bg-[#4b95cc] text-white py-1.5 rounded text-xs font-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                      >
                        <Check className="w-3.5 h-3.5" /> Apply to Selected
                      </button>
                    </div>
                  )}
                </div>

                {/* Column 3: Bulk Actions Panel */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 rounded-xl space-y-3 shadow-sm">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
                    <Sparkles className="w-4 h-4 text-emerald-500" />
                    <h4 className="text-[11px] font-black uppercase text-slate-800 dark:text-white tracking-wider">Bulk actions</h4>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {/* Range-based bulk generator trigger */}
                    <button
                      type="button"
                      onClick={() => {
                        if (bulkPrice === "") {
                          setBulkPrice(Number(activeVariant.basePrice || price || 20));
                        }
                        setIsBulkGenOpen(!isBulkGenOpen);
                      }}
                      className={`w-full flex items-center justify-between text-left px-3 py-2 text-xs font-bold rounded border transition-all cursor-pointer ${
                        isBulkGenOpen
                          ? "bg-emerald-500 text-white border-transparent shadow-sm font-black"
                          : "bg-white hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Bulk Generate Range
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    {/* Populate month button */}
                    <button
                      type="button"
                      onClick={() => {
                        const daysInMonth = new Date(currentCalendarYear, currentCalendarMonth + 1, 0).getDate();
                        const pVal = Number(activeVariant.basePrice || price || 20);
                        
                        const rulesToAdd: VariantRule[] = [];
                        for (let d = 1; d <= daysInMonth; d++) {
                          const dateStr = `${currentCalendarYear}-${String(currentCalendarMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                          existingSlots.forEach((slot, slotIndex) => {
                            rulesToAdd.push({
                              id: `rule-${Date.now()}-${d}-${slotIndex}-${Math.random().toString(36).substr(2, 5)}`,
                              date: dateStr,
                              timeSlot: slot,
                              price: pVal,
                              inventory: 100
                            });
                          });
                        }

                        // Combine with existing rules and deduplicate
                        const updatedRules = [...(activeVariant.rules || []), ...rulesToAdd];
                        const uniqueRules: VariantRule[] = [];
                        const seen = new Set<string>();
                        for (let i = updatedRules.length - 1; i >= 0; i--) {
                          const r = updatedRules[i];
                          const key = `${r.date}-${r.timeSlot}`;
                          if (!seen.has(key)) {
                            seen.add(key);
                            uniqueRules.unshift(r);
                          }
                        }

                        const updated = variants.map(item => 
                          item.id === activeVariant.id ? { ...item, rules: uniqueRules } : item
                        );
                        setVariants(updated);
                        triggerInventoryToast(`Populated ${MONTHS_OF_YEAR[currentCalendarMonth]} ${currentCalendarYear} slots (${selectedCurrencyObj.code} ${pVal}, limit 100).`, "success");
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold rounded border bg-white hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      Fill Current Month
                    </button>

                    {/* Populate selected date(s) button */}
                    <button
                      type="button"
                      disabled={selectedCalendarDays.length === 0}
                      onClick={() => {
                        const pVal = Number(activeVariant.basePrice || price || 20);
                        const rulesToAdd: VariantRule[] = [];
                        selectedCalendarDays.forEach(dateStr => {
                          existingSlots.forEach((slot, slotIndex) => {
                            rulesToAdd.push({
                              id: `rule-${Date.now()}-${dateStr}-${slotIndex}-${Math.random().toString(36).substr(2, 5)}`,
                              date: dateStr,
                              timeSlot: slot,
                              price: pVal,
                              inventory: 100
                            });
                          });
                        });

                        // Combine with existing rules and deduplicate
                        const updatedRules = [...(activeVariant.rules || []), ...rulesToAdd];
                        const uniqueRules: VariantRule[] = [];
                        const seen = new Set<string>();
                        for (let i = updatedRules.length - 1; i >= 0; i--) {
                          const r = updatedRules[i];
                          const key = `${r.date}-${r.timeSlot}`;
                          if (!seen.has(key)) {
                            seen.add(key);
                            uniqueRules.unshift(r);
                          }
                        }

                        const updated = variants.map(item => 
                          item.id === activeVariant.id ? { ...item, rules: uniqueRules } : item
                        );
                        setVariants(updated);
                        triggerInventoryToast(`Populated selected date(s) with default price ${selectedCurrencyObj.code} ${pVal} and limit 100.`, "success");
                        setSelectedCalendarDays([]);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold rounded border bg-white hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {selectedCalendarDays.length === 0
                        ? "Fill Selected Date (Select date first)"
                        : selectedCalendarDays.length === 1
                          ? "Fill This Date"
                          : `Fill Selected Dates (${selectedCalendarDays.length})`}
                    </button>

                    {/* Clear current month rules */}
                    <button
                      type="button"
                      disabled={!(activeVariant.rules && activeVariant.rules.length > 0)}
                      onClick={() => {
                        const monthLabel = `${MONTHS_OF_YEAR[currentCalendarMonth]} ${currentCalendarYear}`;
                        const monthPrefix = `${currentCalendarYear}-${String(currentCalendarMonth + 1).padStart(2, "0")}`;
                        const targetVariantId = activeVariant.id;
                        setConfirmDialog({
                          title: `Clear ${monthLabel} Rules?`,
                          message: `Are you sure you want to clear all slots and rules for ${monthLabel}?`,
                          confirmLabel: "Clear Month Rules",
                          variant: "warning",
                          onConfirm: () => {
                            setVariants(prev => prev.map(item =>
                              item.id === targetVariantId
                                ? { ...item, rules: (item.rules || []).filter(r => !r.date.startsWith(monthPrefix)) }
                                : item
                            ));
                            setConfirmDialog(null);
                            triggerInventoryToast(`Cleared rules for ${monthLabel}.`, "info");
                          }
                        });
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold rounded border bg-rose-50/25 hover:bg-rose-50 dark:bg-rose-950/5 dark:hover:bg-rose-950/20 border-rose-200/40 text-rose-500 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
                    >
                      Clear Month Rules
                    </button>

                    {/* Clear all rules completely */}
                    <button
                      type="button"
                      disabled={!(activeVariant.rules && activeVariant.rules.length > 0)}
                      onClick={() => {
                        const targetVariantId = activeVariant.id;
                        setConfirmDialog({
                          title: "Clear All Variant Rules?",
                          message: "Are you sure you want to completely erase ALL scheduling and pricing rules for this variant? This cannot be undone.",
                          confirmLabel: "Clear All Rules",
                          variant: "danger",
                          onConfirm: () => {
                            setVariants(prev => prev.map(item =>
                              item.id === targetVariantId ? { ...item, rules: [] } : item
                            ));
                            setConfirmDialog(null);
                            triggerInventoryToast("All variant rules cleared.", "info");
                          }
                        });
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-black rounded border bg-red-500/10 hover:bg-red-500/15 border-red-500/20 text-red-600 dark:text-red-400 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
                    >
                      Clear All Variant Rules
                    </button>
                  </div>
                </div>
              </div>

              {/* ORIGINAL RANGE-BASED BULK GENERATOR (EXACT RE-IMPLEMENTATION, ONLY VISIBLE WHEN OPENED FROM BULK ACTIONS) */}
              {isBulkGenOpen && (
                <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 p-4 rounded-xl space-y-4 animate-in slide-in-from-bottom-4 duration-205">
                  <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800/60 pb-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">Bulk Generate Range Slots</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBulkGenOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 rounded-md transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Start Date</label>
                      <input
                        type="date"
                        value={bulkStartDate}
                        onChange={(e) => setBulkStartDate(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">End Date</label>
                      <input
                        type="date"
                        value={bulkEndDate}
                        onChange={(e) => setBulkEndDate(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Day Presets</label>
                      <div className="flex gap-1 flex-wrap mt-0.5">
                        {["All Days", "Weekdays", "Weekends"].map((preset) => (
                          <button
                            type="button"
                            key={preset}
                            onClick={() => {
                              if (preset === "All Days") {
                                setBulkDays(DAYS_OF_WEEK);
                              } else if (preset === "Weekdays") {
                                setBulkDays(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
                              } else if (preset === "Weekends") {
                                setBulkDays(["Saturday", "Sunday"]);
                              }
                            }}
                            className="px-2.5 py-1 text-[10px] font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700 transition-colors"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Apply to Days</label>
                    <div className="flex flex-wrap gap-1.5">
                      {DAYS_OF_WEEK.map((day) => {
                        const isSelected = bulkDays.includes(day);
                        return (
                          <button
                            type="button"
                            key={day}
                            onClick={() => {
                              if (isSelected) {
                                setBulkDays(bulkDays.filter((d) => d !== day));
                              } else {
                                setBulkDays([...bulkDays, day]);
                              }
                            }}
                            className={`px-3 py-1 text-xs font-bold rounded transition-colors border ${
                              isSelected
                                ? "bg-[#5fa6d9]/15 text-[#5fa6d9] border-[#5fa6d9]/40 font-extrabold"
                                : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                            }`}
                          >
                            {day.substring(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Custom Price ({selectedCurrencyObj.code})
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">{selectedCurrencyObj.code}</span>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder={String(activeVariant.basePrice || price || 20)}
                          value={bulkPrice}
                          onChange={(e) => {
                            const val = e.target.value === "" ? "" : Number(e.target.value);
                            setBulkPrice(val);
                          }}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded pl-11 pr-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                        />
                      </div>
                    </div>
                    
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Capacity / Inventory</label>
                      <div className="flex gap-2">
                        <select
                          value={bulkInventoryType}
                          onChange={(e) => setBulkInventoryType(e.target.value as "custom" | "unlimited")}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                        >
                          <option value="custom">Limit capacity</option>
                          <option value="unlimited">No limit</option>
                        </select>
                        {bulkInventoryType === "custom" && (
                          <input
                            type="number"
                            min="1"
                            value={bulkInventory}
                            onChange={(e) => setBulkInventory(Number(e.target.value))}
                            className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Select Time Slots to Generate</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
                      {availableBulkTimeSlots.map((slot) => {
                        const isSelected = bulkTimeSlots.includes(slot);
                        return (
                          <div
                            key={slot}
                            className={`flex items-center justify-between rounded border transition-all text-[11px] font-bold overflow-hidden ${
                              isSelected
                                ? "bg-[#5fa6d9]/15 text-[#5fa6d9] border-[#5fa6d9]/40"
                                : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800 hover:bg-slate-50/50"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  setBulkTimeSlots(bulkTimeSlots.filter((s) => s !== slot));
                                } else {
                                  setBulkTimeSlots([...bulkTimeSlots, slot]);
                                }
                              }}
                              className="flex-1 py-1.5 px-2 text-center select-none truncate cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                            >
                              {slot}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDialog({
                                  title: `Remove Timeslot "${slot}"?`,
                                  message: `Remove "${slot}" from the bulk generator preset slots list?`,
                                  confirmLabel: "Remove Slot",
                                  variant: "warning",
                                  onConfirm: () => {
                                    setAvailableBulkTimeSlots(prev => prev.filter((s) => s !== slot));
                                    setBulkTimeSlots(prev => prev.filter((s) => s !== slot));
                                    setConfirmDialog(null);
                                  }
                                });
                              }}
                              className="p-1.5 pr-2.5 hover:text-red-500 dark:hover:text-red-400 text-slate-300 dark:text-slate-600 transition-colors cursor-pointer"
                              title="Delete timeslot"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-sm">
                      <input
                        type="text"
                        placeholder="Add custom slot e.g. 10:30 AM"
                        value={customBulkTimeSlot}
                        onChange={(e) => setCustomBulkTimeSlot(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const trimmed = customBulkTimeSlot.trim();
                            if (trimmed) {
                              if (!availableBulkTimeSlots.includes(trimmed)) {
                                setAvailableBulkTimeSlots([...availableBulkTimeSlots, trimmed]);
                              }
                              if (!bulkTimeSlots.includes(trimmed)) {
                                setBulkTimeSlots([...bulkTimeSlots, trimmed]);
                              }
                              setCustomBulkTimeSlot("");
                            }
                          }
                        }}
                        className="flex-1 min-h-[38px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#5fa6d9]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = customBulkTimeSlot.trim();
                          if (trimmed) {
                            if (!availableBulkTimeSlots.includes(trimmed)) {
                              setAvailableBulkTimeSlots([...availableBulkTimeSlots, trimmed]);
                            }
                            if (!bulkTimeSlots.includes(trimmed)) {
                              setBulkTimeSlots([...bulkTimeSlots, trimmed]);
                            }
                            setCustomBulkTimeSlot("");
                          }
                        }}
                        className="min-h-[38px] bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-1.5 rounded text-xs font-bold transition-colors cursor-pointer"
                      >
                        Add Slot
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200/60 dark:border-slate-800/60 pt-3">
                    <div className="text-[10px] text-slate-400 font-semibold">
                      Selected: <span className="font-bold text-[#5fa6d9]">{bulkDays.length} operating days</span> & <span className="font-bold text-[#5fa6d9]">{bulkTimeSlots.length} timeslots</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBulkStartDate(new Date().toISOString().split('T')[0]);
                          const d = new Date();
                          d.setDate(d.getDate() + 7);
                          setBulkEndDate(d.toISOString().split('T')[0]);
                          setBulkTimeSlots(["09:00 AM", "11:00 AM", "02:00 PM"]);
                          setBulkDays(DAYS_OF_WEEK);
                          setBulkPrice("");
                          setBulkInventoryType("custom");
                          setBulkInventory(50);
                        }}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-200/40 rounded transition-colors cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (bulkTimeSlots.length === 0) {
                            triggerInventoryToast("Please select at least one timeslot to generate.", "error");
                            return;
                          }
                          if (bulkDays.length === 0) {
                            triggerInventoryToast("Please select at least one operating day.", "error");
                            return;
                          }
                          const start = new Date(bulkStartDate);
                          const end = new Date(bulkEndDate);
                          if (start > end) {
                            triggerInventoryToast("Start date must be before or equal to End date.", "error");
                            return;
                          }

                          const diffTime = Math.abs(end.getTime() - start.getTime());
                          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                          if (diffDays > 90) {
                            triggerInventoryToast("Please limit bulk slot generation to a maximum of 90 days at a time.", "error");
                            return;
                          }

                          const defaultP = Number(activeVariant.basePrice || price || 20);
                          const finalPrice = bulkPrice === "" ? defaultP : Number(bulkPrice);
                          const finalInv = bulkInventoryType === "unlimited" ? -1 : bulkInventory;

                          const rulesToAdd: VariantRule[] = [];
                          const current = new Date(start);
                          while (current <= end) {
                            const dayName = current.toLocaleDateString("en-US", { weekday: "long" });
                            if (bulkDays.includes(dayName)) {
                              const dateStr = current.toISOString().split("T")[0];
                              bulkTimeSlots.forEach((slot, index) => {
                                const rId = `rule-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 5)}`;
                                rulesToAdd.push({
                                  id: rId,
                                  date: dateStr,
                                  timeSlot: slot,
                                  price: finalPrice,
                                  inventory: finalInv
                                });
                              });
                            }
                            current.setDate(current.getDate() + 1);
                          }

                          const updatedRules = [...(activeVariant.rules || []), ...rulesToAdd];
                          const uniqueRules: VariantRule[] = [];
                          const seen = new Set<string>();
                          for (let i = updatedRules.length - 1; i >= 0; i--) {
                            const r = updatedRules[i];
                            const key = `${r.date}-${r.timeSlot}`;
                            if (!seen.has(key)) {
                              seen.add(key);
                              uniqueRules.unshift(r);
                            }
                          }

                          const updated = variants.map(item => item.id === activeVariant.id ? { ...item, rules: uniqueRules } : item);
                          setVariants(updated);
                          setIsBulkGenOpen(false);
                          triggerInventoryToast(`Generated ${rulesToAdd.length} slot combinations successfully!`, "success");
                        }}
                        className="min-h-[38px] bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-1.5 rounded text-xs font-bold transition-all shadow-md flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Generate Slots
                      </button>
                    </div>
                  </div>
                </div>
              )}
                </>
              )}
            </div>
            
            {/* Card Footer */}
            <div className="flex justify-end items-center gap-3 pt-6 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingVariantId(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => setEditingVariantId(null)}
                className="flex items-center gap-1.5 bg-[#5fa6d9] hover:bg-[#4b95cc] text-white px-4 py-2 rounded-lg font-bold transition-colors shadow-sm text-xs cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Done Editing
              </button>
            </div>
          </div>
        </div>
      );
    };

  return (
    <div className="space-y-6 sm:space-y-8 w-full mx-auto pb-24 md:pb-12">
      {!isModalOpen ? (
        <>
          {/* Clean Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Products
              </h1>
              <nav
                aria-label="Breadcrumb"
                className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
              >
                <button
                  type="button"
                  onClick={() => navigate("/")}
                  className="hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors cursor-pointer"
                >
                  Home
                </button>
                <span aria-hidden="true">/</span>
                <span>Activities</span>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-slate-700 dark:text-slate-200">Products</span>
              </nav>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleExportProductsCsv}
                className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              {allowCreateActivity && (
                <button
                  type="button"
                  onClick={handleAddClick}
                  className="h-9 px-4 rounded-lg bg-[#0b66f5] hover:bg-[#0955cf] active:bg-[#0849b3] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.4} />
                  <span>Add Product</span>
                </button>
              )}
            </div>
          </div>

          {/* Clean KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={() => {
                setStatusTab("all");
                setBookingModeFilter("all");
              }}
              className={`bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                statusTab === "all" && bookingModeFilter === "all"
                  ? "border-[#0b66f5]/50 dark:border-sky-500/40 ring-2 ring-[#0b66f5]/10"
                  : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Products
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums leading-tight">
                  {stats.total}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {stats.activeCount} active · {stats.unavailableCount} paused
                </p>
              </div>
              <div className="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl shrink-0">
                <Compass className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusTab(statusTab === "deals" ? "all" : "deals");
                setBookingModeFilter("all");
              }}
              className={`bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                statusTab === "deals"
                  ? "border-emerald-500/50 dark:border-emerald-500/40 ring-2 ring-emerald-500/10"
                  : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Active Deals
                </p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                  {stats.promotions}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Live discounted offers
                </p>
              </div>
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </button>

            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Avg. Base Price
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums leading-tight">
                  EUR {stats.avgPrice.toFixed(1)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Catalog mean price
                </p>
              </div>
              <div className="p-2.5 bg-blue-50 dark:bg-blue-950/40 text-[#0b66f5] dark:text-sky-400 rounded-xl shrink-0">
                <Coins className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Low Capacity
                </p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums leading-tight">
                  {stats.lowCapacity}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Under 150 group limit
                </p>
              </div>
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>
          </div>

          {/* Search, Filter Tabs and Table Container */}
          {inventoryTable}
        </>
      ) : (
        <div className="animate-in slide-in-from-bottom-4 duration-300">
          {/* Top Sticky Toolbar */}
          <div className="-mt-3 sm:-mt-5 -mx-3 sm:-mx-4 lg:-mx-8 px-3 sm:px-4 lg:px-8 py-3.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 md:-top-5 z-30 flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
            {/* Left Column: Breadcrumb, Title, ID & Status */}
            <div className="space-y-1 min-w-0">
              <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => navigate("/inventory")}
                  className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Products</span>
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">/</span>
                <span className="whitespace-nowrap">
                  {editingAttraction ? "Edit Activity" : "New Activity"}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => {
                    const idToCopy = editingAttraction
                      ? (editingAttraction.productId || getDisplayProductId(editingAttraction))
                      : assignedProductId;
                    navigator.clipboard.writeText(idToCopy);
                    setIsCopiedId(true);
                    setTimeout(() => setIsCopiedId(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Copy Product ID"
                >
                  <span>ID {editingAttraction ? (editingAttraction.productId || getDisplayProductId(editingAttraction)) : assignedProductId}</span>
                  {isCopiedId ? (
                    <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-sans font-medium">
                      <Check className="w-3 h-3" /> Copied
                    </span>
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-3">
                <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-tight truncate max-w-2xl">
                  {name || (editingAttraction ? editingAttraction.name : "New Activity")}
                </h1>

                {/* Status Segmented Control */}
                <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-medium shrink-0">
                  <button
                    type="button"
                    onClick={() => { setProductStatus("active"); setIsAvailable(true); }}
                    className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      productStatus === "active"
                        ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Active</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProductStatus("paused"); setIsAvailable(false); }}
                    className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      productStatus === "paused"
                        ? "bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Pause className="w-3 h-3" />
                    <span>Paused</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setProductStatus("draft"); setIsAvailable(false); }}
                    className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      productStatus === "draft"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span>Draft</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Actions */}
            <div className="flex items-center flex-wrap gap-2 shrink-0">
              {editingAttraction && (
                <a
                  href={`/attraction/${encodeURIComponent(editingAttraction.customSlug || editingAttraction.id)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/80 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="View on public storefront"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>View Live</span>
                </a>
              )}

              {editingAttraction && (
                <button
                  type="button"
                  onClick={handleDuplicateProduct}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/80 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Duplicate as a new draft"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Duplicate</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setConfirmDialog({
                    title: "Discard Unsaved Changes?",
                    message: "Any unsaved edits to this activity will be lost. Return to the Products list?",
                    confirmLabel: "Discard & Exit",
                    variant: "warning",
                    onConfirm: () => {
                      loadedIdRef.current = null;
                      setConfirmDialog(null);
                      navigate("/inventory");
                    }
                  });
                }}
                className="min-h-[38px] px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Discard
              </button>

              <button
                type="submit"
                form="attraction-form"
                className="min-h-[38px] inline-flex items-center gap-1.5 bg-[#0b66f5] hover:bg-[#0953c7] text-white px-4 py-2 rounded-lg font-medium transition-colors text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>

          {/* Main Editor Shell */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
            <div className="flex-1 flex flex-col">
              <form id="attraction-form" onSubmit={handleSave} className="w-full flex flex-col lg:flex-row bg-white dark:bg-slate-900 shrink-0">
                {/* Left Sidebar: Primary Tabs + Section Outline + Quick Facts */}
                <aside className="lg:w-64 bg-slate-50/70 dark:bg-slate-950/40 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-3 sm:p-4 shrink-0 flex flex-col gap-5">
                  <nav aria-label="Activity editor tabs" className="flex flex-row lg:flex-col gap-1 overflow-x-auto no-scrollbar lg:overflow-x-visible">
                    {[
                      { key: "Primary", label: "Primary Details", icon: <Home className="w-4 h-4" /> },
                      { key: "Variants", label: "Ticket Variants", count: variants.length, icon: <Layers className="w-4 h-4" /> },
                      { key: "Gallery", label: "Gallery", count: galleryUrls.length, icon: <Image className="w-4 h-4" /> },
                      { key: "Live Ticket Preview", label: "Live Preview", icon: <Compass className="w-4 h-4" /> }
                    ].map(tab => {
                      const isActive = activeTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveTab(tab.key)}
                          className={`min-h-[40px] py-2 px-3 rounded-lg text-left text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-between gap-2 ${
                            isActive
                              ? "bg-[#0b66f5]/10 text-[#0b66f5] dark:bg-[#0b66f5]/20 dark:text-sky-300 font-semibold"
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className={isActive ? "text-[#0b66f5] dark:text-sky-400" : "text-slate-400"}>{tab.icon}</span>
                            <span className="truncate">{tab.label}</span>
                          </span>
                          {tab.count !== undefined && (
                            <span className={`text-xs font-mono tabular-nums ${
                              isActive ? "text-[#0b66f5] dark:text-sky-300" : "text-slate-400 dark:text-slate-500"
                            }`}>
                              {tab.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>

                  {/* Contextual Section Quick-Jump (Desktop, Primary tab) */}
                  {activeTab === "Primary" && (
                    <div className="hidden lg:block pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-1">
                      <p className="px-3 pb-1 text-xs font-medium text-slate-400 dark:text-slate-500">
                        Sections
                      </p>
                      {[
                        { id: "sec-basic", label: "Basic Information" },
                        { id: "sec-highlights", label: "Experience Highlights" },
                        { id: "sec-locale", label: "Time Zone & Currency" },
                        { id: "sec-classification", label: "Classification & Supplier" },
                        { id: "sec-pricing", label: "Pricing & Limits" },
                        { id: "sec-schedule", label: "Schedule & Hours" },
                        { id: "sec-policies", label: "Booking Policies" },
                        { id: "sec-seo", label: "SEO & URL Slug" },
                      ].map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => document.getElementById(sec.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                          className="w-full text-left px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer truncate"
                        >
                          {sec.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Quiet Snapshot Summary (Desktop) */}
                  <div className="hidden lg:block mt-auto pt-4 border-t border-slate-200/80 dark:border-slate-800 px-3 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-between gap-2">
                      <span>Base price</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {selectedCurrencyObj.code} {Number(price || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Variants</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{variants.length}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Gallery media</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{galleryUrls.length}</span>
                    </div>
                    {city && (
                      <div className="flex items-center justify-between gap-2">
                        <span>City</span>
                        <span className="truncate text-slate-700 dark:text-slate-300 max-w-[120px]">{city}</span>
                      </div>
                    )}
                  </div>
                </aside>

                <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
                  {/* TAB 1: Primary */}
                  {activeTab === "Primary" && (
                    <div className="space-y-6 animate-in fade-in duration-300">
                      {/* Section 0: Booking Mode Overview */}
                      <div className="p-4 sm:p-5 bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <Activity className="w-4 h-4 text-[#0b66f5] dark:text-sky-400 mt-0.5 shrink-0" />
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                Variant Booking Modes
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Choose Manual checkout or Affiliate redirect separately for each ticket variant.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab("Variants")}
                            className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto shrink-0"
                          >
                            <span>Manage Variants</span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                        </div>

                        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {variants.length} {variants.length === 1 ? "variant" : "variants"} configured
                          </span>
                          {variants.length === 0 ? (
                            <span className="text-slate-400 dark:text-slate-500">
                              Add a ticket variant to configure booking mode.
                            </span>
                          ) : (
                            variants.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => {
                                  setActiveTab("Variants");
                                  setEditingVariantId(v.id);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0b66f5] dark:hover:text-sky-400 transition-colors cursor-pointer"
                                title="Edit variant booking mode"
                              >
                                {v.bookingMode === 'affiliate' ? (
                                  <ExternalLink className="w-3 h-3 text-violet-600 dark:text-violet-400 shrink-0" />
                                ) : (
                                  <Calendar className="w-3 h-3 text-[#0b66f5] dark:text-sky-400 shrink-0" />
                                )}
                                <span className="max-w-[140px] truncate">{v.name}</span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {v.bookingMode === 'affiliate' ? (v.affiliateConfig?.vendorName || 'Affiliate') : 'Manual'}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Section 1: Basic Information */}
                      <section id="sec-basic" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Basic Information</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Activity title, destination location, and permanent system ID.</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                            <div className="lg:col-span-3">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Activity Name <span className="text-rose-500">*</span>
                              </label>
                              <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Skip-the-line Eiffel Tower Summit Access"
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 font-medium text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Product ID
                              </label>
                              <input
                                type="text"
                                readOnly
                                disabled
                                value={editingAttraction ? (editingAttraction.productId || getDisplayProductId(editingAttraction)) : assignedProductId}
                                className="w-full min-h-[40px] bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm font-mono tabular-nums text-slate-600 dark:text-slate-300 cursor-not-allowed select-all"
                              />
                              <p className="text-[11px] text-slate-400 mt-1">Auto-assigned, permanent.</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Region
                              </label>
                              <select
                                value={region}
                                onChange={(e) => handleRegionChange(e.target.value)}
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100"
                              >
                                {Object.keys(GEOGRAPHY_DATA).map((r) => (
                                  <option key={r} value={r}>{r}</option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Country
                              </label>
                              <select
                                value={country}
                                onChange={(e) => handleCountryChange(e.target.value)}
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100"
                              >
                                {getCountriesForRegion(region).map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                                {!country && <option value="">Select Country</option>}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                City <span className="text-rose-500">*</span>
                              </label>
                              <select
                                required
                                value={city}
                                onChange={(e) => handleCityChange(e.target.value)}
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100"
                              >
                                {getCitiesForCountry(region, country).map((ct) => (
                                  <option key={ct} value={ct}>{ct}</option>
                                ))}
                                {!city && <option value="">Select City</option>}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Address or Meeting Point
                            </label>
                            <input
                              type="text"
                              value={location}
                              onChange={(e) => setLocation(e.target.value)}
                              placeholder="e.g. Champ de Mars, 5 Avenue Anatole France, 75007 Paris"
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100"
                            />
                          </div>
                        </div>
                      </section>

                      {/* Section 2: Experience Highlights */}
                      <section id="sec-highlights" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                              Experience Highlights
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Key bullet points shown on the public activity detail page.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-medium">
                              <button
                                type="button"
                                onClick={() => setHighlightsEditorMode('visual')}
                                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                  highlightsEditorMode === 'visual'
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                              >
                                Visual List
                              </button>
                              <button
                                type="button"
                                onClick={() => setHighlightsEditorMode('raw')}
                                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                  highlightsEditorMode === 'raw'
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                              >
                                Bulk Text
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => setHighlightsInput(DEFAULT_STANDARD_HIGHLIGHTS.join('\n'))}
                              className="text-xs text-[#0b66f5] dark:text-sky-400 hover:underline font-medium px-2 py-1 cursor-pointer whitespace-nowrap"
                              title="Reset to 5 standard attraction highlights"
                            >
                              Reset Default
                            </button>
                          </div>
                        </div>

                        {highlightsEditorMode === 'visual' ? (
                          <div className="space-y-3">
                            {(() => {
                              const items = highlightsInput.split('\n').filter(Boolean);
                              return (
                                <>
                                  {items.length === 0 ? (
                                    <div className="p-5 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                                      No custom highlights yet. Add a bullet below or reset to the default set.
                                    </div>
                                  ) : (
                                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                                      {items.map((item, idx) => (
                                        <div
                                          key={idx}
                                          className="flex items-center gap-2.5 px-3 py-2 bg-white dark:bg-slate-950/40 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                                        >
                                          <span className="w-5 text-center font-mono tabular-nums text-xs text-slate-400 shrink-0">
                                            {idx + 1}.
                                          </span>
                                          <input
                                            type="text"
                                            value={item}
                                            onChange={(e) => {
                                              const updated = [...items];
                                              updated[idx] = e.target.value;
                                              setHighlightsInput(updated.join('\n'));
                                            }}
                                            placeholder="Enter highlight bullet text..."
                                            className="flex-1 min-w-0 bg-transparent border-0 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-0 px-1"
                                          />
                                          <div className="flex items-center gap-0.5 shrink-0">
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() => {
                                                if (idx === 0) return;
                                                const updated = [...items];
                                                const temp = updated[idx - 1];
                                                updated[idx - 1] = updated[idx];
                                                updated[idx] = temp;
                                                setHighlightsInput(updated.join('\n'));
                                              }}
                                              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed rounded"
                                              title="Move up"
                                            >
                                              <ChevronUp className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={idx === items.length - 1}
                                              onClick={() => {
                                                if (idx === items.length - 1) return;
                                                const updated = [...items];
                                                const temp = updated[idx + 1];
                                                updated[idx + 1] = updated[idx];
                                                updated[idx] = temp;
                                                setHighlightsInput(updated.join('\n'));
                                              }}
                                              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed rounded"
                                              title="Move down"
                                            >
                                              <ChevronDown className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const updated = items.filter((_, i) => i !== idx);
                                                setHighlightsInput(updated.join('\n'));
                                              }}
                                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                                              title="Delete highlight"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                                    <input
                                      type="text"
                                      value={newHighlightText}
                                      onChange={(e) => setNewHighlightText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          if (newHighlightText.trim()) {
                                            const updated = [...items, newHighlightText.trim()];
                                            setHighlightsInput(updated.join('\n'));
                                            setNewHighlightText("");
                                          }
                                        }
                                      }}
                                      placeholder="Add a highlight (e.g. Skip-the-line entrance included)"
                                      className="flex-1 min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (newHighlightText.trim()) {
                                          const updated = [...items, newHighlightText.trim()];
                                          setHighlightsInput(updated.join('\n'));
                                          setNewHighlightText("");
                                        }
                                      }}
                                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0b66f5] hover:bg-[#0953c7] text-white rounded-lg text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Add Highlight</span>
                                    </button>
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <textarea
                              rows={6}
                              value={highlightsInput}
                              onChange={(e) => setHighlightsInput(e.target.value)}
                              placeholder="Enter one highlight point per line..."
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 leading-relaxed"
                            />
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              One bullet per line. Each line renders separately on the customer detail page.
                            </p>
                          </div>
                        )}

                        {/* Storefront Highlights Preview */}
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Public Page Preview
                          </p>
                          <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-lg border border-slate-200/70 dark:border-slate-800 space-y-2">
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-white tracking-wide">
                              Highlights
                            </h4>
                            <ul className="list-disc pl-5 space-y-1.5 text-slate-700 dark:text-slate-300 text-xs leading-relaxed">
                              {highlightsInput.split('\n').filter(Boolean).map((item, idx) => (
                                <li key={idx} className="marker:text-[#0b66f5]">
                                  {item}
                                </li>
                              ))}
                              {highlightsInput.split('\n').filter(Boolean).length === 0 && (
                                <li className="marker:text-slate-400 text-slate-400">
                                  No highlights configured yet.
                                </li>
                              )}
                            </ul>
                          </div>
                        </div>
                      </section>

                      {/* Section 3: Time Zone & Currency */}
                      <section id="sec-locale" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Time Zone & Currency</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Local timezone for booking cutoffs and base settlement currency.</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Time Zone <span className="text-rose-500">*</span>
                            </label>
                            <select
                              required
                              value={timezone}
                              onChange={(e) => setTimezone(e.target.value)}
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <option value="">Select Time Zone</option>
                              {TIMEZONES.map((tz) => (
                                <option key={tz.value} value={tz.value}>
                                  {tz.label}
                                </option>
                              ))}
                            </select>
                            <p className="text-[11px] text-slate-400 mt-1">Used for timezone-aware availability and local deadlines.</p>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Currency <span className="text-rose-500">*</span>
                            </label>
                            <select
                              required
                              value={currencyCode}
                              onChange={(e) => setCurrencyCode(e.target.value)}
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <option value="">Select Currency</option>
                              {CURRENCIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.code} - {c.name}
                                </option>
                              ))}
                            </select>
                            <p className="text-[11px] text-slate-400 mt-1">Used to compute accurate local currency conversions.</p>
                          </div>
                        </div>
                      </section>

                      {/* Section 4: Classification & Supplier */}
                      <section id="sec-classification" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Classification & Supplier</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Category assignment and registered experience operator.</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Category <span className="text-rose-500">*</span>
                            </label>
                            <select
                              value={categoryPresets.includes(category) ? category : "Custom Category"}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "Custom Category") {
                                  setCategory(categoryPresets.includes(category) ? "" : category);
                                } else {
                                  setCategory(val);
                                }
                              }}
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              {categoryPresets.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                              <option value="Custom Category">Custom Category</option>
                            </select>

                            {!categoryPresets.includes(category) && (
                              <div className="mt-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                <input
                                  type="text"
                                  required
                                  value={category}
                                  onChange={(e) => setCategory(e.target.value)}
                                  placeholder="Enter custom category name"
                                  className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            )}
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Provider / Supplier
                            </label>
                            <select
                              value={supplier === "Local Operator" ? "Local Operator" : "Custom Supplier"}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "Local Operator") {
                                  setSupplier("Local Operator");
                                } else {
                                  setSupplier("Custom Supplier");
                                }
                              }}
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <option value="Local Operator">Local Operator</option>
                              <option value="Custom Supplier">Custom Supplier</option>
                            </select>
                            {supplier !== "Local Operator" && (
                              <div className="mt-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                <input
                                  type="text"
                                  value={supplier === "Custom Supplier" ? "" : supplier}
                                  onChange={(e) => setSupplier(e.target.value || "Custom Supplier")}
                                  placeholder="Enter custom supplier name"
                                  className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Section 5: Merchandising Flags */}
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Visibility & Flags</p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <label className="flex items-center gap-2.5 cursor-pointer bg-slate-50/70 dark:bg-slate-950/40 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#0b66f5]/50 transition-colors">
                              <input
                                type="checkbox"
                                checked={isPopular}
                                onChange={(e) => setIsPopular(e.target.checked)}
                                className="w-4 h-4 text-[#0b66f5] rounded border-slate-300 focus:ring-[#0b66f5]"
                              />
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">Bestseller</span>
                            </label>
                            <label className="flex items-center gap-2.5 cursor-pointer bg-slate-50/70 dark:bg-slate-950/40 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#0b66f5]/50 transition-colors">
                              <input
                                type="checkbox"
                                checked={fastTrack}
                                onChange={(e) => setFastTrack(e.target.checked)}
                                className="w-4 h-4 text-[#0b66f5] rounded border-slate-300 focus:ring-[#0b66f5]"
                              />
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">Trending</span>
                            </label>
                            <label className="flex items-center gap-2.5 cursor-pointer bg-slate-50/70 dark:bg-slate-950/40 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#0b66f5]/50 transition-colors">
                              <input
                                type="checkbox"
                                checked={isAvailable}
                                onChange={(e) => setIsAvailable(e.target.checked)}
                                className="w-4 h-4 text-[#0b66f5] rounded border-slate-300 focus:ring-[#0b66f5]"
                              />
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">Available for booking</span>
                            </label>
                          </div>
                        </div>
                      </section>

                      {/* Section 6: Pricing Configuration & Limits */}
                      <section id="sec-pricing" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pricing & Capacity Limits</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Base retail price, optional promotional discount, and daily guest limit.</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Original Price ({selectedCurrencyObj.code}) <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-mono">{selectedCurrencyObj.code}</span>
                              <input
                                type="number"
                                required
                                min="1"
                                step="0.01"
                                value={price}
                                onChange={(e) => {
                                  let val = e.target.value;
                                  if (val.length > 1 && val.startsWith('0') && !val.startsWith('0.')) {
                                    val = val.replace(/^0+/, '');
                                    if (val === '') val = '0';
                                  }
                                  setPrice(val);
                                }}
                                placeholder="85.00"
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-14 pr-3.5 py-2 text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Promo Price ({selectedCurrencyObj.code})
                            </label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400 text-xs font-mono">{selectedCurrencyObj.code}</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={discountPrice}
                                onChange={(e) => {
                                  let val = e.target.value;
                                  if (val.length > 1 && val.startsWith('0') && !val.startsWith('0.')) {
                                    val = val.replace(/^0+/, '');
                                    if (val === '') val = '0';
                                  }
                                  setDiscountPrice(val);
                                }}
                                placeholder="65.00"
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-14 pr-3.5 py-2 text-sm font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                              Max Capacity per Day
                            </label>
                            <div className="flex items-center gap-2">
                              <select
                                value={capacityType}
                                onChange={(e) => setCapacityType(e.target.value as "custom" | "no-limit")}
                                className="w-1/2 min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                              >
                                <option value="custom">Custom Limit</option>
                                <option value="no-limit">No Limit</option>
                              </select>

                              {capacityType === "custom" ? (
                                <input
                                  type="number"
                                  min="1"
                                  value={capacity}
                                  onChange={(e) => {
                                    let val = e.target.value;
                                    if (val.length > 1 && val.startsWith('0') && !val.startsWith('0.')) {
                                      val = val.replace(/^0+/, '');
                                      if (val === '') val = '0';
                                    }
                                    setCapacity(val);
                                  }}
                                  placeholder="500"
                                  className="w-1/2 min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                                />
                              ) : (
                                <div className="w-1/2 min-h-[40px] px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/50 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center">
                                  Unlimited
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Reference Currency Conversions */}
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Reference Currency Equivalents
                            </span>
                            <span className="text-slate-400">Indicative conversion preview</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                            {[
                              { code: "EUR", rate: 1 },
                              { code: "USD", rate: 1.08 },
                              { code: "GBP", rate: 0.85 },
                              { code: "INR", rate: 90.0 },
                              { code: "AED", rate: 3.97 },
                              { code: "AUD", rate: 1.64 }
                            ].map((curr) => {
                              const baseNum = Number(price) || 0;
                              const converted = (baseNum * curr.rate).toFixed(curr.code === "INR" ? 0 : 2);
                              return (
                                <div key={curr.code} className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">{curr.code}</span>
                                  <span className="block text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                                    {curr.code} {converted}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </section>

                      {/* Section 7: Schedule & Operational Hours */}
                      <section id="sec-schedule" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Schedule & Operational Hours</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Typical visit duration, operating days, months, and opening times.</p>
                        </div>

                        <div className="space-y-4">

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                  Duration Description
                                </label>
                                <div className="relative">
                                  <input
                                    type="text"
                                    value={duration}
                                    onChange={(e) => setDuration(e.target.value)}
                                    placeholder="e.g. 2-3 hours, Full Day, 45 minutes"
                                    className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-3.5 pr-10 py-2 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setIsDurationDropdownOpen(!isDurationDropdownOpen)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0b66f5] transition-colors cursor-pointer"
                                    title="Open duration picker"
                                  >
                                    <Clock className="w-4 h-4" />
                                  </button>

                                  {/* Digital Clock Popover */}
                                  {isDurationDropdownOpen && (
                                    <>
                                      <div 
                                        className="fixed inset-0 z-10" 
                                        onClick={() => setIsDurationDropdownOpen(false)}
                                      />
                                      <div className="absolute right-0 sm:left-0 mt-1.5 w-[min(16rem,calc(100vw-3rem))] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-20 p-4 space-y-4 animate-in fade-in slide-in-from-top-1 duration-200">
                                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                            <Clock className="w-3.5 h-3.5 text-[#0b66f5]" />
                                            Duration Picker
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setIsDurationDropdownOpen(false)}
                                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                          >
                                            <X className="w-4 h-4" />
                                          </button>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 mb-2">
                                          {["Flexible", "Half Day", "Full Day", "All Day", "Multi-day", "Ticket Only"].map(preset => (
                                            <button
                                              key={preset}
                                              type="button"
                                              onClick={() => {
                                                setDuration(preset);
                                                setDigitalHours("");
                                                setDigitalMinutes("");
                                                setIsDurationDropdownOpen(false);
                                              }}
                                              className="text-[10px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 py-1.5 rounded transition-colors"
                                            >
                                              {preset}
                                            </button>
                                          ))}
                                        </div>

                                        <div className="flex items-center gap-3">
                                          <div className="flex-1">
                                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hours</label>
                                            <input
                                              type="number"
                                              min="0"
                                              max="72"
                                              value={digitalHours}
                                              onChange={(e) => {
                                                const v = e.target.value;
                                                setDigitalHours(v === "" ? "" : Number(v));
                                              }}
                                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] text-center"
                                            />
                                          </div>
                                          <div className="text-lg font-semibold text-slate-300 dark:text-slate-700 mt-5">:</div>
                                          <div className="flex-1">
                                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Minutes</label>
                                            <input
                                              type="number"
                                              min="0"
                                              max="59"
                                              value={digitalMinutes}
                                              onChange={(e) => {
                                                const v = e.target.value;
                                                setDigitalMinutes(v === "" ? "" : Number(v));
                                              }}
                                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] text-center"
                                            />
                                          </div>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            let strParts = [];
                                            if (digitalHours) strParts.push(`${digitalHours} ${digitalHours === 1 ? 'hour' : 'hours'}`);
                                            if (digitalMinutes) strParts.push(`${digitalMinutes} ${digitalMinutes === 1 ? 'min' : 'mins'}`);
                                            setDuration(strParts.join(" ") || "Flexible");
                                            setIsDurationDropdownOpen(false);
                                          }}
                                          className="w-full bg-[#0b66f5] hover:bg-[#0953c7] text-white py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors text-center"
                                        >
                                          Set Duration
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="sm:col-span-2">
                                <div className="space-y-3">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Dropdown Checkbox list for Days of the Week */}
                                    <div className="relative">
                                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                        Operating Days
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => setIsDaysDropdownOpen(!isDaysDropdownOpen)}
                                        className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                                      >
                                        <span className="flex items-center gap-2 truncate">
                                          <Calendar className="w-4 h-4 text-slate-400" />
                                          <span className="truncate">
                                            {selectedDays.length === 0 ? "Select Operating Days..." : getDaysString(selectedDays)}
                                          </span>
                                        </span>
                                        {isDaysDropdownOpen ? (
                                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                                        ) : (
                                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                        )}
                                      </button>

                                      {/* Dropdown Card */}
                                      {isDaysDropdownOpen && (
                                        <>
                                          {/* Backdrop to close the dropdown */}
                                          <div 
                                            className="fixed inset-0 z-10" 
                                            onClick={() => setIsDaysDropdownOpen(false)}
                                          />
                                          <div className="absolute left-0 right-0 bottom-full mb-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl z-20 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in slide-in-from-bottom-1 duration-200">
                                            {/* Quick selectors */}
                                            <div className="p-2 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between gap-1 flex-wrap">
                                              <button
                                                type="button"
                                                onClick={() => handleSelectPresetDays("all")}
                                                className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                              >
                                                All Days
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleSelectPresetDays("weekdays")}
                                                className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                              >
                                                Weekdays
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleSelectPresetDays("weekends")}
                                                className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                              >
                                                Weekends
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleSelectPresetDays("none")}
                                                className="px-2 py-1 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 rounded text-[10px] font-bold border border-red-200 dark:border-red-900/40 transition-colors cursor-pointer"
                                              >
                                                Reset
                                              </button>
                                            </div>

                                            {/* Checkboxes list */}
                                            <div className="p-2.5 max-h-[220px] overflow-y-auto space-y-1">
                                              {DAYS_OF_WEEK.map((day) => {
                                                const isChecked = selectedDays.includes(day);
                                                return (
                                                  <label
                                                    key={day}
                                                    className="flex items-center gap-3 px-2.5 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer select-none transition-colors"
                                                  >
                                                    <input
                                                      type="checkbox"
                                                      checked={isChecked}
                                                      onChange={() => handleDayToggle(day)}
                                                      className="w-4 h-4 rounded text-[#5fa6d9] focus:ring-[#5fa6d9] border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 transition-colors cursor-pointer"
                                                    />
                                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                                      {day}
                                                    </span>
                                                  </label>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        </>
                                      )}
                                    </div>
                                    {/* Hours details input */}
                                    <div>
                                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                        Day-Wise Opening Hours
                                      </label>
                                      {selectedDays.length === 0 ? (
                                        <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs text-slate-500">
                                          Select operating days first to set hours.
                                        </div>
                                      ) : (
                                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                                          {selectedDays.map(day => (
                                            <div key={day} className="flex items-center gap-3">
                                              <div className="w-24 text-xs font-medium text-slate-600 dark:text-slate-400">
                                                {day}
                                              </div>
                                              <div className="relative flex-1">
                                                <Clock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                                                <input
                                                  type="text"
                                                  value={dayWiseHours[day] || "09:00 - 18:00"}
                                                  onChange={(e) => {
                                                    const newHours = { ...dayWiseHours, [day]: e.target.value };
                                                    setDayWiseHours(newHours);
                                                    updateGlobalHoursString(selectedMonths, selectedDays, monthWiseHours, newHours);
                                                  }}
                                                  placeholder="e.g. 09:00 - 18:00, Closed"
                                                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-[#0b66f5]"
                                                />
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* MONTH-WISE GRID */}
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Dropdown Checkbox list for Months */}
                                    <div className="relative">
                                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                        Operating Months
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => setIsMonthsDropdownOpen(!isMonthsDropdownOpen)}
                                        className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                                      >
                                        <span className="flex items-center gap-2 truncate">
                                          <Calendar className="w-4 h-4 text-slate-400" />
                                          <span className="truncate">
                                            {selectedMonths.length === 0 ? "Select Operating Months..." : getMonthsString(selectedMonths)}
                                          </span>
                                        </span>
                                        {isMonthsDropdownOpen ? (
                                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                                        ) : (
                                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                        )}
                                      </button>
                                      
                                      {/* Dropdown Card */}
                                      {isMonthsDropdownOpen && (
                                        <>
                                          {/* Backdrop to close the dropdown */}
                                          <div 
                                            className="fixed inset-0 z-10" 
                                            onClick={() => setIsMonthsDropdownOpen(false)}
                                          />
                                          <div className="absolute left-0 right-0 bottom-full mb-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl z-20 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in slide-in-from-bottom-1 duration-200">
                                            {/* Quick selectors */}
                                            <div className="p-2 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between gap-1 flex-wrap">
                                              <button type="button" onClick={() => handleSelectPresetMonths("all")} className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer">All Year</button>
                                              <button type="button" onClick={() => handleSelectPresetMonths("summer")} className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer">Summer</button>
                                              <button type="button" onClick={() => handleSelectPresetMonths("winter")} className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer">Winter</button>
                                              <button type="button" onClick={() => handleSelectPresetMonths("none")} className="px-2 py-1 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 rounded text-[10px] font-bold border border-red-200 dark:border-red-900/40 transition-colors cursor-pointer">Reset</button>
                                            </div>
                                            
                                            {/* Checkboxes list */}
                                            <div className="p-2.5 max-h-[220px] overflow-y-auto space-y-1">
                                              {MONTHS_OF_YEAR.map((month) => {
                                                const isChecked = selectedMonths.includes(month);
                                                return (
                                                  <label key={month} className="flex items-center gap-3 px-2.5 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer select-none transition-colors">
                                                    <input type="checkbox" checked={isChecked} onChange={() => handleMonthToggle(month)} className="w-4 h-4 rounded text-[#0b66f5] focus:ring-[#0b66f5] border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 transition-colors cursor-pointer" />
                                                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{month}</span>
                                                  </label>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        </>
                                      )}
                                    </div>

                                    {/* Month-Wise Hours details input */}
                                    <div>
                                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                        Month-Wise Opening Hours
                                      </label>
                                      {selectedMonths.length === 0 ? (
                                        <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs text-slate-500">
                                          Select operating months first to set hours.
                                        </div>
                                      ) : (
                                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                                          {selectedMonths.map(month => (
                                            <div key={month} className="flex items-center gap-3">
                                              <div className="w-24 text-xs font-medium text-slate-600 dark:text-slate-400">{month}</div>
                                              <div className="relative flex-1">
                                                <Clock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                                                <input type="text" value={monthWiseHours[month] || "09:00 - 18:00"} onChange={(e) => {
                                                    const val = e.target.value;
                                                    const newHours = { ...monthWiseHours, [month]: val };
                                                    setMonthWiseHours(newHours);
                                                    updateGlobalHoursString(selectedMonths, selectedDays, newHours, dayWiseHours);
                                                  }} placeholder="e.g. 09:00 - 18:00, Closed" className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-[#0b66f5]" />
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Formatted Preview */}
                                  <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded-lg p-3.5 space-y-1">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                      Saved Opening Hours Summary
                                    </p>
                                    <div className="w-full text-sm font-medium text-slate-800 dark:text-slate-200 whitespace-pre-line">
                                      {openingHours || "Not set"}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </section>

                      {/* Section 8: Booking Policies & Cutoffs */}
                      <section id="sec-policies" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Booking Policies & Cutoffs</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Lead-time cutoffs and last-minute availability overrides.</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                          <div className="space-y-3">
                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Activity Lead Time
                            </p>
                            <label className="flex items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={leadTimeEnabled}
                                onChange={(e) => setLeadTimeEnabled(e.target.checked)}
                                className="w-4 h-4 rounded text-[#0b66f5] focus:ring-[#0b66f5] border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              <span className="text-sm text-slate-700 dark:text-slate-300">
                                Enforce booking lead time cutoff
                              </span>
                            </label>

                            {leadTimeEnabled && (
                              <div className="flex items-center gap-2 animate-in fade-in duration-200">
                                <input
                                  type="number"
                                  min="1"
                                  value={leadTimeValue}
                                  onChange={(e) => setLeadTimeValue(Number(e.target.value))}
                                  className="w-24 min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                                />
                                <select
                                  value={leadTimeUnit}
                                  onChange={(e) => setLeadTimeUnit(e.target.value as any)}
                                  className="flex-1 min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                                >
                                  <option value="minutes">Minutes</option>
                                  <option value="hours">Hours</option>
                                  <option value="days">Days</option>
                                </select>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Last-Minute Booking Override
                            </p>
                            <label className={`flex items-start gap-2.5 cursor-pointer p-3.5 rounded-lg border transition-colors ${allowLastMinuteBooking ? 'border-[#0b66f5] bg-[#0b66f5]/5 dark:bg-[#0b66f5]/10' : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40'}`}>
                              <input
                                type="checkbox"
                                checked={allowLastMinuteBooking}
                                onChange={(e) => setAllowLastMinuteBooking(e.target.checked)}
                                className="w-4 h-4 mt-0.5 rounded text-[#0b66f5] focus:ring-[#0b66f5] border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              />
                              <div>
                                <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                                  Allow last-minute bookings
                                </span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  Overrides lead time limits for unsold inventory.
                                </span>
                              </div>
                            </label>
                          </div>
                        </div>
                      </section>

                      {/* Section 9: Search Engine Optimization (SEO) & URL Slug */}
                      <section id="sec-seo" className="scroll-mt-28 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                              Search Engine Optimization & URL Slug
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Customize the public page path and how this activity appears in search results.
                            </p>
                          </div>
                        </div>

                        {/* Google SERP Preview */}
                        <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-lg border border-slate-200/70 dark:border-slate-800 space-y-1">
                          <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                            <span className="font-medium text-slate-800 dark:text-slate-200">Tiqsey</span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-500 break-all font-mono text-[11px]">
                              tiqsey.com/attraction/{customSlug || (editingAttraction ? editingAttraction.id : "ticket")}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-[#1a0dab] dark:text-[#8ab4f8]">
                            {(seoTitle || name || "Activity Name")} | Official Tickets & Tours | Tiqsey
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {seoDescription || description || "Book official tickets and skip-the-line passes with instant mobile confirmation, flexible cancellation, and 24/7 customer support on Tiqsey."}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                Custom URL Slug
                              </label>
                              <span className="text-[11px] text-slate-400 font-mono truncate max-w-[180px]">
                                /attraction/{customSlug || (editingAttraction ? editingAttraction.id : "")}
                              </span>
                            </div>
                            <input
                              type="text"
                              value={customSlug}
                              onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                              placeholder="e.g. acropolis-fast-track-ticket"
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                SEO Meta Title
                              </label>
                              <span className={`text-[11px] font-mono tabular-nums ${(seoTitle.length > 60) ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                                {seoTitle.length}/60
                              </span>
                            </div>
                            <input
                              type="text"
                              value={seoTitle}
                              onChange={(e) => setSeoTitle(e.target.value)}
                              placeholder="e.g. Skip-the-Line Louvre Museum Tickets"
                              className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              SEO Meta Description
                            </label>
                            <span className={`text-[11px] font-mono tabular-nums ${(seoDescription.length > 160) ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                              {seoDescription.length}/160
                            </span>
                          </div>
                          <textarea
                            rows={3}
                            value={seoDescription}
                            onChange={(e) => setSeoDescription(e.target.value)}
                            placeholder="Write 1–2 concise sentences that appear under the title in search results..."
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-[#0b66f5] focus:ring-2 focus:ring-[#0b66f5]/15 leading-relaxed"
                          />
                        </div>
                      </section>

                    </div>
                  )}

                                    {/* TAB: Variants */}
                  {activeTab === "Variants" &&
                    (editingVariantId !== null ? (
                      renderVariantEditor()
                    ) : (
                      <div className="space-y-5 animate-in fade-in duration-300">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Ticket Variants & Options</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Configure age policies, included perks, booking mode, and date or timeslot pricing.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const newVariant: Variant = {
                                id: `var-${Date.now()}`,
                                name: "New Variant Option",
                                agePolicy: "All Ages",
                                notes: "",
                                priceIncludes: "",
                                otherDetails: "",
                                rules: []
                              };
                              setVariants([...variants, newVariant]);
                            }}
                            className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 bg-[#0b66f5] hover:bg-[#0953c7] text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Variant
                          </button>
                        </div>

                        {variants.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-12 px-4 bg-slate-50/60 dark:bg-slate-950/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                            <Users className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-2.5" />
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">No variants configured</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md text-center">
                              Add ticket tiers such as Adult, Child, or VIP Guided Tour with their own pricing, booking mode, and inventory limits.
                            </p>
                            <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full max-w-md">
                              <button
                                type="button"
                                onClick={() => {
                                  const newVariant: Variant = {
                                    id: `var-${Date.now()}`,
                                    name: "Adult Ticket (General Admission)",
                                    agePolicy: "Age 18-64",
                                    notes: "Please arrive 15 minutes before the time slot.",
                                    priceIncludes: "General admission entry, audio guide app.",
                                    otherDetails: "Instant confirmation.",
                                    rules: []
                                  };
                                  setVariants([newVariant]);
                                }}
                                className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 bg-[#0b66f5] hover:bg-[#0953c7] text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Default Variant
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const cleanName = name.includes(':')
                                    ? name.split(':')[0]
                                    : name.replace(/Entrance Tickets|Entrance Ticket|Tickets|Ticket/gi, '').trim();

                                  const basePriceVal = Number(price) || 20;

                                  const fetchedVariants: Variant[] = [
                                    {
                                      id: `var-general-${Date.now()}-1`,
                                      name: "General Admission Entrance Ticket",
                                      agePolicy: "All Ages",
                                      notes: "Timed entry slots guarantee immediate access without waiting.",
                                      priceIncludes: `Admission to ${cleanName} permanent collection.`,
                                      otherDetails: "Instant mobile voucher confirmation.",
                                      rules: [
                                        {
                                          id: `rule-gen-${Date.now()}-1`,
                                          date: new Date().toISOString().split('T')[0],
                                          timeSlot: "11:00 AM",
                                          price: basePriceVal,
                                          inventory: 150
                                        }
                                      ]
                                    },
                                    {
                                      id: `var-nonstop-${Date.now()}-2`,
                                      name: "Non-stop 2-Day Explorer Pass",
                                      agePolicy: "All Ages",
                                      notes: "Experience two days of unrestricted exploration.",
                                      priceIncludes: "Fast-track admission past standard queues.",
                                      otherDetails: "Flexible 48 Hours validity.",
                                      rules: [
                                        {
                                          id: `rule-ns-${Date.now()}-2`,
                                          date: new Date().toISOString().split('T')[0],
                                          timeSlot: "11:00 AM",
                                          price: Math.round(basePriceVal * 1.15),
                                          inventory: 100
                                        }
                                      ]
                                    },
                                    {
                                      id: `var-7day-${Date.now()}-3`,
                                      name: "2-Day Explorer Pass (Valid 7 Days)",
                                      agePolicy: "All Ages",
                                      notes: "Perfect for paced discovery of temporary galleries.",
                                      priceIncludes: "Visit twice at any time within a 7-day period.",
                                      otherDetails: "7 Days Validity from first use.",
                                      rules: [
                                        {
                                          id: `rule-7d-${Date.now()}-3`,
                                          date: new Date().toISOString().split('T')[0],
                                          timeSlot: "11:00 AM",
                                          price: Math.round(basePriceVal * 1.45),
                                          inventory: 80
                                        }
                                      ]
                                    }
                                  ];
                                  setVariants(fetchedVariants);
                                }}
                                className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-medium px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-slate-400" /> Load Preset Tiers
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                            {variants.map((v) => {
                              const variantPrice = v.basePrice || (v.rules && v.rules.length > 0 ? v.rules[0].price : 0);
                              return (
                                <div key={v.id} className="p-4 sm:p-5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors flex flex-col gap-2.5">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white truncate">{v.name}</h4>
                                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                                        <span className={v.bookingMode === 'affiliate' ? 'text-violet-700 dark:text-violet-300 font-medium' : 'text-[#0b66f5] dark:text-sky-400 font-medium'}>
                                          {v.bookingMode === 'affiliate' ? `Affiliate · ${v.affiliateConfig?.vendorName || "Partner"}` : "Manual"}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className={v.isActive !== false ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400'}>
                                          {v.isActive !== false ? "Active" : "Inactive"}
                                        </span>
                                        {(v.bookingMode === 'affiliate' && (v.affiliateConfig?.clickCount || 0) > 0) && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-mono tabular-nums">{v.affiliateConfig?.clickCount} clicks</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center flex-wrap gap-1 shrink-0">
                                      <button type="button" onClick={() => setEditingVariantId(v.id)} className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer" title="Edit Variant">
                                        <Edit className="w-3.5 h-3.5" /> <span>Edit</span>
                                      </button>
                                      <button type="button" onClick={() => {
                                        const cloned = {...v, id: `var-${Date.now()}`, name: v.name + " (Copy)"};
                                        setVariants([...variants, cloned]);
                                      }} className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer" title="Clone Variant">
                                        <Copy className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Clone</span>
                                      </button>
                                      <button type="button" onClick={() => {
                                        const updated = variants.map(item => item.id === v.id ? { ...item, isActive: v.isActive === false ? true : false } : item);
                                        setVariants(updated);
                                      }} className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer" title={v.isActive === false ? "Make Active" : "Make Inactive"}>
                                        {v.isActive === false ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />} <span className="hidden sm:inline">{v.isActive === false ? "Activate" : "Pause"}</span>
                                      </button>
                                      <button type="button" onClick={() => {
                                        setConfirmDialog({
                                          title: "Delete Variant?",
                                          message: `Are you sure you want to delete ticket variant "${v.name}"?`,
                                          confirmLabel: "Delete Variant",
                                          variant: "danger",
                                          onConfirm: () => {
                                            setVariants(prev => prev.filter(item => item.id !== v.id));
                                            setConfirmDialog(null);
                                            triggerInventoryToast("Variant removed.", "info");
                                          }
                                        });
                                      }} className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md transition-colors cursor-pointer" title="Delete Variant">
                                        <Trash2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Delete</span>
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                      {selectedCurrencyObj.code} {variantPrice.toFixed(2)}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                                    <span>{v.duration || "2 Hours"}</span>
                                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                                    <span>{v.language || "English"}</span>
                                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                                    <span>{v.isTicketed !== false ? "Ticketed" : "Not Ticketed"}</span>
                                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                                    <span>Transfer: {v.transfer || "No"}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )
                  )}



                  {/* TAB 3: Gallery */}
                  {activeTab === "Gallery" && (
                    <div className="space-y-6 animate-in fade-in duration-300">
                      
                      {/* PRODUCT GALLERY CARD */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-8 shadow-xs">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-5 sm:mb-6">
                          Product Gallery
                        </h3>
                        
                        {/* Drag & Drop Area */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsGalleryDragging(true);
                          }}
                          onDragLeave={() => setIsGalleryDragging(false)}
                          onDrop={handleGalleryDrop}
                          className={`rounded-2xl p-6 sm:p-10 flex flex-col items-center justify-center text-center transition-all duration-200 ${
                            isGalleryDragging
                              ? "bg-sky-50 dark:bg-sky-950/30 border-2 border-dashed border-sky-400"
                              : "bg-slate-50/50 dark:bg-slate-950/20 hover:bg-slate-50 dark:hover:bg-slate-950/40"
                          }`}
                        >
                          {/* Overlapping Photos Icon */}
                          <div className="mb-3 text-slate-700 dark:text-slate-300">
                            <svg className="w-9 h-9 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                              <rect width="13" height="13" x="8" y="8" rx="2" />
                              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                              <circle cx="12.5" cy="12.5" r="1" />
                              <path d="m20 18-3.5-3.5a1 1 0 0 0-1.4 0L9 20" />
                            </svg>
                          </div>

                          <h4 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                            Drag & Drop Images Here
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                            Upload JPG, PNG, WEBP · Maximum 10 MB per image
                          </p>

                          <div className="flex flex-col items-center gap-2 w-full">
                            <label className="min-h-[40px] inline-flex items-center justify-center px-6 py-2 rounded-full text-xs font-semibold bg-[#e0f2fe] text-[#0284c7] hover:bg-[#bae6fd] dark:bg-sky-950/50 dark:text-sky-400 dark:hover:bg-sky-900/60 cursor-pointer transition-colors shadow-2xs">
                              <span>Upload Media</span>
                              <input
                                type="file"
                                multiple
                                accept="image/*"
                                onChange={handleGalleryFileChange}
                                className="hidden"
                              />
                            </label>

                            <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
                              <button
                                type="button"
                                onClick={() => setMediaPickerTarget('gallery')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>Choose from Media Library</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowGalleryUrlInput(!showGalleryUrlInput)}
                                className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors underline cursor-pointer"
                              >
                                {showGalleryUrlInput ? "Hide URL input" : "Or paste image link"}
                              </button>
                            </div>

                            {showGalleryUrlInput && (
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-2 w-full max-w-md">
                                <input
                                  type="text"
                                  value={newUrlInput}
                                  onChange={(e) => setNewUrlInput(e.target.value)}
                                  placeholder="https://example.com/image.jpg"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleAddUrlToGallery();
                                    }
                                  }}
                                  className="flex-1 min-h-[38px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-sky-500"
                                />
                                <button
                                  type="button"
                                  onClick={handleAddUrlToGallery}
                                  className="min-h-[38px] px-4 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Add
                                </button>
                              </div>
                            )}
                          </div>

                          {galleryUploadProgress && (
                            <div className="mt-4 w-full max-w-md space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-semibold text-sky-700 dark:text-sky-300">
                                <span className="inline-flex items-center gap-1.5">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Uploading image {galleryUploadProgress.current} of {galleryUploadProgress.total} to Supabase...
                                </span>
                                <span>{galleryUploadProgress.percent}%</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-sky-100 dark:bg-sky-950 overflow-hidden">
                                <div
                                  className="h-full bg-sky-600 transition-all duration-200"
                                  style={{ width: `${galleryUploadProgress.percent}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {failedGalleryUploads.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                            <div className="space-y-0.5">
                              <p className="font-bold inline-flex items-center gap-1.5">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                {failedGalleryUploads.length} gallery file{failedGalleryUploads.length === 1 ? '' : 's'} failed to upload
                              </p>
                              <p className="text-[11px] opacity-90">
                                {failedGalleryUploads[0].file.name}: {failedGalleryUploads[0].error}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleMultipleGalleryFiles(failedGalleryUploads.map((f) => f.file))}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Retry Failed ({failedGalleryUploads.length})
                            </button>
                          </div>
                        )}

                        {/* Product Images Header */}
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-8 mb-5">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                            Product Images ({galleryUrls.length})
                          </h3>
                          <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-[#eafaf1] text-[#1e824c] border border-[#c3edd7] dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60">
                            1 Cover Image
                          </span>
                        </div>

                        {galleryUrls.length === 0 ? (
                          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center bg-slate-50/20 dark:bg-slate-950/5">
                            <Image className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                            <p className="text-xs text-slate-500 font-medium">No media uploaded yet for this product.</p>
                            <p className="text-[11px] text-slate-400 mt-1">Upload photos using the area above.</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                            {galleryUrls.map((url, index) => {
                              const isCover = (url === imageUrl) || (!imageUrl && index === 0);
                              return (
                                <div
                                  key={`${url}-${index}`}
                                  draggable
                                  onDragStart={() => handleCardDragStart(index)}
                                  onDragOver={(e) => handleCardDragOver(e, index)}
                                  onDragEnd={handleCardDragEnd}
                                  className={`space-y-2.5 group transition-all duration-200 ${
                                    draggedGalleryIndex === index ? "opacity-50 scale-98" : ""
                                  }`}
                                >
                                  {/* Aspect Ratio 4:3 Image Container with Rounded Corners */}
                                  <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shadow-2xs border border-slate-200/70 dark:border-slate-800 cursor-grab active:cursor-grabbing">
                                    <img
                                      src={url}
                                      alt={`Product image ${index + 1}`}
                                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-102 select-none"
                                      referrerPolicy="no-referrer"
                                    />
                                    
                                    {/* Action overlay: always visible on touch/mobile, hover-revealed on desktop */}
                                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                      <button
                                        type="button"
                                        onClick={() => deleteGalleryItem(index)}
                                        className="p-2 bg-black/65 hover:bg-red-600 text-white rounded-full backdrop-blur-xs transition-colors cursor-pointer"
                                        title="Delete image"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Caption Row Beneath Image */}
                                  {isCover ? (
                                    <div className="pt-0.5">
                                      <span className="inline-flex items-center px-3.5 py-0.5 rounded-full text-xs font-semibold bg-[#eafaf1] text-[#1e824c] border border-[#c3edd7] dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60">
                                        Cover Image
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between pt-0.5 px-0.5">
                                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                        Image {String(index + 1).padStart(2, "0")}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setImageUrl(url)}
                                        className="text-xs text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 font-medium hover:underline cursor-pointer"
                                      >
                                        Set as cover
                                      </button>
                                    </div>
                                  )}

                                  {/* Shift controls when reordering expanded */}
                                  {isReordering && (
                                    <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800">
                                      <span>Move:</span>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={index === 0}
                                          onClick={() => moveLeft(index)}
                                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 disabled:opacity-30 disabled:pointer-events-none"
                                        >
                                          ←
                                        </button>
                                        <button
                                          type="button"
                                          disabled={index === galleryUrls.length - 1}
                                          onClick={() => moveRight(index)}
                                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 disabled:opacity-30 disabled:pointer-events-none"
                                        >
                                          →
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Bottom reorder helper bar */}
                        <div className="flex items-center justify-between pt-6 mt-4 border-t border-slate-100 dark:border-slate-800">
                          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                            Drag images to reorder. Set any image as the cover image...
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsReordering(!isReordering)}
                            className="w-8 h-8 rounded-full border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-2xs shrink-0 cursor-pointer"
                            title="Toggle order nudgers"
                          >
                            <svg
                              className={`w-4 h-4 transition-transform duration-200 ${isReordering ? "rotate-180" : ""}`}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M12 5v14M19 12l-7 7-7-7" />
                            </svg>
                          </button>
                        </div>

                        {/* Activity Promo Video Section (Supabase Storage permanent video) */}
                        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Film className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                                Activity Video Showcase (Optional)
                              </h3>
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                                {uploadingVideo ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Uploading {videoUploadProgress}%</span>
                                  </>
                                ) : (
                                  <>
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>Upload Video</span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="video/mp4,video/webm,video/quicktime"
                                  disabled={uploadingVideo}
                                  onChange={handleActivityVideoFileChange}
                                  className="hidden"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => setMediaPickerTarget('video')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-200 cursor-pointer"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>Media Library</span>
                              </button>
                            </div>
                          </div>

                          {uploadingVideo && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs font-semibold text-sky-700 dark:text-sky-300">
                                <span>Uploading video to Supabase Storage (attractions/videos)...</span>
                                <span>{videoUploadProgress}%</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-sky-100 dark:bg-sky-950 overflow-hidden">
                                <div
                                  className="h-full bg-sky-600 transition-all duration-200"
                                  style={{ width: `${Math.max(5, videoUploadProgress)}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {videoUploadError && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                {videoUploadError}
                              </span>
                              {lastFailedVideoFile && (
                                <button
                                  type="button"
                                  onClick={() => uploadActivityVideoFile(lastFailedVideoFile)}
                                  disabled={uploadingVideo}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  Retry Video Upload
                                </button>
                              )}
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              value={videoUrl}
                              onChange={(e) => setVideoUrl(e.target.value)}
                              placeholder="Supabase Storage video URL (MP4, WebM, MOV up to 50 MB)"
                              className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-sky-500"
                            />
                            {videoUrl && (
                              <button
                                type="button"
                                onClick={() => setVideoUrl("")}
                                className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg border border-rose-200 dark:border-rose-900/50 cursor-pointer"
                              >
                                Remove Video
                              </button>
                            )}
                          </div>

                          {videoUrl && (
                            <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 max-w-xl">
                              <video
                                key={videoUrl}
                                src={videoUrl}
                                controls
                                playsInline
                                preload="metadata"
                                className="w-full max-h-[280px] bg-black"
                              />
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  )}

                  {/* TAB 4: Live Ticket Preview */}
                  {activeTab === "Live Ticket Preview" && (() => {
                    const readinessChecks = [
                      { label: "Activity title added", ok: Boolean(name.trim()) },
                      { label: "City selected", ok: Boolean(city.trim()) },
                      { label: "Base price greater than 0", ok: Number(price || 0) > 0 },
                      { label: "Cover image uploaded", ok: Boolean(imageUrl.trim() || galleryUrls.length > 0) },
                      { label: "At least one highlight bullet", ok: highlightsInput.split('\n').filter(Boolean).length > 0 },
                      { label: "At least one ticket variant", ok: variants.length > 0 },
                      { label: "SEO meta description set", ok: Boolean(seoDescription.trim()) },
                    ];
                    const passedCount = readinessChecks.filter((c) => c.ok).length;
                    return (
                      <div className="space-y-6 animate-in fade-in duration-300">
                        <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Live Storefront Preview
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Preview how travelers see this activity card and check publishing readiness before saving.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                          {/* Left: Storefront Card Preview */}
                          <div className="xl:col-span-6 flex justify-center p-5 sm:p-6 bg-slate-50/70 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800">
                            <div className="w-full max-w-sm pointer-events-none text-left">
                              <AttractionCard
                                attr={{
                                  id: editingAttraction?.id || "preview-id",
                                  name: name || "Untitled Activity",
                                  location: location || city || "Location pending",
                                  city: city || "City",
                                  category: category || "Category",
                                  rating: 4.8,
                                  reviewsCount: 12,
                                  price: Number(price || 0),
                                  discountPrice: discountPrice ? Number(discountPrice) : undefined,
                                  imageUrl: imageUrl || galleryUrls[0] || "",
                                  isPopular: isPopular,
                                  fastTrack: fastTrack,
                                  region: region || "Europe",
                                  description: description || "Add a short summary to preview description copy on the storefront card.",
                                  highlights: highlightsInput.split('\n').filter(Boolean),
                                  included: includedInput.split('\n').filter(Boolean),
                                  duration: duration || "Flexible",
                                  provider: supplier || "Provider",
                                  openingHours: openingHours || "",
                                  bookingMode: bookingMode,
                                  affiliateConfig: bookingMode === 'affiliate' ? {
                                    vendorName: affiliateVendor || undefined,
                                    affiliateUrl: affiliateUrl || "",
                                    affiliateProductId: affiliateProductId || undefined,
                                    trackingParams: affiliateTrackingParams || undefined,
                                    redirectBehavior: affiliateRedirectBehavior,
                                    clickCount: affiliateClickCount
                                  } : undefined
                                }}
                              />
                            </div>
                          </div>

                          {/* Right: Readiness & Booking Mode Summary */}
                          <div className="xl:col-span-6 space-y-5">
                            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                                  Publishing Readiness
                                </h4>
                                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                  {passedCount}/{readinessChecks.length} complete
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#0b66f5] transition-all duration-200"
                                  style={{ width: `${Math.round((passedCount / readinessChecks.length) * 100)}%` }}
                                />
                              </div>
                              <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
                                {readinessChecks.map((check) => (
                                  <li key={check.label} className="py-2 flex items-center gap-2.5 text-xs">
                                    {check.ok ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    ) : (
                                      <AlertCircle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                                    )}
                                    <span className={check.ok ? "text-slate-800 dark:text-slate-200 font-medium" : "text-slate-500 dark:text-slate-400"}>
                                      {check.label}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className={`p-4 rounded-xl border flex items-start gap-3 text-xs ${
                              bookingMode === 'affiliate'
                                ? 'bg-violet-50/60 dark:bg-violet-950/20 border-violet-200 dark:border-violet-800/60'
                                : 'bg-blue-50/60 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/60'
                            }`}>
                              {bookingMode === 'affiliate' ? (
                                <>
                                  <ExternalLink className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                                  <div className="space-y-1">
                                    <p className="font-semibold text-violet-900 dark:text-violet-200">
                                      Affiliate Mode · {affiliateVendor || "Third-Party Partner"}
                                    </p>
                                    <p className="text-violet-700 dark:text-violet-300 leading-relaxed">
                                      Travelers are redirected to the configured partner URL ({affiliateUrl || "not set yet"}).
                                    </p>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <Calendar className="w-4 h-4 text-[#0b66f5] dark:text-sky-400 shrink-0 mt-0.5" />
                                  <div className="space-y-1">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                                      Manual Booking Mode
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                      Opens the internal booking flow with date selection, time slots, guest count, and native checkout.
                                    </p>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

              </form>

            </div>

            {/* Editor Footer */}
            <div className="flex flex-wrap justify-between items-center px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 shrink-0 gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                ID {editingAttraction ? (editingAttraction.productId || getDisplayProductId(editingAttraction)) : assignedProductId}
                <span className="font-sans mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span className="font-sans capitalize">{productStatus}</span>
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    loadedIdRef.current = null;
                    navigate("/inventory");
                  }}
                  className="min-h-[38px] px-4 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="attraction-form"
                  className="min-h-[38px] inline-flex items-center gap-1.5 bg-[#0b66f5] hover:bg-[#0953c7] text-white px-5 py-2 rounded-lg font-medium transition-colors text-xs cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* Quick Highlights Modal (Direct Edit from Table) */}
      {quickHighlightsAttr && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-1.5 h-6 bg-[#e3000f] rounded-sm shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center flex-wrap gap-2">
                    Edit Highlights
                    <span className="text-xs bg-red-50 dark:bg-red-950/60 text-[#e3000f] px-2 py-0.5 rounded font-mono font-bold truncate max-w-[170px] sm:max-w-[280px]">
                      {quickHighlightsAttr.name}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Customize the customer-facing bullet points displayed on the detail modal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickHighlightsAttr(null)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Highlight Bullet Points ({quickHighlightsList.length})
                </span>
                <button
                  type="button"
                  onClick={() => setQuickHighlightsList([...DEFAULT_STANDARD_HIGHLIGHTS])}
                  className="text-xs font-bold text-[#5fa6d9] hover:underline cursor-pointer"
                >
                  Reset to 5 Standard Highlights
                </button>
              </div>

              {/* Items List */}
              <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                {quickHighlightsList.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800/80 group"
                  >
                    <span className="w-5 text-center font-bold text-sm text-[#e3000f] shrink-0">
                      •
                    </span>
                    <input
                      type="text"
                      value={item}
                      onChange={(e) => {
                        const updated = [...quickHighlightsList];
                        updated[idx] = e.target.value;
                        setQuickHighlightsList(updated);
                      }}
                      className="flex-1 min-w-0 bg-transparent border-0 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-0 px-1"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          if (idx === 0) return;
                          const updated = [...quickHighlightsList];
                          const temp = updated[idx - 1];
                          updated[idx - 1] = updated[idx];
                          updated[idx] = temp;
                          setQuickHighlightsList(updated);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                        title="Move up"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === quickHighlightsList.length - 1}
                        onClick={() => {
                          if (idx === quickHighlightsList.length - 1) return;
                          const updated = [...quickHighlightsList];
                          const temp = updated[idx + 1];
                          updated[idx + 1] = updated[idx];
                          updated[idx] = temp;
                          setQuickHighlightsList(updated);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                        title="Move down"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickHighlightsList(quickHighlightsList.filter((_, i) => i !== idx));
                        }}
                        className="p-1.5 text-rose-500 hover:text-rose-700 rounded cursor-pointer"
                        title="Delete highlight"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {quickHighlightsList.length === 0 && (
                  <p className="text-xs text-slate-400 italic py-2 text-center">
                    No highlights configured. Add one below or click &quot;Reset to 5 Standard Highlights&quot;.
                  </p>
                )}
              </div>

              {/* Add Bullet */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  value={quickHighlightNewText}
                  onChange={(e) => setQuickHighlightNewText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (quickHighlightNewText.trim()) {
                        setQuickHighlightsList([...quickHighlightsList, quickHighlightNewText.trim()]);
                        setQuickHighlightNewText("");
                      }
                    }
                  }}
                  placeholder="Type a new highlight bullet point and press Enter..."
                  className="flex-1 min-h-[38px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#5fa6d9]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (quickHighlightNewText.trim()) {
                      setQuickHighlightsList([...quickHighlightsList, quickHighlightNewText.trim()]);
                      setQuickHighlightNewText("");
                    }
                  }}
                  className="min-h-[38px] flex items-center justify-center gap-1 px-3 py-2 bg-[#5fa6d9] hover:bg-[#4b95cc] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {/* Live Preview Box */}
              <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                <div className="flex items-center gap-2 border-l-4 border-[#e3000f] pl-2.5 select-none">
                  <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    HIGHLIGHTS (LIVE PREVIEW)
                  </h4>
                </div>
                <div className="bg-white dark:bg-slate-900/60 p-3 rounded-lg border border-slate-150 dark:border-slate-800">
                  <ul className="list-disc pl-5 space-y-1 text-slate-800 dark:text-slate-200 font-semibold text-xs leading-relaxed">
                    {quickHighlightsList.filter(Boolean).map((item, idx) => (
                      <li key={idx} className="marker:text-[#e3000f]">
                        {item}
                      </li>
                    ))}
                    {quickHighlightsList.filter(Boolean).length === 0 && (
                      <li className="marker:text-[#e3000f] italic text-slate-400">
                        No highlights.
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 bg-slate-50/50 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => setQuickHighlightsAttr(null)}
                className="min-h-[40px] px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveQuickHighlights}
                className="min-h-[40px] flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-colors shadow-sm cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Highlights</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Confirmation Modal */}
      <AnimatePresence>
      {showSaveConfirm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => !isSavingConfirm && setShowSaveConfirm(false)}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 6 }}
            transition={{ duration: 0.2, ease: ADMIN_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-hidden flex flex-col"
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#e3000f]/10 dark:bg-[#e3000f]/20 text-[#e3000f] flex items-center justify-center shrink-0 border border-[#e3000f]/20 shadow-xs">
                  <Save className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                    Save changes to product?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Review summary details before updating the live catalog.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingConfirm}
                onClick={() => setShowSaveConfirm(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body - Product Summary Card */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {/* Product Preview Card */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 flex items-center gap-3.5">
                <img
                  src={imageUrl.trim() || (galleryUrls && galleryUrls[0]) || "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=400&q=80"}
                  alt={name || "Product preview"}
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200/80 dark:border-slate-800 shrink-0 bg-slate-100 dark:bg-slate-800"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2 mb-1">
                    <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                      ID: {editingAttraction ? (editingAttraction.productId || getDisplayProductId(editingAttraction)) : assignedProductId}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      productStatus === 'active' 
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/50' 
                        : productStatus === 'paused'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/50'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${productStatus === 'active' ? 'bg-emerald-500 animate-pulse' : productStatus === 'paused' ? 'bg-amber-500' : 'bg-slate-400'}`}></span>
                      <span className="capitalize">{productStatus}</span>
                    </span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {name || "Untitled Activity"}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {category || "Attraction"} · {city || "Destination"}{country ? `, ${country}` : ""}
                  </p>
                </div>
              </div>

              {/* Quick Details Stats Grid */}
              <div className="grid grid-cols-1 xs:grid-cols-3 sm:grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Base Price</p>
                  <p className="text-sm font-mono font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {selectedCurrencyObj?.code || "EUR"} {price ? Number(price).toFixed(2) : "0.00"}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Variants</p>
                  <p className="text-sm font-mono font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {variants.length} {variants.length === 1 ? "Option" : "Options"}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Media Gallery</p>
                  <p className="text-sm font-mono font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {galleryUrls.length} {galleryUrls.length === 1 ? "Photo" : "Photos"}
                  </p>
                </div>
              </div>

              {/* Sync Notice */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/50 dark:border-blue-800/40 text-xs text-blue-900 dark:text-blue-200">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed text-[11.5px]">
                  Saving will immediately synchronize all pricing, availability rules, and highlights across the live website catalog and search fields.
                </p>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800/80 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={isSavingConfirm}
                onClick={() => setShowSaveConfirm(false)}
                className="min-h-[40px] px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                No, Keep Editing
              </button>
              <button
                type="button"
                disabled={isSavingConfirm}
                onClick={executeSave}
                className="min-h-[40px] px-5 py-2 bg-[#e3000f] hover:bg-[#c9000d] text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow-[#e3000f]/20 active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-75"
              >
                {isSavingConfirm ? (
                  <>
                    <DiamondDotsSpinner size="xs" tone="white" label="Saving product" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Yes, Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Generic In-App Confirm Dialog */}
      <AnimatePresence>
      {confirmDialog && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setConfirmDialog(null)}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 6 }}
            transition={{ duration: 0.2, ease: ADMIN_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmDialog.variant === "danger"
                    ? "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400"
                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                }`}>
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {confirmDialog.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed overflow-y-auto">
              {confirmDialog.message}
            </div>
            <div className="p-4 bg-slate-50/80 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="min-h-[40px] px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer ${
                  confirmDialog.variant === "danger"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* In-App Floating Toast Notification */}
      <AnimatePresence>
        {inventoryToast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto z-50 max-w-md px-4 py-3 rounded-xl shadow-xl border flex items-start gap-2.5 text-xs font-bold ${
              inventoryToast.type === "error"
                ? "bg-red-600 text-white border-red-500"
                : inventoryToast.type === "success"
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-slate-900 dark:bg-slate-800 text-white border-slate-700"
            }`}
          >
            {inventoryToast.type === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : inventoryToast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{inventoryToast.message}</span>
            <button
              type="button"
              onClick={() => setInventoryToast(null)}
              className="p-0.5 opacity-80 hover:opacity-100 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <MediaLibraryPickerModal
        isOpen={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        defaultBucket={mediaPickerTarget === 'video' ? 'attractions' : 'attraction-photos'}
        defaultFolder={mediaPickerTarget === 'video' ? 'videos' : 'gallery'}
        acceptTypes={mediaPickerTarget === 'video' ? ['video'] : ['image']}
        title={mediaPickerTarget === 'video' ? 'Select Activity Video' : 'Select Activity Image'}
        onSelect={(asset) => {
          if (mediaPickerTarget === 'video') {
            setVideoUrl(asset.publicUrl);
            triggerInventoryToast("Activity video linked from Supabase Media Library.", "success");
          } else {
            setGalleryUrls((prev) => (prev.includes(asset.publicUrl) ? prev : [...prev, asset.publicUrl]));
            if (!imageUrl.trim()) {
              setImageUrl(asset.publicUrl);
            }
            triggerInventoryToast("Image added from Supabase Media Library.", "success");
          }
        }}
      />
    </div>
  );
}
