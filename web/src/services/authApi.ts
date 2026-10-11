import { UserProfile } from '../types';

export interface BackendAccount {
  accountId: number;
  email: string;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'PENDING_VERIFICATION';
  emailVerified: boolean;
  emailVerifiedAt?: string | null;
  hasPassword?: boolean;
  createdAt?: string;
  updatedAt?: string;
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

export const authApi = {
  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },

  setAccessToken(token: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
  },

  clearSession(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  /**
   * Đăng nhập bằng email và mật khẩu qua Backend HSMIBot
   */
  async login(email: string, password: string): Promise<{ user: UserProfile; accessToken: string; account: BackendAccount }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'web',
      },
      credentials: 'include', // Gửi và nhận HttpOnly cookie refresh token
      body: JSON.stringify({ email, password }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      const errorMsg = resJson?.message || (res.status === 401 ? 'Email hoặc mật khẩu không chính xác.' : 'Đăng nhập thất bại.');
      throw new Error(errorMsg);
    }

    const data: LoginResponseData = resJson.data;
    if (data.accessToken) {
      this.setAccessToken(data.accessToken);
    }

    const user: UserProfile = {
      id: `usr_${data.account.accountId}`,
      name: data.account.fullName || data.account.email,
      email: data.account.email,
      avatar: data.account.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      role: 'admin', // Web Dashboard là quyền Admin / Gia chủ
      robotId: 'HSMI-BOT-9042-X',
      robotName: 'HSMIBot Alpha Sentry',
    };

    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { user, accessToken: data.accessToken, account: data.account };
  },

  /**
   * Lấy thông tin tài khoản hiện tại từ Backend qua JWT
   */
  async getMe(): Promise<BackendAccount> {
    const token = this.getAccessToken();
    const res = await fetch('/api/accounts/me', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy thông tin tài khoản.');
    }
    return resJson.data;
  },

  /**
   * Đăng xuất phiên làm việc hiện tại
   */
  async logout(): Promise<void> {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'web',
        },
        credentials: 'include',
        body: JSON.stringify({}),
      });
    } catch (e) {
      // Bỏ qua lỗi network khi logout
    } finally {
      this.clearSession();
    }
  },
};
