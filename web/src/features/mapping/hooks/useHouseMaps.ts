import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HouseMapItem, MapActivationView, mappingApi } from '../../../services/mappingApi';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import {
  getCachedHouseMaps,
  prefetchActiveMapOverlayData,
  setCachedHouseMaps,
} from '../../../services/houseDataCaches';
import { activeMapIdOf, isActivationPending } from '../multiMap';

const PENDING_POLL_MS = 2000;
const IDLE_POLL_MS = 15000;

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
  const cached = houseId ? getCachedHouseMaps(houseId) : undefined;
  const [maps, setMaps] = useState<HouseMapItem[]>(() => cached?.maps || []);
  const [activation, setActivation] = useState<MapActivationView | null>(() => cached?.activation || null);
  const [loading, setLoading] = useState(!cached);
  const [loaded, setLoaded] = useState(Boolean(cached));
  const [resolvedHouseId, setResolvedHouseId] = useState<number | null>(() => (cached ? houseId : null));
  const [error, setError] = useState<string | null>(null);
  const houseRef = useRef(houseId);
  houseRef.current = houseId;

  const refresh = useCallback(async () => {
    if (!houseId || !enabled) return;
    if (!getCachedHouseMaps(houseId)) {
      setLoading(true);
    }
    try {
      const [list, view] = await Promise.all([
        mappingApi.listHouseMaps(houseId),
        mappingApi.getActivation(houseId).catch(() => null),
      ]);
      if (houseRef.current !== houseId) return;
      setCachedHouseMaps(houseId, { maps: list, activation: view, cachedAt: Date.now() });
      setMaps(list);
      setActivation(view);
      setResolvedHouseId(houseId);
      setError(null);
    } catch (cause) {
      if (houseRef.current === houseId) setError(cause instanceof Error ? cause.message : 'Không tải được danh sách bản đồ.');
    } finally {
      if (houseRef.current === houseId) { setResolvedHouseId(houseId); setLoading(false); setLoaded(true); }
    }
  }, [houseId, enabled]);

  useEffect(() => {
    const cachedEntry = houseId ? getCachedHouseMaps(houseId) : undefined;
    if (houseId && cachedEntry) {
      setMaps(cachedEntry.maps);
      setActivation(cachedEntry.activation);
      setResolvedHouseId(houseId);
      setLoading(false);
      setLoaded(true);
    } else {
      setMaps([]);
      setActivation(null);
      setResolvedHouseId(houseId ? null : null);
      setLoading(Boolean(houseId && enabled));
      setLoaded(false);
    }
    setError(null);
    void refresh();
  }, [refresh, houseId, enabled]);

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

  const isCurrentHouse = houseId === null || resolvedHouseId === houseId;
  const scopedMaps = isCurrentHouse ? maps : [];
  const scopedActivation = isCurrentHouse ? activation : null;
  const activeMapId = activeMapIdOf(scopedMaps, scopedActivation);
  const activeMap = useMemo(() => scopedMaps.find(map => map.mapId === activeMapId) ?? null, [scopedMaps, activeMapId]);

  useEffect(() => {
    if (!enabled || !houseId || !activeMapId) return;
    const timer = window.setTimeout(() => {
      void prefetchActiveMapOverlayData(houseId, activeMapId, activeMap?.imageSha256);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [enabled, houseId, activeMapId, activeMap?.imageSha256]);
  return {
    maps: scopedMaps,
    activation: scopedActivation,
    activeMapId,
    activeMap,
    loading: loading || !isCurrentHouse,
    loaded: loaded && isCurrentHouse,
    error,
    refresh,
  };
};
