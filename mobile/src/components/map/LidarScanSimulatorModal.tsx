import React, { useState, useEffect, useRef } from 'react';
import { 
  Radio, 
  Scan, 
  RotateCw, 
  Layers, 
  Compass, 
  Zap, 
  CheckCircle2, 
  AlertTriangle, 
  Sparkles, 
  X, 
  Bot, 
  Play, 
  Pause, 
  RefreshCw,
  Cpu,
  Wifi,
  ChevronRight
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile, MapZone, MapWall, Waypoint, RobotPosition } from '../../types';

interface LidarScanSimulatorModalProps {
  isOpen: boolean;
  lang: MobileLanguage;
  onClose: () => void;
  onCompleteScan: (scannedZones: MapZone[], scannedWalls: MapWall[], scannedWaypoints: Waypoint[]) => void;
}

interface PointCloud {
  x: number; // percentage
  y: number; // percentage
  intensity: number; // 0 to 1
  angle: number;
}

export const LidarScanSimulatorModal: React.FC<LidarScanSimulatorModalProps> = ({
  isOpen,
  lang,
  onClose,
  onCompleteScan
}) => {
  if (!isOpen) return null;

  const [scanState, setScanState] = useState<'idle' | 'calibrating' | 'scanning' | 'loop_closing' | 'completed'>('calibrating');
  const [progress, setProgress] = useState<number>(0);
  const [beamAngle, setBeamAngle] = useState<number>(0);
  const [laserPoints, setLaserPoints] = useState<PointCloud[]>([]);
  const [robotSimPos, setRobotSimPos] = useState<{ x: number; y: number; heading: number }>({ x: 50, y: 50, heading: 0 });
  const [detectedPerimeter, setDetectedPerimeter] = useState<number>(0); // m
  const [scannedArea, setScannedArea] = useState<number>(0); // m²
  const [loopClosureCount, setLoopClosureCount] = useState<number>(0);
  const [slamLogs, setSlamLogs] = useState<string[]>([]);

  const addLog = (log: string) => {
    setSlamLogs((prev) => [log, ...prev.slice(0, 4)]);
  };

  // Run Realtime LiDAR SLAM Simulation Loop
  useEffect(() => {
    let animId: number;
    let timer: NodeJS.Timeout;

    if (scanState === 'calibrating') {
      addLog(lang === 'vi' ? '⚡ Khởi tạo ROS2 /slam_toolbox (RPLIDAR S2)...' : '⚡ Init ROS2 /slam_toolbox (RPLIDAR S2)...');
      timer = setTimeout(() => {
        setScanState('scanning');
        addLog(lang === 'vi' ? '📡 Bắt đầu quét 360° LiDAR Ray-Casting & Odometry...' : '📡 Starting 360° LiDAR Ray-Casting & Odometry...');
      }, 1500);
    }

    if (scanState === 'scanning') {
      // Rotation and point cloud generation
      const scanInterval = setInterval(() => {
        setBeamAngle((prev) => (prev + 18) % 360);

        setProgress((prev) => {
          const next = prev + 1.2;
          
          // Move robot around the room to map corners
          const t = (next / 100) * Math.PI * 2;
          const rx = 50 + Math.sin(t * 2) * 22;
          const ry = 50 + Math.cos(t) * 18;
          setRobotSimPos({ x: rx, y: ry, heading: (t * 180 / Math.PI) % 360 });

          // Generate LiDAR hit points with noise (mimicking real laser reflection)
          const newHits: PointCloud[] = [];
          for (let deg = 0; deg < 360; deg += 30) {
            const rad = ((deg + Math.random() * 5) * Math.PI) / 180;
            // Ray casting to outer walls (around 10% to 90%)
            const dist = 30 + Math.sin(rad * 3) * 10 + (Math.random() * 4 - 2);
            const px = Math.min(94, Math.max(6, rx + Math.cos(rad) * dist));
            const py = Math.min(94, Math.max(6, ry + Math.sin(rad) * dist));
            newHits.push({
              x: px,
              y: py,
              intensity: Math.random() * 0.5 + 0.5,
              angle: deg
            });
          }

          setLaserPoints((pts) => [...pts.slice(-180), ...newHits]);
          setScannedArea(Math.round((next / 100) * 88));
          setDetectedPerimeter(Math.round((next / 100) * 42));

          if (next >= 40 && prev < 40) {
            addLog(lang === 'vi' ? '📍 Phát hiện góc tường Phòng Khách & Bếp (Cartographer Gmapping)' : '📍 Detected Living Room & Kitchen corners');
          }
          if (next >= 70 && prev < 70) {
            setLoopClosureCount(1);
            addLog(lang === 'vi' ? '🔄 Loop Closure khớp khung SLAM: Pose Graph Optimized!' : '🔄 Loop Closure matched: Pose Graph Optimized!');
          }
          if (next >= 85 && prev < 85) {
            setLoopClosureCount(2);
            addLog(lang === 'vi' ? '🏷️ Đã nhận diện 3 khu vực & 4 điểm tuần tra hợp lệ' : '🏷️ Recognized 3 zones & 4 waypoints');
          }

          if (next >= 100) {
            clearInterval(scanInterval);
            setScanState('completed');
            addLog(lang === 'vi' ? '🎉 Hoàn tất dựng bản đồ Grid Occupancy Map 2D!' : '🎉 2D Grid Occupancy Map generated successfully!');
            return 100;
          }
          return next;
        });
      }, 100);

      return () => {
        clearInterval(scanInterval);
        clearTimeout(timer);
      };
    }

    return () => {
      clearTimeout(timer);
    };
  }, [scanState, lang]);

  const handleApplyScannedMap = () => {
    // Generate new fresh SLAM Map
    const isVi = lang === 'vi';
    const generatedZones: MapZone[] = [
      {
        id: 'zone_dock',
        name: isVi ? 'Trạm Sạc (Dock Pin)' : 'Charging Dock',
        type: 'dock',
        x: 8,
        y: 12,
        width: 25,
        height: 25,
        color: '#0284c7'
      },
      {
        id: 'zone_living',
        name: isVi ? 'Phòng Khách (Đã Quét)' : 'Living Room (Scanned)',
        type: 'patrol_allowed',
        x: 40,
        y: 12,
        width: 52,
        height: 40,
        color: '#10b981'
      },
      {
        id: 'zone_kitchen',
        name: isVi ? 'Khu Vực Bếp (Đã Quét)' : 'Kitchen (Scanned)',
        type: 'patrol_allowed',
        x: 8,
        y: 45,
        width: 42,
        height: 45,
        color: '#10b981'
      },
      {
        id: 'zone_restricted_balcony',
        name: isVi ? 'Khu Vực Cấm (Ban Công)' : 'Restricted (Balcony)',
        type: 'restricted',
        x: 56,
        y: 60,
        width: 36,
        height: 30,
        color: '#ef4444'
      }
    ];

    const generatedWalls: MapWall[] = [
      {
        id: 'wall_lidar_outer_top',
        name: isVi ? '[LiDAR] Tường Kết Cấu Bắc' : '[LiDAR] North Wall',
        type: 'scanned',
        x: 6,
        y: 8,
        width: 88,
        height: 3
      },
      {
        id: 'wall_lidar_outer_right',
        name: isVi ? '[LiDAR] Tường Kết Cấu Đông' : '[LiDAR] East Wall',
        type: 'scanned',
        x: 92,
        y: 10,
        width: 3,
        height: 80
      },
      {
        id: 'wall_lidar_mid',
        name: isVi ? '[LiDAR] Vách Ngăn Giữa' : '[LiDAR] Partition Wall',
        type: 'scanned',
        x: 36,
        y: 14,
        width: 3,
        height: 38
      },
      {
        id: 'wall_custom_balcony',
        name: isVi ? 'Vách Kính Ban Công (Vật Cản Ảo)' : 'Balcony Glass (Virtual Barrier)',
        type: 'custom',
        x: 54,
        y: 58,
        width: 38,
        height: 3
      }
    ];

    const generatedWaypoints: Waypoint[] = [
      {
        id: 'wp_dock',
        nameVI: 'Trạm Sạc (Dock Pin)',
        nameEN: 'Charging Dock',
        x: 20,
        y: 24,
        zoneId: 'zone_dock',
        status: 'visited'
      },
      {
        id: 'wp_living',
        nameVI: 'Phòng Khách (Đã Quét)',
        nameEN: 'Living Room',
        x: 66,
        y: 32,
        zoneId: 'zone_living',
        status: 'pending'
      },
      {
        id: 'wp_kitchen',
        nameVI: 'Khu Vực Bếp (Đã Quét)',
        nameEN: 'Kitchen Area',
        x: 29,
        y: 67,
        zoneId: 'zone_kitchen',
        status: 'pending'
      }
    ];

    onCompleteScan(generatedZones, generatedWalls, generatedWaypoints);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex flex-col justify-between p-4 animate-in fade-in select-none text-white">
      
      {/* Top Header */}
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 flex items-center justify-center shadow-lg shadow-cyan-500/10">
            <Scan className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-black tracking-wide text-cyan-300 flex items-center gap-1.5">
              <span>{lang === 'vi' ? 'QUÉT BẢN ĐỒ SLAM LIDAR 360°' : '360° LIDAR SLAM SCANNING'}</span>
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
            </h3>
            <p className="text-[10px] text-slate-400 font-mono">
              RPLIDAR S2 • SlamToolbox Nav2 • 25Hz Scan Rate
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer border border-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main LiDAR Radar & Map Simulation View */}
      <div className="relative aspect-square w-full max-w-xs mx-auto rounded-3xl overflow-hidden bg-slate-950 border-2 border-cyan-500/40 shadow-2xl shadow-cyan-500/20 my-auto flex items-center justify-center p-3">
        
        {/* Radar Concentric Rings */}
        <div className="absolute inset-4 rounded-full border border-cyan-900/60 pointer-events-none" />
        <div className="absolute inset-12 rounded-full border border-cyan-900/50 pointer-events-none" />
        <div className="absolute inset-20 rounded-full border border-cyan-900/40 pointer-events-none" />
        <div className="absolute inset-28 rounded-full border border-cyan-900/30 pointer-events-none" />
        
        {/* Crosshair */}
        <div className="absolute inset-x-0 top-1/2 h-[1px] bg-cyan-900/40 pointer-events-none" />
        <div className="absolute inset-y-0 left-1/2 w-[1px] bg-cyan-900/40 pointer-events-none" />

        {/* Room Perimeter Laser Wall Preview (Builds up as progress increases) */}
        <div 
          style={{ opacity: Math.min(1, progress / 60) }}
          className="absolute inset-5 rounded-2xl border-2 border-cyan-400/80 shadow-[0_0_15px_rgba(34,211,238,0.5)] transition-opacity pointer-events-none"
        />

        {/* Internal Partition Walls forming */}
        {progress > 30 && (
          <div 
            style={{ left: '42%', top: '20%', width: '4px', height: '40%' }}
            className="absolute bg-cyan-400 rounded-full shadow-[0_0_10px_rgba(34,211,238,0.8)] animate-in fade-in duration-500"
          />
        )}
        {progress > 55 && (
          <div 
            style={{ left: '60%', top: '55%', width: '32%', height: '4px' }}
            className="absolute bg-amber-400 rounded-full shadow-[0_0_10px_rgba(251,191,36,0.8)] animate-in fade-in duration-500"
          />
        )}

        {/* Realtime LiDAR Point Cloud Scatter */}
        {laserPoints.map((pt, idx) => (
          <div
            key={idx}
            style={{
              left: `${pt.x}%`,
              top: `${pt.y}%`,
              opacity: pt.intensity,
              transform: 'scale(1)'
            }}
            className="absolute w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_6px_rgba(34,211,238,0.9)] pointer-events-none"
          />
        ))}

        {/* 360° Rotating Laser Sweep Cone */}
        {scanState === 'scanning' && (
          <div
            style={{
              left: `${robotSimPos.x}%`,
              top: `${robotSimPos.y}%`,
              transform: `translate(-50%, -50%) rotate(${beamAngle}deg)`
            }}
            className="absolute w-64 h-64 pointer-events-none origin-center"
          >
            <div 
              className="w-full h-full"
              style={{
                background: 'conic-gradient(from 0deg, rgba(34, 211, 238, 0.45) 0deg, rgba(34, 211, 238, 0.05) 45deg, transparent 60deg)'
              }}
            />
          </div>
        )}

        {/* Robot Simulated Position on SLAM Canvas */}
        <div
          style={{
            left: `${robotSimPos.x}%`,
            top: `${robotSimPos.y}%`,
            transform: 'translate(-50%, -50%)',
            transition: 'left 0.2s linear, top 0.2s linear'
          }}
          className="absolute z-30 pointer-events-none flex items-center justify-center"
        >
          <span className="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-cyan-400 opacity-60"></span>
          <div className="w-7 h-7 rounded-full bg-cyan-500 text-white flex items-center justify-center shadow-lg border-2 border-white">
            <Bot className="w-4 h-4" />
          </div>
        </div>

        {/* HUD Overlay Stats */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none text-[9px] font-mono">
          <div className="bg-slate-900/90 text-cyan-300 px-2 py-1 rounded-lg border border-cyan-500/30 flex items-center gap-1.5">
            <RotateCw className={`w-3 h-3 ${scanState === 'scanning' ? 'animate-spin' : ''}`} />
            <span>{Math.round(progress)}% MAPPED</span>
          </div>
          <div className="bg-slate-900/90 text-emerald-300 px-2 py-1 rounded-lg border border-emerald-500/30">
            {scannedArea} m² DETECTED
          </div>
        </div>

        {/* Scan State Watermark */}
        {scanState === 'completed' && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-4 text-center animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 mb-2">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-black text-white">
              {lang === 'vi' ? 'QUÉT SLAM THÀNH CÔNG!' : 'SLAM MAP GENERATED!'}
            </h4>
            <p className="text-[11px] text-slate-300 mt-1 max-w-[200px]">
              {lang === 'vi' 
                ? 'Đã xây dựng xong lưới bản đồ 88m² và 4 khu vực điều hướng.' 
                : 'Built 88m² occupancy grid with 4 navigable areas.'}
            </p>
          </div>
        )}

      </div>

      {/* Progress Bar & Realtime ROS2 Logs */}
      <div className="space-y-3">
        
        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-mono font-bold text-slate-300">
            <span className="flex items-center gap-1.5 text-cyan-400">
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {scanState === 'calibrating' 
                  ? (lang === 'vi' ? 'Đang hiệu chuẩn cảm biến...' : 'Calibrating Sensors...') 
                  : scanState === 'scanning'
                  ? (lang === 'vi' ? 'Đang quét tia Laser 360°...' : 'Laser Raycasting...')
                  : (lang === 'vi' ? 'Hoàn tất xây dựng bản đồ' : 'Map Build Complete')}
              </span>
            </span>
            <span>{Math.round(progress)}%</span>
          </div>

          <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden p-0.5 border border-white/10">
            <div 
              className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full rounded-full transition-all duration-300 shadow-sm shadow-cyan-500/50"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Live SLAM Terminal Logs Box */}
        <div className="p-2.5 bg-slate-900/90 rounded-2xl border border-slate-800 font-mono text-[10px] space-y-1 text-slate-400">
          <div className="text-[9px] text-cyan-400 font-bold uppercase tracking-wider flex items-center justify-between border-b border-slate-800 pb-1">
            <span>ROS2 SLAM_TOOLBOX LIVE LOGS</span>
            <span className="text-slate-500">Node: /async_slam</span>
          </div>
          {slamLogs.map((log, index) => (
            <div key={index} className="truncate flex items-center gap-1.5 text-slate-300">
              <span className="text-cyan-400">›</span>
              <span>{log}</span>
            </div>
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="pt-1 flex gap-2">
          {scanState === 'completed' ? (
            <button
              type="button"
              onClick={handleApplyScannedMap}
              className="w-full py-3.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-black text-xs rounded-2xl shadow-xl shadow-cyan-500/30 flex items-center justify-center space-x-2 transition active:scale-98 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{lang === 'vi' ? 'Áp Dụng Bản Đồ Mới Này' : 'Apply This New Map'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-2xl transition cursor-pointer"
            >
              {lang === 'vi' ? 'Hủy Bỏ' : 'Cancel'}
            </button>
          )}
        </div>

      </div>

    </div>
  );
};
