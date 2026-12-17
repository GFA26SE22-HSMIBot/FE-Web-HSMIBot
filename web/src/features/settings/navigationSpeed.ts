export const LINEAR_MIN = 0.05;
export const LINEAR_MAX = 0.25;
export const ANGULAR_MIN = 0.10;
export const ANGULAR_MAX = 0.50;

export type NavigationSpeedField =
  | 'normalMaxLinear'
  | 'normalMaxAngular'
  | 'restrictedMaxLinear'
  | 'restrictedMaxAngular';

export type NavigationSpeedDraft = Record<NavigationSpeedField, string>;

export const DEFAULT_NAVIGATION_SPEED: NavigationSpeedDraft = {
  normalMaxLinear: '0.20',
  normalMaxAngular: '0.50',
  restrictedMaxLinear: '0.15',
  restrictedMaxAngular: '0.50',
};

const LINEAR_FIELDS: NavigationSpeedField[] = ['normalMaxLinear', 'restrictedMaxLinear'];

export function parseSpeed(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function navigationSpeedErrors(draft: NavigationSpeedDraft, vi: boolean): Partial<Record<NavigationSpeedField, string>> {
  const errors: Partial<Record<NavigationSpeedField, string>> = {};
  (Object.keys(draft) as NavigationSpeedField[]).forEach(field => {
    const parsed = parseSpeed(draft[field]);
    const linear = LINEAR_FIELDS.includes(field);
    const min = linear ? LINEAR_MIN : ANGULAR_MIN;
    const max = linear ? LINEAR_MAX : ANGULAR_MAX;
    const unit = linear ? 'm/s' : 'rad/s';
    if (parsed == null) {
      errors[field] = vi ? 'Nhập một số hợp lệ.' : 'Enter a valid number.';
    } else if (parsed < min || parsed > max) {
      errors[field] = vi
        ? `Giá trị phải từ ${min.toFixed(2)} đến ${max.toFixed(2)} ${unit}.`
        : `Value must be from ${min.toFixed(2)} to ${max.toFixed(2)} ${unit}.`;
    }
  });
  const normalLinear = parseSpeed(draft.normalMaxLinear);
  const restrictedLinear = parseSpeed(draft.restrictedMaxLinear);
  if (normalLinear != null && restrictedLinear != null && restrictedLinear > normalLinear && !errors.restrictedMaxLinear) {
    errors.restrictedMaxLinear = vi
      ? 'Tốc độ di chuyển khu vực giới hạn không được cao hơn khu vực thường.'
      : 'Speed-limited area travel speed cannot exceed the unrestricted area.';
  }
  const normalAngular = parseSpeed(draft.normalMaxAngular);
  const restrictedAngular = parseSpeed(draft.restrictedMaxAngular);
  if (normalAngular != null && restrictedAngular != null && restrictedAngular > normalAngular && !errors.restrictedMaxAngular) {
    errors.restrictedMaxAngular = vi
      ? 'Tốc độ xoay khu vực giới hạn không được cao hơn khu vực thường.'
      : 'Speed-limited area turning speed cannot exceed the unrestricted area.';
  }
  return errors;
}

export function draftFromConfig(value: {
  normalMaxLinear: number;
  normalMaxAngular: number;
  restrictedMaxLinear: number;
  restrictedMaxAngular: number;
}): NavigationSpeedDraft {
  return {
    normalMaxLinear: value.normalMaxLinear.toFixed(2),
    normalMaxAngular: value.normalMaxAngular.toFixed(2),
    restrictedMaxLinear: value.restrictedMaxLinear.toFixed(2),
    restrictedMaxAngular: value.restrictedMaxAngular.toFixed(2),
  };
}
