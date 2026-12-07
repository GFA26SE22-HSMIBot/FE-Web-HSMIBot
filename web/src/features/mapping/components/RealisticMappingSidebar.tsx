import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  MapPin, 
  Layers, 
  Plus, 
  Trash2, 
  Info, 
  Download, 
  Eye, 
  EyeOff, 
  Sliders, 
  Compass, 
  Check, 
  X,
  Target,
  Maximize2,
  Navigation,
  Zap,
  Shield,
  Crosshair,
  Bot,
  PanelRightClose,
  PanelRightOpen,
  FolderKanban,
  Settings2,
  Grid
} from 'lucide-react';
import {
  mappingApi,
  MapView, 
  ZoneView, 
  ZoneCreateRequest, 
  ZoneUpdateRequest,
  ZoneType,
  EndpointView, 
  EndpointCreateRequest,
  EndpointUpdateRequest,
  EndpointType
} from '../../../services/mappingApi';
import { MapCatalogItem, MAPS_CATALOG, DEFAULT_MAP_KEY } from '../data/mapsCatalog';
import { DeleteZoneModal } from './DeleteZoneModal';
import { DeleteEndpointModal } from './DeleteEndpointModal';
import { UnsavedDraftModal } from './UnsavedDraftModal';
import { useAppTranslation } from '../../../i18n';
import { EndpointGroupsPanel } from './EndpointGroupsPanel';
import { MapGeometry } from '../mapGeometry';
import { clearanceAt, ClearanceField, isSafeClearance, MapPixelBuffer, SAFE_CLEARANCE_M, validateEndpointPlacement } from '../utils/mapOccupancy';
import { MapLifecyclePanel } from './MapLifecyclePanel';
import { ZoneEndpointOrderPanel } from '../../patrol/ZoneEndpointOrderPanel';
import { autoZoneEndpoints } from '../../patrol/zoneEndpointCandidates';
import { NavigationOpsPanel, NavigationOpsPanelProps } from './NavigationOpsPanel';

interface RealisticMappingSidebarProps {
  backendMap: MapView | null;
  catalogItem?: MapCatalogItem;
  houseName?: string;
  onSwitchMap?: (mapKey: string) => void;
  backendZones: ZoneView[];
  backendEndpoints: EndpointView[];
  selectedZoneId: number | null;
  onSelectZone: (zoneId: number | null) => void;
  selectedEndpointId: number | null;
  onSelectEndpoint: (endpointId: number | null) => void;
  onCreateZone: (req: ZoneCreateRequest) => Promise<void>;
  onUpdateZone: (zoneId: number, req: ZoneUpdateRequest) => Promise<void>;
  editingZone: ZoneView | null;
  draftZonePolygon: { x: number; y: number }[] | null;
  onStartZoneDraft: () => void;
  onCancelZoneDraft: () => void;
  onDeleteZone: (zoneId: number) => Promise<void>;
  onCreateEndpoint: (req: EndpointCreateRequest) => Promise<void>;
  draftEndpointPosition: { x: number; y: number } | null;
  draftEndpointYaw?: number;
  onStartEndpointDraft: () => void;
  onCancelEndpointDraft: () => void;
  onDraftEndpointPositionChange: (position: { x: number; y: number }) => void;
  onDraftEndpointYawChange?: (yaw: number) => void;
  onDeleteEndpoint: (endpointId: number) => Promise<void>;
  onUpdateEndpoint: (endpointId: number, req: EndpointUpdateRequest) => Promise<void>;
  onExportConfiguration: () => void;
  showFurniture: boolean;
  setShowFurniture: (show: boolean) => void;
  showDimensions: boolean;
  setShowDimensions: (show: boolean) => void;
  showMetricGrid: boolean;
  setShowMetricGrid: (show: boolean) => void;
  showZones?: boolean;
  setShowZones?: (show: boolean) => void;
  showZoneLabels?: boolean;
  setShowZoneLabels?: (show: boolean) => void;
  showEndpoints?: boolean;
  setShowEndpoints?: (show: boolean) => void;
  showEndpointLabels?: boolean;
  setShowEndpointLabels?: (show: boolean) => void;
  showCoordinateHud?: boolean;
  setShowCoordinateHud?: (show: boolean) => void;
  navigationOps?: NavigationOpsPanelProps;
  onToast: (msg: string) => void;
  isSaving?: boolean;
  // Collapse props
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  // Navigation & Telemetry props
  activeViewMode?: 'navigate' | 'configure';
  onViewModeChange?: (mode: 'navigate' | 'configure') => void;
  robotPose?: { x: number; y: number; heading: number; speed?: number } | null;
  navGoal?: { x: number; y: number; heading: number } | null;
  onSetNavGoal?: (goal: { x: number; y: number; heading: number } | null) => void;
  onActivateTargetTool?: () => void;
  telemetry?: any;
  isDemoSelected?: boolean;
  isOwner?: boolean;
  onMapUpdated?: (map: MapView) => void;
  onMapDeleted?: () => void;
  /** MAP_ACTIVE / ACTIVATION_PENDING reason: delete is never offered for the Active Map. */
  deleteBlockedReason?: string | null;
  mapGeometry?: MapGeometry;
  mapPixelBuffer?: MapPixelBuffer | null;
  clearanceField?: ClearanceField | null;
  isSafeAreaEnabled?: boolean;
  onToggleSafeArea?: (enabled: boolean) => void;
}

