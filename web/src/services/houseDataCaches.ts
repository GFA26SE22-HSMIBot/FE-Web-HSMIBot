import {
  houseApi,
  type HouseAccessPolicy,
  type HouseInvitationView,
  type MemberPermissionView,
  type MemberView,
  type SensorMetric,
  type SensorThresholdView,
} from './houseApi';
import {
  mappingApi,
  type HouseMapItem,
  type MapActivationView,
} from './mappingApi';
import { mapBlueprintApi } from './mapBlueprintApi';
import {
  missionApi,
  type MissionExecutionView,
  type MissionPage,
  type MissionView,
} from './missionApi';
import {
  alertApi,
  type AlertResponse,
} from './alertApi';
import {
  liveRecognitionApi,
  type FaceVisitorView,
} from './liveRecognitionApi';
import {
  robotApi,
  type RobotStatus,
  type RobotView,
} from './robotApi';
import {
  personDetectionApi,
  type PersonDetectionConfig,
} from './personDetectionApi';

export const SWR_FRESH_TTL_MS = 45_000;
export const ALERTS_CACHE_MAX_AGE_MS = 60_000;
const INCIDENTS_SEED_PAGE_SIZE = 12;

export interface FamilyMembersCacheEntry {
  members: MemberView[];
  invitations: HouseInvitationView[];
  cachedAt: number;
}

export interface FireSensorsCacheEntry {
  metrics: Record<string, SensorMetric>;
  thresholds: SensorThresholdView[];
  cachedAt: number;
}

export interface HouseMapsCacheEntry {
  maps: HouseMapItem[];
  activation: MapActivationView | null;
  cachedAt: number;
}

export interface MissionListFirstPageCacheEntry {
  data: MissionPage<MissionView>;
  fetchedAt: number;
}

export interface IncidentsSeedCacheEntry {
  content: AlertResponse[];
  totalElements: number;
  totalPages: number;
  fetchedAt: number;
}

export interface HouseVisitorsCacheEntry {
  visitors: FaceVisitorView[];
  cachedAt: number;
}

export interface HouseAccessPolicyCacheEntry {
  policy: HouseAccessPolicy;
  cachedAt: number;
}

export interface MemberPermissionsCacheEntry {
  items: MemberPermissionView[];
  cachedAt: number;
}

export interface HouseRobotsSettingsCacheEntry {
  robots: RobotView[];
  statuses: RobotStatus[];
  personConfig: PersonDetectionConfig | null;
  cachedAt: number;
}

const familyCache = new Map<number, FamilyMembersCacheEntry>();
const familyInFlight = new Map<string, Promise<void>>();

const fireCache = new Map<number, FireSensorsCacheEntry>();
const fireInFlight = new Map<number, Promise<void>>();

const mapsCache = new Map<number, HouseMapsCacheEntry>();
const mapsInFlight = new Map<number, Promise<void>>();
const mapOverlaysInFlight = new Map<string, Promise<void>>();

const missionFirstPageCache = new Map<string, MissionListFirstPageCacheEntry>();
const missionsInFlight = new Map<number, Promise<void>>();

const TERMINAL_MISSION_STATUSES = new Set<string>(['COMPLETED', 'FAILED', 'CANCELLED']);
const MISSION_EXECUTION_CACHE_MAX = 80;
const MISSION_EXECUTION_ACTIVE_TTL_MS = 5_000;
const MISSION_DETAIL_WARMUP_COUNT = 6;

export interface MissionExecutionCacheEntry {
  execution: MissionExecutionView;
  status: string;
  fetchedAt: number;
}

const missionExecutionCache = new Map<number, MissionExecutionCacheEntry>();
const missionExecutionInFlight = new Map<number, Promise<MissionExecutionView | null>>();

const incidentsSeedCache = new Map<number, IncidentsSeedCacheEntry>();
const incidentsInFlight = new Map<number, Promise<void>>();

const visitorsCache = new Map<number, HouseVisitorsCacheEntry>();
const visitorsInFlight = new Map<number, Promise<void>>();

const accessPolicyCache = new Map<number, HouseAccessPolicyCacheEntry>();
const accessPolicyInFlight = new Map<number, Promise<void>>();

