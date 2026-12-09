import { authApi, BackendAccount, resolveApiUrl } from './authApi';
import { formatCatchErrorMessage, formatHttpFailureMessage } from './backendConnectivity';

export function resolveWebAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith('/api/')) {
    return String(resolveApiUrl(avatarUrl));
  }
  return avatarUrl;
}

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
    try {
      const res = await authApi.authFetch('/api/accounts/me', {
        method: 'GET',
      });

      const resJson = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          formatHttpFailureMessage(res, resJson?.message, 'Không thể lấy thông tin tài khoản.'),
        );
      }

      return resJson.data as BackendAccount;
    } catch (err) {
      throw new Error(formatCatchErrorMessage(err, 'Không thể lấy thông tin tài khoản.'));
    }
  },

  /**
   * Cập nhật thông tin profile của tài khoản hiện tại
   * Method: PUT /api/accounts/me (Yêu cầu Bearer JWT)
   * Body: { fullName, phone, avatarUrl }
   * phone/avatarUrl bỏ qua hoặc null sẽ bị xóa trên BE.
   * Không cho sửa email, status, password, role.
   */
  async updateProfile(data: UpdateProfileRequest): Promise<BackendAccount> {
    try {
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
        throw new Error(formatHttpFailureMessage(res, errorMsg, 'Cập nhật hồ sơ không thành công.'));
      }

      return resJson.data as BackendAccount;
    } catch (err) {
      throw new Error(formatCatchErrorMessage(err, 'Cập nhật hồ sơ không thành công.'));
    }
  },

  /**
   * Tải ảnh đại diện từ máy tính lên Backend (JPG/PNG, tối đa 5 MB)
   * Method: POST /api/accounts/me/avatar (multipart/form-data)
   */
  async uploadAvatar(file: File): Promise<BackendAccount> {
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await authApi.authFetch('/api/accounts/me/avatar', {
        method: 'POST',
        body: formData,
      });

      const resJson = await res.json().catch(() => null);
      if (!res.ok) {
        let errorMsg = resJson?.message;
        if (res.status === 413 || resJson?.code === 'FILE_TOO_LARGE') {
          errorMsg = 'Ảnh đại diện quá lớn. Vui lòng chọn ảnh tối đa 5 MB.';
        } else if (res.status === 415 || resJson?.code === 'UNSUPPORTED_IMAGE_TYPE') {
          errorMsg = 'Chỉ hỗ trợ ảnh định dạng JPG hoặc PNG.';
        }
        throw new Error(formatHttpFailureMessage(res, errorMsg, 'Không thể tải ảnh đại diện lên.'));
      }

      return resJson.data as BackendAccount;
    } catch (err) {
      throw new Error(formatCatchErrorMessage(err, 'Không thể tải ảnh đại diện lên.'));
    }
  },

  /**
   * Đổi mật khẩu tài khoản hiện tại
   * Method: PUT /api/accounts/me/password (Yêu cầu Bearer JWT)
   * Body: { currentPassword, newPassword }
   * Thu hồi toàn bộ refresh session, xóa cookie và yêu cầu login lại.
   */
  async changePassword(data: ChangePasswordRequest): Promise<string> {
    try {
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
        throw new Error(formatHttpFailureMessage(res, errorMsg, 'Đổi mật khẩu không thành công.'));
      }

      // Backend đã xóa cookie HttpOnly refresh token và thu hồi token family
      return resJson?.data?.message || 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.';
    } catch (err) {
      throw new Error(formatCatchErrorMessage(err, 'Đổi mật khẩu không thành công.'));
    }
  },

  /**
   * Liên kết Google ID với tài khoản hiện tại
   * Method: POST /api/accounts/me/identities/google (Yêu cầu Bearer JWT)
   * Body: { idToken, currentPassword }
   */
  async linkGoogle(data: LinkGoogleRequest): Promise<string> {
    try {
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
        if (code === 'GOOGLE_EMAIL_MISMATCH' || code === 'GOOGLE_MISMATCH') {
          errorMsg = 'Email của tài khoản Google phải trùng với email tài khoản hiện tại.';
        } else if (code === 'GOOGLE_IDENTITY_ALREADY_LINKED' || code === 'ALREADY_LINKED') {
          errorMsg = 'Tài khoản hoặc danh tính Google này đã được liên kết với một tài khoản khác.';
        } else if (code === 'PASSWORD_NOT_SET' || code === 'NO_PASSWORD') {
          errorMsg = 'Tài khoản chưa có mật khẩu (đăng nhập bằng Google).';
        } else if (code === 'INVALID_CREDENTIALS') {
          errorMsg = 'Mật khẩu hiện tại không chính xác.';
        } else if (code === 'REAUTH_RATE_LIMITED') {
          errorMsg = 'Bạn đã thử liên kết quá nhiều lần. Vui lòng thử lại sau.';
        }
        throw new Error(formatHttpFailureMessage(res, errorMsg, 'Liên kết Google không thành công.'));
      }

      return resJson?.data?.message || 'Đã liên kết tài khoản Google thành công.';
    } catch (err) {
      throw new Error(formatCatchErrorMessage(err, 'Liên kết Google không thành công.'));
    }
  },
};
