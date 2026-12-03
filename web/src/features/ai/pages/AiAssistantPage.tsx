import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Mic, MicOff, Send, User, Volume2,
  Plus, Trash2, Search, MessageSquare, History, X
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { parseBackendDate } from '../../../utils/dateTime';
import {
  appendAiConversationMessage,
  createAiConversation,
  deleteAiConversation,
  getAiConversationBootstrap,
  getAiConversation,
  listAiConversations,
  type AiConversationDto,
  type AiConversationMessageDto,
  type AiConversationSummaryDto,
} from '../../../services/aiConversationApi';
import { analyzeVoiceCommand, type VoiceCommandResult } from '../../../services/voiceCommandApi';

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
}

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

export const AiAssistantView: React.FC<Props> = ({ lang, selectedHouse }) => {
  const isVI = lang === 'vi';
  const [inputType] = useState<CommandInputType>('TEXT');

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recognitionError, setRecognitionError] = useState('');
  const [recognitionStatus, setRecognitionStatus] = useState('');
  const [transcriptAlternatives, setTranscriptAlternatives] = useState<string[]>([]);
  const recognitionRef = useRef<any>(null);
  const permissionRequestRef = useRef(0);

  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [speechDrafts, setSpeechDrafts] = useState<Record<string, string>>({});
  const [locationSelections, setLocationSelections] = useState<Record<string, string[]>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  // Active session
  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const activeSessionLoaded = activeSession?.loaded;
  const houseId = selectedHouse?.house?.houseId;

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

  useEffect(() => {
    let cancelled = false;
    setSessions([]);
    setActiveSessionId('');
    setSessionError('');
    if (!houseId) {
      setLoadingSessions(false);
      return;
    }

    setLoadingSessions(true);
    getAiConversationBootstrap(houseId)
      .catch(() => listAiConversations(houseId).then(rows => ({ conversations: rows, activeConversation: null })))
      .then(bootstrap => {
        if (cancelled) return;
        const rows = bootstrap.conversations;
        const mapped = rows.map(mapSummary);
        if (bootstrap.activeConversation) {
          const active = mapConversation(bootstrap.activeConversation);
          setSessions(mapped.map(session => session.id === active.id ? active : session));
          setActiveSessionId(active.id);
          return;
        }
        if (mapped.length > 0) {
          setSessions(mapped);
          setActiveSessionId(mapped[0].id);
        }
        else {
          setSessions([]);
          setActiveSessionId('');
        }
      })
      .catch(error => {
        if (!cancelled) setSessionError(error instanceof Error ? error.message : 'Không tải được lịch sử hội thoại.');
      })
      .finally(() => {
        if (!cancelled) setLoadingSessions(false);
      });

    return () => { cancelled = true; };
  }, [houseId]);

  // Only fetch history for the selected conversation; mutations elsewhere in
  // the list should not cancel and restart this request.
  useEffect(() => {
    if (!houseId || !activeSessionId || activeSessionId.startsWith('pending-')) return;
    const session = sessions.find(item => item.id === activeSessionId);
    if (!session || session.loaded) return;
    let cancelled = false;
    getAiConversation(houseId, activeSessionId)
      .then(conversation => {
        if (!cancelled) {
          const loaded = mapConversation(conversation);
          setSessions(previous => previous.map(item => item.id === loaded.id ? loaded : item));
        }
      })
      .catch(error => {
        if (!cancelled) setSessionError(error instanceof Error ? error.message : 'Không tải được nội dung hội thoại.');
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

  // Speech Synthesis helper
  const speakAudio = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.volume = 0.8;
      utterance.lang = isVI ? 'vi-VN' : 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore
    }
  };

  // Request microphone access explicitly, then start browser speech recognition.
  // The transcript remains in the composer and is not sent to the assistant or robot.
  const toggleRecording = async () => {
    if (isRecording) {
      permissionRequestRef.current += 1;
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* recognition already stopped */ }
      }
      setIsRecording(false);
      setRecognitionStatus('');
      return;
    }

    setRecognitionError('');
    setTranscriptAlternatives([]);
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setRecognitionStatus('');
      setRecognitionError(isVI
        ? 'Trình duyệt này chưa hỗ trợ nhận dạng giọng nói. Bạn có thể nhập nội dung bằng bàn phím.'
        : 'Speech recognition is not supported by this browser. You can type your request instead.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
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
            'phòng khách', 'phòng bếp',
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
            'tuần tra phòng khách', 'tuần tra phòng bếp', 'tuần tra khu vực',
            'kiểm tra phòng ngủ', 'kiểm tra phòng ngủ một', 'kiểm tra phòng ngủ hai', 'kiểm tra phòng ngủ thứ hai',
            'đến phòng ngủ', 'đi tới phòng ngủ', 'đi tới phòng ngủ một', 'đi tới phòng ngủ hai', 'đi tới phòng ngủ thứ hai',
            'phòng khách', 'phòng khách một', 'phòng bếp', 'phòng ăn',
            'kiểm tra phòng khách', 'kiểm tra phòng bếp',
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
        const transcript = Array.from(event.results as ArrayLike<any>)
          .map(result => normalizeTranscript(String(result?.[0]?.transcript ?? '').trim()))
          .filter(Boolean)
          .join(' ')
          .trim();
        if (transcript) {
          receivedTranscript = true;
          sessionReceivedTranscript = true;
          setInputText(transcript);
          const firstResult = event.results?.[0];
          const alternatives = firstResult
            ? Array.from(firstResult as ArrayLike<any>)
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
            ? `Không nhận dạng được giọng nói${diagnosticCode}. Hãy thử lại hoặc nhập bằng bàn phím.`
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
    continuation?: { confirmed?: boolean; selectedOptionId?: string; selectedOptionIds?: string[]; robotId?: number; speechText?: string; displayText?: string },
  ) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || !activeSession || !houseId) return;

    const actualInputType = usedInputType ?? inputType;
    const conversationId = activeSession.id;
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
    setSessions(previous => previous.map(session => session.id === conversationId
      ? { ...session, messages: [...session.messages, userMessage], lastMessage: userMessage.text, loaded: true }
      : session));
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
        setSessionError(error instanceof Error ? error.message : (isVI ? 'Khong the luu hoi thoai.' : 'Could not save the conversation.'));
        return null;
      });

    try {
      let result: VoiceCommandResult;
      try {
        result = await analyzeVoiceCommand(houseId, {
          transcript: text,
          confirmed: continuation?.confirmed ?? false,
          selectedOptionId: continuation?.selectedOptionId,
          selectedOptionIds: continuation?.selectedOptionIds,
          robotId: continuation?.robotId,
          speechText: continuation?.speechText,
        });
      } catch (error) {
        await userPersistence;
        const message = error instanceof Error ? error.message : (isVI ? 'Khong the gui lenh. Hay thu lai.' : 'Could not send the command. Please try again.');
        const failedMessage: ChatMessage = {
          id: `pending-assistant-${Date.now()}`,
          sender: 'robot',
          text: message,
          timestamp: new Date().toISOString(),
          inputType: actualInputType,
          commandTranscript: text,
          commandError: message,
        };
        try {
          const savedFailure = await appendAiConversationMessage(houseId, conversationId, {
            sender: 'ASSISTANT', text: message, inputType: actualInputType,
            metadata: { commandTranscript: text, commandError: message },
          });
          const persistedFailure = mapMessage(savedFailure.messages[0]);
          setSessions(previous => previous.map(session => session.id === conversationId
            ? { ...session, title: savedFailure.title, createdAt: savedFailure.updatedAt || savedFailure.createdAt, messages: [...session.messages, persistedFailure], lastMessage: persistedFailure.text }
            : session));
        } catch {
          setSessions(previous => previous.map(session => session.id === conversationId
            ? { ...session, messages: [...session.messages, failedMessage], lastMessage: failedMessage.text }
            : session));
          setSessionError(isVI ? 'Phan hoi chua luu duoc vao co so du lieu.' : 'The response could not be saved to the database.');
        }
        return;
      }

      const robotMessage: ChatMessage = {
        id: `pending-assistant-${Date.now()}`,
        sender: 'robot',
        text: result.message,
        timestamp: new Date().toISOString(),
        inputType: actualInputType,
        audioFeedback: result.message,
        voiceCommand: result,
        selectedOptionIds: continuation?.selectedOptionIds,
        commandTranscript: text,
      };
      setSessions(previous => previous.map(session => session.id === conversationId
        ? { ...session, messages: [...session.messages, robotMessage], lastMessage: robotMessage.text }
        : session));
      await userPersistence;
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
        setSessionError(isVI ? 'Lenh da xu ly nhung phan hoi chua luu duoc.' : 'The command was processed, but its response could not be saved.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : (isVI ? 'Khong the luu hoi thoai.' : 'Could not save the conversation.');
      setSessionError(message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Create new command session on the server.
  const handleNewSession = async () => {
    if (!houseId || creatingSession) return;
    setSessionError('');
    const previousActiveId = activeSessionId;
    const pendingId = `pending-${Date.now()}`;
    const pendingSession: ConversationSession = {
      id: pendingId,
      title: isVI ? 'Phiên lệnh mới' : 'New command session',
      createdAt: new Date().toISOString(),
      messages: [],
      loaded: false,
    };
    setCreatingSession(true);
    setSessions(previous => [pendingSession, ...previous]);
    setActiveSessionId(pendingId);
    try {
      const created = await createAiConversation(houseId, isVI ? 'Phiên lệnh mới' : 'New command session');
      const session = mapConversation(created);
      setSessions(previous => previous.map(item => item.id === pendingId ? session : item));
      setActiveSessionId(session.id);
    } catch (error) {
      setSessions(previous => previous.filter(item => item.id !== pendingId));
      setActiveSessionId(previousActiveId);
      setSessionError(error instanceof Error ? error.message : 'Could not create a conversation.');
    } finally {
      setCreatingSession(false);
    }
  };

  // Delete the conversation and its stored messages.
  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!houseId) return;
    setSessionError('');
    const deleted = sessions.find(session => session.id === id);
    const previousActiveId = activeSessionId;
    const remain = sessions.filter(session => session.id !== id);
    setSessions(remain);
    if (activeSessionId === id) setActiveSessionId(remain[0]?.id ?? '');
    try {
      await deleteAiConversation(houseId, id);
    } catch (error) {
      if (deleted) {
        setSessions(previous => previous.some(session => session.id === id) ? previous : [deleted, ...previous]);
        if (previousActiveId === id) setActiveSessionId(id);
      }
      setSessionError(error instanceof Error ? error.message : 'Could not delete the conversation.');
    }
  };

  // Filter sessions
  const filteredSessions = sessions.filter(s => 
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.lastMessage?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) || s.messages.some(m => m.text.toLowerCase().includes(searchQuery.toLowerCase()))
  );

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
              {sessions.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
                  {sessions.length}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleNewSession}
              disabled={creatingSession}
              className="px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center space-x-1 transition cursor-pointer border border-purple-200"
              title={isVI ? 'Tạo phiên lệnh mới' : 'New session'}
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
                placeholder={isVI ? 'Tìm phiên lệnh...' : 'Search commands...'}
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
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
            {loadingSessions ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isVI ? 'Đang tải lịch sử lệnh...' : 'Loading command history...'}
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isVI ? 'Không tìm thấy phiên lệnh nào' : 'No command sessions found'}
              </div>
            ) : (
              filteredSessions.map(session => {
                const isActive = session.id === activeSession?.id;
                const lastMsg = session.messages[session.messages.length - 1];
                const sessionTimeLabel = formatSmartTimestamp(session.createdAt, isVI);
                return (
                  <div
                    key={session.id}
                    onClick={() => setActiveSessionId(session.id)}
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
                        onClick={(e) => handleDeleteSession(session.id, e)}
                        className="p-1 -m-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer shrink-0"
                        title={isVI ? 'Xóa phiên lệnh' : 'Delete session'}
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
              })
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
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  {activeSession?.title || (isVI ? 'Phiên lệnh mới' : 'Command Session')}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {isVI ? 'Bộ tiếp nhận & điều phối lệnh HSMIBot' : 'HSMIBot Command & Dispatch'}
                </p>
              </div>
            </div>

            {activeSession && (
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
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-500 tabular-nums">
                  {activeSession.messages.length} {isVI ? 'lượt' : 'msgs'}
                </span>
              </div>
            )}
          </div>

          {/* Messages Scroll Area */}
          <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/30">
            {/* Empty Session Placeholder */}
            {activeSession && activeSession.messages.length === 0 && (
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
            {!activeSession && !loadingSessions && houseId && (
              <div className="py-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 mx-auto flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">
                  {isVI ? 'Chưa có phiên lệnh nào' : 'No command sessions yet'}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {isVI ? 'Chọn Tạo Mới để bắt đầu gửi lệnh và lưu lịch sử thực thi.' : 'Select New to start sending commands and saving history.'}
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
                        <span>{isUser ? (isVI ? 'Bạn' : 'You') : (isVI ? 'Hệ thống Robot' : 'Robot System')}</span>
                        <span>·</span>
                        <span>{formattedTime}</span>
                        {msg.inputType === 'VOICE' && (
                          <span className="text-[10px] text-sky-600 font-semibold flex items-center gap-1">
                            <Mic className="w-2.5 h-2.5" />
                            <span>Voice</span>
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

                      {msg.voiceCommand && (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2 py-0.5 font-bold ${
                              msg.voiceCommand.status === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-700' :
                              msg.voiceCommand.status === 'REJECTED' ? 'bg-rose-50 text-rose-700' :
                              'bg-amber-50 text-amber-700'
                            }`}>
                              {isVI ? ({
                                ACCEPTED: msg.voiceCommand.executionState === 'NOT_DISPATCHED' ? 'Đã phân tích' : 'Đã tạo Mission',
                                NEEDS_CLARIFICATION: msg.voiceCommand.intent === 'SPEAK_TEXT' ? 'Cần nhập nội dung' : 'Cần chọn vị trí',
                                NEEDS_CONFIRMATION: 'Cần xác nhận', REJECTED: 'Không hỗ trợ',
                              } as const)[msg.voiceCommand.status] : msg.voiceCommand.status.replaceAll('_', ' ')}
                            </span>
                            {msg.voiceCommand.intent && (
                              <span className="text-slate-600">
                                {isVI ? 'Lệnh:' : 'Command:'}{' '}
                                <strong>{isVI ? ({
                                  PATROL_LOCATION: 'Tuần tra', INSPECT_LOCATION: 'Kiểm tra', GO_TO_LOCATION: 'Đi đến',
                                  RETURN_TO_DOCK: 'Về trạm sạc', SPEAK_TEXT: 'Phát nội dung qua loa',
                                } as const)[msg.voiceCommand.intent] : msg.voiceCommand.intent.replaceAll('_', ' ')}</strong>
                              </span>
                            )}
                          </div>
                          {msg.voiceCommand.resolvedTarget && (
                            <p className="text-slate-600">
                              {isVI ? 'Vị trí nhận dạng:' : 'Resolved location:'}{' '}
                              <strong>{msg.voiceCommand.resolvedTarget.label}</strong>
                              <span className="ml-1 text-slate-400">({msg.voiceCommand.resolvedTarget.type})</span>
                            </p>
                          )}
                          <p className="text-slate-500">
                            {isVI ? 'Trạng thái:' : 'Status:'}{' '}
                            {isVI ? ({
                              NOT_DISPATCHED: 'Chưa gửi xuống Robot', QUEUED: 'Đang chờ', RUNNING: 'Đã bắt đầu',
                              COMPLETED: 'Hoàn tất', FAILED: 'Thất bại', CANCELLED: 'Đã hủy', RECONCILING: 'Đang xác minh kết quả',
                            } as const)[msg.voiceCommand.executionState] ?? msg.voiceCommand.executionState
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
                                placeholder={isVI ? 'Nhập câu muốn Robot đọc…' : 'Enter what you want the Robot to say…'}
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
                                    confirmed: true,
                                    speechText: speechDrafts[msg.id] ?? msg.voiceCommand?.speechText ?? '',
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
                            robotOptions.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5" aria-label={isVI ? 'Chọn Robot' : 'Choose a Robot'}>
                                {robotOptions.map(option => (
                                  <button
                                    key={option.id}
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => handleSendMessage(msg.commandTranscript, msg.inputType, {
                                      selectedOptionIds: selectedLocations.length ? selectedLocations : undefined,
                                      selectedOptionId: msg.voiceCommand?.resolvedTarget?.id ?? undefined,
                                      robotId: Number(option.id.replace('ROBOT:', '')),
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
                                confirmed: true,
                                displayText: isVI ? 'Xác nhận yêu cầu' : 'Confirm request',
                              })}
                              className="rounded-lg bg-amber-500 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                            >
                              {isVI ? 'Xác nhận' : 'Confirm'}
                            </button>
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
                  <span>{isVI ? 'Đang phân tích và gửi lệnh...' : 'Parsing and dispatching command...'}</span>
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
                  disabled={!activeSession?.loaded || isProcessing}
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
                  disabled={!activeSession?.loaded || isProcessing}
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
                disabled={!inputText.trim() || isProcessing || !activeSession?.loaded}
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
    </div>
  );
};
