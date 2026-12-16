import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Mic, MicOff, Send, User, Volume2,
  Plus, Trash2, Search, MessageSquare, History, X, CheckCircle2, AlertTriangle
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { CommandMessagesSkeleton, CommandSessionListSkeleton, ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { parseBackendDate } from '../../../utils/dateTime';
import {
  appendAiConversationMessage,
  clearCachedActiveAiSessionId,
  createAiConversation,
  deleteAiConversation,
  fetchAiConversationBootstrapSwr,
  fetchAiConversationSwr,
  getCachedActiveAiSessionId,
  getCachedAiConversation,
  getCachedAiConversationBootstrap,
  prefetchAiConversation,
  setCachedActiveAiSessionId,
  type AiConversationDto,
  type AiConversationMessageDto,
  type AiConversationSummaryDto,
} from '../../../services/aiConversationApi';
import { analyzeVoiceCommand, type VoiceCommandResult, type VoiceCommandStage, type VoiceCommandStatus } from '../../../services/voiceCommandApi';
import { navigationApi, type LocalizationRequestView } from '../../../services/navigationApi';
import { missionApi, type MissionView } from '../../../services/missionApi';
import { robotApi } from '../../../services/robotApi';
import { voiceControlStatus, type ControlStatus } from '../../../services/controlStatus';
import { formatRobotPosition } from '../../../services/robotLocation';
import { codeMessage } from '../../../services/apiErrors';
import { matchSpokenOptions, normalizeSpokenText, parseVoiceIntent, type VoiceConversationState } from '../utils/voiceConversation';

interface Props {
  lang: Language;
  selectedHouse?: HouseDetail | null;
}

export type CommandInputType = 'VOICE' | 'TEXT';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'robot';
  text: string;
  timestamp: string;
  inputType: CommandInputType;
  audioFeedback?: string;
  voiceCommand?: VoiceCommandResult;
  selectedOptionIds?: string[];
  commandTranscript?: string;
  commandError?: string;
  commandStage?: VoiceCommandStage;
  controlStatus?: ControlStatus;
  correlationId?: string;
  localizationRequestIds?: string[];
}

const formatMissionStatusForUser = (status: string, vi: boolean): string => {
  const key = status.trim().toUpperCase();
  const labels: Record<string, { vi: string; en: string }> = {
    QUEUED: { vi: 'đang chờ thực hiện', en: 'queued' },
    RUNNING: { vi: 'đang chạy', en: 'running' },
    CANCELLING: { vi: 'đang dừng', en: 'stopping' },
    CANCELLED: { vi: 'đã dừng', en: 'canceled' },
    COMPLETED: { vi: 'đã hoàn thành', en: 'completed' },
    FAILED: { vi: 'đã kết thúc không thành công', en: 'failed' },
  };
  return labels[key]?.[vi ? 'vi' : 'en'] ?? (vi ? 'đang xử lý' : 'in progress');
};

const formatControlStatusLabel = (status: ControlStatus, vi: boolean): string => {
  const labels: Record<ControlStatus, { vi: string; en: string }> = {
    NEEDS_CLARIFICATION: { vi: 'Cần làm rõ', en: 'Needs clarification' },
    NEEDS_CANCELLATION_CONFIRMATION: { vi: 'Chờ xác nhận dừng', en: 'Confirm stop' },
    CANCELLATION_PENDING: { vi: 'Đang dừng nhiệm vụ', en: 'Stopping task' },
    CANCELLATION_DECLINED: { vi: 'Đã giữ nguyên nhiệm vụ', en: 'Task kept running' },
    CANCELLATION_FAILED: { vi: 'Chưa dừng được nhiệm vụ', en: 'Could not stop task' },
    READY_FOR_TELEOP: { vi: 'Sẵn sàng điều khiển', en: 'Ready to drive' },
    TELEOP_ACTIVE: { vi: 'Đang điều khiển tay', en: 'Manual driving' },
    LOCALIZING: { vi: 'Đang xác định vị trí', en: 'Finding location' },
    LOCALIZATION_FAILED: { vi: 'Chưa xác định được vị trí', en: 'Location unavailable' },
    EXECUTING: { vi: 'Đang thực hiện', en: 'In progress' },
  };
  return labels[status]?.[vi ? 'vi' : 'en'] ?? (vi ? 'Đang xử lý' : 'In progress');
};

const formatCommandStageLabel = (stage: VoiceCommandStage, vi: boolean): string => {
  const labels: Record<VoiceCommandStage, { vi: string; en: string }> = {
    ANALYZING: { vi: 'Đang phân tích', en: 'Analyzing' },
    NEEDS_CLARIFICATION: { vi: 'Cần làm rõ', en: 'Needs clarification' },
    AWAITING_CONFIRMATION: { vi: 'Chờ xác nhận', en: 'Awaiting confirmation' },
    AWAITING_CANCELLATION_CONFIRMATION: { vi: 'Chờ xác nhận hủy', en: 'Confirm stop' },
    CANCELLING: { vi: 'Đang hủy', en: 'Stopping' },
    CANCELLATION_DECLINED: { vi: 'Đã giữ nguyên nhiệm vụ', en: 'Task kept running' },
    CANCELLATION_CONFIRMED: { vi: 'Đã xác nhận hủy', en: 'Stopped' },
    CANCELLATION_FAILED: { vi: 'Hủy thất bại', en: 'Could not stop' },
    LOCALIZING: { vi: 'Đang định vị', en: 'Finding location' },
    LOCALIZATION_REJECTED: { vi: 'Định vị không đạt', en: 'Location unavailable' },
    LOCALIZATION_CONFIRMED: { vi: 'Đã xác nhận vị trí', en: 'Location confirmed' },
    EXECUTING: { vi: 'Đang thực hiện', en: 'In progress' },
    COMPLETED: { vi: 'Hoàn tất', en: 'Completed' },
    FAILED: { vi: 'Thất bại', en: 'Failed' },
  };
  return labels[stage]?.[vi ? 'vi' : 'en'] ?? (vi ? 'Đang xử lý' : 'Processing');
};

const formatVoiceStatusLabel = (
  status: VoiceCommandStatus,
  executionState: VoiceCommandResult['executionState'],
  intent: VoiceCommandResult['intent'],
  vi: boolean,
): string => {
  if (status === 'ACCEPTED') {
    if (executionState === 'NOT_DISPATCHED') return vi ? 'Đã hiểu yêu cầu' : 'Understood';
    return vi ? 'Đã giao nhiệm vụ' : 'Task sent';
  }
  if (status === 'NEEDS_CLARIFICATION') {
    if (intent === 'SPEAK_TEXT') return vi ? 'Cần nhập nội dung' : 'Message needed';
    return vi ? 'Cần chọn vị trí' : 'Choose location';
  }
  const labels: Partial<Record<VoiceCommandStatus, { vi: string; en: string }>> = {
    READY_FOR_LOCALIZATION: { vi: 'Đang chuẩn bị xác định vị trí', en: 'Preparing location' },
    NEEDS_CONFIRMATION: { vi: 'Cần xác nhận', en: 'Confirm' },
    NEEDS_CANCELLATION_CONFIRMATION: { vi: 'Cần xác nhận dừng nhiệm vụ', en: 'Confirm stop' },
    CANCELLATION_PENDING: { vi: 'Đang dừng nhiệm vụ', en: 'Stopping task' },
    CANCELLATION_DECLINED: { vi: 'Đã giữ nguyên nhiệm vụ', en: 'Task kept running' },
    CANCELLATION_FAILED: { vi: 'Không thể dừng nhiệm vụ', en: 'Could not stop task' },
    REJECTED: { vi: 'Không hỗ trợ', en: 'Not supported' },
  };
  return labels[status]?.[vi ? 'vi' : 'en'] ?? (vi ? 'Đang xử lý' : 'Processing');
};

const waitForLocalizationAck = async (
  houseId: number,
  robotId: number,
  initial: LocalizationRequestView,
): Promise<LocalizationRequestView> => {
  let current = initial;
  const deadline = Date.now() + 16_000;
  while (current.status === 'SENT' && Date.now() < deadline) {
    await new Promise(resolve => window.setTimeout(resolve, 500));
    current = await navigationApi.getLocalizationRequest(houseId, robotId, initial.requestId);
  }
  if (current.status === 'EXPIRED') {
    throw new Error('Robot không xác nhận thao tác định vị trước khi hết thời gian chờ.');
  }
  return current;
};

const waitForMissionCancellation = async (
  missionId: number,
  onStatus: (mission: MissionView) => void,
): Promise<MissionView> => {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const mission = await missionApi.get(missionId);
    onStatus(mission);
    if (mission.status === 'CANCELLED') return mission;
    if (['COMPLETED', 'FAILED'].includes(mission.status)) {
      throw new Error(`Nhiệm vụ trước đó ${formatMissionStatusForUser(mission.status, true)}, chưa thể thực hiện lệnh mới.`);
    }
    await new Promise(resolve => window.setTimeout(resolve, 1000));
  }
  throw new Error('Chưa nhận được xác nhận nhiệm vụ đã hủy sau 60 giây. Lệnh mới chưa được thực hiện.');
};

export interface ConversationSession {
  id: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
  lastMessage?: string;
  loaded?: boolean;
}

const isSameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const getLocalDayKey = (value?: string | null): string => {
  const date = parseBackendDate(value);
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatSmartTimestamp = (value: string | undefined, isVI: boolean): string => {
  if (!value) return '';
  const date = parseBackendDate(value);
  if (!date) return value;
  const now = new Date();
  const timeStr = date.toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (isSameLocalDay(date, now)) {
    return timeStr;
  }
  const dateStr = date.toLocaleDateString(isVI ? 'vi-VN' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${timeStr} · ${dateStr}`;
};

const formatDayDividerLabel = (value: string | undefined, isVI: boolean): string => {
  if (!value) return '';
  const date = parseBackendDate(value);
  if (!date) return '';
  const now = new Date();
  const dateStr = date.toLocaleDateString(isVI ? 'vi-VN' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  if (isSameLocalDay(date, now)) {
    return isVI ? 'Hôm nay' : 'Today';
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameLocalDay(date, yesterday)) {
    return isVI ? `Hôm qua · ${dateStr}` : `Yesterday · ${dateStr}`;
  }
  return dateStr;
};

const mapMessage = (message: AiConversationMessageDto): ChatMessage => {
  const metadata = message.metadata ?? {};
  return {
    id: String(message.id),
    sender: message.sender === 'USER' ? 'user' : 'robot',
    text: message.text,
    timestamp: message.createdAt,
    inputType: message.inputType,
    audioFeedback: typeof metadata.audioFeedback === 'string' ? metadata.audioFeedback : undefined,
    voiceCommand: metadata.voiceCommand as VoiceCommandResult | undefined,
    selectedOptionIds: Array.isArray(metadata.selectedOptionIds)
      ? metadata.selectedOptionIds.filter((value): value is string => typeof value === 'string')
      : undefined,
    commandTranscript: typeof metadata.commandTranscript === 'string' ? metadata.commandTranscript : undefined,
    commandError: typeof metadata.commandError === 'string' ? metadata.commandError : undefined,
    commandStage: typeof metadata.commandStage === 'string' ? metadata.commandStage as VoiceCommandStage : undefined,
    controlStatus: typeof metadata.controlStatus === 'string' ? metadata.controlStatus as ControlStatus : undefined,
    correlationId: typeof metadata.correlationId === 'string' ? metadata.correlationId : undefined,
    localizationRequestIds: Array.isArray(metadata.localizationRequestIds)
      ? metadata.localizationRequestIds.filter((value): value is string => typeof value === 'string') : undefined,
  };
};

const mapSummary = (conversation: AiConversationSummaryDto): ConversationSession => ({
  id: String(conversation.id),
  title: conversation.title,
  createdAt: conversation.updatedAt || conversation.createdAt,
  messages: [],
  lastMessage: conversation.lastMessage ?? undefined,
  loaded: false,
});

const mapConversation = (conversation: AiConversationDto): ConversationSession => ({
  id: String(conversation.id),
  title: conversation.title,
  createdAt: conversation.updatedAt || conversation.createdAt,
  messages: conversation.messages.map(mapMessage),
  lastMessage: conversation.messages[conversation.messages.length - 1]?.text,
  loaded: true,
});

const hydrateSessionsFromCache = (houseId?: number): {
  sessions: ConversationSession[];
  activeSessionId: string;
  hasCache: boolean;
} => {
  if (!houseId) {
    return { sessions: [], activeSessionId: '', hasCache: false };
  }
  const cachedBootstrap = getCachedAiConversationBootstrap(houseId);
  if (!cachedBootstrap) {
    return { sessions: [], activeSessionId: '', hasCache: false };
  }
  const { conversations, activeConversation } = cachedBootstrap.data;
  const activeConvId = activeConversation ? String(activeConversation.id) : '';
  const hydratedSessions = conversations.map(summary => {
    const id = String(summary.id);
    const detail = getCachedAiConversation(houseId, id)?.data
      ?? (id === activeConvId ? activeConversation ?? undefined : undefined);
    return detail ? mapConversation(detail) : mapSummary(summary);
  });
  const rememberedId = getCachedActiveAiSessionId(houseId);
  const resolvedActiveId =
    rememberedId && hydratedSessions.some(item => item.id === rememberedId)
      ? rememberedId
      : '';
  return {
    sessions: hydratedSessions,
    activeSessionId: resolvedActiveId,
    hasCache: true,
  };
};

export const INITIAL_VISIBLE_SESSIONS = 5;
export const SESSIONS_LOAD_STEP = 10;

export function computeNextSessionLimit(currentLimit: number, totalCount: number): number {
  return Math.min(totalCount, currentLimit + SESSIONS_LOAD_STEP);
}

export const AiAssistantView: React.FC<Props> = ({ lang, selectedHouse }) => {
  const isVI = lang === 'vi';
  const [inputType] = useState<CommandInputType>('TEXT');
  const houseId = selectedHouse?.house?.houseId;

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recognitionError, setRecognitionError] = useState('');
  const [recognitionStatus, setRecognitionStatus] = useState('');
  const [transcriptAlternatives, setTranscriptAlternatives] = useState<string[]>([]);
  const recognitionRef = useRef<any>(null);
  const permissionRequestRef = useRef(0);
  const voiceStateRef = useRef<VoiceConversationState>('IDLE');
  const voiceBusyRef = useRef(false);
  const voiceTurnLockRef = useRef(false);
  type PendingVoiceContext = { transcript: string; correlationId?: string; result: VoiceCommandResult; robotId?: number; speechText?: string; cancelMissionId?: number };
  const voiceContextRef = useRef<PendingVoiceContext | null>(null);
  const pendingConfirmationRef = useRef<PendingVoiceContext | null>(null);

  const initialCache = hydrateSessionsFromCache(houseId);
  const [sessions, setSessions] = useState<ConversationSession[]>(() => initialCache.sessions);
  const [activeSessionId, setActiveSessionId] = useState(() => initialCache.activeSessionId);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(() => initialCache.hasCache);
  const [loadingSessions, setLoadingSessions] = useState(() => Boolean(houseId) && !initialCache.hasCache);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [creatingSession, setCreatingSession] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleSessionLimit, setVisibleSessionLimit] = useState(INITIAL_VISIBLE_SESSIONS);
  const [sessionAutoScrollEnabled, setSessionAutoScrollEnabled] = useState(false);
  const [pendingDeleteSession, setPendingDeleteSession] = useState<ConversationSession | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [inputText, setInputText] = useState('');
  const [speechDrafts, setSpeechDrafts] = useState<Record<string, string>>({});
  const [locationSelections, setLocationSelections] = useState<Record<string, string[]>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const activeSessionIdRef = useRef(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  // Active session (empty string '' represents Draft New Chat mode until the user sends a message)
  const activeSession = activeSessionId
    ? sessions.find(s => s.id === activeSessionId)
    : undefined;
  const activeSessionLoaded = activeSession?.loaded;

  useEffect(() => {
    let cancelled = false;
    setSessionError('');
    setLoadingDetailId(null);

    if (!houseId) {
      setSessions([]);
      setActiveSessionId('');
      setHasLoadedOnce(false);
      setLoadingSessions(false);
      return;
    }

    const hydrated = hydrateSessionsFromCache(houseId);
    if (hydrated.hasCache) {
      setSessions(hydrated.sessions);
      setActiveSessionId(hydrated.activeSessionId);
      setHasLoadedOnce(true);
      setLoadingSessions(false);
    } else {
      setSessions([]);
      setActiveSessionId('');
      setHasLoadedOnce(false);
      setLoadingSessions(true);
    }

    const cachedEntry = getCachedAiConversationBootstrap(houseId);
    if (cachedEntry && !cachedEntry.isStale) {
      return () => { cancelled = true; };
    }

    fetchAiConversationBootstrapSwr(houseId, { forceRefresh: Boolean(cachedEntry) })
      .then(bootstrap => {
        if (cancelled) return;
        const rows = bootstrap.conversations;
        const activeFromBootstrap = bootstrap.activeConversation ? mapConversation(bootstrap.activeConversation) : null;
        const mapped = rows.map(row => {
          const id = String(row.id);
          if (activeFromBootstrap && id === activeFromBootstrap.id) {
            return activeFromBootstrap;
          }
          const detailCached = getCachedAiConversation(houseId, id)?.data;
          return detailCached ? mapConversation(detailCached) : mapSummary(row);
        });
        setSessions(mapped);

        const currentActive = activeSessionIdRef.current;
        const rememberedId = getCachedActiveAiSessionId(houseId);
        const nextActiveId =
          (currentActive && mapped.some(item => item.id === currentActive) ? currentActive : '')
          || (rememberedId && mapped.some(item => item.id === rememberedId) ? rememberedId : '');
        setActiveSessionId(nextActiveId);
        setHasLoadedOnce(true);
      })
      .catch(error => {
        if (!cancelled) {
          setSessionError(error instanceof Error ? error.message : 'Không tải được lịch sử hội thoại.');
          setHasLoadedOnce(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSessions(false);
      });

    return () => { cancelled = true; };
  }, [houseId]);

  // Hydrate or fetch history for the selected conversation using SWR cache;
  // mutations elsewhere in the list should not cancel and restart this request.
  useEffect(() => {
    if (!houseId || !activeSessionId || activeSessionId.startsWith('pending-')) return;
    setCachedActiveAiSessionId(houseId, activeSessionId);

    const cachedDetail = getCachedAiConversation(houseId, activeSessionId);
    if (cachedDetail && !activeSessionLoaded) {
      const hydrated = mapConversation(cachedDetail.data);
      setSessions(previous => previous.map(item => (item.id === hydrated.id ? hydrated : item)));
    }

    const needsFetch = !cachedDetail || cachedDetail.isStale || !activeSessionLoaded;
    if (!needsFetch) return;

    let cancelled = false;
    if (!cachedDetail && !activeSessionLoaded) {
      setLoadingDetailId(activeSessionId);
    }
    fetchAiConversationSwr(houseId, activeSessionId, { forceRefresh: Boolean(cachedDetail?.isStale) })
      .then(conversation => {
        if (!cancelled) {
          const loaded = mapConversation(conversation);
          setSessions(previous => previous.map(item => (item.id === loaded.id ? loaded : item)));
        }
      })
      .catch(error => {
        if (!cancelled) setSessionError(error instanceof Error ? error.message : 'Không tải được nội dung hội thoại.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDetailId(current => (current === activeSessionId ? null : current));
        }
      });
    return () => { cancelled = true; };
  }, [houseId, activeSessionId, activeSessionLoaded]);


  // Scroll to bottom on new message
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeSession?.messages, isProcessing]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 44), 120)}px`;
  }, [inputText]);

  // Timer for voice recording
  useEffect(() => {
    let timer: any;
    if (isRecording) {
      timer = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
    } else {
      setRecordingSeconds(0);
    }
    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => () => {
    permissionRequestRef.current += 1;
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* recognition already stopped */ }
      recognitionRef.current = null;
    }
  }, []);

  // Keep timestamps visible in chat, but omit them from spoken feedback.
  const omitDateTimeFromSpeech = (text: string) => text.replace(/\s*\(lúc\s+\d{1,2}:\d{2}(?::\d{2})?\s+\d{1,2}\/\d{1,2}\/\d{4}\)/gi, '');

  // Speech Synthesis helper
  const speakAudio = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(omitDateTimeFromSpeech(text));
      utterance.volume = 0.8;
      utterance.lang = isVI ? 'vi-VN' : 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore
    }
  };

  const resumeVoiceRecognition = () => {
    const recognition = recognitionRef.current;
    if (!recognition || permissionRequestRef.current === 0 || voiceBusyRef.current) return;
    try { recognition.start(); } catch { /* onend retry handles engines that are still transitioning */ }
  };

  // Request microphone access explicitly, then start browser speech recognition.
  // The transcript remains in the composer and is not sent to the assistant or robot.
  const toggleRecording = async () => {
    if (isRecording) {
      permissionRequestRef.current += 1;
      voiceStateRef.current = 'IDLE';
      voiceBusyRef.current = false;
      voiceTurnLockRef.current = false;
      voiceContextRef.current = null;
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* recognition already stopped */ }
      }
      setIsRecording(false);
      setRecognitionStatus('');
      return;
    }

    setRecognitionError('');
    voiceStateRef.current = 'LISTENING';
    voiceTurnLockRef.current = false;
    setTranscriptAlternatives([]);
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      voiceStateRef.current = 'IDLE';
      setRecognitionStatus('');
      setRecognitionError(isVI
        ? 'Trình duyệt này chưa hỗ trợ nhận dạng giọng nói. Bạn có thể nhập nội dung bằng bàn phím.'
        : 'Speech recognition is not supported by this browser. You can type your request instead.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      voiceStateRef.current = 'IDLE';
      setRecognitionStatus('');
      setRecognitionError(isVI
        ? 'Không thể mở microphone. Hãy truy cập trang bằng HTTPS và kiểm tra quyền microphone của trình duyệt.'
        : 'Microphone access is unavailable. Open this page over HTTPS and check your browser microphone permissions.');
      return;
    }

    const requestId = permissionRequestRef.current + 1;
    permissionRequestRef.current = requestId;
    setIsRecording(true);
    setRecognitionStatus(isVI ? 'Đang yêu cầu quyền sử dụng microphone...' : 'Requesting microphone access...');

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      stream = null;
      if (permissionRequestRef.current !== requestId) return;

      const recognition = new SpeechRecognition();
      recognition.lang = isVI ? 'vi-VN' : 'en-US';
      // Keep each browser recognition session one-shot for better compatibility with
      // Chrome's Vietnamese speech service; onend below restarts it while the user waits.
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
      const SpeechRecognitionPhrase = (window as any).SpeechRecognitionPhrase;
      if (isVI && SpeechRecognitionPhrase && 'phrases' in recognition) {
        try {
          const commandVerbs = ['tuần tra', 'kiểm tra', 'đi đến', 'đi tới'];
          const commandTargets = [
            'phòng ngủ một', 'phòng ngủ số một', 'phòng ngủ 1',
            'phòng ngủ hai', 'phòng ngủ số hai', 'phòng ngủ 2',
            'phòng khách', 'phòng bếp', 'wc', 'nhà vệ sinh', 'phòng vệ sinh',
          ];
          const verbNounPhrases = commandVerbs.flatMap(verb => commandTargets.map(target => `${verb} ${target}`));
          const phrases = Array.from(new Set([
            'tuần tra', 'hãy tuần tra', 'robot tuần tra', 'robot hãy tuần tra',
            'bắt đầu tuần tra', 'bắt đầu tuần tra an ninh', 'tuần tra an ninh',
            'cảnh giới', 'bắt đầu cảnh giới', 'giám sát an ninh', 'theo dõi an ninh',
            'kiểm tra', 'kiểm tra an ninh', 'kiểm tra khu vực', 'kiểm tra phòng',
            'kiểm tra cửa', 'kiểm tra cửa chính', 'kiểm tra cảm biến',
            'phát hiện người lạ', 'có người lạ', 'phát hiện xâm nhập', 'cảnh báo xâm nhập',
            'báo cháy', 'phát hiện khói', 'có khói', 'nhiệt độ cao',
            'đi đến', 'đi tới', 'đến', 'tới', 'đưa robot đến', 'đưa robot tới',
            'về trạm sạc', 'đi về trạm sạc', 'quay về trạm sạc',
            'phòng ngủ',
            'phòng ngủ một', 'phòng ngủ số một', 'phòng ngủ 1',
            'phòng ngủ hai', 'phòng ngủ số hai', 'phòng ngủ thứ hai', 'phòng ngủ 2', 'phòng ngủ số 2',
            'tuần tra phòng ngủ',
            'tuần tra phòng ngủ một', 'tuần tra phòng ngủ số một', 'tuần tra phòng ngủ 1',
            'tuần tra phòng ngủ hai', 'tuần tra phòng ngủ số hai', 'tuần tra phòng ngủ thứ hai', 'tuần tra phòng ngủ 2',
            'tuần tra phòng khách', 'tuần tra phòng bếp', 'tuần tra wc', 'tuần tra nhà vệ sinh', 'tuần tra khu vực',
            'kiểm tra phòng ngủ', 'kiểm tra phòng ngủ một', 'kiểm tra phòng ngủ hai', 'kiểm tra phòng ngủ thứ hai',
            'đến phòng ngủ', 'đi tới phòng ngủ', 'đi tới phòng ngủ một', 'đi tới phòng ngủ hai', 'đi tới phòng ngủ thứ hai',
            'phòng khách', 'phòng khách một', 'phòng bếp', 'phòng ăn', 'wc', 'nhà vệ sinh', 'phòng vệ sinh',
            'kiểm tra phòng khách', 'kiểm tra phòng bếp', 'kiểm tra wc', 'kiểm tra nhà vệ sinh',
            ...verbNounPhrases,
          ]));
          recognition.phrases = phrases.map((phrase: string) => {
            const isPatrolPhrase = phrase.includes('tuần tra');
            const isBedroomTwoPhrase = /phòng ngủ (?:số |thứ )?(?:hai|2)/i.test(phrase);
            const isCommandTargetPhrase = /^(tuần tra|kiểm tra|đi đến|đi tới) .+/i.test(phrase);
            const isSecurityPhrase = /an ninh|cảnh giới|kiểm tra|xâm nhập|người lạ|cửa|cảm biến|cháy|khói|giám sát/i.test(phrase);
            return new SpeechRecognitionPhrase(phrase, isPatrolPhrase || isBedroomTwoPhrase ? 6 : isCommandTargetPhrase || isSecurityPhrase ? 5 : 4);
          });
        } catch {
          // Contextual biasing is experimental; ignore setup failures and keep listening.
        }
      }
      let receivedTranscript = false;
      let sessionReceivedTranscript = false;
      let recognitionFailed = false;
      let emptyRestartCount = 0;
      recognition.onstart = () => {
        if (permissionRequestRef.current !== requestId) return;
        setRecognitionStatus(isVI ? 'Đang nghe...' : 'Listening...');
      };
      recognition.onresult = (event: any) => {
        const normalizeTranscript = (value: string) => {
          if (!isVI) return value;
          const patrolMishearing = '(?:tình cha|tình trà|tình chà|tình tra|tuần cha|tuần trà|tuần chà)';
          const isStandalonePatrol = new RegExp(`^${patrolMishearing}$`, 'iu').test(value.trim());
          const hasRobotCommandContext = /(robot|hãy|bắt đầu|cho robot|tuần tra|kiểm tra|đi đến|đi tới)/iu.test(value)
            || new RegExp(`${patrolMishearing}\\s+(?:phòng|khu vực|cửa|an ninh)`, 'iu').test(value);
          if (!isStandalonePatrol && !hasRobotCommandContext && value.trim().toLocaleLowerCase('vi-VN') !== 'phòng ngủ hay') return value;
          return value
            .replace(new RegExp(`(^|[\\s,.;!?])${patrolMishearing}(?=$|[\\s,.;!?])`, 'giu'), '$1tuần tra')
            .replace(/(phòng ngủ(?:\s+(?:số|thứ))?\s+)hay(?=$|[,.;!?])/giu, '$1hai');
        };
        // Each voice interaction is a separate turn. Browser engines may retain
        // earlier final results when the same recognition instance is restarted;
        // only consume the newest result so a follow-up like “xác nhận” is not
        // concatenated with the previous command and mistaken for an unknown intent.
        const latestResult = event.results?.[event.results.length - 1];
        const transcript = normalizeTranscript(String(latestResult?.[0]?.transcript ?? '').trim()).trim();
        if (transcript) {
          receivedTranscript = true;
          sessionReceivedTranscript = true;
          if (!voiceTurnLockRef.current) {
            voiceTurnLockRef.current = true;
            voiceBusyRef.current = true;
            voiceStateRef.current = 'PROCESSING';
            try { recognition.stop(); } catch { /* already ended */ }
            const intent = parseVoiceIntent(transcript);
            const activeVoiceSession = sessionsRef.current.find(session => session.id === activeSessionIdRef.current);
            const savedPendingConfirmation = intent !== 'unknown'
              ? [...(activeVoiceSession?.messages ?? [])].reverse().find(message =>
                  message.sender === 'robot' && message.voiceCommand?.status === 'NEEDS_CONFIRMATION',
                )
              : undefined;
            const context = voiceContextRef.current
              ?? (intent !== 'unknown' ? pendingConfirmationRef.current : null)
              ?? (savedPendingConfirmation?.voiceCommand ? {
                transcript: savedPendingConfirmation.commandTranscript ?? '',
                correlationId: savedPendingConfirmation.correlationId,
                result: savedPendingConfirmation.voiceCommand,
                robotId: savedPendingConfirmation.voiceCommand.robotId
                  ?? savedPendingConfirmation.voiceCommand.activeMission?.robotId
                  ?? undefined,
              } : null);
            if (!context) {
              if (intent !== 'unknown') {
                setRecognitionError(isVI ? 'Không có lệnh nào đang chờ xác nhận.' : 'There is no pending command to confirm.');
                voiceBusyRef.current = false;
                voiceTurnLockRef.current = false;
                voiceStateRef.current = 'LISTENING';
                return;
              }
              void handleSendMessage(transcript, 'VOICE');
            } else {
              const optionMatches = matchSpokenOptions(transcript, context.result.options ?? []);
              const continuation: Parameters<typeof handleSendMessage>[2] = {
                correlationId: context.correlationId ?? context.result.correlationId ?? undefined,
                robotId: context.robotId,
              };
              if (context.result.status === 'NEEDS_CONFIRMATION') {
                continuation.confirmed = intent === 'yes';
                continuation.prepareOnly = true;
              }
              else if (context.result.status === 'NEEDS_CANCELLATION_CONFIRMATION') {
                continuation.cancelMissionId = context.cancelMissionId ?? context.result.activeMission?.id;
                continuation.cancelConfirmed = intent === 'yes';
                continuation.cancelDeclined = intent === 'no';
              } else if (context.result.intent === 'SPEAK_TEXT' && !context.speechText) {
                continuation.speechText = transcript;
              } else if (optionMatches.length === 1) {
                const option = optionMatches[0];
                if (option.type === 'ROBOT') continuation.robotId = Number(option.id.replace(/^ROBOT:/, ''));
                else continuation.selectedOptionId = option.id;
              } else if (optionMatches.length > 1) {
                const ordered = optionMatches.map(option => ({ option, at: normalizeSpokenText(transcript).indexOf(normalizeSpokenText(option.label)) }))
                  .sort((a, b) => a.at - b.at);
                const unique = ordered.every(item => item.at >= 0) && ordered.length <= 12
                  && new Set(ordered.map(item => item.option.id)).size === ordered.length;
                if (!unique || ordered.some(item => item.option.type === 'ROBOT')) {
                  setRecognitionError(isVI ? 'Tên vừa nói khớp nhiều lựa chọn. Hãy nói rõ tên đầy đủ hoặc dùng lựa chọn trên màn hình.' : 'That name matches multiple options. Say the full name or use the on-screen choices.');
                  voiceBusyRef.current = false;
                  voiceTurnLockRef.current = false;
                  voiceStateRef.current = 'LISTENING';
                  return;
                }
                continuation.selectedOptionIds = ordered.map(item => item.option.id);
              } else if (context.result.options?.length) {
                setRecognitionError(isVI ? 'Chưa khớp được lựa chọn. Hãy nói lại đúng tên trong danh sách.' : 'Could not match an option. Please say a name from the list.');
                voiceBusyRef.current = false;
                voiceTurnLockRef.current = false;
                voiceStateRef.current = 'LISTENING';
                return;
              }
              void handleSendMessage(context.transcript, 'VOICE', continuation);
            }
          }
          const alternatives = latestResult
            ? Array.from(latestResult as ArrayLike<any>)
                .map(result => normalizeTranscript(String(result?.transcript ?? '').trim()))
                .filter((text, index, all) => Boolean(text) && all.indexOf(text) === index)
                .slice(0, 3)
            : [];
          setTranscriptAlternatives(alternatives.length > 1 ? alternatives : []);
          setRecognitionStatus(isVI ? 'Đã nhận dạng, vẫn đang nghe...' : 'Speech recognized; still listening...');
        }
      };
      recognition.onerror = (event: any) => {
        if (permissionRequestRef.current !== requestId) return;
        const messages: Record<string, [string, string]> = {
          'not-allowed': [
            'Microphone đang bị chặn. Hãy bấm biểu tượng cài đặt bên trái địa chỉ trang, cho phép Microphone rồi tải lại trang.',
            'Microphone access is blocked. Open the site settings beside the address bar, allow Microphone, then reload the page.',
          ],
          'service-not-allowed': [
            'Dịch vụ nhận dạng giọng nói hiện không khả dụng.',
            'The speech recognition service is unavailable.',
          ],
          'audio-capture': [
            'Không tìm thấy microphone hoặc microphone đang không hoạt động.',
            'No microphone was found or the microphone is unavailable.',
          ],
          'no-speech': [
            'Chưa nhận được giọng nói. Hãy thử nói lại gần microphone hơn.',
            'No speech was detected. Try speaking closer to the microphone.',
          ],
          network: [
            'Không kết nối được dịch vụ nhận dạng giọng nói. Hãy kiểm tra mạng rồi thử lại.',
            'Could not reach the speech recognition service. Check your connection and try again.',
          ],
          'language-not-supported': [
            'Trình duyệt không hỗ trợ nhận dạng cho ngôn ngữ đang chọn.',
            'The selected language is not supported by this browser.',
          ],
        };
        const error = String(event.error ?? '');
        if (error) console.warn('[voice-recognition] SpeechRecognition error:', error, event.message ?? '');
        if (error === 'phrases-not-supported') {
          // Some engines expose `phrases` but do not support contextual biasing in their model.
          // Clear the hints and let the normal one-shot retry continue.
          try { recognition.phrases = []; } catch { /* property may be read-only */ }
          setRecognitionStatus(isVI ? 'Đang nghe...' : 'Listening...');
          return;
        }
        if (error === 'no-speech') {
          setRecognitionStatus(isVI ? 'Chưa nghe thấy tiếng nói; bạn cứ nói khi sẵn sàng...' : 'No speech yet; speak whenever you are ready...');
          return;
        }
        recognitionFailed = true;
        const message = messages[error];
        if (error !== 'aborted') {
          const diagnosticCode = error ? ` (${error})` : '';
          setRecognitionError(message ? message[isVI ? 0 : 1] : (isVI
            ? 'Không nhận dạng được giọng nói. Hãy thử lại hoặc nhập bằng bàn phím.'
            : `Speech could not be recognized${diagnosticCode}. Try again or type your request.`));
        }
        setRecognitionStatus('');
        setIsRecording(false);
      };
      recognition.onend = () => {
        if (permissionRequestRef.current !== requestId) {
          if (recognitionRef.current === recognition) recognitionRef.current = null;
          return;
        }
        if (voiceBusyRef.current) return;
        if (!recognitionFailed) {
          if (sessionReceivedTranscript) {
            emptyRestartCount = 0;
          } else {
            emptyRestartCount += 1;
          }
          sessionReceivedTranscript = false;

          if (emptyRestartCount > 8) {
            setRecognitionError(receivedTranscript
              ? (isVI
                ? 'Microphone đã tạm dừng sau thời gian dài im lặng. Bấm microphone để nghe tiếp.'
                : 'Listening paused after a long silence. Click the microphone to continue.')
              : (isVI
                ? 'Microphone đã bật nhưng trình duyệt không trả về văn bản. Hãy kiểm tra kết nối mạng, nói rõ hơn và thử lại.'
                : 'The microphone opened, but the browser returned no transcript. Check your connection, speak clearly, and try again.'));
            setRecognitionStatus('');
            setIsRecording(false);
            if (recognitionRef.current === recognition) recognitionRef.current = null;
            return;
          }

          setRecognitionStatus(isVI ? 'Đang nghe... Bạn có thể nói ngay khi sẵn sàng.' : 'Listening... Speak whenever you are ready.');
          window.setTimeout(() => {
            if (permissionRequestRef.current !== requestId) return;
            try {
              recognition.start();
            } catch {
              recognitionFailed = true;
              setRecognitionStatus('');
              setIsRecording(false);
              setRecognitionError(isVI
                ? 'Không thể tiếp tục nghe. Hãy bấm microphone để thử lại.'
                : 'Listening stopped unexpectedly. Click the microphone to try again.');
              if (recognitionRef.current === recognition) recognitionRef.current = null;
            }
          }, 300);
          return;
        }
        setRecognitionStatus('');
        setIsRecording(false);
        if (recognitionRef.current === recognition) recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (error: any) {
      stream?.getTracks().forEach(track => track.stop());
      if (permissionRequestRef.current !== requestId) return;
      recognitionRef.current = null;
      setIsRecording(false);
      setRecognitionStatus('');
      const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
      setRecognitionError(denied ? (isVI
        ? 'Microphone đang bị chặn. Hãy bấm biểu tượng cài đặt bên trái địa chỉ trang, cho phép Microphone rồi tải lại trang.'
        : 'Microphone access is blocked. Open the site settings beside the address bar, allow Microphone, then reload the page.') : (isVI
        ? 'Không thể bắt đầu thu giọng nói. Hãy kiểm tra microphone rồi thử lại.'
        : 'Could not start voice capture. Check your microphone and try again.'));
    }
  };
  // Store each side of the exchange before/after the voice command request.
  const handleSendMessage = async (
    textToSend?: string,
    usedInputType?: CommandInputType,
    continuation?: { confirmed?: boolean; selectedOptionId?: string; selectedOptionIds?: string[]; robotId?: number; speechText?: string; displayText?: string; prepareOnly?: boolean; correlationId?: string; cancelMissionId?: number; cancelConfirmed?: boolean; cancelDeclined?: boolean },
  ) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || !houseId || creatingSession || isProcessing) return;

    const actualInputType = usedInputType ?? inputType;
    const correlationId = continuation?.correlationId ?? (typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID() : `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    const userMessage: ChatMessage = {
      id: `pending-user-${Date.now()}`,
      sender: 'user',
      text: continuation?.displayText ?? text,
      timestamp: new Date().toISOString(),
      inputType: actualInputType,
    };

    setInputText('');
    setTranscriptAlternatives([]);
    setSessionError('');
    setIsProcessing(true);
    setProcessingLabel(isVI ? 'Đang phân tích yêu cầu…' : 'Analyzing request…');

    let conversationId = activeSession?.id ?? '';
    if (!conversationId) {
      const pendingId = `pending-${Date.now()}`;
      const draftTitle = isVI ? 'Cuộc trò chuyện mới' : 'New command session';
      const pendingSession: ConversationSession = {
        id: pendingId,
        title: draftTitle,
        createdAt: userMessage.timestamp,
        messages: [userMessage],
        lastMessage: userMessage.text,
        loaded: true,
      };
      setCreatingSession(true);
      setSessions(previous => [pendingSession, ...previous]);
      setActiveSessionId(pendingId);
      try {
        const created = await createAiConversation(houseId, draftTitle);
        const createdId = String(created.id);
        conversationId = createdId;
        setSessions(previous => previous.map(session => (
          session.id === pendingId
            ? {
                ...mapConversation(created),
                messages: [userMessage],
                lastMessage: userMessage.text,
                loaded: true,
              }
            : session
        )));
        setActiveSessionId(createdId);
        activeSessionIdRef.current = createdId;
      } catch (error) {
        setSessions(previous => previous.filter(item => item.id !== pendingId));
        setActiveSessionId('');
        setInputText(textToSend === undefined ? text : '');
        setSessionError(error instanceof Error ? error.message : (isVI ? 'Không thể tạo cuộc trò chuyện mới.' : 'Could not create a conversation.'));
        setIsProcessing(false);
        return;
      } finally {
        setCreatingSession(false);
      }
    } else {
      setSessions(previous => previous.map(session => session.id === conversationId
        ? { ...session, messages: [...session.messages, userMessage], lastMessage: userMessage.text, loaded: true }
        : session));
    }

    const userPersistence = appendAiConversationMessage(houseId, conversationId, {
      sender: 'USER',
      text: userMessage.text,
      inputType: actualInputType,
      metadata: {
        commandTranscript: text,
        selectedOptionId: continuation?.selectedOptionId,
        selectedOptionIds: continuation?.selectedOptionIds ?? [],
        confirmed: continuation?.confirmed ?? false,
        robotId: continuation?.robotId,
        speechText: continuation?.speechText,
        correlationId,
      },
    }).then(savedUser => {
        const persistedUser = mapMessage(savedUser.messages[0]);
        setSessions(previous => previous.map(session => {
          if (session.id !== conversationId) return session;
          const messages = session.messages.map(message => message.id === userMessage.id ? persistedUser : message);
          return { ...session, title: savedUser.title, createdAt: savedUser.updatedAt || savedUser.createdAt, messages, lastMessage: messages[messages.length - 1]?.text };
        }));
        return persistedUser;
      }).catch(error => {
        setSessionError(error instanceof Error ? error.message : (isVI ? 'Không thể lưu cuộc trò chuyện.' : 'Could not save the conversation.'));
        return null;
      });

    let localizationProgressId: string | null = null;
    const localizationRequestIds: string[] = [];
    let currentCommandStage: VoiceCommandStage = 'ANALYZING';
    const showLocalizationProgress = (message: string, stage: VoiceCommandStage) => {
      setProcessingLabel(message);
      currentCommandStage = stage;
      const timestamp = new Date().toISOString();
      if (!localizationProgressId) localizationProgressId = `localization-progress-${Date.now()}`;
      const progressMessage: ChatMessage = {
        id: localizationProgressId,
        sender: 'robot',
        text: message,
        timestamp,
        inputType: actualInputType,
        commandTranscript: text,
        commandStage: stage,
        correlationId,
      };
      setSessions(previous => previous.map(session => {
        if (session.id !== conversationId) return session;
        const exists = session.messages.some(item => item.id === localizationProgressId);
        const messages = exists
          ? session.messages.map(item => item.id === localizationProgressId ? progressMessage : item)
          : [...session.messages, progressMessage];
        return { ...session, messages, lastMessage: message };
      }));
    };

    let resolvedRobotId = continuation?.robotId;
    try {
      let result: VoiceCommandResult;
      try {
        // Resolve the single registered Robot from the house registry. Telemetry
        // can be empty until the Robot reports status, so it is not a reliable source here.
        if (actualInputType === 'VOICE' && !resolvedRobotId) {
          try {
            const registeredRobots = await robotApi.listHouseRobots(houseId);
            if (registeredRobots.length === 1) resolvedRobotId = registeredRobots[0].robotId;
          } catch { /* Let command analysis proceed; the backend may resolve it. */ }
        }
        result = await analyzeVoiceCommand(houseId, {
          transcript: text,
          confirmed: continuation?.confirmed ?? false,
          selectedOptionId: continuation?.selectedOptionId,
          selectedOptionIds: continuation?.selectedOptionIds,
          robotId: resolvedRobotId,
          speechText: continuation?.speechText,
          prepareOnly: continuation?.prepareOnly ?? !continuation?.confirmed,
          correlationId,
          cancelMissionId: continuation?.cancelMissionId,
          cancelConfirmed: continuation?.cancelConfirmed,
          cancelDeclined: continuation?.cancelDeclined,
        });
        if (result.status === 'CANCELLATION_PENDING') {
          const missionId = result.missionId;
          if (!missionId || !continuation?.cancelConfirmed) throw new Error('Không có yêu cầu hủy đã được xác nhận cho nhiệm vụ hiện tại.');
          showLocalizationProgress(isVI ? `Đang chờ Robot dừng nhiệm vụ “${result.activeMission?.name ?? ''}”…` : `Waiting for Robot to stop “${result.activeMission?.name ?? 'current mission'}”…`, 'CANCELLING');
          await waitForMissionCancellation(missionId, mission => {
            showLocalizationProgress(
              isVI
                ? `Đang chờ Robot dừng nhiệm vụ “${mission.name}”… (${formatMissionStatusForUser(mission.status, true)})`
                : `Waiting for “${mission.name}” to stop… (${formatMissionStatusForUser(mission.status, false)})`,
              'CANCELLING',
            );
          });
          showLocalizationProgress(isVI ? 'Nhiệm vụ cũ đã hủy. Đang chuẩn bị lệnh mới…' : 'Previous mission canceled. Preparing the new command…', 'CANCELLATION_CONFIRMED');
          result = await analyzeVoiceCommand(houseId, {
            transcript: text,
            confirmed: continuation?.confirmed ?? false,
            selectedOptionId: continuation?.selectedOptionId,
            selectedOptionIds: continuation?.selectedOptionIds,
            robotId: resolvedRobotId,
            speechText: continuation?.speechText,
            prepareOnly: true,
            correlationId,
            cancelMissionId: missionId,
            cancelConfirmed: true,
          });
        }
        if (result.status === 'READY_FOR_LOCALIZATION') {
          let robotId = resolvedRobotId ?? result.robotId ?? undefined;
          if (!robotId) {
            const registeredRobots = await robotApi.listHouseRobots(houseId);
            if (registeredRobots.length === 1) robotId = registeredRobots[0].robotId;
          }
          if (!robotId) throw new Error('Chưa xác định được Robot để định vị.');
          showLocalizationProgress(isVI ? 'Đang tự xác định vị trí Robot…' : 'Automatically locating the Robot…', 'LOCALIZING');
          const autoRequest = await navigationApi.autoLocalize(houseId, robotId);
          localizationRequestIds.push(autoRequest.requestId);
          const autoAck = await waitForLocalizationAck(houseId, robotId, autoRequest);
          if (autoAck.status !== 'ACCEPTED' || autoAck.code !== 'AUTO_LOCALIZE_PUBLISHED') {
            const reason = codeMessage(autoAck.code, isVI);
            throw new Error(
              reason ?? (isVI
                ? 'Robot chưa tự xác định được vị trí. Vui lòng thử lại hoặc đặt lại vị trí trên bản đồ.'
                : 'The robot could not find its location automatically. Please try again.'),
            );
          }
          showLocalizationProgress(isVI ? 'Đang xác nhận kết quả định vị…' : 'Confirming localization…', 'LOCALIZING');
          let localizationConfirmed = false;
          let confirmationCode: string | null = null;
          const confirmDeadline = Date.now() + 20_000;
          while (!localizationConfirmed && Date.now() < confirmDeadline) {
            const confirmRequest = await navigationApi.confirmLocalization(houseId, robotId);
            localizationRequestIds.push(confirmRequest.requestId);
            const confirmAck = await waitForLocalizationAck(houseId, robotId, confirmRequest);
            confirmationCode = confirmAck.code;
            if (confirmAck.status === 'ACCEPTED' && confirmationCode === 'LOCALIZATION_CONFIRMED') {
              localizationConfirmed = true;
              break;
            }
            if (confirmAck.status !== 'REJECTED' || confirmationCode !== 'LOCALIZATION_UNCERTAIN') {
              const reason = codeMessage(confirmationCode, isVI);
              throw new Error(
                reason ?? (isVI
                  ? 'Robot chưa xác nhận được vị trí chính xác trên bản đồ. Vui lòng thử lại.'
                  : 'The robot could not confirm its position on the map. Please try again.'),
              );
            }
            showLocalizationProgress(
              isVI
                ? 'Robot đang ổn định lại vị trí trên bản đồ; vui lòng chờ thêm chút…'
                : 'Robot is stabilizing its position on the map; checking again…',
              'LOCALIZING',
            );
            await new Promise(resolve => window.setTimeout(resolve, 1000));
          }
          if (!localizationConfirmed) {
            const reason = codeMessage(confirmationCode, isVI);
            throw new Error(
              reason ?? (isVI
                ? 'Robot chưa kịp xác định vị trí trong thời gian cho phép. Vui lòng thử lại.'
                : 'The robot could not confirm its position in time. Please try again.'),
            );
          }
          resolvedRobotId = robotId;
          showLocalizationProgress(
            isVI ? 'Đã xác nhận vị trí. Đang gửi lệnh cho Robot…' : 'Location confirmed. Sending command to Robot…',
            'LOCALIZATION_CONFIRMED',
          );
          result = await analyzeVoiceCommand(houseId, {
            transcript: text,
            confirmed: true,
            selectedOptionId: continuation?.selectedOptionId,
            selectedOptionIds: continuation?.selectedOptionIds,
            robotId,
            speechText: continuation?.speechText,
            prepareOnly: false,
            correlationId,
          });
        }
      } catch (error) {
        await userPersistence;
        const message = error instanceof Error ? error.message : (isVI ? 'Không thể gửi yêu cầu. Vui lòng thử lại.' : 'Could not send the command. Please try again.');
        const failedMessage: ChatMessage = {
          id: localizationProgressId ?? `pending-assistant-${Date.now()}`,
          sender: 'robot',
          text: message,
          timestamp: new Date().toISOString(),
          inputType: actualInputType,
          commandTranscript: text,
          commandError: message,
          commandStage: 'FAILED',
          correlationId,
        };
        try {
          const savedFailure = await appendAiConversationMessage(houseId, conversationId, {
            sender: 'ASSISTANT', text: message, inputType: actualInputType,
            metadata: { commandTranscript: text, commandError: message, commandStage: 'FAILED', correlationId },
          });
          const persistedFailure = mapMessage(savedFailure.messages[0]);
          setSessions(previous => previous.map(session => {
            if (session.id !== conversationId) return session;
            const exists = session.messages.some(item => item.id === localizationProgressId);
            const messages = exists
              ? session.messages.map(item => item.id === localizationProgressId ? persistedFailure : item)
              : [...session.messages, persistedFailure];
            return { ...session, title: savedFailure.title, createdAt: savedFailure.updatedAt || savedFailure.createdAt, messages, lastMessage: persistedFailure.text };
          }));
        } catch {
          setSessions(previous => previous.map(session => {
            if (session.id !== conversationId) return session;
            const exists = session.messages.some(item => item.id === localizationProgressId);
            const messages = exists
              ? session.messages.map(item => item.id === localizationProgressId ? failedMessage : item)
              : [...session.messages, failedMessage];
            return { ...session, messages, lastMessage: failedMessage.text };
          }));
          setSessionError(isVI ? 'Chưa lưu được phản hồi vào lịch sử trò chuyện.' : 'The response could not be saved to the database.');
        }
        return;
      }

      // Attach only Backend telemetry for the command's Robot; never infer a pose from the target/map.
      let locationRobotId = resolvedRobotId ?? result.robotId ?? result.activeMission?.robotId ?? null;
      if (!locationRobotId && result.missionId) {
        try { locationRobotId = (await missionApi.get(result.missionId)).robotId; } catch { /* location is supplementary */ }
      }
      if (locationRobotId) {
        try {
          const status = (await robotApi.listHouseRobotStatus(houseId)).find(item => item.robotId === locationRobotId);
          result.message = `${result.message}\n\n${formatRobotPosition(status, isVI)}`;
        } catch {
          result.message = `${result.message}\n\n${isVI ? 'Chưa cập nhật được vị trí hiện tại của Robot.' : 'Could not refresh the robot’s current position.'}`;
        }
      }

      const robotMessage: ChatMessage = {
        id: localizationProgressId ?? `pending-assistant-${Date.now()}`,
        sender: 'robot',
        text: result.message,
        timestamp: new Date().toISOString(),
        inputType: actualInputType,
        audioFeedback: result.message,
        voiceCommand: result,
        selectedOptionIds: continuation?.selectedOptionIds,
        commandTranscript: text,
        commandStage: result.stage ?? (result.executionState === 'RUNNING' || result.executionState === 'QUEUED' ? 'EXECUTING' : currentCommandStage),
        controlStatus: voiceControlStatus(result),
        correlationId,
        localizationRequestIds,
      };
      const pendingVoice = ['NEEDS_CLARIFICATION', 'NEEDS_CONFIRMATION', 'NEEDS_CANCELLATION_CONFIRMATION'].includes(result.status);
      const nextVoiceContext = pendingVoice ? {
        transcript: text,
        correlationId,
        result,
        robotId: resolvedRobotId ?? result.robotId ?? result.activeMission?.robotId,
        speechText: continuation?.speechText ?? result.speechText ?? undefined,
        cancelMissionId: continuation?.cancelMissionId ?? result.activeMission?.id,
      } : null;
      voiceContextRef.current = nextVoiceContext;
      if (result.status === 'NEEDS_CONFIRMATION') pendingConfirmationRef.current = nextVoiceContext;
      else if (pendingConfirmationRef.current && actualInputType === 'VOICE') pendingConfirmationRef.current = null;
      voiceStateRef.current = result.status === 'NEEDS_CONFIRMATION' ? 'AWAITING_CONFIRMATION'
        : result.status === 'NEEDS_CANCELLATION_CONFIRMATION' ? 'AWAITING_CANCELLATION'
          : pendingVoice ? (result.options?.some(option => option.type === 'ROBOT') ? 'AWAITING_ROBOT' : 'AWAITING_LOCATION') : 'LISTENING';
      setSessions(previous => previous.map(session => {
        if (session.id !== conversationId) return session;
        const exists = session.messages.some(item => item.id === localizationProgressId);
        const messages = exists
          ? session.messages.map(item => item.id === localizationProgressId ? robotMessage : item)
          : [...session.messages, robotMessage];
        return { ...session, messages, lastMessage: robotMessage.text };
      }));
      await userPersistence;
      if (actualInputType === 'VOICE' && result.message && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(omitDateTimeFromSpeech(result.message).slice(0, 240));
        utterance.lang = isVI ? 'vi-VN' : 'en-US';
        utterance.onend = () => resumeVoiceRecognition();
        window.speechSynthesis.speak(utterance);
      }
      try {
        const savedAssistant = await appendAiConversationMessage(houseId, conversationId, {
          sender: 'ASSISTANT',
          text: result.message,
          inputType: actualInputType,
          metadata: {
            audioFeedback: result.message,
            voiceCommand: result,
            selectedOptionIds: continuation?.selectedOptionIds ?? [],
            commandTranscript: text,
            commandStage: robotMessage.commandStage,
            controlStatus: robotMessage.controlStatus,
            correlationId,
            localizationRequestIds,
          },
        });
        const persistedAssistant = mapMessage(savedAssistant.messages[0]);
        setSessions(previous => previous.map(session => {
          if (session.id !== conversationId) return session;
          const messages = session.messages.map(message => message.id === robotMessage.id ? persistedAssistant : message);
          return { ...session, title: savedAssistant.title, createdAt: savedAssistant.updatedAt || savedAssistant.createdAt, messages, lastMessage: messages[messages.length - 1]?.text };
        }));
        if (result.intent === 'SPEAK_TEXT') {
          setSpeechDrafts(previous => ({ ...previous, [persistedAssistant.id]: result.speechText ?? '' }));
        }
      } catch {
        setSessionError(isVI ? 'Yêu cầu đã được xử lý nhưng chưa lưu được phản hồi.' : 'The command was processed, but its response could not be saved.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : (isVI ? 'Không thể lưu cuộc trò chuyện.' : 'Could not save the conversation.');
      setSessionError(message);
    } finally {
      setIsProcessing(false);
        setProcessingLabel('');
      if (actualInputType === 'VOICE') {
        voiceBusyRef.current = false;
        voiceTurnLockRef.current = false;
        if (!window.speechSynthesis?.speaking) resumeVoiceRecognition();
      }
    }
  };

  // Enter ChatGPT-style Draft New Chat mode without creating an empty row on the server until the first message is sent.
  const handleNewSession = () => {
    if (!houseId || creatingSession || isProcessing) return;
    setSessionError('');
    setActiveSessionId('');
    clearCachedActiveAiSessionId(houseId);
    window.requestAnimationFrame(() => composerRef.current?.focus());
  };

  const showToast = (text: string, isError = false) => {
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage({ text, isError });
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToastMessage(null);
      }, 3500);
    }
  };

  useEffect(() => () => {
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
  }, []);

  // Open delete confirmation modal without removing immediately.
  const requestDeleteSession = (session: ConversationSession, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!houseId || deletingSessionId) return;
    setSessionError('');
    setPendingDeleteSession(session);
  };

  // Confirm and delete the conversation and its stored messages, then notify via toast.
  const handleConfirmDeleteSession = async () => {
    if (!houseId || !pendingDeleteSession || deletingSessionId) return;
    const target = pendingDeleteSession;
    setSessionError('');
    setDeletingSessionId(target.id);
    try {
      await deleteAiConversation(houseId, target.id);
      setSessions(previous => previous.filter(session => session.id !== target.id));
      if (activeSessionId === target.id) {
        setActiveSessionId('');
        clearCachedActiveAiSessionId(houseId);
      }
      setPendingDeleteSession(null);
      showToast(isVI ? 'Đã xóa cuộc trò chuyện.' : 'Command session deleted.');
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : (isVI ? 'Không thể xóa cuộc trò chuyện.' : 'Could not delete the conversation.');
      setSessionError(message);
      setPendingDeleteSession(null);
      showToast(message, true);
    } finally {
      setDeletingSessionId(null);
    }
  };

  // Filter sessions & progressive pagination (5 initial -> 1-time "+10" button -> scroll "+10")
  useEffect(() => {
    setVisibleSessionLimit(INITIAL_VISIBLE_SESSIONS);
    setSessionAutoScrollEnabled(false);
  }, [houseId, searchQuery]);

  const filteredSessions = sessions.filter(s =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.lastMessage?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) || s.messages.some(m => m.text.toLowerCase().includes(searchQuery.toLowerCase()))
  );
  const visibleSessions = filteredSessions.slice(0, visibleSessionLimit);
  const remainingSessionsCount = Math.max(0, filteredSessions.length - visibleSessions.length);
  const hasMoreSessions = remainingSessionsCount > 0;

  const handleShowMoreSessions = () => {
    setVisibleSessionLimit(prev => computeNextSessionLimit(prev, filteredSessions.length));
    setSessionAutoScrollEnabled(true);
  };

  const handleSessionsScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (!sessionAutoScrollEnabled || !hasMoreSessions) return;
    const target = event.currentTarget;
    if (target.scrollHeight - target.scrollTop - target.clientHeight <= 40) {
      setVisibleSessionLimit(prev => computeNextSessionLimit(prev, filteredSessions.length));
    }
  };

  const quickCommandTemplates = isVI
    ? [
        { label: 'Tuần tra...', text: 'tuần tra ' },
        { label: 'Kiểm tra...', text: 'kiểm tra ' },
        { label: 'Đi đến...', text: 'đi đến ' },
        { label: 'Về trạm sạc', text: 'về trạm sạc' },
        { label: 'Nói qua loa', text: 'nói qua loa' },
      ]
    : [
        { label: 'Patrol...', text: 'patrol ' },
        { label: 'Inspect...', text: 'inspect ' },
        { label: 'Go to...', text: 'go to ' },
        { label: 'Return to dock', text: 'return to dock' },
        { label: 'Speak on speaker', text: 'speak ' },
      ];

  return (
    <div className="h-full min-h-0 flex flex-col mx-auto max-w-[1700px] p-3 lg:p-5 overflow-hidden" data-testid="ai-assistant-page">
      <h1 className="sr-only">{isVI ? 'Trung Tâm Ra Lệnh Robot' : 'Robot Command Center'}</h1>

      {/* Main Workspace Layout (Sidebar + Command Area) */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[320px_minmax(0,1fr)] gap-4 lg:gap-5 items-stretch">
        
        {/* Left Column: Lịch Sử Lệnh (Command History) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col shrink-0 max-h-[200px] lg:max-h-none lg:h-full">
          {/* Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-2">
              <History className="w-4 h-4 text-purple-600" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                {isVI ? 'Lịch Sử Lệnh' : 'Command History'}
              </h2>
              {(!hasLoadedOnce || loadingSessions) && houseId ? (
                <ShimmerBlock className="h-4 w-7 rounded-md" />
              ) : sessions.length > 0 ? (
                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
                  {sessions.length}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={handleNewSession}
              disabled={creatingSession}
              className="px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center space-x-1 transition cursor-pointer border border-purple-200"
              title={isVI ? 'Tạo cuộc trò chuyện mới' : 'New session'}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isVI ? 'Tạo Mới' : 'New'}</span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-slate-100 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={isVI ? 'Tìm cuộc trò chuyện...' : 'Search commands...'}
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-purple-500 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 p-0.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                  aria-label={isVI ? 'Xóa tìm kiếm' : 'Clear search'}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            {sessionError && <p role="alert" className="mt-2 text-[11px] text-rose-600">{sessionError}</p>}
          </div>

          {/* Sessions List */}
          <div
            onScroll={handleSessionsScroll}
            className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5"
          >
            {(!hasLoadedOnce || loadingSessions) && houseId ? (
              <CommandSessionListSkeleton
                rows={5}
                ariaLabel={isVI ? 'Đang tải lịch sử lệnh...' : 'Loading command history...'}
              />
            ) : hasLoadedOnce && !loadingSessions && filteredSessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isVI ? 'Không tìm thấy cuộc trò chuyện nào' : 'No command sessions found'}
              </div>
            ) : (
              <>
                {visibleSessions.map(session => {
                  const isActive = session.id === activeSession?.id;
                  const lastMsg = session.messages[session.messages.length - 1];
                  const sessionTimeLabel = formatSmartTimestamp(session.createdAt, isVI);
                  return (
                    <div
                      key={session.id}
                      onClick={() => setActiveSessionId(session.id)}
                      onMouseEnter={() => {
                        if (houseId && !session.loaded) {
                          prefetchAiConversation(houseId, session.id);
                        }
                      }}
                      className={`group relative p-3 rounded-2xl transition cursor-pointer border ${
                        isActive
                          ? 'bg-purple-50/70 border-purple-300 text-slate-900 shadow-2xs'
                          : 'bg-white hover:bg-slate-50 border-slate-100 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
                          {sessionTimeLabel}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => requestDeleteSession(session, e)}
                          className="p-1 -m-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer shrink-0"
                          title={isVI ? 'Xóa cuộc trò chuyện' : 'Delete session'}
                          aria-label={isVI ? `Xóa cuộc trò chuyện ${session.title}` : `Delete session ${session.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <h3 className="text-xs font-bold text-slate-900 truncate">
                        {session.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {lastMsg ? lastMsg.text : (session.lastMessage || (isVI ? 'Chưa có tin nhắn' : 'No messages yet'))}
                      </p>
                    </div>
                  );
                })}
                {hasMoreSessions && !sessionAutoScrollEnabled && (
                  <button
                    type="button"
                    onClick={handleShowMoreSessions}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-slate-500 hover:text-purple-700 hover:bg-purple-50/60 transition cursor-pointer"
                  >
                    {isVI
                      ? `Hiển thị thêm (${remainingSessionsCount})`
                      : `Show ${remainingSessionsCount} More`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Column: Khung Điều Lệnh Trực Tiếp (Active Command Panel) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col flex-1 min-h-0 h-full">
          
          {/* Chat Top Bar */}
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="relative shrink-0">
                <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <Bot className="w-5 h-5" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
              </div>
              <div className="min-w-0">
                {Boolean(activeSessionId) && !activeSession ? (
                  <div className="space-y-1.5">
                    <ShimmerBlock className="h-4 w-40 rounded-md" />
                    <ShimmerBlock className="h-3 w-52 max-w-full rounded-md" />
                  </div>
                ) : (
                  <>
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                      {activeSession?.title || (isVI ? 'Cuộc trò chuyện mới' : 'New command session')}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      {isVI ? 'Trợ lý điều khiển robot thông minh' : 'HSMIBot Command & Dispatch'}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                isProcessing
                  ? 'bg-purple-50 border-purple-200 text-purple-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}>
                <span className={`w-2 h-2 rounded-full ${isProcessing ? 'bg-purple-500 animate-pulse' : 'bg-emerald-500'}`} />
                <span>
                  {isProcessing
                    ? (isVI ? 'Đang gửi lệnh...' : 'Dispatching...')
                    : (isVI ? 'Sẵn sàng' : 'Ready')}
                </span>
              </span>
              {activeSession ? (
                activeSession.loaded ? (
                  <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-500 tabular-nums">
                    {activeSession.messages.length} {isVI ? 'lượt' : 'msgs'}
                  </span>
                ) : (
                  <ShimmerBlock className="hidden sm:inline-block h-6 w-14 rounded-full" />
                )
              ) : null}
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/30">
            {/* Skeleton Shimmer only while loading a selected historical conversation */}
            {houseId && Boolean(activeSessionId) && (!activeSession || !activeSession.loaded || (loadingDetailId !== null && loadingDetailId === activeSessionId)) && (
              <CommandMessagesSkeleton
                rows={4}
                ariaLabel={isVI ? 'Đang tải nội dung hội thoại...' : 'Loading conversation messages...'}
              />
            )}
            {/* Empty / Draft New Chat Placeholder */}
            {((!activeSessionId && !activeSession) || (activeSession && activeSession.loaded && activeSession.messages.length === 0 && loadingDetailId !== activeSession.id)) && (
              <div className="py-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 mx-auto flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">
                  {isVI ? 'Sẵn sàng nhận lệnh điều khiển' : 'Ready for robot commands'}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {isVI 
                    ? 'Nhấn vào micro để nói hoặc nhập lệnh điều khiển bên dưới (tuần tra, kiểm tra, đi đến, phát loa).'
                    : 'Click microphone to speak or type a command below (patrol, inspect, go to, speak).'}
                </p>
              </div>
            )}

            {/* Message List */}
            {activeSession?.messages.map((msg, msgIndex) => {
              const isUser = msg.sender === 'user';
              const dayKey = getLocalDayKey(msg.timestamp);
              const prevDayKey = msgIndex > 0 ? getLocalDayKey(activeSession.messages[msgIndex - 1].timestamp) : '';
              const dayDivider = dayKey && dayKey !== prevDayKey ? formatDayDividerLabel(msg.timestamp, isVI) : '';
              const formattedTime = formatSmartTimestamp(msg.timestamp, isVI);
              const voiceOptions = msg.voiceCommand?.options ?? [];
              const robotOptions = voiceOptions.filter(option => option.type === 'ROBOT');
              const zoneOptions = voiceOptions.filter(option => option.type === 'ZONE');
              const endpointOptions = voiceOptions.filter(option => option.type === 'ENDPOINT');
              const selectedLocations = locationSelections[msg.id] ?? msg.selectedOptionIds ?? [];
              const toggleLocation = (optionId: string, optionType: 'ZONE' | 'ENDPOINT') => {
                setLocationSelections(previous => {
                  const current = previous[msg.id] ?? [];
                  const selected = current.includes(optionId);
                  if (optionType === 'ZONE') {
                    const childIds = new Set(endpointOptions.filter(option => option.parentZoneId === optionId).map(option => option.id));
                    const withoutChildren = current.filter(id => !childIds.has(id));
                    return { ...previous, [msg.id]: selected ? withoutChildren.filter(id => id !== optionId) : [...withoutChildren, optionId] };
                  }
                  const parentZoneSelected = zoneOptions.some(zone => zone.id === endpointOptions.find(option => option.id === optionId)?.parentZoneId && current.includes(zone.id));
                  if (parentZoneSelected) return previous;
                  return { ...previous, [msg.id]: selected ? current.filter(id => id !== optionId) : [...current, optionId] };
                });
              };
              return (
                <React.Fragment key={msg.id}>
                  {dayDivider && (
                    <div className="flex items-center justify-center py-1">
                      <span className="px-3 py-0.5 rounded-full bg-slate-100/90 border border-slate-200/80 text-[10px] font-bold text-slate-500 shadow-2xs">
                        {dayDivider}
                      </span>
                    </div>
                  )}
                  <div
                    className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}

                    <div className={`max-w-[85%] space-y-1 flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                      <div className={`flex items-center space-x-2 text-[10px] text-slate-400 font-medium px-1 tabular-nums ${isUser ? 'justify-end' : ''}`}>
                        {!isUser && (
                          <>
                            <span>{isVI ? 'Hệ thống Robot' : 'Robot System'}</span>
                            <span>·</span>
                          </>
                        )}
                        <span>{formattedTime}</span>
                        {msg.inputType === 'VOICE' && (
                          <span className="text-[10px] text-sky-600 font-semibold flex items-center gap-1">
                            <Mic className="w-2.5 h-2.5" />
                            <span>{isVI ? 'Giọng nói' : 'Voice'}</span>
                          </span>
                        )}
                      </div>

                      <div
                        className={`text-xs sm:text-sm leading-relaxed shadow-2xs ${
                          isUser
                            ? 'px-4 py-2.5 rounded-2xl rounded-tr-sm bg-blue-600 text-white'
                            : 'px-4 py-3 rounded-2xl rounded-tl-sm bg-white text-slate-800 border border-slate-200/90'
                        }`}
                      >
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      {msg.commandStage && (
                        <span
                          data-control-status={msg.controlStatus}
                          className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          ['FAILED', 'LOCALIZATION_REJECTED', 'CANCELLATION_FAILED'].includes(msg.commandStage)
                            ? 'bg-rose-50 text-rose-700'
                            : ['COMPLETED', 'CANCELLATION_CONFIRMED'].includes(msg.commandStage)
                              ? 'bg-emerald-50 text-emerald-700'
                              : msg.commandStage === 'CANCELLATION_DECLINED' ? 'bg-slate-100 text-slate-700' : 'bg-sky-50 text-sky-700'
                        }`}>
                          {formatCommandStageLabel(msg.commandStage, isVI)}
                        </span>
                      )}
                      {!msg.commandStage && msg.controlStatus && (
                        <span data-control-status={msg.controlStatus} className="mt-2 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {formatControlStatusLabel(msg.controlStatus, isVI)}
                        </span>
                      )}

                      {msg.voiceCommand && (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2 py-0.5 font-bold ${
                              msg.voiceCommand.status === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-700' :
                              msg.voiceCommand.status === 'REJECTED' ? 'bg-rose-50 text-rose-700' :
                              'bg-amber-50 text-amber-700'
                            }`}>
                              {formatVoiceStatusLabel(msg.voiceCommand.status, msg.voiceCommand.executionState, msg.voiceCommand.intent, isVI)}
                            </span>
                            {msg.voiceCommand.intent && (
                              <span className="text-slate-600">
                                {isVI ? 'Lệnh:' : 'Command:'}{' '}
                                <strong>{isVI ? ({
                                  PATROL_LOCATION: 'Tuần tra', INSPECT_LOCATION: 'Kiểm tra', GO_TO_LOCATION: 'Đi đến',
                                  RETURN_TO_DOCK: 'Về trạm sạc', RETURN_TO_WAIT: 'Về điểm chờ', SPEAK_TEXT: 'Phát nội dung qua loa',
                                } as const)[msg.voiceCommand.intent] : msg.voiceCommand.intent.replaceAll('_', ' ')}</strong>
                              </span>
                            )}
                          </div>
                          {msg.voiceCommand.resolvedTarget && (
                            <p className="text-slate-600">
                              {isVI ? 'Vị trí nhận dạng:' : 'Resolved location:'}{' '}
                              <strong>{msg.voiceCommand.resolvedTarget.label}</strong>
                              <span className="ml-1 text-slate-400">
                                ({isVI
                                  ? ({ ZONE: 'Khu vực', ENDPOINT: 'Điểm đến', ROBOT: 'Robot' } as const)[msg.voiceCommand.resolvedTarget.type] ?? msg.voiceCommand.resolvedTarget.type
                                  : msg.voiceCommand.resolvedTarget.type})
                              </span>
                            </p>
                          )}
                          <p className="text-slate-500">
                            {isVI ? 'Trạng thái:' : 'Status:'}{' '}
                            {isVI ? ({
                              NOT_DISPATCHED: 'Chờ xác nhận thực hiện', QUEUED: 'Đang chờ thực hiện', RUNNING: 'Đang thực hiện',
                              COMPLETED: 'Đã hoàn tất', FAILED: 'Không thực hiện được', CANCELLED: 'Đã hủy', RECONCILING: 'Đang kiểm tra kết quả',
                            } as const)[msg.voiceCommand.executionState] ?? 'Đang cập nhật'
                              : msg.voiceCommand.executionState.replaceAll('_', ' ')}
                          </p>
                          {msg.voiceCommand.intent === 'SPEAK_TEXT' && msg.voiceCommand.executionState === 'NOT_DISPATCHED' && (
                            <div className="space-y-2 rounded-xl border border-violet-100 bg-violet-50/70 p-3">
                              <label htmlFor={`voice-speech-${msg.id}`} className="block font-semibold text-slate-700">
                                {isVI ? 'Nội dung Robot sẽ đọc qua loa' : 'What the Robot will say'}
                              </label>
                              <textarea
                                id={`voice-speech-${msg.id}`}
                                value={speechDrafts[msg.id] ?? msg.voiceCommand.speechText ?? ''}
                                maxLength={200}
                                rows={2}
                                onChange={event => setSpeechDrafts(prev => ({ ...prev, [msg.id]: event.target.value }))}
                                className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                              />
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-[10px] text-slate-500">
                                  {isVI ? 'Tối đa 200 ký tự. Robot chỉ phát sau khi bạn xác nhận.' : 'Up to 200 characters. The Robot speaks only after confirmation.'}
                                </span>
                                <button
                                  type="button"
                                  disabled={isProcessing || !(speechDrafts[msg.id] ?? msg.voiceCommand.speechText ?? '').trim()}
                                  onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                    correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                    confirmed: true,
                                    speechText: speechDrafts[msg.id] ?? msg.voiceCommand?.speechText ?? '',
                                    prepareOnly: true,
                                    displayText: isVI ? 'Xác nhận phát nội dung qua loa' : 'Confirm speaker message',
                                  })}
                                  className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {isVI ? 'Xác nhận phát' : 'Confirm and speak'}
                                </button>
                              </div>
                            </div>
                          )}
                          {msg.voiceCommand.options.length > 0 && (
                            msg.voiceCommand.status === 'NEEDS_CLARIFICATION'
                              && msg.voiceCommand.intent !== 'PATROL_LOCATION'
                              && robotOptions.length === 0 ? (
                              <div className="space-y-2" aria-label={isVI ? 'Gợi ý phù hợp' : 'Relevant suggestions'}>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.voiceCommand.options.map(option => (
                                    <button
                                      key={option.id}
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                        correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                        selectedOptionId: option.id,
                                        displayText: `${isVI ? 'Đã chọn' : 'Selected'}: ${option.parentZoneLabel ? `${option.parentZoneLabel} · ` : ''}${option.label}`,
                                      })}
                                      className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-800 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      {option.parentZoneLabel ? `${option.parentZoneLabel} · ` : ''}{option.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : robotOptions.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5" aria-label={isVI ? 'Chọn Robot' : 'Choose a Robot'}>
                                {robotOptions.map(option => (
                                  <button
                                    key={option.id}
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                      correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                      selectedOptionIds: selectedLocations.length ? selectedLocations : undefined,
                                      selectedOptionId: msg.voiceCommand?.resolvedTarget?.id ?? undefined,
                                      robotId: Number(option.id.replace('ROBOT:', '')),
                                      confirmed: msg.voiceCommand?.intent === 'SPEAK_TEXT',
                                      speechText: msg.voiceCommand?.intent === 'SPEAK_TEXT'
                                        ? speechDrafts[msg.id] ?? msg.voiceCommand.speechText ?? ''
                                        : undefined,
                                      prepareOnly: true,
                                      displayText: `${isVI ? 'Đã chọn Robot' : 'Selected Robot'}: ${option.label}`,
                                    })}
                                    className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                                  >
                                    {option.label}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <div className="space-y-3" aria-label={isVI ? 'Chọn nhiều điểm hoặc khu vực' : 'Choose locations or zones'}>
                                {zoneOptions.map(zone => {
                                  const children = endpointOptions.filter(option => option.parentZoneId === zone.id);
                                  const zoneSelected = selectedLocations.includes(zone.id);
                                  return (
                                    <div key={zone.id} className="space-y-1.5">
                                      <button
                                        type="button"
                                        aria-pressed={zoneSelected}
                                        disabled={isProcessing}
                                        onClick={() => toggleLocation(zone.id, 'ZONE')}
                                        className={`rounded-lg border px-2.5 py-1.5 font-semibold disabled:opacity-50 ${zoneSelected ? 'border-violet-500 bg-violet-100 text-violet-900' : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'}`}
                                      >
                                        {isVI ? 'Khu vực' : 'Zone'}: {zone.label}
                                      </button>
                                      {children.length > 0 && (
                                        <div className="ml-3 flex flex-wrap gap-1.5 border-l-2 border-slate-200 pl-3">
                                          {children.map(option => {
                                            const selected = selectedLocations.includes(option.id);
                                            return (
                                              <button
                                                key={option.id}
                                                type="button"
                                                aria-pressed={selected}
                                                disabled={isProcessing || zoneSelected}
                                                onClick={() => toggleLocation(option.id, 'ENDPOINT')}
                                                className={`rounded-lg border px-2 py-1 disabled:cursor-not-allowed disabled:opacity-40 ${selected ? 'border-sky-500 bg-sky-100 text-sky-900' : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'}`}
                                              >
                                                {option.label}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                                {endpointOptions.filter(option => !option.parentZoneId || !zoneOptions.some(zone => zone.id === option.parentZoneId)).map(option => {
                                  const selected = selectedLocations.includes(option.id);
                                  return (
                                    <button
                                      key={option.id}
                                      type="button"
                                      aria-pressed={selected}
                                      disabled={isProcessing}
                                      onClick={() => toggleLocation(option.id, 'ENDPOINT')}
                                      className={`rounded-lg border px-2 py-1 disabled:opacity-50 ${selected ? 'border-sky-500 bg-sky-100 text-sky-900' : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'}`}
                                    >
                                      {option.parentZoneLabel ? `${option.parentZoneLabel} · ` : ''}{option.label}
                                    </button>
                                  );
                                })}
                                <div className="pt-1">
                                  <button
                                    type="button"
                                    disabled={isProcessing || selectedLocations.length === 0}
                                    onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                      correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                      selectedOptionIds: selectedLocations,
                                      displayText: `${isVI ? 'Đã chọn vị trí' : 'Selected locations'}: ${[...zoneOptions, ...endpointOptions].filter(option => selectedLocations.includes(option.id)).map(option => option.label).join(', ')}`,
                                    })}
                                    className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {isVI ? `Tiếp tục với ${selectedLocations.length} lựa chọn` : `Continue with ${selectedLocations.length} selections`}
                                  </button>
                                </div>
                              </div>
                            )
                          )}
                          {msg.voiceCommand.status === 'NEEDS_CONFIRMATION' && (
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                confirmed: true,
                                prepareOnly: true,
                                displayText: isVI ? 'Xác nhận yêu cầu' : 'Confirm request',
                              })}
                              className="rounded-lg bg-amber-500 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                            >
                              {isVI ? 'Xác nhận' : 'Confirm'}
                            </button>
                          )}
                          {msg.voiceCommand.status === 'NEEDS_CANCELLATION_CONFIRMATION' && msg.voiceCommand.activeMission && (
                            <div className="flex flex-wrap gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                              <span className="w-full text-[11px] font-medium text-amber-900">
                                {isVI
                                  ? `Robot đang thực hiện “${msg.voiceCommand.activeMission.name}”. Hủy nhiệm vụ này để tiếp tục lệnh mới?`
                                  : `Robot is running “${msg.voiceCommand.activeMission.name}”. Cancel it to continue with the new command?`}
                              </span>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                  correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                  robotId: msg.voiceCommand?.activeMission?.robotId,
                                  cancelMissionId: msg.voiceCommand?.activeMission?.id,
                                  cancelConfirmed: true,
                                  prepareOnly: true,
                                  displayText: isVI ? 'Đồng ý hủy nhiệm vụ đang chạy' : 'Confirm canceling the current mission',
                                })}
                                className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                              >{isVI ? 'Hủy và tiếp tục' : 'Cancel and continue'}</button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                  correlationId: msg.correlationId ?? msg.voiceCommand?.correlationId ?? undefined,
                                  robotId: msg.voiceCommand?.activeMission?.robotId,
                                  cancelMissionId: msg.voiceCommand?.activeMission?.id,
                                  cancelDeclined: true,
                                  prepareOnly: true,
                                  displayText: isVI ? 'Không hủy, giữ nguyên nhiệm vụ' : 'Keep the current mission running',
                                })}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >{isVI ? 'Không, giữ nguyên' : 'No, keep it running'}</button>
                            </div>
                          )}
                        </div>
                      )}
                      {msg.commandError && (
                        <p role="alert" className="mt-2 border-t border-rose-100 pt-2 text-[11px] font-medium text-rose-600">
                          {isVI ? 'Lỗi gửi lệnh: ' : 'Command error: '}{msg.commandError}
                        </p>
                      )}

                      {/* Subtle Replay Audio button if available */}
                      {!isUser && msg.audioFeedback && (
                        <div className="mt-2 pt-2 border-t border-slate-100 flex justify-end">
                          <button
                            type="button"
                            onClick={() => speakAudio(msg.audioFeedback!)}
                            className="px-2.5 py-1 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition"
                            title={isVI ? 'Nghe lại phản hồi âm thanh' : 'Replay audio'}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isVI ? 'Nghe lại' : 'Replay'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {isUser && (
                    <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
                </React.Fragment>
              );
            })}

            {/* Processing indicator */}
            {isProcessing && (
              <div className="flex items-center space-x-3 text-xs text-slate-400 italic">
                <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center animate-pulse">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping" />
                  <span>{processingLabel || (isVI ? 'Đang xử lý yêu cầu…' : 'Processing request…')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Composer (Quick Suggestions + Voice Recording + Textarea + Send) */}
          <div className="shrink-0 px-3 py-2.5 sm:px-4 sm:py-3 border-t border-slate-200 bg-white">
            <div className="flex items-center gap-1.5 flex-wrap mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
                {isVI ? 'Mẫu nhanh:' : 'Quick:'}
              </span>
              {quickCommandTemplates.map((item) => (
                <button
                  key={item.text}
                  type="button"
                  disabled={!houseId || creatingSession || isProcessing || (Boolean(activeSessionId) && !activeSession?.loaded)}
                  onClick={() => {
                    setInputText(item.text);
                    setTranscriptAlternatives([]);
                    window.requestAnimationFrame(() => composerRef.current?.focus());
                  }}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-200 border border-slate-200/80 text-[11px] font-semibold text-slate-600 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-end gap-2.5"
            >
              {/* Mic / Voice Recording Button */}
              <button
                type="button"
                onClick={toggleRecording}
                className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition cursor-pointer shadow-md ${
                  isRecording
                    ? 'bg-red-600 text-white animate-pulse shadow-red-500/30'
                    : 'bg-sky-600 hover:bg-sky-700 text-white shadow-sky-600/20'
                }`}
                title={isVI ? 'Nhấn để nói' : 'Click to speak'}
              >
                {isRecording ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                {isRecording && (
                  <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-red-400 animate-ping" />
                )}
              </button>

              {/* Textarea Input */}
              <div className="relative flex-1 min-w-0">
                <textarea
                  ref={composerRef}
                  value={inputText}
                  disabled={!houseId || creatingSession || isProcessing || (Boolean(activeSessionId) && !activeSession?.loaded)}
                  onChange={e => {
                    setInputText(e.target.value);
                    setTranscriptAlternatives([]);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  rows={1}
                  placeholder={
                    isRecording
                      ? (isVI ? `Đang lắng nghe... (${recordingSeconds}s)` : `Listening... (${recordingSeconds}s)`)
                      : (isVI ? 'Nhập lệnh cho Robot (tuần tra, kiểm tra, về trạm sạc, phát loa...) hoặc bấm Enter...' : 'Type a robot command (patrol, inspect, return to dock, speak...) and press Enter...')
                  }
                  className="w-full min-h-[44px] max-h-[120px] resize-none overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium leading-relaxed text-slate-800 placeholder-slate-400 focus:outline-none focus:border-purple-400 focus:bg-white focus:ring-2 focus:ring-purple-100 transition shadow-inner"
                />
              </div>

              {/* Send Button */}
              <button
                type="submit"
                disabled={!inputText.trim() || !houseId || creatingSession || isProcessing || (Boolean(activeSessionId) && !activeSession?.loaded)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-600 hover:bg-purple-700 text-white transition shadow-md shadow-purple-600/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title={isVI ? 'Gửi tin nhắn' : 'Send message'}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            {transcriptAlternatives.length > 1 && (
              <div className="mt-2 flex flex-wrap items-center gap-2 px-1" aria-label={isVI ? 'Các kết quả nhận dạng khác' : 'Alternative transcripts'}>
                <span className="text-xs text-slate-500">{isVI ? 'Có thể bạn muốn nói:' : 'Other matches:'}</span>
                {transcriptAlternatives.map((alternative, index) => (
                  <button
                    key={`${index}-${alternative}`}
                    type="button"
                    onClick={() => {
                      setInputText(alternative);
                      setTranscriptAlternatives([]);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                  >
                    {alternative}
                  </button>
                ))}
              </div>
            )}
            {(recognitionStatus || recognitionError) && (
              <p role="status" aria-live="polite" className={`mt-2 px-1 text-xs font-medium ${recognitionError ? 'text-rose-600' : 'text-sky-700'}`}>
                {recognitionError || recognitionStatus}
              </p>
            )}
          </div>

        </div>

      </div>

      {/* Delete Session Confirmation Modal */}
      {pendingDeleteSession && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-command-session-title"
          onClick={() => {
            if (!deletingSessionId) setPendingDeleteSession(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 id="delete-command-session-title" className="text-sm font-extrabold text-slate-900">
                  {isVI ? 'Xác nhận xóa cuộc trò chuyện' : 'Delete Command Session'}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isVI ? (
                    <>
                      Bạn có chắc chắn muốn xóa cuộc trò chuyện <span className="font-bold text-slate-900">"{pendingDeleteSession.title}"</span>? Toàn bộ lịch sử trong cuộc trò chuyện này sẽ bị xóa vĩnh viễn.
                    </>
                  ) : (
                    <>
                      Are you sure you want to delete <span className="font-bold text-slate-900">"{pendingDeleteSession.title}"</span>? All command history in this session will be permanently removed.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={Boolean(deletingSessionId)}
                onClick={() => setPendingDeleteSession(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer disabled:opacity-50"
              >
                {isVI ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingSessionId)}
                onClick={handleConfirmDeleteSession}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {deletingSessionId
                  ? (isVI ? 'Đang xóa...' : 'Deleting...')
                  : (isVI ? 'Xóa cuộc trò chuyện' : 'Delete Session')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[200] px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-2.5 text-xs font-bold transition-all duration-200 animate-in fade-in slide-in-from-bottom-3 ${
            toastMessage.isError
              ? 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
          }`}
        >
          {toastMessage.isError ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-0.5 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
            aria-label={isVI ? 'Đóng thông báo' : 'Dismiss'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