const memberPermissionsCache = new Map<number, MemberPermissionsCacheEntry>();

const robotsSettingsCache = new Map<number, HouseRobotsSettingsCacheEntry>();
const robotsSettingsInFlight = new Map<number, Promise<void>>();

export function clearAllHouseDataCaches(): void {
  familyCache.clear();
  familyInFlight.clear();
  fireCache.clear();
  fireInFlight.clear();
  mapsCache.clear();
  mapsInFlight.clear();
  mapOverlaysInFlight.clear();
  missionFirstPageCache.clear();
  missionsInFlight.clear();
  missionExecutionCache.clear();
  missionExecutionInFlight.clear();
  incidentsSeedCache.clear();
  incidentsInFlight.clear();
  visitorsCache.clear();
  visitorsInFlight.clear();
  accessPolicyCache.clear();
  accessPolicyInFlight.clear();
  memberPermissionsCache.clear();
  robotsSettingsCache.clear();
  robotsSettingsInFlight.clear();
  mappingApi.clearCache();
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith('hsmibot_alerts_cache_')) {
          window.sessionStorage.removeItem(key);
        }
      }
    } catch {
      /* ignore storage errors */
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('hsmibot:session-expired', () => {
    clearAllHouseDataCaches();
  });
}

function isFresh(timestamp: number | undefined, ttlMs = SWR_FRESH_TTL_MS): boolean {
  return typeof timestamp === 'number' && Date.now() - timestamp < ttlMs;
}

// ---------------------------------------------------------------------------
// 1. Family Members SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedFamilyMembers(houseId: number): FamilyMembersCacheEntry | undefined {
  return familyCache.get(houseId);
}

export function setCachedFamilyMembers(houseId: number, entry: FamilyMembersCacheEntry): void {
  familyCache.set(houseId, entry);
}

export function invalidateCachedFamilyMembers(houseId?: number): void {
  if (typeof houseId === 'number') familyCache.delete(houseId);
  else familyCache.clear();
}

export async function prefetchFamilyMembersData(houseId: number, isOwner: boolean): Promise<void> {
  if (!houseId) return;
  const existing = familyCache.get(houseId);
  if (existing && isFresh(existing.cachedAt)) return;

  const flightKey = `${houseId}_${isOwner ? '1' : '0'}`;
  const inflight = familyInFlight.get(flightKey);
  if (inflight) return inflight;

  const task = Promise.all([
    houseApi.listHouseMembers(houseId, 'ACTIVE', 0, 100),
    isOwner
      ? houseApi.listHouseInvitations(houseId, 'PENDING', 0, 100).catch(() => ({ items: [] as HouseInvitationView[] }))
      : Promise.resolve({ items: [] as HouseInvitationView[] }),
  ])
    .then(([memberResult, invitationResult]) => {
      const activeMembers = (memberResult.items || []).filter((m) => m.status === 'ACTIVE');
      const pendingInvites = invitationResult.items || [];
      familyCache.set(houseId, {
        members: activeMembers,
        invitations: pendingInvites,
        cachedAt: Date.now(),
      });
    })
    .catch(() => undefined)
    .finally(() => {
      if (familyInFlight.get(flightKey) === task) {
        familyInFlight.delete(flightKey);
      }
    });

  familyInFlight.set(flightKey, task);
  return task;
}

// ---------------------------------------------------------------------------
// 2. Fire & Safety Sensors SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedFireSensors(houseId: number): FireSensorsCacheEntry | undefined {
  return fireCache.get(houseId);
}

export function setCachedFireSensors(houseId: number, entry: FireSensorsCacheEntry): void {
  fireCache.set(houseId, entry);
}

export function invalidateCachedFireSensors(houseId?: number): void {
  if (typeof houseId === 'number') fireCache.delete(houseId);
  else fireCache.clear();
}

export async function prefetchFireSensorsData(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = fireCache.get(houseId);
  if (existing && isFresh(existing.cachedAt)) return;

  const inflight = fireInFlight.get(houseId);
  if (inflight) return inflight;

  const task = Promise.all([
    houseApi.getSensorMetrics(houseId),
    houseApi.getSensorThresholds(houseId),
  ])
    .then(([metrics, thresholds]) => {
      fireCache.set(houseId, {
        metrics,
        thresholds,
        cachedAt: Date.now(),
      });
    })
    .catch(() => undefined)
    .finally(() => {
      if (fireInFlight.get(houseId) === task) {
        fireInFlight.delete(houseId);
      }
    });

  fireInFlight.set(houseId, task);
  return task;
}

