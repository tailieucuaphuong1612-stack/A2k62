import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB upload validation ceiling
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60MB video upload ceiling

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];

export function generateSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP hoặc GIF.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Dung lượng ảnh tối đa là 10MB. Vui lòng chọn ảnh nhỏ hơn.';
  }
  return null;
}

export function validateVideoFile(file: File): string | null {
  if (!ALLOWED_VIDEO_TYPES.includes(file.type)) {
    return 'Chỉ hỗ trợ định dạng video MP4, WebM, MOV hoặc OGG.';
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return 'Dung lượng video tối đa là 60MB.';
  }
  return null;
}

export function compressImageToDataUrl(
  file: File,
  maxDimension = 1080,
  targetMaxChars = 110000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp hình ảnh không hợp lệ.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > targetMaxChars && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > targetMaxChars) {
          const scale = Math.sqrt(targetMaxChars / dataUrl.length) * 0.9;
          canvas.width = Math.max(240, Math.round(width * scale));
          canvas.height = Math.max(180, Math.round(height * scale));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImageAsset(
  file: File,
  folder: string,
  maxCharsFallback = 110000
): Promise<{ url: string; viaStorage: boolean }> {
  const validationErr = validateImageFile(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const safeName = `${generateSafeId('img')}.jpg`;
  const storageRef = ref(storage, `a2k62/${folder}/${safeName}`);

  try {
    // Attempt Firebase Storage upload with a 7s timeout so blocked/unconfigured storage buckets fall back cleanly
    const uploadPromise = uploadBytes(storageRef, file).then((snap) => getDownloadURL(snap.ref));
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('storage_timeout')), 7000)
    );
    const url = await Promise.race([uploadPromise, timeoutPromise]);
    return { url, viaStorage: true };
  } catch {
    const compressedUrl = await compressImageToDataUrl(file, 1024, maxCharsFallback);
    return { url: compressedUrl, viaStorage: false };
  }
}

export async function uploadVideoAsset(file: File): Promise<string> {
  const validationErr = validateVideoFile(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'mp4';
  const storageRef = ref(storage, `a2k62/videos/${generateSafeId('vid')}.${ext}`);
  try {
    const snap = await uploadBytes(storageRef, file);
    return await getDownloadURL(snap.ref);
  } catch {
    throw new Error(
      'Firebase Storage chưa được bật quyền tải video trên dự án này. Bạn có thể bật Storage Rules trên Firebase Console hoặc thêm video bằng đường dẫn YouTube.'
    );
  }
}

export function extractYoutubeId(input: string): string | null {
  const trimmed = input.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match && match[1]) return match[1];
  }
  return null;
}

export function getYoutubeEmbedUrl(urlOrId: string): string | null {
  const id = extractYoutubeId(urlOrId);
  return id ? `https://www.youtube.com/embed/${id}` : null;
}

export function getYoutubeThumb(urlOrId: string): string | null {
  const id = extractYoutubeId(urlOrId);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

export function formatViDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A2';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
