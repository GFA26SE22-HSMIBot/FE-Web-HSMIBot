import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw } from 'lucide-react';
import type { Language } from '../../../types';
import type { HouseDetail } from '../../../services/houseApi';
import { workflowApi, WorkflowDefinition } from '../../../services/workflowApi';
import { missionApi, MissionView, MissionExecutionView } from '../../../services/missionApi';
import { robotApi, RobotView } from '../../../services/robotApi';
import { alertApi } from '../../../services/alertApi';
import { captureOnlyMode, enabledSteps, TERMINAL_MISSIONS } from '../../patrol/workflowContract';
import { RobotCameraFeed } from '../components/RobotCameraFeed';

interface Props { lang: Language; selectedHouse?: HouseDetail | null; }
const button = 'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed';
const field = 'w-full rounded-xl border border-slate-300 bg-white p-3 text-sm';

export const LiveTeleopVoiceView: React.FC<Props> = ({ lang, selectedHouse }) => {
  const vi = lang === 'vi';
  return <main className="mx-auto max-w-6xl space-y-5 p-5">
    <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Camera />{vi ? 'Camera Robot' : 'Robot camera'}</h1>
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-950"><RobotCameraFeed houseId={selectedHouse?.house.houseId ?? null} imgClassName="h-full w-full object-contain" /></div>
    {selectedHouse ? <CaptureWorkspace key={selectedHouse.house.houseId} houseId={selectedHouse.house.houseId} vi={vi} /> : <p>{vi ? 'Chọn nhà để xem camera và tạo nhiệm vụ chụp/quay.' : 'Select a house to view the camera and capture media.'}</p>}
    <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="mb-3 text-sm text-slate-600">{vi ? 'Các điều khiển dưới đây chưa khả dụng.' : 'The following controls are unavailable.'}</p>
      <div className="flex flex-wrap gap-2">{['Teleop', 'PTZ', 'E-stop', 'Voice / Chat', 'Siren'].map(label => <button key={label} type="button" disabled className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-400 disabled:cursor-not-allowed">{label}</button>)}</div>
    </section>
  </main>;
};

const CaptureWorkspace: React.FC<{ houseId: number; vi: boolean }> = ({ houseId, vi }) => {
  const mounted = useRef(true), submitting = useRef(false);
  const intent = useRef<{ workflowId: number; robotId: number; key: string } | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]), [robots, setRobots] = useState<RobotView[]>([]);
  const [workflowId, setWorkflowId] = useState(0), [robotId, setRobotId] = useState(0), [workflow, setWorkflow] = useState<WorkflowDefinition | null>(null);
  const [mission, setMission] = useState<MissionView | null>(null), [execution, setExecution] = useState<MissionExecutionView | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [readError, setReadError] = useState(''), [reload, setReload] = useState(0);
  const [media, setMedia] = useState<Array<{ id: number; mode: string; playableUrl: string }>>([]), [mediaError, setMediaError] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true; setReadError('');
    Promise.all([workflowApi.list(houseId, 0, 100, 'ACTIVE'), robotApi.listHouseRobots(houseId)]).then(([page, rows]) => {
      if (!active) return;
      const values = page.items ?? page.content ?? [];
      setWorkflows(values); setRobots(rows); setWorkflowId(old => old || values[0]?.workflowId || 0); setRobotId(old => old || rows[0]?.robotId || 0);
    }).catch(e => { if (active) setReadError(e.message); });
    return () => { active = false; };
  }, [houseId, reload]);
  useEffect(() => {
    let active = true; setWorkflow(null);
    if (workflowId) workflowApi.get(houseId, workflowId).then(w => { if (active) setWorkflow(w); }).catch(e => { if (active) setReadError(e.message); });
    return () => { active = false; };
  }, [houseId, workflowId, reload]);
  useEffect(() => {
    if (!mission?.id) return;
    let active = true; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const [current, detail] = await Promise.all([missionApi.get(mission.id), missionApi.execution(mission.id)]);
        if (!active) return;
        setMission(current); setExecution(detail); setReadError('');
        if (!TERMINAL_MISSIONS.has(current.status)) timer = setTimeout(poll, 2000);
      } catch (e) { if (active) { setReadError(e instanceof Error ? e.message : 'Error'); timer = setTimeout(poll, 4000); } }
    };
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [mission?.id, reload]);
  useEffect(() => {
    let active = true; const urls: string[] = [];
    setMedia([]); setMediaError('');
    if (!execution) return;
    const captures = new Map<number, string>();
    for (const step of execution.steps) {
      try { const out = JSON.parse(step.outputData || '{}'); if (Number.isSafeInteger(out.media_id) && out.media_id > 0 && out.upload_status === 'AVAILABLE') captures.set(out.media_id, out.mode); } catch { /* output remains visible below */ }
    }
    Promise.all([...captures].map(async ([id, mode]) => {
      const playableUrl = await alertApi.resolveMediaPlayableUrl(id);
      if (playableUrl.startsWith('blob:')) urls.push(playableUrl);
      return { id, mode, playableUrl };
    })).then(items => { if (active) setMedia(items); else urls.forEach(url => URL.revokeObjectURL(url)); }).catch(e => { if (active) setMediaError(e.message); });
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [execution]);

  const mode = workflow && captureOnlyMode(workflow);
  const activeMission = mission && !TERMINAL_MISSIONS.has(mission.status);
  const run = async () => {
    if (!mode || !workflow || !robotId || submitting.current || activeMission) return;
    submitting.current = true; setBusy(true); setError(''); setExecution(null); setMedia([]);
    try {
      if (!intent.current || intent.current.workflowId !== workflowId || intent.current.robotId !== robotId) intent.current = { workflowId, robotId, key: `web-capture-${crypto.randomUUID()}` };
      const created = await missionApi.create(houseId, { robotId, workflowId, name: workflow.name, type: workflow.workflowType, triggerType: 'MANUAL' }, intent.current.key);
      if (!mounted.current) return;
      intent.current = null; setMission(created);
      const started = await missionApi.start(created.id);
      if (mounted.current) setMission(started);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Error'); }
    finally { submitting.current = false; if (mounted.current) setBusy(false); }
  };
  const control = async (action: 'start' | 'cancel') => {
    if (!mission || submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try { const updated = await missionApi[action](mission.id); if (mounted.current) { setMission(updated); setReload(n => n+1); } }
    catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Error'); }
    finally { submitting.current = false; if (mounted.current) setBusy(false); }
  };

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{vi ? 'Chụp ảnh / Quay video bằng Mission' : 'Capture media through a Mission'}</h2><button type="button" onClick={() => setReload(n => n+1)} aria-label={vi ? 'Làm mới' : 'Refresh'}><RefreshCw className="h-5 w-5" /></button></div>
    <p className="text-sm text-slate-600">{vi ? 'Chọn Workflow ACTIVE có đúng một bước CAPTURE_MEDIA. Bạn có thể tạo Workflow này trong mục Quy trình.' : 'Choose an ACTIVE workflow containing exactly one CAPTURE_MEDIA step. Create it in Workflows if needed.'}</p>
    {!!readError && <p role="alert" className="text-sm text-rose-700">{readError}</p>}{!!error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm">Workflow<select className={field} value={workflowId} disabled={busy || !!activeMission} onChange={e => { setWorkflowId(Number(e.target.value)); setReadError(''); }}><option value={0}>{vi ? 'Chọn Workflow' : 'Choose workflow'}</option>{workflows.map(w => <option key={w.workflowId} value={w.workflowId}>{w.name}</option>)}</select></label>
      <label className="space-y-1 text-sm">Robot<select className={field} value={robotId} disabled={busy || !!activeMission} onChange={e => setRobotId(Number(e.target.value))}><option value={0}>{vi ? 'Chọn Robot' : 'Choose robot'}</option>{robots.map(r => <option key={r.robotId} value={r.robotId}>{r.robotName} · #{r.robotId}</option>)}</select></label>
    </div>
    {workflow && <div className="rounded-xl bg-slate-50 p-3 text-sm"><strong>{workflow.name}</strong>{enabledSteps(workflow).map(step => <pre key={step.stepId} className="mt-2 whitespace-pre-wrap text-xs">{step.action} {JSON.stringify(step.staticConfig, null, 2)}</pre>)}{!mode && <p className="mt-2 text-amber-800">{vi ? 'Workflow này không phải quy trình chụp/quay một bước. Hãy chọn quy trình khác.' : 'This workflow is not a single-step capture. Choose another workflow.'}</p>}</div>}
    <button type="button" className={button} disabled={busy || !mode || !robots.some(r => r.robotId === robotId) || !!activeMission} onClick={() => void run()}>{busy ? (vi ? 'Đang gửi…' : 'Sending…') : mode === 'VIDEO' ? (vi ? 'Quay video' : 'Record video') : (vi ? 'Chụp ảnh' : 'Take snapshot')}</button>
    {mission && <div className="space-y-3 border-t pt-4">
      <p className="font-semibold">Mission #{mission.id} · {mission.status}</p>{mission.errorMessage && <p className="text-sm text-rose-700">{mission.errorMessage}</p>}
      {mission.status === 'CANCEL_REQUESTED' && <p className="text-sm text-amber-800">{vi ? 'Đang chờ kết quả hủy từ Robot; chưa xác nhận đã dừng.' : 'Waiting for the Robot cancellation result; a stop is not confirmed.'}</p>}
      {mission.status === 'RECONCILING' && <p className="text-sm text-amber-800">{vi ? 'Đang đối soát kết quả Robot. Không tự thực thi lại.' : 'Reconciling the Robot result. Execution is not retried automatically.'}</p>}
      <div className="flex gap-2">{mission.status === 'QUEUED' && <button type="button" disabled={busy} className={button} onClick={() => void control('start')}>{vi ? 'Bắt đầu Mission đã tạo' : 'Start queued mission'}</button>}{activeMission && mission.status !== 'CANCEL_REQUESTED' && <button type="button" disabled={busy} className={button} onClick={() => void control('cancel')}>{vi ? 'Yêu cầu hủy Mission' : 'Request mission cancellation'}</button>}</div>
      {execution?.steps.map(step => <div key={step.id} className="text-xs"><strong>{step.action} · {step.status}</strong>{step.errorMessage && <p className="text-rose-700">{step.errorMessage}</p>}{step.outputData && <pre className="whitespace-pre-wrap break-all">{step.outputData}</pre>}</div>)}
      {mediaError && <p role="alert" className="text-sm text-rose-700">{mediaError}</p>}
      {media.map(item => <figure key={item.id}>{item.mode === 'VIDEO' ? <video controls src={item.playableUrl} className="max-h-96 w-full rounded-xl" /> : <img src={item.playableUrl} alt={`Media ${item.id}`} className="max-h-96 w-full rounded-xl object-contain" />}<figcaption className="text-xs text-slate-500">Media #{item.id} · AVAILABLE</figcaption></figure>)}
    </div>}
  </section>;
};
