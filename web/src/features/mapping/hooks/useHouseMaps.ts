import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HouseMapItem, MapActivationView, mappingApi } from '../../../services/mappingApi';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import { activeMapIdOf, isActivationPending } from '../multiMap';

const PENDING_POLL_MS = 2000;
const IDLE_POLL_MS = 15000;

interface HouseMapsCacheEntry {
  maps: HouseMapItem[];
  activation: MapActivationView | null;
  cachedAt: number;
}
const houseMapsCache = new Map<number, HouseMapsCacheEntry>();

export interface HouseMaps {
  maps: HouseMapItem[];
  activation: MapActivationView | null;
  activeMapId: number | null;
  activeMap: HouseMapItem | null;
  loading: boolean;
  /** True once the first list request finished (success or failure). */
  loaded: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * House Map list + activation view. Polls the activation every 2 s while the Backend has a pending
 * request (and on robot.operation.ack), so the UI never declares a new Active Map on its own.
 */
export const useHouseMaps = (houseId: number | null, enabled = true): HouseMaps => {
  const cached = houseId ? houseMapsCache.get(houseId) : undefined;
  const [maps, setMaps] = useState<HouseMapItem[]>(() => cached?.maps || []);
  const [activation, setActivation] = useState<MapActivationView | null>(() => cached?.activation || null);
  const [loading, setLoading] = useState(!cached);
  const [loaded, setLoaded] = useState(Boolean(cached));
  const [error, setError] = useState<string | null>(null);
  const houseRef = useRef(houseId);
  houseRef.current = houseId;

  const refresh = useCallback(async () => {
    if (!houseId || !enabled) return;
    if (!houseMapsCache.has(houseId)) {
      setLoading(true);
    }
    try {
      const [list, view] = await Promise.all([
        mappingApi.listHouseMaps(houseId),
        mappingApi.getActivation(houseId).catch(() => null),
      ]);
      if (houseRef.current !== houseId) return;
      houseMapsCache.set(houseId, { maps: list, activation: view, cachedAt: Date.now() });
      setMaps(list);
      setActivation(view);
      setError(null);
    } catch (cause) {
      if (houseRef.current === houseId) setError(cause instanceof Error ? cause.message : 'Không tải được danh sách bản đồ.');
    } finally {
      if (houseRef.current === houseId) { setLoading(false); setLoaded(true); }
    }
  }, [houseId, enabled]);

  useEffect(() => {
    if (houseId && houseMapsCache.has(houseId)) {
      const c = houseMapsCache.get(houseId)!;
      setMaps(c.maps);
      setActivation(c.activation);
      setLoaded(true);
    } else {
      setMaps([]);
      setActivation(null);
      setLoaded(false);
    }
    setError(null);
    void refresh();
  }, [refresh, houseId]);

  const pending = isActivationPending(activation);
  const previousActiveId = useRef<number | null>(null);
  useEffect(() => {
    if (!houseId || !enabled) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      mappingApi.getActivation(houseId, controller.signal).then(view => {
        if (houseRef.current !== houseId) return;
        setActivation(view);
        // The Active Map changed (confirmed or rolled back): reload flags/badges of the list.
        if (view.activeMapId !== previousActiveId.current) void refresh();
      }).catch(() => {});
    }, pending ? PENDING_POLL_MS : IDLE_POLL_MS);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [houseId, enabled, pending, refresh]);
  useEffect(() => { previousActiveId.current = activation?.activeMapId ?? null; }, [activation?.activeMapId]);

  useEffect(() => {
    if (!houseId || !enabled) return;
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!detail || detail.houseId !== houseId) return;
      if (detail.eventType === 'robot.operation.ack' || detail.eventType?.startsWith('map.')) {
        mappingApi.getActivation(houseId).then(view => { if (houseRef.current === houseId) setActivation(view); }).catch(() => {});
      }
    };
    window.addEventListener(REALTIME_EVENT, onRealtime as EventListener);
    return () => window.removeEventListener(REALTIME_EVENT, onRealtime as EventListener);
  }, [houseId, enabled]);

  const activeMapId = activeMapIdOf(maps, activation);
  const activeMap = useMemo(() => maps.find(map => map.mapId === activeMapId) ?? null, [maps, activeMapId]);
  return { maps, activation, activeMapId, activeMap, loading, loaded, error, refresh };
};
