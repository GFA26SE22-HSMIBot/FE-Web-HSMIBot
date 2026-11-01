import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings2,
  Map as MapIcon,
  Layers,
  Compass,
  Target,
  FolderKanban,
  Bot,
  Activity,
  History,
  Save,
  Download,
  ExternalLink,
  AlertTriangle,
  Trash2,
  RefreshCw,
  ArrowRight,
  ShieldOff,
  X,
  Plus,
  Radio,
  WifiOff,
  Battery,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Lock,
  Gauge
} from 'lucide-react';
import { HouseDetail } from '../../../services/houseApi';
import { mappingApi, MapView, MapDependencies } from '../../../services/mappingApi';
import { robotApi, RobotView, RobotStatus } from '../../../services/robotApi';
import { configurationSyncApi, ConfigurationStatus } from '../../../services/configurationSyncApi';
import { NavTabId } from '../../../layouts/MainLayout/Sidebar';

interface MapManagementPageProps {
  lang: 'vi' | 'en';
  selectedHouse: HouseDetail | null;
  houses?: HouseDetail[];
  onSelectHouse?: (house: HouseDetail) => void;
  telemetry?: any;
  onOpenNotifications?: () => void;
  pendingInvitationsCount?: number;
  onLanguageChange?: (lang: 'vi' | 'en') => void;
  onNavigateTab?: (tab: NavTabId) => void;
}

