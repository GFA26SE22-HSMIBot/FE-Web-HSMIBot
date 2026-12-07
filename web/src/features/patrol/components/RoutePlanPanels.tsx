import React, { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { routePlanApi, type MissionRouteView, type WorkflowRoutePreview } from '../../../services/routePlanApi';
import { TERMINAL_MISSIONS } from '../workflowContract';
import { MissionRouteMap } from './MissionRouteMap';
import { RoutePlanSkeleton } from '../../../components/ui/SkeletonShimmer';

const POLL_MS = 2000;
const missionRouteCache = new Map<number, MissionRouteView>();

/** Route plan, per-target progress and live robot position of one Mission; polls while the Mission runs. */
export const MissionRoutePanel: React.FC<{ missionId: number; missionStatus?: string | null; vi: boolean }> = ({ missionId, missionStatus, vi }) => {
  const cachedRoute = missionRouteCache.get(missionId) ?? null;
  const [view, setView] = useState<MissionRouteView | null>(cachedRoute);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!cachedRoute);
  const terminal = missionStatus ? TERMINAL_MISSIONS.has(missionStatus) : false;

  useEffect(() => {
    const hit = missionRouteCache.get(missionId) ?? null;
    if (hit) {
      setView(hit);
      setLoading(false);
      setError(null);
      if (terminal) return;
    } else {
      setView(null);
      setLoading(true);
    }

    let alive = true;
    const controller = new AbortController();
    let timer: number | undefined;
    let stablePolls = 0;
    let previousSnapshot = hit ? JSON.stringify(hit) : '';
    let inFlight = false;
    let hasLoaded = Boolean(hit);
    const load = async () => {
      if (!alive || document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      try {
        const next = await routePlanApi.missionRoute(missionId, controller.signal);
        if (alive) {
          hasLoaded = true;
          missionRouteCache.set(missionId, next);
          const snapshot = JSON.stringify(next);
          stablePolls = snapshot === previousSnapshot ? stablePolls + 1 : 0;
          previousSnapshot = snapshot;
          setView(next);
          setError(null);
        }
      } catch (cause) {
        if (alive && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        inFlight = false;
        if (alive) setLoading(false);
        if (alive && !terminal && document.visibilityState === 'visible') {
          const delay = stablePolls === 0 ? POLL_MS : Math.min(15000, POLL_MS * (2 ** Math.min(stablePolls, 3)));
          timer = window.setTimeout(load, delay);
        }
      }
    };
    timer = window.setTimeout(load, 0);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
      } else if (!terminal || !hasLoaded) {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(load, 0);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      alive = false;
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [missionId, terminal]);

  if (loading && !view) return <RoutePlanSkeleton ariaLabel={vi ? 'Đang tải lộ trình…' : 'Loading route…'} />;
  if (error && !view) return <p className="text-xs text-rose-600">{error}</p>;
  if (!view) return null;
  if (!view.plan) {
    return (
      <p className="text-xs text-slate-500">
        {vi
          ? 'Nhiệm vụ này không có kế hoạch lộ trình (không có bước di chuyển, hoặc bắt đầu trước khi hệ thống lưu kế hoạch).'
          : 'This Mission has no route plan (no navigation steps, or it started before plans were recorded).'}
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {error && <p className="text-[11px] text-amber-700">{vi ? 'Không cập nhật được, đang hiện dữ liệu gần nhất:' : 'Refresh failed, showing last data:'} {error}</p>}
      <MissionRouteMap plan={view.plan} view={view} vi={vi} />
    </div>
  );
};

/** On-demand preview of the route a saved Workflow would produce now, with the issues that would block a Mission. */
export const WorkflowRoutePreviewPanel: React.FC<{ houseId: number; workflowId: number; vi: boolean; stale?: boolean }> = ({ houseId, workflowId, vi, stale }) => {
  const [preview, setPreview] = useState<WorkflowRoutePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPreview(await routePlanApi.workflowPreview(houseId, workflowId));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [houseId, workflowId]);

  useEffect(() => { setPreview(null); setError(null); }, [houseId, workflowId]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-slate-600">
          {vi ? 'Lộ trình hệ thống sẽ áp dụng nếu bắt đầu nhiệm vụ ngay bây giờ (theo bản đã lưu).' : 'The route the Backend would freeze if a Mission started now (saved version).'}
        </p>
        <button type="button" onClick={() => void load()} disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {loading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {preview ? (vi ? 'Làm mới' : 'Refresh') : (vi ? 'Xem trước lộ trình' : 'Preview route')}
        </button>
      </div>
      {stale && preview && <p className="text-[11px] text-amber-700">{vi ? 'Có thay đổi chưa lưu; bản xem trước chưa phản ánh chúng.' : 'Unsaved changes are not reflected in this preview.'}</p>}
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
      {preview && !preview.plan && (
        <ul className="space-y-1 text-[11px] text-rose-700">
          {preview.issues.length
            ? preview.issues.map(issue => <li key={`${issue.code}|${issue.message}`}>{!vi && <><span className="font-mono">{issue.code}</span> — </>}{issue.message}</li>)
            : <li>{vi ? 'Quy trình không có bước di chuyển nên không có lộ trình.' : 'This workflow has no navigation steps, so there is no route.'}</li>}
        </ul>
      )}
      {preview?.plan && <MissionRouteMap plan={preview.plan} issues={preview.issues} vi={vi} />}
      {preview?.plan && preview.valid && <p className="text-[11px] font-semibold text-emerald-700">{vi ? 'Không có lỗi chặn nhiệm vụ.' : 'No blocking issues.'}</p>}
    </div>
  );
};
