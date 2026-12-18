import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Check,
  Loader2,
  Move,
  AlertCircle,
} from 'lucide-react';

interface AvatarCropperModalProps {
  file: File | null;
  isUploading: boolean;
  uploadProgress: number;
  uploadError: string | null;
  onCancel: () => void;
  onConfirmCrop: (croppedFile: File) => Promise<void>;
}

const PREVIEW_SIZE = 300;
const EXPORT_SIZE = 400;

export default function AvatarCropperModal({
  file,
  isUploading,
  uploadProgress,
  uploadError,
  onCancel,
  onConfirmCrop,
}: AvatarCropperModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
  });

  const [imageReady, setImageReady] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isExporting, setIsExporting] = useState(false);

  const clampOffset = useCallback(
    (rawX: number, rawY: number, currentZoom: number) => {
      const img = imageRef.current;
      if (!img || !img.naturalWidth || !img.naturalHeight) {
        return { x: 0, y: 0 };
      }
      // Base cover scale fits the shorter dimension into PREVIEW_SIZE
      const baseScale = Math.max(
        PREVIEW_SIZE / img.naturalWidth,
        PREVIEW_SIZE / img.naturalHeight
      );
      const renderedW = img.naturalWidth * baseScale * currentZoom;
      const renderedH = img.naturalHeight * baseScale * currentZoom;
      const maxOffsetX = Math.max(0, (renderedW - PREVIEW_SIZE) / 2);
      const maxOffsetY = Math.max(0, (renderedH - PREVIEW_SIZE) / 2);
      return {
        x: Math.min(maxOffsetX, Math.max(-maxOffsetX, rawX)),
        y: Math.min(maxOffsetY, Math.max(-maxOffsetY, rawY)),
      };
    },
    []
  );

  useEffect(() => {
    if (!file) {
      imageRef.current = null;
      setImageReady(false);
      setImageError(null);
      return;
    }

    setImageReady(false);
    setImageError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imageRef.current = img;
      setImageReady(true);
    };
    img.onerror = () => {
      setImageError('Could not read the selected image file. Please try a JPG, PNG, or WebP photo.');
      setImageReady(false);
    };
    img.src = objectUrl;

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  // Draw crisp square preview whenever zoom, offset, or image readiness changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !imageReady) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = PREVIEW_SIZE * dpr;
    canvas.height = PREVIEW_SIZE * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);

    const baseScale = Math.max(
      PREVIEW_SIZE / img.naturalWidth,
      PREVIEW_SIZE / img.naturalHeight
    );
    const renderedW = img.naturalWidth * baseScale * zoom;
    const renderedH = img.naturalHeight * baseScale * zoom;
    const drawX = (PREVIEW_SIZE - renderedW) / 2 + offset.x;
    const drawY = (PREVIEW_SIZE - renderedH) / 2 + offset.y;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, renderedW, renderedH);

    // Subtle darkened corner mask outside the circular safe guide
    ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
    ctx.beginPath();
    ctx.rect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.arc(PREVIEW_SIZE / 2, PREVIEW_SIZE / 2, PREVIEW_SIZE / 2 - 4, 0, Math.PI * 2, true);
    ctx.fill();

    // Circular safe-frame hairline ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(PREVIEW_SIZE / 2, PREVIEW_SIZE / 2, PREVIEW_SIZE / 2 - 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }, [imageReady, zoom, offset]);

  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUploading && !isExporting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, isUploading, isExporting, onCancel]);

  if (!file) return null;

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imageReady || isUploading || isExporting) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: offset.x,
      origOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setOffset(
      clampOffset(
        dragStateRef.current.origOffsetX + dx,
        dragStateRef.current.origOffsetY + dy,
        zoom
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirm = async () => {
    const img = imageRef.current;
    if (!img || !imageReady) return;
    setIsExporting(true);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = EXPORT_SIZE;
      exportCanvas.height = EXPORT_SIZE;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize image processor.');
      }

      const ratio = EXPORT_SIZE / PREVIEW_SIZE;
      const baseScale = Math.max(
        PREVIEW_SIZE / img.naturalWidth,
        PREVIEW_SIZE / img.naturalHeight
      );
      const renderedW = img.naturalWidth * baseScale * zoom * ratio;
      const renderedH = img.naturalHeight * baseScale * zoom * ratio;
      const drawX = (EXPORT_SIZE - renderedW) / 2 + offset.x * ratio;
      const drawY = (EXPORT_SIZE - renderedH) / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, drawX, drawY, renderedW, renderedH);

      const blob = await new Promise<Blob | null>((resolve) => {
        exportCanvas.toBlob(
          (webpBlob) => {
            if (webpBlob) {
              resolve(webpBlob);
            } else {
              exportCanvas.toBlob((pngBlob) => resolve(pngBlob), 'image/png', 0.92);
            }
          },
          'image/webp',
          0.9
        );
      });

      if (!blob) {
        throw new Error('Failed to export cropped portrait.');
      }

      const ext = blob.type === 'image/png' ? 'png' : 'webp';
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
      const croppedFile = new File([blob], `${baseName}-cropped.${ext}`, {
        type: blob.type || 'image/webp',
      });

      await onConfirmCrop(croppedFile);
    } finally {
      setIsExporting(false);
    }
  };

  const busy = isUploading || isExporting;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-cropper-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3
              id="avatar-cropper-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Adjust Profile Photo
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Drag to center your face inside the circular frame
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close cropper"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crop Canvas Area */}
        <div className="p-6 space-y-5">
          <div className="flex flex-col items-center">
            {imageError ? (
              <div className="w-[300px] h-[300px] rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex flex-col items-center justify-center p-6 text-center gap-2">
                <AlertCircle className="w-8 h-8 text-rose-500" />
                <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                  {imageError}
                </p>
              </div>
            ) : (
              <div className="relative w-[300px] h-[300px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 select-none">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
                />
                {!imageReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-white text-xs gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading photo...</span>
                  </div>
                )}
                {imageReady && (
                  <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/75 text-[11px] font-medium text-white whitespace-nowrap">
                    <Move className="w-3 h-3" />
                    <span>Drag to reposition</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Zoom Controls */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Zoom</span>
              <span className="tabular-nums font-semibold text-slate-900 dark:text-white">
                {Math.round(zoom * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleZoomChange(zoom - 0.15)}
                disabled={busy || !imageReady || zoom <= 1}
                aria-label="Zoom out"
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                disabled={busy || !imageReady}
                onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                aria-label="Crop zoom level"
                className="flex-1 accent-[#E3000F] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => handleZoomChange(zoom + 0.15)}
                disabled={busy || !imageReady || zoom >= 3}
                aria-label="Zoom in"
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={busy || !imageReady}
                title="Reset framing"
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Upload Progress / Error Feedback */}
          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Uploading cropped portrait...</span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#E3000F] transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(8, uploadProgress))}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy || !imageReady || Boolean(imageError)}
            className="min-h-[44px] px-5 rounded-xl bg-[#E3000F] hover:bg-[#c5000d] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isUploading ? `Uploading ${uploadProgress}%` : 'Processing...'}</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Apply & Save Photo</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
