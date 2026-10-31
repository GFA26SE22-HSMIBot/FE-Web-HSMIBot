import { Client, IMessage } from '@stomp/stompjs';
import { authApi } from './authApi';

export interface RealtimeEvent {
  eventId: string;
  eventType: string;
  timestamp: string;
  houseId: number;
  missionId?: number | null;
  robotId?: number | null;
  data?: Record<string, unknown>;
}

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
    beforeConnect: () => {
      const token = authApi.getAccessToken();
      client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    },
    onConnect: () => {
      onState(true);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: true } }));
      window.dispatchEvent(new CustomEvent(REALTIME_RESYNC, { detail: { houseId } }));
      for (const channel of ['robot', 'missions', 'alerts'] as const) {
        client.subscribe(`/topic/houses/${houseId}/${channel}`, (message: IMessage) => {
          try {
            const event = JSON.parse(message.body) as RealtimeEvent;
            window.dispatchEvent(new CustomEvent(REALTIME_EVENT, { detail: event }));
          } catch {
            /* ignore malformed broker payloads */
          }
        });
      }
    },
    onWebSocketClose: () => {
      onState(false);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: false } }));
    },
    onStompError: () => {
      onState(false);
      window.dispatchEvent(new CustomEvent(REALTIME_STATE, { detail: { connected: false } }));
    },
  });
  client.activate();
  return client;
}
