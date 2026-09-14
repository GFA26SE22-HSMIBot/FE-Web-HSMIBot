import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Save, 
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Check
} from 'lucide-react';
import { Language } from '../../types';
import { translations } from '../../i18n/translations';

interface SettingsViewProps {
  lang: Language;
  onOpenProfile?: () => void;
  onOpenMobileSimulator?: () => void;
}

interface RobotConfigState {
  // Motion & Navigation
  maxSpeed: number; // m/s (0.3 - 1.5)
  safetyBuffer: number; // meters (0.2 - 1.0)
  autoDockBattery: number; // % (10 - 30)
  dynamicReroute: boolean;

  // AI & Sensors
  aiConfidence: number; // % (50 - 95)
  nightVisionAuto: boolean;
  lidarWeatherFilter: boolean;
  lidarFov: '180' | '270' | '360';

  // Acoustics & Lighting
  volume: number; // % (0 - 100)
  soundAlarmOnThreat: boolean;
  spotlightMode: 'off' | 'auto' | 'always';
  ledRingBrightness: number; // % (10 - 100)

  // Security & Recording
  videoBufferSeconds: '15' | '30' | '60';
  pushNotifications: boolean;
  quietHours: boolean;
  cloudBackup: boolean;

  // Network & Identification
  robotName: string;
  cellularFailover: boolean;
  autoMapSync: boolean;
}

const DEFAULT_CONFIG: RobotConfigState = {
  maxSpeed: 0.8,
  safetyBuffer: 0.4,
  autoDockBattery: 20,
  dynamicReroute: true,

  aiConfidence: 85,
  nightVisionAuto: true,
  lidarWeatherFilter: true,
  lidarFov: '360',

  volume: 75,
  soundAlarmOnThreat: true,
  spotlightMode: 'auto',
  ledRingBrightness: 70,

  videoBufferSeconds: '30',
  pushNotifications: true,
  quietHours: false,
  cloudBackup: true,

  robotName: 'HSMIBot Alpha Sentry - 01',
  cellularFailover: true,
  autoMapSync: true,
};

const STORAGE_KEY = 'hsmibot_robot_hardware_settings';

