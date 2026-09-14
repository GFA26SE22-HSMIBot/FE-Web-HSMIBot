import React, { useState } from 'react';
import { 
  ArrowLeft, 
  Flame, 
  Thermometer, 
  Wind, 
  ShieldAlert, 
  Volume2, 
  Radio, 
  Video, 
  PhoneCall, 
  Navigation, 
  Eye, 
  Lock, 
  Info, 
  CheckCircle2, 
  AlertTriangle, 
  ChevronRight, 
  Layers, 
  Activity,
  Cpu
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile } from '../types';

interface FireMatrixScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  onBack: () => void;
}

interface MobileFireLevelConfig {
  id: string;
  levelNumber: number;
  nameVI: string;
  nameEN: string;
  subtitleVI: string;
  subtitleEN: string;
  color: string;
  bgColor: string;
  borderColor: string;
  badgeClass: string;
  iconBg: string;
  tempRange: string;
  tempPercent: number; // For visual bar
  smokeRange: string;
  smokePercent: number;
  flameSensor: boolean;
  samplingRate: string;
  ttsVoice: {
    enabled: boolean;
    msgVI: string;
    msgEN: string;
  };
  siren: {
    enabled: boolean;
    decibel: string;
  };
  beacon: {
    enabled: boolean;
    modeVI: string;
    modeEN: string;
  };
  recording: {
    enabled: boolean;
    duration: string;
  };
  emergencyCall: {
    enabled: boolean;
    targetVI: string;
    targetEN: string;
  };
  navigationAction: {
    actionVI: string;
    actionEN: string;
  };
}

