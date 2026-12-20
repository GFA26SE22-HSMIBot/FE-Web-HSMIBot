import type { MissionView } from './missionApi';
import { authApi } from './authApi';

export type VoiceCommandStatus = 'ACCEPTED' | 'READY_FOR_LOCALIZATION' | 'NEEDS_CLARIFICATION' | 'NEEDS_CONFIRMATION' | 'NEEDS_CANCELLATION_CONFIRMATION' | 'CANCELLATION_PENDING' | 'CANCELLATION_DECLINED' | 'CANCELLATION_FAILED' | 'REJECTED';
export type VoiceCommandExecutionState = 'NOT_DISPATCHED' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'RECONCILING';
export type VoiceCommandStage = 'ANALYZING' | 'NEEDS_CLARIFICATION' | 'AWAITING_CONFIRMATION' | 'AWAITING_CANCELLATION_CONFIRMATION' | 'CANCELLING' | 'CANCELLATION_DECLINED' | 'CANCELLATION_CONFIRMED' | 'CANCELLATION_FAILED' | 'LOCALIZING' | 'LOCALIZATION_REJECTED' | 'LOCALIZATION_CONFIRMED' | 'EXECUTING' | 'COMPLETED' | 'FAILED';
export type VoiceCommandIntent = 'PATROL_LOCATION' | 'INSPECT_LOCATION' | 'GO_TO_LOCATION' | 'RETURN_TO_DOCK' | 'RETURN_TO_WAIT' | 'SPEAK_TEXT';

export interface VoiceCommandOption {
  id: string;
  label: string;
  type: 'ENDPOINT' | 'ZONE' | 'ROBOT';
  parentZoneId?: string | null;
  parentZoneLabel?: string | null;
}

export interface VoiceCommandResult {
  status: VoiceCommandStatus;
  intent: VoiceCommandIntent | null;
  resolvedTarget: VoiceCommandOption | null;
  message: string;
  options: VoiceCommandOption[];
  executionState: VoiceCommandExecutionState;
  missionId?: number | null;
  missionStatus?: string | null;
  speechText?: string | null;
  stage?: VoiceCommandStage;
  correlationId?: string | null;
  nextAction?: string | null;
  activeMission?: { id: number; robotId: number; name: string; status: string } | null;
  robotId?: number | null;
}

export interface AnalyzeVoiceCommandRequest {
  transcript: string;
  confirmed?: boolean;
  selectedOptionId?: string | null;
  selectedOptionIds?: string[] | null;
  robotId?: number | null;
  workflowId?: number | null;
  speechText?: string | null;
  prepareOnly?: boolean;
  correlationId?: string;
  cancelMissionId?: number | null;
  cancelConfirmed?: boolean;
  cancelDeclined?: boolean;
}

export async function analyzeVoiceCommand(
  houseId: number,
  request: AnalyzeVoiceCommandRequest,
): Promise<VoiceCommandResult> {
  const response = await authApi.authFetch(`/api/houses/${houseId}/voice-commands`, {
    method: 'POST',
    body: JSON.stringify({
      transcript: request.transcript,
      confirmed: request.confirmed ?? false,
      selectedOptionId: request.selectedOptionId ?? null,
      selectedOptionIds: request.selectedOptionIds ?? null,
      robotId: request.robotId ?? null,
      workflowId: request.workflowId ?? null,
      speechText: request.speechText ?? null,
      prepareOnly: request.prepareOnly ?? false,
      correlationId: request.correlationId ?? null,
      cancelMissionId: request.cancelMissionId ?? null,
      cancelConfirmed: request.cancelConfirmed ?? false,
      cancelDeclined: request.cancelDeclined ?? false,
    }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message || body?.code || 'Không thể phân tích lệnh giọng nói.');
  }
  const result = body?.data;
  if (!result || typeof result.status !== 'string') {
    throw new Error('Phản hồi từ máy chủ không đúng định dạng.');
  }
  return {
    ...result,
    stage: result.stage ?? (result.status === 'NEEDS_CLARIFICATION' ? 'NEEDS_CLARIFICATION'
      : result.status === 'READY_FOR_LOCALIZATION' ? 'LOCALIZING'
      : result.status === 'REJECTED' ? 'FAILED' : 'ANALYZING'),
    correlationId: result.correlationId ?? request.correlationId ?? null,
    activeMission: result.activeMission ?? null,
    resolvedTarget: result.resolvedTarget ? {
      ...result.resolvedTarget,
      label: result.resolvedTarget.name,
    } : null,
    options: Array.isArray(result.options) ? result.options : [],
  } as VoiceCommandResult;
}

export class ActivityError extends Error {
  constructor(readonly status: number) {
    super('activity');
  }
}

export async function fetchAssistantActivity(houseId: number, robotId: number, signal?: AbortSignal) {
  const response = await authApi.authFetch(
    '/api/houses/' + houseId + '/voice-commands/activity?robotId=' + robotId, { signal },
  );
  if (!response.ok) throw new ActivityError(response.status);
  const body = await response.json();
  return body.data as { busy: boolean; mission?: MissionView | null };
}
