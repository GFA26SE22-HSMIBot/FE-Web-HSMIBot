import { Client, IMessage } from '@stomp/stompjs';
import { authApi } from './authApi';

let activeHouseClient: { houseId: number; client: Client; ready: boolean } | null = null;
const registeredTeleopSessions = new Set<string>();

/** Carries the Backend error code so the caller can tell a stale command from a lost control path. */
export class TeleopError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = 'TeleopError';
  }
}

/** POST /teleop only means the Backend queued the sample. It is not the Gateway ACK. */
export type TeleopQueued = {
  queued: boolean;
  robotId: number;
  sessionId: string;
  sequence: number;
  linearX: number;
  angularZ: number;
};

export type TeleopGatewayStatus = {
  sessionId: string;
  sequence: number;
  accepted: boolean;
  status: string;
  observedAt?: string;
};

export function isHouseRealtimeConnected(houseId: number | null): boolean {
  if (!houseId || !activeHouseClient || activeHouseClient.houseId !== houseId || !activeHouseClient.ready) {
    return false;
  }
  const client = activeHouseClient.client;
  if (!client.connected) return false;
  const ws = (client as unknown as { webSocket?: WebSocket; _webSocket?: WebSocket }).webSocket
    ?? (client as unknown as { _webSocket?: WebSocket })._webSocket;
  return !ws || ws.readyState === 1;
}

export async function sendTeleopCommand(
  houseId: number,
  command: { linearX: number; angularZ: number; robotId?: number; sessionId: string; sequence: number },
): Promise<TeleopQueued> {
  if (registeredTeleopSessions.has(command.sessionId) && isHouseRealtimeConnected(houseId) && activeHouseClient) {
    try {
      activeHouseClient.client.publish({
        destination: `/app/houses/${houseId}/teleop`,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(command),
      });
      return {
        queued: true,
        robotId: command.robotId ?? 0,
        sessionId: command.sessionId,
        sequence: command.sequence,
        linearX: command.linearX,
        angularZ: command.angularZ,
      };
    } catch {
      activeHouseClient.ready = false;
    }
  }
  const response = await authApi.authFetch(`/api/houses/${houseId}/teleop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new TeleopError(body.message || `Teleop unavailable (${response.status})`, response.status, body.code);
  }
  registeredTeleopSessions.add(command.sessionId);
  return body.data as TeleopQueued;
}

export async function getTeleopStatus(houseId: number, sessionId: string): Promise<TeleopGatewayStatus> {
  const response = await authApi.authFetch(`/api/houses/${houseId}/teleop/status?sessionId=${encodeURIComponent(sessionId)}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new TeleopError(body.message || `Teleop status unavailable (${response.status})`, response.status, body.code);
  }
  return body.data as TeleopGatewayStatus;
}

export interface RealtimeEvent {
  eventId: string;
  eventType: string;
  timestamp: string;
  houseId: number;
  missionId?: number | null;
  robotId?: number | null;
  data?: Record<string, unknown>;
}

/**
 * Robot events the Backend pushes at telemetry rate (about once per second). They already carry the
 * full robot status payload, so a consumer must read them from the event and never answer one with a
 * REST request. `robot.status.changed` is deliberately absent: it fires only on the first telemetry,
 * a navigation change or an offline transition, which is exactly when re-reading REST is useful.
 */
export const TELEMETRY_EVENTS = new Set([
  'robot.telemetry.updated',
  'robot.position.updated',
  'robot.environment.updated',
]);

export const REALTIME_EVENT = 'hsmibot:realtime';
export const REALTIME_RESYNC = 'hsmibot:realtime-resync';
export const REALTIME_STATE = 'hsmibot:realtime-state';

export function realtimeBrokerUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function createHouseRealtimeClient(
  houseId: number,
  onState: (connected: boolean) => void,
): Client {
  const client = new Client({
    brokerURL: realtimeBrokerUrl(),
    reconnectDelay: 3000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    beforeConnect: async () => {
      if (!authApi.getAccessToken() || authApi.isTokenExpiringSoon(30)) {
        try {
          await authApi.refresh();
        } catch {
          /* keep current token if refresh fails transiently */
        }
      }
      const token = authApi.getAccessToken();
      client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    },
    onConnect: () => {
      const entry = { houseId, client, ready: false };
      activeHouseClient = entry;
      onState(true);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: true } }));
      window.dispatchEvent(new CustomEvent(REALTIME_RESYNC, { detail: { houseId } }));
      for (const channel of ['robot', 'missions', 'alerts', 'members', 'recognition'] as const) {
        client.subscribe(`/topic/houses/${houseId}/${channel}`, (message: IMessage) => {
          entry.ready = true;
          try {
            const event = JSON.parse(message.body) as RealtimeEvent;
            window.dispatchEvent(new CustomEvent(REALTIME_EVENT, { detail: event }));
          } catch {
            /* ignore malformed broker payloads */
          }
        });
      }
      window.setTimeout(() => {
        if (activeHouseClient === entry && client.connected) {
          const ws = (client as unknown as { webSocket?: WebSocket; _webSocket?: WebSocket }).webSocket
            ?? (client as unknown as { _webSocket?: WebSocket })._webSocket;
          if (!ws || ws.readyState === 1) entry.ready = true;
        }
      }, 250);
    },
    onDisconnect: () => {
      if (activeHouseClient?.client === client) activeHouseClient = null;
      onState(false);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: false } }));
    },
    onWebSocketClose: () => {
      if (activeHouseClient?.client === client) activeHouseClient = null;
      onState(false);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: false } }));
    },
    onStompError: () => {
      if (activeHouseClient?.client === client) activeHouseClient = null;
      onState(false);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: false } }));
    },
  });
  client.activate();
  return client;
}
