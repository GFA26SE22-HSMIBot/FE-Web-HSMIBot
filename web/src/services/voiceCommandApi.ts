import { authApi } from './authApi';

export type VoiceCommandStatus = 'ACCEPTED' | 'NEEDS_CLARIFICATION' | 'NEEDS_CONFIRMATION' | 'REJECTED';
export type VoiceCommandExecutionState = 'NOT_DISPATCHED';
export type VoiceCommandIntent = 'PATROL_LOCATION' | 'INSPECT_LOCATION' | 'GO_TO_LOCATION' | 'RETURN_TO_DOCK';

export interface VoiceCommandOption {
  id: string;
  label: string;
  type: 'ENDPOINT' | 'ZONE';
}

export interface VoiceCommandResult {
  status: VoiceCommandStatus;
  intent: VoiceCommandIntent | null;
  resolvedTarget: VoiceCommandOption | null;
  message: string;
  options: VoiceCommandOption[];
  executionState: VoiceCommandExecutionState;
}

export interface AnalyzeVoiceCommandRequest {
  transcript: string;
  confirmed?: boolean;
  selectedOptionId?: string | null;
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
