import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Tag,
  Gift,
  Plus,
  Search,
  Copy,
  Edit3,
  Trash2,
  Check,
  Percent,
  Calendar,
  Power,
  X,
  Eye,
  ArrowRight,
  SlidersHorizontal,
  LayoutGrid,
  Clock,
  PauseCircle,
  Download,
  RotateCcw,
  Wand2,
  Calculator,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminToast } from '../contexts/AdminToastContext';
import { useAdminPermission } from '../hooks/useAdminPermission';
import { AdminModalShell, TableSkeleton } from '../components/AdminMotion';
import {
  MarketingCoupon,
  DEFAULT_COUPONS,
  loadAdminConfig,
  saveAdminConfig,
  exportRowsToCsv,
} from '../../utils/adminConfigClient';

type StatusFilter = 'all' | 'active' | 'inactive' | 'expired';
type DiscountTypeFilter = 'all' | 'percent' | 'fixed';
type SortOption = 'newest' | 'most_used' | 'utilization' | 'expiring_soon';

type ComputedCoupon = MarketingCoupon & {
  effectiveStatus: 'active' | 'inactive' | 'expired';
  utilizationPct: number;
  daysUntilExpiry: number | null;
};

const EMPTY_FORM: Omit<MarketingCoupon, 'id' | 'usedCount' | 'createdAt'> = {
  code: '',
  description: '',
  discountType: 'percent',
  discountValue: 10,
  minOrderValue: 0,
  maxUses: 100,
  expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  status: 'active',
};

const CODE_PREFIXES = ['TIQSEY', 'CULTURE', 'MUSEUM', 'EXPLORE', 'WEEKEND', 'PASS', 'VOYAGE'];

/* ── Custom Crisp SVG Illustrations (Light & Dark Mode Balanced) ─────────── */

