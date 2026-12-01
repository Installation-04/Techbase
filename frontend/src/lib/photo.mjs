// Field photos: size computation, file name and (browser only) compression before upload.

export const PHOTO_MAX_SIDE = 1920;
export const PHOTO_QUALITY = 0.8;
export const PHOTO_MAX_BYTES = 50 * 1024 * 1024; // the server's limit; we stop a lot earlier by compressing

// Scale (width, height) down so the longest side is at most `max`; never up. Integers.
export function fitWithin(width, height, max = PHOTO_MAX_SIDE) {
  const w = Number(width);
  const h = Number(height);
  if (!(w > 0) || !(h > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

const slug = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// "photo-remplacement-onduleur-2026-12-01-1430.jpg"
export function photoFileName(title, date = new Date(), ext = 'jpg') {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  const name = slug(title);
  return `photo${name ? `-${name}` : ''}-${stamp}.${ext}`;
}

export const isImageFile = (file) => !!file && (/^image\//.test(file.type || '') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || ''));

// Browser only. Returns a JPEG File no larger than PHOTO_MAX_SIDE; falls back to the original
// file when the browser cannot decode it (HEIC on some desktops) so the upload still works.
export async function compressPhoto(file, { title, max = PHOTO_MAX_SIDE, quality = PHOTO_QUALITY } = {}) {
  const name = photoFileName(title);
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { file, compressed: false, name: file.name || name };
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return { file, compressed: false, name: file.name || name };
    return { file: new File([blob], name, { type: 'image/jpeg' }), compressed: true, name };
  } finally {
    bitmap.close?.();
  }
}
