export type BackendOutageReason = 'offline' | 'server_unavailable' | 'network_error';

export interface BackendConnectivityState {
  unavailable: boolean;
  reason: BackendOutageReason | null;
  statusCode: number | null;
  updatedAt: number | null;
}

export const BACKEND_RECOVERED_EVENT = 'hsmibot:backend-recovered';

type ConnectivityListener = (state: BackendConnectivityState) => void;

const INITIAL_STATE: BackendConnectivityState = {
  unavailable: false,
  reason: null,
  statusCode: null,
  updatedAt: null,
};

let currentState: BackendConnectivityState = INITIAL_STATE;
const listeners = new Set<ConnectivityListener>();

function emitState(): void {
  listeners.forEach((listener) => {
    try {
      listener(currentState);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getBackendConnectivity(): BackendConnectivityState {
  return currentState;
}

export function subscribeBackendConnectivity(listener: ConnectivityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportBackendUnavailable(reason: BackendOutageReason, statusCode: number | null = null): void {
  const next: BackendConnectivityState = {
    unavailable: true,
    reason,
    statusCode,
    updatedAt: Date.now(),
  };
  const changed =
    currentState.unavailable !== next.unavailable ||
    currentState.reason !== next.reason ||
    currentState.statusCode !== next.statusCode;
  currentState = next;
  if (changed) emitState();
}

export function reportBackendReachable(): void {
  if (!currentState.unavailable) return;
  currentState = INITIAL_STATE;
  emitState();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BACKEND_RECOVERED_EVENT));
  }
}

export function resetBackendConnectivityForTest(): void {
  currentState = INITIAL_STATE;
  listeners.clear();
}

/**
 * Checks whether an HTTP response carries JSON rather than a proxy HTML error page.
 */
export function isJsonContentType(res: Pick<Response, 'headers'> | null | undefined): boolean {
  const contentType = res?.headers?.get?.('content-type') || '';
  return contentType.toLowerCase().includes('application/json');
}

/**
 * Distinguishes reverse-proxy / backend outages (502, 504, or non-JSON 503 HTML pages)
 * from valid domain-level JSON 503 responses (such as ROBOT_OPERATION_UNAVAILABLE).
 */
export function isGatewayOutageResponse(res: Pick<Response, 'status' | 'headers'> | null | undefined): boolean {
  if (!res) return false;
  if (res.status === 502 || res.status === 504) {
    return !isJsonContentType(res);
  }
  if (res.status === 503) {
    return !isJsonContentType(res);
  }
  return false;
}

/**
 * Maps fetch exceptions to connectivity outage reasons, ignoring user/component AbortError cancellations.
 */
export function classifyFetchException(err: unknown): BackendOutageReason | null {
  if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError') {
    return null;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  return 'network_error';
}

export function unavailableMessageForReason(reason: BackendOutageReason | null, vi = true): string {
  if (reason === 'offline') {
    return vi
      ? 'Thiết bị đang mất kết nối Internet. Vui lòng kiểm tra Wi-Fi hoặc mạng di động.'
      : 'You appear to be offline. Please check your internet connection.';
  }
  if (reason === 'network_error') {
    return vi
      ? 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng hoặc thử lại sau ít phút.'
      : 'Unable to reach the server. Please check your connection or try again shortly.';
  }
  return vi
    ? 'Máy chủ tạm thời không phản hồi (hệ thống có thể đang bảo trì hoặc khởi động lại). Vui lòng thử lại sau ít phút.'
    : 'The server is temporarily unavailable (it may be restarting or under maintenance). Please try again shortly.';
}

export function formatHttpFailureMessage(
  res: Pick<Response, 'status' | 'headers'>,
  serverJsonMessage: string | null | undefined,
  fallbackMessage: string,
  vi = true,
): string {
  if (serverJsonMessage && serverJsonMessage.trim()) {
    return serverJsonMessage.trim();
  }
  if (isGatewayOutageResponse(res)) {
    return unavailableMessageForReason('server_unavailable', vi);
  }
  if (res.status >= 500 && !isJsonContentType(res)) {
    return vi
      ? 'Máy chủ đang gặp sự cố tạm thời. Vui lòng thử lại sau.'
      : 'The server encountered a temporary error. Please try again.';
  }
  return fallbackMessage;
}

export function formatCatchErrorMessage(err: unknown, fallbackMessage: string, vi = true): string {
  if (err instanceof Error) {
    const msg = err.message.trim();
    const isRawNetworkError =
      err.name === 'TypeError' ||
      /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg);
    if (isRawNetworkError) {
      const reason = classifyFetchException(err) ?? 'network_error';
      return unavailableMessageForReason(reason, vi);
    }
    if (msg) return msg;
  }
  return fallbackMessage;
}
