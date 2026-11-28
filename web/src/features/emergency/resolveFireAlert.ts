import { alertApi, AlertResponse } from '../../services/alertApi';
import { missionApi } from '../../services/missionApi';
import { REALTIME_EVENT, RealtimeEvent } from '../../services/realtimeClient';
import { parseMissionEmergencyContext } from './emergencyState';

export type ResolveOutcome =
  | 'alert_resolved'
  | 'mission_running'
  | 'emergency_cleared'
  | 'timeout'
  | 'resolve_pending_realtime';

export interface ResolveFireResult {
  alert: AlertResponse;
  usedFallbackRead: boolean;
  outcome: ResolveOutcome;
}

const OPEN_FIRE_STATUSES = new Set(['OPEN', 'ACTIVE', 'ACKNOWLEDGED']);

/**
 * OWNER resolve: PUT /api/alerts/{id}/resolve when BE exposes it; otherwise mark read only (documented gap).
 * Never treat HTTP success alone as mission resumed — waits for STOMP/REST evidence.
 */
export async function resolveFireAlertAndAwaitRealtime(
  alertId: number,
  houseId: number,
  options: { timeoutMs?: number; missionIdHint?: number | null } = {},
): Promise<ResolveFireResult> {
  const timeoutMs = options.timeoutMs ?? 90_000;
  let alert: AlertResponse;
  let usedFallbackRead = false;
  try {
    alert = await alertApi.resolveAlert(alertId);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const missing = status === 404 || status === 405 || status === 501
      || (err instanceof Error && /resolve/i.test(err.message) && /404|405|501/i.test(err.message));
    if (!missing) throw err;
    alert = await alertApi.markAlertRead(alertId);
    usedFallbackRead = true;
  }

  if (alert.status === 'RESOLVED') {
    const outcome = await waitForEmergencyRealtime(houseId, {
      alertId,
      missionId: options.missionIdHint ?? undefined,
      timeoutMs,
      afterResolve: true,
    });
    return { alert, usedFallbackRead, outcome };
  }

  const outcome = await waitForEmergencyRealtime(houseId, {
    alertId,
    missionId: options.missionIdHint ?? undefined,
    timeoutMs,
    afterResolve: true,
  });
  return { alert, usedFallbackRead, outcome };
}

export async function waitForEmergencyRealtime(
  houseId: number,
  opts: {
    alertId?: number;
    missionId?: number;
    timeoutMs?: number;
    afterResolve?: boolean;
  },
): Promise<ResolveOutcome> {
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const missionId = opts.missionId;

  const probe = async (): Promise<ResolveOutcome | null> => {
    if (opts.alertId) {
      try {
        const fresh = await alertApi.getAlert(opts.alertId);
        if (fresh.status === 'RESOLVED') return 'alert_resolved';
      } catch { /* keep waiting */ }
    }
    if (missionId) {
      try {
        const [mission, exec] = await Promise.all([
          missionApi.get(missionId),
          missionApi.execution(missionId),
        ]);
        const parsed = parseMissionEmergencyContext(exec.context ?? null);
        if (mission.status === 'RUNNING' && !parsed.active) return 'mission_running';
        if (!parsed.active && mission.status !== 'PAUSED') return 'emergency_cleared';
      } catch { /* keep waiting */ }
    }
    return null;
  };

  const immediate = await probe();
  if (immediate) return immediate;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: ResolveOutcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener(REALTIME_EVENT, onRealtime);
      window.removeEventListener('hsmibot:alerts-updated', onRefresh);
      resolve(value);
    };

    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId) return;
      const type = detail.eventType || '';
      if (!type.startsWith('mission.') && !type.startsWith('alert.')) return;
      if (opts.missionId && detail.missionId && detail.missionId !== opts.missionId) return;
      void probe().then((hit) => { if (hit) finish(hit); });
    };

    const onRefresh = () => {
      void probe().then((hit) => { if (hit) finish(hit); });
    };

    const timer = window.setTimeout(() => finish(opts.afterResolve ? 'resolve_pending_realtime' : 'timeout'), timeoutMs);
    window.addEventListener(REALTIME_EVENT, onRealtime);
    window.addEventListener('hsmibot:alerts-updated', onRefresh);
  });
}

export function isFireAlertOpen(alert: AlertResponse): boolean {
  return OPEN_FIRE_STATUSES.has((alert.status || '').toUpperCase());
}