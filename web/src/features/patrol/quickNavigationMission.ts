import type { WorkflowCompositeWrite, WorkflowStepWrite } from '../../services/workflowApi';
import { MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS, stepWrite, validateStepWrite, waitStepWrite } from './workflowContract';

export type QuickNavigationItem =
  | { kind: 'MOVE'; endpointKey: string; label?: string }
  | { kind: 'WAIT'; seconds?: number };

export interface QuickNavigationOptions {
  maxSpeed?: number;
  timeoutSeconds?: number;
  /** Map the endpoints belong to (the Active Map); omitted when unknown. */
  mapId?: number | null;
}

/**
 * Builds the composite Workflow for "Tạo Mission Navigation nhanh": an ordered list of
 * MOVE_TO_POINT Endpoints interleaved with WAIT steps (1 s unless given), activated on save.
 * Throws a Vietnamese message when the list cannot form a valid workflow.
 */
export function buildQuickNavigationComposite(name: string, items: QuickNavigationItem[], options: QuickNavigationOptions = {}): WorkflowCompositeWrite {
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error('Vui lòng nhập tên Mission.');
  if (!items.some(item => item.kind === 'MOVE')) throw new Error('Cần chọn ít nhất một Endpoint để Robot di chuyển tới.');
  const maxSpeed = options.maxSpeed ?? 0.15;
  const timeoutSeconds = options.timeoutSeconds ?? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS;
  let moveNo = 0;
  const steps: WorkflowStepWrite[] = items.map((item, index) => {
    if (item.kind === 'WAIT') return waitStepWrite(item.seconds);
    moveNo += 1;
    const endpointKey = item.endpointKey.trim();
    if (!endpointKey) throw new Error(`Bước ${index + 1}: chưa chọn Endpoint.`);
    return stepWrite('MOVE_TO_POINT', 'NAVIGATE', `Đi tới ${item.label?.trim() || endpointKey}`, { endpointKey, maxSpeed }, timeoutSeconds);
  });
  steps.forEach((step, index) => {
    const errors = validateStepWrite(step);
    if (errors.length) throw new Error(`Bước ${index + 1}: ${errors.join('; ')}`);
  });
  return {
    name: trimmedName,
    description: `Mission Navigation nhanh: ${moveNo} điểm đến.`,
    template: false,
    activateNow: true,
    variableContract: {},
    steps,
    ...(options.mapId != null ? { mapId: options.mapId } : {}),
  };
}
