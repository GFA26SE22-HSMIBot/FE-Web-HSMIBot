import { UserProfile } from '../types';
import { configuredBackendOrigin } from '../lib/backendOrigin';
import {
  classifyFetchException,
  formatHttpFailureMessage,
  isGatewayOutageResponse,
  reportBackendReachable,
  reportBackendUnavailable,
  unavailableMessageForReason,
} from './backendConnectivity';
export { normalizeBackendOrigin } from '../lib/backendOrigin';

export interface BackendAccount {
  accountId: number;
  email: string;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'PENDING_VERIFICATION';
  systemRole?: 'USER' | 'ADMIN';
  emailVerified: boolean;
  emailVerifiedAt?: string | null;
  hasPassword?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phone?: string | null;
}

export interface LoginResponseData {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string | null;
  account: BackendAccount;
}

const ACCESS_TOKEN_KEY = 'hsmibot_access_token';
const USER_KEY = 'hsmibot_user';

let activeRefreshPromise: Promise<string> | null = null;
let activeLogoutPromise: Promise<void> | null = null;
let authGeneration = 0;
let accessTokenExpiresAtMs: number | null = null;
const DEFAULT_LOGOUT_TIMEOUT_MS = 4000;
const MAX_WAIT_LOGOUT_BEFORE_LOGIN_MS = 1500;

async function waitForPendingLogout(maxWaitMs = MAX_WAIT_LOGOUT_BEFORE_LOGIN_MS): Promise<void> {
  const pending = activeLogoutPromise;
  if (!pending) return;
  await Promise.race([
    pending.catch(() => undefined),
    new Promise<void>((resolve) => {
      setTimeout(resolve, maxWaitMs);
    }),
  ]);
}

export function getApiBaseUrl(): string {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    return '';
  }
  return configuredBackendOrigin(typeof import.meta !== 'undefined' ? import.meta.env : {});
}

