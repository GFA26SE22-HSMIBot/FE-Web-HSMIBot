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
  X
} from 'lucide-react';
import { HouseDetail } from '../../../services/houseApi';
import { mappingApi, MapView, MapDependencies } from '../../../services/mappingApi';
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

  const [map, setMap] = useState<MapView | null>(null);
  const [mapImageBlobUrl, setMapImageBlobUrl] = useState<string | null>(null);
  const [dependencies, setDependencies] = useState<MapDependencies | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form states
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

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // Load Map & Dependencies - only triggered when houseId changes
  const loadData = useCallback(async () => {
    if (!houseId) {
      setMap(null);
      setMapImageBlobUrl(null);
      setDependencies(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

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
      // 404: House has no map yet
      setMap(null);
      setMapImageBlobUrl(null);
      setDependencies(null);
    } finally {
      setIsLoading(false);
    }
  }, [houseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Rename Map
  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!map || !isOwner || !editName.trim() || editName.trim() === map.mapName) return;

    setIsSavingName(true);
    try {
      const updated = await mappingApi.renameMap(map.mapId, editName.trim());
      setMap(updated);
      setEditName(updated.mapName);
      showToast(isVI ? '✨ Đã đổi tên bản đồ thành công!' : '✨ Map renamed successfully!');
    } catch (err: any) {
      showToast(isVI ? `❌ Lỗi: ${err.message || 'Không thể đổi tên bản đồ'}` : `❌ Error: ${err.message}`);
    } finally {
      setIsSavingName(false);
    }
  };

  // Export Robot Configuration
  const handleExportConfig = async () => {
    if (!map) return;
    try {
      const config = await mappingApi.exportConfiguration(map.mapId);
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(config, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `${map.robotMapKey || 'robot_map'}_config.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast(isVI ? '📥 Đã xuất cấu hình bản đồ robot thành công!' : '📥 Exported robot config successfully!');
    } catch (err: any) {
      showToast(isVI ? `❌ Không thể xuất cấu hình: ${err.message}` : `❌ Export failed: ${err.message}`);
    }
  };

  // Deactivate Map
  const handleDeactivate = async () => {
    if (!map || !isOwner) return;
    setIsDeactivating(true);
    try {
      const updated = await mappingApi.deactivateMap(map.mapId, {
        status: 'INACTIVE',
        deactivateZones: true,
        detachInactiveRobots: detachRobots
      });
      setMap(updated);
      setConfirmDeactivate(false);
      await loadData();
      showToast(isVI ? '🔒 Đã vô hiệu hóa bản đồ thành công!' : '🔒 Map deactivated successfully!');
    } catch (err: any) {
      showToast(isVI ? `❌ Lỗi: ${err.message || 'Không thể vô hiệu hóa'}` : `❌ Error: ${err.message}`);
    } finally {
      setIsDeactivating(false);
    }
  };

  // Delete Map
  const handleDeleteMap = async () => {
    if (!map || !isOwner || deleteInputName !== map.mapName) return;
    setIsDeleting(true);
    try {
      await mappingApi.deleteMap(map.mapId);
      setMap(null);
      setConfirmDelete(false);
      setDeleteInputName('');
      showToast(isVI ? '🗑️ Đã xóa bản đồ thành công!' : '🗑️ Map deleted successfully!');
      await loadData();
    } catch (err: any) {
      showToast(isVI ? `❌ Không thể xóa bản đồ: ${err.message}` : `❌ Delete failed: ${err.message}`);
    } finally {
      setIsDeleting(false);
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
        {/* 1. Page Header & Actions Banner (Là một phần bình thường của trang, không làm header cố định để tránh che dropdown đổi nhà) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shadow-2xs shrink-0">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold text-slate-900">
                  {isVI ? 'Quản lý & Thông tin bản đồ' : 'Map Information & Management'}
                </h1>
                {map && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono tracking-wide ${
                      map.status === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-slate-100 text-slate-700 border border-slate-300'
                    }`}
                  >
                    {map.status}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {houseName ? `${houseName} • ` : ''}
                {isVI
                  ? 'Kiểm tra thông số, ràng buộc và điều khiển vòng đời bản đồ robot'
                  : 'Check specifications, dependencies and control robot map lifecycle'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={isLoading}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
              title={isVI ? 'Làm mới dữ liệu' : 'Refresh'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isVI ? 'Làm mới' : 'Refresh'}</span>
            </button>

            {map && (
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

            <button
              type="button"
              onClick={() => onNavigateTab && onNavigateTab('slam_studio')}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-xs"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isVI ? 'Mở Chỉnh Sửa Bản Đồ' : 'Open Map Studio'}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && !map && (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs flex flex-col items-center justify-center space-y-3">
            <div className="w-9 h-9 border-3 border-sky-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-slate-600">
              {isVI ? 'Đang tải thông tin bản đồ ngôi nhà...' : 'Loading house map data...'}
            </span>
          </div>
        )}

        {/* Error / No Map State */}
        {!isLoading && !map && (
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
                      className="text-[11px] text-sky-600 hover:text-sky-800 font-semibold flex items-center space-x-1"
                    >
                      <span>{isVI ? 'Ảnh gốc' : 'Original'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="mt-3 flex-1 min-h-[280px] bg-slate-900 rounded-xl overflow-hidden relative flex items-center justify-center border border-slate-800 shadow-inner group">
                  {mapImageBlobUrl ? (
                    <img
                      src={mapImageBlobUrl}
                      alt={map.mapName}
                      className="max-h-[340px] max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="text-center p-6 text-slate-400 space-y-2">
                      <MapIcon className="w-10 h-10 mx-auto text-slate-600 opacity-60" />
                      <p className="text-xs font-mono">{isVI ? 'Bản đồ đang nạp...' : 'Loading image...'}</p>
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 bg-slate-950/80 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300 space-y-0.5">
                    <div>
                      {isVI ? 'Kích thước:' : 'Size:'}{' '}
                      <span className="text-emerald-400 font-bold">
                        {(map.width * map.resolution).toFixed(2)}m × {(map.height * map.resolution).toFixed(2)}m
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {map.width} × {map.height} px • {(map.resolution * 100).toFixed(0)}cm/px
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Key Specifications (7 cols) */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                      {isVI ? 'Thông Số Kỹ Thuật ROS 2' : 'ROS 2 Specifications'}
                    </h3>
                    <span className="text-[11px] text-slate-400 font-mono">
                      ID: #{map.mapId}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] text-slate-500 font-medium">{isVI ? 'Tên bản đồ:' : 'Map Name:'}</div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">{map.mapName}</div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] text-slate-500 font-medium">{isVI ? 'Mã Robot (Key):' : 'Robot Map Key:'}</div>
                      <div className="text-sm font-mono font-bold text-sky-700 mt-0.5 truncate">{map.robotMapKey}</div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] text-slate-500 font-medium">{isVI ? 'Khung toạ độ (Frame):' : 'Frame ID:'}</div>
                      <div className="text-sm font-mono font-semibold text-slate-800 mt-0.5">{map.frameId || 'map'}</div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] text-slate-500 font-medium">{isVI ? 'Độ phân giải (Resolution):' : 'Resolution:'}</div>
                      <div className="text-sm font-mono font-bold text-emerald-700 mt-0.5">
                        {map.resolution} m/px ({Math.round(map.resolution * 100)} cm/pixel)
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] text-slate-500 font-medium">{isVI ? 'Kích thước điểm ảnh:' : 'Grid Pixels:'}</div>
                      <div className="text-sm font-mono font-semibold text-slate-800 mt-0.5">
                        {map.width} × {map.height} px
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[11px] text-slate-500 font-medium">{isVI ? 'Kích thước không gian thực:' : 'Real Dimensions:'}</div>
                      <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                        {(map.width * map.resolution).toFixed(2)}m × {(map.height * map.resolution).toFixed(2)}m
                      </div>
                    </div>
                  </div>

                  {/* Origin Coordinates */}
                  <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="text-[11px] text-slate-500 font-medium mb-1.5">
                      {isVI ? 'Toạ độ gốc hệ mét ROS 2 (Origin Pose):' : 'Origin Pose:'}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 font-mono text-slate-700">
                      <div>
                        X: <span className="font-bold text-slate-900">{map.originX.toFixed(3)} m</span>
                      </div>
                      <div>
                        Y: <span className="font-bold text-slate-900">{map.originY.toFixed(3)} m</span>
                      </div>
                      <div>
                        Yaw: <span className="font-bold text-slate-900">{map.originYaw.toFixed(3)} rad</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inline Rename Form */}
                <form onSubmit={handleSaveName} className="pt-3 border-t border-slate-100 flex items-center gap-2">
                  <div className="flex-1">
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      disabled={!isOwner || isSavingName}
                      placeholder={isVI ? 'Nhập tên mới cho bản đồ' : 'Enter new map name'}
                      maxLength={255}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                  {isOwner && (
                    <button
                      type="submit"
                      disabled={isSavingName || !editName.trim() || editName.trim() === map.mapName}
                      className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingName ? (isVI ? 'Đang lưu...' : 'Saving...') : (isVI ? 'Lưu tên' : 'Save')}</span>
                    </button>
                  )}
                </form>
              </div>
            </div>

            {/* Section 2: Data Linkage & Dependencies */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                    <FolderKanban className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono">
                      {isVI ? 'Dữ Liệu Đang Liên Kết Với Bản Đồ' : 'Linked Data & Dependencies'}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isVI
                        ? 'Các thực thể phụ thuộc cần được dọn dẹp hoặc gỡ liên kết trước khi có thể xóa bản đồ an toàn.'
                        : 'Dependent entities must be cleared before this map can be safely deleted.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 6 Stat Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-semibold">{isVI ? 'Khu vực (Zones)' : 'Zones'}</span>
                    <Compass className="w-4 h-4 text-sky-600" />
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900">
                    {dependencies?.zoneCount ?? '—'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-semibold">{isVI ? 'Điểm đến (Waypoints)' : 'Endpoints'}</span>
                    <Target className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900">
                    {dependencies?.endpointCount ?? '—'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-semibold">{isVI ? 'Nhóm điểm' : 'Groups'}</span>
                    <FolderKanban className="w-4 h-4 text-purple-600" />
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900">
                    {dependencies?.groupCount ?? '—'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-semibold">{isVI ? 'Robot đang gán' : 'Robots'}</span>
                    <Bot className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900">
                    {dependencies?.robotCount ?? '—'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-semibold">{isVI ? 'Nhiệm vụ đang chạy' : 'Missions'}</span>
                    <Activity className="w-4 h-4 text-rose-600" />
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900">
                    {dependencies?.activeMissionCount ?? '—'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-semibold">{isVI ? 'Lịch sử tham chiếu' : 'History'}</span>
                    <History className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-slate-900">
                    {dependencies?.historyReferenceCount ?? '—'}
                  </div>
                </div>
              </div>

              {/* Reference Details if any */}
              {dependencies?.references && dependencies.references.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-semibold text-slate-600">
                    {isVI ? 'Một số tham chiếu cụ thể:' : 'Specific references:'}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {dependencies.references.map((ref, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700"
                      >
                        {ref.type} • {ref.name} ({ref.status})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Section 3: Lifecycle Management (Deactivate & Delete) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Card 1: Vô hiệu hóa bản đồ */}
              <div className="bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs space-y-4">
                <div className="flex items-start space-x-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldOff className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      {isVI ? 'Vô Hiệu Hóa Bản Đồ' : 'Deactivate Map'}
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {isVI
                        ? 'Chuyển trạng thái bản đồ sang INACTIVE. Bản đồ và các vùng bên trong sẽ ngừng tiếp nhận nhiệm vụ mới.'
                        : 'Set map status to INACTIVE. The map and its active zones will no longer accept new missions.'}
                    </p>
                  </div>
                </div>

                {dependencies?.robotCount ? (
                  <label className="flex items-start space-x-2 text-xs text-slate-700 cursor-pointer p-2.5 rounded-xl bg-amber-50/60 border border-amber-200">
                    <input
                      type="checkbox"
                      checked={detachRobots}
                      onChange={e => setDetachRobots(e.target.checked)}
                      className="mt-0.5 accent-amber-600"
                    />
                    <span>
                      {isVI
                        ? `Gỡ bản đồ khỏi ${dependencies.robotCount} robot đang gán (chỉ gỡ robot không có nhiệm vụ đang chạy)`
                        : `Detach map from ${dependencies.robotCount} assigned robots`}
                    </span>
                  </label>
                ) : null}

                {isOwner && map.status === 'ACTIVE' && (
                  <div>
                    {confirmDeactivate ? (
                      <div className="flex items-center space-x-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeactivate(false)}
                          className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          {isVI ? 'Hủy' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={handleDeactivate}
                          disabled={isDeactivating}
                          className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                        >
                          {isDeactivating ? (isVI ? 'Đang xử lý...' : 'Processing...') : (isVI ? 'Xác nhận vô hiệu hóa' : 'Confirm')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeactivate(true)}
                        className="w-full py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition cursor-pointer"
                      >
                        {isVI ? 'Vô hiệu hóa bản đồ này' : 'Deactivate this map'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Card 2: Xóa vĩnh viễn bản đồ */}
              <div className="bg-white rounded-2xl border border-rose-200/80 p-5 shadow-xs space-y-4">
                <div className="flex items-start space-x-3">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-rose-950 uppercase tracking-wide">
                      {isVI ? 'Xóa Vĩnh Viễn Bản Đồ' : 'Permanent Map Deletion'}
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {canDelete
                        ? isVI
                          ? 'Bản đồ không còn dữ liệu liên kết nào. Bạn có thể xóa vĩnh viễn an toàn khỏi hệ thống.'
                          : 'Map has no linked dependencies and can be safely deleted.'
                        : isVI
                        ? 'Chưa thể xóa: Hệ thống chỉ cho phép xóa khi toàn bộ Zone, Endpoint, Nhóm, Robot và Nhiệm vụ liên quan đã được dọn sạch.'
                        : 'Cannot delete: Clear all zones, endpoints, groups, and assigned robots first.'}
                    </p>
                  </div>
                </div>

                {isOwner && (
                  <div>
                    {confirmDelete ? (
                      <div className="space-y-3 pt-1">
                        <div>
                          <label className="block text-[11px] text-slate-600 font-medium mb-1">
                            {isVI ? (
                              <>
                                Nhập chính xác tên bản đồ <b>{map.mapName}</b> để xác nhận:
                              </>
                            ) : (
                              <>
                                Type <b>{map.mapName}</b> to confirm:
                              </>
                            )}
                          </label>
                          <input
                            type="text"
                            value={deleteInputName}
                            onChange={e => setDeleteInputName(e.target.value)}
                            placeholder={map.mapName}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-rose-300 bg-rose-50/30 text-rose-900 outline-none focus:ring-1 focus:ring-rose-500"
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDelete(false);
                              setDeleteInputName('');
                            }}
                            className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                          >
                            {isVI ? 'Hủy' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={handleDeleteMap}
                            disabled={isDeleting || !canDelete || deleteInputName !== map.mapName}
                            className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
                          >
                            {isDeleting ? (isVI ? 'Đang xóa...' : 'Deleting...') : (isVI ? 'Xác nhận xóa vĩnh viễn' : 'Delete Permanently')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        disabled={!canDelete}
                        className="w-full py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {canDelete
                            ? isVI
                              ? 'Xóa bản đồ này'
                              : 'Delete this map'
                            : isVI
                            ? 'Chưa thể xóa (còn dữ liệu liên kết)'
                            : 'Cannot delete (dependencies exist)'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
