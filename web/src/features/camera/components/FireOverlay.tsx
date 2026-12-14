import React, { useEffect, useRef } from 'react';
import { LiveFireTrack } from '../hooks/useLiveFire';

const COLORS: Record<string, string> = { fire: '#ef4444', smoke: '#64748b', person: '#38bdf8' };

const textFor = (track: LiveFireTrack, vi?: boolean) => {
  const pct = Number.isFinite(track.confidence) ? ` ${(track.confidence * 100).toFixed(0)}%` : '';
  const life = track.lifecycle && track.lifecycle !== 'NORMAL' && track.lifecycle !== 'RESOLVED'
    ? ` · ${track.lifecycle === 'SUSPECTED' ? (vi ? 'Nghi ngờ' : 'Suspected') : (vi ? 'Đã xác nhận' : 'Confirmed')}`
    : '';
  const label = track.label === 'smoke' ? (vi ? 'KHÓI' : 'SMOKE')
    : track.label === 'person' ? (vi ? 'NGƯỜI' : 'PERSON') : (vi ? 'LỬA' : 'FIRE');
  return `${label}${pct}${life}`;
};

/** RAM-only fire canvas. Bounding boxes use normalized 0..1 coordinates on source frame. */
export const FireOverlay: React.FC<{
  tracks: LiveFireTrack[];
  imageRef: React.RefObject<HTMLImageElement | null>;
  vi?: boolean;
  lifecycle?: string;
}> = ({ tracks, imageRef, vi, lifecycle }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const draw = () => {
      const rect = host.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(ratio, ratio);
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.font = '700 12px ui-sans-serif, system-ui';
      ctx.textBaseline = 'middle';
      const image = imageRef.current;
      const imageRect = image?.getBoundingClientRect();
      const naturalWidth = image?.naturalWidth || 0;
      const naturalHeight = image?.naturalHeight || 0;
      if (!imageRect || naturalWidth <= 0 || naturalHeight <= 0) return;
      const contentScale = Math.min(imageRect.width / naturalWidth, imageRect.height / naturalHeight);
      const contentWidth = naturalWidth * contentScale;
      const contentHeight = naturalHeight * contentScale;
      const contentX = imageRect.left - rect.left + (imageRect.width - contentWidth) / 2;
      const contentY = imageRect.top - rect.top + (imageRect.height - contentHeight) / 2;
      if (lifecycle && lifecycle !== 'NORMAL' && tracks.length === 0) {
        const badge = lifecycle === 'SUSPECTED'
          ? (vi ? 'Nghi ngờ có cháy' : 'FIRE SUSPECTED')
          : lifecycle === 'CONFIRMED'
            ? (vi ? 'Xác nhận có cháy' : 'CONFIRMED')
            : lifecycle === 'RESOLVED'
              ? (vi ? 'Camera đã ngừng ghi nhận lửa' : 'Fire no longer detected')
              : lifecycle;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(8, 8, Math.min(220, ctx.measureText(badge).width + 24), 28);
        ctx.fillStyle = '#fff';
        ctx.fillText(badge, 16, 22);
      }
      for (const track of tracks) {
        const tone = COLORS[track.label.toLowerCase()];
        if (!tone) continue;
        const [x1, y1, x2, y2] = track.bbox;
        const x = contentX + x1 * contentWidth;
        const y = contentY + y1 * contentHeight;
        const width = (x2 - x1) * contentWidth;
        const height = (y2 - y1) * contentHeight;
        const label = textFor(track, vi);
        const labelWidth = Math.min(Math.max(width, 88), Math.max(88, ctx.measureText(label).width + 16));
        ctx.strokeStyle = tone;
        ctx.lineWidth = track.lifecycle === 'SUSPECTED' ? 2 : 2.5;
        ctx.setLineDash(track.lifecycle === 'SUSPECTED' ? [4, 4] : [6, 4]);
        ctx.strokeRect(x, y, width, height);
        ctx.setLineDash([]);
        ctx.fillStyle = tone;
        ctx.fillRect(x, Math.max(0, y - 24), labelWidth, 24);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, x + 8, Math.max(12, y - 12));
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(host);
    if (imageRef.current) observer.observe(imageRef.current);
    imageRef.current?.addEventListener('load', draw);
    const redraw = window.setInterval(draw, 250);
    const image = imageRef.current;
    return () => {
      observer.disconnect();
      window.clearInterval(redraw);
      image?.removeEventListener('load', draw);
    };
  }, [tracks, imageRef, vi, lifecycle]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-40" aria-hidden="true" />;
};
