import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Loader2,
  UploadCloud,
  Eye,
  Power,
  Undo2,
  CheckCircle2,
} from 'lucide-react';
import { HouseDetail } from '../../../services/houseApi';
import { MapManagementSkeleton, ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { mappingApi, MapDependencies } from '../../../services/mappingApi';
import { ApiCodeError, codeMessage } from '../../../services/apiErrors';
import { NavTabId } from '../../../layouts/MainLayout/Sidebar';
import { ImportMapModal } from '../components/ImportMapModal';
import { useHouseMaps } from '../hooks/useHouseMaps';
import { useLiveRobotStatus } from '../hooks/useLiveRobotStatus';
import {
  ACTIVATION_NOTES, activateBlock, deleteBlock, deriveActivationStatus, deriveMapRows, MAP_BADGE_LABELS, MapBadge,
  readStoredMapId, resolveSelectedMapId, rollbackBlock, selectedMapBanner, storeMapId, trackedFromView,
} from '../multiMap';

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

const BADGE_TONE: Record<MapBadge, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PREVIOUS: 'bg-slate-100 text-slate-600 border-slate-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  INACTIVE: 'bg-rose-50 text-rose-700 border-rose-200',
  HASH_UNKNOWN: 'bg-orange-50 text-orange-700 border-orange-200',
};

type ActivationConfirm = { kind: 'activate'; mapId: number; mapName: string } | { kind: 'rollback'; mapId: number; mapName: string };

const failureText = (cause: unknown, includeCode = true) => cause instanceof ApiCodeError
  ? `${cause.message}${includeCode && cause.code ? ` (${cause.code})` : ''}`
  : cause instanceof Error ? cause.message : String(cause);

