/** Browser-side gates for face registration. TEMP: validation disabled for recognition E2E. */

export const ENROLLMENT_SLOT_COUNT = 5;
<<<<<<< Updated upstream
export const MAX_ENROLLMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ENROLLMENT_EDGE = 720;
=======
export const MAX_ENROLLMENT_BYTES = 20 * 1024 * 1024;
export const MAX_ENROLLMENT_EDGE = 1080;
>>>>>>> Stashed changes

export function enrollmentSlotHints(vi: boolean): string[] {
  return vi
    ? [
        'Ảnh chính diện, nhìn thẳng, rõ nét',
        'Ảnh chính diện hoặc góc tự nhiên',
        'Ảnh chính diện hoặc góc tự nhiên',
        'Ảnh nghiêng trái hoặc nghiêng phải nhẹ (~30°)',
        'Ảnh nghiêng trái hoặc nghiêng phải nhẹ (~30°)',
      ]
    : [
        'Front-facing, looking straight, in focus',
        'Front-facing or a natural angle',
        'Front-facing or a natural angle',
        'A slight left or right turn (~30°)',
        'A slight left or right turn (~30°)',
      ];
}

/** TEMP: never block file pick — server/AI skip-validation handles acceptance. */
export function enrollmentFileError(_file: File, _vi: boolean): string | null {
  return null;
}

/** 1-based slot from a backend message such as "Ảnh 3: ...", or null. */
export function enrollmentSlotFromMessage(message: string): number | null {
  const match = /Ảnh\s+([1-5])\b/.exec(message);
  if (!match) return null;
  return Number(match[1]);
}

/** TEMP: best-effort resize; on any failure return the original file. */
export async function resizeEnrollmentImage(file: File): Promise<File> {
  try {
<<<<<<< Updated upstream
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > MAX_ENROLLMENT_EDGE ? MAX_ENROLLMENT_EDGE / longest : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Không thu nhỏ được ảnh.');
    context.drawImage(bitmap, 0, 0, width, height);
    // Always encode enrollment photos as JPEG with balanced quality for face AI models
    // to keep each photo ~50-80KB, ensuring 5 photos stay comfortably under 1MB total payload.
    const type = 'image/jpeg';
    let blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Không thu nhỏ được ảnh.'))), type, 0.82);
    });
    if (blob.size > 180 * 1024) {
      blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Không thu nhỏ được ảnh.'))), type, 0.72);
      });
    }
    if (blob.size > MAX_ENROLLMENT_BYTES) throw new Error('Ảnh sau khi thu nhỏ vẫn lớn hơn 5MB.');
    return new File([blob], 'slot.jpg', { type: 'image/jpeg' });
  } finally {
    bitmap.close();
=======
    const bitmap = await createImageBitmap(file);
    try {
      const longest = Math.max(bitmap.width, bitmap.height);
      const scale = longest > MAX_ENROLLMENT_EDGE ? MAX_ENROLLMENT_EDGE / longest : 1;
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return file;
      context.drawImage(bitmap, 0, 0, width, height);
      const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), type, 0.9);
      });
      if (!blob || blob.size <= 0) return file;
      const extension = type === 'image/png' ? 'png' : 'jpg';
      return new File([blob], `slot.${extension}`, { type });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
>>>>>>> Stashed changes
  }
}
