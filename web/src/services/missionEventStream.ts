import type { MissionEventView, MissionView } from './missionApi';

export interface WorkflowEvent { id?: string; event?: string; data: string; }
export function missionEvent(event: MissionEventView): WorkflowEvent {
  return { id: `event-${event.id}`, event: event.eventType, data: JSON.stringify({ ...event, details: event.description }) };
}
export function missionStateEvent(mission: MissionView): WorkflowEvent {
  return { id: `mission-${mission.id}-${mission.status}`, event: 'MISSION_STATE_UPDATE', data: JSON.stringify({ missionId: mission.id, name: mission.name, status: mission.status, startedAt: mission.startedAt, completedAt: mission.completedAt, errorMessage: mission.errorMessage }) };
}
export function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(); return; }
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

export async function pollWorkflowEvents(options: {
  signal: AbortSignal; read: () => Promise<[MissionEventView[], MissionView[]]>;
  onEvent: (event: WorkflowEvent) => void; onOpen?: () => void;
  lastEventId?: string; intervalMs?: number;
}) {
  const { signal, read, onEvent } = options;
  const seen = new Set<string>(options.lastEventId ? [options.lastEventId] : []);
  let opened = false;
  while (!signal.aborted) {
    const [events, missions] = await read(); // failures reach the UI; never report a fictitious connection
    if (signal.aborted) return;
    if (!opened) { options.onOpen?.(); opened = true; }
    for (const event of [...events.slice().reverse().map(missionEvent), ...missions.map(missionStateEvent)]) {
      if (signal.aborted) return;
      if (!event.id || seen.has(event.id)) continue;
      seen.add(event.id);
      if (seen.size > 1000) seen.delete(seen.values().next().value!);
      onEvent(event);
    }
    await abortableDelay(options.intervalMs ?? 2000, signal);
  }
}
