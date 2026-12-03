import { authApi } from './authApi';

export interface ScheduleWrite {
  name: string;
  description?: string;
  workflowId: number;
  robotSelection?: 'FIXED';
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
  busyDelaySeconds?: number;
}

export interface ScheduleView {
  scheduleId: number;
  houseId: number;
  workflowId: number;
  robotId?: number | null;
  name: string;
  description?: string | null;
  scheduleType: 'CRON' | 'INTERVAL';
  robotSelection: 'FIXED' | string;
  timezone: string;
  startAt?: string | null;
  endAt?: string | null;
  repeatInterval?: number | null;
  cronExpression?: string | null;
  enabled: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'FAILED';
  misfirePolicy: 'SKIP' | 'FIRE_NOW';
  maxRetries: number;
  retryCount: number;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  lastError?: string | null;
  busyDelaySeconds?: number;
}

export interface ScheduleDurationEstimate {
  sampleCount: number;
  averageSeconds: number | null;
  p90Seconds: number | null;
  source: 'HISTORY' | 'FALLBACK';
  bufferSeconds: number;
  reservationSeconds: number;
}

export class ScheduleApiError extends Error {
  constructor(message: string, readonly code?: string, readonly details: Record<string, string> = {}) {
    super(message);
  }
}

function writeError(body: { message?: string; code?: string; fieldErrors?: Record<string, string> } | null,
                    fallback: string) {
  return new ScheduleApiError(body?.message || fallback, body?.code, body?.fieldErrors);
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

export interface ScheduleExecutionPage {
  content: ScheduleExecution[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  last?: boolean;
}

export const scheduleApi = {
  async estimate(houseId: number, workflowId: number, robotId: number, signal?: AbortSignal): Promise<ScheduleDurationEstimate> {
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/schedules/duration-estimate?workflowId=${workflowId}&robotId=${robotId}`,
      { method: 'GET', signal },
    );
    const body = await res.json().catch(() => null);
    if (!res.ok) throw writeError(body, 'Không thể ước lượng thời lượng.');
    return body.data as ScheduleDurationEstimate;
  },

  /**
   * Liệt kê Schedule của House
   * Method: GET /api/houses/{houseId}/schedules
   */
  async list(
    houseId: number,
    page = 0,
    size = 9,
    sort = 'createdAt,desc',
    filters?: { status?: string; search?: string },
  ): Promise<SchedulePage> {
    const params = new URLSearchParams({ page: String(page), size: String(size), sort });
    if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/schedules?${params.toString()}`,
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
      throw writeError(resJson, 'Không thể tạo lịch trình.');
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
   * Lưu cấu hình Schedule trong một lần, kể cả khi đang bật.
   * Method: PUT /api/houses/{houseId}/schedules/{scheduleId}
   */
  async update(houseId: number, scheduleId: number, data: ScheduleWrite): Promise<ScheduleView> {
    const res = await authApi.authFetch(`/api/houses/${houseId}/schedules/${scheduleId}?applyWhileActive=true`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw writeError(resJson, 'Không thể cập nhật lịch trình.');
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
      throw writeError(resJson, 'Không thể kích hoạt lịch trình.');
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

  /**
   * Phân trang lịch sử kích hoạt Schedule
   * Method: GET /api/houses/{houseId}/schedules/{scheduleId}/history/page
   */
  async historyPage(
    houseId: number,
    scheduleId: number,
    page = 0,
    size = 10,
  ): Promise<ScheduleExecutionPage> {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
      sort: 'scheduledAt,desc',
    });
    const res = await authApi.authFetch(
      `/api/houses/${houseId}/schedules/${scheduleId}/history/page?${params.toString()}`,
      { method: 'GET' },
    );
    if (res.status === 404) {
      // Fallback safely when speaking to an older backend before /history/page is rolled out
      const all = await this.history(houseId, scheduleId);
      const start = page * size;
      const slice = all.slice(start, start + size);
      const totalPages = Math.max(1, Math.ceil(all.length / size));
      return {
        content: slice,
        totalElements: all.length,
        totalPages,
        size,
        number: page,
        last: page + 1 >= totalPages,
      };
    }
    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.message || 'Không thể tải lịch sử kích hoạt lịch trình.');
    }
    return resJson.data as ScheduleExecutionPage;
  },
};