function HeaderCouponBadgeSvg() {
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
      className="w-12 h-12 shrink-0 drop-shadow-[0_6px_14px_rgba(99,102,241,0.22)]"
    >
      <defs>
        <linearGradient id="cpnBack" x1="8" y1="12" x2="48" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="cpnFront" x1="6" y1="10" x2="46" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818CF8" />
          <stop offset="0.55" stopColor="#6366F1" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      {/* Back gold ticket */}
      <rect
        x="10"
        y="14"
        width="38"
        height="26"
        rx="7"
        transform="rotate(7 29 27)"
        fill="url(#cpnBack)"
      />
      {/* Front violet ticket */}
      <g transform="rotate(-11 27 28)">
        <path
          d="M7 18C7 14.6863 9.68629 12 13 12H41C44.3137 12 47 14.6863 47 18V21.5C45.067 21.5 43.5 23.067 43.5 25C43.5 26.933 45.067 28.5 47 28.5V32C47 35.3137 44.3137 38 41 38H13C9.68629 38 7 35.3137 7 32V28.5C8.933 28.5 10.5 26.933 10.5 25C10.5 23.067 8.933 21.5 7 21.5V18Z"
          fill="url(#cpnFront)"
        />
        <circle cx="21" cy="21" r="2.7" stroke="white" strokeWidth="2.3" />
        <circle cx="33" cy="29" r="2.7" stroke="white" strokeWidth="2.3" />
        <path d="M32.5 19.5L21.5 30.5" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function MegaphoneIllustrationSvg() {
  return (
    <svg viewBox="0 0 68 68" fill="none" aria-hidden="true" className="w-16 h-16 shrink-0">
      <defs>
        <linearGradient id="megaBody" x1="12" y1="22" x2="54" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="0.55" stopColor="#2563EB" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="megaBell" x1="36" y1="14" x2="54" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#93C5FD" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id="megaHandle" x1="20" y1="40" x2="30" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1E40AF" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
      <ellipse cx="34" cy="58" rx="18" ry="3.5" fill="#3B82F6" fillOpacity="0.14" />
      {/* Handle */}
      <path
        d="M21 39L25.5 52C26.1 53.7 28.3 54.3 29.8 53.3L31.4 52.2C32.5 51.4 32.9 49.9 32.3 48.6L28.5 39.5"
        fill="url(#megaHandle)"
      />
      {/* Back cylinder */}
      <rect
        x="11"
        y="30"
        width="16"
        height="15"
        rx="6"
        transform="rotate(-18 19 37.5)"
        fill="#1D4ED8"
      />
      {/* Main cone */}
      <path
        d="M19 30L43 16.5C45.3 15.2 48.2 16.5 48.9 19.1L53.8 36.2C54.5 38.8 52.8 41.4 50.1 41.7L23 44.5L19 30Z"
        fill="url(#megaBody)"
      />
      {/* Bell rim */}
      <ellipse
        cx="48.5"
        cy="28"
        rx="5"
        ry="13"
        transform="rotate(-17 48.5 28)"
        fill="url(#megaBell)"
        stroke="#BFDBFE"
        strokeWidth="1.5"
      />
      {/* Sound sparks */}
      <path d="M55 15L59 11" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      <path d="M58.5 23L63.5 22" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
      <path d="M57.5 32L62 34.5" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

function GiftBoxIllustrationSvg() {
  return (
    <svg viewBox="0 0 68 68" fill="none" aria-hidden="true" className="w-16 h-16 shrink-0">
      <defs>
        <linearGradient id="giftBase" x1="16" y1="28" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A78BFA" />
          <stop offset="0.6" stopColor="#7C3AED" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
        <linearGradient id="giftLid" x1="13" y1="22" x2="55" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C4B5FD" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id="giftRibbon" x1="28" y1="10" x2="40" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="0.5" stopColor="#FB923C" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <ellipse cx="34" cy="58" rx="19" ry="3.5" fill="#7C3AED" fillOpacity="0.14" />
      {/* Ribbon bow */}
      <path
        d="M34 23C28 23 20 19.5 21 14.5C22 10.5 28 11.5 34 21.5Z"
        fill="url(#giftRibbon)"
      />
      <path
        d="M34 23C40 23 48 19.5 47 14.5C46 10.5 40 11.5 34 21.5Z"
        fill="url(#giftRibbon)"
      />
      {/* Box base */}
      <rect x="17" y="30" width="34" height="25" rx="5" fill="url(#giftBase)" />
      {/* Box lid */}
      <rect x="14" y="22" width="40" height="10" rx="4" fill="url(#giftLid)" />
      {/* Vertical ribbon */}
      <rect x="30.5" y="22" width="7" height="33" rx="1.5" fill="url(#giftRibbon)" />
      {/* Lid shadow line */}
      <rect x="17" y="32" width="34" height="2" fill="#4C1D95" fillOpacity="0.18" />
    </svg>
  );
}

function GrowthChartIllustrationSvg() {
  return (
    <svg viewBox="0 0 68 68" fill="none" aria-hidden="true" className="w-16 h-16 shrink-0">
      <defs>
        <linearGradient id="bar1" x1="16" y1="38" x2="16" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="bar2" x1="31" y1="30" x2="31" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="bar3" x1="46" y1="22" x2="46" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="trendArrow" x1="14" y1="32" x2="54" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <ellipse cx="34" cy="58" rx="20" ry="3.5" fill="#10B981" fillOpacity="0.14" />
      <rect x="14" y="38" width="10" height="16" rx="3.5" fill="url(#bar1)" />
      <rect x="29" y="30" width="10" height="24" rx="3.5" fill="url(#bar2)" />
      <rect x="44" y="22" width="10" height="32" rx="3.5" fill="url(#bar3)" />
      {/* Upward trend line */}
      <path
        d="M15 30L29 21L36 24.5L51 12"
        stroke="url(#trendArrow)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44.5 11.5H52V19"
        stroke="#F59E0B"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TravelHorizonMotifSvg() {
  return (
    <svg
      viewBox="0 0 640 96"
      fill="none"
      aria-hidden="true"
      className="w-full max-w-xl h-20 text-blue-400/50 dark:text-sky-500/20 pointer-events-none select-none"
    >
      {/* Subtle Eiffel Tower */}
      <path
        d="M46 90L55 58L60 22L65 58L74 90M51 74H69M54 58H66M57 40H63M52 90C54 81 66 81 68 90"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Clock tower */}
      <path
        d="M94 90V44L102 32L110 44V90M94 52H110M94 64H110M102 58A3 3 0 1 0 102 57.99"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Colosseum */}
      <path
        d="M132 90V60C132 56 164 52 192 60V90M132 70H192M132 80H192M142 90V83C142 81 148 81 148 83V90M156 90V83C156 81 162 81 162 83V90M170 90V83C170 81 176 81 176 83V90M142 78V73C142 71 148 71 148 73V78M156 78V73C156 71 162 71 162 73V78M170 78V73C170 71 176 71 176 73V78"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cathedral / Skyline */}
      <path
        d="M214 90V50L222 36L230 50V90M230 66H246V90M222 54V66M238 74V84"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Dashed flight trail */}
      <path
        d="M254 82C292 74 338 56 392 40"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="4 5"
        strokeLinecap="round"
      />
      {/* Plane icon */}
      <path
        d="M402 36L416 28L410 38L418 42L414 44L406 41L401 47L399 45L402 39L395 36L397 34L402 36Z"
        fill="currentColor"
      />
    </svg>
  );
}

/* ── Main Page Component ─────────────────────────────────────────────────── */

export default function CouponsManager() {
  const { user } = useAuth();
  const { notify } = useAdminToast();
  const { isSuperAdmin, canCreate, canEdit, canDelete } = useAdminPermission('marketing');
  const allowCreate = isSuperAdmin || canCreate;
  const allowEdit = isSuperAdmin || canEdit;
  const allowDelete = isSuperAdmin || canDelete;

  const [coupons, setCoupons] = useState<MarketingCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingNote, setSavingNote] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [discountTypeFilter, setDiscountTypeFilter] = useState<DiscountTypeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const tableSectionRef = useRef<HTMLDivElement | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [previewCoupon, setPreviewCoupon] = useState<ComputedCoupon | null>(null);
  const [simulatorOrderTotal, setSimulatorOrderTotal] = useState<number>(120);
  const [deleteTarget, setDeleteTarget] = useState<ComputedCoupon | null>(null);

  // Close filter popover on outside click
  useEffect(() => {
    if (!filterMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(event.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [filterMenuOpen]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await loadAdminConfig<MarketingCoupon[]>(
        'marketing_coupons',
        user?.email,
        DEFAULT_COUPONS
      );
      if (active) {
        setCoupons(Array.isArray(res.data) ? res.data : DEFAULT_COUPONS);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.email]);

  const persistCoupons = async (next: MarketingCoupon[], successMessage: string) => {
    const previous = coupons;
    setSaving(true);
    setSavingNote(null);
    setCoupons(next);
    const res = await saveAdminConfig('marketing_coupons', next, user?.email, {
      onRetryStatus: ({ attempt, maxAttempts, waitSeconds }) => {
        setSavingNote(`Retrying (${attempt}/${maxAttempts}) in ${waitSeconds}s...`);
      },
    });
    setSaving(false);
    setSavingNote(null);
    if (!res.ok) {
      setCoupons(previous);
      notify('error', res.error || 'Could not save coupon changes.');
      return false;
    }
    notify('success', successMessage);
    return true;
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (coupon: MarketingCoupon) => {
    setEditingId(coupon.id);
    setForm({
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderValue: coupon.minOrderValue,
      maxUses: coupon.maxUses,
      expiresAt: coupon.expiresAt,
      status: coupon.status === 'expired' ? 'active' : coupon.status,
    });
    setModalOpen(true);
  };

  const handleGenerateCode = () => {
    const prefix = CODE_PREFIXES[Math.floor(Math.random() * CODE_PREFIXES.length)];
    const suffix = form.discountValue > 0 ? String(Math.round(form.discountValue)) : String(Math.floor(10 + Math.random() * 40));
    const candidate = `${prefix}${suffix}`;
    const exists = coupons.some((c) => c.code === candidate && c.id !== editingId);
    const finalCode = exists ? `${prefix}${Math.floor(100 + Math.random() * 899)}` : candidate;
    setForm((prev) => ({ ...prev, code: finalCode }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = form.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanedCode.length < 3) {
      notify('warning', 'Promo code must be at least 3 alphanumeric characters.');
      return;
    }
    if (form.discountValue <= 0 || (form.discountType === 'percent' && form.discountValue > 95)) {
      notify('warning', 'Enter a valid discount value (1–95% for percentage or >0 for fixed).');
      return;
    }
    if (form.maxUses < 1) {
      notify('warning', 'Max uses must be at least 1.');
      return;
    }
    const duplicate = coupons.find((c) => c.code === cleanedCode && c.id !== editingId);
    if (duplicate) {
      notify('error', `Promo code "${cleanedCode}" already exists.`);
      return;
    }

    if (editingId) {
      const next = coupons.map((c) =>
        c.id === editingId
          ? { ...c, ...form, code: cleanedCode }
          : c
      );
      const ok = await persistCoupons(next, `Updated promo code ${cleanedCode}.`);
      if (ok) {
        setModalOpen(false);
        if (previewCoupon?.id === editingId) setPreviewCoupon(null);
      }
    } else {
      const created: MarketingCoupon = {
        ...form,
        id: `cpn_${Date.now()}`,
        code: cleanedCode,
        usedCount: 0,
        createdAt: new Date().toISOString(),
      };
      const ok = await persistCoupons([created, ...coupons], `Created promo code ${cleanedCode}.`);
      if (ok) setModalOpen(false);
    }
  };

  const handleToggleStatus = async (coupon: ComputedCoupon) => {
    if (coupon.effectiveStatus === 'expired') {
      notify('warning', `Update ${coupon.code}'s expiry date before reactivating it.`);
      openEditModal(coupon);
      return;
    }
    const nextStatus: MarketingCoupon['status'] = coupon.status === 'active' ? 'inactive' : 'active';
    const next: MarketingCoupon[] = coupons.map((c) => (c.id === coupon.id ? { ...c, status: nextStatus } : c));
    const ok = await persistCoupons(next, `${coupon.code} is now ${nextStatus}.`);
    if (ok && previewCoupon?.id === coupon.id) {
      setPreviewCoupon((prev) => (prev ? { ...prev, status: nextStatus, effectiveStatus: nextStatus } : null));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const next = coupons.filter((c) => c.id !== target.id);
    const ok = await persistCoupons(next, `Deleted promo code ${target.code}.`);
    if (ok) {
      setDeleteTarget(null);
      if (previewCoupon?.id === target.id) setPreviewCoupon(null);
    }
  };

  const handleCopyCode = async (coupon: Pick<MarketingCoupon, 'id' | 'code'>) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      notify('info', `Copied "${coupon.code}" to clipboard.`);
      setTimeout(() => setCopiedId((curr) => (curr === coupon.id ? null : curr)), 1800);
    } catch {
      notify('error', 'Clipboard copy blocked by browser permissions.');
    }
  };

  const computedCoupons = useMemo<ComputedCoupon[]>(() => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();

    return coupons.map((c) => {
      const isExpired = Boolean(c.expiresAt && c.expiresAt < todayIso);
      const effectiveStatus: ComputedCoupon['effectiveStatus'] = isExpired ? 'expired' : c.status;
      const utilizationPct =
        c.maxUses > 0 ? Math.min(100, Math.round(((Number(c.usedCount) || 0) / c.maxUses) * 100)) : 0;

      let daysUntilExpiry: number | null = null;
      if (c.expiresAt) {
        const expMs = new Date(`${c.expiresAt}T00:00:00Z`).getTime();
        if (!Number.isNaN(expMs)) {
          daysUntilExpiry = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
        }
      }

      return {
        ...c,
        effectiveStatus,
        utilizationPct,
        daysUntilExpiry,
      };
    });
  }, [coupons]);

  const statusCounts = useMemo(() => {
    const counts = { all: computedCoupons.length, active: 0, inactive: 0, expired: 0 };
    for (const c of computedCoupons) {
      counts[c.effectiveStatus] += 1;
    }
    return counts;
  }, [computedCoupons]);

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = computedCoupons.filter((c) => {
      if (statusFilter !== 'all' && c.effectiveStatus !== statusFilter) return false;
      if (discountTypeFilter !== 'all' && c.discountType !== discountTypeFilter) return false;
      if (!q) return true;
      return c.code.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'most_used') return (b.usedCount || 0) - (a.usedCount || 0);
      if (sortBy === 'utilization') return b.utilizationPct - a.utilizationPct;
      if (sortBy === 'expiring_soon') {
        const aVal = a.expiresAt || '9999-12-31';
        const bVal = b.expiresAt || '9999-12-31';
        return aVal.localeCompare(bVal);
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [computedCoupons, searchQuery, statusFilter, discountTypeFilter, sortBy]);

  const stats = useMemo(() => {
    const activeCount = statusCounts.active;
    const totalRedemptions = computedCoupons.reduce((s, c) => s + (Number(c.usedCount) || 0), 0);
    const totalCapacity = computedCoupons.reduce((s, c) => s + (Number(c.maxUses) || 0), 0);
    const remainingCapacity = Math.max(0, totalCapacity - totalRedemptions);
    const utilizationPct = totalCapacity > 0 ? Math.min(100, Math.round((totalRedemptions / totalCapacity) * 100)) : 0;
    const avgPerCode = computedCoupons.length > 0 ? Math.round(totalRedemptions / computedCoupons.length) : 0;
    return {
      total: computedCoupons.length,
      activeCount,
      inactiveCount: statusCounts.inactive,
      expiredCount: statusCounts.expired,
      totalRedemptions,
      totalCapacity,
      remainingCapacity,
      utilizationPct,
      avgPerCode,
    };
  }, [computedCoupons, statusCounts]);

  const hasAdvancedFilterActive = discountTypeFilter !== 'all' || sortBy !== 'newest';
  const hasAnyFilterActive = statusFilter !== 'all' || searchQuery.trim().length > 0 || hasAdvancedFilterActive;

  const resetAllFilters = () => {
    setStatusFilter('all');
    setDiscountTypeFilter('all');
    setSortBy('newest');
    setSearchQuery('');
    setFilterMenuOpen(false);
  };

  const focusTableWithFilter = (action: () => void) => {
    action();
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleExportCsv = () => {
    if (filteredCoupons.length === 0) {
      notify('warning', 'No promo codes to export for the current filter.');
      return;
    }
    exportRowsToCsv(
      `tiqsey-coupons-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Code', 'Description', 'Type', 'Discount Value', 'Min Order (EUR)', 'Used', 'Max Uses', 'Utilization %', 'Expires At', 'Status'],
      filteredCoupons.map((c) => [
        c.code,
        c.description,
        c.discountType,
        c.discountValue,
        c.minOrderValue,
        c.usedCount,
        c.maxUses,
        `${c.utilizationPct}%`,
        c.expiresAt || 'No expiry',
        c.effectiveStatus,
      ])
    );
    notify('success', `Exported ${filteredCoupons.length} promo code${filteredCoupons.length === 1 ? '' : 's'} to CSV.`);
    setFilterMenuOpen(false);
  };

  // Live discount calculator inside Preview modal
  const previewSimulation = useMemo(() => {
    if (!previewCoupon) return null;
    const order = Math.max(0, Number(simulatorOrderTotal) || 0);
    const eligible = order >= (previewCoupon.minOrderValue || 0);
    const rawSavings =
      previewCoupon.discountType === 'percent'
        ? (order * previewCoupon.discountValue) / 100
        : previewCoupon.discountValue;
    const savings = eligible ? Math.min(order, Math.round(rawSavings * 100) / 100) : 0;
    const finalTotal = Math.max(0, Math.round((order - savings) * 100) / 100);
    return { order, eligible, savings, finalTotal };
  }, [previewCoupon, simulatorOrderTotal]);

  const sortLabels: Record<SortOption, string> = {
    newest: 'Newest First',
    most_used: 'Most Redeemed',
    utilization: 'Highest Utilization',
    expiring_soon: 'Expiring Soon',
  };

  return (
    <div className="space-y-6 pb-4">
      {/* ── Page Header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <HeaderCouponBadgeSvg />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
              Coupons &amp; Promos
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Create discount codes, configure minimum order thresholds, and monitor promo redemptions.
            </p>
          </div>
        </div>

        {allowCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.55)] hover:shadow-[0_10px_24px_-6px_rgba(37,99,235,0.65)] transition-all whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            New Promo Code
          </button>
        )}
      </div>

      {/* ── 3 Interactive Tinted KPI Summary Cards ─────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Active Campaigns */}
        <div className="group relative rounded-2xl p-5 bg-gradient-to-br from-sky-50/95 via-blue-50/60 to-white dark:from-sky-950/35 dark:via-slate-900 dark:to-slate-900 border border-sky-200/80 dark:border-sky-800/40 shadow-[0_4px_20px_-10px_rgba(37,99,235,0.16)] dark:shadow-none transition-all hover:border-sky-300 dark:hover:border-sky-700/60">
          <div className="flex items-center gap-4">
            <MegaphoneIllustrationSvg />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 tracking-tight">
                Active Campaigns
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
                  {stats.activeCount}
                </span>
                <span className="text-lg font-medium text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  / {stats.total}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    stats.activeCount > 0
                      ? 'bg-emerald-100/90 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      stats.activeCount > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  {stats.activeCount > 0 ? 'Active' : 'Paused'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    focusTableWithFilter(() =>
                      setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))
                    )
                  }
                  title={statusFilter === 'active' ? 'Show all campaigns' : 'Filter active campaigns'}
                  className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                    statusFilter === 'active'
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white/90 dark:bg-slate-800 border-sky-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-sky-400'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Total Redemptions */}
        <div className="group relative rounded-2xl p-5 bg-gradient-to-br from-violet-50/95 via-purple-50/55 to-white dark:from-violet-950/35 dark:via-slate-900 dark:to-slate-900 border border-violet-200/80 dark:border-violet-800/40 shadow-[0_4px_20px_-10px_rgba(124,58,237,0.16)] dark:shadow-none transition-all hover:border-violet-300 dark:hover:border-violet-700/60">
          <div className="flex items-center gap-4">
            <GiftBoxIllustrationSvg />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 tracking-tight">
                Total Redemptions
              </p>
              <p className="mt-1.5 text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
                {stats.totalRedemptions.toLocaleString()}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate font-mono tabular-nums">
                  {stats.remainingCapacity.toLocaleString()} uses left
                </span>
                <button
                  type="button"
                  onClick={() =>
                    focusTableWithFilter(() => {
                      setSortBy('most_used');
                      notify('info', 'Sorted promo codes by most redeemed.');
                    })
                  }
                  title="Sort by most redeemed"
                  className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                    sortBy === 'most_used'
                      ? 'bg-violet-600 border-violet-600 text-white'
                      : 'bg-white/90 dark:bg-slate-800 border-violet-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-violet-400 hover:text-violet-600 dark:hover:text-violet-300'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Allocation Utilization */}
        <div className="group relative rounded-2xl p-5 bg-gradient-to-br from-emerald-50/95 via-teal-50/55 to-white dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/40 shadow-[0_4px_20px_-10px_rgba(16,185,129,0.16)] dark:shadow-none transition-all hover:border-emerald-300 dark:hover:border-emerald-700/60">
          <div className="flex items-center gap-4">
            <GrowthChartIllustrationSvg />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 tracking-tight">
                Allocation Utilization
              </p>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <p className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
                  {stats.utilizationPct}%
                </p>
                <button
                  type="button"
                  onClick={() =>
                    focusTableWithFilter(() => {
                      setSortBy('utilization');
                      notify('info', 'Sorted promo codes by highest utilization.');
                    })
                  }
                  title="Sort by highest utilization"
                  className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                    sortBy === 'utilization'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white/90 dark:bg-slate-800 border-emerald-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-2.5 h-2 w-full rounded-full bg-emerald-200/60 dark:bg-emerald-950/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                  style={{ width: `${Math.max(stats.utilizationPct, stats.totalRedemptions > 0 ? 4 : 0)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Filter Tabs, Search & Advanced Filter Popover ───────────────── */}
      <div
        ref={tableSectionRef}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1"
      >
        {/* Status Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-full self-start shadow-2xs">
          {(
            [
              { key: 'all', label: 'All', count: statusCounts.all },
              { key: 'active', label: 'Active', count: statusCounts.active },
              { key: 'inactive', label: 'Inactive', count: statusCounts.inactive },
              { key: 'expired', label: 'Expired', count: statusCounts.expired },
            ] as const
          ).map((tab) => {
            const isSelected = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-[0_4px_12px_-3px_rgba(37,99,235,0.55)]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.key === 'all' && <LayoutGrid className="w-3.5 h-3.5" />}
                {tab.key === 'active' && (
                  <span
                    className={`w-2 h-2 rounded-full ${isSelected ? 'bg-emerald-300' : 'bg-emerald-500'}`}
                  />
                )}
                {tab.key === 'inactive' && (
                  <span
                    className={`w-2 h-2 rounded-full ${isSelected ? 'bg-slate-200' : 'bg-slate-400'}`}
                  />
                )}
                {tab.key === 'expired' && <Clock className="w-3.5 h-3.5" />}
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Sliders Filter/Sort Menu */}
        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code or description..."
              className="w-full pl-10 pr-9 py-2.5 text-xs rounded-full border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setFilterMenuOpen((prev) => !prev)}
              aria-expanded={filterMenuOpen}
              title="Filter, sort & export"
              className={`relative w-10 h-10 rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                filterMenuOpen || hasAdvancedFilterActive
                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-600 dark:text-sky-400'
                  : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {hasAdvancedFilterActive && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>

            {filterMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-30 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Filter &amp; Sort Promos
                  </span>
                  {hasAnyFilterActive && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  )}
                </div>

                {/* Discount Type */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Discount Type
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'percent', label: 'Percent %' },
                        { id: 'fixed', label: 'Fixed (EUR)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDiscountTypeFilter(opt.id)}
                        className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          discountTypeFilter === opt.id
                            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-700 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sort By */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sort By
                  </label>
                  <div className="space-y-1">
                    {(Object.keys(sortLabels) as SortOption[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSortBy(opt)}
                        className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          sortBy === opt
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{sortLabels[opt]}</span>
                        {sortBy === opt && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Filtered CSV
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Sort / Filter Indicator Strip */}
      {hasAdvancedFilterActive && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400 font-medium">Active view:</span>
          {discountTypeFilter !== 'all' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 font-semibold">
              Type: {discountTypeFilter === 'percent' ? 'Percentage (%)' : 'Fixed (EUR)'}
              <button
                type="button"
                onClick={() => setDiscountTypeFilter('all')}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {sortBy !== 'newest' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 font-semibold">
              Sort: {sortLabels[sortBy]}
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className="hover:text-violet-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* ── Promo Codes Data Table Card ─────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 rounded-2xl shadow-[0_8px_30px_-14px_rgba(15,23,42,0.08)] dark:shadow-none overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : filteredCoupons.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-500 flex items-center justify-center mx-auto mb-3.5">
              <Tag className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {hasAnyFilterActive ? 'No promo codes match this filter' : 'No promo codes created yet'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              {hasAnyFilterActive
                ? 'Try clearing your search or status filters to view all campaigns.'
                : 'Create your first discount code to boost checkout conversions across museum and experience bookings.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              {hasAnyFilterActive && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear Filters
                </button>
              )}
              {allowCreate && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Promo Code
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/70">
                  <th className="py-3.5 pl-5 pr-4">Code</th>
                  <th className="py-3.5 px-4">Discount</th>
                  <th className="py-3.5 px-4">Usage</th>
                  <th className="py-3.5 px-4">Expires</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 pl-4 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredCoupons.map((c) => {
                  const isPercent = c.discountType === 'percent';
                  const barColor =
                    c.utilizationPct >= 100
                      ? 'bg-rose-500'
                      : c.utilizationPct >= 80
                      ? 'bg-amber-500'
                      : 'bg-blue-600 dark:bg-sky-500';
                  const expiringSoon =
                    c.effectiveStatus === 'active' &&
                    c.daysUntilExpiry !== null &&
                    c.daysUntilExpiry >= 0 &&
                    c.daysUntilExpiry <= 14;

                  return (
                    <tr
                      key={c.id}
                      className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      {/* CODE + Icon Tile + Description */}
                      <td className="py-4 pl-5 pr-4">
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              isPercent
                                ? 'bg-pink-100/90 text-pink-600 dark:bg-pink-950/50 dark:text-pink-400'
                                : 'bg-fuchsia-100/90 text-fuchsia-600 dark:bg-fuchsia-950/50 dark:text-fuchsia-400'
                            }`}
                          >
                            {isPercent ? <Gift className="w-5 h-5" /> : <Tag className="w-5 h-5" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[13px] font-bold text-slate-900 dark:text-white tracking-wide">
                                {c.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(c)}
                                title={`Copy ${c.code}`}
                                className="p-1 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                {copiedId === c.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs line-clamp-2 leading-relaxed">
                              {c.description || 'Storewide discount offer'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* DISCOUNT */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className="text-[13px] font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                          {isPercent ? `${c.discountValue}% OFF` : `EUR ${c.discountValue} OFF`}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {c.minOrderValue > 0 ? `Min. EUR ${c.minOrderValue}` : 'No minimum'}
                        </p>
                      </td>

                      {/* USAGE */}
                      <td className="py-4 px-4 min-w-[165px]">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 mb-1.5">
                          <span className="font-semibold">
                            {c.usedCount.toLocaleString()}{' '}
                            <span className="font-normal text-slate-400">/ {c.maxUses.toLocaleString()}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {c.utilizationPct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                            style={{ width: `${c.utilizationPct}%` }}
                          />
                        </div>
                      </td>

                      {/* EXPIRES */}
                      <td className="py-4 px-4 whitespace-nowrap font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <div className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{c.expiresAt || 'No expiry'}</span>
                        </div>
                        {expiringSoon && (
                          <p className="text-[10px] font-sans font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                            {c.daysUntilExpiry === 0 ? 'Expires today' : `${c.daysUntilExpiry}d remaining`}
                          </p>
                        )}
                      </td>

                      {/* STATUS */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {c.effectiveStatus === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/50">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        ) : c.effectiveStatus === 'inactive' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                            <PauseCircle className="w-3 h-3 text-slate-400" />
                            Inactive
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100/90 text-slate-600 border border-slate-200/80 dark:bg-slate-800/90 dark:text-slate-400 dark:border-slate-700">
                            <Clock className="w-3 h-3 text-slate-400" />
                            Expired
                          </span>
                        )}
                      </td>

                      {/* ACTIONS */}
                      <td className="py-4 pl-4 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSimulatorOrderTotal(Math.max(80, (c.minOrderValue || 0) + 40));
                              setPreviewCoupon(c);
                            }}
                            title="Inspect & simulate discount"
                            className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {allowEdit && (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleToggleStatus(c)}
                                title={
                                  c.effectiveStatus === 'expired'
                                    ? 'Expired — edit date to reactivate'
                                    : c.status === 'active'
                                    ? 'Pause promo code'
                                    : 'Activate promo code'
                                }
                                className={`w-8 h-8 rounded-full border bg-white dark:bg-slate-900 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                                  c.effectiveStatus === 'active'
                                    ? 'border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 hover:border-amber-400 hover:text-amber-600 hover:bg-amber-50/60 dark:hover:bg-amber-950/30'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-emerald-400 hover:text-emerald-600 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => openEditModal(c)}
                                title="Edit promo code"
                                className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {allowDelete && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => setDeleteTarget(c)}
                              title="Delete promo code"
                              className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Subtle Decorative Travel Landmark Horizon */}
      <div className="pt-2 overflow-hidden">
        <TravelHorizonMotifSvg />
      </div>

      {/* ── Quick Preview & Checkout Discount Simulator Modal ────────────── */}
      <AdminModalShell
        open={Boolean(previewCoupon)}
        onClose={() => setPreviewCoupon(null)}
        maxWidthClass="max-w-lg"
      >
        {previewCoupon && previewSimulation && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-50/80 via-indigo-50/40 to-white dark:from-blue-950/30 dark:via-slate-900 dark:to-slate-900">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    previewCoupon.discountType === 'percent'
                      ? 'bg-pink-100 text-pink-600 dark:bg-pink-950/50 dark:text-pink-400'
                      : 'bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-950/50 dark:text-fuchsia-400'
                  }`}
                >
                  {previewCoupon.discountType === 'percent' ? (
                    <Gift className="w-5 h-5" />
                  ) : (
                    <Tag className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold font-mono text-slate-900 dark:text-white tracking-wide">
                      {previewCoupon.code}
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(previewCoupon)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                    >
                      {copiedId === previewCoupon.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {previewCoupon.description || 'Storewide discount offer'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCoupon(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Key Stats Row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] text-slate-400 font-medium">Discount</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                    {previewCoupon.discountType === 'percent'
                      ? `${previewCoupon.discountValue}% OFF`
                      : `EUR ${previewCoupon.discountValue} OFF`}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] text-slate-400 font-medium">Minimum Order</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                    {previewCoupon.minOrderValue > 0 ? `EUR ${previewCoupon.minOrderValue}` : 'None'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] text-slate-400 font-medium">Expires</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                    {previewCoupon.expiresAt || 'Never'}
                  </p>
                </div>
              </div>

              {/* Usage Allocation */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5 font-mono tabular-nums">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Redemptions: {previewCoupon.usedCount} / {previewCoupon.maxUses}
                  </span>
                  <span className="font-semibold text-blue-600 dark:text-sky-400">
                    {previewCoupon.utilizationPct}% used
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-sky-500"
                    style={{ width: `${previewCoupon.utilizationPct}%` }}
                  />
                </div>
              </div>

              {/* Interactive Checkout Discount Simulator */}
              <div className="p-4 rounded-xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                    <Calculator className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                    Checkout Discount Simulator
                  </span>
                  <div className="flex items-center gap-1">
                    {[40, 100, 180].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSimulatorOrderTotal(preset)}
                        className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold cursor-pointer ${
                          simulatorOrderTotal === preset
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        EUR {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <label className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                    Cart Total (EUR):
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={simulatorOrderTotal}
                    onChange={(e) => setSimulatorOrderTotal(Number(e.target.value))}
                    className="w-28 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-white"
                  />
                </div>

                {previewSimulation.eligible ? (
                  <div className="flex items-center justify-between pt-2 border-t border-blue-200/60 dark:border-blue-900/40 font-mono tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      Customer saves EUR {previewSimulation.savings.toFixed(2)}
                    </span>
                    <span className="text-slate-900 dark:text-white font-bold">
                      Final Total: EUR {previewSimulation.finalTotal.toFixed(2)}
                    </span>
                  </div>
                ) : (
                  <p className="text-amber-700 dark:text-amber-400 font-medium pt-1">
                    Add EUR {(previewCoupon.minOrderValue - previewSimulation.order).toFixed(2)} more to meet the EUR{' '}
                    {previewCoupon.minOrderValue} minimum order threshold.
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleToggleStatus(previewCoupon)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" />
                {previewCoupon.effectiveStatus === 'active' ? 'Pause Code' : 'Activate Code'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewCoupon(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = previewCoupon;
                    setPreviewCoupon(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Promo
                </button>
              </div>
            </div>
          </div>
        )}
      </AdminModalShell>

      {/* ── Create / Edit Promo Code Modal ──────────────────────────────── */}
      <AdminModalShell open={modalOpen} onClose={() => setModalOpen(false)} maxWidthClass="max-w-lg">
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Promo Code' : 'Create Promo Code'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Changes sync live to checkout validation across Tiqsey.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 text-xs">
            {/* Live Voucher Preview Strip */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-50 via-indigo-50/70 to-violet-50/70 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-violet-950/30 border border-blue-200/70 dark:border-blue-800/40">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 shadow-2xs flex items-center justify-center text-blue-600 dark:text-sky-400 shrink-0">
                  {form.discountType === 'percent' ? <Gift className="w-4 h-4" /> : <Tag className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <p className="font-mono font-bold text-slate-900 dark:text-white tracking-wider truncate">
                    {form.code.trim() || 'YOURCODE'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {form.description.trim() || 'Storewide cultural experience discount'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0 font-mono tabular-nums">
                <p className="text-sm font-extrabold text-blue-700 dark:text-sky-300">
                  {form.discountType === 'percent' ? `${form.discountValue || 0}% OFF` : `EUR ${form.discountValue || 0} OFF`}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {form.minOrderValue > 0 ? `Min. EUR ${form.minOrderValue}` : 'No minimum'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Promo Code</label>
                  <button
                    type="button"
                    onClick={handleGenerateCode}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" />
                    Auto-generate
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="SUMMER20"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as MarketingCoupon['status'] })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. Summer weekend museum bundle discount"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Discount Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, discountType: 'percent' })}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border font-semibold cursor-pointer transition-colors ${
                      form.discountType === 'percent'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5" /> Percentage
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, discountType: 'fixed' })}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border font-semibold cursor-pointer transition-colors ${
                      form.discountType === 'fixed'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" /> Fixed (EUR)
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Discount Value ({form.discountType === 'percent' ? '%' : 'EUR'})
                </label>
                <input
                  type="number"
                  min={1}
                  max={form.discountType === 'percent' ? 95 : 10000}
                  step="any"
                  required
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Min Order (EUR)</label>
                <input
                  type="number"
                  min={0}
                  value={form.minOrderValue}
                  onChange={(e) => setForm({ ...form, minOrderValue: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Max Uses</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxUses}
                  onChange={(e) => setForm({ ...form, maxUses: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              {savingNote || ''}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Code'}
              </button>
            </div>
          </div>
        </form>
      </AdminModalShell>

      {/* ── Safe Delete Confirmation Modal ──────────────────────────────── */}
      <AdminModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-sm"
      >
        {deleteTarget && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete promo code?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Are you sure you want to permanently remove{' '}
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {deleteTarget.code}
                  </span>
                  ? Customers will no longer be able to redeem it at checkout.
                </p>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Deleting...' : 'Delete Code'}
              </button>
            </div>
          </div>
        )}
      </AdminModalShell>
    </div>
  );
}
