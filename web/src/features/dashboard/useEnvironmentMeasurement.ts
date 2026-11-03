import { useEffect, useRef, useState } from 'react';
import { REALTIME_EVENT, REALTIME_RESYNC, RealtimeEvent } from '../../services/realtimeClient';
import { initialMeasurementView, MeasurementSession, MeasurementView } from './environmentMeasurements';

const POLL_MS = 30_000;

export function useEnvironmentMeasurement(houseId: number | null, robotId: number | null) {
  const scope = `${houseId}:${robotId}`;
  const [state, setState] = useState({ scope, view: initialMeasurementView() });
  const [now, setNow] = useState(Date.now);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    setState({ scope, view: initialMeasurementView() });
    if (!houseId || !robotId) { refresh.current = () => {}; return; }
    let stopped = false;
    let failures = 0;
    let blocked = false;
    let polling = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const session = new MeasurementSession(houseId, robotId, view => setState({ scope, view }));
    const poll = async (manual = false) => {
      if (stopped || polling || document.visibilityState !== 'visible' || blocked && !manual) return;
      polling = true;
      if (timer) clearTimeout(timer);
      const phase = await session.refresh();
      polling = false;
      if (stopped) return;
      failures = phase === 'error' ? failures + 1 : 0;
      blocked = ['unauthorized', 'forbidden', 'incomplete'].includes(phase) || failures >= 3;
      if (!blocked) timer = setTimeout(() => void poll(), POLL_MS);
    };
    refresh.current = () => { failures = 0; void poll(true); };
    const visibility = () => {
      setNow(Date.now());
      if (timer) clearTimeout(timer);
      if (document.visibilityState === 'visible') void poll();
    };
    const realtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId === houseId && (!detail.robotId || detail.robotId === robotId) &&
          (event.type === REALTIME_RESYNC || detail.eventType === 'mission.step.completed' && detail.data?.action === 'READ_ENVIRONMENT'))
        void poll();
    };
    const clock = setInterval(() => { if (document.visibilityState === 'visible') setNow(Date.now()); }, 1000);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener(REALTIME_EVENT, realtime);
    window.addEventListener(REALTIME_RESYNC, realtime);
    void poll();
    return () => {
      stopped = true;
      session.close();
      refresh.current = () => {};
      if (timer) clearTimeout(timer);
      clearInterval(clock);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener(REALTIME_EVENT, realtime);
      window.removeEventListener(REALTIME_RESYNC, realtime);
    };
  }, [scope, houseId, robotId]);

  // Do not render even one frame of the previous House/Robot while effects clean up.
  const view: MeasurementView = state.scope === scope ? state.view : initialMeasurementView();
  return { view, now, refresh: () => refresh.current() };
}