// ---------------------------------------------------------------------------
// 3. House Maps + Active 2D Blueprint SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedHouseMaps(houseId: number): HouseMapsCacheEntry | undefined {
  return mapsCache.get(houseId);
}

export function setCachedHouseMaps(houseId: number, entry: HouseMapsCacheEntry): void {
  mapsCache.set(houseId, entry);
}

export async function prefetchActiveMapOverlayData(
  houseId: number,
  activeMapId: number | null | undefined,
  imageSha256?: string | null
): Promise<void> {
  if (!houseId || !activeMapId) return;
  const flightKey = `${houseId}_${activeMapId}`;
  const inflight = mapOverlaysInFlight.get(flightKey);
  if (inflight) return inflight;

  const task = Promise.all([
    mappingApi.getMapById ? mappingApi.getMapById(activeMapId).catch(() => undefined) : Promise.resolve(undefined),
    mappingApi.getMapImageBlobUrl
      ? mappingApi.getMapImageBlobUrl(activeMapId, imageSha256).catch(() => undefined)
      : Promise.resolve(undefined),
    mappingApi.getMapDependencies
      ? mappingApi.getMapDependencies(activeMapId).catch(() => undefined)
      : Promise.resolve(undefined),
    mappingApi.listZones(activeMapId).catch(() => undefined),
    mappingApi.listEndpoints(activeMapId).catch(() => undefined),
    mapBlueprintApi.getAppliedBlueprintCached(houseId, activeMapId).catch(() => undefined),
  ])
    .then(() => undefined)
    .finally(() => {
      if (mapOverlaysInFlight.get(flightKey) === task) {
        mapOverlaysInFlight.delete(flightKey);
      }
    });

  mapOverlaysInFlight.set(flightKey, task);
  return task;
}

export async function prefetchHouseMapsData(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = mapsCache.get(houseId);
  if (existing && isFresh(existing.cachedAt)) return;

  const inflight = mapsInFlight.get(houseId);
  if (inflight) return inflight;

  const task = Promise.all([
    mappingApi.listHouseMaps(houseId),
    mappingApi.getActivation(houseId).catch(() => null),
  ])
    .then(([maps, activation]) => {
      mapsCache.set(houseId, { maps, activation, cachedAt: Date.now() });
      const activeId = activation?.activeMapId ?? maps.find((m) => m.active)?.mapId ?? null;
      if (activeId) {
        const activeMap = maps.find((m) => m.mapId === activeId) ?? null;
        return prefetchActiveMapOverlayData(houseId, activeId, activeMap?.imageSha256);
      }
      return undefined;
    })
    .catch(() => undefined)
    .finally(() => {
      if (mapsInFlight.get(houseId) === task) {
        mapsInFlight.delete(houseId);
      }
    });

  mapsInFlight.set(houseId, task);
  return task;
}

// ---------------------------------------------------------------------------
// 4. Mission Coordination First-Page SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedMissionFirstPage(key: string): MissionListFirstPageCacheEntry | undefined {
  return missionFirstPageCache.get(key);
}

export function setCachedMissionFirstPage(key: string, entry: MissionListFirstPageCacheEntry): void {
  missionFirstPageCache.set(key, entry);
}

export function invalidateCachedMissionPages(houseId?: number): void {
  if (typeof houseId !== 'number') {
    missionFirstPageCache.clear();
    return;
  }
  const prefix = `${houseId}_`;
  for (const key of missionFirstPageCache.keys()) {
    if (key.startsWith(prefix)) missionFirstPageCache.delete(key);
  }
}

export function getCachedMissionExecution(missionId: number): MissionExecutionCacheEntry | undefined {
  const existing = missionExecutionCache.get(missionId);
  if (!existing) return undefined;
  missionExecutionCache.delete(missionId);
  missionExecutionCache.set(missionId, existing);
  return existing;
}

