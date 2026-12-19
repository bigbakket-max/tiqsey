import {
  REVIEW_ALLOWED_IMAGE_TYPES,
  REVIEW_MAX_PHOTOS,
  REVIEW_MAX_PHOTO_BYTES,
  type ReviewPhotoItem,
} from '../shared/reviewPolicy';

const MAX_DIMENSION = 1280;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(dataUrl: string, mimeType: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputType = mimeType === 'image/png' ? 'image/webp' : mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const compressed = canvas.toDataURL(outputType, 0.82);
      resolve(compressed.startsWith('data:image/') ? compressed : dataUrl);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function processReviewPhotoFiles(
  files: FileList | File[],
  existingCount: number
): Promise<{ photos: ReviewPhotoItem[]; errors: string[] }> {
  const list = Array.from(files);
  const remaining = Math.max(0, REVIEW_MAX_PHOTOS - existingCount);
  const photos: ReviewPhotoItem[] = [];
  const errors: string[] = [];

  if (remaining === 0) {
    return {
      photos: [],
      errors: [`You can attach up to ${REVIEW_MAX_PHOTOS} photos per review.`],
    };
  }

  for (const file of list.slice(0, remaining)) {
    const type = String(file.type || '').toLowerCase();
    if (!REVIEW_ALLOWED_IMAGE_TYPES.has(type)) {
      errors.push(`${file.name}: Only JPG, PNG, or WebP images are supported.`);
      continue;
    }
    if (file.size > REVIEW_MAX_PHOTO_BYTES * 2.5) {
      errors.push(`${file.name}: Image is too large. Please pick a photo under 5 MB.`);
      continue;
    }
    try {
      const rawUrl = await readFileAsDataUrl(file);
      const compressed = await compressImageDataUrl(rawUrl, type);
      const base64 = compressed.split(',')[1] || '';
      const approxBytes = Math.ceil((base64.length * 3) / 4);
      if (approxBytes > REVIEW_MAX_PHOTO_BYTES) {
        errors.push(`${file.name}: Photo exceeds 2 MB after compression.`);
        continue;
      }
      photos.push({
        id: `local-photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url: compressed,
        caption: file.name.slice(0, 80),
      });
    } catch {
      errors.push(`${file.name}: Could not process image.`);
    }
  }

  if (list.length > remaining) {
    errors.push(`Only the first ${remaining} photo(s) were added (max ${REVIEW_MAX_PHOTOS}).`);
  }

  return { photos, errors };
}