export function resolveApiUrl(path: string | RequestInfo | URL): string | RequestInfo | URL {
  if (typeof path !== 'string') return path;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${cleanPath}`;
}

export const authApi = {
  getAuthGeneration(): number {
    return authGeneration;
  },

  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },

  setAccessToken(token: string, expiresInSeconds?: number | null): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
    accessTokenExpiresAtMs =
      typeof expiresInSeconds === 'number' && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
        ? Date.now() + expiresInSeconds * 1000
        : null;
  },

  clearSession(): void {
    authGeneration += 1;
    accessTokenExpiresAtMs = null;
    activeRefreshPromise = null;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('hsmibot_selected_house_id');
    localStorage.removeItem('hsmibot_houses_cache');
    try {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('hsmibot_robot_status_')) {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hsmibot:session-expired'));
    }
  },

  /**
   * Kiểm tra xem JWT access token hiện tại đã hết hạn hoặc sắp hết hạn trong vòng thresholdSeconds không.
   */
  isTokenExpiringSoon(thresholdSeconds = 45): boolean {
    const token = this.getAccessToken();
    if (!token) return true;
    if (accessTokenExpiresAtMs !== null) {
      return accessTokenExpiresAtMs - Date.now() <= thresholdSeconds * 1000;
    }
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return true;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded));
      if (!payload.exp) return false;
      const nowSeconds = Math.floor(Date.now() / 1000);
      return payload.exp - nowSeconds <= thresholdSeconds;
    } catch {
      return true;
    }
  },

  /**
   * Đăng ký tài khoản mới qua Backend HSMIBot
   * Method: POST /api/auth/register (Public)
   * Body: { email, password, fullName, phone }
   * Tạo tài khoản ở trạng thái PENDING_VERIFICATION và tự động gửi mã OTP xác minh qua email.
   */
  async register(data: RegisterRequest): Promise<BackendAccount> {
    let res: Response;
    try {
      res = await fetch(resolveApiUrl('/api/auth/register') as string, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'web',
        },
        credentials: 'include',
        body: JSON.stringify({
          email: data.email.trim().toLowerCase(),
          password: data.password,
          fullName: data.fullName.trim(),
          phone: data.phone && data.phone.trim() ? data.phone.trim() : null,
        }),
      });
    } catch (err) {
      const reason = classifyFetchException(err);
      if (reason) reportBackendUnavailable(reason);
      throw new Error(unavailableMessageForReason(reason));
    }

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      if (isGatewayOutageResponse(res)) {
        reportBackendUnavailable('server_unavailable', res.status);
      } else {
        reportBackendReachable();
      }
      const code = resJson?.code;
      let errorMsg = resJson?.message;
      if (res.status === 409 || code === 'DUPLICATE_EMAIL') {
        errorMsg = 'Email này đã tồn tại trong hệ thống.';
      } else {
        errorMsg = formatHttpFailureMessage(res, errorMsg, 'Đăng ký tài khoản không thành công. Vui lòng thử lại.');
      }
      throw new Error(errorMsg);
    }

    reportBackendReachable();
    return resJson.data as BackendAccount;
  },

  /**
   * Yêu cầu gửi hoặc gửi lại mã OTP xác minh email
   * Method: POST /api/auth/email/otp/request (Public)
   * Body: { email }
   */
  async requestOtp(email: string): Promise<string> {
    const res = await fetch(resolveApiUrl('/api/auth/email/otp/request') as string, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'web',
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      const errorMsg = resJson?.message || 'Không thể gửi mã xác minh. Vui lòng thử lại sau.';
      throw new Error(errorMsg);
    }

    return resJson?.data?.message || 'Yêu cầu gửi mã xác minh đã được tiếp nhận.';
  },

  /**
   * Xác minh mã OTP email 6 số
   * Method: POST /api/auth/email/verify (Public)
   * Body: { email, otp }
   */
  async verifyEmail(email: string, otp: string): Promise<string> {
    const res = await fetch(resolveApiUrl('/api/auth/email/verify') as string, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'web',
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      const code = resJson?.code;
      let errorMsg = resJson?.message;
      if (res.status === 400 || code === 'INVALID_OTP') {
        errorMsg = 'Mã OTP không đúng, đã hết hạn hoặc đã được sử dụng.';
      } else if (res.status === 429 || code === 'OTP_RATE_LIMITED') {
        errorMsg = 'Bạn đã nhập sai quá số lần quy định. Vui lòng thử lại sau.';
      } else if (!errorMsg) {
        errorMsg = 'Xác minh email không thành công.';
      }
      throw new Error(errorMsg);
    }

    return resJson?.data?.message || 'Xác minh email thành công. Vui lòng đăng nhập.';
  },

  /**
   * Đăng nhập bằng email và mật khẩu qua Backend HSMIBot
   * Method: POST /api/auth/login (Public)
   * Body: { email, password }
   * Chỉ cho phép đăng nhập nếu tài khoản đã ACTIVE (đã xác minh email).
   * Trả về Access Token (JWT 15 phút), Refresh Token (7 ngày - qua cookie HttpOnly trên Web).
   */
  async login(email: string, password: string): Promise<{ user: UserProfile; accessToken: string; account: BackendAccount }> {
    await waitForPendingLogout();
    let res: Response;
    try {
      res = await fetch(resolveApiUrl('/api/auth/login') as string, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'web',
        },
        credentials: 'include', // Gửi và nhận HttpOnly cookie refresh token
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
    } catch (err) {
      const reason = classifyFetchException(err);
      if (reason) reportBackendUnavailable(reason);
      throw new Error(unavailableMessageForReason(reason));
    }

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      if (isGatewayOutageResponse(res)) {
        reportBackendUnavailable('server_unavailable', res.status);
      } else {
        reportBackendReachable();
      }
      const code = resJson?.code;
      let errorMsg = resJson?.message;
      if (code === 'MEMBER_MOBILE_ONLY') {
        errorMsg = resJson?.message || 'Tài khoản thành viên chỉ được đăng nhập trên ứng dụng điện thoại.';
      } else if (code === 'ADMIN_WEB_ONLY') {
        errorMsg = resJson?.message || 'Tài khoản quản trị viên chỉ được đăng nhập trên web.';
      } else if (res.status === 401 || code === 'INVALID_CREDENTIALS') {
        errorMsg = 'Email hoặc mật khẩu không chính xác.';
      } else if (res.status === 403 || code === 'EMAIL_NOT_VERIFIED') {
        errorMsg = 'Tài khoản chưa được kích hoạt hoặc chưa xác minh email.';
      } else {
        errorMsg = formatHttpFailureMessage(res, errorMsg, 'Đăng nhập không thành công.');
      }
      throw new Error(errorMsg);
    }

    reportBackendReachable();

    const data: LoginResponseData = resJson.data;
    authGeneration += 1;
    activeRefreshPromise = null;
    if (data.accessToken) {
      this.setAccessToken(data.accessToken, data.expiresIn);
    }

    const user: UserProfile = {
      id: `usr_${data.account.accountId}`,
      name: data.account.fullName || data.account.email,
      email: data.account.email,
      avatar: (data.account.avatarUrl?.startsWith('/api/') ? String(resolveApiUrl(data.account.avatarUrl)) : data.account.avatarUrl) || '/avatars/robot-blue.jpg',
      systemRole: data.account.systemRole || 'USER',
      hasPassword: data.account.hasPassword,
      robotId: 'HSMI-BOT-9042-X',
      robotName: 'HSMIBot Alpha Sentry',
    };

    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { user, accessToken: data.accessToken, account: data.account };
  },

  /**
   * Đăng nhập bằng Google ID Token qua Backend HSMIBot
   * Method: POST /api/auth/google (Public)
   * Body: { idToken }
   */
  async loginWithGoogle(idToken: string): Promise<{ user: UserProfile; accessToken: string; account: BackendAccount }> {
    await waitForPendingLogout();
    let res: Response;
    try {
      res = await fetch(resolveApiUrl('/api/auth/google') as string, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'web',
        },
        credentials: 'include',
        body: JSON.stringify({
          idToken: idToken.trim(),
        }),
      });
    } catch (err) {
      const reason = classifyFetchException(err);
      if (reason) reportBackendUnavailable(reason);
      throw new Error(unavailableMessageForReason(reason));
    }

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      if (isGatewayOutageResponse(res)) {
        reportBackendUnavailable('server_unavailable', res.status);
      } else {
        reportBackendReachable();
      }
      const code = resJson?.code;
      let errorMsg = resJson?.message;
      if (code === 'MEMBER_MOBILE_ONLY') {
        errorMsg = resJson?.message || 'Tài khoản thành viên chỉ được đăng nhập trên ứng dụng điện thoại.';
      } else if (code === 'ADMIN_WEB_ONLY') {
        errorMsg = resJson?.message || 'Tài khoản quản trị viên chỉ được đăng nhập trên web.';
      } else if (res.status === 409 || code === 'GOOGLE_LINK_REQUIRED') {
        errorMsg = 'Email tài khoản Google này đã tồn tại trong hệ thống. Vui lòng đăng nhập bằng mật khẩu trước để liên kết Google.';
      } else if (res.status === 401 || code === 'INVALID_GOOGLE_TOKEN') {
        errorMsg = 'Google ID Token không hợp lệ hoặc đã hết hạn.';
      } else if (res.status === 403) {
        errorMsg = 'Tài khoản chưa được kích hoạt hoặc bị vô hiệu hóa.';
      } else {
        errorMsg = formatHttpFailureMessage(res, errorMsg, 'Đăng nhập bằng Google không thành công.');
      }
      throw new Error(errorMsg);
    }

    reportBackendReachable();

    const data: LoginResponseData = resJson.data;
    authGeneration += 1;
    activeRefreshPromise = null;
    if (data.accessToken) {
      this.setAccessToken(data.accessToken, data.expiresIn);
    }

    const user: UserProfile = {
      id: `usr_${data.account.accountId}`,
      name: data.account.fullName || data.account.email,
      email: data.account.email,
      avatar: (data.account.avatarUrl?.startsWith('/api/') ? String(resolveApiUrl(data.account.avatarUrl)) : data.account.avatarUrl) || '/avatars/robot-blue.jpg',
      systemRole: data.account.systemRole || 'USER',
      hasPassword: data.account.hasPassword,
      robotId: 'HSMI-BOT-9042-X',
      robotName: 'HSMIBot Alpha Sentry',
    };

    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { user, accessToken: data.accessToken, account: data.account };
  },

  /**
   * Cấp mới JWT và xoay vòng Refresh Token (Deduplicated & Serialized)
   * Tuân thủ quy chuẩn Backend: loại bỏ race condition khi nhiều request 401 đồng thời,
   * tránh bị Backend phạt thu hồi toàn bộ token family (TokenReuseException).
   */
  async refresh(): Promise<string> {
    if (activeRefreshPromise) {
      return activeRefreshPromise;
    }

    const refreshGen = authGeneration;
    let currentPromise: Promise<string> | null = null;

    currentPromise = (async () => {
      try {
        let res: Response;
        try {
          res = await fetch(resolveApiUrl('/api/auth/refresh') as string, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Client-Type': 'web',
            },
            credentials: 'include',
            body: JSON.stringify({}),
          });
        } catch (err) {
          // Do not clear session on transient network failure or server outage
          const reason = classifyFetchException(err);
          if (reason) reportBackendUnavailable(reason);
          throw new Error(unavailableMessageForReason(reason));
        }

        const resJson = await res.json().catch(() => null);

        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            reportBackendReachable();
            // Do not let an orphaned pre-login refresh wipe a newer login session
            if (refreshGen === authGeneration) {
              this.clearSession();
            }
            const errorMsg = resJson?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
            throw new Error(errorMsg);
          }
          if (isGatewayOutageResponse(res)) {
            reportBackendUnavailable('server_unavailable', res.status);
          }
          throw new Error(formatHttpFailureMessage(res, resJson?.message, 'Không thể kết nối tới máy chủ. Vui lòng thử lại.'));
        }

        reportBackendReachable();

        const data: LoginResponseData = resJson.data;
        if (refreshGen !== authGeneration) {
          return this.getAccessToken() || data?.accessToken || '';
        }

        if (data?.accessToken) {
          this.setAccessToken(data.accessToken, data.expiresIn);
        }

        if (data?.account) {
          const prevUserStr = localStorage.getItem(USER_KEY);
          let prevUser: Partial<UserProfile> = {};
          if (prevUserStr) {
            try { prevUser = JSON.parse(prevUserStr); } catch {}
          }
          const user: UserProfile = {
            id: `usr_${data.account.accountId}`,
            name: data.account.fullName || data.account.email,
            email: data.account.email,
            avatar: (data.account.avatarUrl?.startsWith('/api/') ? String(resolveApiUrl(data.account.avatarUrl)) : data.account.avatarUrl) || prevUser.avatar || '/avatars/robot-blue.jpg',
            systemRole: data.account.systemRole || prevUser.systemRole || 'USER',
            hasPassword: data.account.hasPassword,
            robotId: prevUser.robotId || 'HSMI-BOT-9042-X',
            robotName: prevUser.robotName || 'HSMIBot Alpha Sentry',
          };
          localStorage.setItem(USER_KEY, JSON.stringify(user));
        }

        return data.accessToken;
      } finally {
        if (activeRefreshPromise === currentPromise) {
          activeRefreshPromise = null;
        }
      }
    })();

    activeRefreshPromise = currentPromise;
    return currentPromise;
  },

  /**
   * Đăng xuất phiên làm việc hiện tại
   * Method: POST /api/auth/logout (Không cần Bearer, xác thực bằng cookie)
   * Web: xóa cookie hsmibot_refresh và thu hồi token family ở BE.
   */
  async logout(options?: { timeoutMs?: number }): Promise<void> {
    this.clearSession();
    if (activeLogoutPromise) {
      return activeLogoutPromise;
    }

    const timeoutMs = options?.timeoutMs ?? DEFAULT_LOGOUT_TIMEOUT_MS;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;

    activeLogoutPromise = (async () => {
      try {
        await fetch(resolveApiUrl('/api/auth/logout') as string, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Type': 'web',
          },
          credentials: 'include',
          keepalive: true,
          signal: controller?.signal,
          body: JSON.stringify({}),
        });
      } catch {
        // Ignore network or timeout errors during logout; local session is already cleared.
      } finally {
        if (timer !== null) clearTimeout(timer);
        activeLogoutPromise = null;
      }
    })();

    return activeLogoutPromise;
  },

  /**
   * Lấy thông tin tài khoản hiện tại từ Backend qua JWT
   * Method: GET /api/accounts/me (Yêu cầu Bearer JWT)
   */
  async getMe(): Promise<BackendAccount> {
    const res = await this.authFetch('/api/accounts/me', {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(formatHttpFailureMessage(res, resJson?.message, 'Không thể lấy thông tin tài khoản.'));
    }
    return resJson.data;
  },

  /**
   * Fetch helper tự động kèm Access Token và tự động refresh nếu token hết hạn (401)
   */
  async authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const resolvedInput = resolveApiUrl(input);
    const fetchGen = authGeneration;
    // 1. Proactive Refresh: nếu access token sắp hết hạn trong 30s hoặc đã hết hạn, tự động refresh trước
    if (this.getAccessToken() && this.isTokenExpiringSoon(30)) {
      try {
        await this.refresh();
      } catch (err) {
        // Nếu refresh trước thất bại (ví dụ chưa có cookie hoặc server tạm ngưng), để request chạy tự nhiên
      }
    }

    const executeFetch = async (url: RequestInfo | URL, reqInit?: RequestInit): Promise<Response> => {
      try {
        const res = await fetch(url, reqInit);
        if (isGatewayOutageResponse(res)) {
          reportBackendUnavailable('server_unavailable', res.status);
        } else if (res.status !== 401) {
          reportBackendReachable();
        }
        return res;
      } catch (err) {
        const reason = classifyFetchException(err);
        if (reason) reportBackendUnavailable(reason);
        throw err;
      }
    };

    const tokenBefore = this.getAccessToken();
    const headers = new Headers(init?.headers || {});
    if (tokenBefore) {
      headers.set('Authorization', `Bearer ${tokenBefore}`);
    }
    if (!headers.has('Content-Type') && !(init?.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    let response = await executeFetch(resolvedInput, {
      ...init,
      headers,
      credentials: 'include',
    });

    // 2. Reactive Refresh: nếu Backend vẫn trả về 401 UNAUTHORIZED, tự động thử refresh và retry 1 lần
    if (response.status === 401 && tokenBefore && fetchGen === authGeneration && this.getAccessToken()) {
      try {
        const tokenNow = this.getAccessToken();
        let activeToken = tokenNow;

        // Nếu token trong localStorage đã được một request song song khác refresh mới rồi, tái sử dụng luôn
        if (!activeToken || activeToken === tokenBefore) {
          activeToken = await this.refresh();
        }

        const retryHeaders = new Headers(init?.headers || {});
        if (activeToken) {
          retryHeaders.set('Authorization', `Bearer ${activeToken}`);
        }
        if (!retryHeaders.has('Content-Type') && !(init?.body instanceof FormData)) {
          retryHeaders.set('Content-Type', 'application/json');
        }

        response = await executeFetch(resolvedInput, {
          ...init,
          headers: retryHeaders,
          credentials: 'include',
        });
      } catch (refreshErr) {
        // Only treat missing token after clearSession() as session expiry; preserve session on 502/network outage.
        throw refreshErr;
      }
    }

    return response;
  },
};
