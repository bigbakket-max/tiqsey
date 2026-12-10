import {
  getBucketConfig,
  uploadDataUrlToSupabaseStorage,
  type SupabaseBucketId,
} from '../lib/supabase';
import { fetchJsonSafely } from './safeFetch';
import { getStoredAdminEmail, uploadMediaChunked } from './mediaStorageClient';

export interface UploadMediaOptions {
  bucket?: SupabaseBucketId;
  folder?: string;
  relatedRecordType?: string;
  relatedRecordId?: string;
  onProgress?: (percent: number) => void;
}

export interface BatchUploadItemResult {
  file: File;
  url?: string;
  error?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function sendToUploadEndpoint(
  dataUrl: string,
  filename: string,
  bucket: SupabaseBucketId,
  folder?: string,
  relatedRecordType?: string,
  relatedRecordId?: string
): Promise<{ url: string | null; error?: string }> {
  const adminEmail = getStoredAdminEmail();
  const result = await fetchJsonSafely<{ url?: string; error?: string }>('/api/upload', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-email': adminEmail,
    },
    body: JSON.stringify({
      image: dataUrl,
      filename,
      originalFilename: filename,
      bucket,
      folder,
      relatedRecordType,
      relatedRecordId,
    }),
  });

  if (result.isJson && result.ok && result.data?.url) {
    return { url: result.data.url };
  }

  const serverError = result.isJson ? result.data?.error : undefined;
  if (serverError) {
    console.warn(`[imageUpload] Upload error (${bucket}):`, serverError);
    // Do not silently fall back to anonymous browser upload when the authenticated server explicitly rejected the request (400/401/403)
    if (result.status === 400 || result.status === 401 || result.status === 403) {
      return { url: null, error: serverError };
    }
  }

  // Fallback to direct Supabase Storage upload when deployed on static hosting without a Node backend
  if (!result.isJson) {
    try {
      const storageUrl = await uploadDataUrlToSupabaseStorage(dataUrl, filename, folder, bucket);
      if (storageUrl) return { url: storageUrl };
    } catch (err: any) {
      return { url: null, error: err?.message || serverError };
    }
  }

  return {
    url: null,
    error: serverError || 'Supabase Storage upload failed. Please check your connection and try again.',
  };
}

/**
 * Optimizes and permanently uploads image files to Supabase Storage via /api/upload
 * (or direct Supabase Storage fallback on static hosts).
 * Always throws on upload failure — never silently saves temporary base64 data URLs to the database.
 */
export async function uploadAndOptimizeImage(
  file: File,
  maxWidth = 1280,
  maxHeight = 850,
  quality = 0.85,
  options?: UploadMediaOptions
): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Selected file is not an image');
  }

  const bucketConfig = getBucketConfig(options?.bucket);
  const targetBucket = bucketConfig.id;
  const folder = options?.folder || bucketConfig.defaultFolder;

  // Handle SVG and animated GIF without rasterizing
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    const effectiveBucket: SupabaseBucketId = bucketConfig.allowedMimeTypes.includes(file.type)
      ? targetBucket
      : 'media';
    const effectiveConfig = getBucketConfig(effectiveBucket);
    if (file.size > effectiveConfig.maxSizeBytes) {
      throw new Error(`File exceeds maximum size limit of ${effectiveConfig.maxSizeLabel}`);
    }
    options?.onProgress?.(25);
    const dataUrl = await readFileAsDataUrl(file);
    options?.onProgress?.(55);
    const uploaded = await sendToUploadEndpoint(
      dataUrl,
      file.name,
      effectiveBucket,
      folder,
      options?.relatedRecordType,
      options?.relatedRecordId
    );
    if (uploaded.url) {
      options?.onProgress?.(100);
      return uploaded.url;
    }
    throw new Error(uploaded.error || 'Failed to save image to Supabase Storage. Please retry.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to read image file.'));
        return;
      }
      const rawBase64 = reader.result;
      const img = new Image();
      img.onload = async () => {
        try {
          options?.onProgress?.(30);
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth || height > maxHeight) {
            if (width / height > maxWidth / maxHeight) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          let compressed = rawBase64;

          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const tryEncode = (q: number) => {
              try {
                const webp = canvas.toDataURL('image/webp', q);
                if (webp.startsWith('data:image/webp')) return webp;
              } catch {}
              return canvas.toDataURL('image/jpeg', q);
            };

            compressed = tryEncode(quality);

            const estimateBytes = (uri: string) => Math.ceil((uri.length - uri.indexOf(',') - 1) * 0.75);
            if (estimateBytes(compressed) > bucketConfig.maxSizeBytes) {
              for (const nextQuality of [0.75, 0.65, 0.55]) {
                compressed = tryEncode(nextQuality);
                if (estimateBytes(compressed) <= bucketConfig.maxSizeBytes) break;
              }
            }
            if (estimateBytes(compressed) > bucketConfig.maxSizeBytes) {
              reject(new Error(`Image exceeds the ${bucketConfig.maxSizeLabel} limit for ${bucketConfig.label}`));
              return;
            }
          }

          options?.onProgress?.(65);
          const uploaded = await sendToUploadEndpoint(
            compressed,
            file.name,
            targetBucket,
            folder,
            options?.relatedRecordType,
            options?.relatedRecordId
          );
          if (uploaded.url) {
            options?.onProgress?.(100);
            resolve(uploaded.url);
            return;
          }
          reject(new Error(uploaded.error || 'Failed to upload image to Supabase Storage. Please retry.'));
        } catch (err) {
          reject(err);
        }
      };

      img.onerror = async () => {
        try {
          // Fallback for formats like AVIF if canvas decoding fails in an older browser
          if (file.size > bucketConfig.maxSizeBytes) {
            reject(new Error(`File exceeds maximum size limit of ${bucketConfig.maxSizeLabel}`));
            return;
          }
          options?.onProgress?.(60);
          const uploaded = await sendToUploadEndpoint(
            rawBase64,
            file.name,
            targetBucket,
            folder,
            options?.relatedRecordType,
            options?.relatedRecordId
          );
          if (uploaded.url) {
            options?.onProgress?.(100);
            resolve(uploaded.url);
            return;
          }
          reject(new Error(uploaded.error || 'Failed to upload image to Supabase Storage. Please retry.'));
        } catch (err) {
          reject(err);
        }
      };

      img.src = rawBase64;
    };

    reader.onerror = () => {
      reject(new Error('Failed to read image file.'));
    };

    reader.readAsDataURL(file);
  });
}

