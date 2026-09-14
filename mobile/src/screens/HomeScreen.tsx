import React, { useState } from 'react';
import { 
  Shield, 
  Home, 
  Video, 
  Volume2, 
  RotateCcw, 
  Radio, 
  ChevronRight, 
  Play, 
  Pause,
  Hand,
  Bell,
  Thermometer,
  Droplets,
  Battery,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Bot
} from 'lucide-react';
import { MobileUserProfile, MobileLanguage, MobileTabId } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface MobileHomeScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  onNavigate: (tab: MobileTabId) => void;
}

export const MobileHomeScreen: React.FC<MobileHomeScreenProps> = ({
  user,
  lang,
  onNavigate
}) => {
  const t = mobileTranslations[lang];

  // Interactive Simulation States
  const [isPatrolling, setIsPatrolling] = useState(true);
  const [sirenActive, setSirenActive] = useState(false);
  const [eStopActive, setEStopActive] = useState(false);
  const [isReturningDock, setIsReturningDock] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleTogglePatrol = () => {
    if (isPatrolling) {
      setIsPatrolling(false);
      showToast(lang === 'vi' ? 'Đã tạm dừng tuần tra tự động (Pause Patrol)' : 'Patrol paused by user.');
    } else {
      setIsPatrolling(true);
      setEStopActive(false);
      showToast(lang === 'vi' ? 'Đang tiếp tục lộ trình tuần tra Nav2...' : 'Resumed autonomous patrol route.');
    }
  };

  const handleReturnDock = () => {
    setIsReturningDock(true);
    showToast(lang === 'vi' ? 'Robot đang tự động quay về trạm sạc Docking...' : 'Robot returning to auto-docking station...');
    setTimeout(() => {
      setIsReturningDock(false);
    }, 4000);
  };

  const handleToggleSiren = () => {
    if (sirenActive) {
      setSirenActive(false);
      showToast(lang === 'vi' ? 'Đã tắt còi báo động khẩn cấp.' : 'Emergency siren turned off.');
    } else {
      setSirenActive(true);
      showToast(lang === 'vi' ? '🚨 ĐANG PHÁT CÒI 105dB TẠI ROBOT!' : '🚨 105dB SIREN TRIGGERED ON ROBOT!');
    }
  };

  const handleEStop = () => {
    setEStopActive(true);
    setIsPatrolling(false);
    showToast(lang === 'vi' ? '🛑 PHANH KHẨN CẤP E-STOP: Robot đã dừng ngay lập tức!' : '🛑 E-STOP ACTIVATED: Robot halted immediately!');
  };

  return (
    <div className="p-4 space-y-4 pb-8 select-none font-['Plus_Jakarta_Sans',sans-serif]">
      
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-14 left-4 right-4 z-50 bg-white/95 border border-blue-200 text-slate-900 px-4 py-3 rounded-2xl shadow-xl shadow-blue-500/10 flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold leading-snug flex-1">{toastMessage}</span>
        </div>
      )}

      {/* 1. Hero Card: Patrol Status Active (Deep Royal Blue Gradient) */}
      <div className="bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 rounded-3xl p-4 text-white shadow-md shadow-blue-500/20 relative overflow-hidden">
        
        {/* Card Header Tag */}
        <div className="flex items-center justify-between mb-2 relative z-10">
          <span className="text-[10px] font-black uppercase tracking-wider text-blue-200">
            {isPatrolling ? 'PATROL STATUS: ACTIVE' : (eStopActive ? 'PATROL STATUS: E-STOPPED' : 'PATROL STATUS: PAUSED')}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[9px] font-mono font-bold backdrop-blur-xs">
            NAV2 AUTO
          </span>
        </div>

        {/* Card Title & Subtitle */}
        <div className="mb-3 relative z-10">
          <h2 className="text-base font-black text-white tracking-tight leading-snug">
            Zone B: Living Room Perimeter
          </h2>
          <p className="text-[10px] text-blue-100 font-mono mt-0.5">
            WP 3/8 • Speed: {isPatrolling ? '0.35 m/s' : '0.00 m/s'} • Next: Kitchen
          </p>
        </div>

        {/* 2 Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-0.5 relative z-10">
          <button
            type="button"
            onClick={handleTogglePatrol}
            className="py-2.5 px-3 rounded-2xl bg-white hover:bg-slate-50 text-blue-600 text-xs font-black shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer active:scale-98 transition"
          >
            {isPatrolling ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-blue-600" />
                <span>Pause Patrol</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-blue-600" />
                <span>Resume Patrol</span>
              </>
            )}
          </button>
          
          <button
            type="button"
            onClick={handleReturnDock}
            disabled={isReturningDock}
            className="py-2.5 px-3 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white text-xs font-black border border-white/20 flex items-center justify-center space-x-1.5 cursor-pointer active:scale-98 transition disabled:opacity-50"
          >
            <Home className="w-3.5 h-3.5" />
            <span>{isReturningDock ? (lang === 'vi' ? 'Đang về...' : 'Docking...') : 'Return Dock'}</span>
          </button>
        </div>
      </div>

      {/* 2. Robot Diagnostics Section (3 Metric Cards: Battery 84%, Temp 28.4°C, Humidity 55%) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
            ROBOT DIAGNOSTICS
          </span>
          <span className="text-[10px] font-bold text-emerald-600 font-mono tracking-wider">
            ALL SENSORS NORMAL
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          
          {/* Battery Level Card */}
          <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-emerald-600 text-xs mb-1">
              <Battery className="w-4 h-4 fill-emerald-600 text-emerald-600" />
              <span className="text-[10px] text-slate-400 font-mono font-medium">24.2V</span>
            </div>
            <div className="text-base font-black text-slate-900 leading-tight">84%</div>
            <div className="text-[10px] text-slate-500 font-medium mt-0.5">Battery Level</div>
          </div>

          {/* Ambient Temp Card */}
          <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-amber-500 text-xs mb-1">
              <Thermometer className="w-4 h-4 text-amber-500" />
              <span className="text-[10px] text-slate-400 font-mono font-medium">42°C</span>
            </div>
            <div className="text-base font-black text-slate-900 leading-tight">28.4°C</div>
            <div className="text-[10px] text-slate-500 font-medium mt-0.5">Ambient Temp</div>
          </div>

          {/* Humidity Card */}
          <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-blue-500 text-xs mb-1">
              <Droplets className="w-4 h-4 fill-blue-500 text-blue-500" />
              <span className="text-[10px] text-emerald-600 font-bold">Optimal</span>
            </div>
            <div className="text-base font-black text-slate-900 leading-tight">55%</div>
            <div className="text-[10px] text-slate-500 font-medium mt-0.5">Humidity</div>
          </div>

        </div>
      </div>

      {/* 3. Emergency & Controls Section (E-STOP & Siren Alarm) */}
      <div className="space-y-2">
        <div className="px-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
            EMERGENCY & CONTROLS
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          
          {/* E-STOP Card */}
          <button
            type="button"
            onClick={handleEStop}
            className={`p-3 rounded-2xl border flex items-center space-x-2.5 shadow-2xs transition text-left cursor-pointer active:scale-98 ${
              eStopActive 
                ? 'bg-red-500 border-red-600 text-white animate-pulse' 
                : 'bg-rose-50/70 border-rose-200 hover:bg-rose-100/70'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
              eStopActive ? 'bg-white text-red-600' : 'bg-rose-600 text-white'
            }`}>
              <Hand className="w-4 h-4" />
            </div>
            <div>
              <div className={`text-xs font-black ${eStopActive ? 'text-white' : 'text-rose-900'}`}>
                E-STOP
              </div>
              <div className={`text-[10px] font-medium ${eStopActive ? 'text-red-100' : 'text-rose-700'}`}>
                {eStopActive ? 'BRAKE ACTIVE' : 'Instant Brake'}
              </div>
            </div>
          </button>

          {/* Siren Alarm Card */}
          <button
            type="button"
            onClick={handleToggleSiren}
            className={`p-3 rounded-2xl border flex items-center space-x-2.5 shadow-2xs transition text-left cursor-pointer active:scale-98 ${
              sirenActive 
                ? 'bg-amber-500 border-amber-600 text-white animate-pulse shadow-md shadow-amber-500/30' 
                : 'bg-amber-50/70 border-amber-200 hover:bg-amber-100/70'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
              sirenActive ? 'bg-white text-amber-600' : 'bg-amber-500 text-white'
            }`}>
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className={`text-xs font-black ${sirenActive ? 'text-white' : 'text-amber-900'}`}>
                Siren Alarm
              </div>
              <div className={`text-[10px] font-medium ${sirenActive ? 'text-amber-100' : 'text-amber-700'}`}>
                {sirenActive ? '105dB SOUNDING' : 'Sound Alert'}
              </div>
            </div>
          </button>

        </div>
      </div>

      {/* 4. Live Feeds Section (Main Cam + SLAM 2D Costmap) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
            LIVE FEEDS
          </span>
          <button
            type="button"
            onClick={() => onNavigate('camera')}
            className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-0.5 cursor-pointer"
          >
            <span>Open Full Camera</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          
          {/* Feed 1: Main Cam (Click navigates to camera tab) */}
          <div 
            onClick={() => onNavigate('camera')}
            className="relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xs group cursor-pointer"
          >
            <img
              src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=400&auto=format&fit=crop&q=80"
              alt="Main Cam"
              className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition duration-300"
            />
            
            <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
              <span className="bg-red-600 text-white text-[8px] font-mono font-black px-1.5 py-0.2 rounded flex items-center gap-1">
                <span>LIVE HD</span>
                <Video className="w-2.5 h-2.5" />
              </span>
            </div>

            <div className="absolute top-1.5 right-1.5">
              <span className="bg-emerald-600/95 text-white text-[8px] font-mono px-1.5 py-0.2 rounded font-bold">
                Person: 98%
              </span>
            </div>

            <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between text-[8px] font-mono text-slate-300 bg-slate-900/80 backdrop-blur-xs px-1.5 py-0.5 rounded">
              <span>Main Cam</span>
              <span>1080p • 30 FPS</span>
            </div>
          </div>

          {/* Feed 2: SLAM 2D Map (Click navigates to map tab) */}
          <div 
            onClick={() => onNavigate('map')}
            className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xs flex flex-col justify-between p-2 group cursor-pointer hover:border-cyan-500/50 transition"
          >
            <div className="flex items-center justify-between">
              <span className="bg-cyan-900/90 text-cyan-200 text-[8px] font-mono font-bold px-1.5 py-0.2 rounded border border-cyan-500/30">
                SLAM 2D
              </span>
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            
            <div className="text-center font-mono py-1">
              <div className="text-[10px] font-bold text-white group-hover:text-cyan-300 transition">Living Room</div>
              <div className="text-[8px] text-cyan-400">Pose: (3.2, 1.8)</div>
            </div>

            <div className="flex items-center justify-between text-[8px] font-mono text-slate-400 border-t border-slate-800 pt-1">
              <span>Nav2 Costmap</span>
              <span className="text-emerald-400 font-bold">● 10 Hz</span>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
};
