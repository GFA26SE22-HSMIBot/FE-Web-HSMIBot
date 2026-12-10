import type { VoiceCommandResult } from './voiceCommandApi';

/** Shared UI contract for command chat and manual Teleop. */
export type ControlStatus =
  | 'NEEDS_CLARIFICATION'
  | 'NEEDS_CANCELLATION_CONFIRMATION'
  | 'CANCELLATION_PENDING'
  | 'CANCELLATION_DECLINED'
  | 'CANCELLATION_FAILED'
  | 'READY_FOR_TELEOP'
  | 'TELEOP_ACTIVE'
  | 'LOCALIZING'
  | 'LOCALIZATION_FAILED'
  | 'EXECUTING';

export function voiceControlStatus(result: Pick<VoiceCommandResult, 'status' | 'stage' | 'executionState'>): ControlStatus {
  if (result.status === 'NEEDS_CLARIFICATION') return 'NEEDS_CLARIFICATION';
  if (result.status === 'NEEDS_CANCELLATION_CONFIRMATION') return 'NEEDS_CANCELLATION_CONFIRMATION';
  if (result.status === 'CANCELLATION_PENDING') return 'CANCELLATION_PENDING';
  if (result.status === 'CANCELLATION_DECLINED') return 'CANCELLATION_DECLINED';
  if (result.status === 'CANCELLATION_FAILED') return 'CANCELLATION_FAILED';
  if (result.stage === 'LOCALIZATION_REJECTED') return 'LOCALIZATION_FAILED';
  if (result.status === 'READY_FOR_LOCALIZATION' || result.stage === 'LOCALIZING' || result.stage === 'LOCALIZATION_CONFIRMED') return 'LOCALIZING';
  if (result.executionState === 'QUEUED' || result.executionState === 'RUNNING' || result.stage === 'EXECUTING') return 'EXECUTING';
  return 'EXECUTING';
}

export function teleopControlStatus(active: boolean): ControlStatus {
  return active ? 'TELEOP_ACTIVE' : 'READY_FOR_TELEOP';
}