/**
 * General media uploader supporting images, videos, and PDF/DOC/DOCX documents across all 7 Supabase Storage buckets.
 * Uses chunked/resumable streaming for videos, documents, and large files so uploads remain fast and reliable.
 */
export async function uploadMediaFile(
  file: File,
  options: {
    bucket: SupabaseBucketId;
    folder?: string;
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    relatedRecordType?: string;
    relatedRecordId?: string;
    onProgress?: (percent: number) => void;
  }
): Promise<string> {
  const bucketConfig = getBucketConfig(options.bucket);
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const extMap: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
  const rawMime = (file.type || extMap[ext] || '').toLowerCase();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

  if (!bucketConfig.allowedMimeTypes.includes(normalizedMime)) {
    throw new Error(
      `Unsupported file type "${normalizedMime || 'unknown'}" for ${bucketConfig.id}. Allowed: ${bucketConfig.allowedMimeTypes.join(', ')}`
    );
  }

  if (file.size <= 0 || file.size > bucketConfig.maxSizeBytes) {
    throw new Error(`File exceeds maximum size limit of ${bucketConfig.maxSizeLabel} for ${bucketConfig.id}`);
  }

  const isDocument =
    normalizedMime === 'application/pdf' ||
    normalizedMime === 'application/msword' ||
    normalizedMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  // Videos, documents (PDF/DOC/DOCX), or large files use the reliable chunked uploader with progress & verification
  if (normalizedMime.startsWith('video/') || isDocument || file.size > 3 * 1024 * 1024) {
    const result = await uploadMediaChunked({
      file,
      bucket: options.bucket,
      folder: options.folder || bucketConfig.defaultFolder,
      adminEmail: getStoredAdminEmail(),
      relatedRecordType: options.relatedRecordType,
      relatedRecordId: options.relatedRecordId,
      onProgress: (pct) => options.onProgress?.(pct),
    });
    return result.asset.publicUrl;
  }

  if (normalizedMime.startsWith('image/') && normalizedMime !== 'image/avif') {
    options.onProgress?.(15);
    const url = await uploadAndOptimizeImage(
      file,
      options.maxWidth ?? (options.bucket === 'avatars' ? 400 : 1400),
      options.maxHeight ?? (options.bucket === 'avatars' ? 400 : 950),
      options.quality ?? 0.85,
      {
        bucket: options.bucket,
        folder: options.folder,
        relatedRecordType: options.relatedRecordType,
        relatedRecordId: options.relatedRecordId,
        onProgress: options.onProgress,
      }
    );
    options.onProgress?.(100);
    return url;
  }

  // AVIF uploaded directly via chunked upload without canvas rasterization
  const result = await uploadMediaChunked({
    file,
    bucket: options.bucket,
    folder: options.folder || bucketConfig.defaultFolder,
    adminEmail: getStoredAdminEmail(),
    relatedRecordType: options.relatedRecordType,
    relatedRecordId: options.relatedRecordId,
    onProgress: (pct) => options.onProgress?.(pct),
  });
  return result.asset.publicUrl;
}

/**
 * Uploads multiple files sequentially with per-file error isolation so partial failures
 * never discard succeeded uploads and failed files can be cleanly retried.
 */
export async function uploadMultipleMediaFiles(
  files: FileList | File[],
  options: {
    bucket: SupabaseBucketId;
    folder?: string;
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    relatedRecordType?: string;
    relatedRecordId?: string;
    onFileProgress?: (index: number, file: File, percent: number) => void;
  }
): Promise<BatchUploadItemResult[]> {
  const list = Array.from(files || []);
  const results: BatchUploadItemResult[] = [];

  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    try {
      const url = await uploadMediaFile(file, {
        ...options,
        onProgress: (pct) => options.onFileProgress?.(i, file, pct),
      });
      results.push({ file, url });
    } catch (err: any) {
      results.push({
        file,
        error: err?.message || `Failed to upload "${file.name}"`,
      });
    }
  }

  return results;
}
