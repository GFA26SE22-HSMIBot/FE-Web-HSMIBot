/** Browser-side helpers for face registration. Soft client gates; server store-first is source of truth. */

export const ENROLLMENT_SLOT_COUNT = 5;
/** A visitor (guest) is registered from three photos: front, left yaw, right yaw. */
export const VISITOR_PHOTO_COUNT = 3;

export function visitorSlotHints(vi: boolean): string[] {
  return vi
    ? [
        'Ảnh chính diện, nhìn thẳng, rõ nét',
        'Xoay mặt nhẹ về VAI TRÁI của bạn (~20–40°, vẫn thấy 2 mắt)',
        'Xoay mặt nhẹ về VAI PHẢI của bạn (~20–40°, vẫn thấy 2 mắt)',
      ]
    : [
        'Front-facing, looking straight, in focus',
        'Turn your head slightly toward YOUR left shoulder (~20–40°, both eyes visible)',
        'Turn your head slightly toward YOUR right shoulder (~20–40°, both eyes visible)',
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
        'Xoay mặt nhẹ về VAI TRÁI của bạn (~20–40°, vẫn thấy 2 mắt)',
        'Xoay mặt nhẹ về VAI PHẢI của bạn (~20–40°, vẫn thấy 2 mắt)',
      ]
    : [
        'Front-facing, looking straight, in focus',
        'Front-facing or a natural angle (not photo 1)',
        'Front-facing or a natural angle (not photo 1 or 2)',
        'Turn your head slightly toward YOUR left shoulder (~20–40°, both eyes visible)',
        'Turn your head slightly toward YOUR right shoulder (~20–40°, both eyes visible)',
      ];
}

/** Map backend enrollment rejection codes to a short FE tip (optional). */
export function enrollmentErrorTip(code: string | null | undefined, vi: boolean): string | null {
  switch ((code || '').toUpperCase()) {
    case 'FACE_ANGLE_TOO_SMALL':
      return vi
        ? 'Xoay mặt thêm một chút (~20–40°), vẫn nhìn gần về phía camera.'
        : 'Turn a bit more (~20–40°) while still facing near the camera.';
    case 'FACE_ANGLE_TOO_LARGE':
      return vi
        ? 'Đừng nghiêng ngang quá mạnh — chỉ cần nhẹ và vẫn thấy cả hai mắt.'
        : 'Avoid a full profile — keep a mild turn with both eyes visible.';
    case 'FACE_ANGLE_WRONG_SIDE':
    case 'FACE_ANGLE_MISSING':
      return vi
        ? 'Theo hướng VAI trái/phải của bạn (không phải trái/phải màn hình; selfie có thể đảo chiều).'
        : 'Use YOUR left/right shoulder (not screen left/right; selfie preview may mirror).';
    case 'FACE_NOT_FRONTAL':
      return vi ? 'Ảnh 1 phải nhìn thẳng vào camera.' : 'Photo 1 must look straight at the camera.';
    case 'FACE_TOO_DARK':
    case 'FACE_OVEREXPOSED':
    case 'FACE_BLURRY':
    case 'FACE_DET_SCORE_LOW':
      return vi ? 'Chụp lại với ánh sáng đều, khuôn mặt rõ nét.' : 'Retake with even lighting and a sharp face.';
    default:
      return null;
  }
}

/** Extract 1-based slot and optional machine code from a BE/AI enrollment error. */
export function enrollmentErrorMeta(message: string, code?: string | null): {
  slot: number | null;
  code: string | null;
  tip: string | null;
} {
  const slot = enrollmentSlotFromMessage(message);
  const resolved = (code || '').toUpperCase() || null;
  return { slot, code: resolved, tip: enrollmentErrorTip(resolved, /[àáảãạăâèéêìíòóôơùúưđ]/i.test(message)) };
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
