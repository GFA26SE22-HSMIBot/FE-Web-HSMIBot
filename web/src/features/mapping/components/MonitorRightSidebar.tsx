import { useAppTranslation } from '../../../i18n';
import React, { useState } from 'react';
import { 
  Building2, 
  Bot, 
  Route, 
  Type, 
  ShieldAlert, 
  Gauge, 
  BatteryCharging, 
  Layers,
  ChevronRight,
  ChevronLeft,
  Eye,
  EyeOff
} from 'lucide-react';
import { Language } from '../../../types';

interface MonitorRightSidebarProps {
  lang: Language;
  showPointClouds: boolean;
  setShowPointClouds: React.Dispatch<React.SetStateAction<boolean>>;
  showVehicles: boolean;
  setShowVehicles: React.Dispatch<React.SetStateAction<boolean>>;
  showWaypoints: boolean;
  setShowWaypoints: React.Dispatch<React.SetStateAction<boolean>>;
  showAnnotations: boolean;
  setShowAnnotations: React.Dispatch<React.SetStateAction<boolean>>;
  showPoiPins?: boolean;
  setShowPoiPins?: React.Dispatch<React.SetStateAction<boolean>>;
  showKeepoutZones: boolean;
  setShowKeepoutZones: React.Dispatch<React.SetStateAction<boolean>>;
  showLanes: boolean;
  setShowLanes: React.Dispatch<React.SetStateAction<boolean>>;
  showSpeedZones: boolean;
  setShowSpeedZones: React.Dispatch<React.SetStateAction<boolean>>;
  showDocks: boolean;
  setShowDocks: React.Dispatch<React.SetStateAction<boolean>>;
  showLaserRays?: boolean;
  setShowLaserRays?: React.Dispatch<React.SetStateAction<boolean>>;
  onToast: (msg: string) => void;
}

