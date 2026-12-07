import React, { useEffect, useRef } from 'react';
import { LiveRecognitionTrack } from '../hooks/useLiveRecognition';

const color: Record<string, string> = {
  KNOWN: '#10b981', VISITOR: '#0ea5e9', UNKNOWN: '#e11d48', UNVERIFIED: '#d97706',
};

const textFor = (track: LiveRecognitionTrack, vi?: boolean) => {
  if (track.status === 'KNOWN' || track.status === 'VISITOR') {
    return track.displayName || (vi ? (track.status === 'VISITOR' ? 'Khách quen' : 'Người nhà') : track.status);
  }
  if (track.status === 'UNKNOWN') return vi ? 'NGƯỜI LẠ' : 'UNKNOWN';
  return vi ? 'CHƯA XÁC MINH' : 'UNVERIFIED';
};

/** RAM-only multi-face canvas. Bounding boxes use normalized 0..1 coordinates. */
export const RecognitionOverlay: React.FC<{
  tracks: LiveRecognitionTrack[];
  imageRef: React.RefObject<HTMLImageElement | null>;
  vi?: boolean;
}> = ({ tracks, imageRef, vi }) => {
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
      for (const track of tracks) {
        const [x1, y1, x2, y2] = track.bbox;
        const x = contentX + x1 * contentWidth;
        const y = contentY + y1 * contentHeight;
        const width = (x2 - x1) * contentWidth;
        const height = (y2 - y1) * contentHeight;
        const tone = color[track.status] || color.UNVERIFIED;
        const label = textFor(track, vi);
        const labelWidth = Math.min(width, Math.max(72, ctx.measureText(label).width + 16));
        ctx.strokeStyle = tone;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, width, height);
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
  }, [tracks, imageRef, vi]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-40" aria-hidden="true" />;
};
