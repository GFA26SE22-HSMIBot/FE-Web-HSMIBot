import { authApi } from './authApi';

export interface HouseView {
  houseId: number;
  houseName: string;
  address?: string | null;
  description?: string | null;
  status: string;
}

export type MemberRole = 'OWNER' | 'MEMBER';
export type MemberStatus = 'ACTIVE' | 'LEFT' | 'REMOVED';

export interface MemberView {
  houseMemberId: number;
  accountId?: number | null;
  displayName: string;
  role: MemberRole;
  status: MemberStatus;
  joinedAt?: string;
  endedAt?: string | null;
}

export interface HouseDetail {
  house: HouseView;
  membership: MemberView;
}

export interface PageView<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'REVOKED';

export interface HouseInvitationView {
  invitationId: number;
  houseId: number;
  houseName: string;
  invitedEmail: string;
  targetMemberId?: number | null;
  status: InvitationStatus;
  emailDeliveryStatus?: string;
  expiresAt: string;
  acceptedAt?: string | null;
  invitedByEmail?: string | null;
  inviterName?: string | null;
}

export interface HouseAccessPolicy {
  memberLiveViewEnabled: boolean;
  memberHistoryEnabled: boolean;
  memberMediaEnabled: boolean;
  revision: number;
}

export interface MemberPermissionView {
  houseMemberId: number;
  accountId?: number | null;
  displayName: string;
  email?: string | null;
  role: MemberRole;
  hasAccount: boolean;
  customized: boolean;
  liveViewEnabled: boolean;
  historyEnabled: boolean;
  mediaEnabled: boolean;
  teleopEnabled: boolean;
  missionRunEnabled: boolean;
  robotCommandEnabled: boolean;
  workflowManageEnabled: boolean;
  revision: number;
  updatedAt?: string | null;
}

export interface MemberPermissionUpdateRequest {
  liveViewEnabled: boolean;
  historyEnabled: boolean;
  mediaEnabled: boolean;
  teleopEnabled: boolean;
  missionRunEnabled: boolean;
  robotCommandEnabled: boolean;
  workflowManageEnabled: boolean;
  revision: number;
}

export interface CreateHouseRequest {
  houseName: string;
  address?: string | null;
  description?: string | null;
}

export interface UpdateHouseRequest {
  houseName: string;
  address?: string | null;
  description?: string | null;
}

export interface InviteMemberRequest {
  email: string;
  targetMemberId?: number | null;
}

export interface CreateHouseMemberRequest {
  displayName: string;
}

export interface AwayModeConfiguration {
  enabled: boolean;
  startTime: string | null;
  endTime: string | null;
  timezone: string;
  movementDetectionEnabled: boolean;
  intrusionDetectionEnabled: boolean;
  fireDetectionEnabled: boolean;
  notificationEnabled: boolean;
}

export interface AwayModeView {
  awayModeId: number;
  configuration: AwayModeConfiguration;
}

export interface UpdateAwayModeRequest {
  enabled: boolean;
  startTime?: string | null;
  endTime?: string | null;
  timezone: string;
  movementDetectionEnabled: boolean;
  intrusionDetectionEnabled: boolean;
  fireDetectionEnabled: boolean;
  notificationEnabled: boolean;
}

export interface SensorMetric {
  unit: string;
  sensorType: string;
  minimum: number;
  maximum: number;
}

export interface SensorThresholdWrite {
  hysteresis?: number | null;
  warningThreshold: number;
  criticalThreshold: number;
  unit: string;
  enabled: boolean;
}

export interface SensorThresholdView {
  thresholdId: number;
  metricType: string;
  configuration: SensorThresholdWrite;
}

