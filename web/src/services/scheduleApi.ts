import { authApi } from './authApi';

export interface ScheduleWrite {
  name: string;
  description?: string;
  workflowId: number;
  robotSelection?: 'FIXED' | 'ANY_ONLINE';
  robotId?: number | null;
  scheduleType: 'CRON' | 'INTERVAL';
  cronExpression?: string;
  repeatInterval?: number;
  timezone?: string;
  startAt?: string;
  endAt?: string;
  enabled?: boolean;
  misfirePolicy?: 'SKIP' | 'FIRE_NOW';
  maxRetries?: number;
}

export interface ScheduleView {
  scheduleId: number;
  houseId: number;
  workflowId: number;
  robotId?: number | null;
  name: string;
  description?: string | null;
  scheduleType: 'CRON' | 'INTERVAL';
  robotSelection: 'FIXED' | 'ANY_ONLINE';
  timezone: string;
  startAt?: string | null;
  endAt?: string | null;
  repeatInterval?: number | null;
  cronExpression?: string | null;
  enabled: boolean;
  status: 'ACTIVE' | 'PAUSED';
  misfirePolicy: 'SKIP' | 'FIRE_NOW';
  maxRetries: number;
  retryCount: number;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  lastError?: string | null;
}

export interface ScheduleExecution {
  executionId: number;
  scheduleId: number;
  scheduledAt: string;
  missionId?: number | null;
  idempotencyKey: string;
  status: string;
  attempt: number;
  errorMessage?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface SchedulePage {
  content: ScheduleView[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export const scheduleApi = {
  /**
   * Liệt kê Schedule của House
   * Method: GET /api/houses/{houseId}/schedules
   */
  async list(houseId: number, page = 0, size = 20, sort = 'createdAt,desc'): Promise<SchedulePage> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/schedules?page=${page}&size=${size}&sort=${encodeURIComponent(sort)}`,
      { method: 'GET' }
    );
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải danh sách lịch trình.');
    }
    return resJson.data as SchedulePage;
  },

  /**
   * Tạo Schedule cho House
   * Method: POST /api/houses/{houseId}/schedules
   */
  async create(houseId: number, data: ScheduleWrite): Promise<ScheduleView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tạo lịch trình.');
    }
    return resJson.data as ScheduleView;
  },

  /**
   * Xem Schedule
   * Method: GET /api/houses/{houseId}/schedules/{scheduleId}
   */
  async get(houseId: number, scheduleId: number): Promise<ScheduleView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}`, {
      method: 'GET',
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể lấy thông tin lịch trình.');
    }
    return resJson.data as ScheduleView;
  },

  /**
   * Sửa Schedule đang tạm dừng
   * Method: PUT /api/houses/{houseId}/schedules/{scheduleId}
   */
  async update(houseId: number, scheduleId: number, data: ScheduleWrite): Promise<ScheduleView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể cập nhật lịch trình.');
    }
    return resJson.data as ScheduleView;
  },

  /**
   * Xóa Schedule chưa chạy
   * Method: DELETE /api/houses/{houseId}/schedules/{scheduleId}
   */
  async delete(houseId: number, scheduleId: number): Promise<void> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const resJson = await res.json().catch(() => null);
      throw new Error(resJson?.message || 'Không thể xóa lịch trình.');
    }
  },

  /**
   * Bật Schedule
   * Method: POST /api/houses/{houseId}/schedules/{scheduleId}/enable
   */
  async enable(houseId: number, scheduleId: number): Promise<ScheduleView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}/enable`, {
      method: 'POST',
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể kích hoạt lịch trình.');
    }
    return resJson.data as ScheduleView;
  },

  /**
   * Tạm dừng Schedule
   * Method: POST /api/houses/{houseId}/schedules/{scheduleId}/disable
   */
  async disable(houseId: number, scheduleId: number): Promise<ScheduleView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}/disable`, {
      method: 'POST',
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tạm dừng lịch trình.');
    }
    return resJson.data as ScheduleView;
  },

  /**
   * Xem lịch sử kích hoạt Schedule
   * Method: GET /api/houses/{houseId}/schedules/{scheduleId}/history
   */
  async history(houseId: number, scheduleId: number): Promise<ScheduleExecution[]> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}/history`, {
      method: 'GET',
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải lịch sử kích hoạt lịch trình.');
    }
    return resJson.data as ScheduleExecution[];
  },
};
