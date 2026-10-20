import React from 'react';
import { Navigation } from 'lucide-react';

interface HotelLobbyFloorplanViewProps {
  robotPos: { x: number; y: number };
  robotHeading: number;
  interactiveTarget: { x: number; y: number } | null;
  onFloorplanClick: (e: React.MouseEvent<SVGSVGElement>) => void;
  status: string;
}

export const HotelLobbyFloorplanView: React.FC<HotelLobbyFloorplanViewProps> = ({
  robotPos,
  robotHeading,
  interactiveTarget,
  onFloorplanClick,
  status
}) => {
  // Convert robotPos to 0-10m and 0-6m range
  const metricX = robotPos.x <= 10 ? robotPos.x : (robotPos.x / 100) * 10.0;
  const metricY = robotPos.y <= 6 ? robotPos.y : (robotPos.y / 100) * 6.0;

  const rSvgX = (metricX / 10.0) * 100;
  const rSvgY = (metricY / 6.0) * 60;
  const headRad = ((robotHeading - 90) * Math.PI) / 180;
  const coneLen = 15;
  const spreadAng = 0.45;

  const c1X = rSvgX + Math.cos(headRad - spreadAng) * coneLen;
  const c1Y = rSvgY + Math.sin(headRad - spreadAng) * coneLen;
  const c2X = rSvgX + Math.cos(headRad + spreadAng) * coneLen;
  const c2Y = rSvgY + Math.sin(headRad + spreadAng) * coneLen;

  return (
    <div className="relative w-full aspect-[16/10] bg-white rounded-xl overflow-hidden border border-slate-300 shadow-inner select-none">
      <svg
        className="w-full h-full block cursor-crosshair"
        viewBox="0 0 100 60"
        onClick={onFloorplanClick}
      >
        <defs>
          {/* Subtle Architecture Grid */}
          <pattern id="cadGridSmall" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M 4 0 L 0 0 0 4" fill="none" stroke="#F1F5F9" strokeWidth="0.25" />
          </pattern>
        </defs>
        <rect width="100" height="60" fill="url(#cadGridSmall)" />

        {/* 1. OUTER PERIMETER DOUBLE WALLS (Exact match to CAD drawing) */}
        <rect x="5" y="5" width="90" height="50" fill="none" stroke="#111827" strokeWidth="1.2" />
        <rect x="5.8" y="5.8" width="88.4" height="48.4" fill="none" stroke="#64748B" strokeWidth="0.35" />

        {/* Main Entrance Door Cutout at Bottom (45 to 55) */}
        <rect x="44" y="54" width="12" height="2" fill="#FFFFFF" />
        <line x1="44" y1="55" x2="56" y2="55" stroke="#94A3B8" strokeWidth="0.5" strokeDasharray="1,1" />
        {/* Entrance Door Swing Arc */}
        <path d="M 44 55 A 11 11 0 0 0 55 44" stroke="#111827" strokeWidth="0.5" strokeDasharray="1.2,1.2" fill="none" />
        {/* Entrance Label & Waypoint */}
        <g transform="translate(50, 48)">
          <circle cx="0" cy="0" r="1.2" fill="none" stroke="#64748B" strokeWidth="0.4" />
          <circle cx="0" cy="0" r="0.4" fill="#0284C7" />
          <text x="0" y="3.5" fill="#475569" fontSize="1.8" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
            Cửa Chính Sảnh
          </text>
        </g>

        {/* 2. TOP RIGHT UTILITIES ROOMS */}
        <line x1="64" y1="18" x2="95" y2="18" stroke="#111827" strokeWidth="1.1" />
        <line x1="64" y1="5" x2="64" y2="18" stroke="#111827" strokeWidth="1.1" />
        <line x1="74" y1="5" x2="74" y2="18" stroke="#111827" strokeWidth="1.1" />
        <line x1="84" y1="5" x2="84" y2="18" stroke="#111827" strokeWidth="1.1" />

        {/* A) Restroom (WC) (64 to 74) */}
        <g transform="translate(69, 11)">
          {/* Male icon */}
          <circle cx="-2" cy="-2.5" r="0.8" fill="#111827" />
          <path d="M -2.8 -1.4 L -1.2 -1.4 L -1.2 1.5 L -2.8 1.5 Z" fill="#111827" />
          {/* Female icon */}
          <circle cx="2" cy="-2.5" r="0.8" fill="#111827" />
          <path d="M 1.2 -1.4 L 2.8 -1.4 L 3.2 0.8 L 0.8 0.8 Z" fill="#111827" />
          <text x="0" y="4.5" fill="#1E293B" fontSize="1.6" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
            Nhà Vệ Sinh (WC)
          </text>
        </g>

        {/* B) Elevator (Thang Máy) (74 to 84) */}
        <g transform="translate(79, 11)">
          <rect x="-3" y="-3.5" width="6" height="5" fill="#F8FAFC" stroke="#111827" strokeWidth="0.6" />
          <line x1="0" y1="-3.5" x2="0" y2="1.5" stroke="#111827" strokeWidth="0.5" />
          <path d="M -1.5 -0.5 L -1.5 -2 M -2.2 -1.3 L -1.5 -2 L -0.8 -1.3" stroke="#111827" strokeWidth="0.4" fill="none" />
          <path d="M 1.5 -2 L 1.5 -0.5 M 0.8 -1.2 L 1.5 -0.5 L 2.2 -1.2" stroke="#111827" strokeWidth="0.4" fill="none" />
          <text x="0" y="4.5" fill="#1E293B" fontSize="1.6" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
            Thang Máy
          </text>
        </g>

        {/* C) Staircase (Cầu Thang Bộ) (84 to 95) */}
        <g transform="translate(89.5, 11)">
          {[-3, -1.8, -0.6, 0.6, 1.8].map((sy, i) => (
            <line key={i} x1="-4.5" y1={sy} x2="4.5" y2={sy} stroke="#64748B" strokeWidth="0.4" />
          ))}
          <text x="0" y="4.5" fill="#1E293B" fontSize="1.6" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
            Cầu Thang Bộ
          </text>
        </g>

        {/* 3. BOTTOM RIGHT STAFF & OFFICES */}
        <line x1="66" y1="31" x2="95" y2="31" stroke="#111827" strokeWidth="1.1" />
        <line x1="66" y1="31" x2="66" y2="55" stroke="#111827" strokeWidth="1.1" />
        <line x1="77" y1="31" x2="77" y2="55" stroke="#111827" strokeWidth="1.1" />
        <line x1="66" y1="41" x2="77" y2="41" stroke="#111827" strokeWidth="0.7" />

        <text x="71.5" y="36.5" fill="#1E293B" fontSize="1.7" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
          Front Desk
        </text>
        <g transform="translate(71.5, 48)">
          <circle cx="0" cy="-2" r="0.9" fill="none" stroke="#64748B" strokeWidth="0.4" />
          <text x="0" y="1" fill="#475569" fontSize="1.6" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
            Phòng Nội Bộ
          </text>
        </g>
        <text x="86" y="44" fill="#1E293B" fontSize="2" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
          Staff Only
        </text>

        {/* 4. RECEPTION COUNTER (L-SHAPE) */}
        <g transform="translate(0, 0)">
          <path
            d="M 43 27 L 43 42 L 53 42 L 53 37 L 47 37 L 47 27 Z"
            fill="#E6D5C3"
            stroke="#111827"
            strokeWidth="0.9"
          />
          <g transform="translate(48, 32)">
            <circle cx="0" cy="0" r="1.2" fill="none" stroke="#64748B" strokeWidth="0.4" />
            <circle cx="0" cy="0" r="0.4" fill="#0284C7" />
            <text x="0" y="3.5" fill="#475569" fontSize="1.8" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
              Quầy Lễ Tân
            </text>
          </g>
        </g>

        {/* 5. SOFA AREA (LEFT) */}
        <g transform="translate(0, 0)">
          <rect x="8" y="10" width="7" height="12" rx="3.5" fill="#FFFFFF" stroke="#111827" strokeWidth="0.9" />
          <rect x="8" y="24" width="7" height="12" rx="3.5" fill="#FFFFFF" stroke="#111827" strokeWidth="0.9" />
          <rect x="8" y="38" width="7" height="12" rx="3.5" fill="#FFFFFF" stroke="#111827" strokeWidth="0.9" />

          <g transform="translate(23, 30)">
            <circle cx="0" cy="0" r="1.2" fill="none" stroke="#64748B" strokeWidth="0.4" />
            <circle cx="0" cy="0" r="0.4" fill="#0284C7" />
            <text x="0" y="3.5" fill="#475569" fontSize="1.8" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
              Khu Sofa Sảnh
            </text>
          </g>
        </g>

        {/* 6. INTERACTIVE TARGET WAYPOINT (When clicked or navigating) */}
        {interactiveTarget && (
          <g transform={`translate(${(interactiveTarget.x / 10) * 100}, ${(interactiveTarget.y / 6) * 60})`}>
            {/* Dashed Target Circle */}
            <circle cx="0" cy="0" r="3.2" fill="none" stroke="#111827" strokeWidth="0.6" strokeDasharray="1.2,1.2" />
            <circle cx="0" cy="0" r="0.6" fill="#111827" />
            {/* Black Target Badge */}
            <g transform="translate(0, -5.5)">
              <rect x="-8" y="-1.8" width="16" height="3.6" rx="0.8" fill="#111827" />
              <text x="0" y="0.7" fill="#FFFFFF" fontSize="1.8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                {interactiveTarget.x.toFixed(2)}m, {interactiveTarget.y.toFixed(2)}m
              </text>
            </g>
          </g>
        )}

        {/* 7. NAVIGATION TRAJECTORY LINE TO TARGET */}
        {interactiveTarget && (
          <line
            x1={rSvgX}
            y1={rSvgY}
            x2={(interactiveTarget.x / 10) * 100}
            y2={(interactiveTarget.y / 6) * 60}
            stroke="#111827"
            strokeWidth="0.6"
            strokeDasharray="2,2"
          />
        )}

        {/* 8. ROBOT MARKER & FORWARD VISION CONE */}
        <g>
          {/* Vision FOV Cone */}
          <path
            d={`M ${rSvgX} ${rSvgY} L ${c1X} ${c1Y} M ${rSvgX} ${rSvgY} L ${c2X} ${c2Y}`}
            stroke="#111827"
            strokeWidth="0.5"
            strokeDasharray="1.2,1.2"
          />

          {/* Robot Body */}
          <g transform={`translate(${rSvgX}, ${rSvgY}) rotate(${robotHeading})`}>
            <rect x="-2.2" y="-1.6" width="4.4" height="3.2" rx="0.6" fill="#1E293B" stroke="#00F0FF" strokeWidth="0.3" />
            <rect x="-1.5" y="-2" width="3" height="0.5" rx="0.2" fill="#0284C7" />
            <rect x="-1.5" y="1.5" width="3" height="0.5" rx="0.2" fill="#0284C7" />
            <circle cx="0" cy="0" r="0.7" fill="#06B6D4" />
            <polygon points="1.8,0 0.8,-0.6 0.8,0.6" fill="#FFFFFF" />
          </g>

          {/* Coordinate badge directly on robot */}
          <g transform={`translate(${rSvgX}, ${rSvgY + 3.2})`}>
            <rect x="-5" y="-1.2" width="10" height="2.4" rx="0.5" fill="#0F172A" />
            <text x="0" y="0.5" fill="#FFFFFF" fontSize="1.3" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              {metricX.toFixed(2)}m, {metricY.toFixed(2)}m
            </text>
          </g>

          {/* Floating Tooltip Card above robot (exact match to screenshot) */}
          <g transform={`translate(${rSvgX - 12}, ${rSvgY - 8.5})`}>
            <rect
              x="0"
              y="0"
              width="24"
              height="7.5"
              rx="1.2"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="0.4"
              filter="drop-shadow(0px 2px 4px rgba(0,0,0,0.12))"
            />
            {/* Header: NAV ĐIỀU HƯỚNG */}
            <g transform="translate(2, 2.6)">
              <rect x="0" y="-1.4" width="4.2" height="2" rx="0.4" fill="#E2E8F0" />
              <text x="2.1" y="0.1" fill="#475569" fontSize="1.1" fontFamily="sans-serif" fontWeight="bold" textAnchor="middle">
                NAV
              </text>
              <text x="5.2" y="0.1" fill="#64748B" fontSize="1.1" fontFamily="sans-serif" fontWeight="bold">
                ĐIỀU HƯỚNG
              </text>
            </g>
            {/* Content: Đã đến / Tới */}
            <text x="2" y="5.8" fill="#0F172A" fontSize="1.5" fontFamily="monospace" fontWeight="bold">
              {interactiveTarget
                ? `Tới: ${interactiveTarget.x.toFixed(2)}m, ${interactiveTarget.y.toFixed(2)}m  +`
                : `Đã đến: ${metricX.toFixed(2)}m, ${metricY.toFixed(2)}m`}
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
};
