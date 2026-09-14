import React, { useState } from 'react';
import { 
  ArrowLeft, 
  Play, 
  Pause, 
  RotateCcw, 
  Maximize2, 
  Download, 
  Share2, 
  ShieldAlert, 
  Flame, 
  Bot, 
  Brain, 
  Cpu, 
  Video, 
  Volume2, 
  CheckCircle, 
  MapPin, 
  Gauge, 
  Thermometer, 
  BatteryCharging,
  Clock
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile, IncidentRecord } from '../types';

interface IncidentDetailScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  incident: IncidentRecord;
  onBack: () => void;
  onNavigateToCamera?: () => void;
  onTriggerAlarm?: () => void;
}

export const IncidentDetailScreen: React.FC<IncidentDetailScreenProps> = ({
  user,
  lang,
  incident,
  onBack,
  onNavigateToCamera,
  onTriggerAlarm
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolved, setIsResolved] = useState(false);
  const [currentTime, setCurrentTime] = useState('00:04');
  const [alarmTriggered, setAlarmTriggered] = useState(false);

  const isVI = lang === 'vi';

  const defaultTimeline = [
    {
      time: '18:48:12',
      titleVI: 'Phát hiện vi phạm ranh giới LiDAR',
      titleEN: 'LiDAR Zone Boundary Breach Detected',
      descVI: 'Cảm biến SLAM Nav2 ghi nhận vật thể di chuyển bất thường tại Cửa Ban Công.',
      descEN: 'SLAM Nav2 costmap registered unexpected object motion at Balcony Door.',
      color: 'bg-red-500'
    },
    {
      time: '18:48:14',
      titleVI: 'Chụp Snapshot & Ghi hình clip 10s',
      titleEN: 'Captured Snapshot & 10s Video Clip',
      descVI: 'Mô hình AI YOLOv8 đánh dấu người lạ, không nhận diện được Face ID gia đình.',
      descEN: 'AI YOLOv8 model flagged human figure with unrecognized Face ID.',
      color: 'bg-blue-500'
    },
    {
      time: '18:48:16',
      titleVI: 'Đã gửi thông báo đẩy tới điện thoại Gia Chủ',
      titleEN: 'Push Alert Dispatched to Admin App',
      descVI: 'Âm thanh cảnh báo mức 1 và đồng bộ dữ liệu sự kiện lên Cloud.',
      descEN: 'Level 1 notification emitted and event metadata synced to secure cloud.',
      color: 'bg-emerald-500'
    }
  ];

  const timeline = incident.timeline || defaultTimeline;

  return (
    <div className="min-h-full p-4 space-y-4 pb-12 select-none bg-slate-50 text-slate-900">
      
      {/* 1. Header with Back Button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-2xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-100 shadow-2xs transition active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-sm font-black text-slate-900 leading-tight">
                {isVI ? 'Chi Tiết Sự Cố' : 'Incident Details'}
              </h1>
              <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-black uppercase ${
                incident.level === 'critical' ? 'bg-red-100 text-red-800' :
                incident.level === 'warning' ? 'bg-amber-100 text-amber-800' :
                'bg-emerald-100 text-emerald-800'
              }`}>
                {incident.level}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              ID: #{incident.id.toUpperCase()} • {isVI ? incident.timeVI : incident.timeEN}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => alert(isVI ? 'Đã sao chép liên kết báo cáo!' : 'Report link copied!')}
          className="w-9 h-9 rounded-2xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-100 shadow-2xs transition active:scale-95 cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Snapshot & Video Evidence Player Canvas */}
      <div className="relative w-full aspect-video rounded-3xl bg-slate-950 border border-slate-800 shadow-md overflow-hidden flex flex-col justify-between p-3">
        {/* Background Image / Snapshot */}
        <img
          src={incident.thumbnail}
          alt="Incident Evidence"
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />

        {/* Top Badges Overlay */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-1.5 bg-red-600/90 text-white text-[9px] font-mono font-bold px-2 py-0.5 rounded-lg shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
            <span>{isVI ? 'BẰNG CHỨNG HD • 1080P' : 'EVIDENCE REC • 1080P'}</span>
          </div>
          <span className="bg-slate-900/80 backdrop-blur-xs text-cyan-300 border border-slate-700 text-[9px] font-mono px-2 py-0.5 rounded-lg">
            10.4s Clip
          </span>
        </div>

        {/* Simulated AI Detection Bounding Box */}
        {incident.type === 'security' && (
          <div className="absolute top-10 right-14 w-28 h-32 border-2 border-emerald-400 rounded-lg bg-emerald-500/10 pointer-events-none z-10 animate-pulse">
            <div className="absolute -top-4 left-0 bg-emerald-600 text-white text-[8px] font-mono font-bold px-1.5 py-0.2 rounded">
              Person: 98.4%
            </div>
            <div className="absolute -bottom-4 left-0 bg-slate-900/90 text-amber-300 text-[7.5px] font-mono px-1 py-0.2 rounded border border-slate-700">
              {isVI ? 'Chưa nhận diện Face ID' : 'Unrecognized Face'}
            </div>
          </div>
        )}

        {/* Video Scrubber & Playback Controls Bar */}
        <div className="relative z-10 bg-slate-950/85 backdrop-blur-md rounded-2xl p-2 border border-slate-800 space-y-1.5">
          {/* Progress Timeline */}
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-mono text-cyan-400 font-bold">{currentTime}</span>
            <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden relative cursor-pointer">
              <div className="w-2/5 h-full bg-cyan-400 rounded-full"></div>
              <div className="absolute left-[38%] top-0 bottom-0 w-1 bg-red-500 rounded-full"></div>
            </div>
            <span className="text-[9px] font-mono text-slate-400">00:10</span>
          </div>

          {/* Control Buttons */}
          <div className="flex items-center justify-between text-white pt-0.5">
            <div className="flex items-center space-x-3 text-xs">
              <button 
                type="button" 
                onClick={() => setCurrentTime('00:00')} 
                className="hover:text-cyan-400 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button 
                type="button" 
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-6 h-6 rounded-full bg-cyan-500 text-slate-950 flex items-center justify-center font-bold hover:bg-cyan-400 active:scale-95 transition cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
              </button>
            </div>
            <div className="flex items-center space-x-2 text-xs">
              <button 
                type="button" 
                onClick={() => alert(isVI ? 'Đang tải file video MP4...' : 'Downloading MP4 video clip...')}
                className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[9px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer active:scale-95"
              >
                <Download className="w-2.5 h-2.5" />
                <span>MP4</span>
              </button>
              <button 
                type="button" 
                onClick={() => alert(isVI ? 'Phóng to toàn màn hình' : 'Fullscreen')}
                className="hover:text-cyan-400 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. AI Diagnostics & Detection Analysis */}
      <div className="bg-white rounded-3xl p-3.5 border border-slate-200 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Brain className="w-4 h-4 text-purple-600" />
            <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              {isVI ? 'Phân Tích Nhận Diện AI' : 'AI Classification Analysis'}
            </h2>
          </div>
          <span className="text-[10px] font-mono text-emerald-600 font-bold">
            {isVI ? 'Độ tin cậy: 98.4%' : 'Confidence: 98.4%'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 bg-slate-50 rounded-2xl border border-slate-100">
            <span className="text-[10px] text-slate-400 font-medium block">
              {isVI ? 'Loại sự kiện' : 'Event Classification'}
            </span>
            <span className="font-bold text-slate-900 mt-0.5 block">
              {isVI ? (incident.detectionTypeVI || 'Chuyển động người lạ') : (incident.detectionTypeEN || 'Unusual Human Motion')}
            </span>
          </div>
          <div className="p-2.5 bg-slate-50 rounded-2xl border border-slate-100">
            <span className="text-[10px] text-slate-400 font-medium block">
              {isVI ? 'Đối soát Face ID' : 'Face ID Verification'}
            </span>
            <span className="font-bold text-rose-600 mt-0.5 block">
              {isVI ? (incident.faceMatchVI || 'Không khớp thành viên gia đình') : (incident.faceMatchEN || 'Not in Household DB')}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Robot Telemetry at Incident Trigger Time */}
      <div className="bg-white rounded-3xl p-3.5 border border-slate-200 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Cpu className="w-4 h-4 text-blue-600" />
            <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              {isVI ? 'Thông Số Robot Tại Thời Điểm Xảy Ra' : 'Robot Telemetry at Trigger'}
            </h2>
          </div>
          <span className="text-[9px] font-mono text-slate-400">
            {isVI ? 'Đồng bộ lúc' : 'Synced at'} 18:48:12
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium">{isVI ? 'Tọa độ' : 'Pose'}</div>
            <div className="text-xs font-mono font-black text-slate-900 mt-0.5">(3.2, 1.8)</div>
          </div>
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium">{isVI ? 'Vận tốc' : 'Speed'}</div>
            <div className="text-xs font-mono font-black text-slate-900 mt-0.5">0.00 m/s</div>
          </div>
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium">{isVI ? 'Nhiệt độ' : 'Temp'}</div>
            <div className="text-xs font-mono font-black text-amber-600 mt-0.5">29.1°C</div>
          </div>
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium">{isVI ? 'Mức Pin' : 'Battery'}</div>
            <div className="text-xs font-mono font-black text-emerald-600 mt-0.5">82%</div>
          </div>
        </div>
      </div>

      {/* 5. Incident Timeline Progress Stepper */}
      <div className="bg-white rounded-3xl p-3.5 border border-slate-200 shadow-2xs space-y-2">
        <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
          {isVI ? 'Dòng Thời Gian Sự Kiện' : 'Incident Event Timeline'}
        </h2>
        
        <div className="relative pl-5 space-y-3 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 text-xs">
          {timeline.map((step, idx) => (
            <div key={idx} className="relative">
              <span className={`absolute -left-5 top-1 w-2.5 h-2.5 rounded-full ring-2 ring-white ${step.color}`}></span>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  {isVI ? step.titleVI : step.titleEN}
                </span>
                <span className="text-[9px] font-mono text-slate-400">{step.time}</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {isVI ? step.descVI : step.descEN}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 6. Emergency Actions & Resolution Button */}
      <div className="space-y-2 pt-1">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onNavigateToCamera}
            className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white rounded-2xl text-xs font-black shadow-md shadow-blue-500/20 flex items-center justify-center space-x-1.5 transition cursor-pointer"
          >
            <Video className="w-3.5 h-3.5" />
            <span>{isVI ? 'Mở Camera Trực Tiếp' : 'Open Live Camera'}</span>
          </button>
          
          <button
            type="button"
            onClick={() => {
              setAlarmTriggered(true);
              if (onTriggerAlarm) onTriggerAlarm();
              alert(isVI ? '🔊 Đã kích hoạt còi báo động 90dB trên robot!' : '🔊 90dB Robot Siren Triggered!');
            }}
            className={`py-2.5 px-3 active:scale-98 text-white rounded-2xl text-xs font-black shadow-md flex items-center justify-center space-x-1.5 transition cursor-pointer ${
              alarmTriggered 
                ? 'bg-rose-700 shadow-rose-500/30 ring-2 ring-rose-300' 
                : 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/20'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{alarmTriggered ? (isVI ? 'Còi Đang Hú!' : 'Siren Active!') : (isVI ? 'Hú Còi Báo Động' : 'Sound 90dB Siren')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsResolved(!isResolved);
            alert(isVI ? 'Đã lưu trạng thái xử lý sự cố!' : 'Incident marked as resolved!');
          }}
          className={`w-full py-2.5 rounded-2xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer active:scale-98 ${
            isResolved
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <CheckCircle className={`w-3.5 h-3.5 ${isResolved ? 'text-emerald-600' : 'text-slate-500'}`} />
          <span>
            {isResolved 
              ? (isVI ? '✓ Đã Xử Lý / Báo Động Giả' : '✓ Marked as Resolved') 
              : (isVI ? 'Đánh Dấu Đã Xử Lý' : 'Mark as Resolved')}
          </span>
        </button>
      </div>

    </div>
  );
};
