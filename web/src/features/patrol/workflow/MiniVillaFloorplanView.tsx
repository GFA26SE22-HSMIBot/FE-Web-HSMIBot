import React, { useState } from 'react';
import { Compass, Info, Layers, Eye } from 'lucide-react';

interface MiniVillaFloorplanViewProps {
  robotPos: { x: number; y: number }; // In meters (0-5m, 0-6m)
  robotHeading: number; // In degrees
  interactiveTarget: { x: number; y: number } | null;
  onFloorplanClick: (e: React.MouseEvent<SVGSVGElement>) => void;
  status: string;
}

export const MiniVillaFloorplanView: React.FC<MiniVillaFloorplanViewProps> = ({
  robotPos,
  robotHeading,
  interactiveTarget,
  onFloorplanClick,
  status
}) => {
  const [viewStyle, setViewStyle] = useState<'cad' | 'slam'>('cad');
  const [showLegend, setShowLegend] = useState<boolean>(true);

  // Clamp robot position to mini villa bounds (5.0m x 6.0m)
  const metricX = Math.max(0.2, Math.min(4.8, robotPos.x <= 5.0 ? robotPos.x : (robotPos.x / 100) * 5.0));
  const metricY = Math.max(0.2, Math.min(5.8, robotPos.y <= 6.0 ? robotPos.y : (robotPos.y / 100) * 6.0));

  // Map 0-5.0m to 0-100 SVG coords, 0-6.0m to 0-120 SVG coords
  const rSvgX = (metricX / 5.0) * 100;
  const rSvgY = (metricY / 6.0) * 120;

  const headRad = (robotHeading * Math.PI) / 180;
  const coneLen = 16;
  const spreadAng = 0.42;

  const c1X = rSvgX + Math.cos(headRad - spreadAng) * coneLen;
  const c1Y = rSvgY + Math.sin(headRad - spreadAng) * coneLen;
  const c2X = rSvgX + Math.cos(headRad + spreadAng) * coneLen;
  const c2Y = rSvgY + Math.sin(headRad + spreadAng) * coneLen;

  return (
    <div className="w-full flex flex-col xl:flex-row gap-4 items-stretch justify-center">
      {/* LEFT: INTERACTIVE 2D CANVAS (CAD OR SLAM MODE) */}
      <div className="flex-1 flex flex-col items-center">
        {/* Sub-header Mode Toggles: [ CAD 2D ] | [ SLAM OCCUPANCY GRID ] */}
        <div className="w-full max-w-[580px] mb-2.5 flex items-center justify-between">
          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-xl border border-slate-300">
            <button
              type="button"
              onClick={() => setViewStyle('cad')}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                viewStyle === 'cad'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-sky-600" />
              <span>BẢN ĐỒ 2D (FE)</span>
            </button>

            <button
              type="button"
              onClick={() => setViewStyle('slam')}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                viewStyle === 'slam'
                  ? 'bg-white text-sky-700 shadow-xs border border-sky-300'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              <span>SLAM / OCCUPANCY</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowLegend(!showLegend)}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 flex items-center space-x-1 bg-white border border-slate-300 px-2.5 py-1 rounded-xl cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-slate-500" />
            <span>{showLegend ? 'Ẩn Chú Thích' : 'Hiện Chú Thích'}</span>
          </button>
        </div>

        {/* The Floorplan SVG View */}
        <div className={`relative w-full max-w-[580px] aspect-[5/6] rounded-2xl overflow-hidden border shadow-md select-none mx-auto ${
          viewStyle === 'slam' ? 'bg-[#0B0F19] border-slate-700' : 'bg-white border-slate-300'
        }`}>
          <svg
            className="w-full h-full block cursor-crosshair"
            viewBox="0 0 100 120"
            onClick={onFloorplanClick}
          >
            <defs>
              <pattern id="cadGridVilla" width="5" height="5" patternUnits="userSpaceOnUse">
                <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#F1F5F9" strokeWidth="0.3" />
              </pattern>
              <pattern id="gardenGrass" width="4" height="4" patternUnits="userSpaceOnUse">
                <rect width="4" height="4" fill="#F0FDF4" />
                <circle cx="2" cy="2" r="0.4" fill="#86EFAC" />
              </pattern>
            </defs>

            {viewStyle === 'cad' ? (
              /* =====================================================================
                 A. CAD 2D ARCHITECTURAL DRAWING (EXACT MATCH TO USER BLUEPRINT)
            {viewStyle === 'cad' ? (
              /* =====================================================================
                 A. CAD 2D ARCHITECTURAL DRAWING (EXACT 1:1 MATCH TO 3D & IMAGE 3)
                 ===================================================================== */
              <>
                <rect width="100" height="120" fill="url(#cadGridVilla)" />

                {/* SÂN VƯỜN (5.00m x 1.00m: X: 0->100, Y: 0->20) */}
                <rect x="1" y="1" width="98" height="19" fill="url(#gardenGrass)" stroke="#111827" strokeWidth="1.2" />

                {/* Garden Bonsai Plants */}
                {[8, 16, 24, 76, 84, 92].map((px, i) => (
                  <g key={`pot-${i}`} transform={`translate(${px}, 10)`}>
                    <circle cx="0" cy="0" r="2.8" fill="#DCFCE7" stroke="#16A34A" strokeWidth="0.4" />
                    <circle cx="0" cy="0" r="1.4" fill="#15803D" />
                    <path d="M -1.2 0 L 1.2 0 M 0 -1.2 L 0 1.2" stroke="#FFFFFF" strokeWidth="0.3" />
                  </g>
                ))}

                {/* Stepping Stones */}
                {[36, 44, 52, 60].map((sx, i) => (
                  <rect key={`step-${i}`} x={sx} y="8" width="5" height="4" rx="1" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" />
                ))}

                <g transform="translate(50, 16)">
                  <circle cx="0" cy="0" r="1.2" fill="none" stroke="#0284C7" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#0284C7" />
                  <text x="0" y="3.2" fill="#15803D" fontSize="2.2" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    SÂN VƯỜN (5.00m x 1.00m)
                  </text>
                </g>

                {/* HOUSE PERIMETER WALLS (X: 0->100, Y: 20->120) */}
                <rect x="1" y="20" width="98" height="99" fill="#FFFFFF" stroke="#111827" strokeWidth="1.4" />
                <rect x="2.5" y="21.5" width="95" height="96" fill="none" stroke="#64748B" strokeWidth="0.4" />

                {/* CỬA CHÍNH (Vào nhà: X: 36->56, Y: 20) */}
                <line x1="1" y1="20" x2="36" y2="20" stroke="#111827" strokeWidth="1.4" />
                <line x1="56" y1="20" x2="99" y2="20" stroke="#111827" strokeWidth="1.4" />
                <line x1="36" y1="20" x2="56" y2="20" stroke="#94A3B8" strokeWidth="0.4" strokeDasharray="1,1" />
                <path d="M 36 20 A 10 10 0 0 1 46 30" stroke="#111827" strokeWidth="0.5" strokeDasharray="1.2,1.2" fill="none" />
                <path d="M 56 20 A 10 10 0 0 0 46 30" stroke="#111827" strokeWidth="0.5" strokeDasharray="1.2,1.2" fill="none" />
                <line x1="36" y1="20" x2="36" y2="30" stroke="#111827" strokeWidth="0.6" />
                <line x1="56" y1="20" x2="56" y2="30" stroke="#111827" strokeWidth="0.6" />
                <text x="46" y="24" fill="#0284C7" fontSize="1.6" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                  ▲ CỬA CHÍNH (VÀO NHÀ)
                </text>

                {/* VÁCH NGĂN DỌC CHÍNH (X = 60, tức 3.0m) */}
                {/* Đoạn tường giáp Kệ TV (Y: 20->54) */}
                <line x1="60" y1="20" x2="60" y2="54" stroke="#111827" strokeWidth="1.2" />

                {/* CỬA PHÒNG NGỦ 1 (Y: 54->68) - Kiểu cửa kiến trúc chuẩn Ảnh 2: 1 đường ngang + đường cong kéo qua đỉnh cạnh còn lại */}
                <line x1="60" y1="68" x2="74" y2="68" stroke="#111827" strokeWidth="0.8" />
                <path d="M 74 68 A 14 14 0 0 1 60 54" stroke="#111827" strokeWidth="0.5" strokeDasharray="1.2,1.2" fill="none" />

                {/* Đoạn tường nối (Y: 68->70) */}
                <line x1="60" y1="68" x2="60" y2="70" stroke="#111827" strokeWidth="1.2" />

                {/* Tường ngăn ngang Phòng Ngủ 1 & Phòng Ngủ 2 (Y = 70, chung một bức tường, NO gap) */}
                <line x1="60" y1="70" x2="98.5" y2="70" stroke="#111827" strokeWidth="1.2" />

                {/* Đoạn tường nối (Y: 70->72) */}
                <line x1="60" y1="70" x2="60" y2="72" stroke="#111827" strokeWidth="1.2" />

                {/* CỬA PHÒNG NGỦ 2 (Y: 72->86) - Kiểu cửa chuẩn Ảnh 2: 1 đường ngang + đường cong kéo qua đỉnh cạnh còn lại */}
                <line x1="60" y1="86" x2="74" y2="86" stroke="#111827" strokeWidth="0.8" />
                <path d="M 74 86 A 14 14 0 0 1 60 72" stroke="#111827" strokeWidth="0.5" strokeDasharray="1.2,1.2" fill="none" />

                {/* Đoạn tường ngăn (Y: 86->96) */}
                <line x1="60" y1="86" x2="60" y2="96" stroke="#111827" strokeWidth="1.2" />

                {/* Tường ngăn ngang Phòng Ngủ 2 & Nhà Vệ Sinh (Y = 96, tức 4.8m) */}
                <line x1="60" y1="96" x2="98.5" y2="96" stroke="#111827" strokeWidth="1.2" />

                {/* Đoạn tường nối (Y: 96->98) */}
                <line x1="60" y1="96" x2="60" y2="98" stroke="#111827" strokeWidth="1.2" />

                {/* CỬA NHÀ VỆ SINH (Y: 98->112) - Kiểu cửa chuẩn Ảnh 2: 1 đường ngang + đường cong kéo qua đỉnh cạnh còn lại */}
                <line x1="60" y1="112" x2="74" y2="112" stroke="#111827" strokeWidth="0.8" />
                <path d="M 74 112 A 14 14 0 0 1 60 98" stroke="#111827" strokeWidth="0.5" strokeDasharray="1.2,1.2" fill="none" />

                {/* Đoạn tường góc đáy (Y: 112->119) */}
                <line x1="60" y1="112" x2="60" y2="119" stroke="#111827" strokeWidth="1.2" />

                {/* PHÒNG KHÁCH (3.00m x 2.50m) */}
                <g transform="translate(30, 40)">
                  <circle cx="0" cy="0" r="1.3" fill="none" stroke="#0284C7" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#0284C7" />
                  <text x="0" y="4.5" fill="#1E293B" fontSize="2.6" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    PHÒNG KHÁCH
                  </text>
                  <text x="0" y="7.5" fill="#64748B" fontSize="1.8" fontFamily="monospace" textAnchor="middle">
                    3.00m x 2.50m
                  </text>
                </g>

                {/* Sofa & Bàn trà */}
                <g transform="translate(4, 28)">
                  <rect x="0" y="0" width="8" height="34" rx="2" fill="#F8FAFC" stroke="#334155" strokeWidth="0.7" />
                  <line x1="2.5" y1="0" x2="2.5" y2="34" stroke="#94A3B8" strokeWidth="0.4" />
                  <rect x="11" y="9" width="8" height="16" rx="1.5" fill="#F1F5F9" stroke="#64748B" strokeWidth="0.5" />
                </g>

                {/* Kệ Tivi + TV gắn tường (Đặt đối diện sofa tại Y: 30->50, cách xa cửa phòng ngủ 1 ở Y: 54->68) */}
                <rect x="56.5" y="30" width="3.2" height="20" rx="0.5" fill="#334155" stroke="#1E293B" strokeWidth="0.4" />
                <rect x="58.8" y="32" width="1" height="16" fill="#0284C7" />

                {/* PHÒNG ĂN (3.00m x 1.50m) */}
                <g transform="translate(32, 73)">
                  <circle cx="0" cy="0" r="1.3" fill="none" stroke="#0284C7" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#0284C7" />
                  <text x="0" y="4.5" fill="#1E293B" fontSize="2.5" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    PHÒNG ĂN
                  </text>
                  <text x="0" y="7.2" fill="#64748B" fontSize="1.8" fontFamily="monospace" textAnchor="middle">
                    3.00m x 1.50m
                  </text>
                </g>
                <g transform="translate(18, 69)">
                  <rect x="0" y="0" width="15" height="9" rx="1.5" fill="#F8FAFC" stroke="#64748B" strokeWidth="0.6" />
                  <rect x="2" y="-2" width="3.5" height="1.6" rx="0.4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" />
                  <rect x="9.5" y="-2" width="3.5" height="1.6" rx="0.4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" />
                  <rect x="2" y="9.4" width="3.5" height="1.6" rx="0.4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" />
                  <rect x="9.5" y="9.4" width="3.5" height="1.6" rx="0.4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" />
                </g>

                {/* PHÒNG BẾP (3.00m x 1.40m) - BÀN BẾP CHỮ L ÔM SÁT GÓC TƯỜNG (TƯỜNG TRÁI + TƯỜNG ĐÁY) */}
                <g transform="translate(35, 96)">
                  <circle cx="0" cy="0" r="1.3" fill="none" stroke="#EA580C" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#EA580C" />
                  <text x="0" y="3.5" fill="#C2410C" fontSize="2.5" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    PHÒNG BẾP
                  </text>
                  <text x="0" y="6.2" fill="#64748B" fontSize="1.8" fontFamily="monospace" textAnchor="middle">
                    3.00m x 1.40m
                  </text>
                </g>

                {/* Bàn bếp chữ L ôm trọn góc tường Tây Nam (Tường trái: X: 3->15, Y: 92->118 & Tường đáy: X: 15->50, Y: 106->118) */}
                <path d="M 3 92 L 15 92 L 15 106 L 50 106 L 50 118 L 3 118 Z" fill="#FFF7ED" stroke="#EA580C" strokeWidth="0.8" />
                
                {/* Bếp nấu 2 lò đặt ở cạnh dọc sát tường trái */}
                <circle cx="9" cy="98" r="2.2" fill="none" stroke="#EA580C" strokeWidth="0.5" />
                <circle cx="9" cy="103" r="2.2" fill="none" stroke="#EA580C" strokeWidth="0.5" />
                
                {/* Bồn rửa chén đôi đặt ở cạnh ngang sát tường đáy */}
                <rect x="28" y="108" width="16" height="8" rx="1" fill="#F8FAFC" stroke="#0284C7" strokeWidth="0.5" />
                <line x1="36" y1="108" x2="36" y2="116" stroke="#0284C7" strokeWidth="0.4" />
                <circle cx="36" cy="107.2" r="0.8" fill="#0284C7" />

                {/* PHÒNG NGỦ 1 (2.00m x 2.50m: X: 60->100, Y: 20->70) */}
                <g transform="translate(68, 62)">
                  <circle cx="0" cy="0" r="1.3" fill="none" stroke="#0284C7" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#0284C7" />
                  <text x="0" y="4.5" fill="#1E293B" fontSize="2.4" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    PHÒNG NGỦ 1
                  </text>
                </g>
                {/* Giường gọn gàng sát tường phải (X: 75->97, Y: 23->49), chừa lối đi rộng thoáng từ X: 60->75 (0.75m) */}
                <g transform="translate(75, 23)">
                  <rect x="0" y="0" width="22" height="26" rx="1.5" fill="#F1F5F9" stroke="#475569" strokeWidth="0.6" />
                  <rect x="2" y="2" width="8" height="5.5" rx="0.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.3" />
                  <rect x="12" y="2" width="8" height="5.5" rx="0.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.3" />
                  <line x1="0" y1="13" x2="22" y2="13" stroke="#CBD5E1" strokeWidth="0.4" />
                </g>

                {/* PHÒNG NGỦ 2 (2.00m x 1.30m: X: 60->100, Y: 70->96) - GIƯỜNG NẰM SÁT GÓC PHẢI PHÍA DƯỚI */}
                <g transform="translate(74, 76)">
                  <circle cx="0" cy="0" r="1.2" fill="none" stroke="#0284C7" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#0284C7" />
                  <text x="0" y="3.5" fill="#1E293B" fontSize="2.3" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    PHÒNG NGỦ 2
                  </text>
                </g>
                <g transform="translate(68, 77)">
                  {/* Giường ngủ nằm sát tường phải và tường dưới giáp WC */}
                  <rect x="0" y="0" width="29.5" height="18" rx="1" fill="#F1F5F9" stroke="#475569" strokeWidth="0.6" />
                  <rect x="21" y="4" width="7" height="10" rx="0.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.3" />
                </g>

                {/* NHÀ VỆ SINH (2.00m x 1.20m: X: 60->100, Y: 96->120) */}
                <rect x="61" y="97" width="37.5" height="21" fill="#FFF1F2" opacity="0.6" />
                <g transform="translate(78, 104)">
                  <circle cx="0" cy="0" r="1.3" fill="none" stroke="#E11D48" strokeWidth="0.5" />
                  <circle cx="0" cy="0" r="0.5" fill="#E11D48" />
                  <text x="0" y="3.8" fill="#BE123C" fontSize="2.3" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    NHÀ VỆ SINH
                  </text>
                  <g transform="translate(0, 8.5)">
                    <rect x="-8" y="-1.5" width="16" height="3" rx="0.6" fill="#FEE2E2" stroke="#FDA4AF" strokeWidth="0.3" />
                    <text x="0" y="0.6" fill="#9F1239" fontSize="1.3" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                      ⛔ CẤM VÀO (NO ENTRY)
                    </text>
                  </g>
                </g>
                {/* Bồn cầu sát góc phải dưới */}
                <g transform="translate(90, 108)">
                  <rect x="-2" y="-3" width="4" height="2" rx="0.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.4" />
                  <ellipse cx="0" cy="1" rx="2" ry="2.6" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.4" />
                </g>
              </>
            ) : (
              /* =====================================================================
                 B. SLAM / OCCUPANCY GRID VIEW (MATCHING 1:1 METRIC TO 3D)
                 ===================================================================== */
              <>
                {/* Background (Dark Out-of-bounds space) */}
                <rect width="100" height="120" fill="#111827" />

                {/* Walkable White Free Space */}
                <rect x="2" y="2" width="96" height="18" fill="#FFFFFF" />
                <rect x="2" y="21" width="96" height="97" fill="#FFFFFF" />

                {/* Black Boundary Walls */}
                <rect x="1" y="1" width="98" height="118" fill="none" stroke="#000000" strokeWidth="2.8" />
                {/* Entrance Wall */}
                <line x1="1" y1="20" x2="36" y2="20" stroke="#000000" strokeWidth="2.4" />
                <line x1="56" y1="20" x2="99" y2="20" stroke="#000000" strokeWidth="2.4" />

                {/* Vertical Wall */}
                <line x1="60" y1="20" x2="60" y2="52" stroke="#000000" strokeWidth="2.2" />
                <line x1="60" y1="86" x2="60" y2="96" stroke="#000000" strokeWidth="2.2" />
                <line x1="60" y1="112" x2="60" y2="119" stroke="#000000" strokeWidth="2.2" />

                {/* Horizontal Walls */}
                <line x1="60" y1="70" x2="98.5" y2="70" stroke="#000000" strokeWidth="2.2" />
                <line x1="60" y1="96" x2="98.5" y2="96" stroke="#000000" strokeWidth="2.2" />

                {/* Dark Gray Obstacles (Furniture / Counter) */}
                <rect x="4" y="28" width="8" height="34" fill="#64748B" />
                <rect x="15" y="37" width="8" height="16" fill="#94A3B8" />
                <rect x="18" y="69" width="15" height="9" fill="#94A3B8" />
                {/* L-Shaped Kitchen Obstacle (Hugging corner walls) */}
                <path d="M 3 92 L 15 92 L 15 106 L 50 106 L 50 118 L 3 118 Z" fill="#64748B" />
                {/* Master Bed */}
                <rect x="75" y="23" width="22" height="26" fill="#64748B" />
                {/* Bed 2 in bottom right */}
                <rect x="68" y="77" width="29.5" height="18" fill="#64748B" />
                {/* Toilet Obstacle */}
                <rect x="88" y="105" width="8" height="10" fill="#64748B" />
              </>
            )}

            {/* INTERACTIVE TARGET WAYPOINT */}
            {interactiveTarget && (
              <g transform={`translate(${interactiveTarget.x * 20}, ${interactiveTarget.y * 20})`}>
                <circle cx="0" cy="0" r="3.4" fill="none" stroke="#0284C7" strokeWidth="0.8" strokeDasharray="1.2,1.2" />
                <circle cx="0" cy="0" r="0.7" fill="#0284C7" />
                <g transform="translate(0, -6)">
                  <rect x="-9" y="-2" width="18" height="4" rx="1" fill="#0F172A" />
                  <text x="0" y="0.8" fill="#FFFFFF" fontSize="2" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    {interactiveTarget.x.toFixed(2)}m, {interactiveTarget.y.toFixed(2)}m
                  </text>
                </g>
              </g>
            )}

            {/* TRAJECTORY LINE TO TARGET */}
            {interactiveTarget && (
              <line
                x1={rSvgX}
                y1={rSvgY}
                x2={(interactiveTarget.x / 5.0) * 100}
                y2={(interactiveTarget.y / 6.0) * 120}
                stroke="#0284C7"
                strokeWidth="0.8"
                strokeDasharray="2,2"
              />
            )}

            {/* ROBOT MARKER (DIFFERENTIAL ROBOT OR TRIANGLE POSE) */}
            <g>
              {viewStyle === 'slam' ? (
                /* SLAM Mode Robot Marker: Blue Triangle (exact match to user diagram) */
                <g transform={`translate(${rSvgX}, ${rSvgY}) rotate(${robotHeading})`}>
                  <polygon points="0,-3.5 3,3 -3,3" fill="#2563EB" stroke="#FFFFFF" strokeWidth="0.6" />
                </g>
              ) : (
                /* CAD Mode Robot Marker with Vision Cone */
                <>
                  <path
                    d={`M ${rSvgX} ${rSvgY} L ${c1X} ${c1Y} M ${rSvgX} ${rSvgY} L ${c2X} ${c2Y}`}
                    stroke="#0284C7"
                    strokeWidth="0.6"
                    strokeDasharray="1.5,1.5"
                    fill="none"
                  />
                  <g transform={`translate(${rSvgX}, ${rSvgY}) rotate(${robotHeading})`}>
                    <rect x="-2.5" y="-2" width="5" height="4" rx="0.8" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.4" />
                    <rect x="-1.8" y="-2.5" width="3.6" height="0.6" rx="0.3" fill="#0284C7" />
                    <rect x="-1.8" y="1.9" width="3.6" height="0.6" rx="0.3" fill="#0284C7" />
                    <circle cx="0" cy="0" r="0.9" fill="#06B6D4" />
                    <polygon points="2,0 0.8,-0.7 0.8,0.7" fill="#FFFFFF" />
                  </g>
                </>
              )}

              {/* Coordinate badge directly on robot */}
              <g transform={`translate(${rSvgX}, ${rSvgY + 4})`}>
                <rect x="-6.5" y="-1.5" width="13" height="3" rx="0.6" fill="#0F172A" />
                <text x="0" y="0.6" fill="#FFFFFF" fontSize="1.6" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                  {metricX.toFixed(2)}m, {metricY.toFixed(2)}m
                </text>
              </g>

              {/* Floating Tooltip Card */}
              <g transform={`translate(${rSvgX - 15}, ${rSvgY - 11})`}>
                <rect
                  x="0"
                  y="0"
                  width="30"
                  height="8.5"
                  rx="1.4"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="0.5"
                  filter="drop-shadow(0px 2px 4px rgba(0,0,0,0.15))"
                />
                <g transform="translate(2.5, 3)">
                  <rect x="0" y="-1.6" width="5" height="2.2" rx="0.5" fill="#E2E8F0" />
                  <text x="2.5" y="0.1" fill="#475569" fontSize="1.3" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                    NAV
                  </text>
                  <text x="6.5" y="0.1" fill="#64748B" fontSize="1.3" fontFamily="sans-serif" fontWeight="bold">
                    ĐIỀU HƯỚNG
                  </text>
                </g>
                <text x="2.5" y="6.8" fill="#0F172A" fontSize="1.8" fontFamily="monospace" fontWeight="bold">
                  {interactiveTarget
                    ? `Tới: ${interactiveTarget.x.toFixed(2)}m, ${interactiveTarget.y.toFixed(2)}m`
                    : `Đã đến: ${metricX.toFixed(2)}m, ${metricY.toFixed(2)}m`}
                </text>
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* RIGHT: CHÚ THÍCH & BẢNG THỐNG KÊ DIỆN TÍCH (MATCHING USER'S INFOGRAPHIC) */}
      {showLegend && (
        <div className="w-full xl:w-[280px] shrink-0 flex flex-col space-y-3.5">
          {/* 1. Compass / North Indicator */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Compass className="w-5 h-5 text-sky-600 animate-spin-slow" />
              <div>
                <h4 className="text-xs font-bold text-slate-900">HƯỚNG BẮC (N)</h4>
                <p className="text-[10px] text-slate-500 font-mono">Tọa độ: Tây Nam (0,0,0)</p>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full border border-slate-300 flex items-center justify-center font-bold text-xs text-sky-700 bg-sky-50 shadow-inner">
              N ▲
            </div>
          </div>

          {/* 2. CHÚ THÍCH KÝ HIỆU (OR SLAM LEGEND) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 pb-2 border-b border-slate-100 flex items-center justify-between">
              <span>{viewStyle === 'slam' ? 'CHÚ THÍCH SLAM GRID' : 'CHÚ THÍCH KÝ HIỆU'}</span>
              <span className="text-[10px] font-mono text-slate-400">CAD v1</span>
            </h4>

            {viewStyle === 'slam' ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center space-x-2.5">
                  <span className="w-4 h-4 rounded bg-black border border-slate-800" />
                  <span className="text-slate-700 font-medium">Tường (Occupied)</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <span className="w-4 h-4 rounded bg-white border border-slate-300" />
                  <span className="text-slate-700 font-medium">Vùng trống (Free Space)</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <span className="w-4 h-4 rounded bg-slate-500" />
                  <span className="text-slate-700 font-medium">Vật cản / Nội thất</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <span className="text-blue-600 font-black text-sm">▲</span>
                  <span className="text-slate-700 font-medium">Robot Pose</span>
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex items-center space-x-2.5">
                  <span className="w-5 h-1.5 bg-slate-900 rounded-xs" />
                  <span className="text-slate-700 font-medium">Tường</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <span className="w-5 h-1.5 border-t border-b border-sky-600 bg-sky-100 rounded-xs" />
                  <span className="text-slate-700 font-medium">Cửa sổ</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <span className="w-5 h-4 border-l border-t border-slate-800 rounded-tl-full border-dashed" />
                  <span className="text-slate-700 font-medium">Cửa đi (Swing Arc)</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <span className="text-sky-600 font-black text-xs">▲</span>
                  <span className="text-slate-700 font-medium">Cửa chính vào nhà</span>
                </div>
              </div>
            )}
          </div>

          {/* 3. BẢNG THỐNG KÊ DIỆN TÍCH (EXACT MATCH TO USER BLUEPRINT) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 pb-2 border-b border-slate-100">
              BẢNG THỐNG KÊ DIỆN TÍCH
            </h4>
            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Phòng khách:</span>
                <span className="font-mono font-bold text-slate-900">3.00m x 3.00m (9m²)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Phòng ăn:</span>
                <span className="font-mono font-bold text-slate-900">3.00m x 2.00m (6m²)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Phòng bếp:</span>
                <span className="font-mono font-bold text-slate-900">3.00m x 2.00m (6m²)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Phòng ngủ 1:</span>
                <span className="font-mono font-bold text-slate-900">2.00m x 3.00m (6m²)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Phòng ngủ 2:</span>
                <span className="font-mono font-bold text-slate-900">2.00m x 2.00m (4m²)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Nhà vệ sinh:</span>
                <span className="font-mono font-bold text-slate-900">2.00m x 2.00m (4m²)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 text-slate-600">
                <span>Sân vườn:</span>
                <span className="font-mono font-bold text-emerald-700">5.00m x 1.00m (5m²)</span>
              </div>

              <div className="pt-2 mt-2 border-t border-slate-200 space-y-1 text-slate-800 font-bold">
                <div className="flex justify-between">
                  <span>Tổng DT Nhà:</span>
                  <span className="font-mono text-slate-900">30.00 m²</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Tổng DT Sân:</span>
                  <span className="font-mono">5.00 m²</span>
                </div>
                <div className="flex justify-between text-sky-800 text-xs pt-1 border-t border-slate-100">
                  <span>Tổng Diện Tích:</span>
                  <span className="font-mono text-sm">35.00 m²</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
