import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Search,
  Upload,
  Film,
  FileText,
  Check,
  RefreshCw,
  FolderOpen,
  AlertCircle,
} from 'lucide-react';
import type { MediaAssetItem, MediaCategory } from '../../types';
import {
  SUPABASE_STORAGE_BUCKET_LIST,
  getBucketConfig,
  type SupabaseBucketId,
} from '../../lib/supabase';
import {
  fetchMediaLibrary,
  uploadMediaChunked,
  formatStorageBytes,
  getStoredAdminEmail,
  type LiveBucketSummary,
} from '../../utils/mediaStorageClient';
import {
  ADMIN_EASE,
  DiamondDotsSpinner,
  AnimatedProgressBar,
  MediaGridSkeleton,
} from './AdminMotion';
import { ResilientMediaImage } from './ResilientMediaImage';

export interface MediaLibraryPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAssetItem) => void;
  defaultBucket?: SupabaseBucketId;
  defaultFolder?: string;
  acceptTypes?: MediaCategory[];
  title?: string;
  relatedRecordType?: string;
  relatedRecordId?: string;
}

export const MediaLibraryPickerModal: React.FC<MediaLibraryPickerModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  defaultBucket,
  defaultFolder,
  acceptTypes = ['image'],
  title = 'Select from Tiqsey Media Library',
  relatedRecordType,
  relatedRecordId,
}) => {
  const adminEmail = getStoredAdminEmail();
  const [activeBucket, setActiveBucket] = useState<SupabaseBucketId | 'all'>(defaultBucket || 'all');
  const [files, setFiles] = useState<MediaAssetItem[]>([]);
  const [buckets, setBuckets] = useState<LiveBucketSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAsset, setSelectedAsset] = useState<MediaAssetItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadingFileName, setUploadingFileName] = useState('');
  const [lastFailedFile, setLastFailedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadLibrary = async (bucketScope: SupabaseBucketId | 'all') => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMediaLibrary(adminEmail, bucketScope);
      setFiles(data.files);
      setBuckets(data.buckets);
      if (!data.connected && data.error) {
        setError(data.error);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load media library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const initialScope = defaultBucket || 'all';
    setActiveBucket(initialScope);
    setSelectedAsset(null);
    setSearchQuery('');
    loadLibrary(initialScope);
  }, [isOpen, defaultBucket]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      if (acceptTypes.length > 0 && !acceptTypes.includes(file.mediaType)) {
        return false;
      }
      if (!q) return true;
      return (
        file.name.toLowerCase().includes(q) ||
        (file.originalFilename || '').toLowerCase().includes(q) ||
        file.path.toLowerCase().includes(q) ||
        file.bucket.toLowerCase().includes(q)
      );
    });
  }, [files, acceptTypes, searchQuery]);

  const uploadTargetBucket: SupabaseBucketId =
    activeBucket === 'all' ? defaultBucket || (acceptTypes.includes('video') ? 'admin-media' : 'media') : activeBucket;

  const acceptAttr = useMemo(() => {
    const parts: string[] = [];
    if (acceptTypes.includes('image')) parts.push('image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml');
    if (acceptTypes.includes('video')) parts.push('video/mp4,video/webm,video/quicktime');
    if (acceptTypes.includes('document')) {
      parts.push('application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.doc,.docx');
    }
    return parts.join(',');
  }, [acceptTypes]);

  const executeQuickUploadFile = async (file: File) => {
    setUploading(true);
    setUploadingFileName(file.name);
    setUploadPercent(4);
    setError(null);
    setLastFailedFile(null);
    try {
      const spec = getBucketConfig(uploadTargetBucket);
      const result = await uploadMediaChunked({
        file,
        bucket: uploadTargetBucket,
        folder: defaultFolder || spec.defaultFolder,
        adminEmail,
        relatedRecordType,
        relatedRecordId,
        onProgress: (pct) => setUploadPercent(pct),
      });
      await loadLibrary(activeBucket);
      setSelectedAsset(result.asset);
      onSelect(result.asset);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Upload failed.');
      setLastFailedFile(file);
    } finally {
      setUploading(false);
      setUploadPercent(0);
      setUploadingFileName('');
    }
  };

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await executeQuickUploadFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="media-picker-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: ADMIN_EASE }}
            className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">{title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Permanent Supabase Storage · Choose an existing file or upload a new one
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadLibrary(activeBucket)}
                  disabled={loading}
                  className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  title="Refresh library"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bucket Switcher + Search + Quick Upload */}
            <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveBucket('all');
                    loadLibrary('all');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    activeBucket === 'all'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  All Buckets
                </button>
                {(buckets.length > 0 ? buckets : SUPABASE_STORAGE_BUCKET_LIST).map((b) => {
                  const live = buckets.find((x) => x.id === b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setActiveBucket(b.id);
                        loadLibrary(b.id);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                        activeBucket === b.id
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>{b.id}</span>
                      {live && (
                        <span className="text-[10px] opacity-75 tabular-nums">{live.fileCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search media by filename or path..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={acceptAttr}
                  onChange={handleQuickUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-75"
                >
                  {uploading ? (
                    <>
                      <DiamondDotsSpinner size="xs" tone="amber" label="Uploading file" />
                      <span className="tabular-nums">Uploading {uploadPercent}%</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload to {uploadTargetBucket}</span>
                    </>
                  )}
                </button>
              </div>

              <AnimatePresence>
                {uploading && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18, ease: ADMIN_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="pt-1 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="truncate font-medium">Uploading {uploadingFileName}</span>
                        <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-sky-400">
                          {uploadPercent}%
                        </span>
                      </div>
                      <AnimatedProgressBar progress={uploadPercent} state="active" heightClass="h-1.5" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Error banner */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mx-6 mt-3 px-3.5 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{error}</span>
                  </div>
                  {lastFailedFile && (
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => executeQuickUploadFile(lastFailedFile)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* File Grid */}
            <div className="flex-1 overflow-y-auto p-6">
              {loading ? (
                <MediaGridSkeleton count={8} />
              ) : filteredFiles.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <FolderOpen className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No matching media files yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                    Upload a new file using the button above to store it permanently in Supabase Storage.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {filteredFiles.map((file) => {
                    const isSelected = selectedAsset?.id === file.id;
                    return (
                      <motion.button
                        key={file.id}
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.985 }}
                        transition={{ duration: 0.14, ease: ADMIN_EASE }}
                        onClick={() => setSelectedAsset(file)}
                        onDoubleClick={() => {
                          onSelect(file);
                          onClose();
                        }}
                        className={`group text-left rounded-xl border p-2 transition-all ${
                          isSelected
                            ? 'border-blue-600 ring-2 ring-blue-500/25 bg-blue-50/40 dark:bg-blue-950/20'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 bg-[radial-gradient(rgba(15,23,42,0.08)_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:12px_12px] flex items-center justify-center">
                          {file.mediaType === 'image' ? (
                            <ResilientMediaImage
                              file={file}
                              adminEmail={adminEmail}
                              variant="thumbnail"
                              className="transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : file.mediaType === 'video' ? (
                            <div className="relative w-full h-full bg-slate-900 flex items-center justify-center">
                              <video
                                src={file.previewUrl || file.publicUrl}
                                className="w-full h-full object-cover opacity-80"
                                muted
                                preload="metadata"
                              />
                              <div className="absolute inset-0 flex items-center justify-center">
                                <span className="w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center">
                                  <Film className="w-4 h-4" />
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-400">
                              <FileText className="w-8 h-8 mb-1" />
                              <span className="text-[10px] font-mono uppercase">
                                {file.name.toLowerCase().endsWith('.docx')
                                  ? 'DOCX'
                                  : file.name.toLowerCase().endsWith('.doc')
                                  ? 'DOC'
                                  : 'PDF'}
                              </span>
                            </div>
                          )}
                          <AnimatePresence>
                            {isSelected && (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.6 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.6 }}
                                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                                className="absolute top-2 right-2 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <p className="mt-2 text-xs font-medium text-slate-800 dark:text-slate-200 truncate" title={file.name}>
                          {file.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {formatStorageBytes(file.size)} · {file.bucket}
                        </p>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40">
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {selectedAsset ? (
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Selected: {selectedAsset.name} ({selectedAsset.bucket}/{selectedAsset.path})
                  </span>
                ) : (
                  <span>Double-click any item or click Select Asset to insert its permanent URL</span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedAsset}
                  onClick={() => {
                    if (selectedAsset) {
                      onSelect(selectedAsset);
                      onClose();
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Use Selected Media
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default MediaLibraryPickerModal;
