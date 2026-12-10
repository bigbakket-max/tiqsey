import React, { useState, useEffect, useRef } from 'react';
import { buildLiveSiteUrl } from '../../utils/appConfig';
import { 
  Sparkles, 
  Plus, 
  Trash2, 
  Edit3, 
  Copy, 
  ArrowUp, 
  ArrowDown, 
  Eye, 
  EyeOff, 
  RotateCcw, 
  CheckCircle2, 
  Image as ImageIcon, 
  ExternalLink, 
  Sliders, 
  Clock, 
  Check, 
  X, 
  ChevronRight,
  Monitor,
  Tablet,
  Smartphone,
  Upload,
  Globe,
  MapPin,
  Tag,
  FolderOpen,
  Loader2,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { LargeHeroBannerConfig, LargeHeroBannerSlide } from '../../types';
import { uploadAndOptimizeImage } from '../../utils/imageUpload';
import { MediaLibraryPickerModal } from './MediaLibraryPickerModal';
import { 
  getStoredLargeHeroBannerConfig, 
  saveStoredLargeHeroBannerConfig,
  addLargeBannerSlide,
  updateLargeBannerSlide,
  deleteLargeBannerSlide,
  toggleLargeBannerSlide,
  reorderLargeBannerSlides,
  resetLargeHeroBannerConfig,
  LARGE_BANNER_UPDATE_EVENT,
  BANNER_SYNC_ERROR_EVENT
} from '../../utils/bannerStorage';
import {
  syncPublicSiteConfigFromServer,
  syncPublicSiteConfigFromSupabase,
} from '../../utils/adminConfigClient';
import LargeFeaturedBanner from '../../components/LargeFeaturedBanner';
import { POPULAR_ATTRACTIONS } from '../../data/mockData';

// Scenic travel preset images matching Tiqsey website destinations
const PRESET_BANNER_IMAGES = [
  {
    name: 'Rome (Colosseum Golden Hour Panorama)',
    url: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=2000&q=85',
    tag: 'Rome Verified'
  },
  {
    name: 'Dubai (Burj Khalifa & Skyline Sunset)',
    url: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=2000&q=85',
    tag: 'Dubai Official'
  },
  {
    name: 'Paris (Louvre Museum & Seine River)',
    url: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=2000&q=85',
    tag: 'Paris France'
  },
  {
    name: 'New York (Manhattan & Edge NYC)',
    url: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=2000&q=85',
    tag: 'New York USA'
  },
  {
    name: 'Singapore (Marina Bay & Gardens by the Bay)',
    url: 'https://images.unsplash.com/photo-1525596662741-e94ff9f26de1?auto=format&fit=crop&w=2000&q=85',
    tag: 'Singapore'
  },
  {
    name: 'Tokyo (teamLab & Shibuya Lights)',
    url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=2000&q=85',
    tag: 'Tokyo Japan'
  }
];

export default function LargeBannerManager() {
  const [config, setConfig] = useState<LargeHeroBannerConfig>(getStoredLargeHeroBannerConfig());
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [editingSlide, setEditingSlide] = useState<LargeHeroBannerSlide | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: 'delete'; id: string } | { type: 'reset' } | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isUploadingSlideImage, setIsUploadingSlideImage] = useState(false);
  const [slideUploadProgress, setSlideUploadProgress] = useState(0);
  const [slideUploadError, setSlideUploadError] = useState<string | null>(null);
  const [lastFailedSlideFile, setLastFailedSlideFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form state for slide edit/add
  const [formData, setFormData] = useState<Partial<LargeHeroBannerSlide>>({
    title: '',
    subtitle: '',
    badgeText: '',
    partnerLogosText: 'TIQSEY VERIFIED  |  CURATED EXPERIENCES  |  INSTANT CONFIRMATION',
    imageUrl: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=2000&q=85',
    ctaText: 'Explore Rome',
    destinationUrl: 'Rome',
    destinationType: 'destination',
    textStyle: 'modern-white',
    isActive: true,
    highlightOffer: ''
  });

  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const loadData = () => {
    setConfig(getStoredLargeHeroBannerConfig());
  };

  useEffect(() => {
    loadData();
    void syncPublicSiteConfigFromSupabase(false).then((sb) => {
      if (!sb.ok) void syncPublicSiteConfigFromServer(false);
    });
    const handleSyncError = (e: Event) => {
      const detail = (e as CustomEvent<{ section?: string; error?: string }>).detail;
      if (!detail?.section || detail.section === 'large_hero_banner') {
        showToast(detail?.error || 'Failed to publish hero banner to live server.', 'info');
      }
    };
    window.addEventListener(LARGE_BANNER_UPDATE_EVENT, loadData);
    window.addEventListener(BANNER_SYNC_ERROR_EVENT, handleSyncError);
    return () => {
      window.removeEventListener(LARGE_BANNER_UPDATE_EVENT, loadData);
      window.removeEventListener(BANNER_SYNC_ERROR_EVENT, handleSyncError);
    };
  }, []);

  const handleMasterToggle = () => {
    const nextState = !config.isEnabled;
    const updated = { ...config, isEnabled: nextState };
    saveStoredLargeHeroBannerConfig(updated);
    setConfig(updated);
    showToast(nextState ? 'Large banner enabled on homepage' : 'Large banner disabled on homepage');
  };

  const handlePartnerToggle = () => {
    const nextState = !config.showPartnerBadges;
    const updated = { ...config, showPartnerBadges: nextState };
    saveStoredLargeHeroBannerConfig(updated);
    setConfig(updated);
    showToast(nextState ? 'Partner branding enabled' : 'Partner branding hidden');
  };

  const handleIntervalChange = (interval: number) => {
    const updated = { ...config, autoPlayInterval: interval };
    saveStoredLargeHeroBannerConfig(updated);
    setConfig(updated);
    showToast(`Autoplay interval set to ${interval === 0 ? 'Paused' : `${interval / 1000}s`}`);
  };

  const handleOpenAddModal = () => {
    setEditingSlide(null);
    setFormData({
      title: '',
      subtitle: '',
      badgeText: '',
      partnerLogosText: 'TIQSEY VERIFIED  |  CURATED EXPERIENCES  |  INSTANT CONFIRMATION',
      imageUrl: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=2000&q=85',
      ctaText: 'Explore Rome',
      destinationUrl: 'Rome',
      destinationType: 'destination',
      textStyle: 'modern-white',
      isActive: true,
      order: config.slides.length + 1,
      highlightOffer: ''
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (slide: LargeHeroBannerSlide) => {
    setEditingSlide(slide);
    setFormData({ ...slide });
    setIsModalOpen(true);
  };

  const handleSaveSlide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim()) {
      showToast('Please enter a banner title', 'info');
      return;
    }
    if (!formData.imageUrl?.trim()) {
      showToast('Please select or provide an image URL', 'info');
      return;
    }

    if (editingSlide) {
      updateLargeBannerSlide({
        ...(formData as LargeHeroBannerSlide),
        id: editingSlide.id,
        order: editingSlide.order
      });
      showToast('Slide updated successfully');
    } else {
      addLargeBannerSlide({
        title: formData.title || '',
        subtitle: formData.subtitle || '',
        badgeText: formData.badgeText || '',
        partnerLogosText: formData.partnerLogosText || '',
        imageUrl: formData.imageUrl || 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=2000&q=85',
        ctaText: formData.ctaText || 'EXPLORE NOW',
        destinationUrl: formData.destinationUrl || 'Dubai',
        destinationType: (formData.destinationType as any) || 'destination',
        textStyle: (formData.textStyle as any) || 'golden-glow',
        isActive: formData.isActive ?? true,
        order: config.slides.length + 1,
        highlightOffer: formData.highlightOffer || ''
      });
      showToast('New slide added to large homepage banner');
    }

    setIsModalOpen(false);
  };

  const handleDeleteSlide = (id: string) => {
    setConfirmAction({ type: 'delete', id });
  };

  const handleToggleActive = (id: string) => {
    const next = toggleLargeBannerSlide(id);
    showToast(next ? 'Slide activated' : 'Slide deactivated');
  };

  const handleMoveSlide = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= config.slides.length) return;

    const reordered = [...config.slides];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    reorderLargeBannerSlides(reordered.map(s => s.id));
    showToast('Slide order updated');
  };

  const handleDuplicateSlide = (slide: LargeHeroBannerSlide) => {
    addLargeBannerSlide({
      title: `${slide.title} (Copy)`,
      subtitle: slide.subtitle || '',
      badgeText: slide.badgeText || '',
      partnerLogosText: slide.partnerLogosText || '',
      imageUrl: slide.imageUrl || '',
      ctaText: slide.ctaText || 'EXPLORE NOW',
      destinationUrl: slide.destinationUrl || 'Dubai',
      destinationType: slide.destinationType || 'destination',
      textStyle: slide.textStyle || 'golden-glow',
      isActive: false,
      order: config.slides.length + 1,
      highlightOffer: slide.highlightOffer || ''
    });
    showToast('Slide cloned as a new draft');
  };

  const handleResetDefaults = () => {
    setConfirmAction({ type: 'reset' });
  };

  const executeConfirmAction = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'delete') {
      deleteLargeBannerSlide(confirmAction.id);
      showToast('Slide deleted');
    } else {
      resetLargeHeroBannerConfig();
      showToast('Large banner slides reset to reference defaults');
    }
    setConfirmAction(null);
  };

  const uploadSlideImageFile = async (file: File) => {
    setIsUploadingSlideImage(true);
    setSlideUploadProgress(10);
    setSlideUploadError(null);
    setLastFailedSlideFile(null);

    try {
      const uploadedUrl = await uploadAndOptimizeImage(file, 1600, 900, 0.88, {
        bucket: 'admin-media',
        folder: 'hero-banners',
        relatedRecordType: 'hero-slide',
        relatedRecordId: editingSlide?.id || 'new-hero-slide',
        onProgress: (pct) => setSlideUploadProgress(pct),
      });
      if (uploadedUrl) {
        setFormData(prev => ({ ...prev, imageUrl: uploadedUrl }));
        setSlideUploadProgress(100);
        showToast('Hero banner uploaded permanently to Supabase Storage');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload banner image to Supabase Storage.';
      setSlideUploadError(msg);
      setLastFailedSlideFile(file);
      showToast(msg, 'info');
    } finally {
      setIsUploadingSlideImage(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadSlideImageFile(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xl text-sm font-medium animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification.message}</span>
        </div>
      )}

      {/* Control Banner Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          {/* Master Enable/Disable Switch */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleMasterToggle}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                config.isEnabled ? 'bg-[#e3000f]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              aria-label="Toggle large banner on homepage"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  config.isEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
            <div>
              <span className="text-sm font-black text-slate-900 dark:text-white block">
                Show on Homepage
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {config.isEnabled ? 'Active and visible to all users' : 'Hidden from homepage'}
              </span>
            </div>
          </div>

          {/* Autoplay Speed Selector */}
          <div className="flex items-center gap-2 sm:border-l border-slate-200 dark:border-slate-800 sm:pl-5">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Autoplay:</span>
            <select
              value={config.autoPlayInterval}
              onChange={(e) => handleIntervalChange(Number(e.target.value))}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#e3000f]"
            >
              <option value={3000}>3 seconds</option>
              <option value={5000}>5 seconds</option>
              <option value={6000}>6 seconds (Default)</option>
              <option value={8000}>8 seconds</option>
              <option value={10000}>10 seconds</option>
              <option value={0}>Paused (Manual only)</option>
            </select>
          </div>

          {/* Partner Badges Toggle */}
          <div className="flex items-center gap-2 sm:border-l border-slate-200 dark:border-slate-800 sm:pl-5">
            <input 
              type="checkbox" 
              id="partnerBadgeToggle"
              checked={config.showPartnerBadges}
              onChange={handlePartnerToggle}
              className="w-4 h-4 rounded text-[#e3000f] focus:ring-[#e3000f] border-slate-300 cursor-pointer"
            />
            <label htmlFor="partnerBadgeToggle" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              Partner Logos / Badges
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <a
            href={buildLiveSiteUrl('/')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors shadow-2xs"
            title="Open customer storefront to see live hero banner"
          >
            <ExternalLink className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>View Live Banner</span>
          </a>

          <button
            type="button"
            onClick={() => setShowLivePreview(!showLivePreview)}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {showLivePreview ? <EyeOff className="w-3.5 h-3.5 text-slate-500" /> : <Eye className="w-3.5 h-3.5 text-slate-500" />}
            <span>{showLivePreview ? 'Hide Preview' : 'Show Preview'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            title="Reset to Website Defaults"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-black bg-[#e3000f] hover:bg-[#e00015] text-white shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Banner Slide</span>
          </button>
        </div>
      </div>

      {/* Live Interactive Preview Box */}
      {showLivePreview && (
        <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-black tracking-wider uppercase text-slate-300">
                Live Interactive Banner Preview
              </span>
            </div>

            {/* Viewport switcher */}
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                  previewViewport === 'desktop' ? 'bg-[#e3000f] text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Desktop View"
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('tablet')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                  previewViewport === 'tablet' ? 'bg-[#e3000f] text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Tablet View"
              >
                <Tablet className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                  previewViewport === 'mobile' ? 'bg-[#e3000f] text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Mobile View"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div 
            className={`mx-auto transition-all duration-300 ${
              previewViewport === 'desktop' ? 'max-w-full' :
              previewViewport === 'tablet' ? 'max-w-[768px]' : 'max-w-[420px]'
            }`}
          >
            <LargeFeaturedBanner previewConfig={config} />
          </div>
        </div>
      )}

      {/* Slide Table / Cards List */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Promotional Carousel Slides ({config.slides.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Reorder, edit content, or toggle visibility for each slide in the hero banner.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#e3000f] hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Slide</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {config.slides.map((slide, index) => (
            <div 
              key={slide.id}
              className={`p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                slide.isActive ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40' : 'bg-slate-50/50 dark:bg-slate-900/40 opacity-60'
              }`}
            >
              {/* Left Info with Thumbnail */}
              <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
                {/* Reorder Buttons */}
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMoveSlide(index, 'up')}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300"
                    title="Move Up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === config.slides.length - 1}
                    onClick={() => handleMoveSlide(index, 'down')}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300"
                    title="Move Down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Thumbnail */}
                <div className="relative w-24 sm:w-36 aspect-[16/9] rounded-xl overflow-hidden bg-slate-950 shrink-0 border border-slate-200 dark:border-slate-700 shadow-xs">
                  <img 
                    src={slide.imageUrl} 
                    alt={slide.title}
                    className="w-full h-full object-cover" 
                  />
                  <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[9px] font-black text-white tabular-nums">
                    #{index + 1}
                  </div>
                </div>

                {/* Details */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white truncate max-w-full">
                      {slide.title}
                    </h4>
                    {slide.badgeText && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/40">
                        {slide.badgeText}
                      </span>
                    )}
                    {slide.isActive ? (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Active
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        Draft
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate max-w-md">
                    {slide.subtitle || 'No subtitle'}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1 font-semibold">
                      <Tag className="w-3 h-3 text-[#e3000f] shrink-0" />
                      <span>CTA: "{slide.ctaText || 'EXPLORE NOW'}"</span>
                    </span>
                    <span className="flex items-center gap-1 font-semibold">
                      <MapPin className="w-3 h-3 text-sky-500 shrink-0" />
                      <span className="truncate max-w-[200px] sm:max-w-none">Target: {slide.destinationUrl} ({slide.destinationType})</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between md:justify-end gap-2.5 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800/80 shrink-0">
                {/* Active Toggle Switch */}
                <div className="flex items-center gap-1.5 select-none">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(slide.id)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      slide.isActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-label={`Toggle active for ${slide.title}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                        slide.isActive ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <span className={`text-[10px] font-black uppercase tracking-wider w-12 text-left ${
                    slide.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}>
                    {slide.isActive ? 'ACTIVE' : 'DRAFT'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Duplicate Button */}
                  <button
                    type="button"
                    onClick={() => handleDuplicateSlide(slide)}
                    className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 hover:text-blue-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
                    title="Duplicate Slide"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  {/* Edit Button */}
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(slide)}
                    className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
                    title="Edit Slide"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  {/* Delete Button */}
                  <button
                    type="button"
                    onClick={() => handleDeleteSlide(slide.id)}
                    className="w-9 h-9 flex items-center justify-center rounded-xl text-rose-500 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/30 transition-colors cursor-pointer"
                    title="Delete Slide"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {config.slides.length === 0 && (
            <div className="p-12 text-center">
              <ImageIcon className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No slides created yet
              </h4>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Add your first promotional slide or reset to reference defaults.
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  Load Reference Defaults
                </button>
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#e3000f] hover:bg-[#e00015] text-white"
                >
                  Add Slide
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Slide Edit / Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {editingSlide ? 'Edit Banner Slide' : 'Add New Banner Slide'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure visual typography, scenic background, and call to action.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveSlide} className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto">
              
              {/* Title & Subtitle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Banner Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. DUBAI UNLOCKED or PARIS ESSENTIALS"
                    value={formData.title || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">If 2 words (e.g. DUBAI UNLOCKED), displays on 2 stacked lines</p>
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Subtitle / Tagline
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. BURJ KHALIFA & LUXURY DESERT SAFARIS"
                    value={formData.subtitle || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, subtitle: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              {/* Partner Logos Text & Promotional Badge */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Partner Badges (Separated by |)
                  </label>
                  <input
                    type="text"
                    placeholder="VISIT DUBAI | EMAAR OFFICIAL | BEST PRICE GUARANTEE"
                    value={formData.partnerLogosText || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, partnerLogosText: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Promo Ribbon Badge
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. HOT DEAL 25% OFF or MOST POPULAR"
                    value={formData.badgeText || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, badgeText: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              {/* Background Image Selection */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  Background Scenic Photo <span className="text-rose-500">*</span>
                </label>

                {/* Preset Thumbnails */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  {PRESET_BANNER_IMAGES.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, imageUrl: preset.url }))}
                      className={`relative aspect-[16/10] rounded-xl overflow-hidden border-2 text-left group transition-all ${
                        formData.imageUrl === preset.url 
                          ? 'border-brand ring-2 ring-brand/30 shadow-md scale-[1.02]' 
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <img src={preset.url} alt={preset.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-1.5">
                        <span className="text-[9px] font-bold text-white leading-tight truncate">
                          {preset.name}
                        </span>
                      </div>
                      {formData.imageUrl === preset.url && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-brand text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                {/* Custom URL or Upload */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Custom Image URL or file path"
                    value={formData.imageUrl || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, imageUrl: e.target.value }))}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  <button
                    type="button"
                    disabled={isUploadingSlideImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors shrink-0 disabled:opacity-60"
                  >
                    {isUploadingSlideImage ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{slideUploadProgress}%</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLibraryOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors shrink-0"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Library</span>
                  </button>
                </div>

                {isUploadingSlideImage && (
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#e3000f] transition-all duration-200"
                      style={{ width: `${Math.max(10, slideUploadProgress)}%` }}
                    />
                  </div>
                )}

                {slideUploadError && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {slideUploadError}
                    </span>
                    {lastFailedSlideFile && (
                      <button
                        type="button"
                        onClick={() => uploadSlideImageFile(lastFailedSlideFile)}
                        disabled={isUploadingSlideImage}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Call to Action & Typography Style */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    CTA Button Text
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. EXPLORE NOW"
                    value={formData.ctaText || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, ctaText: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Typography Glow Theme
                  </label>
                  <select
                    value={formData.textStyle || 'golden-glow'}
                    onChange={(e) => setFormData(prev => ({ ...prev, textStyle: e.target.value as any }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    <option value="golden-glow">✨ Golden Warm Glow (Reference Style)</option>
                    <option value="brand-red">🔴 Tiqsey Brand Red Glow</option>
                    <option value="modern-white">⚪ Modern Crisp White</option>
                    <option value="sunset-amber">🌅 Sunset Vibrant Amber</option>
                    <option value="neon-cyan">💎 Futuristic Neon Cyan</option>
                  </select>
                </div>
              </div>

              {/* Target Link & Destination Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Link Target Type
                  </label>
                  <select
                    value={formData.destinationType || 'destination'}
                    onChange={(e) => setFormData(prev => ({ ...prev, destinationType: e.target.value as any }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    <option value="destination">City / Destination</option>
                    <option value="activity">Specific Activity / Attraction</option>
                    <option value="section">Page Section (e.g. #hot-deals)</option>
                    <option value="custom">Custom URL</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Target Value
                  </label>
                  {formData.destinationType === 'activity' ? (
                    <select
                      value={formData.destinationUrl || 'dubai-burj'}
                      onChange={(e) => setFormData(prev => ({ ...prev, destinationUrl: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                    >
                      <option value="dubai-burj">Burj Khalifa: At The Top (Dubai)</option>
                      <option value="louvre">The Louvre Museum: Fast Track (Paris)</option>
                      <option value="edge-nyc">Edge NYC: Observation Deck (New York)</option>
                      <option value="colosseum">Colosseum & Roman Forum (Rome)</option>
                      <option value="gardens-by-the-bay">Gardens by the Bay & Flower Dome (Singapore)</option>
                      {POPULAR_ATTRACTIONS.slice(0, 15).map(att => (
                        <option key={att.id} value={att.id}>
                          {att.name} ({att.city})
                        </option>
                      ))}
                    </select>
                  ) : formData.destinationType === 'destination' ? (
                    <select
                      value={formData.destinationUrl || 'Dubai'}
                      onChange={(e) => setFormData(prev => ({ ...prev, destinationUrl: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                    >
                      <option value="Dubai">Dubai, UAE</option>
                      <option value="Paris">Paris, France</option>
                      <option value="New York">New York, USA</option>
                      <option value="Singapore">Singapore</option>
                      <option value="Rome">Rome, Italy</option>
                      <option value="London">London, UK</option>
                      <option value="Tokyo">Tokyo, Japan</option>
                      <option value="Barcelona">Barcelona, Spain</option>
                      <option value="Amsterdam">Amsterdam, Netherlands</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. #hot-deals or https://..."
                      value={formData.destinationUrl || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, destinationUrl: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand"
                    />
                  )}
                </div>
              </div>

              {/* Active Toggle in Form */}
              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="slideActiveToggle"
                  checked={formData.isActive ?? true}
                  onChange={(e) => setFormData(prev => ({ ...prev, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded text-brand focus:ring-brand border-slate-300 cursor-pointer"
                />
                <label htmlFor="slideActiveToggle" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  Slide is Active and visible in carousel
                </label>
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 min-h-[42px] rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 min-h-[42px] rounded-xl text-xs font-black bg-[#e3000f] hover:bg-[#e00015] text-white shadow-md hover:shadow-lg transition-all"
                >
                  {editingSlide ? 'Update Slide' : 'Save & Publish Slide'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                confirmAction.type === 'delete'
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600'
              }`}>
                {confirmAction.type === 'delete' ? <Trash2 className="w-5 h-5" /> : <RotateCcw className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {confirmAction.type === 'delete' ? 'Delete Banner Slide?' : 'Reset Large Banner to Defaults?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {confirmAction.type === 'delete'
                    ? 'This banner slide will be permanently removed from the homepage carousel.'
                    : 'This will restore the default reference slides (including South Korea, Japan, Dubai, and Bali).'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 min-h-[42px] rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmAction}
                className="px-4 min-h-[42px] rounded-xl text-xs font-bold text-white bg-[#e3000f] hover:bg-[#c5000d] transition-colors cursor-pointer"
              >
                {confirmAction.type === 'delete' ? 'Delete Slide' : 'Reset Defaults'}
              </button>
            </div>
          </div>
        </div>
      )}

      <MediaLibraryPickerModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        defaultBucket="admin-media"
        defaultFolder="hero-banners"
        acceptTypes={['image']}
        title="Select Hero Slide Image"
        onSelect={(asset) => {
          setFormData((prev) => ({ ...prev, imageUrl: asset.publicUrl }));
          showToast('Hero slide image selected from Supabase Media Library');
        }}
      />

    </div>
  );
}
