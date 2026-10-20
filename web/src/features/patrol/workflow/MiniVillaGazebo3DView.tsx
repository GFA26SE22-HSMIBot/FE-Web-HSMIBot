import React, { useState, useEffect, useRef } from 'react';
import { RotateCcw, Maximize2, Radio } from 'lucide-react';

interface MiniVillaGazebo3DViewProps {
  robotPos: { x: number; y: number }; // In meters (0-5m, 0-6m)
  robotHeading: number; // In degrees
  interactiveTarget: { x: number; y: number } | null;
  status: string;
  isRosConnected?: boolean;
}

export const MiniVillaGazebo3DView: React.FC<MiniVillaGazebo3DViewProps> = ({
  robotPos,
  robotHeading,
  interactiveTarget,
  status,
  isRosConnected = false
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  // Camera Orbit Controls
  const [cameraAngle, setCameraAngle] = useState({ rotX: 42, rotY: -35, zoom: 1.05 });
  const [isRotating, setIsRotating] = useState(false);
  const [mouseStart, setMouseStart] = useState({ x: 0, y: 0 });

  // Clamp robot coords
  const metricX = Math.max(0.2, Math.min(4.8, robotPos.x <= 5.0 ? robotPos.x : (robotPos.x / 100) * 5.0));
  const metricY = Math.max(0.2, Math.min(5.8, robotPos.y <= 6.0 ? robotPos.y : (robotPos.y / 100) * 6.0));

  // Mouse drag handlers for Orbit Camera
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsRotating(true);
    setMouseStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isRotating) return;
    const dx = e.clientX - mouseStart.x;
    const dy = e.clientY - mouseStart.y;
    setCameraAngle(prev => ({
      ...prev,
      rotY: prev.rotY + dx * 0.45,
      rotX: Math.max(15, Math.min(80, prev.rotX + dy * 0.35))
    }));
    setMouseStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => {
    setIsRotating(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setCameraAngle(prev => ({
      ...prev,
      zoom: Math.max(0.65, Math.min(2.0, prev.zoom - e.deltaY * 0.0012))
    }));
  };

  const resetCamera = () => {
    setCameraAngle({ rotX: 42, rotY: -35, zoom: 1.05 });
  };

  // Main 3D Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let scanAngle = 0;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2, height / 2 + 10);
      ctx.scale(cameraAngle.zoom, cameraAngle.zoom);

      // Trigonometry for isometric rotation
      const radX = (cameraAngle.rotX * Math.PI) / 180;
      const radY = (cameraAngle.rotY * Math.PI) / 180;
      const cosX = Math.cos(radX);
      const sinX = Math.sin(radX);
      const cosY = Math.cos(radY);
      const sinY = Math.sin(radY);

      // 3D to 2D Projector centered around (2.5m, 3.0m)
      const project3D = (x: number, y: number, z: number) => {
        const cx = (x - 2.5) * 56;
        const cy = (y - 3.0) * 56;
        const cz = z * 56;

        const rx = cx * cosY - cy * sinY;
        const ry = cx * sinY + cy * cosY;

        const px = rx;
        const py = ry * cosX - cz * sinX;
        const depth = ry * sinX + cz * cosX;

        return { x: px, y: py, depth };
      };

      // 1. FLOOR TILES (5m x 6m: Garden 0-1m, House 1-6m)
      const cols = 15;
      const rows = 18;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x0 = (i / cols) * 5.0;
          const x1 = ((i + 1) / cols) * 5.0;
          const y0 = (j / rows) * 6.0;
          const y1 = ((j + 1) / rows) * 6.0;

          const p0 = project3D(x0, y0, 0);
          const p1 = project3D(x1, y0, 0);
          const p2 = project3D(x1, y1, 0);
          const p3 = project3D(x0, y1, 0);

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();

          const isGarden = y0 < 1.0;
          if (isGarden) {
            ctx.fillStyle = (i + j) % 2 === 0 ? '#BBF7D0' : '#86EFAC';
            ctx.strokeStyle = '#4ADE80';
          } else {
            ctx.fillStyle = (i + j) % 2 === 0 ? '#F8FAFC' : '#E2E8F0';
            ctx.strokeStyle = '#CBD5E1';
          }
          ctx.fill();
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }

      // 2. HELPER TO DRAW 3D BOX
      const drawBox3D = (
        x: number, y: number, z: number,
        w: number, h: number, d: number,
        topColor: string, sideColor1: string, sideColor2: string
      ) => {
        const p000 = project3D(x, y, z);
        const p100 = project3D(x + w, y, z);
        const p110 = project3D(x + w, y + h, z);
        const p010 = project3D(x, y + h, z);

        const p001 = project3D(x, y, z + d);
        const p101 = project3D(x + w, y, z + d);
        const p111 = project3D(x + w, y + h, z + d);
        const p011 = project3D(x, y + h, z + d);

        // Top Face
        ctx.beginPath();
        ctx.moveTo(p001.x, p001.y);
        ctx.lineTo(p101.x, p101.y);
        ctx.lineTo(p111.x, p111.y);
        ctx.lineTo(p011.x, p011.y);
        ctx.closePath();
        ctx.fillStyle = topColor;
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 0.5;
        ctx.stroke();

        // Front Face (Y+)
        ctx.beginPath();
        ctx.moveTo(p010.x, p010.y);
        ctx.lineTo(p110.x, p110.y);
        ctx.lineTo(p111.x, p111.y);
        ctx.lineTo(p011.x, p011.y);
        ctx.closePath();
        ctx.fillStyle = sideColor1;
        ctx.fill();
        ctx.stroke();

        // Right Face (X+)
        ctx.beginPath();
        ctx.moveTo(p100.x, p100.y);
        ctx.lineTo(p110.x, p110.y);
        ctx.lineTo(p111.x, p111.y);
        ctx.lineTo(p101.x, p101.y);
        ctx.closePath();
        ctx.fillStyle = sideColor2;
        ctx.fill();
        ctx.stroke();
      };

      // 3. 3D WALLS (Cutaway walls, height 0.9m)
      const wallH = 0.9;
      const wallThick = 0.1;
      const wallTop = '#334155';
      const wallSide1 = '#1E293B';
      const wallSide2 = '#0F172A';

      // Outer Perimeter Walls (5m x 6m)
      drawBox3D(0, 0, 0, wallThick, 6.0, wallH, wallTop, wallSide1, wallSide2); // Left wall
      drawBox3D(5.0 - wallThick, 0, 0, wallThick, 6.0, wallH, wallTop, wallSide1, wallSide2); // Right wall
      drawBox3D(0, 0, 0, 5.0, wallThick, 0.45, '#16A34A', '#15803D', '#166534'); // Top Garden low wall
      drawBox3D(0, 6.0 - wallThick, 0, 5.0, wallThick, wallH, wallTop, wallSide1, wallSide2); // Bottom wall

      // Front House Wall (y = 1.0m, main door from x=1.8m to 2.8m)
      drawBox3D(0, 1.0, 0, 1.8, wallThick, wallH, wallTop, wallSide1, wallSide2);
      drawBox3D(2.8, 1.0, 0, 2.2, wallThick, wallH, wallTop, wallSide1, wallSide2);

      // Main Vertical Divider (x = 3.0m)
      drawBox3D(3.0, 1.0, 0, wallThick, 1.6, wallH, wallTop, wallSide1, wallSide2); // Wall next to TV: y: 1.0 -> 2.6m
      // Door 1 (Bedroom 1) opening: y = 2.6m -> 3.5m (width 0.9m)
      // Divider wall between Bed 1 & Bed 2 connects here at y = 3.5m
      // Door 2 (Bedroom 2) opening: y = 3.5m -> 4.3m (width 0.8m)
      drawBox3D(3.0, 4.3, 0, wallThick, 0.7, wallH, wallTop, wallSide1, wallSide2); // Wall: y: 4.3 -> 5.0m
      // Door 3 (WC) opening: y = 5.0m -> 5.8m (width 0.8m)
      drawBox3D(3.0, 5.8, 0, wallThick, 0.2, wallH, wallTop, wallSide1, wallSide2); // Wall: y: 5.8 -> 6.0m

      // Horizontal Dividers on Right
      drawBox3D(3.0, 3.5, 0, 2.0, wallThick, wallH, wallTop, wallSide1, wallSide2); // Continuous shared wall between Bed1 and Bed2 (NO gap)
      drawBox3D(3.0, 4.8, 0, 2.0, wallThick, wallH, wallTop, wallSide1, wallSide2); // Continuous shared wall between Bed2 and WC

      // 4. FURNITURE FROM ARCHITECTURAL BLUEPRINT (IMAGE 3)
      // SÂN VƯỜN (Garden at 0-1m): Stone walkway & 6 decorative plant pots
      drawBox3D(1.9, 0.05, 0, 1.2, 0.9, 0.03, '#E2E8F0', '#CBD5E1', '#94A3B8');
      // Left garden plant pots
      drawBox3D(0.35, 0.3, 0, 0.35, 0.35, 0.3, '#78350F', '#451A03', '#3B1A04');
      drawBox3D(0.85, 0.3, 0, 0.35, 0.35, 0.3, '#78350F', '#451A03', '#3B1A04');
      drawBox3D(1.35, 0.3, 0, 0.35, 0.35, 0.3, '#78350F', '#451A03', '#3B1A04');
      // Right garden plant pots
      drawBox3D(3.3, 0.3, 0, 0.35, 0.35, 0.3, '#78350F', '#451A03', '#3B1A04');
      drawBox3D(3.8, 0.3, 0, 0.35, 0.35, 0.3, '#78350F', '#451A03', '#3B1A04');
      drawBox3D(4.3, 0.3, 0, 0.35, 0.35, 0.3, '#78350F', '#451A03', '#3B1A04');

      // PHÒNG KHÁCH (Living Room: 3m x 2.5m)
      // 3-seat Sofa with cushions & armrests (Left wall)
      drawBox3D(0.2, 1.4, 0, 0.65, 1.8, 0.45, '#64748B', '#475569', '#334155');
      drawBox3D(0.2, 1.4, 0.45, 0.25, 1.8, 0.35, '#475569', '#334155', '#1E293B'); // Backrest
      drawBox3D(0.2, 1.35, 0, 0.65, 0.15, 0.55, '#334155', '#1E293B', '#0F172A'); // Top Armrest
      drawBox3D(0.2, 3.1, 0, 0.65, 0.15, 0.55, '#334155', '#1E293B', '#0F172A'); // Bottom Armrest
      // Coffee Table
      drawBox3D(1.25, 1.85, 0, 0.55, 0.95, 0.32, '#B45309', '#92400E', '#78350F');
      // TV Console on Partition Wall (Centered opposite sofa: y=1.5m -> 2.5m, completely clear of bedroom door at y=2.6m)
      drawBox3D(2.82, 1.5, 0, 0.16, 0.95, 0.42, '#1E293B', '#0F172A', '#020617');
      // Wall TV (OLED)
      drawBox3D(2.94, 1.55, 0.55, 0.04, 0.85, 0.52, '#020617', '#0F172A', '#0284C7');

      // PHÒNG ĂN (Dining Area: 3m x 1.5m)
      // Dining Table (6 seats)
      drawBox3D(1.05, 3.65, 0, 1.0, 0.75, 0.55, '#D97706', '#B45309', '#92400E');
      // 6 Chairs
      drawBox3D(1.15, 3.35, 0, 0.32, 0.22, 0.45, '#92400E', '#78350F', '#451A03'); // Top 1
      drawBox3D(1.6, 3.35, 0, 0.32, 0.22, 0.45, '#92400E', '#78350F', '#451A03');  // Top 2
      drawBox3D(1.15, 4.45, 0, 0.32, 0.22, 0.45, '#92400E', '#78350F', '#451A03'); // Bottom 1
      drawBox3D(1.6, 4.45, 0, 0.32, 0.22, 0.45, '#92400E', '#78350F', '#451A03');  // Bottom 2
      drawBox3D(0.75, 3.85, 0, 0.22, 0.32, 0.45, '#92400E', '#78350F', '#451A03'); // Left
      drawBox3D(2.15, 3.85, 0, 0.22, 0.32, 0.45, '#92400E', '#78350F', '#451A03'); // Right

      // PHÒNG BẾP (Kitchen: 3m x 1.4m) - Bàn bếp chữ L ôm sát góc tường Tây Nam (Tường trái + Tường đáy)
      // Cạnh dọc sát tường bên trái (x: 0.2 -> 0.75m, y: 4.6 -> 5.85m)
      drawBox3D(0.2, 4.6, 0, 0.55, 1.25, 0.65, '#E2E8F0', '#CBD5E1', '#94A3B8');
      // Cạnh ngang sát tường đáy (x: 0.75 -> 2.5m, y: 5.3 -> 5.85m)
      drawBox3D(0.75, 5.3, 0, 1.75, 0.55, 0.65, '#E2E8F0', '#CBD5E1', '#94A3B8');
      // Bếp nấu đặt trên cạnh dọc sát tường trái
      drawBox3D(0.25, 4.8, 0.65, 0.45, 0.45, 0.03, '#1E293B', '#0F172A', '#EA580C');
      // Bồn rửa chén đôi đặt trên cạnh ngang sát tường đáy
      drawBox3D(1.35, 5.35, 0.65, 0.65, 0.45, 0.02, '#94A3B8', '#64748B', '#0284C7');

      // PHÒNG NGỦ 1 (Master Bedroom: 2m x 2.5m)
      // Giường gọn gàng nép sát tường phải (x: 3.75 -> 4.85m), chừa lối đi rộng thoáng 0.75m bên trái (x: 3.0 -> 3.75m)
      drawBox3D(3.75, 1.2, 0, 1.1, 1.35, 0.45, '#F8FAFC', '#E2E8F0', '#CBD5E1'); // Nệm gọn gàng
      drawBox3D(3.72, 1.12, 0, 1.15, 0.08, 0.7, '#78350F', '#451A03', '#3B1A04');   // Tựa đầu giường
      drawBox3D(3.85, 1.25, 0.45, 0.4, 0.28, 0.08, '#FFFFFF', '#F1F5F9', '#E2E8F0');  // Gối 1
      drawBox3D(4.35, 1.25, 0.45, 0.4, 0.28, 0.08, '#FFFFFF', '#F1F5F9', '#E2E8F0');  // Gối 2

      // PHÒNG NGỦ 2 (Bedroom 2: 2m x 1.3m) - Giường nằm sát góc phải phía dưới theo Image 3
      drawBox3D(3.45, 3.85, 0, 1.4, 0.9, 0.45, '#F8FAFC', '#E2E8F0', '#CBD5E1'); // Nệm sát góc phải dưới
      drawBox3D(4.8, 3.85, 0, 0.08, 0.9, 0.65, '#78350F', '#451A03', '#3B1A04'); // Tựa đầu giường sát tường phải
      drawBox3D(4.35, 4.05, 0.45, 0.4, 0.5, 0.08, '#FFFFFF', '#F1F5F9', '#E2E8F0'); // Gối ngủ

      // NHÀ VỆ SINH (WC: 2m x 1.2m)
      // Toilet (Bowl + Tank)
      drawBox3D(4.25, 5.25, 0, 0.45, 0.45, 0.42, '#FFFFFF', '#E2E8F0', '#CBD5E1');
      drawBox3D(4.25, 5.15, 0.42, 0.45, 0.18, 0.38, '#FFFFFF', '#E2E8F0', '#CBD5E1');
      // Washbasin Vanity
      drawBox3D(3.3, 5.35, 0, 0.48, 0.42, 0.65, '#FFFFFF', '#E2E8F0', '#CBD5E1');

      // 5. ROBOT IN 3D GAZEBO
      const rx = metricX;
      const ry = metricY;
      const rz = 0;
      const rCenter = project3D(rx, ry, rz);
      // Robot heading in radians matching floorplan velocity angle
      const robHeadRad = (robotHeading * Math.PI) / 180;

      // Safety ring on floor
      ctx.beginPath();
      for (let a = 0; a <= 360; a += 30) {
        const rad = (a * Math.PI) / 180;
        const pt = project3D(rx + Math.cos(rad) * 0.42, ry + Math.sin(rad) * 0.42, 0.02);
        if (a === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = '#00F0FF';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Robot Chassis
      drawBox3D(rx - 0.2, ry - 0.16, 0.04, 0.4, 0.32, 0.22, '#F97316', '#EA580C', '#C2410C');

      // Lidar Turret
      drawBox3D(rx - 0.08, ry - 0.08, 0.26, 0.16, 0.16, 0.1, '#06B6D4', '#0891B2', '#0e7490');

      // Heading indicator
      const nosePt = project3D(rx + Math.cos(robHeadRad) * 0.35, ry + Math.sin(robHeadRad) * 0.35, 0.26);
      ctx.beginPath();
      ctx.moveTo(rCenter.x, rCenter.y - 12);
      ctx.lineTo(nosePt.x, nosePt.y);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Spinning LiDAR rays
      scanAngle += 0.08;
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.4)';
      ctx.lineWidth = 0.8;
      for (let beam = 0; beam < 8; beam++) {
        const bAng = scanAngle + (beam / 8) * Math.PI * 2;
        const beamEnd = project3D(rx + Math.cos(bAng) * 2.0, ry + Math.sin(bAng) * 2.0, 0.3);
        ctx.beginPath();
        ctx.moveTo(rCenter.x, rCenter.y - 10);
        ctx.lineTo(beamEnd.x, beamEnd.y);
        ctx.stroke();
      }

      // 6. COORDINATE AXES (XYZ - Southwest corner)
      const oPt = project3D(0.2, 0.2, 0.05);
      const xPt = project3D(0.9, 0.2, 0.05);
      const yPt = project3D(0.2, 0.9, 0.05);
      const zPt = project3D(0.2, 0.2, 0.75);

      // X Axis (Red)
      ctx.beginPath();
      ctx.moveTo(oPt.x, oPt.y);
      ctx.lineTo(xPt.x, xPt.y);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('X', xPt.x + 3, xPt.y);

      // Y Axis (Blue)
      ctx.beginPath();
      ctx.moveTo(oPt.x, oPt.y);
      ctx.lineTo(yPt.x, yPt.y);
      ctx.strokeStyle = '#3B82F6';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#3B82F6';
      ctx.fillText('Y', yPt.x, yPt.y - 3);

      // Z Axis (Green)
      ctx.beginPath();
      ctx.moveTo(oPt.x, oPt.y);
      ctx.lineTo(zPt.x, zPt.y);
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#22C55E';
      ctx.fillText('Z', zPt.x - 3, zPt.y - 4);

      ctx.restore();

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [cameraAngle, metricX, metricY, robotHeading]);

  return (
    <div className="relative w-full aspect-[5/6] max-w-[620px] bg-[#0F172A] rounded-2xl overflow-hidden border border-slate-700 shadow-xl select-none mx-auto flex flex-col">
      {/* 3D Viewport Controls Top Overlay */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-10 pointer-events-none">
        <div className="flex items-center space-x-2 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200 text-slate-800 shadow-sm pointer-events-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[11px] font-mono font-bold text-slate-800">
            GAZEBO 3D VIEWPORT
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            (5m × 6m)
          </span>
        </div>

        <button
          type="button"
          onClick={resetCamera}
          className="p-1.5 bg-white/95 hover:bg-slate-100 text-slate-700 hover:text-slate-950 rounded-xl border border-slate-200 shadow-sm pointer-events-auto transition cursor-pointer"
          title="Đặt lại góc nhìn camera"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Interactive 3D Canvas */}
      <canvas
        ref={canvasRef}
        width={620}
        height={740}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />

      {/* Coordinate & Instruction Banner at bottom */}
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between z-10 text-[10px] font-mono pointer-events-none">
        <span className="bg-white/90 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 shadow-xs">
          Kéo chuột để xoay 3D • Lăn chuột để phóng to/thu nhỏ
        </span>
        <span className="bg-white/90 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-200 text-emerald-700 font-bold shadow-xs">
          X: {metricX.toFixed(2)}m | Y: {metricY.toFixed(2)}m
        </span>
      </div>
    </div>
  );
};