const FIRE_LEVELS: MobileFireLevelConfig[] = [
  {
    id: 'level_1',
    levelNumber: 1,
    nameVI: 'CẤP ĐỘ 1: CẢNH BÁO NHIỆT ĐỘ CAO',
    nameEN: 'LEVEL 1: WARNING - HEAT SPIKE',
    subtitleVI: 'Nhiệt độ tăng bất thường / Tiền nguy cơ',
    subtitleEN: 'Thermal Anomaly / Pre-Hazard Stage',
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-300',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    iconBg: 'bg-amber-500',
    tempRange: '40°C - 55°C',
    tempPercent: 35,
    smokeRange: '50 - 200 PPM',
    smokePercent: 25,
    flameSensor: false,
    samplingRate: '500 ms',
    ttsVoice: {
      enabled: true,
      msgVI: 'Cảnh báo: Phát hiện nhiệt độ cao bất thường tại khu vực Bếp.',
      msgEN: 'Warning: High temperature detected in Kitchen area.'
    },
    siren: {
      enabled: false,
      decibel: 'Tắt (Chỉ phát giọng nói TTS)'
    },
    beacon: {
      enabled: false,
      modeVI: 'Tắt đèn chớp',
      modeEN: 'Strobe Off'
    },
    recording: {
      enabled: false,
      duration: 'Chụp 1 ảnh Snapshot'
    },
    emergencyCall: {
      enabled: false,
      targetVI: 'Gửi Thông báo đẩy tới Gia Chủ',
      targetEN: 'Push Notification to Homeowner'
    },
    navigationAction: {
      actionVI: 'Duy trì tuần tra & Giám sát nhiệt độ',
      actionEN: 'Stay & Monitor thermal trend'
    }
  },
  {
    id: 'level_2',
    levelNumber: 2,
    nameVI: 'CẤP ĐỘ 2: BÁO ĐỘNG KHÓI ÂM ĐỘNG',
    nameEN: 'LEVEL 2: ALERT - SMOLDERING SMOKE',
    subtitleVI: 'Khói âm ỉ / Tiền bốc cháy (Pre-Combustion)',
    subtitleEN: 'Smoldering Smoke / Pre-Combustion',
    color: 'text-orange-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-300',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    iconBg: 'bg-orange-500',
    tempRange: '55°C - 70°C',
    tempPercent: 55,
    smokeRange: '200 - 500 PPM',
    smokePercent: 50,
    flameSensor: false,
    samplingRate: '250 ms',
    ttsVoice: {
      enabled: true,
      msgVI: 'Báo động: Phát hiện nồng độ khói âm ỉ vượt ngưỡng an toàn!',
      msgEN: 'Alert: Smoldering smoke gas detected above safety baseline!'
    },
    siren: {
      enabled: false,
      decibel: '75 dB (Âm bíp gián đoạn)'
    },
    beacon: {
      enabled: true,
      modeVI: 'Đèn chớp Vàng (Yellow Strobe)',
      modeEN: 'Yellow Strobe'
    },
    recording: {
      enabled: true,
      duration: 'Ghi hình 30 giây'
    },
    emergencyCall: {
      enabled: true,
      targetVI: 'SMS khẩn cấp + Push Alert tới toàn bộ thành viên',
      targetEN: 'Emergency SMS + Push to all household'
    },
    navigationAction: {
      actionVI: 'Di chuyển lại gần cách 2.5m để xác thực camera AI',
      actionEN: 'Approach 2.5m for AI Camera Verification'
    }
  },
  {
    id: 'level_3',
    levelNumber: 3,
    nameVI: 'CẤP ĐỘ 3: NGUY CẤP - PHÁT HIỆN NGỌN LỬA',
    nameEN: 'LEVEL 3: CRITICAL - ACTIVE FLAME DETECTED',
    subtitleVI: 'Cháy thực tế / Ngọn lửa quang học',
    subtitleEN: 'Active Combustion / Optical Flame',
    color: 'text-red-600',
    bgColor: 'bg-red-50',
    borderColor: 'border-red-400',
    badgeClass: 'bg-red-100 text-red-800 border-red-400 font-bold',
    iconBg: 'bg-red-600',
    tempRange: '70°C - 95°C',
    tempPercent: 78,
    smokeRange: '500 - 1000 PPM',
    smokePercent: 75,
    flameSensor: true,
    samplingRate: '100 ms',
    ttsVoice: {
      enabled: true,
      msgVI: 'NGUY HIỂM! Phát hiện ngọn lửa đang bốc cháy! Đang kích hoạt còi báo động.',
      msgEN: 'CRITICAL! Active flame detected! Activating emergency siren.'
    },
    siren: {
      enabled: true,
      decibel: '85 dB (Còi hú cảnh báo khẩn)'
    },
    beacon: {
      enabled: true,
      modeVI: 'Đèn chớp Đỏ nháy liên tục (Red Pulse)',
      modeEN: 'Red Pulse Continuous'
    },
    recording: {
      enabled: true,
      duration: 'Ghi hình 60 giây & Stream 1080P'
    },
    emergencyCall: {
      enabled: true,
      targetVI: 'Cuộc gọi tự động SOS tới Gia Chủ + Tổng đài PCCC',
      targetEN: 'Automated SOS Call to Homeowner & Emergency'
    },
    navigationAction: {
      actionVI: 'Lùi về khoảng cách an toàn (4.0m) & Phát cảnh báo',
      actionEN: 'Back off to safe buffer (4.0m) & Broadcast'
    }
  },
  {
    id: 'level_4',
    levelNumber: 4,
    nameVI: 'CẤP ĐỘ 4: KHẨN CẤP SƠ TÁN TOÀN DIỆN',
    nameEN: 'LEVEL 4: EMERGENCY EVACUATION (RUNAWAY)',
    subtitleVI: 'Cháy lan rộng / Nguy cơ sập đổ cấu trúc',
    subtitleEN: 'Rapid Flame Spread / Structural Threat',
    color: 'text-purple-700',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-400',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-400 font-extrabold',
    iconBg: 'bg-purple-700',
    tempRange: '> 95°C (Lên tới 150°C)',
    tempPercent: 100,
    smokeRange: '> 1000 PPM (Khí độc đậm đặc)',
    smokePercent: 100,
    flameSensor: true,
    samplingRate: '100 ms (Real-time Fast)',
    ttsVoice: {
      enabled: true,
      msgVI: 'KHẨN CẤP! Sơ tán ngay lập tức theo lối thoát hiểm! Đang phát tín hiệu cứu hộ.',
      msgEN: 'EMERGENCY! Evacuate immediately via fire escape route!'
    },
    siren: {
      enabled: true,
      decibel: '105 dB (Âm lượng tối đa còi cứu hỏa)'
    },
    beacon: {
      enabled: true,
      modeVI: 'Đèn Đỏ & Xanh Cứu Hộ Đan Xen (Emergency Strobe)',
      modeEN: 'Red & Blue Emergency Strobe'
    },
    recording: {
      enabled: true,
      duration: 'Ghi hình liên tục đến khi mất nguồn'
    },
    emergencyCall: {
      enabled: true,
      targetVI: 'Báo động 114 PCCC + Broadcast GPS Tòa Nhà',
      targetEN: '114 Fire Dispatch + Building GPS Broadcast'
    },
    navigationAction: {
      actionVI: 'Chuyển sang chế độ Dẫn đường Thoát hiểm & Di tản khỏi vùng sập',
      actionEN: 'Switch to Evacuation Guide & Safe Exit Waypoints'
    }
  }
];

