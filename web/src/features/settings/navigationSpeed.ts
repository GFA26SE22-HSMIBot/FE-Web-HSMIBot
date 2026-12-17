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

export const NAVIGATION_SPEED_FIELDS: NavigationSpeedField[] = [
  'normalMaxLinear',
  'normalMaxAngular',
  'restrictedMaxLinear',
  'restrictedMaxAngular',
];

export const ACTIVE_MISSION_SPEED_LOCK_STATUSES = new Set([
  'RUNNING',
  'PAUSED',
  'CANCEL_REQUESTED',
  'RECONCILING',
]);

export function isMissionLockingSpeed(status?: string | null): boolean {
  return ACTIVE_MISSION_SPEED_LOCK_STATUSES.has(String(status || '').toUpperCase());
}

export interface NavigationSpeedChange {
  field: NavigationSpeedField;
  areaKey: 'normal' | 'restricted';
  metricKey: 'linear' | 'angular';
  areaLabel: string;
  metricLabel: string;
  unit: 'm/s' | 'rad/s';
  oldValue: number;
  newValue: number;
  delta: number;
  oldDisplay: string;
  newDisplay: string;
  deltaDisplay: string;
  direction: 'increase' | 'decrease';
}

export function hasNavigationSpeedChanges(
  saved: NavigationSpeedDraft,
  draft: NavigationSpeedDraft,
): boolean {
  for (const field of NAVIGATION_SPEED_FIELDS) {
    const savedVal = parseSpeed(saved[field]);
    const draftVal = parseSpeed(draft[field]);
    if (draftVal == null || savedVal == null) {
      if (draft[field].trim() !== saved[field].trim()) return true;
    } else if (Math.abs(draftVal - savedVal) >= 0.0005) {
      return true;
    }
  }
  return false;
}

export function navigationSpeedChanges(
  saved: NavigationSpeedDraft,
  draft: NavigationSpeedDraft,
  vi: boolean,
): NavigationSpeedChange[] {
  const changes: NavigationSpeedChange[] = [];
  for (const field of NAVIGATION_SPEED_FIELDS) {
    const savedVal = parseSpeed(saved[field]);
    const draftVal = parseSpeed(draft[field]);
    if (savedVal == null || draftVal == null || Math.abs(draftVal - savedVal) < 0.0005) {
      continue;
    }
    const areaKey = field.startsWith('normal') ? 'normal' : 'restricted';
    const metricKey = LINEAR_FIELDS.includes(field) ? 'linear' : 'angular';
    const unit: 'm/s' | 'rad/s' = metricKey === 'linear' ? 'm/s' : 'rad/s';
    const delta = Number((draftVal - savedVal).toFixed(2));
    const absText = Math.abs(delta).toFixed(2);
    const direction: 'increase' | 'decrease' = draftVal > savedVal ? 'increase' : 'decrease';
    const areaLabel = areaKey === 'normal'
      ? (vi ? 'Khu vực không giới hạn tốc độ' : 'Unrestricted areas')
      : (vi ? 'Khu vực giới hạn tốc độ' : 'Speed-limited areas');
    const metricLabel = metricKey === 'linear'
      ? (vi ? 'Tốc độ di chuyển' : 'Travel speed')
      : (vi ? 'Tốc độ xoay' : 'Turning speed');
    const deltaDisplay = direction === 'increase'
      ? (vi ? `Tăng ${absText} ${unit}` : `Increased by ${absText} ${unit}`)
      : (vi ? `Giảm ${absText} ${unit}` : `Decreased by ${absText} ${unit}`);

    changes.push({
      field,
      areaKey,
      metricKey,
      areaLabel,
      metricLabel,
      unit,
      oldValue: savedVal,
      newValue: draftVal,
      delta,
      oldDisplay: `${savedVal.toFixed(2)} ${unit}`,
      newDisplay: `${draftVal.toFixed(2)} ${unit}`,
      deltaDisplay,
      direction,
    });
  }
  return changes;
}

export function formatActiveMissionSpeedLockCopy(
  mission: { name?: string | null; status?: string | null } | null,
  vi: boolean,
): { title: string; description: string } {
  const missionName = mission?.name?.trim() || '';
  const status = String(mission?.status || '').toUpperCase();
  let title: string;
  if (missionName) {
    if (status === 'PAUSED') {
      title = vi
        ? `Robot đang tạm dừng nhiệm vụ "${missionName}"`
        : `Robot has a paused mission "${missionName}"`;
    } else if (status === 'CANCEL_REQUESTED') {
      title = vi
        ? `Robot đang dừng nhiệm vụ "${missionName}"`
        : `Robot is stopping mission "${missionName}"`;
    } else if (status === 'RECONCILING') {
      title = vi
        ? `Robot đang hoàn tất nhiệm vụ "${missionName}"`
        : `Robot is finishing mission "${missionName}"`;
    } else {
      title = vi
        ? `Robot đang thực hiện nhiệm vụ "${missionName}"`
        : `Robot is currently running mission "${missionName}"`;
    }
  } else {
    title = vi
      ? 'Robot đang thực hiện nhiệm vụ'
      : 'Robot is currently performing a mission';
  }

  const description = vi
    ? 'Để đảm bảo an toàn khi robot đang di chuyển, bạn chưa thể thay đổi tốc độ lúc này. Vui lòng đợi nhiệm vụ kết thúc rồi thử lại.'
    : 'To keep movement safe while the robot is active, speed changes are temporarily locked. Please wait until the mission finishes and try again.';

  return { title, description };
}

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
