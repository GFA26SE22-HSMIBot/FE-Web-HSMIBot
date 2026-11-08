import { RobotCameraFeed } from '../../camera/components/RobotCameraFeed';
import {
  EnvironmentAlertSummary, EnvironmentMeasurementStatus, EnvironmentSensorCards,
  LiveEnvironmentCards, LiveEnvironmentStatus,
} from '../components/EnvironmentSensors';
import { useEnvironmentMeasurement } from '../useEnvironmentMeasurement';
import { useLiveEnvironment } from '../useLiveEnvironment';
import { ENVIRONMENT_ALERT_METRICS, isEnvironmentAlertType } from '../liveEnvironment';
import React, { useState, useEffect } from 'react';
import { 
  Play, 
  RotateCcw, 
  AlertOctagon, 
  Radar, 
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
  DashboardCameraPreviewData,
  DashboardLidarOverviewData,
  DashboardQuickRouteItem,
  DEFAULT_CAMERA_PREVIEW,
  DEFAULT_LIDAR_OVERVIEW,
  DEFAULT_QUICK_ROUTES,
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
  liveRobotStatus?: RobotStatusResponse | null;
  houseRobotView?: RobotView | null;
  // Extensible props for Phase 2 Backend / ROS2 streaming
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
  liveRobotStatus: propLiveRobotStatus,
  houseRobotView: propHouseRobotView,
  cameraData,
  lidarData,
  quickRoutes
}) => {
  const { t, translateStatus, isVI } = useAppTranslation();
  
  // Clean Data Source Fallbacks (UI -> State / Model -> Mock Data)
  const camera = cameraData || DEFAULT_CAMERA_PREVIEW;
  const lidar = lidarData || DEFAULT_LIDAR_OVERVIEW;
  const routes = quickRoutes || DEFAULT_QUICK_ROUTES;
  const scheduleOverview = DEFAULT_SCHEDULE_OVERVIEW;
  const displayIncidents: SecurityIncident[] = incidents;

  // Local UI View State
  const [activePreset, setActivePreset] = useState<string>('living_room');
  const [aiOverlay, setAiOverlay] = useState<boolean>(true);
  const [overviewTab, setOverviewTab] = useState<'alerts' | 'sensors' | 'schedule'>('alerts');
  const [eStopActive, setEStopActive] = useState<boolean>(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [liveRobotStatus, setLiveRobotStatus] = useState<RobotStatusResponse | null>(() => propLiveRobotStatus ?? null);
  const [houseRobotView, setHouseRobotView] = useState<RobotView | null>(() => propHouseRobotView ?? null);

  useEffect(() => {
    if (propLiveRobotStatus !== undefined) setLiveRobotStatus(propLiveRobotStatus);
  }, [propLiveRobotStatus]);

  useEffect(() => {
    if (propHouseRobotView !== undefined) setHouseRobotView(propHouseRobotView);
  }, [propHouseRobotView]);

  useEffect(() => {
    const houseId = selectedHouse?.house?.houseId;
    if (!houseId) {
      setLiveRobotStatus(null);
      setHouseRobotView(null);
      return;
    }
    // Tránh polling dư thừa nếu cha (AppLayout) đã đồng bộ status toàn cục
    if (propLiveRobotStatus !== undefined) return;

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
    const id = window.setInterval(pollRobot, 4000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [selectedHouse?.house?.houseId, setTelemetry]);

  const houseId = selectedHouse?.house.houseId ?? null;
  const sensorRobotId = houseRobotView?.houseId === houseId ? houseRobotView.robotId : null;
  // Two distinct sources, deliberately not merged: continuous MQTT telemetry (live, independent of
  // any Mission) and the historical READ_ENVIRONMENT step results of past Workflow runs.
  const liveEnvironment = useLiveEnvironment(houseId, sensorRobotId);
  const environment = useEnvironmentMeasurement(houseId, sensorRobotId);
  const environmentAlerts = React.useMemo(() => displayIncidents
    .filter(incident => isEnvironmentAlertType(incident.alertType))
    .slice(0, 5)
    .map(incident => ({
      id: incident.id,
      metric: ENVIRONMENT_ALERT_METRICS[incident.alertType as string] ?? null,
      type: incident.alertType as string,
      severity: incident.alertSeverity ?? incident.severity.toUpperCase(),
      status: incident.alertStatus ?? (incident.resolved ? 'RESOLVED' : 'OPEN'),
      title: incident.title ?? (isVI ? incident.titleVI : incident.titleEN),
    })), [displayIncidents, isVI]);

  const handleResumeEStop = () => setEStopActive(false);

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

        <LiveEnvironmentCards view={liveEnvironment.view} vi={isVI} />
      </div>
      <LiveEnvironmentStatus view={liveEnvironment.view} vi={isVI} refresh={liveEnvironment.refresh} />
      <EnvironmentAlertSummary alerts={environmentAlerts} vi={isVI} />

      {/* Historical READ_ENVIRONMENT step results. Kept as its own labelled section so it is never
          confused with the continuous telemetry above. */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          {isVI ? 'Lịch sử đo của Workflow' : 'Workflow measurement history'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <EnvironmentSensorCards measurement={environment.view.measurement} vi={isVI} />
        </div>
        <EnvironmentMeasurementStatus view={environment.view} now={environment.now} vi={isVI} refresh={environment.refresh} />
      </div>

      {/* 2. Main Live Vision Patrol & Overview Hub Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Live Camera Stream with Neural AI Bounding Boxes */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2.5">
              <div className="w-3 h-3 rounded-full bg-slate-300" />
              <h2 className="text-base font-bold text-slate-900">
                {lang === 'vi' ? 'Camera trực tiếp' : 'Live camera'}
              </h2>
              <span className="text-xs font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                MJPEG
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                disabled
                aria-label={lang === 'vi' ? 'Về trạm chưa khả dụng' : 'Return to dock unavailable'}
                className="px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 text-slate-700 transition cursor-pointer disabled:opacity-40 flex items-center space-x-1"
                title={t('common:returnDock')}
              >
                <Zap className="w-3 h-3 text-amber-500" />
                <span>{t('common:returnDock')}</span>
              </button>
              <button
                type="button"
                disabled
                aria-label={lang === 'vi' ? 'Dừng khẩn cấp chưa khả dụng' : 'Emergency stop unavailable'}
                className="px-2.5 py-1 rounded-lg text-xs font-black bg-red-600 hover:bg-red-700 text-white transition shadow-xs cursor-pointer flex items-center space-x-1"
                title={t('common:emergencyStop')}
              >
                <AlertOctagon className="w-3 h-3" />
                <span>{t('common:emergencyStop')}</span>
              </button>
              <button
                type="button"
                disabled
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  aiOverlay 
                    ? 'bg-blue-50 border-blue-200 text-blue-700' 
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {lang === 'vi' ? 'AI overlay chưa khả dụng' : 'AI overlay unavailable'}
              </button>
            </div>
          </div>

          <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-950">
            <RobotCameraFeed houseId={selectedHouse?.house.houseId ?? null} imgClassName="h-full w-full object-contain" />
          </div>
          <div className="space-y-2 pt-2">
            <p className="text-xs text-slate-600">{lang === 'vi' ? 'Điều khiển trực tiếp và tự về trạm chưa khả dụng. Chọn Workflow trong Điều phối nhiệm vụ để yêu cầu Robot thực thi.' : 'Direct control and docking are unavailable. Select a Workflow in Mission coordination to execute robot actions.'}</p>
            <button type="button" disabled={!onNavigateTab} onClick={() => onNavigateTab?.('mission_list')} className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{lang === 'vi' ? 'Mở điều phối nhiệm vụ' : 'Open Mission coordination'}</button>
          </div>
        </div>

        {/* Right 1 Col: General Overview Widget Hub */}
        <div className="space-y-6">
          {/* Overview Hub: Recent Incidents / Sensors & MQ-2 / Patrol Schedule */}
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
                {displayIncidents.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                    <p className="text-xs font-semibold text-slate-700">{isVI ? 'Không có sự cố nào' : 'No security incidents'}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{isVI ? 'Tất cả hệ thống đang hoạt động an toàn' : 'All systems operating normally'}</p>
                  </div>
                ) : (
                  displayIncidents.slice(0, 5).map((incident) => {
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
                }))}
              </div>
            )}

            {/* TAB CONTENT 2: ENVIRONMENT & SAFETY SENSORS (GAS MQ-2 & THERMAL) */}
            {overviewTab === 'sensors' && (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-700">{isVI ? 'Telemetry trực tiếp' : 'Live telemetry'}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <LiveEnvironmentCards view={liveEnvironment.view} vi={isVI} compact />
                </div>
                <p className="text-xs text-slate-500">
                  {isVI ? 'Cập nhật liên tục từ telemetry MQTT, không phụ thuộc Mission/Workflow.'
                    : 'Continuously updated from MQTT telemetry, independent of any Mission or Workflow.'}
                </p>

                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-700">{isVI ? 'Lịch sử đo Workflow' : 'Workflow measurement history'}</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <EnvironmentSensorCards measurement={environment.view.measurement} vi={isVI} compact />
                  </div>
                  <p className="text-xs text-slate-500">
                    {isVI ? 'Kết quả bước READ_ENVIRONMENT của các lần chạy Workflow trước — dữ liệu lịch sử, không phải số đo trực tiếp.'
                      : 'READ_ENVIRONMENT step results from past Workflow runs — history, not the live reading.'}
                  </p>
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
                      onClick={() => onNavigateTab?.('mission_list')}
                      disabled={!onNavigateTab}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center space-x-1"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>{lang === 'vi' ? 'Chọn Workflow' : 'Choose Workflow'}</span>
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
