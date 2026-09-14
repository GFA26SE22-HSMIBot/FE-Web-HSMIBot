import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, 
  Camera, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Moon, 
  Sun, 
  Lightbulb, 
  RotateCw, 
  ShieldAlert, 
  Wifi, 
  BatteryMedium, 
  Crosshair, 
  Eye, 
  Sparkles, 
  Maximize2, 
  Minimize2,
  ChevronUp, 
  ChevronDown, 
  ChevronLeft, 
  ChevronRight,
  Radio,
  Play,
  Pause,
  Layers,
  Smartphone
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface CameraScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  onBack?: () => void;
}

export const CameraScreen: React.FC<CameraScreenProps> = ({
  user,
  lang,
  onBack
}) => {
  const t = mobileTranslations[lang];

  // Landscape / Fullscreen state
  const [isLandscapeMode, setIsLandscapeMode] = useState(false);

  // Camera Live Controls
  const [isMicOn, setIsMicOn] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isNightVision, setIsNightVision] = useState(false);
  const [isSpotlightOn, setIsSpotlightOn] = useState(false);
  const [isAutoTracking, setIsAutoTracking] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // PTZ Gimbal Angles
  const [panAngle, setPanAngle] = useState(0); // -180 to 180 deg
  const [tiltAngle, setTiltAngle] = useState(15); // -30 to 60 deg
  const [activeDirection, setActiveDirection] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handlePtzMove = (direction: 'up' | 'down' | 'left' | 'right') => {
    setActiveDirection(direction);
    setTimeout(() => setActiveDirection(null), 300);

    if (direction === 'up') setTiltAngle((prev) => Math.min(60, prev + 10));
    if (direction === 'down') setTiltAngle((prev) => Math.max(-20, prev - 10));
    if (direction === 'left') setPanAngle((prev) => (prev - 15 < -180 ? 180 : prev - 15));
    if (direction === 'right') setPanAngle((prev) => (prev + 15 > 180 ? -180 : prev + 15));
  };

  const handleSnapshot = () => {
    showToast(lang === 'vi' ? '📸 Đã chụp ảnh và lưu vào thư viện!' : '📸 Snapshot saved to gallery!');
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      setIsRecording(false);
      showToast(lang === 'vi' ? '⏹️ Đã dừng ghi và lưu đoạn video clip.' : '⏹️ Video recording saved.');
    } else {
      setIsRecording(true);
      showToast(lang === 'vi' ? '⏺️ Đang ghi hình video 4K FPV...' : '⏺️ Recording 4K video stream...');
    }
  };

  const handleToggleMic = () => {
    setIsMicOn(!isMicOn);
    showToast(!isMicOn 
      ? (lang === 'vi' ? '🎙️ Đã bật Micro đàm thoại 2 chiều!' : '🎙️ 2-Way Intercom Mic ON!') 
      : (lang === 'vi' ? 'Đã tắt Micro' : 'Microphone OFF')
    );
  };

  return (
    <div className="min-h-full p-4 space-y-4 pb-8 select-none bg-slate-50 text-slate-900 relative">
      
      {/* Toast Alert - Bright & Fresh Theme */}
      {toastMessage && (
        <div className="fixed top-14 left-4 right-4 z-50 bg-white/95 border border-emerald-200 text-emerald-950 px-4 py-3 rounded-2xl shadow-xl shadow-emerald-500/10 flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold leading-snug flex-1">{toastMessage}</span>
        </div>
      )}

      {/* Main 4K Video Viewport with AI Overlays (Clicking opens landscape fullscreen) */}
      <div 
        onClick={() => setIsLandscapeMode(true)}
        className="relative aspect-video rounded-3xl overflow-hidden bg-slate-950 border border-slate-850 shadow-lg group cursor-pointer"
      >
        {/* Stream Source Simulation */}
        <img
          src={
            isNightVision
              ? 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800&auto=format&fit=crop&q=80'
              : 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800&auto=format&fit=crop&q=80'
          }
          alt="Robot Live FPV Stream"
          className={`w-full h-full object-cover transition-all duration-300 ${
            isNightVision ? 'grayscale contrast-125 brightness-90' : ''
          }`}
        />

        {/* AI Bounding Box Tracker Simulation */}
        {isAutoTracking && (
          <div className="absolute top-[26%] left-[42%] w-[28%] h-[48%] border-2 border-emerald-400 rounded-xl bg-emerald-500/10 pointer-events-none transition-all duration-500">
            <div className="absolute -top-5 left-0 bg-emerald-600 text-white text-[8px] font-mono font-black px-1.5 py-0.5 rounded shadow-xs flex items-center gap-1">
              <Crosshair className="w-2.5 h-2.5" />
              <span>Gia Chủ • 99%</span>
            </div>
            <div className="absolute bottom-1 right-1 text-[8px] font-mono text-emerald-300 font-bold bg-slate-900/80 px-1 rounded">
              Dist: 2.1m
            </div>
          </div>
        )}

        {/* Top Video Telemetry HUD */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] text-white font-mono pointer-events-none">
          <div className="flex items-center gap-1.5">
            <span className="bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded-lg border border-white/10">
              4K 30FPS
            </span>
            <span className="bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded-lg border border-white/10 text-emerald-400 font-bold">
              18ms
            </span>
            {isRecording && (
              <span className="bg-red-600 text-white px-2 py-0.5 rounded-lg font-bold flex items-center gap-1 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                REC 00:24
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded-lg border border-white/10">
            <span>Pan: {panAngle}°</span>
            <span>|</span>
            <span>Tilt: {tiltAngle}°</span>
          </div>
        </div>

        {/* Spotlight Beam Indicator */}
        {isSpotlightOn && (
          <div className="absolute inset-0 bg-radial from-amber-200/20 via-transparent to-transparent pointer-events-none"></div>
        )}

        {/* Fullscreen Landscape Button Overlay Prompt */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-300 bg-slate-950/40">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLandscapeMode(true);
            }}
            className="px-4 py-2 bg-blue-600/90 hover:bg-blue-600 text-white text-xs font-bold rounded-2xl flex items-center gap-2 shadow-xl backdrop-blur-xs transition transform hover:scale-105"
          >
            <Maximize2 className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Xem màn hình ngang 16:9' : 'Open Landscape Fullscreen'}</span>
          </button>
        </div>

        {/* Bottom Stream Status */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] text-white font-mono bg-slate-900/80 backdrop-blur-xs px-3 py-1.5 rounded-2xl border border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>H.265 • E2EE Encrypted</span>
          </div>
          <div className="flex items-center gap-1.5 text-blue-300 font-bold">
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Chạm để xoay ngang' : 'Tap to expand'}</span>
          </div>
        </div>

      </div>

      {/* 3. Quick Action Ribbon (Chụp ảnh, Ghi hình, Đàm thoại, Hồng ngoại, Đèn rọi) */}
      <div className="grid grid-cols-5 gap-2">
        
        {/* Snapshot */}
        <button
          type="button"
          onClick={handleSnapshot}
          className="p-2.5 rounded-2xl bg-white border border-slate-200 shadow-2xs hover:bg-slate-50 flex flex-col items-center justify-center text-center cursor-pointer transition active:scale-95"
        >
          <Camera className="w-4 h-4 text-slate-700 mb-1" />
          <span className="text-[9px] font-bold text-slate-700 leading-tight">
            {lang === 'vi' ? 'Chụp Ảnh' : 'Snapshot'}
          </span>
        </button>

        {/* Record Clip */}
        <button
          type="button"
          onClick={handleToggleRecord}
          className={`p-2.5 rounded-2xl border shadow-2xs flex flex-col items-center justify-center text-center cursor-pointer transition active:scale-95 ${
            isRecording 
              ? 'bg-red-500 border-red-600 text-white animate-pulse' 
              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
          }`}
        >
          <div className={`w-3.5 h-3.5 rounded-full mb-1 ${isRecording ? 'bg-white' : 'bg-red-500'}`} />
          <span className={`text-[9px] font-bold leading-tight ${isRecording ? 'text-white' : 'text-slate-700'}`}>
            {isRecording ? (lang === 'vi' ? 'Đang Ghi' : 'Recording') : (lang === 'vi' ? 'Ghi Hình' : 'Record')}
          </span>
        </button>

        {/* Intercom Mic */}
        <button
          type="button"
          onClick={handleToggleMic}
          className={`p-2.5 rounded-2xl border shadow-2xs flex flex-col items-center justify-center text-center cursor-pointer transition active:scale-95 ${
            isMicOn 
              ? 'bg-blue-600 border-blue-700 text-white shadow-blue-500/25' 
              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
          }`}
        >
          {isMicOn ? <Mic className="w-4 h-4 mb-1" /> : <MicOff className="w-4 h-4 mb-1 text-slate-400" />}
          <span className={`text-[9px] font-bold leading-tight ${isMicOn ? 'text-white' : 'text-slate-700'}`}>
            {lang === 'vi' ? 'Nói 2 Chiều' : 'Intercom'}
          </span>
        </button>

        {/* Night Vision IR */}
        <button
          type="button"
          onClick={() => {
            setIsNightVision(!isNightVision);
            showToast(!isNightVision 
              ? (lang === 'vi' ? '🌙 Đã bật chế độ Hồng Ngoại ban đêm (Night Vision)!' : '🌙 IR Night Vision Enabled!') 
              : (lang === 'vi' ? 'Đã tắt Hồng Ngoại' : 'Night Vision Disabled')
            );
          }}
          className={`p-2.5 rounded-2xl border shadow-2xs flex flex-col items-center justify-center text-center cursor-pointer transition active:scale-95 ${
            isNightVision 
              ? 'bg-purple-600 border-purple-700 text-white shadow-purple-500/25' 
              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
          }`}
        >
          <Moon className="w-4 h-4 mb-1" />
          <span className={`text-[9px] font-bold leading-tight ${isNightVision ? 'text-white' : 'text-slate-700'}`}>
            {lang === 'vi' ? 'Hồng Ngoại' : 'Night IR'}
          </span>
        </button>

        {/* Spotlight */}
        <button
          type="button"
          onClick={() => {
            setIsSpotlightOn(!isSpotlightOn);
            showToast(!isSpotlightOn 
              ? (lang === 'vi' ? '💡 Đã bật Đèn Pha LED rọi sáng trên Robot!' : '💡 Robot LED Spotlight ON!') 
              : (lang === 'vi' ? 'Đã tắt Đèn Pha' : 'Spotlight OFF')
            );
          }}
          className={`p-2.5 rounded-2xl border shadow-2xs flex flex-col items-center justify-center text-center cursor-pointer transition active:scale-95 ${
            isSpotlightOn 
              ? 'bg-amber-500 border-amber-600 text-white shadow-amber-500/25' 
              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
          }`}
        >
          <Lightbulb className="w-4 h-4 mb-1" />
          <span className={`text-[9px] font-bold leading-tight ${isSpotlightOn ? 'text-white' : 'text-slate-700'}`}>
            {lang === 'vi' ? 'Đèn Rọi' : 'Spotlight'}
          </span>
        </button>

      </div>

      {/* 4. Dual Virtual Joystick & PTZ Gimbal Control Pad */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-black text-slate-900">
              {lang === 'vi' ? 'Điều Khiển Hướng Di Chuyển & Góc Nhìn' : 'Drive & Pan-Tilt Gimbal Control'}
            </h3>
            <p className="text-[10px] text-slate-500 font-medium">
              {lang === 'vi' ? 'Điều hướng Robot di chuyển & ngước/cúi camera' : 'Drive robot base and adjust camera angle'}
            </p>
          </div>
          
          <button
            type="button"
            onClick={() => {
              setPanAngle(0);
              setTiltAngle(15);
              showToast(lang === 'vi' ? 'Đã căn giữa Camera' : 'Camera Centered');
            }}
            className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-xl border border-blue-200 hover:bg-blue-100 transition cursor-pointer"
          >
            {lang === 'vi' ? 'Căn Giữa' : 'Center'}
          </button>
        </div>

        {/* D-Pad Controller */}
        <div className="flex items-center justify-center pt-2 pb-1">
          <div className="relative w-44 h-44 bg-slate-100 rounded-full border-4 border-slate-200 flex items-center justify-center shadow-inner">
            
            {/* UP */}
            <button
              type="button"
              onClick={() => handlePtzMove('up')}
              className={`absolute top-2 w-11 h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 flex items-center justify-center shadow-xs hover:bg-blue-50 hover:text-blue-600 transition active:scale-90 cursor-pointer ${
                activeDirection === 'up' ? 'bg-blue-600 text-white' : ''
              }`}
            >
              <ChevronUp className="w-6 h-6" />
            </button>

            {/* DOWN */}
            <button
              type="button"
              onClick={() => handlePtzMove('down')}
              className={`absolute bottom-2 w-11 h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 flex items-center justify-center shadow-xs hover:bg-blue-50 hover:text-blue-600 transition active:scale-90 cursor-pointer ${
                activeDirection === 'down' ? 'bg-blue-600 text-white' : ''
              }`}
            >
              <ChevronDown className="w-6 h-6" />
            </button>

            {/* LEFT */}
            <button
              type="button"
              onClick={() => handlePtzMove('left')}
              className={`absolute left-2 w-11 h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 flex items-center justify-center shadow-xs hover:bg-blue-50 hover:text-blue-600 transition active:scale-90 cursor-pointer ${
                activeDirection === 'left' ? 'bg-blue-600 text-white' : ''
              }`}
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            {/* RIGHT */}
            <button
              type="button"
              onClick={() => handlePtzMove('right')}
              className={`absolute right-2 w-11 h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 flex items-center justify-center shadow-xs hover:bg-blue-50 hover:text-blue-600 transition active:scale-90 cursor-pointer ${
                activeDirection === 'right' ? 'bg-blue-600 text-white' : ''
              }`}
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            {/* CENTER CORE */}
            <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md font-mono font-bold text-[10px]">
              PTZ
            </div>

          </div>
        </div>

        {/* Auto Tracking AI Toggle */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Crosshair className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-bold text-slate-800">
              {lang === 'vi' ? 'AI Tự Động Bám Mục Tiêu (Auto-Tracking)' : 'Smart AI Auto-Tracking'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsAutoTracking(!isAutoTracking);
              showToast(!isAutoTracking 
                ? (lang === 'vi' ? 'Đã bật AI bám mục tiêu' : 'Auto-tracking enabled') 
                : (lang === 'vi' ? 'Đã tắt AI bám mục tiêu' : 'Auto-tracking disabled')
              );
            }}
            className={`w-11 h-6 rounded-full transition p-0.5 cursor-pointer ${
              isAutoTracking ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
          >
            <div className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
              isAutoTracking ? 'translate-x-5' : 'translate-x-0'
            }`} />
          </button>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* 5. FULLSCREEN LANDSCAPE VIEWPORT MODAL (Màn hình bự nằm ngang)             */}
      {/* ========================================================================= */}
      {isLandscapeMode && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden select-none animate-in fade-in zoom-in-95 duration-200">
          
          {/* Main Landscape Stream Surface */}
          <div className="relative w-full h-full flex items-center justify-center">
            
            <img
              src={
                isNightVision
                  ? 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200&auto=format&fit=crop&q=80'
                  : 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&auto=format&fit=crop&q=80'
              }
              alt="Landscape Robot Live Stream"
              className={`w-full h-full object-cover ${
                isNightVision ? 'grayscale contrast-125 brightness-90' : ''
              }`}
            />

            {/* Spotlight overlay */}
            {isSpotlightOn && (
              <div className="absolute inset-0 bg-radial from-amber-200/20 via-transparent to-transparent pointer-events-none"></div>
            )}

            {/* AI Bounding Box Tracking Box in Landscape */}
            {isAutoTracking && (
              <div className="absolute top-[28%] left-[44%] w-[22%] h-[46%] border-2 border-emerald-400 rounded-xl bg-emerald-500/10 pointer-events-none">
                <div className="absolute -top-5 left-0 bg-emerald-600 text-white text-[9px] font-mono font-black px-2 py-0.5 rounded shadow-xs flex items-center gap-1">
                  <Crosshair className="w-3 h-3" />
                  <span>Gia Chủ • 99%</span>
                </div>
                <div className="absolute bottom-1 right-1 text-[9px] font-mono text-emerald-300 font-bold bg-slate-900/80 px-1.5 py-0.5 rounded">
                  Dist: 2.1m
                </div>
              </div>
            )}

            {/* Top Landscape Bar: Exit Button, Telemetry & Status */}
            <div className="absolute top-3 left-4 right-4 flex items-center justify-between z-20 pointer-events-auto">
              
              {/* Exit Button (Thoát ra màn hình dọc) */}
              <button
                type="button"
                onClick={() => setIsLandscapeMode(false)}
                className="px-3.5 py-2 bg-slate-900/80 hover:bg-slate-900 text-white rounded-2xl border border-white/20 shadow-lg flex items-center space-x-2 backdrop-blur-md transition cursor-pointer active:scale-95 group"
                title={lang === 'vi' ? 'Thoát chế độ toàn màn hình ngang' : 'Exit landscape view'}
              >
                <Minimize2 className="w-4 h-4 text-blue-400 group-hover:scale-110 transition" />
                <span className="text-xs font-black tracking-tight">
                  {lang === 'vi' ? 'Màn hình dọc' : 'Exit Landscape'}
                </span>
              </button>

              {/* Center Telemetry */}
              <div className="flex items-center space-x-2 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-white/20 text-xs font-mono text-white">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                <span className="font-bold text-red-400">4K LIVE</span>
                <span className="text-slate-400">|</span>
                <span className="text-emerald-400">18ms</span>
                <span className="text-slate-400">|</span>
                <span>Pan: {panAngle}° Tilt: {tiltAngle}°</span>
              </div>

              {/* Right: Quick Recording Tag */}
              <div className="flex items-center space-x-2">
                {isRecording && (
                  <span className="bg-red-600 text-white text-xs font-mono font-bold px-3 py-1.5 rounded-2xl animate-pulse shadow-md flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-white"></span>
                    REC 00:24
                  </span>
                )}
                <span className="bg-emerald-600/80 text-white text-xs font-mono px-2.5 py-1.5 rounded-2xl border border-emerald-400/40">
                  ROS2 WebRTC
                </span>
              </div>

            </div>

            {/* Left-Side Virtual Joystick HUD on Landscape */}
            <div className="absolute bottom-6 left-6 z-20 pointer-events-auto">
              <div className="relative w-36 h-36 bg-slate-950/70 backdrop-blur-md rounded-full border-2 border-white/20 flex items-center justify-center shadow-2xl">
                {/* UP */}
                <button
                  type="button"
                  onClick={() => handlePtzMove('up')}
                  className="absolute top-1.5 w-9 h-9 rounded-xl bg-slate-800/90 text-white flex items-center justify-center hover:bg-blue-600 active:scale-90 transition cursor-pointer border border-white/10"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                {/* DOWN */}
                <button
                  type="button"
                  onClick={() => handlePtzMove('down')}
                  className="absolute bottom-1.5 w-9 h-9 rounded-xl bg-slate-800/90 text-white flex items-center justify-center hover:bg-blue-600 active:scale-90 transition cursor-pointer border border-white/10"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
                {/* LEFT */}
                <button
                  type="button"
                  onClick={() => handlePtzMove('left')}
                  className="absolute left-1.5 w-9 h-9 rounded-xl bg-slate-800/90 text-white flex items-center justify-center hover:bg-blue-600 active:scale-90 transition cursor-pointer border border-white/10"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                {/* RIGHT */}
                <button
                  type="button"
                  onClick={() => handlePtzMove('right')}
                  className="absolute right-1.5 w-9 h-9 rounded-xl bg-slate-800/90 text-white flex items-center justify-center hover:bg-blue-600 active:scale-90 transition cursor-pointer border border-white/10"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                {/* CENTER */}
                <button
                  type="button"
                  onClick={() => {
                    setPanAngle(0);
                    setTiltAngle(15);
                  }}
                  className="w-10 h-10 rounded-full bg-blue-600 text-white font-mono text-[9px] font-black flex items-center justify-center shadow-lg active:scale-95"
                >
                  PTZ
                </button>
              </div>
            </div>

            {/* Right-Side Action Controls HUD on Landscape */}
            <div className="absolute bottom-6 right-6 z-20 flex flex-col space-y-2.5 pointer-events-auto">
              
              {/* Snapshot */}
              <button
                type="button"
                onClick={handleSnapshot}
                className="w-11 h-11 rounded-2xl bg-slate-900/80 hover:bg-blue-600 text-white flex items-center justify-center shadow-lg border border-white/20 backdrop-blur-md transition cursor-pointer active:scale-90"
                title="Snapshot"
              >
                <Camera className="w-5 h-5" />
              </button>

              {/* Record Clip */}
              <button
                type="button"
                onClick={handleToggleRecord}
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg border border-white/20 backdrop-blur-md transition cursor-pointer active:scale-90 ${
                  isRecording ? 'bg-red-600 text-white animate-pulse' : 'bg-slate-900/80 text-white hover:bg-slate-800'
                }`}
                title="Record"
              >
                <div className={`w-4 h-4 rounded-full ${isRecording ? 'bg-white' : 'bg-red-500'}`} />
              </button>

              {/* Intercom Mic */}
              <button
                type="button"
                onClick={handleToggleMic}
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg border border-white/20 backdrop-blur-md transition cursor-pointer active:scale-90 ${
                  isMicOn ? 'bg-blue-600 text-white' : 'bg-slate-900/80 text-white hover:bg-slate-800'
                }`}
                title="Intercom Mic"
              >
                {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5 text-slate-400" />}
              </button>

              {/* Night Vision */}
              <button
                type="button"
                onClick={() => setIsNightVision(!isNightVision)}
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg border border-white/20 backdrop-blur-md transition cursor-pointer active:scale-90 ${
                  isNightVision ? 'bg-purple-600 text-white' : 'bg-slate-900/80 text-white hover:bg-slate-800'
                }`}
                title="Night Vision"
              >
                <Moon className="w-5 h-5" />
              </button>

              {/* Spotlight */}
              <button
                type="button"
                onClick={() => setIsSpotlightOn(!isSpotlightOn)}
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg border border-white/20 backdrop-blur-md transition cursor-pointer active:scale-90 ${
                  isSpotlightOn ? 'bg-amber-500 text-white' : 'bg-slate-900/80 text-white hover:bg-slate-800'
                }`}
                title="Spotlight"
              >
                <Lightbulb className="w-5 h-5" />
              </button>

            </div>

            {/* Bottom Centered Subtitle / AI status */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-900/80 backdrop-blur-md px-4 py-1 rounded-full border border-white/10 text-[10px] text-slate-300 font-mono flex items-center gap-2 pointer-events-none">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>Ultra-Wide 16:9 • E2EE Encrypted ROS2 Stream</span>
            </div>

          </div>

        </div>
      )}

    </div>
  );
};
