/** Browser-side helpers for face registration. Soft client gates; server store-first is source of truth. */

export const ENROLLMENT_SLOT_COUNT = 5;
/** A visitor (guest) is registered from three photos: front, left yaw, right yaw. */
export const VISITOR_PHOTO_COUNT = 3;

export function visitorSlotHints(vi: boolean): string[] {
  return vi
    ? [
        'Ảnh chính diện, nhìn thẳng, rõ nét',
        'Quay mặt nhẹ sang TRÁI của người trong ảnh (~30°)',
        'Quay mặt nhẹ sang PHẢI của người trong ảnh (~30°)',
      ]
    : [
        'Front-facing, looking straight, in focus',
        "Head turned slightly to the subject's LEFT (~30°)",
        "Head turned slightly to the subject's RIGHT (~30°)",
      ];
}

/** @deprecated Prefer visitorSlotHints — kept for older copy that mentioned a single photo. */
export function visitorPhotoHint(vi: boolean): string {
  return visitorSlotHints(vi)[0];
}
export const MAX_ENROLLMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ENROLLMENT_EDGE = 720;

export function enrollmentSlotHints(vi: boolean): string[] {
  return vi
    ? [
        'Ảnh chính diện, nhìn thẳng, rõ nét',
        'Chính diện hoặc góc tự nhiên (khác ảnh 1)',
        'Chính diện hoặc góc tự nhiên (khác ảnh 1, 2)',
        'Quay mặt nhẹ sang TRÁI của người trong ảnh (~30°)',
        'Quay mặt nhẹ sang PHẢI của người trong ảnh (~30°)',
      ]
    : [
        'Front-facing, looking straight, in focus',
        'Front-facing or a natural angle (not photo 1)',
        'Front-facing or a natural angle (not photo 1 or 2)',
        "Head turned slightly to the subject's LEFT (~30°)",
        "Head turned slightly to the subject's RIGHT (~30°)",
      ];
}

/** Soft client gate — never block picks; BE store-first + AI best-effort accept the set. */
export function enrollmentFileError(_file: File, _vi: boolean): string | null {
  return null;
}

/** 1-based slot from a backend message such as "Ảnh 3: ...", or null. */
export function enrollmentSlotFromMessage(message: string): number | null {
  const match = /Ảnh\s+([1-5])\b/.exec(message);
  if (!match) return null;
  return Number(match[1]);
}

/** Best-effort resize/compress; on any failure return the original file. */
export async function resizeEnrollmentImage(file: File): Promise<File> {
  try {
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
      // JPEG keeps 5-slot multipart payloads under common nginx limits.
      const type = 'image/jpeg';
      let blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), type, 0.82);
      });
      if (!blob) return file;
      if (blob.size > 180 * 1024) {
        blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((result) => resolve(result), type, 0.72);
        });
      }
      if (!blob || blob.size <= 0 || blob.size > MAX_ENROLLMENT_BYTES) return file;
      return new File([blob], 'slot.jpg', { type: 'image/jpeg' });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}