export const MapManagementPage: React.FC<MapManagementPageProps> = ({
  lang,
  selectedHouse,
  onNavigateTab
}) => {
  const isVI = lang === 'vi';

  // Extract house information safely whether selectedHouse is HouseDetail or HouseView
  const houseId = selectedHouse?.house?.houseId ?? (selectedHouse as any)?.houseId ?? (selectedHouse as any)?.id ?? null;
  const houseName = selectedHouse?.house?.houseName ?? (selectedHouse as any)?.houseName ?? '';
  const isOwner = selectedHouse?.membership?.role === 'OWNER' || (selectedHouse as any)?.userRole === 'OWNER';

  // Sub-tab state: 'maps' | 'robots'
  const [activeTab, setActiveTab] = useState<'maps' | 'robots'>('maps');

  // --- MAPS STATE ---
  const [map, setMap] = useState<MapView | null>(null);
  const [mapImageBlobUrl, setMapImageBlobUrl] = useState<string | null>(null);
  const [dependencies, setDependencies] = useState<MapDependencies | null>(null);
  const [isLoadingMap, setIsLoadingMap] = useState<boolean>(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form states for Map
  const [editName, setEditName] = useState<string>('');
  const [isSavingName, setIsSavingName] = useState<boolean>(false);

  // Deactivate state
  const [confirmDeactivate, setConfirmDeactivate] = useState<boolean>(false);
  const [detachRobots, setDetachRobots] = useState<boolean>(true);
  const [isDeactivating, setIsDeactivating] = useState<boolean>(false);

  // Delete state
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [deleteInputName, setDeleteInputName] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // --- ROBOTS STATE ---
  const [robots, setRobots] = useState<RobotView[]>([]);
  const [robotStatuses, setRobotStatuses] = useState<Record<number, RobotStatus>>({});
  const [syncStatuses, setSyncStatuses] = useState<Record<number, ConfigurationStatus>>({});
  const [isLoadingRobots, setIsLoadingRobots] = useState<boolean>(false);
  const [isSyncingRobotId, setIsSyncingRobotId] = useState<number | null>(null);

  // Register Robot Modal State
  const [showRegisterModal, setShowRegisterModal] = useState<boolean>(false);
  const [newRobotName, setNewRobotName] = useState<string>('');
  const [newRobotSerial, setNewRobotSerial] = useState<string>('');
  const [newRobotModel, setNewRobotModel] = useState<string>('HSMIBot-ROS2');
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // --- 1. LOAD MAP DATA ---
  const loadMapData = useCallback(async () => {
    if (!houseId) {
      setMap(null);
      setMapImageBlobUrl(null);
      setDependencies(null);
      setIsLoadingMap(false);
      return;
    }

    setIsLoadingMap(true);

    try {
      const mapData = await mappingApi.getMap(houseId);
      setMap(mapData);
      setEditName(mapData.mapName);

      // Load Image
      if (mapData && mapData.mapId) {
        try {
          const blobUrl = await mappingApi.getMapImageBlobUrl(mapData.mapId);
          setMapImageBlobUrl(blobUrl);
        } catch {
          setMapImageBlobUrl(null);
        }

        // Load Dependencies
        try {
          const deps = await mappingApi.getMapDependencies(mapData.mapId);
          setDependencies(deps);
        } catch {
          setDependencies(null);
        }
      }
    } catch {
      setMap(null);
      setMapImageBlobUrl(null);
      setDependencies(null);
    } finally {
      setIsLoadingMap(false);
    }
  }, [houseId]);

  // --- 2. LOAD ROBOTS DATA ---
  const loadRobotsData = useCallback(async () => {
    if (!houseId) {
      setRobots([]);
      setRobotStatuses({});
      setSyncStatuses({});
      return;
    }

    setIsLoadingRobots(true);
    try {
      const [list, statuses] = await Promise.all([
        robotApi.listHouseRobots(houseId).catch(() => [] as RobotView[]),
        robotApi.listHouseRobotStatus(houseId).catch(() => [] as RobotStatus[]),
      ]);

      setRobots(list);

      const statusMap: Record<number, RobotStatus> = {};
      statuses.forEach(s => {
        statusMap[s.robotId] = s;
      });
      setRobotStatuses(statusMap);

      // Fetch Configuration Sync Status for each robot
      const syncMap: Record<number, ConfigurationStatus> = {};
      await Promise.all(
        list.map(async r => {
          try {
            const controller = new AbortController();
            const syncStatus = await configurationSyncApi.status(houseId, r.robotId, controller.signal);
            syncMap[r.robotId] = syncStatus;
          } catch {
            // ignore
          }
        })
      );
      setSyncStatuses(syncMap);
    } catch (err: any) {
      console.warn('Load robots error:', err);
    } finally {
      setIsLoadingRobots(false);
    }
  }, [houseId]);

  useEffect(() => {
    void loadMapData();
    void loadRobotsData();
  }, [loadMapData, loadRobotsData]);

  // --- ACTION: SAVE MAP NAME ---
  const handleSaveName = async () => {
    if (!map || !editName.trim()) return;
    if (editName.trim() === map.mapName) return;

    setIsSavingName(true);
    try {
      const updated = await mappingApi.renameMap(map.mapId, editName.trim());
      setMap(updated);
      showToast(isVI ? 'Đã đổi tên bản đồ thành công!' : 'Map renamed successfully!');
    } catch (err: any) {
      showToast(isVI ? `Lỗi đổi tên: ${err.message}` : `Rename failed: ${err.message}`);
    } finally {
      setIsSavingName(false);
    }
  };

  // --- ACTION: EXPORT CONFIG ---
  const handleExportConfig = async () => {
    if (!map) return;
    try {
      const blob = await mappingApi.exportConfiguration(map.mapId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hsmibot-map-${map.mapId}-config.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(isVI ? 'Đã xuất gói cấu hình robot (.zip)!' : 'Exported robot config package (.zip)!');
    } catch (err: any) {
      showToast(isVI ? `Xuất cấu hình thất bại: ${err.message}` : `Export failed: ${err.message}`);
    }
  };

  // --- ACTION: DEACTIVATE MAP ---
  const handleDeactivate = async () => {
    if (!map) return;
    setIsDeactivating(true);
    try {
      const updated = await mappingApi.deactivateMap(map.mapId, {
        status: 'INACTIVE',
        detachInactiveRobots: detachRobots,
        deactivateZones: true
      });
      setMap(updated);
      setConfirmDeactivate(false);
      showToast(isVI ? 'Đã vô hiệu hóa bản đồ.' : 'Map deactivated.');
      await loadMapData();
    } catch (err: any) {
      showToast(isVI ? `Lỗi vô hiệu hóa: ${err.message}` : `Deactivation failed: ${err.message}`);
    } finally {
      setIsDeactivating(false);
    }
  };

  // --- ACTION: DELETE MAP ---
  const handleDelete = async () => {
    if (!map || deleteInputName.trim() !== map.mapName) return;
    setIsDeleting(true);
    try {
      await mappingApi.deleteMap(map.mapId);
      setMap(null);
      setConfirmDelete(false);
      setDeleteInputName('');
      showToast(isVI ? 'Đã xóa bản đồ thành công!' : 'Map deleted successfully!');
      await loadMapData();
    } catch (err: any) {
      showToast(isVI ? `Không thể xóa bản đồ: ${err.message}` : `Delete failed: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // --- ACTION: REGISTER ROBOT (OWNER) ---
  const handleRegisterRobot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!houseId) return;
    if (!newRobotName.trim() || !newRobotSerial.trim()) {
      setRegisterError(isVI ? 'Vui lòng nhập tên robot và số serial.' : 'Please enter robot name and serial number.');
      return;
    }

    setIsRegistering(true);
    setRegisterError(null);

    try {
      const created = await robotApi.createHouseRobot(houseId, {
        robotName: newRobotName.trim(),
        serialNumber: newRobotSerial.trim(),
        model: newRobotModel.trim() || undefined
      });

      showToast(isVI ? `Đã đăng ký robot "${created.robotName}" (ID #${created.robotId}) vào nhà thành công!` : `Robot "${created.robotName}" (#${created.robotId}) registered!`);
      setShowRegisterModal(false);
      setNewRobotName('');
      setNewRobotSerial('');
      setNewRobotModel('HSMIBot-ROS2');
      await loadRobotsData();
    } catch (err: any) {
      setRegisterError(err.message || (isVI ? 'Đăng ký robot thất bại.' : 'Robot registration failed.'));
    } finally {
      setIsRegistering(false);
    }
  };

  // --- ACTION: SYNC NOW ON ROBOT ---
  const handleSyncRobot = async (robotId: number) => {
    if (!houseId) return;
    setIsSyncingRobotId(robotId);
    try {
      const controller = new AbortController();
      const updated = await configurationSyncApi.sync(houseId, robotId, controller.signal);
      setSyncStatuses(prev => ({ ...prev, [robotId]: updated }));
      showToast(isVI ? `Đã gửi yêu cầu đồng bộ cấu hình tới Robot #${robotId}!` : `Configuration sync requested for Robot #${robotId}!`);
      await loadRobotsData();
    } catch (err: any) {
      showToast(isVI ? `Lỗi đồng bộ: ${err.message}` : `Sync error: ${err.message}`);
    } finally {
      setIsSyncingRobotId(null);
    }
  };

  const canDelete =
    dependencies &&
    dependencies.zoneCount === 0 &&
    dependencies.endpointCount === 0 &&
    dependencies.groupCount === 0 &&
    dependencies.robotCount === 0 &&
    dependencies.activeMissionCount === 0 &&
    dependencies.historyReferenceCount === 0;

  return (
    <div className="flex-1 min-h-screen bg-[#F8FAFC] pb-16">
      {/* Toast Alert */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm bg-white/95 border border-sky-500 text-slate-900 text-xs font-bold px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200 pointer-events-auto">
          <span className="flex-1 leading-snug">{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* 1. Page Header & Actions Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shadow-2xs shrink-0">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold text-slate-900">
                  {isVI ? 'Quản lý & Thông tin ngôi nhà' : 'House Information & Management'}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                  {isOwner ? (isVI ? 'Chủ nhà (OWNER)' : 'OWNER') : (isVI ? 'Thành viên (MEMBER)' : 'MEMBER')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {houseName ? `${houseName} • ` : ''}
                {isVI
                  ? 'Quản lý toàn diện bản đồ không gian và hệ thống robot phục vụ trong ngôi nhà'
                  : 'Comprehensive management of spatial maps and autonomous robot fleet in the house'}
              </p>
            </div>
          </div>

          {/* Action Buttons Header */}
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'maps') void loadMapData();
                else void loadRobotsData();
              }}
              disabled={isLoadingMap || isLoadingRobots}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
              title={isVI ? 'Làm mới dữ liệu' : 'Refresh'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${(isLoadingMap || isLoadingRobots) ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isVI ? 'Làm mới' : 'Refresh'}</span>
            </button>

            {activeTab === 'maps' && map && (
              <button
                type="button"
                onClick={handleExportConfig}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs"
                title={isVI ? 'Xuất tệp cấu hình robot' : 'Export configuration'}
              >
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>{isVI ? 'Xuất Cấu Hình' : 'Export Config'}</span>
              </button>
            )}

            {activeTab === 'maps' && (
              <button
                type="button"
                onClick={() => onNavigateTab && onNavigateTab('slam_studio')}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-xs"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isVI ? 'Mở Chỉnh Sửa Bản Đồ' : 'Open Map Studio'}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-80" />
              </button>
            )}

            {activeTab === 'robots' && isOwner && (
              <button
                type="button"
                onClick={() => {
                  setRegisterError(null);
                  setShowRegisterModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{isVI ? 'Đăng Ký Robot Mới' : 'Register Robot'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. Sub-Tabs Switcher: Tab 1: Bản đồ | Tab 2: Robot */}
        <div className="flex items-center space-x-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('maps')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 transition cursor-pointer ${
              activeTab === 'maps'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <MapIcon className="w-4 h-4" />
            <span>{isVI ? 'Quản Lý Bản Đồ' : 'Map Management'}</span>
            {map && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-mono ${activeTab === 'maps' ? 'bg-sky-800/80 text-sky-100' : 'bg-slate-100 text-slate-600'}`}>
                {map.status}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('robots')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 transition cursor-pointer ${
              activeTab === 'robots'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span>{isVI ? 'Quản Lý Robot' : 'Robot Fleet Management'}</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'robots' ? 'bg-sky-800 text-sky-100' : 'bg-slate-200 text-slate-700'}`}>
              {robots.length}
            </span>
          </button>
        </div>

        {/* ============================================================== */}
        {/* TAB 1: QUẢN LÝ BẢN ĐỒ                                          */}
        {/* ============================================================== */}
        {activeTab === 'maps' && (
          <>
            {/* Loading State */}
            {isLoadingMap && !map && (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs flex flex-col items-center justify-center space-y-3">
                <div className="w-9 h-9 border-3 border-sky-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold text-slate-600">
                  {isVI ? 'Đang tải thông tin bản đồ ngôi nhà...' : 'Loading house map data...'}
                </span>
              </div>
            )}

            {/* Error / No Map State */}
            {!isLoadingMap && !map && (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center shadow-xs space-y-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <MapIcon className="w-8 h-8" />
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-800">
                    {isVI ? 'Ngôi nhà chưa có Bản đồ' : 'House has no map yet'}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {isVI
                      ? 'Hãy mở giao diện Cấu hình bản đồ để tải lên tệp YAML/PGM từ SLAM robot hoặc tạo phân vùng cho ngôi nhà.'
                      : 'Open Map Studio to import a YAML/PGM map file from robot SLAM or configure zones.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab && onNavigateTab('slam_studio')}
                  className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>{isVI ? 'Tới trang Cấu hình bản đồ' : 'Go to Map Studio'}</span>
                </button>
              </div>
            )}

            {/* Map Found: Show Full Dashboard */}
            {map && (
              <>
                {/* Top Grid: Preview & Specifications */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Column: Map Image Preview (5 cols) */}
                  <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div className="flex items-center space-x-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                          {isVI ? 'Hình Ảnh Bản Đồ Robot' : 'Robot Map Preview'}
                        </h3>
                      </div>
                      {mapImageBlobUrl && (
                        <a
                          href={mapImageBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold text-sky-600 hover:underline flex items-center space-x-1"
                        >
                          <span>{isVI ? 'Xem kích thước gốc' : 'Full size'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex-1 mt-4 min-h-[300px] max-h-[420px] rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center overflow-hidden relative group">
                      {mapImageBlobUrl ? (
                        <img
                          src={mapImageBlobUrl}
                          alt="House Map"
                          className="w-full h-full object-contain p-2"
                        />
                      ) : (
                        <div className="text-center p-6 space-y-2">
                          <MapIcon className="w-10 h-10 text-slate-300 mx-auto" />
                          <p className="text-xs text-slate-400">
                            {isVI ? 'Không tải được ảnh xem trước bản đồ' : 'Preview image unavailable'}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                      <span>Bundle: {map.robotMapKey || 'map_classroom_2'}</span>
                      <span>Frame: {map.frameId || 'map'}</span>
                    </div>
                  </div>

                  {/* Right Column: Metadata Specifications (7 cols) */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                        <div>
                          <h2 className="text-sm font-bold text-slate-900">
                            {isVI ? 'Thông số kỹ thuật Nav2 & SLAM' : 'Nav2 & SLAM Specifications'}
                          </h2>
                          <p className="text-xs text-slate-500">
                            {isVI ? 'Dữ liệu trích xuất từ tệp cấu hình YAML của robot' : 'Extracted from robot YAML config'}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                          ID: #{map.mapId}
                        </span>
                      </div>

                      {/* Rename Inline Form */}
                      <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                        <label className="block text-xs font-bold text-slate-700">
                          {isVI ? 'Tên bản đồ hiển thị' : 'Map display name'}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder={isVI ? 'Nhập tên bản đồ...' : 'Enter map name...'}
                            className="flex-1 px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs text-slate-900 font-medium focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                          />
                          <button
                            type="button"
                            onClick={handleSaveName}
                            disabled={isSavingName || !editName.trim() || editName.trim() === map.mapName}
                            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-40 shadow-xs"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{isSavingName ? (isVI ? 'Đang lưu...' : 'Saving...') : (isVI ? 'Lưu tên' : 'Save')}</span>
                          </button>
                        </div>
                      </div>

                      {/* Specs Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 mt-4">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                            <Compass className="w-3.5 h-3.5 text-sky-600" />
                            <span className="text-[11px] font-semibold">{isVI ? 'Độ phân giải' : 'Resolution'}</span>
                          </div>
                          <span className="text-sm font-bold font-mono text-slate-800">
                            {map.resolution} <span className="text-xs font-normal text-slate-500">m/cell</span>
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                            <Layers className="w-3.5 h-3.5 text-sky-600" />
                            <span className="text-[11px] font-semibold">{isVI ? 'Kích thước lưới' : 'Grid Dimensions'}</span>
                          </div>
                          <span className="text-sm font-bold font-mono text-slate-800">
                            {map.width} × {map.height} <span className="text-xs font-normal text-slate-500">px</span>
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                            <Target className="w-3.5 h-3.5 text-sky-600" />
                            <span className="text-[11px] font-semibold">{isVI ? 'Gốc tọa độ X, Y' : 'Origin (X, Y)'}</span>
                          </div>
                          <span className="text-sm font-bold font-mono text-slate-800">
                            ({map.originX}, {map.originY}) <span className="text-xs font-normal text-slate-500">m</span>
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                            <Compass className="w-3.5 h-3.5 text-sky-600" />
                            <span className="text-[11px] font-semibold">{isVI ? 'Góc quay Yaw' : 'Origin Yaw'}</span>
                          </div>
                          <span className="text-sm font-bold font-mono text-slate-800">
                            {map.originYaw}°
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                            <FolderKanban className="w-3.5 h-3.5 text-sky-600" />
                            <span className="text-[11px] font-semibold">{isVI ? 'Số phân vùng' : 'Zone Count'}</span>
                          </div>
                          <span className="text-sm font-bold font-mono text-slate-800">
                            {dependencies ? dependencies.zoneCount : '—'}
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                            <Target className="w-3.5 h-3.5 text-sky-600" />
                            <span className="text-[11px] font-semibold">{isVI ? 'Điểm đích & sạc' : 'Endpoints'}</span>
                          </div>
                          <span className="text-sm font-bold font-mono text-slate-800">
                            {dependencies ? dependencies.endpointCount : '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        {isVI ? 'Cập nhật phân vùng & điểm tuần tra:' : 'Edit zones & patrol points:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab && onNavigateTab('slam_studio')}
                        className="px-4 py-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>{isVI ? 'Tới trang Cấu hình bản đồ' : 'Open Map Studio'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom Section: Dependencies & Danger Zone */}
                {dependencies && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
                    <div className="border-b border-slate-100 pb-4">
                      <h2 className="text-sm font-bold text-slate-900">
                        {isVI ? 'Ràng buộc & Phụ thuộc của Bản đồ' : 'Map Dependencies & References'}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {isVI
                          ? 'Các thực thể đang sử dụng bản đồ này trong cơ sở dữ liệu'
                          : 'Live entities currently associated with this map'}
                      </p>
                    </div>

                    {/* Dependencies Counters */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                        <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Robot đang gán' : 'Robots'}</span>
                        <span className="text-base font-bold font-mono text-slate-800">{dependencies.robotCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                        <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Nhiệm vụ đang chạy' : 'Missions'}</span>
                        <span className="text-base font-bold font-mono text-slate-800">{dependencies.activeMissionCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                        <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Vùng hoạt động' : 'Active Zones'}</span>
                        <span className="text-base font-bold font-mono text-slate-800">{dependencies.activeZoneCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                        <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Điểm hoạt động' : 'Active EPs'}</span>
                        <span className="text-base font-bold font-mono text-slate-800">{dependencies.activeEndpointCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                        <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Nhóm điểm' : 'Groups'}</span>
                        <span className="text-base font-bold font-mono text-slate-800">{dependencies.groupCount}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                        <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Lịch sử sự kiện' : 'Events Ref'}</span>
                        <span className="text-base font-bold font-mono text-slate-800">{dependencies.historyReferenceCount}</span>
                      </div>
                    </div>

                    {/* Danger Zone Actions (Only Owner) */}
                    {isOwner && (
                      <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-slate-800">
                            {isVI ? 'Điều khiển vòng đời bản đồ (Dành cho Chủ Nhà)' : 'Map Lifecycle Controls (Owner Only)'}
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {isVI
                              ? 'Vô hiệu hóa bản đồ khi cần bảo trì, hoặc xóa vĩnh viễn khi không còn thực thể phụ thuộc'
                              : 'Deactivate map for maintenance, or delete permanently when clean of dependencies'}
                          </p>
                        </div>

                        <div className="flex items-center space-x-3">
                          {map.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeactivate(true)}
                              className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs"
                            >
                              <ShieldOff className="w-3.5 h-3.5" />
                              <span>{isVI ? 'Vô Hiệu Hóa Bản Đồ' : 'Deactivate Map'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isVI ? 'Xóa Bản Đồ' : 'Delete Map'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 2: QUẢN LÝ ROBOT                                           */}
        {/* ============================================================== */}
        {activeTab === 'robots' && (
          <div className="space-y-6">
            {/* Summary Metrics Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs text-slate-500 font-medium">{isVI ? 'Tổng số Robot' : 'Total Robots'}</span>
                  <p className="text-lg font-bold text-slate-900">{robots.length} <span className="text-xs font-normal text-slate-400">thiết bị</span></p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <Radio className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs text-slate-500 font-medium">{isVI ? 'Đang trực tuyến' : 'Online Fleet'}</span>
                  <p className="text-lg font-bold text-emerald-700">
                    {robots.filter(r => robotStatuses[r.robotId]?.online).length} <span className="text-xs font-normal text-slate-400">online</span>
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs text-slate-500 font-medium">{isVI ? 'Giao thức kết nối' : 'Connection Protocol'}</span>
                  <p className="text-xs font-bold text-slate-800 font-mono mt-1">MQTT v2 • Tailscale SSL</p>
                </div>
              </div>
            </div>

            {/* Loading Robot Fleet */}
            {isLoadingRobots && robots.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs flex flex-col items-center justify-center space-y-3">
                <div className="w-8 h-8 border-3 border-sky-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold text-slate-600">
                  {isVI ? 'Đang tải danh sách robot của ngôi nhà...' : 'Loading house robots...'}
                </span>
              </div>
            )}

            {/* Empty Robot Fleet */}
            {!isLoadingRobots && robots.length === 0 && (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center shadow-xs space-y-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Bot className="w-8 h-8" />
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-800">
                    {isVI ? 'Ngôi nhà chưa có Robot nào được ghép nối' : 'No robots paired with this house'}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {isVI
                      ? 'Chủ nhà có thể đăng ký số serial robot vào nhà để điều khiển, xem camera, tọa độ SLAM và nhận dữ liệu telemetry qua MQTT.'
                      : 'The house owner can register the robot serial number to dispatch missions, view live camera, and stream telemetry.'}
                  </p>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterError(null);
                      setShowRegisterModal(true);
                    }}
                    className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isVI ? 'Đăng Ký Robot Đầu Tiên' : 'Register First Robot'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Robots Grid */}
            {robots.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {robots.map((robot) => {
                  const status = robotStatuses[robot.robotId];
                  const sync = syncStatuses[robot.robotId];
                  const isOnline = Boolean(status?.online);
                  const isSyncing = isSyncingRobotId === robot.robotId;

                  return (
                    <div
                      key={robot.robotId}
                      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4"
                    >
                      {/* Robot Card Header */}
                      <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center space-x-3">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center border ${
                            isOnline
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                              : 'bg-slate-100 border-slate-200 text-slate-500'
                          }`}>
                            <Bot className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <h3 className="text-sm font-bold text-slate-900">{robot.robotName}</h3>
                              <span className="font-mono text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                                #{robot.robotId}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 font-mono mt-0.5">
                              S/N: {robot.serialNumber} • Model: {robot.model || 'HSMIBot-ROS2'}
                            </p>
                          </div>
                        </div>

                        {/* Online/Offline Status Pill */}
                        <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center space-x-1.5 shadow-2xs border ${
                          isOnline
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-rose-50 border border-rose-200 text-rose-700'
                        }`}>
                          {isOnline ? (
                            <>
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                              </span>
                              <Radio className="w-3.5 h-3.5 text-emerald-600" />
                              <span>ROS2 Active</span>
                            </>
                          ) : (
                            <>
                              <span className="h-2 w-2 rounded-full bg-rose-500 inline-block"></span>
                              <WifiOff className="w-3.5 h-3.5 text-rose-500" />
                              <span>Offline</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Hardware & Telemetry Specs Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        {/* Battery Spec */}
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1 text-slate-500 text-[11px] mb-0.5">
                            <Battery className="w-3.5 h-3.5 text-sky-600" />
                            <span>{isVI ? 'Điện áp pin' : 'Battery'}</span>
                          </div>
                          <span className="font-bold text-slate-800 font-mono">
                            {status?.batteryVoltage != null ? `${status.batteryVoltage.toFixed(2)} V` : '—'}
                          </span>
                        </div>

                        {/* Map Spec */}
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1 text-slate-500 text-[11px] mb-0.5">
                            <MapIcon className="w-3.5 h-3.5 text-sky-600" />
                            <span>{isVI ? 'Bản đồ gán' : 'Assigned Map'}</span>
                          </div>
                          <span className="font-bold text-slate-800 font-mono">
                            {robot.currentMapId ? `Map #${robot.currentMapId}` : (isVI ? 'Chưa gán' : 'None')}
                          </span>
                        </div>

                        {/* Last Seen Spec */}
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="flex items-center space-x-1 text-slate-500 text-[11px] mb-0.5">
                            <Activity className="w-3.5 h-3.5 text-sky-600" />
                            <span>{isVI ? 'Nguồn tin' : 'Source'}</span>
                          </div>
                          <span className="font-bold text-slate-800 font-mono">
                            {status?.source || 'DATABASE'}
                          </span>
                        </div>
                      </div>

                      {/* Live Pose / SLAM Location */}
                      <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1 text-xs">
                        <div className="flex items-center justify-between text-slate-600 text-[11px] font-semibold">
                          <span className="flex items-center gap-1.5">
                            <Target className="w-3.5 h-3.5 text-sky-600" />
                            {isVI ? 'Tọa độ định vị SLAM (Pose)' : 'SLAM Pose Position'}
                          </span>
                          <span className="font-mono text-slate-400">Frame: {status?.pose?.frameId || 'map'}</span>
                        </div>
                        <p className="font-mono font-bold text-slate-800 text-[11px]">
                          {status?.pose && typeof status.pose.x === 'number' && typeof status.pose.y === 'number'
                            ? `X: ${status.pose.x.toFixed(2)}m · Y: ${status.pose.y.toFixed(2)}m · Yaw: ${(status.pose.yaw * 57.3).toFixed(1)}° (age: ${status.pose.ageMs}ms)`
                            : (isVI ? 'Chưa nhận được tọa độ SLAM từ robot' : 'No live pose packet received')}
                        </p>
                      </div>

                      {/* Configuration Sync Box */}
                      <div className="p-3.5 rounded-xl bg-sky-50/50 border border-sky-100 flex items-center justify-between gap-3 text-xs">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">{isVI ? 'Đồng bộ cấu hình:' : 'Config Sync:'}</span>
                            <span className="font-mono font-bold text-sky-700">
                              {sync ? sync.status : 'CHƯA ĐỒNG BỘ'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 font-mono">
                            Backend: v{sync?.desiredVersion ?? '—'} • Robot: {sync?.appliedVersion != null ? `v${sync.appliedVersion}` : (isVI ? 'Chưa áp dụng' : 'None')}
                          </p>
                        </div>

                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleSyncRobot(robot.robotId)}
                            disabled={isSyncing}
                            className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                            <span>{isSyncing ? (isVI ? 'Đang gửi…' : 'Syncing…') : 'Sync Now'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ============================================================== */}
      {/* MODAL: ĐĂNG KÝ ROBOT MỚI (OWNER ONLY)                          */}
      {/* ============================================================== */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => !isRegistering && setShowRegisterModal(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/50">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {isVI ? 'Đăng Ký Robot Mới Vào Nhà' : 'Register New Robot to House'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    POST /api/houses/{houseId}/robots
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                disabled={isRegistering}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterRobot} className="p-6 space-y-4">
              {registerError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{registerError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {isVI ? 'Tên Robot' : 'Robot Name'} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newRobotName}
                  onChange={(e) => setNewRobotName(e.target.value)}
                  placeholder={isVI ? 'VD: HSMIBot Tầng 1, Robot Phòng Khách' : 'E.g.: Living Room Sentry'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {isVI ? 'Số Serial phần cứng (Duy nhất)' : 'Hardware Serial Number'} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newRobotSerial}
                  onChange={(e) => setNewRobotSerial(e.target.value)}
                  placeholder={isVI ? 'VD: HSMI-PI5-0001, ROBOT-X1' : 'E.g.: HSMI-PI5-0001'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 focus:bg-white focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {isVI ? 'Mẫu Model (Tùy chọn)' : 'Model (Optional)'}
                </label>
                <input
                  type="text"
                  value={newRobotModel}
                  onChange={(e) => setNewRobotModel(e.target.value)}
                  placeholder="HSMIBot-ROS2"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div className="p-3 bg-blue-50/80 border border-blue-100 rounded-xl text-[11px] text-blue-700 leading-relaxed space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                  {isVI ? 'Ánh xạ với MQTT Backend:' : 'Backend MQTT Mapping:'}
                </p>
                <p>
                  {isVI
                    ? 'Sau khi đăng ký, hãy lấy số ID của robot này để cấu hình biến MQTT_ROBOT_DATABASE_ID ở file .env của Backend.'
                    : 'After registering, use the created robot ID as MQTT_ROBOT_DATABASE_ID in Backend .env.'}
                </p>
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  disabled={isRegistering}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  {isVI ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isRegistering ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{isVI ? 'Đang đăng ký…' : 'Registering…'}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>{isVI ? 'Xác Nhận Đăng Ký' : 'Confirm Registration'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: XÁC NHẬN VÔ HIỆU HÓA BẢN ĐỒ                             */}
      {/* ============================================================== */}
      {confirmDeactivate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => !isDeactivating && setConfirmDeactivate(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <ShieldOff className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-sm font-bold text-slate-900">
                {isVI ? 'Xác nhận Vô hiệu hóa Bản đồ?' : 'Deactivate Map?'}
              </h3>
              <p className="text-xs text-slate-500">
                {isVI
                  ? 'Bản đồ sẽ chuyển sang trạng thái INACTIVE. Robot không thể điều hướng trên bản đồ này cho đến khi được kích hoạt lại.'
                  : 'Map status will change to INACTIVE.'}
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={detachRobots}
                  onChange={(e) => setDetachRobots(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span className="font-semibold text-slate-700">
                  {isVI ? 'Gỡ gán các robot đang dùng bản đồ này' : 'Detach inactive robots'}
                </span>
              </label>
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeactivate(false)}
                disabled={isDeactivating}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                {isVI ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleDeactivate}
                disabled={isDeactivating}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isDeactivating ? (isVI ? 'Đang xử lý...' : 'Processing...') : (isVI ? 'Xác nhận vô hiệu hóa' : 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: XÁC NHẬN XÓA BẢN ĐỒ                                     */}
      {/* ============================================================== */}
      {confirmDelete && map && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => !isDeleting && setConfirmDelete(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-sm font-bold text-slate-900">
                {isVI ? 'Xóa Vĩnh Viễn Bản Đồ Này?' : 'Permanently Delete Map?'}
              </h3>
              <p className="text-xs text-slate-500">
                {isVI
                  ? 'Hành động này không thể hoàn tác. Bản đồ và các tệp quét SLAM liên quan sẽ bị xóa khỏi cơ sở dữ liệu và lưu trữ.'
                  : 'This action cannot be undone. All map files will be removed.'}
              </p>
            </div>

            {!canDelete ? (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
                <div className="flex items-center space-x-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>{isVI ? 'Bản đồ vẫn còn ràng buộc!' : 'Map has active dependencies!'}</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  {isVI
                    ? 'Bạn cần xóa hết Phân vùng (Zones), Điểm đến (Endpoints), Nhóm điểm, và gỡ gán Robot trước khi xóa bản đồ này.'
                    : 'Clear all zones, endpoints, and detached robots before deleting.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  {isVI
                    ? `Nhập chính xác "${map.mapName}" để xác nhận xóa:`
                    : `Type "${map.mapName}" to confirm deletion:`}
                </label>
                <input
                  type="text"
                  value={deleteInputName}
                  onChange={(e) => setDeleteInputName(e.target.value)}
                  placeholder={map.mapName}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                />
              </div>
            )}

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                {isVI ? 'Đóng' : 'Close'}
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting || deleteInputName.trim() !== map.mapName}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-40"
                >
                  {isDeleting ? (isVI ? 'Đang xóa...' : 'Deleting...') : (isVI ? 'Xóa Vĩnh Viễn' : 'Delete Map')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
