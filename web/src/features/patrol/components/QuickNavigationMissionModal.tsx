import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Check, Clock3, LoaderCircle, MapPin, Navigation, Play, Plus, Trash2, X } from 'lucide-react';
import { EndpointView, MapView, mappingApi } from '../../../services/mappingApi';
import { codeMessage, describeError } from '../../../services/apiErrors';
import { robotMapMismatch } from '../../mapping/multiMap';
import { HouseRobotSummary, MissionView, missionApi } from '../../../services/missionApi';
import { WorkflowDefinition, workflowApi } from '../../../services/workflowApi';
import { buildQuickNavigationComposite, QuickNavigationItem } from '../quickNavigationMission';
import { ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { useLiveRobotStatus } from '../../mapping/hooks/useLiveRobotStatus';
import { navigationModeBlock } from '../../mapping/mappingStudio';

type Phase = 'workflow' | 'mission' | 'start';
type PhaseState = 'idle' | 'busy' | 'done' | 'error';

interface Row { id: string; item: QuickNavigationItem }

interface Props {
  houseId: number;
  vi: boolean;
  onClose: () => void;
  /** Called once a Mission exists so the page can select it and show its live progress. */
  onMissionReady: (mission: MissionView) => void;
}

const rowId = () => Math.random().toString(36).slice(2);

function robotStatusLabel(status: string, vi: boolean): string {
  if (!vi) return status;
  const labels: Record<string, string> = {
    IDLE: 'Sẵn sàng',
    ONLINE: 'Trực tuyến',
    RUNNING: 'Đang hoạt động',
    BUSY: 'Đang bận',
    CHARGING: 'Đang sạc',
    PAUSED: 'Tạm dừng',
    OFFLINE: 'Ngoại tuyến',
    ERROR: 'Đang gặp lỗi',
    FAULTED: 'Đang gặp lỗi',
  };
  return labels[status] ?? status;
}

export function QuickNavigationMissionModal({ houseId, vi, onClose, onMissionReady }: Props) {
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  /** Quick missions always use the House Active Map; null = not set (ACTIVE_MAP_NOT_SET). */
  const [activeMap, setActiveMap] = useState<MapView | null>(null);
  const [robots, setRobots] = useState<HouseRobotSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState(() => `${vi ? 'Di chuyển nhanh' : 'Quick navigation'} ${new Date().toLocaleTimeString(vi ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' })}`);
  const [robotId, setRobotId] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [pickKey, setPickKey] = useState('');
  const [phases, setPhases] = useState<Record<Phase, PhaseState>>({ workflow: 'idle', mission: 'idle', start: 'idle' });
  const [error, setError] = useState('');
  const [mission, setMission] = useState<MissionView | null>(null);
  // Reused on retry so a failed phase never creates a second Workflow or Mission.
  const workflowRef = useRef<WorkflowDefinition | null>(null);
  const idempotencyKeyRef = useRef(`web-quick-nav-${crypto.randomUUID()}`);

  useEffect(() => {
    let current = true;
    Promise.all([
      mappingApi.getActiveMap(houseId).then(async map => ({ map, eps: map ? await mappingApi.listEndpoints(map.mapId) : [] })),
      missionApi.listRobots(houseId),
    ]).then(([{ map, eps }, rbs]) => {
      if (!current) return;
      setActiveMap(map);
      setEndpoints(eps);
      setRobots(rbs);
      setPickKey(eps[0]?.endpointKey ?? '');
      setRobotId(String(rbs[0]?.robotId ?? ''));
    }).catch(cause => {
      if (current) setLoadError(cause instanceof Error ? (describeError(cause.message, vi)?.message || cause.message) : (vi ? 'Không thể tải bản đồ hoặc điểm đến của nhà.' : 'Cannot load house map/endpoints.'));
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [houseId, vi]);

  const live = useLiveRobotStatus(houseId, true);
  const modeBlock = live.status && String(live.status.robotId) === robotId ? navigationModeBlock(live.status.mode) : null;
  const mapBlock = loading || loadError ? null : !activeMap ? codeMessage('ACTIVE_MAP_NOT_SET', vi)
    : live.status && String(live.status.robotId) === robotId ? robotMapMismatch(activeMap, live.status.mode) : null;
  const busy = Object.values(phases).includes('busy');
  const started = phases.start === 'done';
  const locked = busy || !!workflowRef.current;

  const addEndpoint = () => {
    const ep = endpoints.find(e => e.endpointKey === pickKey);
    if (!ep) return;
    setRows(prev => [...prev, { id: rowId(), item: { kind: 'MOVE', endpointKey: ep.endpointKey, label: ep.name || ep.endpointKey } }]);
  };
  const addWait = () => setRows(prev => [...prev, { id: rowId(), item: { kind: 'WAIT' } }]);
  const move = (index: number, delta: number) => setRows(prev => {
    const target = index + delta;
    if (target < 0 || target >= prev.length) return prev;
    const next = [...prev];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  const setPhase = (phase: Phase, state: PhaseState) => setPhases(prev => ({ ...prev, [phase]: state }));

  const run = async () => {
    setError('');
    const robot = Number(robotId);
    if (!Number.isSafeInteger(robot) || robot <= 0) { setError(vi ? 'Vui lòng chọn Robot.' : 'Please select a robot.'); return; }
    if (modeBlock) { setError(modeBlock); return; }
    if (mapBlock) { setError(mapBlock); return; }
    let composite;
    try { composite = buildQuickNavigationComposite(name, rows.map(r => r.item), { mapId: activeMap?.mapId }); }
    catch (cause) { setError(cause instanceof Error ? (describeError(cause.message, vi)?.message || cause.message) : String(cause)); return; }

    let current: Phase = 'workflow';
    try {
      if (!workflowRef.current) {
        setPhase('workflow', 'busy');
        workflowRef.current = await workflowApi.createComposite(houseId, composite);
      }
      setPhase('workflow', 'done');
      current = 'mission';
      let created = mission;
      if (!created) {
        setPhase('mission', 'busy');
        created = await missionApi.create(houseId, {
          robotId: robot, workflowId: workflowRef.current.workflowId, name: composite.name, type: 'NAVIGATION', triggerType: 'MANUAL',
        }, idempotencyKeyRef.current);
        setMission(created);
        onMissionReady(created);
      }
      setPhase('mission', 'done');
      current = 'start';
      setPhase('start', 'busy');
      const startedMission = await missionApi.start(created.id);
      setMission(startedMission);
      setPhase('start', 'done');
      onMissionReady(startedMission);
    } catch (cause) {
      setPhase(current, 'error');
      setError(cause instanceof Error ? (describeError(cause.message, vi)?.message || cause.message) : String(cause));
    }
  };

  const phaseRows: Array<{ key: Phase; label: string }> = [
    { key: 'workflow', label: vi ? '1. Chuẩn bị lộ trình' : '1. Prepare route' },
    { key: 'mission', label: vi ? '2. Tạo nhiệm vụ' : '2. Create mission' },
    { key: 'start', label: vi ? '3. Bắt đầu di chuyển' : '3. Start moving' },
  ];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]" role="presentation"
      onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="quick-nav-title" className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15">
        <header className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600"><Navigation className="h-5 w-5" /></div>
            <div>
              <h2 id="quick-nav-title" className="text-base font-bold text-slate-900">{vi ? 'Đi nhanh tới các điểm' : 'Quick multi-point trip'}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{vi ? 'Chọn các điểm đến theo thứ tự, có thể xen kẽ "Chờ 1 giây" rồi bấm Bắt đầu để Robot đi ngay.' : 'Pick ordered points with optional 1-second waits, then start.'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label={vi ? 'Đóng' : 'Close'} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"><X className="h-4 w-4" /></button>
        </header>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-5 text-xs">
          {loading ? (
            <div className="space-y-3" role="status" aria-label={vi ? 'Đang tải bản đồ và Robot…' : 'Loading map and robots…'}>
              <div className="grid gap-3 sm:grid-cols-2">
                <ShimmerBlock className="h-9 w-full rounded-xl" />
                <ShimmerBlock className="h-9 w-full rounded-xl" />
              </div>
              <ShimmerBlock className="h-24 w-full rounded-xl" />
            </div>
          ) : loadError ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">{loadError}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-semibold text-slate-700">
                  <span>{vi ? 'Tên nhiệm vụ *' : 'Mission name *'}</span>
                  <input value={name} disabled={locked} onChange={e => setName(e.target.value)} className="h-9 w-full rounded-xl border border-slate-200 px-3 font-medium text-slate-800 outline-none focus:border-sky-500 disabled:bg-slate-50" />
                </label>
                <label className="space-y-1 font-semibold text-slate-700">
                  <span>{vi ? 'Robot *' : 'Robot *'}</span>
                  <select value={robotId} disabled={locked} onChange={e => setRobotId(e.target.value)} className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-medium text-slate-800 disabled:bg-slate-50">
                    {robots.length === 0 && <option value="">{vi ? 'Nhà chưa có Robot' : 'No robot in house'}</option>}
                    {robots.map(r => <option key={r.robotId} value={r.robotId}>{r.robotName || `Robot #${r.robotId}`}{r.status ? ` · ${robotStatusLabel(r.status, vi)}` : ''}</option>)}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-slate-700">{vi ? 'Lộ trình' : 'Route'} <span className="font-normal text-slate-500">({rows.length} {vi ? 'bước' : 'steps'}){activeMap ? ` · ${vi ? 'Bản đồ' : 'Map'}: ${activeMap.mapName}` : ''}</span></p>
                {rows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-slate-500">{vi ? 'Chưa có điểm nào. Chọn vị trí bên dưới rồi bấm "Thêm điểm đến".' : 'No steps yet. Choose a location below and add it.'}</p>
                ) : (
                  <ol className="space-y-1.5">
                    {rows.map((row, index) => (
                      <li key={row.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-slate-800 text-[11px] font-bold text-white">{index + 1}</span>
                        {row.item.kind === 'MOVE' ? (
                          <span className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold text-slate-800"><MapPin className="h-3.5 w-3.5 shrink-0 text-sky-600" /><span className="truncate">{vi ? 'Đi tới' : 'Go to'} {row.item.label || row.item.endpointKey}</span>{!vi && <span className="font-mono text-[10px] text-slate-400">{row.item.endpointKey}</span>}</span>
                        ) : (
                          <span className="flex flex-1 items-center gap-1.5 font-semibold text-slate-700"><Clock3 className="h-3.5 w-3.5 text-amber-600" />{vi ? 'Chờ 1 giây' : 'Wait 1 second'}</span>
                        )}
                        <button type="button" disabled={locked || index === 0} onClick={() => move(index, -1)} title={vi ? 'Lên' : 'Up'} className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" disabled={locked || index === rows.length - 1} onClick={() => move(index, 1)} title={vi ? 'Xuống' : 'Down'} className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                        <button type="button" disabled={locked} onClick={() => setRows(prev => prev.filter(r => r.id !== row.id))} title={vi ? 'Xóa' : 'Remove'} className="rounded-lg p-1 text-rose-400 hover:bg-rose-50 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button>
                      </li>
                    ))}
                  </ol>
                )}
                {!locked && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select value={pickKey} onChange={e => setPickKey(e.target.value)} className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 font-medium text-slate-800">
                      {endpoints.length === 0 && <option value="">{vi ? 'Bản đồ chưa có điểm đến' : 'Map has no destinations'}</option>}
                      {endpoints.map(ep => <option key={ep.endpointKey} value={ep.endpointKey}>{vi ? (ep.name || ep.endpointKey) : `${ep.name || ep.endpointKey} (${ep.endpointKey})`}</option>)}
                    </select>
                    <button type="button" onClick={addEndpoint} disabled={!pickKey} className="inline-flex h-9 items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-40"><Plus className="h-3.5 w-3.5" />{vi ? 'Thêm điểm đến' : 'Add endpoint'}</button>
                    <button type="button" onClick={addWait} className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 font-semibold text-amber-800 hover:bg-amber-100"><Clock3 className="h-3.5 w-3.5" />{vi ? 'Chờ 1 giây' : 'Wait 1 second'}</button>
                  </div>
                )}
                <p className="text-[11px] leading-4 text-slate-500">
                  {vi
                    ? 'Robot di chuyển tốc độ 0.2 m/s (tối đa 600 giây mỗi điểm). Bạn có thể thêm nhiều bước "Chờ 1 giây" nếu muốn Robot dừng lâu hơn.'
                    : 'Robot moves at 0.2 m/s (up to 600s per destination). Add multiple "Wait 1 second" steps to wait longer.'}
                </p>
              </div>

              {(busy || Object.values(phases).some(s => s !== 'idle')) && (
                <ul className="space-y-1 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                  {phaseRows.map(row => {
                    const state = phases[row.key];
                    return (
                      <li key={row.key} className={`flex items-center gap-2 font-semibold ${state === 'error' ? 'text-rose-700' : state === 'done' ? 'text-emerald-700' : 'text-slate-600'}`}>
                        {state === 'busy' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : state === 'done' ? <Check className="h-3.5 w-3.5" /> : state === 'error' ? <AlertCircle className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5 rounded-full border border-slate-300" />}
                        {row.label}
                        {row.key === 'mission' && mission && <span className="font-mono text-[10px] text-slate-500">#{mission.id}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}

              {modeBlock && !started && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 leading-5 text-amber-800">{modeBlock}</p>}
              {mapBlock && !started && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 leading-5 text-amber-800">{mapBlock}</p>}
              {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 leading-5 text-rose-700">{error}</p>}
              {started && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 leading-5 text-emerald-800">
                  {vi ? `Đã gửi lệnh bắt đầu nhiệm vụ #${mission?.id}. Bạn có thể theo dõi từng bước ở bảng chi tiết bên phải.` : `Start requested for mission #${mission?.id}. Track step progress in the detail panel.`}
                </p>
              )}
            </>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{started ? (vi ? 'Đóng & xem tiến trình' : 'Close & view progress') : (vi ? 'Đóng' : 'Close')}</button>
          {!started && (
            <button type="button" onClick={run} disabled={busy || loading || !!loadError || rows.length === 0 || robots.length === 0 || !!mapBlock || !!modeBlock}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {workflowRef.current ? (vi ? 'Thử lại bước lỗi' : 'Retry failed phase') : (vi ? 'Tạo & bắt đầu ngay' : 'Create & start mission')}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
