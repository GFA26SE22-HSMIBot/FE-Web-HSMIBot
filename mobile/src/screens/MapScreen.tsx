import React, { useState, useEffect, useRef } from 'react';
import { 
  Navigation, 
  MapPin, 
  Bot, 
  Scan, 
  Zap, 
  Edit3, 
  ShieldBan, 
  ArrowRight, 
  Target, 
  X, 
  CheckCircle2,
  Sparkles,
  Sliders,
  Compass,
  Layers,
  ChevronRight,
  RotateCw,
  Activity,
  Maximize2
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile, MapZone, MapWall, Waypoint, RobotPosition } from '../types';
import { mobileTranslations } from '../i18n/translations';
import { INITIAL_MAP_ZONES, INITIAL_MAP_WALLS, INITIAL_WAYPOINTS, INITIAL_ROBOT_POSITION } from '../data/mapDefaults';
import { LidarScanSimulatorModal } from '../components/map/LidarScanSimulatorModal';

interface MapScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  zones?: MapZone[];
  walls?: MapWall[];
  waypoints?: Waypoint[];
  robotPosition?: RobotPosition;
  onNavigateToEdit?: () => void;
  onUpdateRobotPosition?: (pos: RobotPosition) => void;
  onUpdateWaypoints?: (wps: Waypoint[]) => void;
  onSaveNewMapFromScan?: (scannedZones: MapZone[], scannedWalls: MapWall[], scannedWaypoints: Waypoint[]) => void;
}

interface NavDestination {
  x: number;
  y: number;
  name: string;
  type: string;
}

