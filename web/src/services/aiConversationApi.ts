import { authApi } from './authApi';
import { createSwrCache, type SwrCacheLookup } from '../utils/swrCache';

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

const AI_CONVERSATION_CACHE_TTL_MS = 15_000;

const aiBootstrapCache = createSwrCache<AiConversationBootstrapDto>({
  ttlMs: AI_CONVERSATION_CACHE_TTL_MS,
  maxEntries: 20,
});

const aiConversationDetailCache = createSwrCache<AiConversationDto>({
  ttlMs: AI_CONVERSATION_CACHE_TTL_MS,
  maxEntries: 120,
});

const aiActiveSessionIdCache = createSwrCache<string>({
  ttlMs: 24 * 60 * 60 * 1000,
  maxEntries: 20,
});

const detailCacheKey = (houseId: number, conversationId: string | number) =>
  `${houseId}:${String(conversationId)}`;

function toSummary(conversation: AiConversationDto): AiConversationSummaryDto {
  const lastMsg = conversation.messages[conversation.messages.length - 1];
  return {
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    lastMessage: lastMsg?.text ?? null,
  };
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

export async function createAiConversation(houseId: number, title?: string): Promise<AiConversationDto> {
  const created = await requestData<AiConversationDto>(pathForHouse(houseId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: title ?? null }),
  });
  aiConversationDetailCache.set(detailCacheKey(houseId, created.id), created);
  aiActiveSessionIdCache.set(String(houseId), String(created.id));
  const cachedBootstrap = aiBootstrapCache.getValue(String(houseId));
  if (cachedBootstrap) {
    const summary = toSummary(created);
    aiBootstrapCache.set(String(houseId), {
      conversations: [summary, ...cachedBootstrap.conversations.filter(item => item.id !== created.id)],
      activeConversation: created,
    });
  }
  return created;
}

export function getAiConversation(houseId: number, conversationId: string): Promise<AiConversationDto> {
  return requestData(`${pathForHouse(houseId)}/${conversationId}`, { method: 'GET' });
}

