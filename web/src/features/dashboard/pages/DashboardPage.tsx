import { RobotCameraFeed } from '../../camera/components/RobotCameraFeed';
import {
  EnvironmentAlertSummary,
  LiveEnvironmentCards,
} from '../components/EnvironmentSensors';
import {
  DashboardIncidentsFeed,
  isIncidentUnread,
} from '../components/DashboardIncidentsFeed';
import { useLiveEnvironment } from '../useLiveEnvironment';
import { ENVIRONMENT_ALERT_METRICS, isEnvironmentAlertType } from '../liveEnvironment';
import React, { useState, useEffect } from 'react';
import { 
  RotateCcw, 
  AlertOctagon, 
  Radar, 
  CalendarClock, 
  ChevronRight, 
  Gamepad2, 
  Bell, 
  ArrowRight, 
  Bot,
  Navigation,
  Video,
  Mic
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
  DEFAULT_DASHBOARD_INCIDENTS
} from '../data/dashboardData';

const SHOW_DASHBOARD_QUICK_ACTIONS = false;

interface DashboardViewProps {
  lang: Language;
  selectedHouse?: HouseDetail | null;
  telemetry: RobotTelemetry;
  setTelemetry: React.Dispatch<React.SetStateAction<RobotTelemetry>>;
  onOpenIncident: (incident: SecurityIncident) => void;
  onInspectIncident?: (incident: SecurityIncident) => void;
  onMarkIncidentRead?: (id: string) => void | Promise<void>;
  incidents?: SecurityIncident[];
  incidentsLoading?: boolean;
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
  onInspectIncident,
  onMarkIncidentRead,
  incidents = [],
  incidentsLoading = false,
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
  const displayIncidents: SecurityIncident[] = incidents;

