import React, { useState, useEffect } from 'react';
import { 
  X, 
  Minus, 
  Square, 
  Bot
} from 'lucide-react';
import { MiniVillaGazebo3DView } from './MiniVillaGazebo3DView';

interface FloatingGazeboSimWindowProps {
  isOpen: boolean;
  onClose: () => void;
  robotPos: { x: number; y: number };
  robotHeading: number;
  speedMps: number;
  status: string;
  isRosConnected?: boolean;
  rosUrl?: string;
}

export const FloatingGazeboSimWindow: React.FC<FloatingGazeboSimWindowProps> = ({
  isOpen,
  onClose,
  robotPos,
  robotHeading,
  speedMps: _speedMps,
  status,
  isRosConnected = false,
  rosUrl = import.meta.env.VITE_ROSBRIDGE_URL || 'ws://localhost:9090'
}) => {
  // Window position & state
  const [windowPos, setWindowPos] = useState<{ x: number; y: number }>({ x: 30, y: 110 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  // Dragging logic
  const handleMouseDownHeader = (e: React.MouseEvent) => {
    if (isMaximized) return;
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - windowPos.x,
      y: e.clientY - windowPos.y
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        setWindowPos({
          x: Math.max(10, Math.min(window.innerWidth - 300, e.clientX - dragOffset.x)),
          y: Math.max(10, Math.min(window.innerHeight - 100, e.clientY - dragOffset.y))
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragOffset, isMaximized]);

  if (!isOpen) return null;

  return (
    <div
      style={
        isMaximized
          ? { top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100vh', zIndex: 9999 }
          : { top: `${windowPos.y}px`, left: `${windowPos.x}px`, zIndex: 999 }
      }
      className={`fixed flex flex-col rounded-2xl shadow-2xl border border-slate-300 bg-white text-slate-800 overflow-hidden font-sans select-none transition-[width,height] ${
        isMaximized ? 'w-full h-full' : isMinimized ? 'w-[320px] h-auto' : 'w-[580px] h-[520px]'
      }`}
    >
      {/* 1. FRESH SKY BLUE HEADER BAR (Style trắng sáng, thân thiện người dùng) */}
      <div
        onMouseDown={handleMouseDownHeader}
        className="h-10 bg-gradient-to-r from-[#0284C7] to-sky-600 text-white flex items-center justify-between px-3.5 cursor-move shrink-0 shadow-xs select-none rounded-t-2xl"
      >
        <div className="flex items-center space-x-2">
          <Bot className="w-4 h-4 text-sky-200" />
          <span className="font-bold text-xs tracking-wide">Phòng giả lập gazebo (3D View)</span>
          {isRosConnected ? (
            <span className="flex items-center space-x-1 px-2 py-0.5 bg-white/20 rounded-full text-[10px] font-mono text-white">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>ROS: {rosUrl.replace('ws://', '')}</span>
            </span>
          ) : (
            <span className="flex items-center space-x-1 px-2 py-0.5 bg-white/15 rounded-full text-[10px] font-mono text-sky-100">
              <span>Web Sim 3D</span>
            </span>
          )}
        </div>

        {/* Window Controls: Minimize, Maximize, Close */}
        <div className="flex items-center space-x-1.5">
          {/* Minimize */}
          <button
            type="button"
            onClick={() => setIsMinimized(!isMinimized)}
            className="w-6 h-6 flex items-center justify-center hover:bg-white/20 rounded-lg text-white transition cursor-pointer"
            title={isMinimized ? 'Mở lại' : 'Thu nhỏ'}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {/* Maximize */}
          <button
            type="button"
            onClick={() => setIsMaximized(!isMaximized)}
            className="w-6 h-6 flex items-center justify-center hover:bg-white/20 rounded-lg text-white transition cursor-pointer"
            title={isMaximized ? 'Thu về cửa sổ' : 'Phóng to'}
          >
            <Square className="w-3 h-3" />
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center hover:bg-rose-500 rounded-lg text-white transition cursor-pointer"
            title="Đóng cửa sổ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. 3D SIMULATION CANVAS BODY */}
      {!isMinimized && (
        <div className="relative flex-1 bg-slate-50 overflow-hidden flex flex-col p-2">
          <MiniVillaGazebo3DView
            robotPos={robotPos}
            robotHeading={robotHeading}
            interactiveTarget={null}
            status={status}
            isRosConnected={isRosConnected}
          />
        </div>
      )}
    </div>
  );
};
