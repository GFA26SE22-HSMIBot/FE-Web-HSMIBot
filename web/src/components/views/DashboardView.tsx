import React, { useState } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  AlertOctagon, 
  ShieldCheck, 
  Eye, 
  Radar, 
  Thermometer, 
  Volume2, 
  Wind, 
  Zap, 
  Sparkles,
  Radio,
  MapPin,
  Flame,
  AlertTriangle,
  Clock,
  CalendarClock,
  ChevronRight,
  CheckCircle2,
  ShieldAlert,
  ArrowUpRight,
  Gamepad2,
  Droplets,
  Activity,
  Bell,
  Compass,
  ArrowRight,
  Bot
} from 'lucide-react';
import { Language, RobotTelemetry, SecurityIncident } from '../../types';
import { translations } from '../../i18n/translations';

interface DashboardViewProps {
  lang: Language;
  telemetry: RobotTelemetry;
  setTelemetry: React.Dispatch<React.SetStateAction<RobotTelemetry>>;
  onOpenIncident: (incident: SecurityIncident) => void;
  incidents?: SecurityIncident[];
  onNavigateTab?: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  telemetry,
  setTelemetry,
  onOpenIncident,
  incidents = [],
  onNavigateTab
}) => {
  const t = translations[lang];
  const [activePreset, setActivePreset] = useState<string>('living_room');
  const [aiOverlay, setAiOverlay] = useState<boolean>(true);
  const [overviewTab, setOverviewTab] = useState<'alerts' | 'sensors' | 'schedule'>('alerts');

  // Fallback demo incidents if empty
  const displayIncidents: SecurityIncident[] = incidents.length > 0 ? incidents.slice(0, 3) : [
    {
      id: 'inc_demo_1',
      severity: 'danger',
      titleVI: 'Phát hiện Chuyển động Lạ tại Cửa Ban Công',
      titleEN: 'Unauthorized Motion Detected at Balcony Door',
      descVI: 'AI phát hiện hình thể người lạ đứng gần cửa sổ ban công lúc 02:14 sáng.',
      descEN: 'Neural vision identified unknown humanoid figure lingering near balcony door.',
      timestamp: lang === 'vi' ? '10 phút trước' : '10 mins ago',
      zoneVI: 'Ban Công Tầng 1',
      zoneEN: 'Balcony 1st Floor',
      snapshotType: 'person',
      resolved: false
    },
    {
      id: 'inc_demo_2',
      severity: 'warning',
      titleVI: 'Cảnh Báo Nhiệt Độ Cục Bộ Khu Vực Bếp',
      titleEN: 'Thermal Anomaly Detected in Kitchen Zone',
      descVI: 'Cảm biến hồng ngoại ghi nhận nhiệt độ tăng đột biến 48°C gần bếp nấu.',
      descEN: 'Infrared sensor flagged sudden 48°C heat plume near cooktop.',
      timestamp: lang === 'vi' ? '25 phút trước' : '25 mins ago',
      zoneVI: 'Khu Vực Bếp Ăn',
      zoneEN: 'Kitchen Cooking Island',
      snapshotType: 'fire',
      resolved: false
    },
    {
      id: 'inc_demo_3',
      severity: 'safe',
      titleVI: 'Hoàn Thành Tuần Tra Chu Vi Ban Đêm',
      titleEN: 'Night Security Sweep Patrol Completed',
      descVI: 'Robot hoàn tất lộ trình 4 điểm kiểm tra, không có bất thường.',
      descEN: 'AMR successfully patrolled all 4 perimeter checkpoints with 0 hazards.',
      timestamp: lang === 'vi' ? '1 giờ trước' : '1 hour ago',
      zoneVI: 'Toàn Bộ Mặt Bằng',
      zoneEN: 'Full Ground Perimeter',
      snapshotType: 'system',
      resolved: true
    }
  ];

  const handleTogglePatrol = () => {
    setTelemetry(prev => ({
      ...prev,
      mode: prev.mode === 'patrol' ? 'idle' : 'patrol',
      isDocked: false,
      isCharging: false
    }));
  };

  const handleReturnDock = () => {
    setTelemetry(prev => ({
      ...prev,
      mode: 'docking',
      currentZone: lang === 'vi' ? 'Trạm sạc Docking Station' : 'Docking Station'
    }));
    setTimeout(() => {
      setTelemetry(prev => ({
        ...prev,
        mode: 'charging',
        isDocked: true,
        isCharging: true
      }));
    }, 2000);
  };

  const handleEmergencyStop = () => {
    setTelemetry(prev => ({
      ...prev,
      mode: 'idle',
      speed: 0
    }));
  };

  const handleDispatchPreset = (zoneVI: string, zoneEN: string) => {
    setTelemetry(prev => ({
      ...prev,
      mode: 'patrol',
      currentZone: lang === 'vi' ? zoneVI : zoneEN,
      isDocked: false,
      isCharging: false,
      speed: 0.35
    }));
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* 1. Top Environmental Sensors & Current Robot Status (5 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Current Robot Status */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500 truncate">
              {lang === 'vi' ? 'Trạng thái Robot' : 'Robot Status'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 flex items-center space-x-1.5 truncate">
              <span className={`w-2 h-2 rounded-full shrink-0 ${
                telemetry.mode === 'patrol' 
                  ? 'bg-blue-500 animate-pulse' 
                  : telemetry.mode === 'charging' 
                    ? 'bg-amber-500' 
                    : 'bg-emerald-500'
              }`} />
              <span className="truncate">
                {telemetry.mode === 'patrol' 
                  ? (lang === 'vi' ? 'Tuần tra' : 'Patrol') 
                  : telemetry.mode === 'charging' 
                    ? (lang === 'vi' ? 'Đang sạc' : 'Charging') 
                    : (lang === 'vi' ? 'Sẵn sàng' : 'Ready')}
              </span>
              <span className="text-xs font-medium text-blue-600 shrink-0">
                {telemetry.battery}%
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Ambient Temperature */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Thermometer className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500 truncate">
              {lang === 'vi' ? 'Nhiệt độ Môi trường' : 'Ambient Temperature'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 truncate">
              24.8 °C <span className="text-xs font-medium text-emerald-600">{lang === 'vi' ? 'Tối ưu' : 'Optimal'}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Gas & Smoke Sensor MQ-2 */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500 truncate">
              {lang === 'vi' ? 'Khí Gas MQ-2 & Khói' : 'MQ-2 Gas & Smoke'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 truncate">
              18 PPM <span className="text-xs font-medium text-emerald-600">{lang === 'vi' ? 'An toàn' : 'Safe'}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Acoustic Noise */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500 truncate">
              {lang === 'vi' ? 'Độ ồn Âm thanh Micro' : 'Acoustic Sound Level'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 truncate">
              38 dB <span className="text-xs font-medium text-emerald-600">{lang === 'vi' ? 'Yên tĩnh' : 'Quiet'}</span>
            </div>
          </div>
        </div>

        {/* Card 5: Air Quality Index */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Wind className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500 truncate">
              {lang === 'vi' ? 'Chỉ số Không khí AQI' : 'Air Quality Index'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 truncate">
              18 AQI <span className="text-xs font-medium text-emerald-600">{lang === 'vi' ? 'Trong lành' : 'Clean & Fresh'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Live Vision Patrol & Overview Hub Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Live Camera Stream with Neural AI Bounding Boxes */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
              <h2 className="text-base font-bold text-slate-900">
                {lang === 'vi' ? 'Luồng Camera Tuần tra Trực tiếp 4K' : 'Live 4K Autonomous Patrol Feed'}
              </h2>
              <span className="text-xs font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                30 FPS • H.265
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleReturnDock}
                disabled={telemetry.isDocked}
                className="px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 text-slate-700 transition cursor-pointer disabled:opacity-40 flex items-center space-x-1"
                title={lang === 'vi' ? 'Về trạm sạc' : 'Return to Dock'}
              >
                <Zap className="w-3 h-3 text-amber-500" />
                <span>{t.returnDock}</span>
              </button>
              <button
                onClick={handleEmergencyStop}
                className="px-2.5 py-1 rounded-lg text-xs font-black bg-red-600 hover:bg-red-700 text-white transition shadow-xs cursor-pointer flex items-center space-x-1"
                title={lang === 'vi' ? 'Dừng khẩn cấp' : 'Emergency Stop'}
              >
                <AlertOctagon className="w-3 h-3" />
                <span>{t.emergencyStop}</span>
              </button>
              <button
                onClick={() => setAiOverlay(!aiOverlay)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  aiOverlay 
                    ? 'bg-blue-50 border-blue-200 text-blue-700' 
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                AI Bounding Box: {aiOverlay ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Video Stream Container Simulation */}
          <div className="relative aspect-video w-full bg-slate-950 rounded-xl overflow-hidden shadow-inner border border-slate-800">
            {/* Live Camera Backdrop (Modern Smart Living Room Patrol) */}
            <img
              src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1200&auto=format&fit=crop&q=80"
              alt="Live Patrol Feed"
              className="w-full h-full object-cover opacity-90"
            />

            {/* Scanline Animation */}
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-blue-500/10 to-transparent h-16 w-full animate-scan" />

            {/* AI Bounding Boxes Overlay */}
            {aiOverlay && (
              <>
                {/* Detected Person 1 */}
                <div className="absolute top-16 left-28 w-44 h-72 border-2 border-emerald-400 rounded-lg pointer-events-none shadow-[0_0_12px_rgba(52,211,153,0.4)]">
                  <div className="bg-emerald-500 text-slate-950 text-[10px] font-black px-1.5 py-0.5 rounded-t-sm flex items-center justify-between">
                    <span>PERSON #1</span>
                    <span>98.6%</span>
                  </div>
                  <div className="absolute bottom-1 left-1 bg-slate-950/80 backdrop-blur-xs text-emerald-300 text-[9px] font-mono px-1 rounded">
                    DIST: 2.14m • AUTH VIP
                  </div>
                </div>

                {/* Detected Pet */}
                <div className="absolute bottom-12 right-36 w-32 h-28 border-2 border-sky-400 rounded-lg pointer-events-none shadow-[0_0_10px_rgba(56,189,248,0.4)]">
                  <div className="bg-sky-500 text-slate-950 text-[10px] font-black px-1.5 py-0.5 rounded-t-sm flex items-center justify-between">
                    <span>DOMESTIC PET</span>
                    <span>94.2%</span>
                  </div>
                  <div className="absolute bottom-1 left-1 bg-slate-950/80 backdrop-blur-xs text-sky-300 text-[9px] font-mono px-1 rounded">
                    GOLDEN RETRIEVER
                  </div>
                </div>
              </>
            )}

            {/* Camera OSD Overlays */}
            <div className="absolute top-3 left-3 flex items-center space-x-2 bg-slate-950/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-white text-[11px] font-mono">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              <span>REC • 00:42:19</span>
            </div>

            <div className="absolute top-3 right-3 bg-slate-950/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-emerald-400 text-[11px] font-mono font-bold">
              SLAM POSE: X: 4.12 Y: 8.94 θ: 124°
            </div>

            <div className="absolute bottom-3 left-3 bg-slate-950/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-slate-300 text-[11px] font-mono">
              LiDAR: 18,400 pts/s • {lang === 'vi' ? 'Tốc độ:' : 'Speed:'} {telemetry.speed.toFixed(2)} m/s
            </div>
          </div>

          {/* Quick Patrol Route Dispatch Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-bold text-slate-600">
              {lang === 'vi' ? 'Điều hướng nhanh tuyến:' : 'Quick Route Dispatch:'}
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'living_room', labelVI: 'Phòng khách (Khu A)', labelEN: 'Living Room (Zone A)' },
                { id: 'kitchen', labelVI: 'Bếp ăn & Ban công', labelEN: 'Kitchen & Balcony' },
                { id: 'perimeter', labelVI: 'Tuần tra toàn bộ chu vi', labelEN: 'Full Perimeter Sweep' }
              ].map(preset => (
                <button
                  key={preset.id}
                  onClick={() => {
                    setActivePreset(preset.id);
                    handleDispatchPreset(preset.labelVI, preset.labelEN);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    activePreset === preset.id
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  📍 {lang === 'vi' ? preset.labelVI : preset.labelEN}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right 1 Col: LiDAR Mini-Radar & General Overview Widget Hub */}
        <div className="space-y-6">
          {/* 1. LiDAR Radar Widget */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <Radar className="w-4 h-4 text-sky-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  {lang === 'vi' ? 'Bán Kính Quét LiDAR 360°' : 'LiDAR 360° Radar Field'}
                </h3>
              </div>
              <span className="text-[10px] font-mono font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded">
                25 Hz
              </span>
            </div>

            {/* Radar Circular Sweep Screen */}
            <div className="relative w-44 h-44 bg-slate-950 rounded-full border-2 border-slate-800 flex items-center justify-center overflow-hidden shadow-inner my-1">
              <div className="absolute inset-4 rounded-full border border-sky-500/20" />
              <div className="absolute inset-10 rounded-full border border-sky-500/30" />
              <div className="absolute inset-16 rounded-full border border-sky-500/40" />

              {/* Crosshair grid lines */}
              <div className="absolute w-full h-[1px] bg-sky-500/30" />
              <div className="absolute h-full w-[1px] bg-sky-500/30" />

              {/* Rotating Sweep Beam */}
              <div className="absolute inset-0 rounded-full animate-radar pointer-events-none">
                <div 
                  className="w-1/2 h-1/2 origin-bottom-right"
                  style={{
                    background: 'conic-gradient(from 0deg, rgba(56, 189, 248, 0.4) 0deg, transparent 60deg)',
                    clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)'
                  }}
                />
              </div>

              {/* Robot Center Marker */}
              <div className="relative z-10 w-4 h-4 bg-blue-600 rounded-full border-2 border-white flex items-center justify-center shadow-md">
                <div className="w-1 h-1 bg-white rounded-full" />
              </div>

              {/* Target obstacles */}
              <span className="absolute top-8 left-12 w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
              <span className="absolute bottom-10 right-10 w-2 h-2 bg-amber-400 rounded-full" />
            </div>

            <div className="w-full flex justify-between text-[11px] font-semibold text-slate-500 pt-2 border-t border-slate-100">
              <span>{lang === 'vi' ? 'Vật cản gần nhất:' : 'Nearest Obstacle:'}</span>
              <span className="font-mono text-emerald-700 font-bold">
                0.82 m ({lang === 'vi' ? 'AN TOÀN' : 'SAFE'})
              </span>
            </div>
          </div>

          {/* 2. Replacement Overview Hub: Recent Incidents / Sensors & MQ-2 / Patrol Schedule */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            
            {/* Widget Header with Segmented Tabs */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-1.5 p-0.5 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setOverviewTab('alerts')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center space-x-1 ${
                    overviewTab === 'alerts'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5 text-red-500" />
                  <span>{lang === 'vi' ? 'Sự cố' : 'Alerts'}</span>
                  <span className="px-1 py-0.2 bg-red-100 text-red-700 rounded-full text-[10px] font-bold ml-0.5">
                    {displayIncidents.filter(i => !i.resolved).length || displayIncidents.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOverviewTab('sensors')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center space-x-1 ${
                    overviewTab === 'sensors'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  <span>{lang === 'vi' ? 'Gas & Khói' : 'Sensors'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOverviewTab('schedule')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center space-x-1 ${
                    overviewTab === 'schedule'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5 text-blue-500" />
                  <span>{lang === 'vi' ? 'Lịch trình' : 'Schedule'}</span>
                </button>
              </div>

              {/* Header Quick View Link */}
              {overviewTab === 'alerts' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('incidents')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Tất cả' : 'View all'}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}
              {overviewTab === 'sensors' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('fire_matrix')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Ma trận' : 'Matrix'}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}
              {overviewTab === 'schedule' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('scheduler')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Quản lý' : 'Manage'}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}
            </div>

            {/* TAB CONTENT 1: RECENT SECURITY ALERTS / INCIDENTS */}
            {overviewTab === 'alerts' && (
              <div className="space-y-2.5">
                {displayIncidents.map((incident) => {
                  const isDanger = incident.severity === 'danger';
                  const isWarning = incident.severity === 'warning';
                  return (
                    <div
                      key={incident.id}
                      className={`p-3 rounded-xl border transition flex flex-col justify-between ${
                        isDanger 
                          ? 'bg-red-50/70 border-red-200' 
                          : isWarning 
                            ? 'bg-amber-50/70 border-amber-200' 
                            : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start space-x-2">
                          <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isDanger ? 'bg-red-100 text-red-600' : isWarning ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
                          }`}>
                            {isDanger ? (
                              <AlertOctagon className="w-3.5 h-3.5" />
                            ) : isWarning ? (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 leading-snug">
                              {lang === 'vi' ? incident.titleVI : incident.titleEN}
                            </div>
                            <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium mt-1">
                              <span className="flex items-center">
                                <MapPin className="w-3 h-3 mr-0.5 text-slate-400" />
                                {lang === 'vi' ? incident.zoneVI : incident.zoneEN}
                              </span>
                              <span>•</span>
                              <span className="flex items-center">
                                <Clock className="w-3 h-3 mr-0.5 text-slate-400" />
                                {incident.timestamp}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Dispatch Robot Action */}
                        <button
                          type="button"
                          onClick={() => onOpenIncident(incident)}
                          className={`shrink-0 px-2 py-1 rounded-lg text-[10px] font-black tracking-wide uppercase transition cursor-pointer ${
                            isDanger
                              ? 'bg-red-600 hover:bg-red-700 text-white shadow-xs'
                              : isWarning
                                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                          }`}
                          title={lang === 'vi' ? 'Điều robot tới hiện trường' : 'Dispatch Robot to Zone'}
                        >
                          {lang === 'vi' ? 'Điều tra' : 'Inspect'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB CONTENT 2: ENVIRONMENT & SAFETY SENSORS (GAS MQ-2 & THERMAL) */}
            {overviewTab === 'sensors' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {/* MQ-2 Gas / Smoke Sensor */}
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <div className="flex items-center justify-between text-emerald-800 mb-1">
                      <span className="text-[11px] font-bold uppercase">
                        {lang === 'vi' ? 'Khí Gas MQ-2' : 'MQ-2 Gas Sensor'}
                      </span>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <div className="text-base font-extrabold text-slate-900">
                      18 PPM
                    </div>
                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                      {lang === 'vi' ? 'Ngưỡng an toàn (< 250)' : 'Safe limit (< 250 PPM)'}
                    </div>
                  </div>

                  {/* Thermal Hotspot Check */}
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                    <div className="flex items-center justify-between text-blue-800 mb-1">
                      <span className="text-[11px] font-bold uppercase">
                        {lang === 'vi' ? 'Nhiệt độ Bếp' : 'Kitchen Heat'}
                      </span>
                      <Thermometer className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <div className="text-base font-extrabold text-slate-900">
                      24.8 °C
                    </div>
                    <div className="text-[10px] text-blue-700 font-semibold mt-0.5">
                      {lang === 'vi' ? 'Bình thường (Max 45°C)' : 'Normal (Max 45°C)'}
                    </div>
                  </div>
                </div>

                {/* Status summary banner */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center space-x-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <div className="text-xs text-slate-600 font-medium">
                    {lang === 'vi' 
                      ? 'Toàn bộ ma trận cảm biến nhiệt & khí độc ổn định. 0 cảnh báo hỏa hoạn.' 
                      : 'All thermal & gas matrices are nominal. 0 active fire hazards detected.'}
                  </div>
                </div>

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('fire_matrix')}
                    className="w-full py-2 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-700 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <span>{lang === 'vi' ? 'Xem Ma Trận Báo Cháy & Khói' : 'Open Fire & Thermal Matrix'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* TAB CONTENT 3: QUICK PATROL SCHEDULE */}
            {overviewTab === 'schedule' && (
              <div className="space-y-3">
                <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-[10px] font-bold">
                      {lang === 'vi' ? 'Đợt kế tiếp: 22:00' : 'Next Patrol: 22:00'}
                    </span>
                    <span className="text-[11px] font-bold text-blue-600 flex items-center">
                      <Clock className="w-3 h-3 mr-1" />
                      {lang === 'vi' ? 'Trong 45 phút' : 'In 45 mins'}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {lang === 'vi' ? 'Tuần Tra Ban Đêm Sentry (Night Guard)' : 'Night Guard Security Sweep'}
                    </div>
                    <div className="text-xs text-slate-600 font-medium mt-1">
                      📍 {lang === 'vi' ? 'Lộ trình: Phòng khách ➔ Bếp ➔ Cửa chính ➔ Ban công' : 'Route: Living Room ➔ Kitchen ➔ Main Door ➔ Balcony'}
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between border-t border-blue-200/60">
                    <span className="text-[11px] text-slate-500 font-medium">
                      {lang === 'vi' ? 'Thời lượng: ~12 phút' : 'Est. Duration: ~12 mins'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDispatchPreset('Tuyến Vành Đai Ban Đêm', 'Night Perimeter Sweep')}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center space-x-1"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>{lang === 'vi' ? 'Chạy ngay' : 'Run Now'}</span>
                    </button>
                  </div>
                </div>

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('scheduler')}
                    className="w-full py-2 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-700 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <span>{lang === 'vi' ? 'Mở Trình Quản Lý Lịch Tuần Tra' : 'Open Patrol Scheduler'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Subtle Footer Prompt: Direct Jump to Dedicated Manual Teleop in Camera View */}
            {onNavigateTab && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center space-x-1.5">
                  <Gamepad2 className="w-4 h-4 text-blue-600" />
                  <span className="font-semibold text-slate-700">
                    {lang === 'vi' ? 'Lái robot bằng tay?' : 'Manual teleoperation?'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('camera')}
                  className="font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1 transition cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Chuyển sang Teleop' : 'Go to Teleop'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
};