  // Local UI View State
  const [activePreset, setActivePreset] = useState<string>('living_room');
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
          const level = primaryStatus.batteryLevel;
          const batteryPct = primaryStatus.online && typeof level === 'number' && Number.isFinite(level)
            ? Math.max(0, Math.min(100, Math.round(level))) : null;
          const poseStr = primaryStatus.pose && typeof primaryStatus.pose.x === 'number' && typeof primaryStatus.pose.y === 'number'
            ? `(${primaryStatus.pose.x.toFixed(2)}, ${primaryStatus.pose.y.toFixed(2)})`
            : undefined;
          setTelemetry((prev) => ({
            ...prev,
            ros2Connected: Boolean(primaryStatus.online),
            cloudSync: true,
            battery: batteryPct,
            ...(poseStr ? { currentZone: isVI ? `Vị trí ${poseStr}` : `Pose ${poseStr}` } : {}),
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
  // Continuous MQTT telemetry (live, independent of any Mission)
  const liveEnvironment = useLiveEnvironment(houseId, sensorRobotId);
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

      {/* 0. Quick Actions Bar (temporarily hidden behind SHOW_DASHBOARD_QUICK_ACTIONS) */}
      {SHOW_DASHBOARD_QUICK_ACTIONS && onNavigateTab && (
        <section
          aria-label={isVI ? 'Thao tác nhanh' : 'Quick actions'}
          data-testid="dashboard-quick-actions"
          className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between mb-2.5 px-1">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              {isVI ? 'Thao tác nhanh' : 'Quick Actions'}
            </h2>
            <span className="text-[11px] font-medium text-slate-400">
              {isVI ? 'Truy cập 1 chạm tới các tính năng chính' : '1-click shortcuts to core features'}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                tab: 'navigation',
                label: isVI ? 'Điều hướng bản đồ' : 'Map Navigation',
                desc: isVI ? 'Chọn điểm cho robot đi tới' : 'Pick a goal for the robot',
                icon: Navigation,
                iconBox: 'bg-sky-50 text-sky-600 border-sky-100 group-hover:bg-sky-600 group-hover:text-white',
              },
              {
                tab: 'camera',
                label: isVI ? 'Camera & Điều khiển' : 'Live Camera & Drive',
                desc: isVI ? 'Xem trực tiếp & lái từ xa' : 'Live stream & manual drive',
                icon: Video,
                iconBox: 'bg-emerald-50 text-emerald-600 border-emerald-100 group-hover:bg-emerald-600 group-hover:text-white',
              },
              {
                tab: 'robot_commands',
                label: isVI ? 'Ra lệnh giọng nói' : 'Voice Commands',
                desc: isVI ? 'Gửi lệnh nhanh cho robot' : 'Send quick voice commands',
                icon: Mic,
                iconBox: 'bg-indigo-50 text-indigo-600 border-indigo-100 group-hover:bg-indigo-600 group-hover:text-white',
              },
              {
                tab: 'mission_schedules',
                label: isVI ? 'Lịch tuần tra' : 'Patrol Schedules',
                desc: isVI ? 'Xem & chỉnh lịch chạy tự động' : 'View & manage patrol runs',
                icon: CalendarClock,
                iconBox: 'bg-amber-50 text-amber-600 border-amber-100 group-hover:bg-amber-600 group-hover:text-white',
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.tab}
                  type="button"
                  onClick={() => onNavigateTab(action.tab)}
                  className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-white hover:border-slate-300 hover:shadow-xs p-2.5 text-left transition-all cursor-pointer"
                >
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${action.iconBox}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 truncate flex items-center justify-between gap-1">
                      <span className="truncate">{action.label}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition shrink-0" />
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {action.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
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
                <span>{liveRobotStatus.online
                  ? t('common:onlineStatus')
                  : isVI
                    ? (() => {
                        const raw = (liveRobotStatus.status || 'offline').toLowerCase();
                        if (raw === 'offline' || raw === 'disconnected') return 'Ngoại tuyến';
                        const translated = translateStatus(raw);
                        return translated && translated !== raw ? translated : 'Ngoại tuyến';
                      })()
                    : (liveRobotStatus.status || 'OFFLINE')}</span>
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
              {liveRobotStatus?.online && liveRobotStatus.batteryLevel != null
                && Number.isFinite(Number(liveRobotStatus.batteryLevel)) && (
                <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                  {Math.max(0, Math.min(100, Math.round(Number(liveRobotStatus.batteryLevel))))}%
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
              {telemetry.currentZone
                ? (isVI ? telemetry.currentZone.replace(/^Pose\b/, 'Vị trí') : telemetry.currentZone.replace(/^Vị trí\b/, 'Pose'))
                : (isVI ? 'Trạm sạc' : 'Docking')}
            </span>
          </div>
        </div>

        <LiveEnvironmentCards view={liveEnvironment.view} vi={isVI} />
      </div>
      <EnvironmentAlertSummary alerts={environmentAlerts} vi={isVI} />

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
              <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                {lang === 'vi' ? 'Trực tiếp' : 'MJPEG'}
              </span>
            </div>
          </div>

          <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-950">
            <RobotCameraFeed
              houseId={selectedHouse?.house.houseId ?? null}
              robotId={houseRobotView?.robotId ?? liveRobotStatus?.robotId ?? undefined}
              imgClassName="h-full w-full object-contain"
            />
          </div>
          <div className="space-y-2 pt-2">
            <p className="text-xs text-slate-600">{lang === 'vi' ? 'Điều khiển trực tiếp và tự về trạm sạc hiện chưa khả dụng tại đây. Bạn có thể chọn kịch bản tuần tra trong Điều phối nhiệm vụ để yêu cầu robot thực hiện.' : 'Direct control and docking are unavailable. Select a Workflow in Mission coordination to execute robot actions.'}</p>
            <button type="button" disabled={!onNavigateTab} onClick={() => onNavigateTab?.('mission_list')} className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{lang === 'vi' ? 'Mở điều phối nhiệm vụ' : 'Open Mission coordination'}</button>
          </div>
        </div>

        {/* Right 1 Col: Latest 5 Security Incidents Widget */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            {/* Single-purpose Header: 5 Latest Incidents + View All */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0">
                  <Bell className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  {isVI ? 'Sự cố gần đây' : 'Recent Incidents'}
                </h2>
                {incidentsLoading && displayIncidents.length === 0 ? (
                  <span className="inline-block h-4 w-6 rounded-full animate-shimmer" aria-hidden="true" />
                ) : (
                  <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded-full text-[10px] font-bold font-mono">
                    {displayIncidents.filter(isIncidentUnread).length || displayIncidents.length}
                  </span>
                )}
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('incidents')}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center cursor-pointer"
                >
                  <span>{t('common:viewAll')}</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}
            </div>

            <DashboardIncidentsFeed
              incidents={displayIncidents}
              loading={incidentsLoading}
              vi={isVI}
              maxItems={5}
              onInspectIncident={(inc) => (onInspectIncident ? onInspectIncident(inc) : onOpenIncident(inc))}
              onMarkRead={onMarkIncidentRead}
            />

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