export const MapScreen: React.FC<MapScreenProps> = ({
  user,
  lang,
  zones = INITIAL_MAP_ZONES,
  walls = INITIAL_MAP_WALLS,
  waypoints = INITIAL_WAYPOINTS,
  robotPosition = INITIAL_ROBOT_POSITION,
  onNavigateToEdit,
  onUpdateRobotPosition,
  onUpdateWaypoints,
  onSaveNewMapFromScan
}) => {
  const t = mobileTranslations[lang];

  // LiDAR Scan Simulation Modal State
  const [showLidarSimulator, setShowLidarSimulator] = useState<boolean>(false);

  // Selected Zone Bottom Sheet State
  const [selectedZoneInfo, setSelectedZoneInfo] = useState<MapZone | null>(null);

  // Robot Position & Slow Navigation Motion State
  const [currentRobotPos, setCurrentRobotPos] = useState<RobotPosition>(robotPosition);
  const [navTarget, setNavTarget] = useState<NavDestination | null>(null);
  const [isNavigating, setIsNavigating] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const animationFrameRef = useRef<number | null>(null);
  const navIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Clean up any ongoing robot motion on unmount
  useEffect(() => {
    return () => {
      if (navIntervalRef.current) clearInterval(navIntervalRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, []);

  // When clicking on a zone on map canvas -> Open Bottom Sheet (no gray overlay)
  const handleSelectZone = (zone: MapZone) => {
    setSelectedZoneInfo(zone);
  };

  // Start SLOW navigation to target with real-time dynamic path
  const startSlowNavigationTo = (targetX: number, targetY: number, targetName: string, targetType: string) => {
    if (navIntervalRef.current) clearInterval(navIntervalRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);

    const startX = currentRobotPos.x;
    const startY = currentRobotPos.y;

    const dx = targetX - startX;
    const dy = targetY - startY;
    const distance = Math.hypot(dx, dy);

    if (distance < 1) {
      showToast(lang === 'vi' ? `📍 Robot đã ở tại "${targetName}"` : `📍 Robot is already at "${targetName}"`);
      return;
    }

    // Calculate heading angle in degrees
    const headingDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

    setNavTarget({
      x: targetX,
      y: targetY,
      name: targetName,
      type: targetType
    });
    setIsNavigating(true);

    showToast(
      lang === 'vi'
        ? `${t.robotNavigatingTo} "${targetName}"...`
        : `${t.robotNavigatingTo} "${targetName}"...`
    );

    // Total duration: around 4.5 seconds for slow, realistic robot speed
    const totalDurationMs = 4500;
    const startTime = Date.now();

    navIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / totalDurationMs);

      // Smooth easeInOutQuad easing for realistic acceleration & braking
      const ease = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;

      const newX = startX + dx * ease;
      const newY = startY + dy * ease;

      const updatedPos: RobotPosition = {
        x: Math.round(newX * 10) / 10,
        y: Math.round(newY * 10) / 10,
        heading: (headingDeg + 360) % 360,
        state: targetType === 'dock' && progress > 0.95 ? 'charging' : 'navigating'
      };

      setCurrentRobotPos(updatedPos);
      if (onUpdateRobotPosition) onUpdateRobotPosition(updatedPos);

      if (progress >= 1) {
        if (navIntervalRef.current) clearInterval(navIntervalRef.current);
        setIsNavigating(false);
        setNavTarget(null);
        showToast(
          lang === 'vi'
            ? `✅ ${t.navigationCompleted} (${targetName})`
            : `✅ ${t.navigationCompleted} (${targetName})`
        );
      }
    }, 40); // 25 fps smooth tick
  };

  // Command robot to drive directly to the selected zone from Bottom Sheet
  const handleDriveToSelectedZone = () => {
    if (!selectedZoneInfo) return;

    if (selectedZoneInfo.type === 'restricted') {
      showToast(
        lang === 'vi' 
          ? `⛔ "${selectedZoneInfo.name}" là VÙNG CẤM! Robot không thể di chuyển vào đây.` 
          : `⛔ "${selectedZoneInfo.name}" is RESTRICTED! Robot cannot navigate here.`
      );
      return;
    }

    const targetX = Math.round(selectedZoneInfo.x + selectedZoneInfo.width / 2);
    const targetY = Math.round(selectedZoneInfo.y + selectedZoneInfo.height / 2);

    startSlowNavigationTo(targetX, targetY, selectedZoneInfo.name, selectedZoneInfo.type);
    setSelectedZoneInfo(null);
  };

  // Waypoint Click Navigate
  const handleWaypointNavigate = (wp: Waypoint) => {
    const wpName = lang === 'vi' ? wp.nameVI : wp.nameEN;
    startSlowNavigationTo(wp.x, wp.y, wpName, 'waypoint');
  };

  return (
    <div className="min-h-full p-4 space-y-4 pb-28 select-none bg-slate-50 text-slate-900 relative">
      
      {/* Toast Alert Notification */}
      {toastMessage && (
        <div className="fixed top-14 left-4 right-4 z-50 bg-white/95 border border-blue-200 text-blue-950 px-4 py-3 rounded-2xl shadow-xl shadow-blue-500/10 flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
            <Bot className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold leading-snug flex-1">{toastMessage}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TOP HEADER CONTROLS: QUÉT LẠI BẢN ĐỒ & CHỈNH SỬA BẢN ĐỒ                   */}
      {/* ========================================================================= */}
      <div className="flex items-center justify-between gap-2">
        
        {/* Nút Quét Lại Bản Đồ (Mở UI Quét Mô Phỏng LiDAR SLAM 360°) */}
        <button
          type="button"
          onClick={() => setShowLidarSimulator(true)}
          className="flex-1 py-2.5 px-3 bg-cyan-50 hover:bg-cyan-100 border border-cyan-300 text-cyan-900 font-bold text-xs rounded-2xl shadow-2xs flex items-center justify-center space-x-1.5 transition active:scale-95 cursor-pointer"
        >
          <Scan className="w-4 h-4 text-cyan-600 animate-pulse" />
          <span>{t.rescanMap}</span>
        </button>

        {/* Nút Chuyển sang màn hình Chỉnh Sửa Bản Đồ */}
        <button
          type="button"
          onClick={onNavigateToEdit}
          className="px-3.5 py-2.5 bg-white hover:bg-blue-50 border border-blue-300 text-blue-700 font-bold text-xs rounded-2xl shadow-2xs flex items-center space-x-1.5 transition active:scale-95 cursor-pointer shrink-0"
        >
          <Edit3 className="w-4 h-4 text-blue-600" />
          <span>{t.editMap}</span>
        </button>

      </div>

      {/* 2D SLAM GRID MAP WITH SLOW NAVIGATION TRAJECTORY */}
      <div className="relative aspect-4/3 rounded-3xl overflow-hidden bg-slate-950 border-2 border-slate-800 shadow-xl p-3 select-none">
        
        {/* Grid Background */}
        <div className="w-full h-full rounded-2xl border border-slate-800 bg-[radial-gradient(#334155_1.5px,transparent_1.5px)] [background-size:18px_18px] relative overflow-hidden">
          
          {/* Outer Perimeter Wall */}
          <div className="absolute inset-2 border-2 border-slate-700/80 rounded-xl pointer-events-none" />

          {/* ===================================================================== */}
          {/* DYNAMIC TRAJECTORY PATH (Đường đi trước mặt, đường sau bị xóa đi)     */}
          {/* ===================================================================== */}
          {isNavigating && navTarget && (
            <svg 
              viewBox="0 0 100 100" 
              preserveAspectRatio="none" 
              className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"
            >
              <defs>
                <linearGradient id="navPathGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="1" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0.8" />
                </linearGradient>
                <filter id="glowPath" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="0.8" result="coloredBlur"/>
                  <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
              </defs>

              {/* Glowing animated remaining trajectory line from current robot position to destination */}
              <line
                x1={currentRobotPos.x}
                y1={currentRobotPos.y}
                x2={navTarget.x}
                y2={navTarget.y}
                stroke="url(#navPathGrad)"
                strokeWidth="1.2"
                strokeDasharray="2.5 1.5"
                filter="url(#glowPath)"
              />

              {/* Destination Beacon Target Circle */}
              <circle
                cx={navTarget.x}
                cy={navTarget.y}
                r="3"
                fill="#10b981"
                fillOpacity="0.8"
                stroke="#ffffff"
                strokeWidth="0.8"
              />
              <circle
                cx={navTarget.x}
                cy={navTarget.y}
                r="4.5"
                fill="none"
                stroke="#34d399"
                strokeWidth="0.5"
                strokeDasharray="1 1"
              />
            </svg>
          )}

          {/* 1. SCANNED WALLS vs CUSTOM BARRIER WALLS */}
          {walls.map((wall) => {
            const isScanned = wall.type === 'scanned';
            const wallLeft = wall.x ?? wall.x1 ?? 0;
            const wallTop = wall.y ?? wall.y1 ?? 0;
            const wallW = wall.width ?? (Math.max(3, Math.abs((wall.x2 || 0) - (wall.x1 || 0))));
            const wallH = wall.height ?? (Math.max(3, Math.abs((wall.y2 || 0) - (wall.y1 || 0))));

            return (
              <div
                key={wall.id}
                style={{
                  left: `${wallLeft}%`,
                  top: `${wallTop}%`,
                  width: `${wallW}%`,
                  height: `${wallH}%`,
                  minWidth: '4px',
                  minHeight: '4px'
                }}
                className={`absolute z-10 rounded-full transition-all pointer-events-none ${
                  isScanned
                    ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)]'
                    : 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.9)] ring-1 ring-amber-300'
                }`}
              />
            );
          })}

          {/* 2. ZONES (GỌN GÀNG, KHÔNG RƯỜM RÀ CHỮ, ẤN VÀO MỞ BOTTOM SHEET) */}
          {zones.map((zone) => {
            const isRestricted = zone.type === 'restricted';
            const isDock = zone.type === 'dock';
            const isSelected = selectedZoneInfo?.id === zone.id;

            return (
              <div
                key={zone.id}
                onClick={() => handleSelectZone(zone)}
                style={{
                  left: `${zone.x}%`,
                  top: `${zone.y}%`,
                  width: `${zone.width}%`,
                  height: `${zone.height}%`
                }}
                className={`absolute rounded-xl transition-all cursor-pointer z-10 flex items-center justify-center p-1.5 hover:scale-102 active:scale-98 ${
                  isDock
                    ? 'border-2 border-dashed border-sky-400 bg-sky-500/20 hover:bg-sky-500/35'
                    : isRestricted
                    ? 'border-2 border-dashed border-red-500 bg-red-500/20 hover:bg-red-500/35'
                    : 'border-2 border-dashed border-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/35'
                } ${isSelected ? 'ring-2 ring-white shadow-2xl scale-102 z-20' : ''}`}
              >
                {/* Short Compact Tag inside Zone */}
                <span className={`text-[8px] font-mono font-black px-1.5 py-0.5 rounded shadow-xs truncate max-w-[95%] uppercase ${
                  isDock 
                    ? 'bg-sky-700/90 text-white' 
                    : isRestricted 
                    ? 'bg-red-700/90 text-white' 
                    : 'bg-emerald-700/90 text-white'
                }`}>
                  {zone.name}
                </span>
              </div>
            );
          })}

          {/* 3. WAYPOINT DOTS ON CANVAS */}
          {waypoints.map((wp) => {
            const isTarget = navTarget?.x === wp.x && navTarget?.y === wp.y;
            return (
              <div
                key={wp.id}
                style={{ left: `${wp.x}%`, top: `${wp.y}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleWaypointNavigate(wp);
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-15 cursor-pointer group"
                title={lang === 'vi' ? wp.nameVI : wp.nameEN}
              >
                <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border transition-all ${
                  isTarget 
                    ? 'bg-emerald-500 border-white ring-2 ring-emerald-400 scale-125 shadow-lg' 
                    : 'bg-purple-600/80 border-purple-300 hover:scale-125'
                }`}>
                  <div className="w-1 h-1 rounded-full bg-white" />
                </div>
              </div>
            );
          })}

          {/* 4. ROBOT LIVE POSITION WITH ANIMATION */}
          <div 
            style={{ 
              left: `${currentRobotPos.x}%`, 
              top: `${currentRobotPos.y}%`
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none"
          >
            <div className="relative flex items-center justify-center">
              <span className="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-emerald-400 opacity-75"></span>
              <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg border-2 border-white">
                <Bot className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>

        </div>

        {/* Map Canvas HUD Overlay */}
        <div className="absolute top-5 left-5 right-5 flex items-center justify-between pointer-events-none">
          <div className="bg-slate-950/80 backdrop-blur-xs text-white text-[9px] font-mono px-2.5 py-1 rounded-xl border border-white/10 flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${isNavigating ? 'bg-amber-400 animate-spin' : 'bg-emerald-400 animate-ping'}`}></span>
            <span>{isNavigating ? (lang === 'vi' ? 'NAV2 ĐANG DI CHUYỂN...' : 'NAV2 CRUISING...') : t.slamNavActive}</span>
          </div>

          <div className="bg-slate-950/80 backdrop-blur-xs text-white text-[9px] font-mono px-2.5 py-1 rounded-xl border border-white/10">
            {zones.length} {t.zonesCountText} • 84 m²
          </div>
        </div>

        {/* Bottom Legend */}
        <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2 text-[8px] font-mono text-slate-300 bg-slate-950/80 backdrop-blur-xs px-2.5 py-1 rounded-xl border border-white/10">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-400"></span> {t.lidarLegend}
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span> {t.barrierLegend}
            </span>
          </div>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* WAYPOINTS LIST & NAVIGATION TARGETS                                       */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <h4 className="text-xs font-black text-slate-900">
              {t.patrolWaypoints}
            </h4>
          </div>
          <span className="text-[10px] font-mono font-bold text-slate-400">
            {waypoints.length} {t.pointsCount}
          </span>
        </div>

        <div className="space-y-2">
          {waypoints.map((wp) => {
            const isCurrentlyNavigatingToThis = isNavigating && navTarget?.x === wp.x && navTarget?.y === wp.y;
            return (
              <div
                key={wp.id}
                onClick={() => handleWaypointNavigate(wp)}
                className={`p-3 border rounded-2xl flex items-center justify-between transition cursor-pointer group ${
                  isCurrentlyNavigatingToThis
                    ? 'bg-emerald-50/90 border-emerald-400 shadow-sm ring-1 ring-emerald-300'
                    : 'bg-slate-50 hover:bg-emerald-50/50 border-slate-200/80 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <div className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-bold text-[10px] transition ${
                    isCurrentlyNavigatingToThis 
                      ? 'bg-emerald-600 text-white' 
                      : 'bg-purple-100 text-purple-700 group-hover:bg-emerald-600 group-hover:text-white'
                  }`}>
                    <Target className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <span>{lang === 'vi' ? wp.nameVI : wp.nameEN}</span>
                      {isCurrentlyNavigatingToThis && (
                        <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded-md animate-pulse">
                          {lang === 'vi' ? 'Đang đến...' : 'Navigating...'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      X: {wp.x}%, Y: {wp.y}%
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleWaypointNavigate(wp);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 shadow-2xs transition active:scale-95 cursor-pointer ${
                    isCurrentlyNavigatingToThis
                      ? 'bg-emerald-600 text-white shadow-emerald-500/25'
                      : 'bg-white border border-slate-200 text-emerald-700 group-hover:border-emerald-400 group-hover:bg-emerald-50'
                  }`}
                >
                  <span>{t.goToPoint}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. BOTTOM SHEET THEO ĐÚNG ẢNH MẪU (RỘNG FULL SCREEN, KHÔNG LÀM XÁM NỀN,    */}
      {/*    ẤN BÊN NGOÀI HOẶC NÚT 'X' TỰ ẨN, CHỈ GIỮ LẠI NÚT XANH LÁ CÂY)         */}
      {/* ========================================================================= */}
      {selectedZoneInfo && (
        <div className="fixed inset-0 z-40 pointer-events-auto flex flex-col justify-end">
          
          {/* Clickable Transparent Backdrop: KHÔNG LÀM XÁM, bấm vào tự ẩn màn hình nhỏ */}
          <div 
            onClick={() => setSelectedZoneInfo(null)}
            className="fixed inset-0 bg-transparent cursor-pointer z-40"
          />

          {/* Bottom Sheet Box: Chiều rộng 100% full màn hình, bo góc trên như ảnh mẫu */}
          <div className="relative z-50 w-full bg-white rounded-t-3xl border-t border-slate-200/90 shadow-[0_-10px_35px_rgba(0,0,0,0.12)] p-5 space-y-4 animate-in slide-in-from-bottom-8 duration-200">
            
            {/* Header: Title on Left, Sharp "X" Close Button on Right */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-xs ${
                  selectedZoneInfo.type === 'dock'
                    ? 'bg-sky-600'
                    : selectedZoneInfo.type === 'restricted'
                    ? 'bg-red-600'
                    : 'bg-emerald-600'
                }`}>
                  {selectedZoneInfo.type === 'dock' ? (
                    <Zap className="w-4 h-4" />
                  ) : selectedZoneInfo.type === 'restricted' ? (
                    <ShieldBan className="w-4 h-4" />
                  ) : (
                    <MapPin className="w-4 h-4" />
                  )}
                </div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  {selectedZoneInfo.name}
                </h3>
              </div>

              {/* Nút "X" góc phải đóng màn hình nhỏ */}
              <button
                type="button"
                onClick={() => setSelectedZoneInfo(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer"
                title={t.closeBtn}
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Thông tin chi tiết hiển thị theo kiểu Form Label/Value như ảnh mẫu */}
            <div className="space-y-3 text-xs">
              
              {/* Row 1: Tọa độ trung tâm */}
              <div className="flex items-start justify-between gap-4">
                <span className="text-slate-500 font-medium shrink-0 min-w-[90px]">
                  {t.centerCoord}
                </span>
                <span className="text-slate-900 font-bold font-mono text-right">
                  X: {Math.round(selectedZoneInfo.x + selectedZoneInfo.width / 2)}%, Y: {Math.round(selectedZoneInfo.y + selectedZoneInfo.height / 2)}%
                </span>
              </div>

              {/* Row 2: Mô tả / Kích thước sàn */}
              <div className="flex items-start justify-between gap-4">
                <span className="text-slate-500 font-medium shrink-0 min-w-[90px]">
                  {t.floorArea}
                </span>
                <span className="text-slate-900 font-semibold text-right">
                  {selectedZoneInfo.width}% × {selectedZoneInfo.height}% ({Math.round(selectedZoneInfo.width * selectedZoneInfo.height * 0.08)} m²)
                </span>
              </div>

              {/* Row 3: Phân loại khu vực */}
              <div className="flex items-start justify-between gap-4">
                <span className="text-slate-500 font-medium shrink-0 min-w-[90px]">
                  {t.navStatus}
                </span>
                <span className={`font-bold flex items-center gap-1 text-right ${
                  selectedZoneInfo.type === 'restricted' ? 'text-red-600' : 'text-emerald-600'
                }`}>
                  {selectedZoneInfo.type === 'restricted'
                    ? `⛔ ${t.inaccessible}`
                    : `🟢 ${t.readyToNavigate}`}
                </span>
              </div>

            </div>

            {/* Nút Hành Động Duy Nhất Màu Xanh Lá Cây: Tiến Tới Khu Vực Này */}
            <div className="pt-2">
              <button
                type="button"
                disabled={selectedZoneInfo.type === 'restricted'}
                onClick={handleDriveToSelectedZone}
                className={`w-full py-3.5 rounded-2xl font-bold text-sm shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer ${
                  selectedZoneInfo.type === 'restricted'
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                    : selectedZoneInfo.type === 'dock'
                    ? 'bg-sky-600 hover:bg-sky-700 text-white shadow-sky-500/25 active:scale-98'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25 active:scale-98'
                }`}
              >
                <Navigation className="w-4 h-4" />
                <span>
                  {selectedZoneInfo.type === 'dock'
                    ? t.returnToDock
                    : t.driveToZone}
                </span>
              </button>
            </div>

          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. LIDAR SLAM SCAN SIMULATOR FULLSCREEN MODAL                             */}
      {/* ========================================================================= */}
      <LidarScanSimulatorModal
        isOpen={showLidarSimulator}
        lang={lang}
        onClose={() => setShowLidarSimulator(false)}
        onCompleteScan={(scannedZones, scannedWalls, scannedWaypoints) => {
          if (onSaveNewMapFromScan) {
            onSaveNewMapFromScan(scannedZones, scannedWalls, scannedWaypoints);
          }
          showToast(
            lang === 'vi'
              ? '🎉 Đã cập nhật bản đồ LiDAR SLAM mới vào bộ nhớ Robot!'
              : '🎉 New LiDAR SLAM map saved into Robot navigation memory!'
          );
        }}
      />

    </div>
  );
};