export async function appendAiConversationMessage(
  houseId: number,
  conversationId: string,
  request: AppendAiConversationMessageRequest,
): Promise<AiConversationDto> {
  const saved = await requestData<AiConversationDto>(`${pathForHouse(houseId)}/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const appended = saved.messages[0];
  const dKey = detailCacheKey(houseId, conversationId);
  const cachedDetail = aiConversationDetailCache.getValue(dKey);
  if (cachedDetail && appended) {
    const exists = cachedDetail.messages.some(msg => msg.id === appended.id);
    const nextMessages = exists
      ? cachedDetail.messages.map(msg => (msg.id === appended.id ? appended : msg))
      : [...cachedDetail.messages, appended];
    aiConversationDetailCache.set(dKey, {
      ...cachedDetail,
      title: saved.title,
      updatedAt: saved.updatedAt || cachedDetail.updatedAt,
      messages: nextMessages,
    });
  }
  const cachedBootstrap = aiBootstrapCache.getValue(String(houseId));
  if (cachedBootstrap) {
    const numericId = Number(conversationId);
    const lastText = appended?.text ?? request.text;
    const nextConversations = cachedBootstrap.conversations.map(item =>
      item.id === numericId
        ? {
            ...item,
            title: saved.title,
            updatedAt: saved.updatedAt || item.updatedAt,
            lastMessage: lastText,
          }
        : item,
    );
    const updatedActive =
      cachedBootstrap.activeConversation && String(cachedBootstrap.activeConversation.id) === String(conversationId)
        ? aiConversationDetailCache.getValue(dKey) ?? cachedBootstrap.activeConversation
        : cachedBootstrap.activeConversation;
    aiBootstrapCache.set(String(houseId), {
      conversations: nextConversations,
      activeConversation: updatedActive,
    });
  }
  return saved;
}

export async function deleteAiConversation(houseId: number, conversationId: string): Promise<void> {
  await requestData<null>(`${pathForHouse(houseId)}/${conversationId}`, { method: 'DELETE' });
  aiConversationDetailCache.delete(detailCacheKey(houseId, conversationId));
  if (aiActiveSessionIdCache.getValue(String(houseId)) === String(conversationId)) {
    aiActiveSessionIdCache.delete(String(houseId));
  }
  const cachedBootstrap = aiBootstrapCache.getValue(String(houseId));
  if (cachedBootstrap) {
    const numericId = Number(conversationId);
    const remain = cachedBootstrap.conversations.filter(item => item.id !== numericId);
    const nextActive =
      cachedBootstrap.activeConversation && String(cachedBootstrap.activeConversation.id) === String(conversationId)
        ? null
        : cachedBootstrap.activeConversation;
    aiBootstrapCache.set(String(houseId), {
      conversations: remain,
      activeConversation: nextActive,
    });
  }
}

export function getCachedAiConversationBootstrap(
  houseId?: number | null,
): SwrCacheLookup<AiConversationBootstrapDto> | undefined {
  if (!houseId) return undefined;
  return aiBootstrapCache.get(String(houseId));
}

export function getCachedAiConversation(
  houseId?: number | null,
  conversationId?: string | number | null,
): SwrCacheLookup<AiConversationDto> | undefined {
  if (!houseId || !conversationId) return undefined;
  return aiConversationDetailCache.get(detailCacheKey(houseId, conversationId));
}

export function getCachedActiveAiSessionId(houseId?: number | null): string | undefined {
  if (!houseId) return undefined;
  return aiActiveSessionIdCache.getValue(String(houseId));
}

export function setCachedActiveAiSessionId(houseId?: number | null, sessionId?: string | null): void {
  if (!houseId) return;
  if (!sessionId) {
    aiActiveSessionIdCache.delete(String(houseId));
    return;
  }
  if (sessionId.startsWith('pending-')) return;
  aiActiveSessionIdCache.set(String(houseId), sessionId);
}

export function clearCachedActiveAiSessionId(houseId?: number | null): void {
  if (!houseId) return;
  aiActiveSessionIdCache.delete(String(houseId));
}

/**
 * Fetches bootstrap data via shared SWR cache with graceful fallback to `/ai-conversations`.
 */
export function fetchAiConversationBootstrapSwr(
  houseId: number,
  options?: { forceRefresh?: boolean },
): Promise<AiConversationBootstrapDto> {
  return aiBootstrapCache.getOrFetch(
    String(houseId),
    async () => {
      const bootstrap = await getAiConversationBootstrap(houseId).catch(() =>
        listAiConversations(houseId).then(rows => ({ conversations: rows, activeConversation: null })),
      );
      if (bootstrap.activeConversation) {
        aiConversationDetailCache.set(
          detailCacheKey(houseId, bootstrap.activeConversation.id),
          bootstrap.activeConversation,
        );
      }
      return bootstrap;
    },
    options,
  );
}

/**
 * Fetches full conversation history via shared SWR cache (deduplicates in-flight calls).
 */
export function fetchAiConversationSwr(
  houseId: number,
  conversationId: string,
  options?: { forceRefresh?: boolean },
): Promise<AiConversationDto> {
  return aiConversationDetailCache.getOrFetch(
    detailCacheKey(houseId, conversationId),
    () => getAiConversation(houseId, conversationId),
    options,
  );
}

/**
 * Silently warms up a conversation into cache on hover/focus without throwing.
 */
export function prefetchAiConversation(houseId?: number | null, conversationId?: string | null): void {
  if (!houseId || !conversationId || conversationId.startsWith('pending-')) return;
  const cached = aiConversationDetailCache.get(detailCacheKey(houseId, conversationId));
  if (cached && !cached.isStale) return;
  void fetchAiConversationSwr(houseId, conversationId).catch(() => {});
}

export function clearAiConversationCache(houseId?: number | null): void {
  if (!houseId) {
    aiBootstrapCache.clear();
    aiConversationDetailCache.clear();
    aiActiveSessionIdCache.clear();
    return;
  }
  aiBootstrapCache.delete(String(houseId));
  aiConversationDetailCache.deleteByPrefix(`${houseId}:`);
  aiActiveSessionIdCache.delete(String(houseId));
}