export const SettingsView: React.FC<SettingsViewProps> = ({ 
  lang, 
  onOpenProfile,
  onOpenMobileSimulator
}) => {
  const t = translations[lang];
  const isVI = lang === 'vi';

  // Load persisted configuration or defaults
  const [config, setConfig] = useState<RobotConfigState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_CONFIG;
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleSave = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      showToast(isVI ? 'Đã lưu cấu hình robot thành công!' : 'Robot settings saved successfully!');
    } catch {
      showToast(isVI ? 'Lỗi khi lưu cấu hình' : 'Failed to save settings');
    }
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_CONFIG);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_CONFIG));
    } catch {
      // ignore
    }
    showToast(isVI ? 'Đã khôi phục cài đặt mặc định của nhà sản xuất' : 'Restored factory default settings');
  };

  const updateField = <K extends keyof RobotConfigState>(key: K, value: RobotConfigState[K]) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  // Clean, modern toggle switch without clutter
  const ToggleSwitch: React.FC<{
    checked: boolean;
    onChange: (checked: boolean) => void;
    id?: string;
  }> = ({ checked, onChange, id }) => (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
        checked ? 'bg-blue-600' : 'bg-slate-200'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center space-x-2 animate-in fade-in slide-in-from-top-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner - Clean Fresh White */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2.5">
              <h2 className="text-base font-bold text-slate-900">
                {isVI ? 'Cài Đặt Cấu Hình Robot' : 'Robot Hardware & System Configurations'}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200/60">
                ROS2 Online
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {isVI 
                ? 'Tùy chỉnh thông số vận hành, tốc độ tuần tra, an ninh và kết nối hệ thống' 
                : 'Fine-tune patrol motion, safety buffers, alert thresholds, and system preferences'}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition flex items-center space-x-1.5 cursor-pointer"
            title={isVI ? 'Khôi phục về mặc định' : 'Reset to default parameters'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isVI ? 'Khôi Phục Mặc Định' : 'Reset Defaults'}</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition flex items-center space-x-1.5 shadow-sm shadow-blue-500/20 cursor-pointer active:scale-98"
          >
            <Save className="w-4 h-4" />
            <span>{t.save}</span>
          </button>
        </div>
      </div>

      {/* Grid of Settings Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* 1. VẬN HÀNH & ĐIỀU HƯỚNG (Patrol Motion & Navigation) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {isVI ? 'Vận Hành & Điều Hướng Tuần Tra' : 'Patrol Motion & Navigation'}
            </h3>
            <span className="text-[11px] font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
              {config.maxSpeed} m/s
            </span>
          </div>

          {/* Max Speed Slider */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>{isVI ? 'Tốc độ tuần tra tối đa' : 'Maximum Patrol Speed'}</span>
              <span className="font-mono text-slate-900 font-bold">{config.maxSpeed} m/s</span>
            </div>
            <input
              type="range"
              min="0.3"
              max="1.5"
              step="0.1"
              value={config.maxSpeed}
              onChange={(e) => updateField('maxSpeed', parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>0.3 m/s (Chậm)</span>
              <span>0.8 m/s (Tiêu chuẩn)</span>
              <span>1.5 m/s (Nhanh)</span>
            </div>
          </div>

          {/* Obstacle Avoidance Buffer Slider */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>{isVI ? 'Khoảng cách an toàn tránh vật cản' : 'Obstacle Safety Buffer'}</span>
              <span className="font-mono text-slate-900 font-bold">{config.safetyBuffer} m</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="1.0"
              step="0.1"
              value={config.safetyBuffer}
              onChange={(e) => updateField('safetyBuffer', parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              {isVI 
                ? 'Khoảng đệm an toàn tối thiểu robot duy trì khi phát hiện người hoặc vật cản.' 
                : 'Minimum clearance distance maintained around obstacles while navigating.'}
            </p>
          </div>

          {/* Auto Dock Battery Threshold */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>{isVI ? 'Tự động về sạc khi pin yếu' : 'Auto-Return to Dock Threshold'}</span>
              <span className="font-mono text-blue-600 font-bold">{config.autoDockBattery}%</span>
            </div>
            <input
              type="range"
              min="10"
              max="30"
              step="5"
              value={config.autoDockBattery}
              onChange={(e) => updateField('autoDockBattery', parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
          </div>

          {/* Dynamic Obstacle Avoidance Rerouting */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Tự động tìm đường vòng tránh vật cản' : 'Dynamic Obstacle Rerouting'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI 
                  ? 'Tự tính lại lộ trình khi hành lang hoặc cửa bị chặn' 
                  : 'Automatically recalculate path if primary corridor is blocked'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.dynamicReroute}
              onChange={(v) => updateField('dynamicReroute', v)}
            />
          </div>
        </div>

        {/* 2. CẢM BIẾN & NHẬN DIỆN AI (Edge AI & Sensors) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {isVI ? 'Cảm Biến & Nhận Diện AI (NPU)' : 'Edge AI & Sensor Vision'}
            </h3>
            <span className="text-[11px] font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
              {config.aiConfidence}% Acc
            </span>
          </div>

          {/* AI Confidence Threshold */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>{isVI ? 'Ngưỡng tin cậy nhận diện người / vật' : 'AI Confidence Threshold'}</span>
              <span className="font-mono text-blue-600 font-bold">{config.aiConfidence}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="5"
              value={config.aiConfidence}
              onChange={(e) => updateField('aiConfidence', parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              {isVI 
                ? 'Ngưỡng cao giảm báo động giả đối với thú cưng và bóng cây.' 
                : 'Higher threshold filters out domestic pets and moving shadows.'}
            </p>
          </div>

          {/* LiDAR FOV Mode */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              {isVI ? 'Chế độ quét LiDAR' : 'LiDAR Scanning Field of View'}
            </label>
            <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl">
              {[
                { val: '180', vi: '180° Tiết Kiệm', en: '180° Eco' },
                { val: '270', vi: '270° Chuẩn', en: '270° Standard' },
                { val: '360', vi: '360° Toàn Cảnh', en: '360° Full' }
              ].map(opt => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updateField('lidarFov', opt.val as any)}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition text-center cursor-pointer ${
                    config.lidarFov === opt.val
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isVI ? opt.vi : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Auto Night Vision IR Activation */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Tự động kích hoạt hồng ngoại ban đêm' : 'Auto Night Vision IR Activation'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Bật đèn hồng ngoại khi ánh sáng môi trường < 5 Lux' : 'Activates IR LEDs when ambient light falls below 5 Lux'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.nightVisionAuto}
              onChange={(v) => updateField('nightVisionAuto', v)}
            />
          </div>

          {/* LiDAR Adverse Weather Filter */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Bộ lọc khử nhiễu bụi mịn & sương mù' : 'LiDAR Adverse Weather Filter'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Loại bỏ tia phản xạ giả do mưa và bụi ngoài sân' : 'Filters false laser bounce from rain, dust, and steam'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.lidarWeatherFilter}
              onChange={(v) => updateField('lidarWeatherFilter', v)}
            />
          </div>
        </div>

        {/* 3. ÂM THANH & HỆ THỐNG ĐÈN (Acoustics & Lighting) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {isVI ? 'Âm Thanh & Hệ Thống Đèn Báo' : 'Acoustic Speaker & Lighting'}
            </h3>
            <span className="text-[11px] font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
              {config.volume}% Vol
            </span>
          </div>

          {/* Speaker Volume Slider */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>{isVI ? 'Âm lượng loa phát cảnh báo' : 'Robot Speaker Volume'}</span>
              <span className="font-mono text-blue-600 font-bold">{config.volume}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={config.volume}
              onChange={(e) => updateField('volume', parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
          </div>

          {/* Spotlight Mode */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              {isVI ? 'Chế độ đèn pha rọi ban đêm' : 'Night Searchlight Mode'}
            </label>
            <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl">
              {[
                { val: 'off', vi: 'Tắt', en: 'Off' },
                { val: 'auto', vi: 'Tự Động Khi Thấy Người', en: 'Auto on Motion' },
                { val: 'always', vi: 'Luôn Bật Đêm', en: 'Always On Night' }
              ].map(opt => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updateField('spotlightMode', opt.val as any)}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition text-center cursor-pointer ${
                    config.spotlightMode === opt.val
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isVI ? opt.vi : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Status LED Ring Brightness */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>{isVI ? 'Độ sáng vòng LED trạng thái 360°' : 'Status LED Halo Brightness'}</span>
              <span className="font-mono text-slate-900 font-bold">{config.ledRingBrightness}%</span>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              step="10"
              value={config.ledRingBrightness}
              onChange={(e) => updateField('ledRingBrightness', parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
          </div>

          {/* Auto Sound Siren */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Hú còi báo động khi phát hiện đột nhập' : 'Auto Sound Siren on Intrusion'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Phát còi 105dB xua đuổi đối tượng khả nghi' : '105dB deterrent sequence upon confirming security breach'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.soundAlarmOnThreat}
              onChange={(v) => updateField('soundAlarmOnThreat', v)}
            />
          </div>
        </div>

        {/* 4. GHI HÌNH & THÔNG BÁO SỰ CỐ (Security & Notifications) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {isVI ? 'Ghi Hình & Cảnh Báo Sự Cố' : 'Incident Recording & Push Alerts'}
            </h3>
            <span className="text-[11px] font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
              4K Buffer
            </span>
          </div>

          {/* Pre/Post Event Video Buffer */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              {isVI ? 'Độ dài đoạn clip ghi hình tự động khi có sự cố' : 'Incident Video Clip Duration'}
            </label>
            <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl">
              {[
                { val: '15', label: isVI ? '15 giây' : '15 seconds' },
                { val: '30', label: isVI ? '30 giây' : '30 seconds' },
                { val: '60', label: isVI ? '60 giây' : '60 seconds' }
              ].map(opt => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updateField('videoBufferSeconds', opt.val as any)}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition text-center cursor-pointer ${
                    config.videoBufferSeconds === opt.val
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {isVI ? 'Gồm 10s trước sự kiện được lưu trong bộ nhớ đệm RAM.' : 'Includes 10s pre-roll buffered in RAM memory.'}
            </p>
          </div>

          {/* Instant Mobile Push Notifications */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Gửi thông báo đẩy khẩn cấp tới điện thoại' : 'Instant Mobile Push Notifications'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Gửi ngay lập tức khi phát hiện người lạ hoặc khói lửa' : 'Immediate push alert with photo snippet on high severity events'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.pushNotifications}
              onChange={(v) => updateField('pushNotifications', v)}
            />
          </div>

          {/* Cloud Video Backup */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Tự động sao lưu video sự cố lên đám mây' : 'Auto Cloud Video Backup'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Lưu trữ an toàn ngay cả khi robot bị phá hoại' : 'Secures footage remotely even if local storage is damaged'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.cloudBackup}
              onChange={(v) => updateField('cloudBackup', v)}
            />
          </div>

          {/* Quiet Hours Mode */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Chế độ Giờ yên tĩnh (22:00 - 06:00)' : 'Quiet Hours Mode (22:00 - 06:00)'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Tự động giảm âm lượng loa và đi chậm để tránh gây tiếng ồn' : 'Dims audio alerts and lowers speed to avoid disturbing residents'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.quietHours}
              onChange={(v) => updateField('quietHours', v)}
            />
          </div>
        </div>

        {/* 5. MẠNG & THÔNG TIN HỆ THỐNG (Connectivity & Hardware) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {isVI ? 'Mạng & Kết Nối Hệ Thống' : 'Connectivity & Network Failover'}
            </h3>
            <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
              DDS Domain 0
            </span>
          </div>

          {/* Robot Hostname Name Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isVI ? 'Tên định danh Robot (Hostname)' : 'Robot Device Hostname'}
            </label>
            <input
              type="text"
              value={config.robotName}
              onChange={(e) => updateField('robotName', e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Cellular 4G/5G Failover */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Tự chuyển 4G/5G khi mất sóng Wi-Fi' : 'Automatic 4G/5G Cellular Failover'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Duy trì điều khiển từ xa liên tục khi ra ngoài sân' : 'Maintains live telemetry when robot patrols beyond Wi-Fi range'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.cellularFailover}
              onChange={(v) => updateField('cellularFailover', v)}
            />
          </div>

          {/* Auto SLAM Map Sync */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-xs font-bold text-slate-900">
                {isVI ? 'Đồng bộ bản đồ SLAM tự động' : 'Real-time SLAM Map Auto-Sync'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isVI ? 'Tự cập nhật thay đổi vị trí đồ đạc trong nhà vào bản đồ' : 'Auto-updates floorplan changes and newly placed obstacles'}
              </div>
            </div>
            <ToggleSwitch
              checked={config.autoMapSync}
              onChange={(v) => updateField('autoMapSync', v)}
            />
          </div>
        </div>

        {/* 6. LỐI TẮT BẢO MẬT & ỨNG DỤNG ĐỒNG HÀNH (Shortcuts) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div>
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                {isVI ? 'Bảo Mật & Ứng Dụng Đồng Hành' : 'Security & Companion Apps'}
              </h3>
            </div>

            <div className="space-y-3 mt-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {isVI ? 'Hồ Sơ Quản Trị & Xác Thực 2FA' : 'Admin Profile & 2FA'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isVI ? 'Đổi mật khẩu, mã hóa và phân quyền' : 'Credential management and Google Authenticator'}
                  </div>
                </div>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 transition cursor-pointer shadow-2xs"
                  >
                    {isVI ? 'Mở Hồ Sơ' : 'Open Profile'}
                  </button>
                )}
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {isVI ? 'Ứng Dụng Di Động (Mobile Simulator)' : 'Mobile Companion Simulator'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isVI ? 'Giao diện di động dành cho gia chủ' : 'Companion interface for homeowners & family'}
                  </div>
                </div>
                {onOpenMobileSimulator && (
                  <button
                    type="button"
                    onClick={onOpenMobileSimulator}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition cursor-pointer shadow-xs"
                  >
                    {isVI ? 'Mở Mobile App' : 'Open App'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 text-[11px] text-slate-400 font-mono text-right">
            Firmware: v2.4.12-LTS • ROS2 Humble
          </div>
        </div>

      </div>
    </div>
  );
};
