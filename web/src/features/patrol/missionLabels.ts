/** Human labels for Mission runtime step statuses; the raw status stays visible next to them. */
export const STEP_STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  PENDING: { vi: 'Chờ tới lượt', en: 'Pending' },
  QUEUED: { vi: 'Đã xếp hàng gửi', en: 'Queued' },
  DISPATCHING: { vi: 'Đang gửi tới Robot', en: 'Dispatching' },
  DISPATCHED: { vi: 'Đã gửi, chờ Robot xác nhận', en: 'Dispatched' },
  RUNNING: { vi: 'Robot đang thực hiện', en: 'Running' },
  CANCEL_REQUESTED: { vi: 'Đang chờ Robot dừng', en: 'Cancel requested' },
  RECONCILING: { vi: 'Đang xác minh kết quả', en: 'Reconciling' },
  COMPLETED: { vi: 'Hoàn thành', en: 'Completed' },
  SUCCEEDED: { vi: 'Hoàn thành', en: 'Succeeded' },
  FAILED: { vi: 'Thất bại', en: 'Failed' },
  SKIPPED: { vi: 'Bỏ qua', en: 'Skipped' },
  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
};

export function stepStatusLabel(status: string, vi: boolean): string {
  const label = STEP_STATUS_LABELS[status];
  return label ? label[vi ? 'vi' : 'en'] : status;
}

const DONE_STEP_STATUSES = new Set(['COMPLETED', 'SUCCEEDED', 'SUCCESS', 'SKIPPED']);

/** n/m finished steps; SKIPPED counts as finished because it will never run. */
export function missionProgress(steps: ReadonlyArray<{ status: string }> | null | undefined): { done: number; total: number; percent: number } {
  const total = steps?.length ?? 0;
  const done = steps?.filter(step => DONE_STEP_STATUSES.has(step.status)).length ?? 0;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** Customer-facing executor/requester label for a Mission; hides account IDs/emails. */
export function formatMissionActor(
  mission: { triggerType?: string | null; requestedByName?: string | null } | null | undefined,
  vi: boolean,
): string | null {
  if (!mission) return null;
  const trigger = (mission.triggerType || '').trim().toUpperCase();
  if (trigger === 'SCHEDULE' || trigger === 'SCHEDULED') {
    return vi ? 'Lịch tự động' : 'Scheduled';
  }
  const name = (mission.requestedByName || '').trim();
  return name || null;
}
