import { authApi } from './authApi';

export interface AiConversationMessageDto {
  id: number;
  sender: 'USER' | 'ASSISTANT';
  text: string;
  inputType: 'VOICE' | 'TEXT';
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AiConversationDto {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiConversationMessageDto[];
}

export interface AiConversationSummaryDto {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string | null;
}

export interface AiConversationBootstrapDto {
  conversations: AiConversationSummaryDto[];
  activeConversation: AiConversationDto | null;
}

export interface AppendAiConversationMessageRequest {
  sender: 'USER' | 'ASSISTANT';
  text: string;
  inputType: 'VOICE' | 'TEXT';
  metadata?: Record<string, unknown>;
}

async function requestData<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authApi.authFetch(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message || body?.code || 'Không thể lưu hội thoại.');
  }
  if (!body || !('data' in body)) throw new Error('Phản hồi lưu hội thoại không đúng định dạng.');
  return body.data as T;
}

const pathForHouse = (houseId: number) => `/api/houses/${houseId}/ai-conversations`;

export function listAiConversations(houseId: number): Promise<AiConversationSummaryDto[]> {
  return requestData(pathForHouse(houseId), { method: 'GET' });
}

export function getAiConversationBootstrap(houseId: number): Promise<AiConversationBootstrapDto> {
  return requestData(`${pathForHouse(houseId)}/bootstrap`, { method: 'GET' });
}

export function createAiConversation(houseId: number, title?: string): Promise<AiConversationDto> {
  return requestData(pathForHouse(houseId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: title ?? null }),
  });
}

export function getAiConversation(houseId: number, conversationId: string): Promise<AiConversationDto> {
  return requestData(`${pathForHouse(houseId)}/${conversationId}`, { method: 'GET' });
}

export function appendAiConversationMessage(
  houseId: number,
  conversationId: string,
  request: AppendAiConversationMessageRequest,
): Promise<AiConversationDto> {
  return requestData(`${pathForHouse(houseId)}/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
}

export async function deleteAiConversation(houseId: number, conversationId: string): Promise<void> {
  await requestData<null>(`${pathForHouse(houseId)}/${conversationId}`, { method: 'DELETE' });
}
