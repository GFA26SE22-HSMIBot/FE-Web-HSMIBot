import React from 'react';
import { 
  Compass, 
  Bot, 
  UploadCloud, 
  Sparkles, 
  Layers, 
  Radio, 
  FolderUp, 
  Play, 
  FileCode2, 
  ArrowRight,
  ShieldAlert,
  HelpCircle
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { Language } from '../../../types';

interface NoMapEmptyStateProps {
  lang: Language;
  onStartSlamScan: () => void;
  onOpenImportModal: () => void;
  onLoadDemoMap: (mapKey: string) => void;
}

export const NoMapEmptyState: React.FC<NoMapEmptyStateProps> = ({
  lang,
  onStartSlamScan,
  onOpenImportModal,
  onLoadDemoMap
}) => {
  const { isVI: i18nIsVI } = useAppTranslation();
  const isVI = lang ? lang === 'vi' : i18nIsVI;

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center p-6 bg-slate-50/90 backdrop-blur-sm select-none overflow-y-auto">
      {/* Background Decorative Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:32px_32px] opacity-40 pointer-events-none" />
      
      {/* Central Floating Radial Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-gradient-to-tr from-blue-400/15 via-indigo-400/10 to-teal-400/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-3xl bg-white/95 rounded-3xl border border-slate-200/90 shadow-2xl p-8 md:p-10 text-center animate-in fade-in zoom-in-95 duration-250">
        
        {/* Header Icon with Radar Pulse */}
        <div className="relative mx-auto mb-5 flex items-center justify-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
            <Compass className="w-8 h-8 animate-[spin_12s_linear_infinite]" />
          </div>
          <span className="absolute -top-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 bg-blue-600 border-2 border-white"></span>
          </span>
        </div>

        {/* Title & Description */}
        <div className="max-w-xl mx-auto space-y-2 mb-8">
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">
            {isVI ? 'Ngôi nhà chưa có bản đồ di chuyển' : 'No Navigation Map for this Home'}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isVI
              ? 'Để robot có thể tuần tra tự hành, phân vùng phòng và điều hướng chính xác, bạn cần thiết lập bản đồ không gian cho ngôi nhà.'
              : 'To enable autonomous patrolling, room zoning, and precise navigation, you need to set up a floor map for this home.'}
          </p>
        </div>

        {/* 2 Main Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left mb-8">
          
          {/* Card 1: Quét SLAM bằng Robot Thực tế */}
          <div className="relative rounded-2xl border-2 border-blue-200 bg-gradient-to-b from-blue-50/60 to-white p-6 shadow-xs hover:border-blue-500 hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                  <Bot className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-700 border border-blue-200">
                  {isVI ? 'Có Robot thật' : 'Live Robot'}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mb-1 group-hover:text-blue-600 transition-colors">
                {isVI ? '1. Quét SLAM bằng Robot' : '1. Real-time SLAM Scan'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                {isVI
                  ? 'Điều khiển robot HSMIBot di chuyển, quét cảm biến LiDAR 360° và vẽ bản đồ căn nhà trực tiếp qua ROS2.'
                  : 'Pilot your robot, engage 360° LiDAR, and construct the occupancy grid map in real time via ROS2.'}
              </p>
            </div>

            <button
              onClick={onStartSlamScan}
              className="w-full flex items-center justify-center space-x-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer group-hover:shadow-md"
            >
              <Radio className="w-4 h-4 animate-pulse" />
              <span>{isVI ? 'Khởi chạy Quét SLAM Mới' : 'Start New SLAM Scan'}</span>
            </button>
          </div>

          {/* Card 2: Tải lên từ máy tính (Import .yaml & .pgm) */}
          <div className="relative rounded-2xl border-2 border-slate-200 bg-gradient-to-b from-slate-50/60 to-white p-6 shadow-xs hover:border-indigo-400 hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                  <FolderUp className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-700 border border-indigo-200">
                  {isVI ? 'Chưa có Robot' : 'Offline / File'}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mb-1 group-hover:text-indigo-600 transition-colors">
                {isVI ? '2. Thêm bản đồ từ máy tính' : '2. Import Map from PC'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                {isVI
                  ? 'Tải lên trực tiếp bộ file bản đồ (.yaml, .pgm) từ máy tính hoặc nạp cấu hình có sẵn vào Backend.'
                  : 'Upload ROS standard (.yaml & .pgm) occupancy grid files or configuration bundle from your computer.'}
              </p>
            </div>

            <button
              onClick={onOpenImportModal}
              className="w-full flex items-center justify-center space-x-2 py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition shadow-2xs hover:border-indigo-400 cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-indigo-600" />
              <span>{isVI ? 'Tải file (.yaml & .pgm) từ máy' : 'Upload (.yaml & .pgm) Files'}</span>
            </button>
          </div>

        </div>

        {/* Quick Demo Helper Banner */}
        <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center space-x-2 text-left">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {isVI
                ? 'Đang thử nghiệm giao diện? Bạn có thể nạp nhanh bản đồ mẫu để trải nghiệm:'
                : 'Testing UI? You can quickly preview a demo map:'}
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => onLoadDemoMap('classroom_2')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition cursor-pointer"
            >
              Classroom 2 (Mẫu)
            </button>
            <button
              onClick={() => onLoadDemoMap('map_classroom')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition cursor-pointer"
            >
              Classroom 1
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