export function setCachedMissionExecution(
  missionId: number,
  execution: MissionExecutionView,
  status?: string
): void {
  if (!missionId) return;
  if (!missionExecutionCache.has(missionId) && missionExecutionCache.size >= MISSION_EXECUTION_CACHE_MAX) {
    const oldestKey = missionExecutionCache.keys().next().value;
    if (typeof oldestKey === 'number') {
      missionExecutionCache.delete(oldestKey);
    }
  } else if (missionExecutionCache.has(missionId)) {
    missionExecutionCache.delete(missionId);
  }
  missionExecutionCache.set(missionId, {
    execution,
    status: status ?? execution.status,
    fetchedAt: Date.now(),
  });
}

export function invalidateCachedMissionExecution(missionId?: number): void {
  if (typeof missionId === 'number') {
    missionExecutionCache.delete(missionId);
    return;
  }
  missionExecutionCache.clear();
}

export async function prefetchMissionExecution(
  missionId: number,
  missionStatus?: string
): Promise<MissionExecutionView | null> {
  if (!missionId || typeof missionApi.execution !== 'function') return null;

  const cached = getCachedMissionExecution(missionId);
  if (
    cached &&
    (TERMINAL_MISSION_STATUSES.has(cached.status) ||
      Date.now() - cached.fetchedAt < MISSION_EXECUTION_ACTIVE_TTL_MS)
  ) {
    return cached.execution;
  }

  const inflight = missionExecutionInFlight.get(missionId);
  if (inflight) return inflight;

  const task = missionApi
    .execution(missionId, undefined, false)
    .then((exec) => {
      if (exec) {
        setCachedMissionExecution(missionId, exec, missionStatus ?? exec.status);
      }
      return exec ?? null;
    })
    .catch(() => null)
    .finally(() => {
      if (missionExecutionInFlight.get(missionId) === task) {
        missionExecutionInFlight.delete(missionId);
      }
    });

  missionExecutionInFlight.set(missionId, task);
  return task;
}

export async function prefetchTopMissionExecutions(
  missions: MissionView[],
  limit = MISSION_DETAIL_WARMUP_COUNT
): Promise<void> {
  if (!Array.isArray(missions) || missions.length === 0 || limit <= 0) return;

  const prioritized: MissionView[] = [];
  const seen = new Set<number>();

  for (const m of missions) {
    if (m?.id && !TERMINAL_MISSION_STATUSES.has(m.status) && !seen.has(m.id)) {
      prioritized.push(m);
      seen.add(m.id);
      if (prioritized.length >= limit) break;
    }
  }
  if (prioritized.length < limit) {
    for (const m of missions) {
      if (m?.id && !seen.has(m.id)) {
        prioritized.push(m);
        seen.add(m.id);
        if (prioritized.length >= limit) break;
      }
    }
  }

  const batchSize = 2;
  for (let i = 0; i < prioritized.length; i += batchSize) {
    const batch = prioritized.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map((m) => prefetchMissionExecution(m.id, m.status))
    );
  }
}

export async function prefetchHouseMissionsData(houseId: number): Promise<void> {
  if (!houseId) return;
  const missionsKey = `${houseId}_missions_0_____`;
  const historyKey = `${houseId}_history_0_____`;
  const existing = missionFirstPageCache.get(missionsKey);
  if (existing && isFresh(existing.fetchedAt, 30_000)) {
    void prefetchTopMissionExecutions(existing.data.content || []);
    return;
  }

  const inflight = missionsInFlight.get(houseId);
  if (inflight) return inflight;

  const task = missionApi
    .list(houseId, { page: 0, size: 20 })
    .then((data) => {
      const entry = { data, fetchedAt: Date.now() };
      missionFirstPageCache.set(missionsKey, entry);
      missionFirstPageCache.set(historyKey, entry);
      void prefetchTopMissionExecutions(data.content || []);
    })
    .catch(() => undefined)
    .finally(() => {
      if (missionsInFlight.get(houseId) === task) {
        missionsInFlight.delete(houseId);
      }
    });

  missionsInFlight.set(houseId, task);
  return task;
}

