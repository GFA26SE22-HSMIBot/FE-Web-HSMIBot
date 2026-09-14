import React from 'react';
import { MapPin, Navigation, Compass, Layers } from 'lucide-react';
import { WorkflowStepItem } from './workflowTypes';

interface RoutePreviewProps {
  steps: WorkflowStepItem[];
  selectedStepId: string;
  onSelectStep: (id: string) => void;
  robotPosition?: { x: number; y: number } | null;
  lang?: 'vi' | 'en';
}

export const RoutePreview: React.FC<RoutePreviewProps> = ({
  steps,
  selectedStepId,
  onSelectStep,
  robotPosition,
  lang = 'vi'
}) => {
  // SVG route path calculation
  const pathD = steps
    .filter(s => s.x !== undefined && s.y !== undefined)
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${s.x} ${s.y}`)
    .join(' ');

  const selectedStep = steps.find(s => s.id === selectedStepId);

  return (
    <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
      {/* Route Preview Header */}
      <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Navigation className="w-3.5 h-3.5 text-[#0284C7]" />
          <span className="text-xs font-bold text-[#0F172A]">
            {lang === 'vi' ? 'Bản đồ tuyến đường 2D' : 'Route Preview (2D Map)'}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] font-semibold text-[10px] border border-[#BAE6FD]">
            {lang === 'vi' ? 'Tầng 1' : 'Floor 1'}
          </span>
        </div>

        <div className="flex items-center space-x-1.5 text-[10px] text-[#64748B] font-mono">
          <span>{steps.length} {lang === 'vi' ? 'Điểm dừng' : 'Waypoints'}</span>
        </div>
      </div>

      {/* 2D Floorplan Canvas Container */}
      <div className="p-3 bg-[#F8FAFC]">
        <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-lg overflow-hidden border border-slate-800 shadow-inner select-none">
          {/* Subtle grid pattern */}
          <div 
            className="absolute inset-0 opacity-15" 
            style={{ 
              backgroundImage: 'radial-gradient(#38bdf8 1px, transparent 1px)', 
              backgroundSize: '16px 16px' 
            }} 
          />

          {/* Room Boundaries & Labels */}
          <div className="absolute inset-2 border border-slate-800/80 rounded pointer-events-none">
            {/* Living Room Area */}
            <div className="absolute top-2 left-2 w-[42%] h-[45%] border border-slate-800/60 rounded bg-slate-900/40 p-1.5">
              <span className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                {lang === 'vi' ? 'Phòng Khách' : 'Living Room'}
              </span>
            </div>

            {/* Kitchen Area */}
            <div className="absolute bottom-2 left-2 w-[38%] h-[45%] border border-slate-800/60 rounded bg-slate-900/40 p-1.5">
              <span className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                {lang === 'vi' ? 'Khu Bếp' : 'Kitchen'}
              </span>
            </div>

            {/* Master Bedroom */}
            <div className="absolute top-2 right-2 w-[45%] h-[45%] border border-slate-800/60 rounded bg-slate-900/40 p-1.5">
              <span className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                {lang === 'vi' ? 'Phòng Master' : 'Master Bed'}
              </span>
            </div>

            {/* Entrance Area */}
            <div className="absolute bottom-2 left-[44%] w-[26%] h-[38%] border border-slate-800/60 rounded bg-slate-900/40 p-1.5">
              <span className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                {lang === 'vi' ? 'Cửa Chính' : 'Entrance'}
              </span>
            </div>

            {/* Dock Area */}
            <div className="absolute bottom-2 right-2 w-[24%] h-[40%] border border-emerald-900/40 rounded bg-emerald-950/20 p-1.5">
              <span className="text-[9px] font-semibold text-emerald-600/80 uppercase tracking-wider">
                {lang === 'vi' ? 'Trạm Sạc' : 'Dock Base'}
              </span>
            </div>
          </div>

          {/* SVG Vector Route Lines */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
            {pathD && (
              <>
                {/* Glow route line */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.5"
                  strokeDasharray="3 2"
                  className="opacity-70"
                />
                {/* Sharp core route */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </>
            )}
          </svg>

          {/* Numbered Waypoint Badges on Canvas */}
          {steps.map((step, idx) => {
            const isSelected = selectedStepId === step.id;
            return (
              <button
                key={`map_node_${step.id}`}
                type="button"
                onClick={() => onSelectStep(step.id)}
                style={{ left: `${step.x}%`, top: `${step.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 group transition-all duration-200 cursor-pointer ${
                  isSelected ? 'scale-125' : 'hover:scale-110'
                }`}
                title={lang === 'vi' ? `Bước ${idx + 1}: ${step.name} (${step.endpointName})` : `Step ${idx + 1}: ${step.name} (${step.endpointName})`}
              >
                {/* Pulse ring for selected step */}
                {isSelected && (
                  <span className="absolute -inset-1.5 rounded-full bg-sky-400/40 animate-ping" />
                )}

                <div className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-black border shadow-lg transition ${
                  isSelected
                    ? 'bg-[#0284C7] text-white border-white ring-2 ring-sky-400'
                    : 'bg-slate-800 text-slate-200 border-slate-600 hover:border-slate-400'
                }`}>
                  {String(idx + 1).padStart(2, '0')}
                </div>

                {/* Tooltip on hover or selection */}
                <div className={`absolute top-full left-1/2 -translate-x-1/2 mt-1 px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-700 text-white text-[9px] font-sans font-medium whitespace-nowrap pointer-events-none transition ${
                  isSelected ? 'opacity-100 z-30' : 'opacity-0 group-hover:opacity-100'
                }`}>
                  {step.endpointName}
                </div>
              </button>
            );
          })}

          {/* Robot marker during test simulation */}
          {robotPosition && (
            <div
              style={{ left: `${robotPosition.x}%`, top: `${robotPosition.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none transition-all duration-500"
            >
              <div className="relative">
                <span className="absolute -inset-2 rounded-full bg-emerald-500/50 animate-ping" />
                <div className="w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow-md flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-white" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Legend / Selected endpoint highlight */}
        <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B] px-1">
          <div className="flex items-center space-x-1.5 truncate">
            <MapPin className="w-3 h-3 text-[#0284C7] shrink-0" />
            <span className="truncate">
              {lang === 'vi' ? 'Đã chọn:' : 'Selected:'} <strong className="text-[#0F172A]">{selectedStep ? selectedStep.endpointName : (lang === 'vi' ? 'Chưa chọn' : 'None')}</strong>
            </span>
          </div>

          <span className="text-[10px] text-[#94A3B8] font-mono shrink-0">
            {lang === 'vi' ? 'Đồng bộ điểm tọa độ' : 'Interactive Node Sync'}
          </span>
        </div>
      </div>
    </div>
  );
};
