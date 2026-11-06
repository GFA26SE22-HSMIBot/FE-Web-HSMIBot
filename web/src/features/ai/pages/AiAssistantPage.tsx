import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Mic, MicOff, Send, Sparkles, User, Volume2, VolumeX,
  Plus, Trash2, Search, MessageSquare, History
} from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';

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
}

export interface ConversationSession {
  id: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
}

const STORAGE_KEY = 'hsmibot_ai_sessions_v2';

export const AiAssistantView: React.FC<Props> = ({ lang, selectedHouse }) => {
  const isVI = lang === 'vi';

  const [inputType] = useState<CommandInputType>('TEXT');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [ttsVolume, setTtsVolume] = useState(80);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recognitionRef = useRef<any>(null);

  // Chat sessions state
  const [sessions, setSessions] = useState<ConversationSession[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [
      {
        id: 'session-default-1',
        title: isVI ? 'Yêu cầu tuần tra an ninh tầng 1' : 'Patrol security floor 1',
        createdAt: new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
        messages: [
          {
            id: 'm1',
            sender: 'user',
            text: isVI ? 'Robot, hãy đi tuần tra an ninh phòng khách và kiểm tra cửa chính.' : 'Robot, please patrol the living room and check the front door.',
            timestamp: '09:15',
            inputType: 'VOICE',
          },
          {
            id: 'm2',
            sender: 'robot',
            text: isVI 
              ? 'Đã nhận lệnh từ bạn. Đang điều phối Robot bắt đầu tuần tra phòng khách và kiểm tra cảm biến cửa.'
              : 'Command received. Dispatching living room patrol workflow.',
            timestamp: '09:15',
            inputType: 'VOICE',
            audioFeedback: isVI ? 'Đã nhận lệnh, đang di chuyển tuần tra phòng khách.' : 'Command received, navigating to living room.',
          }
        ]
      },
      {
        id: 'session-default-2',
        title: isVI ? 'Hỏi thông số pin & vị trí hiện tại' : 'Check battery and current pose',
        createdAt: '08:30',
        messages: [
          {
            id: 'm3',
            sender: 'user',
            text: isVI ? 'Vị trí hiện tại của Robot ở đâu và còn bao nhiêu phần trăm pin?' : 'Where are you and how much battery is remaining?',
            timestamp: '08:30',
            inputType: 'TEXT',
          },
          {
            id: 'm4',
            sender: 'robot',
            text: isVI 
              ? 'Robot đang tại trạm sạc Docking Station (Phòng sinh hoạt chung). Mức pin hiện tại đạt 98%, điện áp 25.4V.'
              : 'Robot is currently at Docking Station. Battery level is 98%, voltage 25.4V.',
            timestamp: '08:30',
            inputType: 'TEXT',
            audioFeedback: isVI ? 'Robot đang tại trạm sạc, pin 98%.' : 'Robot is docked, battery 98%.',
          }
        ]
      }
    ];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => sessions[0]?.id || 'session-1');
  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Active session
  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  // Save sessions to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // ignore
    }
  }, [sessions]);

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

  // Toggle voice recognition
  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsRecording(true);
      setTimeout(() => {
        setIsRecording(false);
        const sampleVoiceText = isVI ? 'Robot, hãy đi kiểm tra khu vực bếp.' : 'Robot, check the kitchen area.';
        setInputText(sampleVoiceText);
        handleSendMessage(sampleVoiceText, 'VOICE');
      }, 3000);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = isVI ? 'vi-VN' : 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setIsRecording(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputText(transcript);
        handleSendMessage(transcript, 'VOICE');
      };
      recognition.onerror = () => setIsRecording(false);
      recognition.onend = () => setIsRecording(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsRecording(false);
    }
  };

  // Process message and reply
  const handleSendMessage = (textToSend?: string, usedInputType?: CommandInputType) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || !activeSession) return;

    const actualInputType = usedInputType ?? inputType;
    const now = new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: now,
      inputType: actualInputType,
    };

    const updatedMessages = [...activeSession.messages, userMessage];
    setSessions(prev => prev.map(s => s.id === activeSession.id ? { ...s, messages: updatedMessages } : s));
    setInputText('');
    setIsProcessing(true);

    setTimeout(() => {
      let reply = '';
      let audioFeedback = '';

      const lower = text.toLowerCase();

      if (lower.includes('tuần tra') || lower.includes('patrol')) {
        reply = isVI
          ? 'Đã nhận lệnh tuần tra. Robot đang bắt đầu di chuyển theo lộ trình an ninh trong nhà.'
          : 'Patrol command acknowledged. Robot is beginning security patrol.';
        audioFeedback = isVI ? 'Đã nhận lệnh, bắt đầu tuần tra.' : 'Command received, initiating patrol.';
      } else if (lower.includes('bếp') || lower.includes('gas') || lower.includes('kitchen')) {
        reply = isVI
          ? 'Đã xác định mục tiêu Nhà Bếp. Robot đang di chuyển đến điểm kiểm tra bếp và theo dõi cảm biến an toàn.'
          : 'Navigating to Kitchen endpoint and reading environmental safety sensors.';
        audioFeedback = isVI ? 'Đang di chuyển đến nhà bếp kiểm tra an toàn.' : 'Navigating to kitchen for safety check.';
      } else if (lower.includes('dock') || lower.includes('sạc') || lower.includes('về')) {
        reply = isVI
          ? 'Đã tiếp nhận yêu cầu. Robot đang tự động điều hướng quay về trạm sạc Docking Station.'
          : 'Returning to Docking Station.';
        audioFeedback = isVI ? 'Đã nhận lệnh, Robot đang tự động về trạm sạc.' : 'Returning to docking station.';
      } else if (lower.includes('vị trí') || lower.includes('pin') || lower.includes('pose') || lower.includes('battery')) {
        reply = isVI
          ? 'Robot đang hoạt động bình thường. Tọa độ hiện tại: X=2.15m, Y=-1.40m, Mức pin: 94% (25.1V).'
          : 'Robot is active. Pose: X=2.15m, Y=-1.40m, Battery: 94% (25.1V).';
        audioFeedback = isVI ? 'Robot đang hoạt động bình thường, pin 94%.' : 'Robot operating normally, battery 94%.';
      } else {
        reply = isVI
          ? `Đã nhận chỉ thị: "${text}". Robot đã ghi nhận yêu cầu và sẵn sàng thực thi.`
          : `Command received: "${text}". Ready to execute.`;
        audioFeedback = isVI ? 'Đã tiếp nhận lệnh từ bạn.' : 'Command accepted.';
      }

      const robotMessage: ChatMessage = {
        id: `robot-${Date.now()}`,
        sender: 'robot',
        text: reply,
        timestamp: new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
        inputType: actualInputType,
        audioFeedback,
      };

      setSessions(prev => prev.map(s => s.id === activeSession.id ? { ...s, messages: [...updatedMessages, robotMessage] } : s));
      setIsProcessing(false);

      if (audioFeedback) {
        speakAudio(audioFeedback);
      }
    }, 600);
  };

  // Create new session
  const handleNewSession = () => {
    const newSession: ConversationSession = {
      id: `session-${Date.now()}`,
      title: isVI ? `Hội thoại mới #${sessions.length + 1}` : `New Conversation #${sessions.length + 1}`,
      createdAt: new Date().toLocaleTimeString(isVI ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
      messages: []
    };
    setSessions([newSession, ...sessions]);
    setActiveSessionId(newSession.id);
  };

  // Delete session
  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const remain = sessions.filter(s => s.id !== id);
    setSessions(remain);
    if (activeSessionId === id && remain.length > 0) {
      setActiveSessionId(remain[0].id);
    }
  };

  // Filter sessions
  const filteredSessions = sessions.filter(s => 
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.messages.some(m => m.text.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="mx-auto max-w-[1700px] p-4 lg:p-6 space-y-6" data-testid="ai-assistant-page">
      {/* Top Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-xs text-xl">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              {isVI ? 'Trung Tâm Lệnh & Hội Thoại AI' : 'AI Command & Conversation Center'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              {selectedHouse ? selectedHouse.house.houseName : (isVI ? 'Chọn ngôi nhà' : 'Select house')} · {isVI ? 'Giao tiếp tương tác hai chiều bằng giọng nói và văn bản với Robot' : 'Bidirectional voice and text communication with Robot'}
            </p>
          </div>
        </div>

        {/* Global Controls: TTS Audio Synthesis */}
        <div className="flex items-center space-x-3 bg-slate-50 border border-slate-200/80 p-2 rounded-2xl">
          <button
            type="button"
            onClick={() => setTtsEnabled(!ttsEnabled)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
              ttsEnabled ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-200 text-slate-600'
            }`}
            title={isVI ? 'Bật/tắt đọc bằng giọng nói' : 'Toggle speech audio'}
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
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
          </div>

          {/* Sessions List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredSessions.length === 0 ? (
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
                      {lastMsg ? lastMsg.text : (isVI ? 'Chưa có tin nhắn' : 'No messages yet')}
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
          <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3">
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

            {/* Message List */}
            {activeSession?.messages.map(msg => {
              const isUser = msg.sender === 'user';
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
                  onChange={e => setInputText(e.target.value)}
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
                disabled={!inputText.trim() || isProcessing}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-600 hover:bg-purple-700 text-white transition shadow-md shadow-purple-600/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title={isVI ? 'Gửi tin nhắn' : 'Send message'}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>

        </div>

      </div>
    </div>
  );
};