export const MonitorRightSidebar: React.FC<MonitorRightSidebarProps> = ({
  lang,
  showPointClouds,
  setShowPointClouds,
  showVehicles,
  setShowVehicles,
  showWaypoints,
  setShowWaypoints,
  showAnnotations,
  setShowAnnotations,
  showKeepoutZones,
  setShowKeepoutZones,
  showLanes,
  setShowLanes,
  showSpeedZones,
  setShowSpeedZones,
  showDocks,
  setShowDocks,
  onToast
}) => {
  const { isVI } = useAppTranslation();
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  const layersList = [
    {
      id: 'pointclouds',
      name: isVI ? 'Tường trên bản đồ' : 'SLAM Structural Walls',
      desc: isVI ? 'Tường vật lý & vùng an toàn' : 'Physical walls & safety buffer',
      icon: Building2,
      color: 'text-sky-400',
      visible: showPointClouds,
      toggle: () => {
        const next = !showPointClouds;
        setShowPointClouds(next);
        onToast(next ? (isVI ? 'Đã bật hiển thị tường trên bản đồ' : 'Enabled SLAM walls') : (isVI ? 'Đã ẩn tường trên bản đồ' : 'Hidden SLAM walls'));
      }
    },
    {
      id: 'keepouts',
      name: isVI ? 'Khu vực cấm vào' : 'Keep-Out Forbidden Zones',
      desc: isVI ? 'Khu vực hạn chế Robot đi vào' : 'Restroom no-entry zone & barriers',
      icon: ShieldAlert,
      color: 'text-rose-400',
      visible: showKeepoutZones,
      toggle: () => {
        const next = !showKeepoutZones;
        setShowKeepoutZones(next);
        onToast(next ? (isVI ? 'Đã bật khu vực cấm' : 'Enabled Keep-Out') : (isVI ? 'Đã ẩn khu vực cấm' : 'Hidden Keep-Out'));
      }
    },
    {
      id: 'lanes',
      name: isVI ? 'Làn đường di chuyển' : 'Traffic Highway Corridors',
      desc: isVI ? 'Lối đi ưu tiên của Robot' : 'Blue Highway navigation corridors',
      icon: Route,
      color: 'text-cyan-400',
      visible: showLanes,
      toggle: () => {
        const next = !showLanes;
        setShowLanes(next);
        onToast(next ? (isVI ? 'Đã bật làn đường' : 'Enabled traffic lanes') : (isVI ? 'Đã ẩn làn đường' : 'Hidden traffic lanes'));
      }
    },
    {
      id: 'waypoints',
      name: isVI ? 'Điểm đến & Lộ trình' : 'Waypoints & Trajectory',
      desc: isVI ? 'Các điểm tuần tra đã lưu' : '5 Nav2 patrol waypoints',
      icon: Route,
      color: 'text-emerald-400',
      visible: showWaypoints,
      toggle: () => {
        const next = !showWaypoints;
        setShowWaypoints(next);
        onToast(next ? (isVI ? 'Đã bật điểm tuần tra' : 'Enabled waypoints') : (isVI ? 'Đã ẩn điểm tuần tra' : 'Hidden waypoints'));
      }
    },
    {
      id: 'annotations',
      name: isVI ? 'Nhãn tên phòng' : 'Room Name Badges',
      desc: isVI ? 'Hiển thị tên các khu vực' : 'Architectural room tags',
      icon: Type,
      color: 'text-blue-400',
      visible: showAnnotations,
      toggle: () => {
        const next = !showAnnotations;
        setShowAnnotations(next);
        onToast(next ? (isVI ? 'Đã bật nhãn phòng' : 'Enabled room labels') : (isVI ? 'Đã ẩn nhãn phòng' : 'Hidden room labels'));
      }
    },
    {
      id: 'docks',
      name: isVI ? 'Trạm sạc tự động' : 'Charging Dock Stations',
      desc: isVI ? 'Vị trí trạm sạc pin' : 'Home Dock Base station',
      icon: BatteryCharging,
      color: 'text-amber-400',
      visible: showDocks,
      toggle: () => {
        const next = !showDocks;
        setShowDocks(next);
        onToast(next ? (isVI ? 'Đã bật trạm sạc' : 'Enabled dock') : (isVI ? 'Đã ẩn trạm sạc' : 'Hidden dock'));
      }
    },
    {
      id: 'speedzones',
      name: isVI ? 'Vùng giảm tốc độ' : 'Speed Limit Zones',
      desc: isVI ? 'Giới hạn tốc độ qua cửa' : 'Doorway speed restriction',
      icon: Gauge,
      color: 'text-yellow-400',
      visible: showSpeedZones,
      toggle: () => {
        const next = !showSpeedZones;
        setShowSpeedZones(next);
        onToast(next ? (isVI ? 'Đã bật vùng tốc độ' : 'Enabled speed zones') : (isVI ? 'Đã ẩn vùng tốc độ' : 'Hidden speed zones'));
      }
    },
    {
      id: 'vehicles',
      name: isVI ? 'Vị trí Robot trực tiếp' : 'Live AMR Robot',
      desc: isVI ? 'Vị trí & hướng di chuyển hiện tại' : 'AMR-01 live pose & status',
      icon: Bot,
      color: 'text-sky-300',
      visible: showVehicles,
      toggle: () => {
        const next = !showVehicles;
        setShowVehicles(next);
        onToast(next ? (isVI ? 'Đã bật hiển thị Robot' : 'Enabled AMR') : (isVI ? 'Đã ẩn Robot' : 'Hidden AMR'));
      }
    }
  ];

  const handleToggleAll = (enabled: boolean) => {
    setShowPointClouds(enabled);
    setShowKeepoutZones(enabled);
    setShowLanes(enabled);
    setShowWaypoints(enabled);
    setShowAnnotations(enabled);
    setShowDocks(enabled);
    setShowSpeedZones(enabled);
    setShowVehicles(enabled);
    onToast(enabled ? (isVI ? 'Đã bật tất cả lớp bản đồ' : 'Enabled all layers') : (isVI ? 'Đã tắt tất cả lớp bản đồ' : 'Disabled all layers'));
  };

  if (!isExpanded) {
    return (
      <div 
        className="w-10 bg-[#0A0D16]/95 border-l border-slate-800/80 flex flex-col items-center py-4 shrink-0 z-40 select-none shadow-2xl h-full backdrop-blur-md"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => setIsExpanded(true)}
          className="p-2 rounded-xl bg-slate-900 text-sky-400 hover:text-white hover:bg-sky-600 transition shadow-md border border-slate-700/60 cursor-pointer"
          title={isVI ? 'Mở bảng lớp bản đồ' : 'Open Map Layers Panel'}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="mt-8 flex flex-col items-center space-y-4">
          <Layers className="w-4 h-4 text-slate-400" />
          <span 
            className="text-[10px] font-mono tracking-wider font-bold text-slate-400 uppercase transform rotate-90 whitespace-nowrap mt-4"
          >
            {isVI ? 'Lớp Bản Đồ' : 'Layers'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="w-72 min-w-[288px] max-w-[288px] bg-[#0A0D16]/95 border-l border-slate-800/80 flex flex-col shrink-0 z-40 select-none shadow-2xl h-full backdrop-blur-md"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between bg-slate-900/40">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-200">
              {isVI ? 'Các lớp bản đồ' : 'SLAM Map Layers'}
            </h3>
            <p className="text-[10px] text-slate-400 font-mono">
              {layersList.filter(l => l.visible).length}/{layersList.length} {isVI ? 'lớp đang bật' : 'layers active'}
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsExpanded(false)}
          className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
          title={isVI ? 'Thu gọn bảng' : 'Collapse panel'}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Actions (All On / All Off) */}
      <div className="px-3.5 py-2 border-b border-slate-800/60 bg-slate-950/40 flex items-center justify-between text-[11px]">
        <button
          onClick={() => handleToggleAll(true)}
          className="text-sky-400 hover:text-sky-300 transition font-medium flex items-center space-x-1 cursor-pointer"
        >
          <Eye className="w-3 h-3" />
          <span>{isVI ? 'Bật tất cả' : 'Show All'}</span>
        </button>
        <span className="text-slate-700">|</span>
        <button
          onClick={() => handleToggleAll(false)}
          className="text-slate-400 hover:text-slate-300 transition font-medium flex items-center space-x-1 cursor-pointer"
        >
          <EyeOff className="w-3 h-3" />
          <span>{isVI ? 'Tắt tất cả' : 'Hide All'}</span>
        </button>
      </div>

      {/* Layers List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
        {layersList.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              onClick={item.toggle}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between group ${
                item.visible
                  ? 'bg-slate-900/80 border-slate-700/80 hover:border-sky-500/50 shadow-sm'
                  : 'bg-slate-950/40 border-slate-900 opacity-60 hover:opacity-100 hover:bg-slate-900/40'
              }`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  item.visible ? 'bg-slate-800/80' : 'bg-slate-900'
                }`}>
                  <Icon className={`w-3.5 h-3.5 ${item.visible ? item.color : 'text-slate-600'}`} />
                </div>
                <div className="min-w-0">
                  <span className={`text-xs font-semibold block leading-tight truncate ${
                    item.visible ? 'text-slate-200' : 'text-slate-400'
                  }`}>
                    {item.name}
                  </span>
                  <span className="text-[10px] text-slate-400 block leading-tight truncate mt-0.5">
                    {item.desc}
                  </span>
                </div>
              </div>

              {/* iOS Style Toggle Switch */}
              <div className={`w-8 h-4.5 rounded-full transition-colors relative shrink-0 ml-2 ${
                item.visible ? 'bg-sky-500' : 'bg-slate-800'
              }`}>
                <div className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-[#fff] transition-transform ${
                  item.visible ? 'translate-x-4' : 'translate-x-0.5'
                }`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-900/30 text-[10px] font-mono text-slate-400 text-center">
        {isVI ? 'Hệ thống bản đồ 2D thông minh' : 'ROS2 Cartographer • Map Engine 2D'}
      </div>
    </div>
  );
};