export const RealisticMappingSidebar: React.FC<RealisticMappingSidebarProps> = ({
  backendMap,
  mapGeometry,
  mapPixelBuffer = null,
  clearanceField = null,
  isSafeAreaEnabled = false,
  onToggleSafeArea,
  catalogItem = MAPS_CATALOG[DEFAULT_MAP_KEY],
  houseName = 'Ngôi nhà',
  onSwitchMap,
  isDemoSelected = false,
  backendZones,
  backendEndpoints,
  selectedZoneId,
  onSelectZone,
  selectedEndpointId,
  onSelectEndpoint,
  onCreateZone,
  onUpdateZone,
  editingZone,
  draftZonePolygon,
  onStartZoneDraft,
  onCancelZoneDraft,
  onDeleteZone,
  onCreateEndpoint,
  draftEndpointPosition,
  draftEndpointYaw = 0,
  onStartEndpointDraft,
  onCancelEndpointDraft,
  onDraftEndpointPositionChange,
  onDraftEndpointYawChange,
  onDeleteEndpoint,
  onUpdateEndpoint,
  onExportConfiguration,
  showFurniture,
  setShowFurniture,
  showDimensions,
  setShowDimensions,
  showMetricGrid,
  setShowMetricGrid,
  showZones = true,
  setShowZones,
  showZoneLabels = true,
  setShowZoneLabels,
  showEndpoints = true,
  setShowEndpoints,
  showEndpointLabels = true,
  setShowEndpointLabels,
  showCoordinateHud = true,
  setShowCoordinateHud,
  navigationOps,
  onToast,
  isSaving = false,
  isCollapsed = false,
  onToggleCollapse,
  activeViewMode = 'navigate',
  onViewModeChange,
  robotPose = { x: 1.61, y: 0.55, heading: 0.0, speed: 0.0 },
  navGoal = null,
  onSetNavGoal,
  onActivateTargetTool,
  telemetry,
  isOwner = false,
  onMapUpdated,
  onMapDeleted,
  deleteBlockedReason = null
}) => {
  const { isVI } = useAppTranslation();
  const activeClearance = isSafeAreaEnabled ? clearanceField : null;
  const [activeTab, setActiveTab] = useState<'navigate' | 'zones' | 'endpoints' | 'layers' | 'groups'>(
    activeViewMode === 'configure' ? 'layers' : 'navigate'
  );
  const lastAutoOpenedEndpointId = useRef<number | null>(null);

  useEffect(() => {
    if (activeViewMode === 'configure' && activeTab === 'navigate') {
      setActiveTab('layers');
    } else if (activeViewMode === 'navigate' && activeTab !== 'navigate') {
      setActiveTab('navigate');
    }
  }, [activeViewMode]);

  // Ray-casting algorithm to detect which zone/room the robot currently is in
  const currentRoomName = useMemo(() => {
    if (!robotPose || backendZones.length === 0) return 'Hành lang di chuyển';
    const rx = robotPose.x;
    const ry = robotPose.y;
    for (const z of backendZones) {
      if (!z.polygon || z.polygon.length < 3) continue;
      let inside = false;
      for (let i = 0, j = z.polygon.length - 1; i < z.polygon.length; j = i++) {
        const xi = z.polygon[i].x, yi = z.polygon[i].y;
        const xj = z.polygon[j].x, yj = z.polygon[j].y;
        const intersect = ((yi > ry) !== (yj > ry)) && (rx < (xj - xi) * (ry - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      if (inside) return z.name;
    }
    return 'Hành lang di chuyển';
  }, [robotPose, backendZones]);
  const [isCreatingZone, setIsCreatingZone] = useState(false);
  const [isCreatingEndpoint, setIsCreatingEndpoint] = useState(false);

  // Delete Confirmation Modals State
  const [zoneToDelete, setZoneToDelete] = useState<ZoneView | null>(null);
  const [endpointToDelete, setEndpointToDelete] = useState<EndpointView | null>(null);

  // Unsaved Draft Modal State
  const [unsavedModal, setUnsavedModal] = useState<{
    isOpen: boolean;
    targetType: 'zone' | 'endpoint';
    pendingAction: () => void;
  } | null>(null);

  // Snapshots to detect user changes (dirty checking)
  const initialZoneSnapshot = useRef<{
    name: string;
    type: ZoneType;
    wallFollowing: boolean;
    polygon: { x: number; y: number }[] | null;
  } | null>(null);

  const initialEpSnapshot = useRef<{
    name: string;
    type: EndpointType;
    x: number;
    y: number;
    yaw: number;
  } | null>(null);

  const isZoneFormDirty = (): boolean => {
    if (editingZone) {
      if (formZoneName.trim() !== editingZone.name.trim()) return true;
      if (formZoneType !== (editingZone.zoneType || 'KEEP_OUT')) return true;
      if (formWallFollowing !== editingZone.wallFollowingEnabled) return true;
      return false;
    }
    if (isCreatingZone) {
      if (formZoneName.trim() === '') return false;
      const snap = initialZoneSnapshot.current;
      if (!snap) return formZoneName.trim() !== '';
      if (formZoneName.trim() !== snap.name.trim()) return true;
      if (formZoneType !== snap.type) return true;
      if (formWallFollowing !== snap.wallFollowing) return true;
      if (snap.polygon && draftZonePolygon && draftZonePolygon.length === snap.polygon.length) {
        for (let i = 0; i < snap.polygon.length; i++) {
          if (Math.hypot(draftZonePolygon[i].x - snap.polygon[i].x, draftZonePolygon[i].y - snap.polygon[i].y) > 0.05) {
            return true;
          }
        }
      }
    }
    return false;
  };

  const isEndpointFormDirty = (): boolean => {
    if (editingEndpoint) {
      if (formEpName.trim() !== editingEndpoint.name.trim()) return true;
      if (formEpType !== (editingEndpoint.endpointType || 'WAYPOINT')) return true;
      if (Math.abs(formEpX - editingEndpoint.x) > 0.05 || Math.abs(formEpY - editingEndpoint.y) > 0.05) return true;
      if (Math.abs(formEpYaw - editingEndpoint.yaw) > 0.05) return true;
      return false;
    }
    if (isCreatingEndpoint) {
      if (formEpName.trim() === '') return false;
      const snap = initialEpSnapshot.current;
      if (!snap) return formEpName.trim() !== '';
      if (formEpName.trim() !== snap.name.trim()) return true;
      if (formEpType !== snap.type) return true;
      if (Math.abs(formEpX - snap.x) > 0.05 || Math.abs(formEpY - snap.y) > 0.05) return true;
      if (Math.abs(formEpYaw - snap.yaw) > 0.05) return true;
    }
    return false;
  };

  // New Zone Form State
  const [formZoneKey, setFormZoneKey] = useState('ZONE_NEW');
  const [formZoneName, setFormZoneName] = useState('Khu Vực Mới');
  const [formZoneType, setFormZoneType] = useState<ZoneType>('KEEP_OUT');
  const [formWallFollowing, setFormWallFollowing] = useState(false);
  const [formZoneEndpointIds, setFormZoneEndpointIds] = useState<number[]>([]);
  const zoneAutoEndpoints = useMemo(() => draftZonePolygon
    ? autoZoneEndpoints(backendEndpoints, editingZone?.zoneId ?? null, formZoneType, draftZonePolygon, formZoneEndpointIds)
    : [], [backendEndpoints, editingZone?.zoneId, formZoneType, draftZonePolygon, formZoneEndpointIds]);

  useEffect(() => {
    if (!editingZone) {
      if (!isCreatingZone) {
        setFormZoneEndpointIds([]);
      }
      return;
    }
    setActiveTab('zones');
    onViewModeChange?.('configure');
    setIsCreatingZone(false);
    setFormZoneKey(editingZone.zoneKey);
    setFormZoneName(editingZone.name);
    setFormZoneType(editingZone.zoneType || 'KEEP_OUT');
    setFormWallFollowing(editingZone.wallFollowingEnabled);

    // Đồng bộ các endpoint thuộc Zone này
    const epIds = backendEndpoints
      .filter(e => e.zoneId === editingZone.zoneId)
      .map(e => e.endpointId);
    setFormZoneEndpointIds(epIds);

    if (backendMap && !isDemoSelected) {
      mappingApi.zoneEndpoints(backendMap.mapId, editingZone.zoneId)
        .then(eps => {
          if (Array.isArray(eps)) {
            setFormZoneEndpointIds(eps.map(e => e.endpointId));
          }
        })
        .catch(() => {});
    }
  }, [editingZone?.zoneId]);

  useEffect(() => {
    if (selectedEndpointId === null) {
      lastAutoOpenedEndpointId.current = null;
      return;
    }
    if (activeViewMode === 'navigate') return;
    if (lastAutoOpenedEndpointId.current === selectedEndpointId) return;
    lastAutoOpenedEndpointId.current = selectedEndpointId;
    setActiveTab('endpoints');
  }, [selectedEndpointId]);

  // New Endpoint Form State
  const [formEpKey, setFormEpKey] = useState('EP_NEW');
  const [formEpName, setFormEpName] = useState('');
  const [formEpType, setFormEpType] = useState<EndpointType>('WAYPOINT');
  const [formEpX, setFormEpX] = useState(1.5);
  const [formEpY, setFormEpY] = useState(1.5);
  const [formEpYaw, setFormEpYaw] = useState(0.0);
  const editingEndpoint = selectedEndpointId === null
    ? null
    : backendEndpoints.find(endpoint => endpoint.endpointId === selectedEndpointId) || null;
  const selectedZone = selectedZoneId === null
    ? null
    : backendZones.find(zone => zone.zoneId === selectedZoneId) || null;

  useEffect(() => {
    if (!draftEndpointPosition) return;
    setFormEpX(draftEndpointPosition.x);
    setFormEpY(draftEndpointPosition.y);
    if (initialEpSnapshot.current && (initialEpSnapshot.current.x === 0 && initialEpSnapshot.current.y === 0)) {
      initialEpSnapshot.current.x = draftEndpointPosition.x;
      initialEpSnapshot.current.y = draftEndpointPosition.y;
    }
  }, [draftEndpointPosition?.x, draftEndpointPosition?.y]);

  useEffect(() => {
    if (draftEndpointYaw !== undefined && Math.abs(draftEndpointYaw - formEpYaw) > 0.001) {
      setFormEpYaw(draftEndpointYaw);
    }
  }, [draftEndpointYaw]);

  useEffect(() => {
    if (!draftZonePolygon) return;
    if (initialZoneSnapshot.current && !initialZoneSnapshot.current.polygon) {
      initialZoneSnapshot.current.polygon = draftZonePolygon;
    }
  }, [draftZonePolygon]);

  useEffect(() => {
    if (!editingEndpoint) return;
    if (activeViewMode === 'navigate') return;
    setActiveTab('endpoints');
    setIsCreatingEndpoint(false);
    setFormEpKey(editingEndpoint.endpointKey);
    setFormEpName(editingEndpoint.name);
    setFormEpType(editingEndpoint.endpointType || 'WAYPOINT');
    setFormEpX(editingEndpoint.x);
    setFormEpY(editingEndpoint.y);
    setFormEpYaw(editingEndpoint.yaw);
    onDraftEndpointPositionChange({ x: editingEndpoint.x, y: editingEndpoint.y });
    onDraftEndpointYawChange?.(editingEndpoint.yaw);
  }, [editingEndpoint?.endpointId]);

  // Submit Zone
  const handleSubmitZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = formZoneName.trim() || 'Khu Vực Mới';
    if (!draftZonePolygon || draftZonePolygon.length !== 4) {
      onToast('Hãy thêm vùng trên bản đồ trước khi lưu.');
      return;
    }

    try {
      let targetZoneId = editingZone?.zoneId;
      if (editingZone) {
        await onUpdateZone(editingZone.zoneId, {
          name,
          zoneType: formZoneType,
          frameId: editingZone.frameId || 'map',
          wallFollowingEnabled: formWallFollowing,
          polygon: draftZonePolygon
        });
      } else {
        const created = await onCreateZone({
          name,
          zoneType: formZoneType,
          frameId: 'map',
          wallFollowingEnabled: formWallFollowing,
          polygon: draftZonePolygon
        });
        if (created && (created as any).zoneId) {
          targetZoneId = (created as any).zoneId;
        }
      }

      // Gán mọi điểm đến nằm trong vùng làm điểm tuần tra của Zone
      if (targetZoneId && backendMap && !isDemoSelected) {
        try {
          const assigned = autoZoneEndpoints(backendEndpoints, targetZoneId, formZoneType, draftZonePolygon, formZoneEndpointIds);
          await mappingApi.replaceZoneEndpoints(backendMap.mapId, targetZoneId, assigned.map(e => e.endpointId));
        } catch (e: any) {
          console.warn('replaceZoneEndpoints failed:', e);
        }
      }

      setIsCreatingZone(false);
      onCancelZoneDraft();
    } catch (err: any) {
      onToast(`Lỗi: ${err.message}`);
    }
  };

  const handleToggleZoneDraft = () => {
    if (isCreatingZone) {
      setIsCreatingZone(false);
      onCancelZoneDraft();
      return;
    }
    startZoneDraft(formZoneType);
  };

  const performStartZoneDraft = (zoneType: ZoneType) => {
    if (isCreatingEndpoint || draftEndpointPosition) {
      setIsCreatingEndpoint(false);
      onCancelEndpointDraft();
    }
    const nextNumber = backendZones.length + 1;
    const defaultName = zoneType === 'KEEP_OUT' ? `Khu vực cấm ${nextNumber}` : zoneType === 'SPEED' ? `Khu vực giới hạn tốc độ ${nextNumber}` : `Khu vực không giới hạn tốc độ ${nextNumber}`;
    setFormZoneType(zoneType);
    setFormZoneName('');
    setFormWallFollowing(false);
    setFormZoneEndpointIds([]);
    initialZoneSnapshot.current = {
      name: '',
      type: zoneType,
      wallFollowing: false,
      polygon: null
    };
    setIsCreatingZone(true);
    onStartZoneDraft();
  };

  const startZoneDraft = (zoneType: ZoneType) => {
    if (isCreatingEndpoint || editingEndpoint) {
      if (isEndpointFormDirty()) {
        setUnsavedModal({
          isOpen: true,
          targetType: 'endpoint',
          pendingAction: () => performStartZoneDraft(zoneType)
        });
        return;
      } else {
        setIsCreatingEndpoint(false);
        onCancelEndpointDraft();
      }
    }
    performStartZoneDraft(zoneType);
  };

  const handleCancelZoneEdit = () => {
    setIsCreatingZone(false);
    setFormZoneEndpointIds([]);
    onCancelZoneDraft();
  };

  const draftWidth = draftZonePolygon?.length === 4
    ? Math.hypot(draftZonePolygon[1].x - draftZonePolygon[0].x, draftZonePolygon[1].y - draftZonePolygon[0].y)
    : 0;
  const draftHeight = draftZonePolygon?.length === 4
    ? Math.hypot(draftZonePolygon[3].x - draftZonePolygon[0].x, draftZonePolygon[3].y - draftZonePolygon[0].y)
    : 0;
  const draftAngle = draftZonePolygon?.length === 4
    ? Math.atan2(draftZonePolygon[1].y - draftZonePolygon[0].y, draftZonePolygon[1].x - draftZonePolygon[0].x) * 180 / Math.PI
    : 0;

  // Submit Endpoint
  const handleSubmitEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = formEpName.trim() || (isVI ? 'Điểm Dừng Mới' : 'New waypoint');

    try {
      const x = draftEndpointPosition?.x ?? formEpX;
      const y = draftEndpointPosition?.y ?? formEpY;

      if (mapGeometry) {
        const val = validateEndpointPlacement(mapGeometry, mapPixelBuffer ?? null, activeClearance, x, y, isVI);
        if (!val.valid) {
          onToast(val.message || (isVI ? '❌ Điểm phải nằm trong khu vực thông thoáng của bản đồ!' : '❌ Waypoint must be in white area!'));
          return;
        }
      }

      if (editingEndpoint) {
        await onUpdateEndpoint(editingEndpoint.endpointId, {
          name,
          endpointType: formEpType,
          frameId: editingEndpoint.frameId || 'map',
          x,
          y,
          yaw: formEpYaw
        });
        onSelectEndpoint(null);
      } else {
        await onCreateEndpoint({
          name,
          endpointType: formEpType,
          frameId: 'map',
          x,
          y,
          yaw: formEpYaw
        });
      }
      setIsCreatingEndpoint(false);
      onCancelEndpointDraft();
    } catch (err: any) {
      onToast(`Lỗi: ${err.message}`);
    }
  };

  const performStartEndpointDraft = (endpointType: EndpointType) => {
    if (isCreatingZone || draftZonePolygon) {
      setIsCreatingZone(false);
      onCancelZoneDraft();
    }
    const nextNumber = backendEndpoints.length + 1;
    const defaultName = endpointType === 'CHARGER' ? `Trạm sạc ${nextNumber}` : endpointType === 'PARK' ? `Điểm đỗ ${nextNumber}` : endpointType === 'EXIT' ? `Lối thoát ${nextNumber}` : `Điểm đến ${nextNumber}`;
    setFormEpType(endpointType);
    setFormEpName('');
    setFormEpYaw(0.0);
    initialEpSnapshot.current = {
      name: '',
      type: endpointType,
      x: draftEndpointPosition?.x ?? 0,
      y: draftEndpointPosition?.y ?? 0,
      yaw: 0.0
    };
    setIsCreatingEndpoint(true);
    onStartEndpointDraft();
  };

  const startEndpointDraft = (endpointType: EndpointType) => {
    if (isCreatingZone || editingZone) {
      if (isZoneFormDirty()) {
        setUnsavedModal({
          isOpen: true,
          targetType: 'zone',
          pendingAction: () => performStartEndpointDraft(endpointType)
        });
        return;
      }
    }
    performStartEndpointDraft(endpointType);
  };

  return (
    <aside className="w-80 min-w-[320px] max-w-[320px] bg-white border-l border-slate-200 flex flex-col h-full z-30 shadow-xl font-sans">
      {/* Sidebar Header Tabs: Icons Only + Collapse Button */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-2 py-2 shrink-0">
        <div className="flex items-center gap-1 flex-1">
          {/* Tab 1: Navigation & Layers are available in navigate mode */}
          {activeViewMode === 'navigate' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('navigate');
                  if (onViewModeChange) onViewModeChange('navigate');
                }}
                className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
                  activeTab === 'navigate'
                    ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
                }`}
                title={isVI ? 'Điều hướng & Giám sát robot' : 'Navigation & Robot Monitor'}
              >
                <Navigation className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('layers');
                }}
                className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
                  activeTab === 'layers'
                    ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
                }`}
                title={isVI ? 'Chế độ & Lớp bản đồ' : 'Map Layers'}
              >
                <Layers className="w-4 h-4" />
              </button>
            </>
          )}

          {activeViewMode === 'configure' && <>
          {/* 1. Chế độ & Lớp bản đồ (Layers) */}
          <button
            onClick={() => {
              if (activeTab === 'layers') return;
              if (isCreatingZone || editingZone) {
                if (isZoneFormDirty()) {
                  setUnsavedModal({
                    isOpen: true,
                    targetType: 'zone',
                    pendingAction: () => {
                      setIsCreatingZone(false);
                      onCancelZoneDraft();
                      setActiveTab('layers');
                    }
                  });
                  return;
                } else {
                  setIsCreatingZone(false);
                  onCancelZoneDraft();
                }
              }
              if (isCreatingEndpoint || editingEndpoint) {
                if (isEndpointFormDirty()) {
                  setUnsavedModal({
                    isOpen: true,
                    targetType: 'endpoint',
                    pendingAction: () => {
                      setIsCreatingEndpoint(false);
                      onCancelEndpointDraft();
                      setActiveTab('layers');
                    }
                  });
                  return;
                } else {
                  setIsCreatingEndpoint(false);
                  onCancelEndpointDraft();
                }
              }
              setActiveTab('layers');
            }}
            className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
              activeTab === 'layers'
                ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
            }`}
            title="Chế độ & Lớp bản đồ"
          >
            <Layers className="w-4 h-4" />
          </button>

          {/* 2. Khu vực & Phân vùng (Compass) */}
          <button
            onClick={() => {
              if (activeTab === 'zones') return;
              if (isCreatingEndpoint || editingEndpoint) {
                if (isEndpointFormDirty()) {
                  setUnsavedModal({
                    isOpen: true,
                    targetType: 'endpoint',
                    pendingAction: () => {
                      setIsCreatingEndpoint(false);
                      onCancelEndpointDraft();
                      setActiveTab('zones');
                      if (onViewModeChange) onViewModeChange('configure');
                    }
                  });
                  return;
                } else {
                  setIsCreatingEndpoint(false);
                  onCancelEndpointDraft();
                }
              }
              setActiveTab('zones');
              if (onViewModeChange) onViewModeChange('configure');
            }}
            className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
              activeTab === 'zones'
                ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
            }`}
            title={`Khu vực & Phân vùng (${backendZones.length})`}
          >
            <Compass className="w-4 h-4" />
          </button>

          {/* 3. Điểm đích / Waypoints (Target) */}
          <button
            onClick={() => {
              if (activeTab === 'endpoints') return;
              if (isCreatingZone || editingZone) {
                if (isZoneFormDirty()) {
                  setUnsavedModal({
                    isOpen: true,
                    targetType: 'zone',
                    pendingAction: () => {
                      setIsCreatingZone(false);
                      onCancelZoneDraft();
                      setActiveTab('endpoints');
                      if (onViewModeChange) onViewModeChange('configure');
                    }
                  });
                  return;
                } else {
                  setIsCreatingZone(false);
                  onCancelZoneDraft();
                }
              }
              setActiveTab('endpoints');
              if (onViewModeChange) onViewModeChange('configure');
            }}
            className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
              activeTab === 'endpoints'
                ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
            }`}
            title={`Điểm đích & Trạm sạc (${backendEndpoints.length})`}
          >
            <Target className="w-4 h-4" />
          </button>

          {/* 4. Nhóm điểm (FolderKanban) */}
          <button
            onClick={() => {
              if (activeTab === 'groups') return;
              if (isCreatingZone || editingZone) {
                if (isZoneFormDirty()) {
                  setUnsavedModal({
                    isOpen: true,
                    targetType: 'zone',
                    pendingAction: () => {
                      setIsCreatingZone(false);
                      onCancelZoneDraft();
                      setActiveTab('groups');
                    }
                  });
                  return;
                } else {
                  setIsCreatingZone(false);
                  onCancelZoneDraft();
                }
              }
              if (isCreatingEndpoint || editingEndpoint) {
                if (isEndpointFormDirty()) {
                  setUnsavedModal({
                    isOpen: true,
                    targetType: 'endpoint',
                    pendingAction: () => {
                      setIsCreatingEndpoint(false);
                      onCancelEndpointDraft();
                      setActiveTab('groups');
                    }
                  });
                  return;
                } else {
                  setIsCreatingEndpoint(false);
                  onCancelEndpointDraft();
                }
              }
              setActiveTab('groups');
            }}
            className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
              activeTab === 'groups'
                ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
            }`}
            title="Nhóm điểm"
          >
            <FolderKanban className="w-4 h-4" />
          </button>
          </>}
        </div>

        {/* Collapse Button */}
        {onToggleCollapse && (
          <div className="flex items-center pl-1 border-l border-slate-200">
            <button
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
              title="Thu gọn bảng điều khiển sang phải"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Sidebar Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4 bg-slate-50/50">
        {activeTab === 'groups' && <EndpointGroupsPanel mapId={backendMap?.mapId ?? null} endpoints={backendEndpoints} isOwner={isOwner} isDemoSelected={isDemoSelected} onToast={onToast} />}
        {activeTab === 'management' && <MapLifecyclePanel map={backendMap} isOwner={isOwner} isDemoSelected={isDemoSelected} onMapUpdated={map => onMapUpdated?.(map)} onMapDeleted={() => onMapDeleted?.()} onToast={onToast} deleteBlockedReason={deleteBlockedReason} />}
        {/* =========================================================================
            TAB 0: ĐIỀU HƯỚNG & GIÁM SÁT ROBOT (NAVIGATE)
            ========================================================================= */}
        {activeTab === 'navigate' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {/* 1. Panel Điều Hướng & Định Vị */}
            {navigationOps && (
              <NavigationOpsPanel
                layout="sidebar"
                {...navigationOps}
                isVI={isVI}
              />
            )}

            {/* 2. Chi tiết Khu Vực / Điểm Đích nếu được chọn */}
            {(selectedZone || editingEndpoint) && <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 shadow-xs">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-sky-600 shadow-2xs">
                  {selectedZone ? <Compass className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                    {selectedZone ? (isVI ? 'Khu vực đã chọn' : 'Selected zone') : (isVI ? 'Điểm đến đã chọn' : 'Selected endpoint')}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                    {selectedZone?.name || editingEndpoint?.name}
                  </p>
                  {selectedZone && <p className="mt-1 text-[10px] text-slate-500">{selectedZone.polygon.length} {isVI ? 'điểm góc' : 'corners'} · {selectedZone.wallFollowingEnabled ? (isVI ? 'Bám tường' : 'Wall following') : (isVI ? 'Di chuyển tự do' : 'Free movement')}</p>}
                  {editingEndpoint && <p className="mt-1 font-mono text-[10px] text-slate-500">[{editingEndpoint.x.toFixed(2)}m, {editingEndpoint.y.toFixed(2)}m] · {isVI ? 'Hướng' : 'Heading'} {((editingEndpoint.yaw * 180 / Math.PI + 360) % 360).toFixed(0)}°</p>}
                </div>
              </div>
              <button type="button" onClick={() => onViewModeChange?.('configure')} className="mt-3 w-full rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700">
                {isVI ? 'Mở cấu hình bản đồ để chỉnh sửa' : 'Open map configuration to edit'}
              </button>
            </div>}

            {!selectedZone && !editingEndpoint && (
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500 space-y-1 shadow-xs">
                <p className="font-semibold text-slate-700">{isVI ? 'Chưa chọn đối tượng' : 'No object selected'}</p>
                <p className="text-[11px] text-slate-400">{isVI ? 'Nhấp vào một khu vực hoặc điểm đến trên bản đồ để xem thông tin chi tiết.' : 'Click a zone or endpoint on the map to inspect details.'}</p>
              </div>
            )}



            {/* Quick Room Dispatch List */}
            {backendZones.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Danh Sách Phòng Trong Nhà
                </h4>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {backendZones.map(z => {
                    const centerX = z.polygon.reduce((acc, p) => acc + p.x, 0) / z.polygon.length;
                    const centerY = z.polygon.reduce((acc, p) => acc + p.y, 0) / z.polygon.length;
                    return (
                      <button
                        key={z.zoneId}
                        onClick={() => {
                          onSelectZone(z.zoneId);
                        }}
                        className="w-full p-2.5 rounded-xl bg-white hover:bg-sky-50/70 border border-slate-200 hover:border-sky-300 text-left transition flex items-center justify-between cursor-pointer group shadow-2xs"
                      >
                        <div className="truncate pr-2">
                          <span className="text-xs font-bold text-slate-800 group-hover:text-sky-700 truncate block">
                            {z.name}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            [{centerX.toFixed(1)}m, {centerY.toFixed(1)}m]
                          </span>
                        </div>
                        <span className="px-2 py-1 rounded-lg bg-slate-100 group-hover:bg-sky-600 group-hover:text-white text-[10px] font-bold text-slate-600 transition shrink-0">
                          Xem phòng
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}


          </div>
        )}

        {/* =========================================================================
            TAB 1: KHU VỰC (ZONES)
            ========================================================================= */}
        {activeTab === 'zones' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Khu vực & Phân vùng
                </h3>
                
              </div>
              <button
                onClick={handleToggleZoneDraft}
                className="py-1 px-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-bold flex items-center gap-1 transition shadow-sm"
              >
                {isCreatingZone ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{isCreatingZone ? 'Đóng' : 'Thêm'}</span>
              </button>
            </div>

            {/* Create Zone Form */}
            {(isCreatingZone || editingZone) && (
              <form onSubmit={handleSubmitZone} className="bg-white border border-sky-400/80 rounded-xl p-3 space-y-2.5 shadow-md animate-in fade-in duration-200">
                <div className="text-[11px] font-bold text-sky-700 uppercase font-mono border-b border-slate-100 pb-1.5 flex items-center justify-between">
                  <span>{editingZone ? (isVI ? 'Chỉnh sửa khu vực' : 'Edit zone') : (isVI ? '+ Thêm khu vực mới' : '+ Add new zone')}</span>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">{isVI ? 'Tên khu vực' : 'Zone name'}</label>
                  <input
                    type="text"
                    value={formZoneName}
                    onChange={(e) => setFormZoneName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:bg-white outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Loại vùng</label>
                  <select value={formZoneType} onChange={event => setFormZoneType(event.target.value as ZoneType)} className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none">
                    <option value="KEEP_OUT">{isVI ? 'Khu vực cấm vào' : 'Keep-out zone'}</option>
                    <option value="SPEED">{isVI ? 'Khu vực giới hạn tốc độ' : 'Speed limit zone'}</option>
                    <option value="FREE_SPEED">{isVI ? 'Khu vực không giới hạn tốc độ' : 'No speed-limit zone'}</option>
                  </select>
                </div>

                <div className="rounded-lg border border-sky-100 bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-800 flex items-center justify-between font-mono tabular-nums font-semibold">
                  <span>{draftWidth.toFixed(2)} × {draftHeight.toFixed(2)} m</span>
                  <span>{draftAngle.toFixed(0)}°</span>
                </div>

                {/* Endpoints thuộc Zone: tự gán khi lưu (mọi điểm đến nằm trong vùng) */}
                <p className="pt-1.5 border-t border-slate-100 text-[11px] leading-4 text-slate-500">
                  {formZoneType === 'KEEP_OUT'
                    ? (isVI ? 'Khu vực cấm vào không tuần tra; vùng này không gán điểm đến.' : 'Keep-out zones are not patrolled; this zone gets no endpoints.')
                    : isVI
                      ? `Tuần tra tự động ${zoneAutoEndpoints.length} điểm đến nằm trong vùng${zoneAutoEndpoints.length ? ': ' + zoneAutoEndpoints.map(e => e.name).join(' → ') : ''}.`
                      : `Patrols the ${zoneAutoEndpoints.length} endpoints inside the zone automatically${zoneAutoEndpoints.length ? ': ' + zoneAutoEndpoints.map(e => e.name).join(' → ') : ''}.`}
                </p>

                <div className="grid grid-cols-[auto_1fr] gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelZoneEdit}
                    disabled={isSaving}
                    className="px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded text-xs font-bold transition cursor-pointer"
                  >Hủy</button>
                  <button
                    type="submit"
                    disabled={isSaving || !draftZonePolygon}
                    className="py-2 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm disabled:opacity-60"
                  >
                    {isSaving ? 'Đang lưu...' : editingZone ? 'Lưu thay đổi' : 'Lưu vùng'}
                  </button>
                </div>
              </form>
            )}

            {/* Zones List */}
            <div className="space-y-2">
              {backendZones.map((z) => {
                const isSelected = selectedZoneId === z.zoneId;
                let area = 0;
                for (let i = 0; i < z.polygon.length; i++) {
                  const j = (i + 1) % z.polygon.length;
                  area += z.polygon[i].x * z.polygon[j].y;
                  area -= z.polygon[j].x * z.polygon[i].y;
                }
                area = Math.abs(area) / 2;

                return (
                  <div
                    key={z.zoneId}
                    className={`rounded-xl border text-xs transition shadow-sm overflow-hidden ${
                      isSelected
                        ? 'bg-sky-50/90 border-sky-500 shadow-md ring-1 ring-sky-400/50'
                        : 'bg-white border-slate-200 hover:bg-slate-50/80 text-slate-700'
                    }`}
                  >
                    <div
                      onClick={() => onSelectZone(isSelected ? null : z.zoneId)}
                      className="p-3 cursor-pointer flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 truncate">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
                          <span className="font-bold text-slate-900 truncate">{z.name}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                          <span className="text-emerald-700 font-bold">{area.toFixed(1)} m²</span>
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700 font-semibold">{z.zoneType === 'SPEED' ? 'Giới hạn tốc độ' : z.zoneType === 'FREE_SPEED' ? 'Không giới hạn tốc độ' : 'Cấm vào'}</span>
                          <span>{z.wallFollowingEnabled ? '• Bám tường' : ''}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoneToDelete(z);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 transition rounded hover:bg-red-50 cursor-pointer"
                          title="Xóa khu vực"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isSelected && backendMap?.mapId && (
                      <div className="px-3 pb-3 pt-1 border-t border-sky-200/80 bg-white" onClick={(e) => e.stopPropagation()}>
                        <ZoneEndpointOrderPanel
                          mapId={backendMap.mapId}
                          zoneId={z.zoneId}
                          endpoints={backendEndpoints}
                          polygon={z.polygon}
                          zoneType={z.zoneType}
                          vi={isVI}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {backendZones.length === 0 && (
                <div className="text-center py-6 text-slate-400 text-xs font-mono border border-dashed border-slate-200 rounded-xl bg-white">
                  Chưa có khu vực nào được lưu.
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: ĐIỂM ĐẾN (ENDPOINTS / WAYPOINTS)
            ========================================================================= */}
        {activeTab === 'endpoints' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Điểm đích & Trạm sạc
                </h3>
                
              </div>
              <button
                onClick={() => {
                  if (isCreatingEndpoint) {
                    setIsCreatingEndpoint(false);
                    onCancelEndpointDraft();
                    return;
                  }
                  startEndpointDraft(formEpType);
                }}
                className="py-1 px-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-bold flex items-center gap-1 transition shadow-sm"
              >
                {isCreatingEndpoint ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{isCreatingEndpoint ? 'Đóng' : 'Thêm'}</span>
              </button>
            </div>

            {onToggleSafeArea && (
              <div className={`rounded-xl border p-3 space-y-2 ${isSafeAreaEnabled ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200 bg-white'}`}>
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <span className="flex items-start gap-2">
                    <Shield className={`w-4 h-4 mt-0.5 shrink-0 ${isSafeAreaEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span>
                      <span className="block text-xs font-bold text-slate-800">{isVI ? 'Vùng an toàn đặt điểm' : 'Endpoint safe area'}</span>
                      <span className="block text-[10px] leading-snug text-slate-500">
                        {isVI
                          ? `Chỉ cho đặt điểm cách tường/vùng chưa quét ≥ ${SAFE_CLEARANCE_M} m trên bản đồ quét gốc, để robot xoay tại điểm mà không bị dừng khẩn cấp.`
                          : `Only allow endpoints ≥ ${SAFE_CLEARANCE_M} m from walls/unmapped space on the raw map, so the robot can turn there without an emergency stop.`}
                      </span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={isVI ? 'Bật vùng an toàn đặt điểm' : 'Enable endpoint safe area'}
                    checked={isSafeAreaEnabled}
                    onChange={(e) => onToggleSafeArea(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 rounded cursor-pointer shrink-0"
                  />
                </label>
                {isSafeAreaEnabled && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600 pl-6">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/60" />{isVI ? 'Đặt được' : 'Allowed'}</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500/60" />{isVI ? `Quá sát (< ${SAFE_CLEARANCE_M} m)` : `Too close (< ${SAFE_CLEARANCE_M} m)`}</span>
                    {!clearanceField && <span className="text-amber-700">{isVI ? 'Đang chờ ảnh bản đồ…' : 'Waiting for the map image…'}</span>}
                    <span className="basis-full text-slate-400">{isVI ? 'Lớp màu hiện ở chế độ Bản đồ quét.' : 'Shown in Robot Map view.'}</span>
                  </div>
                )}
              </div>
            )}

            {/* Create Endpoint Form */}
            {(isCreatingEndpoint || editingEndpoint) && (
              <form onSubmit={handleSubmitEndpoint} className="bg-white border border-sky-400/80 rounded-xl p-3 space-y-2.5 shadow-md animate-in fade-in duration-200">
                <div className="text-[11px] font-bold text-sky-700 uppercase font-mono border-b border-slate-100 pb-1.5">
                  {editingEndpoint ? (isVI ? 'Chỉnh sửa điểm dừng' : 'Edit waypoint') : (isVI ? '+ Thêm điểm dừng mới' : '+ Add new waypoint')}
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">
                    {isVI ? 'Tên điểm' : 'Point Name'}
                  </label>
                  <input
                    type="text"
                    value={formEpName}
                    onChange={(e) => setFormEpName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:bg-white outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">
                    {isVI ? 'Loại điểm' : 'Point Type'}
                  </label>
                  <select
                    value={formEpType}
                    onChange={event => setFormEpType(event.target.value as EndpointType)}
                    className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none"
                  >
                    <option value="WAYPOINT">{isVI ? 'Điểm đến' : 'Waypoint'}</option>
                    <option value="CHARGER">{isVI ? 'Trạm sạc' : 'Charging Station'}</option>
                    <option value="PARK">{isVI ? 'Điểm đỗ / chờ' : 'Parking / Standby'}</option>
                    <option value="EXIT">{isVI ? 'Lối thoát / Cửa ra vào' : 'Exit / Doorway'}</option>
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
                  <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                    <span className="text-slate-500 block">X (m):</span>
                    <input type="number" step="0.1" value={formEpX} onChange={(e) => {
                      const x = Number(e.target.value);
                      setFormEpX(x);
                      onDraftEndpointPositionChange({ x, y: formEpY });
                    }} className="w-full bg-transparent text-slate-900 font-bold outline-none" />
                  </div>
                  <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                    <span className="text-slate-500 block">Y (m):</span>
                    <input type="number" step="0.1" value={formEpY} onChange={(e) => {
                      const y = Number(e.target.value);
                      setFormEpY(y);
                      onDraftEndpointPositionChange({ x: formEpX, y });
                    }} className="w-full bg-transparent text-slate-900 font-bold outline-none" />
                  </div>
                  <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                    <span className="text-slate-500 block">{isVI ? 'Hướng (°):' : 'Angle (°):'}</span>
                    <input
                      type="number"
                      step="1"
                      value={Math.round(((formEpYaw * 180 / Math.PI) % 360 + 360) % 360)}
                      onChange={(e) => {
                        const deg = Number(e.target.value);
                        const rad = Math.atan2(Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180));
                        setFormEpYaw(rad);
                        onDraftEndpointYawChange?.(rad);
                      }}
                      className="w-full bg-transparent text-slate-900 font-bold outline-none"
                    />
                  </div>
                </div>

                {/* Real-time White Area Occupancy Validation */}
                {mapGeometry && (
                  <div className="pt-0.5">
                    {(() => {
                      const curX = draftEndpointPosition?.x ?? formEpX;
                      const curY = draftEndpointPosition?.y ?? formEpY;
                      const val = validateEndpointPlacement(mapGeometry, mapPixelBuffer ?? null, activeClearance, curX, curY, isVI);
                      if (val.valid) {
                        return (
                          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            <span>
                              {activeClearance
                                ? (isVI ? `✓ Vị trí hợp lệ (trong vùng an toàn ≥ ${SAFE_CLEARANCE_M} m)` : `✓ Valid position (inside the ≥ ${SAFE_CLEARANCE_M} m safe area)`)
                                : (isVI ? '✓ Vị trí hợp lệ (bên trong bản đồ)' : '✓ Valid position (white area)')}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                          <span className="leading-tight">{val.message}</span>
                        </div>
                      );
                    })()}
                  </div>
                )}
                
                <div className={editingEndpoint ? 'grid grid-cols-[auto_1fr] gap-2' : ''}>
                  {editingEndpoint && <button
                    type="button"
                    onClick={() => {
                      onSelectEndpoint(null);
                      onCancelEndpointDraft();
                    }}
                    disabled={isSaving}
                    className="px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded text-xs font-bold transition cursor-pointer"
                  >Hủy</button>}
                  {(() => {
                    const pointCheck = mapGeometry ? validateEndpointPlacement(
                      mapGeometry,
                      mapPixelBuffer ?? null,
                      activeClearance,
                      draftEndpointPosition?.x ?? formEpX,
                      draftEndpointPosition?.y ?? formEpY,
                      isVI
                    ) : null;
                    const isPointValid = !pointCheck || pointCheck.valid;
                    return (
                      <button
                        type="submit"
                        disabled={isSaving || !draftEndpointPosition || !isPointValid}
                        className={`w-full py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition mt-2 shadow-sm ${
                          !isPointValid
                            ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                            : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                        }`}
                        title={!isPointValid ? (pointCheck?.message || (isVI ? 'Điểm phải nằm trong khu vực thông thoáng của bản đồ' : 'Waypoint must be placed in white area')) : undefined}
                      >
                        {isSaving ? 'Đang lưu...' : editingEndpoint ? 'Lưu thay đổi' : 'Lưu điểm'}
                      </button>
                    );
                  })()}
                </div>
              </form>
            )}

            {/* Endpoints List */}
            <div className="space-y-2">
              {backendEndpoints.map((ep) => {
                const isSelected = selectedEndpointId === ep.endpointId;
                const epClearance = activeClearance && mapGeometry ? clearanceAt(activeClearance, mapGeometry, ep.x, ep.y) : null;
                const isTooClose = epClearance !== null && !isSafeClearance(epClearance);
                return (
                  <div
                    key={ep.endpointId}
                    onClick={() => onSelectEndpoint(isSelected ? null : ep.endpointId)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition flex items-start justify-between gap-2 shadow-sm ${
                      isSelected
                        ? 'bg-sky-50 border-sky-500 shadow-md ring-1 ring-sky-400/50'
                        : 'bg-white border-slate-200 hover:bg-slate-50/80 text-slate-700'
                    }`}
                  >
                    <div className="space-y-1 truncate">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span className="font-bold text-slate-900 truncate">{ep.name}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                        <span className={`px-1.5 py-0.5 rounded font-bold ${ep.endpointType === 'CHARGER' ? 'bg-emerald-50 text-emerald-700' : ep.endpointType === 'PARK' ? 'bg-amber-50 text-amber-700' : ep.endpointType === 'EXIT' ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700'}`}>{ep.endpointType === 'CHARGER' ? (isVI ? 'Trạm sạc' : 'Charger') : ep.endpointType === 'PARK' ? (isVI ? 'Điểm đỗ' : 'Park') : ep.endpointType === 'EXIT' ? (isVI ? 'Lối thoát' : 'Exit') : (isVI ? 'Điểm đến' : 'Waypoint')}</span>
                        {ep.navigationBlocked ? <span className="px-1.5 py-0.5 rounded font-bold bg-rose-100 text-rose-800">{isVI ? 'Nằm trong vùng cấm' : 'Inside keep-out area'}</span> : null}
                        <span className="text-slate-800 font-medium">[{ep.x.toFixed(2)}m, {ep.y.toFixed(2)}m]</span>
                      </div>
                      {isTooClose && (
                        <div
                          className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700"
                          title={isVI ? `Robot có thể bị dừng khẩn cấp khi xoay tại điểm này. Kéo điểm vào vùng xanh.` : 'The robot may emergency-stop while turning here. Drag it into the green area.'}
                        >
                          {isVI ? `Sát tường ${epClearance.toFixed(2)} m < ${SAFE_CLEARANCE_M} m` : `Near wall ${epClearance.toFixed(2)} m < ${SAFE_CLEARANCE_M} m`}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEndpointToDelete(ep);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 transition rounded hover:bg-red-50 cursor-pointer"
                        title="Xóa điểm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {backendEndpoints.length === 0 && (
                <div className="text-center py-6 text-slate-400 text-xs font-mono border border-dashed border-slate-200 rounded-xl bg-white">
                  Chưa có điểm nào được lưu.
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 3: TÙY CHỌN HIỂN THỊ & LỚP (LAYERS)
            ========================================================================= */}
        {activeTab === 'layers' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Chế độ & Lớp bản đồ
              </h3>
              
            </div>

            {/* Layer Toggles */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">Các chi tiết bản đồ</span>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <span className="text-xs text-slate-800 font-medium">Thước đo kích thước phòng (m)</span>
                <input
                  type="checkbox"
                  checked={showDimensions}
                  onChange={(e) => setShowDimensions(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <span className="text-xs text-slate-800 font-medium">{isVI ? 'Lưới đo khoảng cách (mét)' : 'Metric distance grid'}</span>
                <input
                  type="checkbox"
                  checked={showMetricGrid}
                  onChange={(e) => setShowMetricGrid(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <div>
                  <span className="text-xs text-slate-800 font-medium block">{isVI ? 'Khu vực trong nhà' : 'Rooms & Zones'}</span>
                  <span className="text-[10px] text-slate-400">{isVI ? `Hiển thị ranh giới các vùng (${backendZones.length})` : `Show room and zone boundaries (${backendZones.length})`}</span>
                </div>
                <input
                  type="checkbox"
                  checked={showZones}
                  onChange={(e) => setShowZones && setShowZones(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </label>

              {setShowZoneLabels && (
                <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                  <div>
                    <span className="text-xs text-slate-800 font-medium block">{isVI ? 'Tên khu vực' : 'Zone names'}</span>
                    <span className="text-[10px] text-slate-400">{isVI ? 'Hiện tên và diện tích; tắt để chỉ giữ viền vùng' : 'Show zone name & area; hover or click to preview'}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showZoneLabels}
                    onChange={(e) => setShowZoneLabels(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                  />
                </label>
              )}

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <div>
                  <span className="text-xs text-slate-800 font-medium block">{isVI ? 'Điểm đến & Trạm sạc' : 'Waypoints & Chargers'}</span>
                  <span className="text-[10px] text-slate-400">{isVI ? `Hiển thị điểm dừng và hướng mặt Robot (${backendEndpoints.length})` : `Show stop points and robot heading (${backendEndpoints.length})`}</span>
                </div>
                <input
                  type="checkbox"
                  checked={showEndpoints}
                  onChange={(e) => setShowEndpoints && setShowEndpoints(e.target.checked)}
                  className="w-4 h-4 accent-rose-600 rounded cursor-pointer"
                />
              </label>

              {setShowEndpointLabels && (
                <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                  <div>
                    <span className="text-xs text-slate-800 font-medium block">{isVI ? 'Tên điểm đến' : 'Point names'}</span>
                    <span className="text-[10px] text-slate-400">{isVI ? 'Hiện tên gọn dưới mỗi điểm; tắt để chỉ giữ biểu tượng' : 'Show compact name pill; hover always previews'}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showEndpointLabels}
                    onChange={(e) => setShowEndpointLabels(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                  />
                </label>
              )}

              {onToggleSafeArea && (
                <label className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer shadow-sm transition ${isSafeAreaEnabled ? 'border-emerald-300 bg-emerald-50/60 hover:bg-emerald-50' : 'bg-white border-slate-200 hover:bg-slate-50'}`}>
                  <div className="flex items-start gap-2">
                    <Shield className={`w-4 h-4 mt-0.5 shrink-0 ${isSafeAreaEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <div>
                      <span className="text-xs text-slate-800 font-medium block">{isVI ? `Vùng an toàn đặt điểm (≥ ${SAFE_CLEARANCE_M} m)` : `Safe area (≥ ${SAFE_CLEARANCE_M} m)`}</span>
                      <span className="text-[10px] text-slate-400">
                        {isVI
                          ? 'Tô xanh/đỏ trên bản đồ quét; tránh đặt điểm quá sát tường'
                          : 'Green/red overlay on Robot map; prevents points too close to walls'}
                      </span>
                      {isSafeAreaEnabled && !clearanceField && (
                        <span className="block text-[10px] text-amber-700">{isVI ? 'Đang chờ ảnh bản đồ…' : 'Waiting for the map image…'}</span>
                      )}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={isVI ? 'Bật vùng an toàn đặt điểm' : 'Enable safe area'}
                    checked={isSafeAreaEnabled}
                    onChange={(e) => onToggleSafeArea(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                  />
                </label>
              )}

              {setShowCoordinateHud && (
                <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                  <div>
                    <span className="text-xs text-slate-800 font-medium block">{isVI ? 'Thanh thông tin Robot' : 'Robot status bar'}</span>
                    <span className="text-[10px] text-slate-400">{isVI ? 'Hiển thị vị trí và trạng thái Robot ở góc dưới' : 'Show robot position and status bar at bottom'}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showCoordinateHud}
                    onChange={(e) => setShowCoordinateHud(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                  />
                </label>
              )}
            </div>
          </div>
        )}


      </div>

      {/* Delete Confirmation Modals */}
      <DeleteZoneModal
        isOpen={zoneToDelete !== null}
        zone={zoneToDelete}
        houseName={houseName}
        onClose={() => setZoneToDelete(null)}
        onConfirmDelete={onDeleteZone}
      />

      <DeleteEndpointModal
        isOpen={endpointToDelete !== null}
        endpoint={endpointToDelete}
        houseName={houseName}
        onClose={() => setEndpointToDelete(null)}
        onConfirmDelete={onDeleteEndpoint}
      />

      <UnsavedDraftModal
        isOpen={unsavedModal !== null && unsavedModal.isOpen}
        targetType={unsavedModal?.targetType || 'zone'}
        onClose={() => setUnsavedModal(null)}
        onConfirmDiscard={() => {
          if (unsavedModal?.pendingAction) {
            unsavedModal.pendingAction();
          }
          setUnsavedModal(null);
        }}
      />
    </aside>
  );
};
