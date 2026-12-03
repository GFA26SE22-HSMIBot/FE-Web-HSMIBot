import React, { useEffect, useRef, useState } from 'react';
import { mappingApi, EndpointView, Point, ZoneType } from '../../services/mappingApi';
import { ArrowUp, ArrowDown, Trash2, Check, Loader2, Navigation, AlertCircle } from 'lucide-react';
import { zoneEndpointCandidates } from './zoneEndpointCandidates';

export const ZoneEndpointOrderPanel: React.FC<{
  mapId: number;
  zoneId: number;
  endpoints: EndpointView[];
  vi: boolean;
  polygon?: Point[];
  zoneType?: ZoneType;
}> = ({ mapId, zoneId, endpoints, vi, polygon, zoneType }) => {
  const [ordered, setOrdered] = useState<EndpointView[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  const alive = useRef(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setSaved(false);
    setLoadFailed(false);

    mappingApi
      .zoneEndpoints(mapId, zoneId, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setOrdered(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setLoadFailed(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      alive.current = false;
      controller.abort();
    };
  }, [mapId, zoneId, reload]);

  const candidates = zoneEndpointCandidates(endpoints, zoneId, ordered, polygon);

  const change = (value: EndpointView[]) => {
    setOrdered(value);
    setSaved(false);
  };

  const move = (index: number, delta: number) => {
    const next = [...ordered];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    change(next);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await mappingApi.replaceZoneEndpoints(
        mapId,
        zoneId,
        ordered.map((e) => e.endpointId)
      );
      if (alive.current) {
        setOrdered(result);
        setSaved(true);
        setTimeout(() => {
          if (alive.current) setSaved(false);
        }, 3000);
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Error');
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-sky-100 bg-white p-3 text-xs shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Navigation className="h-3.5 w-3.5 text-sky-600" />
          <span>{vi ? 'Điểm tuần tra thuộc Zone' : 'Zone Patrol Waypoints'}</span>
        </div>
        <span className="font-mono text-[10px] text-slate-400">
          {ordered.length}/16 {vi ? 'điểm' : 'pts'}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-4 text-slate-400 gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          <span className="text-[11px]">{vi ? 'Đang tải danh sách điểm...' : 'Loading waypoints...'}</span>
        </div>
      ) : (
        <>
          {ordered.length > 0 ? (
            <ol className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {ordered.map((endpoint, i) => (
                <li
                  key={endpoint.endpointId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 transition hover:bg-slate-100/70"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-sky-100 text-[10px] font-black text-sky-800">
                      {i + 1}
                    </span>
                    <div className="truncate">
                      <span className="font-bold text-slate-900 truncate block text-[11px]">
                        {endpoint.name}
                      </span>
                      <span className="font-mono text-[9px] text-slate-400 block truncate">
                        {endpoint.endpointKey}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={saving || i === 0}
                      aria-label={`Move ${endpoint.endpointKey} up`}
                      onClick={() => move(i, -1)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-20 cursor-pointer"
                      title={vi ? 'Di chuyển lên' : 'Move up'}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || i === ordered.length - 1}
                      aria-label={`Move ${endpoint.endpointKey} down`}
                      onClick={() => move(i, 1)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-20 cursor-pointer"
                      title={vi ? 'Di chuyển xuống' : 'Move down'}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      aria-label={`Remove ${endpoint.endpointKey}`}
                      onClick={() => change(ordered.filter((e) => e.endpointId !== endpoint.endpointId))}
                      className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-20 cursor-pointer"
                      title={vi ? 'Xóa khỏi Zone' : 'Remove from zone'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="rounded-lg border border-dashed border-amber-200 bg-amber-50/60 p-2.5 text-center text-[11px] text-amber-800">
              <p className="font-semibold">{vi ? 'Chưa có điểm tuần tra nào' : 'No patrol waypoints yet'}</p>
              <p className="mt-0.5 text-[10px] text-amber-700/80">
                {vi ? 'Cần ít nhất 1 Endpoint để chạy PATROL_ZONE.' : 'At least 1 endpoint is required for PATROL_ZONE.'}
              </p>
            </div>
          )}

          {zoneType && zoneType !== 'SPEED' ? (
            <p className="rounded-lg bg-rose-50 p-2 text-[11px] text-rose-700">
              {vi
                ? zoneType === 'KEEP_OUT'
                  ? 'Zone cấm vào không nhận điểm tuần tra: Robot không được đi vào Zone này.'
                  : 'Chỉ Zone giới hạn tốc độ (SPEED) được gán điểm tuần tra. Zone không giới hạn tốc độ không tuần tra.'
                : zoneType === 'KEEP_OUT'
                  ? 'A keep-out Zone takes no patrol waypoints: the robot may not enter it.'
                  : 'Only SPEED zones receive patrol waypoints. Free-speed zones are not patrolled.'}
            </p>
          ) : (
            <div className="space-y-1 pt-1">
              <select
                aria-label={vi ? 'Thêm Endpoint vào Zone' : 'Add endpoint to Zone'}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500"
                value=""
                disabled={saving || loadFailed || ordered.length >= 16 || candidates.length === 0}
                onChange={(e) => {
                  const endpoint = candidates.find((x) => x.endpointId === Number(e.target.value));
                  if (endpoint) change([...ordered, endpoint]);
                }}
              >
                <option value="">
                  {candidates.length === 0
                    ? vi ? 'Không còn waypoint nào nằm trong Zone' : 'No more waypoints inside this Zone'
                    : vi ? '+ Thêm waypoint nằm trong Zone...' : '+ Add a waypoint inside this Zone...'}
                </option>
                {candidates.map((e) => (
                  <option key={e.endpointId} value={e.endpointId}>
                    {e.name} ({e.endpointKey})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-400">
                {vi
                  ? 'Chỉ hiện waypoint nằm trong Zone trên bản đồ; dock, điểm dừng và waypoint của Zone khác không hiện.'
                  : 'Only waypoints inside this Zone on the map; docks, stop points and other Zones’ waypoints are hidden.'}
              </p>
            </div>
          )}

          {/* ACTION BUTTONS & FEEDBACK */}
          <div className="flex items-center justify-between pt-1 gap-2">
            <button
              type="button"
              disabled={saving || loadFailed || ordered.length > 16}
              onClick={() => void save()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-sky-700 disabled:opacity-40 transition cursor-pointer"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              <span>{vi ? 'Lưu thứ tự tuần tra' : 'Save Route Order'}</span>
            </button>

            {saved && (
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 animate-in fade-in">
                <Check className="h-3.5 w-3.5" />
                <span>{vi ? 'Đã lưu!' : 'Saved!'}</span>
              </span>
            )}
          </div>
        </>
      )}

      {!!error && (
        <div role="alert" className="flex items-start gap-1.5 rounded-lg bg-rose-50 p-2 text-[11px] text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p>{error}</p>
            <button
              type="button"
              className="mt-1 text-xs font-bold underline hover:text-rose-900 cursor-pointer"
              onClick={() => setReload((n) => n + 1)}
            >
              {vi ? 'Thử lại' : 'Retry'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
