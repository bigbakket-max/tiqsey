import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, ImageOff, Loader2, RefreshCw } from 'lucide-react';
import type { MediaAssetItem } from '../../types';
import {
  createSignedMediaUrl,
  fetchAuthenticatedMediaBlobUrl,
} from '../../utils/mediaStorageClient';
import { resolveApiUrl } from '../../utils/appConfig';

export interface ResilientMediaImageProps {
  file: Pick<MediaAssetItem, 'bucket' | 'path' | 'name' | 'publicUrl' | 'previewUrl' | 'isPrivateBucket'>;
  adminEmail: string;
  variant?: 'thumbnail' | 'compact' | 'inspector';
  className?: string;
  onDimensions?: (dims: { width: number; height: number } | null) => void;
  onResolvedUrl?: (url: string) => void;
}

function isSafeRenderUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('/api/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let activeFallbackCount = 0;
let fallbackPausedUntil = 0;
const MAX_CONCURRENT_FALLBACKS = 2;

export const ResilientMediaImage: React.FC<ResilientMediaImageProps> = ({
  file,
  adminEmail,
  variant = 'thumbnail',
  className = '',
  onDimensions,
  onResolvedUrl,
}) => {
  const initialUrl = isSafeRenderUrl(file.previewUrl)
    ? file.previewUrl
    : isSafeRenderUrl(file.publicUrl)
    ? file.publicUrl
    : '';

  const [src, setSrc] = useState<string>(initialUrl);
  const [stage, setStage] = useState<number>(0); // 0=initial, 1=signed, 2=proxy-blob, 3=failed
  const [loading, setLoading] = useState<boolean>(Boolean(initialUrl));
  const [naturalDims, setNaturalDims] = useState<{ width: number; height: number } | null>(null);
  const [retryCounter, setRetryCounter] = useState<number>(0);

  const blobUrlRef = useRef<string | null>(null);
  const mountedRef = useRef<boolean>(true);

  const revokeBlob = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      revokeBlob();
    };
  }, []);

  useEffect(() => {
    revokeBlob();
    const nextInitial = isSafeRenderUrl(file.previewUrl)
      ? file.previewUrl
      : isSafeRenderUrl(file.publicUrl)
      ? file.publicUrl
      : '';
    setSrc(nextInitial);
    setStage(nextInitial ? 0 : 3);
    setLoading(Boolean(nextInitial));
    setNaturalDims(null);
    onDimensions?.(null);
  }, [file.bucket, file.path, file.publicUrl, file.previewUrl, retryCounter]);

  const advanceFallback = async (failedStage: number) => {
    // Prevent cascading backend requests during rate-limit cooldown or mass thumbnail failures
    const allowServerFallback = variant === 'inspector' || Boolean(file.isPrivateBucket);
    if (
      !allowServerFallback ||
      Date.now() < fallbackPausedUntil ||
      activeFallbackCount >= MAX_CONCURRENT_FALLBACKS
    ) {
      if (mountedRef.current) {
        setStage(3);
        setLoading(false);
        setNaturalDims(null);
        onDimensions?.(null);
      }
      return;
    }

    activeFallbackCount += 1;
    try {
      if (failedStage === 0) {
        // Stage 1: Request a fresh signed URL (works for private buckets and bypasses stale CDN URLs)
        try {
          const signed = await createSignedMediaUrl(adminEmail, file.bucket, file.path, 3600);
          if (!mountedRef.current) return;
          if (signed.signedUrl && isSafeRenderUrl(signed.signedUrl) && signed.signedUrl !== src) {
            setStage(1);
            setLoading(true);
            setSrc(signed.signedUrl);
            return;
          }
          if (signed.error && /429|too many|unauthorized|401/i.test(signed.error)) {
            fallbackPausedUntil = Date.now() + 60000;
            setStage(3);
            setLoading(false);
            return;
          }
        } catch {
          // Proceed to authenticated proxy fallback
        }
      }

      if (failedStage <= 1) {
        // Stage 2: Fetch authenticated inline blob via /api/admin/storage/preview
        const blobUrl = await fetchAuthenticatedMediaBlobUrl(adminEmail, file.bucket, file.path);
        if (!mountedRef.current) {
          if (blobUrl) URL.revokeObjectURL(blobUrl);
          return;
        }
        if (blobUrl) {
          revokeBlob();
          blobUrlRef.current = blobUrl;
          setStage(2);
          setLoading(true);
          setSrc(blobUrl);
          return;
        }
      }

      if (mountedRef.current) {
        setStage(3);
        setLoading(false);
        setNaturalDims(null);
        onDimensions?.(null);
      }
    } finally {
      activeFallbackCount = Math.max(0, activeFallbackCount - 1);
    }
  };

  const handleManualRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRetryCounter((c) => c + 1);
  };

  const isTinyImage =
    naturalDims !== null && Math.max(naturalDims.width, naturalDims.height) <= 64;
  const isPixelArtTiny =
    naturalDims !== null && Math.max(naturalDims.width, naturalDims.height) <= 32;

  if (stage >= 3 || !src) {
    if (variant === 'compact') {
      return (
        <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-400">
          <ImageOff className="w-4 h-4" />
        </div>
      );
    }

    if (variant === 'inspector') {
      const safeExternalUrl = isSafeRenderUrl(file.previewUrl)
        ? file.previewUrl
        : isSafeRenderUrl(file.publicUrl)
        ? file.publicUrl
        : null;
      return (
        <div className="flex flex-col items-center justify-center text-center px-6 py-10 max-w-sm">
          <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700 text-slate-300 flex items-center justify-center mb-3">
            <ImageOff className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-white">Unable to preview image</p>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            This file may be corrupted, stored in a restricted bucket, or blocked from direct browser loading.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            <button
              type="button"
              onClick={handleManualRetry}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-slate-950 hover:bg-slate-200 text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Preview</span>
            </button>
            {safeExternalUrl && (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 text-xs font-semibold transition-colors"
              >
                <span>Open Direct URL</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-800/90 text-slate-400 p-3 text-center">
        <ImageOff className="w-6 h-6 text-slate-400" strokeWidth={1.5} />
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Preview unavailable</span>
        <button
          type="button"
          onClick={handleManualRetry}
          className="mt-0.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (variant === 'inspector') {
    return (
      <div className="relative flex flex-col items-center justify-center w-full h-full">
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300 pointer-events-none z-10">
            <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
            <span className="text-xs font-medium text-slate-300">Loading image...</span>
          </div>
        )}
        <img
          key={`${src}-${retryCounter}`}
          src={src}
          alt={file.name}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const w = e.currentTarget.naturalWidth || 0;
            const h = e.currentTarget.naturalHeight || 0;
            const dims = w > 0 && h > 0 ? { width: w, height: h } : null;
            setLoading(false);
            setNaturalDims(dims);
            onDimensions?.(dims);
            if (src.startsWith('blob:')) {
              onResolvedUrl?.(
                resolveApiUrl(
                  `/api/admin/storage/preview?bucket=${encodeURIComponent(file.bucket)}&path=${encodeURIComponent(file.path)}`
                )
              );
            } else {
              onResolvedUrl?.(src);
            }
          }}
          onError={() => {
            advanceFallback(stage);
          }}
          className={`${
            isTinyImage
              ? `w-44 h-44 object-contain rounded-xl border border-slate-500/40 shadow-lg ${
                  isPixelArtTiny ? '[image-rendering:pixelated]' : ''
                }`
              : 'max-w-full max-h-[68vh] object-contain rounded-lg shadow-md'
          } transition-opacity duration-200 ${loading ? 'opacity-0' : 'opacity-100'} ${className}`}
        />
        {!loading && isTinyImage && naturalDims && (
          <div className="mt-3 px-3 py-1.5 rounded-lg bg-slate-900/85 border border-slate-700/80 text-[11px] text-slate-200 text-center max-w-xs">
            <span className="font-mono font-semibold text-amber-300">
              {naturalDims.width} × {naturalDims.height} px
            </span>{' '}
            · Tiny asset scaled up so you can inspect it clearly.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {loading && (
        <div className="absolute inset-0 bg-slate-200/70 dark:bg-slate-800/80 animate-pulse" />
      )}
      <img
        key={`${src}-${retryCounter}`}
        src={src}
        alt={file.name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onLoad={(e) => {
          const w = e.currentTarget.naturalWidth || 0;
          const h = e.currentTarget.naturalHeight || 0;
          setLoading(false);
          setNaturalDims(w > 0 && h > 0 ? { width: w, height: h } : null);
        }}
        onError={() => {
          advanceFallback(stage);
        }}
        className={`w-full h-full ${
          isTinyImage ? 'object-contain p-4 [image-rendering:pixelated]' : 'object-cover'
        } transition-opacity duration-200 ${loading ? 'opacity-0' : 'opacity-100'} ${className}`}
      />
    </div>
  );
};

export default ResilientMediaImage;
