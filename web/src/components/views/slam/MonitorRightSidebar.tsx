import { useAppTranslation } from '../../../i18n';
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
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // isVI provided by useAppTranslation

  const layersList = [
    {
      id: 'pointclouds',
      name: t('slam:slamPointClouds'),
      icon: FileText,
      visible: showPointClouds,
      toggle: () => {
        const next = !showPointClouds;
        setShowPointClouds(next);
        onToast(next ? (t('slam:enabledSlamPointCloud')) : (t('slam:hiddenPointCloud')));
      }
    },
    {
      id: 'vehicles',
      name: t('slam:fleetTelemetryAgvamr'),
      icon: Truck,
      visible: showVehicles,
      toggle: () => {
        const next = !showVehicles;
        setShowVehicles(next);
        onToast(next ? (t('slam:enabledAgvFleet')) : (t('slam:hiddenAgvFleet')));
      }
    },
    {
      id: 'waypoints',
      name: t('slam:patrolRouteWaypoints'),
      icon: Route,
      visible: showWaypoints,
      toggle: () => {
        const next = !showWaypoints;
        setShowWaypoints(next);
        onToast(next ? (t('slam:enabledPatrolRoute')) : (t('slam:hiddenRoute')));
      }
    },
    {
      id: 'annotations',
      name: t('slam:textAnnotations'),
      icon: Type,
      visible: showAnnotations,
      toggle: () => {
        const next = !showAnnotations;
        setShowAnnotations(next);
        onToast(next ? (t('slam:enabledTextLabels')) : (t('slam:hiddenTextLabels')));
      }
    },
    {
      id: 'poi',
      name: t('slam:pointsOfInterestPoi'),
      icon: MapPin,
      visible: showPoiPins,
      toggle: () => {
        const next = !showPoiPins;
        setShowPoiPins(next);
        onToast(next ? (t('slam:enabledPoiPins')) : (t('slam:hiddenPoiPins')));
      }
    },
    {
      id: 'keepout',
      name: t('slam:keepoutForbiddenZones'),
      icon: ShieldAlert,
      visible: showKeepoutZones,
      toggle: () => {
        const next = !showKeepoutZones;
        setShowKeepoutZones(next);
        onToast(next ? (t('slam:enabledKeepoutZones')) : (t('slam:hiddenKeepoutZones')));
      }
    },
    {
      id: 'lanes',
      name: t('slam:trafficArterialLanes'),
      icon: Layers,
      visible: showLanes,
      toggle: () => {
        const next = !showLanes;
        setShowLanes(next);
        onToast(next ? (t('slam:enabledTrafficLanes')) : (t('slam:hiddenTrafficLanes')));
      }
    },
    {
      id: 'speed',
      name: t('slam:speedLimitZones'),
      icon: Gauge,
      visible: showSpeedZones,
      toggle: () => {
        const next = !showSpeedZones;
        setShowSpeedZones(next);
        onToast(next ? (t('slam:enabledSpeedZones')) : (t('slam:hiddenSpeedZones')));
      }
    },
    {
      id: 'docks',
      name: t('slam:chargingDockStations'),
      icon: BatteryCharging,
      visible: showDocks,
      toggle: () => {
        const next = !showDocks;
        setShowDocks(next);
        onToast(next ? (t('slam:enabledDockStations')) : (t('slam:hiddenDockStations')));
      }
    },
    {
      id: 'laserrays',
      name: t('slam:lidarLaserRayFans'),
      icon: Radio,
      visible: showLaserRays,
      toggle: () => {
        const next = !showLaserRays;
        setShowLaserRays(next);
        onToast(next ? (t('slam:enabledLaserFans')) : (t('slam:hiddenLaserFans')));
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
            title={`${item.name} (${item.visible ? (t('slam:onClickToHide')) : (t('slam:offClickToShow'))})`}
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
