import React, { useState, useEffect } from 'react';
import { 
  Play, 
  RotateCcw, 
  AlertOctagon, 
  ShieldCheck, 
  Radar, 
  Thermometer, 
  Volume2, 
  Wind, 
  Zap, 
  MapPin, 
  Flame, 
  AlertTriangle, 
  Clock, 
  CalendarClock, 
  ChevronRight, 
  CheckCircle2, 
  ArrowUpRight, 
  Gamepad2, 
  Bell, 
  ArrowRight, 
  Bot 
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { Language, RobotTelemetry, SecurityIncident } from '../../../types';
import { HouseDetail, robotApi, RobotStatusResponse, RobotView } from '../../../services';
import {
  DashboardEnvironmentData,
  DashboardCameraPreviewData,
  DashboardLidarOverviewData,
  DashboardQuickRouteItem,
  DEFAULT_DASHBOARD_ENVIRONMENT,
  DEFAULT_CAMERA_PREVIEW,
  DEFAULT_LIDAR_OVERVIEW,
  DEFAULT_QUICK_ROUTES,
  DEFAULT_SENSORS_OVERVIEW,
  DEFAULT_SCHEDULE_OVERVIEW,
  DEFAULT_DASHBOARD_INCIDENTS
} from '../data/dashboardData';

interface DashboardViewProps {
  lang: Language;
  selectedHouse?: HouseDetail | null;
  telemetry: RobotTelemetry;
  setTelemetry: React.Dispatch<React.SetStateAction<RobotTelemetry>>;
  onOpenIncident: (incident: SecurityIncident) => void;
  incidents?: SecurityIncident[];
  onNavigateTab?: (tab: string) => void;
  // Extensible props for Phase 2 Backend / ROS2 streaming
  environmentData?: DashboardEnvironmentData;
  cameraData?: DashboardCameraPreviewData;
  lidarData?: DashboardLidarOverviewData;
  quickRoutes?: DashboardQuickRouteItem[];
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  selectedHouse,
  telemetry,
  setTelemetry,
  onOpenIncident,
  incidents = [],
  onNavigateTab,
  environmentData,
  cameraData,
  lidarData,
  quickRoutes
}) => {
  const { t, translateStatus, isVI } = useAppTranslation();
  
  // Clean Data Source Fallbacks (UI -> State / Model -> Mock Data)
  const env = environmentData || DEFAULT_DASHBOARD_ENVIRONMENT;
  const camera = cameraData || DEFAULT_CAMERA_PREVIEW;
  const lidar = lidarData || DEFAULT_LIDAR_OVERVIEW;
  const routes = quickRoutes || DEFAULT_QUICK_ROUTES;
  const sensorsOverview = DEFAULT_SENSORS_OVERVIEW;
  const scheduleOverview = DEFAULT_SCHEDULE_OVERVIEW;
  const displayIncidents: SecurityIncident[] = incidents.length > 0 ? incidents.slice(0, 3) : DEFAULT_DASHBOARD_INCIDENTS;

  // Local UI View State
  const [activePreset, setActivePreset] = useState<string>('living_room');
  const [aiOverlay, setAiOverlay] = useState<boolean>(true);
  const [overviewTab, setOverviewTab] = useState<'alerts' | 'sensors' | 'schedule'>('alerts');
  const [eStopActive, setEStopActive] = useState<boolean>(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [liveRobotStatus, setLiveRobotStatus] = useState<RobotStatusResponse | null>(null);
  const [houseRobotView, setHouseRobotView] = useState<RobotView | null>(null);

  useEffect(() => {
    const houseId = selectedHouse?.house?.houseId;
    if (!houseId) {
      setLiveRobotStatus(null);
      setHouseRobotView(null);
      return;
    }
    let active = true;
    const pollRobot = async () => {
      try {
        const [statuses, robots] = await Promise.all([
          robotApi.listHouseRobotStatus(houseId).catch(() => [] as RobotStatusResponse[]),
          robotApi.listHouseRobots(houseId).catch(() => [] as RobotView[]),
        ]);
        if (!active) return;
        const primaryStatus = statuses.find((r) => r.online) ?? statuses[0] ?? null;
        const primaryRobot = robots.find((r) => r.robotId === primaryStatus?.robotId) ?? robots[0] ?? null;
        setLiveRobotStatus(primaryStatus);
        setHouseRobotView(primaryRobot);
        if (primaryStatus) {
          const voltage = primaryStatus.batteryVoltage;
          // Estimate 3S LiPo (9.6V..12.6V) or 2S (6.6V..8.4V) percentage if voltage is reported
          let batteryPct: number | undefined;
          if (typeof voltage === 'number' && Number.isFinite(voltage)) {
            if (voltage > 9.0) {
              batteryPct = Math.max(5, Math.min(100, Math.round(((voltage - 9.6) / (12.6 - 9.6)) * 100)));
            } else if (voltage > 5.5) {
              batteryPct = Math.max(5, Math.min(100, Math.round(((voltage - 6.4) / (8.4 - 6.4)) * 100)));
            }
          }
          const poseStr = primaryStatus.pose && typeof primaryStatus.pose.x === 'number' && typeof primaryStatus.pose.y === 'number'
            ? `(${primaryStatus.pose.x.toFixed(2)}, ${primaryStatus.pose.y.toFixed(2)})`
            : undefined;
          setTelemetry((prev) => ({
            ...prev,
            ros2Connected: Boolean(primaryStatus.online),
            cloudSync: true,
            ...(batteryPct !== undefined ? { battery: batteryPct } : {}),
            ...(poseStr ? { currentZone: `Pose ${poseStr}` } : {}),
          }));
        }
      } catch {
        // ignore
      }
    };
    void pollRobot();
    const id = window.setInterval(pollRobot, 3000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [selectedHouse?.house?.houseId, setTelemetry]);

  /**
   * Safety-Critical Control: Emergency Stop
   * Phase 1: Local state simulation with zero velocity & idle state.
   * Phase 2 (ROS2): Dispatches /emergency_stop service to robot hardware controllers.
   */
  const handleEmergencyStop = () => {
    setTelemetry(prev => ({
      ...prev,
      mode: 'idle',
      speed: 0
    }));
    setEStopActive(true);
  };

  const handleResumeEStop = () => {
    setEStopActive(false);
  };

  /**
   * Docking Command
   * Phase 1: Local simulated state change.
   * Phase 2 (ROS2): Calls /dock_robot action server.
   */
  const handleReturnDock = () => {
    setTelemetry(prev => ({
      ...prev,
      mode: 'docking',
      currentZone: t('common:dockingStation')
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

  /**
   * Navigation Action: Quick Route Dispatch
   * Phase 1: Local simulated patrol destination and speed.
   * Phase 2 (Nav2): Dispatches Nav2 goal action (/navigate_to_pose).
   */
  const handleDispatchPreset = (route: DashboardQuickRouteItem) => {
    const destination = lang === 'vi' ? route.labelVI : route.labelEN;
    setTelemetry(prev => ({
      ...prev,
      mode: 'patrol',
      currentZone: destination,
      isDocked: false,
      isCharging: false,
      speed: route.recommendedSpeed
    }));
    setActivePreset(route.id);
    setFeedbackToast(destination);
    setTimeout(() => setFeedbackToast(null), 2500);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Emergency Stop Safety Alert Banner */}
      {eStopActive && (
        <div className="bg-red-600 text-white px-4 py-3 rounded-2xl flex items-center justify-between shadow-lg animate-pulse">
          <div className="flex items-center space-x-3">
            <AlertOctagon className="w-6 h-6 shrink-0" />
            <div>
              <div className="font-extrabold text-sm tracking-wide">
                {t('common:emergencyStopActive')}
              </div>
              <div className="text-xs text-red-100 font-medium">
                {t('common:emergencyStopInstruction')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResumeEStop}
            className="px-3.5 py-1.5 bg-white text-red-600 hover:bg-red-50 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
          >
            {t('common:resumeOperation')}
          </button>
        </div>
      )}

      {/* 1. Top Environmental Sensors & Current Robot Status (5 Overview Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Current Robot Status */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
          {/* Row 1: Icon on left, Status badge on right */}
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center shrink-0">
              <Bot className="w-4.5 h-4.5" />
            </div>
            {liveRobotStatus ? (
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border flex items-center space-x-1 shrink-0 ${
                liveRobotStatus.online
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${liveRobotStatus.online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                <span>{liveRobotStatus.online ? t('common:onlineStatus') : (liveRobotStatus.status || 'OFFLINE')}</span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center space-x-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{t('common:onlineStatus')}</span>
              </span>
            )}
          </div>

          {/* Row 2: Title & Big Value */}
          <div className="mt-3">
            <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
              <span>{houseRobotView ? houseRobotView.robotName : t('common:robotStatus')}</span>
              {liveRobotStatus?.batteryVoltage != null && (
                <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                  {Number(liveRobotStatus.batteryVoltage).toFixed(2)}V
                </span>
              )}
            </div>
            <div className="mt-1 text-xl font-black text-slate-900 tracking-tight flex items-center space-x-2">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                telemetry.mode === 'patrol' 
                  ? 'bg-blue-500 animate-pulse' 
                  : telemetry.mode === 'charging' 
                    ? 'bg-amber-500' 
                    : 'bg-emerald-500'
              }`} />
              <span className="truncate">
                {telemetry.mode === 'patrol' 
                  ? t('common:patrol') 
                  : telemetry.mode === 'charging' 
                    ? t('common:charging') 
                    : t('common:ready')}
              </span>
            </div>
          </div>

          {/* Row 3: Footer Context */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>{t('common:currentZoneLabel')}</span>
            <span className="font-semibold text-slate-700 truncate max-w-[120px]">
              {telemetry.currentZone || (isVI ? 'Trạm sạc' : 'Docking')}
            </span>
          </div>
        </div>

        {/* Card 2: Ambient Temperature */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
          {/* Row 1: Icon on left, Status badge on right */}
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
              <Thermometer className="w-4.5 h-4.5" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
              {t('common:optimal')}
            </span>
          </div>

          {/* Row 2: Title & Big Value */}
          <div className="mt-3">
            <div className="text-xs font-semibold text-slate-500">
              {t('common:ambientTemperature')}
            </div>
            <div className="mt-1 flex items-baseline space-x-1.5 font-mono">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {env.temperatureC}
              </span>
              <span className="text-xs font-bold text-slate-400">°C</span>
            </div>
          </div>

          {/* Row 3: Footer Context */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>{t('common:benchmarkTarget')}</span>
            <span className="font-medium text-slate-600 font-mono">
              {t('common:idealRange')}
            </span>
          </div>
        </div>

        {/* Card 3: Gas & Smoke Level */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
          {/* Row 1: Icon on left, Status badge on right */}
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center shrink-0">
              <Flame className="w-4.5 h-4.5" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
              {t('common:safeBadge')}
            </span>
          </div>

          {/* Row 2: Title & Big Value */}
          <div className="mt-3">
            <div className="text-xs font-semibold text-slate-500">
              {t('common:mq2GasSmoke')}
            </div>
            <div className="mt-1 flex items-baseline space-x-1.5 font-mono">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {env.gasMq2Ppm}
              </span>
              <span className="text-xs font-bold text-slate-400">PPM</span>
            </div>
          </div>

          {/* Row 3: Footer Context */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>{t('common:benchmarkTarget')}</span>
            <span className="font-medium text-slate-600 font-mono">
              {t('common:safeGasThreshold')}
            </span>
          </div>
        </div>

        {/* Card 4: Acoustic Noise Level */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
          {/* Row 1: Icon on left, Status badge on right */}
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
              <Volume2 className="w-4.5 h-4.5" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
              {t('common:quiet')}
            </span>
          </div>

          {/* Row 2: Title & Big Value */}
          <div className="mt-3">
            <div className="text-xs font-semibold text-slate-500">
              {t('common:acousticSoundLevel')}
            </div>
            <div className="mt-1 flex items-baseline space-x-1.5 font-mono">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {env.soundNoiseDb}
              </span>
              <span className="text-xs font-bold text-slate-400">dB</span>
            </div>
          </div>

          {/* Row 3: Footer Context */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>{t('common:benchmarkTarget')}</span>
            <span className="font-medium text-slate-600 font-mono">
              {t('common:quietSoundThreshold')}
            </span>
          </div>
        </div>

        {/* Card 5: Air Quality (AQI) */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group">
          {/* Row 1: Icon on left, Status badge on right */}
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
              <Wind className="w-4.5 h-4.5" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
              {t('common:cleanFresh')}
            </span>
          </div>

          {/* Row 2: Title & Big Value */}
          <div className="mt-3">
            <div className="text-xs font-semibold text-slate-500">
              {t('common:airQualityIndex')}
            </div>
            <div className="mt-1 flex items-baseline space-x-1.5 font-mono">
              <span className="text-2xl font-black text-slate-900 tracking-tight">
                {env.airQualityAqi}
              </span>
              <span className="text-xs font-bold text-slate-400">AQI</span>
            </div>
          </div>

          {/* Row 3: Footer Context */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>{t('common:benchmarkTarget')}</span>
            <span className="font-medium text-slate-600 font-mono">
              {t('common:cleanAirThreshold')}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Main Live Vision Patrol & Overview Hub Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Live Camera Stream with Neural AI Bounding Boxes */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2.5">
              <div className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
              <h2 className="text-base font-bold text-slate-900">
                {t('common:live4kAutonomousPatrolFeed')}
              </h2>
              <span className="text-xs font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                {camera.fps} FPS • {camera.codec}
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleReturnDock}
                disabled={telemetry.isDocked}
                className="px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 text-slate-700 transition cursor-pointer disabled:opacity-40 flex items-center space-x-1"
                title={t('common:returnDock')}
              >
                <Zap className="w-3 h-3 text-amber-500" />
                <span>{t('common:returnDock')}</span>
              </button>
              <button
                type="button"
                onClick={handleEmergencyStop}
                className="px-2.5 py-1 rounded-lg text-xs font-black bg-red-600 hover:bg-red-700 text-white transition shadow-xs cursor-pointer flex items-center space-x-1"
                title={t('common:emergencyStop')}
              >
                <AlertOctagon className="w-3 h-3" />
                <span>{t('common:emergencyStop')}</span>
              </button>
              <button
                type="button"
                onClick={() => setAiOverlay(!aiOverlay)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  aiOverlay 
                    ? 'bg-blue-50 border-blue-200 text-blue-700' 
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {t('common:aiBoundingBox')}: {aiOverlay ? t('common:on') : t('common:off')}
              </button>
            </div>
          </div>

          {/* Video Stream Container Simulation */}
          <div className="relative aspect-video w-full bg-slate-950 rounded-xl overflow-hidden shadow-inner border border-slate-800">
            {/* Live Camera Backdrop */}
            <img
              src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1200&auto=format&fit=crop&q=80"
              alt="Live Patrol Feed"
              className="w-full h-full object-cover opacity-90"
            />

            {/* Scanline Animation */}
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-blue-500/10 to-transparent h-16 w-full animate-scan" />

            {/* AI Bounding Boxes Overlay (Mapped from camera data model) */}
            {aiOverlay && camera.detections.map(det => {
              const label = det.classType === 'person' 
                ? `${t('common:person')} #${det.id}`
                : t('common:domesticPet');

              return (
                <div 
                  key={det.id}
                  style={{
                    top: det.boxStyles.top,
                    left: det.boxStyles.left,
                    right: det.boxStyles.right,
                    bottom: det.boxStyles.bottom,
                    width: det.boxStyles.width,
                    height: det.boxStyles.height
                  }}
                  className={`absolute border-2 rounded-lg pointer-events-none ${det.boxStyles.borderColor} ${det.boxStyles.glowShadow}`}
                >
                  <div className={`${det.boxStyles.badgeBg} text-slate-950 text-[10px] font-black px-1.5 py-0.5 rounded-t-sm flex items-center justify-between`}>
                    <span>{label}</span>
                    <span className="font-mono">{det.confidencePct}%</span>
                  </div>
                  <div className="absolute bottom-1 left-1 bg-slate-950/80 backdrop-blur-xs text-white text-[9px] font-mono px-1 rounded">
                    {det.metadataTag}
                  </div>
                </div>
              );
            })}

            {/* Camera OSD Overlays */}
            <div className="absolute top-3 left-3 flex items-center space-x-2 bg-slate-950/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-white text-[11px] font-mono">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              <span>REC • {camera.recordingDuration}</span>
            </div>

            <div className="absolute top-3 right-3 bg-slate-950/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-emerald-400 text-[11px] font-mono font-bold">
              SLAM POSE: X: {camera.slamPose.x.toFixed(2)} Y: {camera.slamPose.y.toFixed(2)} θ: {camera.slamPose.thetaDeg}°
            </div>

            <div className="absolute bottom-3 left-3 bg-slate-950/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-slate-300 text-[11px] font-mono">
              LiDAR: {camera.lidarPointsRate.toLocaleString()} pts/s • {t('common:speedMps')} {telemetry.speed.toFixed(2)} m/s
            </div>
          </div>

          {/* Quick Patrol Route Dispatch Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-slate-600">
                {t('common:quickRouteDispatch')}
              </span>
              {feedbackToast && (
                <span className="text-[11px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md animate-fade-in">
                  ✓ {t('common:routeDispatched', { zone: feedbackToast })}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {routes.map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleDispatchPreset(preset)}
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
                  {t('common:lidar360RadarField')}
                </h3>
              </div>
              <span className="text-[10px] font-mono font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded">
                {lidar.scanFrequencyHz} Hz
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
              <span>{t('common:nearestObstacle')}</span>
              <span className="font-mono text-emerald-700 font-bold">
                {lidar.nearestObstacleDistanceM.toFixed(2)} m ({t('common:safe')})
              </span>
            </div>
          </div>

          {/* 2. Overview Hub: Recent Incidents / Sensors & MQ-2 / Patrol Schedule */}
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
                  <span>{t('common:alerts')}</span>
                  <span className="px-1 py-0.2 bg-red-100 text-red-700 rounded-full text-[10px] font-bold ml-0.5 font-mono">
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
                  <span>{t('common:sensors')}</span>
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
                  <span>{t('common:schedule')}</span>
                </button>
              </div>

              {/* Header Quick View Link to dedicated module */}
              {overviewTab === 'alerts' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('incidents')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{t('common:viewAll')}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}
              {overviewTab === 'sensors' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('fire_matrix')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{t('common:matrix')}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}
              {overviewTab === 'schedule' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('mission_list')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{t('common:manage')}</span>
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
                  const title = incident.title || (lang === 'vi' ? incident.titleVI : incident.titleEN);
                  const zone = incident.zone || (lang === 'vi' ? incident.zoneVI : incident.zoneEN);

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
                        <div className="flex items-start space-x-2 min-w-0">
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
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 leading-snug truncate" title={title}>
                              {title}
                            </div>
                            <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium mt-1">
                              <span className="flex items-center truncate" title={zone}>
                                <MapPin className="w-3 h-3 mr-0.5 text-slate-400 shrink-0" />
                                <span className="truncate">{zone}</span>
                              </span>
                              <span>•</span>
                              <span className="flex items-center shrink-0">
                                <Clock className="w-3 h-3 mr-0.5 text-slate-400" />
                                {incident.timestamp}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Dispatch / Inspect Robot Action */}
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
                          title={t('common:dispatchRobotToZone')}
                        >
                          {t('common:inspect')}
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
                        {t('common:mq2GasSensor')}
                      </span>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <div className="text-base font-extrabold text-slate-900 font-mono">
                      {sensorsOverview.gasMq2Ppm} PPM
                    </div>
                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                      {t('common:safeLimit250Ppm')}
                    </div>
                  </div>

                  {/* Thermal Hotspot Check */}
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                    <div className="flex items-center justify-between text-blue-800 mb-1">
                      <span className="text-[11px] font-bold uppercase">
                        {t('common:kitchenHeat')}
                      </span>
                      <Thermometer className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <div className="text-base font-extrabold text-slate-900 font-mono">
                      {sensorsOverview.kitchenTempC} °C
                    </div>
                    <div className="text-[10px] text-blue-700 font-semibold mt-0.5">
                      {t('common:normalMax45c')}
                    </div>
                  </div>
                </div>

                {/* Status summary banner */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center space-x-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <div className="text-xs text-slate-600 font-medium">
                    {t('common:allThermalGasMatricesAre')}
                  </div>
                </div>

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('fire_matrix')}
                    className="w-full py-2 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-700 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <span>{t('common:openFireThermalMatrix')}</span>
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
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-[10px] font-bold font-mono">
                      {scheduleOverview.nextPatrolTime}
                    </span>
                    <span className="text-[11px] font-bold text-blue-600 flex items-center">
                      <Clock className="w-3 h-3 mr-1" />
                      {t('common:in45Mins')}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {t('common:nightGuardSecuritySweep')}
                    </div>
                    <div className="text-xs text-slate-600 font-medium mt-1">
                      📍 {lang === 'vi' ? scheduleOverview.routeLocationVI : scheduleOverview.routeLocationEN}
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between border-t border-blue-200/60">
                    <span className="text-[11px] text-slate-500 font-medium">
                      {t('common:estDuration12Mins')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDispatchPreset({
                        id: 'night_sweep',
                        labelVI: scheduleOverview.dispatchZoneVI,
                        labelEN: scheduleOverview.dispatchZoneEN,
                        targetZone: scheduleOverview.dispatchZoneEN,
                        recommendedSpeed: 0.35
                      })}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center space-x-1"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>{t('common:btnRunNow')}</span>
                    </button>
                  </div>
                </div>

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('mission_list')}
                    className="w-full py-2 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-700 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <span>{t('common:openPatrolScheduler')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Shortcut Link: Jump to Dedicated Manual Teleop in Camera View */}
            {onNavigateTab && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center space-x-1.5">
                  <Gamepad2 className="w-4 h-4 text-blue-600" />
                  <span className="font-semibold text-slate-700">
                    {t('common:manualTeleoperation')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('camera')}
                  className="font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1 transition cursor-pointer"
                >
                  <span>{t('common:goToTeleop')}</span>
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

export { DashboardView as DashboardPage };
