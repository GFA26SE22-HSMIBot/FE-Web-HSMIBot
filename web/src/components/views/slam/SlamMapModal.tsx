import React, { useState } from 'react';
import { 
  X, 
  Map as MapIcon, 
  Plus, 
  Check, 
  Trash2, 
  Copy, 
  Building2, 
  Home, 
  Boxes, 
  Radio, 
  Compass, 
  Layers, 
  AlertCircle,
  Calendar,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  BatteryCharging,
  CornerDownRight,
  ExternalLink
} from 'lucide-react';
import { Language } from '../../../types';
import { SlamMap, createNewSlamMapInstance } from './slamMapsData';

interface SlamMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  maps: SlamMap[];
  activeMapId: string;
  onSelectMap: (mapId: string) => void;
  onCreateMap: (newMap: SlamMap) => void;
  onDeleteMap: (mapId: string) => void;
  initialTab?: 'list' | 'create';
}

export const SlamMapModal: React.FC<SlamMapModalProps> = ({
  isOpen,
  onClose,
  lang,
  maps,
  activeMapId,
  onSelectMap,
  onCreateMap,
  onDeleteMap,
  initialTab = 'list'
}) => {
  const isVI = lang === 'vi';
  const [activeTab, setActiveTab] = useState<'list' | 'create'>(initialTab);

  // Form state for creating a new map
  const [newMapName, setNewMapName] = useState('');
  const [newFloor, setNewFloor] = useState('Tầng 1 (Khu A)');
  const [selectedTemplate, setSelectedTemplate] = useState<'blank' | 'warehouse' | 'villa' | 'office'>('blank');
  const [newArea, setNewArea] = useState(480);
  const [formError, setFormError] = useState('');

  if (!isOpen) return null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMapName.trim()) {
      setFormError(isVI ? 'Vui lòng nhập tên bản đồ SLAM' : 'Please enter map name');
      return;
    }

    const newMap = createNewSlamMapInstance(newMapName.trim(), newFloor, selectedTemplate, newArea);
    onCreateMap(newMap);
    setNewMapName('');
    setFormError('');
    setActiveTab('list');
  };

  const getTemplateIcon = (badge: 'industrial' | 'residential' | 'commercial') => {
    switch (badge) {
      case 'residential':
        return <Home className="w-4 h-4 text-emerald-400" />;
      case 'commercial':
        return <Building2 className="w-4 h-4 text-purple-400" />;
      case 'industrial':
      default:
        return <Boxes className="w-4 h-4 text-sky-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div 
        className="relative w-full max-w-4xl bg-[#0F141F] border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] z-10 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0B0F17] flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <MapIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center space-x-2">
                <span>{isVI ? 'Quản Lý & Chuyển Đổi Bản Đồ SLAM' : 'SLAM Map Manager & Switcher'}</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-sky-950 text-sky-400 border border-sky-800">
                  {maps.length} {isVI ? 'bản đồ' : 'maps'}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {isVI 
                  ? 'Chuyển đổi tức thì giữa các bản đồ ROS2 Nav2 hoặc tạo phiên quét SLAM LiDAR mới' 
                  : 'Instantly switch between ROS2 Nav2 Occupancy Grids or start a new SLAM LiDAR session'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Close Button */}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              title={isVI ? "Đóng" : "Close"}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="px-6 border-b border-slate-800/80 bg-[#0D121C] flex items-center space-x-4 shrink-0">
          <button
            onClick={() => setActiveTab('list')}
            className={`py-3 text-xs font-bold transition flex items-center space-x-2 border-b-2 cursor-pointer ${
              activeTab === 'list'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isVI ? `Danh Sách Bản Đồ (${maps.length})` : `Available Maps (${maps.length})`}</span>
          </button>

          <button
            onClick={() => setActiveTab('create')}
            className={`py-3 text-xs font-bold transition flex items-center space-x-2 border-b-2 cursor-pointer ${
              activeTab === 'create'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isVI ? '+ Tạo Bản Đồ SLAM Mới' : '+ Create New SLAM Map'}</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'list' ? (
            /* =========================================================
               TAB 1: MAPS LIST & SWITCHER
               ========================================================= */
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{isVI ? 'Chọn một bản đồ bên dưới để chuyển sang theo dõi và điều hướng:' : 'Click a map below to switch active monitoring and navigation:'}</span>
                <span className="font-mono text-[11px] text-emerald-400 flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>ROS2 Nav2 Map Server Online</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {maps.map((map) => {
                  const isActive = map.id === activeMapId;

                  return (
                    <div
                      key={map.id}
                      onClick={() => {
                        onSelectMap(map.id);
                        onClose();
                      }}
                      className={`group relative rounded-2xl border p-4.5 transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'bg-sky-950/30 border-sky-500 shadow-lg shadow-sky-500/10 ring-1 ring-sky-500/40'
                          : 'bg-[#121826] hover:bg-[#161E30] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {/* Top Row: Badge & Status */}
                      <div>
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center space-x-2">
                            <span className="p-1.5 rounded-lg bg-slate-800 border border-slate-700">
                              {getTemplateIcon(map.badgeType)}
                            </span>
                            <div>
                              <div className="text-[10px] font-mono font-semibold uppercase text-slate-400">
                                {isVI ? map.floorVI : map.floor}
                              </div>
                              <h3 className="text-sm font-bold text-white group-hover:text-sky-300 transition">
                                {isVI ? map.nameVI : map.name}
                              </h3>
                            </div>
                          </div>

                          {isActive ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              <Check className="w-3 h-3" />
                              <span>{isVI ? 'ĐANG SỬ DỤNG' : 'ACTIVE'}</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-500 group-hover:text-sky-400 transition flex items-center space-x-1">
                              <span>{isVI ? 'Nhấp để đổi' : 'Click to load'}</span>
                              <CornerDownRight className="w-3 h-3" />
                            </span>
                          )}
                        </div>

                        {/* Description */}
                        <p className="text-xs text-slate-400 line-clamp-2 mb-3 leading-relaxed">
                          {isVI ? map.descriptionVI : map.description}
                        </p>

                        {/* Mini Blueprint Visual Representation */}
                        <div className="w-full h-24 bg-[#0A0D14] border border-slate-800/80 rounded-xl mb-3 relative overflow-hidden flex items-center justify-center p-2">
                          {/* Grid lines background */}
                          <div 
                            className="absolute inset-0 opacity-15"
                            style={{
                              backgroundImage: 'linear-gradient(#38BDF8 1px, transparent 1px), linear-gradient(90deg, #38BDF8 1px, transparent 1px)',
                              backgroundSize: '16px 16px'
                            }}
                          />
                          {/* Simplified floorplan walls silhouette */}
                          <svg className="w-full h-full text-slate-400 opacity-70" viewBox="0 0 100 100" preserveAspectRatio="none">
                            {map.walls.slice(0, 30).map((w, idx) => (
                              <line
                                key={idx}
                                x1={w.x1}
                                y1={w.y1}
                                x2={w.x2}
                                y2={w.y2}
                                stroke={w.color || (isActive ? '#38BDF8' : '#94A3B8')}
                                strokeWidth={w.thickness || 2}
                                strokeDasharray={w.isVirtual ? '3,3' : 'none'}
                              />
                            ))}
                            {/* Zones silhouette */}
                            {map.keepoutZones.map((kz, idx) => (
                              <rect
                                key={`kz-${idx}`}
                                x={kz.x}
                                y={kz.y}
                                width={kz.w}
                                height={kz.h}
                                fill="#EF4444"
                                opacity="0.3"
                                stroke="#EF4444"
                                strokeWidth="1"
                              />
                            ))}
                            {/* Robot indicator */}
                            <circle
                              cx={map.robotPose.x}
                              cy={map.robotPose.y}
                              r="3.5"
                              fill="#10B981"
                              stroke="#FFFFFF"
                              strokeWidth="1"
                            />
                          </svg>

                          <span className="absolute bottom-1.5 right-2 text-[9px] font-mono text-slate-500 bg-slate-900/80 px-1.5 py-0.5 rounded border border-slate-800">
                            {map.resolution} • {map.areaSqM} m²
                          </span>
                        </div>

                        {/* Badges / Metrics */}
                        <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-mono mb-3">
                          <div className="bg-slate-900/70 p-1.5 rounded-lg border border-slate-800/60">
                            <span className="text-slate-400 block text-[9px]">{isVI ? 'Tường' : 'Walls'}</span>
                            <span className="font-bold text-slate-200">{map.walls.length}</span>
                          </div>
                          <div className="bg-slate-900/70 p-1.5 rounded-lg border border-slate-800/60">
                            <span className="text-slate-400 block text-[9px]">{isVI ? 'Điểm WP' : 'WPs'}</span>
                            <span className="font-bold text-sky-400">{map.waypoints.length}</span>
                          </div>
                          <div className="bg-slate-900/70 p-1.5 rounded-lg border border-slate-800/60">
                            <span className="text-slate-400 block text-[9px]">{isVI ? 'Vùng Cấm' : 'Keepouts'}</span>
                            <span className="font-bold text-red-400">{map.keepoutZones.length}</span>
                          </div>
                          <div className="bg-slate-900/70 p-1.5 rounded-lg border border-slate-800/60">
                            <span className="text-slate-400 block text-[9px]">{isVI ? 'Trạm Sạc' : 'Docks'}</span>
                            <span className="font-bold text-emerald-400">{map.dockStations.length}</span>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Controls */}
                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                        <span className="text-[10px] text-slate-500 font-mono">
                          {isVI ? `Cập nhật: ${map.lastUpdated}` : `Updated: ${map.lastUpdated}`}
                        </span>

                        <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectMap(map.id);
                                onClose();
                              }}
                              className="px-3 py-1.5 bg-[#0284C7] hover:bg-sky-600 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1 shadow-sm"
                            >
                              <span>{isVI ? 'Chuyển Map' : 'Switch Map'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {maps.length > 1 && !isActive && (
                            <button
                              type="button"
                              onClick={() => onDeleteMap(map.id)}
                              className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                              title={isVI ? "Xóa bản đồ này" : "Delete this map"}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* =========================================================
               TAB 2: CREATE NEW SLAM MAPPING SESSION
               ========================================================= */
            <form onSubmit={handleCreateSubmit} className="space-y-6 max-w-2xl mx-auto">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">
                  {isVI ? 'Khởi Tạo Bản Đồ SLAM Mới' : 'Initialize New SLAM Mapping Session'}
                </h3>
                <p className="text-xs text-slate-400">
                  {isVI 
                    ? 'Robot sẽ thiết lập Occupancy Grid mới và sử dụng LiDAR 360° kết hợp Cartographer để ghi nhận các vật cản thực tế.'
                    : 'The robot will generate a fresh Occupancy Grid and record real obstacles via 360° LiDAR and Cartographer.'}
                </p>
              </div>

              {formError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-300 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Map Name Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">
                  {isVI ? 'Tên Bản Đồ (Map Name) *' : 'Map Name *'}
                </label>
                <input
                  type="text"
                  value={newMapName}
                  onChange={(e) => {
                    setNewMapName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder={isVI ? "VD: Tòa Nhà B - Phòng Thí Nghiệm R&D" : "e.g., Building B - R&D Lab"}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                  autoFocus
                />
              </div>

              {/* Floor / Zone Select */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300">
                    {isVI ? 'Tầng / Khu Vực' : 'Floor / Zone'}
                  </label>
                  <select
                    value={newFloor}
                    onChange={(e) => setNewFloor(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="Tầng Trệt (Ground Floor)">{isVI ? 'Tầng Trệt (Ground Floor)' : 'Ground Floor'}</option>
                    <option value="Tầng 1 (Floor 1)">{isVI ? 'Tầng 1 (Floor 1)' : 'Floor 1'}</option>
                    <option value="Tầng 2 (Floor 2)">{isVI ? 'Tầng 2 (Floor 2)' : 'Floor 2'}</option>
                    <option value="Tầng 3 (Floor 3)">{isVI ? 'Tầng 3 (Floor 3)' : 'Floor 3'}</option>
                    <option value="Tầng Hầm B1 (Basement)">{isVI ? 'Tầng Hầm B1 (Basement)' : 'Basement B1'}</option>
                    <option value="Sân Thượng (Rooftop)">{isVI ? 'Sân Thượng (Rooftop)' : 'Rooftop'}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300">
                    {isVI ? 'Diện Tích Dự Kiến (m²)' : 'Estimated Area (m²)'}
                  </label>
                  <input
                    type="number"
                    value={newArea}
                    onChange={(e) => setNewArea(Number(e.target.value))}
                    min={50}
                    max={5000}
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* Template Picker */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300">
                  {isVI ? 'Chọn Mẫu Khởi Tạo (Starting Template)' : 'Starting Template'}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {/* Template: Blank */}
                  <div
                    onClick={() => setSelectedTemplate('blank')}
                    className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                      selectedTemplate === 'blank'
                        ? 'bg-sky-950/40 border-sky-500 ring-1 ring-sky-500'
                        : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <Compass className="w-4 h-4 text-sky-400" />
                      <span className="text-xs font-bold text-white">
                        {isVI ? 'Bản Đồ Trống (Blank SLAM)' : 'Blank SLAM Canvas'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      {isVI ? 'Bắt đầu từ không gian mở, robot tự định vị và quét LiDAR từ đầu.' : 'Fresh open grid for full real-time exploration.'}
                    </p>
                  </div>

                  {/* Template: Warehouse */}
                  <div
                    onClick={() => setSelectedTemplate('warehouse')}
                    className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                      selectedTemplate === 'warehouse'
                        ? 'bg-sky-950/40 border-sky-500 ring-1 ring-sky-500'
                        : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <Boxes className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-bold text-white">
                        {isVI ? 'Kho Logistics & Nhà Xưởng' : 'Warehouse & Logistics'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      {isVI ? 'Sẵn sàng với các làn đường AGV, vùng cấm và kho kệ pallet.' : 'Pre-configured with AGV lanes and storage zones.'}
                    </p>
                  </div>

                  {/* Template: Villa */}
                  <div
                    onClick={() => setSelectedTemplate('villa')}
                    className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                      selectedTemplate === 'villa'
                        ? 'bg-sky-950/40 border-sky-500 ring-1 ring-sky-500'
                        : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <Home className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-white">
                        {isVI ? 'Biệt Thự & Nhà Ở Thông Minh' : 'Smart Villa & Home'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      {isVI ? 'Phòng khách, bếp, sân vườn và cảm biến an toàn cầu thang.' : 'Living room, kitchen island, and patio drop-off guards.'}
                    </p>
                  </div>

                  {/* Template: Office */}
                  <div
                    onClick={() => setSelectedTemplate('office')}
                    className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                      selectedTemplate === 'office'
                        ? 'bg-sky-950/40 border-sky-500 ring-1 ring-sky-500'
                        : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <Building2 className="w-4 h-4 text-purple-400" />
                      <span className="text-xs font-bold text-white">
                        {isVI ? 'Tòa Nhà Văn Phòng Công Sở' : 'Corporate Office Hub'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      {isVI ? 'Bàn làm việc cụm, phòng họp kính và phòng server máy chủ.' : 'Workstations, meeting rooms and restricted server room.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* SLAM Algorithm Info Box */}
              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2.5">
                  <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <div>
                    <div className="font-bold text-slate-200">Google Cartographer 2D / SLAM Toolbox</div>
                    <div className="text-[11px] text-slate-400 font-mono">ROS2 Humble • Occupancy Grid Resolution: 0.05m/cell</div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Ready
                </span>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-800 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
                >
                  {isVI ? 'Hủy Bỏ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-600 transition cursor-pointer flex items-center space-x-2 shadow-lg shadow-sky-600/25 active:scale-95"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isVI ? 'Khởi Tạo & Bắt Đầu Quét Map' : 'Initialize & Start Mapping'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
