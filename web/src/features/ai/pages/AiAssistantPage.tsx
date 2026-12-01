import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Mic, MicOff, Send, Sparkles, User, Volume2, VolumeX,
  Plus, Trash2, Search, MessageSquare, History
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import {
  appendAiConversationMessage,
  createAiConversation,
  deleteAiConversation,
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

export const AiAssistantView: React.FC<Props> = ({ lang, selectedHouse }) => {
  const isVI = lang === 'vi';
  const [inputType] = useState<CommandInputType>('TEXT');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [ttsVolume, setTtsVolume] = useState(80);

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
  const [sessionError, setSessionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [speechDrafts, setSpeechDrafts] = useState<Record<string, string>>({});
  const [locationSelections, setLocationSelections] = useState<Record<string, string[]>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Active session
  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const houseId = selectedHouse?.house?.houseId;

  const displayTime = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  };

  const mapMessage = (message: AiConversationMessageDto): ChatMessage => {
    const metadata = message.metadata ?? {};
    return {
      id: String(message.id),
      sender: message.sender === 'USER' ? 'user' : 'robot',
      text: message.text,
      timestamp: displayTime(message.createdAt),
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
    createdAt: displayTime(conversation.createdAt),
    messages: [],
    lastMessage: conversation.lastMessage ?? undefined,
    loaded: false,
  });

  const mapConversation = (conversation: AiConversationDto): ConversationSession => ({
    id: String(conversation.id),
    title: conversation.title,
    createdAt: displayTime(conversation.createdAt),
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
    listAiConversations(houseId)
      .then(rows => {
        if (cancelled) return;
        const mapped = rows.map(mapSummary);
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

  useEffect(() => {
    if (!houseId || !activeSessionId) return;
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
  }, [houseId, activeSessionId, sessions]);


  // Scroll to bottom on new message
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeSession?.messages, isProcessing]);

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
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.volume = ttsVolume / 100;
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
    const userMessage: ChatMessage = {
      id: `pending-user-${Date.now()}`,
      sender: 'user',
      text: continuation?.displayText ?? text,
      timestamp: new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
      inputType: actualInputType,
    };

    setInputText('');
    setTranscriptAlternatives([]);
    setSessionError('');
    setIsProcessing(true);
    let userSaved = false;
    try {
      const savedUser = await appendAiConversationMessage(houseId, activeSession.id, {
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
      });
      userSaved = true;
      const persistedUser = mapMessage(savedUser.messages[0]);
      const messagesWithUser = [...activeSession.messages, persistedUser];
      setSessions(previous => previous.map(session => session.id === activeSession.id
        ? { ...session, title: savedUser.title, messages: messagesWithUser, lastMessage: persistedUser.text, loaded: true }
        : session));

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
        const message = error instanceof Error ? error.message : (isVI ? 'Khong the gui lenh. Hay thu lai.' : 'Could not send the command. Please try again.');
        const failedMessage: ChatMessage = {
          id: `pending-assistant-${Date.now()}`,
          sender: 'robot',
          text: message,
          timestamp: new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
          inputType: actualInputType,
          commandTranscript: text,
          commandError: message,
        };
        try {
          const savedFailure = await appendAiConversationMessage(houseId, activeSession.id, {
            sender: 'ASSISTANT', text: message, inputType: actualInputType,
            metadata: { commandTranscript: text, commandError: message },
          });
          const persistedFailure = mapMessage(savedFailure.messages[0]);
          setSessions(previous => previous.map(session => session.id === activeSession.id
            ? { ...session, title: savedFailure.title, messages: [...messagesWithUser, persistedFailure], lastMessage: persistedFailure.text }
            : session));
        } catch {
          setSessions(previous => previous.map(session => session.id === activeSession.id
            ? { ...session, messages: [...messagesWithUser, failedMessage], lastMessage: failedMessage.text }
            : session));
          setSessionError(isVI ? 'Phan hoi chua luu duoc vao co so du lieu.' : 'The response could not be saved to the database.');
        }
        return;
      }

      const robotMessage: ChatMessage = {
        id: `pending-assistant-${Date.now()}`,
        sender: 'robot',
        text: result.message,
        timestamp: new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
        inputType: actualInputType,
        audioFeedback: result.message,
        voiceCommand: result,
        selectedOptionIds: continuation?.selectedOptionIds,
        commandTranscript: text,
      };
      let finalRobotMessage = robotMessage;
      let finalTitle = savedUser.title;
      try {
        const savedAssistant = await appendAiConversationMessage(houseId, activeSession.id, {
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
        finalRobotMessage = mapMessage(savedAssistant.messages[0]);
        finalTitle = savedAssistant.title;
      } catch {
        setSessionError(isVI ? 'Lenh da xu ly nhung phan hoi chua luu duoc.' : 'The command was processed, but its response could not be saved.');
      }
      setSessions(previous => previous.map(session => session.id === activeSession.id
        ? { ...session, title: finalTitle, messages: [...messagesWithUser, finalRobotMessage], lastMessage: finalRobotMessage.text, loaded: true }
        : session));
      if (result.intent === 'SPEAK_TEXT') {
        setSpeechDrafts(previous => ({ ...previous, [finalRobotMessage.id]: result.speechText ?? '' }));
      }
      speakAudio(result.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : (isVI ? 'Khong the luu hoi thoai.' : 'Could not save the conversation.');
      setSessionError(message);
      if (!userSaved) {
        setSessions(previous => previous.map(session => session.id === activeSession.id
          ? { ...session, messages: [...session.messages, { ...userMessage, commandError: message }] }
          : session));
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Create new conversation on the server.
  const handleNewSession = async () => {
    if (!houseId) return;
    setSessionError('');
    try {
      const created = await createAiConversation(houseId, isVI ? 'Hoi thoai moi' : 'New conversation');
      const session = mapConversation(created);
      setSessions(previous => [session, ...previous]);
      setActiveSessionId(session.id);
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : 'Could not create a conversation.');
    }
  };

  // Delete the conversation and its stored messages.
  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!houseId) return;
    setSessionError('');
    try {
      await deleteAiConversation(houseId, id);
      const remain = sessions.filter(session => session.id !== id);
      setSessions(remain);
      if (activeSessionId === id) {
        if (remain.length > 0) {
          setActiveSessionId(remain[0].id);
        } else {
          const created = await createAiConversation(houseId);
          const session = mapConversation(created);
          setSessions([session]);
          setActiveSessionId(session.id);
        }
      }
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : 'Could not delete the conversation.');
    }
  };

  // Filter sessions
  const filteredSessions = sessions.filter(s => 
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.lastMessage?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) || s.messages.some(m => m.text.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="mx-auto max-w-[1700px] p-4 lg:p-6 space-y-6" data-testid="ai-assistant-page">
<h1 className="sr-only">{isVI ? 'Trung Tâm Lệnh & Hội Thoại AI' : 'AI Command & Conversation Center'}</h1>

      {/* Main Workspace Layout (Sidebar + Chat Area) */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
        
        {/* Left Column: Lịch Sử Hội Thoại (Conversation History) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col h-[760px]">
          {/* Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <History className="w-4 h-4 text-purple-600" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                {isVI ? 'Lịch Sử Hội Thoại' : 'Chat History'}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleNewSession}
              className="px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center space-x-1 transition cursor-pointer border border-purple-200"
              title={isVI ? 'Tạo phiên hội thoại mới' : 'New session'}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isVI ? 'Tạo Mới' : 'New'}</span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={isVI ? 'Tìm đoạn chat...' : 'Search chat...'}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-purple-500 font-medium"
              />
            </div>
            {sessionError && <p role="alert" className="mt-2 text-[11px] text-rose-600">{sessionError}</p>}
          </div>

          {/* Sessions List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {loadingSessions ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isVI ? 'Đang tải hội thoại...' : 'Loading conversations...'}
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isVI ? 'Không tìm thấy cuộc hội thoại nào' : 'No conversation sessions found'}
              </div>
            ) : (
              filteredSessions.map(session => {
                const isActive = session.id === activeSession?.id;
                const lastMsg = session.messages[session.messages.length - 1];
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
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] text-slate-400 font-mono">{session.createdAt}</span>
                    </div>

                    <h3 className="text-xs font-bold text-slate-900 truncate pr-6">
                      {session.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {lastMsg ? lastMsg.text : (session.lastMessage || (isVI ? 'Chưa có tin nhắn' : 'No messages yet'))}
                    </p>

                    {/* Delete button on hover */}
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(session.id, e)}
                      className="absolute right-2.5 top-7 p-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition opacity-0 group-hover:opacity-100 cursor-pointer"
                      title={isVI ? 'Xóa đoạn hội thoại' : 'Delete chat'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Khung Hội Thoại Trực Tiếp (Active Chat Area) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col h-[760px]">
          
          {/* Chat Top Bar */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <div className="relative">
                <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold">
                  <Bot className="w-5 h-5" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-900 flex items-center space-x-1.5">
                  <span>{activeSession?.title || (isVI ? 'Hội thoại AI' : 'AI Conversation')}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isVI ? 'Trợ lý Robot Quản Gia HSMIBot · Luôn lắng nghe' : 'HSMIBot Assistant · Online'}
                </p>
              </div>
            </div>

            {/* Global Controls: TTS Audio Synthesis */}
            <div className="flex items-center space-x-2.5 bg-white border border-slate-200/80 p-1.5 rounded-2xl shadow-2xs">
              <button
                type="button"
                onClick={() => setTtsEnabled(!ttsEnabled)}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  ttsEnabled ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-200 text-slate-600'
                }`}
                title={isVI ? 'Bật/tắt đọc bằng giọng nói' : 'Toggle speech audio'}
              >
                {ttsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{isVI ? (ttsEnabled ? 'Giọng Nói: BẬT' : 'Giọng Nói: TẮT') : (ttsEnabled ? 'TTS: ON' : 'TTS: OFF')}</span>
              </button>

              {ttsEnabled && (
                <div className="hidden sm:flex items-center space-x-2 text-xs font-semibold text-slate-600 pr-2">
                  <span className="text-[11px] font-mono">{ttsVolume}%</span>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={ttsVolume}
                    onChange={e => setTtsVolume(Number(e.target.value))}
                    className="w-16 h-1.5 accent-indigo-600 bg-slate-200 rounded-lg cursor-pointer"
                    title={isVI ? 'Âm lượng giọng nói' : 'TTS Volume'}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/30">
            {/* Empty Session Placeholder */}
            {activeSession && activeSession.messages.length === 0 && (
              <div className="py-16 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 mx-auto flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">
                  {isVI ? 'Bắt đầu cuộc trò chuyện' : 'Start conversation'}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {isVI 
                    ? 'Nhấn vào micro để nói hoặc nhập nội dung lệnh bên dưới.'
                    : 'Click microphone to speak or type your request below.'}
                </p>
              </div>
            )}
            {!activeSession && !loadingSessions && houseId && (
              <div className="py-16 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 mx-auto flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">
                  {isVI ? 'Chưa có hội thoại' : 'No conversations yet'}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {isVI ? 'Chọn Tạo Mới để bắt đầu và lưu cuộc trò chuyện.' : 'Select New to start and save a conversation.'}
                </p>
              </div>
            )}

            {/* Message List */}
            {activeSession?.messages.map(msg => {
              const isUser = msg.sender === 'user';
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
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div className={`max-w-[85%] space-y-1 ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className="flex items-center space-x-2 text-[10px] text-slate-400 font-medium px-1">
                      <span>{isUser ? (isVI ? 'Bạn' : 'You') : (isVI ? 'Robot Quản Gia' : 'HSMIBot Assistant')}</span>
                      <span>·</span>
                      <span>{msg.timestamp}</span>
                      {msg.inputType === 'VOICE' && (
                        <span className="text-[10px] text-sky-600 font-semibold flex items-center gap-1">
                          <Mic className="w-2.5 h-2.5" />
                          <span>Voice</span>
                        </span>
                      )}
                    </div>

                    <div
                      className={`p-4 rounded-3xl text-xs sm:text-sm leading-relaxed shadow-2xs ${
                        isUser
                          ? 'bg-blue-600 text-white rounded-tr-none'
                          : 'bg-white text-slate-800 border border-slate-200/90 rounded-tl-none'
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
                  <span>{isVI ? 'Robot đang xử lý phản hồi...' : 'Robot is processing response...'}</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Composer (Voice Recording + Textarea + Send) */}
          <div className="p-4 border-t border-slate-200 bg-white">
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
              <div className="relative flex-1">
                <textarea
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
                  rows={2}
                  placeholder={
                    isRecording
                      ? (isVI ? `Đang lắng nghe... (${recordingSeconds}s)` : `Listening... (${recordingSeconds}s)`)
                      : (isVI ? 'Nhập tin nhắn hoặc nói chuyện với Robot (Nhấn Enter để gửi)...' : 'Type a message or speak with Robot (Press Enter)...')
                  }
                  className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-purple-400 focus:bg-white focus:ring-2 focus:ring-purple-100 transition shadow-inner"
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
