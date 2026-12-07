import React, { useEffect, useState } from 'react';
import { formatDateTime } from '../../../utils/dateTime';
import { faceGallerySyncApi, GallerySyncStatus } from '../../../services/faceGallerySyncApi';

export function FaceGallerySyncDetails({ robots, vi, now = Date.now() }: { robots: GallerySyncStatus[]; vi: boolean; now?: number }) {
  const labels = {
    PENDING: vi ? 'Chờ robot áp dụng thay đổi' : 'Waiting for Pi to apply changes',
    IMAGES_READY: vi ? 'Đã lưu ảnh trên robot · AI chưa sẵn sàng' : 'Photos saved on Pi · AI not ready',
    SYNCED: vi ? 'Robot đã xác nhận ảnh và dữ liệu nhận diện' : 'Pi confirmed photos and embeddings',
    ERROR: vi ? 'Đồng bộ lỗi · đang chờ thử lại' : 'Sync failed · waiting for retry',
    STALE: vi ? 'Robot chưa xác nhận gần đây' : 'No recent confirmation from Pi',
  };
  if (!robots.length) return <p>{vi ? 'Nhà này chưa có Robot.' : 'No Robot assigned to this home.'}</p>;
  return <ul className="space-y-3">{robots.map(robot => {
    // Never show a green badge for an old version or an expired heartbeat.
    const matches = robot.appliedVersion === robot.desiredVersion;
    const fresh = robot.lastReportedAt !== null && Number.isFinite(Date.parse(robot.lastReportedAt))
      && now - Date.parse(robot.lastReportedAt) <= 90_000;
    const state = !matches ? 'PENDING' : !fresh ? 'STALE' : robot.state;
    return <li key={robot.robotId} className="rounded-xl border border-slate-200 p-3">
      <p className="font-medium">{vi ? 'Robot tuần tra' : 'Patrol Robot'}</p>
      <p className={state === 'SYNCED' ? 'text-emerald-700' : 'text-amber-800'}>{labels[state] || labels.PENDING}</p>
      <p>{robot.imageCount} {vi ? 'ảnh nhận diện đang hoạt động' : 'active recognition photos'}</p>
      {robot.lastReportedAt && <p>{vi ? 'Xác nhận gần nhất: ' : 'Last report: '}{vi ? formatDateTime(robot.lastReportedAt, true) : robot.lastReportedAt}</p>}
      {state === 'ERROR' && <p>{robot.errorCode === 'AI_PROCESSING_FAILED'
        ? (vi ? 'AI chưa xử lý được ảnh đăng ký.' : 'AI could not process enrollment photos.')
        : (vi ? 'Robot chưa hoàn tất cập nhật ảnh.' : 'Robot has not finished updating photos.')}</p>}
    </li>;
  })}</ul>;
}

const faceGallerySyncCache = new Map<number, GallerySyncStatus[]>();

export function FaceGallerySyncPanel({ houseId, vi }: { houseId: number; vi: boolean }) {
  const cachedRobots = faceGallerySyncCache.get(houseId);
  const [view, setView] = useState<{ houseId: number; robots: GallerySyncStatus[]; error: boolean } | null>(() => {
    return cachedRobots ? { houseId, robots: cachedRobots, error: false } : null;
  });
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    // Freshness must expire even when an HTTP poll is still waiting for a response.
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    if (faceGallerySyncCache.has(houseId)) {
      setView({ houseId, robots: faceGallerySyncCache.get(houseId)!, error: false });
    } else {
      setView(null);
    }
    const refresh = async () => {
      try {
        const robots = await faceGallerySyncApi.status(houseId);
        faceGallerySyncCache.set(houseId, robots);
        if (!closed) setView({ houseId, robots, error: false });
      } catch {
        if (!closed) setView({ houseId, robots: [], error: true });
      } finally {
        if (!closed) timer = setTimeout(refresh, 3000);
      }
    };
    void refresh();
    return () => { closed = true; clearTimeout(timer); };
  }, [houseId]);
  const current = view?.houseId === houseId ? view : null;
  return <section aria-label={vi ? 'Đồng bộ khuôn mặt với robot' : 'Pi gallery sync'} aria-live="polite" className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-600 shadow-sm">
    <h2 className="mb-3 text-sm font-semibold text-slate-900">{vi ? 'Đồng bộ khuôn mặt với robot' : 'Face gallery sync with Pi'}</h2>
    <p className="mb-3">{vi ? 'Ảnh đã lưu trên hệ thống nhưng chưa đồng nghĩa robot đã cập nhật xong. Trạng thái tự làm mới mỗi 3 giây.'
      : 'Saving photos on VPS does not confirm Pi sync. Status refreshes every 3 seconds.'}</p>
    {!current ? <p>{vi ? 'Đang kiểm tra…' : 'Checking…'}</p> : current.error
      ? <p role="alert">{vi ? 'Không kiểm tra được đồng bộ. Chưa xác nhận robot đã cập nhật.' : 'Sync status unavailable. Pi update is not confirmed.'}</p>
      : <FaceGallerySyncDetails robots={current.robots} vi={vi} now={now} />}
  </section>;
}
