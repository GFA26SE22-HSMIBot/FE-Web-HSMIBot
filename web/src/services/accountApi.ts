import { authApi, BackendAccount } from './authApi';

export interface UpdateProfileRequest {
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface LinkGoogleRequest {
  idToken: string;
  currentPassword: string;
}

export interface ApiResponseWrapper<T> {
  data: T;
  code?: string;
  message?: string;
}

export const accountApi = {
  /**
   * Lấy thông tin tài khoản hiện tại từ Backend
   * Method: GET /api/accounts/me (Yêu cầu Bearer JWT)
   * Không nhận accountId từ client, xác định từ sub của JWT.
   */
  async getProfile(): Promise<BackendAccount> {
    const res = await authApi.authFetch('/api/accounts/me', {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      const errorMsg = resJson?.message || 'Không thể lấy thông tin tài khoản.';
      throw new Error(errorMsg);
    }

    return resJson.data as BackendAccount;
  },

  /**
   * Cập nhật thông tin profile của tài khoản hiện tại
   * Method: PUT /api/accounts/me (Yêu cầu Bearer JWT)
   * Body: { fullName, phone, avatarUrl }
   * phone/avatarUrl bỏ qua hoặc null sẽ bị xóa trên BE.
   * Không cho sửa email, status, password, role.
   */
  async updateProfile(data: UpdateProfileRequest): Promise<BackendAccount> {
    const res = await authApi.authFetch('/api/accounts/me', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fullName: data.fullName.trim(),
        phone: data.phone && data.phone.trim() ? data.phone.trim() : null,
        avatarUrl: data.avatarUrl && data.avatarUrl.trim() ? data.avatarUrl.trim() : null,
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Cập nhật hồ sơ không thành công.');
    }

    return resJson.data as BackendAccount;
  },

  /**
   * Đổi mật khẩu tài khoản hiện tại
   * Method: PUT /api/accounts/me/password (Yêu cầu Bearer JWT)
   * Body: { currentPassword, newPassword }
   * Thu hồi toàn bộ refresh session, xóa cookie và yêu cầu login lại.
   */
  async changePassword(data: ChangePasswordRequest): Promise<string> {
    const res = await authApi.authFetch('/api/accounts/me/password', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      const code = resJson?.code;
      if (code === 'INVALID_CREDENTIALS' || res.status === 400 && code === 'CURRENT_PASSWORD_INVALID') {
        errorMsg = 'Mật khẩu hiện tại không chính xác.';
      } else if (code === 'NO_PASSWORD') {
        errorMsg = 'Tài khoản chưa có mật khẩu (đăng nhập bằng Google).';
      } else if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Đổi mật khẩu không thành công.');
    }

    // Backend đã xóa cookie HttpOnly refresh token và thu hồi token family
    return resJson?.data?.message || 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.';
  },

  /**
   * Liên kết Google ID với tài khoản hiện tại
   * Method: POST /api/accounts/me/identities/google (Yêu cầu Bearer JWT)
   * Body: { idToken, currentPassword }
   */
  async linkGoogle(data: LinkGoogleRequest): Promise<string> {
    const res = await authApi.authFetch('/api/accounts/me/identities/google', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        idToken: data.idToken.trim(),
        currentPassword: data.currentPassword,
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      const code = resJson?.code;
      if (code === 'GOOGLE_MISMATCH') {
        errorMsg = 'Email của tài khoản Google không trùng khớp với tài khoản hiện tại.';
      } else if (code === 'ALREADY_LINKED') {
        errorMsg = 'Tài khoản Google này đã được liên kết với một tài khoản khác.';
      } else if (code === 'INVALID_CREDENTIALS') {
        errorMsg = 'Mật khẩu hiện tại không chính xác.';
      } else if (code === 'REAUTH_RATE_LIMITED') {
        errorMsg = 'Bạn đã thử liên kết quá nhiều lần. Vui lòng thử lại sau.';
      }
      throw new Error(errorMsg || 'Liên kết Google không thành công.');
    }

    return resJson?.data?.message || 'Đã liên kết tài khoản Google thành công.';
  },
};
