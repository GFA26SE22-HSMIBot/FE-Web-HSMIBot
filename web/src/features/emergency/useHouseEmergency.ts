import { useCallback, useEffect, useState } from 'react';
import { missionApi } from '../../services/missionApi';
import { REALTIME_EVENT, REALTIME_RESYNC, RealtimeEvent } from '../../services/realtimeClient';
import {
  emergencyBlocksOperatorMotion,
  parseMissionEmergencyContext,
  ParsedMissionEmergency,
} from './emergencyState';

export interface HouseEmergencySnapshot {
  missionId: number;
  missionStatus: string;
  parsed: ParsedMissionEmergency;
}

export function useHouseEmergency(houseId: number | null): {
  snapshot: HouseEmergencySnapshot | null;
  loading: boolean;
  refresh: () => void;
  blocksOperatorMotion: boolean;
} {
  const [snapshot, setSnapshot] = useState<HouseEmergencySnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    if (!houseId) {
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        for (const status of ['PAUSED', 'RUNNING'] as const) {
          const page = await missionApi.list(houseId, { status, size: 8 });
          for (const mission of page.content) {
            const exec = await missionApi.execution(mission.id);
            const parsed = parseMissionEmergencyContext(exec.context ?? null);
            if (parsed.active) {
              if (!cancelled) {
                setSnapshot({
                  missionId: mission.id,
                  missionStatus: mission.status,
                  parsed,
                });
              }
              return;
            }
          }
        }
        if (!cancelled) setSnapshot(null);
      } catch {
        if (!cancelled) setSnapshot(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [houseId]);

  useEffect(() => {
    const cleanup = refresh();
    return cleanup;
  }, [refresh]);

  useEffect(() => {
    if (!houseId) return;
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId !== houseId) return;
      const type = detail.eventType || '';
      if (type.startsWith('mission.') || type.startsWith('alert.')) refresh();
    };
    const onResync = () => refresh();
    window.addEventListener(REALTIME_EVENT, onRealtime);
    window.addEventListener(REALTIME_RESYNC, onResync);
    return () => {
      window.removeEventListener(REALTIME_EVENT, onRealtime);
      window.removeEventListener(REALTIME_RESYNC, onResync);
    };
  }, [houseId, refresh]);

  return {
    snapshot,
    loading,
    refresh,
    blocksOperatorMotion: emergencyBlocksOperatorMotion(snapshot?.parsed),
  };
}