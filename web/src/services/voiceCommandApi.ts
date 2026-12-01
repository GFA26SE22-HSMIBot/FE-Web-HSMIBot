import { authApi } from './authApi';

export type VoiceCommandStatus = 'ACCEPTED' | 'NEEDS_CLARIFICATION' | 'NEEDS_CONFIRMATION' | 'REJECTED';
export type VoiceCommandExecutionState = 'NOT_DISPATCHED' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'RECONCILING';
export type VoiceCommandIntent = 'PATROL_LOCATION' | 'INSPECT_LOCATION' | 'GO_TO_LOCATION' | 'RETURN_TO_DOCK' | 'SPEAK_TEXT';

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
}

export interface AnalyzeVoiceCommandRequest {
  transcript: string;
  confirmed?: boolean;
  selectedOptionId?: string | null;
  selectedOptionIds?: string[] | null;
  robotId?: number | null;
  workflowId?: number | null;
  speechText?: string | null;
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
    resolvedTarget: result.resolvedTarget ? {
      ...result.resolvedTarget,
      label: result.resolvedTarget.name,
    } : null,
    options: Array.isArray(result.options) ? result.options : [],
  } as VoiceCommandResult;
}
