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
  Settings2
} from 'lucide-react';
import { 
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
import { MapLifecyclePanel } from './MapLifecyclePanel';
import { ZoneEndpointOrderPanel } from '../../patrol/ZoneEndpointOrderPanel';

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
  onStartEndpointDraft: () => void;
  onCancelEndpointDraft: () => void;
  onDraftEndpointPositionChange: (position: { x: number; y: number }) => void;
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
  showEndpoints?: boolean;
  setShowEndpoints?: (show: boolean) => void;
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
}

export const RealisticMappingSidebar: React.FC<RealisticMappingSidebarProps> = ({
  backendMap,
  catalogItem = MAPS_CATALOG[DEFAULT_MAP_KEY],
  houseName = 'House A',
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
  onStartEndpointDraft,
  onCancelEndpointDraft,
  onDraftEndpointPositionChange,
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
  showEndpoints = true,
  setShowEndpoints,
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
  onMapDeleted
}) => {
  const { isVI } = useAppTranslation();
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

  useEffect(() => {
    if (!editingZone) return;
    setActiveTab('zones');
    onViewModeChange?.('configure');
    setIsCreatingZone(false);
    setFormZoneKey(editingZone.zoneKey);
    setFormZoneName(editingZone.name);
    setFormZoneType(editingZone.zoneType || 'KEEP_OUT');
    setFormWallFollowing(editingZone.wallFollowingEnabled);
  }, [editingZone?.zoneId, onViewModeChange]);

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
  const [formEpName, setFormEpName] = useState('Điểm Dừng Mới');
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
  }, [editingEndpoint?.endpointId]);

  // Submit Zone
  const handleSubmitZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = formZoneKey.trim().toUpperCase() || `ZONE_${Date.now().toString().slice(-4)}`;
    const name = formZoneName.trim() || 'Khu Vực Mới';
    if (!draftZonePolygon || draftZonePolygon.length !== 4) {
      onToast('Hãy thêm vùng trên bản đồ trước khi lưu.');
      return;
    }

    try {
      if (editingZone) {
        await onUpdateZone(editingZone.zoneId, {
          name,
          zoneType: formZoneType,
          frameId: editingZone.frameId || 'map',
          wallFollowingEnabled: formWallFollowing,
          polygon: draftZonePolygon
        });
      } else {
        await onCreateZone({
          zoneKey: key,
          name,
          zoneType: formZoneType,
          frameId: 'map',
          wallFollowingEnabled: formWallFollowing,
          polygon: draftZonePolygon
        });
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
    // Clear any active endpoint draft completely
    if (isCreatingEndpoint || draftEndpointPosition) {
      setIsCreatingEndpoint(false);
      onCancelEndpointDraft();
    }
    const existingKeys = new Set(backendZones.map(zone => zone.zoneKey.toUpperCase()));
    let nextNumber = backendZones.length + 1;
    while (existingKeys.has(`ZONE_${String(nextNumber).padStart(2, '0')}`)) nextNumber += 1;
    const key = `ZONE_${String(nextNumber).padStart(2, '0')}`;
    const defaultName = zoneType === 'KEEP_OUT' ? `Khu vực cấm ${nextNumber}` : zoneType === 'SPEED' ? `Khu vực giới hạn tốc độ ${nextNumber}` : `Khu vực cấm dừng ${nextNumber}`;
    setFormZoneKey(key);
    setFormZoneType(zoneType);
    setFormZoneName(defaultName);
    setFormWallFollowing(false);
    initialZoneSnapshot.current = {
      name: defaultName,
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
      }
    }
    performStartZoneDraft(zoneType);
  };

  const handleCancelZoneEdit = () => {
    setIsCreatingZone(false);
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
    const key = formEpKey.trim().toUpperCase() || `EP_${Date.now().toString().slice(-4)}`;
    const name = formEpName.trim() || 'Điểm Dừng Mới';

    try {
      const x = draftEndpointPosition?.x ?? formEpX;
      const y = draftEndpointPosition?.y ?? formEpY;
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
          endpointKey: key,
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
    // Clear any active zone draft completely
    if (isCreatingZone || draftZonePolygon) {
      setIsCreatingZone(false);
      onCancelZoneDraft();
    }
    const existingKeys = new Set(backendEndpoints.map(endpoint => endpoint.endpointKey.toUpperCase()));
    let nextNumber = backendEndpoints.length + 1;
    while (existingKeys.has(`EP_${String(nextNumber).padStart(2, '0')}`)) nextNumber += 1;
    const key = `EP_${String(nextNumber).padStart(2, '0')}`;
    const defaultName = endpointType === 'CHARGER' ? `Trạm sạc ${nextNumber}` : endpointType === 'PARK' ? `Điểm đỗ ${nextNumber}` : `Điểm đến ${nextNumber}`;
    setFormEpKey(key);
    setFormEpType(endpointType);
    setFormEpName(defaultName);
    setFormEpYaw(0.0);
    initialEpSnapshot.current = {
      name: defaultName,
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
          {/* Tab 1: Navigation is only shown outside map configuration. */}
          {activeViewMode === 'navigate' && <button
            onClick={() => {
              setActiveTab('navigate');
              if (onViewModeChange) onViewModeChange('navigate');
            }}
            className={`relative flex-1 py-2 px-1 rounded-xl transition flex items-center justify-center cursor-pointer ${
              activeTab === 'navigate'
                ? 'text-sky-600 bg-white shadow-xs font-bold ring-1 ring-slate-200'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
            }`}
            title="Điều hướng & Giám sát robot"
          >
            <Navigation className="w-4 h-4" />
          </button>}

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
        {activeTab === 'management' && <MapLifecyclePanel map={backendMap} isOwner={isOwner} isDemoSelected={isDemoSelected} onMapUpdated={map => onMapUpdated?.(map)} onMapDeleted={() => onMapDeleted?.()} onToast={onToast} />}
        {/* =========================================================================
            TAB 0: ĐIỀU HƯỚNG & GIÁM SÁT ROBOT (NAVIGATE)
            ========================================================================= */}
        {activeTab === 'navigate' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {/* Robot Status Card */}
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center font-bold">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900">HSMIBot Sentry</div>
                    <div className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>ROS2 Connected</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-black text-slate-800">
                    {telemetry?.battery != null ? `${Math.round(telemetry.battery)}%` : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-medium">Pin Li-Ion</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] pt-1.5 border-t border-slate-100">
                <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Tọa độ Robot:</span>
                  <span className="font-mono font-bold text-slate-800 text-[11px]">
                    [{robotPose?.x.toFixed(2) ?? '1.61'}, {robotPose?.y.toFixed(2) ?? '0.55'}]m
                  </span>
                </div>
                <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Vị trí phòng:</span>
                  <span className="font-bold text-sky-700 truncate block text-[11px]">
                    {currentRoomName}
                  </span>
                </div>
              </div>
            </div>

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
                  <p className="mt-1 font-mono text-[10px] text-slate-500">
                    {selectedZone ? selectedZone.zoneKey : editingEndpoint?.endpointKey}
                  </p>
                  {selectedZone && <p className="mt-1 text-[10px] text-slate-500">{selectedZone.polygon.length} {isVI ? 'đỉnh vùng' : 'polygon points'} · {selectedZone.wallFollowingEnabled ? (isVI ? 'Bám tường' : 'Wall following') : (isVI ? 'Di chuyển tự do' : 'Free movement')}</p>}
                  {editingEndpoint && <p className="mt-1 font-mono text-[10px] text-slate-500">[{editingEndpoint.x.toFixed(2)}m, {editingEndpoint.y.toFixed(2)}m] · {editingEndpoint.yaw.toFixed(2)} rad</p>}
                </div>
              </div>
              <button type="button" onClick={() => onViewModeChange?.('configure')} className="mt-3 w-full rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700">
                {isVI ? 'Mở cấu hình bản đồ để chỉnh sửa' : 'Open map configuration to edit'}
              </button>
            </div>}

            {/* Layer visibility controls are available in configuration only. */}
            {activeViewMode === 'configure' && <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-600" />
                  <span>Lớp Hiển Thị Bản Đồ</span>
                </span>
                <span className="text-[10px] text-slate-400 font-medium">Bật / Tắt lớp</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {/* Zone Toggle Button */}
                <button
                  type="button"
                  onClick={() => setShowZones && setShowZones(!showZones)}
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer group ${
                    showZones
                      ? 'bg-sky-50/80 border-sky-300 text-sky-900 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                  }`}
                  title={showZones ? 'Nhấp để ẩn các khu vực / phòng trên bản đồ' : 'Nhấp để hiển thị các khu vực / phòng trên bản đồ'}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <Compass className={`w-4 h-4 ${showZones ? 'text-sky-600' : 'text-slate-400'}`} />
                    {showZones ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-sky-700 bg-sky-100/90 px-1.5 py-0.5 rounded-md">
                        <Eye className="w-3 h-3" /> BẬT
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-200/80 px-1.5 py-0.5 rounded-md">
                        <EyeOff className="w-3 h-3" /> TẮT
                      </span>
                    )}
                  </div>
                  <div>
                    <span className={`text-xs font-bold block ${showZones ? 'text-sky-950' : 'text-slate-600'}`}>
                      Khu vực (Zones)
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {backendZones.length} khu vực
                    </span>
                  </div>
                </button>

                {/* Endpoint Toggle Button */}
                <button
                  type="button"
                  onClick={() => setShowEndpoints && setShowEndpoints(!showEndpoints)}
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer group ${
                    showEndpoints
                      ? 'bg-rose-50/80 border-rose-300 text-rose-900 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                  }`}
                  title={showEndpoints ? 'Nhấp để ẩn các điểm đến & trạm sạc trên bản đồ' : 'Nhấp để hiển thị các điểm đến & trạm sạc trên bản đồ'}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <Target className={`w-4 h-4 ${showEndpoints ? 'text-rose-600' : 'text-slate-400'}`} />
                    {showEndpoints ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100/90 px-1.5 py-0.5 rounded-md">
                        <Eye className="w-3 h-3" /> BẬT
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-200/80 px-1.5 py-0.5 rounded-md">
                        <EyeOff className="w-3 h-3" /> TẮT
                      </span>
                    )}
                  </div>
                  <div>
                    <span className={`text-xs font-bold block ${showEndpoints ? 'text-rose-950' : 'text-slate-600'}`}>
                      Điểm đến (Points)
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {backendEndpoints.length} điểm đích
                    </span>
                  </div>
                </button>
              </div>
            </div>}

            {/* Active Nav Goal Card */}
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-rose-500" />
                  <span>Mục Tiêu Điều Hướng</span>
                </h4>
                {navGoal && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                    Active
                  </span>
                )}
              </div>

              {navGoal ? (
                <div className="space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-200 text-xs">
                    <div className="flex items-center justify-between text-rose-900 font-bold mb-1">
                      <span>Tọa độ đích:</span>
                      <span className="font-mono font-bold">[{navGoal.x.toFixed(2)}, {navGoal.y.toFixed(2)}]m</span>
                    </div>
                    <div className="text-[11px] text-rose-700 flex items-center justify-between">
                      <span>Khoảng cách ước tính:</span>
                      <span className="font-mono font-bold">
                        {Math.hypot(navGoal.x - (robotPose?.x ?? 0), navGoal.y - (robotPose?.y ?? 0)).toFixed(2)} m
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        onToast('🚀 Đang gửi lệnh điều hướng Nav2 tới Robot qua ROS2 cmd_vel topic...');
                      }}
                      className="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Gửi Lệnh Đi</span>
                    </button>
                    <button
                      onClick={() => {
                        if (onSetNavGoal) onSetNavGoal(null);
                        onToast('Đã hủy mục tiêu điều hướng.');
                      }}
                      className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-2.5 space-y-2">
                  <p className="text-xs text-slate-500">Chưa có mục tiêu. Nhấp vào bản đồ hoặc chọn phòng dưới đây.</p>
                  <button
                    onClick={onActivateTargetTool}
                    className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-rose-500" />
                    <span>Chấm điểm trên bản đồ</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Room Dispatch List */}
            {backendZones.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono">
                  Điều Hướng Nhanh Tới Phòng
                </h4>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {backendZones.map(z => {
                    const centerX = z.polygon.reduce((acc, p) => acc + p.x, 0) / z.polygon.length;
                    const centerY = z.polygon.reduce((acc, p) => acc + p.y, 0) / z.polygon.length;
                    return (
                      <button
                        key={z.zoneId}
                        onClick={() => {
                          if (onSetNavGoal) {
                            onSetNavGoal({ x: Math.round(centerX * 100) / 100, y: Math.round(centerY * 100) / 100, heading: 0 });
                          }
                          onToast(`🎯 Đã chọn mục tiêu: ${z.name}`);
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
                          Tới đây
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Return to Dock Base & Patrol */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => {
                  const dock = backendEndpoints.find(e => e.name.toLowerCase().includes('sạc') || e.endpointKey.toLowerCase().includes('dock'));
                  const x = dock ? Number(dock.x) : 1.61;
                  const y = dock ? Number(dock.y) : 0.55;
                  if (onSetNavGoal) onSetNavGoal({ x, y, heading: 0 });
                  onToast('⚡ Đã gửi lệnh robot tự động quay về trạm sạc Dock Base!');
                }}
                className="p-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl text-left transition cursor-pointer group"
              >
                <Zap className="w-4 h-4 text-amber-600 mb-1" />
                <div className="text-xs font-bold text-amber-900">Về Trạm Sạc</div>
                <div className="text-[10px] text-amber-700">Dock Base ⚡</div>
              </button>

              <button
                onClick={() => {
                  onToast('🛡️ Đã kích hoạt tuần tra toàn bộ các phòng trong ngôi nhà!');
                }}
                className="p-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-left transition cursor-pointer group"
              >
                <Shield className="w-4 h-4 text-sky-600 mb-1" />
                <div className="text-xs font-bold text-sky-900">Tuần Tra Toàn Nhà</div>
                <div className="text-[10px] text-sky-700">Auto Patrol 🛡️</div>
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 1: KHU VỰC (ZONES)
            ========================================================================= */}
        {activeTab === 'zones' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono">
                  Danh Sách Khu Vực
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
                  <span>{editingZone ? 'Chỉnh Sửa Vùng Robot' : '+ Tạo Vùng Mới Cho Robot'}</span>
                  <span className="text-[9px] text-slate-400">Khung: map</span>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Mã Vùng (zoneKey)</label>
                  <input
                    type="text"
                    value={formZoneKey}
                    onChange={(e) => setFormZoneKey(e.target.value.toUpperCase())}
                    readOnly={Boolean(editingZone)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 font-mono focus:border-sky-500 focus:bg-white outline-none"
                    placeholder="ZONE_BALCONY"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Tên Hiển Thị</label>
                  <input
                    type="text"
                    value={formZoneName}
                    onChange={(e) => setFormZoneName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:bg-white outline-none"
                    placeholder="Ban công trước"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Loại vùng</label>
                  <select value={formZoneType} onChange={event => setFormZoneType(event.target.value as ZoneType)} className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none">
                    <option value="KEEP_OUT">KEEP_OUT · Khu vực cấm vào</option>
                    <option value="SPEED">SPEED · Khu vực giới hạn tốc độ</option>
                    <option value="NO_STOP">NO_STOP · Khu vực cấm dừng</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={formWallFollowing}
                    onChange={(e) => setFormWallFollowing(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                  />
                  <span className="text-xs text-slate-700 font-medium">Bám tường tuần tra (Wall Following)</span>
                </label>

                <div className="rounded-lg border border-sky-100 bg-sky-50 px-2.5 py-2 text-[10px] text-sky-800 space-y-1.5">
                  <p className="font-semibold">Kéo vùng trên bản đồ để di chuyển.</p>
                  <p>Kéo 4 góc để đổi kích thước, kéo nút tròn phía trên để xoay.</p>
                  <div className="flex items-center justify-between border-t border-sky-100 pt-1.5 font-mono tabular-nums">
                    <span>{draftWidth.toFixed(2)} × {draftHeight.toFixed(2)} m</span>
                    <span>{draftAngle.toFixed(0)}°</span>
                  </div>
                </div>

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
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-bold">{z.zoneKey}</span>
                          <span className="text-emerald-700 font-bold">{area.toFixed(1)} m²</span>
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700 font-semibold">{z.zoneType === 'SPEED' ? 'Giới hạn tốc độ' : z.zoneType === 'NO_STOP' ? 'Cấm dừng' : 'Cấm vào'}</span>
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
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono">
                  Điểm Đích / Waypoints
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

            {/* Create Endpoint Form */}
            {(isCreatingEndpoint || editingEndpoint) && (
              <form onSubmit={handleSubmitEndpoint} className="bg-white border border-sky-400/80 rounded-xl p-3 space-y-2.5 shadow-md animate-in fade-in duration-200">
                <div className="text-[11px] font-bold text-sky-700 uppercase font-mono border-b border-slate-100 pb-1.5">
                  {editingEndpoint ? 'Chỉnh Sửa Điểm Điều Hướng' : '+ Thêm Điểm Điều Hướng Mới'}
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Mã Điểm (endpointKey)</label>
                  <input
                    type="text"
                    value={formEpKey}
                    onChange={(e) => setFormEpKey(e.target.value.toUpperCase())}
                    readOnly={Boolean(editingEndpoint)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 font-mono focus:border-sky-500 focus:bg-white outline-none"
                    placeholder="EP_LAB_BENCH"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Tên Điểm</label>
                  <input
                    type="text"
                    value={formEpName}
                    onChange={(e) => setFormEpName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:bg-white outline-none"
                    placeholder="Bàn thiết bị 01"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600">Loại điểm</label>
                  <select value={formEpType} onChange={event => setFormEpType(event.target.value as EndpointType)} className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none">
                    <option value="WAYPOINT">WAYPOINT · Điểm đến</option>
                    <option value="CHARGER">CHARGER · Trạm sạc</option>
                    <option value="PARK">PARK · Điểm đỗ / chờ</option>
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
                    <span className="text-slate-500 block">Yaw (rad):</span>
                    <input type="number" step="0.1" value={formEpYaw} onChange={(e) => setFormEpYaw(Number(e.target.value))} className="w-full bg-transparent text-slate-900 font-bold outline-none" />
                  </div>
                </div>

                <p className="text-[10px] text-sky-700">Kéo chấm màu đỏ trên bản đồ để đặt vị trí endpoint.</p>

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
                  <button
                    type="submit"
                    disabled={isSaving || !draftEndpointPosition}
                    className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-bold flex items-center justify-center gap-1.5 transition mt-2 cursor-pointer shadow-sm"
                  >
                    {isSaving ? 'Đang lưu...' : editingEndpoint ? 'Lưu thay đổi' : 'Lưu điểm'}
                  </button>
                </div>
              </form>
            )}

            {/* Endpoints List */}
            <div className="space-y-2">
              {backendEndpoints.map((ep) => {
                const isSelected = selectedEndpointId === ep.endpointId;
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
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-bold">{ep.endpointKey}</span>
                        <span className={`px-1.5 py-0.5 rounded font-bold ${ep.endpointType === 'CHARGER' ? 'bg-emerald-50 text-emerald-700' : ep.endpointType === 'PARK' ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700'}`}>{ep.endpointType === 'CHARGER' ? 'Trạm sạc' : ep.endpointType === 'PARK' ? 'Điểm đỗ' : 'Điểm đến'}</span>
                        <span className="text-slate-800 font-medium">[{ep.x.toFixed(2)}m, {ep.y.toFixed(2)}m]</span>
                      </div>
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
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-mono">
                Chế Độ & Lớp Bản Đồ
              </h3>
              
            </div>

            {/* Layer Toggles */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-600 font-mono">Các Chi Tiết Bản Đồ</span>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <div>
                  <span className="text-xs text-slate-800 font-medium block">Vật cản từ LiDAR (Obstacles)</span>
                  <span className="text-[10px] text-slate-400">Khối vuông / chữ nhật vật thể phát hiện</span>
                </div>
                <input
                  type="checkbox"
                  checked={showFurniture}
                  onChange={(e) => setShowFurniture(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </label>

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
                <span className="text-xs text-slate-800 font-medium">Lưới toạ độ hệ mét ROS 2</span>
                <input
                  type="checkbox"
                  checked={showMetricGrid}
                  onChange={(e) => setShowMetricGrid(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <div>
                  <span className="text-xs text-slate-800 font-medium block">Khu vực & Phân vùng (Zones)</span>
                  <span className="text-[10px] text-slate-400">Hiển thị đa giác ranh giới và nhãn phòng ({backendZones.length})</span>
                </div>
                <input
                  type="checkbox"
                  checked={showZones}
                  onChange={(e) => setShowZones && setShowZones(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer shadow-sm hover:bg-slate-50 transition">
                <div>
                  <span className="text-xs text-slate-800 font-medium block">Điểm đến & Trạm sạc (Endpoints)</span>
                  <span className="text-[10px] text-slate-400">Hiển thị mốc đích và hướng góc quay Yaw ({backendEndpoints.length})</span>
                </div>
                <input
                  type="checkbox"
                  checked={showEndpoints}
                  onChange={(e) => setShowEndpoints && setShowEndpoints(e.target.checked)}
                  className="w-4 h-4 accent-rose-600 rounded cursor-pointer"
                />
              </label>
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
