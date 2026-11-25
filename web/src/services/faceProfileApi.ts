import { authApi } from './authApi';

export type FaceStatus = 'PENDING' | 'ACTIVE' | 'INACTIVE';

export interface FaceImageView {
  imageId: number;
  faceProfileId: number;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface FaceProfileView {
  faceProfileId: number;
  houseMemberId: number;
  status: FaceStatus;
  requiresOwnerActivation: boolean;
  enrollmentStatus?: 'READY' | 'PENDING' | 'REJECTED' | 'SUPERSEDED';
  enrollmentErrorCode?: string | null;
  images: FaceImageView[];
}

export interface FaceDeleteAccepted {
  imageId: number;
  status: string;
}

export const faceProfileApi = {
  /**
   * Xem FaceProfile của thành viên trong nhà
   * Method: GET /api/houses/{houseId}/members/{memberId}/face-profile
   */
  async getFaceProfile(houseId: number, memberId: number): Promise<FaceProfileView> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile`,
      { method: 'GET' }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy thông tin hồ sơ khuôn mặt.');
    }
    return resJson.data as FaceProfileView;
  },

  /**
   * Tạo FaceProfile cho thành viên trong nhà
   * Method: POST /api/houses/{houseId}/members/{memberId}/face-profile
   */
  async createFaceProfile(houseId: number, memberId: number): Promise<FaceProfileView> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile`,
      { method: 'POST' }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tạo hồ sơ khuôn mặt.');
    }
    return resJson.data as FaceProfileView;
  },

  /**
   * Bật/tắt trạng thái FaceProfile (ACTIVE / INACTIVE)
   * Method: PUT /api/houses/{houseId}/members/{memberId}/face-profile/status
   */
  async setFaceProfileStatus(
    houseId: number,
    memberId: number,
    status: 'ACTIVE' | 'INACTIVE'
  ): Promise<FaceProfileView> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile/status`,
      {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể cập nhật trạng thái hồ sơ khuôn mặt.');
    }
    return resJson.data as FaceProfileView;
  },

  /**
   * Upload ảnh khuôn mặt (multipart/form-data)
   * Method: POST /api/houses/{houseId}/members/{memberId}/face-profile/images
   */
  /**
   * Đăng ký đúng 5 ảnh đã qua kiểm tra phía server. Ảnh cũ của profile bị thay.
   * Method: POST /api/houses/{houseId}/members/{memberId}/face-profile/enrollment
   */
  async enrollFaceImages(
    houseId: number,
    memberId: number,
    files: File[]
  ): Promise<FaceProfileView> {
    const formData = new FormData();
    files.forEach((file, index) => formData.append(`slot${index + 1}`, file));
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile/enrollment`,
      { method: 'POST', body: formData }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error(resJson?.message || 'Không thể đăng ký bộ ảnh khuôn mặt.') as Error & {
        code?: string | null;
      };
      err.code = typeof resJson?.code === 'string' ? resJson.code : null;
      throw err;
    }
    return resJson.data as FaceProfileView;
  },

  async uploadFaceImage(
    houseId: number,
    memberId: number,
    file: File
  ): Promise<FaceImageView> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile/images`,
      {
        method: 'POST',
        body: formData,
      }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải lên ảnh khuôn mặt.');
    }
    return resJson.data as FaceImageView;
  },

  /**
   * Tải ảnh khuôn mặt riêng tư (trả về Blob)
   * Method: GET /api/houses/{houseId}/members/{memberId}/face-profile/images/{imageId}
   */
  async downloadFaceImage(
    houseId: number,
    memberId: number,
    imageId: number
  ): Promise<Blob> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile/images/${imageId}`,
      { method: 'GET' }
    );
    if (!res.ok) {
      const resJson = await res.json().catch(() => null);
      throw new Error(resJson?.message || 'Không thể tải ảnh khuôn mặt.');
    }
    return res.blob();
  },

  /**
   * Xóa ảnh khuôn mặt
   * Method: DELETE /api/houses/{houseId}/members/{memberId}/face-profile/images/{imageId}
   */
  async deleteFaceImage(
    houseId: number,
    memberId: number,
    imageId: number
  ): Promise<FaceDeleteAccepted> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/members/${memberId}/face-profile/images/${imageId}`,
      { method: 'DELETE' }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể xóa ảnh khuôn mặt.');
    }
    return resJson.data as FaceDeleteAccepted;
  },
};
