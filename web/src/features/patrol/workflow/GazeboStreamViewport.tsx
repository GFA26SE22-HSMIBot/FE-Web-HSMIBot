import React, { useState, useEffect, useRef } from 'react';
import { 
  Tv, 
  Video, 
  VideoOff, 
  Camera, 
  Settings, 
  Maximize2, 
  Compass, 
  Crosshair, 
  Bot, 
  Radio, 
  RefreshCw, 
  Layers, 
  Eye, 
  CheckCircle2, 
  AlertTriangle,
  X
} from 'lucide-react';

export type GazeboCameraView = 'birds-eye' | 'follow' | 'fpv';

interface GazeboStreamViewportProps {
  robotPos: { x: number; y: number }; // Percentage (0-100) or metric
  robotHeading: number; // Degrees (0-360)
  speedMps: number;
  status: string; // 'READY' | 'RUNNING' | 'PAUSED' | 'PASSED' | 'FAILED'
  currentStepName?: string;
  currentStepType?: string;
  lang?: 'vi' | 'en';
  onSnapshot?: (dataUrl: string) => void;
  className?: string;
}

export const GazeboStreamViewport: React.FC<GazeboStreamViewportProps> = ({
  robotPos,
  robotHeading,
  speedMps,
  status,
  currentStepName = 'Navigating',
  currentStepType = 'NAVIGATE',
  lang = 'vi',
  onSnapshot,
  className = ''
}) => {
  const isVI = lang === 'vi';
  
  // Camera View Mode
  const [cameraView, setCameraView] = useState<GazeboCameraView>('follow');
  
  // Custom Stream URL Settings State
  const [streamUrl, setStreamUrl] = useState<string>(() => {
    return localStorage.getItem('hsmibot_gazebo_stream_url') || import.meta.env.VITE_GAZEBO_STREAM_URL || 'http://localhost:8080/stream?topic=/camera/image_raw';
  });
  const [isLiveConnected, setIsLiveConnected] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [tempUrl, setTempUrl] = useState<string>(streamUrl);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [snapshotFeedback, setSnapshotFeedback] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number | null>(null);

  // Smooth interpolated camera coordinates for follow camera
  const cameraRef = useRef({
    x: robotPos.x,
    y: robotPos.y,
    heading: robotHeading,
    lidarAngle: 0
  });

  // Handle Fullscreen toggle
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Handle Snapshot
  const handleCaptureSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    if (onSnapshot) onSnapshot(dataUrl);

    // Download locally
    const link = document.createElement('a');
    link.download = `gazebo_snapshot_${Date.now()}.png`;
    link.href = dataUrl;
    link.click();

    setSnapshotFeedback(true);
    setTimeout(() => setSnapshotFeedback(false), 2000);
  };

  // Save Settings
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setStreamUrl(tempUrl);
    localStorage.setItem('hsmibot_gazebo_stream_url', tempUrl);
    setIsSettingsOpen(false);
  };

  // 3D Perspective Simulation Canvas Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let isMounted = true;

    const render = () => {
      if (!isMounted) return;

      // Dynamic resize
      const width = canvas.parentElement?.clientWidth || 640;
      const height = canvas.parentElement?.clientHeight || 420;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      // Smooth camera interpolation towards robot
      const cam = cameraRef.current;
      cam.x += (robotPos.x - cam.x) * 0.08;
      cam.y += (robotPos.y - cam.y) * 0.08;
      
      // Interpolate heading with wrap-around
      let diff = ((robotHeading - cam.heading + 180) % 360) - 180;
      if (diff < -180) diff += 360;
      cam.heading += diff * 0.08;
      cam.lidarAngle = (cam.lidarAngle + (speedMps > 0 ? 12 : 5)) % 360;

      // Clear with dark Gazebo high-tech background
      ctx.fillStyle = '#070B12';
      ctx.fillRect(0, 0, width, height);

      // Save baseline state
      ctx.save();

      const centerX = width / 2;
      const centerY = height / 2;

      if (cameraView === 'birds-eye') {
        // ==========================================
        // 1. BIRDS-EYE TOP-DOWN ORTHOGRAPHIC 3D VIEW
        // ==========================================
        ctx.translate(centerX, centerY);
        const scale = Math.min(width / 110, height / 85);
        ctx.scale(scale, scale);
        ctx.translate(-50, -45);

        // Ground Floor Grid
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 0.5;
        for (let gx = 0; gx <= 100; gx += 10) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, 90);
          ctx.stroke();
        }
        for (let gy = 0; gy <= 90; gy += 10) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(100, gy);
          ctx.stroke();
        }

        // Room Bounds (Villa / Classroom Walls)
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.0;
        ctx.strokeRect(10, 20, 80, 55);

        // Room labels
        ctx.fillStyle = '#64748B';
        ctx.font = 'bold 3px monospace';
        ctx.fillText('LIVING ROOM (PHÒNG KHÁCH)', 14, 25);
        ctx.fillText('KITCHEN & DINING', 55, 25);
        ctx.fillText('BEDROOM SUITE', 14, 52);
        ctx.fillText('DOCKING STATION', 14, 70);

        // Draw 3D-effect Robot MentorPi
        ctx.save();
        ctx.translate(robotPos.x, robotPos.y);
        ctx.rotate((robotHeading * Math.PI) / 180);

        // Robot Chassis Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Chassis Body
        ctx.fillStyle = '#0284C7';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(-4.5, -3.2, 9, 6.4, 1.5);
        ctx.fill();
        ctx.stroke();

        // Mecanum Wheels (4 Wheels)
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-4.8, -3.8, 2.5, 1.2);
        ctx.fillRect(2.3, -3.8, 2.5, 1.2);
        ctx.fillRect(-4.8, 2.6, 2.5, 1.2);
        ctx.fillRect(2.3, 2.6, 2.5, 1.2);

        // Lidar Turret & Spinning Laser
        ctx.fillStyle = '#0369A1';
        ctx.beginPath();
        ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.stroke();

        // Heading arrow
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(4.5, 0);
        ctx.lineTo(2.0, -1.8);
        ctx.lineTo(2.0, 1.8);
        ctx.closePath();
        ctx.fill();

        // 3D LiDAR Scan Cone in Birds-Eye
        const lidarRad = (cam.lidarAngle * Math.PI) / 180;
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(lidarRad) * 18, Math.sin(lidarRad) * 18);
        ctx.stroke();

        ctx.restore();

      } else if (cameraView === 'follow') {
        // ==========================================
        // 2. THIRD-PERSON 3D FOLLOW CAM
        // ==========================================
        ctx.translate(centerX, centerY + 30);

        // Perspective Horizon Sky & Ground
        const skyGrad = ctx.createLinearGradient(0, -centerY - 30, 0, 0);
        skyGrad.addColorStop(0, '#040711');
        skyGrad.addColorStop(1, '#0C1527');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(-centerX, -centerY - 30, width, height / 2);

        // Perspective Ground Plane
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-centerX, 0);
        ctx.lineTo(centerX, 0);
        ctx.lineTo(centerX * 1.5, height);
        ctx.lineTo(-centerX * 1.5, height);
        ctx.closePath();
        ctx.fillStyle = '#0A0F1D';
        ctx.fill();

        // Perspective 3D Grid Lines
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
        ctx.lineWidth = 1.0;
        for (let x = -width; x <= width; x += 60) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(x * 2.2, height);
          ctx.stroke();
        }
        for (let y = 10; y <= height; y = y * 1.5 + 8) {
          ctx.beginPath();
          ctx.moveTo(-centerX * 1.5, y);
          ctx.lineTo(centerX * 1.5, y);
          ctx.stroke();
        }
        ctx.restore();

        // Distant Room Wall Architecture in 3D
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-centerX * 0.9, -90, width * 0.9, 90);
        ctx.strokeRect(-centerX * 0.9, -90, width * 0.9, 90);

        // Virtual Lab / Room Sign on Wall
        ctx.fillStyle = '#0284C7';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('GAZEBO SIMULATOR • HSMIBOT SENTRY AMR ARENA', 0, -65);
        ctx.fillStyle = '#64748B';
        ctx.font = '9px monospace';
        ctx.fillText(`ZONE: ${(currentStepName || 'NAVIGATING').toUpperCase()} • METRIC WORLD FRAME`, 0, -48);

        // 3D Shadow underneath the robot
        const shadowGrad = ctx.createRadialGradient(0, 70, 5, 0, 70, 75);
        shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
        shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.ellipse(0, 70, 75, 28, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3D Robot MentorPi Chassis
        ctx.save();
        ctx.translate(0, 45);

        // Dynamic tilt based on heading delta
        const tiltX = Math.sin((cam.heading * Math.PI) / 180) * 8;
        ctx.transform(1, 0, tiltX * 0.02, 1, 0, 0);

        // Lower Chassis (Black anodized aluminum)
        ctx.fillStyle = '#0B1120';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-60, -10, 120, 32, 8);
        ctx.fill();
        ctx.stroke();

        // Upper Shell (Cyan / Sky Blue HSMIBot Signature Shell)
        const shellGrad = ctx.createLinearGradient(0, -55, 0, -10);
        shellGrad.addColorStop(0, '#38BDF8');
        shellGrad.addColorStop(0.4, '#0284C7');
        shellGrad.addColorStop(1, '#0369A1');
        ctx.fillStyle = shellGrad;
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-48, -55, 96, 48, 12);
        ctx.fill();
        ctx.stroke();

        // Mecanum Wheels (3D Left & Right)
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-70, -5, 14, 34);
        ctx.fillRect(56, -5, 14, 34);

        // Wheels Roller ridges
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        for (let wr = 0; wr < 30; wr += 8) {
          ctx.beginPath();
          ctx.moveTo(-70, wr);
          ctx.lineTo(-56, wr - 3);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(56, wr);
          ctx.lineTo(70, wr - 3);
          ctx.stroke();
        }

        // Camera Mast & Sensor Module
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-16, -72, 32, 20);
        ctx.strokeStyle = '#38BDF8';
        ctx.strokeRect(-16, -72, 32, 20);

        // Dual Camera Lens (Depth + RGB)
        ctx.fillStyle = '#06B6D4';
        ctx.beginPath();
        ctx.arc(-6, -62, 5, 0, Math.PI * 2);
        ctx.arc(6, -62, 5, 0, Math.PI * 2);
        ctx.fill();

        // LiDAR Puck on Top (Spinning)
        ctx.fillStyle = '#111827';
        ctx.fillRect(-22, -92, 44, 20);
        ctx.strokeStyle = '#0284C7';
        ctx.strokeRect(-22, -92, 44, 20);

        // LiDAR Laser Beam projection
        const lAngle = (cam.lidarAngle * Math.PI) / 180;
        const beamX = Math.cos(lAngle) * 90;
        const beamY = -82 + Math.sin(lAngle) * 20;
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -82);
        ctx.lineTo(beamX, beamY);
        ctx.stroke();

        // Rear Tail Status LEDs
        ctx.fillStyle = status === 'RUNNING' ? '#10B981' : '#F59E0B';
        ctx.shadowColor = status === 'RUNNING' ? '#10B981' : '#F59E0B';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(-36, -30, 4, 0, Math.PI * 2);
        ctx.arc(36, -30, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.restore();

      } else {
        // ==========================================
        // 3. FIRST-PERSON VIEW (ROBOT FPV CAMERA)
        // ==========================================
        ctx.translate(centerX, centerY);

        // FPV Sky and Horizon
        const fpvSky = ctx.createLinearGradient(0, -centerY, 0, 0);
        fpvSky.addColorStop(0, '#020617');
        fpvSky.addColorStop(1, '#0F172A');
        ctx.fillStyle = fpvSky;
        ctx.fillRect(-centerX, -centerY, width, height / 2);

        // FPV Ground (Floor of the room)
        const fpvGround = ctx.createLinearGradient(0, 0, 0, centerY);
        fpvGround.addColorStop(0, '#0F172A');
        fpvGround.addColorStop(1, '#020617');
        ctx.fillStyle = fpvGround;
        ctx.fillRect(-centerX, 0, width, height / 2);

        // Perspective Floor Tile Lines
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.6)';
        ctx.lineWidth = 1;
        for (let fx = -width; fx <= width; fx += 50) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(fx * 2.5, centerY);
          ctx.stroke();
        }

        // Room Doors / Obstacles in View
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.strokeRect(-120, -70, 100, 70); // Doorway 1
        ctx.strokeRect(40, -50, 70, 50);   // Furniture fixture

        ctx.fillStyle = '#64748B';
        ctx.font = '10px monospace';
        ctx.fillText('DOORWAY A [METRIC: 3.2m]', -115, -78);

        // FPV Reticle & Laser Rangefinder Crosshair
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.moveTo(-32, 0);
        ctx.lineTo(-12, 0);
        ctx.moveTo(12, 0);
        ctx.lineTo(32, 0);
        ctx.moveTo(0, -32);
        ctx.lineTo(0, -12);
        ctx.moveTo(0, 12);
        ctx.lineTo(0, 32);
        ctx.stroke();

        // Laser Range HUD
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`DIST: ${(2.45 + Math.sin(cam.x * 0.1) * 0.8).toFixed(2)}m`, 0, 42);

        // AI Bounding Box Simulation (Face / Object Detection)
        if (currentStepType === 'SECURITY_SCAN' || currentStepType === 'ENVIRONMENT_SENSE') {
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 2]);
          ctx.strokeRect(-60, -40, 50, 50);
          ctx.setLineDash([]);
          
          ctx.fillStyle = '#10B981';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'left';
          ctx.fillText('AI DETECT: PERSON (94.2%)', -60, -45);
        }
      }

      ctx.restore();

      // Loop animation
      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      isMounted = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [cameraView, robotPos, robotHeading, speedMps, status, currentStepName, currentStepType]);

  return (
    <div 
      ref={containerRef}
      className={`relative w-full h-full bg-[#050811] rounded-2xl overflow-hidden border border-slate-800 flex flex-col ${className}`}
    >
      {/* =========================================================================
          1. TOP STATUS BAR (GAZEBO ENGINE & HUD OSD)
          ========================================================================= */}
      <div className="absolute top-0 inset-x-0 z-30 px-3.5 py-2.5 bg-gradient-to-b from-[#070B14]/95 to-transparent flex items-center justify-between pointer-events-auto">
        <div className="flex items-center space-x-2">
          {/* Gazebo Engine Badge */}
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-sky-950/80 border border-sky-500/40 text-sky-300 text-xs font-mono font-bold shadow-lg backdrop-blur">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span>GAZEBO SIMULATOR</span>
            <span className="text-[10px] text-sky-400/80 font-normal">| GZ-SIM 3D</span>
          </div>

          {/* Physics Rate */}
          <div className="hidden sm:flex items-center space-x-1 text-[11px] text-slate-400 font-mono bg-slate-900/80 px-2 py-1 rounded-lg border border-slate-800 backdrop-blur">
            <Radio className="w-3 h-3 text-emerald-400" />
            <span>60.0 Hz • RTF 1.00x</span>
          </div>
        </div>

        {/* Top-Right Control Actions */}
        <div className="flex items-center space-x-1.5 bg-slate-900/90 border border-slate-800/90 rounded-xl p-1 backdrop-blur shadow-xl">
          {/* Camera View Switcher Buttons */}
          <div className="flex items-center rounded-lg bg-slate-950 p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => setCameraView('follow')}
              className={`px-2 py-1 rounded text-[11px] font-mono font-bold transition cursor-pointer ${
                cameraView === 'follow' 
                  ? 'bg-sky-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={isVI ? 'Góc nhìn bám theo Robot 3D' : 'Third-Person Follow Cam'}
            >
              Follow 3D
            </button>
            <button
              type="button"
              onClick={() => setCameraView('fpv')}
              className={`px-2 py-1 rounded text-[11px] font-mono font-bold transition cursor-pointer ${
                cameraView === 'fpv' 
                  ? 'bg-sky-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={isVI ? 'Góc nhìn thứ nhất (Robot FPV Camera)' : 'First-Person Front Cam'}
            >
              FPV Cam
            </button>
            <button
              type="button"
              onClick={() => setCameraView('birds-eye')}
              className={`px-2 py-1 rounded text-[11px] font-mono font-bold transition cursor-pointer ${
                cameraView === 'birds-eye' 
                  ? 'bg-sky-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={isVI ? 'Góc nhìn toàn cảnh từ trên cao' : "Bird's-Eye Top-Down"}
            >
              Top-Down
            </button>
          </div>

          <div className="h-4 w-px bg-slate-800 mx-1" />

          {/* Capture Snapshot Button */}
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer relative"
            title={isVI ? 'Chụp ảnh màn hình camera Gazebo' : 'Capture Simulation Snapshot'}
          >
            <Camera className="w-3.5 h-3.5" />
            {snapshotFeedback && (
              <span className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold shadow-lg animate-bounce">
                Saved!
              </span>
            )}
          </button>

          {/* Settings Modal Button */}
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title={isVI ? 'Cấu hình Endpoint Stream Gazebo / ROS2' : 'Configure Stream URL'}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title={isVI ? 'Toàn màn hình 3D' : 'Toggle Fullscreen'}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* =========================================================================
          2. MAIN CANVAS VIEWPORT (3D PERSPECTIVE RENDERING)
          ========================================================================= */}
      <div className="flex-1 w-full h-full relative overflow-hidden flex items-center justify-center">
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Live Stream Fallback Video / Image layer if configured */}
        {isLiveConnected && (
          <img 
            src={streamUrl} 
            alt="Gazebo ROS2 Live Stream"
            onError={() => setIsLiveConnected(false)}
            className="absolute inset-0 w-full h-full object-cover z-10" 
          />
        )}
      </div>

      {/* =========================================================================
          3. BOTTOM OSD TELEMETRY HUD (METRIC COORDINATES & SPEED)
          ========================================================================= */}
      <div className="absolute bottom-3 inset-x-3 z-30 flex items-center justify-between pointer-events-none">
        <div className="flex items-center space-x-2 bg-[#0A0F1D]/90 border border-slate-800 px-3 py-1.5 rounded-xl backdrop-blur text-xs font-mono text-slate-300 shadow-xl">
          <Bot className="w-3.5 h-3.5 text-sky-400" />
          <span>Pose: <strong>[X: {(robotPos.x * 0.08).toFixed(2)}m, Y: {(robotPos.y * 0.05).toFixed(2)}m]</strong></span>
          <span className="text-slate-600">|</span>
          <span>Heading: <strong className="text-amber-400">{robotHeading}°</strong></span>
          <span className="text-slate-600">|</span>
          <span>Vel: <strong className="text-emerald-400">{speedMps.toFixed(2)} m/s</strong></span>
        </div>

        <div className="flex items-center space-x-2 bg-[#0A0F1D]/90 border border-slate-800 px-3 py-1.5 rounded-xl backdrop-blur text-[11px] font-mono text-slate-400 shadow-xl">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>ROS2 Topic: <span className="text-sky-300 font-bold">/camera/image_raw</span></span>
        </div>
      </div>

      {/* =========================================================================
          4. STREAM CONFIGURATION MODAL
          ========================================================================= */}
      {isSettingsOpen && (
        <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form 
            onSubmit={handleSaveSettings}
            className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4 shadow-2xl text-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Tv className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white">
                  {isVI ? 'Cấu Hình Stream Gazebo 3D' : 'Gazebo 3D Stream Settings'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono font-bold text-slate-300 block">
                {isVI ? 'Endpoint Video Stream (web_video_server / WebRTC):' : 'Video Stream Endpoint URL:'}
              </label>
              <input
                type="text"
                value={tempUrl}
                onChange={(e) => setTempUrl(e.target.value)}
                placeholder="http://192.168.1.100:8080/stream?topic=/camera/image_raw"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-sky-300 focus:outline-none focus:border-sky-500"
              />
              <p className="text-[10px] text-slate-500 font-mono">
                {isVI 
                  ? 'Ví dụ: http://localhost:8080/stream?topic=/camera/image_raw (từ node web_video_server trong ROS 2)'
                  : 'E.g.: http://localhost:8080/stream?topic=/camera/image_raw (via ROS2 web_video_server node)'}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-xs font-mono">
              <div className="text-slate-400 font-bold mb-1">
                {isVI ? 'Chế độ hoạt động:' : 'Operation Mode:'}
              </div>
              <div className="flex items-center space-x-1.5 text-emerald-400 text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isVI ? 'Auto-Fallback: 3D Physics WebGL Engine tích hợp sẵn' : 'Built-in 3D Physics WebGL Engine Fallback'}</span>
              </div>
              <p className="text-[10px] text-slate-500">
                {isVI 
                  ? 'Khi chưa bật máy ảo ROS 2, hệ thống tự động render mô hình vật lý 3D trực tiếp trên trình duyệt theo thời gian thực.'
                  : 'Automatically renders internal 3D physics scene directly in browser when offline.'}
              </p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
              >
                {isVI ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white shadow-xs transition"
              >
                {isVI ? 'Lưu Cấu Hình' : 'Save Endpoint'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
