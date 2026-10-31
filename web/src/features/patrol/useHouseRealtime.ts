import { useEffect, useState } from 'react';
import { Client } from '@stomp/stompjs';
import { authApi } from '../../services/authApi';
import { createHouseRealtimeClient } from '../../services/realtimeClient';

/** STOMP over WSS to Backend. REST remains the source of truth after reconnect. */
export function useHouseRealtime(houseId: number | null): { connected: boolean } {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!houseId || !authApi.getAccessToken()) {
      setConnected(false);
      return;
    }
    let client: Client | null = createHouseRealtimeClient(houseId, setConnected);
    return () => {
      client?.deactivate();
      client = null;
      setConnected(false);
    };
  }, [houseId]);

  return { connected };
}
