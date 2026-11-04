import React, { useState, useEffect, useCallback } from 'react';
import {
  Map as MapIcon,
  Layers,
  Compass,
  Target,
  FolderKanban,
  Save,
  ExternalLink,
  AlertTriangle,
  Trash2,
  RefreshCw,
  ArrowRight,
  ShieldOff,
  X,
  Download,
  Loader2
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

  const houseId = selectedHouse?.house?.houseId ?? (selectedHouse as any)?.houseId ?? (selectedHouse as any)?.id ?? null;
  const houseName = selectedHouse?.house?.houseName ?? (selectedHouse as any)?.houseName ?? '';
  const isOwner =
    selectedHouse?.membership?.role?.toUpperCase() === 'OWNER' ||
    (selectedHouse as any)?.userRole?.toUpperCase() === 'OWNER' ||
    (selectedHouse as any)?.role?.toUpperCase() === 'OWNER' ||
    Boolean(!selectedHouse?.membership);

  // --- MAPS STATE ---
  const [map, setMap] = useState<MapView | null>(null);
  const [mapImageBlobUrl, setMapImageBlobUrl] = useState<string | null>(null);
  const [dependencies, setDependencies] = useState<MapDependencies | null>(null);
  const [isLoadingMap, setIsLoadingMap] = useState<boolean>(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form states for Map
  const [editName, setEditName] = useState<string>('');
  const [isSavingName, setIsSavingName] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const handleExportZip = async () => {
    if (!map) return;
    setIsExporting(true);
    try {
      const blob = await mappingApi.exportConfiguration(map.mapId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${map.mapName ? map.mapName.replace(/\s+/g, '_') : 'map'}_config_${map.mapId}.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast(isVI ? 'Tải xuống gói cấu hình bản đồ (ZIP) thành công!' : 'Map configuration ZIP downloaded successfully!');
    } catch (err: any) {
      showToast(isVI ? `Xuất cấu hình thất bại: ${err.message}` : `Export failed: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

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

  // --- LOAD MAP DATA ---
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

      if (mapData && mapData.mapId) {
        try {
          const blobUrl = await mappingApi.getMapImageBlobUrl(mapData.mapId);
          setMapImageBlobUrl(blobUrl);
        } catch {
          setMapImageBlobUrl(null);
        }

        try {
          const deps = await mappingApi.getMapDependencies(mapData.mapId);
          if (deps) {
            setDependencies(deps);
          } else {
            const [zones, endpoints] = await Promise.all([
              mappingApi.listZones(mapData.mapId).catch(() => []),
              mappingApi.listEndpoints(mapData.mapId).catch(() => [])
            ]);
            setDependencies({
              mapId: mapData.mapId,
              zoneCount: zones.length,
              activeZoneCount: zones.length,
              endpointCount: endpoints.length,
              activeEndpointCount: endpoints.length,
              groupCount: 0,
              activeGroupCount: 0,
              robotCount: 0,
              activeMissionCount: 0,
              historyReferenceCount: 0,
              references: []
            });
          }
        } catch {
          try {
            const [zones, endpoints] = await Promise.all([
              mappingApi.listZones(mapData.mapId).catch(() => []),
              mappingApi.listEndpoints(mapData.mapId).catch(() => [])
            ]);
            setDependencies({
              mapId: mapData.mapId,
              zoneCount: zones.length,
              activeZoneCount: zones.length,
              endpointCount: endpoints.length,
              activeEndpointCount: endpoints.length,
              groupCount: 0,
              activeGroupCount: 0,
              robotCount: 0,
              activeMissionCount: 0,
              historyReferenceCount: 0,
              references: []
            });
          } catch {
            setDependencies(null);
          }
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

  useEffect(() => {
    void loadMapData();
  }, [loadMapData]);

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
      showToast(isVI ? `Vô hiệu hóa thất bại: ${err.message}` : `Deactivation failed: ${err.message}`);
    } finally {
      setIsDeactivating(false);
    }
  };

  // --- ACTION: DELETE MAP ---
  const handleDelete = async () => {
    if (!map) return;
    if (deleteInputName.trim() !== map.mapName) {
      showToast(isVI ? 'Tên bản đồ nhập vào không khớp!' : 'Map name does not match!');
      return;
    }

    setIsDeleting(true);
    try {
      await mappingApi.deleteMap(map.mapId);
      showToast(isVI ? 'Đã xóa bản đồ vĩnh viễn!' : 'Map permanently deleted!');
      setConfirmDelete(false);
      setMap(null);
      setMapImageBlobUrl(null);
      setDependencies(null);
      await loadMapData();
    } catch (err: any) {
      showToast(isVI ? `Xóa bản đồ thất bại: ${err.message}` : `Delete failed: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const hasActiveDependencies = Boolean(
    dependencies &&
    (dependencies.zoneCount > 0 ||
      dependencies.endpointCount > 0 ||
      dependencies.groupCount > 0 ||
      dependencies.robotCount > 0 ||
      dependencies.activeMissionCount > 0 ||
      dependencies.historyReferenceCount > 0)
  );

  const canDelete = !hasActiveDependencies;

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
        {/* Compact, clean Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shadow-2xs shrink-0">
              <MapIcon className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold text-slate-900">
                  {isVI ? 'Quản lý bản đồ' : 'Map Management'}
                </h1>
                {map && (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold bg-sky-50 text-sky-700 border border-sky-200">
                    {map.status}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {houseName ? `${houseName} • ` : ''}
                {isVI
                  ? 'Xem thông số kỹ thuật, hình ảnh bản đồ SLAM và quản lý vòng đời bản đồ không gian'
                  : 'Spatial map specifications, SLAM preview, and lifecycle management'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => void loadMapData()}
              disabled={isLoadingMap}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
              title={isVI ? 'Làm mới dữ liệu' : 'Refresh'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMap ? 'animate-spin' : ''}`} />
              <span>{isVI ? 'Làm mới' : 'Refresh'}</span>
            </button>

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
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={handleExportZip}
                      disabled={isExporting}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[11px] font-semibold flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                      title={isVI ? 'Tải file zip chứa PGM, map.yaml, zones.yaml, endpoints.yaml' : 'Download ZIP package containing PGM, map.yaml, zones.yaml, endpoints.yaml'}
                    >
                      {isExporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>{isExporting ? (isVI ? 'Đang xuất...' : 'Exporting...') : (isVI ? 'Xuất ZIP cấu hình' : 'Export ZIP')}</span>
                    </button>
                    {mapImageBlobUrl && (
                      <a
                        href={mapImageBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-sky-600 hover:underline flex items-center space-x-1"
                      >
                        <span>{isVI ? 'Xem ảnh gốc' : 'Full size'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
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
                        {dependencies ? dependencies.zoneCount : 0}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                        <Target className="w-3.5 h-3.5 text-sky-600" />
                        <span className="text-[11px] font-semibold">{isVI ? 'Điểm đích & sạc' : 'Endpoints'}</span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {dependencies ? dependencies.endpointCount : 0}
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
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.robotCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Nhiệm vụ đang chạy' : 'Missions'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.activeMissionCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Vùng hoạt động' : 'Active Zones'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.activeZoneCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Điểm hoạt động' : 'Active EPs'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.activeEndpointCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Nhóm điểm' : 'Groups'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.groupCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Lịch sử sự kiện' : 'Events Ref'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.historyReferenceCount : 0}</span>
                </div>
              </div>

              {/* Danger Zone Actions (Only Owner) */}
              {isOwner ? (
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
              ) : (
                <div className="pt-6 border-t border-slate-100 text-xs text-slate-400 italic">
                  {isVI ? '* Thao tác vô hiệu hóa và xóa bản đồ chỉ dành cho Chủ Nhà (OWNER).' : '* Deactivation and deletion are restricted to House Owner.'}
                </div>
              )}
            </div>
          </>
        )}
      </main>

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

            {hasActiveDependencies && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
                <div className="flex items-center space-x-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>{isVI ? 'Bản đồ vẫn còn dữ liệu phụ thuộc!' : 'Map has active dependencies!'}</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  {isVI
                    ? 'Bạn cần xóa hết Phân vùng (Zones), Điểm đến (Endpoints), Nhóm điểm, và gỡ gán Robot trước khi xóa bản đồ này. Nếu còn ràng buộc, Backend sẽ từ chối thao tác.'
                    : 'Clear all zones, endpoints, and detached robots before deleting. Backend will reject if dependencies remain.'}
                </p>
              </div>
            )}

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

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                {isVI ? 'Đóng' : 'Close'}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting || deleteInputName.trim() !== map.mapName}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-40"
              >
                {isDeleting ? (isVI ? 'Đang xóa...' : 'Deleting...') : (isVI ? 'Xóa Vĩnh Viễn' : 'Delete Map')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
