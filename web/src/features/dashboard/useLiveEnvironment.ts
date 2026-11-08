import { useEffect, useRef, useState } from 'react';
import { robotApi } from '../../services/robotApi';
import {
  REALTIME_EVENT, REALTIME_RESYNC, REALTIME_STATE, RealtimeEvent,
} from '../../services/realtimeClient';
import {
  applyEnvironment, applySnapshot, environmentFromStatus, initialLiveEnvironmentView, isEnvironmentEvent,
  LiveEnvironmentView, parseLiveEnvironment, recheckFreshness,
} from './liveEnvironment';

/** Freshness is re-checked on this cadence even when no event arrives. */
const CLOCK_MS = 1000;
/** Safety net only: realtime is the live path, and the Backend pushes about once per second. */
const SNAPSHOT_POLL_MS = 30_000;

type StatusApi = Pick<typeof robotApi, 'getRobotStatus'>;

/**
 * Live environment telemetry for one House robot.
 *
 * It reuses the single House STOMP client already created by the layout: this hook only listens to
 * the window events that client dispatches, so it adds no second subscription and never touches
 * MQTT. Mission and Workflow state are irrelevant here — readings keep flowing while a Mission runs.
 */
export function useLiveEnvironment(houseId: number | null, robotId: number | null, api: StatusApi = robotApi) {
  const scope = `${houseId}:${robotId}`;
  const [state, setState] = useState({ scope, view: initialLiveEnvironmentView() });
  const [now, setNow] = useState(Date.now);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    setState({ scope, view: initialLiveEnvironmentView() });
    if (!houseId || !robotId) { refresh.current = () => {}; return; }
    let stopped = false;
    let loading = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The fence lives outside React state so bursts of events order correctly without re-renders.
    let view: LiveEnvironmentView = { ...initialLiveEnvironmentView(), phase: 'loading' };
    const publish = (next: LiveEnvironmentView) => {
      view = next;
      if (!stopped) setState({ scope, view: next });
    };
    publish(view);

    const snapshot = async () => {
      if (stopped) return;
      // One request at a time. A resync that arrives while one is in flight queues exactly one
      // more read, instead of being dropped or starting a second racing request.
      if (loading) { again = true; return; }
      loading = true;
      again = false;
      if (timer) clearTimeout(timer);
      try {
        const status = await api.getRobotStatus(robotId);
        if (stopped) return;
        if (status?.robotId !== robotId) throw new Error('robot status identity mismatch');
        // Ordered, not forced: a response that lost the race to a newer STOMP event is dropped.
        const applied = applySnapshot(view, environmentFromStatus(status), status.source);
        if (applied.changed) publish(applied.view);
      } catch (error) {
        if (stopped) return;
        const message = error instanceof Error ? error.message : '';
        const phase = /\(401\)/.test(message) ? 'unauthorized' as const
          : /\(403\)/.test(message) ? 'forbidden' as const : 'error' as const;
        // Keep the last readings on a transient failure; the clock will age them into STALE.
        publish({ ...view, phase });
      } finally {
        loading = false;
        if (!stopped) {
          if (again) void snapshot();
          else timer = setTimeout(() => void snapshot(), SNAPSHOT_POLL_MS);
        }
      }
    };
    refresh.current = () => { void snapshot(); };

    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (!isEnvironmentEvent(detail, houseId, robotId)) return;
      const environment = parseLiveEnvironment(detail.data?.environment);
      const source = detail.data?.source === 'DATABASE' || detail.data?.source === 'MQTT'
        ? detail.data.source : null;
      const applied = applyEnvironment(view, environment, { source, eventAt: detail.timestamp });
      // Out-of-order and duplicate events change nothing, so they cause no re-render.
      if (applied.changed) publish(applied.view);
    };
    // A reconnect may have missed events while the socket was down: re-read the REST snapshot.
    const onResync = () => { void snapshot(); };
    const onConnection = (event: Event) => {
      const connected = Boolean((event as CustomEvent<{ connected: boolean }>).detail?.connected);
      if (connected !== view.connected) publish({ ...view, connected });
    };
    const onVisibility = () => {
      setNow(Date.now());
      if (document.visibilityState === 'visible') void snapshot();
    };

    const clock = setInterval(() => { if (document.visibilityState !== 'hidden') setNow(Date.now()); }, CLOCK_MS);
    window.addEventListener(REALTIME_EVENT, onRealtime);
    window.addEventListener(REALTIME_RESYNC, onResync);
    window.addEventListener(REALTIME_STATE, onConnection);
    document.addEventListener('visibilitychange', onVisibility);
    void snapshot();

    return () => {
      stopped = true;
      refresh.current = () => {};
      if (timer) clearTimeout(timer);
      clearInterval(clock);
      window.removeEventListener(REALTIME_EVENT, onRealtime);
      window.removeEventListener(REALTIME_RESYNC, onResync);
      window.removeEventListener(REALTIME_STATE, onConnection);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [scope, houseId, robotId, api]);

  // Never render one frame of the previous House/Robot while effects clean up.
  const current = state.scope === scope ? state.view : initialLiveEnvironmentView();
  return {
    view: { ...current, environment: recheckFreshness(current.environment, now) },
    now,
    refresh: () => refresh.current(),
  };
}