export const houseApi = {
  /**
   * Lấy danh sách các ngôi nhà mà tài khoản hiện tại có membership ACTIVE
   * Method: GET /api/houses
   */
  async listMyHouses(page = 0, size = 50): Promise<PageView<HouseDetail>> {
    const res = await authApi.authFetch(`/api/houses?page=${page}&size=${size}`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách ngôi nhà.');
    }

    return resJson.data as PageView<HouseDetail>;
  },

  /**
   * Tạo ngôi nhà mới
   * Method: POST /api/houses
   * Trả về HouseDetail với role OWNER
   */
  async createHouse(data: CreateHouseRequest): Promise<HouseDetail> {
    const res = await authApi.authFetch('/api/houses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        houseName: data.houseName.trim(),
        address: data.address?.trim() || null,
        description: data.description?.trim() || null,
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Không thể tạo ngôi nhà mới.');
    }

    return resJson.data as HouseDetail;
  },

  /**
   * Lấy chi tiết ngôi nhà theo ID
   * Method: GET /api/houses/{houseId}
   */
  async getHouse(houseId: number): Promise<HouseDetail> {
    const res = await authApi.authFetch(`/api/houses/${houseId}`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy thông tin ngôi nhà.');
    }

    return resJson.data as HouseDetail;
  },

  /**
   * Lấy danh sách lời mời gửi tới email của tài khoản hiện tại
   * Method: GET /api/houses/invitations/me
   */
  async listMyInvitations(status = 'PENDING', page = 0, size = 20): Promise<PageView<HouseInvitationView>> {
    const query = status ? `?status=${status}&page=${page}&size=${size}` : `?page=${page}&size=${size}`;
    const res = await authApi.authFetch(`/api/houses/invitations/me${query}`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách lời mời.');
    }

    return resJson.data as PageView<HouseInvitationView>;
  },

  /**
   * Chấp nhận lời mời tham gia ngôi nhà
   * Method: POST /api/houses/invitations/{invitationId}/accept
   */
  async acceptInvitation(invitationId: number): Promise<{ invitation: HouseInvitationView; membership: MemberView }> {
    const res = await authApi.authFetch(`/api/houses/invitations/${invitationId}/accept`, {
      method: 'POST',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Chấp nhận lời mời không thành công.');
    }

    return resJson.data;
  },

  /**
   * Từ chối lời mời tham gia ngôi nhà
   * Method: POST /api/houses/invitations/{invitationId}/reject
   */
  async rejectInvitation(invitationId: number): Promise<HouseInvitationView> {
    const res = await authApi.authFetch(`/api/houses/invitations/${invitationId}/reject`, {
      method: 'POST',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Từ chối lời mời không thành công.');
    }

    return resJson.data as HouseInvitationView;
  },
  /**
   * Cập nhật thông tin ngôi nhà (Chỉ OWNER)
   * Method: PUT /api/houses/{houseId}
   */
  async updateHouse(houseId: number, data: UpdateHouseRequest): Promise<HouseView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        houseName: data.houseName.trim(),
        address: data.address?.trim() || null,
        description: data.description?.trim() || null,
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Không thể cập nhật thông tin ngôi nhà.');
    }

    return resJson.data as HouseView;
  },

  /**
   * Danh sách thành viên trong nhà
   * Method: GET /api/houses/{houseId}/members
   */
  async listHouseMembers(houseId: number, status?: MemberStatus, page = 0, size = 50): Promise<PageView<MemberView>> {
    const query = status ? `?status=${status}&page=${page}&size=${size}` : `?page=${page}&size=${size}`;
    const res = await authApi.authFetch(`/api/houses/${houseId}/members${query}`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách thành viên.');
    }

    return resJson.data as PageView<MemberView>;
  },

  /** Tạo hồ sơ người thân chưa có tài khoản trong nhà. */
  async createHouseMember(houseId: number, data: CreateHouseMemberRequest): Promise<MemberView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: data.displayName.trim() }),
    });

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      const fieldError = resJson?.fieldErrors ? Object.values(resJson.fieldErrors).join(', ') : '';
      throw new Error(fieldError || resJson?.message || 'Không thể thêm thành viên.');
    }

    return resJson.data as MemberView;
  },

  /**
   * Đổi tên hiển thị của thành viên trong nhà
   * Method: PUT /api/houses/{houseId}/members/{memberId}
   */
  async renameHouseMember(houseId: number, memberId: number, displayName: string): Promise<MemberView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/members/${memberId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ displayName: displayName.trim() }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể đổi tên thành viên.');
    }

    return resJson.data as MemberView;
  },

  /**
   * Loại thành viên khỏi nhà (Chỉ OWNER)
   * Method: DELETE /api/houses/{houseId}/members/{memberId}
   */
  async removeHouseMember(houseId: number, memberId: number): Promise<MemberView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/members/${memberId}`, {
      method: 'DELETE',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể loại thành viên.');
    }

    return resJson.data as MemberView;
  },

  /**
   * Tự rời khỏi nhà (Dành cho MEMBER)
   * Method: POST /api/houses/{houseId}/members/me/leave
   */
  async leaveHouse(houseId: number): Promise<MemberView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/members/me/leave`, {
      method: 'POST',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Rời nhà không thành công.');
    }

    return resJson.data as MemberView;
  },

  /**
   * Gửi lời mời tham gia nhà qua email (Chỉ OWNER)
   * Method: POST /api/houses/{houseId}/invitations
   */
  async inviteMember(houseId: number, data: InviteMemberRequest): Promise<HouseInvitationView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: data.email.trim().toLowerCase(),
        targetMemberId: data.targetMemberId || null,
      }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Không thể gửi lời mời.');
    }

    return resJson.data as HouseInvitationView;
  },

  /**
   * Danh sách lời mời do nhà phát đi (Chỉ OWNER)
   * Method: GET /api/houses/{houseId}/invitations
   */
  async listHouseInvitations(houseId: number, status?: InvitationStatus, page = 0, size = 50): Promise<PageView<HouseInvitationView>> {
    const query = status ? `?status=${status}&page=${page}&size=${size}` : `?page=${page}&size=${size}`;
    const res = await authApi.authFetch(`/api/houses/${houseId}/invitations${query}`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách lời mời của nhà.');
    }

    return resJson.data as PageView<HouseInvitationView>;
  },

  /**
   * Gửi lại email lời mời (Chỉ OWNER)
   * Method: POST /api/houses/{houseId}/invitations/{invitationId}/resend-email
   */
  async resendInvitationEmail(houseId: number, invitationId: number): Promise<HouseInvitationView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/invitations/${invitationId}/resend-email`, {
      method: 'POST',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể gửi lại email lời mời.');
    }

    return resJson.data as HouseInvitationView;
  },

  /**
   * Thu hồi lời mời vào nhà (Chỉ OWNER)
   * Method: POST /api/houses/{houseId}/invitations/{invitationId}/revoke
   */
  async revokeInvitation(houseId: number, invitationId: number): Promise<HouseInvitationView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/invitations/${invitationId}/revoke`, {
      method: 'POST',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể thu hồi lời mời.');
    }

    return resJson.data as HouseInvitationView;
  },

  /**
   * Lấy cấu hình AwayMode của ngôi nhà
   * Method: GET /api/houses/{houseId}/away-mode
   */
  async getAwayMode(houseId: number): Promise<AwayModeView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/away-mode`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy cấu hình Away Mode.');
    }

    return resJson.data as AwayModeView;
  },

  /**
   * Cập nhật cấu hình AwayMode của ngôi nhà (Chỉ OWNER)
   * Method: PUT /api/houses/{houseId}/away-mode
   */
  async updateAwayMode(houseId: number, data: UpdateAwayModeRequest): Promise<AwayModeView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/away-mode`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Không thể cập nhật cấu hình Away Mode.');
    }

    return resJson.data as AwayModeView;
  },

  /**
   * Danh mục cảm biến phần cứng của nhà
   * Method: GET /api/houses/{houseId}/sensor-metrics
   */
  async getSensorMetrics(houseId: number): Promise<Record<string, SensorMetric>> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/sensor-metrics`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy danh mục cảm biến.');
    }

    return (resJson.data || {}) as Record<string, SensorMetric>;
  },

  /**
   * Xem ngưỡng cảnh báo cảm biến của ngôi nhà
   * Method: GET /api/houses/{houseId}/sensor-thresholds
   */
  async getSensorThresholds(houseId: number): Promise<SensorThresholdView[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/sensor-thresholds`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy danh sách ngưỡng cảm biến.');
    }

    return (resJson.data || []) as SensorThresholdView[];
  },

  /**
   * Cập nhật ngưỡng cảm biến cho ngôi nhà (Chỉ OWNER)
   * Method: PUT /api/houses/{houseId}/sensor-thresholds/{metricType}
   */
  async updateSensorThreshold(houseId: number, metricType: string, data: SensorThresholdWrite): Promise<SensorThresholdView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/sensor-thresholds/${encodeURIComponent(metricType)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.fieldErrors && Object.keys(resJson.fieldErrors).length > 0) {
        errorMsg = Object.values(resJson.fieldErrors).join(', ');
      }
      throw new Error(errorMsg || 'Không thể cập nhật ngưỡng cảm biến.');
    }

    return resJson.data as SensorThresholdView;
  },

  /**
   * Xem chính sách phân quyền chung cho MEMBER trong House
   * Method: GET /api/houses/{houseId}/access-policy
   */
  async getAccessPolicy(houseId: number): Promise<HouseAccessPolicy> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/access-policy`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy chính sách phân quyền.');
    }

    return resJson.data as HouseAccessPolicy;
  },

  /**
   * OWNER cập nhật chính sách phân quyền cho MEMBER trong House
   * Method: PUT /api/houses/{houseId}/access-policy
   */
  async updateAccessPolicy(houseId: number, data: HouseAccessPolicy): Promise<HouseAccessPolicy> {
    const { memberLiveViewEnabled, memberHistoryEnabled, memberMediaEnabled, revision } = data;
    const res = await authApi.authFetch(`/api/houses/${houseId}/access-policy`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ memberLiveViewEnabled, memberHistoryEnabled, memberMediaEnabled, revision }),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.code === 'POLICY_REVISION_CONFLICT') {
        errorMsg = 'Chính sách đã bị thay đổi bởi phiên khác; vui lòng tải lại.';
      } else if (resJson?.code === 'HOUSE_OWNER_REQUIRED') {
        errorMsg = 'Chỉ Chủ sở hữu (OWNER) mới có quyền cập nhật chính sách.';
      }
      throw Object.assign(new Error(errorMsg || 'Không thể cập nhật chính sách phân quyền.'), { status: res.status });
    }

    return resJson.data as HouseAccessPolicy;
  },

  /**
   * OWNER xem bảng phân quyền 7 chức năng của từng thành viên trong House
   * Method: GET /api/houses/{houseId}/member-permissions
   */
  async listMemberPermissions(houseId: number): Promise<MemberPermissionView[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/member-permissions`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.code === 'HOUSE_OWNER_REQUIRED') {
        errorMsg = 'Chỉ Chủ sở hữu (OWNER) mới có quyền xem bảng phân quyền từng thành viên.';
      }
      throw new Error(errorMsg || 'Không thể tải danh sách phân quyền thành viên.');
    }

    return (resJson.data || []) as MemberPermissionView[];
  },

  /**
   * Thành viên xem các quyền chức năng hiệu lực của chính mình trong House
   * Method: GET /api/houses/{houseId}/member-permissions/me
   */
  async getMyMemberPermissions(houseId: number): Promise<MemberPermissionView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/member-permissions/me`, {
      method: 'GET',
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải quyền truy cập của bạn.');
    }

    return resJson.data as MemberPermissionView;
  },

  /**
   * OWNER cập nhật 7 quyền chức năng cho một thành viên cụ thể
   * Method: PUT /api/houses/{houseId}/member-permissions/{houseMemberId}
   */
  async updateMemberPermissions(
    houseId: number,
    houseMemberId: number,
    data: MemberPermissionUpdateRequest
  ): Promise<MemberPermissionView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/member-permissions/${houseMemberId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const resJson = await res.json().catch(() => null);

    if (!res.ok) {
      let errorMsg = resJson?.message;
      if (resJson?.code === 'POLICY_REVISION_CONFLICT') {
        errorMsg = 'Phân quyền thành viên đã bị thay đổi bởi phiên khác; vui lòng tải lại.';
      } else if (resJson?.code === 'CANNOT_MODIFY_OWNER_PERMISSIONS') {
        errorMsg = 'Chủ nhà luôn có toàn quyền; không thể chỉnh sửa.';
      } else if (resJson?.code === 'HOUSE_OWNER_REQUIRED') {
        errorMsg = 'Chỉ Chủ sở hữu (OWNER) mới có quyền cập nhật phân quyền thành viên.';
      }
      throw new Error(errorMsg || 'Không thể cập nhật phân quyền thành viên.');
    }

    return resJson.data as MemberPermissionView;
  },
};
