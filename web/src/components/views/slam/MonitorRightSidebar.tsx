import React from 'react';
import { 
  FileText, 
  Truck, 
  Route, 
  Type, 
  MapPin, 
  ShieldAlert, 
  Gauge, 
  BatteryCharging, 
  Radio, 
  Layers
} from 'lucide-react';
import { Language } from '../../../types';

interface MonitorRightSidebarProps {
  lang: Language;
  // Layers state & toggles
  showPointClouds: boolean;
  setShowPointClouds: React.Dispatch<React.SetStateAction<boolean>>;
  showVehicles: boolean;
  setShowVehicles: React.Dispatch<React.SetStateAction<boolean>>;
  showWaypoints: boolean;
  setShowWaypoints: React.Dispatch<React.SetStateAction<boolean>>;
  showAnnotations: boolean;
  setShowAnnotations: React.Dispatch<React.SetStateAction<boolean>>;
  showPoiPins: boolean;
  setShowPoiPins: React.Dispatch<React.SetStateAction<boolean>>;
  showKeepoutZones: boolean;
  setShowKeepoutZones: React.Dispatch<React.SetStateAction<boolean>>;
  showLanes: boolean;
  setShowLanes: React.Dispatch<React.SetStateAction<boolean>>;
  showSpeedZones: boolean;
  setShowSpeedZones: React.Dispatch<React.SetStateAction<boolean>>;
  showDocks: boolean;
  setShowDocks: React.Dispatch<React.SetStateAction<boolean>>;
  showLaserRays: boolean;
  setShowLaserRays: React.Dispatch<React.SetStateAction<boolean>>;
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
  showPoiPins,
  setShowPoiPins,
  showKeepoutZones,
  setShowKeepoutZones,
  showLanes,
  setShowLanes,
  showSpeedZones,
  setShowSpeedZones,
  showDocks,
  setShowDocks,
  showLaserRays,
  setShowLaserRays,
  onToast
}) => {
  const isVI = lang === 'vi';

  const layersList = [
    {
      id: 'pointclouds',
      name: isVI ? 'Điểm quét SLAM (Point Cloud)' : 'SLAM Point Clouds',
      icon: FileText,
      visible: showPointClouds,
      toggle: () => {
        const next = !showPointClouds;
        setShowPointClouds(next);
        onToast(next ? (isVI ? 'Đã bật Điểm quét SLAM' : 'Enabled SLAM Point Cloud') : (isVI ? 'Đã ẩn Điểm quét SLAM' : 'Hidden Point Cloud'));
      }
    },
    {
      id: 'vehicles',
      name: isVI ? 'Xe tự hành & Robot (AMR Fleet)' : 'Fleet Telemetry (AGV/AMR)',
      icon: Truck,
      visible: showVehicles,
      toggle: () => {
        const next = !showVehicles;
        setShowVehicles(next);
        onToast(next ? (isVI ? 'Đã bật Vị trí đội xe AGV' : 'Enabled AGV Fleet') : (isVI ? 'Đã ẩn Đội xe AGV' : 'Hidden AGV Fleet'));
      }
    },
    {
      id: 'waypoints',
      name: isVI ? 'Lộ trình tuần tra & Điểm mốc' : 'Patrol Route & Waypoints',
      icon: Route,
      visible: showWaypoints,
      toggle: () => {
        const next = !showWaypoints;
        setShowWaypoints(next);
        onToast(next ? (isVI ? 'Đã bật Tuyến đường tuần tra' : 'Enabled Patrol Route') : (isVI ? 'Đã ẩn Tuyến đường' : 'Hidden Route'));
      }
    },
    {
      id: 'annotations',
      name: isVI ? 'Nhãn khu vực & Tên phòng' : 'Text Annotations',
      icon: Type,
      visible: showAnnotations,
      toggle: () => {
        const next = !showAnnotations;
        setShowAnnotations(next);
        onToast(next ? (isVI ? 'Đã bật Nhãn văn bản' : 'Enabled Text Labels') : (isVI ? 'Đã ẩn Nhãn văn bản' : 'Hidden Text Labels'));
      }
    },
    {
      id: 'poi',
      name: isVI ? 'Điểm mốc quan tâm (POI Pins)' : 'Points of Interest (POI)',
      icon: MapPin,
      visible: showPoiPins,
      toggle: () => {
        const next = !showPoiPins;
        setShowPoiPins(next);
        onToast(next ? (isVI ? 'Đã bật Điểm mốc POI' : 'Enabled POI Pins') : (isVI ? 'Đã ẩn Điểm mốc POI' : 'Hidden POI Pins'));
      }
    },
    {
      id: 'keepout',
      name: isVI ? 'Vùng cấm di chuyển (Keepout)' : 'Keep-out Forbidden Zones',
      icon: ShieldAlert,
      visible: showKeepoutZones,
      toggle: () => {
        const next = !showKeepoutZones;
        setShowKeepoutZones(next);
        onToast(next ? (isVI ? 'Đã bật Vùng cấm' : 'Enabled Keep-out Zones') : (isVI ? 'Đã ẩn Vùng cấm' : 'Hidden Keep-out Zones'));
      }
    },
    {
      id: 'lanes',
      name: isVI ? 'Làn đường phân luồng AGV' : 'Traffic Arterial Lanes',
      icon: Layers,
      visible: showLanes,
      toggle: () => {
        const next = !showLanes;
        setShowLanes(next);
        onToast(next ? (isVI ? 'Đã bật Làn đường phân luồng' : 'Enabled Traffic Lanes') : (isVI ? 'Đã ẩn Làn đường' : 'Hidden Traffic Lanes'));
      }
    },
    {
      id: 'speed',
      name: isVI ? 'Vùng giới hạn tốc độ' : 'Speed Limit Zones',
      icon: Gauge,
      visible: showSpeedZones,
      toggle: () => {
        const next = !showSpeedZones;
        setShowSpeedZones(next);
        onToast(next ? (isVI ? 'Đã bật Vùng giới hạn tốc độ' : 'Enabled Speed Zones') : (isVI ? 'Đã ẩn Vùng tốc độ' : 'Hidden Speed Zones'));
      }
    },
    {
      id: 'docks',
      name: isVI ? 'Trạm sạc tự động (Dock Stations)' : 'Charging Dock Stations',
      icon: BatteryCharging,
      visible: showDocks,
      toggle: () => {
        const next = !showDocks;
        setShowDocks(next);
        onToast(next ? (isVI ? 'Đã bật Trạm sạc' : 'Enabled Dock Stations') : (isVI ? 'Đã ẩn Trạm sạc' : 'Hidden Dock Stations'));
      }
    },
    {
      id: 'laserrays',
      name: isVI ? 'Tia quét chùm Laser (Ray Fans)' : 'LiDAR Laser Ray Fans',
      icon: Radio,
      visible: showLaserRays,
      toggle: () => {
        const next = !showLaserRays;
        setShowLaserRays(next);
        onToast(next ? (isVI ? 'Đã bật Tia quét Laser' : 'Enabled Laser Fans') : (isVI ? 'Đã ẩn Tia quét Laser' : 'Hidden Laser Fans'));
      }
    }
  ];

  return (
    <div 
      className="w-11 min-w-[44px] max-w-[44px] bg-[#0A0D15] border-l border-slate-800/80 flex flex-col items-center py-2.5 space-y-1.5 shrink-0 z-40 select-none shadow-2xl h-full"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {layersList.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            onClick={item.toggle}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer relative group ${
              item.visible
                ? 'bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.6)] ring-1.5 ring-sky-300'
                : 'text-slate-500 hover:text-slate-300 hover:bg-slate-900 border border-transparent'
            }`}
            title={`${item.name} (${item.visible ? (isVI ? 'Đang BẬT - Nhấn để TẮT' : 'ON - Click to hide') : (isVI ? 'Đang TẮT - Nhấn để BẬT' : 'OFF - Click to show')})`}
          >
            <Icon className="w-4 h-4" />
            {item.visible && (
              <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-white shadow-sm" />
            )}
          </button>
        );
      })}
    </div>
  );
};