export const FireMatrixScreen: React.FC<FireMatrixScreenProps> = ({
  user,
  lang,
  onBack
}) => {
  const isVI = lang === 'vi';
  const [selectedLevelIdx, setSelectedLevelIdx] = useState<number>(0);
  const activeLevel = FIRE_LEVELS[selectedLevelIdx];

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
              <h1 className="text-sm font-black text-slate-900 leading-tight flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-rose-600" />
                <span>{isVI ? 'Ma Trận & Cấp Độ Báo Cháy' : 'Fire Alarm Safety Matrix'}</span>
              </h1>
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              {isVI ? 'Cấu hình 4 Cấp độ Phản ứng An toàn' : '4-Tier Automatic Fire Response Protocol'}
            </p>
          </div>
        </div>

        {/* View Only Tag */}
        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-mono font-bold flex items-center gap-1">
          <Eye className="w-3 h-3" />
          <span>{isVI ? 'Chế độ Xem' : 'View Only'}</span>
        </span>
      </div>

      {/* 2. Read-Only Notice Card */}
      <div className="p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl border border-blue-200 shadow-2xs flex items-start space-x-2.5">
        <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
          <Lock className="w-3.5 h-3.5" />
        </div>
        <div className="text-xs space-y-0.5">
          <div className="font-bold text-blue-950 flex items-center gap-1.5">
            <span>{isVI ? 'Khóa chỉnh sửa trên Mobile' : 'Mobile Read-Only Safeguard'}</span>
          </div>
          <p className="text-[10px] text-blue-800 leading-relaxed">
            {isVI 
              ? 'Để đảm bảo an toàn vận hành, các ngưỡng nhiệt độ, nồng độ khói và hành động tự động chỉ có thể được chỉnh sửa hoặc giả lập thử nghiệm trên Web Admin Dashboard.'
              : 'For operational safety, temperature/smoke thresholds and automated protocols can only be calibrated or simulated on the Web Admin Dashboard.'}
          </p>
        </div>
      </div>

      {/* 3. Live Environmental Sensor Bar */}
      <div className="bg-white rounded-3xl p-3 border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-black uppercase tracking-wider text-slate-500 text-[10px] flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-emerald-600" />
            <span>{isVI ? 'Cảm biến Môi Trường Trực Tiếp' : 'Live Environment Telemetry'}</span>
          </span>
          <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            {isVI ? 'Bình Thường (Mức 0)' : 'Normal (Level 0)'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium flex items-center justify-center gap-1">
              <Thermometer className="w-3 h-3 text-amber-500" />
              <span>{isVI ? 'Nhiệt độ' : 'Temp'}</span>
            </div>
            <div className="text-xs font-mono font-black text-slate-900 mt-0.5">28.4°C</div>
          </div>
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium flex items-center justify-center gap-1">
              <Wind className="w-3 h-3 text-blue-500" />
              <span>{isVI ? 'Khói Gas' : 'Smoke'}</span>
            </div>
            <div className="text-xs font-mono font-black text-slate-900 mt-0.5">42 PPM</div>
          </div>
          <div className="p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[9px] text-slate-400 font-medium flex items-center justify-center gap-1">
              <Flame className="w-3 h-3 text-emerald-500" />
              <span>{isVI ? 'Ngọn Lửa' : 'Flame'}</span>
            </div>
            <div className="text-xs font-mono font-black text-emerald-600 mt-0.5">
              {isVI ? 'Không có' : 'None'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Level Selector Tabs (4 Buttons) */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-1">
          {isVI ? 'Chọn Cấp Độ Để Xem Chi Tiết' : 'Select Fire Level to Inspect'}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {FIRE_LEVELS.map((lvl, idx) => {
            const isSelected = selectedLevelIdx === idx;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSelectedLevelIdx(idx)}
                className={`py-2 px-1 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95 ${
                  isSelected 
                    ? `${lvl.bgColor} ${lvl.borderColor} ring-2 ring-slate-800/10 shadow-xs`
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <div className={`w-6 h-6 rounded-xl ${lvl.iconBg} text-white flex items-center justify-center font-mono font-black text-[10px] shadow-xs`}>
                  L{lvl.levelNumber}
                </div>
                <div className="text-[9px] font-black leading-tight truncate w-full px-0.5">
                  {lvl.levelNumber === 1 ? (isVI ? 'Nhiệt Cao' : 'Heat') :
                   lvl.levelNumber === 2 ? (isVI ? 'Khói Âm' : 'Smoke') :
                   lvl.levelNumber === 3 ? (isVI ? 'Bốc Cháy' : 'Flame') :
                   (isVI ? 'Sơ Tán' : 'Evac')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Detailed Inspection Card for the Selected Level */}
      <div className={`p-4 rounded-3xl border ${activeLevel.borderColor} ${activeLevel.bgColor} space-y-4 shadow-sm transition-all`}>
        
        {/* Level Header */}
        <div className="flex items-start justify-between gap-2 border-b pb-3 border-slate-200/80">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-lg text-[9px] font-mono font-black uppercase ${activeLevel.badgeClass}`}>
                LEVEL {activeLevel.levelNumber}
              </span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">
                Sampling: {activeLevel.samplingRate}
              </span>
            </div>
            <h2 className="text-xs font-black text-slate-900 leading-snug">
              {isVI ? activeLevel.nameVI : activeLevel.nameEN}
            </h2>
            <p className="text-[10px] text-slate-600 font-medium">
              {isVI ? activeLevel.subtitleVI : activeLevel.subtitleEN}
            </p>
          </div>

          <div className={`w-9 h-9 rounded-2xl ${activeLevel.iconBg} text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0`}>
            <Flame className="w-5 h-5" />
          </div>
        </div>

        {/* 5.1 Sensor Trigger Thresholds */}
        <div className="space-y-2">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Thermometer className="w-3.5 h-3.5 text-rose-600" />
            <span>{isVI ? 'Ngưỡng Cảm Biến Kích Hoạt' : 'Trigger Sensor Thresholds'}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {/* Temperature threshold */}
            <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="text-[9px] text-slate-400 font-bold">{isVI ? 'Ngưỡng Nhiệt Độ' : 'Thermal Threshold'}</div>
              <div className="text-xs font-mono font-black text-slate-900">{activeLevel.tempRange}</div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full ${
                    activeLevel.levelNumber >= 3 ? 'bg-red-500' : 'bg-amber-500'
                  }`} 
                  style={{ width: `${activeLevel.tempPercent}%` }}
                ></div>
              </div>
            </div>

            {/* Smoke PPM threshold */}
            <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="text-[9px] text-slate-400 font-bold">{isVI ? 'Nồng Độ Khói PPM' : 'Smoke Concentration'}</div>
              <div className="text-xs font-mono font-black text-slate-900">{activeLevel.smokeRange}</div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full ${
                    activeLevel.levelNumber >= 3 ? 'bg-red-500' : 'bg-orange-500'
                  }`} 
                  style={{ width: `${activeLevel.smokePercent}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Flame sensor requirement badge */}
          <div className="p-2 bg-white/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs">
            <span className="text-[10px] font-medium text-slate-600">
              {isVI ? 'Cảm biến ngọn lửa quang học (Optical IR):' : 'Optical IR Flame Sensor:'}
            </span>
            <span className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-md ${
              activeLevel.flameSensor 
                ? 'bg-rose-100 text-rose-800' 
                : 'bg-slate-100 text-slate-600'
            }`}>
              {activeLevel.flameSensor 
                ? (isVI ? 'BẮT BUỘC KÍCH HOẠT' : 'REQUIRED') 
                : (isVI ? 'Không bắt buộc' : 'Optional')}
            </span>
          </div>
        </div>

        {/* 5.2 Robot Automated Response Protocols */}
        <div className="space-y-2 pt-1 border-t border-slate-200/80">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-blue-600" />
            <span>{isVI ? 'Phản Ứng Tự Động Của Robot' : 'Automated Robot Response Protocols'}</span>
          </div>

          <div className="space-y-1.5 text-xs">
            
            {/* TTS Voice message */}
            <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-700 flex items-center gap-1">
                  <Volume2 className="w-3 h-3 text-purple-600" />
                  <span>{isVI ? 'Giọng nói phát thanh TTS:' : 'TTS Voice Announcement:'}</span>
                </span>
                <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded">
                  ENABLED
                </span>
              </div>
              <p className="text-[10px] font-mono text-purple-900 bg-purple-50 p-2 rounded-xl border border-purple-100 italic">
                "{isVI ? activeLevel.ttsVoice.msgVI : activeLevel.ttsVoice.msgEN}"
              </p>
            </div>

            {/* Siren & Beacon Strobe */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block">{isVI ? 'Còi Báo Động (Siren)' : 'Buzzer Siren'}</span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block">{activeLevel.siren.decibel}</span>
              </div>

              <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block">{isVI ? 'Đèn Chớp Cứu Nạn' : 'Beacon Strobe'}</span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block truncate">
                  {isVI ? activeLevel.beacon.modeVI : activeLevel.beacon.modeEN}
                </span>
              </div>
            </div>

            {/* Recording & Emergency Call */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block flex items-center gap-1">
                  <Video className="w-2.5 h-2.5 text-blue-500" />
                  <span>{isVI ? 'Ghi Hình Camera' : 'Video Recording'}</span>
                </span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block">{activeLevel.recording.duration}</span>
              </div>

              <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block flex items-center gap-1">
                  <PhoneCall className="w-2.5 h-2.5 text-rose-500" />
                  <span>{isVI ? 'Cuộc Gọi SOS' : 'Emergency Call'}</span>
                </span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block truncate">
                  {isVI ? activeLevel.emergencyCall.targetVI : activeLevel.emergencyCall.targetEN}
                </span>
              </div>
            </div>

            {/* Nav2 Action */}
            <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[9px] text-slate-400 font-bold block flex items-center gap-1">
                <Navigation className="w-2.5 h-2.5 text-indigo-500" />
                <span>{isVI ? 'Hành Động Di Chuyển Của Robot (Nav2)' : 'Robot Nav2 Action'}</span>
              </span>
              <span className="text-xs font-bold text-indigo-950 mt-0.5 block">
                {isVI ? activeLevel.navigationAction.actionVI : activeLevel.navigationAction.actionEN}
              </span>
            </div>

          </div>
        </div>

      </div>

      {/* 6. Summary Comparison Table Card */}
      <div className="bg-white rounded-3xl p-3.5 border border-slate-200 shadow-2xs space-y-2.5">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-purple-600" />
          <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
            {isVI ? 'Bảng Tóm Tắt 4 Cấp Độ' : '4-Level Matrix Quick Overview'}
          </h2>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {FIRE_LEVELS.map((lvl) => (
            <div 
              key={lvl.id}
              onClick={() => setSelectedLevelIdx(lvl.levelNumber - 1)}
              className="py-2 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition px-1 rounded-xl"
            >
              <div className="flex items-center space-x-2">
                <span className={`w-5 h-5 rounded-lg ${lvl.iconBg} text-white font-mono font-bold text-[9px] flex items-center justify-center`}>
                  {lvl.levelNumber}
                </span>
                <div>
                  <div className="font-bold text-slate-900 text-xs">
                    {lvl.levelNumber === 1 ? (isVI ? 'Cấp 1: Cảnh Báo Nhiệt' : 'Level 1: Heat Spike') :
                     lvl.levelNumber === 2 ? (isVI ? 'Cấp 2: Khói Âm Ỉ' : 'Level 2: Smoldering') :
                     lvl.levelNumber === 3 ? (isVI ? 'Cấp 3: Bốc Cháy Lửa' : 'Level 3: Active Flame') :
                     (isVI ? 'Cấp 4: Sơ Tán Khẩn' : 'Level 4: Evacuation')}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {lvl.tempRange} • {lvl.smokeRange}
                  </div>
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