interface MapDetailCacheEntry {
  blobUrl: string | null;
  deps: MapDependencies | null;
}
const mapDetailCache = new Map<number, MapDetailCacheEntry>();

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

  // --- MAPS STATE: House list + Active Map (Backend) vs selected map (FE only) ---
  const houseMaps = useHouseMaps(houseId);
  const { maps, activation, activeMap, activeMapId } = houseMaps;
  const live = useLiveRobotStatus(houseId, houseId !== null);
  const robotMode = live.status?.mode ?? null;
  const [selectedMapId, setSelectedMapId] = useState<number | null>(() => {
    if (!houseId) return null;
    return resolveSelectedMapId(maps, readStoredMapId(localStorage, houseId), activeMapId);
  });
  const map = useMemo(() => maps.find(item => item.mapId === selectedMapId) ?? null, [maps, selectedMapId]);
  const rows = useMemo(() => deriveMapRows(maps, activation, selectedMapId), [maps, activation, selectedMapId]);

  const initialBlobUrl =
    (selectedMapId ? mapDetailCache.get(selectedMapId)?.blobUrl : undefined) ??
    (selectedMapId ? mappingApi.getCachedMapImageBlobUrl(selectedMapId, map?.imageSha256) : null) ??
    null;
  const initialDeps =
    (selectedMapId ? mapDetailCache.get(selectedMapId)?.deps : undefined) ??
    (selectedMapId ? mappingApi.getCachedMapDependencies(selectedMapId) : undefined) ??
    null;
  const [mapImageBlobUrl, setMapImageBlobUrl] = useState<string | null>(initialBlobUrl);
  const [dependencies, setDependencies] = useState<MapDependencies | null>(initialDeps);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  // Activation state: the request this page sent; outcome comes only from GET /maps/activation.
  const [activationTarget, setActivationTarget] = useState<{ mapId: number; requestId: string | null } | null>(null);
  const [activationConfirm, setActivationConfirm] = useState<ActivationConfirm | null>(null);
  const [isSendingActivation, setIsSendingActivation] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const activationStatus = deriveActivationStatus(activation, activationTarget, robotMode);

  // Form states for Map
  const [editName, setEditName] = useState<string>('');
  const [isSavingName, setIsSavingName] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // New house: forget the selection of the previous one.
  const prevHouseIdRef = React.useRef<number | null>(houseId);
  useEffect(() => {
    if (prevHouseIdRef.current !== houseId) {
      prevHouseIdRef.current = houseId;
      setSelectedMapId(null);
      setActivationTarget(null);
      setActivationError(null);
    }
  }, [houseId]);

  // Resolve the selection once the list is known (stored per house, else the Active Map).
  useEffect(() => {
    if (!houseId || !houseMaps.loaded) return;
    setSelectedMapId(prev => resolveSelectedMapId(maps, prev ?? readStoredMapId(localStorage, houseId), activeMapId));
  }, [houseId, houseMaps.loaded, maps, activeMapId]);

  const selectMap = (mapId: number) => {
    if (!houseId) return;
    setSelectedMapId(mapId);
    storeMapId(localStorage, houseId, mapId);
  };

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

  // --- LOAD DETAIL OF THE SELECTED MAP ONLY ---
  const selectedId = map?.mapId ?? null;
  const selectedSha = map?.imageSha256 ?? null;
  const loadDetail = useCallback(async (mapId: number | null, imageSha256?: string | null, forceRefresh = false) => {
    if (!mapId) {
      setMapImageBlobUrl(null);
      setDependencies(null);
      setIsLoadingDetail(false);
      return;
    }
    const cached = mapDetailCache.get(mapId);
    const sharedBlob = mappingApi.getCachedMapImageBlobUrl(mapId, imageSha256);
    const sharedDeps = mappingApi.getCachedMapDependencies(mapId);
    const bestBlob = cached?.blobUrl ?? sharedBlob ?? null;
    const bestDeps = cached?.deps !== undefined ? cached.deps : (sharedDeps !== undefined ? sharedDeps : null);
    if (cached || sharedBlob !== null || sharedDeps !== undefined) {
      setMapImageBlobUrl(bestBlob);
      setDependencies(bestDeps);
      setIsLoadingDetail(false);
      if (!forceRefresh && sharedBlob !== null && sharedDeps !== undefined) {
        mapDetailCache.set(mapId, { blobUrl: sharedBlob, deps: sharedDeps });
        return;
      }
    } else {
      setMapImageBlobUrl(null);
      setDependencies(null);
      setIsLoadingDetail(true);
    }
    try {
      const [blobUrl, deps] = await Promise.all([
        mappingApi.getMapImageBlobUrl(mapId, imageSha256).catch(() => null),
        mappingApi.getMapDependencies(mapId, forceRefresh).catch(() => null),
      ]);
      mapDetailCache.set(mapId, { blobUrl, deps });
      setMapImageBlobUrl(blobUrl);
      setDependencies(deps);
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadDetail(selectedId, selectedSha);
  }, [selectedId, selectedSha, loadDetail]);

  useEffect(() => {
    setEditName(map?.mapName ?? '');
    setConfirmDelete(false);
    setConfirmDeactivate(false);
    setDeleteInputName('');
  }, [map?.mapId, map?.mapName]);

  const refreshAll = async () => {
    await houseMaps.refresh();
    await loadDetail(selectedId, selectedSha, true);
  };

  // --- ACTION: SAVE MAP NAME ---
  const handleSaveName = async () => {
    if (!map || !editName.trim()) return;
    if (editName.trim() === map.mapName) return;

    setIsSavingName(true);
    try {
      await mappingApi.renameMap(map.mapId, editName.trim());
      await houseMaps.refresh();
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
      await mappingApi.deactivateMap(map.mapId, {
        status: 'INACTIVE',
        detachInactiveRobots: detachRobots,
        deactivateZones: true
      });
      setConfirmDeactivate(false);
      showToast(isVI ? 'Đã vô hiệu hóa bản đồ.' : 'Map deactivated.');
      await refreshAll();
    } catch (err: any) {
      showToast(isVI ? `Vô hiệu hóa thất bại: ${err.message}` : `Deactivation failed: ${err.message}`);
    } finally {
      setIsDeactivating(false);
    }
  };

  // --- ACTION: DELETE MAP (never the Active Map; other maps are untouched) ---
  const handleDelete = async () => {
    if (!map || deleteReason) return;
    if (deleteInputName.trim() !== map.mapName) {
      showToast(isVI ? 'Tên bản đồ nhập vào không khớp!' : 'Map name does not match!');
      return;
    }

    setIsDeleting(true);
    try {
      await mappingApi.deleteMap(map.mapId);
      mapDetailCache.delete(map.mapId);
      showToast(isVI ? `Đã xóa bản đồ "${map.mapName}". Các bản đồ khác không bị ảnh hưởng.` : 'Map permanently deleted!');
      setConfirmDelete(false);
      if (houseId) storeMapId(localStorage, houseId, null);
      setSelectedMapId(null);
      await houseMaps.refresh();
    } catch (err: any) {
      showToast(isVI ? `Xóa bản đồ thất bại: ${failureText(err, false)}` : `Delete failed: ${failureText(err, true)}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // --- ACTION: ACTIVATE / ROLLBACK (Backend owns the Active Map) ---
  const busyReason = null;
  const gateCtx = { isOwner, activation, busyReason, mode: robotMode };
  const previousActive = maps.find(item => item.mapId === activation?.previousActiveMapId) ?? null;
  const rollbackReason = rollbackBlock(gateCtx);
  const deleteReason = map ? deleteBlock(map, isOwner, activation) : null;
  const banner = selectedMapBanner(map, activeMap);

  const runActivation = async () => {
    const current = activationConfirm;
    setActivationConfirm(null);
    if (!current || !houseId) return;
    setActivationError(null);
    setIsSendingActivation(true);
    try {
      const sent = current.kind === 'activate'
        ? await mappingApi.activateMap(houseId, current.mapId)
        : await mappingApi.rollbackActiveMap(houseId);
      setActivationTarget(trackedFromView(current.mapId, sent));
      await houseMaps.refresh();
    } catch (cause) {
      setActivationError(failureText(cause, !isVI));
    } finally {
      setIsSendingActivation(false);
    }
  };

  const hasActiveDependencies = Boolean(
    dependencies &&
    (dependencies.zoneCount > 0 ||
      dependencies.endpointCount > 0 ||
      dependencies.groupCount > 0 ||
      dependencies.robotCount > 0 ||
      dependencies.activeMissionCount > 0 ||
      dependencies.historyReferenceCount > 0 ||
      (dependencies.workflowCount ?? 0) > 0)
  );

  const isLoadingMap = houseMaps.loading && !houseMaps.loaded;

  return (
    <div className="flex-1 min-h-screen bg-[#F8FAFC] pb-16">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 pointer-events-auto ${
            toastMsg.startsWith('❌') || toastMsg.toLowerCase().includes('thất bại') || toastMsg.toLowerCase().includes('failed') || toastMsg.toLowerCase().includes('lỗi')
              ? 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
          }`}
        >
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
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="sr-only">{isVI ? 'Quản lý bản đồ' : 'Map Management'}</span>
            <span className="text-[11px] px-2.5 py-1 rounded-full font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {isVI ? 'Bản đồ chính:' : 'Active Map:'} {activeMap ? (isVI ? activeMap.mapName : `${activeMap.mapName} (${activeMap.robotMapKey})`) : (isVI ? 'chưa chọn' : 'not set')}
            </span>
            {activation && !activation.consistent && activeMap && (
              <span className="text-[11px] px-2.5 py-1 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200" title={isVI ? 'Robot đang dùng bản đồ khác với bản đồ chính' : 'Robot reports another map'}>
                {isVI ? 'Robot đang dùng:' : 'Robot uses:'} {activation.robotActiveMap ?? '—'}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={houseMaps.loading}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
              title={isVI ? 'Làm mới dữ liệu' : 'Refresh'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${houseMaps.loading ? 'animate-spin' : ''}`} />
              <span>{isVI ? 'Làm mới' : 'Refresh'}</span>
            </button>

            {isOwner && houseId && (
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>{isVI ? 'Nhập bản đồ mới' : 'Import new map'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab && onNavigateTab('slam_studio')}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-xs"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isVI ? 'Mở Cấu hình bản đồ' : 'Open Map Studio'}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        </div>

        {houseMaps.error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{houseMaps.error}</p>
        )}

        {/* Loading State */}
        {isLoadingMap && (
          <MapManagementSkeleton ariaLabel={isVI ? 'Đang tải danh sách bản đồ của ngôi nhà...' : 'Loading house maps...'} />
        )}

        {/* No Map State */}
        {houseMaps.loaded && maps.length === 0 && !houseMaps.error && (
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
                  ? 'Tải tệp bản đồ của Robot từ máy tính lên, hoặc quét bản đồ mới ở mục Quét bản đồ rồi lưu vào Nhà.'
                  : 'Import a YAML/PGM floor map from your computer, or scan one in Mapping Studio and save it.'}
              </p>
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>{isVI ? 'Nhập bản đồ' : 'Import map'}</span>
              </button>
            )}
          </div>
        )}

        {/* House Map List */}
        {maps.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4" data-testid="house-map-list">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{isVI ? `Bản đồ của nhà (${maps.length})` : `House maps (${maps.length})`}</h2>
                <p className="text-xs text-slate-500">
                  {isVI
                    ? '"Xem/Chỉnh sửa" chỉ mở bản đồ để xem hoặc thiết lập khu vực, KHÔNG thay đổi bản đồ Robot đang dùng. Chỉ bấm "Kích hoạt" mới đổi bản đồ chính.'
                    : '"View/Edit" only selects a map; it never changes the Active Map. Only "Activate" does.'}
                </p>
              </div>
              {previousActive && isOwner && (
                <button
                  type="button"
                  onClick={() => setActivationConfirm({ kind: 'rollback', mapId: previousActive.mapId, mapName: previousActive.mapName })}
                  disabled={!!rollbackReason || isSendingActivation}
                  title={rollbackReason ?? undefined}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  {isVI ? `Khôi phục bản đồ chính trước đó (${previousActive.mapName})` : `Roll back to ${previousActive.mapName}`}
                </button>
              )}
            </div>

            {activationStatus.phase !== 'idle' && (
              <div className={`rounded-xl px-3 py-2 text-xs leading-5 border ${
                activationStatus.tone === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : activationStatus.tone === 'error' ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-sky-50 text-sky-800 border-sky-200'}`}>
                <span className="font-bold">{isVI ? 'Kích hoạt bản đồ: ' : 'Map activation: '}</span>
                {activationStatus.tone === 'pending' && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />}
                {activationStatus.message}
                {!isVI && activationStatus.code && <span className="ml-1 font-mono text-[10px] opacity-70">({activationStatus.code})</span>}
                {activationStatus.phase === 'confirmed' && (
                  <button type="button" onClick={() => onNavigateTab && onNavigateTab('navigation')} className="ml-2 font-bold underline">
                    {isVI ? 'Mở tab Điều hướng' : 'Open Navigation'}
                  </button>
                )}
              </div>
            )}
            {activationError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{activationError}</p>}

            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {rows.map(row => {
                const reason = activateBlock(row.map, gateCtx);
                const isActive = row.badges.includes('ACTIVE');
                return (
                  <li key={row.map.mapId} className={`flex flex-wrap items-center gap-3 px-3.5 py-2.5 ${row.selected ? 'bg-sky-50/60' : ''}`}>
                    <span className="grid h-7 min-w-7 place-items-center rounded-lg bg-slate-800 px-1.5 text-[11px] font-bold text-white">{isVI ? `Bản đồ ${row.index}` : `Map ${row.index}`}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900">{row.map.mapName}</span>
                        {row.badges.map(badge => (
                          <span key={badge} className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${BADGE_TONE[badge]}`}>{MAP_BADGE_LABELS[badge]}</span>
                        ))}
                        {row.selected && <span className="rounded-md border border-sky-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-sky-700">{isVI ? 'Đang xem' : 'Viewing'}</span>}
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {row.map.status === 'ACTIVE' ? (isVI ? 'Bản đồ chính' : 'Active map') : (isVI ? 'Bản đồ lưu trữ' : 'Archived map')}
                        {row.map.zoneCount != null && ` · ${row.map.zoneCount} ${isVI ? 'khu vực' : 'zones'}`}
                        {row.map.endpointCount != null && ` · ${row.map.endpointCount} ${isVI ? 'điểm đến' : 'endpoints'}`}
                        {row.map.groupCount != null && ` · ${row.map.groupCount} ${isVI ? 'nhóm' : 'groups'}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectMap(row.map.mapId)}
                      disabled={row.selected}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-white text-sky-700 hover:bg-sky-50 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 disabled:cursor-default"
                    >
                      <Eye className="w-3.5 h-3.5" />{isVI ? 'Xem/Chỉnh sửa' : 'View/Edit'}
                    </button>
                    {isOwner && !isActive && (
                      <button
                        type="button"
                        onClick={() => setActivationConfirm({ kind: 'activate', mapId: row.map.mapId, mapName: row.map.mapName })}
                        disabled={!!reason || isSendingActivation}
                        title={reason ?? undefined}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Power className="w-3.5 h-3.5" />{isVI ? 'Kích hoạt' : 'Activate'}
                      </button>
                    )}
                    {isOwner && isActive && !reason && (
                      <button
                        type="button"
                        onClick={() => setActivationConfirm({ kind: 'activate', mapId: row.map.mapId, mapName: row.map.mapName })}
                        disabled={isSendingActivation}
                        title={isVI ? 'Gửi lại yêu cầu cập nhật vì robot chưa chuyển sang bản đồ chính' : 'Re-send APPLY_MAP because the Robot drifted'}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Power className="w-3.5 h-3.5" />{isVI ? 'Đồng bộ lại' : 'Re-sync'}
                      </button>
                    )}
                    {isActive && reason === codeMessage('MAP_ALREADY_ACTIVE') && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700"><CheckCircle2 className="w-3.5 h-3.5" />{isVI ? 'Robot dùng bản đồ này' : 'Robot map'}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Selected Map: Detail Dashboard */}
        {map && (
          <>
            {banner && (
              <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{banner}
              </p>
            )}
            {/* Top Grid: Preview & Specifications */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Map Image Preview (5 cols) */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center space-x-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${map.mapId === activeMapId ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                      {isVI ? 'Ảnh Bản Đồ Robot' : 'Robot Map Preview'}
                    </h3>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={handleExportZip}
                      disabled={isExporting}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[11px] font-semibold flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                      title={isVI ? 'Tải tệp nén chứa ảnh bản đồ, khu vực và điểm đến' : 'Download ZIP package containing PGM, map.yaml, zones.yaml, endpoints.yaml'}
                    >
                      {isExporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>{isExporting ? (isVI ? 'Đang xuất...' : 'Exporting...') : (isVI ? 'Tải gói bản đồ (.zip)' : 'Export ZIP')}</span>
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
                      alt={map.mapName}
                      className="w-full h-full object-contain p-2"
                    />
                  ) : isLoadingDetail ? (
                    <ShimmerBlock className="w-full h-full rounded-xl" />
                  ) : (
                    <div className="text-center p-6 space-y-2">
                      <MapIcon className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="text-xs text-slate-400">
                        {isVI ? 'Không tải được ảnh xem trước bản đồ' : 'Preview image unavailable'}
                      </p>
                    </div>
                  )}
                </div>

                {isVI ? (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span title={map.imageSha256 ?? undefined}>
                      Tình trạng tệp: {map.imageSha256 ? 'Đã xác thực sẵn sàng' : (map.imageSha256 === null ? 'Chưa xác thực (chưa thể kích hoạt)' : '—')}
                    </span>
                    <span title={map.robotMapKey}>Hệ quy chiếu: Bản đồ ngôi nhà</span>
                  </div>
                ) : (
                  <>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                      <span>robotMapKey: {map.robotMapKey}</span>
                      <span>Frame: {map.frameId || 'map'}</span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[10px] text-slate-400" title={map.imageSha256 ?? undefined}>
                      SHA-256: {map.imageSha256 ?? (map.imageSha256 === null ? 'unknown' : '—')}
                    </p>
                  </>
                )}
              </div>

              {/* Right Column: Metadata Specifications (7 cols) */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        {isVI ? 'Thông số chi tiết bản đồ' : 'Floor Map Specifications'}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {isVI ? 'Dữ liệu cấu hình không gian ngôi nhà' : 'Extracted from home space configuration'}
                      </p>
                    </div>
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
                        disabled={!isOwner}
                        className="flex-1 px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs text-slate-900 font-medium focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-50"
                      />
                      {isOwner && (
                        <button
                          type="button"
                          onClick={handleSaveName}
                          disabled={isSavingName || !editName.trim() || editName.trim() === map.mapName}
                          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-40 shadow-xs"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSavingName ? (isVI ? 'Đang lưu...' : 'Saving...') : (isVI ? 'Lưu tên' : 'Save')}</span>
                        </button>
                      )}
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
                        {map.resolution} <span className="text-xs font-normal text-slate-500">{isVI ? 'm/ô' : 'm/cell'}</span>
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                        <Layers className="w-3.5 h-3.5 text-sky-600" />
                        <span className="text-[11px] font-semibold">{isVI ? 'Kích thước bản đồ' : 'Grid Dimensions'}</span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {map.width} × {map.height} <span className="text-xs font-normal text-slate-500">{isVI ? 'ô' : 'px'}</span>
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                        <Target className="w-3.5 h-3.5 text-sky-600" />
                        <span className="text-[11px] font-semibold">{isVI ? 'Điểm gốc (X, Y)' : 'Origin (X, Y)'}</span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        ({map.originX}, {map.originY}) <span className="text-xs font-normal text-slate-500">m</span>
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                        <Compass className="w-3.5 h-3.5 text-sky-600" />
                        <span className="text-[11px] font-semibold">{isVI ? 'Góc xoay gốc' : 'Origin Yaw'}</span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {map.originYaw}°
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                        <FolderKanban className="w-3.5 h-3.5 text-sky-600" />
                        <span className="text-[11px] font-semibold">{isVI ? 'Số khu vực' : 'Zone Count'}</span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {dependencies ? dependencies.zoneCount : (map.zoneCount ?? 0)}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                        <Target className="w-3.5 h-3.5 text-sky-600" />
                        <span className="text-[11px] font-semibold">{isVI ? 'Điểm đích & sạc' : 'Endpoints'}</span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {dependencies ? dependencies.endpointCount : (map.endpointCount ?? 0)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {isVI ? 'Cập nhật khu vực & điểm đến của bản đồ đang xem:' : 'Edit zones & patrol points of this map:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab && onNavigateTab('slam_studio')}
                    className="px-4 py-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{isVI ? 'Mở Cấu hình bản đồ' : 'Open Map Studio'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Section: Dependencies & Danger Zone */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-sm font-bold text-slate-900">
                  {isVI ? `Dữ liệu đang gắn với "${map.mapName}"` : 'Map Dependencies & References'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isVI
                    ? 'Chỉ tính các mục thuộc bản đồ này; dữ liệu của bản đồ khác không bị ảnh hưởng'
                    : 'Only entities of the viewed map; other maps are unaffected'}
                </p>
              </div>

              {/* Dependencies Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Nhiệm vụ đang chạy' : 'Missions'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.activeMissionCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Khu vực đang dùng' : 'Active Zones'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.activeZoneCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Điểm đang dùng' : 'Active EPs'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.activeEndpointCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Nhóm điểm' : 'Groups'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.groupCount : 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Quy trình gắn bản đồ' : 'Workflows'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies?.workflowCount ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                  <span className="block text-[11px] text-slate-500 mb-1">{isVI ? 'Lịch sử đã chạy' : 'Events Ref'}</span>
                  <span className="text-base font-bold font-mono text-slate-800">{dependencies ? dependencies.historyReferenceCount : 0}</span>
                </div>
              </div>

              {/* Danger Zone Actions (Only Owner) */}
              {isOwner ? (
                <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-slate-800">
                      {isVI ? 'Quản lý trạng thái bản đồ (Dành cho Chủ Nhà)' : 'Map Lifecycle Controls (Owner Only)'}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {deleteReason
                        ?? (isVI
                          ? 'Xóa chỉ ảnh hưởng tới bản đồ đang xem. Hệ thống sẽ không cho xóa nếu bản đồ này vẫn đang được sử dụng.'
                          : 'Deleting only affects the viewed map; the Backend refuses (MAP_IN_USE) while it is referenced.')}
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
                      disabled={!!deleteReason}
                      title={deleteReason ?? undefined}
                      className="px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isVI ? 'Xóa Bản Đồ' : 'Delete Map'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-6 border-t border-slate-100 text-xs text-slate-400 italic">
                  {isVI ? '* Thao tác kích hoạt, tạm ngừng và xóa bản đồ chỉ dành cho Chủ Nhà.' : '* Activation, deactivation and deletion are restricted to House Owner.'}
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {houseId && (
        <ImportMapModal
          isOpen={isImportOpen}
          onClose={() => setIsImportOpen(false)}
          lang={lang}
          houseId={houseId}
          houseName={houseName || 'Ngôi nhà'}
          onImportSuccess={(newMap) => {
            showToast(isVI ? `Đã thêm bản đồ mới${newMap ? ` "${newMap.mapName}"` : ''}. Bản đồ chính hiện tại vẫn giữ nguyên.` : 'Map added. The Active Map did not change.');
            if (newMap?.mapId) selectMap(newMap.mapId);
            void houseMaps.refresh();
          }}
        />
      )}

      {/* ============================================================== */}
      {/* MODAL: XÁC NHẬN KÍCH HOẠT / KHÔI PHỤC BẢN ĐỒ CHÍNH              */}
      {/* ============================================================== */}
      {activationConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setActivationConfirm(null)} />
          <section role="dialog" aria-modal="true" className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 z-10 p-6 space-y-4 text-xs text-slate-700">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {activationConfirm.kind === 'activate'
                  ? (isVI ? `Kích hoạt "${activationConfirm.mapName}" làm bản đồ chính?` : `Activate "${activationConfirm.mapName}"?`)
                  : (isVI ? `Khôi phục bản đồ chính trước "${activationConfirm.mapName}"?` : `Roll back to "${activationConfirm.mapName}"?`)}
              </h3>
              <button type="button" onClick={() => setActivationConfirm(null)} aria-label={isVI ? 'Đóng' : 'Close'} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <p>{isVI ? 'Bản đồ chính hiện tại:' : 'Current Active Map:'} <b>{activeMap ? (isVI ? activeMap.mapName : `${activeMap.mapName} (${activeMap.robotMapKey})`) : (isVI ? 'chưa chọn' : 'not set')}</b></p>
            <ul className="list-disc space-y-1 pl-4 leading-5">
              {ACTIVATION_NOTES.map(note => <li key={note}>{note}</li>)}
            </ul>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setActivationConfirm(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50">{isVI ? 'Hủy' : 'Cancel'}</button>
              <button type="button" onClick={() => void runActivation()} className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700">
                {activationConfirm.kind === 'activate' ? (isVI ? 'Kích hoạt' : 'Activate') : (isVI ? 'Khôi phục' : 'Roll back')}
              </button>
            </div>
          </section>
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
                  ? 'Bản đồ sẽ tạm ngừng sử dụng. Robot không thể di chuyển theo bản đồ này cho đến khi được kích hoạt lại.'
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
                {isVI ? `Xóa Vĩnh Viễn "${map.mapName}"?` : 'Permanently Delete Map?'}
              </h3>
              <p className="text-xs text-slate-500">
                {isVI
                  ? 'Hành động này không thể hoàn tác. Chỉ bản đồ này và tệp của nó bị xóa; bản đồ chính và các bản đồ khác giữ nguyên.'
                  : 'This action cannot be undone. Only this map is removed; other maps are untouched.'}
              </p>
            </div>

            {hasActiveDependencies && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
                <div className="flex items-center space-x-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>{isVI ? 'Bản đồ này vẫn còn dữ liệu đang liên kết!' : 'Map has active dependencies!'}</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  {isVI
                    ? 'Hệ thống sẽ từ chối xóa nếu bản đồ này vẫn đang được gắn với quy trình hoặc nhiệm vụ tuần tra. Các bản đồ khác giữ nguyên.'
                    : 'The Backend never cascades: it refuses (MAP_IN_USE) while this map is referenced. Other maps need no change.'}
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
                disabled={isDeleting || !!deleteReason || deleteInputName.trim() !== map.mapName}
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
