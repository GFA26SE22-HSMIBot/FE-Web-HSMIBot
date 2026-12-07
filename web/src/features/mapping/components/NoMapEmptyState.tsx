import React from 'react';
import { 
  Compass, 
  Bot, 
  UploadCloud, 
  Radio, 
  FolderUp, 
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { Language } from '../../../types';

interface NoMapEmptyStateProps {
  lang: Language;
  onStartSlamScan: () => void;
  onOpenImportModal: () => void;
  onLoadDemoMap?: (mapKey: string) => void;
}

export const NoMapEmptyState: React.FC<NoMapEmptyStateProps> = ({
  lang,
  onStartSlamScan,
  onOpenImportModal
}) => {
  const { isVI: i18nIsVI } = useAppTranslation();
  const isVI = lang ? lang === 'vi' : i18nIsVI;

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center p-6 bg-slate-50/90 backdrop-blur-sm select-none overflow-y-auto">
      {/* Background Decorative Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:32px_32px] opacity-40 pointer-events-none" />
      
      {/* Central Floating Radial Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] bg-gradient-to-tr from-blue-400/15 via-indigo-400/10 to-teal-400/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-3xl bg-white/95 rounded-3xl border border-slate-200/90 shadow-2xl p-8 md:p-10 text-center animate-in fade-in zoom-in-95 duration-250">
        
        {/* Header Icon with Radar Pulse */}
        <div className="relative mx-auto mb-5 flex items-center justify-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25">
            <Compass className="w-8 h-8 animate-[spin_16s_linear_infinite]" />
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
              ? 'Để robot có thể tuần tra tự hành, phân vùng phòng và điều hướng chính xác, bạn hãy lựa chọn một trong hai phương thức thiết lập bản đồ dưới đây.'
              : 'To enable autonomous patrolling, room zoning, and precise navigation, please choose one of the following methods to set up your map.'}
          </p>
        </div>

        {/* 2 Main Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-left">
          
          {/* Card 1: Quét SLAM bằng Robot */}
          <div className="relative rounded-2xl border border-blue-100 bg-gradient-to-b from-blue-50/70 via-white to-white p-6 shadow-xs hover:border-blue-400 hover:shadow-xl hover:shadow-blue-500/10 transition-all duration-300 flex flex-col justify-between group hover:-translate-y-0.5">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/25 group-hover:scale-105 transition-transform">
                  <Bot className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-black tracking-widest text-blue-600 bg-blue-100/70 border border-blue-200/60 px-2.5 py-1 rounded-lg">
                  {isVI ? 'CÁCH 1' : 'OPTION 1'}
                </span>
              </div>
              
              <h3 className="text-lg font-extrabold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
                {isVI ? 'Quét bản đồ bằng Robot' : 'Real-time SLAM Scan'}
              </h3>
              
              <p className="text-xs text-slate-600 leading-relaxed mb-5">
                {isVI
                  ? 'Điều khiển robot HSMIBot di chuyển quanh nhà để tự động quét và dựng bản đồ mặt bằng trực tiếp.'
                  : 'Pilot your robot, engage 360° LiDAR, and construct the occupancy grid map in real time via ROS 2.'}
              </p>

              {/* Highlights */}
              <div className="space-y-2 mb-6 pt-3 border-t border-blue-100/60 text-xs text-slate-600">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>{isVI ? 'Cảm biến quét toàn cảnh 360° chi tiết' : '360° LiDAR high-precision scanning'}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>{isVI ? 'Dựng sơ đồ kích thước thực tế từng phòng' : 'Real-time Occupancy Grid generation'}</span>
                </div>
              </div>
            </div>

            <button
              onClick={onStartSlamScan}
              className="w-full flex items-center justify-center space-x-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold transition-all shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/35 cursor-pointer group-hover:gap-2.5"
            >
              <Radio className="w-4 h-4 animate-pulse" />
              <span>{isVI ? 'Bắt đầu quét bản đồ mới' : 'Start New SLAM Scan'}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          {/* Card 2: Thêm bản đồ từ máy tính */}
          <div className="relative rounded-2xl border border-indigo-100 bg-gradient-to-b from-indigo-50/70 via-white to-white p-6 shadow-xs hover:border-indigo-400 hover:shadow-xl hover:shadow-indigo-500/10 transition-all duration-300 flex flex-col justify-between group hover:-translate-y-0.5">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25 group-hover:scale-105 transition-transform">
                  <FolderUp className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-black tracking-widest text-indigo-600 bg-indigo-100/70 border border-indigo-200/60 px-2.5 py-1 rounded-lg">
                  {isVI ? 'CÁCH 2' : 'OPTION 2'}
                </span>
              </div>

              <h3 className="text-lg font-extrabold text-slate-900 mb-2 group-hover:text-indigo-600 transition-colors">
                {isVI ? 'Thêm bản đồ từ máy tính' : 'Import Map from PC'}
              </h3>

              <p className="text-xs text-slate-600 leading-relaxed mb-5">
                {isVI
                  ? 'Tải lên bộ tệp bản đồ (tệp thông số .yaml và ảnh .pgm) có sẵn từ máy tính để đưa ngay vào hệ thống.'
                  : 'Upload ROS standard (.yaml & .pgm) occupancy grid files or configuration bundle directly from your PC.'}
              </p>

              {/* Highlights */}
              <div className="space-y-2 mb-6 pt-3 border-t border-indigo-100/60 text-xs text-slate-600">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{isVI ? 'Hỗ trợ tệp thông số (.yaml) và ảnh bản đồ (.pgm) của robot' : 'Standard ROS 2 format (.yaml + .pgm)'}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{isVI ? 'Thiết lập nhanh, không cần quét lại từ đầu' : 'Instant setup without live robot'}</span>
                </div>
              </div>
            </div>

            <button
              onClick={onOpenImportModal}
              className="w-full flex items-center justify-center space-x-2 py-3.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-indigo-300 text-slate-800 text-xs font-bold transition-all shadow-xs hover:shadow-md cursor-pointer group-hover:gap-2.5"
            >
              <UploadCloud className="w-4 h-4 text-indigo-600" />
              <span>{isVI ? 'Tải tệp bản đồ từ máy tính' : 'Upload (.yaml & .pgm) Files'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