// ---------------------------------------------------------------------------
// 5. Security Incidents Page-1 Seed + Thumbnail Prefetcher
// ---------------------------------------------------------------------------
export function getCachedIncidentsSeed(houseId: number): IncidentsSeedCacheEntry | undefined {
  return incidentsSeedCache.get(houseId);
}

/**
 * Reads previously fetched alerts for a house from memory first, then sessionStorage,
 * returning null if no snapshot exists or if it is older than `maxAgeMs` (60s default)
 * so Dashboard never flashes stale security state.
 */
export function readCachedAlertsForHouse(
  houseId: number | null | undefined,
  maxAgeMs = ALERTS_CACHE_MAX_AGE_MS
): AlertResponse[] | null {
  if (!houseId) return null;
  const mem = incidentsSeedCache.get(houseId);
  if (mem && isFresh(mem.fetchedAt, maxAgeMs)) return mem.content;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage?.getItem(`hsmibot_alerts_cache_${houseId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { content?: unknown; fetchedAt?: unknown };
    if (
      Array.isArray(parsed?.content) &&
      typeof parsed.fetchedAt === 'number' &&
      isFresh(parsed.fetchedAt, maxAgeMs)
    ) {
      return parsed.content as AlertResponse[];
    }
  } catch {
    /* ignore storage errors */
  }
  return null;
}

export function seedIncidentsFromAlertList(
  houseId: number,
  content: AlertResponse[],
  totalElements?: number,
  pageSize = INCIDENTS_SEED_PAGE_SIZE
): IncidentsSeedCacheEntry {
  const firstPage = content.slice(0, pageSize);
  const total = typeof totalElements === 'number' ? totalElements : content.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const entry: IncidentsSeedCacheEntry = {
    content: firstPage,
    totalElements: total,
    totalPages,
    fetchedAt: Date.now(),
  };
  incidentsSeedCache.set(houseId, entry);

  if (typeof window !== 'undefined') {
    try {
      const storageKey = `hsmibot_alerts_cache_${houseId}`;
      window.sessionStorage?.setItem(
        storageKey,
        JSON.stringify({
          content: firstPage,
          totalElements: total,
          totalPages,
          pageSize,
          fetchedAt: entry.fetchedAt,
        })
      );
    } catch {
      /* ignore quota/storage errors */
    }
  }

  const thumbPaths: string[] = [];
  for (const alert of firstPage.slice(0, 8)) {
    const imgEv = (alert.evidence || []).find((ev) => {
      if (ev.mediaType !== 'IMAGE') return false;
      const st = (ev.uploadStatus || '').toUpperCase();
      return st === 'AVAILABLE' || !st;
    });
    if (imgEv) {
      const p = imgEv.thumbnailUrl || (imgEv.mediaId ? `/api/media/${imgEv.mediaId}/thumbnail` : null);
      if (p) thumbPaths.push(p);
    }
  }
  if (thumbPaths.length > 0) {
    alertApi.prefetchMediaThumbnails(thumbPaths);
  }

  return entry;
}

export async function prefetchIncidentsData(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = incidentsSeedCache.get(houseId);
  if (existing && isFresh(existing.fetchedAt, 30_000)) return;

  const inflight = incidentsInFlight.get(houseId);
  if (inflight) return inflight;

  const task = alertApi
    .listAlerts({ houseId, page: 0, size: INCIDENTS_SEED_PAGE_SIZE, sort: 'createdAt,desc' })
    .then((res) => {
      if (res && Array.isArray(res.content)) {
        seedIncidentsFromAlertList(houseId, res.content, res.totalElements ?? res.content.length);
      }
    })
    .catch(() => undefined)
    .finally(() => {
      if (incidentsInFlight.get(houseId) === task) {
        incidentsInFlight.delete(houseId);
      }
    });

  incidentsInFlight.set(houseId, task);
  return task;
}

// ---------------------------------------------------------------------------
// 6. Family Visitors SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedHouseVisitors(houseId: number): HouseVisitorsCacheEntry | undefined {
  return visitorsCache.get(houseId);
}

export function setCachedHouseVisitors(houseId: number, entry: HouseVisitorsCacheEntry): void {
  visitorsCache.set(houseId, entry);
}

export function invalidateCachedHouseVisitors(houseId?: number): void {
  if (typeof houseId === 'number') visitorsCache.delete(houseId);
  else visitorsCache.clear();
}

export async function prefetchHouseVisitorsData(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = visitorsCache.get(houseId);
  if (existing && isFresh(existing.cachedAt)) return;

  const inflight = visitorsInFlight.get(houseId);
  if (inflight) return inflight;

  const task = liveRecognitionApi
    .listVisitors(houseId)
    .then((visitors) => {
      visitorsCache.set(houseId, { visitors, cachedAt: Date.now() });
    })
    .catch(() => undefined)
    .finally(() => {
      if (visitorsInFlight.get(houseId) === task) {
        visitorsInFlight.delete(houseId);
      }
    });

  visitorsInFlight.set(houseId, task);
  return task;
}

// ---------------------------------------------------------------------------
// 7. Family Access Policy SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedHouseAccessPolicy(houseId: number): HouseAccessPolicyCacheEntry | undefined {
  return accessPolicyCache.get(houseId);
}

export function setCachedHouseAccessPolicy(houseId: number, entry: HouseAccessPolicyCacheEntry): void {
  accessPolicyCache.set(houseId, entry);
}

export function invalidateCachedHouseAccessPolicy(houseId?: number): void {
  if (typeof houseId === 'number') accessPolicyCache.delete(houseId);
  else accessPolicyCache.clear();
}

export function getCachedMemberPermissions(houseId: number): MemberPermissionsCacheEntry | undefined {
  return memberPermissionsCache.get(houseId);
}

export function setCachedMemberPermissions(houseId: number, entry: MemberPermissionsCacheEntry): void {
  memberPermissionsCache.set(houseId, entry);
}

export function invalidateCachedMemberPermissions(houseId?: number): void {
  if (typeof houseId === 'number') memberPermissionsCache.delete(houseId);
  else memberPermissionsCache.clear();
}

export async function prefetchHouseAccessPolicyData(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = accessPolicyCache.get(houseId);
  if (existing && isFresh(existing.cachedAt)) return;

  const inflight = accessPolicyInFlight.get(houseId);
  if (inflight) return inflight;

  const task = houseApi
    .getAccessPolicy(houseId)
    .then((policy) => {
      accessPolicyCache.set(houseId, { policy, cachedAt: Date.now() });
    })
    .catch(() => undefined)
    .finally(() => {
      if (accessPolicyInFlight.get(houseId) === task) {
        accessPolicyInFlight.delete(houseId);
      }
    });

  accessPolicyInFlight.set(houseId, task);
  return task;
}

// ---------------------------------------------------------------------------
// 8. House Robots & Person Detection Settings SWR Store + Prefetcher
// ---------------------------------------------------------------------------
export function getCachedHouseRobotsSettings(houseId: number): HouseRobotsSettingsCacheEntry | undefined {
  return robotsSettingsCache.get(houseId);
}

export function setCachedHouseRobotsSettings(houseId: number, entry: HouseRobotsSettingsCacheEntry): void {
  robotsSettingsCache.set(houseId, entry);
}

export function invalidateCachedHouseRobotsSettings(houseId?: number): void {
  if (typeof houseId === 'number') robotsSettingsCache.delete(houseId);
  else robotsSettingsCache.clear();
}

export async function prefetchHouseRobotsSettingsData(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = robotsSettingsCache.get(houseId);
  if (existing && isFresh(existing.cachedAt, 30_000)) return;

  const inflight = robotsSettingsInFlight.get(houseId);
  if (inflight) return inflight;

  const task = Promise.all([
    robotApi.listHouseRobots(houseId).catch(() => [] as RobotView[]),
    robotApi.listHouseRobotStatus(houseId).catch(() => [] as RobotStatus[]),
    personDetectionApi.get(houseId).catch(() => null),
  ])
    .then(([robots, statuses, personConfig]) => {
      robotsSettingsCache.set(houseId, {
        robots,
        statuses,
        personConfig,
        cachedAt: Date.now(),
      });
    })
    .catch(() => undefined)
    .finally(() => {
      if (robotsSettingsInFlight.get(houseId) === task) {
        robotsSettingsInFlight.delete(houseId);
      }
    });

  robotsSettingsInFlight.set(houseId, task);
  return task;
}
