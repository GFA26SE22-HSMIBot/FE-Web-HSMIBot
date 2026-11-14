import type { RobotLocalization, RobotPose } from '../../services/robotApi';

/** Robot LocalizationGuard limits (σxy in metres, σyaw in radians). */
export const SIGMA_XY_LIMIT_M = 0.30;
export const SIGMA_YAW_LIMIT_RAD = 0.35;

export type LocalizationState = 'NO_SOURCE' | 'NO_DATA' | 'STALE' | 'READY' | 'UNVERIFIED';

export interface LocalizationSummary {
  state: LocalizationState;
  /** True only when the Robot itself reports READY on a live sample. Publishing a pose never sets it. */
  ready: boolean;
  label: string;
  covariance: { x: number; y: number; yaw: number } | null;
  covarianceOk: { x: boolean; y: boolean; yaw: boolean } | null;
}

const LABELS: Record<LocalizationState, string> = {
  NO_SOURCE: 'Robot chưa có nguồn trạng thái định vị',
  NO_DATA: 'Chưa có trạng thái định vị mới',
  STALE: 'Trạng thái định vị đã cũ',
  READY: 'Đã xác nhận định vị (READY)',
  UNVERIFIED: 'Chưa xác nhận định vị (UNVERIFIED)',
};

/** `undefined` = key absent (no source), `null` = source but no fresh status. */
export function summarizeLocalization(localization: RobotLocalization | null | undefined): LocalizationSummary {
  const make = (state: LocalizationState, loc?: RobotLocalization): LocalizationSummary => {
    const cov = loc?.covariance ?? null;
    return {
      state,
      ready: state === 'READY',
      label: LABELS[state],
      covariance: cov,
      covarianceOk: cov ? { x: cov.x <= SIGMA_XY_LIMIT_M, y: cov.y <= SIGMA_XY_LIMIT_M, yaw: cov.yaw <= SIGMA_YAW_LIMIT_RAD } : null,
    };
  };
  if (localization === undefined) return make('NO_SOURCE');
  if (localization === null) return make('NO_DATA');
  if (localization.live === false) return make('STALE', localization);
  return make(localization.status === 'READY' ? 'READY' : 'UNVERIFIED', localization);
}

/** AMCL is inside the Robot's confirmation limits on a live sample (it may still be unconfirmed). */
export function localizationConverged(summary: LocalizationSummary): boolean {
  const ok = summary.covarianceOk;
  return (summary.state === 'READY' || summary.state === 'UNVERIFIED') && !!ok && ok.x && ok.y && ok.yaw;
}

/** The Robot's current map pose to save as START, or null when there is no usable map-frame pose. */
export function poseForStart(pose: RobotPose | null | undefined): { x: number; y: number; yaw: number } | null {
  if (!pose || pose.frameId !== 'map') return null;
  const yaw = pose.yaw ?? pose.theta;
  if (![pose.x, pose.y, yaw].every(v => typeof v === 'number' && Number.isFinite(v))) return null;
  return { x: pose.x, y: pose.y, yaw: yaw as number };
}

export const START_POSE_LABELS: Record<string, string> = {
  CONFIGURED: 'Đã cấu hình',
  UNCONFIGURED: 'Chưa cấu hình',
  INVALID: 'Không hợp lệ',
};

export const AMCL_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Không hoạt động',
};
