import { authApi } from './authApi';

export interface AdminAccount {
  accountId: number;
  email: string;
  fullName: string;
  systemRole: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'INACTIVE' | 'PENDING_VERIFICATION';
  emailVerified: boolean;
}

export interface AuditEvent {
  eventId: number | string;
  actorAccountId: number;
  action: string;
  targetType: string;
  targetId: string;
  outcome: string;
  reason?: string | null;
  occurredAt: string;
  correlationId?: string | null;
}

export interface AdminPage<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface OwnershipRecovery {
  requestId: string;
  houseId: number;
  targetMemberId: number;
  kind: 'TRANSFER' | 'RECOVERY';
  status: 'PENDING' | 'ACCEPTED' | 'CANCELLED' | 'EXPIRED';
  expiresAt: string;
  resolvedAt?: string | null;
}

export interface SystemSetting {
  value: string;
  revision: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authApi.authFetch(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.message || `Yêu cầu thất bại (${response.status}).`) as Error & { code?: string; status?: number };
    error.code = body?.code;
    error.status = response.status;
    throw error;
  }
  return body?.data as T;
}

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const adminApi = {
  listAccounts(page = 0, size = 20) {
    return request<AdminPage<AdminAccount>>(`/api/admin/accounts?page=${page}&size=${size}`);
  },
  getAccount(accountId: number) {
    return request<AdminAccount>(`/api/admin/accounts/${accountId}`);
  },
  changeAccountStatus(accountId: number, active: boolean, reason: string, proof: string) {
    return request<AdminAccount>(`/api/admin/accounts/${accountId}/${active ? 'reactivate' : 'deactivate'}`, {
      ...post({ reason, proof }),
    });
  },
  listAuditEvents(page = 0, size = 20) {
    return request<AdminPage<AuditEvent>>(`/api/admin/audit-events?page=${page}&size=${size}`);
  },
  getMaintenanceMessage() {
    return request<SystemSetting>('/api/admin/system-settings/maintenance.message');
  },
  updateMaintenanceMessage(setting: SystemSetting) {
    return request<SystemSetting>('/api/admin/system-settings/maintenance.message', {
      method: 'PUT', body: JSON.stringify(setting),
    });
  },
  createOwnershipRecovery(input: { houseId: number; targetMemberId: number; reason: string; evidenceReference: string; proof: string }) {
    return request<OwnershipRecovery>('/api/admin/ownership-recoveries', post(input));
  },
  approveOwnershipRecovery(requestId: string, proof: string) {
    return request<OwnershipRecovery>(`/api/admin/ownership-recoveries/${encodeURIComponent(requestId)}/approve`, post({ proof }));
  },
  cancelOwnershipRecovery(requestId: string) {
    return request<OwnershipRecovery>(`/api/admin/ownership-recoveries/${encodeURIComponent(requestId)}/cancel`, post());
  },
  reauthenticate(credentials: { password: string } | { googleIdToken: string }) {
    return request<{ proof: string; expiresAt: string }>('/api/auth/reauthenticate', post(credentials));
  },
};

